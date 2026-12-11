# Tasks: Revisi Presensi Approval

**Spec ID:** revisi-presensi-approval  
**Versi:** 1.0  
**Tanggal:** 9 Desember 2026  
**Status:** Draft - Menunggu Persetujuan

---

## Ringkasan Tugas

Total: **40 tasks** (20 Backend, 20 Frontend)

**Estimasi:** 3 minggu (15 hari kerja)
- Week 1: Backend Foundation (Tasks 1-15)
- Week 2: Backend API + Frontend Kepegawaian (Tasks 16-27)
- Week 3: Frontend PJ + Integration + Testing (Tasks 28-40)

---

## PHASE 1: DATABASE & MODELS (Week 1, Day 1-2)

### [BE-01] Migration: Add jenis_pegawai to presensi_report
**Requirements:** FR-RPA-001, FR-RPA-009, BR-02, BR-06  
**Dependencies:** None  
**Estimasi:** 30 menit

**Deskripsi:**
Buat migration untuk menambahkan field `jenis_pegawai` dan field-field terkait approval flow baru ke tabel `presensi_report`.

**Acceptance Criteria:**
- [ ] File migration dibuat: `YYYY_MM_DD_HHMMSS_add_jenis_pegawai_to_presensi_report.php`
- [ ] Field `jenis_pegawai` enum('dosen', 'tendik') nullable ditambahkan
- [ ] Field `dikembalikan_by_nip`, `dikembalikan_at`, `catatan_dikembalikan` ditambahkan
- [ ] Field `dibatalkan_by_nip`, `dibatalkan_at` ditambahkan
- [ ] Field `diajukan_by_nip`, `diajukan_at` ditambahkan
- [ ] Foreign key untuk NIP references pegawai
- [ ] Enum `status_approval` diubah: 'draft', 'diajukan', 'disetujui', 'dikembalikan'
- [ ] Migration bisa rollback tanpa error
- [ ] Run `php artisan migrate` sukses di local

**Files:**
- `backend/database/migrations/YYYY_MM_DD_HHMMSS_add_jenis_pegawai_to_presensi_report.php`

---

### [BE-02] Migration: Add jam masuk/pulang to presensi_bulanan
**Requirements:** FR-RPA-020, FR-RPA-023, FR-RPA-024, BR-04  
**Dependencies:** None  
**Estimasi:** 20 menit

**Deskripsi:**
Buat migration untuk menambahkan field jam masuk/pulang dan menit terlambat/pulang cepat ke tabel `presensi_bulanan`.

**Acceptance Criteria:**
- [ ] File migration dibuat: `YYYY_MM_DD_HHMMSS_add_jam_to_presensi_bulanan.php`
- [ ] Field `jam_masuk` time nullable ditambahkan
- [ ] Field `jam_pulang` time nullable ditambahkan
- [ ] Field `menit_terlambat` integer default 0 ditambahkan
- [ ] Field `menit_pulang_cepat` integer default 0 ditambahkan
- [ ] Migration bisa rollback tanpa error
- [ ] Run `php artisan migrate` sukses di local

**Files:**
- `backend/database/migrations/YYYY_MM_DD_HHMMSS_add_jam_to_presensi_bulanan.php`

---

### [BE-03] Migration: Add jam kerja params to parameter_remunerasi
**Requirements:** FR-RPA-023, FR-RPA-024, BR-04  
**Dependencies:** None  
**Estimasi:** 20 menit

**Deskripsi:**
Buat migration untuk menambahkan parameter jam kerja standar tendik dan toleransi.

**Acceptance Criteria:**
- [ ] File migration dibuat: `YYYY_MM_DD_HHMMSS_add_jam_kerja_to_parameter_remunerasi.php`
- [ ] Field `jam_kerja_masuk` time default '07:30:00' ditambahkan
- [ ] Field `jam_kerja_pulang` time default '16:00:00' ditambahkan
- [ ] Field `toleransi_terlambat_menit` integer default 0 ditambahkan
- [ ] Field `toleransi_pulang_cepat_menit` integer default 0 ditambahkan
- [ ] Migration bisa rollback tanpa error
- [ ] Run `php artisan migrate` sukses di local

**Files:**
- `backend/database/migrations/YYYY_MM_DD_HHMMSS_add_jam_kerja_to_parameter_remunerasi.php`

---

### [BE-04] Update Model: PresensiReport
**Requirements:** Semua FR-RPA-*, BR-08  
**Dependencies:** BE-01  
**Estimasi:** 45 menit

**Deskripsi:**
Update model `PresensiReport` dengan field baru, relasi baru, dan helper methods untuk status checking.

**Acceptance Criteria:**
- [ ] Field baru ditambahkan ke `$fillable`: `jenis_pegawai`, `dikembalikan_by_nip`, `dikembalikan_at`, `catatan_dikembalikan`, `dibatalkan_by_nip`, `dibatalkan_at`, `diajukan_by_nip`, `diajukan_at`
- [ ] Cast datetime ditambahkan untuk field timestamp baru
- [ ] Relasi `pengembalikan()` ditambahkan (belongsTo Pegawai)
- [ ] Relasi `pembatal()` ditambahkan (belongsTo Pegawai)
- [ ] Relasi `pengaju()` ditambahkan (belongsTo Pegawai)
- [ ] Method `isLocked(): bool` ditambahkan (return true jika status disetujui)
- [ ] Method `canBeSubmitted(): bool` ditambahkan
- [ ] Method `canBeCancelled(): bool` ditambahkan
- [ ] PHPDoc lengkap untuk semua method baru

**Files:**
- `backend/app/Models/PresensiReport.php`

**Testing:**
```php
$report = PresensiReport::factory()->create(['status_approval' => 'disetujui']);
assertTrue($report->isLocked());
assertFalse($report->canBeSubmitted());
```

---

### [BE-05] Update Model: PresensiBulanan
**Requirements:** FR-RPA-020, FR-RPA-023, FR-RPA-024  
**Dependencies:** BE-02  
**Estimasi:** 15 menit

**Deskripsi:**
Update model `PresensiBulanan` dengan field baru untuk jam masuk/pulang.

**Acceptance Criteria:**
- [ ] Field baru ditambahkan ke `$fillable`: `jam_masuk`, `jam_pulang`, `menit_terlambat`, `menit_pulang_cepat`
- [ ] Cast datetime ditambahkan untuk `jam_masuk` dan `jam_pulang` dengan format 'H:i'
- [ ] PHPDoc updated

**Files:**
- `backend/app/Models/PresensiBulanan.php`

---

## PHASE 2: SERVICES (Week 1, Day 3-4)

### [BE-06] Service: PresensiCalculationService
**Requirements:** FR-RPA-023, FR-RPA-024, FR-RPA-033, FR-RPA-034  
**Dependencies:** BE-03, BE-05  
**Estimasi:** 2 jam

**Deskripsi:**
Buat service untuk kalkulasi menit terlambat, pulang cepat, dan format data untuk PJ.

**Acceptance Criteria:**
- [ ] File service dibuat: `backend/app/Services/PresensiCalculationService.php`
- [ ] Method `hitungMenitTerlambat(Carbon $jamMasuk): int` implemented
  - Ambil jam standar dari `parameter_remunerasi.jam_kerja_masuk`
  - Hitung selisih menit
  - Return MAX(0, selisih)
- [ ] Method `hitungMenitPulangCepat(Carbon $jamPulang): int` implemented
  - Ambil jam standar dari `parameter_remunerasi.jam_kerja_pulang`
  - Hitung selisih menit
  - Return MAX(0, selisih)
