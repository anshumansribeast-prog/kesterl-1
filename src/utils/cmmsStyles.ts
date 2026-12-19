import type { CmmsTemplateId } from './cmmsTemplates.ts';

export type CmmsStyleId =
  | 'clinical_teal'
  | 'slate_industrial'
  | 'blueprint_cobalt'
  | 'safety_amber'
  | 'emerald_ops'
  | 'executive_mono';

export interface CmmsStyleDefinition {
  id: CmmsStyleId;
  name: string;
  description: string;
  mode: 'light' | 'dark';
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  onAccent: string;
  danger: string;
  dangerSoft: string;
  warn: string;
  warnSoft: string;
  ok: string;
  okSoft: string;
  blue: string;
  codeBg: string;
  gridOverlay?: string;
}

export const CMMS_STYLES: Record<CmmsStyleId, CmmsStyleDefinition> = {
  clinical_teal: {
    id: 'clinical_teal',
    name: 'Clinical Teal',
    description: 'Crisp high-legibility light workspace with deep teal accents',
    mode: 'light',
    bg: '#f2f5f6',
    surface: '#ffffff',
    surfaceAlt: '#f6f8f9',
    border: '#dce3e6',
    text: '#0f172a',
    muted: '#475569',
    accent: '#0f766e',
    accentHover: '#115e59',
    accentSoft: 'rgba(15, 118, 110, 0.12)',
    onAccent: '#ffffff',
    danger: '#dc2626',
    dangerSoft: 'rgba(220, 38, 38, 0.11)',
    warn: '#b45309',
    warnSoft: 'rgba(217, 119, 6, 0.13)',
    ok: '#047857',
    okSoft: 'rgba(5, 150, 105, 0.12)',
    blue: '#0369a1',
    codeBg: '#0f172a',
  },
  slate_industrial: {
    id: 'slate_industrial',
    name: 'Midnight Industrial',
    description: 'Control-room dark graphite theme with cyan telemetry highlights',
    mode: 'dark',
    bg: '#080c10',
    surface: '#11181e',
    surfaceAlt: '#172028',
    border: '#25323c',
    text: '#f1f5f9',
    muted: '#94a3b8',
    accent: '#14b8a6',
    accentHover: '#0d9488',
    accentSoft: 'rgba(20, 184, 166, 0.16)',
    onAccent: '#042f2e',
    danger: '#f87171',
    dangerSoft: 'rgba(248, 113, 113, 0.16)',
    warn: '#fbbf24',
    warnSoft: 'rgba(251, 191, 36, 0.16)',
    ok: '#34d399',
    okSoft: 'rgba(52, 211, 153, 0.15)',
    blue: '#38bdf8',
    codeBg: '#05080b',
  },
  blueprint_cobalt: {
    id: 'blueprint_cobalt',
    name: 'Blueprint Cobalt',
    description: 'Precision engineering drafting aesthetic with cobalt accents',
    mode: 'light',
    bg: '#eef3f9',
    surface: '#ffffff',
    surfaceAlt: '#f4f7fc',
    border: '#cdd8e6',
    text: '#0c1a30',
    muted: '#425874',
    accent: '#1d4ed8',
    accentHover: '#1e40af',
    accentSoft: 'rgba(29, 78, 216, 0.12)',
    onAccent: '#ffffff',
    danger: '#dc2626',
    dangerSoft: 'rgba(220, 38, 38, 0.11)',
    warn: '#c2410c',
    warnSoft: 'rgba(194, 65, 12, 0.12)',
    ok: '#047857',
    okSoft: 'rgba(5, 150, 105, 0.12)',
    blue: '#0284c7',
    codeBg: '#0c1a30',
    gridOverlay: 'radial-gradient(rgba(29, 78, 216, 0.08) 1px, transparent 1px)',
  },
  safety_amber: {
    id: 'safety_amber',
    name: 'Heavy Plant Amber',
    description: 'Industrial charcoal and high-visibility safety amber for fleet & plants',
    mode: 'dark',
    bg: '#10100e',
    surface: '#191916',
    surfaceAlt: '#22221d',
    border: '#34332b',
    text: '#fafaf9',
    muted: '#a8a29e',
    accent: '#f59e0b',
    accentHover: '#d97706',
    accentSoft: 'rgba(245, 158, 11, 0.17)',
    onAccent: '#14110b',
    danger: '#f87171',
    dangerSoft: 'rgba(248, 113, 113, 0.16)',
    warn: '#fbbf24',
    warnSoft: 'rgba(251, 191, 36, 0.16)',
    ok: '#4ade80',
    okSoft: 'rgba(74, 222, 128, 0.14)',
    blue: '#60a5fa',
    codeBg: '#0a0a08',
  },
  emerald_ops: {
    id: 'emerald_ops',
    name: 'Clean Energy Emerald',
    description: 'Fresh architectural alabaster with forest emerald for facilities & ESG',
    mode: 'light',
    bg: '#f2f7f4',
    surface: '#ffffff',
    surfaceAlt: '#f6faf7',
    border: '#cfe0d6',
    text: '#0d2219',
    muted: '#406052',
    accent: '#047857',
    accentHover: '#065f46',
    accentSoft: 'rgba(4, 120, 87, 0.12)',
    onAccent: '#ffffff',
    danger: '#dc2626',
    dangerSoft: 'rgba(220, 38, 38, 0.11)',
    warn: '#b45309',
    warnSoft: 'rgba(217, 119, 6, 0.13)',
    ok: '#059669',
    okSoft: 'rgba(5, 150, 105, 0.12)',
    blue: '#0284c7',
    codeBg: '#0d2219',
  },
  executive_mono: {
    id: 'executive_mono',
    name: 'Executive Monochrome',
    description: 'Minimalist boardroom alabaster with obsidian ink and sharp rules',
    mode: 'light',
    bg: '#f5f5f5',
    surface: '#ffffff',
    surfaceAlt: '#fafafa',
    border: '#d9d9d9',
    text: '#09090b',
    muted: '#52525b',
    accent: '#18181b',
    accentHover: '#27272a',
    accentSoft: 'rgba(24, 24, 27, 0.1)',
    onAccent: '#ffffff',
    danger: '#b91c1c',
    dangerSoft: 'rgba(185, 28, 28, 0.1)',
    warn: '#a16207',
    warnSoft: 'rgba(161, 98, 7, 0.11)',
    ok: '#15803d',
    okSoft: 'rgba(21, 128, 61, 0.11)',
    blue: '#1d4ed8',
    codeBg: '#18181b',
  },
};

