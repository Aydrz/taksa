import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  ArrowsDownUp,
  Calculator,
  Camera,
  CaretDoubleRight,
  CaretDown,
  ChatText,
  ListChecks,
  Microphone,
  StopCircle,
  Trash,
  X,
} from '@phosphor-icons/react';
import { currentTimeLocal, DEFAULT_CATEGORY_TEMPLATES, todayIsoLocal } from '../../data/defaultSeeds';
import { financeRepository } from '../../data/indexedDbRepository';
import {
  cleanTransactionName,
  evaluateQuickMath,
  inferCategoryId,
  inferDefiniteTypeFromKeywords,
  parseSmartEntryText,
  type ParsedSmartTransaction,
} from '../../data/smartParser';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { useTaksa } from '../../hooks/useTaksaStore';
import type { Category, TransactionType } from '../../types/finance';
import { formatMoney, formatNumberInput, parseNumberInput } from '../../utils/format';
import { startVoiceLedgerSession, type VoiceSessionHandle } from '../../utils/voiceLedger';
import { ActionButton } from '../ui/ActionButton';
import { BottomSheet } from '../ui/BottomSheet';
import { CategoryIcon } from '../ui/CategoryIcon';
import { QuickNumpad } from '../ui/QuickNumpad';
import { TaksaSelect } from '../ui/TaksaSelect';
import { WalletAvatar } from '../wallet/WalletAvatar';

const QUICK_AMOUNTS = [10_000, 20_000, 50_000, 100_000];
const CHAT_EXAMPLES = [
  'bensin 30rb, es teh 5rb',
  'nasi warteg 18rb',
  'gaji 8,5jt',
];

const DEFAULT_CATEGORY_ORDER = new Map<string, number>(
  DEFAULT_CATEGORY_TEMPLATES.map((tpl, idx) => [`${tpl.type}:${tpl.name}`, idx]),
);

function sortCategoriesByTemplateOrder(list: Category[]): Category[] {
  return [...list].sort((a, b) => {
    const orderA = DEFAULT_CATEGORY_ORDER.get(`${a.type}:${a.name}`) ?? 999;
    const orderB = DEFAULT_CATEGORY_ORDER.get(`${b.type}:${b.name}`) ?? 999;
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name, 'id');
  });
}

