<?php

namespace App\Services;

use App\Models\Akun;
use App\Models\Notifikasi;
use App\Models\RoleUnit;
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
