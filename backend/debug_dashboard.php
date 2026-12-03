<?php

require __DIR__ . '/vendor/autoload.php';
$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\PengajuanP1;
use App\Models\RiwayatStatus;

echo "\n=== DEBUG DASHBOARD VERIFIKATOR ===\n\n";

// 1. Cek pengajuan menunggu (yang belum diverifikasi)
echo "1. PENGAJUAN MENUNGGU (belum diverifikasi):\n";
$pengajuanMenunggu = PengajuanP1::where(function ($q) {
    $q->where('status', 'diajukan')
      ->orWhere(function ($sq) {
          $sq->whereIn('status', ['draft'])
             ->whereDoesntHave('riwayatStatus', fn($r) => $r->where('ke_status', 'diverifikasi'));
      });
})->get();

echo "   Total: {$pengajuanMenunggu->count()}\n";
foreach ($pengajuanMenunggu as $p) {
    echo "   - ID {$p->id}: {$p->nomor_pengajuan} (status: {$p->status})\n";
}

// 2. Cek pengajuan disetujui (sudah diverifikasi)
echo "\n2. PENGAJUAN DISETUJUI (sudah diverifikasi):\n";
$pengajuanDisetujui = PengajuanP1::whereHas('riwayatStatus', fn($r) => 
    $r->where('ke_status', 'diverifikasi')
)->get();

echo "   Total: {$pengajuanDisetujui->count()}\n";
foreach ($pengajuanDisetujui as $p) {
    echo "   - ID {$p->id}: {$p->nomor_pengajuan} (status: {$p->status})\n";
    echo "     Riwayat:\n";
    foreach ($p->riwayatStatus as $r) {
        echo "       * {$r->dari_status} → {$r->ke_status}\n";
    }
}

// 3. Cek semua pengajuan
echo "\n3. SEMUA PENGAJUAN:\n";
$semuaPengajuan = PengajuanP1::with('riwayatStatus')->get();
echo "   Total: {$semuaPengajuan->count()}\n";
foreach ($semuaPengajuan as $p) {
    $sudahDiverifikasi = $p->riwayatStatus()->where('ke_status', 'diverifikasi')->exists();
    echo "   - ID {$p->id}: {$p->nomor_pengajuan}\n";
    echo "     Status DB: {$p->status}\n";
    echo "     Sudah diverifikasi: " . ($sudahDiverifikasi ? 'YA' : 'TIDAK') . "\n";
    echo "     Jumlah riwayat: " . $p->riwayatStatus->count() . "\n";
}

echo "\n=== SELESAI ===\n\n";
