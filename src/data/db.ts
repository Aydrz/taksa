import Dexie, { type EntityTable } from 'dexie';
import type {
  Book,
  Budget,
  Category,
  Debt,
  DebtPayment,
  RecurringRule,
  SavingsGoal,
  SettingRecord,
  Transaction,
  Wallet,
} from '../types/finance';

export class TaksaDB extends Dexie {
  books!: EntityTable<Book, 'id'>;
  wallets!: EntityTable<Wallet, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  budgets!: EntityTable<Budget, 'id'>;
  recurring_rules!: EntityTable<RecurringRule, 'id'>;
  savings_goals!: EntityTable<SavingsGoal, 'id'>;
  debts!: EntityTable<Debt, 'id'>;
  debt_payments!: EntityTable<DebtPayment, 'id'>;
  app_settings!: EntityTable<SettingRecord, 'key'>;

  constructor(name = 'TaksaDB') {
    super(name);
    this.version(1).stores({
      books: 'id, isArchived, sortOrder',
      wallets: 'id, bookId, [bookId+isArchived]',
      categories: 'id, bookId, [bookId+type]',
      transactions: 'id, bookId, [bookId+date], [walletId+date], categoryId, deletedAt',
      budgets: 'id, [bookId+month], [bookId+month+categoryId]',
      recurring_rules: 'id, bookId, nextRunDate, isActive',
      savings_goals: 'id, bookId, status',
      debts: 'id, bookId, [bookId+status]',
      debt_payments: 'id, debtId, paidAt',
      app_settings: 'key',
    });
  }
}

export const defaultDb = new TaksaDB();
