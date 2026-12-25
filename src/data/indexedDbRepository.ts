import type {
  AppSettings,
  BackupPayloadV1,
  Book,
  Budget,
  Category,
  Debt,
  DebtPayment,
  RecurringRule,
  SavingsGoal,
  Transaction,
  Wallet,
} from '../types/finance';
import {
  advanceRecurringDate,
  assertNonNegativeInt,
  assertPositiveInt,
  computeWalletBalance,
} from './balanceEngine';
import { defaultDb, type TaksaDB } from './db';
import {
  buildDefaultBook,
  buildDefaultCategories,
  buildDefaultSettings,
  buildDefaultWallet,
  createId,
  currentTimeLocal,
  nowIso,
  todayIsoLocal,
} from './defaultSeeds';
import { sanitizeHomeDashboardConfig } from './dashboardLayout';
import { sanitizeSpendingPlans, SPENDING_PLANS_KEY } from './planService';
import type {
  CreateCategoryInput,
  CreateDebtInput,
  CreateGoalInput,
  CreateRecurringRuleInput,
  CreateTransactionInput,
  CreateWalletInput,
  FinanceRepository,
  RecordDebtPaymentInput,
  UpsertBudgetInput,
} from './repository';

const SETTINGS_KEYS: Array<keyof AppSettings> = [
  'activeBookId',
  'theme',
  'privacyBlur',
  'pinEnabled',
  'pinHash',
  'pinSalt',
  'autoLockMinutes',
  'biometricEnabled',
  'dailyReminderEnabled',
  'dailyReminderTime',
  'billReminderH1Enabled',
  'homeDashboard',
  'lastBackupAt',
  'onboardingCompleted',
  'schemaVersion',
];

export class IndexedDbRepository implements FinanceRepository {
  private readonly db: TaksaDB;

  constructor(db: TaksaDB = defaultDb) {
    this.db = db;
  }

  async ensureInitialized(): Promise<AppSettings> {
    const existingBooks = await this.db.books.toArray();
    if (existingBooks.length === 0) {
      const book = buildDefaultBook('Pribadi', 0);
      const wallet = buildDefaultWallet(book.id, 'Tunai', 0, 'cash');
      const categories = buildDefaultCategories(book.id);
      const defaults = buildDefaultSettings(book.id);

      await this.db.transaction(
        'rw',
        [this.db.books, this.db.wallets, this.db.categories, this.db.app_settings],
        async () => {
          await this.db.books.add(book);
          await this.db.wallets.add(wallet);
          await this.db.categories.bulkAdd(categories);
          await this.writeSettingsRecords(defaults);
        },
      );
      return defaults;
    }

    const current = await this.getSettings();
    const activeExists = existingBooks.some((b) => b.id === current.activeBookId && !b.isArchived);
    if (!activeExists) {
      const fallback = existingBooks.find((b) => !b.isArchived) ?? existingBooks[0];
      return this.updateSettings({ activeBookId: fallback.id });
    }
    return current;
  }

  private async writeSettingsRecords(settings: Partial<AppSettings>): Promise<void> {
    const entries = Object.entries(settings).filter(([, v]) => v !== undefined);
    await this.db.app_settings.bulkPut(entries.map(([key, value]) => ({ key, value })));
  }

  async getSettings(): Promise<AppSettings> {
    const rows = await this.db.app_settings.toArray();
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const firstBook = (await this.db.books.orderBy('sortOrder').first())?.id ?? '';
    const defaults = buildDefaultSettings(firstBook);
    const out: Record<string, unknown> = { ...defaults };

    for (const key of SETTINGS_KEYS) {
      if (map.has(key)) {
        out[key] = map.get(key);
      }
    }
    out.homeDashboard = sanitizeHomeDashboardConfig(out.homeDashboard);
    return out as unknown as AppSettings;
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const normalizedPatch: Partial<AppSettings> =
      patch.homeDashboard !== undefined
        ? { ...patch, homeDashboard: sanitizeHomeDashboardConfig(patch.homeDashboard) }
        : patch;
    await this.writeSettingsRecords(normalizedPatch);
    return this.getSettings();
  }

  async listBooks(includeArchived = false): Promise<Book[]> {
    const all = await this.db.books.orderBy('sortOrder').toArray();
    return includeArchived ? all : all.filter((b) => !b.isArchived);
  }

  async createBook(
    name: string,
    currency = 'IDR',
    icon = 'Briefcase',
    initialWalletBalance = 0,
  ): Promise<Book> {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Nama buku kas wajib diisi.');
    const count = await this.db.books.count();
    const book = {
      ...buildDefaultBook(trimmed, count),
      currency: currency.trim() || 'IDR',
      icon,
    };
    const wallet = buildDefaultWallet(
      book.id,
      'Tunai',
      assertNonNegativeInt(initialWalletBalance, 'Saldo awal'),
      'cash',
    );
    const categories = buildDefaultCategories(book.id);

    await this.db.transaction('rw', [this.db.books, this.db.wallets, this.db.categories], async () => {
      await this.db.books.add(book);
      await this.db.wallets.add(wallet);
      await this.db.categories.bulkAdd(categories);
    });
    return book;
  }

  async updateBook(
    id: string,
    patch: Partial<Pick<Book, 'name' | 'currency' | 'icon' | 'cycleStartDay' | 'isArchived'>>,
  ): Promise<Book> {
    const existing = await this.db.books.get(id);
    if (!existing) throw new Error('Buku kas tidak ditemukan.');
    const trimmedName = patch.name !== undefined ? patch.name.trim() : existing.name;
    if (!trimmedName) throw new Error('Nama buku kas wajib diisi.');
    const normalizedCycleStart =
      patch.cycleStartDay !== undefined
        ? Math.max(1, Math.min(28, Math.trunc(patch.cycleStartDay)))
        : existing.cycleStartDay;
    const updated: Book = {
      ...existing,
      ...patch,
      name: trimmedName,
      currency: patch.currency !== undefined ? patch.currency.trim() || existing.currency : existing.currency,
      ...(normalizedCycleStart !== undefined ? { cycleStartDay: normalizedCycleStart } : {}),
      updatedAt: nowIso(),
    };
    await this.db.books.put(updated);
    return updated;
  }

