<?php

namespace Tests\Feature;

use App\Jobs\KirimWebPush;
use App\Models\Akun;
use App\Models\LanggananPush;
use App\Models\Notifikasi;
use App\Models\Pegawai;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Bus;
use Tests\TestCase;

class WebPushTest extends TestCase
{
    use DatabaseTransactions;

    private const ENDPOINT = 'https://push.contoh.test/kirim/abc123';

    private function akunBaru(): Akun
    {
        return Akun::create([
            'NIP' => Pegawai::firstOrFail()->NIP,
            'username' => 'push-'.uniqid(),
            'password' => bcrypt('Rahasia123'),
            'peran' => 'pegawai',
            'aktif' => true,
        ]);
    }

    private function aktifkanVapid(): void
    {
        config()->set('services.webpush.public_key', 'kunci-publik-uji');
        config()->set('services.webpush.private_key', 'kunci-privat-uji');
    }

    public function test_kunci_publik_hanya_diberikan_saat_vapid_dikonfigurasi(): void
    {
        $akun = $this->akunBaru();

        $this->actingAs($akun, 'sanctum')->getJson('/api/push/kunci')
            ->assertOk()->assertExactJson(['aktif' => false, 'public_key' => null]);

        $this->aktifkanVapid();
        $this->actingAs($akun, 'sanctum')->getJson('/api/push/kunci')
            ->assertOk()->assertExactJson(['aktif' => true, 'public_key' => 'kunci-publik-uji']);
    }

    public function test_langganan_disimpan_sekali_per_endpoint_dan_bisa_dihapus(): void
    {
        $akun = $this->akunBaru();
        $payload = ['endpoint' => self::ENDPOINT, 'keys' => ['p256dh' => 'p256', 'auth' => 'auth']];

        $this->actingAs($akun, 'sanctum')->postJson('/api/push/langganan', $payload)->assertOk();
        $this->actingAs($akun, 'sanctum')->postJson('/api/push/langganan', $payload)->assertOk();

        $this->assertSame(1, LanggananPush::where('akun_id', $akun->id)->count());

        $this->actingAs($akun, 'sanctum')
            ->deleteJson('/api/push/langganan', ['endpoint' => self::ENDPOINT])
            ->assertOk();

        $this->assertDatabaseMissing('langganan_push', ['akun_id' => $akun->id]);
    }

    public function test_endpoint_non_https_ditolak(): void
    {
        $this->actingAs($this->akunBaru(), 'sanctum')
            ->postJson('/api/push/langganan', [
                'endpoint' => 'http://push.contoh.test/kirim',
                'keys' => ['p256dh' => 'p', 'auth' => 'a'],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('endpoint');
    }

    public function test_notifikasi_baru_memicu_web_push_hanya_saat_aktif(): void
    {
        Bus::fake();
        $akun = $this->akunBaru();

        Notifikasi::create(['akun_id' => $akun->id, 'judul' => 'A', 'pesan' => 'a', 'dibaca' => false, 'dibuat_at' => now()]);
        Bus::assertNotDispatchedAfterResponse(KirimWebPush::class);

        $this->aktifkanVapid();
        $n = Notifikasi::create(['akun_id' => $akun->id, 'judul' => 'B', 'pesan' => 'b', 'dibaca' => false, 'dibuat_at' => now()]);
        Bus::assertDispatchedAfterResponse(KirimWebPush::class, fn (KirimWebPush $job) => $job->notifikasiId === $n->id);
    }
}