- [ ] Method `getJamKerjaStandar(): array` implemented
  - Return ['masuk' => Carbon, 'pulang' => Carbon, 'toleransi_terlambat' => int, 'toleransi_pulang_cepat' => int]
- [ ] Method `formatRingkasanRekap(PresensiReport $report): array` implemented
  - Total pegawai, rata-rata hadir, pegawai kehadiran rendah, dll
- [ ] Method `formatDetailRekap(PresensiReport $report): array` implemented
  - Array detail per pegawai dengan jam masuk/pulang
- [ ] Unit test untuk semua method

**Files:**
- `backend/app/Services/PresensiCalculationService.php`
- `backend/tests/Unit/PresensiCalculationServiceTest.php`

**Testing:**
```php
$service = new PresensiCalculationService();
$menit = $service->hitungMenitTerlambat(Carbon::createFromTimeString('08:00:00'));
assertEquals(30, $menit); // 08:00 - 07:30 = 30 menit
```

---

### [BE-07] Service: PresensiImportService - Core Parser
**Requirements:** FR-RPA-003, FR-RPA-004, FR-RPA-011, FR-RPA-012  
**Dependencies:** None  
**Estimasi:** 3 jam

**Deskripsi:**
Buat service untuk parsing file Excel/CSV dan mapping kolom/status MyUnand.

**Acceptance Criteria:**
- [ ] File service dibuat: `backend/app/Services/PresensiImportService.php`
- [ ] Method `parseExcelFile(UploadedFile $file): array` implemented
  - Support .xlsx, .xls, .csv
  - Return array of rows dengan key lowercase
  - Tambahkan field `_baris` untuk tracking nomor baris
- [ ] Method `mapStatusKehadiran(string $status): array` implemented
  - Map 'H' → hadir
  - Map 'WFH H', 'WFH' → hadir
  - Map 'TD' → tidak_hadir
  - Map 'OFF' → ignore
  - Return ['hadir' => bool, 'tidak_hadir' => bool]
- [ ] Method `hitungTotalKehadiran(array $row, array $kolom_tanggal): array` implemented
  - Loop kolom tanggal (01-30/31)
  - Count hadir, tidak_hadir, hari_kerja
  - Return ['hari_kerja' => int, 'hadir' => int, 'tidak_hadir' => int]
- [ ] Unit test dengan sample CSV

**Files:**
- `backend/app/Services/PresensiImportService.php`
- `backend/tests/Unit/PresensiImportServiceTest.php`
- `backend/tests/Fixtures/sample_presensi_dosen.csv`

---

### [BE-08] Service: PresensiImportService - Validator
**Requirements:** FR-RPA-005, FR-RPA-006, FR-RPA-013, FR-RPA-014  
**Dependencies:** BE-07  
**Estimasi:** 2 jam

**Deskripsi:**
Tambahkan validasi baris ke `PresensiImportService`.

**Acceptance Criteria:**
- [ ] Method `validateRow(array $row, string $jenisPegawai, int $unitId, array $seenNips): ?string` implemented
  - Validasi NIP tidak kosong
  - Validasi NIP tidak duplikat dalam file
  - Validasi NIP terdaftar di DB
  - Validasi jenis pegawai sesuai (dosen/tendik)
  - Validasi pegawai milik unit yang sama
  - Validasi pegawai status aktif
  - Return error message jika gagal, null jika valid
- [ ] Method `collectFailedRows(array $rows, string $jenisPegawai, int $unitId): array` implemented
  - Loop semua rows
  - Validasi setiap row
  - Collect baris gagal dengan index, baris, nip, nama, alasan
  - Return ['valid' => array, 'failed' => array]
- [ ] Unit test untuk setiap validasi

**Files:**
- `backend/app/Services/PresensiImportService.php` (tambahkan method)
- `backend/tests/Unit/PresensiImportValidationTest.php`

---

### [BE-09] Service: PresensiImportService - Saver
**Requirements:** FR-RPA-007, FR-RPA-015  
**Dependencies:** BE-08  
**Estimasi:** 2 jam

**Deskripsi:**
Tambahkan method untuk menyimpan data valid ke database dengan mode replace_all vs merge_update.

**Acceptance Criteria:**
- [ ] Method `saveBulkPresensi(array $validRows, int $reportId, string $mode): int` implemented
  - Jika mode 'replace_all': delete existing presensi_bulanan dengan report_id sama
  - Jika mode 'merge_update': update existing NIP, insert NIP baru
  - Bulk insert menggunakan `DB::table()->insert()` untuk performa
  - Return jumlah rows inserted
- [ ] Method `createOrUpdateReport(array $data): PresensiReport` implemented
  - Cari existing report berdasarkan unit_id, periode, jenis_pegawai
  - Update jika ada, create jika tidak
  - Set jumlah_valid, jumlah_gagal, baris_gagal, dimpor_at, status_approval='draft'
  - Return PresensiReport instance
- [ ] Unit test dengan sample data

**Files:**
- `backend/app/Services/PresensiImportService.php` (tambahkan method)
- `backend/tests/Unit/PresensiImportSaverTest.php`

---

### [BE-10] Service: PresensiStatusService
**Requirements:** FR-RPA-026 sampai FR-RPA-031, FR-RPA-035, FR-RPA-036  
**Dependencies:** BE-04  
**Estimasi:** 2.5 jam

**Deskripsi:**
Buat service untuk handle semua perubahan status rekap presensi.

**Acceptance Criteria:**
- [ ] File service dibuat: `backend/app/Services/PresensiStatusService.php`
- [ ] Method `ajukanKePJ(PresensiReport $report, Pegawai $pengaju): void` implemented
  - Validasi status Draft atau Dikembalikan
  - Validasi minimal 1 pegawai
  - Update status = 'diajukan'
  - Set diajukan_at, diajukan_by_nip
  - Catat audit log
  - Kirim notifikasi ke PJ Unit (TODO: akan diimplementasi di BE-15)
- [ ] Method `batalkanPengajuan(PresensiReport $report, Pegawai $pembatal): void` implemented
  - Validasi status Diajukan
  - Validasi PJ belum putuskan (approved_at dan dikembalikan_at null)
  - Update status = 'draft'
  - Set dibatalkan_at, dibatalkan_by_nip
  - Catat audit log
- [ ] Method `setujui(PresensiReport $report, Pegawai $approver, ?string $catatan): void` implemented
  - Validasi status Diajukan
  - Update status = 'disetujui'
  - Set approved_by_nip, approved_at, catatan_approval, siap_perhitungan=true
  - Catat audit log
  - Kirim notifikasi ke Kepegawaian (TODO: akan diimplementasi di BE-15)
- [ ] Method `kembalikan(PresensiReport $report, Pegawai $pengembalikan, string $alasan): void` implemented
  - Validasi status Diajukan
  - Validasi alasan minimal 10 karakter
  - Update status = 'dikembalikan'
  - Set dikembalikan_by_nip, dikembalikan_at, catatan_dikembalikan
  - Catat audit log
  - Kirim notifikasi ke Kepegawaian (TODO: akan diimplementasi di BE-15)
- [ ] Unit test untuk semua method dengan mock AuditLog dan Notifikasi

**Files:**
- `backend/app/Services/PresensiStatusService.php`
- `backend/tests/Unit/PresensiStatusServiceTest.php`

---

## PHASE 3: MIDDLEWARE & VALIDATION (Week 1, Day 5)

