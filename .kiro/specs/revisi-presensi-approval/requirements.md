# Requirements: Revisi Presensi Approval

**Spec ID:** revisi-presensi-approval  
**Versi:** 1.0  
**Tanggal:** 9 Desember 2026  
**Status:** Draft - Menunggu Persetujuan

---

## Ringkasan Perubahan

Sistem presensi saat ini menggunakan satu fitur impor untuk semua pegawai tanpa pembedaan dosen dan tendik, serta approval flow yang belum sesuai praktik lapangan. Revisi ini memisahkan impor presensi dosen dan tendik, menambahkan flow status Draft → Diajukan → Disetujui/Dikembalikan dengan locking permanen setelah disetujui, dan memungkinkan edit manual di sistem sebelum pengajuan.

---

## Referensi Aturan Bisnis

- **BR-01:** Pegawai memiliki atribut `jenis`: "Dosen" atau "Tenaga Kependidikan"
- **BR-02:** Impor presensi dipisah: "Impor Presensi Dosen" dan "Impor Presensi Tendik"
- **BR-03:** Dosen: satu catatan kehadiran per hari tanpa jam masuk/pulang
- **BR-04:** Tendik: ada jam masuk/pulang dengan perhitungan keterlambatan dan pulang cepat
- **BR-05:** Status WFH, kegiatan luar kota, dan menghadiri acara tetap dihitung hadir
- **BR-06:** Satu rekap presensi = kombinasi (unit, periode bulan, jenis dosen/tendik)
- **BR-07:** Tidak ada batas tanggal untuk impor atau pengajuan
- **BR-08:** Status rekap: Draft → Diajukan → Disetujui | Dikembalikan
- **BR-09:** Perhitungan P1 hanya menggunakan rekap berstatus Disetujui
- **BR-10:** Setiap perubahan data dicatat di jejak audit
- **BR-11:** Hak akses: Kepegawaian hanya untuk unitnya, PJ hanya untuk unitnya
- **BR-12:** Validasi impor: format file, NIP terdaftar, jenis pegawai sesuai

---

## 1. IMPOR PRESENSI DOSEN

### FR-RPA-001: Upload File Presensi Dosen
**WHEN** Kepegawaian mengakses fitur "Impor Presensi Dosen" dan memilih periode bulan,  
**THE SYSTEM SHALL** menampilkan form upload file Excel/CSV dengan validasi format .xlsx, .xls, .csv maksimal 10 MB.

### FR-RPA-002: Pilih Mode Impor Dosen
**WHEN** Kepegawaian mengupload file presensi dosen pada rekap yang sudah ada (status Draft atau Dikembalikan),  
**THE SYSTEM SHALL** menampilkan pilihan mode impor:
- **Replace All:** Hapus semua data lama dan ganti dengan data baru
- **Merge/Update:** Update data NIP yang sudah ada, tambahkan NIP baru

### FR-RPA-003: Parsing Kolom File Dosen
**WHEN** sistem membaca file Excel/CSV presensi dosen,  
**THE SYSTEM SHALL** memetakan kolom sebagai berikut:
- "Nomor Pegawai" atau "NIP" → NIP pegawai
- "Nama Pegawai" atau "Nama" → Nama pegawai (untuk validasi)
- "01 Nov" hingga "30/31 Nov" → Status kehadiran per tanggal
- "Presensi Hari Normal" atau "Total Hadir" → Total hari hadir (opsional, bisa dihitung)
- "Tidak Datang" → Total hari tidak hadir (opsional, bisa dihitung)

### FR-RPA-004: Mapping Status Kehadiran Dosen
**WHEN** sistem membaca nilai status kehadiran per tanggal untuk dosen,  
**THE SYSTEM SHALL** memetakan kode status sebagai berikut:
- "H" → Hadir (dihitung sebagai hadir)
- "WFH H" atau "WFH" → Work From Home (dihitung sebagai hadir)
- "TD" → Tidak Datang (dihitung sebagai tidak hadir)
- "OFF" → Hari Libur (tidak dihitung)
- Status lain yang mengandung "H" → Hadir
- Status kosong atau "-" → Tidak ada data (skip)

**AND** sistem menghitung:
- Total hadir = jumlah hari dengan status hadir (H, WFH H)
- Total tidak hadir = jumlah hari dengan status TD
- Total hari kerja = jumlah hari yang bukan OFF

### FR-RPA-005: Validasi NIP Dosen
**WHEN** sistem memproses baris impor presensi dosen,  
**THE SYSTEM SHALL** memvalidasi:
1. NIP tidak boleh kosong
2. NIP harus terdaftar di tabel `pegawai`
3. NIP harus memiliki `jenis = "Dosen"`
4. Pegawai harus milik unit yang sama dengan Kepegawaian yang impor
5. Pegawai harus memiliki `aktif = true`
6. NIP tidak boleh duplikat dalam satu file impor

