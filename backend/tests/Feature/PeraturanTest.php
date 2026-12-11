<?php

namespace Tests\Feature;

use App\Models\Akun;
use Tests\TestCase;

class PeraturanTest extends TestCase
{
    public function test_semua_peran_dapat_membaca_parameter_dan_grade(): void
    {
        foreach (['pj.fti', 'bendahara1.fti', 'kepegawaian1.fti', 'verifikator', 'upt'] as $username) {
            $akun = Akun::where('username', $username)->firstOrFail();

            $this->actingAs($akun, 'sanctum')
                ->getJson('/api/peraturan')
                ->assertOk()
                ->assertJsonPath('parameter.0.kode', fn ($kode) => is_string($kode))
                ->assertJsonFragment(['kode' => 'PERSEN_P1'])
                ->assertJsonStructure(['grade' => [['kode_grade', 'nilai']]]);
        }
    }

    public function test_peraturan_membutuhkan_login(): void
    {
        $this->getJson('/api/peraturan')->assertUnauthorized();
    }
}
