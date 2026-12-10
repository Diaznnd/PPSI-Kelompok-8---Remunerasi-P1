<?php

namespace Tests\Unit;

use App\Services\DailyAttendanceParser;
use Tests\TestCase;

class DailyAttendanceParserTest extends TestCase
{
    /** @var array{month: int, year: int} */
    private array $november2026 = ['month' => 11, 'year' => 2026];

    public function test_td_dihitung_tidak_datang_dan_dl_dihitung_hadir_dinas(): void
    {
        // 2–4 November 2026 = Senin–Rabu
        $summary = DailyAttendanceParser::calculateSummary([
            '02 Nov' => 'TD',
            '03 Nov' => 'DL',
            '04 Nov' => 'H',
        ], $this->november2026);

        $this->assertSame(1, $summary['alfa']);
        $this->assertSame(2, $summary['hadir']);
        $this->assertSame(1, $summary['tugas_kedinasan']);
    }

    public function test_tendik_tanpa_jam_pulang_hanya_ditandai_tanpa_potongan_psw(): void
    {
        $summary = DailyAttendanceParser::calculateSummary([
            '02 Nov' => "H(1X)\nWFO\nIN 07:20\nOUT 16:05",
            '03 Nov' => "H(1X)\nWFH\nIN 07:25",
        ], $this->november2026, true);

        $this->assertSame(['2026-11-03'], $summary['tanpa_jam_pulang']);
        $this->assertSame(0, array_sum($summary['psw']));
    }

    public function test_sel_jam_tunggal_format_v2_tidak_ditandai_tanpa_jam_pulang(): void
    {
        $summary = DailyAttendanceParser::calculateSummary([
            '02 Nov' => '06:43',
        ], $this->november2026, true);

        $this->assertSame([], $summary['tanpa_jam_pulang']);
        $this->assertSame(0, $summary['psw'][5]);
    }

    public function test_header_bulan_bahasa_inggris_dikenali(): void
    {
        $periode = DailyAttendanceParser::extractPeriodeFromHeaders(['NIP' => '1', '01 Dec' => 'H']);

        $this->assertSame(12, $periode['month']);
    }
}