  async deleteBook(id: string): Promise<void> {
    await this.db.transaction(
      'rw',
      [
        this.db.books,
        this.db.wallets,
        this.db.categories,
        this.db.transactions,
        this.db.budgets,
        this.db.recurring_rules,
        this.db.savings_goals,
        this.db.debts,
        this.db.debt_payments,
        this.db.app_settings,
      ],
      async () => {
        const existing = await this.db.books.get(id);
        if (!existing) throw new Error('Buku kas tidak ditemukan.');

        const allBooks = await this.db.books.orderBy('sortOrder').toArray();
        const remainingActive = allBooks.filter((b) => b.id !== id && !b.isArchived);
        if (remainingActive.length === 0) {
          throw new Error('Minimal harus tersisa 1 buku kas aktif.');
        }

        const bookDebts = await this.db.debts.where('bookId').equals(id).toArray();
        const debtIds = bookDebts.map((d) => d.id);
        if (debtIds.length > 0) {
          await this.db.debt_payments.where('debtId').anyOf(debtIds).delete();
        }

        // Remove linked cross-book transfer peers in other books & prepare wallet reconciliation
        const bookTransactions = await this.db.transactions.where('bookId').equals(id).toArray();
        const linkedGroupIds = new Set(
          bookTransactions
            .map((tx) => tx.transferGroupId)
            .filter((gid): gid is string => typeof gid === 'string' && gid.length > 0),
        );
        const affectedOtherBookWallets = new Map<string, Set<string>>();
        if (linkedGroupIds.size > 0) {
          const peerTxs = await this.db.transactions
            .filter(
              (tx) =>
                tx.bookId !== id &&
                typeof tx.transferGroupId === 'string' &&
                linkedGroupIds.has(tx.transferGroupId),
            )
            .toArray();
          for (const peer of peerTxs) {
            const set = affectedOtherBookWallets.get(peer.bookId) ?? new Set<string>();
            if (peer.walletId) set.add(peer.walletId);
            if (peer.toWalletId) set.add(peer.toWalletId);
            affectedOtherBookWallets.set(peer.bookId, set);
          }
          if (peerTxs.length > 0) {
            await this.db.transactions.bulkDelete(peerTxs.map((tx) => tx.id));
          }
        }

        await Promise.all([
          this.db.transactions.where('bookId').equals(id).delete(),
          this.db.wallets.where('bookId').equals(id).delete(),
          this.db.categories.where('bookId').equals(id).delete(),
          this.db.budgets.where('bookId').equals(id).delete(),
          this.db.recurring_rules.where('bookId').equals(id).delete(),
          this.db.savings_goals.where('bookId').equals(id).delete(),
          this.db.debts.where('bookId').equals(id).delete(),
          this.db.books.delete(id),
        ]);

        for (const [otherBookId, walletIds] of affectedOtherBookWallets.entries()) {
          await this.recalculateWalletInsideTx(Array.from(walletIds), otherBookId);
        }

        const plansRec = await this.db.app_settings.get(SPENDING_PLANS_KEY);
        if (plansRec?.value) {
          const remainingPlans = sanitizeSpendingPlans(plansRec.value).filter((p) => p.bookId !== id);
          await this.db.app_settings.put({ key: SPENDING_PLANS_KEY, value: remainingPlans });
        }

        const activeSetting = await this.db.app_settings.get('activeBookId');
        if (activeSetting?.value === id) {
          await this.writeSettingsRecords({ activeBookId: remainingActive[0].id });
        }
      },
    );
  }

  async listWallets(bookId: string, includeArchived = false): Promise<Wallet[]> {
    const list = await this.db.wallets.where('bookId').equals(bookId).toArray();
    return includeArchived ? list : list.filter((w) => !w.isArchived);
  }

  async listAllWallets(includeArchived = false): Promise<Wallet[]> {
    const list = await this.db.wallets.toArray();
    return includeArchived ? list : list.filter((w) => !w.isArchived);
  }

  async createWallet(input: CreateWalletInput): Promise<Wallet> {
    const name = input.name.trim();
    if (!name) throw new Error('Nama dompet wajib diisi.');
    const initial = assertNonNegativeInt(input.initialBalance, 'Saldo awal');
    const ts = nowIso();
    const cleanLastFour = input.lastFour ? input.lastFour.replace(/\D/g, '').slice(-4) : undefined;
    const cleanGoldGrams =
      input.type === 'investment' &&
      typeof input.goldGrams === 'number' &&
      Number.isFinite(input.goldGrams) &&
      input.goldGrams > 0
        ? Math.round(input.goldGrams * 10_000) / 10_000
        : undefined;
    const wallet: Wallet = {
      id: createId(),
      bookId: input.bookId,
      name,
      type: input.type,
      initialBalance: initial,
      currentBalance: initial,
      color: input.color,
      icon: input.icon,
      provider: input.provider || undefined,
      lastFour: cleanLastFour || undefined,
      customLogoDataUrl: input.customLogoDataUrl || undefined,
      ...(cleanGoldGrams !== undefined ? { goldGrams: cleanGoldGrams, goldPurity: '24k' as const } : {}),
      isArchived: false,
      createdAt: ts,
      updatedAt: ts,
    };
    await this.db.wallets.add(wallet);
    return wallet;
  }

