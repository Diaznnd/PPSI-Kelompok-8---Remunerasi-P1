<?php

namespace App\Services;

use App\Models\HasilPerhitungan;

/**
 * Baris hasil perhitungan P1 lengkap (rincian presensi TL/PSW/cuti, status, SKP, hukdis)
 * dalam bentuk yang dipakai tampilan "Hasil Perhitungan P1" di frontend (PegawaiP1).
 * Dipakai bersama oleh pratinjau perhitungan dan detail rekapitulasi.
 */
class RincianHasilPerhitungan
{
    /**
     * @return array<string, mixed>
     */
    public static function baris(HasilPerhitungan $h): array
    {
        $p = $h->pegawai;
        $pr = $h->presensiBulanan;
        $rinc = $h->rincian_potongan ?? [];

        $tl = $rinc['tl'] ?? [
            (float) ($pr?->s1 ?? 0),
            (float) ($pr?->s2 ?? 0),
            (float) ($pr?->s3 ?? 0),
            (float) ($pr?->s4 ?? 0),
            (float) ($pr?->s5 ?? 0),
            (float) ($pr?->s6 ?? 0),
        ];
        $psw = $rinc['psw'] ?? [
            (float) ($pr?->pw1 ?? 0),
            (float) ($pr?->pw2 ?? 0),
            (float) ($pr?->pw3 ?? 0),
            (float) ($pr?->pw4 ?? 0),
            (float) ($pr?->pw5 ?? 0),
            (float) ($pr?->pw6 ?? 0),
        ];

        return [
            'nip' => $h->NIP,
            'nama' => $p?->nama ?? $h->NIP,
            'pangkat' => $p?->pangkat_golongan ?? '-',
            'jabatan' => $h->usulanJabatan?->jabatan?->nama_jabatan ?? 'Pegawai',
            'grade' => $rinc['grade_kode'] ?? ($h->usulanJabatan?->jabatan?->grade?->kode_grade ?? 'Grade 10'),
            'isKasubbag' => $rinc['is_kasubbag'] ?? false,
            'nilaiJabatan' => (float) $h->nilai_jabatan,
            'pengali' => (float) ($h->persen_status ?? 100),
            'pengali_status' => $h->pengali_status,
            'hukdis' => (float) ($h->persen_hukdis ?? 0),
            'npwp' => $p?->npwp ?? '-',
            'remGrade' => (float) $h->nilai_jabatan,
            'p1' => (float) $h->p1_gross,
            'remP1' => (float) $h->p1_gross,
            'totalPersen' => (float) $h->total_persen_potongan,
            'persenPotongHadir' => (float) $h->persen_potongan_hadir,
            'penguranganHadirRp' => (float) ($rinc['pengurangan_hadir_rp'] ?? $h->pengurangan_rp),
            'isCpns' => (bool) ($rinc['is_cpns'] ?? false),
            'cpnsPersen' => (float) ($rinc['cpns_persen'] ?? 0),
            'cpnsRp' => (float) ($rinc['cpns_rp'] ?? 0),
            'isCpt' => (bool) ($rinc['is_cpt'] ?? false),
            'cptPersen' => (float) ($rinc['cpt_persen'] ?? 0),
            'cptRp' => (float) ($rinc['cpt_rp'] ?? 0),
            'isPtt' => (bool) ($rinc['is_ptt'] ?? false),
            'isTubel' => (bool) ($rinc['is_tubel'] ?? false),
            'tubelPersen' => (float) ($rinc['tubel_persen'] ?? 0),
            'tubelRp' => (float) ($rinc['tubel_rp'] ?? 0),
            'skpNilai' => (float) ($rinc['skp_nilai'] ?? 100),
            'skpCapaian' => (float) ($rinc['skp_capaian'] ?? 100),
            'skpPenguranganRp' => (float) ($rinc['skp_pengurangan_rp'] ?? 0),
            'pengurangan' => (float) $h->pengurangan_rp,
            'potongDisiplin' => (float) ($rinc['potong_disiplin_rp'] ?? 0),
            'bruto' => (float) $h->p1_setelah_potongan,
            'remNol' => $h->alasan_nol !== null,
            'alasan_nol' => $h->alasan_nol,
            'rincianPotongan' => $rinc,
            'presensi' => [
                'hariKerja' => (float) ($pr?->hari_kerja ?? 22),
                'tl' => $tl,
                'psw' => $psw,
                'sakit' => (float) ($pr?->cuti_sakit ?? 0),
                'bersalin12' => (float) ($pr?->cuti_bersalin_1_2 ?? 0),
                'bersalin3' => (float) ($pr?->cuti_bersalin_3 ?? 0),
                'bersalin4' => (float) ($pr?->cuti_bersalin_4_plus ?? 0),
                'penting' => (float) ($pr?->cuti_alasan_penting ?? 0),
                'besar' => (float) ($pr?->cuti_besar ?? 0),
                'alfa' => (float) ($pr?->alfa ?? 0),
            ],
        ];
    }
}
