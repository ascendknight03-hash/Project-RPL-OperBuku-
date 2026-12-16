# Petunjuk Menjalankan Aplikasi OperBuku

Dokumen ini berisi panduan lengkap untuk menginstal, menjalankan, menguji, dan membangun aplikasi **OperBuku** (frontend React + Vite dan backend lokal Node.js + SQLite) di lingkungan lokal Anda.

---

## 1. Prasyarat Sistem (Prerequisites)

Sebelum memulai, pastikan perangkat Anda sudah terpasang:

- **Node.js**: Versi **v22.5+** atau **v24.x** (dibutuhkan untuk modul bawaan `node:sqlite`).  
  *Cek versi:* `node -v`
- **npm**: Paket manajer resmi bawaan Node.js (versi 9.x ke atas).  
  *Cek versi:* `npm -v`
- **Web Browser Modern**: Google Chrome, Mozilla Firefox, Microsoft Edge, atau Safari.

---

## 2. Langkah-Langkah Instalasi & Menjalankan Aplikasi

### Langkah 1: Buka Terminal & Masuk ke Direktori Proyek
```bash
cd lecturer-github-tracker
```

### Langkah 2: Pasang Dependensi Proyek
```bash
npm install
```

### Langkah 3: Jalankan Aplikasi (Backend API + Frontend Dev Server)
```bash
npm run dev
```
Perintah di atas menjalankan `scripts/dev.mjs` yang otomatis menyalakan:
- **Backend API & SQLite**: `http://localhost:3001` (menyimpan database di `server/data/operbuku.sqlite` dan foto unggahan di `server/uploads/`).
- **Frontend Vite**: `http://localhost:5173` (dengan proxy `/api` dan `/uploads` menuju backend).

### Langkah 4: Buka Aplikasi di Browser
Akses alamat:
```text
http://localhost:5173
```

---

## 3. Daftar Perintah yang Tersedia (NPM Scripts)

| Perintah | Deskripsi |
| :--- | :--- |
| `npm run dev` | Menjalankan server backend (`3001`) dan frontend Vite (`5173`) sekaligus. |
| `npm run server` | Menjalankan hanya server API backend lokal (`server/index.mjs`). |
| `npm run dev:client` | Menjalankan hanya frontend Vite tanpa backend. |
| `npm test` | Menjalankan seluruh unit test dan test API integrasi menggunakan **Vitest**. |
| `npm run build` | Menjalankan pemeriksaan tipe TypeScript (`tsc -b`) dan build produksi ke `dist/`. |
| `npm run preview` | Mempratinjau hasil build produksi dari folder `dist/`. |

---

## 4. Akun Demo & Panduan Verifikasi Alur

Saat backend pertama kali dijalankan, database SQLite otomatis diisi dengan data contoh dan akun demo berikut (juga tersedia tombol isi cepat di modal **Masuk**):

| Peran | Email | Kata Sandi | Keterangan |
| :--- | :--- | :--- | :--- |
| **Mahasiswa** | `nadia@std.itb.ac.id` | `mahasiswa123` | Akun mahasiswa biasa |
| **Mahasiswa · Komunitas** | `hmif@std.itb.ac.id` | `komunitas123` | Memiliki badge **Komunitas** dari Admin |
| **Admin** | `admin@operbuku.id` | `admin123` | Akses **Panel Admin** moderasi & badge |

### Alur yang Dapat Diuji

1. **Pengunjung → Mahasiswa & Privasi WhatsApp**:
   - Buka detail buku saat belum login: tombol WhatsApp terkunci (`Masuk untuk lihat WhatsApp pemilik`) dan nomor tidak dikirim oleh API.
   - Klik **Daftar**, isi email & kata sandi, lalu lengkapi profil sekali (Nama, Kampus, Jurusan, No. WA format `08...` atau `628...`).
   - Nomor WhatsApp pemilik langsung terbuka dengan pesan template otomatis.
