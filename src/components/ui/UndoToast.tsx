import { ArrowCounterClockwise, X } from '@phosphor-icons/react';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { useTaksa } from '../../hooks/useTaksaStore';
import { LoadingSpinner } from './ActionButton';

export function UndoToast() {
  const { undoState, dismissUndo, performUndoDelete } = useTaksa();
  const undoAction = useAsyncAction({ minDurationMs: 180 });

  if (!undoState) return null;

  return (
    <div
      key={undoState.message + (undoState.transactionId ?? '')}
      role="status"
      aria-live="polite"
      className="no-print fixed left-1/2 -translate-x-1/2 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] lg:bottom-6 z-40 w-[calc(100%-2rem)] max-w-[420px]"
    >
      <div className="taksa-toast-enter flex items-center justify-between gap-3 rounded-2xl bg-surface-alt/96 backdrop-blur-md border border-[var(--taksa-border-subtle)] px-4 py-3 shadow-2xl">
        <p className="text-sm font-medium text-ink truncate">{undoState.message}</p>
        <div className="flex items-center gap-2 shrink-0">
          {undoState.transactionId ? (
            <button
              type="button"
              disabled={undoAction.busy}
              aria-busy={undoAction.busy || undefined}
              onClick={() => void undoAction.run(() => performUndoDelete())}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-full bg-[#8538FD] text-white text-xs font-semibold hover:opacity-90 active:scale-95 disabled:opacity-60 transition-[transform,opacity] duration-150"
            >
              {undoAction.busy ? (
                <>
                  <LoadingSpinner size={13} />
                  <span>Memulihkan...</span>
                </>
              ) : (
                <>
                  <ArrowCounterClockwise size={14} weight="bold" aria-hidden="true" />
                  <span>Batalkan</span>
                </>
              )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={dismissUndo}
            disabled={undoAction.busy}
            aria-label="Tutup notifikasi"
            className="w-9 h-9 rounded-full flex items-center justify-center text-muted hover:text-ink disabled:opacity-40 transition-colors"
          >
            <X size={16} weight="regular" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
