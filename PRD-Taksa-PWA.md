# PRD: Taksa (Mobile-First Offline-First Personal & Side-Business Finance PWA)

- **Versi Dokumen:** 1.1
- **Tanggal:** 11 Desember 2026
- **Status:** M0 Selesai (Identitas Merek & Token Visual Terkunci, Siap M1)
- **Target Platform:** Mobile-First Progressive Web App (Android, iOS Safari, dan Desktop Browser)
- **Model Penyimpanan:** 100% Offline-First Lokal (IndexedDB) dengan Batas Adapter Siap Sinkronisasi Cloud (v2)
- **Target Lisensi Rilis Publik:** MIT License (Umum, Netral, Tanpa Data Pribadi Tertanam)

---

## 1. Ringkasan Produk & Latar Belakang

**Taksa** (bermakna ukuran, nilai, dan taksiran yang presisi) adalah aplikasi pencatatan keuangan berbasis **Progressive Web App (PWA)** yang dirancang dengan pendekatan **Mobile-First** dan **Offline-First** untuk penggunaan harian langsung di ponsel. Aplikasi ini memungkinkan pengguna umum mencatat pemasukan, pengeluaran, dan transfer antar dompet dalam hitungan detik, memisahkan pembukuan pribadi dan usaha sampingan dalam beberapa buku kas, memantau anggaran bulanan, mengelola target tabungan serta utang/piutang, dan mengekspor laporan tanpa wajib membuat akun atau bergantung pada koneksi internet.

### Masalah yang Diselesaikan
1. **Hambatan kecepatan catat di ponsel:** Banyak aplikasi keuangan menuntut terlalu banyak langkah (login berulang, layar penuh iklan, formulir panjang dengan input kecil) sehingga pengguna malas mencatat transaksi kecil harian dan arus kas menjadi tidak akurat.
2. **Tercampurnya uang pribadi dan uang usaha/proyek:** Pelajar, pekerja lepas (*freelancer*), dan pelaku usaha mikro sering menyimpan seluruh transaksi dalam satu daftar tunggal sehingga saldo pribadi terlihat seolah besar padahal bercampur dengan modal operasional.
3. **Risiko privasi dan ketergantungan server:** Aplikasi pencatatan keuangan berbasis cloud umumnya menyimpan data finansial sensitif di server pihak ketiga, membutuhkan koneksi stabil saat mencatat di jalan, serta mengunci fitur ekspor laporan di balik langganan berbayar.

### Diferensiasi Produk
| Aspek | Taksa (PWA v1.0) | Aplikasi Keuangan SaaS Umum | Spreadsheet di Ponsel |
| :--- | :--- | :--- | :--- |
| **Kecepatan Catat di HP** | Bottom sheet zona ibu jari (`<= 3` ketukan, tombol nominal cepat) | Formulir multi-layar, sering terganggu iklan/upsell | Lambat, sulit mengetik dan gulir tabel di layar kecil |
| **Ketersediaan Luring** | 100% jalan tanpa sinyal (Service Worker + IndexedDB lokal) | Sering gagal muat atau butuh sinkronisasi server | Terbatas saat luring dan rentan salah rumus |
| **Privasi Data** | Data 100% di perangkat pengguna, tanpa akun/telemetri, fitur blur saldo + PIN lokal | Tersimpan di server pihak ketiga, wajib registrasi | Tergantung penyimpanan cloud |
| **Pemisahan Buku Kas** | Multi-buku kas (`Pribadi`, `Usaha`, dll.) + multi-dompet dalam satu aplikasi | Umumnya dibatasi pada paket berbayar | Harus buat banyak sheet dan rumus manual |
| **Kepemilikan & Ekspor** | Gratis (MIT), ekspor CSV, PDF cetak, dan Backup/Restore JSON penuh | Ekspor laporan sering berbayar | Ekspor manual, tampilan laporan kurang rapi |

### Target Pengguna (Umum & Netral)
- **Pengguna Primer:** Individu pengguna ponsel harian (mahasiswa, karyawan, keluarga muda) yang ingin memantau arus kas bulanan, anggaran, dan tabungan secara cepat tanpa hambatan login.
- **Pengguna Sekunder:** Pekerja lepas (*freelancer*) dan pemilik usaha mikro yang membutuhkan buku kas terpisah untuk memantau modal, pengeluaran operasional, serta catatan utang/piutang klien secara mandiri.

