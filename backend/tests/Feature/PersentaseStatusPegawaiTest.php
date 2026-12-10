<?php

namespace Tests\Feature;

use App\Exports\RekapitulasiPenguranganExport;
use App\Models\Akun;
use App\Models\Grade;
use App\Models\HasilPerhitungan;
use App\Models\Jabatan;
use App\Models\Pegawai;
use App\Models\PresensiBulanan;
use App\Models\PresensiReport;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Peraturan Rektor (Pedoman Remunerasi Bab II 2.1): P1 PNS 100%, CPNS & CPT-PTNBH 80%,
 * Tugas Belajar meninggalkan tugas 60%, PTT bukan penerima P1.
 */
class PersentaseStatusPegawaiTest extends TestCase
{
    use DatabaseTransactions;

    private UnitKerja $unit;

    private string $periode = '2026-11';

    protected function setUp(): void
    {
        parent::setUp();
        $this->unit = UnitKerja::create(['nama' => 'Unit Uji Status '.uniqid(), 'jenis' => 'Fakultas', 'aktif' => true]);
    }

    private function pegawai(string $status, string $tugasBelajar = 'aktif'): Pegawai
    {
        $grade = Grade::create(['kode_grade' => 'UJI-'.uniqid(), 'nilai' => 5000000, 'aktif' => true]);
        $jabatan = Jabatan::create(['nama_jabatan' => 'Jabatan Uji '.uniqid(), 'kategori' => 'tendik_fungsional_pelaksana', 'kode_id' => $grade->id]);

        return Pegawai::create([
            'NIP' => '1988'.random_int(10000000000000, 99999999999999),
            'nama' => "Pegawai {$status}",
            'unit_id' => $this->unit->id,
            'jenis' => 'Tendik',
            'status_kepegawaian' => $status,
            'status_tugas_belajar' => $tugasBelajar,
            'status_skp' => '100',
            'aktif' => true,
            'jabatan_id' => $jabatan->id,
        ]);
    }

    public function test_potongan_status_pegawai_mengikuti_peraturan_rektor(): void
    {
        $pegawai = [
            'pns' => $this->pegawai('PNS'),
            'pt' => $this->pegawai('PT'),
            'cpns' => $this->pegawai('CPNS'),
            'cpt' => $this->pegawai('CPT'),
            'tubel' => $this->pegawai('PNS', 'tugas_belajar'),
            'cpns_tubel' => $this->pegawai('CPNS', 'tugas_belajar'),
            'ptt' => $this->pegawai('PTT'),
        ];

        $report = PresensiReport::create([
            'unit_id' => $this->unit->id,
            'jenis_pegawai' => 'Tendik',
            'nama_file' => 'uji.xlsx',
            'status' => 'valid',
            'status_approval' => 'disetujui',
            'siap_perhitungan' => true,
            'periode' => $this->periode,
            'dimpor_at' => now(),
        ]);
        foreach ($pegawai as $p) {
            PresensiBulanan::create(['presensi_report_id' => $report->id, 'NIP' => $p->NIP, 'hari_kerja' => 21, 'hadir' => 21, 'tidak_hadir' => 0]);
        }

        $akun = Akun::create(['username' => 'bdh-'.uniqid(), 'password' => bcrypt('x'), 'peran' => 'bendahara', 'aktif' => true]);
        RoleUnit::create(['role_id' => $akun->id, 'unit_id' => $this->unit->id, 'peran' => 'bendahara', 'aktif' => true]);
        Sanctum::actingAs($akun, ['*']);

        $this->postJson('/api/bendahara/hitung', ['periode' => $this->periode])->assertSuccessful();

        $hasil = fn (string $kunci): HasilPerhitungan => HasilPerhitungan::where('NIP', $pegawai[$kunci]->NIP)->where('periode', $this->periode)->firstOrFail();
        $dibayar = fn (string $kunci): float => round((float) $hasil($kunci)->p1_setelah_potongan / (float) $hasil($kunci)->p1_gross * 100, 2);

        $this->assertSame(100.0, $dibayar('pns'));
        $this->assertSame(100.0, $dibayar('pt'));
        $this->assertSame(80.0, $dibayar('cpns'));
        $this->assertSame(80.0, $dibayar('cpt'));
        $this->assertSame(60.0, $dibayar('tubel'));
        $this->assertSame(60.0, $dibayar('cpns_tubel'), 'Status tugas belajar tidak ditumpuk dengan potongan CPNS.');
        $this->assertSame(0.0, $dibayar('ptt'));

        $this->assertTrue($hasil('cpt')->rincian_potongan['is_cpt']);
        $this->assertFalse($hasil('cpt')->rincian_potongan['is_cpns']);
        $this->assertTrue($hasil('ptt')->rincian_potongan['is_ptt']);

        // Excel amprah: kolom status pegawai lengkap sebelum Total Pengurangan, dengan persentase resmi
        $sheet = (new RekapitulasiPenguranganExport(HasilPerhitungan::where('periode', $this->periode)->whereIn('NIP', collect($pegawai)->pluck('NIP'))->get(), $this->unit->nama, $this->periode))
            ->buildSpreadsheet()
            ->getSheetByName('PNS-PENGURANGAN');

        $this->assertSame(
            ['CPNS', 'CPT-PTNBH', 'Tugas Belajar', 'PTT (Non-Penerima P1)', 'Total Pengurangan', 'Jumlah Bruto'],
            [$sheet->getCell('AX3')->getValue(), $sheet->getCell('AY3')->getValue(), $sheet->getCell('AZ3')->getValue(), $sheet->getCell('BA3')->getValue(), $sheet->getCell('BB2')->getValue(), $sheet->getCell('BC2')->getValue()]
        );
        $this->assertEquals([0.2, 0.2, 0.4, 1.0], [$sheet->getCell('AX4')->getValue(), $sheet->getCell('AY4')->getValue(), $sheet->getCell('AZ4')->getValue(), $sheet->getCell('BA4')->getValue()]);
    }
}
