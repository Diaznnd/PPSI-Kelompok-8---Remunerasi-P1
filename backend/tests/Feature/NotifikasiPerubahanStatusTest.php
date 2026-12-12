<?php

namespace Tests\Feature;

use App\Models\Akun;
use App\Models\Notifikasi;
use App\Models\Pegawai;
use App\Models\Pengaduan;
use App\Models\PresensiBulanan;
use App\Models\PresensiReport;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Setiap perubahan status, keputusan, penolakan, dan hasil pengaduan diberitahukan lewat notifikasi
 * kepada pihak yang terdampak.
 */
class NotifikasiPerubahanStatusTest extends TestCase
{
    use DatabaseTransactions;

    private UnitKerja $unit;

    private Pegawai $pegawai;

    private PresensiReport $report;

    private PresensiBulanan $presensi;

    private Akun $akunPegawai;

    private Akun $akunKepegawaian;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');

        $this->unit = UnitKerja::create(['nama' => 'Unit Uji Notifikasi '.uniqid(), 'jenis' => 'Fakultas', 'aktif' => true]);
        $this->pegawai = Pegawai::create([
            'NIP' => '1991'.random_int(10000000000000, 99999999999999),
            'nama' => 'Pegawai Uji Notifikasi',
            'unit_id' => $this->unit->id,
            'jenis' => 'Dosen',
            'status_kepegawaian' => 'PNS',
            'aktif' => true,
        ]);
        $this->report = PresensiReport::create([
            'unit_id' => $this->unit->id,
            'jenis_pegawai' => 'Dosen',
            'nama_file' => 'uji.xlsx',
            'status' => 'valid',
            'status_approval' => 'draft',
            'periode' => '2026-11',
            'dimpor_at' => now(),
        ]);

        $cells = [];
        for ($hari = 1; $hari <= 30; $hari++) {
            $cells[sprintf('%02d nov', $hari)] = now()->setDate(2026, 11, $hari)->isWeekend() ? 'OFF' : 'H';
        }
        $cells['09 nov'] = 'A';
        $this->presensi = PresensiBulanan::create([
            'presensi_report_id' => $this->report->id,
            'NIP' => $this->pegawai->NIP,
            'hari_kerja' => 21,
            'hadir' => 20,
            'tidak_hadir' => 1,
            'alfa' => 1,
            'daily_cells' => $cells,
        ]);

