<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('usulan_jabatan', function (Blueprint $table) {
            // Kolom untuk approval PJ Unit
            $table->foreignId('approved_by_pj_id')->nullable()->after('status')->constrained('akun')->nullOnDelete();
            $table->timestamp('approved_by_pj_at')->nullable()->after('approved_by_pj_id');
            $table->text('catatan_pj')->nullable()->after('approved_by_pj_at');

            // Kolom untuk rejection PJ Unit
            $table->foreignId('rejected_by_pj_id')->nullable()->after('catatan_pj')->constrained('akun')->nullOnDelete();
            $table->timestamp('rejected_by_pj_at')->nullable()->after('rejected_by_pj_id');

            // Kolom untuk penetapan otomatis
            $table->timestamp('ditetapkan_at')->nullable()->after('diajukan_at');

            // Index untuk performa
            $table->index(['status', 'unit_id']);
            $table->index('approved_by_pj_at');
        });
    }

    public function down(): void
    {
        Schema::table('usulan_jabatan', function (Blueprint $table) {
            $table->dropForeign(['approved_by_pj_id']);
            $table->dropForeign(['rejected_by_pj_id']);
            $table->dropIndex(['status', 'unit_id']);
            $table->dropIndex(['approved_by_pj_at']);
            $table->dropColumn([
                'approved_by_pj_id',
                'approved_by_pj_at',
                'catatan_pj',
                'rejected_by_pj_id',
                'rejected_by_pj_at',
                'ditetapkan_at',
            ]);
        });
    }
};
