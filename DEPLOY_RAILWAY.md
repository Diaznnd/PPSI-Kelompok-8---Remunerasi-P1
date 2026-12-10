# Deploy SIREMUN-P1 ke Railway

Tidak perlu Docker. Railway membangun aplikasi otomatis dengan **Railpack**:
- Laravel di-build dan dijalankan dengan FrankenPHP. Setiap kali container start, Railpack otomatis menjalankan `migrate`, `storage:link`, dan `optimize`.
- Frontend Vite disajikan sebagai situs statis (SPA) dengan Caddy.
- HTTPS otomatis untuk domain `*.up.railway.app`.

## Struktur project
Satu project Railway, empat service, semuanya dari repo GitHub yang sama:

| Service | Root Directory | Isi |
|---|---|---|
| `MySQL` | — | Database (+ New → Database → MySQL). Nama service **harus** `MySQL` agar `${{MySQL.*}}` di template variabel bekerja. |
| `backend` | `/backend` | API Laravel + Volume berkas upload |
| `frontend` | `/frontend` | Aplikasi React (Vite) |
| `scheduler` | `/backend` | Penjadwal harian (`tokens:cleanup`, `hukdis:ingatkan-pemulihan`) |

## Langkah
1. **New Project → Deploy from GitHub repo**: pilih repo ini dan branch yang akan dipakai. Service pertama yang terbentuk jadikan `backend`.
2. **Tambah database:** + New → Database → **MySQL**.
3. **Service `backend`:**
   1. Settings → Source → **Root Directory** `/backend`.
   2. Settings → Networking → **Generate Domain**, lalu catat alamatnya.
   3. Variables → **Raw Editor**: tempel isi [`backend/.env.railway.example`](backend/.env.railway.example), lalu isi `APP_KEY`, `APP_URL`, dan `FRONTEND_URL`. Buat `APP_KEY` di laptop dengan `php artisan key:generate --show`.
   4. **Volume:** klik kanan service → Attach Volume, mount path `/app/storage/app`. Ini wajib, karena SK hukdis, dokumen usulan, dan bukti pengaduan disimpan di sini, dan disk container direset setiap deploy.
4. **Service `frontend`:** + New → GitHub Repo → repo yang sama.
   1. Root Directory `/frontend`.
   2. Generate Domain, lalu isi alamat ini ke `FRONTEND_URL` di backend.
   3. Variables: isi [`frontend/.env.railway.example`](frontend/.env.railway.example) (`VITE_API_URL`).
5. **Service `scheduler`:** + New → GitHub Repo → repo yang sama.
   1. Root Directory `/backend`.
   2. Settings → Deploy → **Custom Start Command**: `php artisan schedule:work`. Dengan start command sendiri, migrate otomatis tidak ikut berjalan di sini.
   3. Variables: sama dengan backend. Bisa pakai *Shared Variables* agar cukup diisi sekali.
   4. Tidak perlu domain atau volume.
6. **Data awal (sekali saja)** lewat Railway CLI:
   ```bash
   npm i -g @railway/cli
   railway login
   railway link          # pilih project & service backend
   railway ssh           # masuk ke container backend
   php artisan db:seed --force
   ```
   `DatabaseSeeder` membuat parameter, unit, grade, **50 pegawai data uji fiktif**, dan akun Verifikator/UPT. Untuk produksi sungguhan, ganti dulu dengan data asli.

## Setelah deploy
- Buka domain frontend, login, lalu coba unggah berkas (mis. SK hukdis) dan unduh kembali.
- Setelah HTTPS terbukti stabil, naikkan `HSTS_MAX_AGE` di backend menjadi `31536000`.
- Setiap `git push` ke branch yang terhubung akan memicu deploy ulang otomatis.

## CI/CD
```
branch anggota ──PR──► GitHub Actions (CI) ──lulus──► merge ke main ──► Railway auto-deploy (CD)
```
- **CI**: [`.github/workflows/ci.yml`](.github/workflows/ci.yml) berjalan pada setiap PR dan push ke `main`.
  - **backend**: menyiapkan PHP 8.4 dan MySQL 8, menjalankan `migrate --seed`, lalu `php artisan test`.
  - **frontend**: menjalankan `tsc -b` dan `npm run build`.
  - Pint dan ESLint baru dilaporkan, belum memblokir, karena masih ada pelanggaran lama.
- **Railway**: lakukan pengaturan ini di setiap service (backend, frontend, scheduler).
  - Settings → Source → **Branch** `main`.
  - **Wait for CI**: aktifkan, agar deploy hanya berjalan setelah CI lulus. Opsi ini muncul setelah `ci.yml` ada di `main`.
  - **Watch Paths**: `/backend/**` untuk backend dan scheduler, `/frontend/**` untuk frontend.
- **GitHub**: Settings → Branches → rule untuk `main`.
  - **Require a pull request before merging**.
  - **Require status checks to pass**: pilih `backend` dan `frontend`. Kedua check ini baru bisa dipilih setelah workflow berjalan sekali.

## Kalau ada masalah
| Gejala | Penyebab / solusi |
|---|---|
| Login gagal, error CORS di console browser | `FRONTEND_URL` di backend harus sama persis dengan domain frontend (`https://...`, tanpa `/` di akhir) |
| Frontend memanggil `localhost:8000` | `VITE_API_URL` diisi setelah build → deploy ulang frontend |
| Error `Class "ZipArchive" not found` / ekspor Excel/PDF gagal | Pastikan `RAILPACK_PHP_EXTENSIONS=gd,zip` lalu deploy ulang |
| Halaman 404 saat di-refresh (mis. `/bendahara/perhitungan`) | Fallback SPA Railpack seharusnya aktif untuk Vite; bila tidak, lapor agar dibuatkan konfigurasi Caddy |
| Upload gagal "Permission denied" | Tambahkan variabel `RAILWAY_RUN_UID=0` di backend |
| Berkas upload hilang setelah deploy | Volume belum terpasang di `/app/storage/app` |
| Redirect berulang (`ERR_TOO_MANY_REDIRECTS`) | Isi `TRUSTED_PROXIES=*` di backend |
