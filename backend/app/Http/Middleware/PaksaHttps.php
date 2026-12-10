<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Alihkan permintaan HTTP biasa ke HTTPS bila config('app.force_https') aktif (default: hanya di produksi).
 * Memakai 308 agar metode & isi permintaan (POST/PUT) tetap utuh setelah dialihkan.
 * Health check /up dikecualikan: platform (mis. Railway) memanggilnya langsung lewat HTTP internal.
 */
class PaksaHttps
{
    public function handle(Request $request, Closure $next): Response
    {
        if (config('app.force_https') && ! $request->secure() && ! $request->is('up')) {
            return redirect()->secure($request->getRequestUri(), 308);
        }

        return $next($request);
    }
}
