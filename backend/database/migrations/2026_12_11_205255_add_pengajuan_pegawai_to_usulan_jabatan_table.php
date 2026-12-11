<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Pengajuan kenaikan grade oleh pegawai: pegawai → Kepegawaian Unit (diteruskan/ditolak) → PJ Unit.
     */
    public function up(): void
    {
        Schema::table('usulan_jabatan', function (Blueprint $table) {
            $table->string('sumber', 20)->default('kepegawaian')->after('jenis_perubahan'); // kepegawaian | pegawai
            $table->string('nomor_sk', 100)->nullable()->after('sumber');
            $table->foreignId('diteruskan_kepegawaian_id')->nullable()->after('nomor_sk')->constrained('akun')->nullOnDelete();
            $table->timestamp('diteruskan_kepegawaian_at')->nullable()->after('diteruskan_kepegawaian_id');
            $table->foreignId('ditolak_kepegawaian_id')->nullable()->after('diteruskan_kepegawaian_at')->constrained('akun')->nullOnDelete();
            $table->timestamp('ditolak_kepegawaian_at')->nullable()->after('ditolak_kepegawaian_id');
            $table->text('catatan_kepegawaian')->nullable()->after('ditolak_kepegawaian_at');
            $table->index(['sumber', 'status']);
        });
    }

    public function down(): void
    {
        Schema::table('usulan_jabatan', function (Blueprint $table) {
            $table->dropIndex(['sumber', 'status']);
            $table->dropConstrainedForeignId('diteruskan_kepegawaian_id');
            $table->dropConstrainedForeignId('ditolak_kepegawaian_id');
            $table->dropColumn(['sumber', 'nomor_sk', 'diteruskan_kepegawaian_at', 'ditolak_kepegawaian_at', 'catatan_kepegawaian']);
        });
    }
};
