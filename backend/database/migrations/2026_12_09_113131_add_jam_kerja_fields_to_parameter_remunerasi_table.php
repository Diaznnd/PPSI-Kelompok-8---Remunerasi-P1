<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('parameter_remunerasi', function (Blueprint $table) {
            $table->time('jam_kerja_masuk')->default('07:30:00')->after('berlaku_sampai');
            $table->time('jam_kerja_pulang')->default('16:00:00')->after('jam_kerja_masuk');
            $table->integer('toleransi_terlambat_menit')->default(15)->after('jam_kerja_pulang');
            $table->integer('toleransi_pulang_cepat_menit')->default(15)->after('toleransi_terlambat_menit');
        });
    }

    public function down(): void
    {
        Schema::table('parameter_remunerasi', function (Blueprint $table) {
            $table->dropColumn([
                'jam_kerja_masuk',
                'jam_kerja_pulang',
                'toleransi_terlambat_menit',
                'toleransi_pulang_cepat_menit',
            ]);
        });
    }
};
