<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Pengaduan extends Model
{
    use HasFactory;

    protected $table = 'pengaduan';

    protected $fillable = [
        'NIP',
        'unit_id',
        'presensi_report_id',
        'judul',
        'uraian',
        'lampiran_path',
        'lampiran_nama',
        'status',
        'diajukan_at',
        'diselesaikan_at',
        'periode',
        'tanggal_absensi',
        'status_tercatat',
        'status_diajukan',
        'jam_masuk_diajukan',
        'jam_pulang_diajukan',
        'koreksi_diterapkan',
    ];

    protected function casts(): array
    {
        return [
            'diajukan_at' => 'datetime',
            'diselesaikan_at' => 'datetime',
            'tanggal_absensi' => 'date',
            'koreksi_diterapkan' => 'boolean',
        ];
    }

    public function pegawai(): BelongsTo
    {
        return $this->belongsTo(Pegawai::class, 'NIP', 'NIP');
    }

    public function unitKerja(): BelongsTo
    {
        return $this->belongsTo(UnitKerja::class, 'unit_id');
    }

    public function presensiReport(): BelongsTo
    {
        return $this->belongsTo(PresensiReport::class, 'presensi_report_id');
    }

    public function tanggapan(): HasMany
    {
        return $this->hasMany(TanggapanPengaduan::class, 'pengaduan_id')->orderBy('dikirim_at', 'asc');
    }
}
