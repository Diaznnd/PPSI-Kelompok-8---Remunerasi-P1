# Design: Revisi Presensi Approval

**Spec ID:** revisi-presensi-approval  
**Versi:** 1.0  
**Tanggal:** 9 Desember 2026  
**Status:** Draft - Menunggu Persetujuan

---

## 1. PERUBAHAN DATABASE

### 1.1 Migration: Add Fields to presensi_report

**File:** `backend/database/migrations/YYYY_MM_DD_HHMMSS_add_jenis_pegawai_to_presensi_report.php`

```php
Schema::table('presensi_report', function (Blueprint $table) {
    // Tambah field jenis pegawai
    $table->enum('jenis_pegawai', ['dosen', 'tendik'])
        ->after('periode')
        ->nullable()
        ->comment('Jenis pegawai dalam rekap: dosen atau tendik');
    
    // Tambah field untuk kembalikan (bukan tolak)
    $table->string('dikembalikan_by_nip', 30)->nullable()->after('approved_at');
    $table->foreign('dikembalikan_by_nip')->references('NIP')->on('pegawai')->nullOnDelete();
    $table->timestamp('dikembalikan_at')->nullable()->after('dikembalikan_by_nip');
    $table->text('catatan_dikembalikan')->nullable()->after('dikembalikan_at');
    
    // Tambah field untuk batalkan pengajuan
    $table->string('dibatalkan_by_nip', 30)->nullable()->after('catatan_dikembalikan');
    $table->foreign('dibatalkan_by_nip')->references('NIP')->on('pegawai')->nullOnDelete();
    $table->timestamp('dibatalkan_at')->nullable()->after('dibatalkan_by_nip');
    
    // Tambah field untuk ajukan
    $table->string('diajukan_by_nip', 30)->nullable()->after('dibatalkan_at');
    $table->foreign('diajukan_by_nip')->references('NIP')->on('pegawai')->nullOnDelete();
    $table->timestamp('diajukan_at')->nullable()->after('diajukan_by_nip');
});

// Update enum status_approval
DB::statement("ALTER TABLE presensi_report MODIFY COLUMN status_approval ENUM('draft', 'diajukan', 'disetujui', 'dikembalikan') DEFAULT 'draft'");
```

**Penjelasan:**
- `jenis_pegawai`: Untuk membedakan rekap dosen vs tendik (satu rekap hanya satu jenis)
- `dikembalikan_*`: PJ kembalikan dengan alasan (bukan tolak)
- `dibatalkan_*`: Kepegawaian batalkan pengajuan sebelum PJ putuskan
- `diajukan_*`: Track siapa dan kapan ajukan ke PJ
- Status approval diubah: `menunggu_approval` → `diajukan`, `ditolak` → `dikembalikan`

---

### 1.2 Migration: Add Jam Masuk/Pulang to presensi_bulanan

**File:** `backend/database/migrations/YYYY_MM_DD_HHMMSS_add_jam_to_presensi_bulanan.php`

```php
Schema::table('presensi_bulanan', function (Blueprint $table) {
    // Jam masuk/pulang untuk tendik (nullable karena dosen tidak pakai)
    $table->time('jam_masuk')->nullable()->after('alfa');
    $table->time('jam_pulang')->nullable()->after('jam_masuk');
    
    // Menit terlambat dan pulang cepat (dihitung otomatis untuk tendik)
    $table->integer('menit_terlambat')->default(0)->after('jam_pulang');
    $table->integer('menit_pulang_cepat')->default(0)->after('menit_terlambat');
});
```

**Penjelasan:**
- `jam_masuk`, `jam_pulang`: Nullable, hanya diisi untuk tendik
- `menit_terlambat`: Dihitung otomatis saat jam masuk > 07:30
- `menit_pulang_cepat`: Dihitung otomatis saat jam pulang < 16:00

---

### 1.3 Migration: Add Jam Kerja Params to parameter_remunerasi

**File:** `backend/database/migrations/YYYY_MM_DD_HHMMSS_add_jam_kerja_to_parameter_remunerasi.php`

```php
Schema::table('parameter_remunerasi', function (Blueprint $table) {
    // Jam kerja standar untuk tendik
    $table->time('jam_kerja_masuk')->default('07:30:00')->after('updated_at');
    $table->time('jam_kerja_pulang')->default('16:00:00')->after('jam_kerja_masuk');
    
    // Toleransi keterlambatan (tidak dipakai untuk perhitungan, hanya untuk warning UI)
    $table->integer('toleransi_terlambat_menit')->default(0)->after('jam_kerja_pulang')
        ->comment('Toleransi menit untuk warning UI (tidak mempengaruhi perhitungan potongan)');
    $table->integer('toleransi_pulang_cepat_menit')->default(0)->after('toleransi_terlambat_menit')
        ->comment('Toleransi menit untuk warning UI (tidak mempengaruhi perhitungan potongan)');
});
```

**Penjelasan:**
- Jam kerja standar disimpan di parameter, bukan hardcode
- Toleransi hanya untuk UI warning, tidak mempengaruhi perhitungan potongan P1

---

### 1.4 Update Model: PresensiReport

**File:** `backend/app/Models/PresensiReport.php`

