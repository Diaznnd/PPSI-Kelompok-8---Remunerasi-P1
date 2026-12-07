<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Menghapus kolom pajak dan netto dari sistem.
     * SIREMUN-P1 hanya mengelola perhitungan Bruto P1.
     * Perhitungan pajak dan pencairan Netto dilakukan di sistem SAKU.
     */
    public function up(): void
    {
        // Drop tabel tarif_pajak (tidak terpakai)
        Schema::dropIfExists('tarif_pajak');

        // Hapus kolom pajak & netto dari hasil_perhitungan
        Schema::table('hasil_perhitungan', function (Blueprint $table) {
            $table->dropColumn([
                'pajak_pph21',
                'pajak_ter',
                'pajak_tcr',
                'tab_pajak',
                'tbl_pajak',
                'p1_netto',
            ]);
        });

        // Hapus kolom pajak & netto dari amprah
        Schema::table('amprah', function (Blueprint $table) {
            $table->dropColumn([
                'total_pajak',
                'total_lkb_pajak',
                'total_netto',
            ]);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Restore tabel tarif_pajak
        Schema::create('tarif_pajak', function (Blueprint $table) {
            $table->id();
            $table->string('kategori_ter', 100);
            $table->bigInteger('bruto_min');
            $table->bigInteger('bruto_max');
            $table->string('tarif', 20);
            $table->decimal('tarif_decimal', 5, 2)->nullable();
            $table->date('berlaku_mulai')->default('2026-01-01');
            $table->date('berlaku_sampai')->nullable();
            $table->timestamps();
            $table->index(['kategori_ter', 'berlaku_mulai']);
        });

        // Restore kolom pajak & netto di hasil_perhitungan
        Schema::table('hasil_perhitungan', function (Blueprint $table) {
            $table->decimal('pajak_pph21', 20, 2)->nullable();
            $table->decimal('pajak_ter', 20, 2)->nullable();
            $table->decimal('pajak_tcr', 20, 2)->nullable();
            $table->json('tab_pajak')->nullable();
            $table->json('tbl_pajak')->nullable();
            $table->decimal('p1_netto', 20, 2)->nullable();
        });

        // Restore kolom pajak & netto di amprah
        Schema::table('amprah', function (Blueprint $table) {
            $table->decimal('total_pajak', 20, 2)->default(0);
            $table->decimal('total_lkb_pajak', 20, 2)->default(0);
            $table->decimal('total_netto', 20, 2)->default(0);
        });
    }
};