  async updateWallet(
    id: string,
    patch: Partial<
      Pick<
        Wallet,
        'name' | 'type' | 'color' | 'icon' | 'provider' | 'lastFour' | 'customLogoDataUrl' | 'goldGrams' | 'goldPurity' | 'initialBalance' | 'isArchived'
      >
    >,
  ): Promise<Wallet> {
    let updated!: Wallet;
    await this.db.transaction('rw', [this.db.wallets, this.db.transactions], async () => {
      const existing = await this.db.wallets.get(id);
      if (!existing) throw new Error('Dompet tidak ditemukan.');

      if (patch.isArchived === true && !existing.isArchived) {
        const bookWallets = await this.db.wallets.where('bookId').equals(existing.bookId).toArray();
        const remainingActive = bookWallets.filter((w) => w.id !== id && !w.isArchived);
        if (remainingActive.length === 0) {
          throw new Error('Minimal harus tersisa 1 dompet aktif di buku kas ini.');
        }
      }

      const trimmedName = patch.name !== undefined ? patch.name.trim() : existing.name;
      if (!trimmedName) throw new Error('Nama dompet wajib diisi.');

      const nextInitialBalance =
        patch.initialBalance !== undefined
          ? assertNonNegativeInt(patch.initialBalance, 'Saldo awal')
          : existing.initialBalance;

      const cleanLastFour =
        patch.lastFour !== undefined
          ? patch.lastFour.replace(/\D/g, '').slice(-4) || undefined
          : existing.lastFour;
      const cleanLogo =
        patch.customLogoDataUrl !== undefined
          ? patch.customLogoDataUrl || undefined
          : existing.customLogoDataUrl;

      const nextType = patch.type ?? existing.type;
      const rawGoldGrams = 'goldGrams' in patch ? patch.goldGrams : existing.goldGrams;
      const cleanGoldGrams =
        nextType === 'investment' &&
        typeof rawGoldGrams === 'number' &&
        Number.isFinite(rawGoldGrams) &&
        rawGoldGrams > 0
          ? Math.round(rawGoldGrams * 10_000) / 10_000
          : undefined;

      const candidate: Wallet = {
        ...existing,
        ...patch,
        name: trimmedName,
        type: nextType,
        initialBalance: nextInitialBalance,
        lastFour: cleanLastFour,
        customLogoDataUrl: cleanLogo,
        goldGrams: cleanGoldGrams,
        goldPurity: cleanGoldGrams !== undefined ? '24k' : undefined,
        updatedAt: nowIso(),
      };

      if (patch.initialBalance !== undefined) {
        const allBookTx = await this.db.transactions.where('bookId').equals(existing.bookId).toArray();
        candidate.currentBalance = computeWalletBalance(candidate, allBookTx);
      }

      updated = candidate;
      await this.db.wallets.put(updated);
    });
    return updated;
  }

  async deleteWallet(id: string): Promise<void> {
    await this.db.transaction(
      'rw',
      [
        this.db.wallets,
        this.db.transactions,
        this.db.recurring_rules,
        this.db.savings_goals,
        this.db.debt_payments,
      ],
      async () => {
        const existing = await this.db.wallets.get(id);
        if (!existing) throw new Error('Dompet tidak ditemukan.');

        const bookWallets = await this.db.wallets.where('bookId').equals(existing.bookId).toArray();
        if (!existing.isArchived) {
          const remainingActive = bookWallets.filter((w) => w.id !== id && !w.isArchived);
          if (remainingActive.length === 0) {
            throw new Error('Minimal harus tersisa 1 dompet aktif di buku kas ini.');
          }
        }

        const allTx = await this.db.transactions.toArray();
        const directRelated = allTx.filter((tx) => tx.walletId === id || tx.toWalletId === id);
        const linkedGroupIds = new Set(
          directRelated
            .map((tx) => tx.transferGroupId)
            .filter((gid): gid is string => typeof gid === 'string' && gid.length > 0),
        );
        const relatedTx = allTx.filter(
          (tx) =>
            tx.walletId === id ||
            tx.toWalletId === id ||
            (typeof tx.transferGroupId === 'string' && linkedGroupIds.has(tx.transferGroupId)),
        );
        const relatedTxIdSet = new Set(relatedTx.map((tx) => tx.id));
        const affectedByBook = new Map<string, Set<string>>();

        const markAffected = (bookId: string, walletId: string | null | undefined) => {
          if (!walletId || walletId === id) return;
          const set = affectedByBook.get(bookId) ?? new Set<string>();
          set.add(walletId);
          affectedByBook.set(bookId, set);
        };

        for (const tx of relatedTx) {
          markAffected(tx.bookId, tx.walletId);
          markAffected(tx.bookId, tx.toWalletId);
        }

        if (relatedTx.length > 0) {
          await this.db.transactions.bulkDelete(relatedTx.map((tx) => tx.id));
        }

        const rules = await this.db.recurring_rules.where('bookId').equals(existing.bookId).toArray();
        const ruleIdsToDelete = rules.filter((r) => r.walletId === id).map((r) => r.id);
        if (ruleIdsToDelete.length > 0) {
          await this.db.recurring_rules.bulkDelete(ruleIdsToDelete);
        }

        const goals = await this.db.savings_goals.where('bookId').equals(existing.bookId).toArray();
        for (const goal of goals) {
          if (goal.linkedWalletId === id) {
            await this.db.savings_goals.update(goal.id, { linkedWalletId: null, updatedAt: nowIso() });
          }
        }

        const payments = await this.db.debt_payments.toArray();
        for (const payment of payments) {
          const unlinkWallet = payment.walletId === id;
          const unlinkTx = payment.transactionId ? relatedTxIdSet.has(payment.transactionId) : false;
          if (unlinkWallet || unlinkTx) {
            await this.db.debt_payments.update(payment.id, {
              walletId: unlinkWallet ? null : payment.walletId,
              transactionId: unlinkTx ? null : payment.transactionId,
            });
          }
        }

        await this.db.wallets.delete(id);
        for (const [bId, wIds] of affectedByBook.entries()) {
          await this.recalculateWalletInsideTx(Array.from(wIds), bId);
        }
      },
    );
  }

  async listCategories(bookId: string, includeArchived = false): Promise<Category[]> {
    const list = await this.db.categories.where('bookId').equals(bookId).toArray();
    return includeArchived ? list : list.filter((c) => !c.isArchived);
  }

  async createCategory(input: CreateCategoryInput): Promise<Category> {
    const name = input.name.trim();
    if (!name) throw new Error('Nama kategori wajib diisi.');
    const category: Category = {
      id: createId(),
      bookId: input.bookId,
      name,
      type: input.type,
      icon: input.icon,
      color: input.color,
      isDefault: false,
      isArchived: false,
    };
    await this.db.categories.add(category);
    return category;
  }

  async updateCategory(
    id: string,
    patch: Partial<Pick<Category, 'name' | 'icon' | 'color' | 'isArchived'>>,
  ): Promise<Category> {
    const existing = await this.db.categories.get(id);
    if (!existing) throw new Error('Kategori tidak ditemukan.');
    const updated: Category = {
      ...existing,
      ...patch,
      name: patch.name !== undefined ? patch.name.trim() || existing.name : existing.name,
    };
    await this.db.categories.put(updated);
    return updated;
  }

  async listTransactions(bookId: string, includeDeleted = false): Promise<Transaction[]> {
    const list = await this.db.transactions.where('bookId').equals(bookId).toArray();
    return includeDeleted ? list : list.filter((tx) => tx.deletedAt === null);
  }

