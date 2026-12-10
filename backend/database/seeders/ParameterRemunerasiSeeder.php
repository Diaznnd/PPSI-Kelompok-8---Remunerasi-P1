<?php

namespace Database\Seeders;

use App\Models\ParameterRemunerasi;
use Illuminate\Database\Seeder;

class ParameterRemunerasiSeeder extends Seeder
{
    /**
     * Seluruh Parameter Remunerasi P1 resmi sesuai Peraturan Rektor UNAND No. 2 Tahun 2026.
     */
    public function run(): void
    {
        $dasar = 'Peraturan Rektor UNAND No. 2 Tahun 2026';
        $berlaku = '2026-01-01';

        $parameters = [
            // 1. Umum (PIR & % P1)
            ['kode' => 'PIR',       'nama' => 'Point Index Rupiah (PIR)',       'kategori' => 'Umum', 'nilai' => 3000.00, 'satuan' => 'Rp/poin', 'keterangan' => 'Nilai rupiah per 1 poin nilai jabatan (Tabel 3.6).'],
            ['kode' => 'PERSEN_P1', 'nama' => 'Persentase Porsi Insentif P1',  'kategori' => 'Umum', 'nilai' => 40.00,   'satuan' => '%',       'keterangan' => 'Porsi Pay for Position (P1) dari total remunerasi jabatan (Bab II Pasal 2.1).'],

            // 2. Status Kepegawaian & Pengali
            ['kode' => 'PERSEN_STATUS_PNS',           'nama' => 'Pengali Status PNS',               'kategori' => 'Status Kepegawaian & Pengali', 'nilai' => 100.00, 'satuan' => '%', 'keterangan' => 'Pejabat Pengelola, Dosen, dan Tendik berstatus PNS dibayar 100% P1.'],
            ['kode' => 'PERSEN_STATUS_PEGAWAI_TETAP', 'nama' => 'Pengali Status Pegawai Tetap',     'kategori' => 'Status Kepegawaian & Pengali', 'nilai' => 100.00, 'satuan' => '%', 'keterangan' => 'Pegawai Tetap PTNBH dibayar 100% P1.'],
            ['kode' => 'PERSEN_STATUS_CPNS',          'nama' => 'Pengali Status CPNS',              'kategori' => 'Status Kepegawaian & Pengali', 'nilai' => 80.00,  'satuan' => '%', 'keterangan' => 'Calon Pegawai Negeri Sipil (CPNS) dibayar 80% dari P1 kelas jabatannya.'],
            ['kode' => 'PERSEN_STATUS_CPT_PTNBH',     'nama' => 'Pengali Status CPT-PTNBH',         'kategori' => 'Status Kepegawaian & Pengali', 'nilai' => 80.00,  'satuan' => '%', 'keterangan' => 'Calon Pegawai Tetap PTNBH dibayar 80% dari P1 kelas jabatannya.'],
            ['kode' => 'PERSEN_STATUS_TUBEL',         'nama' => 'Pengali Status Tugas Belajar',     'kategori' => 'Status Kepegawaian & Pengali', 'nilai' => 60.00,  'satuan' => '%', 'keterangan' => 'Dosen/Tendik Tugas Belajar dengan meninggalkan tugas dibayar 60% dari P1.'],

            // 3. Ketidakhadiran (% per hari — Tabel 2.1)
            ['kode' => 'POTONGAN_CUTI_TAHUNAN',        'nama' => 'Potongan Cuti Tahunan',                    'kategori' => 'Ketidakhadiran', 'nilai' => 0.00, 'satuan' => '%/hari', 'dihitung_ambang' => false, 'keterangan' => 'Cuti tahunan tidak mengurangi pembayaran P1 (0%/hari).'],
            ['kode' => 'POTONGAN_TUGAS_KEDINASAN',     'nama' => 'Potongan Tugas Kedinasan',                 'kategori' => 'Ketidakhadiran', 'nilai' => 0.00, 'satuan' => '%/hari', 'dihitung_ambang' => false, 'keterangan' => 'Ketidakhadiran untuk tugas kedinasan tidak memotong P1 (0%/hari).'],
            ['kode' => 'POTONGAN_CUTI_SAKIT',          'nama' => 'Potongan Cuti Sakit',                      'kategori' => 'Ketidakhadiran', 'nilai' => 1.00, 'satuan' => '%/hari', 'dihitung_ambang' => true, 'keterangan' => 'Pengurangan 1% per hari kerja tidak hadir karena cuti sakit.'],
            ['kode' => 'POTONGAN_CUTI_BERSALIN_1_2',   'nama' => 'Potongan Cuti Bersalin Anak ke-1 & ke-2',   'kategori' => 'Ketidakhadiran', 'nilai' => 1.00, 'satuan' => '%/hari', 'dihitung_ambang' => true, 'keterangan' => 'Pengurangan 1% per hari untuk persalinan pertama dan kedua.'],
            ['kode' => 'POTONGAN_CUTI_BERSALIN_3',     'nama' => 'Potongan Cuti Bersalin Anak ke-3',         'kategori' => 'Ketidakhadiran', 'nilai' => 2.00, 'satuan' => '%/hari', 'dihitung_ambang' => true, 'keterangan' => 'Pengurangan 2% per hari untuk persalinan ketiga.'],
            ['kode' => 'POTONGAN_CUTI_BERSALIN_4_PLUS', 'nama' => 'Potongan Cuti Bersalin Anak ke-4 dst.',     'kategori' => 'Ketidakhadiran', 'nilai' => 3.00, 'satuan' => '%/hari', 'dihitung_ambang' => true, 'keterangan' => 'Pengurangan 3% per hari untuk persalinan keempat dan seterusnya.'],
            ['kode' => 'POTONGAN_CUTI_BESAR',          'nama' => 'Potongan Cuti Besar',                      'kategori' => 'Ketidakhadiran', 'nilai' => 1.50, 'satuan' => '%/hari', 'dihitung_ambang' => true, 'keterangan' => 'Pengurangan 1,5% per hari kerja selama cuti besar.'],
            ['kode' => 'POTONGAN_CUTI_ALASAN_PENTING', 'nama' => 'Potongan Cuti Karena Alasan Penting',      'kategori' => 'Ketidakhadiran', 'nilai' => 3.00, 'satuan' => '%/hari', 'dihitung_ambang' => true, 'keterangan' => 'Pengurangan 3% per hari kerja selama cuti alasan penting.'],
            ['kode' => 'POTONGAN_ALFA',                'nama' => 'Potongan Tidak Hadir Tanpa Keterangan',    'kategori' => 'Ketidakhadiran', 'nilai' => 5.00, 'satuan' => '%/hari', 'dihitung_ambang' => true, 'keterangan' => 'Pengurangan 5% per hari kerja untuk ketidakhadiran tanpa keterangan (Alfa).'],

            // 4. Keterlambatan & Pulang Cepat (TL.1-TL.6 & PSW.1-PSW.6)
            ['kode' => 'TARIF_TL_1',  'nama' => 'Tarif TL.1 (Terlambat 0–60 menit)',          'kategori' => 'Keterlambatan & Pulang Cepat', 'nilai' => 0.25, 'satuan' => '%/kejadian', 'keterangan' => 'Potongan 0,25% per kejadian keterlambatan 0–60 menit.'],
            ['kode' => 'TARIF_TL_2',  'nama' => 'Tarif TL.2 (Terlambat 61–75 menit)',         'kategori' => 'Keterlambatan & Pulang Cepat', 'nilai' => 0.50, 'satuan' => '%/kejadian', 'keterangan' => 'Potongan 0,5% per kejadian keterlambatan 61–75 menit.'],
            ['kode' => 'TARIF_TL_3',  'nama' => 'Tarif TL.3 (Terlambat 76–90 menit)',         'kategori' => 'Keterlambatan & Pulang Cepat', 'nilai' => 1.00, 'satuan' => '%/kejadian', 'keterangan' => 'Potongan 1% per kejadian keterlambatan 76–90 menit.'],
            ['kode' => 'TARIF_TL_4',  'nama' => 'Tarif TL.4 (Terlambat 91–105 menit)',        'kategori' => 'Keterlambatan & Pulang Cepat', 'nilai' => 1.50, 'satuan' => '%/kejadian', 'keterangan' => 'Potongan 1,5% per kejadian keterlambatan 91–105 menit.'],
            ['kode' => 'TARIF_TL_5',  'nama' => 'Tarif TL.5 (Terlambat 106–120 menit)',       'kategori' => 'Keterlambatan & Pulang Cepat', 'nilai' => 2.00, 'satuan' => '%/kejadian', 'keterangan' => 'Potongan 2% per kejadian keterlambatan 106–120 menit.'],
            ['kode' => 'TARIF_TL_6',  'nama' => 'Tarif TL.6 (Terlambat 121–240 menit)',       'kategori' => 'Keterlambatan & Pulang Cepat', 'nilai' => 2.50, 'satuan' => '%/kejadian', 'keterangan' => 'Potongan 2,5% per kejadian keterlambatan 121–240 menit.'],
            ['kode' => 'TARIF_PSW_1', 'nama' => 'Tarif PSW.1 (Pulang Cepat 0–60 menit)',      'kategori' => 'Keterlambatan & Pulang Cepat', 'nilai' => 0.25, 'satuan' => '%/kejadian', 'keterangan' => 'Potongan 0,25% per kejadian pulang sebelum waktunya 0–60 menit.'],
            ['kode' => 'TARIF_PSW_2', 'nama' => 'Tarif PSW.2 (Pulang Cepat 61–75 menit)',     'kategori' => 'Keterlambatan & Pulang Cepat', 'nilai' => 0.50, 'satuan' => '%/kejadian', 'keterangan' => 'Potongan 0,5% per kejadian pulang sebelum waktunya 61–75 menit.'],
            ['kode' => 'TARIF_PSW_3', 'nama' => 'Tarif PSW.3 (Pulang Cepat 76–90 menit)',     'kategori' => 'Keterlambatan & Pulang Cepat', 'nilai' => 1.00, 'satuan' => '%/kejadian', 'keterangan' => 'Potongan 1% per kejadian pulang sebelum waktunya 76–90 menit.'],
            ['kode' => 'TARIF_PSW_4', 'nama' => 'Tarif PSW.4 (Pulang Cepat 91–105 menit)',    'kategori' => 'Keterlambatan & Pulang Cepat', 'nilai' => 1.50, 'satuan' => '%/kejadian', 'keterangan' => 'Potongan 1,5% per kejadian pulang sebelum waktunya 91–105 menit.'],
            ['kode' => 'TARIF_PSW_5', 'nama' => 'Tarif PSW.5 (Pulang Cepat 106–120 menit)',   'kategori' => 'Keterlambatan & Pulang Cepat', 'nilai' => 2.00, 'satuan' => '%/kejadian', 'keterangan' => 'Potongan 2% per kejadian pulang sebelum waktunya 106–120 menit.'],
            ['kode' => 'TARIF_PSW_6', 'nama' => 'Tarif PSW.6 (Pulang Cepat 121–240 menit)',   'kategori' => 'Keterlambatan & Pulang Cepat', 'nilai' => 2.50, 'satuan' => '%/kejadian', 'keterangan' => 'Potongan 2,5% per kejadian pulang sebelum waktunya 121–240 menit.'],

            // 5. Hukuman Disiplin
            ['kode' => 'POTONGAN_HUKDIS_RINGAN', 'nama' => 'Potongan Hukuman Disiplin Ringan', 'kategori' => 'Hukuman Disiplin', 'nilai' => 0.00,   'satuan' => '%', 'keterangan' => 'Hukuman disiplin tingkat ringan tidak memotong P1 (0%).'],
            ['kode' => 'POTONGAN_HUKDIS_SEDANG', 'nama' => 'Potongan Hukuman Disiplin Sedang', 'kategori' => 'Hukuman Disiplin', 'nilai' => 25.00,  'satuan' => '%', 'keterangan' => 'Hukuman disiplin tingkat sedang memotong 25% dari P1 selama masa hukuman.'],
            ['kode' => 'POTONGAN_HUKDIS_BERAT',  'nama' => 'Potongan Hukuman Disiplin Berat',  'kategori' => 'Hukuman Disiplin', 'nilai' => 100.00, 'satuan' => '%', 'keterangan' => 'Hukuman disiplin tingkat berat menyebabkan P1 menjadi Rp 0 (potong 100%).'],

            // 6. Ambang & Syarat Bayar
            ['kode' => 'BATAS_KETIDAKHADIRAN_MAX', 'nama' => 'Batas Maksimal Ketidakhadiran Fisik', 'kategori' => 'Ambang & Syarat Bayar', 'nilai' => 50.00, 'satuan' => '%',     'keterangan' => 'Jika ketidakhadiran fisik > 50% hari kerja, P1 ditetapkan Rp 0 (Bab II Pasal 2.2).'],
            ['kode' => 'BATAS_WAKTU_TUBEL',        'nama' => 'Batas Durasi Tugas Belajar',          'kategori' => 'Ambang & Syarat Bayar', 'nilai' => 6.00,  'satuan' => 'bulan', 'keterangan' => 'Tugas belajar >= 6 bulan tidak berhak P1 penuh (mengikuti syarat Bab II Pasal 2.2).'],
            ['kode' => 'SYARAT_SKP_MIN',           'nama' => 'Ambang Minimal Capaian SKP',          'kategori' => 'Ambang & Syarat Bayar', 'nilai' => 50.00, 'satuan' => 'poin',  'keterangan' => 'Capaian SKP di bawah 50 poin tidak memenuhi syarat pembayaran P1 (Rp 0).'],

            // 7. Aturan Perubahan Jabatan
            ['kode' => 'CUTOFF_TANGGAL_JABATAN', 'nama' => 'Batas Hari Kalender Efektif SPMT (Pasal 16 ayat 4)', 'kategori' => 'Aturan Perubahan Jabatan', 'nilai' => 15.00, 'satuan' => 'tanggal', 'keterangan' => 'Tanggal SPMT 1–15 berlaku efektif P1 bulan berjalan; tanggal 16–31 berlaku bulan berikutnya.'],

            // 8. Jadwal Bulanan (alur SIREMUN-P1)
            ['kode' => 'JADWAL_ABSENSI_MULAI',       'nama' => 'Tanggal Mulai Input & Approval Presensi',          'kategori' => 'Jadwal Bulanan', 'nilai' => 1.00,  'satuan' => 'tanggal', 'keterangan' => 'Kepegawaian unit mulai mengimpor/menginput rekap presensi bulanan dan PJ Unit menyetujuinya.'],
            ['kode' => 'JADWAL_ABSENSI_SELESAI',     'nama' => 'Batas Akhir Input & Approval Presensi',            'kategori' => 'Jadwal Bulanan', 'nilai' => 5.00,  'satuan' => 'tanggal', 'keterangan' => 'Batas akhir input rekap presensi oleh Kepegawaian dan approval oleh PJ Unit.'],
            ['kode' => 'JADWAL_PERHITUNGAN_MULAI',   'nama' => 'Tanggal Mulai Perhitungan & Verifikasi',           'kategori' => 'Jadwal Bulanan', 'nilai' => 6.00,  'satuan' => 'tanggal', 'keterangan' => 'Bendahara unit mulai menghitung P1 dan mengajukannya untuk diverifikasi Verifikator.'],
            ['kode' => 'JADWAL_PERHITUNGAN_SELESAI', 'nama' => 'Batas Akhir Perhitungan & Verifikasi',             'kategori' => 'Jadwal Bulanan', 'nilai' => 8.00,  'satuan' => 'tanggal', 'keterangan' => 'Batas akhir pengajuan perhitungan P1 oleh Bendahara dan verifikasi oleh Verifikator.'],
            ['kode' => 'JADWAL_PENGESAHAN_MULAI',    'nama' => 'Tanggal Mulai Pengesahan & Terbit Amprah Bruto',   'kategori' => 'Jadwal Bulanan', 'nilai' => 9.00,  'satuan' => 'tanggal', 'keterangan' => 'UPT Remunerasi mulai mengesahkan P1 bruto yang telah diverifikasi dan menerbitkan amprah.'],
            ['kode' => 'JADWAL_PENGESAHAN_SELESAI',  'nama' => 'Batas Akhir Pengesahan & Terbit Amprah Bruto',     'kategori' => 'Jadwal Bulanan', 'nilai' => 13.00, 'satuan' => 'tanggal', 'keterangan' => 'Batas akhir pengesahan P1 bruto dan penerbitan amprah oleh UPT Remunerasi.'],
        ];

        foreach ($parameters as $param) {
            ParameterRemunerasi::updateOrCreate(
                ['kode' => $param['kode']],
                array_merge($param, [
                    'berlaku_mulai' => $berlaku,
                    'dasar_hukum' => $dasar,
                ])
            );
        }
    }
}