### [BE-11] Middleware: CheckPresensiLock
**Requirements:** FR-RPA-040 sampai FR-RPA-043, BR-08  
**Dependencies:** BE-04  
**Estimasi:** 1 jam

**Deskripsi:**
Buat middleware untuk mencegah edit/delete data yang sudah disetujui (locked).

**Acceptance Criteria:**
- [ ] File middleware dibuat: `backend/app/Http/Middleware/CheckPresensiLock.php`
- [ ] Method `handle(Request $request, Closure $next)` implemented
  - Ambil report_id dari route parameter
  - Load PresensiReport dari DB
  - Jika `isLocked()` return true:
    - Tolak request PUT, DELETE, atau method 'update', 'destroy', 'import', 'edit'
    - Return 403 Forbidden dengan message
  - Jika tidak locked, lanjutkan request
- [ ] Register middleware di `app/Http/Kernel.php` atau `bootstrap/app.php`
- [ ] Feature test untuk memastikan middleware berjalan

**Files:**
- `backend/app/Http/Middleware/CheckPresensiLock.php`
- `backend/tests/Feature/PresensiLockMiddlewareTest.php`

**Testing:**
```php
$report = PresensiReport::factory()->create(['status_approval' => 'disetujui']);
$response = $this->putJson("/api/kepegawaian/presensi-bulanan/{$report->id}", [...]);
$response->assertStatus(403);
```

---

### [BE-12] Update PresensiController - Helper Methods
**Requirements:** Semua FR-RPA-*, BR-11  
**Dependencies:** BE-04  
**Estimasi:** 1 jam

**Deskripsi:**
Update existing `PresensiController` dengan helper method untuk unit checking dan periode parsing.

**Acceptance Criteria:**
- [ ] Method `getKepegawaianUnitId(Request $request): ?int` sudah ada, pastikan masih digunakan
- [ ] Method `checkUnitAccess(PresensiReport $report, int $unitId): void` ditambahkan
  - Throw 403 jika report unit_id != user unit_id
- [ ] Method `parsePeriode(string $input): array` updated untuk support format YYYY-MM
- [ ] Semua method yang akses data presensi harus panggil `checkUnitAccess()`
- [ ] Unit test

**Files:**
- `backend/app/Http/Controllers/Kepegawaian/PresensiController.php`

---

## PHASE 4: BACKEND CONTROLLERS (Week 2, Day 1-3)

### [BE-13] Controller: ImporDosenController
**Requirements:** FR-RPA-001 sampai FR-RPA-008  
**Dependencies:** BE-06, BE-07, BE-08, BE-09, BE-11, BE-12  
**Estimasi:** 3 jam

**Deskripsi:**
Buat endpoint POST `/api/kepegawaian/presensi/impor-dosen` untuk import presensi dosen.

**Acceptance Criteria:**
- [ ] Route ditambahkan di `routes/api.php` dengan middleware `peran:kepegawaian` dan `check.presensi.lock`
- [ ] Method `importDosen(Request $request)` di `PresensiController` implemented
  - Validasi request: periode required, file required (xlsx/xls/csv max 10MB), mode optional
  - Validasi periode tidak terkunci (cek PeriodeLockService)
  - Ambil unit_id Kepegawaian
  - Panggil `PresensiImportService->parseExcelFile()`
  - Panggil `PresensiImportService->collectFailedRows()` dengan jenis='dosen'
  - Panggil `PresensiImportService->saveBulkPresensi()` dengan mode dari request
  - Panggil `PresensiImportService->createOrUpdateReport()`
  - Catat audit log "Impor Presensi Dosen"
  - Return response JSON dengan data sukses/gagal
- [ ] Feature test dengan sample file CSV
- [ ] Test skenario negatif: file bukan Excel, periode terkunci, NIP tendik

**Files:**
- `backend/app/Http/Controllers/Kepegawaian/PresensiController.php` (tambahkan method)
- `backend/routes/api.php` (tambahkan route)
- `backend/tests/Feature/ImporDosenTest.php`

---

### [BE-14] Controller: ImporTendikController
**Requirements:** FR-RPA-009 sampai FR-RPA-016  
**Dependencies:** BE-13  
**Estimasi:** 1 jam

**Deskripsi:**
Buat endpoint POST `/api/kepegawaian/presensi/impor-tendik` (hampir identik dengan impor dosen).

**Acceptance Criteria:**
- [ ] Route ditambahkan di `routes/api.php`
- [ ] Method `importTendik(Request $request)` di `PresensiController` implemented
  - Logic sama dengan `importDosen()` tapi jenis='tendik'
  - Validasi reject NIP dosen
- [ ] Feature test dengan sample file CSV
- [ ] Test skenario negatif: NIP dosen

**Files:**
- `backend/app/Http/Controllers/Kepegawaian/PresensiController.php` (tambahkan method)
- `backend/routes/api.php` (tambahkan route)
- `backend/tests/Feature/ImporTendikTest.php`

---

### [BE-15] Controller: EditPresensiBulanan
**Requirements:** FR-RPA-017 sampai FR-RPA-024  
**Dependencies:** BE-05, BE-06, BE-11  
**Estimasi:** 2.5 jam

**Deskripsi:**
Buat endpoint GET dan PUT `/api/kepegawaian/presensi-bulanan/{id}` untuk edit manual baris presensi.

**Acceptance Criteria:**
- [ ] Route GET ditambahkan di `routes/api.php` dengan middleware
- [ ] Route PUT ditambahkan dengan middleware `check.presensi.lock`
- [ ] Method `showPresensiBulanan(Request $request, int $id)` implemented
  - Load PresensiBulanan dengan relasi presensiReport
  - Check unit access
  - Check can_edit (status Draft atau Dikembalikan)
  - Return data dengan field can_edit
- [ ] Method `updatePresensiBulanan(Request $request, int $id)` implemented
  - Validasi request: hari_kerja, hadir, tidak_hadir, cuti, alasan_koreksi wajib
  - Validasi jam_masuk, jam_pulang jika diisi (format HH:MM)
  - Load PresensiBulanan, check unit access, check can_edit
  - Jika jam_masuk/jam_pulang diisi, hitung menit_terlambat dan menit_pulang_cepat menggunakan PresensiCalculationService
  - Update data dengan set dikoreksi=true, alasan_koreksi
  - Catat audit log dengan nilai before/after
  - Return updated data
- [ ] Feature test untuk edit dosen (tanpa jam)
- [ ] Feature test untuk edit tendik (dengan jam)
- [ ] Test skenario negatif: edit saat Diajukan, edit saat Disetujui

**Files:**
- `backend/app/Http/Controllers/Kepegawaian/PresensiController.php` (tambahkan 2 method)
- `backend/routes/api.php` (tambahkan 2 route)
- `backend/tests/Feature/EditPresensiBulananTest.php`

---

### [BE-16] Controller: Ajukan dan Batalkan Pengajuan
**Requirements:** FR-RPA-026 sampai FR-RPA-031  
**Dependencies:** BE-10, BE-11  
**Estimasi:** 2 jam

**Deskripsi:**
Buat endpoint POST `/api/kepegawaian/presensi/{report_id}/ajukan` dan `/batalkan-pengajuan`.

**Acceptance Criteria:**
- [ ] Route POST ajukan ditambahkan
- [ ] Method `ajukanPresensi(Request $request, int $reportId)` implemented
  - Load PresensiReport, check unit access
  - Panggil `PresensiStatusService->ajukanKePJ()`
  - Return response sukses