  async getTransferPeerFee(transferGroupId: string): Promise<number> {
    if (!transferGroupId) return 0;
    const rows = await this.db.transactions
      .filter((tx) => tx.transferGroupId === transferGroupId)
      .toArray();
    const outgoing = rows.find((tx) => tx.bookId === (tx.fromBookId ?? tx.bookId));
    return outgoing?.adminFee ?? rows.reduce((max, tx) => Math.max(max, tx.adminFee), 0);
  }

  private async recalculateWalletInsideTx(walletIds: string[], bookId: string): Promise<void> {
    const uniqueIds = Array.from(new Set(walletIds.filter(Boolean)));
    if (uniqueIds.length === 0) return;
    const allBookTx = await this.db.transactions.where('bookId').equals(bookId).toArray();
    const ts = nowIso();
    for (const wid of uniqueIds) {
      const wallet = await this.db.wallets.get(wid);
      if (!wallet || wallet.bookId !== bookId) continue;
      const computed = computeWalletBalance(wallet, allBookTx);
      await this.db.wallets.update(wid, { currentBalance: computed, updatedAt: ts });
    }
  }

  async createTransaction(input: CreateTransactionInput): Promise<Transaction> {
    const amount = assertPositiveInt(input.amount, 'Nominal');
    const adminFee = assertNonNegativeInt(input.adminFee ?? 0, 'Biaya admin');
    if (input.type === 'transfer') {
      if (!input.toWalletId) throw new Error('Dompet tujuan transfer wajib dipilih.');
      if (input.toWalletId === input.walletId) {
        throw new Error('Dompet asal dan tujuan transfer tidak boleh sama.');
      }
    }

    const ts = nowIso();
    let createdPrimary!: Transaction;

    await this.db.transaction('rw', [this.db.books, this.db.transactions, this.db.wallets], async () => {
      const fromWallet = await this.db.wallets.get(input.walletId);
      const fromBookId = fromWallet?.bookId ?? input.bookId;

      if (input.type === 'transfer' && input.toWalletId) {
        const toWallet = await this.db.wallets.get(input.toWalletId);
        const toBookId = toWallet?.bookId ?? input.toBookId ?? fromBookId;

        if (toBookId !== fromBookId) {
          const [fromBook, toBook] = await Promise.all([
            this.db.books.get(fromBookId),
            this.db.books.get(toBookId),
          ]);
          if (fromBook && toBook && fromBook.currency !== toBook.currency) {
            throw new Error(
              `Transfer antar buku kas harus bermata uang sama (${fromBook.currency} vs ${toBook.currency}).`,
            );
          }

          const transferGroupId = createId();
          const outTx: Transaction = {
            id: createId(),
            bookId: fromBookId,
            type: 'transfer',
            amount,
            walletId: input.walletId,
            toWalletId: input.toWalletId,
            fromBookId,
            toBookId,
            transferGroupId,
            adminFee,
            categoryId: null,
            date: input.date,
            time: input.time,
            note: (input.note ?? '').trim(),
            recurringRuleId: input.recurringRuleId ?? null,
            debtId: input.debtId ?? null,
            goalId: input.goalId ?? null,
            deletedAt: null,
            createdAt: ts,
            updatedAt: ts,
          };
          const inTx: Transaction = {
            ...outTx,
            id: createId(),
            bookId: toBookId,
            adminFee: 0,
          };

          await this.db.transactions.bulkAdd([outTx, inTx]);
          await this.recalculateWalletInsideTx([input.walletId], fromBookId);
          await this.recalculateWalletInsideTx([input.toWalletId], toBookId);
          createdPrimary = input.bookId === toBookId ? inTx : outTx;
          return;
        }
      }

      const tx: Transaction = {
        id: createId(),
        bookId: fromBookId,
        type: input.type,
        amount,
        walletId: input.walletId,
        toWalletId: input.type === 'transfer' ? (input.toWalletId ?? null) : null,
        adminFee: input.type === 'transfer' ? adminFee : 0,
        categoryId: input.type === 'transfer' ? null : (input.categoryId ?? null),
        date: input.date,
        time: input.time,
        note: (input.note ?? '').trim(),
        recurringRuleId: input.recurringRuleId ?? null,
        debtId: input.debtId ?? null,
        goalId: input.goalId ?? null,
        deletedAt: null,
        createdAt: ts,
        updatedAt: ts,
      };

      await this.db.transactions.add(tx);
      const affected = [tx.walletId, ...(tx.toWalletId ? [tx.toWalletId] : [])];
      await this.recalculateWalletInsideTx(affected, tx.bookId);
      createdPrimary = tx;
    });

    return createdPrimary;
  }

