<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('parameter_remunerasi', function (Blueprint $table) {
            if (!Schema::hasColumn('parameter_remunerasi', 'nama')) {
                $table->string('nama', 150)->nullable()->after('kode');
            }
            if (!Schema::hasColumn('parameter_remunerasi', 'satuan')) {
                $table->string('satuan', 50)->nullable()->after('nilai');
            }
            if (!Schema::hasColumn('parameter_remunerasi', 'keterangan')) {
                $table->text('keterangan')->nullable()->after('satuan');
            }
            if (!Schema::hasColumn('parameter_remunerasi', 'dasar_hukum')) {
                $table->string('dasar_hukum', 150)->nullable()->after('berlaku_sampai');
            }
        });
    }

    public function down(): void
    {
        Schema::table('parameter_remunerasi', function (Blueprint $table) {
            foreach (['nama', 'satuan', 'keterangan', 'dasar_hukum'] as $col) {
                if (Schema::hasColumn('parameter_remunerasi', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
