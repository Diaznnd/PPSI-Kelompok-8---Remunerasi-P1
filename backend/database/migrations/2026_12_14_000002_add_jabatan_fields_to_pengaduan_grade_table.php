<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pengaduan_grade', function (Blueprint $table) {
            $table->string('jenis_perubahan', 60)->nullable()->after('periode');
            $table->unsignedBigInteger('jabatan_usulan_id')->nullable()->after('grade_usulan_kode');
            $table->unsignedBigInteger('jabatan_baru_id')->nullable()->after('grade_baru_kode');
            $table->string('nomor_sk', 100)->nullable()->after('uraian');
            $table->date('tanggal_berlaku')->nullable()->after('nomor_sk');
            $table->string('nomor_pak', 100)->nullable()->after('tanggal_berlaku');
        });
    }

    public function down(): void
    {
        Schema::table('pengaduan_grade', function (Blueprint $table) {
            $table->dropColumn([
                'jenis_perubahan',
                'jabatan_usulan_id',
                'jabatan_baru_id',
                'nomor_sk',
                'tanggal_berlaku',
                'nomor_pak',
            ]);
        });
    }
};
