<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Pengaduan absensi terstruktur: tanggal yang dikeluhkan, status tercatat,
     * status yang diajukan pegawai, dan penanda koreksi sudah diterapkan Kepegawaian.
     */
    public function up(): void
    {
        Schema::table('pengaduan', function (Blueprint $table) {
            $table->date('tanggal_absensi')->nullable()->after('periode');
            $table->string('status_tercatat', 100)->nullable()->after('tanggal_absensi');
            $table->string('status_diajukan', 10)->nullable()->after('status_tercatat');
            $table->boolean('koreksi_diterapkan')->default(false)->after('status_diajukan');
        });
    }

    public function down(): void
    {
        Schema::table('pengaduan', function (Blueprint $table) {
            $table->dropColumn(['tanggal_absensi', 'status_tercatat', 'status_diajukan', 'koreksi_diterapkan']);
        });
    }
};
