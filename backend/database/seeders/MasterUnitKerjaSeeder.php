<?php

namespace Database\Seeders;

use App\Models\UnitKerja;
use Illuminate\Database\Seeder;

class MasterUnitKerjaSeeder extends Seeder
{
    /**
     * Master Struktur Unit Kerja Universitas Andalas (OTK & 15 Fakultas + Pascasarjana).
     * Setiap baris adalah unit kerja operasional, dengan kolom `induk` sebagai bidang koordinasi
     * (Sekretaris Universitas, Wakil Rektor I-IV, atau Universitas Andalas).
     */
    public function run(): void
    {
        // Bersihkan baris bidang koordinasi jika sempat ter-seed sebagai unit kerja
        UnitKerja::whereIn('nama', [
            'Sekretaris Universitas',
            'Wakil Rektor I',
            'Wakil Rektor II',
            'Wakil Rektor III',
            'Wakil Rektor IV',
        ])->doesntHave('pegawai')->delete();

        $units = [
            // 1. Organ Pengawasan & Penjaminan Mutu (Induk: Universitas Andalas)
            ['kode' => 'SPI', 'nama' => 'Satuan Pengawas Internal', 'jenis' => 'SPI', 'induk' => 'Universitas Andalas'],
            ['kode' => 'LPM', 'nama' => 'Lembaga Penjaminan Mutu',  'jenis' => 'Lembaga', 'induk' => 'Universitas Andalas'],

            // 2. Unit di bawah Sekretaris Universitas
            ['kode' => 'KHP',    'nama' => 'Kantor Humas, Protokoler dan Layanan Informasi Publik', 'jenis' => 'Kantor', 'induk' => 'Sekretaris Universitas'],
            ['kode' => 'KLI',    'nama' => 'Kantor Layanan Internasional',                          'jenis' => 'Kantor', 'induk' => 'Sekretaris Universitas'],
            ['kode' => 'KPKLKU', 'nama' => 'Kantor Pengelola Kampus di Luar Kampus Utama',          'jenis' => 'Kantor', 'induk' => 'Sekretaris Universitas'],
            ['kode' => 'KHOMR',  'nama' => 'Kantor Hukum, Organisasi, dan Manajemen Resiko',        'jenis' => 'Kantor', 'induk' => 'Sekretaris Universitas'],
            ['kode' => 'KARSIP', 'nama' => 'Kantor Arsip',                                          'jenis' => 'Kantor', 'induk' => 'Sekretaris Universitas'],

            // 3. Unit di bawah Wakil Rektor I
            ['kode' => 'DPP',        'nama' => 'Direktorat Pendidikan dan Pembelajaran', 'jenis' => 'Direktorat', 'induk' => 'Wakil Rektor I'],
            ['kode' => 'DKM',        'nama' => 'Direktorat Kemahasiswaan',               'jenis' => 'Direktorat', 'induk' => 'Wakil Rektor I'],
            ['kode' => 'UPT-PERPUS', 'nama' => 'UPT Perpustakaan',                       'jenis' => 'UPT',        'induk' => 'Wakil Rektor I'],
            ['kode' => 'UPT-BAHASA', 'nama' => 'UPT Pusat Bahasa',                       'jenis' => 'UPT',        'induk' => 'Wakil Rektor I'],
            ['kode' => 'UPT-LAB',    'nama' => 'UPT Laboratorium Sentral',               'jenis' => 'UPT',        'induk' => 'Wakil Rektor I'],
            ['kode' => 'UPT-BDLK',   'nama' => 'UPT Belajar di Luar Kampus',             'jenis' => 'UPT',        'induk' => 'Wakil Rektor I'],

            // 4. Unit di bawah Wakil Rektor II
            ['kode' => 'DKEU',      'nama' => 'Direktorat Keuangan',                      'jenis' => 'Direktorat', 'induk' => 'Wakil Rektor II'],
            ['kode' => 'DUPA',      'nama' => 'Direktorat Umum dan Pengelolaan Aset',     'jenis' => 'Direktorat', 'induk' => 'Wakil Rektor II'],
            ['kode' => 'DPUB',      'nama' => 'Direktorat Pengembangan Usaha dan Bisnis', 'jenis' => 'Direktorat', 'induk' => 'Wakil Rektor II'],
            ['kode' => 'UPT-REMUN', 'nama' => 'UPT Remunerasi',                           'jenis' => 'UPT',        'induk' => 'Wakil Rektor II'],

            // 5. Unit di bawah Wakil Rektor III
            ['kode' => 'DSDM', 'nama' => 'Direktorat Sumber Daya Manusia', 'jenis' => 'Direktorat', 'induk' => 'Wakil Rektor III'],
            ['kode' => 'DTI',  'nama' => 'Direktorat Teknologi Informasi', 'jenis' => 'Direktorat', 'induk' => 'Wakil Rektor III'],

            // 6. Unit di bawah Wakil Rektor IV
            ['kode' => 'DPP-REN', 'nama' => 'Direktorat Perencanaan dan Pengembangan',      'jenis' => 'Direktorat', 'induk' => 'Wakil Rektor IV'],
            ['kode' => 'LPPM',    'nama' => 'Lembaga Penelitian dan Pengabdian Masyarakat', 'jenis' => 'Lembaga',    'induk' => 'Wakil Rektor IV'],
            ['kode' => 'DKHR',    'nama' => 'Direktorat Kerja Sama dan Hilirisasi Riset',   'jenis' => 'Direktorat', 'induk' => 'Wakil Rektor IV'],

            // 7. Pascasarjana & 15 Fakultas Universitas Andalas
            ['kode' => 'SPS',     'nama' => 'Sekolah Pascasarjana',                        'jenis' => 'Pascasarjana', 'induk' => 'Universitas Andalas'],
            ['kode' => 'FH',      'nama' => 'Fakultas Hukum',                              'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
            ['kode' => 'FAPERTA', 'nama' => 'Fakultas Pertanian',                          'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
            ['kode' => 'FK',      'nama' => 'Fakultas Kedokteran',                         'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
            ['kode' => 'FMIPA',   'nama' => 'Fakultas Matematika dan Ilmu Pengetahuan Alam', 'jenis' => 'Fakultas',   'induk' => 'Universitas Andalas'],
            ['kode' => 'FEB',     'nama' => 'Fakultas Ekonomi dan Bisnis',                 'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
            ['kode' => 'FATERNA', 'nama' => 'Fakultas Peternakan',                         'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
            ['kode' => 'FIB',     'nama' => 'Fakultas Ilmu Budaya',                        'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
            ['kode' => 'FISIP',   'nama' => 'Fakultas Ilmu Sosial dan Ilmu Politik',       'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
            ['kode' => 'FT',      'nama' => 'Fakultas Teknik',                             'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
            ['kode' => 'FF',      'nama' => 'Fakultas Farmasi',                            'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
            ['kode' => 'FATETA',  'nama' => 'Fakultas Teknologi Pertanian',                'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
            ['kode' => 'FKM',     'nama' => 'Fakultas Kesehatan Masyarakat',               'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
            ['kode' => 'FKEP',    'nama' => 'Fakultas Keperawatan',                        'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
            ['kode' => 'FKG',     'nama' => 'Fakultas Kedokteran Gigi',                    'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
            ['kode' => 'FTI',     'nama' => 'Fakultas Teknologi Informasi',                'jenis' => 'Fakultas',     'induk' => 'Universitas Andalas'],
        ];

        foreach ($units as $u) {
            UnitKerja::updateOrCreate(
                ['nama' => $u['nama']],
                [
                    'kode' => $u['kode'],
                    'jenis' => $u['jenis'],
                    'induk' => $u['induk'],
                    'aktif' => true,
                ]
            );
        }
    }
}
