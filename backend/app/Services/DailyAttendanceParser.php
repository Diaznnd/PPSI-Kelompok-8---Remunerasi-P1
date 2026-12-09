<?php

namespace App\Services;

use Carbon\Carbon;

class DailyAttendanceParser
{
    /**
     * Detect apakah Excel berformat daily attendance (ada kolom tanggal) atau summary
     */
    public static function isDailyFormat(array $firstRow): bool
    {
        // Cek apakah ada kolom yang match pattern tanggal: "01 Nov", "02 Nov", dll
        foreach ($firstRow as $key => $value) {
            if (preg_match('/^\d{2}\s+[a-z]{3}$/i', (string) $key)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Extract periode (bulan-tahun) dari kolom tanggal header
     * Header format: "01 Nov", "02 Des", etc
     */
    public static function extractPeriodeFromHeaders(array $firstRow): ?array
    {
        foreach ($firstRow as $key => $value) {
            if (preg_match('/^\d{2}\s+([a-z]{3})$/i', (string) $key, $matches)) {
                $monthName = $matches[1];

                // Map Indonesian month abbreviation to number
                $monthMap = [
                    'jan' => 1,
                    'feb' => 2,
                    'mar' => 3,
                    'apr' => 4,
                    'mei' => 5,
                    'jun' => 6,
                    'jul' => 7,
                    'agu' => 8,
                    'sep' => 9,
                    'okt' => 10,
                    'nov' => 11,
                    'des' => 12,
                ];

                $monthLower = strtolower($monthName);
                if (! isset($monthMap[$monthLower])) {
                    continue;
                }

                $month = $monthMap[$monthLower];
                $year = now()->year; // Default tahun sekarang

                // Jika bulan lebih besar dari bulan sekarang, kemungkinan tahun lalu
                if ($month > now()->month + 1) {
                    $year--;
                }

                return [
                    'month' => $month,
                    'year' => $year,
                    'kode' => sprintf('%04d-%02d', $year, $month),
                    'label' => Carbon::create($year, $month, 1)->locale('id')->translatedFormat('F Y'),
                ];
            }
        }

        return null;
    }

    /**
     * Calculate summary dari daily attendance
     * Input: row dengan kolom tanggal (01 Nov, 02 Nov, etc)
     * Output: array dengan hari_kerja, hadir, tidak_hadir, cuti, izin, sakit, alfa
     *
     * Support 2 format:
     * 1. Dosen: Simple (H, A, C, I, S, OFF)
     * 2. Tendik: Complex (H(4X)\nWFO\nIN 07:30\nOUT 16:00)
     */
    public static function calculateSummary(array $row, array $periodeInfo): array
    {
        $year = $periodeInfo['year'];
        $month = $periodeInfo['month'];
        $daysInMonth = Carbon::create($year, $month, 1)->daysInMonth;

        $hadir = 0;
        $alfa = 0;
        $cuti = 0;
        $izin = 0;
        $sakit = 0;
        $off = 0;
        $kosong = 0;

        // Hitung hari kerja aktual (tidak termasuk weekend)
        $hariKerja = 0;
        for ($day = 1; $day <= $daysInMonth; $day++) {
            $date = Carbon::create($year, $month, $day);
            $dayOfWeek = $date->dayOfWeek;

            // Skip weekend
            if ($dayOfWeek !== 0 && $dayOfWeek !== 6) {
                $hariKerja++;
            }
        }

        // Parse setiap kolom tanggal
        foreach ($row as $key => $value) {
            // Match kolom tanggal: "01 Nov", "02 Nov", etc
            if (preg_match('/^(\d{2})\s+[a-z]{3}$/i', (string) $key, $matches)) {
                $day = (int) $matches[1];

                if ($day < 1 || $day > $daysInMonth) {
                    continue;
                }

                $date = Carbon::create($year, $month, $day);
                $dayOfWeek = $date->dayOfWeek;

                // Skip weekend (tidak dihitung)
                if ($dayOfWeek === 0 || $dayOfWeek === 6) {
                    continue;
                }

                $rawValue = trim((string) $value);

                // Parse status - support both simple (H) and complex (H(4X)\nWFO\nIN...) format
                $status = self::parseAttendanceStatus($rawValue);

                switch ($status) {
                    case 'H':
                        $hadir++;
                        break;
                    case 'A':
                        $alfa++;
                        break;
                    case 'C':
                        $cuti++;
                        break;
                    case 'I':
                        $izin++;
                        break;
                    case 'S':
                        $sakit++;
                        break;
                    case 'OFF':
                    case 'LIBUR':
                        $off++;
                        break;
                    case '':
                    case '-':
                        $kosong++;
                        break;
                }
            }
        }

        // Total tidak hadir = alfa + cuti + izin + sakit
        $tidakHadir = $alfa + $cuti + $izin + $sakit;

        return [
            'hari_kerja' => $hariKerja,
            'hadir' => $hadir,
            'tidak_hadir' => $tidakHadir,
            'alfa' => $alfa,
            'cuti' => $cuti,
            'izin' => $izin,
            'sakit' => $sakit,
            'off' => $off,
            'kosong' => $kosong,
            'is_complete' => ($hadir + $tidakHadir + $off) >= $hariKerja,
        ];
    }

    /**
     * Parse attendance status dari value cell
     * Support 2 format:
     * 1. Simple: H, A, C, I, S, OFF
     * 2. Complex: H(4X)\nWFO\nIN 07:30\nOUT 16:00
     */
    private static function parseAttendanceStatus(string $value): string
    {
        $value = trim($value);

        if ($value === '' || $value === '-') {
            return '';
        }

        // Format complex (Tendik): H(4X)\nWFO\nIN 07:30\nOUT 16:00
        if (preg_match('/^([HACI])\(/i', $value, $matches)) {
            return strtoupper($matches[1]);
        }

        // Format simple (Dosen): H, A, C, I, S, OFF
        $status = strtoupper($value);

        if (in_array($status, ['H', 'A', 'C', 'I', 'S', 'OFF', 'LIBUR'])) {
            return $status;
        }

        // Default: empty
        return '';
    }
}
