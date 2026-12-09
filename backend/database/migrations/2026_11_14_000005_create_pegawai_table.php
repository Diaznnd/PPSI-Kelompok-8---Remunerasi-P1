<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pegawai', function (Blueprint $table) {
            $table->string('NIP', 30)->primary();
            $table->foreignId('unit_id')->nullable()->constrained('unit_kerja')->nullOnDelete();
            $table->foreignId('jabatan_id')->nullable()->constrained('jabatan')->cascadeOnDelete();
            $table->foreignId('jabatan_fungsional_id')->nullable()->constrained('jabatan')->nullOnDelete();
            $table->foreignId('jabatan_struktural_id')->nullable()->constrained('jabatan')->nullOnDelete();
            $table->foreignId('grade_id')->nullable()->constrained('grade')->cascadeOnDelete();
            $table->string('nama');
            $table->string('email')->nullable();
            $table->string('jenis')->nullable(); // Dosen / Tenaga Kependidikan
            $table->string('status_kepegawaian')->nullable(); // PNS, Pegawai Tetap, CPNS, CPT-PTNBH
            $table->string('status_tugas_belajar', 30)->default('aktif'); // aktif / tugas_belajar (dikelola Kepegawaian)
            $table->string('sk_tugas_belajar')->nullable();
            $table->date('tgl_mulai_tubel')->nullable();
            $table->date('tgl_selesai_tubel')->nullable();
            $table->string('pangkat_golongan')->nullable();
            $table->date('tmt')->nullable();
            $table->string('npwp', 50)->nullable();
            $table->string('nowo')->nullable(); // Nomor Wajib Online
            $table->string('status_skp')->nullable();
            $table->string('no_rekening')->nullable();
            $table->boolean('aktif')->default(true);
            $table->string('alasan_nonaktif')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pegawai');
    }
};
