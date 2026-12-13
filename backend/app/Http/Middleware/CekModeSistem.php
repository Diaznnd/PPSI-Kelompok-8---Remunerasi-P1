<?php

namespace App\Http\Middleware;

use App\Models\KonfigurasiSistem;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CekModeSistem
{
    public function handle(Request $request, Closure $next): Response
    {
        $mode = (string) KonfigurasiSistem::ambil('mode_sistem', 'normal');
        if ($mode === 'normal') {
            return $next($request);
        }

        if ($request->is('api/auth/login', 'api/auth/logout', 'api/auth/me', 'api/login', 'api/logout', 'api/me', 'up')) {
            return $next($request);
        }

        $user = $request->user() ?? $request->user('sanctum');
        if ($user && method_exists($user, 'hasRole') && $user->hasRole('upt_remunerasi')) {
            return $next($request);
        }

        if ($mode === 'maintenance') {
            return response()->json([
                'message' => 'Sistem sedang dalam mode pemeliharaan (maintenance). Silakan coba beberapa saat lagi.',
                'mode_sistem' => 'maintenance',
            ], 503);
        }

        if ($mode === 'read_only' && ! in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true)) {
            return response()->json([
                'message' => 'Sistem sedang dalam mode Hanya-Baca (Read-Only). Perubahan data dinonaktifkan sementara oleh UPT Remunerasi.',
                'mode_sistem' => 'read_only',
            ], 423);
        }

        return $next($request);
    }
}