**IF** validasi gagal,  
**THEN** sistem mencatat baris sebagai gagal dengan alasan spesifik dan melanjutkan baris berikutnya.

### FR-RPA-006: Validasi Jenis Pegawai Dosen
**WHEN** sistem memvalidasi NIP pada impor presensi dosen,  
**IF** NIP ditemukan tetapi `jenis = "Tenaga Kependidikan"`,  
**THEN** sistem menolak baris dengan alasan "NIP {nip} adalah Tenaga Kependidikan, gunakan fitur Impor Presensi Tendik."

### FR-RPA-007: Simpan Data Presensi Dosen
**WHEN** semua baris valid diproses pada impor presensi dosen,  
**THE SYSTEM SHALL**:
1. Buat atau update record di tabel `presensi_report` dengan:
   - `unit_id` = unit Kepegawaian
   - `periode` = periode bulan yang dipilih (format: YYYY-MM)
   - `jenis_pegawai` = "dosen"
   - `status_approval` = "draft"
   - `jumlah_valid` = jumlah baris berhasil
   - `jumlah_gagal` = jumlah baris gagal
   - `baris_gagal` = array JSON berisi detail baris gagal
2. Simpan data valid ke tabel `presensi_bulanan` dengan:
   - `presensi_report_id`
   - `NIP`
   - `hari_kerja`, `hadir`, `tidak_hadir`
   - `jam_masuk`, `jam_pulang`, `menit_terlambat`, `menit_pulang_cepat` = NULL (untuk dosen)
3. Catat audit log: "Impor Presensi Dosen"

### FR-RPA-008: Tampilkan Hasil Impor Dosen
**WHEN** impor presensi dosen selesai,  
**THE SYSTEM SHALL** menampilkan ringkasan:
- Jumlah pegawai berhasil diimpor
- Jumlah pegawai gagal
- Daftar baris gagal beserta alasan

**IF** ada baris gagal,  
**THEN** sistem menampilkan tombol "Unduh Laporan Error" (Excel dengan baris gagal).

---

## 2. IMPOR PRESENSI TENDIK

### FR-RPA-009: Upload File Presensi Tendik
**WHEN** Kepegawaian mengakses fitur "Impor Presensi Tendik" dan memilih periode bulan,  
**THE SYSTEM SHALL** menampilkan form upload file Excel/CSV dengan validasi format .xlsx, .xls, .csv maksimal 10 MB.

### FR-RPA-010: Pilih Mode Impor Tendik
**WHEN** Kepegawaian mengupload file presensi tendik pada rekap yang sudah ada (status Draft atau Dikembalikan),  
**THE SYSTEM SHALL** menampilkan pilihan mode impor:
- **Replace All:** Hapus semua data lama dan ganti dengan data baru
- **Merge/Update:** Update data NIP yang sudah ada, tambahkan NIP baru

### FR-RPA-011: Parsing Kolom File Tendik
**WHEN** sistem membaca file Excel/CSV presensi tendik,  
**THE SYSTEM SHALL** memetakan kolom dengan cara yang sama seperti dosen (FR-RPA-003).

**CATATAN IMPLEMENTASI:** Fase 1 impor tendik sama dengan dosen (hanya status kehadiran H/TD/OFF). Jam masuk/pulang akan diinput manual via edit.

### FR-RPA-012: Mapping Status Kehadiran Tendik
**WHEN** sistem membaca nilai status kehadiran per tanggal untuk tendik,  
**THE SYSTEM SHALL** menggunakan mapping yang sama dengan dosen (FR-RPA-004).

### FR-RPA-013: Validasi NIP Tendik
**WHEN** sistem memproses baris impor presensi tendik,  
**THE SYSTEM SHALL** memvalidasi dengan aturan yang sama seperti dosen (FR-RPA-005),  
**EXCEPT** validasi jenis pegawai harus `jenis = "Tenaga Kependidikan"`.

### FR-RPA-014: Validasi Jenis Pegawai Tendik
**WHEN** sistem memvalidasi NIP pada impor presensi tendik,  
**IF** NIP ditemukan tetapi `jenis = "Dosen"`,  
**THEN** sistem menolak baris dengan alasan "NIP {nip} adalah Dosen, gunakan fitur Impor Presensi Dosen."

