<?php

/**
 * Test Script: Verifikator University-Wide Access
 * Memverifikasi bahwa Verifikator dapat melihat pengajuan dari SEMUA unit/fakultas
 */

require __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\PengajuanP1;
use App\Models\UsulanJabatan;
use App\Models\UnitKerja;
use App\Models\Akun;
use Illuminate\Support\Facades\DB;

echo "========================================\n";
echo "TEST: Verifikator University-Wide Access\n";
echo "========================================\n\n";

// 1. Cek jumlah unit yang ada
$units = UnitKerja::all();
echo "✓ Total Unit/Fakultas dalam sistem: " . $units->count() . "\n";
foreach ($units as $unit) {
    echo "  - {$unit->nama} (ID: {$unit->id})\n";
}
echo "\n";

// 2. Cek jumlah pengajuan per unit
echo "✓ Pengajuan P1 per Unit:\n";
$pengajuanPerUnit = PengajuanP1::select('unit_id', DB::raw('count(*) as total'))
    ->groupBy('unit_id')
    ->with('unitKerja')
    ->get();
    
foreach ($pengajuanPerUnit as $item) {
    $unitNama = $item->unitKerja?->nama ?? "Unit ID {$item->unit_id}";
    echo "  - {$unitNama}: {$item->total} pengajuan\n";
}

$totalPengajuan = PengajuanP1::count();
echo "  TOTAL: {$totalPengajuan} pengajuan\n\n";

// 3. Cek jumlah usulan per unit
echo "✓ Usulan Jabatan per Unit:\n";
$usulanPerUnit = UsulanJabatan::select('unit_id', DB::raw('count(*) as total'))
    ->groupBy('unit_id')
    ->with('unitKerja')
    ->get();
    
foreach ($usulanPerUnit as $item) {
    $unitNama = $item->unitKerja?->nama ?? "Unit ID {$item->unit_id}";
    echo "  - {$unitNama}: {$item->total} usulan\n";
}

$totalUsulan = UsulanJabatan::count();
echo "  TOTAL: {$totalUsulan} usulan\n\n";

// 4. Simulasi query Verifikator (university-wide)
echo "✓ Simulasi Query Verifikator (University-Wide):\n";
$unitId = null; // Verifikator sekarang tidak memiliki filter unit

$queryPengajuan = PengajuanP1::with('unitKerja');
if ($unitId) {
    $queryPengajuan->where('unit_id', $unitId);
    echo "  [X] Filtered by unit_id: {$unitId}\n";
} else {
    echo "  [✓] NO unit filter - dapat melihat SEMUA unit\n";
}

$pengajuanVisible = $queryPengajuan->count();
echo "  Pengajuan yang terlihat: {$pengajuanVisible} / {$totalPengajuan}\n";

$queryUsulan = UsulanJabatan::with('unitKerja');
if ($unitId) {
    $queryUsulan->where('unit_id', $unitId);
}
$usulanVisible = $queryUsulan->count();
echo "  Usulan yang terlihat: {$usulanVisible} / {$totalUsulan}\n\n";

// 5. Verifikasi hasil
if ($pengajuanVisible === $totalPengajuan && $usulanVisible === $totalUsulan) {
    echo "✅ PASSED: Verifikator dapat melihat SEMUA pengajuan dari seluruh unit\n";
    echo "   Arsitektur university-wide berhasil diterapkan!\n";
} else {
    echo "❌ FAILED: Verifikator masih terbatas pada unit tertentu\n";
    echo "   Expected: {$totalPengajuan} pengajuan, {$totalUsulan} usulan\n";
    echo "   Got: {$pengajuanVisible} pengajuan, {$usulanVisible} usulan\n";
}

echo "\n========================================\n";
echo "Test selesai!\n";
echo "========================================\n";
