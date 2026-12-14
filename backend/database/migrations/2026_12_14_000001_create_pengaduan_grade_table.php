<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pengaduan_grade', function (Blueprint $table) {
            $table->id();
            $table->string('nomor_pengaduan', 50)->unique();
            $table->string('NIP', 30)->index();
            $table->unsignedBigInteger('unit_id')->index();
            $table->unsignedBigInteger('hasil_perhitungan_id')->nullable()->index();
            $table->string('periode', 20)->index();

            $table->unsignedBigInteger('grade_lama_id')->nullable();
            $table->string('grade_lama_kode', 30)->nullable();
            $table->decimal('nilai_jabatan_lama', 15, 2)->default(0);
            $table->string('jabatan_lama_nama')->nullable();
            $table->decimal('p1_gross_lama', 15, 2)->default(0);
            $table->decimal('potongan_lama', 15, 2)->default(0);
            $table->decimal('p1_bruto_lama', 15, 2)->default(0);

            $table->unsignedBigInteger('grade_usulan_id')->nullable();
            $table->string('grade_usulan_kode', 30)->nullable();
            $table->text('uraian');
            $table->string('lampiran_path')->nullable();
            $table->string('lampiran_nama')->nullable();

            $table->string('status', 40)->default('diajukan')->index();

            $table->unsignedBigInteger('grade_baru_id')->nullable();
            $table->string('grade_baru_kode', 30)->nullable();
            $table->decimal('nilai_jabatan_baru', 15, 2)->nullable();
            $table->string('jabatan_baru_nama')->nullable();
            $table->text('catatan_kepegawaian')->nullable();
            $table->unsignedBigInteger('diverifikasi_kepegawaian_oleh')->nullable();
            $table->timestamp('diverifikasi_kepegawaian_at')->nullable();

            $table->decimal('p1_gross_baru', 15, 2)->nullable();
            $table->decimal('potongan_baru', 15, 2)->nullable();
            $table->decimal('p1_bruto_baru', 15, 2)->nullable();
            $table->decimal('selisih_p1', 15, 2)->nullable();
            $table->string('jenis_selisih', 20)->nullable();
            $table->json('rincian_perhitungan_baru')->nullable();
            $table->text('catatan_bendahara')->nullable();
            $table->unsignedBigInteger('dihitung_bendahara_oleh')->nullable();
            $table->timestamp('dihitung_bendahara_at')->nullable();

            $table->text('catatan_verifikator')->nullable();
            $table->unsignedBigInteger('diverifikasi_verifikator_oleh')->nullable();
            $table->timestamp('diverifikasi_verifikator_at')->nullable();
            $table->string('nomor_slip_perbaikan', 60)->nullable();
            $table->timestamp('slip_perbaikan_terbit_at')->nullable();

            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pengaduan_grade');
    }
};
