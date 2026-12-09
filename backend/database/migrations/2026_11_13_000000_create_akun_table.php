<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('akun', function (Blueprint $table) {
            $table->id();
            $table->string('NIP', 30)->nullable();
            $table->string('username')->unique();
            $table->string('password');
            $table->string('peran'); // enum stored as string
            $table->boolean('aktif')->default(true);
            $table->timestamps();

            // Foreign key akan ditambahkan setelah tabel pegawai dibuat
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('akun');
    }
};
