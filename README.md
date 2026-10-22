# Project-RPL-OperBuku-
OperBuku adalah platform web katalog dan pertukaran buku bekas, modul, serta diktat kuliah berbasis komunitas kampus secara peer-to-peer (P2P). Platform ini menghubungkan mahasiswa yang telah menyelesaikan suatu mata kuliah dengan mahasiswa yang membutuhkan bahan ajar terkait, memangkas biaya akademis sekaligus mengurangi limbah kertas.

**Deskripsi Masalah**

    Beban Finansial Bahan Ajar: Harga buku teks akademis dan biaya cetak modul perkuliahan relatif mahal untuk mahasiswa, padahal masa pakainya umumnya hanya satu semester aktif.

    Penumpukan dan Pemborosan Fisik: Modul cetak atau diktat dosen yang sudah tidak terpakai sering kali menumpuk di kamar kos, terlupakan, atau berakhir dibuang menjadi limbah kertas saat mahasiswa lulus.

    Keterbatasan Marketplace Umum: Bahan ajar kampus lokal (seperti diktat internal dosen, modul praktikum tanpa ISBN) tidak tersedia di marketplace konvensional. Selain itu, platform umum membebankan biaya admin dan ongkos kirim yang memberatkan mahasiswa.

    Sulitnya Menemukan Relasi Lintas Angkatan: Mahasiswa baru kerap tidak memiliki jejaring kakak tingkat untuk meminjam atau meminta bahan ajar yang relevan dengan kurikulum mata kuliah yang diambil.

**Target Pengguna**

    Mahasiswa Tingkat Atas / Calon Wisudawan: Pemilik modul, diktat, dan buku referensi yang ingin mengosongkan ruang simpan kos atau mendonasikan ilmu ke adik tingkat.

    Mahasiswa Baru dan Aktif: Mahasiswa yang membutuhkan bahan ajar semester baru dengan anggaran hemat atau gratis.

    Himpunan Mahasiswa Jurusan (HMJ) / Komunitas Kampus: Pihak yang ingin mengelola inventaris donasi buku fakultas atau program kerja bank modul secara digital.

    Manfaat

    Efisiensi Finansial: Menghemat pengeluaran akademis mahasiswa melalui opsi buku murah, sistem barter, atau hibah langsung tanpa biaya perantara/ongkos kirim.

    Tepat Sasaran Kurikulum: Memudahkan pencarian bahan ajar spesifik yang persis digunakan oleh jurusan atau dosen pengampu di kampus setempat.

    Keberlanjutan Lingkungan: Mendorong siklus pemanfaatan ulang (reuse) kertas dan buku fisik lintas angkatan, mengurangi limbah akademis.

    Kolaborasi Komunitas: Membuka interaksi positif antarmahasiswa lintas semester di lingkungan kampus.

**Manfaat**

    Efisiensi Finansial: Menghemat pengeluaran akademis mahasiswa melalui opsi buku murah, sistem barter, atau hibah langsung tanpa biaya perantara/ongkos kirim.

    Tepat Sasaran Kurikulum: Memudahkan pencarian bahan ajar spesifik yang persis digunakan oleh jurusan atau dosen pengampu di kampus setempat.

    Keberlanjutan Lingkungan: Mendorong siklus pemanfaatan ulang (reuse) kertas dan buku fisik lintas angkatan, mengurangi limbah akademis.

    Kolaborasi Komunitas: Membuka interaksi positif antarmahasiswa lintas semester di lingkungan kampus.

**Fitur Utama Web**
**Katalog & Filter Akademis**: Pencarian modul berdasarkan kampus, fakultas, program studi, kode mata kuliah, dan semester sasaran.
**Pilihan Skema Distribusi**: Penanda barang untuk 3 mode: Hibah (gratis), Barter (tukar modul), atau Beli Murah (patokan harga mahasiswa).
**Profil Kondisi Barang**: Unggah foto riil, skala fisik (1–10), kelengkapan jilid, serta catatan coretan atau stabilo.
**Penentuan Titik Temu** (**COD**): Pemilihan titik temu penyerahan fisik langsung di area kampus (misal: perpustakaan, lobi fakultas, kantin).
**Integrasi Kontak WhatsApp**: Tombol penghubung langsung ke kontak pemilik buku dengan pesan templat otomatis berbasis judul modul.
**Manajemen Status**: ModulPelabelan status ketersediaan barang secara dinamis: Tersedia, Dipesan, dan Selesai.
**Dashboard Pengguna**: Halaman kelola untuk memantau, menyunting, atau mencabut daftar buku yang pernah diunggah oleh pengguna.

## MVP Version 1

MVP ini mengutamakan dua alur inti:

1. **Menemukan bahan ajar** — pencarian tanpa membedakan huruf besar/kecil pada judul, penulis, mata kuliah, kode, dan tag; filter skema, jurusan, kampus, serta semester; dan pengurutan berdasarkan harga atau listing terbaru.
2. **Menerbitkan bahan ajar** — formulir dengan kolom wajib, listing baru langsung tampil setelah berhasil disimpan, dan listing tetap tersedia setelah halaman dimuat ulang. Data listing contoh tidak disalin ke penyimpanan pengguna.

### Brief → Plan → Build → Verify

| Fitur | Brief dan acceptance criteria | Plan / Build | Verify |
|---|---|---|---|
| Katalog | Mahasiswa dapat mencari bahan ajar dan mempersempit hasil dengan filter akademis dan skema. Hasil pencarian tidak peka huruf besar/kecil; kombinasi filter harus dipenuhi sekaligus. | Pisahkan logika katalog ke fungsi yang dapat diuji; hubungkan fungsi tersebut ke kontrol katalog yang sudah ada. | `npm test` memverifikasi pencarian, kombinasi filter, dan pengurutan. Coba cari `IF20`, pilih skema dan jurusan, atau ketik kata yang tidak cocok untuk melihat keadaan kosong. |
| Terbitkan listing | Mahasiswa dapat mengisi data bahan ajar, menerbitkannya, dan melihat listing yang sama setelah aplikasi dibuka ulang. Kegagalan penyimpanan harus ditampilkan, bukan dilaporkan sebagai sukses. | Simpan hanya listing buatan pengguna di `localStorage`; gabungkan dengan data contoh saat aplikasi dibuka; validasi data tersimpan sebelum digunakan. | `npm test` memverifikasi simpan/muat ulang dan penolakan data tersimpan yang rusak. Pada demo, terbitkan listing, muat ulang halaman, lalu cari judulnya. |

### Menjalankan dan menguji

```sh
npm install
npm run dev
npm test
npm run build
```

### Catatan kolaborasi AI Agent

- **AI Agent mengerjakan:** memisahkan logika katalog dan penyimpanan agar bisa diuji, menghubungkannya ke antarmuka, menambahkan unit test, dan memperbarui instruksi menjalankan MVP.
- **Review mahasiswa:** periksa bahwa pencarian mencakup kode mata kuliah dan tag; semua filter akademis berlaku bersama; data listing contoh tidak ikut tersimpan; dan kegagalan penyimpanan memberi pesan yang jelas.
- **Verifikasi mahasiswa:** jalankan unit test dan build, lalu demonstrasikan pencarian/filter serta alur terbitkan → muat ulang → listing tetap muncul.
- **Alasan perubahan:** menguji fungsi domain secara terpisah mengurangi risiko regresi; penyimpanan yang benar membuat listing buatan mahasiswa tetap ada dan mencegah data contoh terduplikasi.

Perubahan dikerjakan per fitur dan dicatat dengan commit Git terpisah; lihat `git log --oneline` untuk riwayat implementasinya.
