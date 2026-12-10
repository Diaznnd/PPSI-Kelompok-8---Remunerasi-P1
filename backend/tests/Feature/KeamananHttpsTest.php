<?php

namespace Tests\Feature;

use Illuminate\Http\Middleware\TrustProxies;
use Tests\TestCase;

class KeamananHttpsTest extends TestCase
{
    public function test_lokal_tanpa_force_https_tidak_dialihkan_dan_tanpa_hsts(): void
    {
        config(['app.force_https' => false]);

        $this->get('http://localhost/up')
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('X-Frame-Options', 'DENY')
            ->assertHeaderMissing('Strict-Transport-Security');
    }

    public function test_produksi_mengalihkan_http_ke_https_dengan_metode_tetap(): void
    {
        config(['app.force_https' => true]);

        $this->post('http://localhost/api/auth/login?x=1', ['username' => 'a'])
            ->assertStatus(308)
            ->assertRedirect('https://localhost/api/auth/login?x=1');
    }

    public function test_request_https_lewat_proxy_tepercaya_tidak_dialihkan_berulang(): void
    {
        config(['app.force_https' => true]);
        TrustProxies::at('*');

        try {
            // Seperti di Railway: proxy menerima HTTPS lalu meneruskan ke aplikasi lewat HTTP.
            $this->withHeaders(['X-Forwarded-Proto' => 'https', 'X-Forwarded-Port' => '443'])
                ->postJson('http://localhost/api/login', [])
                ->assertStatus(422);
        } finally {
            TrustProxies::flushState();
        }
    }

    public function test_health_check_tidak_dialihkan_agar_platform_bisa_memeriksa_lewat_http(): void
    {
        config(['app.force_https' => true]);

        $this->get('http://localhost/up')->assertOk();
    }

    public function test_produksi_https_mengirim_hsts(): void
    {
        config(['app.force_https' => true, 'app.hsts_max_age' => 31536000]);

        $this->get('https://localhost/up')
            ->assertOk()
            ->assertHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    public function test_respons_api_memiliki_content_security_policy(): void
    {
        $this->getJson('http://localhost/api/rute-tidak-ada')
            ->assertHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    }
}
