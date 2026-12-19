# PRD — Sistem Monitoring Gudang & Dashboard Stok

---
<!-- ======================================================================= -->
<!-- ZONA ATAS: SPESIFIKASI KEBUTUHAN PRODUK (BLUEPRINT AWAL)                -->
<!-- ======================================================================= -->

## 1. Nama Projek & Problem Statement
- **Nama Projek (Tentatif):** **GudangTrack** *(dapat diubah bebas sesuai keinginan Anda sebelum atau sesudah eksekusi)*
- **Lokasi Folder Projek:** `gudang-monitor/` (folder terpisah agar tidak bercampur dengan kode projek `GerminationDash` lama; siap dipindahkan ke repositori GitHub terpisah untuk deployment Vercel).
- **Masalah yang Diselesaikan:**
  - Pencatatan barang masuk dan barang keluar yang masih manual rawan selisih stok dan salah hitung.
  - Kesulitan memantau barang yang stoknya menipis secara real-time sebelum kehabisan.
  - Pimpinan dan admin gudang membutuhkan ringkasan pergerakan stok harian/bulanan, nilai inventaris, serta laporan cepat (Excel/PDF) tanpa harus merekap ulang secara manual.
  - Staf lapangan membutuhkan input cepat lewat HP (termasuk scan barcode/QR barang) maupun pengelolaan data lengkap di layar PC/laptop.

---

## 2. Peran Pengguna (Role-Based Access Control)
| Peran | Hak Akses & Tugas Utama |
| :--- | :--- |
| **Admin** | Akses penuh: kelola master barang, kategori, lokasi/rak, atur batas stok minimum, input/koreksi/hapus transaksi masuk & keluar, ekspor laporan Excel/PDF, serta kelola akun pengguna (tambah, ubah peran, nonaktifkan). |
| **Staf Gudang** | Input & lihat transaksi barang masuk/keluar, gunakan fitur Scan Barcode/QR, lihat daftar stok real-time & peringatan stok menipis, serta ekspor laporan. *(Tidak bisa menghapus permanen transaksi atau mengelola akun user).* |
| **Pimpinan (Viewer)** | Mode pantau (*read-only*): melihat seluruh grafik Dashboard Monitoring, stok terkini, riwayat mutasi barang, peringatan stok menipis, serta mengunduh laporan Excel/PDF. *(Tidak bisa mengubah data).* |

---

## 3. Arsitektur & Lingkungan Kerja
- **Pendekatan Arsitektur:** **Modular Full-Stack** (terpisah rapi antara `frontend/`, `backend/`, dan entrypoint serverless `api/index.py`).
- **Frontend:** React + Tailwind CSS + komponen UI modern (Clean & Modern Anti-AI, palet Slate/Deep Navy + Emerald/Amber, ikon SVG vektor minimalis, tanpa emoji berlebihan).
- **Backend API:** Python FastAPI (`api/index.py` + modul terstruktur di `backend/`), mendukung pencarian, filter, dan pagination di server serta ekspor Excel (`openpyxl`) & PDF (`reportlab`).
- **Database:** Firebase **Cloud Firestore** (diakses aman melalui `firebase-admin` di backend dengan transaksi atomik untuk konsistensi stok).
- **Hosting & Deployment:** **Vercel** (Frontend statis + Backend Serverless Python dalam 1 domain *same-origin*, otomatis HTTPS sehingga kamera scanner HP berfungsi normal).
- **Target Perangkat:** **Responsif Keduanya (HP & PC)**:
  - **Mobile (HP):** Navigasi ringkas di atas dengan menu **"Lainnya"** di kanan, kartu KPI 2 kolom, form input cepat ramah jempol, dan tombol Scan Barcode/QR langsung.
  - **Desktop (PC/Laptop):** Dashboard lebar dengan grid KPI 3 kolom, grafik pergerakan stok, dan tabel multi-kolom yang proporsional tanpa pemotongan teks penting.

---