2. **Pencarian, Filter Semester 1–8, Simpanan, & Shortcut**:
   - Tekan `Ctrl+K` / `⌘ K` untuk fokus ke pencarian; coba filter `Semester 1`–`Semester 8`.
   - Klik ikon hati pada kartu buku, lalu klik menu **Simpanan** di navigasi atas (daftar tetap tersimpan saat refresh).
3. **Pemilik, Upload Foto Riil, & Dashboard**:
   - Klik **Titipkan buku** (data diri terisi otomatis dari profil; harga terkunci `Rp0` untuk skema `Hibah`/`Barter`), unggah foto JPG/PNG/WEBP, lalu terbitkan.
   - Buka **Dashboard** untuk mengubah status (`Tersedia → Dipesan → Selesai` atau batal `Dipesan → Tersedia`), menyunting detail, atau mencabut listing.
4. **Laporan & Moderasi Admin**:
   - Masuk sebagai Mahasiswa lain, buka detail buku orang lain, lalu klik **Laporkan listing mencurigakan**.
   - Masuk sebagai `admin@operbuku.id`, buka menu **Admin** → tinjau laporan → turunkan listing / blokir akun (pemilik menerima notifikasi di ikon lonceng) atau berikan badge **Komunitas** ke akun HMJ.

---

## 5. Menjalankan Pengujian Otomatis

```bash
npm test
```
Vitest menjalankan:
- `src/catalog.test.ts` (filter katalog, semester 1–8, simpanan, normalisasi harga & WhatsApp)
- `src/listingStorage.test.ts` (validasi penyimpanan lokal)
- `server/app.test.mjs` (autentikasi, privasi WhatsApp, onboarding profil, dashboard, upload foto, laporan, notifikasi, dan moderasi Admin)

---

## 6. Penyelesaian Masalah (Troubleshooting)

- **Reset Database & Foto Lokal:**
  Hapus file di folder `server/data/operbuku.sqlite` dan isi `server/uploads/`, lalu jalankan ulang `npm run dev` untuk mengembalikan data awal.
- **Port 3001 atau 5173 sudah digunakan:**
  Hentikan proses lain di port tersebut atau atur variabel lingkungan `PORT` sebelum menjalankan backend.

---

## 7. Menggunakan TiDB Cloud (database online)

Secara bawaan, tanpa konfigurasi apa pun, backend memakai SQLite lokal (cocok untuk test dan percobaan). Jika variable `TIDB_HOST` diisi, backend otomatis memakai **TiDB Cloud** lewat driver `mysql2` dengan koneksi terenkripsi (TLS).

1. Pasang dependensi baru dan perbarui lockfile, lalu commit `package-lock.json`:
   ```bash
   npm install
   ```
2. Buat tabel di TiDB (SQL Editor) atau biarkan aplikasi membuatnya sendiri saat pertama kali jalan (`CREATE TABLE IF NOT EXISTS`).
3. Salin `.env.example` menjadi `.env`, lalu isi `TIDB_HOST`, `TIDB_PORT`, `TIDB_USER`, `TIDB_PASSWORD`, `TIDB_DATABASE` dari TiDB Cloud (**Connect → Connect With: General**). File `.env` sudah ada di `.gitignore`; jangan di-commit.
4. Jalankan `npm run dev`. Log akan menampilkan `[db] Terhubung ke TiDB ...`.

**Vercel:** isi variable yang sama di *Project → Settings → Environment Variables* (Production, Preview, Development), lalu **redeploy**. Di Vercel, aplikasi akan menolak start bila `TIDB_HOST` belum diisi.

**Akun demo:** saat tabel `users` masih kosong, aplikasi mengisi akun dan buku contoh (termasuk `admin@operbuku.id` / `admin123`). Untuk situs yang dipakai orang lain, set `SEED_DEMO_DATA=false` atau ganti password admin.

**Catatan:** foto unggahan masih disimpan di folder lokal (`/tmp` di Vercel) sehingga tidak permanen di Vercel; perlu penyimpanan terpisah (mis. Vercel Blob).

