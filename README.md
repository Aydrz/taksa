<div align="center">

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/media/taksa-mark-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/media/taksa-mark-light.svg" />
  <img alt="Taksa" src="./docs/media/taksa-mark-light.svg" width="220" />
</picture>

<br /><br />

# Taksa

**Local-first finance Android APK and PWA for personal and side-business bookkeeping.**

Books, wallets, transactions, budgets, savings goals, debt records, and your PIN lock stay on your device inside IndexedDB, with no cloud database, no account signup, and no telemetry.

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
    <img src="https://img.shields.io/badge/Download_APK-Taksa_v0.1.0_(3.6_MB)-8538FD?style=for-the-badge&logo=android&logoColor=FFFFFF" alt="Download Taksa v0.1.0 Pre-release APK" />
  </a>
  <a href="https://github.com/Aydrz/taksa/releases/tag/v0.1.0">
    <img src="https://img.shields.io/badge/Pre--release-v0.1.0_%2B_SHA256-18181B?style=for-the-badge&logo=github&logoColor=FFFFFF" alt="GitHub Pre-release v0.1.0" />
  </a>
</p>

<p>
  <a href="#product-preview">Preview</a> &middot;
  <a href="#screenshots">Screenshots</a> &middot;
  <a href="#why-taksa">Why Taksa</a> &middot;
  <a href="#core-capabilities">Capabilities</a> &middot;
  <a href="#apk-verification-and-ota-updates">APK &amp; OTA Updater</a> &middot;
  <a href="#development--release-build">Build from Source</a>
</p>

<br />

</div>

> [!NOTE]
> **Pre-release `v0.1.0` (`versionCode 100`):** This is an active pre-release build intended for on-device testing, offline IndexedDB persistence, full ledger and wallet CRUD, and OTA update verification ahead of `v1.0.0`.
> **SHA-256 (`Taksa-v0.1.0.apk`):** `63871128E9B742D052DAC5C105AC789EF7FDEB730C4E769473BE144B5A95008B`

---

## Product Preview

<div align="center">
  <a href="https://github.com/Aydrz/taksa/releases/download/v0.1.0/taksa-preview.mp4">
    <img src="./docs/media/taksa-preview.gif" width="760" alt="Taksa v0.1.0 animated walkthrough showing Home balance deck, 37 wallet card identities, offline provider picker, monthly cashflow analytics, and local security tools" />
  </a>
  <br />
  <sub>16-second 1080p30 UI walkthrough preview (760x428 GIF, 3.88 MB). Click to open or download the <a href="https://github.com/Aydrz/taksa/releases/download/v0.1.0/taksa-preview.mp4">full 1080p MP4 (5.54 MB)</a> from <a href="https://github.com/Aydrz/taksa/releases/tag/v0.1.0">Pre-release v0.1.0</a>.</sub>
</div>

---

## Screenshots

Captured on `v0.1.0`. The application UI itself is localized in Indonesian for personal and small-business bookkeeping.

<div align="center">

| Home &amp; Net Balance | BNI Card Deck | Superbank Card Deck |
| :---: | :---: | :---: |
| <img src="./docs/media/taksa-home.png" width="230" alt="Home screen showing active book balance, wallet cards, and quick actions" /> | <img src="./docs/media/taksa-wallet-bni.png" width="230" alt="Wallets screen displaying an interactive Bank BNI card" /> | <img src="./docs/media/taksa-wallet-superbank.png" width="230" alt="Wallets screen displaying a Superbank digital bank card" /> |

| Offline Provider Picker | Cashflow Analytics | Settings &amp; OTA Updater |
| :---: | :---: | :---: |
| <img src="./docs/media/taksa-provider-picker.png" width="230" alt="Provider picker with 37 local wallet identities and custom image upload" /> | <img src="./docs/media/taksa-analytics.png" width="230" alt="Monthly analytics view with interactive cashflow area chart" /> | <img src="./docs/media/taksa-settings-updater.png" width="230" alt="Settings screen with JSON backup tools and in-app APK updater" /> |

</div>

---

## Why Taksa

| Capability | Taksa (Local-First) | Typical Cloud Finance Apps | Manual Spreadsheets |
| :--- | :--- | :--- | :--- |
| **Account &amp; Sync** | No login, local IndexedDB storage | Account required, remote server sync | Manual file or drive sync |
| **Offline Access** | Full functionality across Web PWA and APK | Limited or read-only offline | Depends on spreadsheet client |
| **Books &amp; Currencies** | Multi-book CRUD with `IDR` and `USD` | Often capped on free plans | Separate sheets or files |
| **Wallet Card Visuals** | 37 local identities (`57` offline brand assets) | Generic rows or remote icon loads | Text cells |
| **Android Select Pickers** | Custom dark `TaksaSelect` sheet picker | Native OS spinners or unstyled dialogs | Keyboard input or cell lists |
| **App Updates (APK)** | Built-in `SHA-256` GitHub Release updater | App store distribution queue | Not applicable |