```php
protected $fillable = [
    // ... existing fields ...
    'jenis_pegawai', // TAMBAH
    'dikembalikan_by_nip', 'dikembalikan_at', 'catatan_dikembalikan', // TAMBAH
    'dibatalkan_by_nip', 'dibatalkan_at', // TAMBAH
    'diajukan_by_nip', 'diajukan_at', // TAMBAH
];

protected $casts = [
    // ... existing casts ...
    'diajukan_at' => 'datetime',
    'dikembalikan_at' => 'datetime',
    'dibatalkan_at' => 'datetime',
];

// New relations
public function pengembalikan(): BelongsTo
{
    return $this->belongsTo(Pegawai::class, 'dikembalikan_by_nip', 'NIP');
}

public function pembatal(): BelongsTo
{
    return $this->belongsTo(Pegawai::class, 'dibatalkan_by_nip', 'NIP');
}

public function pengaju(): BelongsTo
{
    return $this->belongsTo(Pegawai::class, 'diajukan_by_nip', 'NIP');
}

// Helper method: cek apakah data terkunci
public function isLocked(): bool
{
    return $this->status_approval === 'disetujui';
}

// Helper method: cek apakah bisa diajukan
public function canBeSubmitted(): bool
{
    return in_array($this->status_approval, ['draft', 'dikembalikan']) 
        && $this->jumlah_valid > 0;
}

// Helper method: cek apakah bisa dibatalkan
public function canBeCancelled(): bool
{
    return $this->status_approval === 'diajukan' 
        && is_null($this->approved_at) 
        && is_null($this->dikembalikan_at);
}
```

---

### 1.5 Update Model: PresensiBulanan

**File:** `backend/app/Models/PresensiBulanan.php`

```php
protected $fillable = [
    // ... existing fields ...
    'jam_masuk', 'jam_pulang', // TAMBAH
    'menit_terlambat', 'menit_pulang_cepat', // TAMBAH
];

protected $casts = [
    // ... existing casts ...
    'jam_masuk' => 'datetime:H:i',
    'jam_pulang' => 'datetime:H:i',
];
```

---

## 2. DIAGRAM STATUS FLOW

### 2.1 Status Flow Rekap Presensi

```mermaid
stateDiagram-v2
    [*] --> Draft: Impor pertama kali
    
    Draft --> Diajukan: Kepegawaian ajukan ke PJ
    Draft --> [*]: Kepegawaian hapus rekap
    
    Diajukan --> Draft: Kepegawaian batalkan (sebelum PJ putuskan)
    Diajukan --> Disetujui: PJ setujui
    Diajukan --> Dikembalikan: PJ kembalikan dengan alasan
    
    Dikembalikan --> Diajukan: Kepegawaian edit & ajukan ulang
    Dikembalikan --> Draft: Kepegawaian impor ulang
    
    Disetujui --> [*]: LOCKED PERMANEN (no edit, no delete)
    
    note right of Draft
        • Bisa impor ulang
        • Bisa edit manual
        • Bisa hapus rekap
        • Bisa ajukan ke PJ
    end note
    
    note right of Diajukan
        • Tidak bisa edit
        • Bisa batalkan (sebelum PJ putuskan)
    end note
    
    note right of Dikembalikan
        • Bisa impor ulang
        • Bisa edit manual
        • Bisa ajukan ulang
    end note
    
    note right of Disetujui
        • LOCKED PERMANEN
        • No edit by anyone
        • No delete by anyone
        • Siap untuk perhitungan P1
    end note
```

---

### 2.2 Activity Flow: Impor Presensi

```mermaid
flowchart TD
    Start([Kepegawaian: Pilih Impor Dosen/Tendik]) --> ChoosePeriod[Pilih Periode Bulan]
    ChoosePeriod --> CheckExisting{Rekap sudah ada?}
    
    CheckExisting -->|Tidak| Upload[Upload File Excel/CSV]
    CheckExisting -->|Ya, status Draft/Dikembalikan| ChooseMode{Pilih Mode Impor}
    CheckExisting -->|Ya, status Diajukan/Disetujui| Error403[Error: Tidak bisa impor ulang]
    
    ChooseMode -->|Replace All| Upload
    ChooseMode -->|Merge/Update| Upload
    
    Upload --> Parse[Parse kolom & mapping status]
    Parse --> ValidateRows[Validasi setiap baris]
    
    ValidateRows --> CheckNIP{NIP valid?}
    CheckNIP -->|Tidak| MarkFailed[Tambah ke baris gagal]
    CheckNIP -->|Ya| CheckJenis{Jenis sesuai?}
    
    CheckJenis -->|Tidak| MarkFailed
    CheckJenis -->|Ya| SaveValid[Simpan ke presensi_bulanan]
    
    SaveValid --> MoreRows{Ada baris lagi?}
    MarkFailed --> MoreRows
    
    MoreRows -->|Ya| ValidateRows
    MoreRows -->|Tidak| SaveReport[Simpan/update presensi_report]
    
    SaveReport --> AuditLog[Catat audit log]
    AuditLog --> ShowResult[Tampilkan ringkasan hasil]
    
    ShowResult --> HasErrors{Ada baris gagal?}
    HasErrors -->|Ya| ShowErrorList[Tampilkan daftar error + tombol download]
    HasErrors -->|Tidak| Success[Status: Draft, siap diajukan]
    
    ShowErrorList --> Success
    Success --> End([Selesai])
    Error403 --> End
```

---

### 2.3 Activity Flow: Edit Manual & Ajukan