        $this->akunPegawai = Akun::create(['username' => 'pgw-'.uniqid(), 'password' => bcrypt('x'), 'peran' => 'pegawai', 'NIP' => $this->pegawai->NIP, 'aktif' => true]);
        $this->akunKepegawaian = Akun::create(['username' => 'kpg-'.uniqid(), 'password' => bcrypt('x'), 'peran' => 'kepegawaian', 'aktif' => true]);
        RoleUnit::create(['role_id' => $this->akunKepegawaian->id, 'unit_id' => $this->unit->id, 'peran' => 'kepegawaian', 'aktif' => true]);
    }

    private function judulNotifikasi(Akun $akun): array
    {
        return Notifikasi::where('akun_id', $akun->id)->pluck('judul')->all();
    }

    private function ajukanPengaduan(): Pengaduan
    {
        Sanctum::actingAs($this->akunPegawai, ['*']);
        $this->post('/api/pegawai/pengaduan', [
            'tanggal_absensi' => '2026-11-09',
            'status_diajukan' => 'DL',
            'uraian' => 'Saya dinas luar ke Jakarta pada tanggal tersebut.',
            'berkas' => UploadedFile::fake()->create('surat-tugas.pdf', 100, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertCreated();

        return Pengaduan::where('NIP', $this->pegawai->NIP)->latest('id')->firstOrFail();
    }

    public function test_pegawai_diberi_tahu_saat_kepegawaian_mengoreksi_absensi_hariannya(): void
    {
        Sanctum::actingAs($this->akunKepegawaian, ['*']);

        $this->putJson("/api/kepegawaian/presensi-bulanan/{$this->presensi->id}/harian", [
            'tanggal' => '2026-11-09',
            'status' => 'DL',
            'alasan' => 'Dinas luar sesuai surat tugas',
        ])->assertOk();

        $notif = Notifikasi::where('akun_id', $this->akunPegawai->id)->where('judul', 'Absensi Anda Dikoreksi Kepegawaian')->firstOrFail();
        $this->assertStringContainsString('Dinas Luar', $notif->pesan);
        $this->assertStringContainsString('Dinas luar sesuai surat tugas', $notif->pesan);
    }

    public function test_pengaduan_selesai_tanpa_koreksi_diberitahukan_dengan_judul_berbeda(): void
    {
        $pengaduan = $this->ajukanPengaduan();
        $this->assertContains('Pengaduan Absensi Baru', $this->judulNotifikasi($this->akunKepegawaian));

        // Pegawai membalas: Kepegawaian diberi tahu
        $this->postJson("/api/pegawai/pengaduan/{$pengaduan->id}/pesan", ['teks' => 'Surat tugas sudah saya lampirkan.'])->assertCreated();
        $this->assertContains('Balasan Baru pada Pengaduan Absensi', $this->judulNotifikasi($this->akunKepegawaian));

        Sanctum::actingAs($this->akunKepegawaian, ['*']);
        $this->postJson("/api/kepegawaian/pengaduan/{$pengaduan->id}/tanggapi", [
            'tanggapan' => 'Rekap sudah disetujui PJ Unit, koreksi diajukan pada periode berikutnya.',
        ])->assertOk();

        $judul = $this->judulNotifikasi($this->akunPegawai);
        $this->assertContains('Pengaduan Absensi Selesai: Tanpa Koreksi', $judul);

        // Linimasa pengaduan pegawai menyebut hasilnya
        Sanctum::actingAs($this->akunPegawai, ['*']);
        $this->getJson("/api/pegawai/pengaduan/{$pengaduan->id}")
            ->assertOk()
            ->assertJsonPath('data.riwayat_status.1.Status', 'Selesai · Tanpa Koreksi')
            ->assertJsonPath('data.riwayat_status.1.Hasil', 'tanpa_koreksi');
        $this->assertNotContains('Pengaduan Absensi Selesai: Absensi Dikoreksi', $judul);
        $this->assertSame('A', $this->presensi->refresh()->daily_cells['09 nov']);
    }

    public function test_pengaduan_selesai_dengan_koreksi_diberitahukan_sebagai_dikoreksi(): void
    {
        $pengaduan = $this->ajukanPengaduan();

        Sanctum::actingAs($this->akunKepegawaian, ['*']);
        $this->postJson("/api/kepegawaian/pengaduan/{$pengaduan->id}/tanggapi", [
            'tanggapan' => 'Surat tugas valid, absensi dikoreksi.',
            'terapkan_koreksi' => true,
        ])->assertOk();

        $this->assertContains('Pengaduan Absensi Selesai: Absensi Dikoreksi', $this->judulNotifikasi($this->akunPegawai));
    }

    private function buatPj(): Akun
    {
        $pegawaiPj = Pegawai::create([
            'NIP' => '1970'.random_int(10000000000000, 99999999999999),
            'nama' => 'PJ Uji Notifikasi',
            'unit_id' => $this->unit->id,
            'jenis' => 'Dosen',
            'aktif' => true,
        ]);
        $pj = Akun::create(['username' => 'pj-'.uniqid(), 'password' => bcrypt('x'), 'peran' => 'penanggung_jawab', 'NIP' => $pegawaiPj->NIP, 'aktif' => true]);
        RoleUnit::create(['role_id' => $pj->id, 'unit_id' => $this->unit->id, 'peran' => 'penanggung_jawab', 'aktif' => true]);

        return $pj;
    }

    public function test_pegawai_diberi_tahu_pengaduan_ditutup_saat_rekap_disetujui_pj(): void
    {
        $pengaduan = $this->ajukanPengaduan();
        $pj = $this->buatPj();
        $this->report->update(['status_approval' => 'menunggu_approval']);

        Sanctum::actingAs($pj, ['*']);
        $this->postJson("/api/pj-unit/approval-presensi/{$this->report->id}/approve", ['catatan' => 'Sesuai'])->assertSuccessful();

        $notif = Notifikasi::where('akun_id', $this->akunPegawai->id)->where('judul', 'Rekap Absensi Disetujui: Pengaduan Ditutup')->sole();
        $this->assertStringContainsString('November 2026', $notif->pesan);
        $this->assertStringContainsString('pengajuan P1 (pencairan Desember 2026)', $notif->pesan);
        // Pengaduan #{$pengaduan->id} masih diproses: ada keterangan tambahan
        $this->assertSame('Diajukan', $pengaduan->refresh()->status);
        $this->assertStringContainsString('masih diproses', $notif->pesan);
    }

    public function test_penolakan_rekap_oleh_pj_diberitahukan_sebagai_ditolak_bukan_disetujui(): void
    {
        $pj = $this->buatPj();
        $bendahara = Akun::create(['username' => 'bdh-'.uniqid(), 'password' => bcrypt('x'), 'peran' => 'bendahara', 'aktif' => true]);
        RoleUnit::create(['role_id' => $bendahara->id, 'unit_id' => $this->unit->id, 'peran' => 'bendahara', 'aktif' => true]);

        $this->report->update(['status_approval' => 'menunggu_approval']);

        Sanctum::actingAs($pj, ['*']);
        $this->postJson("/api/pj-unit/approval-presensi/{$this->report->id}/reject", ['alasan' => 'Data alpa tanggal 9 belum diverifikasi'])
            ->assertSuccessful();

        $notif = Notifikasi::where('akun_id', $this->akunKepegawaian->id)->where('judul', 'Rekap Absensi Ditolak PJ Unit')->firstOrFail();
        $this->assertStringContainsString('Data alpa tanggal 9 belum diverifikasi', $notif->pesan);
        $this->assertNotContains('Rekap Absensi Disetujui PJ Unit', $this->judulNotifikasi($this->akunKepegawaian));
        $this->assertSame([], $this->judulNotifikasi($bendahara));
    }
}
