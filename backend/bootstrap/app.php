<?php

use App\Http\Middleware\CatatAktivitasSesi;
use App\Http\Middleware\CekPeran;
use App\Http\Middleware\CheckAbility;
use App\Http\Middleware\CheckPresensiLock;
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
        $middleware->api(append: [CatatAktivitasSesi::class]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