```mermaid
flowchart TD
    Start([Kepegawaian: Lihat Daftar Presensi]) --> CheckStatus{Status rekap?}
    
    CheckStatus -->|Draft/Dikembalikan| ShowEditButton[Tampilkan tombol Edit per baris]
    CheckStatus -->|Diajukan| ShowCancelButton[Tampilkan tombol Batalkan Pengajuan]
    CheckStatus -->|Disetujui| ShowLocked[Tampilkan badge Terkunci + readonly]
    
    ShowEditButton --> ClickEdit{User klik Edit?}
    ClickEdit -->|Ya| ShowFormModal[Tampilkan form edit modal]
    ClickEdit -->|Tidak| ClickSubmit{User klik Ajukan?}
    
    ShowFormModal --> EditFields[User edit field: hari kerja, hadir, cuti, jam, dll]
    EditFields --> FillReason[User isi alasan koreksi wajib]
    FillReason --> Validate[Validasi form]
    
    Validate --> ValidOK{Valid?}
    ValidOK -->|Tidak| ShowError[Tampilkan error]
    ValidOK -->|Ya| SaveChanges[Simpan perubahan ke DB]
    
    SaveChanges --> CalcTerlambat{Jenis tendik & ada jam?}
    CalcTerlambat -->|Ya| HitungMenit[Hitung menit_terlambat & pulang_cepat]
    CalcTerlambat -->|Tidak| AuditEdit[Catat audit log edit]
    
    HitungMenit --> AuditEdit
    AuditEdit --> CloseModal[Tutup modal & refresh list]
    CloseModal --> ShowEditButton
    
    ClickSubmit -->|Ya| ConfirmSubmit[Konfirmasi: Data akan diajukan ke PJ?]
    ClickSubmit -->|Tidak| End
    
    ConfirmSubmit --> CheckMinData{Ada minimal 1 pegawai?}
    CheckMinData -->|Tidak| ErrorEmpty[Error: Harus ada data pegawai]
    CheckMinData -->|Ya| UpdateStatus[Update status_approval = diajukan]
    
    UpdateStatus --> SetTimestamp[Set diajukan_at & diajukan_by_nip]
    SetTimestamp --> AuditSubmit[Catat audit log ajukan]
    AuditSubmit --> SendNotif[Kirim notifikasi ke PJ Unit]
    SendNotif --> Success[Sukses: Rekap diajukan]
    
    ShowCancelButton --> ClickCancel{User klik Batalkan?}
    ClickCancel -->|Ya| ConfirmCancel[Konfirmasi: Batalkan pengajuan?]
    ClickCancel -->|Tidak| End
    
    ConfirmCancel --> CheckNotDecided{PJ belum putuskan?}
    CheckNotDecided -->|Tidak| Error403Cancel[Error: PJ sudah putuskan]
    CheckNotDecided -->|Ya| RevertStatus[Update status_approval = draft]
    
    RevertStatus --> SetCancelTimestamp[Set dibatalkan_at & dibatalkan_by_nip]
    SetCancelTimestamp --> AuditCancel[Catat audit log batalkan]
    AuditCancel --> SuccessCancel[Sukses: Pengajuan dibatalkan]
    
    ShowLocked --> End([Selesai])
    Success --> End
    SuccessCancel --> End
    ShowError --> ShowFormModal
    ErrorEmpty --> End
    Error403Cancel --> End
```

---

### 2.4 Activity Flow: PJ Setujui/Kembalikan

```mermaid
flowchart TD
    Start([PJ Unit: Lihat Daftar Rekap]) --> FilterUnit[Filter hanya unit PJ sendiri]
    FilterUnit --> ShowList[Tampilkan list rekap status Diajukan]
    
    ShowList --> ClickDetail{PJ klik Detail?}
    ClickDetail -->|Ya| ShowDetail[Tampilkan detail rekap]
    ClickDetail -->|Tidak| End
    
    ShowDetail --> ChooseMode{PJ pilih mode lihat}
    ChooseMode -->|Ringkasan| ShowSummary[Tampilkan statistik ringkasan]
    ChooseMode -->|Detail Per Baris| ShowTable[Tampilkan tabel detail pegawai]
    
    ShowSummary --> ClickAction{PJ klik aksi?}
    ShowTable --> ClickAction
    
    ClickAction -->|Setujui| ConfirmApprove[Modal konfirmasi: Data akan terkunci permanen?]
    ClickAction -->|Kembalikan| ShowReturnForm[Modal form: Alasan wajib diisi]
    ClickAction -->|Tidak| End
    
    ConfirmApprove --> FillCatatanOptional[PJ isi catatan opsional]
    FillCatatanOptional --> ClickConfirmApprove{PJ konfirmasi?}
    
    ClickConfirmApprove -->|Ya| UpdateApprove[Update status = disetujui]
    ClickConfirmApprove -->|Tidak| End
    
    UpdateApprove --> SetApproveFields[Set approved_at, approved_by_nip, siap_perhitungan=true]
    SetApproveFields --> AuditApprove[Catat audit log setujui]
    AuditApprove --> NotifApprove[Kirim notifikasi ke Kepegawaian]
    NotifApprove --> SuccessApprove[Sukses: Rekap disetujui & terkunci]
    
    ShowReturnForm --> FillAlasan[PJ isi alasan min 10 karakter]
    FillAlasan --> ValidateAlasan{Alasan valid?}
    
    ValidateAlasan -->|Tidak| ErrorAlasan[Error: Alasan wajib min 10 karakter]
    ValidateAlasan -->|Ya| UpdateReturn[Update status = dikembalikan]
    
    UpdateReturn --> SetReturnFields[Set dikembalikan_at, dikembalikan_by_nip, catatan_dikembalikan]
    SetReturnFields --> AuditReturn[Catat audit log kembalikan]
    AuditReturn --> NotifReturn[Kirim notifikasi ke Kepegawaian dengan alasan]
    NotifReturn --> SuccessReturn[Sukses: Rekap dikembalikan]
    
    SuccessApprove --> End([Selesai])
    SuccessReturn --> End
    ErrorAlasan --> ShowReturnForm
```

