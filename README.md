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

Books, wallets, transactions, budgets, recurring audits, savings goals, debt records, presets, and your PIN lock stay on your device inside IndexedDB, with no cloud database, no account signup, and no telemetry.

<p>
  <img src="https://img.shields.io/badge/React-19-18181B?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-18181B?style=flat-square&logo=typescript&logoColor=3178C6" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Vite-6-18181B?style=flat-square&logo=vite&logoColor=646CFF" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-18181B?style=flat-square&logo=tailwindcss&logoColor=06B6D4" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Capacitor-8_Android-18181B?style=flat-square&logo=capacitor&logoColor=119EFF" alt="Capacitor 8 Android" />
  <img src="https://img.shields.io/badge/Storage-IndexedDB_Local-18181B?style=flat-square" alt="IndexedDB Local-First" />
  <img src="https://img.shields.io/badge/Vitest-88%2F88_Pass-15803D?style=flat-square&logo=vitest&logoColor=FFFFFF" alt="Vitest 88 of 88 Passed" />
  <img src="https://img.shields.io/badge/License-MIT-7C3AED?style=flat-square" alt="MIT License" />
</p>

<p>
  <a href="https://github.com/Aydrz/taksa/releases/download/v0.2.4.5/Taksa-v0.2.4.5.apk">
    <img src="https://img.shields.io/badge/Download_APK-Taksa_v0.2.4.5_(46.00_MB)-8538FD?style=for-the-badge&logo=android&logoColor=FFFFFF" alt="Download Taksa v0.2.4.5 Pre-release APK" />
  </a>
  <a href="https://github.com/Aydrz/taksa/releases/tag/v0.2.4.5">
    <img src="https://img.shields.io/badge/Pre--release-v0.2.4.5_%2B_SHA256-18181B?style=for-the-badge&logo=github&logoColor=FFFFFF" alt="GitHub Pre-release v0.2.4.5" />
  </a>
</p>

<p>
  <a href="#product-preview">Preview</a> &middot;
  <a href="#screenshots">Screenshots</a> &middot;
  <a href="#why-taksa">Why Taksa</a> &middot;
  <a href="#core-capabilities">Capabilities</a> &middot;
  <a href="#apk-verification-and-ota-updates">APK &amp; OTA Updater</a> &middot;
  <a href="#development--release-build">Build &amp; CI</a>
</p>

<br />

</div>

> [!NOTE]
> **Pre-release `v0.2.4.5` (`versionCode 2045`, `46.00 MB`):** Refines Taksa's offline Indonesian transaction classifier (`smartParser.ts` + `QuickAddSheet.tsx`) with definite priority rules so **`gaji`** (including `gajian`, `gajiku`, `gajinya`, `penggajian`, `salary`, `payroll`) is always classified as **Income (`Gaji`)** and **`beli`** (including `beliin`, `belikan`, `membeli`, `pembelian`, `dibeli`, `kebeli`) is always classified as **Expense** across Quick Chat, Voice-to-Ledger, Bank Notification paste/share, Plans quick-entry, and manual note typing. Builds directly on `v0.2.4.4` Full Customizable Home Dashboard Editor (all 12 sections + inner details), `v0.2.4.3` Atomic Cross-Book Transfers, and `v0.2.4.2` Offline Auto-Backup JSON (Android SAF).
> **SHA-256 (`Taksa-v0.2.4.5.apk`):** `5F7563A8A9FFF4AB15FF8D692681BD9F2704A8741705814B59CBCF641056AB78`
> **Upgrading:** Users on `v0.2.0` to `v0.2.4.4` can upgrade in-place via Settings -> **Cek Pembaruan** (OTA) or sideload `Taksa-v0.2.4.5.apk` directly without losing data. If upgrading from `v0.1.0`, export a JSON backup in Settings before uninstalling `v0.1.0` because `v0.2.x` uses the permanent CI release signing key.

---

## Product Preview

<div align="center">
  <a href="https://github.com/Aydrz/taksa/releases/download/v0.2.4.2/taksa-preview.mp4">
    <img src="./docs/media/taksa-preview.gif" width="800" alt="Taksa v0.2.4.2 animated walkthrough showing Android 4x2 and 4x1 home widgets, manual-stop Voice-to-Ledger, 2D ML Kit Receipt OCR, Pure Cashflow Planning, 24K Gold Gram Wallets, and Offline Android SAF Auto-Backup JSON" />
  </a>
  <br />
  <sub>20-second 1080p30 walkthrough preview for `v0.2.4.2` (800x450 GIF, 1.69 MB). Click to open or download the <a href="https://github.com/Aydrz/taksa/releases/download/v0.2.4.2/taksa-preview.mp4">full 1080p HD MP4 with audio (3.39 MB)</a> from <a href="https://github.com/Aydrz/taksa/releases/tag/v0.2.4.2">Pre-release v0.2.4.2</a>.</sub>
