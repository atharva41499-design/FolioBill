import type { AccentColorId, SurfaceTone } from '../types/invoice';

export interface PresetAccentDef {
  label: string;
  primaryHex: string;
}

export const ACCENT_COLORS: Record<Exclude<AccentColorId, 'custom'>, PresetAccentDef> = {
  slate: { label: 'Obsidian Ink', primaryHex: '#0F172A' },
  cobalt: { label: 'Studio Cobalt', primaryHex: '#1D4ED8' },
  emerald: { label: 'Pine Forest', primaryHex: '#0F766E' },
  clay: { label: 'Warm Terracotta', primaryHex: '#B45309' },
  plum: { label: 'Deep Mulberry', primaryHex: '#6D28D9' },
  rose: { label: 'Editorial Rose', primaryHex: '#BE123C' },
  amber: { label: 'Saffron Gold', primaryHex: '#D97706' },
};

export const CURATED_SWATCHES: Array<{
  label: string;
  accentId: AccentColorId;
  hex: string;
  group:
    | 'Neon & Cyber'
    | 'Pop & Bold'
    | 'Neutrals'
    | 'Greens & Teals'
    | 'Blues & Indigos'
    | 'Warm & Earth'
    | 'Plums & Reds';
}> = [
  // Neon & Cyber
  { label: 'Acid Neon', accentId: 'custom', hex: '#39FF14', group: 'Neon & Cyber' },
  { label: 'Hyper Cyan', accentId: 'custom', hex: '#00E5FF', group: 'Neon & Cyber' },
  { label: 'Hot Magenta', accentId: 'custom', hex: '#FF1E8A', group: 'Neon & Cyber' },
  { label: 'Cyber Violet', accentId: 'custom', hex: '#8B5CF6', group: 'Neon & Cyber' },
  { label: 'Volt Yellow', accentId: 'custom', hex: '#FACC15', group: 'Neon & Cyber' },
  { label: 'Laser Orange', accentId: 'custom', hex: '#FF5500', group: 'Neon & Cyber' },
  // Pop & Bold
  { label: 'Electric Cobalt', accentId: 'custom', hex: '#2563EB', group: 'Pop & Bold' },
  { label: 'Bubblegum Pink', accentId: 'custom', hex: '#F43F5E', group: 'Pop & Bold' },
  { label: 'Tangerine Pop', accentId: 'custom', hex: '#F97316', group: 'Pop & Bold' },
  { label: 'Arcade Purple', accentId: 'custom', hex: '#A855F7', group: 'Pop & Bold' },
  { label: 'Poolside Aqua', accentId: 'custom', hex: '#06B6D4', group: 'Pop & Bold' },
  { label: 'Crimson Punch', accentId: 'custom', hex: '#EF4444', group: 'Pop & Bold' },
  // Neutrals & Inks
  { label: 'Obsidian Ink', accentId: 'slate', hex: '#0F172A', group: 'Neutrals' },
  { label: 'Warm Charcoal', accentId: 'custom', hex: '#27272A', group: 'Neutrals' },
  { label: 'Pewter Slate', accentId: 'custom', hex: '#475569', group: 'Neutrals' },
  { label: 'Warm Stone', accentId: 'custom', hex: '#57534E', group: 'Neutrals' },
  // Greens & Teals
  { label: 'Forest Spruce', accentId: 'custom', hex: '#0F3D34', group: 'Greens & Teals' },
  { label: 'Pine Forest', accentId: 'emerald', hex: '#0F766E', group: 'Greens & Teals' },
  { label: 'Deep Emerald', accentId: 'custom', hex: '#047857', group: 'Greens & Teals' },
  { label: 'Moss Olive', accentId: 'custom', hex: '#3F6212', group: 'Greens & Teals' },
  { label: 'Sage Eucalyptus', accentId: 'custom', hex: '#3D6B59', group: 'Greens & Teals' },
  { label: 'Ocean Teal', accentId: 'custom', hex: '#0E7490', group: 'Greens & Teals' },
  // Blues & Indigos
  { label: 'Midnight Navy', accentId: 'custom', hex: '#1E3A5F', group: 'Blues & Indigos' },
  { label: 'Studio Cobalt', accentId: 'cobalt', hex: '#1D4ED8', group: 'Blues & Indigos' },
  { label: 'Royal Indigo', accentId: 'custom', hex: '#3730A3', group: 'Blues & Indigos' },
  { label: 'Steel Blue', accentId: 'custom', hex: '#2563A8', group: 'Blues & Indigos' },
  { label: 'Nordic Slate', accentId: 'custom', hex: '#334E68', group: 'Blues & Indigos' },
  // Warm Earth & Brass
  { label: 'Burnished Brass', accentId: 'custom', hex: '#B48232', group: 'Warm & Earth' },
  { label: 'Saffron Gold', accentId: 'amber', hex: '#D97706', group: 'Warm & Earth' },
  { label: 'Warm Terracotta', accentId: 'clay', hex: '#B45309', group: 'Warm & Earth' },
  { label: 'Burnt Sienna', accentId: 'custom', hex: '#9A3412', group: 'Warm & Earth' },
  { label: 'Espresso Bronze', accentId: 'custom', hex: '#7C4F2B', group: 'Warm & Earth' },
  // Plums, Roses & Reds
  { label: 'Deep Mulberry', accentId: 'plum', hex: '#6D28D9', group: 'Plums & Reds' },
  { label: 'Imperial Plum', accentId: 'custom', hex: '#581C87', group: 'Plums & Reds' },
  { label: 'Editorial Rose', accentId: 'rose', hex: '#BE123C', group: 'Plums & Reds' },
  { label: 'Burgundy Wine', accentId: 'custom', hex: '#881337', group: 'Plums & Reds' },
];

