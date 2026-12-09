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
        Schema::table('presensi_report', function (Blueprint $table) {
            // Tambah jenis_pegawai untuk membedakan dosen/tendik
            $table->enum('jenis_pegawai', ['dosen', 'tendik'])->after('unit_id');

            // Kolom untuk approval flow baru: diajukan, disetujui, dikembalikan, dibatalkan
            $table->string('diajukan_by_nip', 30)->nullable()->after('status_approval');
            $table->foreign('diajukan_by_nip')->references('NIP')->on('pegawai')->nullOnDelete();
            $table->timestamp('diajukan_at')->nullable()->after('diajukan_by_nip');

            $table->string('dikembalikan_by_nip', 30)->nullable()->after('alasan_penolakan');
            $table->foreign('dikembalikan_by_nip')->references('NIP')->on('pegawai')->nullOnDelete();
            $table->timestamp('dikembalikan_at')->nullable()->after('dikembalikan_by_nip');
            $table->text('catatan_dikembalikan')->nullable()->after('dikembalikan_at');

            $table->string('dibatalkan_by_nip', 30)->nullable()->after('catatan_dikembalikan');
            $table->foreign('dibatalkan_by_nip')->references('NIP')->on('pegawai')->nullOnDelete();
            $table->timestamp('dibatalkan_at')->nullable()->after('dibatalkan_by_nip');
        });

        // Update enum status_approval untuk flow baru: draft, diajukan, disetujui, dikembalikan
        // Catatan: Enum tidak bisa diubah langsung di MySQL, perlu recreate
        DB::statement("ALTER TABLE presensi_report MODIFY COLUMN status_approval ENUM('draft', 'diajukan', 'disetujui', 'dikembalikan') DEFAULT 'draft'");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('presensi_report', function (Blueprint $table) {
            // Drop foreign keys dulu sebelum drop columns
            $table->dropForeign(['diajukan_by_nip']);
            $table->dropForeign(['dikembalikan_by_nip']);
            $table->dropForeign(['dibatalkan_by_nip']);

            // Drop columns
            $table->dropColumn([
                'jenis_pegawai',
                'diajukan_by_nip',
                'diajukan_at',
                'dikembalikan_by_nip',
                'dikembalikan_at',
                'catatan_dikembalikan',
                'dibatalkan_by_nip',
                'dibatalkan_at',
            ]);
        });

        // Revert enum ke status lama
        DB::statement("ALTER TABLE presensi_report MODIFY COLUMN status_approval ENUM('draft', 'menunggu_approval', 'disetujui', 'ditolak') DEFAULT 'draft'");
    }
};
