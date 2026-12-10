<?php

namespace Tests\Feature;

use App\Http\Middleware\CatatAktivitasSesi;
use App\Models\Akun;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class SesiTanpaAktivitasTest extends TestCase
{
    use DatabaseTransactions;

    private string $plainToken;

    private PersonalAccessToken $token;

    protected function setUp(): void
    {
        parent::setUp();
        config(['sanctum.idle_timeout' => 30]);

        $akun = Akun::create(['username' => 'sesi-'.uniqid(), 'password' => bcrypt('x'), 'peran' => 'pegawai', 'aktif' => true]);
        $baru = $akun->createToken('auth-token');
        $this->plainToken = $baru->plainTextToken;
        $this->token = $baru->accessToken;
    }

    private function me(array $header = []): TestResponse
    {
        $this->app['auth']->forgetGuards();

        return $this->getJson('/api/me', ['Authorization' => 'Bearer '.$this->plainToken] + $header);
    }

    public function test_sesi_berakhir_setelah_30_menit_tanpa_aktivitas(): void
    {
        $this->me()->assertOk()->assertJsonPath('sesi_tanpa_aktivitas_menit', 30);

        $this->token->forceFill(['aktivitas_terakhir_at' => now()->subMinutes(29)])->save();
        $this->me()->assertOk();

        $this->token->forceFill(['aktivitas_terakhir_at' => now()->subMinutes(31)])->save();
        $this->me()->assertUnauthorized();
        $this->assertModelMissing($this->token);
    }

    public function test_aktivitas_pengguna_memperpanjang_sesi_tetapi_polling_latar_tidak(): void
    {
        $this->token->forceFill(['aktivitas_terakhir_at' => now()->subMinutes(20)])->save();

        $this->me([CatatAktivitasSesi::HEADER_LATAR => '1'])->assertOk();
        $this->assertTrue(Carbon::parse($this->token->fresh()->aktivitas_terakhir_at)->lt(now()->subMinutes(19)), 'Polling latar tidak boleh memperpanjang sesi.');

        $this->me()->assertOk();
        $this->assertTrue(Carbon::parse($this->token->fresh()->aktivitas_terakhir_at)->gt(now()->subMinute()), 'Aktivitas pengguna memperpanjang sesi.');
    }
}