export interface ResolvedInvoicePalette {
  primaryHex: string;
  primaryDarkHex: string;
  textOnPrimary: string;
  softBgHex: string;
  highlightBgHex: string;
  borderHex: string;
  tableHeaderBgHex: string;
  tableHeaderTextHex: string;
  isDarkSheet: boolean;
}

export function normalizeHexColor(input: string | undefined, fallback = '#1D4ED8'): string {
  if (!input) return fallback;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toUpperCase()}`;
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function mixHexColors(hexA: string, hexB: string, ratioB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  return rgbToHex(
    a.r * (1 - t) + b.r * t,
    a.g * (1 - t) + b.g * t,
    a.b * (1 - t) + b.b * t
  );
}

export function getContrastingTextHex(bgHex: string): string {
  const { r, g, b } = hexToRgb(bgHex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return lum > 0.36 ? '#0F172A' : '#FFFFFF';
}

export function resolveInvoicePalette(
  accentColor: AccentColorId,
  customAccentHex: string,
  surfaceTone: SurfaceTone,
  templateId: string
): ResolvedInvoicePalette {
  const isDarkSheet =
    surfaceTone === 'dark' ||
    templateId === 'nocturne' ||
    templateId === 'cyber-neon' ||
    templateId === 'retro-arcade';
  const basePrimary =
    accentColor === 'custom'
      ? normalizeHexColor(customAccentHex, '#1D4ED8')
      : ACCENT_COLORS[accentColor]?.primaryHex || ACCENT_COLORS.slate.primaryHex;

  // On dark sheets, brighten very dark Obsidian Ink so headers/totals remain crisp and colorful
  const { r, g, b } = hexToRgb(basePrimary);
  const isVeryDark = (r + g + b) / 3 < 55;
  const effectivePrimary =
    isDarkSheet && isVeryDark ? '#38BDF8' : basePrimary;

  const textOnPrimary = getContrastingTextHex(effectivePrimary);
  const primaryDarkHex = mixHexColors(effectivePrimary, '#0F172A', 0.25);

  if (isDarkSheet) {
    return {
      primaryHex: effectivePrimary,
      primaryDarkHex,
      textOnPrimary,
      softBgHex: mixHexColors('#0F172A', effectivePrimary, 0.16),
      highlightBgHex: mixHexColors('#0F172A', effectivePrimary, 0.26),
      borderHex: mixHexColors('#1E293B', effectivePrimary, 0.45),
      tableHeaderBgHex: mixHexColors('#111827', effectivePrimary, 0.24),
      tableHeaderTextHex: '#F8FAFC',
      isDarkSheet: true,
    };
  }

  return {
    primaryHex: effectivePrimary,
    primaryDarkHex,
    textOnPrimary,
    softBgHex: mixHexColors('#FFFFFF', effectivePrimary, 0.07),
    highlightBgHex: mixHexColors('#FFFFFF', effectivePrimary, 0.14),
    borderHex: mixHexColors('#FFFFFF', effectivePrimary, 0.3),
    tableHeaderBgHex: effectivePrimary,
    tableHeaderTextHex: textOnPrimary,
    isDarkSheet: false,
  };
}
