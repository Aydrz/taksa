import { useState, type ReactNode } from 'react';
import { CaretDown, Check } from '@phosphor-icons/react';
import { BottomSheet } from './BottomSheet';

export interface TaksaSelectOption {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  icon?: ReactNode;
}

interface TaksaSelectProps {
  id?: string;
  label?: string;
  sheetTitle?: string;
  sheetSubtitle?: string;
  value: string;
  options: TaksaSelectOption[];
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

/**
 * Custom mobile-first Top-Layer sheet selector that avoids OS WebView `<select>` dialog bugs
 * while staying consistent with Taksa's dark surface cards and smooth GPU transitions.
 */
export function TaksaSelect({
  id,
  label,
  sheetTitle,
  sheetSubtitle,
  value,
  options,
  onChange,
  disabled = false,
  placeholder = 'Pilih opsi',
  ariaLabel,
  className = '',
}: TaksaSelectProps) {
  const [open, setOpen] = useState(false);
  const current = options.find((opt) => opt.value === value);

  return (
    <>
      <button
        id={id}
        type="button"
        disabled={disabled || options.length === 0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel ?? (label ? `${label}: ${current?.label ?? placeholder}` : current?.label ?? placeholder)}
        onClick={() => setOpen(true)}
        className={`w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-left flex items-center justify-between gap-2 text-sm text-ink hover:border-[#8538FD]/50 active:scale-[0.99] disabled:opacity-55 transition-[border-color,transform,opacity] duration-150 ease-[var(--ease-taksa)] ${className}`.trim()}
      >
        <span className="flex items-center gap-2 min-w-0">
          {current?.badge ? (
            <span className="taksa-num px-1.5 py-0.5 rounded-md bg-surface text-[11px] font-semibold text-primary shrink-0">
              {current.badge}
            </span>
          ) : current?.icon ? (
            <span className="shrink-0 text-primary">{current.icon}</span>
          ) : null}
          <span className={`truncate ${current ? 'text-ink' : 'text-muted'}`}>
            {current?.label ?? placeholder}
          </span>
        </span>
        <CaretDown
          size={15}
          weight="bold"
          aria-hidden="true"
          className={`text-muted shrink-0 transition-transform duration-200 ease-[var(--ease-taksa)] ${
            open ? 'rotate-180 text-primary' : ''
          }`}
        />
      </button>

      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title={sheetTitle ?? label ?? 'Pilih Opsi'}
        subtitle={sheetSubtitle}
      >
        <div role="listbox" aria-label={sheetTitle ?? label ?? 'Pilihan'} className="flex flex-col gap-2">
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left active:scale-[0.985] transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-taksa)] ${
                  selected
                    ? 'bg-[#8538FD]/14 border-[#8538FD] text-ink'
                    : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-ink hover:border-[#8538FD]/45'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {opt.badge || opt.icon ? (
                    <span
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                        selected ? 'bg-[#8538FD]/20 text-primary' : 'bg-surface text-muted'
                      }`}
                    >
                      {opt.badge ? (
                        <span className="taksa-num text-xs font-semibold">{opt.badge}</span>
                      ) : (
                        opt.icon
                      )}
                    </span>
                  ) : null}
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate text-ink">{opt.label}</p>
                    {opt.description ? (
                      <p className="taksa-num text-xs text-muted truncate mt-0.5">{opt.description}</p>
                    ) : null}
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-[background-color,transform] duration-150 ${
                    selected
                      ? 'bg-[#8538FD] text-white scale-100'
                      : 'border border-[var(--taksa-border-subtle)] text-transparent scale-90'
                  }`}
                >
                  <Check size={13} weight="bold" />
                </span>
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </>
  );
}