### FR-RPA-015: Simpan Data Presensi Tendik
**WHEN** semua baris valid diproses pada impor presensi tendik,  
**THE SYSTEM SHALL**:
1. Buat atau update record di tabel `presensi_report` dengan `jenis_pegawai` = "tendik"
2. Simpan data ke `presensi_bulanan` dengan field jam masuk/pulang NULL (akan diisi manual)
3. Catat audit log: "Impor Presensi Tendik"

### FR-RPA-016: Tampilkan Hasil Impor Tendik
**WHEN** impor presensi tendik selesai,  
**THE SYSTEM SHALL** menampilkan ringkasan yang sama seperti impor dosen (FR-RPA-008).

---

## 3. EDIT DATA PRESENSI MANUAL

### FR-RPA-017: Akses Edit Baris Presensi
**WHEN** Kepegawaian membuka daftar presensi pada rekap dengan status "Draft" atau "Dikembalikan",  
**THE SYSTEM SHALL** menampilkan tombol "Edit" pada setiap baris pegawai.

### FR-RPA-018: Cek Hak Edit Presensi
**WHEN** Kepegawaian membuka daftar presensi pada rekap dengan status "Diajukan" atau "Disetujui",  
**THE SYSTEM SHALL** menyembunyikan tombol "Edit" dan menampilkan badge "Readonly" atau "Terkunci".

### FR-RPA-019: Form Edit Baris Presensi Dosen
**WHEN** Kepegawaian mengklik "Edit" pada baris presensi dosen,  
**THE SYSTEM SHALL** menampilkan form modal dengan field:
- NIP (readonly)
- Nama (readonly)
- Hari Kerja (number, min: 0, max: 31)
- Hadir (number, min: 0, max: 31)
- Tidak Hadir (number, min: 0, max: 31)
- Cuti/Izin (number, min: 0, max: 31)
- Cuti Sakit (number, min: 0, max: 31)
- Izin (number, min: 0, max: 31)
- Alfa (number, min: 0, max: 31)
- Alasan Koreksi (textarea, wajib diisi)

### FR-RPA-020: Form Edit Baris Presensi Tendik
**WHEN** Kepegawaian mengklik "Edit" pada baris presensi tendik,  
**THE SYSTEM SHALL** menampilkan form modal dengan field yang sama seperti dosen (FR-RPA-019),  
**PLUS** field tambahan:
- Jam Masuk (time picker atau input text format HH:MM)
- Jam Pulang (time picker atau input text format HH:MM)

**AND** sistem otomatis menghitung:
- Menit Terlambat (readonly, dihitung dari jam masuk vs 07:30)
- Menit Pulang Cepat (readonly, dihitung dari jam pulang vs 16:00)

### FR-RPA-021: Validasi Edit Baris Presensi
**WHEN** Kepegawaian menyimpan perubahan pada form edit baris presensi,  
**THE SYSTEM SHALL** memvalidasi:
1. Hari Kerja, Hadir, Tidak Hadir, Cuti, Izin, Alfa harus angka >= 0
2. Total (Hadir + Tidak Hadir + Cuti) <= Hari Kerja
3. Alasan Koreksi wajib diisi minimal 10 karakter
4. Jam Masuk dan Jam Pulang (jika diisi) harus format waktu valid (HH:MM)
5. Jam Pulang (jika diisi) harus lebih besar dari Jam Masuk

**IF** validasi gagal,  
**THEN** sistem menampilkan pesan error dan tidak menyimpan data.

### FR-RPA-022: Simpan Perubahan Edit Presensi
**WHEN** validasi edit baris presensi berhasil,  
**THE SYSTEM SHALL**:
1. Update record di tabel `presensi_bulanan` dengan nilai baru
2. Set `dikoreksi` = true
3. Set `alasan_koreksi` = alasan yang diinput user
4. Hitung ulang `menit_terlambat` dan `menit_pulang_cepat` untuk tendik
5. Catat audit log: "Edit Presensi Manual" dengan nilai sebelum dan sesudah
6. Tampilkan notifikasi sukses

### FR-RPA-023: Hitung Keterlambatan Tendik
**WHEN** sistem menyimpan jam masuk tendik,  
**THE SYSTEM SHALL** menghitung:
```
jam_standar_masuk = 07:30
selisih_menit = (jam_masuk_pegawai - jam_standar_masuk) dalam menit
menit_terlambat = MAX(0, selisih_menit)
```

**CONTOH:**
- Jam masuk 08:00 → terlambat 30 menit
- Jam masuk 07:15 → terlambat 0 menit (lebih awal)

### FR-RPA-024: Hitung Pulang Cepat Tendik
**WHEN** sistem menyimpan jam pulang tendik,  
**THE SYSTEM SHALL** menghitung:
```
jam_standar_pulang = 16:00
selisih_menit = (jam_standar_pulang - jam_pulang_pegawai) dalam menit
menit_pulang_cepat = MAX(0, selisih_menit)
```

