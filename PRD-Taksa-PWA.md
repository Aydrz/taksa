# PRD: Taksa (Mobile-First Offline-First Personal & Side-Business Finance PWA)

- **Document Version:** 0.1
- **Date:** December 12, 2026
- **Status:** Pre-release v0.1.0 (Milestones M0-M5 + Local Android APK & Auto-Updater)
- **Target Platforms:** Mobile-First Progressive Web App (Android, iOS Safari, Desktop) & Local Android APK
- **Storage Model:** 100% Offline-First Local Storage (IndexedDB) with Adapter Seam Ready for Cloud Sync (v2)
- **Public License Target:** MIT License (Neutral, General-Purpose, Zero Embedded Personal Data)

---

## 1. Product summary and background

**Taksa** (meaning measured precision and accurate estimation) is a **Progressive Web App (PWA)** personal and side-business finance tracker designed **mobile-first** and **offline-first** for fast daily logging on phones. Users can record income, expenses, and cross-wallet transfers in seconds, isolate personal and side-business cash flows across multiple ledgers (*books*), monitor monthly budgets, manage savings goals and debts/receivables, and export reports without mandatory account sign-up or internet connectivity.

### Problems solved
1. **Slow mobile logging friction:** Many finance apps require repeated sign-ins, ad screens, or cramped multi-screen forms, causing users to skip daily micro-transactions and lose cash-flow accuracy.
2. **Mixed personal and business balances:** Students, freelancers, and micro-merchants often log every entry in a single list, making personal cash look larger while silently mixing operational capital.
3. **Privacy and cloud dependency:** Cloud-first trackers store financial records on third-party servers, require network access on the go, and lock data exports behind subscriptions.

### Product comparison
| Aspect | Taksa (PWA v1.0) | Typical SaaS Finance App | Mobile Spreadsheet |
| :--- | :--- | :--- | :--- |
| **Mobile Entry Speed** | Thumb-zone bottom sheet (`<= 3` taps, quick preset amounts) | Multi-step forms, ad/upsell interruptions | Slow cell scrolling and tiny inputs on mobile |
| **Offline Availability** | 100% functional offline (Service Worker + IndexedDB) | Fails or blocks edits without sync | Limited offline formulas |
| **Data Privacy** | 100% on-device storage, zero telemetry/accounts, balance blur + local PIN | Stored on vendor servers, sign-up required | Dependent on cloud storage |
| **Ledger Separation** | Multi-book (`Personal`, `Business`, etc.) + isolated wallets in one app | Frequently gated to paid plans | Requires manual cross-sheet formulas |
| **Ownership & Export** | MIT open source; free CSV, print PDF, and full JSON Backup/Restore | Exports often paywalled | Manual formatting |

### Target users (general and neutral)
- **Primary users:** Everyday mobile users (students, employees, young families) tracking monthly cash flow, budgets, and savings goals without login friction.
- **Secondary users:** Freelancers and micro-business owners needing a separate ledger for operating capital, expenses, and client payables/receivables.

### Public neutrality and privacy principles
- **Zero embedded personal or institutional data:** Built-in starter categories and labels remain 100% neutral (`Salary`, `Business`, `Food & Drink`, `Transport`, `Bills`, `Savings`), free of personal names, private ventures, credentials, or default PINs.
- **Zero telemetry and zero tracking:** Transaction records never leave the device to any external analytics endpoint.

---

## 2. Product scope (v1.0)

### In scope (v1.0)

#### A. Multi-book ledgers and multi-wallets
- Users can create and switch between independent **Books** (default: one `Personal` book; add `Business`, `Project`, or `Family` anytime).
- Each book maintains isolated **Wallets** (`Cash`, `Bank Account`, `E-Wallet`, `Savings`) with opening balance, icon, accent color, and non-destructive archival that preserves transaction history.
- **Cross-wallet transfers:** Move funds from a source wallet to a target wallet in one atomic step (with optional transfer fee logged cleanly as an expense), updating both wallet balances without double-counting monthly income or expenses.

#### B. Quick-add bottom sheet (3-second entry)
- Triggered from the center `+` primary action in the Bottom Navigation Bar.
- Supports three transaction types: **Expense (`expense`)**, **Income (`income`)**, and **Transfer (`transfer`)**.
- Thumb-friendly numeric entry with instant increment pills (`+10k`, `+20k`, `+50k`, `+100k`) and automatic thousand separators.
- Horizontal scrollable wallet chips and one-tap category grid filtered by income/expense mode.
- Compact optional fields: date & time (defaults to current time) and short note.
- **Mistake protection:** Deleting a transaction performs a soft delete paired with a **5-second Undo Toast** before committing archival.

