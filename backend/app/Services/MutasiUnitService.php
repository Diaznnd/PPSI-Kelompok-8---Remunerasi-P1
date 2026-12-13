<?php

namespace App\Services;

use Carbon\Carbon;

class MutasiUnitService
{
    public static function tentukanUnitUntukP1(
        ?int $unitLamaId,
        ?int $unitBaruId,
        ?int $mingguMutasi = null,
        $tanggalBerlaku = null
    ): int {
        if (!$unitBaruId || $unitBaruId === $unitLamaId) {
            return $unitLamaId;
        }

        if ($mingguMutasi === null && $tanggalBerlaku) {
            $mingguMutasi = self::hitungMingguMutasi($tanggalBerlaku);
        }

        if ($mingguMutasi >= 1 && $mingguMutasi <= 2) {
            return $unitBaruId;
        }

        return $unitLamaId;
    }

    public static function hitungMingguMutasi($tanggal): int
    {
        $date = $tanggal instanceof Carbon ? $tanggal : Carbon::parse($tanggal);
        $dayOfMonth = $date->day;

        if ($dayOfMonth <= 7) {
            return 1;
        } elseif ($dayOfMonth <= 15) {
            return 2;
        } elseif ($dayOfMonth <= 23) {
            return 3;
        } else {
            return 4;
        }
    }

    public static function aplikasiMutasiUnit($pegawai, int $unitBaruId): void
    {
        $pegawai->update([
            'unit_id' => $unitBaruId,
        ]);
    }

    public static function labelMingguMutasi(int $minggu): string
    {
        return match ($minggu) {
            1 => 'Minggu ke-1 (Hari 1-7)',
            2 => 'Minggu ke-2 (Hari 8-14)',
            3 => 'Minggu ke-3 (Hari 15-21)',
            4 => 'Minggu ke-4 (Hari 22-31)',
            default => 'Tidak diketahui',
        };
    }

    public static function keteranganUnitP1(int $minggu, string $namaUnitLama, string $namaUnitBaru): string
    {
        if ($minggu >= 1 && $minggu <= 2) {
            return "Ikut P1 unit BARU ({$namaUnitBaru}) karena mutasi di minggu awal bulan";
        }

        return "Ikut P1 unit LAMA ({$namaUnitLama}) karena mutasi di minggu akhir bulan";
    }
}
