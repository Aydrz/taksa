import { Money } from '@phosphor-icons/react';
import { getWalletProviderById } from '../../data/walletProviders';
import { TaksaMark } from '../ui/TaksaMark';

interface ProviderLogoProps {
  providerId?: string | null;
  variant?: 'wordmark' | 'badge';
  size?: number;
}

/**
 * Renders genuine official SVG/PNG logos and favicons bundled locally in public/logos/
 * so every bank, e-wallet, and investment brand displays authentically 100% offline.
 */
export function ProviderLogo({ providerId, variant = 'wordmark', size = 24 }: ProviderLogoProps) {
  const provider = getWalletProviderById(providerId);

  if (!provider || provider.id === 'cash' || !provider.logoSrc) {
    if (provider?.id === 'cash') {
      if (variant === 'badge') {
        return <Money size={Math.round(size * 0.68)} weight="duotone" className="text-[#0E6E49]" aria-hidden="true" />;
      }
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/14 border border-white/20 text-[11.5px] font-semibold tracking-wider text-white">
          <Money size={15} weight="duotone" className="text-[#6EF0B0]" aria-hidden="true" />
          TUNAI
        </span>
      );
    }
    return <TaksaMark size={variant === 'badge' ? Math.round(size * 0.65) : 24} monochrome className={variant === 'badge' ? 'text-ink' : 'text-white'} />;
  }

  if (variant === 'badge') {
    const src = provider.badgeSrc ?? provider.logoSrc;
    const isFullBleed = Boolean(provider.badgeFullBleed ?? provider.isSquareIcon);
    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        className={isFullBleed ? 'w-full h-full object-cover' : 'w-full h-full object-contain'}
      />
    );
  }

  // Card header authentic brand lockup pill (high-contrast pearl white pill holding official full-color SVG/PNG)
  if (provider.isSquareIcon) {
    return (
      <span className="inline-flex items-center gap-2 rounded-xl bg-white/96 pl-1 pr-2.5 py-1 shadow-[0_4px_14px_rgba(0,0,0,0.22)]">
        <span className="w-6 h-6 rounded-lg overflow-hidden shrink-0">
          <img
            src={provider.logoSrc}
            alt={provider.name}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        </span>
        <span className="text-[12px] font-bold tracking-tight text-[#121218] leading-none">
          {provider.shortName}
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center justify-center h-8 min-w-[44px] max-w-[122px] px-2.5 py-1.5 rounded-xl bg-white/96 shadow-[0_4px_14px_rgba(0,0,0,0.22)]">
      <img
        src={provider.logoSrc}
        alt={provider.name}
        loading="lazy"
        decoding="async"
        className="block h-[20px] w-auto max-w-[96px] object-contain"
      />
    </span>
  );
}
