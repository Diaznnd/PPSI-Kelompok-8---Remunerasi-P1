<?php

/**
 * Test API Response: /verifikator/pengajuan Badge Tertahan
 */

require __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Http\Controllers\Verifikator\VerifikasiPengajuanController;
use Illuminate\Http\Request;

echo "=== TEST API /verifikator/pengajuan: Badge Tertahan ===\n\n";

// Simulasi request
$request = new Request([]);

// Panggil controller
$controller = new VerifikasiPengajuanController();
$response = $controller->index($request);

$data = json_decode($response->getContent(), true);

echo "Status: {$data['status']}\n";
echo "Total Data: {$data['total']}\n\n";

foreach ($data['data'] as $item) {
    echo "Pengajuan: {$item['id']}\n";
    echo "  Unit: {$item['unit']}\n";
    echo "  Periode: {$item['periode']}\n";
    echo "  Status: {$item['status']}\n";
    echo "  Status Raw: {$item['status_raw']}\n";
    echo "  Sudah Diverifikasi: " . ($item['sudah_diverifikasi'] ? 'YA' : 'TIDAK') . "\n";
    
    if (isset($item['tertahanHari']) && $item['tertahanHari'] !== null) {
        echo "  ❌ TERTAHAN: {$item['tertahanHari']} hari\n";
    } else {
        echo "  ✅ TIDAK TERTAHAN (tertahanHari = null)\n";
    }
    
    echo "\n";
}

echo "========================================\n";