#### C. Custom categories
- Neutral starter category pack ready on first launch.
- Users can add custom categories, edit labels/icons/colors, or archive unused items.

#### D. Cash flow dashboard and analytics
- **Total Balance Hero Card:** Shows combined active-book balance, a one-tap **Privacy Blur (eye toggle)** to hide all currency amounts in public, and a month switcher.
- **Monthly Summary:** Total Income, Total Expenses, Net Cashflow, and percentage comparison against the prior month.
- **Quick Wallet Strip:** Horizontal cards showing active wallets and current balances.
- **Recent Transactions & Insights:** Last 5 entries, a 6-month cash flow bar/trend chart, and Top 5 spending categories for the selected month.

#### E. Transaction history, search, and filters
- Transactions grouped by day (`Today`, `Yesterday`, calendar date) with daily net subtotals.
- Multi-criteria filtering by type, wallet, category, date/month range, and keyword search across notes or category names.
- Swipe gestures or compact row action menus for quick edit and deletion.

#### F. Monthly budgets
- Define monthly spending limits per category or overall book cap.
- Segmented progress bars display spent amount, remaining allowance, and threshold states:
  - `< 80%`: On track.
  - `80%` to `99%`: Approaching limit.
  - `>= 100%`: Over budget.

#### G. Recurring transactions
- Schedule recurring income or bills with `Daily`, `Weekly`, or `Monthly` cadence (including due day).
- Supports both home-screen one-tap due reminders (`reminder` mode) and idempotent auto-logging on open (`auto` mode, guaranteed not to duplicate across repeated launches on the same day).

#### H. Savings goals
- Create dedicated savings targets (goal name, target amount, optional deadline, icon, and optional linked wallet).
- Log deposits or withdrawals while tracking completion percentage, remaining shortfall, and estimated monthly contribution when a deadline is set.

#### I. Debts and receivables
- Record **Payables** (money owed) and **Receivables** (money lent) with counterparty name, principal amount, issue date, optional due date, and notes.
- Supports **partial installment tracking** until status flips automatically to `Paid`, with optional wallet balance synchronization per payment.

#### J. Reporting, JSON backup, and local security
- **CSV Export:** Download filtered transactions as `.csv` (UTF-8 with optional BOM for Excel/Google Sheets compatibility).
- **Print-ready PDF Summary:** Generates a clean monthly report (book name, period, income/expense/balance totals, top categories, and itemized table) via browser print or Android PDF share.
- **JSON Backup & Restore (Schema v1):** Exports complete local state as one `.json` file and previews record counts + strict schema validation before restoring, preventing corrupt imports.
- **Optional 6-Digit PIN Lock:** Secures access using `Web Crypto API` (`PBKDF2-SHA256` with random per-device salt), optional inactivity auto-lock, and zero hardcoded PINs.
- **Installable PWA & Themes:** Complete PWA manifest (`standalone` mode, adaptive icons), Workbox offline precache, and **Light**, **Dark**, or **System** theme modes.

### Out of scope (v1.0 / v2.0 roadmap)
- Real-time multi-device cloud sync and online auth accounts (v1.0 isolates data behind a repository seam so v2.0 can swap in Supabase/cloud sync cleanly).
- AI/OCR receipt scanning.
- Direct scraping or Open Banking API feeds into external banks/e-wallets.
- Full double-entry accounting ledgers, trial balances, and balance sheets.
- Live multi-currency exchange conversion (v1.0 supports currency formatting per book defaulting to `IDR`).

---

## 3. User flow and mobile-first navigation map

### Primary user flow
```mermaid
flowchart TD
    A["Open Taksa PWA on Mobile"] --> B{"PIN Lock Enabled?"}
    B -- "Yes" --> C["6-Digit PIN Unlock Screen"]
    B -- "No" --> D{"First Visit?"}
    C --> D
    D -- "Yes" --> E["1-Step Quick Setup: Book Name & Opening Wallet Balance (Skippable)"]
    D -- "No" --> F["Check Due Recurring Rules"]
    E --> G["Home Dashboard (Total Balance, Privacy Blur, Monthly Cash Flow)"]
    F --> G
    G --> H["Tap Center + Button (Bottom Nav)"]
    H --> I["3-Second Bottom Sheet (Expense / Income / Transfer)"]
    I --> J["Atomic IndexedDB Save + Recompute Wallet Balance"]
    J --> K["Confirmation Toast + Undo Option"]
```

