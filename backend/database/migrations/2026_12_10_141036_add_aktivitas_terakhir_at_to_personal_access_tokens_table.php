<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Waktu aktivitas pengguna terakhir per sesi (token), untuk batas sesi tanpa aktivitas.
     * Berbeda dengan last_used_at milik Sanctum yang ikut diperbarui oleh request latar (polling).
     */
    public function up(): void
    {
        Schema::table('personal_access_tokens', function (Blueprint $table) {
            $table->timestamp('aktivitas_terakhir_at')->nullable()->after('last_used_at');
        });
    }

    public function down(): void
    {
        Schema::table('personal_access_tokens', function (Blueprint $table) {
            $table->dropColumn('aktivitas_terakhir_at');
        });
    }
};
