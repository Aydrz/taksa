import { useCallback, useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from '@phosphor-icons/react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** Prevents accidental backdrop, Escape, or close-button dismissal while an async save is running. */
  busy?: boolean;
  children: ReactNode;
}

const CLOSE_ANIMATION_MS = 175;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  busy = false,
  children,
}: BottomSheetProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const titleId = useId();

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const requestClose = useCallback(() => {
    if (busy) return;
    onClose();
  }, [busy, onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      clearCloseTimer();
      delete dialog.dataset.closing;
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      if (prefersReducedMotion()) {
        delete dialog.dataset.closing;
        dialog.close();
      } else {
        dialog.dataset.closing = 'true';
        clearCloseTimer();
        closeTimerRef.current = window.setTimeout(() => {
          closeTimerRef.current = null;
          if (dialog.open) {
            delete dialog.dataset.closing;
            dialog.close();
          }
        }, CLOSE_ANIMATION_MS);
      }
    }
  }, [clearCloseTimer, open]);

  useEffect(() => clearCloseTimer, [clearCloseTimer]);

  // Fallback click-outside dismissal + Escape lock when busy.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (e: Event) => {
      e.preventDefault();
      if (!busy) {
        onClose();
      }
    };

    const handleClose = () => {
      if (open && !busy) {
        onClose();
      }
    };

    const isOutside = (e: PointerEvent) => {
      const panel = dialog.firstElementChild;
      if (!panel) return false;
      const r = panel.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && !busy) {
        onClose();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [busy, open, onClose]);

  return (
    <dialog
      ref={dialogRef}
      className="taksa-sheet"
      aria-labelledby={titleId}
      aria-busy={busy || undefined}
      {...(!busy ? ({ closedby: 'any' } as Record<string, string>) : {})}
    >
      <div className="taksa-sheet-panel w-full min-w-0 max-w-full rounded-t-[26px] sm:rounded-[26px] bg-surface border border-[var(--taksa-border-subtle)] text-ink shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden">
        <div className="flex flex-col items-center pt-3 pb-2.5 px-5 border-b border-[var(--taksa-border-subtle)] shrink-0">
          <span className="w-10 h-1 rounded-full bg-border mb-2.5 sm:hidden" aria-hidden="true" />
          <div className="w-full flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 id={titleId} className="text-lg font-semibold leading-tight truncate">
                {title}
              </h1>
              {subtitle ? <p className="text-xs text-muted mt-0.5 truncate">{subtitle}</p> : null}
            </div>
            <button
              type="button"
              onClick={requestClose}
              disabled={busy}
              aria-label="Tutup panel"
              className="w-11 h-11 rounded-full bg-surface-alt flex items-center justify-center text-ink hover:opacity-85 active:scale-95 disabled:opacity-40 transition-[transform,opacity] duration-150 shrink-0"
            >
              <X size={18} weight="regular" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="taksa-sheet-scroll overflow-y-auto overflow-x-hidden px-5 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </dialog>
  );
}
