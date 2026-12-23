import type { Book, Transaction, Wallet } from '../types/finance';

export interface TransferDisplayInfo {
  isCrossBook: boolean;
  direction: 'same' | 'out' | 'in';
  fromWalletName: string;
  toWalletName: string;
  fromBookName: string | null;
  toBookName: string | null;
  title: string;
  relationLabel: string;
  signedAmount: number;
}

/**
 * Resolves consistent display labels and directional signs for both same-book
 * and cross-book transfer rows across Home, History, and Print views.
 */
export function describeTransferDisplay(
  tx: Transaction,
  activeBookId: string,
  walletMap: Map<string, Wallet>,
  bookMap: Map<string, Book>,
): TransferDisplayInfo {
  const fromW = walletMap.get(tx.walletId);
  const toW = tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined;
  const fromWalletName = fromW?.name ?? 'Dompet';
  const toWalletName = toW?.name ?? 'Dompet';

  const fromBookId = tx.fromBookId ?? fromW?.bookId ?? tx.bookId;
  const toBookId = tx.toBookId ?? toW?.bookId ?? tx.bookId;
  const isCrossBook =
    tx.type === 'transfer' && Boolean(fromBookId) && Boolean(toBookId) && fromBookId !== toBookId;

  const fromBookName = bookMap.get(fromBookId)?.name ?? null;
  const toBookName = bookMap.get(toBookId)?.name ?? null;

  let direction: 'same' | 'out' | 'in' = 'same';
  if (isCrossBook) {
    direction = activeBookId === toBookId ? 'in' : 'out';
  }

  const relationLabel =
    direction === 'out'
      ? `Ke Buku ${toBookName ?? 'Lain'}`
      : direction === 'in'
        ? `Dari Buku ${fromBookName ?? 'Lain'}`
        : 'Transfer';

  const signedAmount =
    direction === 'out' ? -tx.amount : direction === 'in' ? tx.amount : tx.amount;

  return {
    isCrossBook,
    direction,
    fromWalletName,
    toWalletName,
    fromBookName,
    toBookName,
    title: `${fromWalletName} -> ${toWalletName}`,
    relationLabel,
    signedAmount,
  };
}
