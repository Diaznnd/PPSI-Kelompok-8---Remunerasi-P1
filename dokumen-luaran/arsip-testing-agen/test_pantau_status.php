<?php

require __DIR__ . '/vendor/autoload.php';
$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\PengajuanP1;

echo "\n=== TEST PANTAU STATUS ===\n\n";

$p = PengajuanP1::with('riwayatStatus')->first();

if (!$p) {
    echo "Tidak ada pengajuan!\n";
    exit;
}

echo "Pengajuan: {$p->nomor_pengajuan}\n";
echo "Status DB: {$p->status}\n\n";

echo "Riwayat Status:\n";
foreach ($p->riwayatStatus as $r) {
    echo "  - {$r->dari_status} → {$r->ke_status}\n";
}

// Tentukan status berdasarkan riwayat
$sudahDiverifikasi = $p->riwayatStatus->contains(fn($r) => strtolower($r->ke_status) === 'diverifikasi');
$sudahDisetujui = $p->riwayatStatus->contains(fn($r) => in_array(strtolower($r->ke_status), ['disetujui', 'selesai', 'disahkan']));
$dikembalikan = strtolower($p->status) === 'dikembalikan';

echo "\nAnalisis:\n";
echo "  - Sudah diverifikasi: " . ($sudahDiverifikasi ? 'YA' : 'TIDAK') . "\n";
echo "  - Sudah disetujui/disahkan: " . ($sudahDisetujui ? 'YA' : 'TIDAK') . "\n";
echo "  - Dikembalikan: " . ($dikembalikan ? 'YA' : 'TIDAK') . "\n";

// Status untuk display
if ($dikembalikan) {
    $statusTampil = 'Dikembalikan';
} elseif ($sudahDisetujui || in_array(strtolower($p->status), ['disetujui', 'selesai', 'netto_ditetapkan', 'amprah_tersedia'])) {
    $statusTampil = 'Disetujui';
} elseif ($sudahDiverifikasi || in_array(strtolower($p->status), ['diverifikasi', 'terverifikasi'])) {
    $statusTampil = 'Diteruskan';
} else {
    $statusTampil = 'Diajukan';
}

echo "\nStatus Tampilan: {$statusTampil}\n";

echo "\n=== SELESAI ===\n\n";
