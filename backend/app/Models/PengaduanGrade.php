<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PengaduanGrade extends Model
{
    use HasFactory;

    protected $table = 'pengaduan_grade';

    protected $fillable = [
        'nomor_pengaduan',
        'NIP',
        'unit_id',
        'hasil_perhitungan_id',
        'periode',
        'jenis_perubahan',
        'target_grade',
        'grade_lama_id',
        'grade_lama_kode',
        'nilai_jabatan_lama',
        'jabatan_lama_nama',
        'p1_gross_lama',
        'potongan_lama',
        'p1_bruto_lama',
        'grade_usulan_id',
        'grade_usulan_kode',
        'jabatan_usulan_id',
        'uraian',
        'nomor_sk',
        'tanggal_berlaku',
        'nomor_pak',
        'lampiran_path',
        'lampiran_nama',
        'status',
        'grade_baru_id',
        'grade_baru_kode',
        'jabatan_baru_id',
        'nilai_jabatan_baru',
        'jabatan_baru_nama',
        'catatan_kepegawaian',
        'diverifikasi_kepegawaian_oleh',
        'diverifikasi_kepegawaian_at',
        'p1_gross_baru',
        'potongan_baru',
        'p1_bruto_baru',
        'selisih_p1',
        'jenis_selisih',
        'rincian_perhitungan_baru',
        'catatan_bendahara',
        'dihitung_bendahara_oleh',
        'dihitung_bendahara_at',
        'catatan_verifikator',
        'diverifikasi_verifikator_oleh',
        'diverifikasi_verifikator_at',
        'nomor_slip_perbaikan',
        'slip_perbaikan_terbit_at',
    ];

    protected function casts(): array
    {
        return [
            'nilai_jabatan_lama' => 'decimal:2',
            'p1_gross_lama' => 'decimal:2',
            'potongan_lama' => 'decimal:2',
            'p1_bruto_lama' => 'decimal:2',
            'nilai_jabatan_baru' => 'decimal:2',
            'p1_gross_baru' => 'decimal:2',
            'potongan_baru' => 'decimal:2',
            'p1_bruto_baru' => 'decimal:2',
            'selisih_p1' => 'decimal:2',
            'rincian_perhitungan_baru' => 'array',
            'diverifikasi_kepegawaian_at' => 'datetime',
            'dihitung_bendahara_at' => 'datetime',
            'diverifikasi_verifikator_at' => 'datetime',
            'slip_perbaikan_terbit_at' => 'datetime',
            'tanggal_berlaku' => 'date:Y-m-d',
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

    public function hasilPerhitungan(): BelongsTo
    {
        return $this->belongsTo(HasilPerhitungan::class, 'hasil_perhitungan_id');
    }

    public function gradeLama(): BelongsTo
    {
        return $this->belongsTo(Grade::class, 'grade_lama_id');
    }

    public function gradeUsulan(): BelongsTo
    {
        return $this->belongsTo(Grade::class, 'grade_usulan_id');
    }

    public function gradeBaru(): BelongsTo
    {
        return $this->belongsTo(Grade::class, 'grade_baru_id');
    }

    public function jabatanUsulan(): BelongsTo
    {
        return $this->belongsTo(Jabatan::class, 'jabatan_usulan_id');
    }

    public function jabatanBaru(): BelongsTo
    {
        return $this->belongsTo(Jabatan::class, 'jabatan_baru_id');
    }

    public function verifikatorKepegawaian(): BelongsTo
    {
        return $this->belongsTo(Akun::class, 'diverifikasi_kepegawaian_oleh');
    }

    public function penghitungBendahara(): BelongsTo
    {
        return $this->belongsTo(Akun::class, 'dihitung_bendahara_oleh');
    }

    public function pemeriksaVerifikator(): BelongsTo
    {
        return $this->belongsTo(Akun::class, 'diverifikasi_verifikator_oleh');
    }
}
