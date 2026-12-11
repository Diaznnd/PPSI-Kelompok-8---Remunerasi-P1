<?php

namespace Tests\Feature;

use App\Models\Akun;
use App\Models\Amprah;
use App\Models\Grade;
use App\Models\HasilPerhitungan;
use App\Models\Jabatan;
use App\Models\Pegawai;
use App\Models\PengajuanP1;
use App\Models\PresensiBulanan;
use App\Models\PresensiReport;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Tests\TestCase;

/**
 * Integration test antarmodul (aktivitas 23 / issue #36):
 * impor presensi (Kepegawaian) → persetujuan PJ Unit → kalkulasi & pengajuan (Bendahara)
 * → verifikasi (Verifikator) → pengesahan & amprah (UPT) → slip P1 (Pegawai).
 *
 * Seluruh langkah melewati endpoint HTTP yang sama dengan frontend, dengan akun tiap peran.
 */
class AlurP1TerintegrasiTest extends TestCase
{
    use DatabaseTransactions;

    private const PERIODE = '2026-11';

    private UnitKerja $unit;

    /** @var array<string, Akun> */
    private array $akun = [];

    /** @var array<string, Pegawai> */
    private array $pegawai = [];

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-11 09:00:00');

        $this->unit = UnitKerja::create(['nama' => 'Fakultas Uji Integrasi '.uniqid(), 'jenis' => 'Fakultas', 'aktif' => true]);

        $this->pegawai = [
            'dosen' => $this->buatPegawai('Dosen Lektor Uji', 'Dosen', 'PNS', 1744),
            'tendik' => $this->buatPegawai('Tendik Pranata Uji', 'Tendik', 'PNS', 1312),
            'cpns' => $this->buatPegawai('Tendik CPNS Uji', 'Tendik', 'CPNS', 1312),
        ];

        foreach (['kepegawaian', 'penanggung_jawab', 'bendahara'] as $peran) {
            $this->akun[$peran] = $this->buatAkunUnit($peran);
        }
        // PJ Unit (Wakil Dekan) adalah dosen pada unit tersebut
        $this->akun['penanggung_jawab']->update(['NIP' => $this->pegawai['dosen']->NIP]);
        $this->akun['verifikator'] = Akun::where('username', 'verifikator')->firstOrFail();
        $this->akun['upt'] = Akun::where('username', 'upt')->firstOrFail();
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function buatPegawai(string $nama, string $jenis, string $status, int $poin): Pegawai
    {
        $grade = Grade::create(['kode_grade' => 'UJI-'.uniqid(), 'nilai' => $poin, 'aktif' => true]);
        $jabatan = Jabatan::create([
            'nama_jabatan' => "Jabatan {$nama}",
            'kategori' => $jenis === 'Dosen' ? 'dosen_fungsional' : 'tendik_fungsional_pelaksana',
            'kode_id' => $grade->id,
        ]);

        return Pegawai::create([
            'NIP' => '1990'.random_int(10000000000000, 99999999999999),
            'nama' => $nama,
            'unit_id' => $this->unit->id,
            'jenis' => $jenis,
            'status_kepegawaian' => $status,
            'status_tugas_belajar' => 'aktif',
            'status_skp' => '100',
            'aktif' => true,
            'jabatan_id' => $jabatan->id,
        ]);
    }

    private function buatAkunUnit(string $peran): Akun
    {
        $akun = Akun::create(['username' => "{$peran}-".uniqid(), 'password' => bcrypt('rahasia'), 'peran' => $peran, 'aktif' => true]);
        RoleUnit::create(['role_id' => $akun->id, 'unit_id' => $this->unit->id, 'peran' => $peran, 'aktif' => true]);

        return $akun;
    }

