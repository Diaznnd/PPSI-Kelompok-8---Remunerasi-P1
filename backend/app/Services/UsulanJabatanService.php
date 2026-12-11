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
    /**
     * Hitung minggu mutasi berdasarkan tanggal berlaku
     * Tanggal 1-15 = minggu 1-2 (P1 bulan berjalan di unit baru, Pasal 16 ayat 4)
     * Tanggal 16-31 = minggu 3-4 (P1 bulan berjalan masih di unit lama)
     */
    public function hitungCutoffMutasi(Carbon $tanggalBerlaku): string
    {
        // Batas cut-off diatur UPT pada parameter CUTOFF_TANGGAL_JABATAN (default tanggal 15):
        // tanggal 1 s.d. batas => awal (unit baru), setelah batas => akhir (unit lama untuk bulan berjalan)
        $batas = (int) (ParameterRemunerasi::where('kode', 'CUTOFF_TANGGAL_JABATAN')->value('nilai') ?? 15);
        $batas = max(1, min(31, $batas ?: 15));

        return $tanggalBerlaku->day <= $batas ? 'awal' : 'akhir';
    }

    /**
     * Tentukan unit efektif untuk perhitungan P1 berdasarkan logika mutasi
     * sesuai Pasal 16 ayat (4) Peraturan Rektor (15 hari kalender awal bulan):
     * - Mutasi tanggal 1-15: P1 bulan berjalan ikut unit BARU
     * - Mutasi tanggal 16-31: P1 bulan berjalan tetap ikut unit LAMA (unit baru mulai bulan berikutnya)
     * - Jika bukan mutasi: pakai unit asal
     */
    public function tentukanEffectiveUnit(?int $unitLama, ?int $unitBaru, Carbon $tanggalBerlaku): ?int
    {
        // Jika bukan mutasi (unitBaru null), pakai unit lama
        if (! $unitBaru) {
            return $unitLama;
        }

        $cutoff = $this->hitungCutoffMutasi($tanggalBerlaku);

        // Mutasi dalam 15 hari kalender awal bulan (1-15): ikut unit BARU
        if ($cutoff === 'awal') {
            return $unitBaru;
        }

        // Mutasi setelah tanggal 15 (16-31): bulan berjalan masih ikut unit LAMA
        return $unitLama;
    }

    /**
     * Auto penetapan usulan setelah PJ Unit approve
     * - Hitung cut-off mutasi (tanggal 1-15 vs 16-31)
     * - Tentukan effective unit untuk P1 bulan ini
     * - Update master data pegawai (unit, jabatan, grade)
     * - Update status usulan jadi 'ditetapkan'
     * - Log audit
     */
    public function tetapkanUsulan(UsulanJabatan $usulan): void
    {
        DB::transaction(function () use ($usulan) {
            // 1. Update master data pegawai
            $pegawai = Pegawai::where('NIP', $usulan->NIP)->firstOrFail();
            $usulan->loadMissing(['jabatan', 'unitKerja', 'effectiveUnit']);

            $updateData = [];

            // Jika mutasi / pindah unit (unit_baru_id berbeda dari unit_id), hitung cut-off Pasal 16 ayat 4 (1-15 unit baru, 16-31 unit lama)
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
                    // Kolom minggu_mutasi bertipe integer: simpan minggu ke-1..4, bukan label 'awal'/'akhir'
                    'minggu_mutasi' => MutasiUnitService::hitungMingguMutasi($usulan->tanggal_berlaku),
                ]);

                // Master data pegawai pindah ke unit baru
                $updateData['unit_id'] = $usulan->unit_baru_id;
            }

            // Jabatan fungsional & jabatan pengelola (struktural/tugas tambahan, boleh rangkap) sesuai Peraturan Rektor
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

            // 2. Update status usulan jadi ditetapkan
            $usulan->update([
                'status' => 'ditetapkan',
                'ditetapkan_at' => now(),
            ]);

            // 3. Log audit untuk penetapan dengan detail cut-off mutasi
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

            // 4. Log audit untuk perubahan data pegawai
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

            // 5. Notifikasi ke Kepegawaian unit
            $this->kirimNotifikasiPenetapan($usulan);
        });
    }

    /**
     * Terapkan usulan ke jabatan fungsional / riwayat jabatan pengelola. Mengembalikan kolom master yang berubah.
     *
     * @return array<string, mixed>
     */
    protected function terapkanPerubahanJabatan(UsulanJabatan $usulan, Pegawai $pegawai): array
    {
        $jenis = strtolower((string) $usulan->jenis_perubahan);
        $tanggal = $usulan->tanggal_berlaku ?? now();

        // Berakhirnya jabatan pengelola: tutup sesuai TMT berakhir.
        if ($jenis === 'berakhir_pengelola' || str_contains($jenis, 'selesai')) {
            PegawaiJabatanPengelola::where('NIP', $pegawai->NIP)
                ->whereNull('tmt_selesai')
                ->when($usulan->pengelola_berakhir_id, fn ($q) => $q->whereKey($usulan->pengelola_berakhir_id))
                ->update(['tmt_selesai' => $tanggal->format('Y-m-d'), 'usulan_berakhir_id' => $usulan->id]);

            // Usulan lama "Selesai Tugas Tambahan" sekaligus menunjuk jabatan fungsional tujuan.
            if ($jenis !== 'berakhir_pengelola' && $usulan->jabatan && ! JabatanP1Service::isPengelola($usulan->jabatan)) {
                return ['jabatan_fungsional_id' => $usulan->jabatan_id];
            }

            return [];
        }

        // Pengangkatan jabatan pengelola: ditambahkan ke riwayat (rangkap jabatan tetap tersimpan semua).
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

        // Kenaikan/penyesuaian jabatan fungsional.
        return $usulan->jabatan_id ? ['jabatan_fungsional_id' => $usulan->jabatan_id] : [];
    }

    /**
     * Kirim notifikasi ke PJ Unit saat ada usulan baru
     */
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

    /**
     * Kirim notifikasi ke Kepegawaian & Pegawai saat usulan ditetapkan
     */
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

        // Jika mutasi ke unit baru, beri tahu Kepegawaian & PJ Unit tujuan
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

    /**
     * Kirim notifikasi ke Kepegawaian saat usulan ditolak PJ
     */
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
