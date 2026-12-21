import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TaksaDB } from '../../src/data/db';
import {
  addQuickPreset,
  ensureBookQuickPresets,
  removeQuickPreset,
} from '../../src/data/quickPresets';
import { parseSmartEntryText } from '../../src/data/smartParser';
import * as nativeAndroid from '../../src/utils/nativeAndroid';
import * as nativeDeviceBridge from '../../src/utils/nativeDeviceBridge';
import {
  appendSpokenTranscriptChunk,
  normalizeSpokenIndonesianFinanceText,
  startVoiceLedgerSession,
} from '../../src/utils/voiceLedger';
import type { Category, Wallet } from '../../src/types/finance';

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

const WALLETS: Wallet[] = [
  {
    id: 'w-tunai',
    bookId: 'b1',
    name: 'Tunai',
    type: 'cash',
    provider: 'cash',
    initialBalance: 200_000,
    currentBalance: 200_000,
    color: '#3FC6A0',
    icon: 'Banknote',
    isArchived: false,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'w-gopay',
    bookId: 'b1',
    name: 'GoPay',
    type: 'ewallet',
    provider: 'gopay',
    initialBalance: 300_000,
    currentBalance: 300_000,
    color: '#00AED6',
    icon: 'Smartphone',
    isArchived: false,
    createdAt: '',
    updatedAt: '',
  },
];

const CATEGORIES: Category[] = [
  {
    id: 'c-food',
    bookId: 'b1',
    name: 'Makan & Minum',
    type: 'expense',
    icon: 'Utensils',
    color: '#8538FD',
    isDefault: true,
    isArchived: false,
  },
  {
    id: 'c-transport',
    bookId: 'b1',
    name: 'Transportasi',
    type: 'expense',
    icon: 'Car',
    color: '#66B2FD',
    isDefault: true,
    isArchived: false,
  },
  {
    id: 'c-salary',
    bookId: 'b1',
    name: 'Gaji',
    type: 'income',
    icon: 'Briefcase',
    color: '#3FC6A0',
    isDefault: true,
    isArchived: false,
  },
];

describe('voiceLedger Indonesian spoken transcript normalization', () => {
  it('converts spoken multi-item Indonesian numbers into smartParser-ready transactions', () => {
    const normalized = normalizeSpokenIndonesianFinanceText(
      'bensin tiga puluh ribu gopay terus es teh lima ribu tunai',
    );
    expect(normalized).toBe('bensin 30000 gopay, es teh 5000 tunai');

    const parsed = parseSmartEntryText(normalized, {
      bookId: 'b1',
      wallets: WALLETS,
      categories: CATEGORIES,
      defaultDate: '2026-12-21',
      defaultTime: '16:30',
    });
    expect(parsed).toHaveLength(2);
    expect(parsed[0].amount).toBe(30_000);
    expect(parsed[0].walletId).toBe('w-gopay');
    expect(parsed[0].categoryId).toBe('c-transport');
    expect(parsed[1].amount).toBe(5_000);
    expect(parsed[1].walletId).toBe('w-tunai');
    expect(parsed[1].categoryId).toBe('c-food');
  });

  it('normalizes spoken decimal millions cleanly without comma-split distortion', () => {
    expect(normalizeSpokenIndonesianFinanceText('gaji masuk 8 koma 5 juta')).toBe(
      'gaji masuk 8,5jt',
    );
    expect(normalizeSpokenIndonesianFinanceText('gaji masuk delapan koma lima juta')).toBe(
      'gaji masuk 8,5jt',
    );
    expect(normalizeSpokenIndonesianFinanceText('kopi 25 ribu rupiah gopay')).toBe(
      'kopi 25rb gopay',
    );

    const parsed = parseSmartEntryText(
      normalizeSpokenIndonesianFinanceText('gaji masuk delapan koma lima juta'),
      {
        bookId: 'b1',
        wallets: WALLETS,
        categories: CATEGORIES,
        defaultDate: '2026-12-21',
        defaultTime: '09:00',
      },
    );
    expect(parsed).toHaveLength(1);
    expect(parsed[0].type).toBe('income');
    expect(parsed[0].amount).toBe(8_500_000);
    expect(parsed[0].note).toBe('Gaji');
  });

  it('joins consecutive spoken chunks smartly across silence pauses', () => {
    expect(appendSpokenTranscriptChunk('beli kopi', '25 ribu gopay')).toBe(
      'beli kopi 25 ribu gopay',
    );
    expect(appendSpokenTranscriptChunk('kopi 25 ribu gopay', 'bensin 30 ribu tunai')).toBe(
      'kopi 25 ribu gopay, bensin 30 ribu tunai',
    );
    expect(appendSpokenTranscriptChunk('gaji 8,5 juta', 'bank bni')).toBe(
      'gaji 8,5 juta bank bni',
    );
  });
});

