<?php

namespace App\Http\Controllers;

use App\Services\PeriodeLockService;

abstract class Controller
{
    /**
     * Normalisasi input periode ("Desember 2026" atau "2026-12" atau null) ke format "YYYY-MM".
     */
    protected function normalizePeriode(?string $input): string
    {
        $val = trim((string) ($input ?? ''));
        if ($val === '' || strtolower($val) === 'semua') {
            return PeriodeLockService::periodeBerjalan();
        }
        if (preg_match('/^\d{4}-\d{2}$/', $val)) {
            return $val;
        }
        $bulanMap = [
            'januari' => '01', 'februari' => '02', 'maret' => '03', 'april' => '04',
            'mei' => '05', 'juni' => '06', 'juli' => '07', 'agustus' => '08',
            'september' => '09', 'oktober' => '10', 'november' => '11', 'desember' => '12',
        ];
        foreach ($bulanMap as $nama => $num) {
            if (stripos($val, $nama) !== false) {
                preg_match('/(\d{4})/', $val, $ym);

                return ($ym[1] ?? date('Y')).'-'.$num;
            }
        }

        return PeriodeLockService::periodeBerjalan();
    }

    /**
     * Konversi kode periode "YYYY-MM" menjadi label "Bulan YYYY".
     */
    protected function formatPeriodeLabel(string $kode): string
    {
        if (! preg_match('/^(\d{4})-(\d{2})$/', $kode, $m)) {
            return $kode;
        }
        $namaBulan = [
            '01' => 'Januari', '02' => 'Februari', '03' => 'Maret', '04' => 'April',
            '05' => 'Mei', '06' => 'Juni', '07' => 'Juli', '08' => 'Agustus',
            '09' => 'September', '10' => 'Oktober', '11' => 'November', '12' => 'Desember',
        ];

        return ($namaBulan[$m[2]] ?? $m[2]).' '.$m[1];
    }
}