### Prinsip Netralitas & Privasi Publik
- **Nol data pribadi atau instansi tertanam:** Seluruh data bawaan aplikasi bersifat 100% netral (contoh kategori standar seperti `Gaji`, `Usaha`, `Makan & Minum`, `Transportasi`, `Tagihan`, `Tabungan`), tanpa nama pribadi, bisnis spesifik, kredensial, atau PIN default.
- **Nol telemetri dan nol pelacakan:** Aplikasi tidak mengirim data transaksi ke server eksternal mana pun.

---

## 2. Ruang Lingkup Produk (v1.0)

### Masuk Ruang Lingkup (In-Scope v1.0)

#### A. Multi-Buku Kas (*Books*) & Multi-Dompet (*Wallets*)
- Pengguna dapat membuat dan beralih antar **Buku Kas** (bawaan awal: 1 buku `Pribadi`; pengguna bebas menambah buku lain seperti `Usaha`, `Proyek`, atau `Keluarga`).
- Setiap buku kas memiliki daftar **Dompet** terpisah (contoh: `Tunai`, `Rekening Bank`, `E-Wallet`, `Tabungan`) dengan saldo awal, ikon, warna aksen, serta opsi arsip dompet tanpa menghapus histori transaksi lama.
- **Transfer Antar Dompet:** Memindahkan saldo dari dompet sumber ke dompet tujuan dalam satu aksi (opsional memasukkan biaya transfer sebagai pengeluaran terpisah). Transfer memperbarui saldo kedua dompet secara atomik tanpa menggandakan total pemasukan atau pengeluaran bulanan.

#### B. Catat Transaksi Kilat 3 Detik (*Quick-Add Bottom Sheet*)
- Dibuka dari tombol utama `+` di tengah *Bottom Navigation Bar*.
- Mendukung 3 jenis transaksi: **Pengeluaran (`expense`)**, **Pemasukan (`income`)**, dan **Transfer (`transfer`)**.
- Input nominal besar ramah jempol dengan tombol tambah cepat (`+10rb`, `+20rb`, `+50rb`, `+100rb`) serta pemisah ribuan otomatis.
- Pilihan dompet berbentuk chip gulir horizontal dan grid kategori 1 ketuk (otomatis menyesuaikan jenis Pemasukan/Pengeluaran).
- Bidang opsional yang ringkas: tanggal & jam (default waktu saat ini), serta catatan singkat.
- **Keamanan dari salah pencet:** Aksi hapus transaksi memakai *soft delete* dengan **Undo Toast 5 detik** sebelum benar-benar dipindahkan ke arsip hapus.

#### C. Kategori Kustom
- Paket kategori bawaan yang rapi dan netral saat pertama kali digunakan.
- Pengguna bebas menambah kategori baru, mengubah nama/ikon/warna, atau menyembunyikan (mengarsipkan) kategori yang tidak dipakai.

#### D. Dashboard Arus Kas & Analitik Ringkas
- **Kartu Total Saldo:** Menampilkan total saldo gabungan buku kas aktif, tombol **Privasi Blur (ikon mata)** 1 ketuk untuk menyamarkan seluruh nominal saat dibuka di tempat umum, serta pemilih periode bulan.
- **Ringkasan Bulan Berjalan:** Total Pemasukan, Total Pengeluaran, Selisih Bersih (*Net Cashflow*), dan indikator perbandingan persentase terhadap bulan sebelumnya.
- **Strip Dompet Cepat:** Daftar horizontal dompet aktif beserta saldo terkini.
- **Transaksi Terbaru & Analitik:** Daftar 5 transaksi terakhir, grafik batang/garis tren arus kas 6 bulan terakhir, serta rincian Top 5 kategori pengeluaran terbesar bulan berjalan.