---

## 3. ENDPOINT API

### 3.1 Kepegawaian: Impor Presensi

#### POST `/api/kepegawaian/presensi/impor-dosen`
**Role:** `peran:kepegawaian`  
**Request:**
```json
{
  "periode": "2026-11",  // Format: YYYY-MM
  "file": "<multipart/form-data>",  // .xlsx, .xls, .csv max 10MB
  "mode": "replace_all" | "merge_update"  // Jika rekap sudah ada
}
```
**Response 200:**
```json
{
  "status": "success",
  "message": "Impor presensi dosen berhasil",
  "data": {
    "report_id": 123,
    "periode": "2026-11",
    "jenis_pegawai": "dosen",
    "jumlah_valid": 45,
    "jumlah_gagal": 2,
    "baris_gagal": [
      {
        "index": 0,
        "baris": 10,
        "nip": "123456",
        "nama": "John Doe",
        "alasan": "NIP tidak terdaftar pada sistem"
      }
    ]
  }
}
```
**Response 403:** Jika rekap sudah diajukan/disetujui  
**Response 422:** Validasi error  
**Response 423:** Periode terkunci

**Implementasi:** FR-RPA-001 sampai FR-RPA-008

---

#### POST `/api/kepegawaian/presensi/impor-tendik`
**Role:** `peran:kepegawaian`  
**Request & Response:** Sama dengan impor dosen, kecuali `jenis_pegawai: "tendik"`

**Implementasi:** FR-RPA-009 sampai FR-RPA-016

---

### 3.2 Kepegawaian: Edit Manual

#### GET `/api/kepegawaian/presensi-bulanan/{id}`
**Role:** `peran:kepegawaian`  
**Response 200:**
```json
{
  "status": "success",
  "data": {
    "id": 456,
    "NIP": "199001012020011001",
    "nama": "Jane Doe",
    "hari_kerja": 22,
    "hadir": 20,
    "tidak_hadir": 1,
    "cuti_izin": 1,
    "cuti_sakit": 0,
    "izin": 1,
    "alfa": 0,
    "jam_masuk": "08:00",  // Nullable (untuk tendik)
    "jam_pulang": "16:30",
    "menit_terlambat": 30,
    "menit_pulang_cepat": 0,
    "dikoreksi": false,
    "alasan_koreksi": null,
    "can_edit": true  // false jika status Diajukan/Disetujui
  }
}
```

---

#### PUT `/api/kepegawaian/presensi-bulanan/{id}`
**Role:** `peran:kepegawaian`  
**Request:**
```json
{
  "hari_kerja": 22,
  "hadir": 21,
  "tidak_hadir": 0,
  "cuti_izin": 1,
  "cuti_sakit": 0,
  "izin": 1,
  "alfa": 0,
  "jam_masuk": "07:45",  // Optional (hanya untuk tendik)
  "jam_pulang": "16:00",
  "alasan_koreksi": "Koreksi data hadir dari 20 menjadi 21 berdasarkan surat keterangan pimpinan"
}
```
**Response 200:**
```json
{
  "status": "success",
  "message": "Data presensi berhasil diperbarui",
  "data": {
    "id": 456,
    "menit_terlambat": 15,  // Dihitung otomatis
    "menit_pulang_cepat": 0,
    "dikoreksi": true
  }
}
```
**Response 403:** Jika status Diajukan/Disetujui  
**Response 422:** Validasi error

**Implementasi:** FR-RPA-017 sampai FR-RPA-024

---

### 3.3 Kepegawaian: Siklus Status

#### POST `/api/kepegawaian/presensi/{report_id}/ajukan`
**Role:** `peran:kepegawaian`  
**Request:** (empty body atau JSON kosong)
**Response 200:**
```json
{
  "status": "success",
  "message": "Rekap presensi berhasil diajukan ke PJ Unit",
  "data": {
    "report_id": 123,
    "status_approval": "diajukan",
    "diajukan_at": "2026-11-15T10:30:00Z",
    "diajukan_by_nip": "199001012020011001"
  }
}
```
**Response 403:** Jika status bukan Draft/Dikembalikan  
**Response 422:** Jika tidak ada data pegawai

**Implementasi:** FR-RPA-026, FR-RPA-027

---

#### POST `/api/kepegawaian/presensi/{report_id}/batalkan-pengajuan`
**Role:** `peran:kepegawaian`  
**Response 200:**
```json
{
  "status": "success",
  "message": "Pengajuan berhasil dibatalkan",
  "data": {
    "report_id": 123,
    "status_approval": "draft",
    "dibatalkan_at": "2026-11-15T11:00:00Z"
  }
}
```
**Response 403:** Jika PJ sudah memberikan keputusan

**Implementasi:** FR-RPA-028, FR-RPA-029

---

#### DELETE `/api/kepegawaian/presensi/{report_id}`
**Role:** `peran:kepegawaian`  
**Response 200:**
```json
{
  "status": "success",
  "message": "Rekap presensi berhasil dihapus"
}
```
**Response 403:** Jika status bukan Draft

**Implementasi:** FR-RPA-030, FR-RPA-031

---

### 3.4 PJ Unit: Approval

#### GET `/api/pj-unit/presensi`
**Role:** `peran:penanggung_jawab`  
**Query Params:**
- `status`: semua | menunggu | disetujui | dikembalikan
- `jenis`: semua | dosen | tendik
- `periode`: YYYY-MM (optional)

