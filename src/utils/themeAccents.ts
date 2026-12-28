export interface VesperAccentPalette {
  /** Primary accent (default: Electric Violet #8B5CF6) */
  primary: string;
  /** Secondary accent (default: Neon Cyan #22D3EE) */
  secondary: string;
}

export interface AccentPreset {
  id: string;
  name: string;
  palette: VesperAccentPalette;
}

export const VESPER_ACCENTS_STORAGE_KEY = 'vesper_accents_v1';

export const DEFAULT_VESPER_ACCENTS: VesperAccentPalette = {
  primary: '#8B5CF6',
  secondary: '#22D3EE',
};

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: 'vesper-default',
    name: 'Vesper Default',
    palette: { primary: '#8B5CF6', secondary: '#22D3EE' },
  },
  {
    id: 'solar-indigo',
    name: 'Solar Indigo',
    palette: { primary: '#6366F1', secondary: '#38BDF8' },
  },
  {
    id: 'orchid-pulse',
    name: 'Orchid Pulse',
    palette: { primary: '#A855F7', secondary: '#F472B6' },
  },
  {
    id: 'emerald-matrix',
    name: 'Emerald Drift',
    palette: { primary: '#10B981', secondary: '#22D3EE' },
  },
  {
    id: 'amber-dusk',
    name: 'Amber Dusk',
    palette: { primary: '#F59E0B', secondary: '#8B5CF6' },
  },
];

/**
 * Validates and normalizes a 3- or 6-digit hex color string to uppercase `#RRGGBB`.
 * Returns `null` when the input is not a valid hex color.
 */
export function normalizeHexColor(input: string): string | null {
  if (typeof input !== 'string') return null;
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const norm = normalizeHexColor(hex);
  if (!norm) return null;
  const raw = norm.slice(1);
  return {
    r: Number.parseInt(raw.slice(0, 2), 16),
    g: Number.parseInt(raw.slice(2, 4), 16),
    b: Number.parseInt(raw.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

/**
 * Linearly interpolates between two hex colors (`weightB` in 0..1).
 */
export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  if (!a || !b) return normalizeHexColor(hexA) ?? DEFAULT_VESPER_ACCENTS.primary;
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    a.r + (b.r - a.r) * w,
    a.g + (b.g - a.g) * w,
    a.b + (b.b - a.b) * w,
  );
}

function channelLuminance(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  return (
    0.2126 * channelLuminance(rgb.r) +
    0.7152 * channelLuminance(rgb.g) +
    0.0722 * channelLuminance(rgb.b)
  );
}

/**
 * Calculates WCAG 2.1 contrast ratio between two hex colors (1 to 21).
 */
export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

/**
 * Computes derived highlight, deep shade, and RGB triplets for a palette.
 */
export function deriveAccentTokens(palette: VesperAccentPalette) {
  const primary = normalizeHexColor(palette.primary) ?? DEFAULT_VESPER_ACCENTS.primary;
  const secondary = normalizeHexColor(palette.secondary) ?? DEFAULT_VESPER_ACCENTS.secondary;
  const pRgb = hexToRgb(primary) ?? { r: 139, g: 92, b: 246 };
  const sRgb = hexToRgb(secondary) ?? { r: 34, g: 211, b: 238 };
  const highlight =
    primary === DEFAULT_VESPER_ACCENTS.primary
      ? '#B9A2FF'
      : mixHex(primary, '#FFFFFF', 0.4);
  const deep =
    primary === DEFAULT_VESPER_ACCENTS.primary
      ? '#6D28D9'
      : mixHex(primary, '#090B12', 0.28);
  const secondaryLight =
    secondary === DEFAULT_VESPER_ACCENTS.secondary
      ? '#0891B2'
      : mixHex(secondary, '#0F172A', 0.24);

  return {
    primary,
    secondary,
    highlight,
    deep,
    secondaryLight,
    primaryRgb: `${pRgb.r}, ${pRgb.g}, ${pRgb.b}`,
    secondaryRgb: `${sRgb.r}, ${sRgb.g}, ${sRgb.b}`,
  };
}

export function loadVesperAccents(): VesperAccentPalette {
  if (typeof window === 'undefined') return { ...DEFAULT_VESPER_ACCENTS };
  try {
    const raw = window.localStorage.getItem(VESPER_ACCENTS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VESPER_ACCENTS };
    const parsed = JSON.parse(raw) as Partial<VesperAccentPalette>;
    return {
      primary: normalizeHexColor(parsed.primary ?? '') ?? DEFAULT_VESPER_ACCENTS.primary,
      secondary: normalizeHexColor(parsed.secondary ?? '') ?? DEFAULT_VESPER_ACCENTS.secondary,
    };
  } catch {
    return { ...DEFAULT_VESPER_ACCENTS };
  }
}

export function saveVesperAccents(palette: VesperAccentPalette): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized: VesperAccentPalette = {
      primary: normalizeHexColor(palette.primary) ?? DEFAULT_VESPER_ACCENTS.primary,
      secondary: normalizeHexColor(palette.secondary) ?? DEFAULT_VESPER_ACCENTS.secondary,
    };
    window.localStorage.setItem(VESPER_ACCENTS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function applyVesperAccentsToDocument(palette: VesperAccentPalette): void {
  if (typeof document === 'undefined') return;
  const tokens = deriveAccentTokens(palette);
  const root = document.documentElement.style;
  root.setProperty('--vesper-accent', tokens.primary);
  root.setProperty('--vesper-accent-rgb', tokens.primaryRgb);
  root.setProperty('--vesper-accent-cyan', tokens.secondary);
  root.setProperty('--vesper-accent-cyan-rgb', tokens.secondaryRgb);
  root.setProperty('--vesper-accent-cyan-light', tokens.secondaryLight);
  root.setProperty('--vesper-highlight', tokens.highlight);
  root.setProperty('--vesper-accent-deep', tokens.deep);
}
