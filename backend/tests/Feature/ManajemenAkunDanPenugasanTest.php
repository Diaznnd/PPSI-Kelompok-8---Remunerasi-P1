<?php

namespace Tests\Feature;

use App\Models\Akun;
use App\Models\Notifikasi;
use App\Models\Pegawai;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ManajemenAkunDanPenugasanTest extends TestCase
{
    use DatabaseTransactions;

    public function test_tambah_pegawai_mengirim_notif_ke_upt_dan_bisa_login_via_email_username_nip(): void
    {
        $unitFti = UnitKerja::where('kode', 'FTI')->first()
            ?? UnitKerja::create(['kode' => 'FTI-TST', 'nama' => 'Fakultas Teknologi Informasi Uji', 'jenis' => 'Fakultas', 'aktif' => true]);

        $akunUpt = Akun::create([
            'username' => 'upt.uji.notif',
            'NIP' => null,
            'password' => Hash::make('password123'),
            'peran' => 'upt_remunerasi',
            'aktif' => true,
        ]);
        RoleUnit::create(['role_id' => $akunUpt->id, 'unit_id' => null, 'peran' => 'upt_remunerasi', 'aktif' => true]);

        $akunKepeg = Akun::create([
            'username' => 'kepeg.uji.notif',
            'NIP' => null,
            'password' => Hash::make('password123'),
            'peran' => 'kepegawaian',
            'aktif' => true,
        ]);
        RoleUnit::create(['role_id' => $akunKepeg->id, 'unit_id' => $unitFti->id, 'peran' => 'kepegawaian', 'aktif' => true]);

        Sanctum::actingAs($akunKepeg);
        $this->postJson('/api/kepegawaian/pegawai', [
            'NIP' => '199912312026012099',
            'nama' => 'Kezia Uji Integrasi',
            'email' => 'kezia.uji@unand.ac.id',
            'jenis' => 'Tenaga Kependidikan',
            'status_kepegawaian' => 'PNS',
        ])->assertCreated();

        $notif = Notifikasi::where('akun_id', $akunUpt->id)
            ->where('peran_tujuan', 'upt_remunerasi')
            ->where('judul', 'Pegawai Baru Menunggu Pembuatan Akun')
            ->first();
        $this->assertNotNull($notif);

        Sanctum::actingAs($akunUpt);
        $masterRes = $this->getJson('/api/upt-remunerasi/master/pegawai')->assertOk();
        $found = collect($masterRes->json('data'))->firstWhere('nip', '199912312026012099');
        $this->assertNotNull($found);
        $this->assertSame('kezia.uji@unand.ac.id', $found['email']);

        $this->postJson('/api/upt-remunerasi/akun', [
            'username' => 'kezia.uji',
            'NIP' => '199912312026012099',
            'email' => 'kezia.uji@unand.ac.id',
            'peran' => 'pegawai',
            'unit_id' => $unitFti->id,
        ])->assertCreated();

        // Login via username, email institusi, dan NIP dengan password123 harus berhasil semua
        $this->postJson('/api/login', ['username' => 'kezia.uji', 'password' => 'password123'])->assertOk();
        $this->postJson('/api/login', ['username' => 'kezia.uji@unand.ac.id', 'password' => 'password123'])->assertOk();
        $this->postJson('/api/login', ['username' => '199912312026012099', 'password' => 'password123'])->assertOk();
    }

    public function test_validasi_unit_penugasan_pejabat_dan_verifikator_dari_upt(): void
    {
        $unitA = UnitKerja::where('kode', 'FTI')->first()
            ?? UnitKerja::create(['kode' => 'FTI-U2', 'nama' => 'Fakultas Teknologi Informasi Uji', 'jenis' => 'Fakultas', 'aktif' => true]);
        $unitB = UnitKerja::where('kode', 'FK')->first()
            ?? UnitKerja::create(['kode' => 'FK-U2', 'nama' => 'Fakultas Kedokteran Uji', 'jenis' => 'Fakultas', 'aktif' => true]);
        $unitUpt = UnitKerja::where('kode', 'UPT-REMUN')->first()
            ?? UnitKerja::create(['kode' => 'UPT-REMUN', 'nama' => 'UPT Remunerasi', 'jenis' => 'UPT', 'aktif' => true]);

        $akunUpt = Akun::create([
            'username' => 'upt.uji.role',
            'NIP' => null,
            'password' => Hash::make('password123'),
            'peran' => 'upt_remunerasi',
            'aktif' => true,
        ]);
        RoleUnit::create(['role_id' => $akunUpt->id, 'unit_id' => null, 'peran' => 'upt_remunerasi', 'aktif' => true]);

        $pegUnitB = Pegawai::create([
            'NIP' => '199902022026012002',
            'unit_id' => $unitB->id,
            'nama' => 'Pegawai Unit B',
            'email' => 'peg.b@unand.ac.id',
            'jenis' => 'Tendik',
            'aktif' => true,
        ]);

        $pegUpt = Pegawai::create([
            'NIP' => '199902022026012003',
            'unit_id' => $unitUpt->id,
            'nama' => 'Pegawai UPT Remun',
            'email' => 'peg.upt@unand.ac.id',
            'jenis' => 'Tendik',
            'aktif' => true,
        ]);

        Sanctum::actingAs($akunUpt);

        // Pegawai Unit B tidak boleh ditugaskan di Unit A
        $this->postJson('/api/upt-remunerasi/akun/penugasan-unit', [
            'unit_id' => $unitA->id,
            'peran' => 'bendahara',
            'nip' => $pegUnitB->NIP,
            'nomor_sk' => 'SK/001/2026',
        ])->assertStatus(422);

        // Pegawai non-UPT tidak boleh dijadikan Verifikator
        $this->postJson('/api/upt-remunerasi/akun/penugasan-sistem', [
            'peran' => 'verifikator',
            'aksi' => 'assign',
            'nip' => $pegUnitB->NIP,
            'nomor_sk' => 'SK/002/2026',
        ])->assertStatus(422);

        // Pegawai unit UPT Remunerasi boleh dijadikan Verifikator
        $this->postJson('/api/upt-remunerasi/akun/penugasan-sistem', [
            'peran' => 'verifikator',
            'aksi' => 'assign',
            'nip' => $pegUpt->NIP,
            'nomor_sk' => 'SK/003/2026',
        ])->assertOk();
    }
}
