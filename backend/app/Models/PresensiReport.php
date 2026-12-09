<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PresensiReport extends Model
{
    use HasFactory;

    protected $table = 'presensi_report';

    protected $fillable = [
        'unit_id',
        'jenis_pegawai',
        'NIP',
        'nama_file',
        'masa_file',
        'file_hash',
        'status',
        'status_approval',
        'jumlah_valid',
        'jumlah_gagal',
        'baris_gagal',
        'durasi',
        'dimpor_at',
        'periode',
        'approved_by_nip',
        'approved_at',
        'catatan_approval',
        'alasan_penolakan',
        'diajukan_by_nip',
        'diajukan_at',
        'dikembalikan_by_nip',
        'dikembalikan_at',
        'catatan_dikembalikan',
        'dibatalkan_by_nip',
        'dibatalkan_at',
        'siap_perhitungan',
    ];

    protected function casts(): array
    {
        return [
            'baris_gagal' => 'array',
            'dimpor_at' => 'datetime',
            'approved_at' => 'datetime',
            'diajukan_at' => 'datetime',
            'dikembalikan_at' => 'datetime',
            'dibatalkan_at' => 'datetime',
            'jumlah_valid' => 'integer',
            'jumlah_gagal' => 'integer',
            'siap_perhitungan' => 'boolean',
        ];
    }

    public function unitKerja(): BelongsTo
    {
        return $this->belongsTo(UnitKerja::class, 'unit_id');
    }

    public function pegawai(): BelongsTo
    {
        return $this->belongsTo(Pegawai::class, 'NIP', 'NIP');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(Pegawai::class, 'approved_by_nip', 'NIP');
    }

    public function pengaju(): BelongsTo
    {
        return $this->belongsTo(Pegawai::class, 'diajukan_by_nip', 'NIP');
    }

    public function pengembalikan(): BelongsTo
    {
        return $this->belongsTo(Pegawai::class, 'dikembalikan_by_nip', 'NIP');
    }

    public function pembatal(): BelongsTo
    {
        return $this->belongsTo(Pegawai::class, 'dibatalkan_by_nip', 'NIP');
    }

    public function presensiBulanan(): HasMany
    {
        return $this->hasMany(PresensiBulanan::class, 'presensi_report_id');
    }

    /**
     * Check if report can be approved (status is valid and waiting for approval)
     */
    public function canBeApproved(): bool
    {
        return $this->status === 'valid' && in_array($this->status_approval, ['menunggu_approval', 'diajukan'], true);
    }

    /**
     * Check if report allows calculation to proceed
     */
    public function isReadyForCalculation(): bool
    {
        return $this->status_approval === 'disetujui' && $this->siap_perhitungan;
    }

    /**
     * Check if report is locked (status = disetujui)
     */
    public function isLocked(): bool
    {
        return $this->status_approval === 'disetujui';
    }

    /**
     * Check if report can be submitted to PJ
     */
    public function canBeSubmitted(): bool
    {
        return $this->status_approval === 'draft' && $this->jumlah_valid > 0;
    }

    /**
     * Check if report can be cancelled (pengajuan can be withdrawn)
     */
    public function canBeCancelled(): bool
    {
        return in_array($this->status_approval, ['menunggu_approval', 'diajukan'], true);
    }

    /**
     * Check if report can be edited
     */
    public function canBeEdited(): bool
    {
        return in_array($this->status_approval, ['draft', 'dikembalikan']);
    }

    /**
     * Check if report can be deleted
     */
    public function canBeDeleted(): bool
    {
        return $this->status_approval === 'draft';
    }
}
