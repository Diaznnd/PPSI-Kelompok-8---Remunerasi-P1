<?php

namespace Tests\Feature;

use App\Models\Akun;
use App\Models\AuditLog;
use App\Models\HasilPerhitungan;
use App\Models\Jabatan;
use App\Models\Pegawai;
use App\Models\RoleUnit;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * System test FR & NFR (aktivitas 24 / issue #37): skenario normal dan menyimpang per kebutuhan.
 * Melengkapi test per modul yang sudah ada (FR-06, FR-08, FR-21–FR-26, hak akses, alur terintegrasi).
 */
class SistemFrNfrTest extends TestCase
{
    use DatabaseTransactions;

    private function kepegawaian(): Akun
    {
        $akun = Akun::where('username', 'kepegawaian1.fti')->firstOrFail();
        Sanctum::actingAs($akun);

        return $akun;
    }

    private function unitKepegawaian(Akun $akun): int
    {
        return (int) RoleUnit::where('role_id', $akun->id)->where('peran', 'kepegawaian')->value('unit_id');
    }

    // ---------------------------------------------------------------- FR-03 Data pegawai

    public function test_fr03_tambah_pegawai_baru_normal(): void
    {
        $akun = $this->kepegawaian();
        $nip = '1999'.random_int(10000000000000, 99999999999999);

        $this->postJson('/api/kepegawaian/pegawai', [
            'NIP' => $nip,
            'nama' => 'Pegawai Uji Sistem',
            'jenis' => 'Tendik',
            'status_kepegawaian' => 'PNS',
        ])->assertSuccessful();

        $this->assertDatabaseHas('pegawai', ['NIP' => $nip, 'unit_id' => $this->unitKepegawaian($akun)]);
        $this->assertTrue(
            AuditLog::where('aksi', 'Tambah Data Pegawai')->where('nilai_sesudah->NIP', $nip)->exists(),
            'Penambahan pegawai tercatat di jejak audit (NFR-05).'
        );
    }

    public function test_fr03_menyimpang_nip_ganda_format_salah_dan_jabatan_langsung_ditolak(): void
    {
        $this->kepegawaian();
        $nipAda = Pegawai::value('NIP');

        $this->postJson('/api/kepegawaian/pegawai', ['NIP' => $nipAda, 'nama' => 'Ganda', 'jenis' => 'Tendik'])
            ->assertStatus(422)->assertJsonValidationErrors('NIP');
        $this->postJson('/api/kepegawaian/pegawai', ['NIP' => '12AB', 'nama' => 'Format Salah', 'jenis' => 'Tendik'])
            ->assertStatus(422)->assertJsonValidationErrors('NIP');
        $this->postJson('/api/kepegawaian/pegawai', ['NIP' => '199912312020121001', 'nama' => 'Tanpa Jenis'])
            ->assertStatus(422)->assertJsonValidationErrors('jenis');
        // Jabatan/grade hanya lewat usulan (FR-04)
        $this->postJson('/api/kepegawaian/pegawai', ['NIP' => '199912312020121002', 'nama' => 'Langsung Grade', 'jenis' => 'Tendik', 'jabatan_id' => 1])
            ->assertStatus(422)->assertJsonValidationErrors('jabatan');
    }

    // ---------------------------------------------------------------- FR-04, FR-05, FR-30, NFR-11 Usulan jabatan & dokumen

    public function test_fr04_fr05_usulan_jabatan_dengan_dokumen_sk_pdf_normal(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $akun = $this->kepegawaian();
        $pegawai = Pegawai::where('unit_id', $this->unitKepegawaian($akun))->where('aktif', true)
            ->whereDoesntHave('usulanJabatan', fn ($q) => $q->whereNotIn('status', ['ditetapkan', 'ditolak', 'dibatalkan', 'ditolak_kepegawaian']))
            ->firstOrFail();
        $jabatan = Jabatan::whereNotNull('kode_id')->firstOrFail();

        $this->post('/api/kepegawaian/usulan', [
            'NIP' => $pegawai->NIP,
            'jabatan_id' => $jabatan->id,
            'jenis_perubahan' => 'penyesuaian',
            'tanggal_berlaku' => '2026-12-01',
            'alasan' => 'Penyesuaian jabatan sesuai SK',
            'dokumen_sk' => UploadedFile::fake()->create('sk.pdf', 200, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertSuccessful();

        $this->assertDatabaseHas('usulan_jabatan', ['NIP' => $pegawai->NIP, 'jabatan_id' => $jabatan->id]);
    }

    public function test_nfr11_menyimpang_dokumen_bukan_pdf_atau_lebih_5mb_dan_jabatan_luar_master_ditolak(): void
    {
        $akun = $this->kepegawaian();
        $pegawai = Pegawai::where('unit_id', $this->unitKepegawaian($akun))->where('aktif', true)->firstOrFail();
        $jabatan = Jabatan::firstOrFail();
        $dasar = [
            'NIP' => $pegawai->NIP,
            'jabatan_id' => $jabatan->id,
            'jenis_perubahan' => 'penyesuaian',
            'tanggal_berlaku' => '2026-12-01',
        ];

        $this->post('/api/kepegawaian/usulan', $dasar + ['dokumen_sk' => UploadedFile::fake()->create('sk.docx', 100, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')], ['Accept' => 'application/json'])
            ->assertStatus(422);
        $this->post('/api/kepegawaian/usulan', $dasar + ['dokumen_sk' => UploadedFile::fake()->create('sk.pdf', 6000, 'application/pdf')], ['Accept' => 'application/json'])
            ->assertStatus(422);
        $this->postJson('/api/kepegawaian/usulan', ['jabatan_id' => 999999] + $dasar)
            ->assertStatus(422);
    }

    public function test_fr30_master_jabatan_dan_grade_tersedia_bagi_kepegawaian(): void
    {
        $this->kepegawaian();
        $route = collect(Route::getRoutes()->getRoutes())
            ->first(fn ($r) => str_starts_with($r->uri(), 'api/kepegawaian/') && $r->getActionMethod() === 'listJabatan' && in_array('GET', $r->methods(), true));
        $this->assertNotNull($route, 'Endpoint master jabatan (FR-30) harus tersedia untuk Kepegawaian.');

        $data = $this->getJson('/'.$route->uri())->assertOk()->json('data');
        $this->assertNotEmpty($data);
    }

    // ---------------------------------------------------------------- FR-07, NFR-11 Impor presensi

    public function test_fr07_menyimpang_berkas_presensi_bukan_excel_csv_ditolak(): void
    {
        $this->kepegawaian();

        $this->post('/api/kepegawaian/presensi/import', [
            'periode' => '2026-11',
            'file' => UploadedFile::fake()->create('rekap.pdf', 50, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertStatus(422)->assertJsonValidationErrors('file');
    }

    public function test_fr07_menyimpang_periode_bulan_belum_selesai_ditolak_dengan_alasan_jadwal(): void
    {
        $this->kepegawaian();

        $this->post('/api/kepegawaian/presensi/import', [
            'periode' => '2030-01',
            'file' => UploadedFile::fake()->create('rekap.csv', 1, 'text/csv'),
        ], ['Accept' => 'application/json'])
            ->assertStatus(423)
            ->assertJsonValidationErrors('periode')
            // Regresi: pesan dulu menyebut "pengajuan P1 dan amprah telah selesai" untuk periode yang belum tiba
            ->assertJsonPath('message', fn (string $pesan) => str_contains($pesan, 'Belum masuk jadwal rekap'));
    }

    // ---------------------------------------------------------------- FR-18, FR-19, FR-20 PJ Unit

    public function test_fr19_pj_mengekspor_rekapitulasi_unit(): void
    {
        Sanctum::actingAs(Akun::where('username', 'pj.fti')->firstOrFail());

        $respon = $this->get('/api/pj-unit/rekapitulasi/export');
        $this->assertContains($respon->getStatusCode(), [200]);
        $this->assertNotEmpty($respon->streamedContent() ?: $respon->getContent());
    }

    // ---------------------------------------------------------------- FR-43 Slip P1 pegawai

    public function test_fr43_pegawai_hanya_bisa_melihat_slip_miliknya(): void
    {
        // Buat slip sendiri: database CI (migrate --seed) belum berisi hasil perhitungan.
        $akun = Akun::where('peran', 'pegawai')->whereNotNull('NIP')->firstOrFail();
        $nipLain = Pegawai::where('NIP', '!=', $akun->NIP)->value('NIP');
        $slipOrangLain = HasilPerhitungan::create(['NIP' => $nipLain, 'periode' => '2026-10']);
        Sanctum::actingAs($akun);

        $this->getJson('/api/pegawai/slip')->assertOk();
        $this->getJson("/api/pegawai/slip/{$slipOrangLain->id}")->assertForbidden();
        $this->get("/api/pegawai/slip/{$slipOrangLain->id}/pdf")->assertForbidden();
    }

    // ---------------------------------------------------------------- FR-44 Pengaduan pegawai

    public function test_fr44_menyimpang_pengaduan_tanpa_tanggal_atau_uraian_terlalu_pendek_ditolak(): void
    {
        Sanctum::actingAs(Akun::where('peran', 'pegawai')->whereNotNull('NIP')->firstOrFail());

        $this->postJson('/api/pegawai/pengaduan', ['status_diajukan' => 'H', 'uraian' => 'pendek'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['tanggal_absensi', 'uraian']);
        $this->postJson('/api/pegawai/pengaduan', [
            'tanggal_absensi' => '2026-11-03',
            'status_diajukan' => 'H',
            'uraian' => 'Saya hadir namun tercatat tidak datang',
            'jam_masuk' => '16:00',
            'jam_pulang' => '07:30',
        ])->assertStatus(422)->assertJsonValidationErrors('jam_pulang');
    }

    // ---------------------------------------------------------------- NFR-04 Keamanan

    public function test_nfr04_kata_sandi_disimpan_dalam_bentuk_hash_dan_login_salah_ditolak(): void
    {
        $akun = Akun::where('username', 'bendahara1.fti')->firstOrFail();

        $this->assertNotSame('password123', $akun->getRawOriginal('password'));
        $this->assertTrue(Hash::check('password123', $akun->getRawOriginal('password')));
        $this->assertTrue(Hash::isHashed($akun->getRawOriginal('password')));

        $respon = $this->postJson('/api/login', ['username' => 'bendahara1.fti', 'password' => 'salah-sandi']);
        $this->assertContains($respon->getStatusCode(), [401, 422]);
        $this->assertNull($respon->json('token'));

        $this->postJson('/api/login', ['username' => 'bendahara1.fti', 'password' => 'password123'])
            ->assertOk()
            ->assertJsonStructure(['token']);
    }

    // ---------------------------------------------------------------- NFR-05 Jejak audit

    public function test_nfr05_jejak_audit_tidak_memiliki_endpoint_ubah_atau_hapus(): void
    {
        $endpointUbahAudit = collect(Route::getRoutes()->getRoutes())
            ->filter(fn ($r) => str_contains($r->uri(), 'audit'))
            ->reject(fn ($r) => $r->methods() === ['GET', 'HEAD'])
            ->map(fn ($r) => implode('|', $r->methods()).' '.$r->uri())
            ->values()
            ->all();

        $this->assertSame([], $endpointUbahAudit, 'Jejak audit hanya boleh dibaca.');

        Sanctum::actingAs(Akun::where('username', 'verifikator')->firstOrFail());
        $this->getJson('/api/verifikator/audit')->assertOk();
        $this->assertContains($this->putJson('/api/verifikator/audit/1', ['aksi' => 'Ubah'])->getStatusCode(), [404, 405]);
        $this->assertContains($this->deleteJson('/api/verifikator/audit/1')->getStatusCode(), [404, 405]);
    }

    public function test_nfr04_percobaan_login_dibatasi_5_kali_per_menit(): void
    {
        $data = ['username' => 'akun-uji-brute-force', 'password' => 'salah'];
        foreach (range(1, 5) as $percobaan) {
            $this->assertNotSame(429, $this->postJson('/api/login', $data)->getStatusCode(), "Percobaan ke-{$percobaan} belum dibatasi.");
        }

        $this->postJson('/api/login', $data)
            ->assertStatus(429)
            ->assertHeader('Retry-After')
            ->assertJsonPath('message', fn (string $pesan) => str_contains($pesan, 'Terlalu banyak percobaan'));

        // Akun lain dari IP yang sama tetap bisa login
        $this->postJson('/api/login', ['username' => 'bendahara1.fti', 'password' => 'password123'])->assertOk();
    }
}
