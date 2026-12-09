<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pengaduan', function (Blueprint $table) {
            if (Schema::hasColumn('pengaduan', 'hasil_id')) {
                $table->dropForeign(['hasil_id']);
                $table->dropColumn('hasil_id');
            }

            if (! Schema::hasColumn('pengaduan', 'presensi_report_id')) {
                $table->foreignId('presensi_report_id')
                    ->nullable()
                    ->after('unit_id')
                    ->constrained('presensi_report')
                    ->nullOnDelete();
            }

            $table->string('kategori')->default('Kesalahan data presensi/absensi')->change();
            $table->string('status')->default('Diajukan')->change();
        });

        // Bersihkan data lama yang masih berkategori selain absensi atau status legacy
        DB::table('pengaduan')
            ->whereNull('kategori')
            ->orWhere('kategori', '!=', 'Kesalahan data presensi/absensi')
            ->update(['kategori' => 'Kesalahan data presensi/absensi']);
    }

    public function down(): void
    {
        Schema::table('pengaduan', function (Blueprint $table) {
            if (Schema::hasColumn('pengaduan', 'presensi_report_id')) {
                $table->dropForeign(['presensi_report_id']);
                $table->dropColumn('presensi_report_id');
            }

            if (! Schema::hasColumn('pengaduan', 'hasil_id')) {
                $table->foreignId('hasil_id')
                    ->nullable()
                    ->after('unit_id')
                    ->constrained('hasil_perhitungan')
                    ->nullOnDelete();
            }
        });
    }
};
