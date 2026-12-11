<?php

namespace App\Services;

use App\Models\ParameterRemunerasi;
use Illuminate\Support\Collection;

/**
 * Engine kalkulasi P1 (Pay for Position) satu pegawai, murni tanpa akses basis data.
 *
 * Sesuai Peraturan Rektor Universitas Andalas Nomor 2 Tahun 2026:
 * P1 Gross = PERSEN_P1 × Nilai Jabatan; dikurangi potongan kehadiran (TL/PSW/cuti/alfa),
 * penyesuaian status (CPNS/CPT-PTNBH/Tugas Belajar), capaian SKP, dan hukuman disiplin.
 * Ketidakhadiran fisik di atas ambang, PTT, SKP di bawah syarat, atau hukdis 100% → P1 Bruto Rp 0.
 */
class KalkulatorP1
{
    /**
     * @param  array<string, float|int|string>  $param  Parameter remunerasi berkunci kode (PIR, PERSEN_P1, TARIF_TL_1, ...).
     * @param  array<string, bool>  $dihitungAmbang  Kode jenis ketidakhadiran → ikut dihitung ke ambang ketidakhadiran.
     */
    public function __construct(private array $param = [], private array $dihitungAmbang = []) {}

    /**
     * Engine dengan parameter resmi dari tabel parameter_remunerasi.
     */
    public static function dariDatabase(): self
    {
        /** @var Collection<string, mixed> $param */
        $param = ParameterRemunerasi::pluck('nilai', 'kode');
        $ambang = ParameterRemunerasi::where('kategori', 'Ketidakhadiran')
            ->pluck('dihitung_ambang', 'kode')
            ->map(fn ($v) => (bool) $v);

        return new self($param->all(), $ambang->all());
    }

    public function param(string $kode, float $bawaan): float
    {
        return (float) ($this->param[$kode] ?? $bawaan);
    }

    public function pir(): float
    {
        return $this->param('PIR', 3000);
    }

    public function persenP1(): float
    {
        return $this->param('PERSEN_P1', 40);
    }

    private function masukAmbang(string $kode): bool
    {
        return $this->dihitungAmbang[$kode] ?? true;
    }

    /**
     * Nilai jabatan 100% dari jabatan terpilih. Kepala Subbagian memakai Grade 8-S (Rp 3.936.000).
     * Nilai grade < 50.000 dianggap poin jabatan (dikali PIR), selain itu sudah dalam rupiah.
     *
     * @return array{grade_kode: string, is_kasubbag: bool, nilai_jabatan: float}
     */
    public function nilaiJabatan(string $namaJabatan, ?string $gradeKode, ?float $gradeNilai): array
    {
        $gradeKode ??= 'Grade 10';
        $isKasubbag = stripos($namaJabatan, 'Kepala Subbagian') !== false
            || stripos($namaJabatan, 'Kasubbag') !== false
            || $gradeKode === '8-S'
            || $gradeKode === 'Grade 8-S';

        if ($isKasubbag) {
            return ['grade_kode' => '8-S', 'is_kasubbag' => true, 'nilai_jabatan' => 3936000.00];
        }

        $nilai = $gradeNilai ?? 5232000.00;

        return [
            'grade_kode' => $gradeKode,
            'is_kasubbag' => false,
            'nilai_jabatan' => $nilai >= 50000 ? $nilai : ($nilai * $this->pir()),
        ];
    }

    /**
     * Capaian SKP (%) dari nilai SKP mentah: angka, atau predikat (sangat baik/baik/cukup/kurang).
     *
     * @return array{nilai: float, capaian: float}
     */
    public function capaianSkp(mixed $skpMentah): array
    {
        $nilai = 100.0;
        if (is_numeric($skpMentah)) {
            $nilai = (float) $skpMentah;
        } elseif (is_string($skpMentah) && $skpMentah !== '') {
            if (preg_match('/(\d+(\.\d+)?)/', $skpMentah, $m)) {
                $nilai = (float) $m[1];
            } elseif (stripos($skpMentah, 'sangat baik') !== false) {
                $nilai = 100.0;
            } elseif (stripos($skpMentah, 'baik') !== false) {
                $nilai = 90.0;
            } elseif (stripos($skpMentah, 'cukup') !== false) {
                $nilai = 75.0;
            } elseif (stripos($skpMentah, 'kurang') !== false) {
                $nilai = 50.0;
            }
        }

        $capaian = match (true) {
            $nilai >= 90 => 100.0,
            $nilai >= 85 => 95.0,
            $nilai >= 80 => 90.0,
            $nilai >= 75 => 85.0,
            $nilai >= 70 => 80.0,
            $nilai >= 65 => 75.0,
            $nilai >= 60 => 70.0,
            $nilai >= 55 => 65.0,
            $nilai >= 50 => 50.0,
            default => 0.0,
        };

        return ['nilai' => $nilai, 'capaian' => $capaian];
    }