</div>

---

## Screenshots

Captured on `v0.2.0` (`Adwaita Sans` + `Google Sans Flex Variable`). The application UI itself is localized in Indonesian for personal and small-business bookkeeping.

<div align="center">

| Home &amp; 1-Tap Presets | Live XAU/IDR Watchlist | Voice &amp; Multi-Item Chat |
| :---: | :---: | :---: |
| <img src="./docs/media/taksa-home.png" width="230" alt="Home screen showing active book balance, quick actions, voice composer, and 1-tap presets" /> | <img src="./docs/media/taksa-market-watchlist.png" width="230" alt="Home market watchlist showing live XAU/IDR gold spot, FX rates, crypto, and H-1 bill alert" /> | <img src="./docs/media/taksa-quick-capture.png" width="230" alt="Quick capture sheet showing Indonesian voice input and multi-item natural language preview" /> |

| On-Device Receipt OCR | BNI Card Deck | Superbank Card Deck |
| :---: | :---: | :---: |
| <img src="./docs/media/taksa-receipt-ocr.png" width="230" alt="On-device receipt OCR review showing auto-extracted merchant, total, wallet, and category" /> | <img src="./docs/media/taksa-wallet-bni.png" width="230" alt="Wallets screen displaying an interactive Bank BNI card" /> | <img src="./docs/media/taksa-wallet-superbank.png" width="230" alt="Wallets screen displaying a Superbank digital bank card" /> |

| Payday Cycle Analytics | Subscription &amp; H-1 Audit | PIN, Reminders &amp; OTA |
| :---: | :---: | :---: |
| <img src="./docs/media/taksa-analytics.png" width="230" alt="Payday cycle analytics view with cashflow area chart and fixed-cost summary" /> | <img src="./docs/media/taksa-recurring-audit.png" width="230" alt="Recurring audit view showing monthly fixed obligations, H-1 due alerts, and auto-detected bills" /> | <img src="./docs/media/taksa-settings-updater.png" width="230" alt="Settings screen with JSON backup tools, 6-digit PIN, local reminders, and APK updater" /> |

</div>

---

## Why Taksa

| Capability | Taksa (Local-First) | Typical Cloud Finance Apps | Manual Spreadsheets |
| :--- | :--- | :--- | :--- |
| **Account &amp; Sync** | No login, local IndexedDB storage | Account required, remote server sync | Manual file or drive sync |
| **Offline Access** | Full functionality across Web PWA and APK | Limited or read-only offline | Depends on spreadsheet client |
| **Fast Input** | Natural chat, voice (`id-ID`), 1-tap presets, on-device OCR | Multi-screen forms or cloud-only AI | Manual cell typing |
| **Books &amp; Cycles** | Multi-book CRUD (`IDR`/`USD`) + custom payday cycles | Often capped on free plans | Separate sheets or files |
| **Wallet Card Visuals** | 38 local identities (`58` offline brand assets, incl. 24K Gold gram) | Generic rows or remote icon loads | Text cells |
| **Android Security &amp; Alerts** | Local `PBKDF2` PIN + `BiometricPrompt` + `AlarmManager` | Cloud push servers and remote sessions | File-level passwords only |
| **App Updates (APK)** | Built-in `SHA-256` GitHub Release updater + CI builds | App store distribution queue | Not applicable |

---

## Core Capabilities

