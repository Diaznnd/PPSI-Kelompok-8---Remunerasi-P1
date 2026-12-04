<?php

namespace Database\Seeders;

use App\Models\Grade;
use App\Models\Jabatan;
use Illuminate\Database\Seeder;

class MasterGradeJabatanSeeder extends Seeder
{
    /**
     * Master Data Grade & Jabatan resmi sesuai Peraturan Rektor UNAND No. 2 Tahun 2026
     * (Bab III: Tabel 3.1 s.d. Tabel 3.6, dengan PIR = Rp 3.000).
     */
    public function run(): void
    {
        $gradeMap = [
            'Grade 17'        => 21540000.00, // 7.180 x 3.000 (Rektor)
            'Grade 16 WR1'    => 16134000.00, // 5.378 x 3.000 (Wakil Rektor I)
            'Grade 16 WR2'    => 16254000.00, // 5.418 x 3.000 (Wakil Rektor II)
            'Grade 16 WR3-4'  => 16065000.00, // 5.355 x 3.000 (Wakil Rektor III & IV)
            'Grade 15'        => 13455000.00, // 4.485 x 3.000 (Dekan, Ketua Lembaga, Direktur Pascasarjana, Sek. Univ)
            'Grade 14'        => 10869000.00, // 3.623 x 3.000 (Wadek, Wadir Pascasarjana, Ketua SPI, Direktur)
            'Grade 13'        => 9054000.00,  // 3.018 x 3.000 (Kajur/Kaprodi Tertentu, Kepala UPT/ULP, Sek. Lembaga/SPI)
            'Grade 12 CG'     => 7542000.00,  // 2.514 x 3.000 (Pejabat Pengelola Grade 12: Sekjur, Manajer, Kasubdit)
            'Grade 12'        => 7245000.00,  // 2.415 x 3.000 (Guru Besar, Dokter Utama, Tendik Fungsional Tk. 12)
            'Grade 11'        => 6285000.00,  // 2.095 x 3.000 (Lektor Kepala, Dokter Madya, Tendik Fungsional Tk. 11)
            'Grade 10'        => 5232000.00,  // 1.744 x 3.000 (Lektor, Dokter Muda, Tendik Fungsional Tk. 10)
            'Grade 9'         => 4359000.00,  // 1.453 x 3.000 (Asisten Ahli, Kepala Seksi, Dokter Pertama >= 8 th, Pelaksana Tk. 9)
            'Grade 8'         => 3936000.00,  // 1.312 x 3.000 (Kelompok Pelaksana Tk. 8 / Kasubbag)
            'Grade 7'         => 3570000.00,  // 1.190 x 3.000 (Kelompok Pelaksana Tk. 7)
            'Grade 6'         => 2991000.00,  //   997 x 3.000 (Fungsional Umum, Dosen Non-Fungsional, Dokter Pertama < 8 th, Pelaksana Tk. 6)
            'Grade 5'         => 2709000.00,  //   903 x 3.000 (Kelompok Pelaksana Tk. 5)
            'Grade 4'         => 2568000.00,  //   856 x 3.000 (Kelompok Pelaksana Tk. 4)
            'Grade 3'         => 2430000.00,  //   810 x 3.000 (Kelompok Pelaksana Tk. 3)
            'Grade 2'         => 1494000.00,  //   498 x 3.000 (Kelompok Pelaksana Tk. 2)
            'Grade 1'         => 1296000.00,  //   432 x 3.000 (Kelompok Pelaksana Tk. 1)
        ];

        $grades = [];
        foreach ($gradeMap as $kode => $nilai) {
            $grades[$kode] = Grade::updateOrCreate(
                ['kode_grade' => $kode],
                ['nilai' => $nilai]
            );
        }

        // Daftar Jabatan lengkap Tabel 3.1 s.d. 3.6
        $jabatans = [
            // A. Pejabat Pengelola Dosen (Tabel 3.1 & 3.6 Bagian A)
            ['nama' => 'Rektor', 'grade' => 'Grade 17', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Wakil Rektor I', 'grade' => 'Grade 16 WR1', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Wakil Rektor II', 'grade' => 'Grade 16 WR2', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Wakil Rektor III', 'grade' => 'Grade 16 WR3-4', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Wakil Rektor IV', 'grade' => 'Grade 16 WR3-4', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Dekan', 'grade' => 'Grade 15', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Ketua Lembaga', 'grade' => 'Grade 15', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Direktur Sekolah Pascasarjana', 'grade' => 'Grade 15', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Wakil Dekan', 'grade' => 'Grade 14', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Wakil Direktur Sekolah Pascasarjana', 'grade' => 'Grade 14', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Ketua Satuan Pengawas Internal (SPI)', 'grade' => 'Grade 14', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Ketua Departemen', 'grade' => 'Grade 13', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Sekretaris Lembaga', 'grade' => 'Grade 13', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Kepala UPT', 'grade' => 'Grade 13', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Kepala ULP', 'grade' => 'Grade 13', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Sekretaris Satuan Pengawas Internal (SPI)', 'grade' => 'Grade 13', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Ketua Prodi S1 Pendidikan Dokter', 'grade' => 'Grade 13', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Ketua Prodi S1 Farmasi', 'grade' => 'Grade 13', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Ketua Prodi S1 Peternakan', 'grade' => 'Grade 13', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Koordinator Prodi S1 Keperawatan', 'grade' => 'Grade 13', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Koordinator Program D3 Fakultas Ekonomi dan Bisnis', 'grade' => 'Grade 13', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Koordinator Kampus II Payakumbuh', 'grade' => 'Grade 13', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Ketua Prodi S1 dan Profesi FKG', 'grade' => 'Grade 13', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Sekretaris Departemen', 'grade' => 'Grade 12 CG', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Sekretaris Prodi S1 Pendidikan Dokter', 'grade' => 'Grade 12 CG', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Ketua Prodi Profesi Dokter', 'grade' => 'Grade 12 CG', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Ketua Prodi S1 Kebidanan', 'grade' => 'Grade 12 CG', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Ketua Prodi S1 Psikologi', 'grade' => 'Grade 12 CG', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Sekretaris Prodi S1 Peternakan', 'grade' => 'Grade 12 CG', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Sekretaris Program D3 Fakultas Ekonomi dan Bisnis', 'grade' => 'Grade 12 CG', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Sekretaris Kampus II Payakumbuh', 'grade' => 'Grade 12 CG', 'kategori' => 'pejabat_pengelola_dosen'],
            ['nama' => 'Sekretaris Prodi S1 dan Profesi FKG', 'grade' => 'Grade 12 CG', 'kategori' => 'pejabat_pengelola_dosen'],

            // B. Pejabat Pengelola Tendik / Manajerial (Tabel 3.4)
            ['nama' => 'Sekretaris Universitas', 'grade' => 'Grade 15', 'kategori' => 'pejabat_pengelola_tendik'],
            ['nama' => 'Direktur', 'grade' => 'Grade 14', 'kategori' => 'pejabat_pengelola_tendik'],
            ['nama' => 'Kepala Subdirektorat', 'grade' => 'Grade 12 CG', 'kategori' => 'pejabat_pengelola_tendik'],
            ['nama' => 'Kepala Kantor Rektorat', 'grade' => 'Grade 12 CG', 'kategori' => 'pejabat_pengelola_tendik'],
            ['nama' => 'Manajer Fakultas / Kepala Kantor Sekretariat', 'grade' => 'Grade 12 CG', 'kategori' => 'pejabat_pengelola_tendik'],
            ['nama' => 'Kepala Seksi Rektorat', 'grade' => 'Grade 9', 'kategori' => 'pejabat_pengelola_tendik'],
            ['nama' => 'Kepala Seksi Fakultas', 'grade' => 'Grade 9', 'kategori' => 'pejabat_pengelola_tendik'],
            ['nama' => 'Kepala Subbagian', 'grade' => 'Grade 8', 'kategori' => 'pejabat_pengelola_tendik'],

            // C. Dosen Fungsional / Biasa (Tabel 3.2 & 3.6 Bagian B)
            ['nama' => 'Guru Besar / Profesor', 'grade' => 'Grade 12', 'kategori' => 'dosen_fungsional'],
            ['nama' => 'Lektor Kepala', 'grade' => 'Grade 11', 'kategori' => 'dosen_fungsional'],
            ['nama' => 'Lektor', 'grade' => 'Grade 10', 'kategori' => 'dosen_fungsional'],
            ['nama' => 'Asisten Ahli', 'grade' => 'Grade 9', 'kategori' => 'dosen_fungsional'],
            ['nama' => 'Dosen Fungsional Umum', 'grade' => 'Grade 6', 'kategori' => 'dosen_fungsional'],
            ['nama' => 'Dosen DPK Non Fungsional', 'grade' => 'Grade 6', 'kategori' => 'dosen_fungsional'],

            // D. Dokter Pendidik Klinis / Klinik (Tabel 3.3)
            ['nama' => 'Dokter Utama (IV/d–IV/e) & Sp.2 (>20 Tahun)', 'grade' => 'Grade 12', 'kategori' => 'dokter'],
            ['nama' => 'Dokter Madya (IV/a–IV/c) & Sp.2 (>=16 Tahun)', 'grade' => 'Grade 11', 'kategori' => 'dokter'],
            ['nama' => 'Dokter Muda (III/c–III/d) & Sp.2 (>=12 Tahun)', 'grade' => 'Grade 10', 'kategori' => 'dokter'],
            ['nama' => 'Dokter Pertama (III/b) (>=8 Tahun)', 'grade' => 'Grade 9', 'kategori' => 'dokter'],
            ['nama' => 'Dokter Pertama (III/b) (<8 Tahun)', 'grade' => 'Grade 6', 'kategori' => 'dokter'],

            // E. Tenaga Kependidikan Fungsional & Pelaksana (Tabel 3.5)
            ['nama' => 'Tendik Fungsional Tertentu Tk. 12', 'grade' => 'Grade 12', 'kategori' => 'tendik_fungsional_pelaksana'],
            ['nama' => 'Tendik Fungsional Tertentu Tk. 11', 'grade' => 'Grade 11', 'kategori' => 'tendik_fungsional_pelaksana'],
            ['nama' => 'Tendik Fungsional Tertentu Tk. 10', 'grade' => 'Grade 10', 'kategori' => 'tendik_fungsional_pelaksana'],
            ['nama' => 'Pranata Komputer Ahli Madya', 'grade' => 'Grade 12', 'kategori' => 'tendik_fungsional_pelaksana'],
            ['nama' => 'Pranata Komputer Ahli Pertama', 'grade' => 'Grade 8', 'kategori' => 'tendik_fungsional_pelaksana'],
            ['nama' => 'Kelompok Pelaksana Tk. 9', 'grade' => 'Grade 9', 'kategori' => 'tendik_fungsional_pelaksana'],
            ['nama' => 'Kelompok Pelaksana Tk. 8', 'grade' => 'Grade 8', 'kategori' => 'tendik_fungsional_pelaksana'],
            ['nama' => 'Kelompok Pelaksana Tk. 7 / Pengadministrasi Umum', 'grade' => 'Grade 7', 'kategori' => 'tendik_fungsional_pelaksana'],
            ['nama' => 'Kelompok Pelaksana Tk. 6', 'grade' => 'Grade 6', 'kategori' => 'tendik_fungsional_pelaksana'],
            ['nama' => 'Kelompok Pelaksana Tk. 5 / Teknisi Laboratorium', 'grade' => 'Grade 5', 'kategori' => 'tendik_fungsional_pelaksana'],
            ['nama' => 'Kelompok Pelaksana Tk. 4', 'grade' => 'Grade 4', 'kategori' => 'tendik_fungsional_pelaksana'],
            ['nama' => 'Kelompok Pelaksana Tk. 3', 'grade' => 'Grade 3', 'kategori' => 'tendik_fungsional_pelaksana'],
            ['nama' => 'Kelompok Pelaksana Tk. 2', 'grade' => 'Grade 2', 'kategori' => 'tendik_fungsional_pelaksana'],
            ['nama' => 'Kelompok Pelaksana Tk. 1', 'grade' => 'Grade 1', 'kategori' => 'tendik_fungsional_pelaksana'],
        ];

        foreach ($jabatans as $item) {
            $grade = $grades[$item['grade']] ?? null;
            if (!$grade) {
                continue;
            }
            Jabatan::updateOrCreate(
                ['nama_jabatan' => $item['nama']],
                [
                    'kode_id' => $grade->id,
                    'kategori' => $item['kategori'],
                ]
            );
        }
    }
}
