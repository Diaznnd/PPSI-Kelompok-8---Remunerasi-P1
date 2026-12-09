<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Notifikasi;
use App\Models\Pegawai;
use App\Models\RoleUnit;
use App\Models\UsulanJabatan;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class UsulanJabatanService
{
    /**
     * Hitung minggu mutasi berdasarkan tanggal berlaku
     * Tanggal 1-15 = minggu 1-2 (unit lama)
     * Tanggal 16-31 = minggu 3-4 (unit baru)
     */
    public function hitungCutoffMutasi(Carbon $tanggalBerlaku): string
    {
        $hari = $tanggalBerlaku->day;

        // Tanggal 1-15: awal-tengah bulan (unit lama)
        // Tanggal 16-31: tengah-akhir bulan (unit baru)
        return $hari <= 15 ? 'awal' : 'akhir';
    }

    /**
     * Tentukan unit efektif untuk perhitungan P1 berdasarkan logika mutasi
     * - Mutasi tanggal 1-15: tetap ikut unit LAMA
     * - Mutasi tanggal 16-31: ikut unit BARU
     * - Jika bukan mutasi: pakai unit asal
     */
    public function tentukanEffectiveUnit(?int $unitLama, ?int $unitBaru, Carbon $tanggalBerlaku): ?int
    {
        // Jika bukan mutasi (unitBaru null), pakai unit lama
        if (! $unitBaru) {
            return $unitLama;
        }

        $cutoff = $this->hitungCutoffMutasi($tanggalBerlaku);

        // Mutasi awal-tengah (1-15): ikut unit LAMA
        if ($cutoff === 'awal') {
            return $unitLama;
        }

        // Mutasi tengah-akhir (16-31): ikut unit BARU
        return $unitBaru;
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

            $updateData = [
                'jabatan_id' => $usulan->jabatan_id,
                'grade_id' => $usulan->jabatan?->kode_id ?? $usulan->jabatan?->grade_id ?? $pegawai->grade_id,
            ];

            // Jika mutasi / pindah unit (unit_baru_id berbeda dari unit_id), hitung cut-off Pasal 16 (1-15 unit lama, 16-31 unit baru)
            $effectiveUnitId = null;
            $jenisLower = strtolower($usulan->jenis_perubahan ?? '');
            $isMutasi = $usulan->unit_baru_id && (int) $usulan->unit_baru_id !== (int) $usulan->unit_id;

            if ($isMutasi && $usulan->tanggal_berlaku) {
                $cutoff = $this->hitungCutoffMutasi($usulan->tanggal_berlaku);
                $effectiveUnitId = $this->tentukanEffectiveUnit(
                    $usulan->unit_id,
                    $usulan->unit_baru_id,
                    $usulan->tanggal_berlaku
                );

                $usulan->update([
                    'effective_unit_id' => $effectiveUnitId,
                    'minggu_mutasi' => $cutoff,
                ]);

                // Master data pegawai pindah ke unit baru
                $updateData['unit_id'] = $usulan->unit_baru_id;
            }

            // Penanganan 4 jenis perubahan jabatan sesuai Peraturan Rektor
            if (str_contains($jenisLower, 'selesai')) {
                // Selesai Tugas Tambahan: hapus jabatan struktural dan kembalikan ke jabatan fungsional tujuan
                $updateData['jabatan_struktural_id'] = null;
                $updateData['jabatan_fungsional_id'] = $usulan->jabatan_id;
            } elseif (str_contains($jenisLower, 'promosi') || str_contains($jenisLower, 'tugas tambahan')) {
                // Promosi / Tugas Tambahan: simpan jabatan struktural baru, pertahankan jabatan fungsional lama
                $updateData['jabatan_struktural_id'] = $usulan->jabatan_id;
            } elseif (str_contains($jenisLower, 'fungsional')) {
                // Kenaikan Jabatan Fungsional
                $updateData['jabatan_fungsional_id'] = $usulan->jabatan_id;
            }

            $nilaiSebelum = [
                'unit_id' => $pegawai->unit_id,
                'jabatan_id' => $pegawai->jabatan_id,
                'grade_id' => $pegawai->grade_id,
            ];

            $pegawai->update($updateData);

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
                    $usulan->minggu_mutasi === 'awal' ? 'Tgl 1-15 - unit lama' : 'Tgl 16-31 - unit baru',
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
    }
}