---

## Core Capabilities

### Multi-Book &amp; Dual-Currency Ledger
- Separate personal, household, savings, or side-business cashbooks under one installation with `IDR` and `USD` currency formatting (`src/data/bookOptions.ts`).
- Full book CRUD (`createBook`, `updateBook`, `deleteBook`) executes inside a single atomic Dexie `rw` transaction. Deleting a book blocks removal of the last remaining active book and clears its linked wallets, categories, budgets, recurring rules, goals, debts, and debt payments cleanly.

### Wallet Deck &amp; Local Card Identities
- Track cash, bank accounts, digital banks, e-wallets, and investment or gold accounts, with editable initial balances (`initialBalance`), card visual previews (`WalletCardVisual.tsx`), and atomic wallet-to-wallet transfers protected against double submits via `asyncLock.ts`.
- Built-in catalog of **37** wallet identities backed by **57** local image assets under `public/logos/` (`40` providers, `13` circular badges, `4` networks: `GPN`, `VISA`, `Mastercard`, `QRIS`), plus auto-cropped custom square logo upload (`imageResize.ts`).

<details>
<summary>View all 37 built-in wallet providers</summary>

| Group | Count | Included Providers |
| :--- | :---: | :--- |
| **Traditional Banks** | 12 | Bank BNI, Bank BRI, Bank BCA, Bank Mandiri, Bank BSI, CIMB Niaga, Bank BTN, Bank Danamon, Permata Bank, Bank OCBC, Bank BJB, Bank Kalsel |
| **Digital Banks** | 8 | Superbank, Bank Jago, SeaBank, blu by BCA Digital, Jenius, Bank Neo (BNC), Allo Bank, Krom Bank |
| **E-Wallets** | 8 | GoPay, DANA, OVO, ShopeePay, LinkAja, AstraPay, i.Saku, Flip |
| **Investments &amp; Gold** | 8 | Bibit, Stockbit, Bareksa, Ajaib, Pegadaian Emas, Pluang, Pintu, Indodax |
| **Cash** | 1 | Tunai / Kas (+ custom uploaded provider logo option) |

</details>

### Budgeting, Goals, Debts &amp; Analytics
- Monthly category budgets, wallet-linked savings goals, receivable/payable tracking with partial payments, and recurring transaction schedules.
- Interactive cashflow area chart (`CashflowAreaChart.tsx`), category breakdown radial gauges, searchable transaction filters, and print-ready monthly reports (`PrintReportView.tsx` + `src/styles/print.css`).

### Custom Mobile Pickers &amp; Motion Discipline
- Custom `TaksaSelect` sheet picker (`src/components/ui/TaksaSelect.tsx`) replaces every `<select>` element across all 10 picker inputs (currencies, wallets, categories, debt statuses, recurring intervals, and book settings) so Android WebView never renders broken OS dropdown dialogs.
- Consistent `transform` and `opacity` transitions, horizontal scroll-snap card decks, animated numeric balance rollups (`AnimatedMoney.tsx`), and per-action busy locks (`useAsyncAction.ts`) to prevent accidental double taps.

### Local Security &amp; Portable Backups
- **App PIN Lock:** Derived locally via Web Crypto `PBKDF2` (`100,000` iterations, `SHA-256`) with failed-attempt cooldown (`src/data/pinCrypto.ts`).
- **Schema-Validated Backups:** Export and restore full snapshots (`schemaVersion: 1`) validated against `Zod` schemas before writing to IndexedDB (`src/data/backupService.ts`).

---

## APK Verification and OTA Updates

### Verify the Sideloaded APK

