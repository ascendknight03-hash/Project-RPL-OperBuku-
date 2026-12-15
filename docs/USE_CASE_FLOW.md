# Use Case & User Flow — OperBuku

Dokumen ini menetapkan peran pengguna (*roles*), siklus hidup status bahan ajar, serta alur interaksi utama pada aplikasi **OperBuku** sebagai acuan implementasi revisi.

---

## 1. Peran Pengguna (Roles)

| Peran | Deskripsi | Hak Akses Utama |
| :--- | :--- | :--- |
| **Pengunjung (Guest)** | Pengguna yang belum masuk (*login*). | Melihat katalog, mencari & memfilter bahan ajar, melihat detail kondisi serta titik temu COD. **Nomor WhatsApp pemilik disembunyikan** sampai login. |
| **Mahasiswa** | Pengguna terautentikasi (email kampus `.ac.id` / `.edu` disarankan; profil diisi sekali saat pertama kali masuk). Dapat berperan sebagai **Peminat** maupun **Pemilik**. | Melihat nomor WhatsApp pemilik & mengirim pesan template, menyimpan/favorit listing, menerbitkan listing (+ upload foto), mengubah status listing miliknya, edit/cabut listing di Dashboard, serta melaporkan listing bermasalah. |
| **Mahasiswa · Komunitas (HMJ)** | Bukan role terpisah di v1; merupakan akun **Mahasiswa** yang diberi badge **`Komunitas`** oleh Admin. | Semua hak akses Mahasiswa + identitas terverifikasi sebagai himpunan/komunitas pengelola bank modul kampus. |
| **Admin** | Pengelola platform untuk menjaga keamanan dan keabsahan katalog. | Meninjau laporan masuk dari pengguna, menurunkan (*takedown*) listing palsu/penipuan, memblokir akun pelanggar, mengirim notifikasi ke pemilik, serta memberikan/mencabut badge `Komunitas`. |

---

## 2. Siklus Hidup Status Buku

Status ketersediaan buku menjadi tulang punggung alur transaksi peer-to-peer (COD di kampus):

```mermaid
stateDiagram-v2
    [*] --> Tersedia : Pemilik menerbitkan listing
    Tersedia --> Dipesan : Ada peminat sepakat COD
    Dipesan --> Tersedia : Transaksi dibatalkan
    Dipesan --> Selesai : Serah terima COD selesai
    Tersedia --> Dicabut : Pemilik mencabut / Admin takedown
    Dipesan --> Dicabut : Admin takedown
    Selesai --> [*]
    Dicabut --> [*]
```

- **Tersedia**: Muncul aktif di katalog, tombol WhatsApp aktif bagi Mahasiswa yang sudah login.
- **Dipesan**: Sedang dalam proses COD dengan seorang peminat; tombol WhatsApp dinonaktifkan agar tidak terjadi klaim ganda. Dapat dikembalikan ke **Tersedia** jika batal.
- **Selesai**: Bahan ajar sudah berpindah tangan; tetap tercatat di riwayat Dashboard pemilik sebagai transaksi selesai.

---

## 3. Diagram Use Case

```mermaid
flowchart LR
    Guest([Pengunjung])
    Mhs([Mahasiswa / Komunitas])
    Admin([Admin])

    subgraph Publik [Area Publik]
        UC1[Jelajahi, cari, dan filter katalog]
        UC2[Lihat detail buku dan titik temu COD]
        UC3[Daftar / Login & lengkapi profil]
    end

    subgraph MahasiswaArea [Area Mahasiswa Terautentikasi]
        UC4[Lihat nomor WA & hubungi pemilik]
        UC5[Simpan / favorit bahan ajar]
        UC6[Titipkan bahan ajar + upload foto]
        UC7[Kelola Dashboard: ubah status, edit, cabut]
        UC8[Laporkan listing mencurigakan]
    end

    subgraph AdminArea [Area Moderasi Admin]
        UC9[Tinjau laporan masuk]
        UC10[Turunkan listing / blokir akun + notifikasi]
        UC11[Berikan badge Komunitas ke HMJ]
    end

    Guest --> UC1
    Guest --> UC2
    Guest --> UC3

    Mhs --> UC1
    Mhs --> UC2
    Mhs --> UC4
    Mhs --> UC5
    Mhs --> UC6
    Mhs --> UC7
    Mhs --> UC8

    Admin --> UC9
    Admin --> UC10
    Admin --> UC11
```

