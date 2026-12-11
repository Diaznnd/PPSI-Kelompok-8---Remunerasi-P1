<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Riwayat perubahan status kepegawaian (mis. CPNS → PNS, CPT → PT) beserta TMT-nya, agar hak P1
     * per periode mengikuti batas tanggal Pasal 16 ayat (4).
     */
    public function up(): void
    {
        Schema::create('riwayat_status_kepegawaian', function (Blueprint $table) {
            $table->id();
            $table->string('NIP', 30);
            $table->string('status_lama', 30)->nullable();
            $table->string('status_baru', 30);
            $table->date('tmt');
            $table->foreignId('akun_id')->nullable()->constrained('akun')->nullOnDelete();
            $table->timestamps();

            $table->foreign('NIP')->references('NIP')->on('pegawai')->cascadeOnDelete();
            $table->index(['NIP', 'tmt']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('riwayat_status_kepegawaian');
    }
};