**Response 200:**
```json
{
  "status": "success",
  "unit_kerja": "Fakultas Teknologi Informasi",
  "unit_id": 5,
  "data": [
    {
      "id": 123,
      "periode": "November 2026",
      "periode_kode": "2026-11",
      "jenis_pegawai": "dosen",
      "jenis_label": "Dosen",
      "jumlah_pegawai": 45,
      "status_approval": "diajukan",
      "status_label": "Menunggu Persetujuan",
      "diajukan_at": "2026-11-15T10:30:00Z",
      "diajukan_oleh": "Jane Doe",
      "can_approve": true,
      "can_return": true
    }
  ],
  "stats": {
    "menunggu": 2,
    "disetujui": 10,
    "dikembalikan": 1
  }
}
```

**Implementasi:** FR-RPA-032

---

#### GET `/api/pj-unit/presensi/{report_id}`
**Role:** `peran:penanggung_jawab`  
**Query Params:**
- `mode`: ringkasan | detail (default: ringkasan)

**Response 200 (Mode Ringkasan):**
```json
{
  "status": "success",
  "data": {
    "id": 123,
    "periode": "November 2026",
    "jenis_pegawai": "dosen",
    "status_approval": "diajukan",
    "ringkasan": {
      "total_pegawai": 45,
      "rata_hari_kerja": 22,
      "rata_hadir": 20.5,
      "total_tidak_hadir": 15,
      "total_cuti": 10,
      "pegawai_kehadiran_rendah": [
        { "nip": "123", "nama": "John", "hadir": 10, "persen": 45 }
      ],
      "pegawai_terlambat_sering": []  // Khusus tendik
    },
    "can_approve": true,
    "can_return": true
  }
}
```

**Response 200 (Mode Detail):**
```json
{
  "status": "success",
  "data": {
    "id": 123,
    "periode": "November 2026",
    "jenis_pegawai": "tendik",
    "status_approval": "diajukan",
    "detail_pegawai": [
      {
        "nip": "199001012020011001",
        "nama": "Jane Doe",
        "hari_kerja": 22,
        "hadir": 21,
        "tidak_hadir": 0,
        "cuti": 1,
        "alfa": 0,
        "jam_masuk": "08:00",
        "jam_pulang": "16:00",
        "menit_terlambat": 30,
        "menit_pulang_cepat": 0,
        "status_validasi": "Valid",
        "alasan_koreksi": null
      }
    ],
    "can_approve": true,
    "can_return": true
  }
}
```

**Implementasi:** FR-RPA-033, FR-RPA-034

---

#### POST `/api/pj-unit/presensi/{report_id}/setujui`
**Role:** `peran:penanggung_jawab`  
**Request:**
```json
{
  "catatan_approval": "Data telah diperiksa dan sesuai"  // Optional
}
```
**Response 200:**
```json
{
  "status": "success",
  "message": "Rekap presensi berhasil disetujui dan terkunci permanen",
  "data": {
    "report_id": 123,
    "status_approval": "disetujui",
    "approved_at": "2026-11-16T09:00:00Z",
    "siap_perhitungan": true
  }
}
```
**Response 403:** Jika status bukan Diajukan atau bukan PJ unit tersebut

**Implementasi:** FR-RPA-035, FR-RPA-038

---

#### POST `/api/pj-unit/presensi/{report_id}/kembalikan`
**Role:** `peran:penanggung_jawab`  
**Request:**
```json
{
  "alasan": "Data kehadiran pegawai NIP 123 dan 456 tidak sesuai dengan laporan bulanan. Mohon diperbaiki."
}
```
**Response 200:**
```json
{
  "status": "success",
  "message": "Rekap presensi berhasil dikembalikan ke Kepegawaian",
  "data": {
    "report_id": 123,
    "status_approval": "dikembalikan",
    "dikembalikan_at": "2026-11-16T09:30:00Z",
    "catatan_dikembalikan": "Data kehadiran pegawai NIP 123..."
  }
}
```
**Response 422:** Jika alasan kosong atau < 10 karakter

**Implementasi:** FR-RPA-036, FR-RPA-037, FR-RPA-038

---

### 3.5 Verifikator & UPT: Read-Only

#### GET `/api/verifikator/presensi`
#### GET `/api/upt-remunerasi/presensi`
**Role:** `peran:verifikator` atau `peran:upt_remunerasi`  
**Response 200:**
```json
{
  "status": "success",
  "data": [
    {
      "id": 123,
      "unit": "Fakultas Teknologi Informasi",
      "periode": "November 2026",
      "jenis_pegawai": "dosen",
      "jumlah_pegawai": 45,
      "status_approval": "disetujui",
      "approved_at": "2026-11-16T09:00:00Z",
      "approved_by": "Dr. John PJ",
      "readonly": true
    }
  ]
}
```
**Note:** Hanya menampilkan rekap dengan status "disetujui", semua button aksi disembunyikan.

**Implementasi:** FR-RPA-046

---

## 4. PERUBAHAN FRONTEND

### 4.1 Halaman Kepegawaian

#### **Page:** `/kepegawaian/presensi`

**Perubahan:**
1. **Pisah Tab/Section:**
   - Tab "Presensi Dosen"
   - Tab "Presensi Tendik"
   - Setiap tab punya tombol "Impor Presensi Dosen/Tendik" sendiri

2. **Status Badge:**
   - Draft (abu-abu)
   - Diajukan (biru)
   - Disetujui (hijau)
   - Dikembalikan (merah)

