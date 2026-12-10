<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Penyimpanan permanen pengaturan sistem (kunci => nilai JSON), pengganti Cache.
 */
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

    /**
     * Ambil nilai konfigurasi; kembalikan $default bila belum pernah disimpan.
     */
    public static function ambil(string $kunci, mixed $default = null): mixed
    {
        $baris = static::where('kunci', $kunci)->first();

        return $baris === null ? $default : ($baris->nilai['v'] ?? $default);
    }

    /**
     * Simpan (insert/update) nilai konfigurasi.
     */
    public static function simpan(string $kunci, mixed $nilai, ?string $diubahOleh = null): void
    {
        static::updateOrCreate(
            ['kunci' => $kunci],
            ['nilai' => ['v' => $nilai], 'diubah_oleh' => $diubahOleh]
        );
    }
}
