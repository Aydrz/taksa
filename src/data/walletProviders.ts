import type { Wallet, WalletType } from '../types/finance';

export type ProviderGroup = 'bank' | 'digital' | 'ewallet' | 'invest' | 'cash';

export interface WalletProviderSpec {
  id: string;
  name: string;
  shortName: string;
  group: ProviderGroup;
  defaultWalletType: WalletType;
  accentColor: string;
  cardBackground: string;
  glowColor: string;
  networkLabel: string;
  networkLogoSrc?: string;
  logoSrc?: string;
  badgeSrc?: string;
  /** True when the official logoSrc is a square icon (needs paired text label on card header pill). */
  isSquareIcon?: boolean;
  /** True when the circular badgeSrc fills edge-to-edge without inner white padding. */
  badgeFullBleed?: boolean;
  isCardChip: boolean;
  keywords: string[];
}

export const WALLET_PROVIDERS: WalletProviderSpec[] = [
  {
    id: 'bni',
    name: 'Bank BNI',
    shortName: 'BNI',
    group: 'bank',
    defaultWalletType: 'bank',
    accentColor: '#F15A23',
    cardBackground:
      'radial-gradient(circle at 14% 92%, rgba(241, 90, 35, 0.85) 0%, rgba(241, 90, 35, 0.24) 34%, transparent 62%), radial-gradient(circle at 86% 12%, rgba(0, 165, 181, 0.48) 0%, transparent 56%), linear-gradient(138deg, #003840 0%, #005E6B 52%, #004652 100%)',
    glowColor: 'rgba(0, 126, 140, 0.36)',
    networkLabel: 'GPN · DEBIT',
    networkLogoSrc: '/logos/networks/gpn.svg',
    logoSrc: '/logos/providers/bni.svg',
    badgeSrc: '/logos/badges/bni.png',
    badgeFullBleed: true,
    isCardChip: true,
    keywords: ['bni', 'taplus', 'wondr'],
  },
  {
    id: 'bri',
    name: 'Bank BRI',
    shortName: 'BRI',
    group: 'bank',
    defaultWalletType: 'bank',
    accentColor: '#00529C',
    cardBackground:
      'radial-gradient(circle at 12% 90%, rgba(243, 111, 33, 0.78) 0%, rgba(243, 111, 33, 0.2) 32%, transparent 58%), radial-gradient(circle at 88% 15%, rgba(42, 138, 224, 0.55) 0%, transparent 58%), linear-gradient(138deg, #002954 0%, #004E96 54%, #003970 100%)',
    glowColor: 'rgba(0, 82, 156, 0.4)',
    networkLabel: 'BRITAMA · GPN',
    networkLogoSrc: '/logos/networks/gpn.svg',
    logoSrc: '/logos/providers/bri.svg',
    badgeSrc: '/logos/providers/bri-badge.svg',
    isCardChip: true,
    keywords: ['bri', 'brimo', 'britama', 'simpedes'],
  },
  {
    id: 'bca',
    name: 'Bank BCA',
    shortName: 'BCA',
    group: 'bank',
    defaultWalletType: 'bank',
    accentColor: '#0060AF',
    cardBackground:
      'radial-gradient(circle at 85% 18%, rgba(56, 158, 245, 0.55) 0%, transparent 58%), radial-gradient(circle at 16% 88%, rgba(0, 114, 206, 0.85) 0%, transparent 60%), linear-gradient(140deg, #00234A 0%, #004A8F 52%, #00356B 100%)',
    glowColor: 'rgba(0, 96, 175, 0.4)',
    networkLabel: 'PASPOR · MASTERCARD',
    networkLogoSrc: '/logos/networks/mastercard.svg',
    logoSrc: '/logos/providers/bca.svg',
    badgeSrc: '/logos/badges/bca.png',
    badgeFullBleed: true,
    isCardChip: true,
    keywords: ['bca', 'tahapan', 'paspor'],
  },
  {
    id: 'mandiri',
    name: 'Bank Mandiri',
    shortName: 'Mandiri',
    group: 'bank',
    defaultWalletType: 'bank',
    accentColor: '#FFB700',
    cardBackground:
      'radial-gradient(circle at 14% 92%, rgba(255, 183, 0, 0.62) 0%, rgba(255, 183, 0, 0.16) 34%, transparent 60%), radial-gradient(circle at 86% 14%, rgba(26, 117, 210, 0.45) 0%, transparent 54%), linear-gradient(138deg, #001D3D 0%, #003770 55%, #00264F 100%)',
    glowColor: 'rgba(0, 61, 121, 0.4)',
    networkLabel: 'LIVIN · VISA',
    networkLogoSrc: '/logos/networks/visa.svg',
    logoSrc: '/logos/providers/mandiri.svg',
    badgeSrc: '/logos/providers/mandiri.svg',
    isCardChip: true,
    keywords: ['mandiri', 'livin'],
  },
  {
    id: 'bsi',
    name: 'Bank BSI',
    shortName: 'BSI',
    group: 'bank',
    defaultWalletType: 'bank',
    accentColor: '#00A39D',
    cardBackground:
      'radial-gradient(circle at 16% 90%, rgba(247, 148, 29, 0.65) 0%, rgba(247, 148, 29, 0.18) 32%, transparent 58%), radial-gradient(circle at 88% 12%, rgba(0, 198, 189, 0.48) 0%, transparent 56%), linear-gradient(138deg, #004240 0%, #007570 54%, #005854 100%)',
    glowColor: 'rgba(0, 163, 157, 0.36)',
    networkLabel: 'SYARIAH · GPN',
    networkLogoSrc: '/logos/networks/gpn.svg',
    logoSrc: '/logos/providers/bsi.svg',
    badgeSrc: '/logos/providers/bsi.svg',
    isCardChip: true,
    keywords: ['bsi', 'syariah indonesia', 'byond'],
  },
  {
    id: 'cimb',
    name: 'CIMB Niaga',
    shortName: 'CIMB',
    group: 'bank',
    defaultWalletType: 'bank',
    accentColor: '#C8102E',
    cardBackground:
      'radial-gradient(circle at 14% 88%, rgba(224, 24, 56, 0.85) 0%, rgba(168, 12, 36, 0.35) 36%, transparent 64%), linear-gradient(138deg, #2B0308 0%, #6D0816 54%, #45050D 100%)',
    glowColor: 'rgba(200, 16, 46, 0.36)',
    networkLabel: 'OCTO · MASTERCARD',
    networkLogoSrc: '/logos/networks/mastercard.svg',
    logoSrc: '/logos/providers/cimb.svg',
    badgeSrc: '/logos/providers/cimb.svg',
    isCardChip: true,
    keywords: ['cimb', 'niaga', 'octo'],
  },
  {
    id: 'btn',
    name: 'Bank BTN',
    shortName: 'BTN',
    group: 'bank',
    defaultWalletType: 'bank',
    accentColor: '#1B55B5',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(247, 198, 0, 0.56) 0%, transparent 52%), radial-gradient(circle at 86% 14%, rgba(58, 125, 240, 0.52) 0%, transparent 56%), linear-gradient(138deg, #071F4A 0%, #123D85 56%, #0B2B63 100%)',
    glowColor: 'rgba(27, 85, 181, 0.36)',
    networkLabel: 'BALE · GPN',
    networkLogoSrc: '/logos/networks/gpn.svg',
    logoSrc: '/logos/providers/btn.svg',
    badgeSrc: '/logos/providers/btn.svg',
    isCardChip: true,
    keywords: ['btn', 'batara'],
  },
  {
    id: 'danamon',
    name: 'Bank Danamon',
    shortName: 'Danamon',
    group: 'bank',
    defaultWalletType: 'bank',
    accentColor: '#F58220',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(245, 130, 32, 0.72) 0%, rgba(168, 92, 12, 0.28) 38%, transparent 64%), linear-gradient(138deg, #2B1703 0%, #6B3C06 54%, #452604 100%)',
    glowColor: 'rgba(245, 130, 32, 0.34)',
    networkLabel: 'D-BANK · GPN',
    networkLogoSrc: '/logos/networks/gpn.svg',
    logoSrc: '/logos/providers/danamon.svg',
    badgeSrc: '/logos/badges/danamon.png',
    isCardChip: true,
    keywords: ['danamon', 'd-bank'],
  },
  {
    id: 'permata',
    name: 'Permata Bank',
    shortName: 'Permata',
    group: 'bank',
    defaultWalletType: 'bank',
    accentColor: '#7AC143',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(122, 193, 67, 0.62) 0%, transparent 56%), radial-gradient(circle at 86% 14%, rgba(56, 152, 48, 0.45) 0%, transparent 56%), linear-gradient(138deg, #0D2409 0%, #245718 55%, #163B0F 100%)',
    glowColor: 'rgba(122, 193, 67, 0.34)',
    networkLabel: 'PERMATA · VISA',
    networkLogoSrc: '/logos/networks/visa.svg',
    logoSrc: '/logos/providers/permata.svg',
    badgeSrc: '/logos/badges/permata.png',
    isCardChip: true,
    keywords: ['permata'],
  },
  {
    id: 'ocbc',
    name: 'Bank OCBC',
    shortName: 'OCBC',
    group: 'bank',
    defaultWalletType: 'bank',
    accentColor: '#E11B22',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(225, 27, 34, 0.78) 0%, rgba(145, 14, 22, 0.3) 38%, transparent 64%), linear-gradient(138deg, #300508 0%, #780D14 54%, #4F080D 100%)',
    glowColor: 'rgba(225, 27, 34, 0.36)',
    networkLabel: 'NYALA · MASTERCARD',
    networkLogoSrc: '/logos/networks/mastercard.svg',
    logoSrc: '/logos/providers/ocbc.svg',
    badgeSrc: '/logos/providers/ocbc.svg',
    isCardChip: true,
    keywords: ['ocbc', 'nisp', 'nyala'],
  },
  {
    id: 'bjb',
    name: 'Bank BJB',
    shortName: 'BJB',
    group: 'bank',
    defaultWalletType: 'bank',
    accentColor: '#1976D2',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(244, 180, 26, 0.56) 0%, transparent 52%), radial-gradient(circle at 86% 14%, rgba(45, 156, 240, 0.52) 0%, transparent 56%), linear-gradient(138deg, #052242 0%, #0D4D8C 54%, #083563 100%)',
    glowColor: 'rgba(25, 118, 210, 0.36)',
    networkLabel: 'BPD · GPN',
    networkLogoSrc: '/logos/networks/gpn.svg',
    logoSrc: '/logos/providers/bjb.svg',
    badgeSrc: '/logos/providers/bjb.svg',
    isCardChip: true,
    keywords: ['bjb', 'bank bjb', 'jabar'],
  },
  {
    id: 'bankkalsel',
    name: 'Bank Kalsel',
    shortName: 'Kalsel',
    group: 'bank',
    defaultWalletType: 'bank',
    accentColor: '#0E8A5F',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(232, 176, 36, 0.54) 0%, transparent 54%), radial-gradient(circle at 86% 16%, rgba(22, 168, 118, 0.5) 0%, transparent 56%), linear-gradient(138deg, #042E20 0%, #096144 55%, #064530 100%)',
    glowColor: 'rgba(14, 138, 95, 0.36)',
    networkLabel: 'BPD · GPN',
    networkLogoSrc: '/logos/networks/gpn.svg',
    logoSrc: '/logos/providers/bankkalsel.svg',
    badgeSrc: '/logos/providers/bankkalsel.svg',
    isCardChip: true,
    keywords: ['kalsel', 'bpd'],
  },
  {
    id: 'superbank',
    name: 'Superbank',
    shortName: 'Superbank',
    group: 'digital',
    defaultWalletType: 'bank',
    accentColor: '#B8F527',
    cardBackground:
      'radial-gradient(circle at 14% 92%, rgba(184, 245, 39, 0.42) 0%, rgba(44, 148, 92, 0.28) 38%, transparent 66%), radial-gradient(circle at 88% 12%, rgba(20, 118, 86, 0.45) 0%, transparent 56%), linear-gradient(140deg, #091311 0%, #102620 55%, #0B1915 100%)',
    glowColor: 'rgba(184, 245, 39, 0.26)',
    networkLabel: 'DIGITAL BANK',
    networkLogoSrc: '/logos/networks/qris.svg',
    logoSrc: '/logos/providers/superbank-wordmark.svg',
    badgeSrc: '/logos/providers/superbank.svg',
    isCardChip: true,
    keywords: ['superbank', 'super bank'],
  },
  {
    id: 'jago',
    name: 'Bank Jago',
    shortName: 'Jago',
    group: 'digital',
    defaultWalletType: 'bank',
    accentColor: '#F5A623',
    cardBackground:
      'radial-gradient(circle at 14% 88%, rgba(245, 166, 35, 0.72) 0%, rgba(186, 104, 10, 0.34) 38%, transparent 66%), linear-gradient(138deg, #1E1103 0%, #5C3304 54%, #381F03 100%)',
    glowColor: 'rgba(245, 166, 35, 0.34)',
    networkLabel: 'KANTONG · VISA',
    networkLogoSrc: '/logos/networks/visa.svg',
    logoSrc: '/logos/providers/jago.svg',
    badgeSrc: '/logos/badges/jago.png',
    badgeFullBleed: true,
    isCardChip: true,
    keywords: ['jago', 'kantong jago'],
  },
  {
    id: 'seabank',
    name: 'SeaBank',
    shortName: 'SeaBank',
    group: 'digital',
    defaultWalletType: 'bank',
    accentColor: '#FF6A00',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(255, 122, 24, 0.85) 0%, rgba(217, 74, 10, 0.34) 38%, transparent 66%), linear-gradient(138deg, #4A1400 0%, #A83504 54%, #7A2402 100%)',
    glowColor: 'rgba(255, 106, 0, 0.36)',
    networkLabel: 'DIGITAL BANK',
    networkLogoSrc: '/logos/networks/qris.svg',
    logoSrc: '/logos/providers/seabank.svg',
    badgeSrc: '/logos/badges/seabank.png',
    isCardChip: true,
    keywords: ['seabank', 'sea bank'],
  },
  {
    id: 'blu',
    name: 'blu by BCA Digital',
    shortName: 'blu',
    group: 'digital',
    defaultWalletType: 'bank',
    accentColor: '#00A3D6',
    cardBackground:
      'radial-gradient(circle at 16% 88%, rgba(56, 209, 245, 0.62) 0%, transparent 56%), radial-gradient(circle at 86% 12%, rgba(0, 163, 214, 0.56) 0%, transparent 56%), linear-gradient(138deg, #00354D 0%, #006D94 54%, #004E6E 100%)',
    glowColor: 'rgba(0, 163, 214, 0.36)',
    networkLabel: 'BCA DIGITAL · MASTERCARD',
    networkLogoSrc: '/logos/networks/mastercard.svg',
    logoSrc: '/logos/providers/blu.svg',
    badgeSrc: '/logos/badges/blu.png',
    badgeFullBleed: true,
    isCardChip: true,
    keywords: ['blu', 'bca digital'],
  },
  {
    id: 'jenius',
    name: 'Jenius',
    shortName: 'Jenius',
    group: 'digital',
    defaultWalletType: 'bank',
    accentColor: '#0093DD',
    cardBackground:
      'radial-gradient(circle at 84% 16%, rgba(72, 202, 255, 0.55) 0%, transparent 58%), radial-gradient(circle at 16% 88%, rgba(0, 134, 214, 0.78) 0%, transparent 60%), linear-gradient(138deg, #00355E 0%, #006AA8 55%, #004B7A 100%)',
    glowColor: 'rgba(0, 147, 221, 0.36)',
    networkLabel: 'M-CARD · VISA',
    networkLogoSrc: '/logos/networks/visa.svg',
    logoSrc: '/logos/providers/jenius.svg',
    badgeSrc: '/logos/badges/jenius.png',
    badgeFullBleed: true,
    isCardChip: true,
    keywords: ['jenius', 'btpn', 'smbc'],
  },
  {
    id: 'neobank',
    name: 'Bank Neo (BNC)',
    shortName: 'Neo',
    group: 'digital',
    defaultWalletType: 'bank',
    accentColor: '#FFD100',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(255, 209, 0, 0.45) 0%, rgba(168, 132, 0, 0.2) 36%, transparent 62%), linear-gradient(140deg, #14120A 0%, #2E270C 56%, #1B180B 100%)',
    glowColor: 'rgba(255, 209, 0, 0.26)',
    networkLabel: 'BNC DIGITAL',
    networkLogoSrc: '/logos/networks/qris.svg',
    logoSrc: '/logos/providers/neobank.svg',
    badgeSrc: '/logos/providers/neobank.svg',
    isCardChip: true,
    keywords: ['neo', 'neobank', 'bnc'],
  },
  {
    id: 'allobank',
    name: 'Allo Bank',
    shortName: 'Allo',
    group: 'digital',
    defaultWalletType: 'bank',
    accentColor: '#9C4DFF',
    cardBackground:
      'radial-gradient(circle at 14% 88%, rgba(224, 58, 168, 0.68) 0%, transparent 56%), radial-gradient(circle at 88% 14%, rgba(64, 201, 255, 0.42) 0%, transparent 54%), linear-gradient(138deg, #1F0B3A 0%, #4E1B87 54%, #311059 100%)',
    glowColor: 'rgba(156, 77, 255, 0.36)',
    networkLabel: 'ALLO PRIME',
    networkLogoSrc: '/logos/networks/qris.svg',
    logoSrc: '/logos/providers/allobank.svg',
    badgeSrc: '/logos/providers/allobank.svg',
    isCardChip: true,
    keywords: ['allo', 'allobank'],
  },
  {
    id: 'krom',
    name: 'Krom Bank',
    shortName: 'Krom',
    group: 'digital',
    defaultWalletType: 'bank',
    accentColor: '#F5C451',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(245, 196, 81, 0.46) 0%, rgba(163, 122, 34, 0.2) 36%, transparent 64%), linear-gradient(140deg, #141210 0%, #2B241A 55%, #1A1611 100%)',
    glowColor: 'rgba(245, 196, 81, 0.26)',
    networkLabel: 'KROM DIGITAL',
    networkLogoSrc: '/logos/networks/qris.svg',
    logoSrc: '/logos/providers/krom.svg',
    badgeSrc: '/logos/providers/krom.svg',
    isCardChip: true,
    keywords: ['krom', 'krom bank'],
  },
  {
    id: 'gopay',
    name: 'GoPay',
    shortName: 'GoPay',
    group: 'ewallet',
    defaultWalletType: 'ewallet',
    accentColor: '#00AED6',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(0, 214, 152, 0.48) 0%, transparent 54%), radial-gradient(circle at 86% 16%, rgba(0, 194, 238, 0.65) 0%, transparent 58%), linear-gradient(138deg, #003A4F 0%, #007494 54%, #00526B 100%)',
    glowColor: 'rgba(0, 174, 214, 0.38)',
    networkLabel: 'E-WALLET · QRIS',
    networkLogoSrc: '/logos/networks/qris.svg',
    logoSrc: '/logos/providers/gopay.svg',
    badgeSrc: '/logos/providers/gopay-badge.svg',
    isCardChip: false,
    keywords: ['gopay', 'go-pay', 'gojek'],
  },
  {
    id: 'dana',
    name: 'DANA',
    shortName: 'DANA',
    group: 'ewallet',
    defaultWalletType: 'ewallet',
    accentColor: '#118EEA',
    cardBackground:
      'radial-gradient(circle at 84% 16%, rgba(92, 198, 255, 0.62) 0%, transparent 58%), radial-gradient(circle at 14% 90%, rgba(17, 142, 234, 0.85) 0%, transparent 60%), linear-gradient(138deg, #053A6E 0%, #0D6EC0 54%, #085191 100%)',
    glowColor: 'rgba(17, 142, 234, 0.38)',
    networkLabel: 'DOMPET · QRIS',
    networkLogoSrc: '/logos/networks/qris.svg',
    logoSrc: '/logos/providers/dana.svg',
    badgeSrc: '/logos/badges/dana.png',
    badgeFullBleed: true,
    isCardChip: false,
    keywords: ['dana'],
  },
  {
    id: 'ovo',
    name: 'OVO',
    shortName: 'OVO',
    group: 'ewallet',
    defaultWalletType: 'ewallet',
    accentColor: '#7B52E8',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(138, 102, 255, 0.78) 0%, rgba(76, 52, 148, 0.36) 40%, transparent 66%), linear-gradient(138deg, #1E1045 0%, #442C87 54%, #2D1B61 100%)',
    glowColor: 'rgba(123, 82, 232, 0.38)',
    networkLabel: 'E-WALLET · QRIS',
    networkLogoSrc: '/logos/networks/qris.svg',
    logoSrc: '/logos/providers/ovo-wordmark.svg',
    badgeSrc: '/logos/providers/ovo.svg',
    isCardChip: false,
    keywords: ['ovo'],
  },
  {
    id: 'shopeepay',
    name: 'ShopeePay',
    shortName: 'ShopeePay',
    group: 'ewallet',
    defaultWalletType: 'ewallet',
    accentColor: '#EE4D2D',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(255, 102, 61, 0.82) 0%, rgba(238, 77, 45, 0.32) 38%, transparent 64%), linear-gradient(138deg, #591307 0%, #B83118 54%, #87200D 100%)',
    glowColor: 'rgba(238, 77, 45, 0.38)',
    networkLabel: 'E-WALLET · QRIS',
    networkLogoSrc: '/logos/networks/qris.svg',
    logoSrc: '/logos/providers/shopeepay.svg',
    badgeSrc: '/logos/badges/shopeepay.png',
    isCardChip: false,
    keywords: ['shopeepay', 'shopee', 'spay'],
  },
  {
    id: 'linkaja',
    name: 'LinkAja',
    shortName: 'LinkAja',
    group: 'ewallet',
    defaultWalletType: 'ewallet',
    accentColor: '#E82529',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(242, 60, 66, 0.8) 0%, transparent 58%), linear-gradient(138deg, #4D060A 0%, #A6121A 54%, #750B11 100%)',
    glowColor: 'rgba(232, 37, 41, 0.36)',
    networkLabel: 'E-WALLET · QRIS',
    networkLogoSrc: '/logos/networks/qris.svg',
    logoSrc: '/logos/providers/linkaja.svg',
    badgeSrc: '/logos/providers/linkaja.svg',
    isCardChip: false,
    keywords: ['linkaja', 'link aja'],
  },
  {
    id: 'astrapay',
    name: 'AstraPay',
    shortName: 'AstraPay',
    group: 'ewallet',
    defaultWalletType: 'ewallet',
    accentColor: '#1E88E5',
    cardBackground:
      'radial-gradient(circle at 85% 16%, rgba(66, 165, 245, 0.56) 0%, transparent 56%), radial-gradient(circle at 14% 90%, rgba(21, 101, 192, 0.82) 0%, transparent 60%), linear-gradient(138deg, #062547 0%, #0E4D92 54%, #093566 100%)',
    glowColor: 'rgba(30, 136, 229, 0.36)',
    networkLabel: 'E-WALLET · QRIS',
    networkLogoSrc: '/logos/networks/qris.svg',
    logoSrc: '/logos/providers/astrapay.svg',
    badgeSrc: '/logos/providers/astrapay.svg',
    isCardChip: false,
    keywords: ['astrapay', 'astra pay'],
  },
  {
    id: 'isaku',
    name: 'i.Saku',
    shortName: 'i.Saku',
    group: 'ewallet',
    defaultWalletType: 'ewallet',
    accentColor: '#0072CE',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(247, 198, 0, 0.52) 0%, transparent 50%), radial-gradient(circle at 85% 15%, rgba(0, 148, 242, 0.56) 0%, transparent 56%), linear-gradient(138deg, #04254A 0%, #074C8F 54%, #053566 100%)',
    glowColor: 'rgba(0, 114, 206, 0.36)',
    networkLabel: 'E-WALLET · QRIS',
    networkLogoSrc: '/logos/networks/qris.svg',
    logoSrc: '/logos/providers/isaku.svg',
    badgeSrc: '/logos/providers/isaku.svg',
    isCardChip: false,
    keywords: ['isaku', 'i.saku', 'indomaret'],
  },
  {
    id: 'flip',
    name: 'Flip',
    shortName: 'Flip',
    group: 'ewallet',
    defaultWalletType: 'ewallet',
    accentColor: '#FD6542',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(253, 101, 66, 0.82) 0%, rgba(201, 56, 26, 0.3) 38%, transparent 64%), linear-gradient(138deg, #4A1206 0%, #A63016 54%, #75200E 100%)',
    glowColor: 'rgba(253, 101, 66, 0.36)',
    networkLabel: 'TRANSFER · SALDO',
    networkLogoSrc: '/logos/networks/qris.svg',
    logoSrc: '/logos/providers/flip.svg',
    badgeSrc: '/logos/providers/flip.svg',
    isCardChip: false,
    keywords: ['flip'],
  },
  {
    id: 'bibit',
    name: 'Bibit',
    shortName: 'Bibit',
    group: 'invest',
    defaultWalletType: 'investment',
    accentColor: '#00B569',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(0, 198, 116, 0.65) 0%, rgba(0, 130, 74, 0.25) 38%, transparent 64%), radial-gradient(circle at 86% 14%, rgba(32, 214, 138, 0.36) 0%, transparent 54%), linear-gradient(138deg, #032B1B 0%, #00663B 54%, #024529 100%)',
    glowColor: 'rgba(0, 181, 105, 0.36)',
    networkLabel: 'REKSA DANA · SBN',
    logoSrc: '/logos/providers/bibit.svg',
    badgeSrc: '/logos/badges/bibit.png',
    isCardChip: false,
    keywords: ['bibit', 'reksa dana'],
  },
  {
    id: 'stockbit',
    name: 'Stockbit',
    shortName: 'Stockbit',
    group: 'invest',
    defaultWalletType: 'investment',
    accentColor: '#00AB6B',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(0, 196, 122, 0.54) 0%, rgba(12, 92, 60, 0.25) 38%, transparent 64%), linear-gradient(140deg, #06140E 0%, #0D3323 55%, #081F16 100%)',
    glowColor: 'rgba(0, 171, 107, 0.34)',
    networkLabel: 'SAHAM · RDN',
    logoSrc: '/logos/providers/stockbit.svg',
    badgeSrc: '/logos/badges/stockbit.png',
    badgeFullBleed: true,
    isCardChip: false,
    keywords: ['stockbit', 'rdn'],
  },
  {
    id: 'bareksa',
    name: 'Bareksa',
    shortName: 'Bareksa',
    group: 'invest',
    defaultWalletType: 'investment',
    accentColor: '#66BB6A',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(132, 204, 22, 0.52) 0%, transparent 54%), radial-gradient(circle at 86% 14%, rgba(34, 168, 114, 0.48) 0%, transparent 56%), linear-gradient(138deg, #082619 0%, #17593C 55%, #0E3D28 100%)',
    glowColor: 'rgba(102, 187, 106, 0.34)',
    networkLabel: 'INVESTASI · SBN',
    logoSrc: '/logos/providers/bareksa.png',
    badgeSrc: '/logos/providers/bareksa.png',
    isCardChip: false,
    keywords: ['bareksa'],
  },
  {
    id: 'ajaib',
    name: 'Ajaib',
    shortName: 'Ajaib',
    group: 'invest',
    defaultWalletType: 'investment',
    accentColor: '#2484FF',
    cardBackground:
      'radial-gradient(circle at 84% 16%, rgba(72, 178, 255, 0.56) 0%, transparent 56%), radial-gradient(circle at 14% 90%, rgba(28, 118, 245, 0.78) 0%, transparent 60%), linear-gradient(138deg, #06214D 0%, #0F4DA8 54%, #0A3473 100%)',
    glowColor: 'rgba(36, 132, 255, 0.38)',
    networkLabel: 'SAHAM · RDN',
    logoSrc: '/logos/providers/ajaib.png',
    badgeSrc: '/logos/providers/ajaib.png',
    isSquareIcon: true,
    isCardChip: false,
    keywords: ['ajaib'],
  },
  {
    id: 'emas24k',
    name: 'Emas 24K (99,9%)',
    shortName: 'Emas 24K',
    group: 'invest',
    defaultWalletType: 'investment',
    accentColor: '#F0B90B',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(240, 185, 11, 0.72) 0%, rgba(186, 134, 8, 0.3) 38%, transparent 64%), radial-gradient(circle at 86% 14%, rgba(255, 224, 130, 0.32) 0%, transparent 54%), linear-gradient(138deg, #241904 0%, #573C06 54%, #332204 100%)',
    glowColor: 'rgba(240, 185, 11, 0.36)',
    networkLabel: 'EMAS 24K · 99,9%',
    logoSrc: '/logos/providers/emas-24k.svg',
    badgeSrc: '/logos/providers/emas-24k.svg',
    isSquareIcon: true,
    badgeFullBleed: true,
    isCardChip: false,
    keywords: ['emas 24k', 'emas 99', 'logam mulia', 'antam', 'ubs', 'emas fisik', 'emas'],
  },
  {
    id: 'pegadaian',
    name: 'Pegadaian Emas',
    shortName: 'Pegadaian',
    group: 'invest',
    defaultWalletType: 'investment',
    accentColor: '#F0B90B',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(240, 185, 11, 0.62) 0%, rgba(168, 124, 6, 0.24) 36%, transparent 62%), radial-gradient(circle at 86% 14%, rgba(16, 152, 92, 0.46) 0%, transparent 56%), linear-gradient(138deg, #042415 0%, #0B5232 54%, #063821 100%)',
    glowColor: 'rgba(240, 185, 11, 0.32)',
    networkLabel: 'TABUNGAN EMAS',
    logoSrc: '/logos/providers/pegadaian.svg',
    badgeSrc: '/logos/providers/pegadaian.svg',
    isCardChip: false,
    keywords: ['pegadaian', 'emas', 'antam', 'logam mulia'],
  },
  {
    id: 'pluang',
    name: 'Pluang',
    shortName: 'Pluang',
    group: 'invest',
    defaultWalletType: 'investment',
    accentColor: '#5B6BFF',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(99, 114, 255, 0.72) 0%, rgba(46, 44, 138, 0.3) 38%, transparent 64%), linear-gradient(138deg, #0D0C29 0%, #232066 54%, #171547 100%)',
    glowColor: 'rgba(91, 107, 255, 0.36)',
    networkLabel: 'MULTI-ASET',
    logoSrc: '/logos/providers/pluang.png',
    badgeSrc: '/logos/badges/pluang.png',
    badgeFullBleed: true,
    isCardChip: false,
    keywords: ['pluang'],
  },
  {
    id: 'pintu',
    name: 'Pintu',
    shortName: 'Pintu',
    group: 'invest',
    defaultWalletType: 'investment',
    accentColor: '#3B82F6',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(59, 130, 246, 0.68) 0%, rgba(24, 58, 132, 0.28) 38%, transparent 64%), linear-gradient(138deg, #080E1E 0%, #152854 55%, #0D1936 100%)',
    glowColor: 'rgba(59, 130, 246, 0.36)',
    networkLabel: 'ASET DIGITAL',
    logoSrc: '/logos/providers/pintu.png',
    badgeSrc: '/logos/providers/pintu.png',
    isSquareIcon: true,
    isCardChip: false,
    keywords: ['pintu'],
  },
  {
    id: 'indodax',
    name: 'Indodax',
    shortName: 'Indodax',
    group: 'invest',
    defaultWalletType: 'investment',
    accentColor: '#169BF0',
    cardBackground:
      'radial-gradient(circle at 84% 16%, rgba(44, 178, 255, 0.56) 0%, transparent 56%), radial-gradient(circle at 14% 90%, rgba(16, 128, 214, 0.72) 0%, transparent 60%), linear-gradient(138deg, #051D36 0%, #0B4173 54%, #072B4D 100%)',
    glowColor: 'rgba(22, 155, 240, 0.36)',
    networkLabel: 'ASET DIGITAL',
    logoSrc: '/logos/providers/indodax.png',
    badgeSrc: '/logos/providers/indodax.png',
    isSquareIcon: true,
    isCardChip: false,
    keywords: ['indodax', 'kripto', 'crypto'],
  },
  {
    id: 'cash',
    name: 'Tunai / Kas',
    shortName: 'Tunai',
    group: 'cash',
    defaultWalletType: 'cash',
    accentColor: '#39D98A',
    cardBackground:
      'radial-gradient(circle at 14% 90%, rgba(57, 217, 138, 0.48) 0%, rgba(18, 115, 76, 0.24) 36%, transparent 62%), linear-gradient(138deg, #071A13 0%, #0E3B2A 54%, #09261C 100%)',
    glowColor: 'rgba(57, 217, 138, 0.28)',
    networkLabel: 'KAS FISIK',
    isCardChip: false,
    keywords: ['tunai', 'cash', 'dompet fisik', 'kas'],
  },
];

