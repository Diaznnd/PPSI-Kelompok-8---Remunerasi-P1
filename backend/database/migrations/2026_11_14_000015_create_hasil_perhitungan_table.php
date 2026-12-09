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
        Schema::create('hasil_perhitungan', function (Blueprint $table) {
            $table->id();
            $table->string('NIP', 18);
            $table->foreign('NIP')->references('NIP')->on('pegawai')->onDelete('cascade');

            $table->string('periode', 7); // YYYY-MM
            $table->unique(['NIP', 'periode']); // Satu pegawai hanya punya satu hasil per periode

            $table->unsignedBigInteger('pengajuan_id')->nullable();
            $table->foreign('pengajuan_id')->references('id')->on('pengajuan_p1')->onDelete('set null');

            $table->unsignedBigInteger('usulan_jabatan_id')->nullable();
            $table->foreign('usulan_jabatan_id')->references('id')->on('usulan_jabatan')->onDelete('set null');

            $table->unsignedBigInteger('presensi_bulanan_id')->nullable();
            $table->foreign('presensi_bulanan_id')->references('id')->on('presensi_bulanan')->onDelete('set null');

            $table->unsignedBigInteger('hukuman_id')->nullable();
            $table->foreign('hukuman_id')->references('id')->on('hukuman_disiplin')->onDelete('set null');

            $table->string('kelompok_amprah', 50)->nullable(); // Dosen / Tenaga Kependidikan

            // Komponen Perhitungan P1
            $table->decimal('nilai_jabatan', 20, 2)->nullable();
            $table->decimal('pir', 10, 4)->nullable();
            $table->decimal('persen_p1', 10, 2)->nullable();
            $table->decimal('p1_gross', 20, 2)->nullable();
            $table->decimal('persen_status', 10, 2)->nullable();
            $table->decimal('p1_pertimbang', 20, 2)->nullable();
            $table->decimal('pengurangan_rp', 20, 2)->nullable();
            $table->decimal('pengurangan_tp', 20, 2)->nullable();
            $table->string('pengali_status', 100)->nullable();
            $table->string('penjeki_status', 100)->nullable(); // Alias
            $table->decimal('persen_potongan_hadir', 10, 2)->nullable();
            $table->decimal('no_persen_potongan_hadir', 10, 2)->nullable(); // Alias
            $table->decimal('persen_hukdis', 10, 2)->nullable();
            $table->decimal('total_persen_potongan', 10, 2)->nullable();
            $table->decimal('total_persen_golongan', 10, 2)->nullable();
            $table->json('rincian_potongan')->nullable();
            $table->text('alasan_nol')->nullable();

            // P1 Bruto (setelah potongan kehadiran & hukdis)
            $table->decimal('p1_setelah_potongan', 20, 2)->nullable();
            $table->decimal('p1_setelah_golongan', 20, 2)->nullable(); // Alias

            // Verifikasi & Penerbitan
            $table->text('catatan_verifikator')->nullable();
            $table->timestamp('amprah_terbit_at')->nullable();
            $table->string('slip_file_path')->nullable();
            $table->timestamp('slip_terbit_at')->nullable();
            $table->boolean('slip_gagal')->default(false);
            $table->text('slip_catatan_gagal')->nullable();

            $table->decimal('nilai_presensi', 20, 2)->nullable();
            $table->decimal('total_penghasilan', 20, 2)->nullable();
            $table->decimal('potongan_total', 20, 2)->nullable();

            $table->timestamps();

            // Indexes untuk performa query
            $table->index('periode');
            $table->index('pengajuan_id');
            $table->index(['amprah_terbit_at', 'slip_terbit_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('hasil_perhitungan');
    }
};