- [ ] Route POST batalkan ditambahkan
- [ ] Method `batalkanPengajuan(Request $request, int $reportId)` implemented
  - Load PresensiReport, check unit access
  - Panggil `PresensiStatusService->batalkanPengajuan()`
  - Return response sukses
- [ ] Feature test untuk ajukan (dari Draft dan Dikembalikan)
- [ ] Feature test untuk batalkan (sebelum PJ putuskan)
- [ ] Test skenario negatif: ajukan tanpa data, batalkan setelah PJ putuskan

**Files:**
- `backend/app/Http/Controllers/Kepegawaian/PresensiController.php` (tambahkan 2 method)
- `backend/routes/api.php` (tambahkan 2 route)
- `backend/tests/Feature/AjukanBatalkanPresensiTest.php`

---

### [BE-17] Controller: Hapus Rekap Draft
**Requirements:** FR-RPA-030, FR-RPA-031  
**Dependencies:** BE-11  
**Estimasi:** 1 jam

**Deskripsi:**
Buat endpoint DELETE `/api/kepegawaian/presensi/{report_id}` untuk hapus rekap draft.

**Acceptance Criteria:**
- [ ] Route DELETE ditambahkan dengan middleware
- [ ] Method `destroyPresensi(Request $request, int $reportId)` implemented
  - Load PresensiReport, check unit access
  - Validasi status = 'draft'
  - Delete PresensiReport (cascade delete presensi_bulanan)
  - Catat audit log "Hapus Rekap Presensi Draft"
  - Return response sukses
- [ ] Feature test: hapus draft sukses
- [ ] Test skenario negatif: hapus rekap Diajukan/Disetujui

**Files:**
- `backend/app/Http/Controllers/Kepegawaian/PresensiController.php` (tambahkan method)
- `backend/routes/api.php` (tambahkan route)
- `backend/tests/Feature/HapusRekapDraftTest.php`

---

### [BE-18] Controller: PJ List dan Detail Rekap
**Requirements:** FR-RPA-032 sampai FR-RPA-034  
**Dependencies:** BE-06, BE-10  
**Estimasi:** 2.5 jam

**Deskripsi:**
Buat controller PJ Unit untuk list dan detail rekap presensi.

**Acceptance Criteria:**
- [ ] File controller dibuat atau update existing: `backend/app/Http/Controllers/PenanggungJawab/ApprovalPresensiController.php`
- [ ] Method `getPjUnitRole(Request $request): ?RoleUnit` untuk get unit PJ
- [ ] Route GET `/api/pj-unit/presensi` ditambahkan dengan middleware `peran:penanggung_jawab`
- [ ] Method `index(Request $request)` implemented
  - Get unit_id PJ
  - Filter presensi_report: unit_id, status (optional), jenis (optional), periode (optional)
  - Return list dengan stats (menunggu, disetujui, dikembalikan)
- [ ] Route GET `/api/pj-unit/presensi/{id}` ditambahkan
- [ ] Method `show(Request $request, int $id)` implemented
  - Load PresensiReport, check unit PJ
  - Ambil query param 'mode' (ringkasan atau detail)
  - Jika mode=ringkasan: panggil `PresensiCalculationService->formatRingkasanRekap()`
  - Jika mode=detail: panggil `PresensiCalculationService->formatDetailRekap()`
  - Return data dengan can_approve, can_return
- [ ] Feature test untuk list dengan filter
- [ ] Feature test untuk show mode ringkasan dan detail

**Files:**
- `backend/app/Http/Controllers/PenanggungJawab/ApprovalPresensiController.php` (revisi)
- `backend/routes/api.php` (update routes)
- `backend/tests/Feature/PjListDetailPresensiTest.php`

---

### [BE-19] Controller: PJ Setujui dan Kembalikan
**Requirements:** FR-RPA-035 sampai FR-RPA-038  
**Dependencies:** BE-10, BE-18  
**Estimasi:** 2 jam

**Deskripsi:**
Buat endpoint POST `/api/pj-unit/presensi/{id}/setujui` dan `/kembalikan` untuk PJ putuskan rekap.

**Acceptance Criteria:**
- [ ] Route POST setujui ditambahkan dengan middleware
- [ ] Method `setujui(Request $request, int $id)` implemented
  - Validasi request: catatan_approval optional
  - Load PresensiReport, check unit PJ
  - Validasi status = 'diajukan'
  - Panggil `PresensiStatusService->setujui()`
  - Return response sukses
- [ ] Route POST kembalikan ditambahkan
- [ ] Method `kembalikan(Request $request, int $id)` implemented
  - Validasi request: alasan required, min 10 karakter
  - Load PresensiReport, check unit PJ
  - Validasi status = 'diajukan'
  - Panggil `PresensiStatusService->kembalikan()`
  - Return response sukses
- [ ] Feature test: setujui sukses, data terkunci
- [ ] Feature test: kembalikan dengan alasan
- [ ] Test skenario negatif: setujui/kembalikan status bukan Diajukan, PJ unit lain

**Files:**
- `backend/app/Http/Controllers/PenanggungJawab/ApprovalPresensiController.php` (tambahkan 2 method)
- `backend/routes/api.php` (tambahkan 2 route)
- `backend/tests/Feature/PjSetujuiKembalikanTest.php`

---

### [BE-20] Integration: Update Modul Perhitungan P1
**Requirements:** FR-RPA-065, FR-RPA-066  
**Dependencies:** BE-04, BE-05  
**Estimasi:** 1.5 jam

**Deskripsi:**
Update controller atau service perhitungan P1 untuk hanya baca rekap yang disetujui dan gunakan menit terlambat tendik.

**Acceptance Criteria:**
- [ ] Identifikasi file controller/service perhitungan P1 (kemungkinan `PerhitunganController` atau `BendaharaController`)
- [ ] Update query `PresensiBulanan` untuk filter hanya dari report dengan status='disetujui' dan siap_perhitungan=true
- [ ] Jika jenis pegawai Tendik, baca field `menit_terlambat` dan `menit_pulang_cepat` dari presensi_bulanan
- [ ] Update logika perhitungan potongan untuk Tendik menggunakan menit terlambat/pulang cepat
- [ ] Feature test: perhitungan P1 hanya gunakan rekap disetujui
- [ ] Feature test: potongan tendik menggunakan menit terlambat

**Files:**
- `backend/app/Http/Controllers/Bendahara/PerhitunganController.php` (atau yang sesuai)
- `backend/tests/Feature/IntegrationPerhitunganP1Test.php`

---

## PHASE 5: FRONTEND SERVICES (Week 2, Day 4)

### [FE-01] Service: kepegawaianService - Import Methods
**Requirements:** FR-RPA-001 sampai FR-RPA-016  
**Dependencies:** BE-13, BE-14  
**Estimasi:** 1.5 jam

**Deskripsi:**
Tambahkan methods ke `kepegawaianService` untuk import dosen dan tendik.

**Acceptance Criteria:**
- [ ] Method `importPresensiDosen(data: FormData)` ditambahkan
  - POST `/api/kepegawaian/presensi/impor-dosen`
  - Support multipart/form-data dengan file, periode, mode
  - Return response dengan hasil import
- [ ] Method `importPresensiTendik(data: FormData)` ditambahkan
  - POST `/api/kepegawaian/presensi/impor-tendik`
  - Logic sama dengan import dosen
- [ ] Type definitions untuk ImportResult interface

**Files:**
- `frontend/src/services/kepegawaianService.ts`
- `frontend/src/types/kepegawaian.ts` (tambahkan interface)

---

