<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Jam lembur (menit) per bulan: hari kerja normal dan hari libur, mengikuti rekap MyUnand.
     */
    public function up(): void
    {
        Schema::table('presensi_bulanan', function (Blueprint $table) {
            $table->unsignedInteger('menit_lembur_normal')->default(0)->after('menit_pulang_cepat');
            $table->unsignedInteger('menit_lembur_libur')->default(0)->after('menit_lembur_normal');
        });
    }

    public function down(): void
    {
        Schema::table('presensi_bulanan', function (Blueprint $table) {
            $table->dropColumn(['menit_lembur_normal', 'menit_lembur_libur']);
        });
    }
};
