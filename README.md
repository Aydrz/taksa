<div align="center">

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/taksa-mark-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/media/taksa-mark-light.svg" />
    <img src="docs/media/taksa-mark-light.svg" alt="Taksa Logo" width="88" height="88" />
  </picture>
</p>

<h1>Taksa</h1>

<p><strong>Aplikasi pengelola keuangan pribadi dan usaha sampingan yang 100% luring di perangkat.<br/>Catat arus kas dalam tiga detik tanpa akun, tanpa server database, dan tanpa pelacakan.</strong></p>

<p>
  <img src="https://img.shields.io/badge/React-19-18181B?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-18181B?style=flat-square&logo=typescript&logoColor=3178C6" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Vite-6-18181B?style=flat-square&logo=vite&logoColor=646CFF" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-18181B?style=flat-square&logo=tailwindcss&logoColor=06B6D4" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Capacitor-8_Android-18181B?style=flat-square&logo=capacitor&logoColor=119EFF" alt="Capacitor 8 Android" />
  <img src="https://img.shields.io/badge/Storage-IndexedDB_Local-18181B?style=flat-square" alt="IndexedDB Local-First" />
  <img src="https://img.shields.io/badge/Vitest-33%2F33_Pass-15803D?style=flat-square&logo=vitest&logoColor=FFFFFF" alt="Vitest 33 of 33 Passed" />
  <img src="https://img.shields.io/badge/License-MIT-7C3AED?style=flat-square" alt="MIT License" />
</p>

<p>
  <a href="https://github.com/Aydrz/taksa/releases/download/v0.1.0/Taksa-v0.1.0.apk">
    <img src="https://img.shields.io/badge/Unduh_APK-Taksa_v0.1.0_(3.6_MB)-8538FD?style=for-the-badge&logo=android&logoColor=FFFFFF" alt="Unduh APK Taksa v0.1.0 Pre-release" />
  </a>
  &nbsp;
  <a href="https://github.com/Aydrz/taksa/releases/tag/v0.1.0">
    <img src="https://img.shields.io/badge/Pre--release-v0.1.0_%2B_SHA256-18181B?style=for-the-badge&logo=github&logoColor=FFFFFF" alt="GitHub Pre-release v0.1.0" />
  </a>
</p>

<p>
  <a href="#tampilan-aplikasi">Tampilan</a> &middot;
  <a href="#mengapa-taksa">Keunggulan</a> &middot;
  <a href="#fitur-inti">Fitur Inti</a> &middot;
  <a href="#pembaruan-apk-otomatis">Auto-Update APK</a> &middot;
  <a href="#build-dan-pengujian">Build & Uji</a> &middot;
  <a href="#catatan-merek-dan-aset">Merek & Lisensi</a>
</p>

</div>

---

> **Pre-release (`v0.1.0`):** Taksa masih berada pada tahap rilis awal sebelum versi stabil `v1.0.0`. Seluruh fitur pencatatan luring, CRUD lengkap Buku Kas & Dompet, serta pemeriksa pembaruan APK sudah berjalan aktif, sementara uji perangkat dan poles pengalaman terus berlanjut.

**Taksa** (bermakna ukuran, nilai, dan taksiran yang presisi) hadir sebagai **Progressive Web App (PWA)** dan **Android APK (`Capacitor 8`)** yang sepenuhnya berjalan di memori perangkat Anda. Seluruh buku kas, dompet bank dan e-wallet, transaksi harian, target tabungan, catatan utang/piutang, serta logo kustom disimpan di **IndexedDB lokal** dengan aritmetika bilangan bulat tanpa error pembulatan desimal.

Saat ponsel tidak punya sinyal sekalipun, aplikasi tetap terbuka instan lengkap dengan **60 aset logo dan favicon bank/dompet digital lokal**. Ketika terhubung internet, aplikasi bisa memeriksa pembaruan rilis resmi GitHub secara opsional dengan verifikasi checksum `SHA-256`.

---

## Tampilan Aplikasi

<div align="center">