---

## 4. Alur Pengguna (User Flows)

### Flow 1: Pengunjung menjadi Mahasiswa

```mermaid
flowchart TD
    A[Pengunjung buka web OperBuku] --> B[Lihat katalog & detail buku]
    B --> C{Klik 'Hubungi WA' / 'Titipkan buku' / 'Simpan'}
    C -->|Belum login| D[Muncul modal Daftar / Login]
    D --> E[Masukkan email kampus & kata sandi]
    E --> F{Profil sudah lengkap?}
    F -->|Belum| G[Isi profil sekali: Nama, Kampus, Jurusan, No. WA 628...]
    G --> H[Simpan profil ke server]
    F -->|Sudah| I[Masuk sebagai Mahasiswa]
    H --> I
    I --> J[Lanjutkan aksi yang tertunda tadi]
```

### Flow 2: Flow Peminat (Mencari hingga COD)

```mermaid
flowchart TD
    A[Cari kata kunci / filter kampus, jurusan, semester, skema] --> B[Buka modal detail buku]
    B --> C[Baca skor kondisi, catatan fisik, & titik temu COD]
    C --> D{Sudah login?}
    D -->|Belum| E[Arahkan ke Login / Daftar]
    D -->|Sudah| F[Nomor WA pemilik terbuka]
    F --> G[Klik 'Tanya pemilik via WhatsApp']
    G --> H[Terbuka WhatsApp dengan pesan template otomatis]
    H --> I[Sepakat waktu & bertemu di titik COD kampus]
    I --> J[Serah terima bahan ajar]
```

### Flow 3: Flow Pemilik (Menerbitkan & Mengelola di Dashboard)

```mermaid
flowchart TD
    A[Mahasiswa klik 'Titipkan buku'] --> B[Form terisi otomatis: Nama, Kampus, Jurusan, No. WA]
    B --> C[Isi info buku, skema Hibah/Barter/Beli murah, & upload foto riil]
    C --> D[Terbit di katalog dengan status 'Tersedia']
    D --> E[Ada peminat menghubungi via WA]
    E --> F[Pemilik buka Dashboard -> ubah status ke 'Dipesan']
    F --> G{Hasil COD?}
    G -->|Berhasil| H[Ubah status ke 'Selesai']
    G -->|Batal| I[Kembalikan status ke 'Tersedia']
    D --> J[Di Dashboard, pemilik juga bisa Edit atau Cabut listing kapan saja]
```

### Flow 4: Flow Admin (Moderasi & Badge Komunitas)

```mermaid
flowchart TD
    A[Peminat melaporkan listing palsu/penipuan] --> B[Laporan masuk ke Panel Admin]
    B --> C[Admin meninjau detail listing & riwayat pemilik]
    C --> D{Terbukti melanggar?}
    D -->|Ya| E[Admin turunkan listing dan/atau blokir akun]
    E --> F[Sistem kirim notifikasi alasan ke pemilik]
    D -->|Tidak| G[Tandai laporan selesai / ditolak]
    H[Permintaan HMJ / Komunitas] --> I[Admin berikan badge 'Komunitas' pada akun Mahasiswa]
```

---

## 5. Catatan Teknis Arsitektur Revisi

- **Backend Lokal**: Node.js + Express + penyimpanan data lokal persisten (SQLite/JSON) dan upload gambar lokal sehingga listing dibagikan lintas pengguna/browser tanpa bergantung pada layanan cloud eksternal.
- **Privasi Nomor WhatsApp**: API publik katalog tidak mengembalikan nomor WhatsApp mentah kepada pengunjung yang belum terautentikasi (atau UI menyembunyikannya dan memverifikasi sesi login sebelum menampilkan tautan `wa.me`).
- **Validasi Domain**:
  - Skema `Hibah` dan `Barter` otomatis memiliki harga `0` (`Gratis`).
  - Nomor WhatsApp dinormalisasi dari format lokal (`08...` / `+628...`) ke format internasional `628...` dan divalidasi sebelum disimpan.
  - Filter semester mencakup `Semester 1` hingga `Semester 8` secara konsisten antara katalog dan formulir.