3. **Tombol Aksi (Conditional):**
   - **Jika Draft:**
     - "Edit" per baris
     - "Impor Ulang" (dengan pilihan mode)
     - "Ajukan ke PJ Unit"
     - "Hapus Rekap"
   - **Jika Diajukan:**
     - "Batalkan Pengajuan"
     - Semua button edit disembunyikan
   - **Jika Dikembalikan:**
     - "Edit" per baris
     - "Impor Ulang"
     - "Ajukan ke PJ Unit"
     - Alert box merah: "Dikembalikan oleh PJ dengan alasan: {alasan}"
   - **Jika Disetujui:**
     - Badge "Terkunci Permanen" (hijau)
     - Semua button aksi disembunyikan
     - Mode readonly

4. **Modal Edit Baris:**
   - Form dengan field sesuai FR-RPA-019, FR-RPA-020
   - Khusus tendik: tampilkan field jam masuk/pulang + readonly menit terlambat/pulang cepat
   - Textarea alasan koreksi (wajib)

5. **Modal Impor:**
   - Upload file
   - Jika rekap sudah ada: tampilkan radio button "Replace All" vs "Merge/Update"
   - Progress bar saat upload
   - Tampilkan hasil: sukses, gagal, download laporan error

6. **Modal Ajukan:**
   - Konfirmasi: "Data akan diajukan ke PJ Unit dan tidak dapat diedit hingga PJ memberikan keputusan. Lanjutkan?"
   - Button "Ya, Ajukan" dan "Batal"

**Files:**
- `frontend/src/pages/kepegawaian/PresensiPage.tsx` (revisi)
- `frontend/src/pages/kepegawaian/PresensiDosenTab.tsx` (new)
- `frontend/src/pages/kepegawaian/PresensiTendikTab.tsx` (new)
- `frontend/src/components/kepegawaian/ModalImporPresensi.tsx` (revisi)
- `frontend/src/components/kepegawaian/ModalEditPresensi.tsx` (new)
- `frontend/src/services/kepegawaianService.ts` (tambah methods)

---

### 4.2 Halaman PJ Unit

#### **Page:** `/pj-unit/approval-presensi`

**Perubahan:**
1. **Filter:**
   - Status: Semua, Menunggu, Disetujui, Dikembalikan
   - Jenis: Semua, Dosen, Tendik
   - Periode: Dropdown bulan

2. **List Card:**
   - Periode, Jenis, Jumlah Pegawai, Status, Tanggal Diajukan
   - Button "Lihat Detail"

3. **Detail Page:**
   - Toggle mode: "Ringkasan" vs "Detail Per Baris"
   - **Mode Ringkasan:**
     - Card statistik: Total pegawai, Rata-rata hadir, Pegawai kehadiran < 50%, dll
   - **Mode Detail:**
     - Tabel lengkap semua pegawai dengan kolom sesuai FR-RPA-034
     - Khusus tendik: tampilkan kolom jam masuk/pulang dan menit terlambat/pulang cepat

4. **Button Aksi (hanya jika status Diajukan):**
   - "Setujui" (hijau)
   - "Kembalikan" (merah)

5. **Modal Setujui:**
   - Warning: "Data akan terkunci permanen dan tidak dapat diubah lagi oleh siapa pun termasuk UPT Remunerasi. Lanjutkan?"
   - Textarea catatan (opsional)
   - Button "Ya, Setujui dan Kunci" dan "Batal"

6. **Modal Kembalikan:**
   - Textarea alasan (wajib, min 10 karakter)
   - Pesan: "Rekap akan dikembalikan ke Kepegawaian untuk diperbaiki"
   - Button "Kembalikan" dan "Batal"

**Files:**
- `frontend/src/pages/pj-unit/ApprovalPresensiPage.tsx` (revisi)
- `frontend/src/pages/pj-unit/DetailApprovalPresensiPage.tsx` (new)
- `frontend/src/components/pj-unit/ModalSetujuiPresensi.tsx` (new)
- `frontend/src/components/pj-unit/ModalKembalikanPresensi.tsx` (new)
- `frontend/src/services/pjUnitService.ts` (tambah methods)

---

### 4.3 Halaman Verifikator & UPT

#### **Page:** `/verifikator/presensi`, `/upt-remunerasi/presensi`

**Perubahan:**
1. **Read-Only Mode:**
   - Hanya tampilkan rekap dengan status "Disetujui"
   - Badge "Audit Log" atau "Read-Only"
   - Semua button aksi disembunyikan

2. **Filter:**
   - Unit: Dropdown semua unit (tidak difilter)
   - Periode: Dropdown bulan
   - Jenis: Dosen, Tendik

3. **Detail:**
   - Hanya mode lihat, tidak ada button edit/setujui/kembalikan

**Files:**
- `frontend/src/pages/verifikator/PresensiAuditPage.tsx` (new)
- `frontend/src/pages/upt-remunerasi/PresensiAuditPage.tsx` (new)

---

## 5. DAMPAK KE MODUL PERHITUNGAN P1

### 5.1 Filter Rekap yang Digunakan

**File:** `backend/app/Services/PerhitunganP1Service.php` (atau controller perhitungan)

**Perubahan:**
```php
// SEBELUM: Ambil semua presensi_bulanan
$presensiBulanan = PresensiBulanan::where('periode', $periode)->get();

// SESUDAH: Hanya ambil dari rekap yang disetujui
$presensiBulanan = PresensiBulanan::whereHas('presensiReport', function ($q) use ($periode) {
    $q->where('periode', $periode)
      ->where('status_approval', 'disetujui')
      ->where('siap_perhitungan', true);
})->get();
```

