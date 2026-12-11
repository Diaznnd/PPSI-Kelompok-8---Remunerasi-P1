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

    public function test_lembur_tendik_dihitung_setelah_jam_16_maksimal_4_jam_per_hari(): void
    {
        // 2–5 Nov 2026 = Senin–Kamis, 7 Nov = Sabtu
        $summary = DailyAttendanceParser::calculateSummary([
            '02 Nov' => "H(4X)\nWFO\nIN 07:02\nOUT 18:34",
            '03 Nov' => "H(4X)\nWFO\nIN 07:18\nOUT 21:01",
            '04 Nov' => "H(4X)\nWFO\nIN 07:30\nOUT 15:45",
            '05 Nov' => "H(3X)\nWFO\nIN 07:27",
            '07 Nov' => "OFF(2X)\nWFO\nIN 09:00\nOUT 17:00",
        ], $this->november2026, true);

        $this->assertSame(154 + 240, $summary['menit_lembur_normal']);
        // Sabtu 09:00–17:00 = 8 jam lembur hari libur
        $this->assertSame(480, $summary['menit_lembur_libur']);
    }

    public function test_lembur_hari_libur_maksimal_8_jam(): void
    {
        // 8 Nov 2026 = Minggu, 06:30–19:00 = 12,5 jam → tetap 8 jam
        $summary = DailyAttendanceParser::calculateSummary([
            '08 Nov' => "OFF(2X)\nWFO\nIN 06:30\nOUT 19:00",
        ], $this->november2026, true);

        $this->assertSame(480, $summary['menit_lembur_libur']);
        $this->assertSame(0, $summary['menit_lembur_normal']);
    }

    public function test_dosen_tidak_dihitung_lembur(): void
    {
        $summary = DailyAttendanceParser::calculateSummary([
            '02 Nov' => "H\nIN 07:30\nOUT 19:00",
        ], $this->november2026);

        $this->assertSame(0, $summary['menit_lembur_normal']);
    }

    public function test_konversi_jam_lembur_rekap_myunand(): void
    {
        $this->assertSame(612, DailyAttendanceParser::jamKeMenit('10:12'));
        $this->assertSame(0, DailyAttendanceParser::jamKeMenit('-'));
        $this->assertSame('10:12', DailyAttendanceParser::formatJam(612));
    }
}
