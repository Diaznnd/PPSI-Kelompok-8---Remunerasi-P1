<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Header keamanan standar untuk setiap respons.
 * HSTS hanya dikirim lewat koneksi HTTPS saat config('app.force_https') aktif,
 * sehingga pengembangan di http://localhost tidak terdampak.
 */
class HeaderKeamanan
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        $headers = $response->headers;

        $headers->set('X-Content-Type-Options', 'nosniff');
        $headers->set('X-Frame-Options', 'DENY');
        $headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

        // Respons API berupa JSON/berkas unduhan: tidak perlu memuat sumber apa pun.
        if ($request->is('api/*')) {
            $headers->set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
        }

        $hstsMaxAge = (int) config('app.hsts_max_age', 31536000);
        if (config('app.force_https') && $request->secure() && $hstsMaxAge > 0) {
            $headers->set('Strict-Transport-Security', "max-age={$hstsMaxAge}; includeSubDomains");
        }

        return $response;
    }
}