### Fast Entry: Quick-Chat, Voice-to-Ledger, 1-Tap Presets &amp; Numpad
- **Natural Indonesian Multi-Item Parser (`src/data/smartParser.ts`):** Type or speak lines such as `uang keluar beli bensin pertamax 30rb gopay`, `kopi 25rb, parkir 2rb tunai`, or `gaji 8,5jt bni` to extract clean item/transaction-only names (`Bensin pertamax`, `Kopi`, `Gaji`) while automatically classifying type, category, and wallet in one pass.
- **Continuous Manual-Stop Voice-to-Ledger (`src/utils/voiceLedger.ts`, `TaksaDevicePlugin.java`):** Speak directly in Indonesian (`id-ID`) from the Home screen, Quick Add sheet, or Android Home Screen Widget. On Android APK, triggers the native `RECORD_AUDIO` runtime permission prompt and runs in-app continuous `SpeechRecognizer` (accumulating speech across pauses with live preview until the user taps **Stop**, with `RecognizerIntent` fallback); uses continuous Web Speech API in browsers with spoken-number normalization (`tiga puluh ribu` -> `30000`, `delapan koma lima juta` -> `8,5jt`).
- **1-Tap Quick Presets (`src/data/quickPresets.ts`, `QuickPresetsSheet.tsx`):** Customizable instant-log chips for frequent small purchases (such as Parking, Coffee, Water Gallon, Fuel) with full CRUD and real soft-delete undo (`UndoToast.tsx`).
- **Arithmetic Numpad (`QuickNumpad.tsx`):** Built-in calculator keypad (`evaluateQuickMath`) for splitting bills or summing receipts inside the entry form.

### On-Device Receipt OCR &amp; Staged Capture Queue
- **Offline Camera &amp; Gallery Receipt Scanner (`ReceiptScanSheet.tsx`, `src/utils/receiptOcr.ts`, `src/data/receiptParser.ts`):** Runs locally via bundled Google ML Kit Text Recognition (`TaksaOcrPlugin.java`) on Android with native `CAMERA` capture, `ExifInterface` auto-rotation, native gallery picker, and 2D bounding-box row reconstruction (plus lazy-loaded `tesseract.js` in Web/PWA), extracting merchant, line items, total (with `TUNAI - KEMBALI` cross-check and barcode rejection), date, wallet, and category without uploading photos to any server.
- **Staged Review Queue (`PendingReviewSheet.tsx`):** Review and approve captured entries from pasted bank notifications or Android `ACTION_SEND` text shares (`MainActivity.java`, `TaksaNotifPlugin.java`) without requiring system notification-listener access; OTP, PIN, CVV, and security messages are strictly skipped.

### Cashflow Planning, Payday Cycles, Reports &amp; Fixed-Cost Audit
- **Pure Cashflow Planning (`PlansPage.tsx`, `src/data/planService.ts`):** Plan expected inflows (salary, freelance, side income) and item-by-item outflows independently from existing cash balances, add entries via 1-by-1 manual form, mixed natural-language quick lines, or opt-in recurring schedule import, simulate optional expenses on/off, and execute items in 1 tap (**Terima** / **Catat**) into real income or expense transactions with estimate-vs-actual variance.
- **Payday-to-Payday Budgeting (`src/data/balanceEngine.ts`, `BudgetPage.tsx`):** Configure each book's cycle start day (`cycleStartDay`, `1..28`), track Daily Safe-to-Spend pacing, inspect flexible `Week / Month / Year` bar reports (`PeriodBarChart.tsx`), and tap any category to drill straight into filtered History (`HistoryPage.tsx`) with swipe-left quick edit/delete.
- **Subscription &amp; Fixed-Cost Audit (`src/data/subscriptionAudit.ts`, `RecurringPage.tsx`):** Totals active monthly fixed obligations, surfaces `H-1` to `H-3` due alerts, and detects untracked recurring bills from local transaction history with 1-tap `Jadikan Rutin` promotion.
- **Goals, Debts &amp; Print Reports:** Savings goals with `Sisa X bln` completion estimates and 1-tap prefilled deposits (`GoalsPage.tsx`), receivable/payable partial-payment tracking (`DebtsPage.tsx`), interactive cashflow charts (`CashflowAreaChart.tsx`), and print-ready monthly statements (`PrintReportView.tsx` + `src/styles/print.css`).

