<?php

namespace App\Services;

use App\Models\Notifikasi;
use App\Models\PresensiReport;
use App\Models\RoleUnit;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class PresensiStatusService
{
    public function ajukanKePJ(int $presensiReportId, string $nipPengaju): array
    {
        try {
            DB::beginTransaction();

            $report = PresensiReport::findOrFail($presensiReportId);

            if (! $report->canBeSubmitted() && $report->status_approval !== 'dikembalikan') {
                return [
                    'success' => false,
                    'message' => 'Rekap presensi tidak dapat diajukan. Status harus Draft atau Dikembalikan.',
                ];
            }

            if ($report->jumlah_valid === 0) {
                return [
                    'success' => false,
                    'message' => 'Tidak ada data presensi valid untuk diajukan.',
                ];
            }

            $report->update([
                'status_approval' => 'diajukan',
                'diajukan_by_nip' => $nipPengaju,
                'diajukan_at' => now(),
            ]);

            $this->buatNotifikasiUntukPJ($report, 'pengajuan_baru');

            DB::commit();

            return [
                'success' => true,
                'message' => 'Rekap presensi berhasil diajukan ke Penanggung Jawab Unit.',
            ];
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('PresensiStatusService::ajukanKePJ failed', [
                'report_id' => $presensiReportId,
                'error' => $e->getMessage(),
            ]);

            return [
                'success' => false,
                'message' => 'Gagal mengajukan rekap presensi: '.$e->getMessage(),
            ];
        }
    }

    public function batalkanPengajuan(int $presensiReportId, string $nipPembatal): array
    {
        try {
            DB::beginTransaction();

            $report = PresensiReport::findOrFail($presensiReportId);

            if (! $report->canBeCancelled()) {
                return [
                    'success' => false,
                    'message' => 'Pengajuan tidak dapat dibatalkan. Status harus Diajukan.',
                ];
            }

            $report->update([
                'status_approval' => 'draft',
                'dibatalkan_by_nip' => $nipPembatal,
                'dibatalkan_at' => now(),
                'diajukan_by_nip' => null,
                'diajukan_at' => null,
            ]);

            $this->buatNotifikasiUntukPJ($report, 'pengajuan_dibatalkan');

            DB::commit();

            return [
                'success' => true,
                'message' => 'Pengajuan berhasil dibatalkan. Status kembali ke Draft.',
            ];
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('PresensiStatusService::batalkanPengajuan failed', [
                'report_id' => $presensiReportId,
                'error' => $e->getMessage(),
            ]);

            return [
                'success' => false,
                'message' => 'Gagal membatalkan pengajuan: '.$e->getMessage(),
            ];
        }
    }

    public function setujui(int $presensiReportId, string $nipPJ, ?string $catatan = null): array
    {
        try {
            DB::beginTransaction();

            $report = PresensiReport::findOrFail($presensiReportId);

            if ($report->status_approval !== 'diajukan') {
                return [
                    'success' => false,
                    'message' => 'Rekap presensi tidak dapat disetujui. Status harus Diajukan.',
                ];
            }

            $report->update([
                'status_approval' => 'disetujui',
                'approved_by_nip' => $nipPJ,
                'approved_at' => now(),
                'catatan_approval' => $catatan,
                'siap_perhitungan' => true,
            ]);

            $this->buatNotifikasiUntukKepegawaian($report, 'disetujui');

            DB::commit();

            return [
                'success' => true,
                'message' => 'Rekap presensi berhasil disetujui. Data terkunci permanen.',
            ];
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('PresensiStatusService::setujui failed', [
                'report_id' => $presensiReportId,
                'error' => $e->getMessage(),
            ]);

            return [
                'success' => false,
                'message' => 'Gagal menyetujui rekap presensi: '.$e->getMessage(),
            ];
        }
    }

    public function kembalikan(int $presensiReportId, string $nipPJ, string $catatanPengembalian): array
    {
        try {
            DB::beginTransaction();

            $report = PresensiReport::findOrFail($presensiReportId);

            if ($report->status_approval !== 'diajukan') {
                return [
                    'success' => false,
                    'message' => 'Rekap presensi tidak dapat dikembalikan. Status harus Diajukan.',
                ];
            }

            if (empty($catatanPengembalian)) {
                return [
                    'success' => false,
                    'message' => 'Catatan pengembalian wajib diisi.',
                ];
            }

            $report->update([
                'status_approval' => 'dikembalikan',
                'dikembalikan_by_nip' => $nipPJ,
                'dikembalikan_at' => now(),
                'catatan_dikembalikan' => $catatanPengembalian,
            ]);

            $this->buatNotifikasiUntukKepegawaian($report, 'dikembalikan');

            DB::commit();

            return [
                'success' => true,
                'message' => 'Rekap presensi dikembalikan ke Kepegawaian untuk diperbaiki.',
            ];
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('PresensiStatusService::kembalikan failed', [
                'report_id' => $presensiReportId,
                'error' => $e->getMessage(),
            ]);

            return [
                'success' => false,
                'message' => 'Gagal mengembalikan rekap presensi: '.$e->getMessage(),
            ];
        }
    }

    private function buatNotifikasiUntukPJ(PresensiReport $report, string $jenis): void
    {
        $pjRoles = RoleUnit::where('unit_id', $report->unit_id)
            ->where('role', 'penanggung_jawab')
            ->get();

        foreach ($pjRoles as $pjRole) {
            $pesan = match ($jenis) {
                'pengajuan_baru' => "Rekap presensi {$report->jenis_pegawai} periode {$report->masa_file} telah diajukan dan menunggu persetujuan Anda.",
                'pengajuan_dibatalkan' => "Pengajuan rekap presensi {$report->jenis_pegawai} periode {$report->masa_file} telah dibatalkan oleh Kepegawaian.",
                default => 'Notifikasi rekap presensi',
            };

            Notifikasi::create([
                'akun_id' => $pjRole->akun_id,
                'pesan' => $pesan,
                'tipe' => 'presensi_approval',
                'entitas_terkait' => 'presensi_report',
                'entitas_id' => $report->id,
                'is_read' => false,
            ]);
        }
    }

    private function buatNotifikasiUntukKepegawaian(PresensiReport $report, string $jenis): void
    {
        $kepegawaianRoles = RoleUnit::where('unit_id', $report->unit_id)
            ->where('role', 'bidang_kepegawaian')
            ->get();

        foreach ($kepegawaianRoles as $role) {
            $pesan = match ($jenis) {
                'disetujui' => "Rekap presensi {$report->jenis_pegawai} periode {$report->masa_file} telah disetujui oleh PJ Unit.",
                'dikembalikan' => "Rekap presensi {$report->jenis_pegawai} periode {$report->masa_file} dikembalikan oleh PJ Unit. Catatan: {$report->catatan_dikembalikan}",
                default => 'Notifikasi rekap presensi',
            };

            Notifikasi::create([
                'akun_id' => $role->akun_id,
                'pesan' => $pesan,
                'tipe' => 'presensi_approval',
                'entitas_terkait' => 'presensi_report',
                'entitas_id' => $report->id,
                'is_read' => false,
            ]);
        }
    }
}
