import type { TaksaSelectOption } from '../components/ui/TaksaSelect';

export const BOOK_CURRENCY_OPTIONS: TaksaSelectOption[] = [
  { value: 'IDR', label: 'IDR (Rp)', badge: 'Rp', description: 'Rupiah Indonesia' },
  { value: 'USD', label: 'USD ($)', badge: '$', description: 'Dolar Amerika Serikat' },
  { value: 'SGD', label: 'SGD (S$)', badge: 'S$', description: 'Dolar Singapura' },
  { value: 'MYR', label: 'MYR (RM)', badge: 'RM', description: 'Ringgit Malaysia' },
  { value: 'EUR', label: 'EUR (€)', badge: '€', description: 'Euro' },
];

export const BOOK_ICON_OPTIONS = [
  { id: 'Briefcase', label: 'Usaha' },
  { id: 'Wallet', label: 'Pribadi' },
  { id: 'Home', label: 'Keluarga' },
  { id: 'Store', label: 'Toko' },
  { id: 'PiggyBank', label: 'Tabungan' },
  { id: 'Laptop', label: 'Proyek' },
  { id: 'Tag', label: 'Lainnya' },
] as const;