    /**
     * Hitung P1 satu pegawai.
     *
     * @param  array{
     *     nilai_jabatan: float,
     *     grade_kode?: string,
     *     is_kasubbag?: bool,
     *     status?: string|null,
     *     tugas_belajar?: bool,
     *     skp?: mixed,
     *     presensi?: array{
     *         hari_kerja?: float, cuti_sakit?: float, cuti_bersalin_1_2?: float, cuti_bersalin_3?: float,
     *         cuti_bersalin_4_plus?: float, cuti_alasan_penting?: float, izin?: float, cuti_besar?: float,
     *         alfa?: float, tl?: array<int, float>, psw?: array<int, float>
     *     },
     *     hukdis?: array{persen: float, perubahan_jabatan?: bool, jenis?: string|null, nomor_sk?: string|null, jabatan_tujuan?: string|null}|null
     * }  $input
     * @return array<string, mixed>
     */
    public function hitung(array $input): array
    {
        $persenP1 = $this->persenP1();
        $nilaiJabatan = (float) $input['nilai_jabatan'];
        $p1Gross = round(($nilaiJabatan * $persenP1) / 100);

        // --- Kehadiran ---
        $pr = $input['presensi'] ?? [];
        $hariKerja = (float) ($pr['hari_kerja'] ?? 0) > 0 ? (float) $pr['hari_kerja'] : 22;
        $cutiSakit = (float) ($pr['cuti_sakit'] ?? 0);
        $cutiBersalin12 = (float) ($pr['cuti_bersalin_1_2'] ?? 0);
        $cutiBersalin3 = (float) ($pr['cuti_bersalin_3'] ?? 0);
        $cutiBersalin4 = (float) ($pr['cuti_bersalin_4_plus'] ?? 0);
        $cutiPenting = (float) ($pr['cuti_alasan_penting'] ?? 0);
        $cutiBesar = (float) ($pr['cuti_besar'] ?? 0);
        $izin = (float) ($pr['izin'] ?? 0);
        $alfa = (float) ($pr['alfa'] ?? 0);
        $tlCount = array_map('floatval', array_pad(array_slice($pr['tl'] ?? [], 0, 6), 6, 0));
        $pswCount = array_map('floatval', array_pad(array_slice($pr['psw'] ?? [], 0, 6), 6, 0));

        $bawaanTarif = [0.25, 0.50, 1.00, 1.50, 2.00, 2.50];
        $tarifTL = [];
        $tarifPSW = [];
        foreach ($bawaanTarif as $i => $tarif) {
            $tarifTL[] = $this->param('TARIF_TL_'.($i + 1), $tarif);
            $tarifPSW[] = $this->param('TARIF_PSW_'.($i + 1), $tarif);
        }

        $persenTL = 0;
        $persenPSW = 0;
        foreach (range(0, 5) as $i) {
            $persenTL += $tlCount[$i] * $tarifTL[$i];
            $persenPSW += $pswCount[$i] * $tarifPSW[$i];
        }

        $persenCuti = ($cutiSakit * $this->param('POTONGAN_CUTI_SAKIT', 1.0))
            + ($cutiBersalin12 * $this->param('POTONGAN_CUTI_BERSALIN_1_2', 1.0))
            + ($cutiBersalin3 * $this->param('POTONGAN_CUTI_BERSALIN_3', 2.0))
            + ($cutiBersalin4 * $this->param('POTONGAN_CUTI_BERSALIN_4_PLUS', 3.0))
            + (($cutiPenting + $izin) * $this->param('POTONGAN_CUTI_ALASAN_PENTING', 3.0))
            + ($cutiBesar * $this->param('POTONGAN_CUTI_BESAR', 1.5))
            + ($alfa * $this->param('POTONGAN_ALFA', 5.0));

        $persenPotongHadir = $persenTL + $persenPSW + $persenCuti;

        // Ketidakhadiran fisik di atas ambang (default 50%) → tidak layak bayar
        $batas = $this->param('BATAS_KETIDAKHADIRAN_MAX', 50);
        $totalFisik = ($this->masukAmbang('POTONGAN_CUTI_SAKIT') ? $cutiSakit : 0)
            + ($this->masukAmbang('POTONGAN_CUTI_BERSALIN_1_2') ? $cutiBersalin12 : 0)
            + ($this->masukAmbang('POTONGAN_CUTI_BERSALIN_3') ? $cutiBersalin3 : 0)
            + ($this->masukAmbang('POTONGAN_CUTI_BERSALIN_4_PLUS') ? $cutiBersalin4 : 0)
            + ($this->masukAmbang('POTONGAN_CUTI_ALASAN_PENTING') ? $cutiPenting + $izin : 0)
            + ($this->masukAmbang('POTONGAN_CUTI_BESAR') ? $cutiBesar : 0)
            + ($this->masukAmbang('POTONGAN_ALFA') ? $alfa : 0);
        $persenFisik = ($totalFisik / $hariKerja) * 100;
        $remNol = $persenFisik > $batas;
        $alasanNol = $remNol ? "Ketidakhadiran fisik di atas {$batas}% hari kerja (".round($persenFisik, 1).'%)' : null;

        $penguranganHadirRp = round(($p1Gross * $persenPotongHadir) / 100);

        // --- Status kepegawaian ---
        // PNS/PT 100%, CPNS 80%, CPT-PTNBH 80%, Tugas Belajar 60% (menggantikan, tidak ditumpuk), PTT bukan penerima P1.
        $persenStatusCpns = $this->param('PERSEN_STATUS_CPNS', 80);
        $persenStatusTubel = $this->param('PERSEN_STATUS_TUBEL', 60);
        $persenStatusCpt = $this->param('PERSEN_STATUS_CPT_PTNBH', 80);

        $statusPeg = strtoupper(trim((string) ($input['status'] ?? '')));
        $isPtt = in_array($statusPeg, ['PTT', 'PEGAWAI TIDAK TETAP', 'NON-PNS', 'KONTRAK'], true);
        $isTubel = ! $isPtt && (
            (bool) ($input['tugas_belajar'] ?? false)
            || stripos($statusPeg, 'TUGAS BELAJAR') !== false
            || stripos($statusPeg, 'TUBEL') !== false
        );
        $isCpt = ! $isPtt && ! $isTubel && str_contains($statusPeg, 'CPT');
        $isCpns = ! $isPtt && ! $isTubel && ! $isCpt && str_contains($statusPeg, 'CPNS');

        $cpnsPersen = $isCpns ? max(0.0, 100.0 - $persenStatusCpns) : 0.0;
        $cptPersen = $isCpt ? max(0.0, 100.0 - $persenStatusCpt) : 0.0;
        $tubelPersen = $isTubel ? max(0.0, 100.0 - $persenStatusTubel) : 0.0;
        $cpnsRp = $isCpns ? round(($p1Gross * $cpnsPersen) / 100) : 0;
        $cptRp = $isCpt ? round(($p1Gross * $cptPersen) / 100) : 0;
        $tubelRp = $isTubel ? round(($p1Gross * $tubelPersen) / 100) : 0;

        $deskripsiStatus = $statusPeg === 'PT' ? 'PT (100%)' : 'PNS (100%)';
        if ($isPtt) {
            $remNol = true;
            $alasanNol = $alasanNol ?: 'Pegawai Tidak Tetap (PTT) tidak menerima insentif P1';
            $deskripsiStatus = 'PTT (0% / Non-Penerima P1)';
        } elseif ($isTubel) {
            $deskripsiStatus = "Tugas Belajar ({$persenStatusTubel}% / Potongan {$tubelPersen}%)";
        } elseif ($isCpt) {
            $deskripsiStatus = "CPT-PTNBH ({$persenStatusCpt}% / Potongan {$cptPersen}%)";
        } elseif ($isCpns) {
            $deskripsiStatus = "CPNS ({$persenStatusCpns}% / Potongan {$cpnsPersen}%)";
        }

        // --- SKP ---
        ['nilai' => $skpNilai, 'capaian' => $skpCapaian] = $this->capaianSkp($input['skp'] ?? null);
        $skpPenguranganPersen = max(0.0, 100.0 - $skpCapaian);
        $skpPenguranganRp = round(($p1Gross * $skpPenguranganPersen) / 100);
        $syaratSkpMin = $this->param('SYARAT_SKP_MIN', 50);
        if ($skpCapaian === 0.0 && $skpNilai < $syaratSkpMin) {
            $remNol = true;
            $alasanNol = $alasanNol ?: "Capaian SKP di bawah {$syaratSkpMin}% (tidak memenuhi syarat bayar)";
        }

        // --- Hukuman disiplin ---
        $hukdis = $input['hukdis'] ?? null;
        $persenHukdis = (float) ($hukdis['persen'] ?? 0);
        $keteranganHukdis = null;
        if ($hukdis && ($hukdis['perubahan_jabatan'] ?? false)) {
            $keteranganHukdis = "Hukdis berat ({$hukdis['jenis']}): selama masa hukuman P1 dihitung dari jabatan "
                .($hukdis['jabatan_tujuan'] ?? 'hasil hukuman').', tanpa potongan persentase.';
        } elseif ($hukdis && $persenHukdis >= 100) {
            $remNol = true;
            $alasanNol = $alasanNol ?: "Hukuman Disiplin Tingkat Berat — {$hukdis['jenis']} (Potongan {$persenHukdis}%)";
        }
        $potonganDisiplinRp = round(($p1Gross * $persenHukdis) / 100);

        // --- Bruto ---
        if ($remNol) {
            $totalPenguranganRp = $p1Gross;
            $p1Bruto = 0;
        } else {
            $totalPenguranganRp = $penguranganHadirRp + $cpnsRp + $cptRp + $tubelRp + $potonganDisiplinRp + $skpPenguranganRp;
            $p1Bruto = max(0, $p1Gross - $totalPenguranganRp);
        }

        return [
            'nilai_jabatan' => $nilaiJabatan,
            'pir' => $this->pir(),
            'persen_p1' => $persenP1,
            'p1_gross' => $p1Gross,
            'hari_kerja' => $hariKerja,
            'persen_potong_hadir' => $persenPotongHadir,
            'pengurangan_hadir_rp' => $penguranganHadirRp,
            'persen_hukdis' => $persenHukdis,
            'potong_disiplin_rp' => $potonganDisiplinRp,
            'persen_status' => $isPtt ? 0.0 : (100.0 - $cpnsPersen - $cptPersen - $tubelPersen),
            'pengali_status' => $deskripsiStatus,
            'total_persen_potongan' => $persenPotongHadir + $cpnsPersen + $cptPersen + $tubelPersen + $persenHukdis + $skpPenguranganPersen,
            'total_pengurangan_rp' => $totalPenguranganRp,
            'p1_bruto' => $p1Bruto,
            'rem_nol' => $remNol,
            'alasan_nol' => $alasanNol,
            'rincian' => [
                'grade_kode' => $input['grade_kode'] ?? null,
                'is_kasubbag' => (bool) ($input['is_kasubbag'] ?? false),
                'tl' => $tlCount,
                'psw' => $pswCount,
                'tarif_tl' => $tarifTL,
                'persen_tl' => $persenTL,
                'persen_psw' => $persenPSW,
                'cuti' => [
                    'sakit' => $cutiSakit,
                    'bersalin12' => $cutiBersalin12,
                    'bersalin3' => $cutiBersalin3,
                    'bersalin4' => $cutiBersalin4,
                    'penting' => $cutiPenting,
                    'besar' => $cutiBesar,
                    'alfa' => $alfa,
                ],
                'persen_cuti' => $persenCuti,
                'persen_potong_hadir' => $persenPotongHadir,
                'pengurangan_hadir_rp' => $penguranganHadirRp,
                'is_cpns' => $isCpns,
                'cpns_persen' => $cpnsPersen,
                'cpns_rp' => $cpnsRp,
                'is_cpt' => $isCpt,
                'cpt_persen' => $cptPersen,
                'cpt_rp' => $cptRp,
                'is_ptt' => $isPtt,
                'is_tubel' => $isTubel,
                'tubel_persen' => $tubelPersen,
                'tubel_rp' => $tubelRp,
                'skp_nilai' => $skpNilai,
                'skp_capaian' => $skpCapaian,
                'skp_pengurangan_persen' => $skpPenguranganPersen,
                'skp_pengurangan_rp' => $skpPenguranganRp,
                'persen_hukdis' => $persenHukdis,
                'potong_disiplin_rp' => $potonganDisiplinRp,
                'hukdis_jenis' => $hukdis['jenis'] ?? null,
                'hukdis_nomor_sk' => $hukdis['nomor_sk'] ?? null,
                'hukdis_keterangan' => $keteranganHukdis,
                'total_pengurangan_rp' => $totalPenguranganRp,
                'p1_bruto' => $p1Bruto,
            ],
        ];
    }
}
