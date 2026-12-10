<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Kode "TD" kini berarti Tidak Datang (sesuai berkas mesin absensi). Klaim pengaduan pegawai
 * yang sebelumnya memakai "TD" sebagai Tugas Dinas / Dinas Luar dipindahkan ke kode baru "DL".
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('pengaduan')->where('status_diajukan', 'TD')->update(['status_diajukan' => 'DL']);
    }

    public function down(): void
    {
        DB::table('pengaduan')->where('status_diajukan', 'DL')->update(['status_diajukan' => 'TD']);
    }
};