    /**
     * Berkas rekap kehadiran harian November 2026 berformat matriks MyUnand.
     * Tendik PNS: terlambat 30 menit pada 3 hari (TL.1) dan 1 hari Tidak Datang (alfa).
     */
    private function berkasPresensi(): UploadedFile
    {
        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $header = ['Nomor Pegawai', 'Nama Pegawai', 'Unit', 'Status Kepegawaian'];
        foreach (range(1, 30) as $hari) {
            $header[] = sprintf('%02d Nov', $hari);
        }
        $baris = [$header];

        foreach ($this->pegawai as $kunci => $p) {
            $row = [$p->NIP, $p->nama, $this->unit->nama, $p->status_kepegawaian];
            foreach (range(1, 30) as $hari) {
                $akhirPekan = in_array(Carbon::create(2026, 11, $hari)->dayOfWeek, [0, 6], true);
                $row[] = match (true) {
                    $akhirPekan => 'OFF',
                    $kunci === 'dosen' => 'H',
                    $kunci === 'tendik' && in_array($hari, [3, 4, 5], true) => "H(4X)\nWFO\nIN 08:00\nOUT 16:10",
                    $kunci === 'tendik' && $hari === 10 => 'TD',
                    default => "H(4X)\nWFO\nIN 07:20\nOUT 16:05",
                };
            }
            $baris[] = $row;
        }
        $sheet->fromArray($baris, null, 'A1', true);
        $sheet->getStyle('A:A')->getNumberFormat()->setFormatCode('@');
        foreach (range(2, count($baris)) as $r) {
            $sheet->setCellValueExplicit("A{$r}", $baris[$r - 1][0], DataType::TYPE_STRING);
        }

        $path = tempnam(sys_get_temp_dir(), 'presensi').'.xlsx';
        (new Xlsx($spreadsheet))->save($path);

        return new UploadedFile($path, 'presensi_november_2026.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);
    }

    public function test_alur_lengkap_presensi_kalkulasi_verifikasi_amprah_dan_slip(): void
    {
        // 1. Kepegawaian mengimpor rekap presensi lalu mengajukannya ke PJ Unit
        Sanctum::actingAs($this->akun['kepegawaian']);
        $this->post('/api/kepegawaian/presensi/import', [
            'periode' => self::PERIODE,
            'file' => $this->berkasPresensi(),
        ], ['Accept' => 'application/json'])->assertSuccessful();

        $report = PresensiReport::where('unit_id', $this->unit->id)->where('periode', self::PERIODE)->firstOrFail();
        $presensiTendik = PresensiBulanan::where('presensi_report_id', $report->id)->where('NIP', $this->pegawai['tendik']->NIP)->firstOrFail();
        $this->assertEquals(21, (float) $presensiTendik->hari_kerja);
        $this->assertEquals(3, (float) $presensiTendik->s1, 'Terlambat 30 menit tanpa diganti → TL.1');
        $this->assertEquals(1, (float) $presensiTendik->alfa, 'TD dihitung alfa');

        // Bendahara belum bisa menghitung sebelum PJ menyetujui rekap
        Sanctum::actingAs($this->akun['bendahara']);
        $this->postJson('/api/bendahara/hitung', ['periode' => self::PERIODE])->assertStatus(400)->assertJson(['reason' => 'not_approved']);

        Sanctum::actingAs($this->akun['kepegawaian']);
        $this->postJson('/api/kepegawaian/presensi/ajukan-approval', ['periode' => self::PERIODE])->assertSuccessful();
        $this->assertSame('menunggu_approval', $report->refresh()->status_approval);

        // 2. PJ Unit menyetujui rekap presensi
        Sanctum::actingAs($this->akun['penanggung_jawab']);
        $this->postJson("/api/pj-unit/approval-presensi/{$report->id}/approve", ['catatan' => 'Sesuai'])->assertSuccessful();
        $this->assertSame('disetujui', $report->refresh()->status_approval);
        $this->assertTrue((bool) $report->siap_perhitungan);

        // 3. Bendahara menjalankan kalkulasi P1 dan mengajukan ke Verifikator
        Sanctum::actingAs($this->akun['bendahara']);
        $this->postJson('/api/bendahara/hitung', ['periode' => self::PERIODE])
            ->assertSuccessful()
            ->assertJsonPath('ringkasan.total_pegawai', 3);

        $hasil = fn (string $kunci): HasilPerhitungan => HasilPerhitungan::where('NIP', $this->pegawai[$kunci]->NIP)->where('periode', self::PERIODE)->firstOrFail();

        // Dosen Lektor G10 (1.744 poin × Rp 3.000) × 40% tanpa potongan
        $this->assertEquals(2092800, (float) $hasil('dosen')->p1_gross);
        $this->assertEquals(2092800, (float) $hasil('dosen')->p1_setelah_potongan);
        // Tendik G8: 3 × TL.1 (0,25%) + 1 alfa (5%) = 5,75% dari Rp 1.574.400
        $this->assertEquals(5.75, (float) $hasil('tendik')->persen_potongan_hadir);
        $this->assertEquals(1574400 - round(1574400 * 0.0575), (float) $hasil('tendik')->p1_setelah_potongan);
        // CPNS 80%
        $this->assertEquals(1259520, (float) $hasil('cpns')->p1_setelah_potongan);

        $this->postJson('/api/bendahara/ajukan', ['periode' => self::PERIODE])->assertSuccessful();
        $pengajuan = PengajuanP1::where('unit_id', $this->unit->id)->where('periode', self::PERIODE)->firstOrFail();
        $this->assertSame('diajukan', $pengajuan->status);

        // Setelah diajukan, kalkulasi dikunci (tidak bisa dihitung ulang)
        $this->postJson('/api/bendahara/hitung', ['periode' => self::PERIODE])->assertStatus(409);

        // 4. Verifikator memeriksa rincian yang sama lalu memverifikasi
        Sanctum::actingAs($this->akun['verifikator']);
        $detail = $this->getJson("/api/verifikator/pengajuan/{$pengajuan->id}")->assertOk();
        $this->assertCount(3, $detail->json('data.pegawai'));
        $this->postJson("/api/verifikator/pengajuan/{$pengajuan->id}/setujui", ['catatan' => 'Lengkap'])->assertSuccessful();
        $this->assertContains($pengajuan->refresh()->status, ['diverifikasi', 'terverifikasi']);

        // 5. UPT Remunerasi mengesahkan P1 Bruto → amprah terbit
        Sanctum::actingAs($this->akun['upt']);
        $this->postJson("/api/upt-remunerasi/pengesahan/{$pengajuan->id}/sahkan", ['catatan' => 'Disahkan'])->assertSuccessful();
        $amprah = Amprah::where('pengajuan_id', $pengajuan->id)->firstOrFail();
        $totalBruto = HasilPerhitungan::where('pengajuan_id', $pengajuan->id)->sum('p1_setelah_potongan');
        $this->assertEquals((float) $totalBruto, (float) $pengajuan->refresh()->total_bruto);

        // Dokumen amprah identik untuk Bendahara, PJ Unit, dan UPT
        $ringkasanUpt = $this->getJson("/api/upt-remunerasi/amprah/{$amprah->id}")->assertOk()->json('dokumen.ringkasan');
        $this->assertEquals((float) $totalBruto, (float) $ringkasanUpt['bruto']);
        Sanctum::actingAs($this->akun['bendahara']);
        $ringkasanBendahara = $this->getJson("/api/bendahara/amprah/{$amprah->id}")->assertOk()->json('ringkasan');
        $this->get("/api/bendahara/amprah/{$amprah->id}/excel")->assertOk();
        Sanctum::actingAs($this->akun['penanggung_jawab']);
        $ringkasanPj = $this->getJson("/api/pj-unit/amprah/{$amprah->id}")->assertOk()->json('ringkasan');
        $this->assertEquals($ringkasanUpt, $ringkasanBendahara);
        $this->assertEquals($ringkasanUpt, $ringkasanPj);

        // 6. UPT menerbitkan slip → pegawai melihat slip P1 miliknya
        Sanctum::actingAs($this->akun['upt']);
        $this->postJson("/api/upt-remunerasi/penerbitan-slip/{$pengajuan->id}/terbitkan")->assertSuccessful();

        $akunTendik = Akun::create(['username' => $this->pegawai['tendik']->NIP, 'NIP' => $this->pegawai['tendik']->NIP, 'password' => bcrypt('rahasia'), 'peran' => 'pegawai', 'aktif' => true]);
        Sanctum::actingAs($akunTendik);
        $slip = $this->getJson('/api/pegawai/slip')->assertOk()->json('data');
        $slipPeriode = collect($slip)->firstWhere('periode', self::PERIODE) ?? collect($slip)->first();
        $this->assertNotNull($slipPeriode, 'Slip P1 periode ini harus tampil bagi pegawai.');
        $this->getJson("/api/pegawai/slip/{$slipPeriode['id']}")->assertOk();
    }

    public function test_verifikator_mengembalikan_pengajuan_sehingga_bendahara_dapat_menghitung_ulang(): void
    {
        PresensiReport::create([
            'unit_id' => $this->unit->id,
            'jenis_pegawai' => 'Tendik',
            'nama_file' => 'uji.xlsx',
            'status' => 'valid',
            'status_approval' => 'disetujui',
            'siap_perhitungan' => true,
            'periode' => self::PERIODE,
            'dimpor_at' => now(),
        ]);

        Sanctum::actingAs($this->akun['bendahara']);
        $this->postJson('/api/bendahara/hitung', ['periode' => self::PERIODE])->assertSuccessful();
        $this->postJson('/api/bendahara/ajukan', ['periode' => self::PERIODE])->assertSuccessful();
        $pengajuan = PengajuanP1::where('unit_id', $this->unit->id)->where('periode', self::PERIODE)->firstOrFail();

        Sanctum::actingAs($this->akun['verifikator']);
        $this->postJson("/api/verifikator/pengajuan/{$pengajuan->id}/kembalikan", ['alasan' => 'Data kehadiran perlu dicek ulang'])->assertSuccessful();
        $this->assertSame('dikembalikan', $pengajuan->refresh()->status);

        // Regresi: hitung ulang memakai pengajuan yang sama (sebelumnya galat 500 duplikat hasil_perhitungan)
        Sanctum::actingAs($this->akun['bendahara']);
        $this->postJson('/api/bendahara/hitung', ['periode' => self::PERIODE])
            ->assertSuccessful()
            ->assertJsonPath('pengajuan_id', $pengajuan->id);
        $this->postJson('/api/bendahara/ajukan', ['periode' => self::PERIODE])->assertSuccessful();
        $this->assertSame('diajukan', $pengajuan->refresh()->status);
        $this->assertSame(1, PengajuanP1::where('unit_id', $this->unit->id)->where('periode', self::PERIODE)->count());
    }
}
