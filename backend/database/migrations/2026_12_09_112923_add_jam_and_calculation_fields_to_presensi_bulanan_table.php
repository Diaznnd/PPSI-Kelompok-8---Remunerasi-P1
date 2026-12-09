<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('presensi_bulanan', function (Blueprint $table) {
            // Tambah kolom jam masuk dan pulang untuk hitung keterlambatan
            $table->time('jam_masuk')->nullable()->after('NIP');
            $table->time('jam_pulang')->nullable()->after('jam_masuk');

            // Tambah kolom hasil perhitungan keterlambatan dan pulang cepat (dalam menit)
            $table->integer('menit_terlambat')->default(0)->after('jam_pulang');
            $table->integer('menit_pulang_cepat')->default(0)->after('menit_terlambat');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('presensi_bulanan', function (Blueprint $table) {
            $table->dropColumn([
                'jam_masuk',
                'jam_pulang',
                'menit_terlambat',
                'menit_pulang_cepat',
            ]);
        });
    }
};