## 4. Alur Kerja Aplikasi (User Flow)
1. **Login & Deteksi Peran:** Pengguna masuk dengan Email & Password → diarahkan otomatis sesuai hak aksesnya (Pimpinan langsung ke Dashboard, Staf/Admin bisa mengakses input & transaksi).
2. **Dashboard Monitoring (Halaman Utama):**
   - Menampilkan ringkasan KPI dalam Grid 2–3 kolom (Total Jenis Barang, Total Unit Stok, Barang Masuk Bulan Ini, Barang Keluar Bulan Ini, Jumlah Barang Stok Menipis/Habis).
   - Grafik tren Barang Masuk vs Barang Keluar harian/bulanan & komposisi stok per kategori.
   - Panel **Peringatan Stok Menipis** (daftar barang yang `stok <= stokMinimum`) + tombol cepat catat restock.
   - Filter periode tanggal, kategori, lokasi rak, serta tombol **Ekspor Excel / PDF**.
3. **Master Barang & Stok Real-Time:**
   - Lihat daftar seluruh barang beserta kode SKU/Barcode, kategori, satuan, lokasi rak, stok terkini, stok minimum, dan status (`Aman`, `Menipis`, `Habis`).
   - Pencarian instan & filter di backend (`limit` & `offset`), plus tombol **Scan Barcode/QR** untuk langsung mencari barang atau mengisi form transaksi.
4. **Transaksi Barang Masuk & Barang Keluar:**
   - Klik **Catat Barang Masuk** / **Catat Barang Keluar** → Nomor Transaksi otomatis terisi (`MSK-YYYYMMDD-001` / `KLR-YYYYMMDD-001`).
   - Pilih barang manual atau scan barcode/QR → isi jumlah, tanggal, supplier/penerima, nomor referensi/surat jalan, dan catatan.
   - Simpan → Backend menjalankan transaksi atomik Firestore untuk memperbarui stok barang dan mencatat riwayat mutasi secara bersamaan.
5. **Manajemen Pengguna (Khusus Admin):**
   - Tambah user baru, atur peran (`admin` / `staf` / `pimpinan`), reset password, atau nonaktifkan akun.

---

## 5. Desain Basis Data (Cloud Firestore)
> Penamaan koleksi dan field menggunakan format bersih tanpa karakter garis bawah (`_`) pada nama koleksi/sheet sesuai standar ZettBOT.

### A. Koleksi `Users`
| Field | Tipe | Keterangan | Contoh Isi |
| :--- | :--- | :--- | :--- |
| `id` | String (UUID) | ID unik user | `"u-9f21a..."` |
| `email` | String | Email login (unik, huruf kecil) | `"budi@gudang.com"` |
| `nama` | String | Nama lengkap pengguna | `"Budi Santoso"` |
| `peran` | String | `admin` / `staf` / `pimpinan` | `"staf"` |
| `passwordHash` | String | Hash bcrypt password | `"$2b$12$..."` |
| `aktif` | Boolean | Status aktif akun | `true` |
| `dibuatPada` | String (ISO) | Waktu pembuatan (WITA/UTC) | `"2026-12-19T07:30:00+08:00"` |

### B. Koleksi `MasterBarang`
| Field | Tipe | Keterangan | Contoh Isi |
| :--- | :--- | :--- | :--- |
| `id` | String (UUID) | ID dokumen barang | `"b-712c..."` |
| `kodeBarang` | String | Kode unik otomatis (`BRG-YYYYMM-XXX`) | `"BRG-202612-001"` |
| `barcode` | String | Kode barcode/QR fisik (opsional, unik jika diisi) | `"8992761139018"` |
| `namaBarang` | String | Nama lengkap barang | `"Kertas A4 80gr Sinar Dunia"` |
| `kategori` | String | Kategori barang | `"ATK"` |
| `satuan` | String | Unit satuan (Pcs, Box, Kg, Liter, Unit) | `"Rim"` |
| `lokasiRak` | String | Lokasi penyimpanan / rak | `"Rak A-02"` |
| `stokSaatIni` | Number | Jumlah stok terkini (`>= 0`) | `45` |
| `stokMinimum` | Number | Batas peringatan stok menipis (`>= 0`) | `10` |
| `statusStok` | String | Hitungan otomatis (`Aman` / `Menipis` / `Habis`) | `"Aman"` |
| `diperbaruiPada` | String (ISO) | Waktu update terakhir | `"2026-12-19T08:00:00+08:00"` |

