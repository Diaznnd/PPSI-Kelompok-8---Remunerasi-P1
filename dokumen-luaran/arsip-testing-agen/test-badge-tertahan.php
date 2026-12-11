<?php

/**
 * Test Script: Badge Tertahan Logic
 */

require __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\PengajuanP1;
use App\Models\RiwayatStatus;
use Illuminate\Support\Carbon;

echo "=== BADGE TERTAHAN LOGIC CHECK ===\n\n";

$pengajuans = PengajuanP1::with(['unitKerja', 'riwayatStatus'])->get();

foreach ($pengajuans as $p) {
    echo "Pengajuan ID: {$p->id}\n";
    echo "  Nomor: {$p->nomor_pengajuan}\n";
    echo "  Unit: " . ($p->unitKerja?->nama ?? 'N/A') . "\n";
    echo "  Status Field: {$p->status}\n";
    
    // Cek riwayat status
    $sudahDiverifikasi = $p->riwayatStatus->contains(fn($r) => strtolower($r->ke_status) === 'diverifikasi');
    $sudahDisetujui = $p->riwayatStatus->contains(fn($r) => in_array(strtolower($r->ke_status), ['disetujui', 'selesai', 'disahkan']));
    
    echo "  Sudah Diverifikasi: " . ($sudahDiverifikasi ? 'YA' : 'TIDAK') . "\n";
    echo "  Sudah Disetujui: " . ($sudahDisetujui ? 'YA' : 'TIDAK') . "\n";
    
    // Hitung hari
    $tglDiajukan = $p->diajukan_at ?? $p->created_at ?? Carbon::now();
    $hari = (int) Carbon::parse($tglDiajukan)->diffInDays(Carbon::now());
    echo "  Hari sejak diajukan: {$hari}\n";
    
    // Logic badge tertahan (sesuai PantauStatusController.php)
    $dikembalikan = strtolower($p->status) === 'dikembalikan';
    $hariTertahan = null;
    
    if (!$sudahDiverifikasi && !$sudahDisetujui && !$dikembalikan) {
        // Hanya hitung untuk yang masih "Diajukan"
        if ($hari > 0) {
            $hariTertahan = $hari;
        }
        echo "  ❌ Badge Tertahan: YA ({$hari} hari) - Status masih DIAJUKAN\n";
    } elseif ($dikembalikan) {
        // Dikembalikan juga bisa tertahan
        if ($hari > 0) {
            $hariTertahan = $hari;
        }
        echo "  ❌ Badge Tertahan: YA ({$hari} hari) - Status DIKEMBALIKAN\n";
    } else {
        echo "  ✅ Badge Tertahan: TIDAK - Sudah selesai (Diverifikasi/Disetujui)\n";
    }
    
    // Riwayat
    echo "  Riwayat Status:\n";
    if ($p->riwayatStatus->isEmpty()) {
        echo "    (tidak ada riwayat)\n";
    } else {
        foreach ($p->riwayatStatus as $r) {
            echo "    - {$r->ke_status} (" . Carbon::parse($r->dicatat_at)->format('Y-m-d H:i') . ")\n";
        }
    }
    
    echo "\n";
}

echo "========================================\n";
