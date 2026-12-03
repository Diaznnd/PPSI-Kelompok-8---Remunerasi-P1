# Architecture Fix: Verifikator & UPT Remunerasi University-Wide Access

## Masalah
Sebelumnya, Verifikator dan UPT Remunerasi **salah diimplementasikan** sebagai role yang terikat pada satu fakultas/unit tertentu. Ini menyebabkan:
- Verifikator Fakultas Teknologi Informasi hanya bisa melihat pengajuan dari fakultas tersebut
- Pengajuan dari fakultas lain tidak terlihat
- Arsitektur tidak sesuai dengan kebutuhan bisnis

## Kebutuhan Bisnis Sebenarnya
**Verifikator dan UPT Remunerasi adalah tim universitas (university-wide)** yang menerima dan memverifikasi **SEMUA** pengajuan P1 dan usulan jabatan dari **seluruh unit/fakultas** di Universitas Andalas.

## Solusi
Semua controller Verifikator dan UPT Remunerasi diubah agar method `getVerifikatorUnitId()` **selalu return null**, menghilangkan filter unit.

### Files Modified

#### 1. `app/Http/Controllers/Verifikator/DashboardController.php`
```php
protected function getVerifikatorUnitId(Request $request): ?int
{
    // Verifikator bersifat university-wide, tidak terikat pada satu unit
    return null;
}
```

#### 2. `app/Http/Controllers/Verifikator/VerifikasiPengajuanController.php`
```php
protected function getVerifikatorUnitId(Request $request): ?int
{
    // Verifikator bersifat university-wide, tidak terikat pada satu unit
    return null;
}
```

#### 3. `app/Http/Controllers/Verifikator/VerifikasiJabatanController.php`
```php
protected function getVerifikatorUnitId(Request $request): ?int
{
    // Verifikator bersifat university-wide, tidak terikat pada satu unit
    return null;
}
```

#### 4. `app/Http/Controllers/Verifikator/PantauStatusController.php`
```php
protected function getVerifikatorUnitId(Request $request): ?int
{
    // Verifikator bersifat university-wide, tidak terikat pada satu unit
    return null;
}
```

#### 5. `app/Http/Controllers/Verifikator/AuditLogVerifikatorController.php`
```php
protected function getVerifikatorUnitId(Request $request): ?int
{
    // Verifikator bersifat university-wide, tidak terikat pada satu unit
    return null;
}
```

## Dampak Perubahan

### Before (❌ Salah)
```php
// Verifikator hanya melihat pengajuan dari unit mereka
$query = PengajuanP1::with('unitKerja');
if ($unitId) {  // $unitId = 1 (Fakultas TI)
    $query->where('unit_id', $unitId);
}
// Result: Hanya melihat pengajuan Fakultas TI
```

### After (✅ Benar)
```php
// Verifikator melihat SEMUA pengajuan dari seluruh unit
$query = PengajuanP1::with('unitKerja');
if ($unitId) {  // $unitId = null (university-wide)
    $query->where('unit_id', $unitId);
}
// Result: Melihat pengajuan dari SEMUA fakultas
```

## Test Results
```
✓ Total Unit/Fakultas dalam sistem: 3
  - Fakultas Teknologi Informasi (ID: 1)
  - Fakultas Teknik (ID: 2)
  - UPT Remunerasi (ID: 3)

✓ Pengajuan P1 per Unit:
  - Fakultas Teknologi Informasi: 1 pengajuan
  - Fakultas Teknik: 1 pengajuan
  TOTAL: 2 pengajuan

✓ Simulasi Query Verifikator (University-Wide):
  [✓] NO unit filter - dapat melihat SEMUA unit
  Pengajuan yang terlihat: 2 / 2
  Usulan yang terlihat: 0 / 0

✅ PASSED: Verifikator dapat melihat SEMUA pengajuan dari seluruh unit
```

## Filter di Frontend (Optional)
Frontend masih bisa menyediakan **dropdown filter unit** untuk memudahkan Verifikator fokus pada unit tertentu:

```typescript
// Frontend dapat filter secara client-side
const filteredData = allPengajuan.filter(p => 
  selectedUnit === 'semua' || p.unit_id === selectedUnit
);

// Atau via query parameter ke backend
GET /api/verifikator/pengajuan?unit=1  // Filter Fakultas TI
GET /api/verifikator/pengajuan?unit=semua  // Semua unit
```

**Backend tetap mengirim data dari semua unit**, filtering hanya untuk kemudahan UI.

## Comparison dengan Role Lain

| Role | Scope | Unit Filter |
|------|-------|-------------|
| Bendahara Unit | Unit-specific | ✓ Filtered by `unit_id` |
| Kepegawaian Unit | Unit-specific | ✓ Filtered by `unit_id` |
| PJ Unit | Unit-specific | ✓ Filtered by `unit_id` |
| Verifikator | **University-wide** | ✗ No filter (sees all) |
| UPT Remunerasi | **University-wide** | ✗ No filter (sees all) |

## Migration Notes
Jika sebelumnya sudah ada data `role_unit` yang assign Verifikator/UPT Remunerasi ke unit spesifik:
1. Data tersebut masih bisa ada di DB (untuk keperluan organisasi/histori)
2. Tetapi kode backend **mengabaikan** `unit_id` tersebut dengan return null
3. Tidak perlu migration/seeder baru

## Verification
Run test script:
```bash
cd backend
php test-verifikator-university-wide.php
```

Expected output: `✅ PASSED: Verifikator dapat melihat SEMUA pengajuan dari seluruh unit`

---

**Date:** December 2, 2026  
**Issue:** Verifikator dan UPT Remunerasi salah diimplementasikan sebagai fakultas-specific  
**Fix:** Changed to university-wide access (no unit filter)  
**Status:** ✅ Completed & Tested
