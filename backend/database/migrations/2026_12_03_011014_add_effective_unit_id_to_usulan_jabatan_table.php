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
        Schema::table('usulan_jabatan', function (Blueprint $table) {
            // Kolom ini menyimpan unit_id yang efektif untuk perhitungan P1
            // Jika ada mutasi (unit_baru_id tidak null), maka effective_unit_id = unit_baru_id
            // Jika tidak ada mutasi, maka effective_unit_id = unit_id pegawai
            $table->foreignId('effective_unit_id')
                ->nullable()
                ->after('unit_baru_id')
                ->constrained('unit_kerja')
                ->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('usulan_jabatan', function (Blueprint $table) {
            $table->dropForeign(['effective_unit_id']);
            $table->dropColumn('effective_unit_id');
        });
    }
};