| Beranda Saldo & Akses Kilat | Dek Kartu Bank BNI (`GPN`) | Dek Kartu Digital (`QRIS`) |
| :---: | :---: | :---: |
| <img src="docs/media/taksa-home.png" alt="Beranda Taksa dengan Kartu Saldo Sutra Cahaya dan Medali Dompet" width="240" /> | <img src="docs/media/taksa-wallet-bni.png" alt="Dek Kartu Bank BNI dengan Logo GPN dan Gestur Swipe" width="240" /> | <img src="docs/media/taksa-wallet-superbank.png" alt="Dek Kartu Superbank dengan Logo QRIS" width="240" /> |

| 37 Preset Dompet & Unggah Logo | Analitik `1B` & Gauge Radial | Pengaturan & Auto-Update APK |
| :---: | :---: | :---: |
| <img src="docs/media/taksa-provider-picker.png" alt="Pemilih 37 Merek Bank, E-Wallet, Investasi dan Unggah Logo Kustom" width="240" /> | <img src="docs/media/taksa-analytics.png" alt="Analitik Keuangan Kurva Arus Kas 1B dan Busur Radial 19 Bilah" width="240" /> | <img src="docs/media/taksa-settings-updater.png" alt="Pengaturan Backup JSON, Kunci PIN 6 Digit, dan Cek Pembaruan Aplikasi" width="240" /> |

</div>

---

## Mengapa Taksa

| Aspek | Taksa (PWA & Android APK) | Aplikasi Keuangan Cloud Umum |
| :--- | :--- | :--- |
| **Privasi & Kepemilikan Data** | 100% tersimpan lokal di perangkat (IndexedDB persisten), nol akun wajib, nol telemetri, nol server pelacak | Data transaksi diunggah ke server pihak ketiga dan memerlukan login/email |
| **Ketahanan Luring** | Seluruh skrip, font Hanken Grotesk, Workbox `97` entri precache (`1288.92 KiB`), dan 60 logo merek bekerja penuh tanpa internet | Sebagian besar layar gagal dimuat atau gagal mencatat saat sinyal hilang |
| **Kecepatan Input** | Catat transaksi dalam 3 detik via `+10rb` / `+20rb` / `+50rb` / `+100rb`, *Undo Toast* 5 detik, plus mutex anti klik ganda | Banyak langkah form, tunggu respons jaringan server, rentan duplikasi saat jaringan lambat |
| **Presisi Nominal** | Seluruh kalkulasi saldo & transfer memakai aritmetika integer (`balanceEngine.ts`) | Sering bergantung pada rekonsiliasi backend terpisah |
| **Cadangan Portabel** | Ekspor CSV (UTF-8 BOM), cetak laporan web PDF, dan Backup/Restore JSON skema v1 tervalidasi Zod | Sering terkunci format ekspor berbayar |

---

## Fitur Inti

### 1. Multi-Buku Kas & 37 Preset Bank / E-Wallet / Investasi Lokal (CRUD Penuh)
- **CRUD Lengkap Buku Kas & Dompet:** Buat, ubah (nama, ikon, mata uang, penyedia, 4 digit akhir, maupun saldo awal dengan hitung ulang saldo terkini otomatis), arsipkan, atau hapus permanen beserta rekonsiliasi saldo transfer dan perlindungan agar tidak pernah menghapus buku/dompet aktif terakhir.
- Pisahkan keuangan **Pribadi**, **Usaha**, atau proyek khusus dalam beberapa buku kas, lengkap dengan pemilih kustom `TaksaSelect` dan tombol panah + dek kartu geser kiri/kanan (*rubber-band edge*).
- **60 Berkas Logo & Favicon Resmi Luring** di `public/logos/` (43 wordmark SVG/PNG penyedia, 13 favicon bulat 128px agar tidak terjepit di medali, dan 4 logo jaringan `GPN`, `VISA`, `Mastercard`, `QRIS`):
  - **Bank Umum, Syariah & BPD (12):** BNI, BRI, BCA, Mandiri, BSI, CIMB Niaga, BTN, Danamon, Permata, OCBC, BJB, Bank Kalsel.
  - **Bank Digital (8):** Superbank, Bank Jago, SeaBank, blu by BCA Digital, Jenius, Bank Neo (BNC), Allo Bank, Krom Bank.
  - **E-Wallet (8):** GoPay, DANA, OVO, ShopeePay, LinkAja, AstraPay, i.Saku, Flip.
  - **Investasi & Emas (8):** Bibit, Stockbit, Bareksa, Ajaib, Pegadaian Emas, Pluang, Pintu, Indodax.
  - **Tunai & Unggah Logo Kustom:** Resizing otomatis luring ke `128px` di perangkat dan ikut terbawa ke Backup JSON v1.