### Thumb-zone 5-slot navigation map
| Slot | Label | Primary Function |
| :---: | :--- | :--- |
| 1 | **Home** | Book switcher, Total Balance + Privacy Blur, monthly summary, wallet strip, due recurring reminders, and recent items |
| 2 | **History** | Daily transaction ledger, keyword search, multi-filters (wallet, category, type, range), edit & soft-delete with Undo |
| 3 | **`+` (Primary)** | Elevated center action launching the *Quick-Add Bottom Sheet* from any screen |
| 4 | **Budget** | Monthly category budget bars, `80%`/`100%` alerts, 6-month trend chart, and Top 5 expenses |
| 5 | **More** | Hub for Books & Wallets, Custom Categories, Recurring Rules, Savings Goals, Debts/Receivables, CSV/PDF export, JSON Backup/Restore, Theme, and PIN Lock |

---

## 4. System architecture and local data schema

### Architectural principles
1. **Integer minor units:** Monetary values are stored as integers (for example `25000` for `Rp 25.000`) to eliminate IEEE 754 floating-point drift.
2. **Atomic database transactions:** Every write, edit, delete, or transfer mutates `transactions` and recalculates `wallets` inside one atomic IndexedDB transaction (`Dexie.transaction('rw', ...)`).
3. **Adapter isolation (`FinanceRepository`):** UI views talk only to `FinanceRepository` (`src/data/repository.ts`), implemented in v1 by `IndexedDbRepository` (`src/data/indexedDbRepository.ts`).

### IndexedDB tables (`TaksaDB`, Schema `v1`)

| Table | Keys & Indexes | Core Columns |
| :--- | :--- | :--- |
| `books` | `id` (UUID), `isArchived`, `sortOrder` | `id`, `name`, `currency` (default `"IDR"`), `icon`, `isArchived`, `createdAt`, `updatedAt` |
| `wallets` | `id`, `bookId`, `[bookId+isArchived]` | `id`, `bookId`, `name`, `type` (`cash` / `bank` / `ewallet` / `savings` / `other`), `initialBalance`, `currentBalance`, `color`, `icon`, `isArchived`, `createdAt`, `updatedAt` |
| `categories` | `id`, `bookId`, `[bookId+type]` | `id`, `bookId`, `name`, `type` (`income` / `expense`), `icon`, `color`, `isDefault`, `isArchived` |
| `transactions` | `id`, `bookId`, `[bookId+date]`, `[walletId+date]`, `categoryId`, `deletedAt` | `id`, `bookId`, `type` (`income` / `expense` / `transfer`), `amount` (integer `> 0`), `walletId`, `toWalletId` (nullable), `adminFee` (integer `>= 0`), `categoryId` (nullable on transfer), `date` (`YYYY-MM-DD`), `time` (`HH:mm`), `note`, `recurringRuleId`, `debtId`, `goalId`, `deletedAt`, `createdAt`, `updatedAt` |
| `budgets` | `id`, `[bookId+month]`, `[bookId+month+categoryId]` | `id`, `bookId`, `month` (`YYYY-MM`), `categoryId` (nullable for book cap), `limitAmount` (integer `> 0`), `createdAt`, `updatedAt` |
| `recurring_rules` | `id`, `bookId`, `nextRunDate`, `isActive` | `id`, `bookId`, `title`, `type` (`income` / `expense`), `amount`, `walletId`, `categoryId`, `frequency` (`daily` / `weekly` / `monthly`), `dayOfMonth`, `mode` (`reminder` / `auto`), `nextRunDate`, `lastRunDate`, `isActive` |
| `savings_goals` | `id`, `bookId`, `status` | `id`, `bookId`, `name`, `targetAmount`, `currentAmount`, `deadlineDate`, `linkedWalletId`, `icon`, `color`, `status` (`active` / `completed` / `archived`), `createdAt`, `updatedAt` |
| `debts` | `id`, `bookId`, `[bookId+status]` | `id`, `bookId`, `kind` (`payable` / `receivable`), `personName`, `principalAmount`, `paidAmount`, `dueDate`, `note`, `status` (`open` / `paid`), `createdAt`, `updatedAt` |
| `debt_payments` | `id`, `debtId`, `paidAt` | `id`, `debtId`, `amount`, `walletId`, `transactionId`, `note`, `paidAt` |
| `app_settings` | `key` | `activeBookId`, `theme` (`light` / `dark` / `system`), `privacyBlur`, `pinEnabled`, `pinHash`, `pinSalt`, `autoLockMinutes`, `lastBackupAt`, `schemaVersion` |

