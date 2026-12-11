<?php

namespace Tests\Unit;

use App\Services\KalkulatorP1;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Unit test engine kalkulasi P1 (aktivitas 22 / issue #35).
 *
 * Bagian pertama mencocokkan hasil engine dengan lembar acuan hitung manual 10 pegawai sampel
 * (dokumen-luaran/dokumen/backend/ACUAN_HITUNG_MANUAL_10_PEGAWAI_L0.md, periode Oktober 2026, 22 hari kerja,
 * PIR Rp 3.000, P1 40%). Bagian kedua menguji aturan khusus engine per pasal.
 */
class KalkulatorP1Test extends TestCase
{
    private const PIR = 3000;

    private function engine(array $param = [], array $ambang = []): KalkulatorP1
    {
        return new KalkulatorP1($param, $ambang);
    }

    /**
     * @return array<string, array{0: array<string, mixed>, 1: float, 2: float, 3: float}>
     *                                                                                     [input, P1 gross, total pengurangan, P1 bruto]
     */
    public static function sampelHitungManual(): array
    {
        $hk = ['hari_kerja' => 22];

        return [
            '1 Rina – Lektor Kepala G11, cuti sakit 1 hari (1%)' => [
                ['poin' => 2095, 'status' => 'PNS', 'presensi' => $hk + ['cuti_sakit' => 1]],
                2514000, 25140, 2488860,
            ],
            '2 Andi – Pranata Komputer G8, tanpa potongan' => [
                ['poin' => 1312, 'status' => 'PNS', 'presensi' => $hk],
                1574400, 0, 1574400,
            ],
            '3 Siti – Lektor G10, 13/22 hari alfa (> 50%) → Rp 0' => [
                ['poin' => 1744, 'status' => 'PNS', 'presensi' => $hk + ['alfa' => 13]],
                2092800, 2092800, 0,
            ],
            '4 Budi – Lektor Kepala G11, hukdis sedang 25% + 2 hari alfa 10%' => [
                ['poin' => 2095, 'status' => 'PNS', 'presensi' => $hk + ['alfa' => 2], 'hukdis' => ['persen' => 25, 'jenis' => 'Penundaan kenaikan gaji berkala']],
                2514000, 879900, 1634100,
            ],
            '5 Sri – Pengelola Data G6, CPT-PTNBH 80%' => [
                ['poin' => 997, 'status' => 'CPT-PTNBH', 'presensi' => $hk],
                1196400, 239280, 957120,
            ],
            '6 Fikri – Asisten Ahli G9, PNS tanpa potongan' => [
                ['poin' => 1453, 'status' => 'PNS', 'presensi' => $hk],
                1743600, 0, 1743600,
            ],
            '7 Nadia – Pranata Komputer G8, CPNS 80% + cuti tahunan (0%)' => [
                ['poin' => 1312, 'status' => 'CPNS', 'presensi' => $hk],
                1574400, 314880, 1259520,
            ],
            '8 Ricky – Lektor G10, CPT-PTNBH 80%' => [
                ['poin' => 1744, 'status' => 'CPT-PTNBH', 'presensi' => $hk],
                2092800, 418560, 1674240,
            ],
            '9 Dewi – Analis Kepegawaian G8, cuti alasan penting 1 hari (3%)' => [
                ['poin' => 1312, 'status' => 'PNS', 'presensi' => $hk + ['cuti_alasan_penting' => 1]],
                1574400, 47232, 1527168,
            ],
            '10 Rudi – Lektor G9, Tugas Belajar 60%' => [
                ['poin' => 1453, 'status' => 'PNS', 'tugas_belajar' => true, 'presensi' => $hk],
                1743600, 697440, 1046160,
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $sampel
     */
    private function hitungSampel(KalkulatorP1 $engine, array $sampel): array
    {
        $nilai = $engine->nilaiJabatan('Jabatan Uji', null, (float) $sampel['poin']);

        return $engine->hitung([
            'nilai_jabatan' => $nilai['nilai_jabatan'],
            'status' => $sampel['status'],
            'tugas_belajar' => $sampel['tugas_belajar'] ?? false,
            'presensi' => $sampel['presensi'],
            'hukdis' => $sampel['hukdis'] ?? null,
        ]);
    }

    /**
     * @param  array<string, mixed>  $sampel
     */
    #[DataProvider('sampelHitungManual')]
    public function test_cocok_dengan_hitung_manual_10_pegawai_sampel(array $sampel, float $gross, float $pengurangan, float $bruto): void
    {
        $hasil = $this->hitungSampel($this->engine(), $sampel);

        $this->assertEquals($sampel['poin'] * self::PIR, $hasil['nilai_jabatan']);
        $this->assertEquals($gross, $hasil['p1_gross']);
        $this->assertEquals($pengurangan, $hasil['total_pengurangan_rp']);
        $this->assertEquals($bruto, $hasil['p1_bruto']);
    }

    public function test_total_rekapitulasi_10_pegawai_sampel_sesuai_acuan(): void
    {
        $engine = $this->engine();
        $totalBruto = 0;
        $totalHadir = 0;
        $totalHukdis = 0;

        foreach (self::sampelHitungManual() as [$sampel]) {
            $hasil = $this->hitungSampel($engine, $sampel);
            $totalBruto += $hasil['p1_bruto'];
            // Acuan: potongan kehadiran pegawai > 50% dicatat sebesar seluruh P1-nya
            $totalHadir += $hasil['rem_nol'] ? $hasil['p1_gross'] : $hasil['pengurangan_hadir_rp'];
            $totalHukdis += $hasil['potong_disiplin_rp'];
        }

        $this->assertEquals(13905168, $totalBruto);
        $this->assertEquals(2416572, $totalHadir);
        $this->assertEquals(628500, $totalHukdis);
    }

    public function test_tarif_terlambat_dan_pulang_sebelum_waktunya_tl1_sampai_tl6(): void
    {
        $hasil = $this->engine()->hitung([
            'nilai_jabatan' => 5232000,
            'status' => 'PNS',
            'presensi' => ['hari_kerja' => 22, 'tl' => [1, 1, 1, 1, 1, 1], 'psw' => [2, 0, 0, 0, 0, 1]],
        ]);

        // TL: 0,25+0,5+1+1,5+2+2,5 = 7,75%; PSW: 2×0,25 + 2,5 = 3%
        $this->assertEquals(7.75, $hasil['rincian']['persen_tl']);
        $this->assertEquals(3.0, $hasil['rincian']['persen_psw']);
        $this->assertEquals(round(2092800 * 10.75 / 100), $hasil['pengurangan_hadir_rp']);
    }

    public function test_tarif_seluruh_jenis_cuti_tabel_2_1(): void
    {
        $hasil = $this->engine()->hitung([
            'nilai_jabatan' => 5232000,
            'status' => 'PNS',
            'presensi' => [
                'hari_kerja' => 22,
                'cuti_sakit' => 1,
                'cuti_bersalin_1_2' => 1,
                'cuti_bersalin_3' => 1,
                'cuti_bersalin_4_plus' => 1,
                'cuti_alasan_penting' => 1,
                'izin' => 1,
                'cuti_besar' => 1,
                'alfa' => 1,
            ],
        ]);

        // 1 + 1 + 2 + 3 + 3 + 3 + 1,5 + 5 = 19,5% (8/22 hari = 36% < 50%)
        $this->assertEquals(19.5, $hasil['persen_potong_hadir']);
        $this->assertFalse($hasil['rem_nol']);
    }

    public function test_ambang_ketidakhadiran_tepat_50_persen_masih_dibayar(): void
    {
        $hasil = $this->engine()->hitung([
            'nilai_jabatan' => 5232000,
            'status' => 'PNS',
            'presensi' => ['hari_kerja' => 22, 'cuti_sakit' => 11],
        ]);

        $this->assertFalse($hasil['rem_nol']);
        $this->assertEquals(2092800 - round(2092800 * 0.11), $hasil['p1_bruto']);
    }

    public function test_jenis_ketidakhadiran_yang_dikecualikan_upt_tidak_dihitung_ke_ambang(): void
    {
        $input = [
            'nilai_jabatan' => 5232000,
            'status' => 'PNS',
            'presensi' => ['hari_kerja' => 22, 'cuti_bersalin_1_2' => 15],
        ];

        $this->assertTrue($this->engine()->hitung($input)['rem_nol']);

        $dikecualikan = $this->engine([], ['POTONGAN_CUTI_BERSALIN_1_2' => false])->hitung($input);
        $this->assertFalse($dikecualikan['rem_nol']);
        $this->assertEquals(2092800 - round(2092800 * 0.15), $dikecualikan['p1_bruto']);
    }

    public function test_ptt_bukan_penerima_p1(): void
    {
        $hasil = $this->engine()->hitung(['nilai_jabatan' => 2991000, 'status' => 'PTT']);

        $this->assertTrue($hasil['rem_nol']);
        $this->assertSame(0, $hasil['p1_bruto']);
        $this->assertSame(0.0, $hasil['persen_status']);
        $this->assertStringContainsString('PTT', $hasil['alasan_nol']);
    }

    public function test_pegawai_tetap_ptnbh_dibayar_penuh(): void
    {
        $hasil = $this->engine()->hitung(['nilai_jabatan' => 2991000, 'status' => 'PT']);

        $this->assertEquals(1196400, $hasil['p1_bruto']);
        $this->assertSame('PT (100%)', $hasil['pengali_status']);
    }

    public function test_tugas_belajar_menggantikan_faktor_cpns_tidak_ditumpuk(): void
    {
        $hasil = $this->engine()->hitung(['nilai_jabatan' => 4359000, 'status' => 'CPNS', 'tugas_belajar' => true]);

        $this->assertTrue($hasil['rincian']['is_tubel']);
        $this->assertFalse($hasil['rincian']['is_cpns']);
        $this->assertEquals(60.0, $hasil['persen_status']);
        $this->assertEquals(1046160, $hasil['p1_bruto']);
    }

    public function test_kepala_subbagian_memakai_grade_8_s(): void
    {
        $nilai = $this->engine()->nilaiJabatan('Kepala Subbagian Umum', 'Grade 9', 1453);

        $this->assertTrue($nilai['is_kasubbag']);
        $this->assertSame('8-S', $nilai['grade_kode']);
        $this->assertEquals(3936000, $nilai['nilai_jabatan']);
    }

    public function test_nilai_grade_rupiah_tidak_dikali_pir(): void
    {
        $this->assertEquals(5232000, $this->engine()->nilaiJabatan('Lektor', 'Grade 10', 5232000)['nilai_jabatan']);
        $this->assertEquals(5232000, $this->engine()->nilaiJabatan('Lektor', 'Grade 10', 1744)['nilai_jabatan']);
    }

    public function test_pir_dan_persen_p1_mengikuti_parameter(): void
    {
        $hasil = $this->engine(['PIR' => 3500, 'PERSEN_P1' => 30])->hitung([
            'nilai_jabatan' => $this->engine(['PIR' => 3500])->nilaiJabatan('Lektor', null, 1744)['nilai_jabatan'],
            'status' => 'PNS',
        ]);

        $this->assertEquals(1744 * 3500, $hasil['nilai_jabatan']);
        $this->assertEquals(round(1744 * 3500 * 0.30), $hasil['p1_gross']);
    }

    /**
     * @return array<string, array{0: mixed, 1: float}>
     */
    public static function tabelCapaianSkp(): array
    {
        return [
            'tanpa nilai' => [null, 100],
            '95' => [95, 100],
            '87' => [87, 95],
            '82' => ['82', 90],
            '77' => [77, 85],
            '72' => [72, 80],
            '67' => [67, 75],
            '62' => [62, 70],
            '57' => [57, 65],
            '50' => [50, 50],
            '49' => [49, 0],
            'predikat baik' => ['Baik', 100],
            'predikat cukup' => ['Cukup', 85],
            'predikat kurang' => ['Kurang', 50],
        ];
    }

    #[DataProvider('tabelCapaianSkp')]
    public function test_penyetaraan_capaian_skp(mixed $skp, float $capaian): void
    {
        $this->assertEquals($capaian, $this->engine()->capaianSkp($skp)['capaian']);
    }

    public function test_skp_di_bawah_syarat_minimum_tidak_dibayar(): void
    {
        $hasil = $this->engine()->hitung(['nilai_jabatan' => 5232000, 'status' => 'PNS', 'skp' => 40]);

        $this->assertTrue($hasil['rem_nol']);
        $this->assertSame(0, $hasil['p1_bruto']);
    }

    public function test_skp_capaian_mengurangi_p1(): void
    {
        $hasil = $this->engine()->hitung(['nilai_jabatan' => 5232000, 'status' => 'PNS', 'skp' => 72]);

        $this->assertEquals(round(2092800 * 0.20), $hasil['rincian']['skp_pengurangan_rp']);
        $this->assertEquals(2092800 - round(2092800 * 0.20), $hasil['p1_bruto']);
    }

    public function test_hukdis_berat_100_persen_tidak_dibayar(): void
    {
        $hasil = $this->engine()->hitung([
            'nilai_jabatan' => 5232000,
            'status' => 'PNS',
            'hukdis' => ['persen' => 100, 'jenis' => 'Pemberhentian'],
        ]);

        $this->assertTrue($hasil['rem_nol']);
        $this->assertSame(0, $hasil['p1_bruto']);
        $this->assertStringContainsString('Berat', $hasil['alasan_nol']);
    }

    public function test_hukdis_penurunan_jabatan_tanpa_potongan_persen(): void
    {
        $hasil = $this->engine()->hitung([
            'nilai_jabatan' => 4359000,
            'status' => 'PNS',
            'hukdis' => ['persen' => 0, 'perubahan_jabatan' => true, 'jenis' => 'Penurunan jabatan', 'jabatan_tujuan' => 'Asisten Ahli'],
        ]);

        $this->assertFalse($hasil['rem_nol']);
        $this->assertEquals(1743600, $hasil['p1_bruto']);
        $this->assertStringContainsString('Asisten Ahli', $hasil['rincian']['hukdis_keterangan']);
    }

    public function test_hari_kerja_kosong_memakai_22_hari(): void
    {
        $hasil = $this->engine()->hitung(['nilai_jabatan' => 5232000, 'status' => 'PNS', 'presensi' => ['alfa' => 12]]);

        $this->assertEquals(22, $hasil['hari_kerja']);
        $this->assertTrue($hasil['rem_nol']);
    }

    public function test_bruto_tidak_pernah_negatif(): void
    {
        $hasil = $this->engine()->hitung([
            'nilai_jabatan' => 5232000,
            'status' => 'CPNS',
            'skp' => 52,
            'presensi' => ['hari_kerja' => 22, 'tl' => [0, 0, 0, 0, 0, 10], 'psw' => [0, 0, 0, 0, 0, 10]],
            'hukdis' => ['persen' => 25, 'jenis' => 'Sedang'],
        ]);

        $this->assertSame(0.0, (float) $hasil['p1_bruto']);
        $this->assertGreaterThan($hasil['p1_gross'], $hasil['total_pengurangan_rp']);
    }
}
