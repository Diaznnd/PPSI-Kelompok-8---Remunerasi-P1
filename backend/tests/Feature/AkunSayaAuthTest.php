<?php

namespace Tests\Feature;

use App\Models\Akun;
use App\Models\Pegawai;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AkunSayaAuthTest extends TestCase
{
    use DatabaseTransactions;

    private function akunPegawai(string $password = 'Rahasia123'): Akun
    {
        $pegawai = Pegawai::whereNotNull('email')->firstOrFail();

        return Akun::create([
            'NIP' => $pegawai->NIP,
            'username' => 'akun-saya-'.uniqid(),
            'password' => bcrypt($password),
            'peran' => 'pegawai',
            'aktif' => true,
        ]);
    }

    public function test_login_dan_me_mengirim_email_pegawai_dan_waktu_login_sesi(): void
    {
        $akun = $this->akunPegawai();

        $login = $this->postJson('/api/login', ['username' => $akun->username, 'password' => 'Rahasia123'])
            ->assertOk()
            ->assertJsonPath('akun.email', $akun->pegawai->email);

        $loginAt = $login->json('akun.login_at');
        $this->assertNotNull($loginAt);

        $this->withHeader('Authorization', 'Bearer '.$login->json('token'))
            ->getJson('/api/me')
            ->assertOk()
            ->assertJsonPath('email', $akun->pegawai->email)
            ->assertJsonPath('login_at', $loginAt);
    }

    public function test_ubah_kata_sandi_memvalidasi_aturan_dan_kata_sandi_lama(): void
    {
        $akun = $this->akunPegawai();
        $this->actingAs($akun, 'sanctum');

        $this->putJson('/api/update-password', [
            'current_password' => 'Rahasia123',
            'new_password' => 'lemah123',
            'new_password_confirmation' => 'lemah123',
        ])->assertUnprocessable()->assertJsonValidationErrors('new_password');

        $this->putJson('/api/update-password', [
            'current_password' => 'SalahLama1',
            'new_password' => 'BaruKuat123',
            'new_password_confirmation' => 'BaruKuat123',
        ])->assertUnprocessable()->assertJsonValidationErrors('current_password');

        $this->putJson('/api/update-password', [
            'current_password' => 'Rahasia123',
            'new_password' => 'BaruKuat123',
            'new_password_confirmation' => 'BaruKuat123',
        ])->assertOk();

        $this->assertTrue(Hash::check('BaruKuat123', $akun->fresh()->password));
    }
}