### Balance integrity rule
- Wallet balance is always deterministically recomputable as `initialBalance + sum(income) - sum(expense) + sum(transfer_in) - sum(transfer_out) - sum(adminFee)` over active rows (`deletedAt === null`).
- Full balance reconciliation executes automatically on JSON Restore and can be triggered as an integrity check.

---

## 5. Mobile-first UX and visual identity specification

### Mobile ergonomics baseline
1. **True mobile-first layout:** Built primarily for `360 px` to `430 px` viewports with zero horizontal overflow (`overflow-x: hidden` without clipping controls), scaling cleanly into centered panels on tablets and desktops.
2. **Thumb reach & hit targets:** Primary navigation controls, `+` action, quick amount chips, wallet pills, and submit actions stay within thumb reach at `>= 48 x 48 px` hit target size.
3. **Dynamic viewport & safe areas:** Uses `100dvh` so soft keyboards avoid covering save actions, plus `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)` for notches and gesture bars.
4. **Legibility & WCAG AA:** Text and numeric tokens meet WCAG AA (`>= 4.5:1`), currency figures enforce `font-variant-numeric: tabular-nums`, and both Dark and Light themes stay consistent.
5. **Instant feedback:** Smooth bottom-sheet transitions, `< 50 ms` optimistic writes, and instructive empty states for fresh books.

### Visual identity and color tokens (M0 - Dark Measure)
> **Token status:** Audited for WCAG AA in `src/styles/tokens.css` and `public/icons/`.

- **Brand mark:** Geometric split-top `T` monogram angled at 45 degrees representing accurate measurement and clean ledger separation.
- **Color palette:**
  - **Dark Mode (Primary):** Canvas `#000000`, card surfaces `#0E0E11` / `#0D0D10` with hairline border `rgba(255, 255, 255, 0.075)`, elevated `#18181D`, text `#F5F5F7`, muted `#9898A2`, accent `#9C74FD` (`#8538FD` hero card), income `#39D98A`, expense `#FF7066`, warning `#E8A43E`.
  - **Light Mode:** Canvas `#FAFAFC`, card `#FFFFFF`, text `#1C1B20`, muted `#55545A`, accent `#8538FD` with `#FFFFFF` label ink, income `#08795E`, expense `#B4312B`, warning `#8F5A06`.
- **Offline typography:** **Hanken Grotesk** (`OFL-1.1`, variable `wght` 400-700, built-in tabular numerals), MIT-compatible and bundled offline.
- **Key component patterns:** High-radius (`26 px`) hero balance card, segmented pill-tick budget bars, two-tone headers, and floating capsule bottom dock with elevated center `+`.

---

## 6. Security, privacy, and offline PWA reliability

- **Salted 6-digit PIN lock:** Never stores plaintext PINs. Generates a 16-byte cryptographic salt (`crypto.getRandomValues`) and computes `PBKDF2-SHA256` (`100,000` iterations) via Web Crypto API, enforcing a 30-second cooldown after 5 invalid attempts.
- **Validated backup files:** Exported JSON includes `schemaVersion: 1`, `exportedAt`, and item counts; imports run strict schema validation and prompt for confirmation before replacing local state.
- **Offline precaching:** `vite-plugin-pwa` (Workbox) precaches JS, CSS, local fonts, and app icons so CRUD operations, filtering, budgets, charts, and CSV/JSON exports operate with zero network connection.

---

## 7. Tech stack and repository layout

### Tech stack
- **Frontend:** React 19, TypeScript 5.8 (strict mode), Vite 6
- **Styling:** Tailwind CSS v4 + CSS design tokens (`tokens.css`)
- **Local persistence:** IndexedDB via `Dexie.js` behind `FinanceRepository`
- **PWA & Android packaging:** `vite-plugin-pwa` (Workbox) + Capacitor 8 Android
- **Icons & charts:** `@phosphor-icons/react` + lightweight responsive SVG charts
- **Exports:** Pure TypeScript CSV builder + `@media print` A4 PDF layout + native Android Filesystem/Share
- **Testing:** Vitest (balance math, transfers, budgets, recurring idempotency, backups, PIN lock, double-click mutex, swipe gestures) + Playwright (`360px`/`390px` viewports)

