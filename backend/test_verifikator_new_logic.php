<?php

require __DIR__ . '/vendor/autoload.php';
$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\PengajuanP1;
use App\Models\RiwayatStatus;

echo "\n=== TEST LOGIC BARU VERIFIKATOR ===\n\n";

// Test logic baru: pengajuan yang belum pernah diverifikasi
echo "1. PENGAJUAN YANG BELUM PERNAH DIVERIFIKASI:\n";

$pengajuanBelumVerifikasi = PengajuanP1::whereDoesntHave('riwayatStatus', function ($q) {
    $q->where('ke_status', 'diverifikasi');
})->get();

echo "   Total: {$pengajuanBelumVerifikasi->count()} pengajuan\n";

foreach ($pengajuanBelumVerifikasi as $p) {
    $riwayatCount = $p->riwayatStatus()->count();
    echo "   - ID: {$p->id}\n";
    echo "     Nomor: {$p->nomor_pengajuan}\n";
    echo "     Status: {$p->status}\n";
    echo "     Periode: {$p->periode}\n";
    echo "     Unit: " . ($p->unitKerja?->nama ?? 'N/A') . "\n";
    echo "     Jumlah riwayat: {$riwayatCount}\n";
    echo "     Total pegawai: {$p->total_pegawai}\n";
    echo "     Total remunerasi: Rp " . number_format($p->total_remunerasi, 0, ',', '.') . "\n";
    
    if ($riwayatCount > 0) {
        echo "     Riwayat status:\n";
        foreach ($p->riwayatStatus as $r) {
            echo "       * {$r->dari_status} → {$r->ke_status} (oleh NIP: {$r->NIP})\n";
        }
    }
    echo "\n";
}

echo "\n2. PENGAJUAN YANG SUDAH DIVERIFIKASI:\n";

$pengajuanSudahVerifikasi = PengajuanP1::whereHas('riwayatStatus', function ($q) {
    $q->where('ke_status', 'diverifikasi');
})->get();

echo "   Total: {$pengajuanSudahVerifikasi->count()} pengajuan\n";

foreach ($pengajuanSudahVerifikasi as $p) {
    echo "   - ID: {$p->id}, Nomor: {$p->nomor_pengajuan}, Status: {$p->status}\n";
}

echo "\n3. DETAIL RIWAYAT STATUS:\n";
$allRiwayat = RiwayatStatus::all();
echo "   Total riwayat: {$allRiwayat->count()}\n";
foreach ($allRiwayat as $r) {
    echo "   - Pengajuan ID: {$r->pengajuan_id}, {$r->dari_status} → {$r->ke_status}\n";
}

echo "\n=== TEST SELESAI ===\n\n";