describe('quickPresets IndexedDB seeding & CRUD', () => {
  it('seeds default Indonesian presets per book and supports add/remove', async () => {
    const db = new TaksaDB(`TaksaPresetTest_${Date.now()}`);
    dbs.push(db);

    const seeded = await ensureBookQuickPresets('b1', WALLETS, CATEGORIES, db);
    expect(seeded).toHaveLength(4);
    expect(seeded.map((p) => p.label)).toEqual(['Parkir', 'Kopi', 'Galon', 'Pertamax']);
    expect(seeded[0].categoryId).toBe('c-transport');

    const afterAdd = await addQuickPreset(
      {
        bookId: 'b1',
        label: 'Cuci Motor',
        type: 'expense',
        amount: 25_000,
        walletId: 'w-tunai',
        categoryId: 'c-transport',
        note: 'Cuci motor',
      },
      db,
    );
    expect(afterAdd).toHaveLength(5);
    expect(afterAdd[0].label).toBe('Cuci Motor');

    const afterRemove = await removeQuickPreset(afterAdd[0].id, db);
    expect(afterRemove).toHaveLength(4);
  });
});

describe('native Android voice priority & widget snapshot formatting', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses native Android speech bridge BEFORE Web Speech API on Android', async () => {
    vi.spyOn(nativeAndroid, 'isNativeAndroid').mockReturnValue(true);
    const nativeSpeechSpy = vi
      .spyOn(nativeDeviceBridge, 'startNativeAndroidSpeech')
      .mockResolvedValue({ status: 'ok', transcript: 'kopi 25 ribu gopay' });
    vi.spyOn(nativeDeviceBridge, 'registerNativeSpeechInterimListener').mockReturnValue(() => {});

    const webSpeechStart = vi.fn();
    const g = globalThis as unknown as {
      window?: { webkitSpeechRecognition?: unknown };
    };
    const prevWindow = g.window;
    g.window = {
      webkitSpeechRecognition: class {
        start = webSpeechStart;
        stop = vi.fn();
        abort = vi.fn();
      },
    };

    try {
      const finals: string[] = [];
      const errors: string[] = [];
      await new Promise<void>((resolve) => {
        startVoiceLedgerSession({
          onFinal: (normalized) => finals.push(normalized),
          onError: (msg) => errors.push(msg),
          onEnd: () => resolve(),
        });
      });

      expect(nativeSpeechSpy).toHaveBeenCalledTimes(1);
      expect(webSpeechStart).not.toHaveBeenCalled();
      expect(errors).toEqual([]);
      expect(finals).toEqual(['kopi 25rb gopay']);
    } finally {
      g.window = prevWindow;
    }
  });

  it('surfaces permission-denied message and stays silent when user cancels native speech', async () => {
    vi.spyOn(nativeAndroid, 'isNativeAndroid').mockReturnValue(true);
    vi.spyOn(nativeDeviceBridge, 'registerNativeSpeechInterimListener').mockReturnValue(() => {});

    const deniedSpy = vi
      .spyOn(nativeDeviceBridge, 'startNativeAndroidSpeech')
      .mockResolvedValueOnce({
        status: 'permission-denied',
        transcript: '',
        permanentlyDenied: false,
        message: 'Izin mikrofon belum diberikan.',
      })
      .mockResolvedValueOnce({
        status: 'cancelled',
        transcript: '',
      });

    const deniedErrors: string[] = [];
    await new Promise<void>((resolve) => {
      startVoiceLedgerSession({
        onFinal: () => {},
        onError: (msg) => deniedErrors.push(msg),
        onEnd: () => resolve(),
      });
    });
    expect(deniedErrors).toEqual(['Izin mikrofon belum diberikan.']);

    const cancelErrors: string[] = [];
    await new Promise<void>((resolve) => {
      startVoiceLedgerSession({
        onFinal: () => {},
        onError: (msg) => cancelErrors.push(msg),
        onEnd: () => resolve(),
      });
    });
    expect(cancelErrors).toEqual([]);
    expect(deniedSpy).toHaveBeenCalledTimes(2);
  });

  it('commits accumulated native transcript on manual stop() and stays silent on abort()', async () => {
    vi.spyOn(nativeAndroid, 'isNativeAndroid').mockReturnValue(true);

    let emitInterim: ((partial: string) => void) | null = null;
    vi.spyOn(nativeDeviceBridge, 'registerNativeSpeechInterimListener').mockImplementation((cb) => {
      emitInterim = cb;
      return () => {
        emitInterim = null;
      };
    });

    let resolveNativeSpeech!: (res: nativeDeviceBridge.NativeSpeechResult) => void;
    vi.spyOn(nativeDeviceBridge, 'startNativeAndroidSpeech').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveNativeSpeech = resolve;
        }),
    );

    const stopSpy = vi
      .spyOn(nativeDeviceBridge, 'stopNativeAndroidSpeech')
      .mockImplementation(async () => {
        resolveNativeSpeech({
          status: 'ok',
          transcript: 'uang keluar beli kopi 25 ribu gopay, bensin 30 ribu tunai',
        });
      });
    const cancelSpy = vi
      .spyOn(nativeDeviceBridge, 'cancelNativeAndroidSpeech')
      .mockResolvedValue(undefined);

    const interims: string[] = [];
    const finals: string[] = [];
    const ended = new Promise<void>((resolve) => {
      const handle = startVoiceLedgerSession({
        onInterim: (t) => interims.push(t),
        onFinal: (normalized) => finals.push(normalized),
        onError: () => {},
        onEnd: () => resolve(),
      });

      emitInterim?.('uang keluar beli kopi 25 ribu');
      expect(finals).toEqual([]);
      handle.stop();
    });

    await ended;
    expect(stopSpy).toHaveBeenCalledTimes(1);
    expect(cancelSpy).not.toHaveBeenCalled();
    expect(interims).toEqual(['uang keluar beli kopi 25rb']);
    expect(finals).toEqual(['uang keluar beli kopi 25rb gopay, bensin 30rb tunai']);

    // Now verify abort() cancels silently without firing onFinal or onError.
    let resolveAborted!: (res: nativeDeviceBridge.NativeSpeechResult) => void;
    vi.spyOn(nativeDeviceBridge, 'startNativeAndroidSpeech').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAborted = resolve;
        }),
    );
    const abortFinals: string[] = [];
    const abortErrors: string[] = [];
    const abortHandle = startVoiceLedgerSession({
      onFinal: (t) => abortFinals.push(t),
      onError: (m) => abortErrors.push(m),
    });
    abortHandle.abort();
    resolveAborted({ status: 'ok', transcript: 'should be ignored' });
    await Promise.resolve();
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(abortFinals).toEqual([]);
    expect(abortErrors).toEqual([]);
  });

  it('keeps Web Speech API recording continuously across pauses until manual stop()', async () => {
    vi.useFakeTimers();
    vi.spyOn(nativeAndroid, 'isNativeAndroid').mockReturnValue(false);

    let lastInstance: MockWebSpeech | null = null;
    class MockWebSpeech {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      startCount = 0;
      onresult: ((ev: { resultIndex: number; results: { length: number; [k: number]: { isFinal: boolean; length: number; 0: { transcript: string } } } }) => void) | null = null;
      onerror: ((ev: { error: string }) => void) | null = null;
      onend: (() => void) | null = null;

      constructor() {
        lastInstance = this;
      }

      start() {
        this.startCount += 1;
      }

      stop() {
        this.onend?.();
      }

      abort() {}
    }

    const g = globalThis as unknown as {
      window?: { SpeechRecognition?: unknown };
    };
    const prevWindow = g.window;
    g.window = { SpeechRecognition: MockWebSpeech };

    try {
      const interims: string[] = [];
      const finals: string[] = [];
      let endedCount = 0;

      const handle = startVoiceLedgerSession({
        onInterim: (t) => interims.push(t),
        onFinal: (normalized) => finals.push(normalized),
        onError: () => {},
        onEnd: () => {
          endedCount += 1;
        },
      });

      expect(lastInstance).not.toBeNull();
      expect(lastInstance!.continuous).toBe(true);
      expect(lastInstance!.startCount).toBe(1);

      // Utterance 1 arrives with isFinal=true, yet session must NOT auto-stop!
      lastInstance!.onresult?.({
        resultIndex: 0,
        results: { length: 1, 0: { isFinal: true, length: 1, 0: { transcript: 'kopi 25 ribu gopay' } } },
      });
      expect(finals).toEqual([]);
      expect(endedCount).toBe(0);

      // Browser fires onend after a silence pause -> must transparently restart!
      lastInstance!.onend?.();
      vi.advanceTimersByTime(150);
      expect(lastInstance!.startCount).toBe(2);
      expect(finals).toEqual([]);

      // Utterance 2 arrives in second cycle
      lastInstance!.onresult?.({
        resultIndex: 0,
        results: { length: 1, 0: { isFinal: true, length: 1, 0: { transcript: 'bensin 30 ribu tunai' } } },
      });
      expect(interims[interims.length - 1]).toBe('kopi 25rb gopay, bensin 30rb tunai');
      expect(finals).toEqual([]);

      // User finally taps manual Stop -> commits combined transcript!
      handle.stop();
      expect(finals).toEqual(['kopi 25rb gopay, bensin 30rb tunai']);
      expect(endedCount).toBe(1);
    } finally {
      g.window = prevWindow;
      vi.useRealTimers();
    }
  });

  it('builds consistent Android Home Screen Widget snapshots with optional daily safe spend', () => {
    const snap = nativeDeviceBridge.buildWidgetSnapshot({
      bookName: 'Pribadi',
      cycleLabel: 'Des 2026',
      currency: 'IDR',
      totalBalance: 4_250_000,
      monthlyIncome: 8_500_000,
      monthlyExpense: 1_250_000,
      dailySafeRemaining: 85_000,
      privacyMasked: false,
    });
    expect(snap.bookName).toBe('Buku Pribadi');
    expect(snap.cycleLabel).toBe('Des 2026');
    expect(snap.balanceText).toContain('4.250.000');
    expect(snap.maskedBalanceText).toContain('•');
    expect(snap.dailySafeText).toContain('Aman');
    expect(snap.privacyMasked).toBe(false);

    const noBudgetSnap = nativeDeviceBridge.buildWidgetSnapshot({
      bookName: 'Buku Usaha',
      cycleLabel: 'Des 2026',
      currency: 'IDR',
      totalBalance: 900_000,
      monthlyIncome: 0,
      monthlyExpense: 100_000,
      dailySafeRemaining: null,
      privacyMasked: true,
    });
    expect(noBudgetSnap.bookName).toBe('Buku Usaha');
    expect(noBudgetSnap.dailySafeText).toBe('');
    expect(noBudgetSnap.privacyMasked).toBe(true);
  });
});
