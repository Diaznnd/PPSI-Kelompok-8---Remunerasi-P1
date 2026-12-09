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

            $updateData = [
                'jabatan_id' => $usulan->jabatan_id,
                'grade_id' => $usulan->jabatan->grade_id ?? null,
            ];

            // Jika mutasi, hitung cut-off dan tentukan effective unit
            $effectiveUnitId = null;
            if ($usulan->jenis_perubahan === 'mutasi' && $usulan->unit_baru_id && $usulan->tanggal_berlaku) {
                // Hitung cut-off mutasi
                $cutoff = $this->hitungCutoffMutasi($usulan->tanggal_berlaku);

                // Tentukan effective unit untuk P1 bulan ini
                $effectiveUnitId = $this->tentukanEffectiveUnit(
                    $usulan->unit_id,
                    $usulan->unit_baru_id,
                    $usulan->tanggal_berlaku
                );

                // Update usulan dengan effective_unit_id dan minggu_mutasi
                $usulan->update([
                    'effective_unit_id' => $effectiveUnitId,
                    'minggu_mutasi' => $cutoff,
                ]);

                // Master data pegawai: unit_id SELALU update ke unit baru (untuk bulan berikutnya)
                $updateData['unit_id'] = $usulan->unit_baru_id;

                // Catatan: effective_unit_id di usulan digunakan untuk perhitungan P1 bulan ini
                // unit_id di pegawai digunakan untuk bulan berikutnya
            }

            // Jika promosi struktural, update jabatan struktural
            if (str_contains(strtolower($usulan->jenis_perubahan ?? ''), 'promosi')) {
                $updateData['jabatan_struktural_id'] = $usulan->jabatan_id;
            }

            // Jika kenaikan fungsional, update jabatan fungsional
            if (str_contains(strtolower($usulan->jenis_perubahan ?? ''), 'fungsional')) {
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

        // Cari semua akun PJ Unit di unit ini
        $pjUnitAkuns = RoleUnit::where('unit_id', $usulan->unit_id)
            ->where('peran', 'pj_unit')
            ->with('akun')
            ->get();

        foreach ($pjUnitAkuns as $roleUnit) {
            if ($roleUnit->akun) {
                Notifikasi::create([
                    'akun_id' => $roleUnit->akun_id,
                    'judul' => 'Usulan Perubahan Jabatan Menunggu Persetujuan',
                    'pesan' => "Usulan perubahan jabatan {$usulan->jenis_perubahan} untuk {$pegawai?->nama} ({$usulan->NIP}) di {$unitNama} menunggu persetujuan Anda.",
                    'dibaca' => false,
                    'dibuat_at' => now(),
                ]);
            }
        }
    }

    /**
     * Kirim notifikasi ke Kepegawaian saat usulan ditetapkan
     */
    protected function kirimNotifikasiPenetapan(UsulanJabatan $usulan): void
    {
        $pegawai = $usulan->pegawai;

        // Kirim ke akun yang mengajukan usulan (Kepegawaian)
        if ($usulan->akun_id) {
            Notifikasi::create([
                'akun_id' => $usulan->akun_id,
                'judul' => 'Usulan Perubahan Jabatan Telah Ditetapkan',
                'pesan' => "Usulan perubahan jabatan {$usulan->jenis_perubahan} untuk {$pegawai?->nama} ({$usulan->NIP}) telah disetujui PJ Unit dan ditetapkan otomatis.",
                'dibaca' => false,
                'dibuat_at' => now(),
            ]);
        }
    }

    /**
     * Kirim notifikasi ke Kepegawaian saat usulan ditolak PJ
     */
    public function kirimNotifikasiPenolakan(UsulanJabatan $usulan, string $alasan): void
    {
        $pegawai = $usulan->pegawai;

        // Kirim ke akun yang mengajukan usulan (Kepegawaian)
        if ($usulan->akun_id) {
            Notifikasi::create([
                'akun_id' => $usulan->akun_id,
                'judul' => 'Usulan Perubahan Jabatan Ditolak',
                'pesan' => "Usulan perubahan jabatan {$usulan->jenis_perubahan} untuk {$pegawai?->nama} ({$usulan->NIP}) ditolak oleh PJ Unit. Alasan: {$alasan}",
                'dibaca' => false,
                'dibuat_at' => now(),
            ]);
        }
    }
}
