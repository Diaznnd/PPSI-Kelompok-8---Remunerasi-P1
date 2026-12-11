<?php

namespace App\Models;

use App\Services\PeriodeLockService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

class HukumanDisiplin extends Model
{
    use HasFactory;

    public const STATUS_MENUNGGU = 'menunggu_persetujuan';

    public const STATUS_DISETUJUI = 'disetujui';

    public const STATUS_DITOLAK = 'ditolak';

    public const STATUS_DIBATALKAN = 'dibatalkan';

    /** Kategori jabatan non-pengelola (tujuan pembebasan dari jabatan). */
    public const KATEGORI_PELAKSANA = ['dosen_fungsional', 'tendik_fungsional_pelaksana', 'dokter'];

    /** Urutan bobot tingkat untuk memilih hukuman terberat. */
    private const BOBOT_TINGKAT = ['berat' => 3, 'sedang' => 2, 'ringan' => 1];

    protected $table = 'hukuman_disiplin';

    protected $fillable = [
        'NIP',
        'akun_id',
        'tingkat',
        'jenis',
        'jabatan_asal_id',
        'jabatan_tujuan_id',
        'nomor_sk',
        'sk_path',
        'sk_nama',
        'tanggal_mulai',
        'tanggal_berakhir',
        'uraian',
        'status',
        'diputuskan_oleh_nip',
        'diputuskan_at',
        'catatan_keputusan',
        'dibatalkan_oleh_nip',
        'dibatalkan_at',
        'alasan_pembatalan',
        'pemulihan_diingatkan_at',
        'pemulihan_ditinjau_at',
        'pemulihan_ditinjau_oleh_nip',
        'catatan_pemulihan',
    ];

    protected function casts(): array
    {
        return [
            'tanggal_mulai' => 'date',
            'tanggal_berakhir' => 'date',
            'diputuskan_at' => 'datetime',
            'dibatalkan_at' => 'datetime',
            'pemulihan_diingatkan_at' => 'datetime',
            'pemulihan_ditinjau_at' => 'datetime',
        ];
    }

    public function pegawai(): BelongsTo
    {
        return $this->belongsTo(Pegawai::class, 'NIP', 'NIP');
    }

    public function akun(): BelongsTo
    {
        return $this->belongsTo(Akun::class, 'akun_id');
    }

    /**
     * Pegawai PJ Unit yang menyetujui/menolak hukuman ini.
     */
    public function pemutus(): BelongsTo
    {
        return $this->belongsTo(Pegawai::class, 'diputuskan_oleh_nip', 'NIP');
    }

    public function jabatanAsal(): BelongsTo
    {
        return $this->belongsTo(Jabatan::class, 'jabatan_asal_id');
    }

    public function jabatanTujuan(): BelongsTo
    {
        return $this->belongsTo(Jabatan::class, 'jabatan_tujuan_id');
    }

    /**
     * Hukdis penurunan/pembebasan jabatan yang masa hukumannya sudah lewat dan jabatannya belum ditinjau Kepegawaian.
     */
    public function scopePerluTinjauPemulihan(Builder $query): Builder
    {
        return $query->disetujui()
            ->whereNotNull('jabatan_tujuan_id')
            ->whereNotNull('tanggal_berakhir')
            ->whereDate('tanggal_berakhir', '<', now()->toDateString())
            ->whereNull('pemulihan_ditinjau_at');
    }

