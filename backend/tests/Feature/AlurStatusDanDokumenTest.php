<?php

namespace Tests\Feature;

use App\Models\Akun;
use App\Models\DokumenPendukung;
use App\Models\Pegawai;
use App\Models\PengajuanP1;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use App\Models\UsulanJabatan;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AlurStatusDanDokumenTest extends TestCase
{
    use DatabaseTransactions;

    /**
     * @return array{0: Akun, 1: int}
     */
    private function pjUnit(): array
    {
        $roleUnit = RoleUnit::where('peran', 'penanggung_jawab')->where('aktif', true)->first();
        $this->assertNotNull($roleUnit, 'Seeder harus memiliki minimal satu PJ Unit aktif.');

        return [Akun::findOrFail($roleUnit->role_id), (int) $roleUnit->unit_id];
    }

    private function usulanDenganDokumen(int $unitId): array
    {
        Storage::fake('public');
        $path = UploadedFile::fake()->create('sk.pdf', 10, 'application/pdf')->store('dokumen-jabatan', 'public');

        $dokumen = DokumenPendukung::forceCreate([
            'nama_file' => 'SK_Uji.pdf',
            'file_path' => $path,
            'jenis_dokumen' => 'SK Jabatan',
        ]);

        $usulan = UsulanJabatan::forceCreate([
            'unit_id' => $unitId,
            'dokumen_id' => $dokumen->id,
            'status' => 'menunggu_pj',
        ]);

        return [$usulan, $dokumen];
    }

    public function test_pj_unit_bisa_melihat_dan_mengunduh_dokumen_usulan_unitnya(): void
    {
        [$pj, $unitId] = $this->pjUnit();
        [$usulan, $dokumen] = $this->usulanDenganDokumen($unitId);
        Sanctum::actingAs($pj);

        $detail = $this->getJson("/api/pj-unit/usulan-jabatan/{$usulan->id}")->assertOk();
        $url = $detail->json('data.dokumen_sk.url');
        $this->assertStringContainsString("/api/pj-unit/usulan-jabatan/{$usulan->id}/dokumen/{$dokumen->id}", $url);

        $this->get("/api/pj-unit/usulan-jabatan/{$usulan->id}/dokumen/{$dokumen->id}")
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf');

        $this->get("/api/pj-unit/usulan-jabatan/{$usulan->id}/dokumen/{$dokumen->id}?download=1")
            ->assertOk()
            ->assertDownload('SK_Uji.pdf');
    }

    public function test_pj_unit_tidak_bisa_mengambil_dokumen_di_luar_usulannya(): void
    {
        [$pj, $unitId] = $this->pjUnit();
        [$usulan] = $this->usulanDenganDokumen($unitId);
        $dokumenLain = DokumenPendukung::forceCreate([
            'nama_file' => 'Lain.pdf',
            'file_path' => 'dokumen-jabatan/lain.pdf',
        ]);
        Sanctum::actingAs($pj);

        $this->getJson("/api/pj-unit/usulan-jabatan/{$usulan->id}/dokumen/{$dokumenLain->id}")
            ->assertNotFound();
    }

    public function test_nonaktifkan_pegawai_hanya_menerima_alasan_resmi(): void
    {
        $akun = Akun::create([
            'username' => 'kep_uji_nonaktif',
            'password' => bcrypt('rahasia'),
            'peran' => 'kepegawaian',
            'aktif' => true,
        ]);
        Sanctum::actingAs($akun, ['*']);
        $pegawai = Pegawai::where('aktif', true)->firstOrFail();

        $this->patchJson("/api/kepegawaian/pegawai/{$pegawai->NIP}/nonaktifkan", ['alasan' => 'Tugas belajar'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('alasan');

        $this->patchJson("/api/kepegawaian/pegawai/{$pegawai->NIP}/nonaktifkan", ['alasan' => 'Mutasi keluar instansi'])
            ->assertOk();

        $this->assertFalse((bool) $pegawai->fresh()->aktif);
        $this->assertSame('Mutasi keluar instansi', $pegawai->fresh()->alasan_nonaktif);
    }

    public function test_upt_tidak_bisa_mengesahkan_pengajuan_yang_belum_diverifikasi(): void
    {
        $upt = Akun::where('peran', 'upt_remunerasi')->firstOrFail();
        Sanctum::actingAs($upt);

        $pengajuan = PengajuanP1::forceCreate([
            'unit_id' => UnitKerja::query()->value('id'),
            'status' => 'diajukan',
            'periode' => '2026-11',
        ]);

        $this->postJson("/api/upt-remunerasi/pengesahan/{$pengajuan->id}/sahkan")
            ->assertUnprocessable();

        $this->assertSame('diajukan', $pengajuan->fresh()->status);
    }
}