**Implementasi:** FR-RPA-065

---

### 5.2 Gunakan Menit Terlambat/Pulang Cepat untuk Tendik

**Perubahan:**
```php
// Ambil data presensi
$presensi = $hasilPerhitungan->presensiBulanan;

// Jika tendik, gunakan menit_terlambat dan menit_pulang_cepat
if ($pegawai->jenis === 'Tenaga Kependidikan') {
    $menitTerlambat = $presensi->menit_terlambat ?? 0;
    $menitPulangCepat = $presensi->menit_pulang_cepat ?? 0;
    
    // Hitung potongan berdasarkan menit (sesuai aturan Rektor)
    $potonganTerlambat = hitungPotonganTerlambat($menitTerlambat);
    $potonganPulangCepat = hitungPotonganPulangCepat($menitPulangCepat);
    
    $totalPotongan += $potonganTerlambat + $potonganPulangCepat;
}

// Dosen tidak ada potongan keterlambatan
```

**Implementasi:** FR-RPA-066

---

## 6. STRATEGI LOCKING PERMANEN

### 6.1 Backend Validation Middleware

**File:** `backend/app/Http/Middleware/CheckPresensiLock.php` (new)

```php
class CheckPresensiLock
{
    public function handle(Request $request, Closure $next)
    {
        // Ambil report_id dari route parameter
        $reportId = $request->route('report_id') ?? $request->route('id');
        
        if (!$reportId) {
            return $next($request);
        }
        
        $report = PresensiReport::find($reportId);
        
        if (!$report) {
            return response()->json([
                'message' => 'Rekap presensi tidak ditemukan'
            ], 404);
        }
        
        // Cek apakah data terkunci (status disetujui)
        if ($report->isLocked()) {
            $action = $request->route()->getActionMethod();
            
            // Tolak aksi yang mengubah data
            $forbiddenActions = ['update', 'destroy', 'import', 'edit'];
            
            if (in_array($action, $forbiddenActions) || $request->isMethod('put') || $request->isMethod('delete')) {
                return response()->json([
                    'message' => 'Data telah disetujui dan terkunci permanen. Tidak dapat diubah atau dihapus.'
                ], 403);
            }
        }
        
        return $next($request);
    }
}
```

**Register Middleware:**
```php
// In routes/api.php
Route::middleware(['peran:kepegawaian', 'check.presensi.lock'])
    ->group(function () {
        Route::put('/presensi-bulanan/{id}', [...]);
        Route::delete('/presensi/{report_id}', [...]);
        Route::post('/presensi/{report_id}/ajukan', [...]);
    });
```

**Implementasi:** FR-RPA-039 sampai FR-RPA-043

---

### 6.2 Database Trigger (Optional untuk Extra Safety)

**File:** Migration tambahan (optional)

```php
DB::unprepared('
    CREATE TRIGGER prevent_update_approved_presensi_report
    BEFORE UPDATE ON presensi_report
    FOR EACH ROW
    BEGIN
        IF OLD.status_approval = "disetujui" AND NEW.status_approval != "disetujui" THEN
            SIGNAL SQLSTATE "45000" 
            SET MESSAGE_TEXT = "Cannot change status from disetujui (locked permanently)";
        END IF;
    END
');

DB::unprepared('
    CREATE TRIGGER prevent_delete_approved_presensi_report
    BEFORE DELETE ON presensi_report
    FOR EACH ROW
    BEGIN
        IF OLD.status_approval = "disetujui" THEN
            SIGNAL SQLSTATE "45000" 
            SET MESSAGE_TEXT = "Cannot delete approved presensi_report (locked permanently)";
        END IF;
    END
');
```

**Note:** Trigger hanya sebagai safety net tambahan, validasi utama tetap di application layer.

---

### 6.3 Frontend UI Lock

**Component:** `PresensiStatusBadge.tsx`

```tsx
export function PresensiStatusBadge({ status }: { status: string }) {
  if (status === 'disetujui') {
    return (
      <div className="flex items-center gap-2">
        <Badge variant="success" className="bg-green-100 text-green-800">
          <Lock className="mr-1 size-3" />
          Disetujui & Terkunci
        </Badge>
        <Tooltip content="Data telah disetujui PJ Unit dan terkunci permanen untuk perhitungan P1">
          <Info className="size-4 text-green-600" />
        </Tooltip>
      </div>
    );
  }
  
  // ... other statuses
}
```

**Hook:** `usePresensiPermissions.ts`

```tsx
export function usePresensiPermissions(report: PresensiReport) {
  const isLocked = report.status_approval === 'disetujui';
  const isDraft = report.status_approval === 'draft';
  const isDikembalikan = report.status_approval === 'dikembalikan';
  const isDiajukan = report.status_approval === 'diajukan';
  
  return {
    canEdit: (isDraft || isDikembalikan) && !isLocked,
    canImport: (isDraft || isDikembalikan) && !isLocked,
    canSubmit: (isDraft || isDikembalikan) && !isLocked,
    canCancel: isDiajukan && !report.approved_at && !report.dikembalikan_at,
    canDelete: isDraft && !isLocked,
    canApprove: isDiajukan && !isLocked,  // For PJ
    canReturn: isDiajukan && !isLocked,   // For PJ
    isLocked,
    lockMessage: isLocked ? 'Data telah disetujui dan terkunci permanen' : null
  };
}
```

**Implementasi:** FR-RPA-039

---

## 7. SERVICE LAYER

### 7.1 PresensiImportService

