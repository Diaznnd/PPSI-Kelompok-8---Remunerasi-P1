<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('presensi_bulanan', function (Blueprint $table) {
            if (! Schema::hasColumn('presensi_bulanan', 'daily_cells')) {
                $table->json('daily_cells')->nullable()->after('alasan_koreksi');
            }
        });
    }

    public function down(): void
    {
        Schema::table('presensi_bulanan', function (Blueprint $table) {
            if (Schema::hasColumn('presensi_bulanan', 'daily_cells')) {
                $table->dropColumn('daily_cells');
            }
        });
    }
};
