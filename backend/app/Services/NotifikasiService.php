<?php

namespace App\Services;

use App\Models\Akun;
use App\Models\Notifikasi;
use App\Models\Pengaduan;
use App\Models\PresensiBulanan;
use App\Models\PresensiReport;
use App\Models\RoleUnit;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;

class NotifikasiService
{
    public static function kirimKeAkun(int $akunId, string $judul, string $pesan, ?string $peranTujuan = null): void
    {
        try {
            $peran = $peranTujuan !== null ? strtolower(trim($peranTujuan)) : null;
            if ($peran === 'pj_unit' || $peran === 'pj-unit') {
                $peran = 'penanggung_jawab';
            }

            Notifikasi::create([
                'akun_id' => $akunId,
                'peran_tujuan' => $peran,
                'judul' => $judul,
                'pesan' => $pesan,
                'dibaca' => false,
                'dibuat_at' => now(),
            ]);
        } catch (\Throwable $e) {
            Log::warning('Gagal membuat notifikasi untuk akun #'.$akunId.': '.$e->getMessage());
        }
    }

    public static function kirimKePegawai(?string $nip, string $judul, string $pesan): void
    {
        if (! $nip) {
            return;
        }

        $akun = Akun::where('NIP', $nip)->where('aktif', true)->first();
        if ($akun) {
            self::kirimKeAkun((int) $akun->id, $judul, $pesan, 'pegawai');
        }
    }

    /**
     * Beri tahu seluruh pegawai pada rekap yang disetujui PJ Unit: masa pengaduan absensi ditutup
     * dan data dipakai untuk pengajuan P1. Pegawai yang pengaduannya masih diproses diberi keterangan tambahan.
     */
    public static function kirimRekapDisetujuiKePegawai(PresensiReport $report): void
    {
        $nips = PresensiBulanan::where('presensi_report_id', $report->id)->pluck('NIP')->filter()->unique()->values()->all();
        if ($nips === []) {
            return;
        }

        try {
            $bulanAbsensi = Carbon::createFromFormat('Y-m-d', $report->periode.'-01')->locale('id');
            $labelAbsensi = $bulanAbsensi->translatedFormat('F Y');
            $labelPencairan = $bulanAbsensi->copy()->addMonthNoOverflow()->translatedFormat('F Y');
        } catch (\Throwable) {
            $labelAbsensi = (string) $report->periode;
            $labelPencairan = 'periode berikutnya';
        }

        $judul = 'Rekap Absensi Disetujui: Pengaduan Ditutup';
        $pesan = "Rekap absensi {$labelAbsensi} Anda telah disetujui Penanggung Jawab Unit. "
            .'Masa pengaduan absensi untuk periode ini ditutup, dan data kehadiran ini akan digunakan Bendahara '
            ."untuk pengajuan P1 (pencairan {$labelPencairan}).";

        $nipPengaduanTerbuka = Pengaduan::whereIn('NIP', $nips)
            ->where('status', 'Diajukan')
            ->where(fn ($q) => $q->where('presensi_report_id', $report->id)->orWhere('periode', $report->periode))
            ->pluck('NIP')->unique()->all();

        self::kirimKeBanyakPegawai(array_values(array_diff($nips, $nipPengaduanTerbuka)), $judul, $pesan);
        self::kirimKeBanyakPegawai(
            $nipPengaduanTerbuka,
            $judul,
            $pesan.' Pengaduan Anda yang masih diproses tetap akan ditanggapi Kepegawaian, '
                .'namun absensi periode ini tidak dapat diubah lagi.'
        );
    }

    public static function kirimKeBanyakPegawai(array $nips, string $judul, string $pesan): void
    {
        $nips = array_values(array_unique(array_filter($nips)));
        if (empty($nips)) {
            return;
        }

        $akunIds = Akun::whereIn('NIP', $nips)
            ->where('aktif', true)
            ->pluck('id')
            ->unique()
            ->all();

        foreach ($akunIds as $akunId) {
            self::kirimKeAkun((int) $akunId, $judul, $pesan, 'pegawai');
        }
    }

    public static function kirimKeRole(string $roleName, ?int $unitId, string $judul, string $pesan): void
    {
        $roleName = strtolower(trim($roleName));
        if ($roleName === 'pj_unit' || $roleName === 'pj-unit') {
            $roleName = 'penanggung_jawab';
        }

        $roleUnitQuery = RoleUnit::where('aktif', true)
            ->where('peran', $roleName);
        if ($unitId !== null) {
            $roleUnitQuery->where('unit_id', $unitId);
        }
        $akunIdsFromRoleUnit = $roleUnitQuery->pluck('role_id')->all();

        $akunQuery = Akun::where('aktif', true)->where('peran', $roleName);
        if ($unitId !== null) {
            $akunQuery->whereHas('pegawai', fn ($q) => $q->where('unit_id', $unitId));
        }
        $akunIdsFromAkun = $akunQuery->pluck('id')->all();

        $allAkunIds = array_values(array_unique(array_merge($akunIdsFromRoleUnit, $akunIdsFromAkun)));
        foreach ($allAkunIds as $akunId) {
            self::kirimKeAkun((int) $akunId, $judul, $pesan, $roleName);
        }
    }
}
