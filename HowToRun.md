# Petunjuk Menjalankan Aplikasi OperBuku

Dokumen ini berisi panduan lengkap untuk menginstal, menjalankan, menguji, dan membangun aplikasi **OperBuku** di lingkungan lokal Anda.

---

## 1. Prasyarat Sistem (Prerequisites)

Sebelum memulai, pastikan perangkat Anda sudah terpasang:

- **Node.js**: Versi LTS yang direkomendasikan (v18.x atau v20.x ke atas).  
  *Cek versi:* `node -v`
- **npm**: Paket manajer resmi bawaan Node.js (versi 9.x ke atas).  
  *Cek versi:* `npm -v`
- **Web Browser Modern**: Google Chrome, Mozilla Firefox, Microsoft Edge, atau Safari.

---

## 2. Langkah-Langkah Instalasi & Menjalankan Aplikasi

Ikuti tahapan berikut secara berurutan:

### Langkah 1: Buka Terminal / Command Prompt
Buka terminal (PowerShell, Command Prompt, atau Terminal Linux/macOS) dan arahkan ke direktori proyek ini:
```bash
cd lecturer-github-tracker
```
*(atau direktori tempat folder proyek ini berada)*

### Langkah 2: Pasang Dependensi Proyek
Jalankan perintah berikut untuk mengunduh semua pustaka (React, Vite, TypeScript, Lucide, Vitest, dll.):
```bash
npm install
```
> **Catatan:** Tunggu hingga proses instalasi selesai dan folder `node_modules` terbentuk.

### Langkah 3: Jalankan Server Pengembangan (Dev Server)
Mulai aplikasi dalam mode pengembangan:
```bash
npm run dev
```

Setelah server berhasil dijalankan, Anda akan melihat output serupa dengan:
```text
  VITE v6.0.7  ready in 350 ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: http://<ip-lokal>:5173/
  ➜  press h + enter to show help
```

### Langkah 4: Buka Aplikasi di Browser
Buka browser favorit Anda dan akses alamat:
```
http://localhost:5173
```

---

## 3. Daftar Perintah yang Tersedia (NPM Scripts)

Di dalam file `package.json`, tersedia beberapa skrip penting:

| Perintah | Deskripsi |
| :--- | :--- |
| `npm run dev` | Menjalankan server development dengan fitur Hot Module Replacement (HMR) pada port `5173`. |
| `npm test` | Menjalankan automated unit test menggunakan **Vitest** untuk menguji modul katalog dan penyimpanan data. |
| `npm run build` | Menjalankan pemeriksaan tipe TypeScript (`tsc -b`) dan mengompilasi aplikasi ke dalam folder `dist/` untuk produksi. |
| `npm run preview` | Menjalankan server lokal untuk mempratinjau hasil build produksi dari folder `dist/`. |

---

## 4. Panduan Verifikasi Fitur & Demo Penggunaan (MVP)

Aplikasi OperBuku memiliki dua alur utama yang dapat Anda uji:

### A. Menemukan Bahan Ajar (Katalog & Pencarian)
1. **Pencarian Bebas**: Ketik kata kunci pada kotak pencarian (misalnya `IF20`, `Kalkulus`, `Munir`, atau `diktat`). Pencarian tidak sensitif terhadap huruf besar/kecil (*case-insensitive*) dan mencakup judul, penulis, kode mata kuliah, serta tag.
2. **Filter Kombinasi**: 
   - Pilih skema distribusi: *Hibah*, *Barter*, atau *Beli murah*.
   - Pilih filter fakultas/jurusan, kampus, atau semester.
   - Hasil katalog akan langsung menyesuaikan secara otomatis.
3. **Pengurutan (Sort)**: Coba ubah urutan ke *"Harga terendah"* untuk melihat buku gratis/termurah di posisi teratas.

### B. Menerbitkan Listing Bahan Ajar Baru
1. Klik tombol **"+ Pasang Iklan"** di pojok kanan atas atau navigasi.
2. Isi formulir penerbitan buku (Judul, Penulis, Jurusan, Skema Distribusi, Titik Temu COD, Nomor WhatsApp, dll.).
3. Klik **"Terbitkan Bahan Ajar"**.
4. **Verifikasi Penyimpanan**:
   - Listing baru akan langsung muncul di katalog utama dengan badge *"Baru"*.
   - Lakukan **Refresh / Muat Ulang** halaman browser (`F5` atau `Ctrl+R`). Listing buatan Anda tetap ada karena tersimpan secara persisten di `localStorage` peramban.

### C. Menghubungi Pemilik Buku
- Pada kartu listing, klik tombol **"Hubungi via WhatsApp"** untuk membuka tautan chat WhatsApp otomatis dengan templat pesan yang sudah terisi judul buku.

---

## 5. Menjalankan Unit Test

Untuk memverifikasi integritas fungsi logika tanpa membuka browser:
```bash
npm test
```
Vitest akan menjalankan:
- `src/catalog.test.ts` (menguji filter multi-kondisi, pencarian case-insensitive, dan pengurutan harga)
- `src/listingStorage.test.ts` (menguji penyimpanan listing ke `localStorage`, pemulihan data, serta penolakan format rusak)

---

## 6. Penyelesaian Masalah (Troubleshooting)

- **Port 5173 sudah digunakan aplikasi lain:**
  Vite secara otomatis akan mencoba menggunakan port berikutnya (misalnya `5174`). Perhatikan alamat URL yang tampil pada terminal.
- **Kesalahan saat `npm install`:**
  Pastikan koneksi internet stabil dan versi Node.js memenuhi syarat (v18+). Jika masih bermasalah, hapus folder `node_modules` dan file `package-lock.json`, lalu jalankan kembali `npm install`.
- **Reset Data Listing Pengguna:**
  Data buku buatan pengguna disimpan di `localStorage` browser dengan kunci `operbuku-listings`. Anda dapat menghapusnya melalui:
  *F12 (Developer Tools) -> Tab Application -> Local Storage -> Klik kanan dan hapus key `operbuku-listings`*.

