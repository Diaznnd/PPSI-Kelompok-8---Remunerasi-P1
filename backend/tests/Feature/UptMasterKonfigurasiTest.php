<?php

namespace Tests\Feature;

use App\Models\Akun;
use App\Models\Grade;
use App\Models\KonfigurasiSistem;
use App\Models\ParameterRemunerasi;
use App\Services\UsulanJabatanService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class UptMasterKonfigurasiTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        Sanctum::actingAs(Akun::where('peran', 'upt_remunerasi')->firstOrFail());
    }

    public function test_grade_yang_masih_dipakai_tidak_bisa_dinonaktifkan(): void
    {
        $grade = Grade::has('jabatan')->firstOrFail();

        $this->patchJson("/api/upt-remunerasi/master/grade/{$grade->id}/toggle")
            ->assertUnprocessable();

        $this->assertTrue($grade->fresh()->aktif);
    }

    public function test_grade_tanpa_pemakaian_bisa_dinonaktifkan_dan_diaktifkan_kembali(): void
    {
        $grade = Grade::create(['kode_grade' => 'G-UJI-'.uniqid(), 'nilai' => 1000]);

        $this->patchJson("/api/upt-remunerasi/master/grade/{$grade->id}/toggle")
            ->assertOk()->assertJsonPath('aktif', false);
        $this->patchJson("/api/upt-remunerasi/master/grade/{$grade->id}/toggle")
            ->assertOk()->assertJsonPath('aktif', true);
    }

    public function test_perubahan_parameter_muncul_di_riwayat_dan_menyimpan_flag_ambang(): void
    {
        $param = ParameterRemunerasi::where('kode', 'POTONGAN_CUTI_SAKIT')->firstOrFail();

        $this->putJson("/api/upt-remunerasi/master/parameter/{$param->id}", [
            'nilai' => 1.25,
            'berlaku_mulai' => '2026-12-01',
            'dasar_hukum' => 'SK/R/UJI/2026',
            'alasan' => 'Uji riwayat',
            'dihitung_ambang' => false,
        ])->assertOk();

        $this->assertFalse($param->fresh()->dihitung_ambang);

        $item = collect($this->getJson('/api/upt-remunerasi/master/parameter')->assertOk()->json('data'))
            ->firstWhere('id', $param->id);

        $this->assertFalse($item['dihitung_ambang']);
        $this->assertSame('1.25', $item['riwayat'][0]['nilai']);
        $this->assertSame('SK/R/UJI/2026', $item['riwayat'][0]['dasarHukum']);
        $this->assertSame('Uji riwayat', $item['riwayat'][0]['alasan']);
    }

    public function test_cutoff_jabatan_divalidasi_dan_dipakai_service(): void
    {
        $param = ParameterRemunerasi::where('kode', 'CUTOFF_TANGGAL_JABATAN')->firstOrFail();

        $this->putJson("/api/upt-remunerasi/master/parameter/{$param->id}", ['nilai' => 32])
            ->assertUnprocessable();

        $this->putJson("/api/upt-remunerasi/master/parameter/{$param->id}", ['nilai' => 10])
            ->assertOk();

        $service = app(UsulanJabatanService::class);
        $this->assertSame('awal', $service->hitungCutoffMutasi(Carbon::parse('2026-12-10')));
        $this->assertSame('akhir', $service->hitungCutoffMutasi(Carbon::parse('2026-12-11')));
    }

    public function test_konfigurasi_sistem_dan_pengaturan_dokumen_tersimpan_di_database(): void
    {
        $this->putJson('/api/upt-remunerasi/konfigurasi/batas-pengajuan', ['tanggal' => 7])->assertOk();
        $this->assertSame(7, KonfigurasiSistem::ambil('batas_pengajuan'));
        $this->getJson('/api/upt-remunerasi/konfigurasi')->assertOk()->assertJsonPath('batas_pengajuan', 7);

        $payload = [
            'kepalaUpt' => ['nama' => 'Kepala Uji', 'nip' => '1990', 'jabatan' => 'Kepala UPT Remunerasi'],
            'penanggungJawab' => ['nama' => 'WR Uji', 'nip' => '1980', 'jabatan' => 'Wakil Rektor II'],
            'formatNomorAmprah' => 'AMP/{TAHUN}/{URUT}',
            'formatNomorRekap' => 'REKAP/{TAHUN}/{URUT}',
            'kotaTandaTangan' => 'Padang',
        ];

        $this->putJson('/api/upt-remunerasi/konfigurasi/dokumen', $payload)->assertOk();

        $this->getJson('/api/upt-remunerasi/konfigurasi/dokumen')
            ->assertOk()
            ->assertJsonPath('data.kepalaUpt.nama', 'Kepala Uji')
            ->assertJsonPath('data.formatNomorAmprah', 'AMP/{TAHUN}/{URUT}');

        $this->putJson('/api/upt-remunerasi/konfigurasi/dokumen', array_merge($payload, ['kepalaUpt' => ['nama' => '']]))
            ->assertUnprocessable();
    }
}
