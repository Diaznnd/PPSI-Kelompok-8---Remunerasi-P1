<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('pengaduan')->where('status_diajukan', 'TD')->update(['status_diajukan' => 'DL']);
    }

    public function down(): void
    {
        DB::table('pengaduan')->where('status_diajukan', 'DL')->update(['status_diajukan' => 'TD']);
    }
};
