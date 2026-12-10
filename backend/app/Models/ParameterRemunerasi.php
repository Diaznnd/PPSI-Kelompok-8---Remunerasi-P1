<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ParameterRemunerasi extends Model
{
    use HasFactory;

    protected $table = 'parameter_remunerasi';

    protected $fillable = [
        'kode',
        'nama',
        'kategori',
        'nilai',
        'satuan',
        'dihitung_ambang',
        'keterangan',
        'batas_min',
        'batas_maks',
        'berlaku_mulai',
        'berlaku_sampai',
        'dasar_hukum',
    ];

    protected function casts(): array
    {
        return [
            'nilai' => 'decimal:4',
            'dihitung_ambang' => 'boolean',
            'batas_min' => 'decimal:4',
            'batas_maks' => 'decimal:4',
            'berlaku_mulai' => 'date',
            'berlaku_sampai' => 'date',
        ];
    }
}
