<?php

namespace Tests\Feature;

use App\Models\Akun;
use App\Models\RoleUnit;
use App\Models\UsulanJabatan;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class UsulanJabatanPelakuTest extends TestCase
{
    use DatabaseTransactions;

    public function test_daftar_usulan_pj_menyebut_nama_pj_yang_memutuskan(): void
    {
        $pj = Akun::with('pegawai')->where('username', 'pj.fti')->firstOrFail();
        $unitId = RoleUnit::where('role_id', $pj->id)->where('peran', 'penanggung_jawab')->value('unit_id');
        $dasar = UsulanJabatan::where('unit_id', $unitId)->firstOrFail();

        $usulan = $dasar->replicate();
        $usulan->fill([
            'jenis_perubahan' => 'Promosi',
            'status' => 'disetujui_pj',
            'approved_by_pj_id' => $pj->id,
            'approved_by_pj_at' => now()->setTime(9, 15),
        ])->save();

        $respon = $this->actingAs($pj, 'sanctum')
            ->getJson('/api/pj-unit/usulan-jabatan?status=semua')
            ->assertOk();

        $baris = collect($respon->json('data'))->firstWhere('raw_id', $usulan->id);
        $this->assertNotNull($baris);
        $this->assertSame($pj->pegawai->nama, $baris['approved_by_pj']);
        $this->assertSame($pj->pegawai->nama, $baris['diputuskan_oleh']);
        $this->assertSame($pj->pegawai->nama, $respon->json('stats.terakhir_disetujui.nama'));
    }
}