#### E. Riwayat Transaksi, Pencarian & Filter
- Daftar transaksi dikelompokkan berdasarkan hari (`Hari Ini`, `Kemarin`, tanggal) beserta subtotal harian.
- Filter kombinasional: jenis transaksi, dompet, kategori, rentang tanggal/bulan, serta pencarian kata kunci pada catatan atau nama kategori.
- Interaksi geser (*swipe*) atau menu aksi cepat pada item transaksi untuk edit dan hapus.

#### F. Anggaran Bulanan (*Budgets*)
- Menetapkan batas pengeluaran bulanan per kategori atau batas total per buku kas.
- Bilah progres otomatis menampilkan nominal terpakai, sisa anggaran, dan status warna bertingkat:
  - `< 80%`: Aman.
  - `80%` hingga `99%`: Mendekati batas.
  - `>= 100%`: Melampaui anggaran.

#### G. Transaksi Rutin (*Recurring Rules*)
- Menjadwalkan pemasukan atau tagihan berulang dengan frekuensi `Harian`, `Mingguan`, atau `Bulanan` (dengan tanggal jatuh tempo).
- Mendukung mode pengingat konfirmasi 1 ketuk di Beranda (*due reminder*) maupun pencatatan otomatis saat aplikasi dibuka pada/setelah tanggal jatuh tempo (idempoten, dijamin tidak tercatat ganda meski aplikasi dibuka berkali-kali di hari yang sama).

#### H. Target Tabungan (*Savings Goals*)
- Membuat kantong target (nama target, nominal target, tenggat waktu opsional, ikon, dan tautan dompet opsional).
- Mencatat setoran atau penarikan target, menampilkan persentase capaian, sisa dana yang dibutuhkan, dan estimasi setoran bulanan bila tenggat diisi.

#### I. Utang & Piutang (*Debts & Receivables*)
- Mencatat transaksi **Utang** (kewajiban yang harus dibayar pengguna) dan **Piutang** (tagihan kepada pihak lain) lengkap dengan nama pihak, nominal pokok, tanggal transaksi, jatuh tempo opsional, dan catatan.
- Mendukung pencatatan **cicilan bertahap** hingga status berubah otomatis menjadi `Lunas`, disertai opsi menyinkronkan setiap pembayaran cicilan sebagai mutasi saldo dompet.

#### J. Laporan, Backup JSON & Keamanan Lokal
- **Ekspor CSV:** Unduh daftar transaksi terfilter dalam format `.csv` (UTF-8 dengan BOM opsional agar langsung rapi saat dibuka di Excel/Google Sheets).
- **Ekspor PDF Cetak Rapi:** Menghasilkan ringkasan laporan bulanan (identitas buku kas, periode, ringkasan pemasukan/pengeluaran/saldo, top kategori, dan tabel transaksi) yang siap cetak atau disimpan sebagai PDF di ponsel.
- **Backup & Restore JSON (Skema v1):** Ekspor seluruh data lokal menjadi 1 berkas `.json`, dan impor kembali dengan pratinjau jumlah data serta validasi skema ketat sebelum memulihkan data (mencegah data korup).
- **Kunci PIN 6 Digit Opsional:** Pengguna dapat mengaktifkan kunci PIN lokal untuk melindungi akses aplikasi. Hash PIN disimpan secara aman menggunakan `Web Crypto API` (`PBKDF2-SHA256` dengan salt acak per perangkat), dilengkapi opsi *auto-lock* setelah jeda tidak aktif dan nol PIN bawaan.
- **Installable PWA & Mode Tema:** Manifest PWA penuh (ikon adaptif, mode `standalone`), Service Worker *offline precache*, serta pilihan tema **Terang**, **Gelap**, atau **Ikuti Sistem**.

### Di Luar Ruang Lingkup (Out-of-Scope v1.0 / Rencana v2.0)
- Sinkronisasi cloud real-time multi-perangkat dan autentikasi akun online (v1.0 hanya menyiapkan batas *repository adapter* agar v2.0 dapat menambah adapter Supabase/cloud tanpa merombak UI).
- Pemindaian struk belanja otomatis berbasis AI/OCR.
- Integrasi langsung (*scraping* atau API) ke mutasi rekening bank atau e-wallet pihak ketiga.
- Sistem akuntansi *double-entry* penuh (jurnal umum, buku besar, neraca akuntansi formal).
- Konversi otomatis multi-mata uang real-time (v1.0 mendukung pemilihan mata uang per buku kas dengan bawaan `IDR`, tanpa konversi kurs lintas mata uang).