### Multi-Book Ledger, 38 Wallet Identities, 24K Gold Gram &amp; Live Market Watchlist
- **Multi-Book, Dual-Currency &amp; Cross-Book Atomic Transfers:** Separate personal, household, savings, or side-business books (`IDR` / `USD`) with atomic Dexie `rw` transactions (`createBook`, `updateBook`, `deleteBook`) and paired **Cross-Book Transfers** (`transferGroupId`, `fromBookId`, `toBookId`) across same-currency books with bidirectional editing, 5-second cross-book Undo, and exact admin-fee accounting without distorting monthly income/expense totals.
- **Wallet Deck, 24K (99.9%) Gold Grams &amp; Local Card Identities:** Built-in catalog of **38** wallet identities backed by **58** local assets under `public/logos/` (`41` providers including `Emas 24K (99,9%)`, `13` badges, `4` networks: `GPN`, `VISA`, `Mastercard`, `QRIS`), optional gram-based **24K (99.9%)** valuation (`goldValuation.ts`) auto-calculated from live/cached `XAU/IDR` spot with 1-tap **Sinkron Spot**, editable initial balances, atomic transfers (`asyncLock.ts`), and custom square logo upload (`imageResize.ts`).
- **Live `XAU/IDR` &amp; Customizable Market Watchlist (`MarketWatchlistCard.tsx`, `src/data/marketService.ts`):** Displays pinned spot gold (`XAU/IDR` per gram) alongside user-selected `Metal`, `FX`, and `Crypto` tickers fetched from free keyless public APIs (`api.gold-api.com`, `open.er-api.com`, `api.coingecko.com`) with local offline caching.

<details>
<summary>View all 38 built-in wallet providers</summary>

| Group | Count | Included Providers |
| :--- | :---: | :--- |
| **Traditional Banks** | 12 | Bank BNI, Bank BRI, Bank BCA, Bank Mandiri, Bank BSI, CIMB Niaga, Bank BTN, Bank Danamon, Permata Bank, Bank OCBC, Bank BJB, Bank Kalsel |
| **Digital Banks** | 8 | Superbank, Bank Jago, SeaBank, blu by BCA Digital, Jenius, Bank Neo (BNC), Allo Bank, Krom Bank |
| **E-Wallets** | 8 | GoPay, DANA, OVO, ShopeePay, LinkAja, AstraPay, i.Saku, Flip |
| **Investments &amp; Gold** | 9 | Emas 24K (99,9%), Bibit, Stockbit, Bareksa, Ajaib, Pegadaian Emas, Pluang, Pintu, Indodax |
| **Cash** | 1 | Tunai / Kas (+ custom uploaded provider logo option) |

</details>

### Typography, Custom Pickers &amp; Local Android Device Features
- **Full Customizable Home Dashboard (`DashboardEditorSheet.tsx`, `src/data/dashboardLayout.ts`):** Hide, show, reorder, and customize every one of the 12 Home sections (including Hero sub-elements, Quick Chat controls, Add Wallet tile, and Recent Transactions row count `3/6/10`) with bulk actions, anti-lockout fallback chrome, and JSON v1 Backup/Restore persistence.
- **Self-Hosted Typography:** UI labels use `Adwaita Sans` (`@fontsource/adwaita-sans`) and all currency/numeric displays use tabular `Google Sans Flex Variable` (`@fontsource-variable/google-sans-flex`) bundled offline as `.woff2`.
- **Custom Mobile Pickers &amp; Motion:** Custom `TaksaSelect` sheet picker replaces native `<select>` elements across Android WebView, paired with smooth `transform`/`opacity` transitions, animated balance rollups (`AnimatedMoney.tsx`), and per-action busy locks (`useAsyncAction.ts`).
- **PIN + Android Biometric Unlock (`PinLockOverlay.tsx`, `TaksaDevicePlugin.java`):** Local 6-digit PIN derived via Web Crypto `PBKDF2` (`100,000` iterations, `SHA-256`) with cooldown, paired with native Android `BiometricPrompt` fingerprint/face unlock.
- **Android Home Screen Widgets (`TaksaSummaryWidgetProvider.java`, `TaksaQuickBarWidgetProvider.java`, `TaksaWidgetStore.java`):** Two adaptive Light/Dark home screen widgets matching Taksa's design tokens: **Taksa - Saldo & Catat Cepat (`4x2`)** showing live book balance, monthly cashflow, daily safe-spend, inline privacy eye toggle, and 4 quick actions (`Catat`, `Suara`, `Struk`, `Pindah`), plus **Taksa - Pintasan Cepat (`4x1`)** compact bar. Synced automatically on every transaction and pinnable in 1 tap from Settings on Android 8+.
- **Offline Reminders &amp; Home Screen App Shortcuts (`TaksaReminderReceiver.java`, `shortcuts.xml`):** Local `AlarmManager` daily check-in notifications (only triggers if no entry was recorded that day), `09:00` `H-1` upcoming bill reminders with `BOOT_COMPLETED` restore, and long-press launcher shortcuts (`Catat Cepat`, `Scan Struk`, `Transfer`).
- **Schema-Validated Manual &amp; Auto-Backup JSON (`src/data/backupService.ts`, `src/data/autoBackupService.ts`, `TaksaDevicePlugin.java`):** Full JSON snapshot export/restore validated with `Zod` before writing to IndexedDB, plus offline **Auto-Backup to Device Folder** via Android SAF (`taksa-autobackup-latest.json` + configurable `3/7/14/30`-day rolling daily snapshots and 1-tap folder restore).

