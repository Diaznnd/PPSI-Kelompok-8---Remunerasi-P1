<?php

namespace Tests\Feature;

use App\Models\Akun;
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
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PengaduanGradeTest extends TestCase
{
    use DatabaseTransactions;

    private UnitKerja $unit;

    private Grade $gradeLama;

    private Grade $gradeBesar;

    private Grade $gradeKecil;

    private Pegawai $pegawai;

    private HasilPerhitungan $hasil;

    private array $akun = [];

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');

        $this->unit = UnitKerja::create([
            'nama' => 'Fakultas Uji Grade '.uniqid(),
            'jenis' => 'Fakultas',
            'aktif' => true,
        ]);

        $this->gradeLama = Grade::create(['kode_grade' => 'Grade Uji 10 '.uniqid(), 'nilai' => 4000000, 'aktif' => true]);
        $this->gradeBesar = Grade::create(['kode_grade' => 'Grade Uji 12 '.uniqid(), 'nilai' => 6000000, 'aktif' => true]);
        $this->gradeKecil = Grade::create(['kode_grade' => 'Grade Uji 8 '.uniqid(), 'nilai' => 3000000, 'aktif' => true]);

        $jabatan = Jabatan::create([
            'nama_jabatan' => 'Lektor Uji',
            'kode_id' => $this->gradeLama->id,
            'kategori' => 'Dosen',
        ]);

        $nip = '19900101'.random_int(100000, 999999);
        $this->pegawai = Pegawai::create([
            'NIP' => $nip,
            'unit_id' => $this->unit->id,
            'jabatan_id' => $jabatan->id,
            'grade_id' => $this->gradeLama->id,
            'nama' => 'Pegawai Uji Grade',
            'jenis' => 'Dosen',
            'status_kepegawaian' => 'PNS',
            'aktif' => true,
        ]);

        foreach (['pegawai', 'kepegawaian', 'bendahara', 'penanggung_jawab'] as $peran) {
            $akun = Akun::create([
                'username' => $peran.'_grade_'.uniqid(),
                'password' => bcrypt('password'),
                'peran' => $peran,
                'NIP' => $peran === 'pegawai' ? $nip : null,
                'aktif' => true,
            ]);
            if (in_array($peran, ['kepegawaian', 'bendahara', 'penanggung_jawab'], true)) {
                RoleUnit::create([
                    'role_id' => $akun->id,
                    'unit_id' => $this->unit->id,
                    'peran' => $peran,
                    'aktif' => true,
                ]);
            }
            $this->akun[$peran] = $akun;
        }

        $this->akun['verifikator'] = Akun::where('peran', 'verifikator')->where('aktif', true)->firstOrFail();
        $this->akun['upt_remunerasi'] = Akun::where('peran', 'upt_remunerasi')->where('aktif', true)->firstOrFail();

        $report = PresensiReport::create([
            'unit_id' => $this->unit->id,
            'periode' => '2026-11',
            'status' => 'disetujui',
        ]);

        $presensi = PresensiBulanan::create([
            'presensi_report_id' => $report->id,
            'NIP' => $nip,
            'hari_kerja' => 22,
            'hadir' => 22,
            'alfa' => 0,
        ]);

        $pengajuan = PengajuanP1::create([
            'unit_id' => $this->unit->id,
            'bendahara_id' => $this->akun['bendahara']->id,
            'periode' => '2026-11',
            'kelompok_amprah' => 'Dosen',
            'status' => 'disahkan_upt',
        ]);

        $this->hasil = HasilPerhitungan::create([
            'pengajuan_id' => $pengajuan->id,
            'NIP' => $nip,
            'presensi_bulanan_id' => $presensi->id,
            'periode' => '2026-11',
            'kelompok_amprah' => 'Dosen',
            'nilai_jabatan' => 4000000,
            'pir' => 3000,
            'persen_p1' => 40,
            'p1_gross' => 1600000,
            'pengurangan_rp' => 0,
            'p1_setelah_potongan' => 1600000,
            'rincian_potongan' => ['grade_kode' => $this->gradeLama->kode_grade],
            'slip_terbit_at' => now(),
        ]);
    }

    public function test_alur_lengkap_pengaduan_grade_positif_dan_akses_pengawas_read_only(): void
    {
        Sanctum::actingAs($this->akun['pegawai']);
        $resAjukan = $this->postJson('/api/pegawai/pengaduan-grade', [
            'hasil_perhitungan_id' => $this->hasil->id,
            'grade_usulan_id' => $this->gradeBesar->id,
            'uraian' => 'Grade pada slip seharusnya lebih tinggi sesuai SK terbaru.',
            'berkas' => UploadedFile::fake()->create('sk-jabatan.pdf', 100, 'application/pdf'),
        ]);
        $resAjukan->assertCreated();
        $id = $resAjukan->json('data.id');
        $this->assertEquals('diajukan', $resAjukan->json('data.status'));

        Sanctum::actingAs($this->akun['kepegawaian']);
        $resKep = $this->postJson("/api/kepegawaian/pengaduan-grade/{$id}/verifikasi", [
            'grade_baru_id' => $this->gradeBesar->id,
            'catatan' => 'SK valid, diteruskan ke Bendahara.',
            'perbarui_master_pegawai' => true,
        ]);
        $resKep->assertOk();
        $this->assertEquals('menunggu_bendahara', $resKep->json('data.status'));

        Sanctum::actingAs($this->akun['bendahara']);
        $resSim = $this->getJson("/api/bendahara/pengaduan-grade/{$id}/simulasi");
        $resSim->assertOk();
        $this->assertGreaterThan(0, $resSim->json('data.selisih_p1'));
        $this->assertEquals('kurang_bayar', $resSim->json('data.jenis_selisih'));

        $resBend = $this->postJson("/api/bendahara/pengaduan-grade/{$id}/hitung", [
            'catatan' => 'Sudah dihitung dengan grade baru.',
        ]);
        $resBend->assertOk();
        $this->assertEquals('menunggu_verifikator', $resBend->json('data.status'));

        Sanctum::actingAs($this->akun['verifikator']);
        $resVer = $this->postJson("/api/verifikator/pengaduan-grade/{$id}/verifikasi", [
            'catatan' => 'Sesuai, Slip Perbaikan diterbitkan.',
        ]);
        $resVer->assertOk();
        $this->assertEquals('terverifikasi', $resVer->json('data.status'));
        $this->assertNotEmpty($resVer->json('data.nomor_slip_perbaikan'));

        Sanctum::actingAs($this->akun['pegawai']);
        $this->getJson('/api/pegawai/pengaduan-grade')
            ->assertOk()
            ->assertJsonPath('data.0.status', 'terverifikasi');

        Sanctum::actingAs($this->akun['bendahara']);
        $this->getJson('/api/bendahara/pengaduan-grade')
            ->assertOk()
            ->assertJsonPath('data.0.status', 'terverifikasi');

        Sanctum::actingAs($this->akun['penanggung_jawab']);
        $this->getJson('/api/pj-unit/pengaduan-grade')
            ->assertOk()
            ->assertJsonPath('read_only', true);
        $this->postJson('/api/pj-unit/pengaduan-grade', [])->assertStatus(403);

        Sanctum::actingAs($this->akun['upt_remunerasi']);
        $this->getJson('/api/upt-remunerasi/pengaduan-grade')
            ->assertOk()
            ->assertJsonPath('read_only', true);
    }

    public function test_selisih_negatif_ketika_grade_baru_lebih_kecil(): void
    {
        Sanctum::actingAs($this->akun['pegawai']);
        $resAjukan = $this->postJson('/api/pegawai/pengaduan-grade', [
            'hasil_perhitungan_id' => $this->hasil->id,
            'grade_usulan_id' => $this->gradeKecil->id,
            'uraian' => 'Penyesuaian turun grade sesuai SK pemberhentian pengelola.',
            'berkas' => UploadedFile::fake()->create('sk-pemberhentian.pdf', 100, 'application/pdf'),
        ]);
        $id = $resAjukan->json('data.id');

        Sanctum::actingAs($this->akun['kepegawaian']);
        $this->postJson("/api/kepegawaian/pengaduan-grade/{$id}/verifikasi", [
            'grade_baru_id' => $this->gradeKecil->id,
        ])->assertOk();

        Sanctum::actingAs($this->akun['bendahara']);
        $resSim = $this->getJson("/api/bendahara/pengaduan-grade/{$id}/simulasi");
        $resSim->assertOk();
        $this->assertLessThan(0, $resSim->json('data.selisih_p1'));
        $this->assertEquals('lebih_bayar', $resSim->json('data.jenis_selisih'));
    }
}
