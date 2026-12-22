export interface AccentOption {
  name: string;
  color: string;
}

/** Exact accent palette ported from Palettes.kt */
export const ACCENTS: AccentOption[] = [
  { name: 'Blue', color: '#0A84FF' },
  { name: 'Purple', color: '#BF5AF2' },
  { name: 'Orange', color: '#FF9F0A' },
  { name: 'Green', color: '#30D158' },
  { name: 'Pink', color: '#FF375F' },
  { name: 'Teal', color: '#64D2FF' },
];

/** Exact avatar palette ported from Profiles.kt */
export const AVATAR_COLORS: string[] = [
  '#0A84FF',
  '#BF5AF2',
  '#FF9F0A',
  '#30D158',
  '#FF375F',
  '#64D2FF',
  '#FFD60A',
  '#AC8E68',
];

/** Exact three-stop gradients ported from Palettes.kt */
export const GRADIENTS: [string, string, string][] = [
  ['#141B3D', '#2E4BD7', '#7B2FF7'],
  ['#0B2A2E', '#0E7C7B', '#30D158'],
  ['#2B0A3D', '#8E2DE2', '#FF375F'],
  ['#331A00', '#B45309', '#FF9F0A'],
  ['#001F3F', '#0074D9', '#64D2FF'],
  ['#1A1A2E', '#533483', '#E94560'],
  ['#0F2027', '#203A43', '#2C5364'],
  ['#3D0C11', '#9D0208', '#FAA307'],
  ['#0A2A12', '#1B7A43', '#A3E635'],
  ['#231942', '#5E548E', '#BE95C4'],
  ['#101820', '#F2AA4C', '#101820'],
  ['#0D1B2A', '#415A77', '#778DA9'],
];

function javaHashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function gradientFor(seed: string): [string, string, string] {
  return GRADIENTS[javaHashCode(seed) % GRADIENTS.length];
}

export function gradientCss(colors: [string, string, string], angle = 135): string {
  return `linear-gradient(${angle}deg, ${colors[0]} 0%, ${colors[1]} 55%, ${colors[2]} 100%)`;
}

export function gradientCssFor(seed: string, angle = 135): string {
  return gradientCss(gradientFor(seed), angle);
}
