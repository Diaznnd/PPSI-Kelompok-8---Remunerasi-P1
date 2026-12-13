<?php

namespace App\Services;

use App\Models\Pegawai;
use App\Models\RiwayatStatusKepegawaian;
use Carbon\Carbon;

class StatusKepegawaianService
{
    public const DIIZINKAN = ['PNS', 'PT', 'CPNS', 'CPT', 'PTT', 'CPT-PTNBH', 'Pegawai Tetap'];

    public static function kode(?string $status): string
    {
        $s = strtoupper(trim((string) $status));

        return match (true) {
            in_array($s, ['PTT', 'PEGAWAI TIDAK TETAP', 'NON-PNS', 'KONTRAK'], true) => 'PTT',
            str_contains($s, 'CPT') => 'CPT',
            str_contains($s, 'CPNS') => 'CPNS',
            $s === 'PT' || $s === 'PEGAWAI TETAP' => 'PT',
            default => 'PNS',
        };
    }

    public static function statusUntukPeriode(Pegawai $pegawai, ?string $periode): ?string
    {
        if ($periode === null || preg_match('/^\d{4}-\d{2}$/', $periode) !== 1) {
            return $pegawai->status_kepegawaian;
        }

        $awal = Carbon::createFromFormat('!Y-m', $periode)->startOfMonth();
        $batas = JabatanP1Service::batasTanggal();
        $pegawai->loadMissing('riwayatStatusKepegawaian');

        $belumBerlaku = $pegawai->riwayatStatusKepegawaian
            ->filter(fn (RiwayatStatusKepegawaian $r) => JabatanP1Service::bulanBerlakuMulai($r->tmt, $batas)->gt($awal))
            ->sortBy(fn (RiwayatStatusKepegawaian $r) => [$r->tmt->format('Y-m-d'), $r->id])
            ->first();

        return $belumBerlaku !== null ? $belumBerlaku->status_lama : $pegawai->status_kepegawaian;
    }

    public static function penerimaP1(Pegawai $pegawai): bool
    {
        return self::kode($pegawai->status_kepegawaian) !== 'PTT';
    }

    public static function calon(Pegawai $pegawai): bool
    {
        return in_array(self::kode($pegawai->status_kepegawaian), ['CPNS', 'CPT'], true);
    }

    public static function persenP1(Pegawai $pegawai): int
    {
        return match (true) {
            ! self::penerimaP1($pegawai) => 0,
            $pegawai->status_tugas_belajar === 'tugas_belajar' => 60,
            self::calon($pegawai) => 80,
            default => 100,
        };
    }

    public static function label(Pegawai $pegawai): string
    {
        $kode = self::kode($pegawai->status_kepegawaian);
        $persen = self::persenP1($pegawai);

        return match (true) {
            $kode === 'PTT' => 'PTT (0% / Non-Penerima P1)',
            $pegawai->status_tugas_belajar === 'tugas_belajar' => 'Tugas Belajar (60%)',
            $kode === 'CPT' => 'CPT-PTNBH (80%)',
            default => "{$kode} ({$persen}%)",
        };
    }
}
