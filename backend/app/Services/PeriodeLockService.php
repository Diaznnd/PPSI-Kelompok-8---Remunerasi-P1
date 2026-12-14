<?php

namespace App\Services;

use App\Models\Amprah;
use App\Models\KonfigurasiSistem;
use App\Models\ParameterRemunerasi;
use App\Models\PengajuanP1;
use Illuminate\Support\Carbon;

class PeriodeLockService
{
    public const CONFIG_KEY_OVERRIDE = 'periode_kunci_override';

    public const CONFIG_KEY_TERDAFTAR = 'periode_terdaftar';

    public const CONFIG_KEY_JADWAL = 'jadwal_tahapan';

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

    public static function periodeBerjalan(): string
    {
        return Carbon::now()->startOfMonth()->subMonthNoOverflow()->format('Y-m');
    }

    /**
     * @return array{absensi_mulai: int, absensi_selesai: int, perhitungan_mulai: int, perhitungan_selesai: int, pengesahan_mulai: int, pengesahan_selesai: int}
     */
    public static function jadwalDefaultDariParameter(): array
    {
        $map = ParameterRemunerasi::whereIn('kode', [
            'JADWAL_ABSENSI_MULAI',
            'JADWAL_ABSENSI_SELESAI',
            'JADWAL_PERHITUNGAN_MULAI',
            'JADWAL_PERHITUNGAN_SELESAI',
            'JADWAL_PENGESAHAN_MULAI',
            'JADWAL_PENGESAHAN_SELESAI',
        ])->pluck('nilai', 'kode');

        return [
            'absensi_mulai' => max(1, min(31, (int) ($map['JADWAL_ABSENSI_MULAI'] ?? 1))),
            'absensi_selesai' => max(1, min(31, (int) ($map['JADWAL_ABSENSI_SELESAI'] ?? 5))),
            'perhitungan_mulai' => max(1, min(31, (int) ($map['JADWAL_PERHITUNGAN_MULAI'] ?? 6))),
            'perhitungan_selesai' => max(1, min(31, (int) ($map['JADWAL_PERHITUNGAN_SELESAI'] ?? 8))),
            'pengesahan_mulai' => max(1, min(31, (int) ($map['JADWAL_PENGESAHAN_MULAI'] ?? 9))),
            'pengesahan_selesai' => max(1, min(31, (int) ($map['JADWAL_PENGESAHAN_SELESAI'] ?? 13))),
        ];
    }

    public static function bulanPencairan(string $kodePeriode): Carbon
    {
        return Carbon::createFromFormat('Y-m-d', $kodePeriode.'-01')->startOfMonth()->addMonthNoOverflow();
    }

    public function getStatusPeriode(string $kodePeriode): array
    {
        $tahun = (int) substr($kodePeriode, 0, 4);
        $bulan = (int) substr($kodePeriode, 5, 2);
        $namaBulan = self::NAMA_BULAN[$bulan] ?? 'Oktober';
        $label = "{$namaBulan} {$tahun}";

        $carbonPeriode = Carbon::createFromDate($tahun ?: (int) date('Y'), $bulan ?: (int) date('n'), 1);
        $pencairan = (clone $carbonPeriode)->addMonthNoOverflow();
        $labelPencairan = (self::NAMA_BULAN[(int) $pencairan->format('n')] ?? 'Desember').' '.$pencairan->format('Y');
        $jadwalParam = self::jadwalDefaultDariParameter();
        $jadwalInput = "Rekap absensi {$label} diinput pada {$jadwalParam['absensi_mulai']}–{$jadwalParam['absensi_selesai']} {$labelPencairan} (pencairan {$labelPencairan})";

        $overrides = KonfigurasiSistem::ambil(self::CONFIG_KEY_OVERRIDE, []);
        $override = is_array($overrides) ? ($overrides[$kodePeriode] ?? null) : null;

        $adaAmprahTerbit = Amprah::whereIn('status', ['terbit', 'selesai'])
            ->whereHas('pengajuanP1', fn ($q) => $q->where('periode', $kodePeriode))
            ->exists();

        $adaPengajuanBelumSelesai = PengajuanP1::where('periode', $kodePeriode)
            ->whereNotIn('status', ['disetujui', 'terbit', 'selesai'])
            ->exists();

        $terkunciOtomatis = $adaAmprahTerbit && ! $adaPengajuanBelumSelesai;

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

    public function getDaftarPeriodeStatus(int $jumlahBulan = 6): array
    {
        $codes = [];
        $sekarang = Carbon::createFromFormat('Y-m-d', self::periodeBerjalan().'-01')->startOfMonth();

        for ($i = 0; $i < $jumlahBulan; $i++) {
            $codes[] = (clone $sekarang)->subMonths($i)->format('Y-m');
        }

        $overrides = KonfigurasiSistem::ambil(self::CONFIG_KEY_OVERRIDE, []);
        if (is_array($overrides)) {
            foreach ($overrides as $kode => $val) {
                if ($val === 'terbuka' && is_string($kode) && preg_match('/^\d{4}-\d{2}$/', $kode)) {
                    $codes[] = $kode;
                }
            }
        }

        foreach ($this->getRegisteredPeriodes() as $kode) {
            $codes[] = $kode;
        }

        $codes = array_values(array_unique($codes));
        rsort($codes);

        return array_map(fn (string $kode) => $this->getStatusPeriode($kode), $codes);
    }

    public function setOverride(string $kodePeriode, string $aksi, ?string $diubahOleh = null): array
    {
        $overrides = KonfigurasiSistem::ambil(self::CONFIG_KEY_OVERRIDE, []);
        if (! is_array($overrides)) {
            $overrides = [];
        }

        $overrides[$kodePeriode] = $aksi === 'buka' ? 'terbuka' : 'terkunci';
        KonfigurasiSistem::simpan(self::CONFIG_KEY_OVERRIDE, $overrides, $diubahOleh);

        return $this->getStatusPeriode($kodePeriode);
    }

    /**
     * @return list<string>
     */
    public function getRegisteredPeriodes(): array
    {
        $daftar = KonfigurasiSistem::ambil(self::CONFIG_KEY_TERDAFTAR, []);
        if (! is_array($daftar)) {
            return [];
        }

        return array_values(array_unique(array_filter($daftar, fn ($p) => is_string($p) && preg_match('/^\d{4}-\d{2}$/', $p))));
    }

    public function registerPeriode(string $kodePeriode, ?string $diubahOleh = null): void
    {
        $daftar = $this->getRegisteredPeriodes();
        if (! in_array($kodePeriode, $daftar, true)) {
            $daftar[] = $kodePeriode;
            rsort($daftar);
            KonfigurasiSistem::simpan(self::CONFIG_KEY_TERDAFTAR, $daftar, $diubahOleh);
        }
    }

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
