<?php

require __DIR__ . '/vendor/autoload.php';
$app = require_once __DIR__ . '/bootstrap/app.php';
$kernel = $app->make(\Illuminate\Contracts\Http\Kernel::class);

use Illuminate\Http\Request;
use App\Models\Akun;

echo "\n=== TEST API VERIFIKATOR ===\n\n";

// Cari user verifikator (role_id 51 dari test sebelumnya)
$userVerifikator = Akun::find(51);

if (!$userVerifikator) {
    echo "ERROR: User verifikator tidak ditemukan!\n";
    exit(1);
}

echo "User Verifikator: {$userVerifikator->username} (NIP: {$userVerifikator->NIP})\n\n";

// Test 1: Dashboard Verifikator
echo "1. TEST DASHBOARD VERIFIKATOR:\n";
$request = Request::create('/api/verifikator/dashboard', 'GET');
$request->setUserResolver(function () use ($userVerifikator) {
    return $userVerifikator;
});

try {
    $response = $kernel->handle($request);
    $data = json_decode($response->getContent(), true);
    
    if ($response->getStatusCode() === 200) {
        echo "   ✓ Status: 200 OK\n";
        echo "   Statistik:\n";
        echo "     - Pengajuan menunggu: " . ($data['statistik']['pengajuan_menunggu'] ?? 0) . "\n";
        echo "     - Dikembalikan: " . ($data['statistik']['dikembalikan'] ?? 0) . "\n";
        echo "     - Disetujui: " . ($data['statistik']['disetujui'] ?? 0) . "\n";
        echo "   Antrean: " . count($data['antrean'] ?? []) . " item\n";
        
        if (!empty($data['antrean'])) {
            echo "   Item antrean:\n";
            foreach ($data['antrean'] as $item) {
                echo "     * " . ($item['nomor'] ?? 'N/A') . " - " . ($item['jenis'] ?? 'N/A') . 
                     " - " . ($item['status_verifikasi'] ?? 'N/A') . "\n";
            }
        }
    } else {
        echo "   ✗ Status: " . $response->getStatusCode() . "\n";
        echo "   Response: " . $response->getContent() . "\n";
    }
} catch (\Exception $e) {
    echo "   ✗ ERROR: " . $e->getMessage() . "\n";
}

// Test 2: Daftar Pengajuan P1
echo "\n2. TEST DAFTAR PENGAJUAN P1:\n";
$request2 = Request::create('/api/verifikator/pengajuan', 'GET');
$request2->setUserResolver(function () use ($userVerifikator) {
    return $userVerifikator;
});

try {
    $response2 = $kernel->handle($request2);
    $data2 = json_decode($response2->getContent(), true);
    
    if ($response2->getStatusCode() === 200) {
        echo "   ✓ Status: 200 OK\n";
        echo "   Total pengajuan: " . ($data2['total'] ?? 0) . "\n";
        
        if (!empty($data2['data'])) {
            echo "   Pengajuan:\n";
            foreach ($data2['data'] as $p) {
                echo "     * ID: " . ($p['raw_id'] ?? 'N/A') . 
                     ", Nomor: " . ($p['nomor_pengajuan'] ?? 'N/A') . 
                     ", Status: " . ($p['status'] ?? 'N/A') . 
                     ", Periode: " . ($p['periode'] ?? 'N/A') . 
                     ", Bisa diputuskan: " . ($p['bisa_memutuskan'] ? 'Ya' : 'Tidak') . "\n";
            }
        }
    } else {
        echo "   ✗ Status: " . $response2->getStatusCode() . "\n";
        echo "   Response: " . $response2->getContent() . "\n";
    }
} catch (\Exception $e) {
    echo "   ✗ ERROR: " . $e->getMessage() . "\n";
}

// Test 3: Detail Pengajuan
echo "\n3. TEST DETAIL PENGAJUAN P1:\n";
$request3 = Request::create('/api/verifikator/pengajuan/1', 'GET');
$request3->setUserResolver(function () use ($userVerifikator) {
    return $userVerifikator;
});

try {
    $response3 = $kernel->handle($request3);
    $data3 = json_decode($response3->getContent(), true);
    
    if ($response3->getStatusCode() === 200) {
        echo "   ✓ Status: 200 OK\n";
        $detail = $data3['data'] ?? [];
        echo "   Nomor: " . ($detail['nomor_pengajuan'] ?? 'N/A') . "\n";
        echo "   Unit: " . ($detail['unit'] ?? 'N/A') . "\n";
        echo "   Periode: " . ($detail['periode'] ?? 'N/A') . "\n";
        echo "   Jumlah pegawai: " . ($detail['jumlahPegawai'] ?? 0) . "\n";
        echo "   Total gross: Rp " . number_format($detail['totalGross'] ?? 0, 0, ',', '.') . "\n";
        echo "   Bisa diputuskan: " . ($detail['bisa_memutuskan'] ? 'Ya' : 'Tidak') . "\n";
    } else {
        echo "   ✗ Status: " . $response3->getStatusCode() . "\n";
        echo "   Response: " . substr($response3->getContent(), 0, 200) . "...\n";
    }
} catch (\Exception $e) {
    echo "   ✗ ERROR: " . $e->getMessage() . "\n";
}

$kernel->terminate($request, $response);

echo "\n=== TEST SELESAI ===\n\n";