### [FE-02] Service: kepegawaianService - Edit & Status Methods
**Requirements:** FR-RPA-017 sampai FR-RPA-031  
**Dependencies:** BE-15, BE-16, BE-17  
**Estimasi:** 1 hour

**Deskripsi:**
Tambahkan methods untuk edit presensi dan ubah status rekap.

**Acceptance Criteria:**
- [ ] Method `getPresensiBulanan(id: number)` ditambahkan
- [ ] Method `updatePresensiBulanan(id: number, data: EditPresensiData)` ditambahkan
- [ ] Method `ajukanPresensi(reportId: number)` ditambahkan
- [ ] Method `batalkanPengajuan(reportId: number)` ditambahkan
- [ ] Method `hapusRekapDraft(reportId: number)` ditambahkan
- [ ] Type definitions lengkap

**Files:**
- `frontend/src/services/kepegawaianService.ts`
- `frontend/src/types/kepegawaian.ts`

---

### [FE-03] Service: pjUnitService - Approval Methods
**Requirements:** FR-RPA-032 sampai FR-RPA-038  
**Dependencies:** BE-18, BE-19  
**Estimasi:** 1 jam

**Deskripsi:**
Buat atau update `pjUnitService` untuk approval presensi.

**Acceptance Criteria:**
- [ ] File service dibuat: `frontend/src/services/pjUnitService.ts` (jika belum ada)
- [ ] Method `getPresensiList(params: FilterParams)` ditambahkan
  - GET `/api/pj-unit/presensi` dengan query params
- [ ] Method `getPresensiDetail(id: number, mode: 'ringkasan' | 'detail')` ditambahkan
- [ ] Method `setujuiPresensi(id: number, data: { catatan_approval?: string })` ditambahkan
- [ ] Method `kembalikanPresensi(id: number, data: { alasan: string })` ditambahkan
- [ ] Type definitions lengkap

**Files:**
- `frontend/src/services/pjUnitService.ts`
- `frontend/src/types/pj-unit.ts`

---

## PHASE 6: FRONTEND COMPONENTS (Week 2, Day 5 - Week 3, Day 1)

### [FE-04] Component: ModalImporPresensi dengan Mode Selection
**Requirements:** FR-RPA-002, FR-RPA-010  
**Dependencies:** FE-01  
**Estimasi:** 2 jam

**Deskripsi:**
Buat atau revisi modal import presensi dengan pilihan mode Replace All vs Merge/Update.

**Acceptance Criteria:**
- [ ] Component dibuat: `frontend/src/components/kepegawaian/ModalImporPresensi.tsx`
- [ ] Props: `open`, `onClose`, `jenis: 'dosen' | 'tendik'`, `periode`, `existingReport?: PresensiReport`
- [ ] UI: Upload file (drag & drop), pilih periode
- [ ] Jika `existingReport` ada dan status Draft/Dikembalikan:
  - Tampilkan radio button "Replace All" dan "Merge/Update"
  - Tampilkan penjelasan masing-masing mode
- [ ] Loading state saat upload
- [ ] Tampilkan hasil: sukses, gagal, download laporan error
- [ ] Error handling

**Files:**
- `frontend/src/components/kepegawaian/ModalImporPresensi.tsx`

---

### [FE-05] Component: ModalEditPresensi dengan Form Dynamic
**Requirements:** FR-RPA-019, FR-RPA-020, FR-RPA-021, FR-RPA-022  
**Dependencies:** FE-02  
**Estimasi:** 2.5 jam

**Deskripsi:**
Buat modal form edit baris presensi dengan field yang berbeda untuk dosen vs tendik.

**Acceptance Criteria:**
- [ ] Component dibuat: `frontend/src/components/kepegawaian/ModalEditPresensi.tsx`
- [ ] Props: `open`, `onClose`, `presensiId`, `jenisPegawai: 'dosen' | 'tendik'`
- [ ] Form fields umum: NIP (readonly), Nama (readonly), Hari Kerja, Hadir, Tidak Hadir, Cuti/Izin, Cuti Sakit, Izin, Alfa
- [ ] Form fields khusus Tendik: Jam Masuk (time picker), Jam Pulang (time picker)
- [ ] Display readonly: Menit Terlambat, Menit Pulang Cepat (auto calculate jika tendik)
- [ ] Textarea alasan koreksi (wajib, min 10 karakter)
- [ ] Validasi form
- [ ] Submit ke API, tampilkan sukses/error
- [ ] Loading state

**Files:**
- `frontend/src/components/kepegawaian/ModalEditPresensi.tsx`

---

### [FE-06] Component: PresensiStatusBadge
**Requirements:** FR-RPA-039, BR-08  
**Dependencies:** None  
**Estimasi:** 30 menit

**Deskripsi:**
Buat component badge untuk status rekap presensi dengan styling sesuai status.

**Acceptance Criteria:**
- [ ] Component dibuat: `frontend/src/components/shared/PresensiStatusBadge.tsx`
- [ ] Props: `status: string`, `locked?: boolean`
- [ ] Mapping status ke warna:
  - Draft: abu-abu
  - Diajukan: biru
  - Disetujui: hijau dengan icon lock
  - Dikembalikan: merah
- [ ] Jika locked=true, tampilkan icon lock dan tooltip "Terkunci Permanen"
- [ ] Responsive styling

**Files:**
- `frontend/src/components/shared/PresensiStatusBadge.tsx`

---

### [FE-07] Hook: usePresensiPermissions
**Requirements:** FR-RPA-039, semua conditional button requirements  
**Dependencies:** None  
**Estimasi:** 45 menit

**Deskripsi:**
Buat custom hook untuk menentukan permission berdasarkan status rekap.

**Acceptance Criteria:**
- [ ] Hook dibuat: `frontend/src/hooks/usePresensiPermissions.ts`
- [ ] Input: `report: PresensiReport`, `role: string`
- [ ] Output: object dengan flags:
  - `canEdit`: boolean (Draft atau Dikembalikan)
  - `canImport`: boolean (Draft atau Dikembalikan)
  - `canSubmit`: boolean (Draft atau Dikembalikan dengan data > 0)
  - `canCancel`: boolean (Diajukan dan PJ belum putuskan)
  - `canDelete`: boolean (Draft)
  - `canApprove`: boolean (Diajukan, untuk PJ)
  - `canReturn`: boolean (Diajukan, untuk PJ)
  - `isLocked`: boolean (Disetujui)
  - `lockMessage`: string | null
- [ ] Unit test dengan React Testing Library

**Files:**
- `frontend/src/hooks/usePresensiPermissions.ts`
- `frontend/src/hooks/__tests__/usePresensiPermissions.test.ts`

---

## PHASE 7: FRONTEND PAGES - KEPEGAWAIAN (Week 3, Day 1-2)

### [FE-08] Page: PresensiPage dengan Tab Dosen/Tendik
**Requirements:** FR-RPA-001, FR-RPA-009, semua tampilan list requirements  
**Dependencies:** FE-01, FE-04, FE-06, FE-07  
**Estimasi:** 3 jam

**Deskripsi:**
Revisi halaman `/kepegawaian/presensi` dengan tab terpisah untuk Dosen dan Tendik.

**Acceptance Criteria:**
- [ ] File page updated: `frontend/src/pages/kepegawaian/PresensiPage.tsx`
- [ ] UI dengan TabBar: "Presensi Dosen" dan "Presensi Tendik"
- [ ] Setiap tab punya:
  - Filter periode (dropdown bulan)
  - Button "Impor Presensi Dosen/Tendik" sesuai tab
  - List rekap dengan status badge
  - Card/table dengan kolom: Periode, Jumlah Pegawai, Status, Tanggal Diajukan, Aksi
