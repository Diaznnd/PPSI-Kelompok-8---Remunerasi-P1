<?php

namespace App\Services;

use Carbon\Carbon;

class DailyAttendanceParser
{
    public const MULAI_LEMBUR = 16 * 60;

    public const MAKS_LEMBUR_HARIAN = 4 * 60;

    public const MAKS_LEMBUR_LIBUR = 8 * 60;

    public static function menitLemburHarian(?int $jamPulang): int
    {
        if ($jamPulang === null) {
            return 0;
        }

        return max(0, min($jamPulang - self::MULAI_LEMBUR, self::MAKS_LEMBUR_HARIAN));
    }

    public static function menitLemburLibur(?int $jamMasuk, ?int $jamPulang): int
    {
        if ($jamMasuk === null || $jamPulang === null) {
            return 0;
        }

        return max(0, min($jamPulang - $jamMasuk, self::MAKS_LEMBUR_LIBUR));
    }

    public static function jamKeMenit(mixed $nilai): int
    {
        if (preg_match('/^\s*(\d{1,3}):(\d{2})/', (string) $nilai, $m)) {
            return ((int) $m[1]) * 60 + (int) $m[2];
        }

        return 0;
    }

    public static function formatJam(int $menit): string
    {
        return sprintf('%02d:%02d', intdiv($menit, 60), $menit % 60);
    }

    public static function isDailyFormat(array $firstRow): bool
    {
        foreach ($firstRow as $key => $value) {
            if (preg_match('/^\d{2}\s+[a-z]{3}$/i', (string) $key)) {
                return true;
            }
        }

        return false;
    }

