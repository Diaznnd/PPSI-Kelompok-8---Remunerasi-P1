<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('notifikasi', 'peran_tujuan')) {
            Schema::table('notifikasi', function (Blueprint $table) {
                $table->string('peran_tujuan', 30)->nullable()->index()->after('akun_id');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('notifikasi', 'peran_tujuan')) {
            Schema::table('notifikasi', function (Blueprint $table) {
                $table->dropIndex(['peran_tujuan']);
                $table->dropColumn('peran_tujuan');
            });
        }
    }
};