- [ ] Conditional buttons berdasarkan `usePresensiPermissions`:
  - Draft: Edit, Impor Ulang, Ajukan, Hapus
  - Diajukan: Batalkan Pengajuan
  - Dikembalikan: Edit, Impor Ulang, Ajukan + Alert box dengan alasan
  - Disetujui: Badge Terkunci, semua button hidden, readonly mode
- [ ] Klik button Impor → open `ModalImporPresensi`
- [ ] Loading state, empty state

**Files:**
- `frontend/src/pages/kepegawaian/PresensiPage.tsx`

---

### [FE-09] Page: PresensiDetailPage dengan Tabel Pegawai
**Requirements:** FR-RPA-017, FR-RPA-018, semua detail view requirements  
**Dependencies:** FE-02, FE-05, FE-06, FE-07  
**Estimasi:** 2.5 jam

**Deskripsi:**
Buat page detail rekap presensi dengan tabel per pegawai dan button edit per baris.

**Acceptance Criteria:**
- [ ] File page dibuat: `frontend/src/pages/kepegawaian/PresensiDetailPage.tsx`
- [ ] Route ditambahkan: `/kepegawaian/presensi/:reportId`
- [ ] UI dengan header: Periode, Jenis, Status Badge, Button Aksi (Ajukan/Batalkan/Hapus)
- [ ] Tabel pegawai dengan kolom:
  - NIP, Nama
  - Hari Kerja, Hadir, Tidak Hadir, Cuti, Alfa
  - Jam Masuk, Jam Pulang, Menit Terlambat, Menit Pulang Cepat (hanya jika Tendik)
  - Status Validasi
  - Alasan Koreksi (jika ada)
  - Button Edit (jika canEdit)
- [ ] Klik Edit → open `ModalEditPresensi`
- [ ] Conditional rendering berdasarkan permission
- [ ] Loading state

**Files:**
- `frontend/src/pages/kepegawaian/PresensiDetailPage.tsx`
- `frontend/src/routes/index.tsx` (tambahkan route)

---

### [FE-10] Component: ModalAjukanPresensi dengan Konfirmasi
**Requirements:** FR-RPA-026  
**Dependencies:** FE-02  
**Estimasi:** 45 menit

**Deskripsi:**
Buat modal konfirmasi untuk ajukan rekap ke PJ Unit.

**Acceptance Criteria:**
- [ ] Component dibuat: `frontend/src/components/kepegawaian/ModalAjukanPresensi.tsx`
- [ ] Props: `open`, `onClose`, `reportId`, `onSuccess`
- [ ] UI: Pesan konfirmasi "Data akan diajukan ke PJ Unit dan tidak dapat diedit hingga PJ memberikan keputusan. Lanjutkan?"
- [ ] Button "Ya, Ajukan" (primary) dan "Batal"
- [ ] Submit ke API ajukan
- [ ] Show toast sukses/error
- [ ] Loading state

**Files:**
- `frontend/src/components/kepegawaian/ModalAjukanPresensi.tsx`

---

### [FE-11] Component: ModalBatalkanPengajuan dengan Konfirmasi
**Requirements:** FR-RPA-028  
**Dependencies:** FE-02  
**Estimasi:** 30 menit

**Deskripsi:**
Buat modal konfirmasi untuk batalkan pengajuan rekap.

**Acceptance Criteria:**
- [ ] Component dibuat: `frontend/src/components/kepegawaian/ModalBatalkanPengajuan.tsx`
- [ ] Props: `open`, `onClose`, `reportId`, `onSuccess`
- [ ] UI: Pesan konfirmasi "Batalkan pengajuan rekap presensi?"
- [ ] Button "Ya, Batalkan" (destructive) dan "Batal"
- [ ] Submit ke API batalkan
- [ ] Show toast sukses/error
- [ ] Loading state

**Files:**
- `frontend/src/components/kepegawaian/ModalBatalkanPengajuan.tsx`

---

### [FE-12] Component: AlertDikembalikan dengan Alasan
**Requirements:** FR-RPA-056  
**Dependencies:** None  
**Estimasi:** 30 menit

**Deskripsi:**
Buat component alert box untuk menampilkan alasan pengembalian dari PJ.

**Acceptance Criteria:**
- [ ] Component dibuat: `frontend/src/components/kepegawaian/AlertDikembalikan.tsx`
- [ ] Props: `alasan: string`
- [ ] UI: Alert box merah dengan icon warning
- [ ] Text: "Rekap dikembalikan oleh PJ Unit dengan alasan: {alasan}"
- [ ] Styling dengan border merah, background merah muda

**Files:**
- `frontend/src/components/kepegawaian/AlertDikembalikan.tsx`

---

## PHASE 8: FRONTEND PAGES - PJ UNIT (Week 3, Day 2-3)

### [FE-13] Page: PJ ApprovalPresensiPage dengan Filter
**Requirements:** FR-RPA-032  
**Dependencies:** FE-03, FE-06  
**Estimasi:** 2.5 jam

**Deskripsi:**
Revisi halaman `/pj-unit/approval-presensi` dengan filter dan list rekap.

**Acceptance Criteria:**
- [ ] File page updated: `frontend/src/pages/pj-unit/ApprovalPresensiPage.tsx`
- [ ] UI dengan filter:
  - Status: Semua, Menunggu, Disetujui, Dikembalikan (tabs atau dropdown)
  - Jenis: Semua, Dosen, Tendik
  - Periode: Dropdown bulan
- [ ] Stats cards: Menunggu Persetujuan, Disetujui, Dikembalikan
- [ ] List card rekap dengan info: Periode, Jenis, Jumlah Pegawai, Status, Tanggal Diajukan
- [ ] Button "Lihat Detail" per card
- [ ] Loading state, empty state
- [ ] Mobile responsive

**Files:**
- `frontend/src/pages/pj-unit/ApprovalPresensiPage.tsx`

---

### [FE-14] Page: PJ DetailApprovalPresensiPage dengan 2 Mode Lihat
**Requirements:** FR-RPA-033, FR-RPA-034  
**Dependencies:** FE-03, FE-06  
**Estimasi:** 3 jam

**Deskripsi:**
Buat page detail approval dengan toggle mode Ringkasan vs Detail Per Baris.

**Acceptance Criteria:**
- [ ] File page dibuat: `frontend/src/pages/pj-unit/DetailApprovalPresensiPage.tsx`
- [ ] Route ditambahkan: `/pj-unit/approval-presensi/:id`
- [ ] UI dengan header: Periode, Jenis, Status Badge
- [ ] Toggle mode: "Ringkasan" dan "Detail Per Baris" (tabs atau segmented control)
- [ ] **Mode Ringkasan:**
  - Card statistik: Total pegawai, Rata-rata hari kerja, Rata-rata hadir
  - Highlight: Pegawai dengan kehadiran < 50% (tabel kecil dengan highlight merah)
  - Highlight: Pegawai dengan keterlambatan > 10 kali (khusus tendik, highlight kuning)
- [ ] **Mode Detail:**
  - Tabel lengkap semua pegawai dengan kolom:
    - NIP, Nama, Hari Kerja, Hadir, Tidak Hadir, Cuti, Alfa
    - Jam Masuk, Jam Pulang, Menit Terlambat, Menit Pulang Cepat (khusus tendik)
    - Status Validasi, Alasan Koreksi
  - Searchable, sortable, pagination
