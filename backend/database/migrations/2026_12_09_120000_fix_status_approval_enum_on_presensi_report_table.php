<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("ALTER TABLE presensi_report MODIFY COLUMN status_approval ENUM('draft', 'menunggu_approval', 'diajukan', 'disetujui', 'ditolak', 'dikembalikan') NOT NULL DEFAULT 'draft'");
    }

    public function down(): void
    {
        DB::statement("ALTER TABLE presensi_report MODIFY COLUMN status_approval ENUM('draft', 'menunggu_approval', 'disetujui', 'ditolak') NOT NULL DEFAULT 'draft'");
    }
};
