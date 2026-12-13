<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Notifikasi;
use App\Models\ParameterRemunerasi;
use App\Models\Pegawai;
use App\Models\PegawaiJabatanPengelola;
use App\Models\UsulanJabatan;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class UsulanJabatanService
{
    public function hitungCutoffMutasi(Carbon $tanggalBerlaku): string
    {
        $batas = (int) (ParameterRemunerasi::where('kode', 'CUTOFF_TANGGAL_JABATAN')->value('nilai') ?? 15);
        $batas = max(1, min(31, $batas ?: 15));

        return $tanggalBerlaku->day <= $batas ? 'awal' : 'akhir';
    }

    public function tentukanEffectiveUnit(?int $unitLama, ?int $unitBaru, Carbon $tanggalBerlaku): ?int
    {
        if (! $unitBaru) {
            return $unitLama;
        }

        $cutoff = $this->hitungCutoffMutasi($tanggalBerlaku);

        if ($cutoff === 'awal') {
            return $unitBaru;
        }

        return $unitLama;
    }

    public function tetapkanUsulan(UsulanJabatan $usulan): void
    {
        DB::transaction(function () use ($usulan) {
            $pegawai = Pegawai::where('NIP', $usulan->NIP)->firstOrFail();
            $usulan->loadMissing(['jabatan', 'unitKerja', 'effectiveUnit']);

            $updateData = [];

            $effectiveUnitId = null;
            $isMutasi = $usulan->unit_baru_id && (int) $usulan->unit_baru_id !== (int) $usulan->unit_id;

            if ($isMutasi && $usulan->tanggal_berlaku) {
                $effectiveUnitId = $this->tentukanEffectiveUnit(
                    $usulan->unit_id,
                    $usulan->unit_baru_id,
                    $usulan->tanggal_berlaku
                );

                $usulan->update([
                    'effective_unit_id' => $effectiveUnitId,
                    'minggu_mutasi' => MutasiUnitService::hitungMingguMutasi($usulan->tanggal_berlaku),
                ]);

                $updateData['unit_id'] = $usulan->unit_baru_id;
            }

            $updateData += $this->terapkanPerubahanJabatan($usulan, $pegawai);

            $nilaiSebelum = [
                'unit_id' => $pegawai->unit_id,
                'jabatan_id' => $pegawai->jabatan_id,
                'grade_id' => $pegawai->grade_id,
            ];

            $pegawai->fill($updateData)->save();
            JabatanP1Service::sinkronkanMaster($pegawai);
            $updateData['jabatan_id'] = $pegawai->jabatan_id;
            $updateData['grade_id'] = $pegawai->grade_id;
            $updateData['jabatan_struktural_id'] = $pegawai->jabatan_struktural_id;

            $usulan->update([
                'status' => 'ditetapkan',
                'ditetapkan_at' => now(),
            ]);

            $alasanDetail = 'Otomatis ditetapkan setelah PJ Unit menyetujui usulan perubahan jabatan/grade';
            if ($effectiveUnitId && $usulan->minggu_mutasi) {
                $effectiveUnitNama = $usulan->effectiveUnit?->nama ?? 'unit';
                $alasanDetail .= sprintf(
                    '. Mutasi cut-off: %s (P1 bulan ini dibebankan ke %s)',
                    $this->hitungCutoffMutasi($usulan->tanggal_berlaku) === 'awal' ? 'Tgl 1-15 - unit baru' : 'Tgl 16-31 - unit lama',
                    $effectiveUnitNama
                );
            }

            AuditLog::create([
                'NIP' => $usulan->NIP,
                'unit_id' => $usulan->unit_id,
                'aksi' => 'Penetapan Otomatis Usulan Jabatan',
                'objek_type' => 'UsulanJabatan',
                'objek_id' => $usulan->id,
                'nilai_sebelum' => $nilaiSebelum,
                'nilai_sesudah' => array_merge($updateData, [
                    'effective_unit_id' => $effectiveUnitId,
                    'minggu_mutasi' => $usulan->minggu_mutasi,
                ]),
                'alasan' => $alasanDetail,
                'dicatat_at' => now(),
            ]);

            AuditLog::create([
                'NIP' => $usulan->NIP,
                'unit_id' => $updateData['unit_id'] ?? $pegawai->unit_id,
                'aksi' => 'Update Master Data Pegawai',
                'objek_type' => 'Pegawai',
                'objek_id' => $pegawai->id,
                'nilai_sebelum' => $nilaiSebelum,
                'nilai_sesudah' => $updateData,
                'alasan' => "Perubahan {$usulan->jenis_perubahan} sesuai usulan JBG-".date('Y-m').'-'.str_pad($usulan->id, 4, '0', STR_PAD_LEFT),
                'dicatat_at' => now(),
            ]);

            $this->kirimNotifikasiPenetapan($usulan);
        });
    }

    protected function terapkanPerubahanJabatan(UsulanJabatan $usulan, Pegawai $pegawai): array
    {
        $jenis = strtolower((string) $usulan->jenis_perubahan);
        $tanggal = $usulan->tanggal_berlaku ?? now();

        if ($jenis === 'berakhir_pengelola' || str_contains($jenis, 'selesai')) {
            PegawaiJabatanPengelola::where('NIP', $pegawai->NIP)
                ->whereNull('tmt_selesai')
                ->when($usulan->pengelola_berakhir_id, fn ($q) => $q->whereKey($usulan->pengelola_berakhir_id))
                ->update(['tmt_selesai' => $tanggal->format('Y-m-d'), 'usulan_berakhir_id' => $usulan->id]);

            if ($jenis !== 'berakhir_pengelola' && $usulan->jabatan && ! JabatanP1Service::isPengelola($usulan->jabatan)) {
                return ['jabatan_fungsional_id' => $usulan->jabatan_id];
            }

            return [];
        }

        if (JabatanP1Service::isPengelola($usulan->jabatan)) {
            $sudahDijabat = PegawaiJabatanPengelola::where('NIP', $pegawai->NIP)
                ->where('jabatan_id', $usulan->jabatan_id)
                ->whereNull('tmt_selesai')
                ->exists();
            if (! $sudahDijabat) {
                PegawaiJabatanPengelola::create([
                    'NIP' => $pegawai->NIP,
                    'jabatan_id' => $usulan->jabatan_id,
                    'usulan_jabatan_id' => $usulan->id,
                    'nomor_sk' => $usulan->nomor_sk,
                    'tmt_mulai' => $tanggal->format('Y-m-d'),
                ]);
            }

            return [];
        }

        return $usulan->jabatan_id ? ['jabatan_fungsional_id' => $usulan->jabatan_id] : [];
    }

    public function kirimNotifikasiKepadaPj(UsulanJabatan $usulan): void
    {
        $pegawai = $usulan->pegawai;
        $unitNama = $usulan->unitKerja?->nama ?? 'unit';

        NotifikasiService::kirimKeRole(
            'penanggung_jawab',
            (int) $usulan->unit_id,
            'Usulan Perubahan Jabatan Menunggu Persetujuan',
            "Usulan perubahan jabatan {$usulan->jenis_perubahan} untuk {$pegawai?->nama} ({$usulan->NIP}) di {$unitNama} menunggu persetujuan Anda."
        );
    }

    protected function kirimNotifikasiPenetapan(UsulanJabatan $usulan): void
    {
        $pegawai = $usulan->pegawai;
        $jabatanBaru = $usulan->jabatan?->nama_jabatan ?? 'Jabatan Baru';

        NotifikasiService::kirimKeRole(
            'kepegawaian',
            (int) $usulan->unit_id,
            'Usulan Perubahan Jabatan Telah Ditetapkan',
            "Usulan perubahan jabatan {$usulan->jenis_perubahan} untuk {$pegawai?->nama} ({$usulan->NIP}) menjadi {$jabatanBaru} telah disetujui PJ Unit dan ditetapkan ke data master."
        );

        NotifikasiService::kirimKePegawai(
            $usulan->NIP,
            'Perubahan Jabatan/Grade Anda Ditetapkan',
            "Perubahan jabatan/grade Anda menjadi {$jabatanBaru} telah disetujui PJ Unit dan resmi diperbarui."
        );

        if ($usulan->unit_baru_id && (int) $usulan->unit_baru_id !== (int) $usulan->unit_id) {
            $unitAsal = $usulan->unitKerja?->nama ?? 'unit asal';
            NotifikasiService::kirimKeRole(
                'kepegawaian',
                (int) $usulan->unit_baru_id,
                'Pegawai Mutasi Masuk ke Unit Anda',
                "{$pegawai?->nama} ({$usulan->NIP}) telah resmi mutasi dari {$unitAsal} ke unit Anda sebagai {$jabatanBaru}."
            );
            NotifikasiService::kirimKeRole(
                'penanggung_jawab',
                (int) $usulan->unit_baru_id,
                'Pegawai Mutasi Masuk ke Unit Anda',
                "{$pegawai?->nama} ({$usulan->NIP}) telah resmi mutasi dari {$unitAsal} ke unit Anda sebagai {$jabatanBaru}."
            );
        }
    }

    public function kirimNotifikasiPenolakan(UsulanJabatan $usulan, string $alasan): void
    {
        $pegawai = $usulan->pegawai;

        NotifikasiService::kirimKeRole(
            'kepegawaian',
            (int) $usulan->unit_id,
            'Usulan Perubahan Jabatan Ditolak PJ Unit',
            "Usulan perubahan jabatan {$usulan->jenis_perubahan} untuk {$pegawai?->nama} ({$usulan->NIP}) ditolak oleh PJ Unit. Alasan: {$alasan}"
        );
        if ($usulan->sumber === 'pegawai') {
            NotifikasiService::kirimKePegawai(
                $usulan->NIP,
                'Pengajuan Kenaikan Grade Ditolak PJ Unit',
                "Pengajuan kenaikan grade Anda ditolak oleh PJ Unit. Alasan: {$alasan}"
            );
        }
    }
}