    /**
     * Hanya hukuman yang sudah disetujui PJ Unit yang berdampak pada P1.
     */
    public function scopeDisetujui(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_DISETUJUI);
    }

    /**
     * Hukuman yang berlaku pada tanggal acuan (inklusif).
     */
    public function scopeBerlakuPada(Builder $query, Carbon|string $tanggal): Builder
    {
        $tgl = Carbon::parse($tanggal)->toDateString();

        return $query
            ->where(fn (Builder $q) => $q->whereNull('tanggal_mulai')->orWhereDate('tanggal_mulai', '<=', $tgl))
            ->where(fn (Builder $q) => $q->whereNull('tanggal_berakhir')->orWhereDate('tanggal_berakhir', '>=', $tgl));
    }

    /**
     * Hukuman disetujui yang berlaku untuk suatu periode P1 (YYYY-MM = bulan absensi yang diolah):
     * dihitung bila masih berlaku pada tanggal 1 bulan absensi tersebut, sehingga hukuman 6 bulan memotong tepat 6 kali.
     * Peraturan Rektor hanya menyebut "sedang menjalani hukuman disiplin", maka acuannya mengikuti bulan absensi.
     */
    public function scopeBerlakuUntukPeriode(Builder $query, string $periode): Builder
    {
        return $query->disetujui()->berlakuPada(self::tanggalAcuanPeriode($periode));
    }

    public static function tanggalAcuanPeriode(string $periode): Carbon
    {
        return preg_match('/^\d{4}-\d{2}$/', $periode)
            ? Carbon::createFromFormat('Y-m-d', $periode.'-01')->startOfDay()
            : Carbon::createFromFormat('Y-m-d', PeriodeLockService::periodeBerjalan().'-01')->startOfDay();
    }

    /**
     * Hukuman terberat milik pegawai yang berlaku pada periode (pemberhentian > berat lain > sedang > ringan).
     */
    public static function terberatUntukPeriode(string $nip, string $periode): ?self
    {
        return self::query()
            ->where('NIP', $nip)
            ->berlakuUntukPeriode($periode)
            ->get()
            ->sortByDesc(fn (self $h) => [
                self::BOBOT_TINGKAT[strtolower((string) $h->tingkat)] ?? 0,
                $h->isPemberhentian() ? 1 : 0,
                $h->tanggal_mulai?->timestamp ?? 0,
            ])
            ->first();
    }

    public function isPemberhentian(): bool
    {
        return str_contains(strtolower((string) $this->jenis), 'pemberhentian');
    }

    /**
     * Hukuman berat berupa penurunan/pembebasan jabatan: P1 tetap dibayar sesuai jabatan barunya
     * (melalui usulan perubahan jabatan), bukan dipotong persentase.
     */
    public function isPerubahanJabatan(): bool
    {
        $jenis = strtolower((string) $this->jenis);

        return strtolower((string) $this->tingkat) === 'berat'
            && ! $this->isPemberhentian()
            && (str_contains($jenis, 'penurunan jabatan') || str_contains($jenis, 'pembebasan dari jabatan'));
    }

    public function isPembebasanJabatan(): bool
    {
        return $this->isPerubahanJabatan() && str_contains(strtolower((string) $this->jenis), 'pembebasan dari jabatan');
    }

    /**
     * Periksa jabatan tujuan hukuman terhadap jabatan asal pegawai; null bila sah, atau pesan galat.
     */
    public function galatJabatanTujuan(?Jabatan $tujuan, ?Jabatan $asal): ?string
    {
        if (! $tujuan) {
            return 'Jabatan selama masa hukuman wajib dipilih untuk hukuman penurunan/pembebasan jabatan.';
        }
        if ($this->isPembebasanJabatan() && ! in_array($tujuan->kategori, self::KATEGORI_PELAKSANA, true)) {
            return 'Pembebasan dari jabatan harus ke jabatan pelaksana/fungsional, bukan jabatan pengelola.';
        }
        $nilaiAsal = (float) ($asal?->grade?->nilai ?? 0);
        $nilaiTujuan = (float) ($tujuan->grade?->nilai ?? 0);
        if ($nilaiAsal > 0 && $nilaiTujuan >= $nilaiAsal) {
            return 'Jabatan selama masa hukuman harus memiliki grade lebih rendah dari jabatan saat ini.';
        }

        return null;
    }

    /**
     * Persentase potongan P1 dari hukuman ini.
     *
     * @param  array{ringan?: float, sedang?: float, berat?: float}  $parameter
     */
    public function persenPotongan(array $parameter): float
    {
        return match (strtolower((string) $this->tingkat)) {
            'sedang' => (float) ($parameter['sedang'] ?? 25),
            'berat' => $this->isPerubahanJabatan() ? 0.0 : (float) ($parameter['berat'] ?? 100),
            default => (float) ($parameter['ringan'] ?? 0),
        };
    }
}
