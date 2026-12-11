<?php

use App\Services\JabatanP1Service;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Riwayat jabatan pengelola (struktural/tugas tambahan) per pegawai. Seorang pegawai dapat merangkap
     * lebih dari satu jabatan pengelola; P1 memakai grade tertinggi yang berlaku pada periode.
     */
    public function up(): void
    {
        Schema::create('pegawai_jabatan_pengelola', function (Blueprint $table) {
            $table->id();
            $table->string('NIP', 30);
            $table->foreignId('jabatan_id')->constrained('jabatan');
            $table->foreignId('usulan_jabatan_id')->nullable()->constrained('usulan_jabatan')->nullOnDelete();
            $table->string('nomor_sk', 100)->nullable();
            $table->date('tmt_mulai')->nullable();
            $table->date('tmt_selesai')->nullable();
            $table->foreignId('usulan_berakhir_id')->nullable()->constrained('usulan_jabatan')->nullOnDelete();
            $table->timestamps();

            $table->foreign('NIP')->references('NIP')->on('pegawai')->cascadeOnDelete();
            $table->index(['NIP', 'tmt_selesai']);
        });

        Schema::table('usulan_jabatan', function (Blueprint $table) {
            $table->foreignId('pengelola_berakhir_id')->nullable()->after('jabatan_id')
                ->constrained('pegawai_jabatan_pengelola')->nullOnDelete();
            $table->string('nomor_pak', 100)->nullable()->after('nomor_sk');
            $table->foreignId('dokumen_pak_id')->nullable()->after('dokumen_spmt_id')
                ->constrained('dokumen_pendukung')->nullOnDelete();
            $table->string('dicocokkan_sumber', 20)->nullable()->after('catatan_kepegawaian');
        });

        // Pindahkan jabatan pengelola yang selama ini tersimpan di kolom master pegawai ke riwayat.
        JabatanP1Service::normalisasiDariMaster();
    }

    public function down(): void
    {
        Schema::table('usulan_jabatan', function (Blueprint $table) {
            $table->dropConstrainedForeignId('pengelola_berakhir_id');
            $table->dropConstrainedForeignId('dokumen_pak_id');
            $table->dropColumn(['nomor_pak', 'dicocokkan_sumber']);
        });
        Schema::dropIfExists('pegawai_jabatan_pengelola');
    }
};
