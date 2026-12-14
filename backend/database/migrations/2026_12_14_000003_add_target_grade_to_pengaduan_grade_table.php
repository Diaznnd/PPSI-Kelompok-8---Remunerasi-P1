<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pengaduan_grade', function (Blueprint $table) {
            $table->string('target_grade', 30)->nullable()->after('jenis_perubahan');
        });
    }

    public function down(): void
    {
        Schema::table('pengaduan_grade', function (Blueprint $table) {
            $table->dropColumn('target_grade');
        });
    }
};
