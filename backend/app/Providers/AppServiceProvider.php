<?php

namespace App\Providers;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\PersonalAccessToken;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Produksi: semua URL yang dibangkitkan (tautan unduhan, redirect, signed URL) memakai https.
        if (config('app.force_https')) {
            URL::forceScheme('https');
        }

        // Sesi berakhir setelah N menit tanpa aktivitas pengguna (config sanctum.idle_timeout).
        Sanctum::authenticateAccessTokensUsing(function (PersonalAccessToken $token, bool $isValid): bool {
            $batasMenit = (int) config('sanctum.idle_timeout', 30);
            if (! $isValid || $batasMenit <= 0) {
                return $isValid;
            }

            $terakhir = $token->getAttribute('aktivitas_terakhir_at') ?? $token->created_at;
            if ($terakhir && Carbon::parse($terakhir)->gt(now()->subMinutes($batasMenit))) {
                return true;
            }

            // Sesi kedaluwarsa: hapus token agar tidak bisa dipakai lagi.
            $token->delete();

            return false;
        });
    }
}
