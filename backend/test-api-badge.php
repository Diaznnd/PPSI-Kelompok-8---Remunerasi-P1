<?php

/**
 * Test API Response: Badge Tertahan
 */

require __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Http\Controllers\Verifikator\PantauStatusController;
use Illuminate\Http\Request;

echo "=== TEST API RESPONSE: Badge Tertahan ===\n\n";

// Simulasi request
$request = new Request(['tab' => 'p1']);

// Panggil controller
$controller = new PantauStatusController();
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
    
    if (isset($item['tertahan']) && $item['tertahan'] !== null) {
        echo "  ❌ TERTAHAN: {$item['tertahan']} hari\n";
    } else {
        echo "  ✅ TIDAK TERTAHAN\n";
    }
    
    echo "\n";
}

echo "========================================\n";
