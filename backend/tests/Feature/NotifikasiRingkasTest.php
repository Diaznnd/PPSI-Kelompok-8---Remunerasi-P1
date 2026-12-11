<?php

namespace Tests\Feature;

use App\Models\Akun;
use App\Models\Notifikasi;
use App\Models\Pegawai;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class NotifikasiRingkasTest extends TestCase
{
    use DatabaseTransactions;

    private function akunBaru(): Akun
    {
        return Akun::create([
            'NIP' => Pegawai::firstOrFail()->NIP,
            'username' => 'notif-'.uniqid(),
            'password' => bcrypt('Rahasia123'),
            'peran' => 'pegawai',
            'aktif' => true,
        ]);
    }

    public function test_ringkas_hanya_menghitung_notifikasi_milik_akun(): void
    {
        $akun = $this->akunBaru();
        $lain = $this->akunBaru();

        Notifikasi::create(['akun_id' => $akun->id, 'judul' => 'A', 'pesan' => 'a', 'dibaca' => true, 'dibuat_at' => now()]);
        $terbaru = Notifikasi::create(['akun_id' => $akun->id, 'judul' => 'B', 'pesan' => 'b', 'dibaca' => false, 'dibuat_at' => now()]);
        Notifikasi::create(['akun_id' => $lain->id, 'judul' => 'C', 'pesan' => 'c', 'dibaca' => false, 'dibuat_at' => now()]);

        $this->actingAs($akun, 'sanctum')
            ->getJson('/api/notifikasi/ringkas')
            ->assertOk()
            ->assertExactJson(['belum_dibaca' => 1, 'terbaru_id' => $terbaru->id]);
    }

    public function test_ringkas_membutuhkan_login(): void
    {
        $this->getJson('/api/notifikasi/ringkas')->assertUnauthorized();
    }
}
