import { resolveWalletProvider } from '../../data/walletProviders';
import type { Wallet } from '../../types/finance';
import { CategoryIcon } from '../ui/CategoryIcon';
import { ProviderLogo } from './ProviderLogo';

interface WalletAvatarProps {
  wallet?: Pick<Wallet, 'name' | 'type' | 'color' | 'icon' | 'provider' | 'customLogoDataUrl'> | null;
  size?: 'sm' | 'md' | 'lg';
}

export function WalletAvatar({ wallet, size = 'md' }: WalletAvatarProps) {
  const provider = wallet ? resolveWalletProvider(wallet) : null;

  const boxClass =
    size === 'sm'
      ? 'w-5 h-5'
      : size === 'lg'
        ? 'w-[52px] h-[52px]'
        : 'w-11 h-11';

  const padClass =
    size === 'sm'
      ? 'p-[2px]'
      : size === 'lg'
        ? 'p-2'
        : 'p-1.5';

  const logoSize = size === 'sm' ? 14 : size === 'lg' ? 32 : 24;
  const iconSize = size === 'sm' ? 12 : size === 'lg' ? 20 : 17;

  if (wallet?.customLogoDataUrl) {
    return (
      <span
        className={`${boxClass} ${padClass} rounded-full flex items-center justify-center shrink-0 bg-white border border-black/8 overflow-hidden shadow-sm`}
      >
        <img
          src={wallet.customLogoDataUrl}
          alt=""
          aria-hidden="true"
          className="w-full h-full object-contain rounded-full"
        />
      </span>
    );
  }

  if (provider && provider.logoSrc) {
    const isFullBleed = Boolean(provider.badgeFullBleed ?? provider.isSquareIcon);
    return (
      <span
        className={`${boxClass} ${isFullBleed ? '' : padClass} rounded-full flex items-center justify-center shrink-0 bg-white border border-black/8 overflow-hidden shadow-[0_4px_14px_rgba(0,0,0,0.28)]`}
      >
        <ProviderLogo providerId={provider.id} variant="badge" size={logoSize} />
      </span>
    );
  }

  if (provider?.id === 'cash') {
    return (
      <span
        className={`${boxClass} rounded-full flex items-center justify-center shrink-0 bg-[#E6FBF1] border border-[#39D98A]/35 shadow-sm`}
      >
        <ProviderLogo providerId="cash" variant="badge" size={logoSize} />
      </span>
    );
  }

  const color = wallet?.color ?? '#9C74FD';
  return (
    <span
      className={`${boxClass} rounded-full bg-[var(--taksa-well-bg)] border border-[var(--taksa-border-subtle)] flex items-center justify-center shrink-0`}
      style={{
        backgroundImage: `radial-gradient(circle at 30% 25%, ${color}28 0%, transparent 72%)`,
      }}
    >
      <CategoryIcon name={wallet?.icon ?? 'Wallet'} size={iconSize} color={color} />
    </span>
  );
}