export function listCmmsStyles(): CmmsStyleDefinition[] {
  return Object.values(CMMS_STYLES);
}

export function inferCmmsStyleId(
  prompt: string,
  templateId: CmmsTemplateId = 'manufacturing',
  fallbackThemeMode: 'light' | 'dark' = 'light',
): CmmsStyleId {
  const q = (prompt || '').toLowerCase();
  if (/\b(amber|safety|heavy|mining|construction|caterpillar|yellow|gold)\b/.test(q)) {
    return 'safety_amber';
  }
  if (/\b(blueprint|cobalt|navy|drafting|engineering blue|azure)\b/.test(q)) {
    return 'blueprint_cobalt';
  }
  if (/\b(dark|midnight|night|noir|control room|graphite|slate dark)\b/.test(q)) {
    return 'slate_industrial';
  }
  if (/\b(emerald|green|eco|energy|solar|sustainability|forest)\b/.test(q)) {
    return 'emerald_ops';
  }
  if (/\b(minimal|monochrome|black and white|executive|boardroom|clean white)\b/.test(q)) {
    return 'executive_mono';
  }
  if (templateId === 'fleet') return 'safety_amber';
  if (templateId === 'datacenter') return 'blueprint_cobalt';
  if (templateId === 'facilities') return 'emerald_ops';
  if (fallbackThemeMode === 'dark') return 'slate_industrial';
  return 'clinical_teal';
}
