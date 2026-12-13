<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class CatatAktivitasSesi
{
    public const HEADER_LATAR = 'X-Aktivitas-Latar';

    private const JEDA_SIMPAN_DETIK = 30;

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if ($request->hasHeader(self::HEADER_LATAR)) {
            return $response;
        }

        $token = $request->user()?->currentAccessToken();
        if ($token instanceof PersonalAccessToken && $token->exists && $token->getKey()) {
            $terakhir = $token->getAttribute('aktivitas_terakhir_at');
            if (! $terakhir || now()->diffInSeconds($terakhir, true) >= self::JEDA_SIMPAN_DETIK) {
                $token->forceFill(['aktivitas_terakhir_at' => now()])->save();
            }
        }

        return $response;
    }
}