**CONTOH:**
- Jam pulang 15:30 → pulang cepat 30 menit
- Jam pulang 16:30 → pulang cepat 0 menit (lembur)

---

## 4. SIKLUS STATUS REKAP PRESENSI

### FR-RPA-025: Status Awal Rekap
**WHEN** Kepegawaian selesai impor presensi (dosen atau tendik) untuk pertama kali pada periode tertentu,  
**THE SYSTEM SHALL** membuat record `presensi_report` dengan `status_approval` = "draft".

### FR-RPA-026: Ajukan Rekap ke PJ Unit
**WHEN** Kepegawaian mengklik tombol "Ajukan ke PJ Unit" pada rekap dengan status "Draft" atau "Dikembalikan",  
**THE SYSTEM SHALL**:
1. Validasi bahwa rekap memiliki minimal 1 pegawai
2. Ubah `status_approval` menjadi "diajukan"
3. Set `diajukan_at` = timestamp sekarang
4. Set `diajukan_by_nip` = NIP Kepegawaian yang ajukan
5. Catat audit log: "Ajukan Rekap Presensi ke PJ Unit"
6. Kirim notifikasi ke semua PJ Unit di unit tersebut
7. Tampilkan notifikasi sukses

### FR-RPA-027: Tombol Ajukan Hanya Jika Draft/Dikembalikan
**WHEN** Kepegawaian membuka daftar presensi pada rekap dengan status "Diajukan" atau "Disetujui",  
**THE SYSTEM SHALL** menyembunyikan tombol "Ajukan ke PJ Unit".

### FR-RPA-028: Batalkan Pengajuan ke PJ Unit
**WHEN** Kepegawaian mengklik tombol "Batalkan Pengajuan" pada rekap dengan status "Diajukan",  
**AND** PJ Unit belum memberikan keputusan (belum disetujui/dikembalikan),  
**THE SYSTEM SHALL**:
1. Ubah `status_approval` menjadi "draft"
2. Set `dibatalkan_at` = timestamp sekarang
3. Set `dibatalkan_by_nip` = NIP Kepegawaian
4. Catat audit log: "Batalkan Pengajuan Rekap Presensi"
5. Tampilkan notifikasi sukses

**IF** PJ Unit sudah memberikan keputusan,  
**THEN** sistem menampilkan error "Pengajuan tidak dapat dibatalkan karena PJ Unit sudah memberikan keputusan."

### FR-RPA-029: Tombol Batalkan Hanya Jika Diajukan dan Belum Diputuskan
**WHEN** Kepegawaian membuka daftar presensi pada rekap dengan status "Draft", "Dikembalikan", atau "Disetujui",  
**THE SYSTEM SHALL** menyembunyikan tombol "Batalkan Pengajuan".

### FR-RPA-030: Hapus Rekap Draft
**WHEN** Kepegawaian mengklik tombol "Hapus Rekap" pada rekap dengan status "Draft",  
**THE SYSTEM SHALL**:
1. Tampilkan konfirmasi "Apakah Anda yakin ingin menghapus rekap presensi ini? Data akan dihapus permanen."
2. **IF** user konfirmasi, hapus record `presensi_report` dan semua `presensi_bulanan` terkait (cascade delete)
3. Catat audit log: "Hapus Rekap Presensi Draft"
4. Redirect ke halaman daftar presensi

### FR-RPA-031: Tombol Hapus Hanya Jika Draft
**WHEN** Kepegawaian membuka daftar presensi pada rekap dengan status selain "Draft",  
**THE SYSTEM SHALL** menyembunyikan tombol "Hapus Rekap".

---

## 5. PERSETUJUAN PJ UNIT

### FR-RPA-032: Daftar Rekap Menunggu Persetujuan
**WHEN** PJ Unit mengakses halaman "Approval Presensi",  
**THE SYSTEM SHALL** menampilkan daftar rekap presensi dengan:
- Filter status: Semua, Menunggu, Disetujui, Dikembalikan
- Filter jenis: Semua, Dosen, Tendik
- Kolom: Periode, Jenis Pegawai, Jumlah Pegawai, Status, Tanggal Diajukan, Aksi

**AND** sistem hanya menampilkan rekap untuk unit PJ yang login.

### FR-RPA-033: Mode Lihat Rekap - Ringkasan
**WHEN** PJ Unit membuka detail rekap presensi,  
**THE SYSTEM SHALL** secara default menampilkan mode "Ringkasan" dengan:
- Total pegawai
- Total hari kerja rata-rata
- Total hari hadir rata-rata
- Total hari tidak hadir
- Total cuti/izin
- Pegawai dengan kehadiran < 50% (highlight merah)
- Pegawai dengan keterlambatan > 10 kali (khusus tendik, highlight kuning)