---

## 3. Alur Pengguna & Peta Navigasi Mobile-First

### Alur Utama Pengguna
```mermaid
flowchart TD
    A["Buka Taksa PWA di Ponsel"] --> B{"Kunci PIN Aktif?"}
    B -- "Ya" --> C["Layar Verifikasi PIN 6 Digit"]
    B -- "Tidak" --> D{"Kunjungan Pertama?"}
    C --> D
    D -- "Ya" --> E["Setup Kilat 1 Langkah: Nama Buku & Saldo Awal Dompet (Bisa Dilewati)"]
    D -- "Tidak" --> F["Proses Cek Tagihan/Transaksi Rutin Jatuh Tempo"]
    E --> G["Beranda (Total Saldo, Blur Privasi, Arus Kas Bulan Ini)"]
    F --> G
    G --> H["Ketuk Tombol + (Tengah Bottom Nav)"]
    H --> I["Bottom Sheet Catat 3 Detik (Keluar / Masuk / Transfer)"]
    I --> J["Simpan Atomik ke IndexedDB + Perbarui Saldo Dompet"]
    J --> K["Toast Konfirmasi + Opsi Undo"]
```

### Peta Navigasi 5 Slot Zona Ibu Jari (*Bottom Navigation Bar*)
| Slot | Label | Fungsi Utama |
| :---: | :--- | :--- |
| 1 | **Beranda** | Pengalih Buku Kas, Total Saldo + Privasi Blur, ringkasan bulan ini, strip dompet, pengingat rutin jatuh tempo, dan transaksi terbaru |
| 2 | **Riwayat** | Daftar transaksi harian lengkap, pencarian kata kunci, filter multi-kriteria (dompet, kategori, jenis, periode), edit & hapus dengan Undo |
| 3 | **`+` (Utama)** | Tombol aksi menonjol di tengah untuk membuka *Quick-Add Bottom Sheet* dari halaman mana saja |
| 4 | **Anggaran** | Progres anggaran bulanan per kategori, indikator batas `80%`/`100%`, grafik tren 6 bulan, dan Top 5 pengeluaran |
| 5 | **Lainnya** | Menu terpusat menuju: Kelola Buku Kas & Dompet, Kategori Kustom, Transaksi Rutin, Target Tabungan, Utang & Piutang, Ekspor CSV/PDF, Backup/Restore JSON, Tema, dan Kunci PIN |

---

## 4. Arsitektur Sistem & Skema Data Lokal

### Prinsip Arsitektur
1. **Aritmetika Bilangan Bulat (*Integer Minor Units*):** Seluruh nominal uang disimpan sebagai bilangan bulat (`integer`, misal `25000` untuk `Rp 25.000`) guna menghindari galat presisi *floating-point* JavaScript (`0.1 + 0.2 !== 0.3`).
2. **Transaksi Basis Data Atomik:** Setiap pencatatan, perubahan, penghapusan, atau transfer transaksi mengeksekusi pembaruan tabel `transactions` dan kalkulasi saldo `wallets` di dalam satu transaksi atomik IndexedDB (`Dexie.transaction('rw', ...)`).
3. **Pemisahan Layer Adapter (`FinanceRepository`):** Komponen UI tidak memanggil IndexedDB secara langsung, melainkan melalui antarmuka `FinanceRepository` (`src/data/repository.ts`) dengan implementasi default `IndexedDbRepository` (`src/data/indexedDbRepository.ts`). Pola ini menjaga kode tetap bersih, mudah diuji lewat unit test, dan siap diperluas ke adapter cloud pada v2.0.

### Skema Tabel IndexedDB (`TaksaDB`, Versi Skema `1`)