---

## APK Verification and OTA Updates

### Verify the Sideloaded APK

After downloading `Taksa-v0.2.4.5.apk` from [GitHub Releases](https://github.com/Aydrz/taksa/releases/tag/v0.2.4.5), verify its `SHA-256` checksum against [SHA256SUMS.txt](https://github.com/Aydrz/taksa/releases/download/v0.2.4.5/SHA256SUMS.txt) or [public/version.json](./public/version.json):

```powershell
# Windows (PowerShell)
Get-FileHash .\Taksa-v0.2.4.5.apk -Algorithm SHA256
```

```bash
# macOS / Linux
sha256sum Taksa-v0.2.4.5.apk
```

Expected digest (`v0.2.4.5`):

```text
5F7563A8A9FFF4AB15FF8D692681BD9F2704A8741705814B59CBCF641056AB78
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
  [3] Compares SemVer tag & monotonic Android versionCode (0.1.0 -> 100, 0.2.4 -> 204, 0.2.4.4 -> 2044, 0.2.4.5 -> 2045, 0.2.5 -> 2050)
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

- **Frontend:** React `19.1`, TypeScript `5.8`, Vite `6.4`, Tailwind CSS `4.1`, `@phosphor-icons/react` `2.1`, self-hosted `Adwaita Sans` (`@fontsource/adwaita-sans`) + `Google Sans Flex Variable` (`@fontsource-variable/google-sans-flex`)
- **Local Persistence, OCR &amp; Validation:** Dexie `4.0` (IndexedDB), `Zod` `3.24`, `tesseract.js` `7.0` (Web fallback), Google ML Kit Text Recognition `16.0.1` (Android native offline OCR)
- **PWA &amp; Native Android:** `vite-plugin-pwa` (`generateSW`, **90** precache entries at `2603.49 KiB`, Web/PWA only; disabled on native Capacitor WebView with automatic stale cache cleanup on APK upgrades) + Capacitor `8.6` (`id.taksa.app`, `minSdkVersion 24`, `compileSdkVersion 36`, `targetSdkVersion 36`, `androidx.biometric:biometric:1.1.0`, `@capacitor/app`, `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/status-bar`)
- **Automated Verification:** Vitest `3.2` + `fake-indexeddb` (**88/88** unit tests across **16** test files)

---

## Repository Structure

```text
taksa/
├── .github/workflows/
│   └── build-android-apk.yml    Automated CI/CD: test, Vite build, Capacitor sync, Gradle APK, sign & Release
├── android/
│   └── app/src/main/java/id/taksa/app/
│       ├── MainActivity.java                 Share intent (ACTION_SEND), deep-link router & APK-upgrade SW cache cleaner
│       ├── TaksaDevicePlugin.java            BiometricPrompt, RECORD_AUDIO permission + voice, reminders & widget sync/pin
│       ├── TaksaNotifPlugin.java             Android ACTION_SEND shared-text queue bridge (no notification listener)
│       ├── TaksaOcrPlugin.java               On-device Google ML Kit receipt text recognition
│       ├── TaksaQuickBarWidgetProvider.java  4x1 Android Home Screen quick-action widget
│       ├── TaksaReminderReceiver.java        Daily check-in, H-1 bill alert & BOOT_COMPLETED alarm restorer
│       ├── TaksaSummaryWidgetProvider.java   4x2 Android Home Screen balance + privacy toggle widget
│       ├── TaksaUpdaterPlugin.java           Allowlisted GitHub APK downloader, SHA-256 check & installer
│       └── TaksaWidgetStore.java             Local SharedPreferences widget snapshot & RemoteViews builder
├── docs/media/                  Adaptive dark/light header marks, animated preview GIF & screenshots
├── public/
│   ├── icons/                   6 core PWA/favicon icons (favicon.ico/.svg, apple-touch, 192/512)
│   ├── logos/                   58 local logo assets (41 providers incl. emas-24k, 13 badges, 4 networks)
│   └── version.json             Signed pre-release manifest (tag, versionCode, SHA-256)
├── scripts/
│   └── build-apk.ps1            Local Windows PowerShell release pipeline (sync, Gradle, zipalign, apksigner)
├── src/
│   ├── components/
│   │   ├── charts/              CashflowAreaChart, PeriodBarChart, RadialArcGauge, SegmentedProgressBar, WalletSourcesChart
│   │   ├── layout/              AmbientBackdrop, FloatingBottomDock, MobileShell, PrintReportView
│   │   ├── market/              MarketWatchlistCard (XAU/IDR spot gold + customizable Metal/FX/Crypto)
│   │   ├── sheets/              AppUpdateSheet, DashboardEditorSheet, PendingReviewSheet, PinLockOverlay, QuickAddSheet, QuickPresetsSheet, QuickSetupSheet, ReceiptScanSheet
│   │   ├── ui/                  ActionButton, AnimatedMoney, BottomSheet, CategoryIcon, QuickNumpad, TaksaMark, TaksaSelect, UndoToast
│   │   └── wallet/              ProviderLogo, WalletAvatar, WalletCardVisual
│   ├── data/                    Dexie DB, IndexedDB repository, balance engine, dashboardLayout, planService, goldValuation, autoBackupService, smartParser, receiptParser, marketService, quickPresets, subscriptionAudit, backup/PIN, updater
│   ├── hooks/                   useAppUpdater, useAsyncAction, useTaksaStore
│   ├── pages/                   Home, Wallets, History, Budget, Plans, Goals, Debts, Recurring, Settings, More
│   ├── styles/                  Tailwind v4 setup, color/motion/font tokens, print stylesheet
│   ├── types/                   TypeScript domain entities
│   └── utils/                   Async locks, currency/date formatters, transferDisplay, image resizer, motion math, OCR, voice & Android bridges
└── tests/unit/                  16 Vitest unit test suites (88 tests)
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

### 3. Automated Android APK Build via GitHub Actions (Recommended)

[.github/workflows/build-android-apk.yml](./.github/workflows/build-android-apk.yml) runs on `ubuntu-latest` with Node `22`, Temurin `JDK 21`, and `Android SDK API 36`, executing `npm run typecheck`, `npm test`, `npm run build`, `npx cap sync android`, `./gradlew assembleRelease`, `zipalign`, and `apksigner verify`.

Configure the following **GitHub Repository Secrets** (`Settings -> Secrets and variables -> Actions`) to sign and publish permanent release APKs:

| Secret | Required | Description |
| :--- | :---: | :--- |
| `TAKSA_KEYSTORE_BASE64` | For releases | Base64-encoded PKCS12/JKS release keystore (`base64 -w 0 taksa-release.jks`) |
| `TAKSA_KEYSTORE_PASS` | For releases | Keystore password |
| `TAKSA_KEY_ALIAS` | Optional | Key alias inside the keystore (defaults to `taksa`) |
| `TAKSA_KEY_PASS` | Optional | Key password (defaults to `TAKSA_KEYSTORE_PASS`) |

- **Publish a signed GitHub Release automatically:** Push a version tag such as `v0.2.0` (`git tag v0.2.0 && git push origin v0.2.0`). The workflow refuses to publish if permanent keystore secrets are missing, preventing broken OTA upgrade signatures.
- **Run a CI verification build without publishing:** Trigger `Build Android Release APK` manually from the GitHub **Actions** tab (`workflow_dispatch`, `publish_release: false`). If keystore secrets are not yet configured, it signs a `*-ci-test.apk` with an ephemeral keystore and uploads it as a 14-day workflow artifact only.

### 4. Local Signed Android Release APK (Windows / PowerShell)

If you have `JDK 21` and `Android SDK` (Platform `36` + Build-Tools) installed locally, configure `JAVA_HOME`/`ANDROID_HOME` or `android/local.properties`, keep your keystore outside the repository, and run:

```powershell
npm run android:apk
```

[scripts/build-apk.ps1](./scripts/build-apk.ps1) computes the monotonic `versionCode` from `package.json`, syncs Capacitor assets into `android/`, compiles Gradle release APK, signs and verifies with `zipalign`/`apksigner`, writes the signed binary + `SHA256SUMS.txt` under `release/` (gitignored), and updates [public/version.json](./public/version.json).

---

## Trademark Notice

All bank, digital bank, e-wallet, investment platform, and payment network logos (`GPN`, `VISA`, `Mastercard`, `QRIS`) under `public/logos/` are trademarks of their respective owners and are bundled locally as visual identifiers for user-created wallets.

## License

Taksa is released under the [MIT License](./LICENSE).
