import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { parseBackupJson } from '../../src/data/backupService';
import {
  buildDefaultHomeDashboardConfig,
  moveDashboardSection,
  toggleDashboardSection,
} from '../../src/data/dashboardLayout';
import { TaksaDB } from '../../src/data/db';
import { IndexedDbRepository } from '../../src/data/indexedDbRepository';

let seq = 0;
const dbs: TaksaDB[] = [];

function createTestRepo() {
  seq += 1;
  const db = new TaksaDB(`TaksaTestDB_${Date.now()}_${seq}`);
  dbs.push(db);
  return { db, repo: new IndexedDbRepository(db) };
}

afterEach(async () => {
  while (dbs.length > 0) {
    const db = dbs.pop();
    if (db) {
      db.close();
      await db.delete();
    }
  }
});

describe('IndexedDbRepository atomic transactions, book isolation, recurring & debts', () => {
  it('isolates wallets, transactions, budgets, and goals strictly per book', async () => {
    const { repo } = createTestRepo();
    const settings = await repo.ensureInitialized();
    const bookPersonal = settings.activeBookId;
    const bookBusiness = (await repo.createBook('Usaha', 'IDR', 'Briefcase', 1_000_000)).id;

    const personalWallets = await repo.listWallets(bookPersonal);
    const businessWallets = await repo.listWallets(bookBusiness);
    expect(personalWallets).toHaveLength(1);
    expect(businessWallets).toHaveLength(1);

    await repo.createTransaction({
      bookId: bookPersonal,
      type: 'income',
      amount: 250_000,
      walletId: personalWallets[0].id,
      date: '2026-12-10',
      time: '09:00',
      note: 'Uang saku',
    });

    await repo.createTransaction({
      bookId: bookBusiness,
      type: 'expense',
      amount: 150_000,
      walletId: businessWallets[0].id,
      date: '2026-12-10',
      time: '10:00',
      note: 'Bahan baku',
    });

    expect(await repo.listTransactions(bookPersonal)).toHaveLength(1);
    expect(await repo.listTransactions(bookBusiness)).toHaveLength(1);
    expect((await repo.listWallets(bookPersonal))[0].currentBalance).toBe(250_000);
    expect((await repo.listWallets(bookBusiness))[0].currentBalance).toBe(850_000);
  });

  it('supports atomic soft-delete and 5s Undo restore with exact balance rollback', async () => {
    const { repo } = createTestRepo();
    const settings = await repo.ensureInitialized();
    const [wallet] = await repo.listWallets(settings.activeBookId);

    const created = await repo.createTransaction({
      bookId: settings.activeBookId,
      type: 'expense',
      amount: 60_000,
      walletId: wallet.id,
      date: '2026-12-11',
      time: '12:00',
      note: 'Makan siang',
    });
    expect((await repo.listWallets(settings.activeBookId))[0].currentBalance).toBe(-60_000);

    await repo.softDeleteTransaction(created.id);
    expect((await repo.listWallets(settings.activeBookId))[0].currentBalance).toBe(0);
    expect(await repo.listTransactions(settings.activeBookId)).toHaveLength(0);

    await repo.restoreTransaction(created.id);
    expect((await repo.listWallets(settings.activeBookId))[0].currentBalance).toBe(-60_000);
    expect(await repo.listTransactions(settings.activeBookId)).toHaveLength(1);
  });

  it('runs auto recurring rules idempotently even when invoked repeatedly on the same day', async () => {
    const { repo } = createTestRepo();
    const settings = await repo.ensureInitialized();
    const [wallet] = await repo.listWallets(settings.activeBookId);
    const categories = await repo.listCategories(settings.activeBookId);
    const expenseCat = categories.find((c) => c.type === 'expense')!;

    await repo.createRecurringRule({
      bookId: settings.activeBookId,
      title: 'Langganan Internet',
      type: 'expense',
      amount: 350_000,
      walletId: wallet.id,
      categoryId: expenseCat.id,
      frequency: 'monthly',
      dayOfMonth: 10,
      mode: 'auto',
      nextRunDate: '2026-12-10',
    });

    const firstRun = await repo.processDueRecurringRules(settings.activeBookId, '2026-12-11');
    expect(firstRun.autoCreated).toHaveLength(1);

    const secondRun = await repo.processDueRecurringRules(settings.activeBookId, '2026-12-11');
    expect(secondRun.autoCreated).toHaveLength(0);
    expect(await repo.listTransactions(settings.activeBookId)).toHaveLength(1);
    expect((await repo.listWallets(settings.activeBookId))[0].currentBalance).toBe(-350_000);
  });

  it('records partial debt installments, syncs wallet, and auto-marks paid', async () => {
    const { repo } = createTestRepo();
    const settings = await repo.ensureInitialized();
    const [wallet] = await repo.listWallets(settings.activeBookId);

    await repo.createTransaction({
      bookId: settings.activeBookId,
      type: 'income',
      amount: 1_000_000,
      walletId: wallet.id,
      date: '2026-12-01',
      time: '08:00',
      note: 'Saldo awal',
    });

    const debt = await repo.createDebt({
      bookId: settings.activeBookId,
      kind: 'payable',
      personName: 'Pemasok Bahan',
      principalAmount: 400_000,
      dueDate: '2026-12-20',
      note: 'Faktur #01',
    });

    const p1 = await repo.recordDebtPayment({
      debtId: debt.id,
      amount: 150_000,
      walletId: wallet.id,
      syncWallet: true,
      date: '2026-12-05',
      time: '14:00',
    });
    expect(p1.debt.status).toBe('open');
    expect(p1.debt.paidAmount).toBe(150_000);

    const p2 = await repo.recordDebtPayment({
      debtId: debt.id,
      amount: 250_000,
      walletId: wallet.id,
      syncWallet: true,
      date: '2026-12-10',
      time: '16:00',
    });
    expect(p2.debt.status).toBe('paid');
    expect(p2.debt.paidAmount).toBe(400_000);
    expect((await repo.listWallets(settings.activeBookId))[0].currentBalance).toBe(600_000);
  });

  it('supports full CRUD for books and wallets with balance recalculation and last-item guards', async () => {
    const { repo } = createTestRepo();
    const settings = await repo.ensureInitialized();
    const book1Id = settings.activeBookId;

    // Cannot delete or leave 0 active books
    await expect(repo.deleteBook(book1Id)).rejects.toThrow('Minimal harus tersisa 1 buku kas aktif');

    const book2 = await repo.createBook('Usaha Sampingan', 'USD', 'Wallet', 250);
    const updatedBook2 = await repo.updateBook(book2.id, { name: 'Usaha Utama', currency: 'SGD' });
    expect(updatedBook2.name).toBe('Usaha Utama');
    expect(updatedBook2.currency).toBe('SGD');

    const [cashWallet] = await repo.listWallets(book1Id);
    const bankWallet = await repo.createWallet({
      bookId: book1Id,
      name: 'Bank BNI',
      type: 'bank',
      initialBalance: 1_000_000,
      color: '#F15A23',
      icon: 'Landmark',
      provider: 'bni',
    });

    await repo.createTransaction({
      bookId: book1Id,
      type: 'transfer',
      amount: 300_000,
      walletId: bankWallet.id,
      toWalletId: cashWallet.id,
      date: '2026-12-12',
      time: '09:00',
      note: 'Tarik tunai',
    });

    expect((await repo.listWallets(book1Id)).find((w) => w.id === bankWallet.id)?.currentBalance).toBe(700_000);
    expect((await repo.listWallets(book1Id)).find((w) => w.id === cashWallet.id)?.currentBalance).toBe(300_000);

    // Updating initialBalance recomputes currentBalance from existing transactions
    const updatedBank = await repo.updateWallet(bankWallet.id, { initialBalance: 2_000_000 });
    expect(updatedBank.currentBalance).toBe(1_700_000);

    // Deleting bankWallet cascades transfer and reconciles cashWallet back to 0
    await repo.deleteWallet(bankWallet.id);
    const remainingWallets = await repo.listWallets(book1Id);
    expect(remainingWallets).toHaveLength(1);
    expect(remainingWallets[0].currentBalance).toBe(0);

    // Cannot delete last remaining wallet
    await expect(repo.deleteWallet(cashWallet.id)).rejects.toThrow('Minimal harus tersisa 1 dompet aktif');

    // Delete second book cascades cleanly
    await repo.deleteBook(book2.id);
    expect(await repo.listBooks()).toHaveLength(1);
  });

  it('supports atomic cross-book transfers across Tabungan & Belanja with edit, undo, backup, and delete guards', async () => {
    const { repo } = createTestRepo();
    const settings = await repo.ensureInitialized();
    const belanjaBookId = settings.activeBookId;
    await repo.updateBook(belanjaBookId, { name: 'Belanja' });
    const [belanjaWallet] = await repo.listWallets(belanjaBookId);
    await repo.updateWallet(belanjaWallet.id, { name: 'Bank BNI', initialBalance: 2_000_000 });

    const tabunganBook = await repo.createBook('Tabungan', 'IDR', 'PiggyBank', 1_000_000);
    const [tabunganWallet] = await repo.listWallets(tabunganBook.id);
    await repo.updateWallet(tabunganWallet.id, { name: 'Tabungan BCA' });

    const usdBook = await repo.createBook('USD Travel', 'USD', 'Globe', 100);
    const [usdWallet] = await repo.listWallets(usdBook.id);

    // Rejects cross-currency transfer cleanly
    await expect(
      repo.createTransaction({
        bookId: belanjaBookId,
        type: 'transfer',
        amount: 500_000,
        walletId: belanjaWallet.id,
        toWalletId: usdWallet.id,
        toBookId: usdBook.id,
        date: '2026-12-23',
        time: '12:40',
        note: 'Beda mata uang',
      }),
    ).rejects.toThrow('mata uang sama');

    // Create cross-book transfer: Belanja (2jt) -> Tabungan (1jt), amount 500k, adminFee 2.5k
    const created = await repo.createTransaction({
      bookId: belanjaBookId,
      type: 'transfer',
      amount: 500_000,
      walletId: belanjaWallet.id,
      toWalletId: tabunganWallet.id,
      toBookId: tabunganBook.id,
      adminFee: 2_500,
      date: '2026-12-23',
      time: '12:45',
      note: 'Sisihkan tabungan',
    });

    expect(created.transferGroupId).toBeTruthy();
    expect(created.fromBookId).toBe(belanjaBookId);
    expect(created.toBookId).toBe(tabunganBook.id);

    const belanjaTxList = await repo.listTransactions(belanjaBookId);
    const tabunganTxList = await repo.listTransactions(tabunganBook.id);
    expect(belanjaTxList).toHaveLength(1);
    expect(tabunganTxList).toHaveLength(1);
    expect(belanjaTxList[0].adminFee).toBe(2_500);
    expect(tabunganTxList[0].adminFee).toBe(0);
    expect(tabunganTxList[0].transferGroupId).toBe(belanjaTxList[0].transferGroupId);
    expect(await repo.getTransferPeerFee(tabunganTxList[0].transferGroupId!)).toBe(2_500);

    expect((await repo.listWallets(belanjaBookId))[0].currentBalance).toBe(1_497_500);
    expect((await repo.listWallets(tabunganBook.id))[0].currentBalance).toBe(1_500_000);

    // Edit from incoming Tabungan leg: change amount to 600k (keep existing 2.5k fee)
    await repo.updateTransaction(tabunganTxList[0].id, {
      amount: 600_000,
      note: 'Sisihkan tabungan plus',
    });
    expect((await repo.listWallets(belanjaBookId))[0].currentBalance).toBe(1_397_500);
    expect((await repo.listWallets(tabunganBook.id))[0].currentBalance).toBe(1_600_000);
    expect((await repo.listTransactions(belanjaBookId))[0].note).toBe('Sisihkan tabungan plus');

    // Soft-delete from Tabungan rolls back BOTH books atomically; restore brings BOTH back
    await repo.softDeleteTransaction(tabunganTxList[0].id);
    expect((await repo.listWallets(belanjaBookId))[0].currentBalance).toBe(2_000_000);
    expect((await repo.listWallets(tabunganBook.id))[0].currentBalance).toBe(1_000_000);
    expect(await repo.listTransactions(belanjaBookId)).toHaveLength(0);
    expect(await repo.listTransactions(tabunganBook.id)).toHaveLength(0);

    await repo.restoreTransaction(tabunganTxList[0].id);
    expect((await repo.listWallets(belanjaBookId))[0].currentBalance).toBe(1_397_500);
    expect((await repo.listWallets(tabunganBook.id))[0].currentBalance).toBe(1_600_000);

    // Backup & Restore preserves cross-book transfer and exact balances across both books
    const backup = await repo.exportBackup();
    const parsed = parseBackupJson(JSON.stringify(backup));
    await repo.restoreBackup(parsed);
    expect((await repo.listWallets(belanjaBookId))[0].currentBalance).toBe(1_397_500);
    expect((await repo.listWallets(tabunganBook.id))[0].currentBalance).toBe(1_600_000);

    // Deleting Tabungan book cleans up linked cross-book row in Belanja & restores Belanja balance
    await repo.deleteBook(tabunganBook.id);
    expect(await repo.listTransactions(belanjaBookId)).toHaveLength(0);
    expect((await repo.listWallets(belanjaBookId))[0].currentBalance).toBe(2_000_000);
  });

  it('persists homeDashboard layout settings and preserves them across Backup/Restore v1', async () => {
    const { repo } = createTestRepo();
    await repo.ensureInitialized();

    let custom = buildDefaultHomeDashboardConfig();
    custom = toggleDashboardSection(custom, 'marketWatchlist', false);
    custom = toggleDashboardSection(custom, 'hero', false);
    custom = moveDashboardSection(custom, 'wallets', 'up');
    custom = {
      ...custom,
      heroShowQuickActions: false,
      quickChatShowVoice: false,
      walletsShowAddTile: false,
      recentLimit: 10,
    };

    const savedSettings = await repo.updateSettings({ homeDashboard: custom });
    expect(savedSettings.homeDashboard?.sections.find((s) => s.id === 'hero')?.visible).toBe(false);
    expect(savedSettings.homeDashboard?.sections.find((s) => s.id === 'marketWatchlist')?.visible).toBe(false);
    expect(savedSettings.homeDashboard?.recentLimit).toBe(10);

    const backup = await repo.exportBackup();
    expect(backup.data.homeDashboard?.recentLimit).toBe(10);
    const parsed = parseBackupJson(JSON.stringify(backup));

    // Reset to defaults then restore from backup
    await repo.updateSettings({ homeDashboard: buildDefaultHomeDashboardConfig() });
    expect((await repo.getSettings()).homeDashboard?.recentLimit).toBe(6);

    await repo.restoreBackup(parsed);
    const restored = await repo.getSettings();
    expect(restored.homeDashboard?.sections.find((s) => s.id === 'hero')?.visible).toBe(false);
    expect(restored.homeDashboard?.sections.find((s) => s.id === 'marketWatchlist')?.visible).toBe(false);
    expect(restored.homeDashboard?.heroShowQuickActions).toBe(false);
    expect(restored.homeDashboard?.quickChatShowVoice).toBe(false);
    expect(restored.homeDashboard?.walletsShowAddTile).toBe(false);
    expect(restored.homeDashboard?.recentLimit).toBe(10);
  });
});
