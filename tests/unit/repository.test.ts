import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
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
});
