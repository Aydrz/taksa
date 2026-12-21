import { Backspace } from '@phosphor-icons/react';
import { evaluateQuickMath } from '../../data/smartParser';
import { formatNumberInput } from '../../utils/format';

interface QuickNumpadProps {
  expression: string;
  onChangeExpression: (nextExpr: string, resolvedAmountText?: string) => void;
  disabled?: boolean;
}

const OPERATORS = ['+', '-', '×', '÷'] as const;

function hasOperator(expr: string): boolean {
  return /[+\-×÷*/]/.test(expr.replace(/^-/, ''));
}

export function QuickNumpad({
  expression,
  onChangeExpression,
  disabled = false,
}: QuickNumpadProps) {
  const cleanRaw = expression.replace(/\./g, '').trim();

  const applyUpdate = (nextRaw: string) => {
    if (!nextRaw) {
      onChangeExpression('', '');
      return;
    }
    if (!hasOperator(nextRaw)) {
      const formatted = formatNumberInput(nextRaw);
      onChangeExpression(formatted, formatted);
      return;
    }
    const evaluated = evaluateQuickMath(nextRaw);
    onChangeExpression(
      nextRaw,
      evaluated !== null ? formatNumberInput(String(evaluated)) : undefined,
    );
  };

  const handleDigit = (token: string) => {
    if (disabled) return;
    if (cleanRaw.length >= 24) return;
    if (cleanRaw === '0' && token === '0') return;
    if (cleanRaw === '0' && token === '000') return;
    applyUpdate(cleanRaw === '0' ? token : `${cleanRaw}${token}`);
  };

  const handleOperator = (op: (typeof OPERATORS)[number]) => {
    if (disabled || !cleanRaw) return;
    const lastChar = cleanRaw[cleanRaw.length - 1];
    if (['+', '-', '×', '÷', '*', '/'].includes(lastChar)) {
      applyUpdate(`${cleanRaw.slice(0, -1)}${op}`);
      return;
    }
    applyUpdate(`${cleanRaw}${op}`);
  };

  const handleBackspace = () => {
    if (disabled || !cleanRaw) return;
    applyUpdate(cleanRaw.slice(0, -1));
  };

  const handleClear = () => {
    if (disabled) return;
    onChangeExpression('', '');
  };

  const handleEquals = () => {
    if (disabled || !cleanRaw) return;
    const evaluated = evaluateQuickMath(cleanRaw);
    if (evaluated !== null) {
      const formatted = formatNumberInput(String(evaluated));
      onChangeExpression(formatted, formatted);
    }
  };

  const previewVal = hasOperator(cleanRaw) ? evaluateQuickMath(cleanRaw) : null;

  return (
    <div
      role="group"
      aria-label="Papan angka kalkulator nominal"
      className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-2.5 flex flex-col gap-2"
    >
      {hasOperator(cleanRaw) ? (
        <div className="flex items-center justify-between px-2 py-1 rounded-xl bg-surface text-xs taksa-num">
          <span className="text-muted truncate">{cleanRaw}</span>
          <span className="font-semibold text-primary shrink-0 ml-2">
            {previewVal !== null ? `= ${formatNumberInput(String(previewVal))}` : '...'}
          </span>
        </div>
      ) : null}

      <div className="grid grid-cols-4 gap-1.5">
        {['7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            disabled={disabled}
            onClick={() => handleDigit(d)}
            className="min-h-[44px] rounded-xl bg-surface border border-[var(--taksa-border-subtle)] text-base font-medium taksa-num text-ink active:scale-95 transition-[transform,background-color]"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          aria-label="Hapus satu digit"
          onClick={handleBackspace}
          className="min-h-[44px] rounded-xl bg-surface border border-[var(--taksa-border-subtle)] text-ink flex items-center justify-center active:scale-95 transition-[transform,background-color]"
        >
          <Backspace size={18} weight="regular" aria-hidden="true" />
        </button>

        {['4', '5', '6'].map((d) => (
          <button
            key={d}
            type="button"
            disabled={disabled}
            onClick={() => handleDigit(d)}
            className="min-h-[44px] rounded-xl bg-surface border border-[var(--taksa-border-subtle)] text-base font-medium taksa-num text-ink active:scale-95 transition-[transform,background-color]"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          aria-label="Tambah"
          onClick={() => handleOperator('+')}
          className="min-h-[44px] rounded-xl bg-[#8538FD]/14 border border-[#8538FD]/30 text-base font-semibold text-primary active:scale-95 transition-[transform,background-color]"
        >
          +
        </button>

        {['1', '2', '3'].map((d) => (
          <button
            key={d}
            type="button"
            disabled={disabled}
            onClick={() => handleDigit(d)}
            className="min-h-[44px] rounded-xl bg-surface border border-[var(--taksa-border-subtle)] text-base font-medium taksa-num text-ink active:scale-95 transition-[transform,background-color]"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          aria-label="Kurang"
          onClick={() => handleOperator('-')}
          className="min-h-[44px] rounded-xl bg-[#8538FD]/14 border border-[#8538FD]/30 text-base font-semibold text-primary active:scale-95 transition-[transform,background-color]"
        >
          -
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={handleClear}
          className="min-h-[44px] rounded-xl bg-surface border border-[var(--taksa-border-subtle)] text-xs font-semibold text-muted hover:text-ink active:scale-95 transition-[transform,color]"
        >
          C
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleDigit('0')}
          className="min-h-[44px] rounded-xl bg-surface border border-[var(--taksa-border-subtle)] text-base font-medium taksa-num text-ink active:scale-95 transition-[transform,background-color]"
        >
          0
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleDigit('000')}
          className="min-h-[44px] rounded-xl bg-surface border border-[var(--taksa-border-subtle)] text-sm font-medium taksa-num text-ink active:scale-95 transition-[transform,background-color]"
        >
          000
        </button>
        {hasOperator(cleanRaw) ? (
          <button
            type="button"
            disabled={disabled}
            aria-label="Hitung hasil"
            onClick={handleEquals}
            className="min-h-[44px] rounded-xl bg-[#8538FD] text-white text-base font-semibold active:scale-95 transition-[transform,opacity]"
          >
            =
          </button>
        ) : (
          <button
            type="button"
            disabled={disabled}
            aria-label="Kali"
            onClick={() => handleOperator('×')}
            className="min-h-[44px] rounded-xl bg-[#8538FD]/14 border border-[#8538FD]/30 text-base font-semibold text-primary active:scale-95 transition-[transform,background-color]"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}