- [ ] Sticky action bar di bottom (jika status Diajukan):
  - Button "Setujui" (hijau)
  - Button "Kembalikan" (merah)
- [ ] Loading state

**Files:**
- `frontend/src/pages/pj-unit/DetailApprovalPresensiPage.tsx`
- `frontend/src/routes/index.tsx` (tambahkan route)

---

### [FE-15] Component: ModalSetujuiPresensi dengan Warning
**Requirements:** FR-RPA-035  
**Dependencies:** FE-03  
**Estimasi:** 1 jam

**Deskripsi:**
Buat modal konfirmasi setujui dengan warning locking permanen.

**Acceptance Criteria:**
- [ ] Component dibuat: `frontend/src/components/pj-unit/ModalSetujuiPresensi.tsx`
- [ ] Props: `open`, `onClose`, `report`, `onSuccess`
- [ ] UI: Warning box dengan icon alert
  - Text: "Data akan terkunci permanen dan tidak dapat diubah lagi oleh siapa pun termasuk UPT Remunerasi. Lanjutkan?"
  - List dampak persetujuan
- [ ] Textarea catatan approval (opsional)
- [ ] Button "Ya, Setujui dan Kunci" (hijau, bold) dan "Batal"
- [ ] Submit ke API setujui
- [ ] Show toast sukses/error
- [ ] Loading state dengan disable button

**Files:**
- `frontend/src/components/pj-unit/ModalSetujuiPresensi.tsx`

---

### [FE-16] Component: ModalKembalikanPresensi dengan Form Alasan
**Requirements:** FR-RPA-036, FR-RPA-037  
**Dependencies:** FE-03  
**Estimasi:** 1 jam

**Deskripsi:**
Buat modal form kembalikan dengan alasan wajib.

**Acceptance Criteria:**
- [ ] Component dibuat: `frontend/src/components/pj-unit/ModalKembalikanPresensi.tsx`
- [ ] Props: `open`, `onClose`, `reportId`, `onSuccess`
- [ ] UI: Form dengan textarea alasan (wajib, min 10 karakter)
- [ ] Label: "Alasan Dikembalikan *" dengan text merah
- [ ] Helper text: "Alasan akan dikirim ke Bidang Kepegawaian untuk perbaikan usulan"
- [ ] Character counter: "0/10 karakter minimum"
- [ ] Button "Kembalikan" (merah, disabled jika < 10 char) dan "Batal"
- [ ] Validasi frontend: alasan min 10 karakter
- [ ] Submit ke API kembalikan
- [ ] Show toast sukses/error
- [ ] Loading state

**Files:**
- `frontend/src/components/pj-unit/ModalKembalikanPresensi.tsx`

---

## PHASE 9: FRONTEND PAGES - VERIFIKATOR & UPT (Week 3, Day 3)

### [FE-17] Page: Verifikator PresensiAuditPage (Read-Only)
**Requirements:** FR-RPA-046  
**Dependencies:** FE-06  
**Estimasi:** 1.5 jam

**Deskripsi:**
Buat page read-only untuk Verifikator melihat audit log presensi yang disetujui.

**Acceptance Criteria:**
- [ ] File page dibuat: `frontend/src/pages/verifikator/PresensiAuditPage.tsx`
- [ ] Route ditambahkan: `/verifikator/presensi`
- [ ] UI dengan filter:
  - Unit: Dropdown semua unit (tidak difilter)
  - Periode: Dropdown bulan
  - Jenis: Dosen, Tendik
- [ ] Badge "Audit Log" atau "Read-Only" di header
- [ ] List rekap dengan status "Disetujui" only
- [ ] Kolom: Unit, Periode, Jenis, Jumlah Pegawai, Tanggal Disetujui, Disetujui Oleh
- [ ] Button "Lihat Detail" → redirect ke page detail readonly
- [ ] No action buttons (edit, ajukan, setujui, dll)
- [ ] Loading state, empty state

**Files:**
- `frontend/src/pages/verifikator/PresensiAuditPage.tsx`
- `frontend/src/routes/index.tsx` (tambahkan route)

---

### [FE-18] Page: UPT PresensiAuditPage (Read-Only)
**Requirements:** FR-RPA-046  
**Dependencies:** FE-06, FE-17  
**Estimasi:** 30 menit

**Deskripsi:**
Buat page identik dengan Verifikator untuk UPT Remunerasi.

**Acceptance Criteria:**
- [ ] File page dibuat: `frontend/src/pages/upt-remunerasi/PresensiAuditPage.tsx`
- [ ] Route ditambahkan: `/upt-remunerasi/presensi`
- [ ] Logic identik dengan FE-17
- [ ] API endpoint `/api/upt-remunerasi/presensi` (atau reuse verifikator endpoint)

**Files:**
- `frontend/src/pages/upt-remunerasi/PresensiAuditPage.tsx`
- `frontend/src/routes/index.tsx` (tambahkan route)

---

## PHASE 10: INTEGRATION & TESTING (Week 3, Day 4-5)

### [FE-19] Integration: Update Navigation & Routes
**Requirements:** Semua page requirements  
**Dependencies:** FE-08 sampai FE-18  
**Estimasi:** 1 jam

**Deskripsi:**
Update navigation menu dan route configuration untuk semua page baru.

**Acceptance Criteria:**
- [ ] File routes updated: `frontend/src/routes/index.tsx`
- [ ] Semua route baru ditambahkan dengan auth guard sesuai role
- [ ] Navigation menu Kepegawaian: link ke "Presensi" (dengan badge jumlah menunggu)
- [ ] Navigation menu PJ Unit: link ke "Approval Presensi" (dengan badge jumlah menunggu)
- [ ] Navigation menu Verifikator: link ke "Audit Presensi"
- [ ] Navigation menu UPT: link ke "Audit Presensi"
- [ ] 404 page handling
- [ ] Loading skeleton saat navigate

**Files:**
- `frontend/src/routes/index.tsx`
- `frontend/src/components/layout/Navigation.tsx` (atau yang sesuai)

---

### [FE-20] Integration: Notifikasi System
**Requirements:** FR-RPA-054 sampai FR-RPA-056  
**Dependencies:** BE-10, semua FE pages  
**Estimasi:** 1.5 jam

**Deskripsi:**
Pastikan notifikasi system bekerja untuk semua event presensi.

**Acceptance Criteria:**
- [ ] Notifikasi muncul di bell icon saat ada rekap diajukan (untuk PJ)
- [ ] Notifikasi muncul saat rekap disetujui (untuk Kepegawaian)
- [ ] Notifikasi muncul saat rekap dikembalikan (untuk Kepegawaian)
- [ ] Click notifikasi redirect ke page detail rekap
- [ ] Badge count di navigation menu
- [ ] Real-time update (jika ada websocket, atau polling)

**Files:**
- `frontend/src/components/layout/NotificationBell.tsx` (atau yang sesuai)
- `frontend/src/hooks/useNotifications.ts`

---

### [BE-21] End-to-End Test: Full Workflow
**Requirements:** Semua FR-RPA-*  
**Dependencies:** Semua BE & FE tasks  
**Estimasi:** 3 jam

**Deskripsi:**
Buat end-to-end test untuk full workflow dari impor sampai disetujui.