    public static function extractPeriodeFromHeaders(array $firstRow): ?array
    {
        foreach ($firstRow as $key => $value) {
            if (preg_match('/^\d{2}\s+([a-z]{3})$/i', (string) $key, $matches)) {
                $monthMap = [
                    'jan' => 1, 'feb' => 2, 'mar' => 3, 'apr' => 4,
                    'mei' => 5, 'jun' => 6, 'jul' => 7, 'agu' => 8,
                    'sep' => 9, 'okt' => 10, 'nov' => 11, 'des' => 12,
                    'may' => 5, 'aug' => 8, 'oct' => 10, 'dec' => 12,
                ];

                $monthLower = strtolower($matches[1]);
                if (! isset($monthMap[$monthLower])) {
                    continue;
                }

                $month = $monthMap[$monthLower];
                $year = now()->year;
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

    public static function calculateSummary(array $row, array $periodeInfo, bool $isTendik = false): array
    {
        $year = $periodeInfo['year'];
        $month = $periodeInfo['month'];
        $daysInMonth = Carbon::create($year, $month, 1)->daysInMonth;

        $hadir = 0;
        $alfa = 0;
        $cuti = 0;
        $izin = 0;
        $sakit = 0;
        $tugasDinas = 0;
        $off = 0;
        $kosong = 0;

        $tl = [0, 0, 0, 0, 0, 0];
        $psw = [0, 0, 0, 0, 0, 0];
        $totalMenitTerlambat = 0;
        $totalMenitPulangCepat = 0;
        $dailyCells = [];
        $tanpaJamPulang = [];
        $lemburNormal = 0;
        $lemburLibur = 0;

        $hariKerja = 0;
        for ($day = 1; $day <= $daysInMonth; $day++) {
            $dow = Carbon::create($year, $month, $day)->dayOfWeek;
            if ($dow !== 0 && $dow !== 6) {
                $hariKerja++;
            }
        }

        foreach ($row as $key => $value) {
            if (! preg_match('/^(\d{2})\s+([a-z]{3})$/i', (string) $key, $matches)) {
                continue;
            }
            $day = (int) $matches[1];
            if ($day < 1 || $day > $daysInMonth) {
                continue;
            }

            $rawValue = trim((string) $value);
            $dailyCells[(string) $key] = $rawValue;

            $dow = Carbon::create($year, $month, $day)->dayOfWeek;
            $status = self::parseAttendanceStatus($rawValue);
            $akhirPekan = $dow === 0 || $dow === 6;

            if ($isTendik) {
                [$jamMasuk, $jamPulang] = self::extractInOutTimes($rawValue);
                if ($akhirPekan || $status === 'OFF' || $status === 'LIBUR') {
                    $lemburLibur += self::menitLemburLibur($jamMasuk, $jamPulang);
                } else {
                    $lemburNormal += self::menitLemburHarian($jamPulang);
                }
            }

            if ($akhirPekan) {
                continue;
            }

            switch ($status) {
                case 'H':
                    $hadir++;
                    break;
                case 'TD':
                    $alfa++;
                    break;
                case 'DL':
                    $hadir++;
                    $tugasDinas++;
                    break;
                case 'TL':
                    $hadir++;
                    if ($isTendik) {
                        $tl[0]++;
                    }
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
                default:
                    $kosong++;
                    break;
            }

            if ($isTendik && in_array($status, ['H', 'TL'], true)) {
                [$inTime, $outTime] = self::extractInOutTimes($rawValue);

                if ($inTime !== null) {
                    $lateMin = $inTime - (7 * 60 + 30);
                    if ($lateMin > 0) {
                        $digantiHariSama = ($lateMin <= 60 && $outTime !== null && $outTime >= (16 * 60 + $lateMin));
                        if (! $digantiHariSama) {
                            $totalMenitTerlambat += $lateMin;
                            if ($lateMin <= 60) {
                                $tl[0]++;
                            } elseif ($lateMin <= 75) {
                                $tl[1]++;
                            } elseif ($lateMin <= 90) {
                                $tl[2]++;
                            } elseif ($lateMin <= 105) {
                                $tl[3]++;
                            } elseif ($lateMin <= 120) {
                                $tl[4]++;
                            } else {
                                $tl[5]++;
                            }
                        }
                    }
                }

                if ($outTime === null && self::tanpaJamPulang($rawValue)) {
                    $tanpaJamPulang[] = Carbon::create($year, $month, $day)->format('Y-m-d');
                }

                if ($outTime !== null) {
                    $earlyMin = (16 * 60) - $outTime;
                    if ($earlyMin > 0) {
                        $totalMenitPulangCepat += $earlyMin;
                        if ($earlyMin <= 60) {
                            $psw[0]++;
                        } elseif ($earlyMin <= 75) {
                            $psw[1]++;
                        } elseif ($earlyMin <= 90) {
                            $psw[2]++;
                        } elseif ($earlyMin <= 105) {
                            $psw[3]++;
                        } elseif ($earlyMin <= 120) {
                            $psw[4]++;
                        } else {
                            $psw[5]++;
                        }
                    }
                }
            }
        }

        $tidakHadir = $alfa;
        $totalCuti = $cuti + $izin + $sakit;

        return [
            'hari_kerja' => $hariKerja,
            'hadir' => $hadir,
            'tidak_hadir' => $tidakHadir,
            'alfa' => $alfa,
            'cuti' => $cuti,
            'izin' => $izin,
            'sakit' => $sakit,
            'tugas_kedinasan' => $tugasDinas,
            'off' => $off,
            'kosong' => $kosong,
            'tl' => $tl,
            'psw' => $psw,
            'menit_terlambat' => $totalMenitTerlambat,
            'menit_pulang_cepat' => $totalMenitPulangCepat,
            'menit_lembur_normal' => $lemburNormal,
            'menit_lembur_libur' => $lemburLibur,
            'jam_masuk' => null,
            'jam_pulang' => null,
            'daily_cells' => $dailyCells,
            'tanpa_jam_pulang' => $tanpaJamPulang,
            'is_complete' => ($hadir + $tidakHadir + $totalCuti + $off) >= $hariKerja,
        ];
    }

    public static function tanpaJamPulang(string $value): bool
    {
        return preg_match('/\bIN\s+\d{1,2}:\d{2}/i', $value) === 1
            && preg_match('/\bOUT\s+\d{1,2}:\d{2}/i', $value) !== 1;
    }

    private static function extractInOutTimes(string $value): array
    {
        $inMin = null;
        $outMin = null;

        if (preg_match('/IN\s+(\d{1,2}):(\d{2})/i', $value, $m)) {
            $inMin = ((int) $m[1]) * 60 + (int) $m[2];
        } elseif (preg_match('/^\s*(\d{1,2}):(\d{2})\s*$/', $value, $m)) {
            $inMin = ((int) $m[1]) * 60 + (int) $m[2];
        }

        if (preg_match('/OUT\s+(\d{1,2}):(\d{2})/i', $value, $m)) {
            $outMin = ((int) $m[1]) * 60 + (int) $m[2];
        }

        return [$inMin, $outMin];
    }

    private static function minutesToTime(int $minutes): string
    {
        $h = intdiv($minutes, 60);
        $m = $minutes % 60;

        return sprintf('%02d:%02d:00', $h, $m);
    }

    public static function parseAttendanceStatus(string $value): string
    {
        $value = trim($value);
        if ($value === '' || $value === '-') {
            return '';
        }

        if (preg_match('/^OFF\b/i', $value)) {
            return 'OFF';
        }
        if (preg_match('/^([HACIS])\(/i', $value, $matches)) {
            return strtoupper($matches[1]);
        }

        if (preg_match('/^\d{1,2}:\d{2}$/', $value)) {
            return 'H';
        }

        $upper = strtoupper(preg_replace('/\s+/', ' ', $value));
        if ($upper === 'WFH H' || str_starts_with($upper, 'WFH H') || str_starts_with($upper, 'WFO H')) {
            return 'H';
        }
        if (in_array($upper, ['TD', 'TL', 'DL'], true)) {
            return $upper;
        }
        if (in_array($upper, ['H', 'A', 'C', 'I', 'S', 'OFF', 'LIBUR'], true)) {
            return $upper;
        }

        if (preg_match('/^(H|TL|TD|DL|A|C|I|S)\s+(IN|OUT)\b/i', $value, $matches)) {
            return strtoupper($matches[1]);
        }

        return '';
    }
}
