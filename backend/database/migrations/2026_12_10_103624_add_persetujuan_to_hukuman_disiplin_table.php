<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('hukuman_disiplin', function (Blueprint $table) {
            // Alur: menunggu_persetujuan → disetujui / ditolak (PJ Unit); disetujui/menunggu → dibatalkan (Kepegawaian)
            $table->string('status', 30)->default('menunggu_persetujuan')->after('uraian')->index();
            $table->string('sk_path')->nullable()->after('nomor_sk');
            $table->string('sk_nama')->nullable()->after('sk_path');
            $table->string('diputuskan_oleh_nip', 30)->nullable()->after('status');
            $table->timestamp('diputuskan_at')->nullable()->after('diputuskan_oleh_nip');
            $table->text('catatan_keputusan')->nullable()->after('diputuskan_at');
            $table->string('dibatalkan_oleh_nip', 30)->nullable()->after('catatan_keputusan');
            $table->timestamp('dibatalkan_at')->nullable()->after('dibatalkan_oleh_nip');
            $table->text('alasan_pembatalan')->nullable()->after('dibatalkan_at');
        });

        // Catatan lama dicatat sebelum ada alur persetujuan: anggap sudah disetujui agar potongannya tetap berlaku
        DB::table('hukuman_disiplin')->update(['status' => 'disetujui']);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('hukuman_disiplin', function (Blueprint $table) {
            $table->dropColumn([
                'status', 'sk_path', 'sk_nama', 'diputuskan_oleh_nip', 'diputuskan_at',
                'catatan_keputusan', 'dibatalkan_oleh_nip', 'dibatalkan_at', 'alasan_pembatalan',
            ]);
        });
    }
};
