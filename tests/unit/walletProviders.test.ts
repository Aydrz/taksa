import { describe, expect, it } from 'vitest';
import { parseBackupJson } from '../../src/data/backupService';
import {
  detectWalletProviderFromName,
  resolveWalletProvider,
  WALLET_PROVIDERS,
} from '../../src/data/walletProviders';

describe('walletProviders catalog and auto-detection', () => {
  it('contains all 37 Indonesian banks, digital banks, e-wallets, investments, and cash', () => {
    const ids = new Set(WALLET_PROVIDERS.map((p) => p.id));
    for (const required of [
      'bni',
      'bri',
      'bca',
      'mandiri',
      'bsi',
      'danamon',
      'permata',
      'ocbc',
      'bjb',
      'bankkalsel',
      'superbank',
      'jago',
      'seabank',
      'krom',
      'gopay',
      'dana',
      'ovo',
      'shopeepay',
      'astrapay',
      'isaku',
      'flip',
      'bibit',
      'stockbit',
      'bareksa',
      'ajaib',
      'emas24k',
      'pegadaian',
      'pluang',
      'pintu',
      'indodax',
      'cash',
    ]) {
      expect(ids.has(required)).toBe(true);
    }
  });

  it('points every non-cash provider to local offline logo assets (no external CDN URLs)', () => {
    for (const prov of WALLET_PROVIDERS) {
      if (prov.id === 'cash') continue;
      expect(prov.logoSrc?.startsWith('/logos/providers/')).toBe(true);
      if (prov.badgeSrc) {
        expect(
          prov.badgeSrc.startsWith('/logos/badges/') || prov.badgeSrc.startsWith('/logos/providers/'),
        ).toBe(true);
      }
      if (prov.networkLogoSrc) {
        expect(prov.networkLogoSrc.startsWith('/logos/networks/')).toBe(true);
      }
    }
  });

  it('auto-detects banks, e-wallets, and investment/gold platforms from wallet names', () => {
    expect(detectWalletProviderFromName('BNI Taplus Gaji')?.id).toBe('bni');
    expect(detectWalletProviderFromName('BRI BritAma')?.id).toBe('bri');
    expect(detectWalletProviderFromName('BSI Tabungan Syariah')?.id).toBe('bsi');
    expect(detectWalletProviderFromName('Superbank Tabungan')?.id).toBe('superbank');
    expect(detectWalletProviderFromName('GoPay Harian')?.id).toBe('gopay');
    expect(detectWalletProviderFromName('Bibit SBN & RDPU')?.id).toBe('bibit');
    expect(detectWalletProviderFromName('Stockbit RDN Saham')?.id).toBe('stockbit');
    expect(detectWalletProviderFromName('Tabungan Emas Pegadaian')?.id).toBe('pegadaian');
    expect(detectWalletProviderFromName('Pluang Emas Digital')?.id).toBe('pluang');
    expect(detectWalletProviderFromName('Emas 24K Antam')?.id).toBe('emas24k');
    expect(detectWalletProviderFromName('Logam Mulia 99')?.id).toBe('emas24k');
    expect(detectWalletProviderFromName('Bank OCBC Nyala')?.id).toBe('ocbc');
    expect(detectWalletProviderFromName('Dompet Kas', 'cash')?.id).toBe('cash');
  });

  it('respects explicit provider choice and custom override', () => {
    expect(
      resolveWalletProvider({ name: 'Tabungan Utama', type: 'bank', provider: 'mandiri' })?.id,
    ).toBe('mandiri');
    expect(
      resolveWalletProvider({ name: 'BNI Khusus', type: 'bank', provider: 'custom' }),
    ).toBeNull();
  });

  it('validates investment wallet type and custom offline logo inside backup v1 schema', () => {
    const sample = {
      schemaVersion: 1,
      app: 'taksa',
      exportedAt: '2026-12-11T14:00:00.000Z',
      counts: {
        books: 1,
        wallets: 1,
        categories: 0,
        transactions: 0,
        budgets: 0,
        recurringRules: 0,
        savingsGoals: 0,
        debts: 0,
        debtPayments: 0,
      },
      data: {
        settings: {
          activeBookId: 'b1',
          theme: 'dark',
          privacyBlur: false,
          pinEnabled: false,
          pinHash: null,
          pinSalt: null,
          autoLockMinutes: 5,
          lastBackupAt: null,
          onboardingCompleted: true,
          schemaVersion: 1,
        },
        books: [
          {
            id: 'b1',
            name: 'Pribadi',
            currency: 'IDR',
            icon: 'Wallet',
            isArchived: false,
            sortOrder: 0,
            createdAt: '2026-12-11T14:00:00.000Z',
            updatedAt: '2026-12-11T14:00:00.000Z',
          },
        ],
        wallets: [
          {
            id: 'w1',
            bookId: 'b1',
            name: 'Pegadaian Emas',
            type: 'investment',
            initialBalance: 2500000,
            currentBalance: 2500000,
            color: '#F0B90B',
            icon: 'PiggyBank',
            provider: 'pegadaian',
            lastFour: '8812',
            goldGrams: 2.5,
            goldPurity: '24k',
            customLogoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
            isArchived: false,
            createdAt: '2026-12-11T14:00:00.000Z',
            updatedAt: '2026-12-11T14:00:00.000Z',
          },
        ],
        categories: [],
        transactions: [],
        budgets: [],
        recurringRules: [],
        savingsGoals: [],
        debts: [],
        debtPayments: [],
      },
    };
    const parsed = parseBackupJson(JSON.stringify(sample));
    expect(parsed.data.wallets[0].type).toBe('investment');
    expect(parsed.data.wallets[0].goldGrams).toBe(2.5);
    expect(parsed.data.wallets[0].goldPurity).toBe('24k');
    expect(parsed.data.wallets[0].customLogoDataUrl).toBe('data:image/png;base64,iVBORw0KGgo=');
  });
});