### FR-RPA-034: Mode Lihat Rekap - Detail Per Baris
**WHEN** PJ Unit mengklik tombol "Lihat Detail Per Baris" pada detail rekap presensi,  
**THE SYSTEM SHALL** menampilkan tabel dengan semua baris pegawai beserta:
- NIP, Nama
- Hari Kerja, Hadir, Tidak Hadir, Cuti, Alfa
- Jam Masuk, Jam Pulang, Menit Terlambat, Menit Pulang Cepat (khusus tendik)
- Status Validasi (Valid, Tidak Layak Bayar, Hukuman Aktif)
- Alasan Koreksi (jika ada)

### FR-RPA-035: Setujui Rekap Presensi
**WHEN** PJ Unit mengklik tombol "Setujui" pada rekap dengan status "Diajukan",  
**THE SYSTEM SHALL**:
1. Tampilkan konfirmasi modal dengan warning: "Setelah disetujui, data akan terkunci permanen dan tidak dapat diubah lagi oleh siapa pun termasuk UPT Remunerasi. Lanjutkan?"
2. Tampilkan textarea catatan (opsional)
3. **IF** user konfirmasi:
   - Ubah `status_approval` menjadi "disetujui"
   - Set `approved_by_nip` = NIP PJ Unit
   - Set `approved_at` = timestamp sekarang
   - Set `catatan_approval` = catatan yang diinput
   - Set `siap_perhitungan` = true
   - Catat audit log: "Setujui Rekap Presensi"
   - Kirim notifikasi ke Kepegawaian unit
   - Tampilkan notifikasi sukses

### FR-RPA-036: Kembalikan Rekap Presensi
**WHEN** PJ Unit mengklik tombol "Kembalikan" pada rekap dengan status "Diajukan",  
**THE SYSTEM SHALL**:
1. Tampilkan modal form dengan:
   - Textarea "Alasan Dikembalikan" (wajib, minimal 10 karakter)
   - Pesan: "Rekap akan dikembalikan ke Kepegawaian untuk diperbaiki."
2. **IF** user submit:
   - Validasi alasan tidak boleh kosong dan minimal 10 karakter
   - Ubah `status_approval` menjadi "dikembalikan"
   - Set `dikembalikan_by_nip` = NIP PJ Unit
   - Set `dikembalikan_at` = timestamp sekarang
   - Set `catatan_dikembalikan` = alasan yang diinput
   - Catat audit log: "Kembalikan Rekap Presensi dengan alasan: {alasan}"
   - Kirim notifikasi ke Kepegawaian unit dengan alasan
   - Tampilkan notifikasi sukses

### FR-RPA-037: Validasi Alasan Kembalikan Wajib
**WHEN** PJ Unit mengklik "Kembalikan" tanpa mengisi alasan atau alasan kurang dari 10 karakter,  
**THE SYSTEM SHALL** menampilkan error "Alasan dikembalikan wajib diisi minimal 10 karakter" dan tidak memproses pengembalian.

### FR-RPA-038: Tombol Setujui/Kembalikan Hanya Jika Diajukan
**WHEN** PJ Unit membuka detail rekap dengan status selain "Diajukan",  
**THE SYSTEM SHALL** menyembunyikan tombol "Setujui" dan "Kembalikan".

---

## 6. LOCKING PERMANEN SETELAH DISETUJUI

### FR-RPA-039: Lock UI Setelah Disetujui
**WHEN** Kepegawaian membuka daftar presensi pada rekap dengan status "Disetujui",  
**THE SYSTEM SHALL**:
1. Tampilkan badge "Terkunci Permanen" dengan warna hijau
2. Sembunyikan tombol: "Edit", "Impor Ulang", "Ajukan", "Batalkan", "Hapus"
3. Tampilkan pesan info: "Data telah disetujui PJ Unit dan terkunci permanen untuk perhitungan P1."

### FR-RPA-040: Tolak Edit Jika Disetujui (Backend)
**WHEN** Kepegawaian mencoba mengedit baris presensi pada rekap dengan status "Disetujui" melalui API,  
**THE SYSTEM SHALL** menolak request dengan HTTP 403 Forbidden dan pesan: "Data telah disetujui dan tidak dapat diubah."

### FR-RPA-041: Tolak Impor Ulang Jika Disetujui (Backend)
**WHEN** Kepegawaian mencoba impor ulang presensi pada rekap dengan status "Disetujui" melalui API,  
**THE SYSTEM SHALL** menolak request dengan HTTP 403 Forbidden dan pesan: "Rekap telah disetujui dan tidak dapat diimpor ulang."

