<?php

namespace App\Services;

use App\Models\ParameterRemunerasi;
use App\Models\PresensiBulanan;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection;

class PresensiCalculationService
{
    /**
     * Hitung menit terlambat berdasarkan jam masuk
     *
     * @param  string|null  $jamMasuk  Format HH:MM:SS atau HH:MM
     * @return int Menit terlambat
     */
    public function hitungMenitTerlambat(?string $jamMasuk): int
    {
        if (empty($jamMasuk)) {
            return 0;
        }

        // Ambil jam kerja standar dari parameter
        $jamKerjaParam = ParameterRemunerasi::where('kode', 'JAM_KERJA_MASUK')->first();
        $jamKerjaMasuk = $jamKerjaParam?->jam_kerja_masuk ?? '07:30:00';

        try {
            $waktuMasuk = Carbon::createFromFormat('H:i:s', $jamMasuk);
            $waktuStandar = Carbon::createFromFormat('H:i:s', $jamKerjaMasuk);

            if ($waktuMasuk->greaterThan($waktuStandar)) {
                return $waktuMasuk->diffInMinutes($waktuStandar);
            }

            return 0;
        } catch (\Exception $e) {
            return 0;
        }
    }

    /**
     * Hitung menit pulang cepat berdasarkan jam pulang
     *
     * @param  string|null  $jamPulang  Format HH:MM:SS atau HH:MM
     * @return int Menit pulang cepat
     */
    public function hitungMenitPulangCepat(?string $jamPulang): int
    {
        if (empty($jamPulang)) {
            return 0;
        }

        // Ambil jam kerja standar dari parameter
        $jamKerjaParam = ParameterRemunerasi::where('kode', 'JAM_KERJA_PULANG')->first();
        $jamKerjaPulang = $jamKerjaParam?->jam_kerja_pulang ?? '16:00:00';

        try {
            $waktuPulang = Carbon::createFromFormat('H:i:s', $jamPulang);
            $waktuStandar = Carbon::createFromFormat('H:i:s', $jamKerjaPulang);

            if ($waktuPulang->lessThan($waktuStandar)) {
                return $waktuStandar->diffInMinutes($waktuPulang);
            }

            return 0;
        } catch (\Exception $e) {
            return 0;
        }
    }

    /**
     * Format ringkasan rekap presensi untuk PJ Unit
     *
     * @param  Collection  $presensiBulanan
     */
    public function formatRingkasanRekap($presensiBulanan): array
    {
        $totalPegawai = $presensiBulanan->count();
        $totalHadir = $presensiBulanan->sum('hadir');
        $totalTidakHadir = $presensiBulanan->sum('tidak_hadir');
        $totalTerlambat = $presensiBulanan->sum('menit_terlambat');
        $totalPulangCepat = $presensiBulanan->sum('menit_pulang_cepat');

        // Hitung pegawai dengan pelanggaran
        $pegawaiTerlambat = $presensiBulanan->filter(function ($item) {
            return $item->menit_terlambat > 0;
        })->count();

        $pegawaiPulangCepat = $presensiBulanan->filter(function ($item) {
            return $item->menit_pulang_cepat > 0;
        })->count();

        // Rata-rata
        $rataRataHadir = $totalPegawai > 0 ? round($totalHadir / $totalPegawai, 1) : 0;
        $rataRataTidakHadir = $totalPegawai > 0 ? round($totalTidakHadir / $totalPegawai, 1) : 0;

        return [
            'total_pegawai' => $totalPegawai,
            'total_hadir' => $totalHadir,
            'total_tidak_hadir' => $totalTidakHadir,
            'total_menit_terlambat' => $totalTerlambat,
            'total_menit_pulang_cepat' => $totalPulangCepat,
            'pegawai_terlambat' => $pegawaiTerlambat,
            'pegawai_pulang_cepat' => $pegawaiPulangCepat,
            'rata_rata_hadir' => $rataRataHadir,
            'rata_rata_tidak_hadir' => $rataRataTidakHadir,
        ];
    }

    /**
     * Format detail rekap presensi per pegawai untuk PJ Unit
     *
     * @param  Collection  $presensiBulanan
     */
    public function formatDetailRekap($presensiBulanan): array
    {
        $toleransiTerlambat = ParameterRemunerasi::where('kode', 'TOLERANSI_TERLAMBAT')->first()?->toleransi_terlambat_menit ?? 15;
        $toleransiPulangCepat = ParameterRemunerasi::where('kode', 'TOLERANSI_PULANG_CEPAT')->first()?->toleransi_pulang_cepat_menit ?? 15;

        return $presensiBulanan->map(function ($item) use ($toleransiTerlambat, $toleransiPulangCepat) {
            $pegawai = $item->pegawai;

            return [
                'id' => $item->id,
                'nip' => $item->NIP,
                'nama_pegawai' => $pegawai?->nama ?? 'Unknown',
                'jabatan' => $pegawai?->jabatan?->nama ?? '-',
                'grade' => $pegawai?->grade?->nama ?? '-',
                'hadir' => $item->hadir,
                'tidak_hadir' => $item->tidak_hadir,
                'cuti_izin' => $item->cuti_izin,
                'alfa' => $item->alfa,
                'jam_masuk' => $item->jam_masuk,
                'jam_pulang' => $item->jam_pulang,
                'menit_terlambat' => $item->menit_terlambat,
                'menit_pulang_cepat' => $item->menit_pulang_cepat,
                'warning_terlambat' => $item->menit_terlambat > $toleransiTerlambat,
                'warning_pulang_cepat' => $item->menit_pulang_cepat > $toleransiPulangCepat,
                'dikoreksi' => $item->dikoreksi,
                'alasan_koreksi' => $item->alasan_koreksi,
            ];
        })->toArray();
    }

    /**
     * Hitung ulang menit terlambat dan pulang cepat untuk satu record PresensiBulanan
     */
    public function recalculatePresensiBulanan(PresensiBulanan $presensiBulanan): void
    {
        $menitTerlambat = $this->hitungMenitTerlambat($presensiBulanan->jam_masuk);
        $menitPulangCepat = $this->hitungMenitPulangCepat($presensiBulanan->jam_pulang);

        $presensiBulanan->update([
            'menit_terlambat' => $menitTerlambat,
            'menit_pulang_cepat' => $menitPulangCepat,
        ]);
    }

    /**
     * Hitung ulang semua presensi dalam satu report
     *
     * @return int Jumlah record yang dihitung ulang
     */
    public function recalculateReport(int $presensiReportId): int
    {
        $presensiList = PresensiBulanan::where('presensi_report_id', $presensiReportId)->get();
        $count = 0;

        foreach ($presensiList as $presensi) {
            $this->recalculatePresensiBulanan($presensi);
            $count++;
        }

        return $count;
    }
}
