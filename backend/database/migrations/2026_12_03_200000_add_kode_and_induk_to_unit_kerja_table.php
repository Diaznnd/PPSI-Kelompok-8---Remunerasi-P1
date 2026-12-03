<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('unit_kerja', function (Blueprint $table) {
            if (!Schema::hasColumn('unit_kerja', 'kode')) {
                $table->string('kode', 30)->nullable()->after('id');
            }
            if (!Schema::hasColumn('unit_kerja', 'induk')) {
                $table->string('induk', 100)->nullable()->after('jenis');
            }
            if (!Schema::hasColumn('unit_kerja', 'keterangan')) {
                $table->text('keterangan')->nullable()->after('induk');
            }
        });
    }

    public function down(): void
    {
        Schema::table('unit_kerja', function (Blueprint $table) {
            if (Schema::hasColumn('unit_kerja', 'induk')) {
                $table->dropColumn('induk');
            }
            if (Schema::hasColumn('unit_kerja', 'kode')) {
                $table->dropColumn('kode');
            }
            if (Schema::hasColumn('unit_kerja', 'keterangan')) {
                $table->dropColumn('keterangan');
            }
        });
    }
};
