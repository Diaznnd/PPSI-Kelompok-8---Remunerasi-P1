<?php

namespace Tests\Feature;

use App\Models\Akun;
use App\Models\AuditLog;
use App\Models\Pegawai;
use App\Models\Pengaduan;
use App\Models\PresensiBulanan;
use App\Models\PresensiReport;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use App\Services\PresensiHarianService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PengaduanAbsensiHarianTest extends TestCase
{
    use DatabaseTransactions;

    private UnitKerja $unit;

    private Pegawai $pegawai;

    private PresensiReport $report;

    private PresensiBulanan $presensi;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');

        $this->unit = UnitKerja::create(['nama' => 'Unit Uji Absensi '.uniqid(), 'jenis' => 'Fakultas', 'aktif' => true]);
        $this->pegawai = Pegawai::create([
            'NIP' => '1990'.random_int(10000000000000, 99999999999999),
            'nama' => 'Pegawai Uji Absensi',
            'unit_id' => $this->unit->id,
            'jenis' => 'Dosen',
            'status_kepegawaian' => 'PNS',
            'aktif' => true,
        ]);

        // Rekap periode November 2026 = absensi November 2026 (21 hari kerja), dicairkan Desember 2026
        $this->report = PresensiReport::create([
            'unit_id' => $this->unit->id,
            'jenis_pegawai' => 'Dosen',
            'nama_file' => 'uji.xlsx',
            'masa_file' => 'November 2026',
            'status' => 'valid',
            'status_approval' => 'draft',
            'periode' => '2026-11',
            'dimpor_at' => now(),
        ]);

        $cells = [];
        for ($hari = 1; $hari <= 30; $hari++) {
            $tanggal = now()->setDate(2026, 11, $hari);
            $cells[sprintf('%02d nov', $hari)] = $tanggal->isWeekend() ? 'OFF' : 'H';
        }
        $cells['09 nov'] = 'A';

        $this->presensi = PresensiBulanan::create([
            'presensi_report_id' => $this->report->id,
            'NIP' => $this->pegawai->NIP,
            'hari_kerja' => 21,
            'hadir' => 20,
            'tidak_hadir' => 1,
            'alfa' => 1,
            'cuti_izin' => 0,
            'tugas_kedinasan' => 0,
            'daily_cells' => $cells,
        ]);
    }

    private function loginKepegawaian(): void
    {
        $akun = Akun::create(['username' => 'kpg-'.uniqid(), 'password' => bcrypt('x'), 'peran' => 'kepegawaian', 'aktif' => true]);
        RoleUnit::create(['role_id' => $akun->id, 'unit_id' => $this->unit->id, 'peran' => 'kepegawaian', 'aktif' => true]);
        Sanctum::actingAs($akun, ['*']);
    }

    private function loginPegawai(): void
    {
        $akun = Akun::create(['username' => 'pgw-'.uniqid(), 'password' => bcrypt('x'), 'peran' => 'pegawai', 'NIP' => $this->pegawai->NIP, 'aktif' => true]);
        Sanctum::actingAs($akun, ['*']);
    }

    public function test_kepegawaian_mengedit_absensi_harian_dan_ringkasan_dihitung_ulang(): void
    {
        $this->loginKepegawaian();

        $this->putJson("/api/kepegawaian/presensi-bulanan/{$this->presensi->id}/harian", [
            'tanggal' => '2026-11-09',
            'status' => 'DL',
            'alasan' => 'Dinas luar sesuai surat tugas',
        ])->assertOk()
            ->assertJsonPath('data.hadir', 21)
            ->assertJsonPath('data.tidak_hadir', 0)
            ->assertJsonPath('data.tugas_kedinasan', 1)
            ->assertJsonPath('data.daily_cells.09 nov', 'DL');

        $this->assertTrue($this->presensi->refresh()->dikoreksi);
        $this->assertDatabaseHas('audit_log', [
            'aksi' => 'Koreksi Absensi Harian',
            'objek_type' => 'PresensiBulanan',
            'objek_id' => $this->presensi->id,
        ]);
    }

    public function test_edit_harian_ditolak_saat_rekap_menunggu_persetujuan_pj_atau_akhir_pekan(): void
    {
        $this->loginKepegawaian();

        $this->putJson("/api/kepegawaian/presensi-bulanan/{$this->presensi->id}/harian", [
            'tanggal' => '2026-11-07',
            'status' => 'DL',
            'alasan' => 'Dinas luar sesuai surat tugas',
        ])->assertStatus(422)->assertJsonValidationErrors('tanggal');

        $this->report->update(['status_approval' => 'menunggu_approval']);

        $this->putJson("/api/kepegawaian/presensi-bulanan/{$this->presensi->id}/harian", [
            'tanggal' => '2026-11-09',
            'status' => 'DL',
            'alasan' => 'Dinas luar sesuai surat tugas',
        ])->assertStatus(422)->assertJsonValidationErrors('rekap');

        $this->assertSame('A', $this->presensi->refresh()->daily_cells['09 nov']);
    }

    public function test_pegawai_mengajukan_pengaduan_tanggal_dan_kepegawaian_menerapkan_koreksi(): void
    {
        $this->loginPegawai();

        $this->post('/api/pegawai/pengaduan', [
            'tanggal_absensi' => '2026-11-09',
            'status_diajukan' => 'DL',
            'uraian' => 'Saya dinas luar ke Jakarta pada tanggal tersebut.',
        ], ['Accept' => 'application/json'])->assertStatus(422)->assertJsonValidationErrors('berkas');

        $this->post('/api/pegawai/pengaduan', [
            'tanggal_absensi' => '2026-11-09',
            'status_diajukan' => 'DL',
            'uraian' => 'Saya dinas luar ke Jakarta pada tanggal tersebut.',
            'berkas' => UploadedFile::fake()->create('surat-tugas.pdf', 100, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertCreated();

        $pengaduan = Pengaduan::where('NIP', $this->pegawai->NIP)->latest('id')->firstOrFail();
        $this->assertSame('A', $pengaduan->status_tercatat);
        $this->assertSame('DL', $pengaduan->status_diajukan);
        $this->assertSame($this->report->id, $pengaduan->presensi_report_id);

        $this->loginKepegawaian();

        $this->postJson("/api/kepegawaian/pengaduan/{$pengaduan->id}/tanggapi", [
            'tanggapan' => 'Surat tugas valid, absensi dikoreksi menjadi Tugas Dinas.',
            'terapkan_koreksi' => true,
        ])->assertOk();

        $this->presensi->refresh();
        $this->assertSame('DL', $this->presensi->daily_cells['09 nov']);
        $this->assertEquals(0, (float) $this->presensi->tidak_hadir);
        $this->assertEquals(1, (float) $this->presensi->tugas_kedinasan);
        $this->assertTrue($pengaduan->refresh()->koreksi_diterapkan);
        $this->assertSame('Selesai', $pengaduan->status);
        $this->assertTrue(AuditLog::where('aksi', 'Koreksi Absensi Harian (Tindak Lanjut Pengaduan)')->where('objek_id', $this->presensi->id)->exists());

        // Riwayat tetap tersedia setelah selesai: utas pengaduan + tanggapan Kepegawaian
        $this->getJson("/api/kepegawaian/pengaduan/{$pengaduan->id}")
            ->assertOk()
            ->assertJsonPath('data.status', 'Selesai')
            ->assertJsonCount(2, 'data.riwayat')
            ->assertJsonPath('data.riwayat.0.tipe', 'pertanyaan')
            ->assertJsonPath('data.riwayat.1.tipe', 'jawaban');

        $penanda = app(PresensiHarianService::class)->penandaHarian([$this->presensi]);
        $this->assertSame(['pengaduan' => 'Selesai', 'pengaduan_id' => $pengaduan->id, 'dikoreksi' => true], $penanda[$this->presensi->id]['2026-11-09']);
    }

    public function test_dosen_wajib_melampirkan_bukti_kehadiran_saat_mengklaim_hadir(): void
    {
        $this->loginPegawai();

        $this->post('/api/pegawai/pengaduan', [
            'tanggal_absensi' => '2026-11-09',
            'status_diajukan' => 'H',
            'uraian' => 'Saya hadir mengajar tetapi lupa melakukan presensi.',
        ], ['Accept' => 'application/json'])->assertStatus(422)->assertJsonValidationErrors('berkas');

        $this->post('/api/pegawai/pengaduan', [
            'tanggal_absensi' => '2026-11-09',
            'status_diajukan' => 'H',
            'uraian' => 'Saya hadir mengajar tetapi lupa melakukan presensi.',
            'berkas' => UploadedFile::fake()->image('foto-mengajar.jpg'),
            'jam_masuk' => '08:00',
            'jam_pulang' => '16:00',
        ], ['Accept' => 'application/json'])->assertCreated();

        // Jam diabaikan untuk dosen (cukup satu kali presensi)
        $this->assertDatabaseHas('pengaduan', [
            'NIP' => $this->pegawai->NIP,
            'status_diajukan' => 'H',
            'jam_masuk_diajukan' => null,
        ]);
    }

    public function test_tendik_wajib_mengisi_jam_masuk_dan_pulang_saat_mengklaim_hadir(): void
    {
        $this->pegawai->update(['jenis' => 'Tendik']);
        $this->loginPegawai();

        $dasar = [
            'tanggal_absensi' => '2026-11-09',
            'status_diajukan' => 'H',
            'uraian' => 'Mesin presensi rusak, saya hadir penuh hari itu.',
        ];

        $this->post('/api/pegawai/pengaduan', $dasar + [
            'berkas' => UploadedFile::fake()->image('bukti.jpg'),
        ], ['Accept' => 'application/json'])->assertStatus(422)->assertJsonValidationErrors('jam_masuk');

        $this->post('/api/pegawai/pengaduan', $dasar + [
            'berkas' => UploadedFile::fake()->image('bukti.jpg'),
            'jam_masuk' => '16:00',
            'jam_pulang' => '07:30',
        ], ['Accept' => 'application/json'])->assertStatus(422)->assertJsonValidationErrors('jam_pulang');

        $this->post('/api/pegawai/pengaduan', $dasar + [
            'berkas' => UploadedFile::fake()->image('bukti.jpg'),
            'jam_masuk' => '07:30',
            'jam_pulang' => '16:00',
        ], ['Accept' => 'application/json'])->assertCreated();

        $pengaduan = Pengaduan::where('NIP', $this->pegawai->NIP)->latest('id')->firstOrFail();
        $this->assertSame('07:30', substr((string) $pengaduan->jam_masuk_diajukan, 0, 5));
        $this->assertSame('16:00', substr((string) $pengaduan->jam_pulang_diajukan, 0, 5));
    }
}