const PROVIDER_MAP = new Map<string, WalletProviderSpec>(
  WALLET_PROVIDERS.map((p) => [p.id, p]),
);

export function getWalletProviderById(id?: string | null): WalletProviderSpec | null {
  if (!id || id === 'custom') return null;
  return PROVIDER_MAP.get(id) ?? null;
}

export function detectWalletProviderFromName(
  name: string,
  walletType?: WalletType,
): WalletProviderSpec | null {
  const normalized = name.trim().toLowerCase();
  if (normalized) {
    // Pass 1: prioritize primary brand keywords so names like "Pluang Emas" match Pluang first.
    for (const provider of WALLET_PROVIDERS) {
      if (provider.id === 'cash') continue;
      const primary = provider.keywords[0];
      if (primary && normalized.includes(primary)) {
        return provider;
      }
    }
    // Pass 2: match secondary aliases and generic asset terms (e.g. "emas", "rdn", "bpd").
    for (const provider of WALLET_PROVIDERS) {
      if (provider.id === 'cash') continue;
      if (provider.keywords.slice(1).some((kw) => normalized.includes(kw))) {
        return provider;
      }
    }
    if (WALLET_PROVIDERS.find((p) => p.id === 'cash')?.keywords.some((kw) => normalized.includes(kw))) {
      return PROVIDER_MAP.get('cash') ?? null;
    }
  }
  if (walletType === 'cash') {
    return PROVIDER_MAP.get('cash') ?? null;
  }
  return null;
}

export function resolveWalletProvider(wallet: Pick<Wallet, 'name' | 'type' | 'provider'>): WalletProviderSpec | null {
  if (wallet.provider === 'custom') return null;
  if (wallet.provider) {
    const explicit = PROVIDER_MAP.get(wallet.provider);
    if (explicit) return explicit;
  }
  return detectWalletProviderFromName(wallet.name, wallet.type);
}