After downloading `Taksa-v0.1.0.apk` from [GitHub Releases](https://github.com/Aydrz/taksa/releases/tag/v0.1.0), verify its `SHA-256` checksum against [SHA256SUMS.txt](https://github.com/Aydrz/taksa/releases/download/v0.1.0/SHA256SUMS.txt) or [public/version.json](./public/version.json):

```powershell
# Windows (PowerShell)
Get-FileHash .\Taksa-v0.1.0.apk -Algorithm SHA256
```

```bash
# macOS / Linux
sha256sum Taksa-v0.1.0.apk
```

Expected digest:

```text
63871128E9B742D052DAC5C105AC789EF7FDEB730C4E769473BE144B5A95008B
```

### In-App Updater Flow (`TaksaUpdaterPlugin.java`)

Installed Android devices can check for newer releases directly from the **Settings** screen:

```text
  [1] User triggers "Periksa Update" (or 12h automatic online check)
          |
          v
  [2] appUpdater.ts queries GitHub Releases API (supports Pre-releases & version.json fallback)
          |
          v
  [3] Compares SemVer tag & monotonic Android versionCode (0.1.0 -> 100)
          |
          v
  [4] Native plugin downloads APK from allowlisted github.com / release-assets hosts,
      streams progress, and verifies SHA-256 digest when published
          |
          v
  [5] Launches Android FileProvider package installer prompt (REQUEST_INSTALL_PACKAGES)
```

---

## Tech Stack &amp; Build Stats

- **Frontend:** React `19.1`, TypeScript `5.8`, Vite `6.4`, Tailwind CSS `4.1`, `@phosphor-icons/react` `2.1`, self-hosted `Hanken Grotesk` (`@fontsource-variable/hanken-grotesk`)
- **Local Persistence &amp; Validation:** Dexie `4.0` (IndexedDB) + `Zod` `3.24`
- **PWA &amp; Native Android:** `vite-plugin-pwa` (`generateSW`, **84** precache entries at `1276.53 KiB`) + Capacitor `8.6` (`id.taksa.app`, `minSdkVersion 24`, `targetSdkVersion 36`, `@capacitor/app`, `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/status-bar`)
- **Automated Verification:** Vitest `3.2` + `fake-indexeddb` (**33/33** unit tests across **7** test files)

---

## Repository Structure

```text
taksa/
├── android/                     Capacitor 8 native Android project & TaksaUpdaterPlugin.java
├── docs/media/                  Adaptive dark/light header marks, animated preview GIF & screenshots
├── public/
│   ├── icons/                   6 core PWA/favicon icons (favicon.ico/.svg, apple-touch, 192/512)
│   ├── logos/                   57 local logo assets (40 providers, 13 badges, 4 networks)
│   └── version.json             Signed pre-release manifest (tag, versionCode, SHA-256)
├── scripts/
│   └── build-apk.ps1            Windows PowerShell release pipeline (sync, Gradle, zipalign, apksigner)
├── src/
│   ├── components/
│   │   ├── charts/              CashflowAreaChart, RadialArcGauge, SegmentedProgressBar, WalletSourcesChart
│   │   ├── layout/              AmbientBackdrop, FloatingBottomDock, MobileShell, PrintReportView
│   │   ├── sheets/              AppUpdateSheet, PinLockOverlay, QuickAddSheet, QuickSetupSheet
│   │   ├── ui/                  ActionButton, AnimatedMoney, BottomSheet, CategoryIcon, TaksaMark, TaksaSelect, UndoToast
│   │   └── wallet/              ProviderLogo, WalletAvatar, WalletCardVisual
│   ├── data/                    Dexie DB, IndexedDB repository, balance engine, backup/PIN, updater, providers
│   ├── hooks/                   useAppUpdater, useAsyncAction, useTaksaStore
│   ├── pages/                   Home, Wallets, History, Budget, Goals, Debts, Recurring, Settings, More
│   ├── styles/                  Tailwind v4 setup, color/motion tokens, print stylesheet
│   ├── types/                   TypeScript domain entities
│   └── utils/                   Async locks, currency/date formatters, image resizer, motion & Android helpers
└── tests/unit/                  7 Vitest unit test suites (33 tests)
```

---

## Development &amp; Release Build

### 1. Run Web / PWA Locally

```bash
npm install
npm run dev
```

### 2. Typecheck, Unit Tests &amp; Production Build

```bash
npm run typecheck
npm test
npm run build
npm run preview
```

### 3. Build Signed Android Release APK (Windows / PowerShell)

Configure `JDK 21` and `Android SDK` (Platform `36` + Build-Tools) via environment variables (`JAVA_HOME`, `ANDROID_HOME`) or `android/local.properties`, and store your release keystore outside the repository directory:

```powershell
npm run android:apk
```

[scripts/build-apk.ps1](./scripts/build-apk.ps1) computes the monotonic `versionCode` from `package.json`, builds and syncs Capacitor web assets into `android/`, compiles the Gradle release APK, runs `zipalign` and `apksigner`, outputs the signed binary + `SHA256SUMS.txt` under `release/` (gitignored), and updates [public/version.json](./public/version.json).

---

## Trademark Notice

All bank, digital bank, e-wallet, investment platform, and payment network logos (`GPN`, `VISA`, `Mastercard`, `QRIS`) under `public/logos/` are trademarks of their respective owners and are bundled locally inside this open-source client strictly as visual identifiers for user-created wallets.

## License

Taksa is released under the [MIT License](./LICENSE).