  async updateTransaction(id: string, patch: Partial<CreateTransactionInput>): Promise<Transaction> {
    let updatedTx!: Transaction;
    await this.db.transaction('rw', [this.db.books, this.db.transactions, this.db.wallets], async () => {
      const existing = await this.db.transactions.get(id);
      if (!existing) throw new Error('Transaksi tidak ditemukan.');

      const groupRows = existing.transferGroupId
        ? await this.db.transactions
            .filter((t) => t.transferGroupId === existing.transferGroupId)
            .toArray()
        : [existing];
      const outgoingExisting =
        groupRows.find((r) => r.bookId === (r.fromBookId ?? r.bookId)) ?? existing;

      const nextType = patch.type ?? existing.type;
      const nextAmount =
        patch.amount !== undefined ? assertPositiveInt(patch.amount, 'Nominal') : existing.amount;
      const nextAdminFee =
        nextType === 'transfer'
          ? assertNonNegativeInt(patch.adminFee ?? outgoingExisting.adminFee, 'Biaya admin')
          : 0;
      const nextWalletId = patch.walletId ?? existing.walletId;
      const nextToWalletId =
        nextType === 'transfer' ? (patch.toWalletId ?? existing.toWalletId) : null;

      if (nextType === 'transfer') {
        if (!nextToWalletId) throw new Error('Dompet tujuan transfer wajib dipilih.');
        if (nextToWalletId === nextWalletId) {
          throw new Error('Dompet asal dan tujuan transfer tidak boleh sama.');
        }
      }

      const fromWallet = await this.db.wallets.get(nextWalletId);
      const toWallet =
        nextType === 'transfer' && nextToWalletId
          ? await this.db.wallets.get(nextToWalletId)
          : undefined;
      const nextFromBookId = fromWallet?.bookId ?? existing.fromBookId ?? existing.bookId;
      const nextToBookId =
        nextType === 'transfer'
          ? (toWallet?.bookId ?? patch.toBookId ?? existing.toBookId ?? nextFromBookId)
          : null;

      const affectedByBook = new Map<string, Set<string>>();
      const markAffected = (bookId: string, wId: string | null | undefined) => {
        if (!bookId || !wId) return;
        const set = affectedByBook.get(bookId) ?? new Set<string>();
        set.add(wId);
        affectedByBook.set(bookId, set);
      };

      for (const row of groupRows) {
        markAffected(row.bookId, row.walletId);
        markAffected(row.bookId, row.toWalletId);
      }

      const ts = nowIso();
      const nextDate = patch.date ?? existing.date;
      const nextTime = patch.time ?? existing.time;
      const nextNote = patch.note !== undefined ? patch.note.trim() : existing.note;

      if (nextType === 'transfer' && nextToWalletId && nextToBookId && nextToBookId !== nextFromBookId) {
        const [fromBook, toBook] = await Promise.all([
          this.db.books.get(nextFromBookId),
          this.db.books.get(nextToBookId),
        ]);
        if (fromBook && toBook && fromBook.currency !== toBook.currency) {
          throw new Error(
            `Transfer antar buku kas harus bermata uang sama (${fromBook.currency} vs ${toBook.currency}).`,
          );
        }

        const transferGroupId = existing.transferGroupId ?? createId();
        const existingOut =
          groupRows.find((r) => r.bookId === nextFromBookId) ??
          (existing.bookId === nextFromBookId ? existing : null);
        const existingIn =
          groupRows.find((r) => r.id !== existingOut?.id && r.bookId === nextToBookId) ?? null;

        const outTx: Transaction = {
          ...(existingOut ?? existing),
          id: existingOut?.id ?? createId(),
          bookId: nextFromBookId,
          type: 'transfer',
          amount: nextAmount,
          walletId: nextWalletId,
          toWalletId: nextToWalletId,
          fromBookId: nextFromBookId,
          toBookId: nextToBookId,
          transferGroupId,
          adminFee: nextAdminFee,
          categoryId: null,
          date: nextDate,
          time: nextTime,
          note: nextNote,
          updatedAt: ts,
        };
        const inTx: Transaction = {
          ...(existingIn ?? existing),
          id: existingIn?.id ?? (outTx.id === existing.id ? createId() : existing.id),
          bookId: nextToBookId,
          type: 'transfer',
          amount: nextAmount,
          walletId: nextWalletId,
          toWalletId: nextToWalletId,
          fromBookId: nextFromBookId,
          toBookId: nextToBookId,
          transferGroupId,
          adminFee: 0,
          categoryId: null,
          date: nextDate,
          time: nextTime,
          note: nextNote,
          updatedAt: ts,
        };

        const staleIds = groupRows
          .map((r) => r.id)
          .filter((rid) => rid !== outTx.id && rid !== inTx.id);
        if (staleIds.length > 0) {
          await this.db.transactions.bulkDelete(staleIds);
        }
        await this.db.transactions.bulkPut([outTx, inTx]);

        markAffected(nextFromBookId, nextWalletId);
        markAffected(nextToBookId, nextToWalletId);
        for (const [bId, wIds] of affectedByBook.entries()) {
          await this.recalculateWalletInsideTx(Array.from(wIds), bId);
        }
        updatedTx = existing.bookId === nextToBookId ? inTx : outTx;
        return;
      }

      // Same-book transfer or regular income/expense: remove any cross-book peer rows
      const peerIds = groupRows.filter((r) => r.id !== existing.id).map((r) => r.id);
      if (peerIds.length > 0) {
        await this.db.transactions.bulkDelete(peerIds);
      }

      updatedTx = {
        ...existing,
        bookId: nextFromBookId,
        type: nextType,
        amount: nextAmount,
        walletId: nextWalletId,
        toWalletId: nextToWalletId,
        fromBookId: undefined,
        toBookId: undefined,
        transferGroupId: undefined,
        adminFee: nextAdminFee,
        categoryId:
          nextType === 'transfer'
            ? null
            : patch.categoryId !== undefined
              ? patch.categoryId
              : existing.categoryId,
        date: nextDate,
        time: nextTime,
        note: nextNote,
        updatedAt: ts,
      };

      await this.db.transactions.put(updatedTx);
      markAffected(updatedTx.bookId, updatedTx.walletId);
      markAffected(updatedTx.bookId, updatedTx.toWalletId);
      for (const [bId, wIds] of affectedByBook.entries()) {
        await this.recalculateWalletInsideTx(Array.from(wIds), bId);
      }
    });
    return updatedTx;
  }

  async softDeleteTransaction(id: string): Promise<Transaction> {
    let deleted!: Transaction;
    await this.db.transaction('rw', [this.db.transactions, this.db.wallets], async () => {
      const existing = await this.db.transactions.get(id);
      if (!existing) throw new Error('Transaksi tidak ditemukan.');
      const ts = nowIso();
      const targets = existing.transferGroupId
        ? await this.db.transactions
            .filter((t) => t.transferGroupId === existing.transferGroupId)
            .toArray()
        : [existing];

      const updatedRows = targets.map((row) => ({ ...row, deletedAt: ts, updatedAt: ts }));
      await this.db.transactions.bulkPut(updatedRows);

      const affectedByBook = new Map<string, Set<string>>();
      for (const row of updatedRows) {
        const set = affectedByBook.get(row.bookId) ?? new Set<string>();
        if (row.walletId) set.add(row.walletId);
        if (row.toWalletId) set.add(row.toWalletId);
        affectedByBook.set(row.bookId, set);
      }
      for (const [bId, wIds] of affectedByBook.entries()) {
        await this.recalculateWalletInsideTx(Array.from(wIds), bId);
      }
      deleted = updatedRows.find((r) => r.id === id) ?? updatedRows[0];
    });
    return deleted;
  }