**Acceptance Criteria:**
- [ ] File test dibuat: `backend/tests/Feature/PresensiFullWorkflowTest.php`
- [ ] Test scenario:
  1. Kepegawaian impor presensi dosen → status Draft
  2. Kepegawaian edit 1 baris → alasan koreksi tersimpan
  3. Kepegawaian ajukan ke PJ → status Diajukan, notifikasi ke PJ
  4. PJ lihat detail → data terlihat
  5. PJ kembalikan dengan alasan → status Dikembalikan, notifikasi ke Kepegawaian
  6. Kepegawaian edit lagi → data berubah
  7. Kepegawaian ajukan ulang → status Diajukan
  8. PJ setujui → status Disetujui, siap_perhitungan=true
  9. Kepegawaian coba edit → 403 Forbidden
  10. Modul P1 baca data → data terbaca dengan benar
- [ ] Semua assertion pass
- [ ] Test cleanup (rollback DB setelah test)

**Files:**
- `backend/tests/Feature/PresensiFullWorkflowTest.php`

---

### [BE-22] Database Seeder: Sample Data Presensi
**Requirements:** Testing & Demo  
**Dependencies:** BE-01, BE-02, BE-03  
**Estimasi:** 1.5 jam

**Deskripsi:**
Buat seeder untuk generate sample data presensi dosen dan tendik untuk testing dan demo.

**Acceptance Criteria:**
- [ ] File seeder dibuat: `backend/database/seeders/PresensiSampleSeeder.php`
- [ ] Generate 2 rekap untuk tiap unit:
  - 1 rekap dosen periode bulan lalu (status: Disetujui)
  - 1 rekap tendik periode bulan ini (status: Draft)
- [ ] Tiap rekap punya 20-30 baris presensi_bulanan dengan data random realistis
- [ ] Tendik punya jam_masuk, jam_pulang, menit_terlambat, menit_pulang_cepat
- [ ] Seed parameter jam kerja standar di parameter_remunerasi
- [ ] Bisa run dengan `php artisan db:seed --class=PresensiSampleSeeder`
- [ ] Idempotent (bisa run berulang kali tanpa duplikat)

**Files:**
- `backend/database/seeders/PresensiSampleSeeder.php`

---

### [QA-01] Manual Testing Checklist
**Requirements:** Semua FR-RPA-*, semua skenario negatif  
**Dependencies:** Semua tasks  
**Estimasi:** 4 jam

**Deskripsi:**
Lakukan manual testing mengikuti checklist lengkap untuk semua fitur dan edge cases.

**Acceptance Criteria:**
- [ ] Checklist dibuat: `.kiro/specs/revisi-presensi-approval/testing-checklist.md`
- [ ] Test semua happy path scenario
- [ ] Test semua skenario negatif (FR-RPA-057 sampai FR-RPA-064)
- [ ] Test permission & access control (Kepegawaian vs PJ vs Verifikator)
- [ ] Test locking permanen (tidak bisa edit/delete setelah disetujui)
- [ ] Test responsive UI di mobile
- [ ] Test error handling (network error, validation error, dll)
- [ ] Test notifikasi
- [ ] Test audit log
- [ ] Bug report jika ada issue

**Files:**
- `.kiro/specs/revisi-presensi-approval/testing-checklist.md`
- `.kiro/specs/revisi-presensi-approval/bug-report.md` (jika ada)

---

### [DOC-01] Documentation: User Guide
**Requirements:** Training & onboarding  
**Dependencies:** Semua tasks selesai  
**Estimasi:** 2 jam

**Deskripsi:**
Buat user guide lengkap dengan screenshot untuk Kepegawaian dan PJ Unit.

**Acceptance Criteria:**
- [ ] File documentation dibuat: `.kiro/specs/revisi-presensi-approval/user-guide.md`
- [ ] Section untuk Kepegawaian:
  - Cara impor presensi dosen
  - Cara impor presensi tendik
  - Cara edit baris presensi
  - Cara ajukan ke PJ
  - Cara batalkan pengajuan
  - Cara hapus rekap draft
  - Penjelasan status rekap
- [ ] Section untuk PJ Unit:
  - Cara melihat rekap menunggu approval
  - Cara lihat detail (2 mode)
  - Cara setujui rekap
  - Cara kembalikan rekap dengan alasan
  - Dampak persetujuan (locking permanen)
- [ ] Screenshot untuk setiap step (atau placeholder untuk screenshot nanti)
- [ ] FAQ section

**Files:**
- `.kiro/specs/revisi-presensi-approval/user-guide.md`

---

## DEPENDENCY GRAPH

```
BE-01, BE-02, BE-03 (Migrations) → BE-04, BE-05 (Models)
↓
BE-06 (Calculation Service)
BE-07 (Import Parser) → BE-08 (Import Validator) → BE-09 (Import Saver)
BE-10 (Status Service)
↓
BE-11 (Lock Middleware) → BE-12 (Controller Helpers)
↓
BE-13 (Impor Dosen) → BE-14 (Impor Tendik)
BE-15 (Edit Presensi)
BE-16 (Ajukan/Batalkan)
BE-17 (Hapus Draft)
BE-18 (PJ List/Detail) → BE-19 (PJ Setujui/Kembalikan)
BE-20 (Integration P1)
↓
FE-01 (Service Import) → FE-04 (Modal Impor)
FE-02 (Service Edit/Status) → FE-05 (Modal Edit), FE-10 (Modal Ajukan), FE-11 (Modal Batalkan)
FE-03 (Service PJ) → FE-15 (Modal Setujui), FE-16 (Modal Kembalikan)
FE-06 (Badge), FE-07 (Hook Permissions)
↓
FE-08 (Kepegawaian Page), FE-09 (Detail Page)
FE-12 (Alert Dikembalikan)
FE-13 (PJ List Page), FE-14 (PJ Detail Page)
FE-17 (Verifikator Page), FE-18 (UPT Page)
↓
FE-19 (Navigation), FE-20 (Notifikasi)
↓
BE-21 (E2E Test), BE-22 (Seeder), QA-01 (Manual Test), DOC-01 (User Guide)
```

---

## ESTIMASI TOTAL

| Phase | Backend | Frontend | QA/Doc | Total |
|-------|---------|----------|--------|-------|
| 1: DB & Models | 2.5 jam | - | - | 2.5 jam |
| 2: Services | 11.5 jam | - | - | 11.5 jam |
| 3: Middleware | 2 jam | - | - | 2 jam |
| 4: Controllers | 14 jam | - | - | 14 jam |
| 5: FE Services | - | 3.5 jam | - | 3.5 jam |
| 6: FE Components | - | 6.75 jam | - | 6.75 jam |
| 7: FE Kepegawaian | - | 7.25 jam | - | 7.25 jam |
| 8: FE PJ Unit | - | 7.5 jam | - | 7.5 jam |
| 9: FE Verif/UPT | - | 2 jam | - | 2 jam |
| 10: Integration | - | 2.5 jam | 9 jam | 11.5 jam |
| **TOTAL** | **30 jam** | **29.5 jam** | **9 jam** | **68.5 jam** |

**Estimasi Waktu:** 68.5 jam ≈ **9 hari kerja** (8 jam/hari) atau **~2 minggu** dengan margin

---

**STATUS:** Tasks DRAFT lengkap. Menunggu review dan persetujuan sebelum mulai implementasi.

**CATATAN PENTING:**
- Setiap task harus di-test mandiri sebelum lanjut ke task berikutnya
- Ikuti dependency graph, jangan skip task
- Commit setelah setiap task selesai dengan pesan commit yang jelas
- Buat PR setelah setiap phase selesai untuk review
- Update tasks.md jika ada perubahan atau temuan baru saat implementasi
