<?php

namespace Tests\Feature;

use App\Models\Akun;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Route as RouteFacade;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Uji hak akses lintas peran (NFR-04, issue #146 Y9 & #144 L10).
 *
 * Seluruh endpoint per peran dibaca langsung dari daftar route, sehingga endpoint baru otomatis ikut diuji:
 * - tanpa login → 401;
 * - akun yang tidak memiliki peran pemilik endpoint → 403 dari middleware peran (sebelum controller berjalan).
 */
class AksesLintasPeranTest extends TestCase
{
    use DatabaseTransactions;

    /** Prefix route → peran pemilik. */
    private const PREFIX_PERAN = [
        'kepegawaian' => 'kepegawaian',
        'pj-unit' => 'penanggung_jawab',
        'bendahara' => 'bendahara',
        'verifikator' => 'verifikator',
        'upt-remunerasi' => 'upt_remunerasi',
        'pegawai' => 'pegawai',
    ];

    /** Akun hasil seeder untuk tiap peran. */
    private const AKUN_PERAN = [
        'kepegawaian' => 'kepegawaian1.fti',
        'penanggung_jawab' => 'pj.fti',
        'bendahara' => 'bendahara1.fti',
        'verifikator' => 'verifikator',
        'upt_remunerasi' => 'upt',
    ];

    /**
     * @return list<array{method: string, uri: string}>
     */
    private function endpointPrefix(string $prefix): array
    {
        return collect(RouteFacade::getRoutes()->getRoutes())
            ->filter(fn (Route $r) => str_starts_with($r->uri(), "api/{$prefix}/") || $r->uri() === "api/{$prefix}")
            ->map(fn (Route $r) => [
                'method' => collect($r->methods())->reject(fn ($m) => $m === 'HEAD')->first(),
                'uri' => '/'.preg_replace('/\{[^}]+\}/', '1', $r->uri()),
            ])
            ->values()
            ->all();
    }

    /**
     * @return array<string, array{0: string}>
     */
    public static function peranAkun(): array
    {
        return collect(array_keys(self::AKUN_PERAN))
            ->mapWithKeys(fn ($peran) => [$peran => [$peran]])
            ->all() + ['pegawai murni' => ['pegawai']];
    }

    private function akun(string $peran): Akun
    {
        if ($peran === 'pegawai') {
            // Akun pegawai biasa (login dengan NIP) yang tidak memegang peran unit apa pun
            return Akun::where('peran', 'pegawai')->whereDoesntHave('roleUnits', fn ($q) => $q->where('peran', '!=', 'pegawai'))->whereNotNull('NIP')->firstOrFail();
        }

        return Akun::where('username', self::AKUN_PERAN[$peran])->firstOrFail();
    }

    #[DataProvider('peranAkun')]
    public function test_akun_ditolak_pada_endpoint_peran_lain(string $peran): void
    {
        $akun = $this->akun($peran);
        Sanctum::actingAs($akun);

        $diuji = 0;
        $bocor = [];
        foreach (self::PREFIX_PERAN as $prefix => $peranPemilik) {
            if ($akun->hasRole($peranPemilik)) {
                continue;
            }

            foreach ($this->endpointPrefix($prefix) as $endpoint) {
                $status = $this->json($endpoint['method'], $endpoint['uri'])->getStatusCode();
                $diuji++;
                if ($status !== 403) {
                    $bocor[] = "{$endpoint['method']} {$endpoint['uri']} → {$status}";
                }
            }
        }

        $this->assertGreaterThan(0, $diuji);
        $this->assertSame([], $bocor, "Akun {$peran} dapat mengakses endpoint peran lain.");
    }

    public function test_tanpa_login_seluruh_endpoint_peran_menolak_401(): void
    {
        $bocor = [];
        foreach (array_keys(self::PREFIX_PERAN) as $prefix) {
            foreach ($this->endpointPrefix($prefix) as $endpoint) {
                $status = $this->json($endpoint['method'], $endpoint['uri'])->getStatusCode();
                if ($status !== 401) {
                    $bocor[] = "{$endpoint['method']} {$endpoint['uri']} → {$status}";
                }
            }
        }

        $this->assertSame([], $bocor);
    }

    public function test_akun_nonaktif_tidak_bisa_login(): void
    {
        $akun = Akun::where('username', 'bendahara1.fti')->firstOrFail();
        $akun->update(['aktif' => false]);

        $respon = $this->postJson('/api/login', ['username' => 'bendahara1.fti', 'password' => 'password123']);

        $this->assertContains($respon->getStatusCode(), [401, 403, 422]);
        $this->assertNull($respon->json('token'));
    }
}
