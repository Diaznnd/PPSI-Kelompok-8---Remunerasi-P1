<?php

use App\Http\Middleware\CatatAktivitasSesi;
use App\Http\Middleware\CekModeSistem;
use App\Http\Middleware\CekPeran;
use App\Http\Middleware\CheckAbility;
use App\Http\Middleware\CheckPresensiLock;
use App\Http\Middleware\HeaderKeamanan;
use App\Http\Middleware\PaksaHttps;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->alias([
            'peran' => CekPeran::class,
            'ability' => CheckAbility::class,
            'presensi.lock' => CheckPresensiLock::class,
        ]);

        // Catat aktivitas pengguna per sesi untuk batas sesi tanpa aktivitas (config sanctum.idle_timeout)
        $middleware->api(append: [CatatAktivitasSesi::class, CekModeSistem::class]);

        // HTTPS produksi: percayai proxy/load balancer (TRUSTED_PROXIES, mis. "*" atau daftar IP dipisah koma)
        // agar Laravel mengenali koneksi HTTPS asli lewat header X-Forwarded-*.
        // Di Railway, semua lalu lintas selalu lewat proxy Railway: percayai otomatis bila TRUSTED_PROXIES tidak diisi.
        $proxyTepercaya = (string) env('TRUSTED_PROXIES', env('RAILWAY_ENVIRONMENT_NAME') || env('RAILWAY_PROJECT_ID') ? '*' : '');
        if ($proxyTepercaya !== '') {
            $middleware->trustProxies(at: $proxyTepercaya === '*' ? '*' : array_map('trim', explode(',', $proxyTepercaya)));
        }

        // Harus SETELAH TrustProxies (bawaan, urutan pertama) agar $request->secure() membaca X-Forwarded-Proto dari proxy.
        $middleware->append(PaksaHttps::class);
        $middleware->append(HeaderKeamanan::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
