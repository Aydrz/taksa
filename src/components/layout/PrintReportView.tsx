import { useMemo } from 'react';
import {
  computeMonthlySummary,
  computeTopExpenseCategories,
  filterTransactions,
} from '../../data/balanceEngine';
import { useTaksa } from '../../hooks/useTaksaStore';
import { formatMoney, formatMonthLabel } from '../../utils/format';

export function PrintReportView() {
  const { activeBook, wallets, allBooksWallets, categories, transactions, selectedMonth } = useTaksa();
  const currency = activeBook?.currency ?? 'IDR';
  const bookId = activeBook?.id ?? '';

  const summary = useMemo(
    () => computeMonthlySummary(transactions, bookId, selectedMonth),
    [transactions, bookId, selectedMonth],
  );
  const top = useMemo(
    () => computeTopExpenseCategories(transactions, categories, bookId, selectedMonth, 5),
    [transactions, categories, bookId, selectedMonth],
  );
  const monthTx = useMemo(
    () => filterTransactions(transactions, categories, { month: selectedMonth }),
    [transactions, categories, selectedMonth],
  );
  const totalBalance = wallets.reduce((sum, w) => sum + w.currentBalance, 0);
  const walletMap = new Map(allBooksWallets.map((w) => [w.id, w.name]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <section className="print-only print-report" aria-label="Laporan cetak bulanan">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderBottom: '2px solid #111', paddingBottom: '8px' }}>
        <div>
          <h1 style={{ fontSize: '18pt', fontWeight: 700, margin: 0 }}>
            Laporan Keuangan Taksa
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '10pt' }}>
            Buku Kas: {activeBook?.name ?? '-'} ({currency}) · Periode: {formatMonthLabel(selectedMonth)}
          </p>
        </div>
        <p className="taksa-num" style={{ fontSize: '9pt', margin: 0 }}>
          Saldo Gabungan: {formatMoney(totalBalance, currency)}
        </p>
      </div>

      <table>
        <thead>
          <tr>
            <th>Total Pemasukan</th>
            <th>Total Pengeluaran</th>
            <th>Arus Kas Bersih</th>
            <th>Rasio Sisa Kas</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="taksa-num">{formatMoney(summary.income, currency)}</td>
            <td className="taksa-num">{formatMoney(summary.expense, currency)}</td>
            <td className="taksa-num">{formatMoney(summary.net, currency, { signed: true })}</td>
            <td className="taksa-num">{summary.savingsRate}%</td>
          </tr>
        </tbody>
      </table>

      {top.length > 0 ? (
        <>
          <h2 style={{ fontSize: '12pt', fontWeight: 700, marginTop: '16px', marginBottom: '4px' }}>
            Top 5 Kategori Pengeluaran
          </h2>
          <table>
            <thead>
              <tr>
                <th>Kategori</th>
                <th>Total</th>
                <th>Porsi</th>
              </tr>
            </thead>
            <tbody>
              {top.map((item) => (
                <tr key={item.categoryId}>
                  <td>{item.name}</td>
                  <td className="taksa-num">{formatMoney(item.total, currency)}</td>
                  <td className="taksa-num">{item.sharePercent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      <h2 style={{ fontSize: '12pt', fontWeight: 700, marginTop: '16px', marginBottom: '4px' }}>
        Rincian Transaksi ({monthTx.length})
      </h2>
      <table>
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Jenis</th>
            <th>Kategori</th>
            <th>Dompet</th>
            <th>Catatan</th>
            <th>Nominal</th>
          </tr>
        </thead>
        <tbody>
          {monthTx.length === 0 ? (
            <tr>
              <td colSpan={6}>Tidak ada transaksi pada periode ini.</td>
            </tr>
          ) : (
            monthTx.map((tx) => (
              <tr key={tx.id}>
                <td>{tx.date} {tx.time}</td>
                <td>{tx.type === 'income' ? 'Masuk' : tx.type === 'expense' ? 'Keluar' : 'Transfer'}</td>
                <td>{tx.type === 'transfer' ? 'Transfer' : (catMap.get(tx.categoryId ?? '') ?? '-')}</td>
                <td>{walletMap.get(tx.walletId) ?? '-'}</td>
                <td>{tx.note || '-'}</td>
                <td className="taksa-num">{formatMoney(tx.amount, currency)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </section>
  );
}
