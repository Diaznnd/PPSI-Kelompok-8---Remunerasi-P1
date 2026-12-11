<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RiwayatStatusKepegawaian extends Model
{
    protected $table = 'riwayat_status_kepegawaian';

    protected $fillable = [
        'NIP',
        'status_lama',
        'status_baru',
        'tmt',
        'akun_id',
    ];

    protected function casts(): array
    {
        return [
            'tmt' => 'date',
        ];
    }

    public function pegawai(): BelongsTo
    {
        return $this->belongsTo(Pegawai::class, 'NIP', 'NIP');
    }
}