**File:** `backend/app/Services/PresensiImportService.php` (new)

**Methods:**
- `importDosen(Request $request): array` - Handle import dosen
- `importTendik(Request $request): array` - Handle import tendik
- `parseExcelFile(UploadedFile $file): array` - Parse file Excel/CSV
- `mapStatusKehadiran(string $status): string` - Mapping kode status MyUnand
- `validateRow(array $row, string $jenisPegawai): ?string` - Validasi baris, return error message jika gagal
- `saveBulkPresensi(array $validRows, int $reportId): int` - Bulk insert valid rows
- `generateErrorReport(array $barisGagal): string` - Generate Excel error report

---

### 7.2 PresensiStatusService

**File:** `backend/app/Services/PresensiStatusService.php` (new)

**Methods:**
- `ajukanKePJ(PresensiReport $report, Pegawai $pengaju): void` - Ubah status ke diajukan + notifikasi
- `batalkanPengajuan(PresensiReport $report, Pegawai $pembatal): void` - Ubah status ke draft
- `setujui(PresensiReport $report, Pegawai $approver, ?string $catatan): void` - Ubah status ke disetujui + lock
- `kembalikan(PresensiReport $report, Pegawai $pengembalikan, string $alasan): void` - Ubah status ke dikembalikan + notifikasi
- `checkCanSubmit(PresensiReport $report): void` - Throw exception jika tidak bisa diajukan
- `checkCanCancel(PresensiReport $report): void` - Throw exception jika tidak bisa dibatalkan

---

### 7.3 PresensiCalculationService

**File:** `backend/app/Services/PresensiCalculationService.php` (new)

**Methods:**
- `hitungMenitTerlambat(Carbon $jamMasuk): int` - Hitung selisih menit dari jam standar 07:30
- `hitungMenitPulangCepat(Carbon $jamPulang): int` - Hitung selisih menit dari jam standar 16:00
- `getJamKerjaStandar(): array` - Ambil jam kerja dari parameter_remunerasi
- `formatRingkasanRekap(PresensiReport $report): array` - Format data ringkasan untuk PJ
- `formatDetailRekap(PresensiReport $report): array` - Format data detail per baris untuk PJ

---

## 8. TESTING STRATEGY

### 8.1 Unit Tests

**File:** `backend/tests/Unit/PresensiStatusTest.php`

```php
public function test_cannot_edit_approved_presensi()
{
    $report = PresensiReport::factory()->create(['status_approval' => 'disetujui']);
    
    $this->expectException(ForbiddenException::class);
    
    // Try to edit
    $service = new PresensiStatusService();
    $service->checkCanEdit($report);
}

public function test_can_cancel_before_pj_decision()
{
    $report = PresensiReport::factory()->create([
        'status_approval' => 'diajukan',
        'approved_at' => null,
        'dikembalikan_at' => null
    ]);
    
    $this->assertTrue($report->canBeCancelled());
}

public function test_hitung_menit_terlambat()
{
    $service = new PresensiCalculationService();
    
    // Jam masuk 08:00, standar 07:30 = terlambat 30 menit
    $result = $service->hitungMenitTerlambat(Carbon::createFromTimeString('08:00:00'));
    
    $this->assertEquals(30, $result);
}
```

---

### 8.2 Feature Tests

**File:** `backend/tests/Feature/PresensiImportTest.php`

```php
public function test_import_dosen_reject_tendik_nip()
{
    $tendik = Pegawai::factory()->create(['jenis' => 'Tenaga Kependidikan']);
    
    $response = $this->actingAs($kepegawaian)
        ->postJson('/api/kepegawaian/presensi/impor-dosen', [
            'periode' => '2026-11',
            'file' => UploadedFile::fake()->create('presensi.csv')
        ]);
    
    $response->assertStatus(200)
        ->assertJsonPath('data.jumlah_gagal', 1)
        ->assertJsonPath('data.baris_gagal.0.alasan', 'NIP adalah Tenaga Kependidikan, gunakan fitur Impor Presensi Tendik');
}

public function test_pj_cannot_approve_other_unit()
{
    $pjFTI = /* PJ Fakultas A */;
    $reportFEB = /* Report Fakultas B */;
    
    $response = $this->actingAs($pjFTI)
        ->postJson("/api/pj-unit/presensi/{$reportFEB->id}/setujui");
    
    $response->assertStatus(403)
        ->assertJson(['message' => 'Akses ditolak']);
}
```

---

## 9. ROLLOUT PLAN

### Phase 1: Backend + Migration (Week 1)
1. Create migrations
2. Update models
3. Create services (Import, Status, Calculation)
4. Create controllers
5. Add routes
6. Unit tests

### Phase 2: Frontend Kepegawaian (Week 2)
1. Split tabs Dosen/Tendik
2. Modal import dengan mode selection
3. Modal edit baris
4. Status flow UI (ajukan, batalkan)
5. Lock UI conditional rendering

### Phase 3: Frontend PJ Unit (Week 2)
1. List rekap dengan filter
2. Detail page dengan 2 mode lihat
3. Modal setujui/kembalikan
4. Integration tests

### Phase 4: Integration & Testing (Week 3)
1. Integration dengan modul P1
2. End-to-end testing
3. UAT dengan Kepegawaian & PJ
4. Bug fixes

### Phase 5: Deployment (Week 3)
1. Backup database
2. Run migrations
3. Deploy backend
4. Deploy frontend
5. Monitor errors
6. Training users

---

**STATUS:** Design DRAFT lengkap. Menunggu review dan persetujuan sebelum lanjut ke tasks.md.
