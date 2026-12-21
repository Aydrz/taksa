import { Check, TrendUp, WifiHigh } from '@phosphor-icons/react';
import { formatGoldGrams, GOLD_PURITY_LABEL, isGold24kWallet } from '../../data/goldValuation';
import { resolveWalletProvider } from '../../data/walletProviders';
import type { Wallet, WalletType } from '../../types/finance';
import { ProviderLogo } from './ProviderLogo';

const WALLET_TYPE_LABEL: Record<WalletType, string> = {
  cash: 'Tunai',
  bank: 'Rekening Bank',
  ewallet: 'E-Wallet',
  savings: 'Tabungan',
  investment: 'Investasi & Emas',
  other: 'Lainnya',
};

interface WalletCardVisualProps {
  wallet: Wallet;
  bookName?: string;
  index?: number;
  masked?: boolean;
}

export function WalletCardVisual({
  wallet,
  bookName = 'Pribadi',
  index = 0,
  masked = false,
}: WalletCardVisualProps) {
  const provider = resolveWalletProvider(wallet);
  const digits = wallet.lastFour ? wallet.lastFour.padStart(4, '0') : String(index + 1).padStart(4, '0');
  const isInvestment = wallet.type === 'investment' || provider?.group === 'invest';
  const isGold24k = isGold24kWallet(wallet);

  const cardBackground = provider
    ? provider.cardBackground
    : `radial-gradient(circle at 12% 88%, ${wallet.color}E8 0%, ${wallet.color}70 34%, rgba(20, 14, 42, 0.55) 64%, rgba(11, 10, 17, 0) 86%), linear-gradient(145deg, #120e21 0%, #0b0a11 58%, #161028 100%)`;

  const cardShadow = provider
    ? `inset 0 1px 0 rgba(255, 255, 255, 0.2), 0 20px 44px ${provider.glowColor}`
    : 'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 20px 44px rgba(0, 0, 0, 0.55)';

  return (
    <div
      className="w-full aspect-[1.62/1] min-h-[202px] rounded-[24px] p-5 pt-6 text-white relative overflow-hidden flex flex-col justify-between border border-white/14"
      style={{
        backgroundColor: '#0B0A11',
        backgroundImage: cardBackground,
        boxShadow: cardShadow,
      }}
    >
      {/* One-shot metallic light reflection sweep on card mount/switch */}
      <span aria-hidden="true" className="taksa-card-glint pointer-events-none" />

      {/* Subtle Behance etched concentric arcs */}
      <svg
        viewBox="0 0 340 210"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-55"
        aria-hidden="true"
      >
        <circle cx="88" cy="188" r="76" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <circle cx="88" cy="188" r="126" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
        <circle cx="88" cy="188" r="176" fill="none" stroke="rgba(255,255,255,0.045)" strokeWidth="1" />
      </svg>

      {/* Top-Center Notched "Aktif" Pill (Behance Card Management exact cutout) */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 px-4 py-1 rounded-b-2xl bg-[#000000]/92 border-x border-b border-white/12 inline-flex items-center gap-1.5 text-[11px] font-medium text-white/95 z-10">
        <Check size={12} weight="bold" style={{ color: provider?.accentColor ?? '#B894FF' }} aria-hidden="true" />
        Aktif
      </div>

      {/* Top Row: Wallet Name on left + Official Authentic Bank/E-Wallet Logo on right */}
      <div className="relative z-10 flex items-center justify-between gap-3 pt-2">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.14em] text-white/75 truncate">
            {provider ? provider.name : WALLET_TYPE_LABEL[wallet.type]}
          </p>
          <p className="text-[15px] font-semibold text-white truncate mt-0.5">{wallet.name}</p>
        </div>
        <div className="shrink-0">
          {wallet.customLogoDataUrl ? (
            <span className="w-10 h-10 rounded-xl bg-white/95 p-1 flex items-center justify-center overflow-hidden shadow-[0_4px_14px_rgba(0,0,0,0.22)]">
              <img
                src={wallet.customLogoDataUrl}
                alt={`Logo ${wallet.name}`}
                className="w-full h-full object-contain rounded-lg"
              />
            </span>
          ) : (
            <ProviderLogo providerId={provider?.id} variant="wordmark" />
          )}
        </div>
      </div>

      {/* Middle Row: Refined Metallic Chip / Investment Ring / Contactless + Masked Digits */}
      <div className="relative z-10 my-2 flex items-center gap-2.5">
        {isInvestment ? (
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-full bg-white/14 border border-white/22 flex items-center justify-center shrink-0"
          >
            <TrendUp size={15} weight="bold" style={{ color: provider?.accentColor ?? '#6EF0B0' }} />
          </span>
        ) : provider === null || provider.isCardChip ? (
          <span
            aria-hidden="true"
            className="w-9 h-6 rounded-[6px] border border-white/30 bg-white/10 grid grid-cols-3 gap-[1px] p-1 backdrop-blur-xs shrink-0"
          >
            <span className="border-r border-white/25" />
            <span className="border-r border-white/25" />
            <span />
          </span>
        ) : (
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-full bg-white/14 border border-white/20 flex items-center justify-center shrink-0"
          >
            <WifiHigh size={15} weight="bold" className="rotate-90 text-white/90" />
          </span>
        )}

        <p
          className={`taksa-num text-sm sm:text-[15.5px] font-medium text-white/92 truncate ${
            isGold24k ? 'tracking-[0.04em]' : 'tracking-[0.18em]'
          }`}
        >
          {isGold24k
            ? `${formatGoldGrams(wallet.goldGrams!, masked)} · ${GOLD_PURITY_LABEL}`
            : wallet.type === 'cash' && !wallet.lastFour
              ? 'DOMPET TUNAI'
              : isInvestment && !wallet.lastFour
                ? 'PORTOFOLIO ASET'
                : `•••• •••• •••• ${digits}`}
        </p>
      </div>

      {/* Bottom Row: Book Pill + Real Official Network SVG (GPN / VISA / Mastercard / QRIS) */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="rounded-lg bg-black/26 border border-white/14 px-2.5 py-1 text-[11px] font-normal text-white/92 backdrop-blur-xs">
          Buku {bookName}
        </span>

        {provider?.networkLogoSrc ? (
          <span className="inline-flex items-center justify-center h-6 min-w-[34px] px-2 py-0.5 rounded-md bg-white/95 shadow-xs">
            <img
              src={provider.networkLogoSrc}
              alt={provider.networkLabel}
              loading="lazy"
              decoding="async"
              className="block h-[16px] w-auto max-w-[52px] object-contain"
            />
          </span>
        ) : (
          <span className="text-[10px] font-semibold tracking-[0.14em] text-white/85 uppercase">
            {isGold24k
              ? 'EMAS 24K · 99,9%'
              : provider
                ? provider.networkLabel
                : WALLET_TYPE_LABEL[wallet.type]}
          </span>
        )}
      </div>
    </div>
  );
}
