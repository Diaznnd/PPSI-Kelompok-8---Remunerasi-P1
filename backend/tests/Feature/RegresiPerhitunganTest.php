<?php

namespace Tests\Feature;

use App\Models\Akun;
use App\Models\Grade;
use App\Models\HasilPerhitungan;
use App\Models\Jabatan;
use App\Models\ParameterRemunerasi;
use App\Models\Pegawai;
use App\Models\PengajuanP1;
use App\Models\PresensiBulanan;
use App\Models\PresensiReport;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Regression test modul perhitungan P1 (aktivitas 25 / issue #38).
 * Setiap test mengunci perilaku yang pernah salah atau mudah rusak saat engine diubah.
 */
class RegresiPerhitunganTest extends TestCase
{
    use DatabaseTransactions;

    private const PERIODE = '2026-11';

    private UnitKerja $unit;

    private PresensiReport $report;

    protected function setUp(): void
    {
        parent::setUp();
        $this->unit = UnitKerja::create(['nama' => 'Unit Regresi '.uniqid(), 'jenis' => 'Fakultas', 'aktif' => true]);
        $this->report = PresensiReport::create([
            'unit_id' => $this->unit->id,
            'jenis_pegawai' => 'Tendik',
            'nama_file' => 'uji.xlsx',
            'status' => 'valid',
            'status_approval' => 'disetujui',
            'siap_perhitungan' => true,
            'periode' => self::PERIODE,
            'dimpor_at' => now(),
        ]);

        $akun = Akun::create(['username' => 'bdh-'.uniqid(), 'password' => bcrypt('x'), 'peran' => 'bendahara', 'aktif' => true]);
        RoleUnit::create(['role_id' => $akun->id, 'unit_id' => $this->unit->id, 'peran' => 'bendahara', 'aktif' => true]);
        Sanctum::actingAs($akun);
    }

    /**
     * @param  array<string, mixed>  $presensi
     */
    private function pegawai(array $presensi = [], bool $aktif = true, string $namaJabatan = 'Pranata Uji', int $poin = 1312): Pegawai
    {
        $grade = Grade::create(['kode_grade' => 'UJI-'.uniqid(), 'nilai' => $poin, 'aktif' => true]);
        $jabatan = Jabatan::create(['nama_jabatan' => $namaJabatan.' '.uniqid(), 'kategori' => 'tendik_fungsional_pelaksana', 'kode_id' => $grade->id]);
        $pegawai = Pegawai::create([
            'NIP' => '1991'.random_int(10000000000000, 99999999999999),
            'nama' => 'Pegawai Regresi',
            'unit_id' => $this->unit->id,
            'jenis' => 'Tendik',
            'status_kepegawaian' => 'PNS',
            'status_tugas_belajar' => 'aktif',
            'status_skp' => '100',
            'aktif' => $aktif,
            'jabatan_id' => $jabatan->id,
        ]);
        PresensiBulanan::create($presensi + [
            'presensi_report_id' => $this->report->id,
            'NIP' => $pegawai->NIP,
            'hari_kerja' => 21,
            'hadir' => 21,
            'tidak_hadir' => 0,
        ]);

        return $pegawai;
    }

    private function hasil(Pegawai $pegawai): HasilPerhitungan
    {
        return HasilPerhitungan::where('NIP', $pegawai->NIP)->where('periode', self::PERIODE)->firstOrFail();
    }

    public function test_hitung_ulang_draft_menimpa_hasil_tanpa_duplikat_dan_total_konsisten(): void
    {
        $pegawai = $this->pegawai();
        $this->postJson('/api/bendahara/hitung', ['periode' => self::PERIODE])->assertSuccessful();

        // Koreksi presensi lalu hitung ulang
        PresensiBulanan::where('NIP', $pegawai->NIP)->update(['alfa' => 2, 'tidak_hadir' => 2, 'hadir' => 19]);
        $this->postJson('/api/bendahara/hitung', ['periode' => self::PERIODE])->assertSuccessful();

        $this->assertSame(1, HasilPerhitungan::where('NIP', $pegawai->NIP)->where('periode', self::PERIODE)->count());
        $this->assertSame(1, PengajuanP1::where('unit_id', $this->unit->id)->where('periode', self::PERIODE)->count());
        $this->assertEquals(1574400 - round(1574400 * 0.10), (float) $this->hasil($pegawai)->p1_setelah_potongan);

        $pengajuan = PengajuanP1::where('unit_id', $this->unit->id)->where('periode', self::PERIODE)->firstOrFail();
        $this->assertEquals(
            (float) HasilPerhitungan::where('pengajuan_id', $pengajuan->id)->sum('p1_setelah_potongan'),
            (float) $pengajuan->total_bruto
        );
    }

    public function test_pegawai_nonaktif_tidak_ikut_dihitung(): void
    {
        $aktif = $this->pegawai();
        $nonaktif = $this->pegawai(aktif: false);

        $this->postJson('/api/bendahara/hitung', ['periode' => self::PERIODE])
            ->assertSuccessful()
            ->assertJsonPath('ringkasan.total_pegawai', 1);

        $this->assertNotNull($this->hasil($aktif));
        $this->assertFalse(HasilPerhitungan::where('NIP', $nonaktif->NIP)->where('periode', self::PERIODE)->exists());
    }

    public function test_hasil_tersimpan_tidak_berubah_saat_parameter_diubah_setelahnya(): void
    {
        $pegawai = $this->pegawai();
        $this->postJson('/api/bendahara/hitung', ['periode' => self::PERIODE])->assertSuccessful();
        $sebelum = $this->hasil($pegawai)->only(['nilai_jabatan', 'pir', 'persen_p1', 'p1_gross', 'p1_setelah_potongan']);

        ParameterRemunerasi::where('kode', 'PIR')->update(['nilai' => 9999]);

        $this->assertEquals($sebelum, $this->hasil($pegawai)->refresh()->only(array_keys($sebelum)));
        $this->assertEquals(3000, (float) $sebelum['pir']);
    }

    public function test_tl_psw_dan_kepala_subbagian_dihitung_engine_yang_sama(): void
    {
        $kasubbag = $this->pegawai(['s1' => 2, 'pw6' => 1], namaJabatan: 'Kepala Subbagian Umum', poin: 1453);
        $this->postJson('/api/bendahara/hitung', ['periode' => self::PERIODE])->assertSuccessful();

        $hasil = $this->hasil($kasubbag);
        $this->assertEquals(3936000, (float) $hasil->nilai_jabatan, 'Kasubbag memakai Grade 8-S.');
        $this->assertSame('8-S', $hasil->rincian_potongan['grade_kode']);
        // 2 × TL.1 (0,25%) + 1 × PSW.6 (2,5%) = 3%
        $this->assertEquals(3.0, (float) $hasil->persen_potongan_hadir);
        $this->assertEquals(1574400 - round(1574400 * 0.03), (float) $hasil->p1_setelah_potongan);
    }

    public function test_jam_lembur_tidak_mempengaruhi_p1(): void
    {
        $biasa = $this->pegawai();
        $lembur = $this->pegawai(['menit_lembur_normal' => 600, 'menit_lembur_libur' => 480]);
        $this->postJson('/api/bendahara/hitung', ['periode' => self::PERIODE])->assertSuccessful();

        $this->assertEquals((float) $this->hasil($biasa)->p1_setelah_potongan, (float) $this->hasil($lembur)->p1_setelah_potongan);
    }
}
