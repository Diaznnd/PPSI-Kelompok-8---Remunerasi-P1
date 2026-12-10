<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Jadwal bulanan SIREMUN-P1 terbaru: kode lama => [kode baru, nama, keterangan].
     *
     * @var array<string, array{0: string, 1: string, 2: string}>
     */
    private const PERUBAHAN = [
        'JADWAL_ABSENSI_MULAI' => ['JADWAL_ABSENSI_MULAI', 'Tanggal Mulai Input & Approval Presensi', 'Kepegawaian unit mulai mengimpor/menginput rekap presensi bulanan dan PJ Unit menyetujuinya.'],
        'JADWAL_ABSENSI_SELESAI' => ['JADWAL_ABSENSI_SELESAI', 'Batas Akhir Input & Approval Presensi', 'Batas akhir input rekap presensi oleh Kepegawaian dan approval oleh PJ Unit.'],
        'JADWAL_SK_MULAI' => ['JADWAL_PERHITUNGAN_MULAI', 'Tanggal Mulai Perhitungan & Verifikasi', 'Bendahara unit mulai menghitung P1 dan mengajukannya untuk diverifikasi Verifikator.'],
        'JADWAL_SK_SELESAI' => ['JADWAL_PERHITUNGAN_SELESAI', 'Batas Akhir Perhitungan & Verifikasi', 'Batas akhir pengajuan perhitungan P1 oleh Bendahara dan verifikasi oleh Verifikator.'],
        'JADWAL_PENCAIRAN_MULAI' => ['JADWAL_PENGESAHAN_MULAI', 'Tanggal Mulai Pengesahan & Terbit Amprah Bruto', 'UPT Remunerasi mulai mengesahkan P1 bruto yang telah diverifikasi dan menerbitkan amprah.'],
        'JADWAL_PENCAIRAN_SELESAI' => ['JADWAL_PENGESAHAN_SELESAI', 'Batas Akhir Pengesahan & Terbit Amprah Bruto', 'Batas akhir pengesahan P1 bruto dan penerbitan amprah oleh UPT Remunerasi.'],
    ];

    /**
     * Run the migrations.
     */
    public function up(): void
    {
        foreach (self::PERUBAHAN as $kodeLama => [$kodeBaru, $nama, $keterangan]) {
            DB::table('parameter_remunerasi')->where('kode', $kodeLama)->update([
                'kode' => $kodeBaru,
                'nama' => $nama,
                'keterangan' => $keterangan,
                'updated_at' => now(),
            ]);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        foreach (self::PERUBAHAN as $kodeLama => [$kodeBaru]) {
            DB::table('parameter_remunerasi')->where('kode', $kodeBaru)->update(['kode' => $kodeLama]);
        }
    }
};