### Directory tree (`taksa/`)
```text
taksa/
├── PRD-Taksa-PWA.md
├── README.md
├── LICENSE
├── package.json
├── vite.config.ts
├── public/
│   └── icons/                  # Adaptive PWA icons (192, 512, maskable, apple-touch-icon)
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles/
│   │   ├── tokens.css          # Color, typography, and radius tokens
│   │   └── print.css           # Dedicated PDF print styles
│   ├── types/
│   │   └── finance.ts          # Domain TypeScript contracts
│   ├── data/
│   │   ├── db.ts               # Dexie IndexedDB schema definition
│   │   ├── repository.ts       # FinanceRepository interface
│   │   ├── indexedDbRepository.ts
│   │   ├── balanceEngine.ts    # Atomic integer calculation and reconciliation
│   │   ├── backupService.ts    # Schema v1 JSON export/restore and CSV formatter
│   │   ├── pinCrypto.ts        # PBKDF2-SHA256 PIN hashing and verification
│   │   └── defaultSeeds.ts     # Neutral starter books and categories
│   ├── hooks/                  # React hooks for books, transactions, filters, theme
│   ├── components/
│   │   ├── layout/             # MobileShell, BottomNav, TopHeader, SafeArea
│   │   ├── sheets/             # QuickAddSheet, FilterSheet, PinLockOverlay
│   │   ├── charts/             # 6-month cash flow & category charts
│   │   └── ui/                 # Buttons, cards, badges, modals, Undo toast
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
    ├── unit/                   # Vitest unit suites
    └── e2e/                    # Playwright mobile viewport and offline suites
```

---

## 8. Execution milestones

| Milestone | Focus | Verified Deliverables |
| :---: | :--- | :--- |
| **M0** | **Design Tokens & Visual Lock** | Extracted visual system, dark/light tokens in `tokens.css`, geometric logo mark & PWA icons |
| **M1** | **Project Foundation & Balance Engine** | Vite + React 19 + TS + Tailwind v4 + PWA + `Dexie` + `balanceEngine.ts` + `pinCrypto.ts` + unit tests |
| **M2** | **Mobile-First Core: Home, Quick-Add & History** | `BottomNav`, 3-second `QuickAddSheet`, Multi-Book, Multi-Wallet, Custom Categories, Privacy Blur, History + Filters + Undo Toast |
| **M3** | **Financial Control Modules** | Monthly Budgets (`80%`/`100%`), Idempotent Recurring Rules, Savings Goals, Debts & Receivables with installments |
| **M4** | **Analytics, Reports, Backup & PIN** | 6-month trend chart, Top 5 expenses, CSV export, print PDF summary, schema-validated JSON Backup/Restore, 6-digit PIN lock |
| **M5** | **Mobile QA, Offline Audit & Public Release** | Tested at `360px`/`390px`/`430px` and desktop offline; clean `typecheck`, `test`, `build`, and public `README.md` |

---

## 9. Acceptance criteria checklist

- [x] **3-Second Quick-Add:** Expense, income, and transfer entries complete from the `+` action in 3-4 taps with immediate balance updates and 5-second Undo on deletion.
- [x] **Mathematical Balance Integrity:** Unit tests confirm zero floating-point drift across transactions, no income/expense inflation on transfers, and exact ledger reconciliation.
- [x] **Ledger Isolation:** Switching books cleanly separates wallets, transactions, budgets, goals, debts, and charts.
- [x] **Offline PWA Independence:** All CRUD, filtering, budgeting, and CSV/JSON exports operate offline with zero network errors.
- [x] **Validated Backup & Restore:** Valid JSON restores 100% of entities and balances; malformed files reject cleanly without touching live data.
- [x] **Privacy & Local PIN:** Privacy blur masks amounts on screen; 6-digit PIN locks startup with zero default passwords.
- [x] **Mobile-First UI Hygiene:** Zero horizontal overflow at `360 px`, `390 px`, and `430 px`, `>= 48 px` touch targets, WCAG AA contrast (`>= 4.5:1`) in Light and Dark modes.
- [x] **Clean Public Release:** Zero `TODO` stubs, zero embedded private data, and green `typecheck`, `vitest`, and `build` runs.