| Tabel | Primary Key & Indeks Utama | Kolom Inti |
| :--- | :--- | :--- |
| `books` | `id` (UUID), `isArchived`, `sortOrder` | `id`, `name`, `currency` (default `"IDR"`), `icon`, `isArchived`, `createdAt`, `updatedAt` |
| `wallets` | `id`, `bookId`, `[bookId+isArchived]` | `id`, `bookId`, `name`, `type` (`cash` / `bank` / `ewallet` / `savings` / `other`), `initialBalance`, `currentBalance`, `color`, `icon`, `isArchived`, `createdAt`, `updatedAt` |
| `categories` | `id`, `bookId`, `[bookId+type]` | `id`, `bookId`, `name`, `type` (`income` / `expense`), `icon`, `color`, `isDefault`, `isArchived` |
| `transactions` | `id`, `bookId`, `[bookId+date]`, `[walletId+date]`, `categoryId`, `deletedAt` | `id`, `bookId`, `type` (`income` / `expense` / `transfer`), `amount` (integer `> 0`), `walletId`, `toWalletId` (nullable), `adminFee` (integer `>= 0`), `categoryId` (nullable untuk transfer), `date` (ISO `YYYY-MM-DD`), `time` (`HH:mm`), `note`, `recurringRuleId` (nullable), `debtId` (nullable), `goalId` (nullable), `deletedAt` (nullable), `createdAt`, `updatedAt` |
| `budgets` | `id`, `[bookId+month]`, `[bookId+month+categoryId]` | `id`, `bookId`, `month` (`YYYY-MM`), `categoryId` (nullable = anggaran total buku), `limitAmount` (integer `> 0`), `createdAt`, `updatedAt` |
| `recurring_rules` | `id`, `bookId`, `nextRunDate`, `isActive` | `id`, `bookId`, `title`, `type` (`income` / `expense`), `amount`, `walletId`, `categoryId`, `frequency` (`daily` / `weekly` / `monthly`), `dayOfMonth`, `mode` (`reminder` / `auto`), `nextRunDate`, `lastRunDate`, `isActive` |
| `savings_goals` | `id`, `bookId`, `status` | `id`, `bookId`, `name`, `targetAmount`, `currentAmount`, `deadlineDate` (nullable), `linkedWalletId` (nullable), `icon`, `color`, `status` (`active` / `completed` / `archived`), `createdAt`, `updatedAt` |
| `debts` | `id`, `bookId`, `[bookId+status]` | `id`, `bookId`, `kind` (`payable` / `receivable`), `personName`, `principalAmount`, `paidAmount`, `dueDate` (nullable), `note`, `status` (`open` / `paid`), `createdAt`, `updatedAt` |
| `debt_payments` | `id`, `debtId`, `paidAt` | `id`, `debtId`, `amount`, `walletId` (nullable), `transactionId` (nullable), `note`, `paidAt` |
| `app_settings` | `key` | `activeBookId`, `theme` (`light` / `dark` / `system`), `privacyBlur`, `pinEnabled`, `pinHash`, `pinSalt`, `autoLockMinutes`, `lastBackupAt`, `schemaVersion` |

### Aturan Integritas Saldo
- Saldo dompet selalu dapat direkonsiliasi ulang (*deterministic recompute*) dari `initialBalance + sum(income) - sum(expense) + sum(transfer_in) - sum(transfer_out) - sum(adminFee)` pada seluruh transaksi dengan `deletedAt === null`.
- Fungsi rekonsiliasi saldo tersedia secara otomatis saat proses Restore JSON dan dapat dijalankan sebagai pengaman integritas data.

---

## 5. Spesifikasi UX Mobile-First & Slot Referensi Desain Visual

