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
        Schema::table('pengaduan', function (Blueprint $table) {
            $table->time('jam_masuk_diajukan')->nullable()->after('status_diajukan');
            $table->time('jam_pulang_diajukan')->nullable()->after('jam_masuk_diajukan');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('pengaduan', function (Blueprint $table) {
            $table->dropColumn(['jam_masuk_diajukan', 'jam_pulang_diajukan']);
        });
    }
};
