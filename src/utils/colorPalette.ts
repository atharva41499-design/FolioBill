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
  const isDarkSheet = surfaceTone === 'dark' || templateId === 'nocturne';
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
