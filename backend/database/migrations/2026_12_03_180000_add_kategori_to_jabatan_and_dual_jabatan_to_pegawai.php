<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('jabatan', function (Blueprint $table) {
            if (!Schema::hasColumn('jabatan', 'kategori')) {
                $table->string('kategori', 50)
                    ->default('tendik_fungsional_pelaksana')
                    ->after('nama_jabatan');
            }
        });

        Schema::table('pegawai', function (Blueprint $table) {
            if (!Schema::hasColumn('pegawai', 'jabatan_fungsional_id')) {
                $table->foreignId('jabatan_fungsional_id')
                    ->nullable()
                    ->after('jabatan_id')
                    ->constrained('jabatan')
                    ->nullOnDelete();
            }
            if (!Schema::hasColumn('pegawai', 'jabatan_struktural_id')) {
                $table->foreignId('jabatan_struktural_id')
                    ->nullable()
                    ->after('jabatan_fungsional_id')
                    ->constrained('jabatan')
                    ->nullOnDelete();
            }
        });
    }

    public function down(): void
    {
        Schema::table('pegawai', function (Blueprint $table) {
            if (Schema::hasColumn('pegawai', 'jabatan_struktural_id')) {
                $table->dropConstrainedForeignId('jabatan_struktural_id');
            }
            if (Schema::hasColumn('pegawai', 'jabatan_fungsional_id')) {
                $table->dropConstrainedForeignId('jabatan_fungsional_id');
            }
        });

        Schema::table('jabatan', function (Blueprint $table) {
            if (Schema::hasColumn('jabatan', 'kategori')) {
                $table->dropColumn('kategori');
            }
        });
    }
};
