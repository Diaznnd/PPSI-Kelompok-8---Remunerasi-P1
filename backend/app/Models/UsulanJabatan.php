<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UsulanJabatan extends Model
{
    use HasFactory;

    protected $table = 'usulan_jabatan';

    protected $fillable = [
        'dokumen_id',
        'dokumen_spmt_id',
        'akun_id',
        'NIP',
        'unit_id',
        'unit_baru_id',
        'effective_unit_id',
        'jabatan_lama_id',
        'jabatan_id',
        'nomor_urutan',
        'tanggal_berlaku',
        'status',
        'alasan',
        'catatan_verifikator',
        'catatan_perbaikan',
        'catatan_pj',
        'jenis_perubahan',
        'jejak',
        'diajukan_at',
        'approved_by_pj_id',
        'approved_by_pj_at',
        'rejected_by_pj_id',
        'rejected_by_pj_at',
        'ditetapkan_at',
        'minggu_mutasi',
        'sumber',
        'nomor_sk',
        'diteruskan_kepegawaian_id',
        'diteruskan_kepegawaian_at',
        'ditolak_kepegawaian_id',
        'ditolak_kepegawaian_at',
        'catatan_kepegawaian',
        'pengelola_berakhir_id',
        'nomor_pak',
        'dokumen_pak_id',
        'dicocokkan_sumber',
    ];

    /** Status pengajuan pegawai yang masih di meja Kepegawaian Unit (belum terlihat PJ Unit). */
    public const STATUS_TAHAP_KEPEGAWAIAN = ['diajukan_pegawai', 'ditolak_kepegawaian'];

    protected function casts(): array
    {
        return [
            'tanggal_berlaku' => 'date',
            'diajukan_at' => 'datetime',
            'approved_by_pj_at' => 'datetime',
            'rejected_by_pj_at' => 'datetime',
            'ditetapkan_at' => 'datetime',
            'diteruskan_kepegawaian_at' => 'datetime',
            'ditolak_kepegawaian_at' => 'datetime',
            'jejak' => 'array',
        ];
    }

    public function dokumen(): BelongsTo
    {
        return $this->belongsTo(DokumenPendukung::class, 'dokumen_id');
    }

    public function dokumenSpmt(): BelongsTo
    {
        return $this->belongsTo(DokumenPendukung::class, 'dokumen_spmt_id');
    }

    public function dokumenPak(): BelongsTo
    {
        return $this->belongsTo(DokumenPendukung::class, 'dokumen_pak_id');
    }

    public function pengelolaBerakhir(): BelongsTo
    {
        return $this->belongsTo(PegawaiJabatanPengelola::class, 'pengelola_berakhir_id');
    }

    public function jabatanLama(): BelongsTo
    {
        return $this->belongsTo(Jabatan::class, 'jabatan_lama_id');
    }

    public function akun(): BelongsTo
    {
        return $this->belongsTo(Akun::class, 'akun_id');
    }

    public function pegawai(): BelongsTo
    {
        return $this->belongsTo(Pegawai::class, 'NIP', 'NIP');
    }

    public function unitKerja(): BelongsTo
    {
        return $this->belongsTo(UnitKerja::class, 'unit_id');
    }

    public function unitBaru(): BelongsTo
    {
        return $this->belongsTo(UnitKerja::class, 'unit_baru_id');
    }

    public function effectiveUnit(): BelongsTo
    {
        return $this->belongsTo(UnitKerja::class, 'effective_unit_id');
    }

    public function jabatan(): BelongsTo
    {
        return $this->belongsTo(Jabatan::class, 'jabatan_id');
    }

    public function approvedByPj(): BelongsTo
    {
        return $this->belongsTo(Akun::class, 'approved_by_pj_id');
    }

    public function rejectedByPj(): BelongsTo
    {
        return $this->belongsTo(Akun::class, 'rejected_by_pj_id');
    }

    public function diteruskanKepegawaian(): BelongsTo
    {
        return $this->belongsTo(Akun::class, 'diteruskan_kepegawaian_id');
    }

    public function ditolakKepegawaian(): BelongsTo
    {
        return $this->belongsTo(Akun::class, 'ditolak_kepegawaian_id');
    }
}
