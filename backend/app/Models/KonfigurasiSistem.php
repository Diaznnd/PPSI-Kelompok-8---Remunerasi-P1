<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class KonfigurasiSistem extends Model
{
    protected $table = 'konfigurasi_sistem';

    protected $fillable = [
        'kunci',
        'nilai',
        'diubah_oleh',
    ];

    protected function casts(): array
    {
        return [
            'nilai' => 'array',
        ];
    }

    public static function ambil(string $kunci, mixed $default = null): mixed
    {
        $baris = static::where('kunci', $kunci)->first();

        return $baris === null ? $default : ($baris->nilai['v'] ?? $default);
    }

    public static function simpan(string $kunci, mixed $nilai, ?string $diubahOleh = null): void
    {
        static::updateOrCreate(
            ['kunci' => $kunci],
            ['nilai' => ['v' => $nilai], 'diubah_oleh' => $diubahOleh]
        );
    }
}
