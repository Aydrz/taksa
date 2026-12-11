# Taksa

Aplikasi pencatatan keuangan pribadi dan usaha sampingan berbasis **Progressive Web App (PWA)** dan **Android APK Offline-First** (`Capacitor 8`). Seluruh transaksi, dompet, logo kustom, dan cadangan tersimpan 100% lokal di perangkat (IndexedDB) tanpa akun, tanpa server database, dan tanpa pelacakan.

## Fitur Utama (v1.0)

- **Multi-Buku Kas & Multi-Dompet:** Pisahkan pembukuan `Pribadi`, `Usaha`, atau proyek lain lengkap dengan dek kartu interaktif yang mendukung **geser kiri/kanan (swipe)**, tombol panah papan ketik, serta transfer antar dompet atomik.
- **37 Preset Rekening, E-Wallet & Investasi Lokal:** Dilengkapi aset logo resmi dan favicon lokal yang ter-precache 100% luring untuk Bank Umum/Syariah/BPD (BNI, BRI, BCA, Mandiri, BSI, CIMB Niaga, BTN, Danamon, Permata, OCBC, BJB, Bank Kalsel), Bank Digital (Superbank, Bank Jago, SeaBank, blu, Jenius, Bank Neo, Allo Bank, Krom Bank), E-Wallet (GoPay, DANA, OVO, ShopeePay, LinkAja, AstraPay, i.Saku, Flip), Investasi & Emas (Bibit, Stockbit, Bareksa, Ajaib, Pegadaian Emas, Pluang, Pintu, Indodax), Tunai, serta unggah logo kustom luring 128px.
- **Catat Kilat 3 Detik:** Panel bawah ramah ibu jari (`QuickAddSheet`) dengan tombol tambah nominal cepat (`+10rb`, `+20rb`, `+50rb`, `+100rb`), pemisah ribuan otomatis, grid kategori 1 ketuk, dan *Undo Toast* 5 detik untuk pembatalan hapus.
- **Anti Klik Ganda & Animasi Halus:** Setiap form dan aksi per baris dilindungi mutex sinkron (`createActionLock` / `createKeyedActionLock`) dengan indikator loading eksplisit dan kunci penutupan panel saat menyimpan. Angka saldo utama dan kartu bergulir halus saat berubah (`AnimatedMoney`), dipadukan transisi GPU ringan dan latar atmosferik yang menghormati `prefers-reduced-motion`.
- **Analitik & Anggaran:** Grafik kurva area arus kas (`1B`, `3B`, `6B`) dengan equalizer aktivitas, bilah progres 28 segmen, busur radial 19 bilah per kategori, batang `Sumber Dana`, cincin `Rasio Sisa`, dan Top 5 pengeluaran.
- **Transaksi Rutin, Target Tabungan & Utang/Piutang:** Jadwal berulang harian/mingguan/bulanan (mode pengingat maupun otomatis idempoten), kantong tabungan dengan estimasi setoran bulanan, serta pencatatan utang/piutang dengan cicilan bertahap hingga `Lunas`.
- **Ekspor, Cadangan & Kunci PIN Lokal:** Ekspor CSV (UTF-8 BOM) & Backup/Restore JSON skema v1 tervalidasi ketat (di Android terhubung langsung ke lembar Simpan/Bagikan native), tampilan cetak/PDF web, tema **Gelap**, **Terang**, dan **Sistem**, mode privasi blur 1 ketuk, serta kunci PIN 6 digit opsional (`PBKDF2-SHA256`, 100.000 iterasi, salt acak perangkat, jeda 30 detik setelah 5 kali salah).
- **Pembaruan APK Otomatis (Opsional saat Online):** Pemeriksa pembaruan di menu **Pengaturan -> Pembaruan Aplikasi** memeriksa rilis terbaru dari GitHub Releases (`public/version.json` + GitHub Releases API), mengunduh APK bertanda tangan resmi di dalam aplikasi Android dengan verifikasi checksum `SHA-256`, lalu membuka pemasang sistem Android tanpa menghapus data lokal.

## Stack Teknologi

- React 19, TypeScript 5.8 (strict), Vite 6
- Capacitor 8 (`@capacitor/android`, `@capacitor/app`, `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/status-bar`)
- Tailwind CSS v4 + CSS Design Tokens (`src/styles/tokens.css`)
- Ikonografi `@phosphor-icons/react`
- Tipografi luring **Hanken Grotesk** (`@fontsource-variable/hanken-grotesk`, OFL-1.1)
- IndexedDB via Dexie 4 di balik antarmuka `FinanceRepository`
- `vite-plugin-pwa` (Workbox precache penuh untuk pemakaian luring)
- Validasi skema cadangan dengan Zod & pengujian unit dengan Vitest

## Menjalankan Web / PWA Secara Lokal

```bash
npm install
npm run dev
```

## Pengujian & Build Produksi

```bash
npm run typecheck
npm test
npm run build
npm run preview
```

## Build APK Android Luring

Pastikan `JAVA_HOME` (JDK 21) dan `ANDROID_HOME` (Android SDK Platform 36 & Build-Tools) telah terkonfigurasi atau tertulis pada `android/local.properties` (diabaikan oleh Git):

```bash
npm run android:apk
```

Skrip [scripts/build-apk.ps1](./scripts/build-apk.ps1) akan membuild bundle produksi web, menyinkronkan aset ke Capacitor Android, mengompilasi APK rilis Gradle, melakukan `zipalign`, menandatangani APK rilis beserta `SHA256SUMS.txt` di `release/`, serta menyinkronkan metadata `public/version.json`.

## Catatan Merek & Aset

Seluruh logo bank, bank digital, dompet elektronik, platform investasi, dan jaringan pembayaran (`GPN`, `VISA`, `Mastercard`, `QRIS`) di dalam direktori `public/logos/` adalah merek dagang terdaftar milik masing-masing pemegang merek terkait dan disertakan semata-mata sebagai identitas visual pilihan dompet lokal pada aplikasi.

## Lisensi

Kode sumber Taksa dirilis di bawah lisensi [MIT](./LICENSE).