export function QuickAddSheet() {
  const {
    quickAddOpen,
    quickAddMode,
    quickAddInitialTab,
    quickAddAutoVoice,
    editingTransaction,
    consumeQuickAddAutoVoice,
    closeQuickAdd,
    books,
    wallets,
    allBooksWallets,
    categories,
    transactions,
    activeBook,
    saveTransaction,
    saveMultipleTransactions,
    stageFromNotificationText,
    setPendingReviewOpen,
    setReceiptScanOpen,
    deleteTransactionWithUndo,
  } = useTaksa();

  const [entryTab, setEntryTab] = useState<'form' | 'chat'>('form');
  const [type, setType] = useState<TransactionType>('expense');
  const [amountText, setAmountText] = useState('');
  const [mathExpr, setMathExpr] = useState('');
  const [showNumpad, setShowNumpad] = useState(false);
  const [walletId, setWalletId] = useState('');
  const [fromBookId, setFromBookId] = useState('');
  const [toBookId, setToBookId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [adminFeeText, setAdminFeeText] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(todayIsoLocal());
  const [time, setTime] = useState(currentTimeLocal());
  const [note, setNote] = useState('');
  const [chatText, setChatText] = useState('');
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceStopping, setVoiceStopping] = useState(false);
  const [autoMatchedCategory, setAutoMatchedCategory] = useState(false);
  const voiceRef = useRef<VoiceSessionHandle | null>(null);
  const categoryManualRef = useRef(false);
  const typeManualRef = useRef(false);
  const [draftItems, setDraftItems] = useState<ParsedSmartTransaction[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [openPicker, setOpenPicker] = useState<'from' | 'to' | null>(null);
  const [swapSpin, setSwapSpin] = useState(false);
  const saveAction = useAsyncAction();
  const deleteAction = useAsyncAction();
  const isBusy = saveAction.busy || deleteAction.busy;

  const latestWalletsRef = useRef(wallets);
  const latestAllBooksWalletsRef = useRef(allBooksWallets);
  const latestBooksRef = useRef(books);
  const latestActiveBookRef = useRef(activeBook);
  const latestCategoriesRef = useRef(categories);
  const latestTransactionsRef = useRef(transactions);
  latestWalletsRef.current = wallets;
  latestAllBooksWalletsRef.current = allBooksWallets;
  latestBooksRef.current = books;
  latestActiveBookRef.current = activeBook;
  latestCategoriesRef.current = categories;
  latestTransactionsRef.current = transactions;

  const activeCategories = useMemo(
    () =>
      sortCategoriesByTemplateOrder(
        categories.filter((c) => !c.isArchived && c.type === (type === 'income' ? 'income' : 'expense')),
      ),
    [categories, type],
  );

  useEffect(() => {
    if (!quickAddOpen && voiceRef.current) {
      voiceRef.current.abort();
      voiceRef.current = null;
      setVoiceListening(false);
      setVoiceStopping(false);
    }
  }, [quickAddOpen]);

  useEffect(() => {
    return () => {
      voiceRef.current?.abort();
      voiceRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!quickAddOpen) return;
    const currentWallets = latestWalletsRef.current;
    const allActiveAcrossBooks = latestAllBooksWalletsRef.current.filter((w) => !w.isArchived);
    const currentBooks = latestBooksRef.current.filter((b) => !b.isArchived);
    const currBook = latestActiveBookRef.current;
    const currBookId = currBook?.id ?? '';
    const currentCategories = latestCategoriesRef.current;
    setFormError(null);
    setOpenPicker(null);
    setShowNumpad(false);
    voiceRef.current?.abort();
    voiceRef.current = null;
    setVoiceListening(false);
    setVoiceStopping(false);
    categoryManualRef.current = Boolean(editingTransaction);
    typeManualRef.current = Boolean(editingTransaction);
    setAutoMatchedCategory(false);
    setChatText('');
    setDraftItems([]);
    if (editingTransaction) {
      setEntryTab('form');
      setType(editingTransaction.type);
      const formatted = formatNumberInput(String(editingTransaction.amount));
      setAmountText(formatted);
      setMathExpr(formatted);
      const srcWalletObj = latestAllBooksWalletsRef.current.find(
        (w) => w.id === editingTransaction.walletId,
      );
      const dstWalletObj = editingTransaction.toWalletId
        ? latestAllBooksWalletsRef.current.find((w) => w.id === editingTransaction.toWalletId)
        : undefined;
      const origFromBookId = editingTransaction.fromBookId ?? srcWalletObj?.bookId ?? currBookId;
      const origToBookId =
        editingTransaction.toBookId ?? dstWalletObj?.bookId ?? origFromBookId;
      setFromBookId(origFromBookId);
      setToBookId(origToBookId);
      setWalletId(editingTransaction.walletId);
      setToWalletId(editingTransaction.toWalletId ?? currentWallets[1]?.id ?? '');
      setAdminFeeText(
        editingTransaction.adminFee > 0 ? formatNumberInput(String(editingTransaction.adminFee)) : '',
      );
      if (
        editingTransaction.type === 'transfer' &&
        editingTransaction.transferGroupId &&
        editingTransaction.adminFee === 0
      ) {
        let active = true;
        void financeRepository
          .getTransferPeerFee(editingTransaction.transferGroupId)
          .then((fee) => {
            if (active && fee > 0) {
              setAdminFeeText(formatNumberInput(String(fee)));
            }
          });
        setCategoryId(editingTransaction.categoryId ?? '');
        setDate(editingTransaction.date);
        setTime(editingTransaction.time);
        setNote(editingTransaction.note);
        return () => {
          active = false;
        };
      }
      setCategoryId(editingTransaction.categoryId ?? '');
      setDate(editingTransaction.date);
      setTime(editingTransaction.time);
      setNote(editingTransaction.note);
    } else {
      const nextType = quickAddMode;
      setEntryTab(quickAddInitialTab);
      setType(nextType);
      setAmountText('');
      setMathExpr('');
      setFromBookId(currBookId);
      setWalletId(currentWallets[0]?.id ?? '');

      if (currentWallets.length >= 2) {
        setToBookId(currBookId);
        setToWalletId(currentWallets[1].id);
      } else {
        const sameCurrOtherBook = currentBooks.find(
          (b) =>
            b.id !== currBookId &&
            b.currency === (currBook?.currency ?? 'IDR') &&
            allActiveAcrossBooks.some((w) => w.bookId === b.id),
        );
        if (sameCurrOtherBook) {
          const otherW = allActiveAcrossBooks.find((w) => w.bookId === sameCurrOtherBook.id);
          setToBookId(sameCurrOtherBook.id);
          setToWalletId(otherW?.id ?? '');
        } else {
          setToBookId(currBookId);
          setToWalletId(currentWallets[0]?.id ?? '');
        }
      }

      setAdminFeeText('');
      const sortedFirstCats = sortCategoriesByTemplateOrder(
        currentCategories.filter((c) => !c.isArchived && c.type === (nextType === 'income' ? 'income' : 'expense')),
      );
      setCategoryId(sortedFirstCats[0]?.id ?? '');
      setDate(todayIsoLocal());
      setTime(currentTimeLocal());
      setNote('');
    }
  }, [quickAddOpen, quickAddMode, quickAddInitialTab, editingTransaction]);

  useEffect(() => {
    if (type === 'transfer') return;
    if (!activeCategories.some((c) => c.id === categoryId)) {
      setCategoryId(activeCategories[0]?.id ?? '');
    }
  }, [activeCategories, categoryId, type]);

  const handleQuickIncrement = (delta: number) => {
    const current = parseNumberInput(amountText);
    const nextFormatted = formatNumberInput(String(current + delta));
    setAmountText(nextFormatted);
    setMathExpr(nextFormatted);
    setFormError(null);
  };

  const runChatParse = (raw: string) => {
    setFormError(null);
    const parsed = parseSmartEntryText(raw, {
      bookId: activeBook?.id ?? '',
      wallets: latestWalletsRef.current,
      categories: latestCategoriesRef.current,
      transactions: latestTransactionsRef.current,
      defaultDate: date,
      defaultTime: time,
      source: 'chat',
    });
    setDraftItems(parsed);
    if (raw.trim() && parsed.length === 0) {
      setFormError('Cantumkan nominal, misal "kopi 18rb" atau "gaji masuk 8,5jt".');
    }
  };

  const startVoiceCapture = () => {
    setFormError(null);
    setVoiceListening(true);
    setVoiceStopping(false);
    voiceRef.current = startVoiceLedgerSession({
      onInterim: (text) => {
        setChatText(text);
        if (text.trim().length >= 3) {
          const preview = parseSmartEntryText(text, {
            bookId: activeBook?.id ?? '',
            wallets: latestWalletsRef.current,
            categories: latestCategoriesRef.current,
            transactions: latestTransactionsRef.current,
            defaultDate: date,
            defaultTime: time,
            source: 'chat',
          });
          setDraftItems(preview);
        }
      },
      onFinal: (normalized) => {
        setChatText(normalized);
        runChatParse(normalized);
        setVoiceListening(false);
        setVoiceStopping(false);
        voiceRef.current = null;
      },
      onError: (msg) => {
        setFormError(msg);
        setVoiceListening(false);
        setVoiceStopping(false);
        voiceRef.current = null;
      },
      onEnd: () => {
        setVoiceListening(false);
        setVoiceStopping(false);
        voiceRef.current = null;
      },
    });
  };

  const abortVoiceCapture = () => {
    if (!voiceRef.current) return;
    voiceRef.current.abort();
    voiceRef.current = null;
    setVoiceListening(false);
    setVoiceStopping(false);
  };

  const handleFormNoteChange = (nextNote: string) => {
    setNote(nextNote);
    if (editingTransaction || type === 'transfer') return;
    const definiteType = !typeManualRef.current ? inferDefiniteTypeFromKeywords(nextNote) : null;
    const effectiveType: TransactionType = definiteType ?? type;
    if (definiteType && definiteType !== type) {
      setType(definiteType);
      categoryManualRef.current = false;
    }
    if (categoryManualRef.current) return;
    const cleaned = cleanTransactionName(nextNote, '');
    if (cleaned.length < 2) {
      setAutoMatchedCategory(false);
      return;
    }
    const inferred = inferCategoryId(
      cleaned,
      effectiveType,
      latestCategoriesRef.current,
      latestTransactionsRef.current,
    );
    if (inferred) {
      setCategoryId(inferred);
      setAutoMatchedCategory(true);
    }
  };

  useEffect(() => {
    if (!quickAddOpen || !quickAddAutoVoice || editingTransaction) return;
    consumeQuickAddAutoVoice();
    setEntryTab('chat');
    const timer = window.setTimeout(() => {
      startVoiceCapture();
    }, 180);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickAddOpen, quickAddAutoVoice, editingTransaction, consumeQuickAddAutoVoice]);

  const handleChatKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      runChatParse(chatText);
    }
  };

  const handleSaveDrafts = async () => {
    if (isBusy) return;
    abortVoiceCapture();
    setFormError(null);
    const itemsToSave =
      draftItems.length > 0
        ? draftItems
        : parseSmartEntryText(chatText, {
            bookId: activeBook?.id ?? '',
            wallets: latestWalletsRef.current,
            categories: latestCategoriesRef.current,
            transactions: latestTransactionsRef.current,
            defaultDate: date,
            defaultTime: time,
            source: 'chat',
          });

    if (itemsToSave.length === 0) {
      setFormError('Tulis minimal satu transaksi beserta nominalnya.');
      return;
    }

    const saved = await saveAction.run(async () => {
      try {
        await saveMultipleTransactions(
          itemsToSave.map((item) => ({
            type: item.type,
            amount: item.amount,
            walletId: item.walletId || wallets[0]?.id || '',
            toWalletId: item.type === 'transfer' ? item.toWalletId : null,
            adminFee: 0,
            categoryId: item.type === 'transfer' ? null : item.categoryId,
            date: item.date,
            time: item.time,
            note: item.note,
          })),
        );
        return true;
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
        return false;
      }
    });
    if (saved) {
      closeQuickAdd();
    }
  };

  const handleStageToPending = async () => {
    if (isBusy || !chatText.trim()) return;
    const added = await saveAction.run(() => stageFromNotificationText(chatText, 'chat', 'Catat Cepat'));
    if ((added ?? 0) > 0) {
      closeQuickAdd();
      setPendingReviewOpen(true);
    } else {
      setFormError('Nominal tidak ditemukan atau pesan berisi kode keamanan/OTP.');
    }
  };

  const handleSwapWallets = () => {
    setSwapSpin((s) => !s);
    const nextFromBook = toBookId || activeBook?.id || '';
    const nextToBook = fromBookId || activeBook?.id || '';
    setFromBookId(nextFromBook);
    setToBookId(nextToBook);
    setWalletId(toWalletId);
    setToWalletId(walletId);
    setFormError(null);
  };

  const handleSelectFromBook = (nextBookId: string) => {
    setFromBookId(nextBookId);
    const nextWallets = activeWalletsAcrossBooks.filter((w) => w.bookId === nextBookId);
    if (!nextWallets.some((w) => w.id === walletId)) {
      const candidate = nextWallets.find((w) => w.id !== toWalletId) ?? nextWallets[0];
      setWalletId(candidate?.id ?? '');
    }
    setFormError(null);
  };

  const handleSelectToBook = (nextBookId: string) => {
    setToBookId(nextBookId);
    const nextWallets = activeWalletsAcrossBooks.filter((w) => w.bookId === nextBookId);
    if (!nextWallets.some((w) => w.id === toWalletId)) {
      const candidate = nextWallets.find((w) => w.id !== walletId) ?? nextWallets[0];
      setToWalletId(candidate?.id ?? '');
    }
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setFormError(null);
    const evaluatedMath = /[+\-×÷*/]/.test(mathExpr.replace(/^-/, ''))
      ? evaluateQuickMath(mathExpr)
      : null;
    const amount = evaluatedMath ?? parseNumberInput(amountText);
    if (amount <= 0) {
      setFormError('Masukkan nominal lebih dari 0.');
      return;
    }
    if (!walletId) {
      setFormError('Pilih dompet terlebih dulu.');
      return;
    }
    if (type === 'transfer') {
      if (!toWalletId) {
        setFormError('Pilih dompet tujuan transfer terlebih dulu.');
        return;
      }
      if (toWalletId === walletId) {
        setFormError('Dompet asal dan dompet tujuan harus berbeda.');
        return;
      }
      if (fromBook && toBook && fromBook.currency !== toBook.currency) {
        setFormError(
          `Transfer antar buku kas memerlukan mata uang yang sama (${fromBook.currency} vs ${toBook.currency}).`,
        );
        return;
      }
    }

    const normalizedNote =
      type === 'transfer'
        ? note.trim()
        : note.trim()
          ? cleanTransactionName(note, '')
          : '';

    const saved = await saveAction.run(async () => {
      try {
        await saveTransaction(
          {
            type,
            amount,
            walletId,
            toWalletId: type === 'transfer' ? toWalletId : null,
            toBookId: type === 'transfer' ? (toBook?.id ?? activeBook?.id ?? null) : null,
            adminFee: type === 'transfer' ? parseNumberInput(adminFeeText) : 0,
            categoryId: type === 'transfer' ? null : (categoryId || null),
            date,
            time,
            note: normalizedNote,
          },
          editingTransaction?.id,
        );
        return true;
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
        return false;
      }
    });
    if (saved) {
      closeQuickAdd();
    }
  };

  const handleDeleteCurrent = async () => {
    if (!editingTransaction || isBusy) return;
    const deleted = await deleteAction.run(async () => {
      await deleteTransactionWithUndo(editingTransaction.id);
      return true;
    });
    if (deleted) {
      closeQuickAdd();
    }
  };

  const activeWalletsAcrossBooks = useMemo(
    () => allBooksWallets.filter((w) => !w.isArchived),
    [allBooksWallets],
  );
  const activeBookList = useMemo(() => books.filter((b) => !b.isArchived), [books]);
  const effectiveFromBookId = fromBookId || activeBook?.id || '';
  const effectiveToBookId = toBookId || activeBook?.id || '';
  const fromBook =
    activeBookList.find((b) => b.id === effectiveFromBookId) ?? activeBook ?? null;
  const toBook =
    activeBookList.find((b) => b.id === effectiveToBookId) ?? activeBook ?? null;
  const sameCurrencyBooks = useMemo(
    () =>
      activeBookList.filter(
        (b) =>
          b.currency === (fromBook?.currency ?? activeBook?.currency ?? 'IDR') &&
          activeWalletsAcrossBooks.some((w) => w.bookId === b.id),
      ),
    [activeBook?.currency, activeBookList, activeWalletsAcrossBooks, fromBook?.currency],
  );
  const hasOtherCurrencyOnlyBook =
    activeBookList.length > 1 && sameCurrencyBooks.length <= 1;
  const fromBookWallets = useMemo(
    () => activeWalletsAcrossBooks.filter((w) => w.bookId === effectiveFromBookId),
    [activeWalletsAcrossBooks, effectiveFromBookId],
  );
  const toBookWallets = useMemo(
    () => activeWalletsAcrossBooks.filter((w) => w.bookId === effectiveToBookId),
    [activeWalletsAcrossBooks, effectiveToBookId],
  );

  const currency = fromBook?.currency ?? activeBook?.currency ?? 'IDR';
  const fromWallet = allBooksWallets.find((w) => w.id === walletId);
  const toWallet = allBooksWallets.find((w) => w.id === toWalletId);
  const isCrossBookTransfer =
    type === 'transfer' &&
    Boolean(fromBook) &&
    Boolean(toBook) &&
    fromBook!.id !== toBook!.id;
  const parsedAmount = parseNumberInput(amountText);

  return (
    <BottomSheet
      open={quickAddOpen}
      onClose={closeQuickAdd}
      busy={isBusy}
      title={
        editingTransaction
          ? 'Ubah Transaksi'
          : entryTab === 'chat'
            ? 'Catat Cepat'
            : type === 'transfer'
              ? 'Transfer Dompet'
              : 'Catat Transaksi'
      }
      subtitle={activeBook ? `Buku ${activeBook.name}` : undefined}
    >
      {!editingTransaction ? (
        <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] mb-3.5">
          <button
            type="button"
            disabled={isBusy}
            aria-pressed={entryTab === 'form'}
            onClick={() => {
              abortVoiceCapture();
              setEntryTab('form');
              setFormError(null);
            }}
            className={`min-h-[38px] rounded-full text-xs font-semibold transition-[background-color,color] ${
              entryTab === 'form' ? 'bg-ink text-bg' : 'text-muted hover:text-ink'
            }`}
          >
            Formulir
          </button>
          <button
            type="button"
            disabled={isBusy}
            aria-pressed={entryTab === 'chat'}
            onClick={() => {
              setEntryTab('chat');
              setFormError(null);
            }}
            className={`min-h-[38px] rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1 transition-[background-color,color] ${
              entryTab === 'chat' ? 'bg-ink text-bg' : 'text-muted hover:text-ink'
            }`}
          >
            <ChatText size={13} weight="duotone" aria-hidden="true" />
            Kalimat
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              abortVoiceCapture();
              closeQuickAdd();
              setReceiptScanOpen(true);
            }}
            className="min-h-[38px] rounded-full text-xs font-semibold text-muted hover:text-ink inline-flex items-center justify-center gap-1 transition-colors"
          >
            <Camera size={13} weight="duotone" aria-hidden="true" />
            Scan Struk
          </button>
        </div>
      ) : null}

      {entryTab === 'chat' && !editingTransaction ? (
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="quick-chat-input" className="text-xs font-medium text-muted">
                Tulis atau ucapkan transaksi (pisahkan koma)
              </label>
              <button
                type="button"
                disabled={voiceStopping}
                aria-pressed={voiceListening}
                onClick={() => {
                  if (voiceListening) {
                    if (voiceStopping) return;
                    setVoiceStopping(true);
                    voiceRef.current?.stop();
                    return;
                  }
                  startVoiceCapture();
                }}
                className={`min-h-[32px] px-2.5 rounded-[10px] text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-70 ${
                  voiceListening
                    ? 'bg-danger text-white'
                    : 'bg-surface-alt border border-[var(--taksa-border-subtle)] text-ink hover:border-[#8538FD]/50'
                }`}
              >
                {voiceListening ? (
                  <>
                    <StopCircle size={14} weight="fill" aria-hidden="true" />
                    {voiceStopping ? 'Menyimpan' : 'Stop'}
                  </>
                ) : (
                  <>
                    <Microphone size={14} weight="duotone" aria-hidden="true" />
                    Suara
                  </>
                )}
              </button>
            </div>
            {voiceListening ? (
              <p className="text-[11px] font-medium text-danger">
                Mikrofon aktif · ketuk Stop saat selesai bicara
              </p>
            ) : null}
            <textarea
              id="quick-chat-input"
              rows={3}
              autoFocus
              value={chatText}
              onChange={(e) => {
                const next = e.target.value;
                setChatText(next);
                setFormError(null);
                if (next.trim().length >= 3) {
                  const preview = parseSmartEntryText(next, {
                    bookId: activeBook?.id ?? '',
                    wallets,
                    categories,
                    transactions,
                    defaultDate: date,
                    defaultTime: time,
                    source: 'chat',
                  });
                  setDraftItems(preview);
                } else {
                  setDraftItems([]);
                }
              }}
              onKeyDown={handleChatKeyDown}
              placeholder={
                voiceListening
                  ? 'Merekam... ucapkan nama barang dan nominal, lalu ketuk Stop'
                  : 'Misal: kopi 25rb gopay, bensin 30rb, gaji 8,5jt'
              }
              className="w-full rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-3.5 text-sm text-ink placeholder:text-muted focus:outline-none focus:border-[#8538FD]"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {CHAT_EXAMPLES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setChatText(sample);
                    runChatParse(sample);
                  }}
                  className="min-h-[32px] px-2.5 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-[11px] text-muted hover:text-ink hover:border-[#8538FD]/50 transition-colors"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          {draftItems.length > 0 ? (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted">
                  Pratinjau ({draftItems.length} transaksi)
                </p>
                <span className="text-[11px] text-muted">Ketuk kategori/dompet untuk ubah</span>
              </div>
              {draftItems.map((item) => {
                const catList = sortCategoriesByTemplateOrder(
                  categories.filter(
                    (c) => !c.isArchived && c.type === (item.type === 'income' ? 'income' : 'expense'),
                  ),
                );
                const signed = item.type === 'income' ? item.amount : -item.amount;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-3 flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink truncate">{item.note}</p>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftItems((prev) =>
                              prev.map((d) => {
                                if (d.id !== item.id || d.type === 'transfer') return d;
                                const nextType = d.type === 'income' ? 'expense' : 'income';
                                const fallbackCat =
                                  categories.find((c) => !c.isArchived && c.type === nextType)?.id ?? null;
                                return { ...d, type: nextType, categoryId: fallbackCat };
                              }),
                            )
                          }
                          className="text-[11px] text-muted hover:text-primary mt-0.5"
                        >
                          {item.type === 'income'
                            ? 'Pemasukan (ketuk ubah)'
                            : item.type === 'transfer'
                              ? 'Transfer'
                              : 'Pengeluaran (ketuk ubah)'}
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`taksa-num text-sm font-semibold ${
                            item.type === 'income'
                              ? 'text-success'
                              : item.type === 'transfer'
                                ? 'text-ink'
                                : 'text-danger'
                          }`}
                        >
                          {item.type === 'transfer'
                            ? formatMoney(item.amount, currency)
                            : formatMoney(signed, currency, { signed: true })}
                        </span>
                        <button
                          type="button"
                          aria-label={`Hapus ${item.note} dari pratinjau`}
                          onClick={() => setDraftItems((prev) => prev.filter((d) => d.id !== item.id))}
                          className="w-7 h-7 rounded-full flex items-center justify-center text-muted hover:text-danger hover:bg-danger/10"
                        >
                          <X size={13} weight="bold" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {item.type !== 'transfer' ? (
                        <TaksaSelect
                          ariaLabel={`Kategori ${item.note}`}
                          sheetTitle="Pilih Kategori"
                          value={item.categoryId ?? catList[0]?.id ?? ''}
                          onChange={(val) =>
                            setDraftItems((prev) =>
                              prev.map((d) => (d.id === item.id ? { ...d, categoryId: val } : d)),
                            )
                          }
                          options={catList.map((c) => ({
                            value: c.id,
                            label: c.name,
                            icon: <CategoryIcon name={c.icon} size={15} color={c.color} />,
                          }))}
                        />
                      ) : null}

                      <TaksaSelect
                        ariaLabel={`Dompet ${item.note}`}
                        sheetTitle="Pilih Dompet"
                        value={item.walletId || wallets[0]?.id || ''}
                        onChange={(val) =>
                          setDraftItems((prev) =>
                            prev.map((d) => (d.id === item.id ? { ...d, walletId: val } : d)),
                          )
                        }
                        options={wallets.map((w) => ({
                          value: w.id,
                          label: w.name,
                          icon: <WalletAvatar wallet={w} size="sm" />,
                        }))}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {formError ? (
            <p role="alert" className="text-xs font-medium text-danger bg-danger/10 rounded-xl px-3.5 py-2.5">
              {formError}
            </p>
          ) : null}

          <ActionButton
            type="button"
            loading={saveAction.busy}
            loadingLabel="Menyimpan..."
            onClick={() => void handleSaveDrafts()}
            rightBadge={<CaretDoubleRight size={18} weight="bold" />}
            className="w-full min-h-[52px] text-sm px-14"
          >
            {draftItems.length > 1
              ? `Simpan Semua (${draftItems.length})`
              : 'Simpan Transaksi'}
          </ActionButton>

          <button
            type="button"
            disabled={isBusy || !chatText.trim()}
            onClick={() => void handleStageToPending()}
            className="min-h-[42px] px-4 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium text-muted hover:text-ink inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <ListChecks size={15} weight="duotone" aria-hidden="true" />
            Simpan ke Antrean Perlu Dicek
          </button>
        </div>
      ) : (
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3.5">
        <div role="tablist" aria-label="Jenis transaksi" className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)]">
          {(
            [
              { id: 'expense', label: 'Keluar' },
              { id: 'income', label: 'Masuk' },
              { id: 'transfer', label: 'Transfer' },
            ] as const
          ).map((item) => {
            const active = type === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                disabled={isBusy}
                aria-selected={active}
                onClick={() => {
                  typeManualRef.current = true;
                  setType(item.id);
                  categoryManualRef.current = false;
                  setAutoMatchedCategory(false);
                  if (!editingTransaction && item.id !== 'transfer') {
                    const cleaned = cleanTransactionName(note, '');
                    if (cleaned.length >= 2) {
                      const inferred = inferCategoryId(
                        cleaned,
                        item.id,
                        latestCategoriesRef.current,
                        latestTransactionsRef.current,
                      );
                      if (inferred) {
                        setCategoryId(inferred);
                        setAutoMatchedCategory(true);
                      }
                    }
                  }
                }}
                className={`min-h-[42px] rounded-full text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-200 ease-[var(--ease-taksa)] active:scale-[0.98] disabled:opacity-60 ${
                  active ? 'taksa-cta-pill' : 'text-muted hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {type === 'transfer' ? (
          /* 1:1 Behance Smart Exchange Stacked Dual Cards + Central Glowing Orb Swap */
          <div key="mode-transfer" className="taksa-panel-enter flex flex-col gap-2.5">
            <div className="relative flex flex-col gap-2">
              {/* Top Card: EXCHANGE FROM */}
              <div className="taksa-card p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <label htmlFor="tx-amount" className="block text-[10.5px] uppercase tracking-wider text-muted mb-1 truncate">
                      {sameCurrencyBooks.length > 1 && fromBook
                        ? `Dari · Buku ${fromBook.name}`
                        : 'Dari Dompet'}
                    </label>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-base font-medium text-muted">
                        {currency === 'IDR' ? 'Rp' : currency}
                      </span>
                      <input
                        id="tx-amount"
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        value={amountText}
                        onChange={(e) => {
                          setAmountText(formatNumberInput(e.target.value));
                          setFormError(null);
                        }}
                        placeholder="0"
                        className="w-full bg-transparent text-[26px] font-semibold taksa-num text-ink focus:outline-none leading-none"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    id="tx-from-wallet"
                    aria-label="Pilih dompet asal"
                    aria-expanded={openPicker === 'from'}
                    onClick={() => setOpenPicker((p) => (p === 'from' ? null : 'from'))}
                    className="shrink-0 max-w-[152px] h-9 px-3 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium text-ink inline-flex items-center gap-1.5 hover:border-[#8538FD]/60 transition-colors"
                  >
                    <WalletAvatar wallet={fromWallet} size="sm" />
                    <span className="truncate">{fromWallet?.name ?? 'Pilih'}</span>
                    <CaretDown size={13} weight="bold" className="text-muted shrink-0" aria-hidden="true" />
                  </button>
                </div>

                {openPicker === 'from' ? (
                  <div className="taksa-panel-enter flex flex-col gap-2 pt-2 border-t border-[var(--taksa-border-subtle)]">
                    {sameCurrencyBooks.length > 1 ? (
                      <div className="flex items-center gap-1.5 overflow-x-auto taksa-no-scrollbar">
                        <span className="text-[10.5px] text-muted shrink-0">Buku:</span>
                        {sameCurrencyBooks.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => handleSelectFromBook(b.id)}
                            className={`shrink-0 min-h-[30px] px-2.5 rounded-full text-[11px] font-semibold transition-colors ${
                              b.id === effectiveFromBookId
                                ? 'bg-[#8538FD] text-white'
                                : 'bg-surface-alt text-muted hover:text-ink'
                            }`}
                          >
                            {b.name}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    <div className="flex flex-wrap gap-1.5">
                      {fromBookWallets.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            setWalletId(w.id);
                            setOpenPicker(null);
                            setFormError(null);
                          }}
                          className={`min-h-[34px] px-3 rounded-full text-xs font-medium transition-colors ${
                            w.id === walletId
                              ? 'bg-ink text-bg font-semibold'
                              : 'bg-surface-alt text-muted hover:text-ink'
                          }`}
                        >
                          {w.name}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="flex items-center justify-between pt-2.5 border-t border-[var(--taksa-border-subtle)] text-xs taksa-num">
                  <span className="text-muted">Saldo</span>
                  <span className="text-ink font-medium">
                    {formatMoney(fromWallet?.currentBalance ?? 0, currency)}
                  </span>
                </div>
              </div>

              {/* Central Floating Radiant Swap Orb */}
              <div className="flex justify-center -my-5 z-10">
                <button
                  type="button"
                  onClick={handleSwapWallets}
                  aria-label="Tukar dompet asal dan tujuan"
                  className="taksa-orb-btn w-12 h-12 rounded-full text-white flex items-center justify-center border-4 border-surface active:scale-95 transition-transform"
                >
                  <ArrowsDownUp
                    size={18}
                    weight="bold"
                    aria-hidden="true"
                    className={`transition-transform duration-300 ease-[var(--ease-taksa)] ${
                      swapSpin ? 'rotate-180' : 'rotate-0'
                    }`}
                  />
                </button>
              </div>

              {/* Bottom Card: TO */}
              <div className="taksa-card p-4 flex flex-col gap-3">
                {sameCurrencyBooks.length > 1 ? (
                  <div className="flex items-center gap-1.5 overflow-x-auto taksa-no-scrollbar pb-0.5">
                    <span className="text-[10.5px] uppercase tracking-wider text-muted shrink-0">
                      Buku Tujuan:
                    </span>
                    {sameCurrencyBooks.map((b) => {
                      const active = b.id === effectiveToBookId;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleSelectToBook(b.id)}
                          className={`shrink-0 min-h-[30px] px-2.5 rounded-full text-[11px] font-semibold transition-colors ${
                            active
                              ? 'bg-[#8538FD] text-white'
                              : 'bg-surface-alt border border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                          }`}
                        >
                          {b.name}
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <span className="block text-[10.5px] uppercase tracking-wider text-muted mb-1 truncate">
                      {sameCurrencyBooks.length > 1 && toBook
                        ? `Ke · Buku ${toBook.name}`
                        : 'Ke Dompet'}
                    </span>
                    <p className="text-[26px] font-semibold taksa-num text-ink leading-none truncate">
                      {formatMoney(parsedAmount, toBook?.currency ?? currency)}
                    </p>
                  </div>
                  <button
                    type="button"
                    id="tx-to-wallet"
                    aria-label="Pilih dompet tujuan"
                    aria-expanded={openPicker === 'to'}
                    onClick={() => setOpenPicker((p) => (p === 'to' ? null : 'to'))}
                    className="shrink-0 max-w-[152px] h-9 px-3 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium text-ink inline-flex items-center gap-1.5 hover:border-[#8538FD]/60 transition-colors"
                  >
                    <WalletAvatar wallet={toWallet} size="sm" />
                    <span className="truncate">{toWallet?.name ?? 'Pilih'}</span>
                    <CaretDown size={13} weight="bold" className="text-muted shrink-0" aria-hidden="true" />
                  </button>
                </div>

                {openPicker === 'to' ? (
                  <div className="taksa-panel-enter flex flex-wrap gap-1.5 pt-2 border-t border-[var(--taksa-border-subtle)]">
                    {toBookWallets.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          setToWalletId(w.id);
                          setOpenPicker(null);
                          setFormError(null);
                        }}
                        className={`min-h-[34px] px-3 rounded-full text-xs font-medium transition-colors ${
                          w.id === toWalletId
                            ? 'bg-ink text-bg font-semibold'
                            : 'bg-surface-alt text-muted hover:text-ink'
                        }`}
                      >
                        {w.name}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="flex items-center justify-between pt-2.5 border-t border-[var(--taksa-border-subtle)] text-xs taksa-num">
                  <span className="text-muted">Saldo</span>
                  <span className="text-ink font-medium">
                    {formatMoney(toWallet?.currentBalance ?? 0, toBook?.currency ?? currency)}
                  </span>
                </div>
              </div>
            </div>

            {isCrossBookTransfer && fromBook && toBook ? (
              <p className="text-[11.5px] font-medium text-primary px-1">
                Transfer antar buku kas: Buku {fromBook.name} {'->'} Buku {toBook.name} (tercatat otomatis di kedua buku)
              </p>
            ) : hasOtherCurrencyOnlyBook ? (
              <p className="text-[11px] text-muted px-1">
                Transfer antar buku kas tersedia untuk buku dengan mata uang sama ({currency}).
              </p>
            ) : null}

            <div className="grid grid-cols-4 gap-2">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickIncrement(val)}
                  className="min-h-[40px] rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium taksa-num text-ink hover:border-[#8538FD] active:scale-95 transition-[transform,border-color]"
                >
                  +{val / 1000}rb
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="tx-admin-fee" className="block text-xs text-muted mb-1">
                Biaya Admin (opsional)
              </label>
              <input
                id="tx-admin-fee"
                type="text"
                inputMode="numeric"
                value={adminFeeText}
                onChange={(e) => setAdminFeeText(formatNumberInput(e.target.value))}
                placeholder="0"
                className="w-full min-h-[44px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm taksa-num text-ink"
              />
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="tx-amount" className="text-xs font-medium text-muted">
                  Nominal ({currency})
                </label>
                <button
                  type="button"
                  aria-pressed={showNumpad}
                  onClick={() => setShowNumpad((prev) => !prev)}
                  className={`min-h-[30px] px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 border transition-colors ${
                    showNumpad
                      ? 'bg-[#8538FD]/16 border-[#8538FD]/50 text-primary'
                      : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                  }`}
                >
                  <Calculator size={13} weight="duotone" aria-hidden="true" />
                  <span>{showNumpad ? 'Tutup Kalkulator' : 'Kalkulator'}</span>
                </button>
              </div>
              <div className="taksa-card flex items-center gap-2 px-4 py-3">
                <span className="text-lg font-medium text-muted">{currency === 'IDR' ? 'Rp' : currency}</span>
                <input
                  id="tx-amount"
                  type="text"
                  inputMode={showNumpad ? 'none' : 'numeric'}
                  autoFocus={!showNumpad}
                  value={amountText}
                  onChange={(e) => {
                    const formatted = formatNumberInput(e.target.value);
                    setAmountText(formatted);
                    setMathExpr(formatted);
                    setFormError(null);
                  }}
                  placeholder="0"
                  className="w-full bg-transparent text-3xl font-semibold taksa-num text-ink focus:outline-none"
                />
              </div>
              {showNumpad ? (
                <QuickNumpad
                  expression={mathExpr}
                  disabled={isBusy}
                  onChangeExpression={(nextExpr, resolved) => {
                    setMathExpr(nextExpr);
                    if (resolved !== undefined) {
                      setAmountText(resolved);
                    }
                    setFormError(null);
                  }}
                />
              ) : null}
              <div className="grid grid-cols-4 gap-2">
                {QUICK_AMOUNTS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleQuickIncrement(val)}
                    className="min-h-[40px] rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium taksa-num text-ink hover:border-[#8538FD] active:scale-95 transition-[transform,border-color]"
                  >
                    +{val / 1000}rb
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="tx-note" className="block text-xs font-medium text-muted mb-1">
                Nama barang / transaksi
              </label>
              <input
                id="tx-note"
                type="text"
                value={note}
                onChange={(e) => handleFormNoteChange(e.target.value)}
                placeholder={
                  type === 'income'
                    ? 'Misal: Gaji, Jualan sepatu, Bonus'
                    : 'Misal: Kopi susu, Bensin, Listrik'
                }
                maxLength={120}
                className="w-full min-h-[44px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted">Dompet</span>
              <div className="flex gap-2 overflow-x-auto taksa-no-scrollbar pb-1">
                {wallets.map((w) => {
                  const selected = walletId === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWalletId(w.id)}
                      className={`shrink-0 min-h-[42px] px-3.5 rounded-full border text-xs font-medium flex items-center gap-2 transition-colors ${
                        selected
                          ? 'taksa-cta-pill border-transparent'
                          : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-ink'
                      }`}
                    >
                      <WalletAvatar wallet={w} size="sm" />
                      <span>{w.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted">Kategori</span>
                {autoMatchedCategory ? (
                  <span className="text-[11px] font-medium text-primary">Dipilah otomatis</span>
                ) : null}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {activeCategories.map((cat) => {
                  const selected = categoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        categoryManualRef.current = true;
                        setAutoMatchedCategory(false);
                        setCategoryId(cat.id);
                      }}
                      className={`min-h-[66px] p-2 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-center transition-colors ${
                        selected
                          ? 'bg-[#8538FD]/18 border-[#8538FD] text-ink'
                          : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                      }`}
                    >
                      <CategoryIcon name={cat.icon} size={18} color={selected ? '#B28DFF' : cat.color} />
                      <span className="text-[11px] font-medium leading-tight line-clamp-1">
                        {cat.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="tx-date" className="block text-xs text-muted mb-1">
              Tanggal
            </label>
            <input
              id="tx-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="tx-time" className="block text-xs text-muted mb-1">
              Jam
            </label>
            <input
              id="tx-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm text-ink"
            />
          </div>
        </div>

        {type === 'transfer' ? (
          <div>
            <label htmlFor="tx-note" className="block text-xs text-muted mb-1">
              Catatan transfer (opsional)
            </label>
            <input
              id="tx-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Misal: Tabungan bulanan atau top up"
              maxLength={120}
              className="w-full min-h-[44px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
            />
          </div>
        ) : null}

        {formError ? (
          <p role="alert" className="text-xs font-medium text-danger bg-danger/10 rounded-xl px-3.5 py-2.5">
            {formError}
          </p>
        ) : null}

        {/* Behance Signature Pill CTA with Right Chevron Well */}
        <ActionButton
          type="submit"
          loading={saveAction.busy}
          disabled={deleteAction.busy}
          loadingLabel={
            editingTransaction
              ? 'Menyimpan perubahan...'
              : type === 'transfer'
                ? 'Memproses transfer...'
                : 'Menyimpan transaksi...'
          }
          rightBadge={<CaretDoubleRight size={18} weight="bold" />}
          className="w-full min-h-[54px] text-sm px-14"
        >
          {editingTransaction
            ? 'Simpan Perubahan'
            : type === 'transfer'
              ? 'Simpan Transfer'
              : 'Simpan Transaksi'}
        </ActionButton>

        {editingTransaction ? (
          <ActionButton
            type="button"
            variant="danger"
            loading={deleteAction.busy}
            disabled={saveAction.busy}
            loadingLabel="Menghapus transaksi..."
            onClick={() => void handleDeleteCurrent()}
            className="w-full min-h-[46px] text-xs"
          >
            <Trash size={15} weight="duotone" aria-hidden="true" />
            Hapus Transaksi
          </ActionButton>
        ) : null}
      </form>
      )}
    </BottomSheet>
  );
}