### C. Koleksi `TransaksiGudang`
| Field | Tipe | Keterangan | Contoh Isi |
| :--- | :--- | :--- | :--- |
| `id` | String (UUID) | ID dokumen transaksi | `"t-340e..."` |
| `nomorTransaksi` | String | Kode urut otomatis (`MSK-YYYYMMDD-XXX` / `KLR-YYYYMMDD-XXX`) | `"KLR-20261219-001"` |
| `jenis` | String | `MASUK` atau `KELUAR` | `"KELUAR"` |
| `barangId` | String | Referensi `id` dari `MasterBarang` | `"b-712c..."` |
| `kodeBarang` | String | Snapshot kode barang | `"BRG-202612-001"` |
| `namaBarang` | String | Snapshot nama barang | `"Kertas A4 80gr Sinar Dunia"` |
| `satuan` | String | Snapshot satuan | `"Rim"` |
| `jumlah` | Number | Kuantitas transaksi (`> 0`) | `5` |
| `stokSebelum` | Number | Saldo stok tepat sebelum transaksi | `50` |
| `stokSesudah` | Number | Saldo stok tepat setelah transaksi | `45` |
| `tanggal` | String | Tanggal transaksi (`YYYY-MM-DD`) | `"2026-12-19"` |
| `pihakTerkait` | String | Nama Supplier (Masuk) atau Penerima/Divisi (Keluar) | `"Divisi Operasional"` |
| `referensi` | String | Nomor PO / Surat Jalan / Nota (opsional) | `"SJ-089/XII"` |
| `catatan` | String | Keterangan tambahan | `"Permintaan mingguan"` |
| `dibuatOleh` | String | Nama/email penginput | `"Budi Santoso"` |
| `dibuatPada` | String (ISO) | Waktu pencatatan server | `"2026-12-19T08:15:00+08:00"` |

### D. Koleksi `CounterKode`
| Field | Tipe | Keterangan | Contoh Isi |
| :--- | :--- | :--- | :--- |
| `id` | String | Kunci counter (`BRG-202612`, `MSK-20261219`, `KLR-20261219`) | `"KLR-20261219"` |
| `nilaiTerakhir` | Number | Angka urut tertinggi yang pernah dipakai (sinkron dengan scan `MAX + 1`) | `1` |

---

## 6. Aturan Validasi, Penanganan Teknis & Logika Khusus
1. **Validasi Anti-Stok Minus (Atomic Firestore Transaction):**
   - Saat transaksi `KELUAR` disimpan, backend membaca `stokSaatIni` di dalam `@firestore.transactional`. Jika `jumlah > stokSaatIni`, sistem menolak transaksi dengan pesan jelas (`Stok tidak mencukupi. Sisa stok: X`).
   - Penambahan/pengurangan stok dan penyimpanan log `TransaksiGudang` dieksekusi dalam 1 transaksi atomik agar tidak pernah terjadi selisih saldo.
2. **Penomoran Otomatis Sekuensial (`MAX + 1` + Transaksi):**
   - Format `BRG-YYYYMM-XXX`, `MSK-YYYYMMDD-XXX`, dan `KLR-YYYYMMDD-XXX`.
   - Dihitung di backend dengan memeriksa nilai tertinggi pada periode berjalan (tahan terhadap penghapusan baris) dan dikunci via transaksi Firestore agar aman dari tabrakan saat 2 staf menyimpan bersamaan.
   - Saat modal tambah barang/transaksi dibuka, frontend menampilkan nomor rekomendasi berikutnya secara otomatis.
