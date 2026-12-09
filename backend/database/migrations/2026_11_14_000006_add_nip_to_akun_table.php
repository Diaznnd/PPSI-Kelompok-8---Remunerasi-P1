<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Tambahkan foreign key NIP → pegawai.NIP setelah tabel pegawai dibuat
     */
    public function up(): void
    {
        Schema::table('akun', function (Blueprint $table) {
            $table->foreign('NIP')->references('NIP')->on('pegawai')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('akun', function (Blueprint $table) {
            $table->dropForeign(['NIP']);
        });
    }
};
