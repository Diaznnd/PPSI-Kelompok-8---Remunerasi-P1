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
        Schema::table('hukuman_disiplin', function (Blueprint $table) {
            // Hukdis berat penurunan/pembebasan jabatan: jabatan yang dipakai untuk P1 selama masa hukuman
            $table->foreignId('jabatan_asal_id')->nullable()->after('jenis')->constrained('jabatan')->nullOnDelete();
            $table->foreignId('jabatan_tujuan_id')->nullable()->after('jabatan_asal_id')->constrained('jabatan')->nullOnDelete();
            // Pengingat peninjauan jabatan setelah masa hukuman berakhir
            $table->timestamp('pemulihan_diingatkan_at')->nullable()->after('alasan_pembatalan');
            $table->timestamp('pemulihan_ditinjau_at')->nullable()->after('pemulihan_diingatkan_at');
            $table->string('pemulihan_ditinjau_oleh_nip', 30)->nullable()->after('pemulihan_ditinjau_at');
            $table->text('catatan_pemulihan')->nullable()->after('pemulihan_ditinjau_oleh_nip');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('hukuman_disiplin', function (Blueprint $table) {
            $table->dropConstrainedForeignId('jabatan_asal_id');
            $table->dropConstrainedForeignId('jabatan_tujuan_id');
            $table->dropColumn(['pemulihan_diingatkan_at', 'pemulihan_ditinjau_at', 'pemulihan_ditinjau_oleh_nip', 'catatan_pemulihan']);
        });
    }
};