### FR-RPA-042: Tolak Hapus Jika Disetujui (Backend)
**WHEN** siapa pun (termasuk UPT Remunerasi) mencoba menghapus rekap dengan status "Disetujui" melalui API,  
**THE SYSTEM SHALL** menolak request dengan HTTP 403 Forbidden dan pesan: "Rekap yang telah disetujui tidak dapat dihapus."

### FR-RPA-043: Tolak Ubah Status Jika Disetujui (Backend)
**WHEN** siapa pun mencoba mengubah `status_approval` dari "disetujui" ke status lain melalui API,  
**THE SYSTEM SHALL** menolak request dengan HTTP 403 Forbidden dan pesan: "Status disetujui bersifat permanen dan tidak dapat diubah."

---

## 7. HAK AKSES

### FR-RPA-044: Akses Kepegawaian Hanya Unit Sendiri
**WHEN** Kepegawaian mengakses fitur presensi (impor, edit, ajukan, lihat),  
**THE SYSTEM SHALL** memfilter data hanya untuk `unit_id` yang sesuai dengan unit Kepegawaian yang login.

**IF** Kepegawaian mencoba akses rekap unit lain melalui API,  
**THEN** sistem menolak dengan HTTP 403 Forbidden dan pesan: "Akses ditolak: Anda hanya dapat mengelola presensi unit Anda sendiri."

### FR-RPA-045: Akses PJ Hanya Unit Sendiri
**WHEN** PJ Unit mengakses fitur approval presensi,  
**THE SYSTEM SHALL** memfilter data hanya untuk `unit_id` yang sesuai dengan unit PJ yang login.

**IF** PJ Unit mencoba approve/kembalikan rekap unit lain melalui API,  
**THEN** sistem menolak dengan HTTP 403 Forbidden dan pesan: "Akses ditolak: Anda hanya dapat menyetujui presensi unit Anda sendiri."

### FR-RPA-046: Verifikator dan UPT Read-Only
**WHEN** Verifikator atau UPT Remunerasi mengakses daftar presensi,  
**THE SYSTEM SHALL**:
1. Menampilkan data presensi dari semua unit (tidak difilter unit)
2. Menyembunyikan tombol aksi (Edit, Impor, Ajukan, Setujui, dll)
3. Menampilkan badge "Read-Only" atau "Audit Log"
4. Hanya menampilkan rekap dengan status "Disetujui" (untuk perhitungan P1)

---

## 8. JEJAK AUDIT

### FR-RPA-047: Log Impor Presensi
**WHEN** Kepegawaian berhasil impor presensi (dosen atau tendik),  
**THE SYSTEM SHALL** mencatat audit log dengan:
- NIP = NIP Kepegawaian yang impor
- unit_id = unit presensi
- aksi = "Impor Presensi Dosen" atau "Impor Presensi Tendik"
- objek_type = "PresensiReport"
- objek_id = ID presensi_report
- nilai_sesudah = { jenis_pegawai, jumlah_valid, jumlah_gagal, periode }
- alasan = "Impor file: {nama_file}"
- dicatat_at = timestamp

### FR-RPA-048: Log Edit Baris Presensi
**WHEN** Kepegawaian menyimpan perubahan edit baris presensi,  
**THE SYSTEM SHALL** mencatat audit log dengan:
- NIP = NIP Kepegawaian
- aksi = "Edit Presensi Manual"
- objek_type = "PresensiBulanan"
- objek_id = ID presensi_bulanan
- nilai_sebelum = { hari_kerja, hadir, tidak_hadir, cuti, ... } (nilai lama)
- nilai_sesudah = { hari_kerja, hadir, tidak_hadir, cuti, ... } (nilai baru)
- alasan = alasan_koreksi yang diinput user

### FR-RPA-049: Log Ajukan Rekap
**WHEN** Kepegawaian ajukan rekap ke PJ Unit,  
**THE SYSTEM SHALL** mencatat audit log dengan:
- aksi = "Ajukan Rekap Presensi ke PJ Unit"
- nilai_sebelum = { status_approval: "draft" atau "dikembalikan" }
- nilai_sesudah = { status_approval: "diajukan" }

### FR-RPA-050: Log Batalkan Pengajuan
**WHEN** Kepegawaian batalkan pengajuan rekap,  
**THE SYSTEM SHALL** mencatat audit log dengan:
- aksi = "Batalkan Pengajuan Rekap Presensi"
- nilai_sebelum = { status_approval: "diajukan" }
- nilai_sesudah = { status_approval: "draft" }
- alasan = "Dibatalkan sebelum diputuskan PJ Unit"