3. **Radar Kendala Kamera Barcode/QR & Solusinya:**
   - Pemindaian barcode/QR menggunakan kamera browser memerlukan konteks **HTTPS** (otomatis terpenuhi saat deploy di **Vercel**, atau `localhost` saat uji lokal).
   - Jika pengguna membuka lewat browser yang memblokir izin kamera atau kamera gagal diakses, antarmuka menyediakan **fallback input kode manual** serta tombol **foto/upload gambar barcode** (`<input type="file" accept="image/*" capture="environment">`).
4. **Search, Filter & Pagination Murni di Backend + Client Cache:**
   - Seluruh daftar barang dan riwayat transaksi memakai query `limit` & `offset` serta filter di backend (`GET /api/barang`, `GET /api/transaksi`).
   - Frontend menyimpan cache di memori (React Query / state cache per parameter) + invalidasi & *Optimistic UI* saat mutasi agar perpindahan menu instan tanpa loading berulang.
5. **Integritas Data Transaksi:**
   - Barang yang sudah memiliki riwayat transaksi **tidak boleh dihapus permanen** tanpa konfirmasi aman agar jejak audit stok (`stokSebelum` → `stokSesudah`) tetap konsisten.

---

## 7. Rencana Antarmuka (UI/UX Anti-AI)
- **Gaya Visual:** *Clean & Modern* — latar abu-abu lembut (`#F8FAFC`), kartu putih bersih dengan border halus (`#E2E8F0`), aksen utama Deep Navy / Slate (`#0F172A`), aksen status Emerald (`#059669`) untuk Aman/Masuk dan Amber/Rose untuk Menipis/Keluar.
- **Navigasi Pintar:**
  - Desktop: Topbar / Sidebar bersih dengan ikon SVG inline seragam (tanpa emoji bertebaran).
  - Mobile: Topbar ringkas berisi menu utama (*Dashboard*, *Stok Barang*, *Transaksi*) + 1 tombol **"Lainnya"** di sebelah kanan untuk menu tambahan (*Laporan/Ekspor*, *Kelola User*, *Refresh Data*, *Keluar*).
- **Halaman & Komponen Utama:**
  1. `Login`: Form email + password bersih, tampilan info ringkas aplikasi.
  2. `Dashboard`: Grid KPI 2–3 kolom, grafik tren Masuk vs Keluar, grafik komposisi kategori, daftar peringatan **Stok Menipis**, aktivitas transaksi terbaru, filter tanggal/kategori + tombol Ekspor Excel/PDF.
  3. `Master Barang`: Pencarian & filter kategori/status, tombol Scan Barcode/QR, tabel responsif (wrap rapi tanpa memotong nama/kode barang), modal Tambah/Edit Barang (auto-generate `kodeBarang`), modal Detail & Kartu Stok per barang.
  4. `Transaksi Gudang`: Tab *Semua / Barang Masuk / Barang Keluar*, filter rentang tanggal, modal input cepat dengan Scan Barcode/QR + preview kalkulasi sisa stok sebelum & sesudah simpan.
  5. `Kelola User` (khusus Admin): Daftar akun, peran badge, modal Tambah/Edit/Reset Password.

---

## 8. Kriteria Pengujian (Checklist Verifikasi)
- [ ] Login berhasil untuk masing-masing peran (`Admin`, `Staf`, `Pimpinan`) dan pembatasan menu/aksi berjalan sesuai hak akses.
- [ ] Tambah barang baru otomatis menghasilkan kode `BRG-YYYYMM-001` berurutan, dan validasi menolak input angka negatif.
- [ ] Transaksi **Barang Masuk** menambah `stokSaatIni` dengan benar dan mencatat `stokSebelum` & `stokSesudah`.
- [ ] Transaksi **Barang Keluar** mengurangi `stokSaatIni`; jika jumlah melebihi sisa stok, sistem **menolak** dengan notifikasi error dan stok tidak berubah.
- [ ] Barang dengan `stokSaatIni <= stokMinimum` otomatis muncul di panel **Peringatan Stok Menipis** pada Dashboard.
- [ ] Fitur Scan Barcode/QR dapat memindai (atau memakai input manual fallback) dan langsung memilih barang di form.
- [ ] Ekspor laporan **Excel (.xlsx)** dan **PDF** menghasilkan data yang sesuai dengan filter aktif.
- [ ] Tampilan di layar HP (390px) rapi: kartu KPI tampil 2 kolom, menu "Lainnya" bekerja, tombol tidak macet saat error, dan teks tabel terbaca utuh.