  async restoreTransaction(id: string): Promise<Transaction> {
    let restored!: Transaction;
    await this.db.transaction('rw', [this.db.transactions, this.db.wallets], async () => {
      const existing = await this.db.transactions.get(id);
      if (!existing) throw new Error('Transaksi tidak ditemukan.');
      const ts = nowIso();
      const targets = existing.transferGroupId
        ? await this.db.transactions
            .filter((t) => t.transferGroupId === existing.transferGroupId)
            .toArray()
        : [existing];

      const updatedRows = targets.map((row) => ({ ...row, deletedAt: null, updatedAt: ts }));
      await this.db.transactions.bulkPut(updatedRows);

      const affectedByBook = new Map<string, Set<string>>();
      for (const row of updatedRows) {
        const set = affectedByBook.get(row.bookId) ?? new Set<string>();
        if (row.walletId) set.add(row.walletId);
        if (row.toWalletId) set.add(row.toWalletId);
        affectedByBook.set(row.bookId, set);
      }
      for (const [bId, wIds] of affectedByBook.entries()) {
        await this.recalculateWalletInsideTx(Array.from(wIds), bId);
      }
      restored = updatedRows.find((r) => r.id === id) ?? updatedRows[0];
    });
    return restored;
  }

  async reconcileBookWallets(bookId: string): Promise<Wallet[]> {
    await this.db.transaction('rw', [this.db.wallets, this.db.transactions], async () => {
      const wallets = await this.db.wallets.where('bookId').equals(bookId).toArray();
      await this.recalculateWalletInsideTx(
        wallets.map((w) => w.id),
        bookId,
      );
    });
    return this.listWallets(bookId, true);
  }

  async listBudgets(bookId: string, month?: string): Promise<Budget[]> {
    const all = await this.db.budgets.where('[bookId+month]').between(
      [bookId, month ?? ''],
      [bookId, month ?? '\uffff'],
    ).toArray();
    return month ? all.filter((b) => b.month === month) : all;
  }

  async upsertBudget(input: UpsertBudgetInput): Promise<Budget> {
    const limitAmount = assertPositiveInt(input.limitAmount, 'Batas anggaran');
    const existingList = await this.db.budgets
      .where('[bookId+month]')
      .equals([input.bookId, input.month])
      .toArray();
    const existing = existingList.find((b) => b.categoryId === input.categoryId);
    const ts = nowIso();

    if (existing) {
      const updated: Budget = { ...existing, limitAmount, updatedAt: ts };
      await this.db.budgets.put(updated);
      return updated;
    }

    const created: Budget = {
      id: createId(),
      bookId: input.bookId,
      month: input.month,
      categoryId: input.categoryId,
      limitAmount,
      createdAt: ts,
      updatedAt: ts,
    };
    await this.db.budgets.add(created);
    return created;
  }

  async deleteBudget(id: string): Promise<void> {
    await this.db.budgets.delete(id);
  }

  async listRecurringRules(bookId: string): Promise<RecurringRule[]> {
    return this.db.recurring_rules.where('bookId').equals(bookId).toArray();
  }

  async createRecurringRule(input: CreateRecurringRuleInput): Promise<RecurringRule> {
    const title = input.title.trim();
    if (!title) throw new Error('Nama transaksi rutin wajib diisi.');
    const amount = assertPositiveInt(input.amount, 'Nominal');
    const rule: RecurringRule = {
      id: createId(),
      bookId: input.bookId,
      title,
      type: input.type,
      amount,
      walletId: input.walletId,
      categoryId: input.categoryId,
      frequency: input.frequency,
      dayOfMonth: Math.max(1, Math.min(31, Math.trunc(input.dayOfMonth))),
      mode: input.mode,
      nextRunDate: input.nextRunDate,
      lastRunDate: null,
      isActive: true,
    };
    await this.db.recurring_rules.add(rule);
    return rule;
  }

  async updateRecurringRule(id: string, patch: Partial<RecurringRule>): Promise<RecurringRule> {
    const existing = await this.db.recurring_rules.get(id);
    if (!existing) throw new Error('Aturan transaksi rutin tidak ditemukan.');
    const updated: RecurringRule = { ...existing, ...patch, id: existing.id };
    await this.db.recurring_rules.put(updated);
    return updated;
  }

  async deleteRecurringRule(id: string): Promise<void> {
    await this.db.recurring_rules.delete(id);
  }

  async processDueRecurringRules(
    bookId: string,
    todayISO: string,
  ): Promise<{ autoCreated: Transaction[]; dueReminders: RecurringRule[] }> {
    const autoCreated: Transaction[] = [];
    const dueReminders: RecurringRule[] = [];

    await this.db.transaction(
      'rw',
      [this.db.recurring_rules, this.db.transactions, this.db.wallets],
      async () => {
        const rules = await this.db.recurring_rules.where('bookId').equals(bookId).toArray();
        const existingTx = await this.db.transactions.where('bookId').equals(bookId).toArray();
        const affectedWallets = new Set<string>();

        for (const rule of rules) {
          if (!rule.isActive) continue;
          if (rule.nextRunDate > todayISO) continue;

          if (rule.mode === 'reminder') {
            dueReminders.push(rule);
            continue;
          }

          let cursor = rule.nextRunDate;
          let lastRan = rule.lastRunDate;
          let guard = 0;

          while (cursor <= todayISO && guard < 24) {
            guard += 1;
            // Idempotency guard: skip if a transaction for this rule and due date already exists.
            const alreadyLogged = existingTx.some(
              (tx) =>
                tx.recurringRuleId === rule.id && tx.date === cursor && tx.deletedAt === null,
            );
            if (!alreadyLogged) {
              const ts = nowIso();
              const tx: Transaction = {
                id: createId(),
                bookId: rule.bookId,
                type: rule.type,
                amount: rule.amount,
                walletId: rule.walletId,
                toWalletId: null,
                adminFee: 0,
                categoryId: rule.categoryId,
                date: cursor,
                time: '08:00',
                note: rule.title,
                recurringRuleId: rule.id,
                debtId: null,
                goalId: null,
                deletedAt: null,
                createdAt: ts,
                updatedAt: ts,
              };
              await this.db.transactions.add(tx);
              existingTx.push(tx);
              autoCreated.push(tx);
              affectedWallets.add(rule.walletId);
            }
            lastRan = cursor;
            cursor = advanceRecurringDate(cursor, rule.frequency, rule.dayOfMonth);
          }

          await this.db.recurring_rules.update(rule.id, {
            lastRunDate: lastRan,
            nextRunDate: cursor,
          });
        }

        if (affectedWallets.size > 0) {
          await this.recalculateWalletInsideTx(Array.from(affectedWallets), bookId);
        }
      },
    );

    return { autoCreated, dueReminders };
  }

