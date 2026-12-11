<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Satu jabatan pengelola (struktural/tugas tambahan) yang dijabat pegawai pada rentang TMT tertentu.
 */
class PegawaiJabatanPengelola extends Model
{
    protected $table = 'pegawai_jabatan_pengelola';

    protected $fillable = [
        'NIP',
        'jabatan_id',
        'usulan_jabatan_id',
        'nomor_sk',
        'tmt_mulai',
        'tmt_selesai',
        'usulan_berakhir_id',
    ];

    protected function casts(): array
    {
        return [
            'tmt_mulai' => 'date',
            'tmt_selesai' => 'date',
        ];
    }

    public function jabatan(): BelongsTo
    {
        return $this->belongsTo(Jabatan::class, 'jabatan_id');
    }

    public function pegawai(): BelongsTo
    {
        return $this->belongsTo(Pegawai::class, 'NIP', 'NIP');
    }
}
