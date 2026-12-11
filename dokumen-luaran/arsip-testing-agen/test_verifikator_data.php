<?php

/**
 * Script testing untuk memverifikasi data Verifikator
 * Jalankan dengan: php test_verifikator_data.php
 */

require __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\PengajuanP1;
use App\Models\UsulanJabatan;
use App\Models\HasilPerhitungan;
use App\Models\RoleUnit;

echo "\n=== TEST DATA VERIFIKATOR ===\n\n";

// 1. Cek Pengajuan P1 yang menunggu verifikasi
echo "1. PENGAJUAN P1 MENUNGGU VERIFIKASI:\n";
$pengajuanMenunggu = PengajuanP1::where('status', 'diajukan')->get();
echo "   Total: {$pengajuanMenunggu->count()} pengajuan\n";
foreach ($pengajuanMenunggu as $p) {
    echo "   - ID: {$p->id}, Nomor: {$p->nomor_pengajuan}, Unit: {$p->unitKerja?->nama}, Status: {$p->status}\n";
}

// 2. Cek Usulan Jabatan yang menunggu verifikasi
echo "\n2. USULAN JABATAN MENUNGGU VERIFIKASI:\n";
$usulanMenunggu = UsulanJabatan::where('status', 'diajukan')->get();
echo "   Total: {$usulanMenunggu->count()} usulan\n";
foreach ($usulanMenunggu as $u) {
    echo "   - ID: {$u->id}, NIP: {$u->NIP}, Pegawai: {$u->pegawai?->nama}, Status: {$u->status}\n";
}

// 3. Cek Pengajuan yang dikembalikan
echo "\n3. PENGAJUAN DIKEMBALIKAN:\n";
$dikembalikan = PengajuanP1::where('status', 'dikembalikan')->count();
echo "   Total: {$dikembalikan} pengajuan dikembalikan\n";

// 4. Cek Pengajuan yang disetujui/diverifikasi
echo "\n4. PENGAJUAN DIVERIFIKASI:\n";
$diverifikasi = PengajuanP1::whereIn('status', ['diverifikasi', 'disetujui', 'selesai'])->get();
echo "   Total: {$diverifikasi->count()} pengajuan\n";
foreach ($diverifikasi as $p) {
    echo "   - ID: {$p->id}, Nomor: {$p->nomor_pengajuan}, Status: {$p->status}\n";
}

// 5. Test detail pengajuan pertama (jika ada)
if ($pengajuanMenunggu->isNotEmpty()) {
    echo "\n5. DETAIL PENGAJUAN PERTAMA:\n";
    $p = $pengajuanMenunggu->first();
    echo "   ID: {$p->id}\n";
    echo "   Nomor: {$p->nomor_pengajuan}\n";
    echo "   Unit: {$p->unitKerja?->nama}\n";
    echo "   Periode: {$p->periode}\n";
    echo "   Status: {$p->status}\n";
    echo "   Total Pegawai: {$p->total_pegawai}\n";
    echo "   Total Remunerasi: Rp " . number_format($p->total_remunerasi, 0, ',', '.') . "\n";
    
    // Cek hasil perhitungan
    $hasilList = HasilPerhitungan::where('pengajuan_id', $p->id)->get();
    echo "   Hasil Perhitungan: {$hasilList->count()} baris\n";
    
    if ($hasilList->isEmpty()) {
        echo "   PERINGATAN: Tidak ada hasil perhitungan untuk pengajuan ini!\n";
    } else {
        echo "   Sample 3 pegawai pertama:\n";
        foreach ($hasilList->take(3) as $h) {
            echo "     - NIP: {$h->NIP}, Nama: {$h->pegawai?->nama}, Gross: Rp " . number_format($h->p1_gross, 0, ',', '.') . "\n";
        }
    }
}

// 6. Cek apakah ada verifikator dalam sistem
echo "\n6. VERIFIKATOR DALAM SISTEM:\n";
$verifikator = RoleUnit::where('peran', 'verifikator')->where('aktif', true)->get();
echo "   Total: {$verifikator->count()} verifikator aktif\n";
foreach ($verifikator as $v) {
    echo "   - Role ID: {$v->role_id}, Unit: " . ($v->unitKerja?->nama ?? 'Semua Unit') . "\n";
}

echo "\n=== TEST SELESAI ===\n\n";