  async confirmRecurringReminder(
    ruleId: string,
    dateISO: string,
    timeHHMM: string,
  ): Promise<Transaction> {
    let createdTx!: Transaction;
    await this.db.transaction(
      'rw',
      [this.db.recurring_rules, this.db.transactions, this.db.wallets],
      async () => {
        const rule = await this.db.recurring_rules.get(ruleId);
        if (!rule) throw new Error('Pengingat rutin tidak ditemukan.');

        const ts = nowIso();
        createdTx = {
          id: createId(),
          bookId: rule.bookId,
          type: rule.type,
          amount: rule.amount,
          walletId: rule.walletId,
          toWalletId: null,
          adminFee: 0,
          categoryId: rule.categoryId,
          date: dateISO,
          time: timeHHMM,
          note: rule.title,
          recurringRuleId: rule.id,
          debtId: null,
          goalId: null,
          deletedAt: null,
          createdAt: ts,
          updatedAt: ts,
        };

        await this.db.transactions.add(createdTx);
        const nextDate = advanceRecurringDate(rule.nextRunDate, rule.frequency, rule.dayOfMonth);
        await this.db.recurring_rules.update(rule.id, {
          lastRunDate: dateISO,
          nextRunDate: nextDate,
        });
        await this.recalculateWalletInsideTx([rule.walletId], rule.bookId);
      },
    );
    return createdTx;
  }

  async listGoals(bookId: string): Promise<SavingsGoal[]> {
    return this.db.savings_goals.where('bookId').equals(bookId).toArray();
  }

  async createGoal(input: CreateGoalInput): Promise<SavingsGoal> {
    const name = input.name.trim();
    if (!name) throw new Error('Nama target tabungan wajib diisi.');
    const targetAmount = assertPositiveInt(input.targetAmount, 'Nominal target');
    const currentAmount = assertNonNegativeInt(input.currentAmount ?? 0, 'Saldo awal target');
    const ts = nowIso();
    const goal: SavingsGoal = {
      id: createId(),
      bookId: input.bookId,
      name,
      targetAmount,
      currentAmount,
      deadlineDate: input.deadlineDate ?? null,
      linkedWalletId: input.linkedWalletId ?? null,
      icon: input.icon,
      color: input.color,
      status: currentAmount >= targetAmount ? 'completed' : 'active',
      createdAt: ts,
      updatedAt: ts,
    };
    await this.db.savings_goals.add(goal);
    return goal;
  }

  async updateGoal(id: string, patch: Partial<SavingsGoal>): Promise<SavingsGoal> {
    const existing = await this.db.savings_goals.get(id);
    if (!existing) throw new Error('Target tabungan tidak ditemukan.');
    const updated: SavingsGoal = { ...existing, ...patch, id: existing.id, updatedAt: nowIso() };
    await this.db.savings_goals.put(updated);
    return updated;
  }

  async adjustGoalBalance(
    goalId: string,
    delta: number,
    syncWalletId: string | null = null,
    dateISO = todayIsoLocal(),
    timeHHMM = currentTimeLocal(),
  ): Promise<SavingsGoal> {
    const intDelta = Math.trunc(delta);
    if (!Number.isSafeInteger(intDelta) || intDelta === 0) {
      throw new Error('Nominal setoran atau penarikan tidak valid.');
    }

    let updatedGoal!: SavingsGoal;
    await this.db.transaction(
      'rw',
      [this.db.savings_goals, this.db.transactions, this.db.wallets],
      async () => {
        const goal = await this.db.savings_goals.get(goalId);
        if (!goal) throw new Error('Target tabungan tidak ditemukan.');
        const nextAmount = Math.max(0, goal.currentAmount + intDelta);
        const nextStatus =
          goal.status === 'archived'
            ? 'archived'
            : nextAmount >= goal.targetAmount
              ? 'completed'
              : 'active';

        updatedGoal = {
          ...goal,
          currentAmount: nextAmount,
          status: nextStatus,
          updatedAt: nowIso(),
        };
        await this.db.savings_goals.put(updatedGoal);

        if (syncWalletId) {
          const ts = nowIso();
          const tx: Transaction = {
            id: createId(),
            bookId: goal.bookId,
            type: intDelta > 0 ? 'expense' : 'income',
            amount: Math.abs(intDelta),
            walletId: syncWalletId,
            toWalletId: null,
            adminFee: 0,
            categoryId: null,
            date: dateISO,
            time: timeHHMM,
            note: intDelta > 0 ? `Setor tabungan: ${goal.name}` : `Tarik tabungan: ${goal.name}`,
            recurringRuleId: null,
            debtId: null,
            goalId: goal.id,
            deletedAt: null,
            createdAt: ts,
            updatedAt: ts,
          };
          await this.db.transactions.add(tx);
          await this.recalculateWalletInsideTx([syncWalletId], goal.bookId);
        }
      },
    );
    return updatedGoal;
  }

  async listDebts(bookId: string): Promise<Debt[]> {
    return this.db.debts.where('bookId').equals(bookId).toArray();
  }

  async listDebtPayments(debtId: string): Promise<DebtPayment[]> {
    return this.db.debt_payments.where('debtId').equals(debtId).toArray();
  }

  async createDebt(input: CreateDebtInput): Promise<Debt> {
    const personName = input.personName.trim();
    if (!personName) throw new Error('Nama pihak wajib diisi.');
    const principalAmount = assertPositiveInt(input.principalAmount, 'Nominal pokok');
    const ts = nowIso();
    const debt: Debt = {
      id: createId(),
      bookId: input.bookId,
      kind: input.kind,
      personName,
      principalAmount,
      paidAmount: 0,
      dueDate: input.dueDate ?? null,
      note: (input.note ?? '').trim(),
      status: 'open',
      createdAt: ts,
      updatedAt: ts,
    };
    await this.db.debts.add(debt);
    return debt;
  }

