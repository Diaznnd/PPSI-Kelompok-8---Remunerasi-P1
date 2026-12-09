<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pengaduan', function (Blueprint $table) {
            if (Schema::hasColumn('pengaduan', 'tingkat')) {
                $table->dropColumn('tingkat');
            }

            if (! Schema::hasColumn('pengaduan', 'lampiran_nama')) {
                $table->string('lampiran_nama')->nullable()->after('lampiran_path');
            }
        });

        // Normalisasi status ke 2 status baku: Diajukan & Selesai
        DB::table('pengaduan')
            ->whereNotIn('status', ['Diajukan', 'Selesai'])
            ->update(['status' => 'Diajukan']);
    }

    public function down(): void
    {
        Schema::table('pengaduan', function (Blueprint $table) {
            if (! Schema::hasColumn('pengaduan', 'tingkat')) {
                $table->string('tingkat')->nullable()->after('lampiran_path');
            }

            if (Schema::hasColumn('pengaduan', 'lampiran_nama')) {
                $table->dropColumn('lampiran_nama');
            }
        });
    }
};