### Standar Ergonomi Ponsel (Wajib Dipenuhi Apapun Gaya Visualnya)
1. **Desain Mobile-First Sejati:** Dioptimalkan pertama kali untuk lebar layar ponsel `360 px` hingga `430 px` tanpa gulir horizontal (`overflow-x: hidden` bersih tanpa memotong elemen). Saat dibuka di tablet atau desktop, aplikasi tampil rapi dalam tata letak responsif proporsional (panel terpusat atau dua kolom bersih tanpa ruang kosong canggung).
2. **Zona Ibu Jari & Target Sentuh:** Seluruh elemen interaktif utama (tab navigasi bawah, tombol `+`, tombol nominal cepat, chip dompet, tombol simpan) berada pada zona jangkauan ibu jari dengan luas target sentuh minimal `48 x 48 px`.
3. **Viewport & Safe-Area Native:** Menggunakan tinggi dinamis `100dvh` agar papan ketik virtual ponsel tidak menutupi tombol simpan, serta `padding` adaptif memakai `env(safe-area-inset-top)` dan `env(safe-area-inset-bottom)` untuk poni (*notch*) dan bilah gestur Android/iOS.
4. **Keterbacaan & Aksesibilitas:** Kontras teks dan angka nominal memenuhi WCAG AA (`>= 4.5:1`), angka mata uang memakai `font-variant-numeric: tabular-nums` agar deretan nominal sejajar rapi, serta dukungan penuh mode Terang dan Gelap.
5. **Umpan Balik Instan:** Transisi bottom sheet halus, *optimistic state* `< 50 ms` saat menyimpan transaksi, dan *empty state* yang membantu (bukan layar kosong membingungkan) saat buku kas baru belum memiliki data.

### Sistem Identitas & Token Visual Terkunci (M0 - Takaran OLED)
> **Status Token Visual:** *Terkunci dan teraudit (WCAG AA) pada `src/styles/tokens.css`, `public/icons/`, dan panduan merek `brand-identity/taksa/kit/A/taksa-guidelines.pdf`.*

- **Identitas & Logo:** Arah **Takaran OLED** menggunakan simbol huruf `T` geometris dengan palang atas terbelah potongan miring 45 derajat (melambangkan presisi ukuran dan pemisahan buku kas pribadi serta usaha) berpadu wordmark **Taksa**.
- **Palet Warna (Adaptasi Referensi OLED Fintech + Mode Terang):**
  - **Mode Gelap OLED (Utama):** Latar `#000000`, permukaan kartu `#0F0F13` dengan garis batas halus `rgba(255, 255, 255, 0.08)`, permukaan sekunder `#1C1B20`, teks `#F3F3F5` (kontras `18.95:1`), teks redup `#A1A1A5` (`8.16:1`), aksen primer `#9C74FD` (`#8538FD` pada kartu hero saldo), pemasukan `#3FC6A0`, pengeluaran `#FE8477`, peringatan `#E59B37`.
  - **Mode Terang:** Latar `#FAFAFC`, permukaan kartu `#FFFFFF`, teks `#1C1B20` (`16.42:1`), teks redup `#55545A` (`7.19:1`), primer `#8538FD` dengan teks putih `#FFFFFF` (`5.27:1`), pemasukan `#08795E`, pengeluaran `#B4312B`, peringatan `#8F5A06`.
- **Tipografi Luring:** **Hanken Grotesk** (`OFL-1.1`, variable `wght` 400-700, ~29 KB WOFF2, angka tabular bawaan) menggantikan font komersial *Lufga* dari referensi visual agar 100% kompatibel dengan lisensi MIT dan precache luring.
- **Pola Komponen Kunci:** Kartu hero saldo dengan sudut besar (`26 px`) dan tombol aksi cepat transparan, bilah progres anggaran bergaya segmen (*pill-tick progress*), judul dua nada (*two-tone header*), serta *Floating Bottom Dock* berbentuk kapsul dengan tombol utama `+` menonjol di tengah.

---

## 6. Keamanan, Privasi & Reliabilitas Offline PWA

- **Kunci PIN Lokal Aman:** PIN 6 digit tidak pernah disimpan dalam teks polos. Aplikasi menghasilkan salt kriptografis 16-byte (`crypto.getRandomValues`) dan menghitung hash `PBKDF2` (`SHA-256`, `100.000` iterasi) menggunakan Web Crypto API bawaan peramban. Setelah 5 kali salah memasukkan PIN, aplikasi menerapkan jeda tunggu (*cooldown*) 30 detik.
- **Perlindungan Data Cadangan:** Berkas ekspor JSON memuat `schemaVersion: 1`, `exportedAt`, dan checksum/metadata jumlah baris. Proses impor menjalankan validasi skema penuh (`zod` atau validator tipe ketat) dan meminta konfirmasi eksplisit pengguna sebelum mengganti data aktif.
- **Ketahanan Luring (*Offline Reliability*):** `vite-plugin-pwa` (Workbox) melakukan precache seluruh bundel JS, CSS, font lokal, dan ikon aplikasi. Pengguna dapat mematikan data seluler/Wi-Fi, membuka ikon Taksa dari layar utama ponsel, mencatat transaksi, mengecek anggaran, dan melihat grafik tanpa satu pun error jaringan.

