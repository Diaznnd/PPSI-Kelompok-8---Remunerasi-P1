<?php

require __DIR__ . '/vendor/autoload.php';
$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\PengajuanP1;
use App\Models\HasilPerhitungan;
use App\Models\UsulanJabatan;

echo "Total Pengajuan P1: " . PengajuanP1::count() . "\n";
echo "Total Hasil Perhitungan: " . HasilPerhitungan::count() . "\n";
echo "Total Usulan Jabatan: " . UsulanJabatan::count() . "\n\n";

echo "5 Pengajuan P1 Terakhir:\n";
PengajuanP1::latest()->take(5)->get()->each(function ($p) {
    echo "  ID: {$p->id}, Nomor: {$p->nomor_pengajuan}, Status: {$p->status}, Periode: {$p->periode}, Unit: {$p->unitKerja?->nama}\n";
});