### FR-RPA-051: Log Hapus Rekap
**WHEN** Kepegawaian hapus rekap draft,  
**THE SYSTEM SHALL** mencatat audit log dengan:
- aksi = "Hapus Rekap Presensi Draft"
- objek_type = "PresensiReport"
- objek_id = ID yang dihapus
- nilai_sebelum = { periode, jenis_pegawai, jumlah_valid }
- alasan = "Hapus rekap draft karena kesalahan data"

### FR-RPA-052: Log Setujui Rekap
**WHEN** PJ Unit setujui rekap,  
**THE SYSTEM SHALL** mencatat audit log dengan:
- NIP = NIP PJ Unit
- aksi = "Setujui Rekap Presensi"
- nilai_sebelum = { status_approval: "diajukan" }
- nilai_sesudah = { status_approval: "disetujui", siap_perhitungan: true }
- alasan = catatan_approval (jika ada)

### FR-RPA-053: Log Kembalikan Rekap
**WHEN** PJ Unit kembalikan rekap,  
**THE SYSTEM SHALL** mencatat audit log dengan:
- NIP = NIP PJ Unit
- aksi = "Kembalikan Rekap Presensi"
- nilai_sebelum = { status_approval: "diajukan" }
- nilai_sesudah = { status_approval: "dikembalikan" }
- alasan = catatan_dikembalikan (alasan wajib)

---

## 9. NOTIFIKASI

### FR-RPA-054: Notifikasi Ajukan ke PJ
**WHEN** Kepegawaian ajukan rekap presensi ke PJ Unit,  
**THE SYSTEM SHALL** membuat notifikasi untuk semua PJ Unit di unit tersebut dengan:
- judul = "Rekap Presensi {Jenis} Menunggu Persetujuan"
- pesan = "Rekap presensi {jenis} periode {periode} untuk unit {nama_unit} telah diajukan dan menunggu persetujuan Anda."
- dibaca = false

### FR-RPA-055: Notifikasi Disetujui ke Kepegawaian
**WHEN** PJ Unit setujui rekap presensi,  
**THE SYSTEM SHALL** membuat notifikasi untuk Kepegawaian yang mengajukan dengan:
- judul = "Rekap Presensi {Jenis} Telah Disetujui"
- pesan = "Rekap presensi {jenis} periode {periode} telah disetujui oleh PJ Unit. Data telah terkunci dan siap untuk perhitungan P1."
- dibaca = false

### FR-RPA-056: Notifikasi Dikembalikan ke Kepegawaian
**WHEN** PJ Unit kembalikan rekap presensi,  
**THE SYSTEM SHALL** membuat notifikasi untuk Kepegawaian yang mengajukan dengan:
- judul = "Rekap Presensi {Jenis} Dikembalikan"
- pesan = "Rekap presensi {jenis} periode {periode} dikembalikan oleh PJ Unit dengan alasan: {alasan}. Silakan perbaiki dan ajukan kembali."
- dibaca = false

---

## 10. SKENARIO NEGATIF

### FR-RPA-057: Tolak Impor Jika Periode Terkunci
**WHEN** Kepegawaian mencoba impor presensi pada periode yang sudah terkunci oleh sistem (pengajuan P1 dan amprah selesai),  
**THE SYSTEM SHALL** menolak dengan HTTP 423 Locked dan pesan: "Periode {periode} sudah terkunci karena pengajuan P1 dan amprah telah selesai. Hubungi UPT Remunerasi untuk membuka kunci."

### FR-RPA-058: Tolak Edit Jika Status Diajukan
**WHEN** Kepegawaian mencoba edit baris presensi pada rekap dengan status "Diajukan",  
**THE SYSTEM SHALL** menolak dengan HTTP 403 Forbidden dan pesan: "Data sedang dalam proses approval PJ Unit. Batalkan pengajuan terlebih dahulu jika ingin mengedit."

### FR-RPA-059: Tolak Ajukan Jika Tidak Ada Data
**WHEN** Kepegawaian mencoba ajukan rekap yang tidak memiliki data pegawai (jumlah_valid = 0),  
**THE SYSTEM SHALL** menolak dengan HTTP 422 Unprocessable Entity dan pesan: "Rekap harus memiliki minimal 1 pegawai untuk dapat diajukan."

### FR-RPA-060: Tolak Batalkan Jika Sudah Diputuskan
**WHEN** Kepegawaian mencoba batalkan pengajuan pada rekap yang sudah disetujui/dikembalikan oleh PJ,  
**THE SYSTEM SHALL** menolak dengan HTTP 403 Forbidden dan pesan: "Pengajuan tidak dapat dibatalkan karena PJ Unit sudah memberikan keputusan."