---

## 7. Tech Stack & Struktur Folder Proyek

### Tech Stack Utama
- **Frontend:** React 19, TypeScript 5.7 (strict mode), Vite 6
- **Styling:** Tailwind CSS v4 + CSS Design Tokens (`tokens.css` mengikuti referensi desain pengguna)
- **Penyimpanan Lokal:** IndexedDB via `Dexie.js` (dengan lapisan abstraksi `FinanceRepository`)
- **PWA & Offline:** `vite-plugin-pwa` (Workbox precache + manifest instalasi Android/iOS)
- **Ikon & Grafik:** `lucide-react` + komponen grafik SVG ringan responsif (tanpa dependensi berat yang memperlambat muat di ponsel)
- **Ekspor Laporan:** Generator CSV murni TypeScript + cetak/ekspor PDF berbasis tampilan cetak bersih (`@media print` / generator PDF ringan)
- **Pengujian:** Vitest (unit test kalkulasi saldo, anggaran, transfer, recurring, backup/restore) + Playwright (uji alur mobile viewport `360px`/`390px` dan mode offline)

### Struktur Folder Target (`D:\1. Proyek\1. Aplikasi\21. Taksa\`)
```text
21. Taksa/
├── PRD-Taksa-PWA.md
├── README.md
├── LICENSE
├── package.json
├── vite.config.ts
├── public/
│   └── icons/                  # Ikon PWA adaptif (192, 512, maskable, apple-touch-icon)
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles/
│   │   ├── tokens.css          # Token warna, tipografi, radius (diisi dari referensi desain)
│   │   └── print.css           # Tata letak khusus ekspor PDF cetak
│   ├── types/
│   │   └── finance.ts          # Kontrak tipe data seluruh entitas
│   ├── data/
│   │   ├── db.ts               # Definisi skema Dexie IndexedDB
│   │   ├── repository.ts       # Antarmuka FinanceRepository (siap adapter v2)
│   │   ├── indexedDbRepository.ts
│   │   ├── balanceEngine.ts    # Kalkulasi & rekonsiliasi saldo integer atomik
│   │   ├── backupService.ts    # Ekspor/validasi/restore JSON v1 & CSV
│   │   ├── pinCrypto.ts        # PBKDF2-SHA256 PIN hashing & verifikasi
│   │   └── defaultSeeds.ts     # Kategori & buku kas awal 100% netral
│   ├── hooks/                  # React hooks untuk state buku aktif, transaksi, filter, tema
│   ├── components/
│   │   ├── layout/             # MobileShell, BottomNav, TopHeader, SafeArea
│   │   ├── sheets/             # QuickAddSheet (3-detik), FilterSheet, PinLockOverlay
│   │   ├── charts/             # Grafik tren 6 bulan & rincian kategori
│   │   └── ui/                 # Primitif tombol, kartu, badge, modal, toast Undo
│   └── pages/
│       ├── HomePage.tsx
│       ├── HistoryPage.tsx
│       ├── BudgetPage.tsx
│       ├── MorePage.tsx
│       ├── WalletsPage.tsx
│       ├── RecurringPage.tsx
│       ├── GoalsPage.tsx
│       ├── DebtsPage.tsx
│       └── SettingsPage.tsx
└── tests/
    ├── unit/                   # Vitest: saldo, transfer, anggaran, recurring, backup, PIN
    └── e2e/                    # Playwright: alur HP 390x844 & simulasi offline
```

---

## 8. Urutan Milestone Eksekusi