---
<!-- ======================================================================= -->
<!-- ZONA BAWAH: MASTER CONTEXT & LOGIKA SISTEM TERKINI (LIVING CONTEXT)     -->
<!-- ======================================================================= -->

## 9. Master Context & Logika Sistem Terkini

### Status Arsitektur & Lingkungan Aktif
- **Status:** Implementasi Fase 1 Selesai (Siap uji coba & deployment).
- **Target Stack:** React + Vite + Tailwind CSS (`frontend/`) + FastAPI Python Serverless (`api/index.py`, `backend/`) + Firebase Cloud Firestore + Vercel Deployment.
- **Direktori Target:** `gudang-monitor/` (terpisah dari projek `GerminationDash`).
- **Endpoint API Aktif:**
  - Auth: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
  - Users (Admin): `GET/POST /api/users`, `PUT/DELETE /api/users/{id}`
  - Kode Otomatis: `GET /api/kode/next?jenis=BRG|MASUK|KELUAR`
  - Master Barang: `GET /api/barang` (search, filter, limit/offset), `GET /api/barang/barcode/{code}`, `POST /api/barang`, `PUT /api/barang/{id}`, `DELETE /api/barang/{id}`
  - Transaksi: `GET /api/transaksi` (search, filter, limit/offset), `POST /api/transaksi` (atomik MASUK/KELUAR)
  - Dashboard & Laporan: `GET /api/dashboard`, `GET /api/export/excel`, `GET /api/export/pdf`

### Skema Database Aktif
- `Users`: `id`, `email`, `nama`, `peran`, `passwordHash`, `aktif`, `dibuatPada`
- `MasterBarang`: `id`, `kodeBarang`, `barcode`, `namaBarang`, `kategori`, `satuan`, `lokasiRak`, `stokSaatIni`, `stokMinimum`, `statusStok`, `dibuatOleh`, `diperbaruiPada`
- `TransaksiGudang`: `id`, `nomorTransaksi`, `jenis`, `barangId`, `kodeBarang`, `namaBarang`, `satuan`, `jumlah`, `stokSebelum`, `stokSesudah`, `tanggal`, `pihakTerkait`, `referensi`, `catatan`, `dibuatOleh`, `dibuatPada`
- `CounterKode`: `id`, `nilaiTerakhir`

### Logika Bisnis & Formula Hitung Berlaku
- **Status Stok Barang:**
  - `Habis` jika `stokSaatIni <= 0`
  - `Menipis` jika `0 < stokSaatIni <= stokMinimum`
  - `Aman` jika `stokSaatIni > stokMinimum`
- **Mutasi Stok Atomik (`@firestore.transactional`):**
  - `MASUK`: `stokSesudah = stokSebelum + jumlah`
  - `KELUAR`: syarat wajib `jumlah <= stokSebelum`, `stokSesudah = stokSebelum - jumlah`
- **Penomoran Otomatis:** `PREFIX-YYYYMM-XXX` (`BRG`) dan `PREFIX-YYYYMMDD-XXX` (`MSK`, `KLR`) menggunakan nilai maksimum periode berjalan (`MAX + 1`) di dalam transaksi database.

### Log Pembaruan Resmi
- `2026-12-19`: Penyusunan blueprint awal `prd.md` dan implementasi penuh aplikasi **GudangTrack** di folder `gudang-monitor/`.