### FR-RPA-061: Tolak Setujui/Kembalikan Jika Bukan PJ Unit Tersebut
**WHEN** PJ Unit dari unit A mencoba setujui/kembalikan rekap dari unit B,  
**THE SYSTEM SHALL** menolak dengan HTTP 403 Forbidden dan pesan: "Akses ditolak: Anda hanya dapat menyetujui presensi unit Anda sendiri."

### FR-RPA-062: Tolak Kembalikan Tanpa Alasan
**WHEN** PJ Unit mencoba kembalikan rekap tanpa mengisi alasan atau alasan kurang dari 10 karakter,  
**THE SYSTEM SHALL** menolak dengan HTTP 422 Unprocessable Entity dan pesan: "Alasan dikembalikan wajib diisi minimal 10 karakter."

### FR-RPA-063: Tolak Impor NIP Duplikat Dalam File
**WHEN** file impor presensi memiliki NIP yang sama muncul lebih dari satu kali,  
**THE SYSTEM SHALL** menolak baris kedua dan seterusnya dengan alasan: "NIP {nip} duplikat di dalam file impor yang sama (sudah ada pada baris #{baris_pertama})."

### FR-RPA-064: Tolak Impor Jenis Pegawai Tidak Sesuai
**WHEN** file impor presensi dosen memiliki NIP dengan jenis "Tenaga Kependidikan",  
**THE SYSTEM SHALL** menolak baris dengan alasan: "NIP {nip} adalah Tenaga Kependidikan, gunakan fitur Impor Presensi Tendik."

**AND VICE VERSA** untuk impor tendik dengan NIP dosen.

---

## 11. INTEGRASI DENGAN MODUL PERHITUNGAN P1

### FR-RPA-065: Filter Rekap untuk Perhitungan P1
**WHEN** modul perhitungan P1 membaca data presensi,  
**THE SYSTEM SHALL** hanya menggunakan rekap dengan:
- `status_approval` = "disetujui"
- `siap_perhitungan` = true

**AND** sistem mengabaikan rekap dengan status Draft, Diajukan, atau Dikembalikan.

### FR-RPA-066: Data Keterlambatan Tendik untuk Perhitungan
**WHEN** modul perhitungan P1 menghitung potongan untuk tendik,  
**THE SYSTEM SHALL** membaca field `menit_terlambat` dan `menit_pulang_cepat` dari tabel `presensi_bulanan`.

**IF** field tersebut NULL atau 0, sistem tidak menerapkan potongan keterlambatan.

---

## Glossary

- **Dosen:** Pegawai dengan `jenis = "Dosen"`
- **Tendik:** Pegawai dengan `jenis = "Tenaga Kependidikan"`
- **Rekap Presensi:** Satu record di tabel `presensi_report` yang merepresentasikan kumpulan data presensi untuk satu unit, satu periode bulan, dan satu jenis pegawai (dosen/tendik)
- **Baris Presensi:** Satu record di tabel `presensi_bulanan` yang merepresentasikan data kehadiran satu pegawai pada satu periode
- **Kepegawaian:** Role `peran = "kepegawaian"` di tabel `role_unit`
- **PJ Unit:** Role `peran = "penanggung_jawab"` di tabel `role_unit`
- **Status Approval:** Enum di tabel `presensi_report`: draft, diajukan, disetujui, dikembalikan
- **Locking Permanen:** Data dengan status "disetujui" tidak dapat diubah oleh siapa pun termasuk UPT Remunerasi

---

## Acceptance Criteria Summary

1. ✅ Import dosen dan tendik terpisah dengan validasi jenis pegawai
2. ✅ Edit manual baris presensi (hari kerja, hadir, cuti, jam masuk/pulang untuk tendik)
3. ✅ Flow status: Draft → Diajukan → Disetujui/Dikembalikan
4. ✅ Kepegawaian bisa batalkan pengajuan sebelum PJ putuskan
5. ✅ PJ bisa kembalikan dengan alasan (wajib)
6. ✅ Locking permanen setelah disetujui (no edit, no delete)
7. ✅ Hak akses: Kepegawaian dan PJ hanya unit sendiri
8. ✅ Jejak audit untuk semua aksi
9. ✅ Notifikasi ke PJ saat ada pengajuan, ke Kepegawaian saat disetujui/dikembalikan
10. ✅ Validasi NIP, jenis pegawai, format file, periode terkunci
11. ✅ Perhitungan keterlambatan dan pulang cepat untuk tendik
12. ✅ Modul P1 hanya baca rekap yang disetujui

---

**STATUS:** Requirements DRAFT lengkap. Menunggu review dan persetujuan sebelum lanjut ke design.md.
