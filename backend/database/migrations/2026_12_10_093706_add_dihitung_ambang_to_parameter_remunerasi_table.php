<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Kode parameter ketidakhadiran yang dihitung ke ambang 50% (Sakit, Bersalin, Alasan Penting, Alfa, Besar).
     *
     * @var list<string>
     */
    private const DIHITUNG_AMBANG = [
        'POTONGAN_CUTI_SAKIT',
        'POTONGAN_CUTI_BERSALIN_1_2',
        'POTONGAN_CUTI_BERSALIN_3',
        'POTONGAN_CUTI_BERSALIN_4_PLUS',
        'POTONGAN_CUTI_ALASAN_PENTING',
        'POTONGAN_ALFA',
        'POTONGAN_CUTI_BESAR',
    ];

    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('parameter_remunerasi', function (Blueprint $table) {
            $table->boolean('dihitung_ambang')->default(false)->after('satuan');
        });

        DB::table('parameter_remunerasi')
            ->whereIn('kode', self::DIHITUNG_AMBANG)
            ->update(['dihitung_ambang' => true]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('parameter_remunerasi', function (Blueprint $table) {
            $table->dropColumn('dihitung_ambang');
        });
    }
};
