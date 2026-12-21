import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { buildTransactionsCsv, parseBackupJson } from '../../src/data/backupService';
import { TaksaDB } from '../../src/data/db';
import { IndexedDbRepository } from '../../src/data/indexedDbRepository';
import {
  applyPinFailure,
  getCooldownRemainingSeconds,
  hashPin,
  MAX_PIN_ATTEMPTS,
  verifyPin,
} from '../../src/data/pinCrypto';

const dbs: TaksaDB[] = [];
afterEach(async () => {
  while (dbs.length > 0) {
    const db = dbs.pop();
    if (db) {
      db.close();
      await db.delete();
    }
  }
});

describe('backupService JSON v1 validation, restore & CSV export', () => {
  it('exports, validates, and restores full database with reconciled balances', async () => {
    const db1 = new TaksaDB(`TaksaBackupSrc_${Date.now()}`);
    const db2 = new TaksaDB(`TaksaBackupDst_${Date.now()}`);
    dbs.push(db1, db2);
    const repo1 = new IndexedDbRepository(db1);
    const repo2 = new IndexedDbRepository(db2);

    const s1 = await repo1.ensureInitialized();
    await repo1.updateBook(s1.activeBookId, { cycleStartDay: 25 });
    const [w1] = await repo1.listWallets(s1.activeBookId);
    await repo1.createTransaction({
      bookId: s1.activeBookId,
      type: 'income',
      amount: 750_000,
      walletId: w1.id,
      date: '2026-12-09',
      time: '10:15',
      note: 'Proyek Desain',
    });

    const exported = await repo1.exportBackup();
    // Deliberately tamper currentBalance inside backup to verify restore recomputes it deterministically.
    const serialized = JSON.stringify({
      ...exported,
      data: {
        ...exported.data,
        wallets: exported.data.wallets.map((w) => ({ ...w, currentBalance: -999 })),
      },
    });

    const parsed = parseBackupJson(serialized);
    await repo2.restoreBackup(parsed);

    const restoredBooks = await repo2.listBooks();
    expect(restoredBooks.find((b) => b.id === s1.activeBookId)?.cycleStartDay).toBe(25);
    const restoredWallets = await repo2.listWallets(s1.activeBookId);
    expect(restoredWallets[0].currentBalance).toBe(750_000);
    expect(await repo2.listTransactions(s1.activeBookId)).toHaveLength(1);
  });

  it('rejects corrupt JSON and invalid schema cleanly without throwing cryptic errors', () => {
    expect(() => parseBackupJson('{not-valid-json')).toThrow(/JSON/i);
    expect(() => parseBackupJson(JSON.stringify({ schemaVersion: 99, app: 'other' }))).toThrow(
      /skema Taksa v1/i,
    );
  });

  it('exports UTF-8 BOM CSV and neutralizes spreadsheet formula cells', () => {
    const csv = buildTransactionsCsv(
      [
        {
          id: '1',
          bookId: 'b1',
          type: 'expense',
          amount: 25_000,
          walletId: 'w1',
          toWalletId: null,
          adminFee: 0,
          categoryId: 'c1',
          date: '2026-12-11',
          time: '08:30',
          note: '=SUM(A1:A2), kopi',
          recurringRuleId: null,
          debtId: null,
          goalId: null,
          deletedAt: null,
          createdAt: '',
          updatedAt: '',
        },
      ],
      [
        {
          id: 'w1',
          bookId: 'b1',
          name: 'Tunai',
          type: 'cash',
          initialBalance: 0,
          currentBalance: 0,
          color: '#8538FD',
          icon: 'Banknote',
          isArchived: false,
          createdAt: '',
          updatedAt: '',
        },
      ],
      [
        {
          id: 'c1',
          bookId: 'b1',
          name: 'Makan & Minum',
          type: 'expense',
          icon: 'Utensils',
          color: '#8538FD',
          isDefault: true,
          isArchived: false,
        },
      ],
    );
    expect(csv.startsWith('\uFEFFTanggal,Jam,Jenis')).toBe(true);
    expect(csv).toContain(`"'=SUM(A1:A2), kopi"`);
  });
});

describe('pinCrypto PBKDF2-SHA256 & 5-attempt 30s cooldown', () => {
  it('hashes with unique random salt and verifies exact 6-digit PIN', async () => {
    const a = await hashPin('482910');
    const b = await hashPin('482910');
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
    expect(await verifyPin('482910', a.hash, a.salt)).toBe(true);
    expect(await verifyPin('482911', a.hash, a.salt)).toBe(false);
    await expect(hashPin('123')).rejects.toThrow(/6 digit/i);
  });

  it('activates 30-second cooldown after 5 consecutive failures', () => {
    let state = { failedAttempts: 0, lockedUntilMs: null as number | null };
    const start = 1_700_000_000_000;
    for (let i = 0; i < MAX_PIN_ATTEMPTS - 1; i += 1) {
      state = applyPinFailure(state, start);
      expect(getCooldownRemainingSeconds(state, start)).toBe(0);
    }
    state = applyPinFailure(state, start);
    expect(getCooldownRemainingSeconds(state, start)).toBe(30);
    expect(getCooldownRemainingSeconds(state, start + 31_000)).toBe(0);
  });
});