### 2. Catat Kilat 3 Detik & Proteksi Anti Klik Ganda
- Panel bawah ramah ibu jari (`QuickAddSheet`) untuk mode **Keluar**, **Masuk**, dan **Transfer**.
- Tombol cepat nominal (`+10rb`, `+20rb`, `+50rb`, `+100rb`), format ribuan otomatis, grid kategori satu ketuk, serta *Undo Toast* `5` detik saat hapus.
- Setiap tombol aksi dan baris daftar dilindungi **mutex sinkron** (`createActionLock` & `createKeyedActionLock`) beserta indikator spinner dan kunci penutupan sheet agar klik berulang tidak pernah menggandakan transaksi.

### 3. Anggaran, Analitik Kurva, Rutin, Target Tabungan & Utang/Piutang
- **Analitik Keuangan:** Kurva arus kas kronologis (`1B`, `3B`, `6B`), equalizer aktivitas, bilah progres 28 segmen, busur radial 19 bilah per kategori, batang `Sumber Dana`, cincin `Rasio Sisa`, dan Top 5 pengeluaran.
- **Transaksi Rutin:** Jadwal berulang harian/mingguan/bulanan dalam mode pengingat satu ketuk maupun pencatatan otomatis idempoten.
- **Target Tabungan & Utang/Piutang:** Kantong tabungan dengan estimasi setoran bulanan serta pencatatan utang/piutang bertahap hingga `Lunas`.

### 4. Keamanan Lokal, Backup Native & Pengalaman Mobile Halus
- **Kunci PIN 6 Digit Opsional:** Hash `PBKDF2-SHA256` (`100.000` iterasi) dengan salt acak perangkat, kunci otomatis bertempo (`1`/`5`/`15` menit), dan jeda keamanan 30 detik setelah 5 kali salah.
- **Privasi & Tema:** Mode blur saldo satu ketuk dan tema **Gelap**, **Terang**, serta **Sistem**. Di Android, ekspor CSV & JSON terhubung langsung ke `@capacitor/filesystem` + `@capacitor/share`.
- **Gerak & Aksesibilitas:** Angka saldo bergulir halus (`AnimatedMoney`), latar atmosferik GPU ringan, tombol **Back** Android native, dan dukungan penuh `prefers-reduced-motion`.

---

## Pembaruan APK Otomatis

Taksa versi Android (`id.taksa.app`) dilengkapi pemeriksa pembaruan opsional di menu **Pengaturan -> Pembaruan Aplikasi** yang menjaga privasi dan integritas rilis:

1. **Pengecekan Terbatas & Opsional:** Secara default mengecek rilis baru tiap `12` jam hanya ketika perangkat online (dapat dinonaktifkan kapan saja lewat sakelar **Cek pembaruan otomatis**).
2. **Sumber Rilis Resmi Terverifikasi:** Membandingkan versi SemVer dan `versionCode` dari `GitHub Releases API` (`releases`, termasuk kanal *pre-release* maupun rilis stabil) dengan fallback [public/version.json](public/version.json) via `raw.githubusercontent.com`.
3. **Pengunduh Native Berprogres (`TaksaUpdaterPlugin.java`):**
   - Membatasi URL unduhan strictly hanya ke domain HTTPS resmi GitHub (`github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `codeload.github.com`).
   - Memverifikasi header APK (`PK`) dan checksum **`SHA-256`** berkas sebelum membuka Android PackageInstaller lewat `FileProvider` (`REQUEST_INSTALL_PACKAGES`).
   - Memasang pembaruan di atas aplikasi terpasang dengan tanda tangan keystore yang sama sehingga **seluruh data IndexedDB lokal tetap utuh**.

### Pasang Rilis Terbaru di Android

1. Unduh **`Taksa-v0.1.0.apk`** (`3.6 MB`, `minSdkVersion 24` / Android 7.0+) dan `SHA256SUMS.txt` dari halaman [GitHub Pre-release v0.1.0](https://github.com/Aydrz/taksa/releases/tag/v0.1.0).
2. Opsional verifikasi hash (`SHA-256`):
   ```text
   63871128E9B742D052DAC5C105AC789EF7FDEB730C4E769473BE144B5A95008B  Taksa-v0.1.0.apk
   ```
3. Buka berkas APK di perangkat Android Anda, izinkan pemasangan dari sumber tepercaya bila diminta, lalu instal.

---

## Stack Teknologi

| Lapisan | Teknologi |
| :--- | :--- |
| Antarmuka & Logika | React 19, TypeScript 5.8 (`strict`), Vite 6 |
| Runtime Mobile | Capacitor 8 (`@capacitor/android`, `@capacitor/app`, `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/status-bar`) + `TaksaUpdaterPlugin` Java |
| Desain & Ikon | Tailwind CSS v4, CSS Design Tokens (`src/styles/tokens.css`), `@phosphor-icons/react`, font luring `@fontsource-variable/hanken-grotesk` |
| Penyimpanan & Offline | Dexie 4 (IndexedDB `TaksaDB` v1, 10 tabel), Zod v1 backup validation, `vite-plugin-pwa` (Workbox `generateSW`, 97 entri) |
| Pengujian | Vitest 3 + `fake-indexeddb` (7 berkas uji, `33/33` lulus) |

---

## Struktur Proyek

```text
.
├── android/                          # Proyek Android Capacitor 8 + TaksaUpdaterPlugin.java
├── docs/media/                       # Aset logo adaptif gelap/terang & 6 screenshot rilis README
├── public/
│   ├── icons/                        # Favicon & ikon PWA manifest
│   ├── logos/                        # 60 aset resmi lokal (43 providers, 13 badges, 4 networks)
│   └── version.json                  # Manifest versi & SHA-256 untuk pemeriksa pembaruan
├── scripts/build-apk.ps1             # Skrip build produksi, Capacitor sync, Gradle, zipalign, sign & SHA256SUMS
├── src/
│   ├── components/                   # Charts, Layout, BottomSheets (incl. AppUpdateSheet), UI, Wallet cards
│   ├── data/                         # Repository IndexedDB, balanceEngine, appUpdater, pinCrypto, 37 walletProviders
│   ├── hooks/                        # useTaksaStore, useAppUpdater, useAsyncAction
│   ├── pages/                        # 9 halaman utama & pengaturan
│   ├── styles/                       # Design tokens & tema Gelap/Terang/Sistem
│   └── utils/                        # Format nominal, mutex asyncLock, resize logo, bridge nativeAndroid
├── tests/unit/                       # 7 suite pengujian unit Vitest
├── PRD-Taksa-PWA.md                  # Spesifikasi arsitektur & produk
├── capacitor.config.ts
├── package.json
└── vite.config.ts
```

---

## Build dan Pengujian

### Jalankan Web / PWA Secara Lokal

```bash
npm install
npm run dev
```

### Validasi Tipe, Unit Test & Build Produksi

```bash
npm run typecheck
npm test
npm run build
npm run preview
```

### Build APK Android Rilis (`Windows / PowerShell`)

Pastikan `JAVA_HOME` (JDK 21) dan `ANDROID_HOME` (Android SDK Platform 36 & Build-Tools) telah terpasang atau tulis jalurnya di `android/local.properties` (diabaikan oleh Git, bersama keystore rilis luar repo):

```bash
npm run android:apk
```

Skrip [scripts/build-apk.ps1](./scripts/build-apk.ps1) secara otomatis menghitung `versionCode` monoton dari `package.json`, menyinkronkan aset ke `android/`, membangun Gradle APK release, menjalankan `zipalign` + `apksigner`, menulis `release/Taksa-v<versi>.apk` + `release/SHA256SUMS.txt`, serta memperbarui [public/version.json](./public/version.json).

---

## Catatan Merek dan Aset

Seluruh logo bank, bank digital, dompet elektronik, platform investasi, dan jaringan pembayaran (`GPN`, `VISA`, `Mastercard`, `QRIS`) di dalam direktori `public/logos/` adalah merek dagang terdaftar milik masing-masing pemegang merek terkait dan disertakan semata-mata sebagai identitas visual pilihan dompet lokal pada aplikasi.

## Lisensi

Kode sumber Taksa dirilis di bawah lisensi [MIT](./LICENSE).
