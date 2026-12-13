<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\PersonalAccessToken;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
    }

    public function boot(): void
    {
        RateLimiter::for('login', fn (Request $request) => Limit::perMinute(5)
            ->by(mb_strtolower((string) $request->input('username')).'|'.$request->ip())
            ->response(fn (Request $request, array $headers) => response()->json([
                'message' => 'Terlalu banyak percobaan masuk. Coba lagi dalam '.($headers['Retry-After'] ?? 60).' detik.',
            ], 429, $headers)));

        if (config('app.force_https')) {
            URL::forceScheme('https');
        }

        Sanctum::authenticateAccessTokensUsing(function (PersonalAccessToken $token, bool $isValid): bool {
            $batasMenit = (int) config('sanctum.idle_timeout', 30);
            if (! $isValid || $batasMenit <= 0) {
                return $isValid;
            }

            $terakhir = $token->getAttribute('aktivitas_terakhir_at') ?? $token->created_at;
            if ($terakhir && Carbon::parse($terakhir)->gt(now()->subMinutes($batasMenit))) {
                return true;
            }

            $token->delete();

            return false;
        });
    }
}