| Milestone | Fokus Pengerjaan | Keluaran Terverifikasi |
| :---: | :--- | :--- |
| **M0** | **Kunci Referensi Desain & Token Visual** | Pengguna mengirim contoh desain -> ekstraksi token warna, tipografi, gaya komponen ke `tokens.css` & persetujuan arah visual |
| **M1** | **Fondasi Proyek, Skema DB & Engine Saldo** | Scaffold Vite + React 19 + TS + Tailwind v4 + PWA + `Dexie` + `balanceEngine.ts` + `pinCrypto.ts` + unit test Vitest lulus 100% |
| **M2** | **Inti Mobile-First: Beranda, Quick-Add 3 Detik & Riwayat** | `BottomNav`, `QuickAddSheet` (Keluar/Masuk/Transfer), Multi-Buku, Multi-Dompet, Kategori Kustom, Privacy Blur, Riwayat + Filter + Undo Toast |
| **M3** | **Modul Kontrol Keuangan** | Anggaran Bulanan (`80%`/`100%`), Transaksi Rutin (Reminder & Auto-Log idempoten), Target Tabungan, serta Utang & Piutang dengan cicilan |
| **M4** | **Analitik, Ekspor Laporan, Backup & Keamanan PIN** | Grafik tren 6 bulan, Top 5 pengeluaran, Ekspor CSV, Cetak/PDF laporan, Backup/Restore JSON v1 tervalidasi, serta Kunci PIN 6 digit |
| **M5** | **QA Mobile-First, Audit Offline & Kesiapan Repo Publik** | Uji viewport `360px`/`390px`/`430px` & desktop, uji mode offline PWA, `npm run typecheck`, `npm test`, `npm run build` lulus `Exit Code 0`, `README.md` publik siap rilis |

---

## 9. Acceptance Criteria & Checklist Pengujian

Aplikasi **Taksa v1.0** dinyatakan selesai dan siap dirilis publik apabila seluruh kriteria berikut lulus verifikasi nyata:

- [ ] **Catat Kilat 3 Detik:** Mencatat pengeluaran, pemasukan, dan transfer dari tombol `+` di ponsel membutuhkan maksimal 3 sampai 4 ketukan, langsung memperbarui saldo dompet terkait, dan mendukung Undo 5 detik saat dihapus.
- [ ] **Akurasi Matematika Saldo:** Pengujian unit membuktikan tidak ada galat pembulatan pada ribuan transaksi, transfer antar dompet tidak menggandakan total pemasukan/pengeluaran, dan rekonsiliasi saldo identik 100% dengan riwayat aktif.
- [ ] **Isolasi Buku Kas:** Perpindahan antar buku kas (misal `Pribadi` ke `Usaha`) memisahkan seluruh dompet, transaksi, anggaran, target, utang/piutang, dan grafik secara penuh tanpa kebocoran data lintas buku.
- [ ] **Kemandirian Luring (Offline PWA):** Aplikasi dapat di-install ke layar utama ponsel dan seluruh fitur CRUD, filter, anggaran, serta ekspor CSV/JSON tetap berjalan normal tanpa error saat koneksi internet dimatikan total.
- [ ] **Backup & Restore Aman:** Berkas JSON hasil ekspor dapat diimpor ulang untuk memulihkan 100% entitas dan saldo; berkas JSON yang rusak atau tidak valid ditolak dengan pesan jelas tanpa merusak data yang sedang ada.
- [ ] **Privasi & PIN Lokal:** Tombol privasi menyamarkan seluruh angka nominal di layar; fitur PIN 6 digit memblokir akses saat aplikasi dibuka ulang dan tidak menggunakan kata sandi atau PIN bawaan apa pun.
- [ ] **Kualitas UI Mobile-First:** Zero horizontal overflow pada lebar `360 px`, `390 px`, dan `430 px`, target sentuh utama `>= 48 px`, kontras teks WCAG AA (`>= 4.5:1`) pada mode Terang dan Gelap, serta sesuai 100% dengan referensi desain yang dikirim pengguna.
- [ ] **Kebersihan Kode & Rilis Publik:** Nol `TODO` tersisa, nol data pribadi/rahasia di dalam repo, dan seluruh perintah `typecheck`, `vitest`, serta `build` berakhir dengan `Exit Code 0`.