  async recordDebtPayment(
    input: RecordDebtPaymentInput,
  ): Promise<{ debt: Debt; payment: DebtPayment }> {
    const amount = assertPositiveInt(input.amount, 'Nominal cicilan');
    let updatedDebt!: Debt;
    let createdPayment!: DebtPayment;

    await this.db.transaction(
      'rw',
      [this.db.debts, this.db.debt_payments, this.db.transactions, this.db.wallets],
      async () => {
        const debt = await this.db.debts.get(input.debtId);
        if (!debt) throw new Error('Catatan utang/piutang tidak ditemukan.');
        const remaining = debt.principalAmount - debt.paidAmount;
        if (remaining <= 0) throw new Error('Catatan ini sudah berstatus lunas.');

        const applied = Math.min(amount, remaining);
        const ts = nowIso();
        let transactionId: string | null = null;

        if (input.syncWallet && input.walletId) {
          const tx: Transaction = {
            id: createId(),
            bookId: debt.bookId,
            type: debt.kind === 'payable' ? 'expense' : 'income',
            amount: applied,
            walletId: input.walletId,
            toWalletId: null,
            adminFee: 0,
            categoryId: input.categoryId ?? null,
            date: input.date,
            time: input.time,
            note:
              input.note?.trim() ||
              (debt.kind === 'payable'
                ? `Bayar utang ke ${debt.personName}`
                : `Terima piutang dari ${debt.personName}`),
            recurringRuleId: null,
            debtId: debt.id,
            goalId: null,
            deletedAt: null,
            createdAt: ts,
            updatedAt: ts,
          };
          await this.db.transactions.add(tx);
          transactionId = tx.id;
          await this.recalculateWalletInsideTx([input.walletId], debt.bookId);
        }

        createdPayment = {
          id: createId(),
          debtId: debt.id,
          amount: applied,
          walletId: input.syncWallet ? (input.walletId ?? null) : null,
          transactionId,
          note: (input.note ?? '').trim(),
          paidAt: ts,
        };
        await this.db.debt_payments.add(createdPayment);

        const nextPaid = debt.paidAmount + applied;
        updatedDebt = {
          ...debt,
          paidAmount: nextPaid,
          status: nextPaid >= debt.principalAmount ? 'paid' : 'open',
          updatedAt: ts,
        };
        await this.db.debts.put(updatedDebt);
      },
    );

    return { debt: updatedDebt, payment: createdPayment };
  }

  async exportBackup(): Promise<BackupPayloadV1> {
    const [
      books,
      wallets,
      categories,
      transactions,
      budgets,
      recurringRules,
      savingsGoals,
      debts,
      debtPayments,
      plansRec,
      dashboardRec,
    ] = await Promise.all([
      this.db.books.toArray(),
      this.db.wallets.toArray(),
      this.db.categories.toArray(),
      this.db.transactions.toArray(),
      this.db.budgets.toArray(),
      this.db.recurring_rules.toArray(),
      this.db.savings_goals.toArray(),
      this.db.debts.toArray(),
      this.db.debt_payments.toArray(),
      this.db.app_settings.get(SPENDING_PLANS_KEY),
      this.db.app_settings.get('homeDashboard'),
    ]);
    const spendingPlans = sanitizeSpendingPlans(plansRec?.value);
    const homeDashboard = sanitizeHomeDashboardConfig(dashboardRec?.value);

    const exportedAt = nowIso();
    await this.updateSettings({ lastBackupAt: exportedAt });

    return {
      schemaVersion: 1,
      app: 'taksa',
      exportedAt,
      counts: {
        books: books.length,
        wallets: wallets.length,
        categories: categories.length,
        transactions: transactions.length,
        budgets: budgets.length,
        recurringRules: recurringRules.length,
        savingsGoals: savingsGoals.length,
        debts: debts.length,
        debtPayments: debtPayments.length,
        spendingPlans: spendingPlans.length,
      },
      data: {
        books,
        wallets,
        categories,
        transactions,
        budgets,
        recurringRules,
        savingsGoals,
        debts,
        debtPayments,
        spendingPlans,
        homeDashboard,
      },
    };
  }

  async restoreBackup(payload: BackupPayloadV1): Promise<void> {
    const ts = nowIso();
    const reconciledWallets = payload.data.wallets.map((w) => ({
      ...w,
      currentBalance: computeWalletBalance(w, payload.data.transactions),
      updatedAt: ts,
    }));

    await this.db.transaction(
      'rw',
      [
        this.db.books,
        this.db.wallets,
        this.db.categories,
        this.db.transactions,
        this.db.budgets,
        this.db.recurring_rules,
        this.db.savings_goals,
        this.db.debts,
        this.db.debt_payments,
        this.db.app_settings,
      ],
      async () => {
        await Promise.all([
          this.db.books.clear(),
          this.db.wallets.clear(),
          this.db.categories.clear(),
          this.db.transactions.clear(),
          this.db.budgets.clear(),
          this.db.recurring_rules.clear(),
          this.db.savings_goals.clear(),
          this.db.debts.clear(),
          this.db.debt_payments.clear(),
        ]);

        if (payload.data.books.length > 0) await this.db.books.bulkAdd(payload.data.books);
        if (reconciledWallets.length > 0) await this.db.wallets.bulkAdd(reconciledWallets);
        if (payload.data.categories.length > 0) await this.db.categories.bulkAdd(payload.data.categories);
        if (payload.data.transactions.length > 0) await this.db.transactions.bulkAdd(payload.data.transactions);
        if (payload.data.budgets.length > 0) await this.db.budgets.bulkAdd(payload.data.budgets);
        if (payload.data.recurringRules.length > 0) {
          await this.db.recurring_rules.bulkAdd(payload.data.recurringRules);
        }
        if (payload.data.savingsGoals.length > 0) {
          await this.db.savings_goals.bulkAdd(payload.data.savingsGoals);
        }
        if (payload.data.debts.length > 0) await this.db.debts.bulkAdd(payload.data.debts);
        if (payload.data.debtPayments.length > 0) {
          await this.db.debt_payments.bulkAdd(payload.data.debtPayments);
        }
        await this.db.app_settings.put({
          key: SPENDING_PLANS_KEY,
          value: sanitizeSpendingPlans(payload.data.spendingPlans ?? []),
        });
        if (payload.data.homeDashboard !== undefined) {
          await this.db.app_settings.put({
            key: 'homeDashboard',
            value: sanitizeHomeDashboardConfig(payload.data.homeDashboard),
          });
        }

        const primaryBook = payload.data.books.find((b) => !b.isArchived) ?? payload.data.books[0];
        if (primaryBook) {
          await this.writeSettingsRecords({
            activeBookId: primaryBook.id,
            onboardingCompleted: true,
          });
        }
      },
    );
  }
}

export const financeRepository = new IndexedDbRepository();
