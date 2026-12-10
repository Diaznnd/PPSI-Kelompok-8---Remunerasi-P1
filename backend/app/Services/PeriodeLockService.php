<?php

namespace App\Services;

use App\Models\Amprah;
use App\Models\PengajuanP1;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;

class PeriodeLockService
{
    public const CACHE_KEY = 'periode_kunci_override';

    protected const NAMA_BULAN = [
        1 => 'Januari',
        2 => 'Februari',
        3 => 'Maret',
        4 => 'April',
        5 => 'Mei',
        6 => 'Juni',
        7 => 'Juli',
        8 => 'Agustus',
        9 => 'September',
        10 => 'Oktober',
        11 => 'November',
        12 => 'Desember',
    ];

    /**
     * Periode yang sedang diolah: bulan absensi terakhir yang sudah lengkap (bulan lalu).
     * Periode P1 = bulan absensi yang direkap; pencairannya dilakukan bulan berikutnya.
     */
    public static function periodeBerjalan(): string
    {
        return Carbon::now()->startOfMonth()->subMonthNoOverflow()->format('Y-m');
    }

    /**
     * Bulan pencairan P1 untuk sebuah periode (bulan absensi + 1).
     */
    public static function bulanPencairan(string $kodePeriode): Carbon
    {
        return Carbon::createFromFormat('Y-m-d', $kodePeriode.'-01')->startOfMonth()->addMonthNoOverflow();
    }

    /**
     * Ambil status kunci dan jadwal input untuk satu periode (format YYYY-MM)
     */
    public function getStatusPeriode(string $kodePeriode): array
    {
        $tahun = (int) substr($kodePeriode, 0, 4);
        $bulan = (int) substr($kodePeriode, 5, 2);
        $namaBulan = self::NAMA_BULAN[$bulan] ?? 'Oktober';
        $label = "{$namaBulan} {$tahun}";

        // Periode P1 = bulan absensi yang direkap (mis. November 2026). Rekapnya diinput pada
        // 1-5 bulan berikutnya (Desember 2026), sekaligus bulan pencairan P1-nya.
        $carbonPeriode = Carbon::createFromDate($tahun ?: (int) date('Y'), $bulan ?: (int) date('n'), 1);
        $pencairan = (clone $carbonPeriode)->addMonthNoOverflow();
        $labelPencairan = (self::NAMA_BULAN[(int) $pencairan->format('n')] ?? 'Desember').' '.$pencairan->format('Y');
        $jadwalInput = "Rekap absensi {$label} diinput pada 1–5 {$labelPencairan} (pencairan {$labelPencairan})";

        $overrides = Cache::get(self::CACHE_KEY, []);
        $override = is_array($overrides) ? ($overrides[$kodePeriode] ?? null) : null;

        // Cek otomatis apakah amprah periode ini sudah terbit dan seluruh pengajuan P1 sudah selesai
        $adaAmprahTerbit = Amprah::whereIn('status', ['terbit', 'selesai'])
            ->whereHas('pengajuanP1', fn ($q) => $q->where('periode', $kodePeriode))
            ->exists();

        $adaPengajuanBelumSelesai = PengajuanP1::where('periode', $kodePeriode)
            ->whereNotIn('status', ['disetujui', 'terbit', 'selesai'])
            ->exists();

        $terkunciOtomatis = $adaAmprahTerbit && ! $adaPengajuanBelumSelesai;

        // Periode yang diolah saat ini = bulan absensi terakhir yang lengkap (mis. Desember 2026 → 2026-11)
        $periodeBerjalan = self::periodeBerjalan();
        $isLampau = $kodePeriode < $periodeBerjalan;
        $isBelumJadwal = $kodePeriode > $periodeBerjalan;

        if ($override === 'terbuka') {
            $terkunci = false;
            $dibukaUpt = true;
            $alasanKunci = null;
        } elseif ($override === 'terkunci') {
            $terkunci = true;
            $dibukaUpt = false;
            $alasanKunci = 'Periode dikunci oleh UPT Remunerasi.';
        } elseif ($terkunciOtomatis) {
            $terkunci = true;
            $dibukaUpt = false;
            $alasanKunci = 'Pengajuan P1 dan amprah periode ini telah terbit untuk seluruh pegawai dan pimpinan.';
        } elseif ($isLampau) {
            $terkunci = true;
            $dibukaUpt = false;
            $alasanKunci = 'Periode telah lampau (siklus rekap dan pencairan telah berakhir).';
        } elseif ($isBelumJadwal) {
            $terkunci = true;
            $dibukaUpt = false;
            $alasanKunci = "Belum masuk jadwal rekap ({$jadwalInput}).";
        } else {
            $terkunci = false;
            $dibukaUpt = false;
            $alasanKunci = null;
        }

        return [
            'kode' => $kodePeriode,
            'label' => $label,
            'terkunci' => $terkunci,
            'terkunci_otomatis' => $terkunciOtomatis,
            'dibuka_upt' => $dibukaUpt,
            'alasan_kunci' => $alasanKunci,
            'jadwal_input' => $jadwalInput,
            'bulan_absensi' => $label,
            'bulan_pencairan' => $labelPencairan,
        ];
    }

    /**
     * Ambil daftar status periode untuk beberapa bulan terakhir
     */
    public function getDaftarPeriodeStatus(int $jumlahBulan = 6): array
    {
        $hasil = [];
        $sekarang = Carbon::createFromFormat('Y-m-d', self::periodeBerjalan().'-01')->startOfMonth();

        for ($i = 0; $i < $jumlahBulan; $i++) {
            $kode = (clone $sekarang)->subMonths($i)->format('Y-m');
            $hasil[] = $this->getStatusPeriode($kode);
        }

        return $hasil;
    }

    /**
     * Setel kunci/buka kunci periode secara manual oleh UPT Remunerasi
     */
    public function setOverride(string $kodePeriode, string $aksi): array
    {
        $overrides = Cache::get(self::CACHE_KEY, []);
        if (! is_array($overrides)) {
            $overrides = [];
        }

        $overrides[$kodePeriode] = $aksi === 'buka' ? 'terbuka' : 'terkunci';
        Cache::forever(self::CACHE_KEY, $overrides);

        return $this->getStatusPeriode($kodePeriode);
    }

    /**
     * Periksa apakah mutasi pada periode diizinkan; kembalikan pesan alasan jika terkunci atau null jika terbuka.
     */
    public function guardMutation(string $kodePeriode, string $aksi = 'mengubah data'): ?string
    {
        $status = $this->getStatusPeriode($kodePeriode);
        if (! empty($status['terkunci'])) {
            $alasan = $status['alasan_kunci'] ?? 'Periode telah terkunci.';

            return "Tidak dapat {$aksi} karena periode {$status['label']} terkunci. {$alasan}";
        }

        return null;
    }
}
