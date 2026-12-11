import {
  ArrowsLeftRight,
  Bank,
  Briefcase,
  Car,
  CreditCard,
  DeviceMobile,
  FilmStrip,
  ForkKnife,
  Gift,
  Heartbeat,
  House,
  Laptop,
  Money,
  PiggyBank,
  Receipt,
  ShoppingBag,
  Storefront,
  Tag,
  Target,
  Wallet,
  type Icon as PhosphorIcon,
  type IconWeight,
} from '@phosphor-icons/react';

const ICON_MAP: Record<string, PhosphorIcon> = {
  ArrowLeftRight: ArrowsLeftRight,
  Banknote: Money,
  Briefcase,
  Car,
  CreditCard,
  Film: FilmStrip,
  Gift,
  HeartPulse: Heartbeat,
  Home: House,
  Landmark: Bank,
  Laptop,
  PiggyBank,
  Receipt,
  ShoppingBag,
  Smartphone: DeviceMobile,
  Store: Storefront,
  Tag,
  Target,
  Utensils: ForkKnife,
  Wallet,
};

export const AVAILABLE_ICON_NAMES = Object.keys(ICON_MAP);

interface CategoryIconProps {
  name: string;
  size?: number;
  className?: string;
  color?: string;
  weight?: IconWeight;
}

export function CategoryIcon({
  name,
  size = 18,
  className = '',
  color,
  weight = 'duotone',
}: CategoryIconProps) {
  const Icon = ICON_MAP[name] ?? Tag;
  return (
    <Icon
      size={size}
      weight={weight}
      className={className}
      style={color ? { color } : undefined}
      aria-hidden="true"
    />
  );
}
