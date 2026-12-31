import { useEffect, useMemo, useRef, useState } from 'react';
import { Palette, RotateCcw, Sparkles, X } from 'lucide-react';
import {
  ACCENT_PRESETS,
  DEFAULT_VESPER_ACCENTS,
  applyVesperAccentsToDocument,
  deriveAccentTokens,
  getContrastRatio,
  normalizeHexColor,
  type VesperAccentPalette,
} from '../utils/themeAccents';
import { VesperMark } from './Sidebar';

interface ThemeCustomizerModalProps {
  isOpen: boolean;
  darkMode: boolean;
  palette: VesperAccentPalette;
  onClose: () => void;
  onSave: (next: VesperAccentPalette) => void;
}

function contrastLabel(ratio: number): { label: string; tone: string } {
  if (ratio >= 7) {
    return {
      label: `AAA ${ratio.toFixed(1)}:1`,
      tone: 'text-emerald-600 dark:text-emerald-400',
    };
  }
  if (ratio >= 4.5) {
    return {
      label: `AA ${ratio.toFixed(1)}:1`,
      tone: 'text-emerald-600 dark:text-emerald-400',
    };
  }
  if (ratio >= 3) {
    return {
      label: `AA Large ${ratio.toFixed(1)}:1`,
      tone: 'text-amber-600 dark:text-amber-400',
    };
  }
  return {
    label: `Low ${ratio.toFixed(1)}:1`,
    tone: 'text-rose-600 dark:text-rose-400',
  };
}

export function ThemeCustomizerModal({
  isOpen,
  darkMode,
  palette,
  onClose,
  onSave,
}: ThemeCustomizerModalProps) {
  const [primaryInput, setPrimaryInput] = useState(palette.primary);
  const [secondaryInput, setSecondaryInput] = useState(palette.secondary);
  const [primaryValidHex, setPrimaryValidHex] = useState(palette.primary);
  const [secondaryValidHex, setSecondaryValidHex] = useState(palette.secondary);
  const savedRef = useRef(false);

  // Sync draft state when modal opens
  useEffect(() => {
    if (!isOpen) return;
    savedRef.current = false;
    setPrimaryInput(palette.primary);
    setSecondaryInput(palette.secondary);
    setPrimaryValidHex(palette.primary);
    setSecondaryValidHex(palette.secondary);
  }, [isOpen, palette.primary, palette.secondary]);

  // Preview valid draft colors live across the document; revert on cancel/close
  useEffect(() => {
    if (!isOpen) return;
    applyVesperAccentsToDocument({
      primary: primaryValidHex,
      secondary: secondaryValidHex,
    });
    return () => {
      if (!savedRef.current) {
        applyVesperAccentsToDocument(palette);
      }
    };
  }, [isOpen, primaryValidHex, secondaryValidHex, palette]);

  // Escape key closes modal and reverts unsaved preview
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const primaryError = useMemo(
    () => (normalizeHexColor(primaryInput) ? null : 'Enter a valid 3- or 6-digit hex code (e.g. #8B5CF6).'),
    [primaryInput],
  );
  const secondaryError = useMemo(
    () => (normalizeHexColor(secondaryInput) ? null : 'Enter a valid 3- or 6-digit hex code (e.g. #22D3EE).'),
    [secondaryInput],
  );

  const previewTokens = useMemo(
    () => deriveAccentTokens({ primary: primaryValidHex, secondary: secondaryValidHex }),
    [primaryValidHex, secondaryValidHex],
  );

  const bgHex = darkMode ? '#090B12' : '#FFFFFF';
  const primaryContrast = contrastLabel(getContrastRatio(previewTokens.primary, bgHex));
  const secondaryContrast = contrastLabel(getContrastRatio(previewTokens.secondary, bgHex));

  if (!isOpen) return null;

  const isDefault =
    previewTokens.primary === DEFAULT_VESPER_ACCENTS.primary &&
    previewTokens.secondary === DEFAULT_VESPER_ACCENTS.secondary;
  const hasErrors = Boolean(primaryError || secondaryError);

  const handlePrimaryText = (value: string) => {
    setPrimaryInput(value);
    const norm = normalizeHexColor(value);
    if (norm) setPrimaryValidHex(norm);
  };

  const handleSecondaryText = (value: string) => {
    setSecondaryInput(value);
    const norm = normalizeHexColor(value);
    if (norm) setSecondaryValidHex(norm);
  };

  const handleApplyPreset = (preset: VesperAccentPalette) => {
    setPrimaryInput(preset.primary);
    setSecondaryInput(preset.secondary);
    setPrimaryValidHex(preset.primary);
    setSecondaryValidHex(preset.secondary);
  };

  const handleReset = () => {
    handleApplyPreset(DEFAULT_VESPER_ACCENTS);
  };

  const handleSave = () => {
    if (hasErrors) return;
    const next: VesperAccentPalette = {
      primary: normalizeHexColor(primaryInput) ?? DEFAULT_VESPER_ACCENTS.primary,
      secondary: normalizeHexColor(secondaryInput) ?? DEFAULT_VESPER_ACCENTS.secondary,
    };
    savedRef.current = true;
    onSave(next);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070D]/80 p-4 lg:backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="theme-customizer-title"
        className="animate-vesper-in w-full max-w-xl overflow-hidden rounded-2xl border border-[#D8E0EE] bg-white shadow-[0_24px_70px_-20px_rgba(9,11,18,0.85)] dark:border-[#252D40] dark:bg-[#101525]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#D8E0EE] px-5 py-4 dark:border-[#252D40]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] dark:border-[#252D40] dark:bg-[#090B12]">
              <Palette
                className="h-4 w-4"
                style={{ color: previewTokens.primary }}
              />
            </div>
            <div>
              <h3
                id="theme-customizer-title"
                className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F5F7FF]"
              >
                Theme Accent Customizer
              </h3>
              <p className="text-xs text-[#526079] dark:text-[#929AAF]">
                Fine-tune Vesper&apos;s Electric Violet and Neon Cyan hex codes with live preview.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close theme customizer"
            className="rounded-lg p-1.5 text-[#526079] transition-colors hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[75vh] space-y-5 overflow-y-auto px-5 py-5">
          {/* Quick Presets */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold tracking-wider text-[#526079] uppercase dark:text-[#929AAF]">
              Curated Presets
            </div>
            <div className="flex flex-wrap gap-2">
              {ACCENT_PRESETS.map((preset) => {
                const active =
                  previewTokens.primary === preset.palette.primary &&
                  previewTokens.secondary === preset.palette.secondary;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset.palette)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${
                      active
                        ? 'border-[#0F172A]/25 bg-[#EEF2F9] text-[#0F172A] dark:border-[#F5F7FF]/25 dark:bg-[#1A2136] dark:text-[#F5F7FF]'
                        : 'border-[#D8E0EE] bg-[#F6F8FC] text-[#526079] hover:text-[#0F172A] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
                    }`}
                  >
                    <span className="flex items-center -space-x-1" aria-hidden="true">
                      <span
                        className="h-3 w-3 rounded-full ring-1 ring-white dark:ring-[#090B12]"
                        style={{ backgroundColor: preset.palette.primary }}
                      />
                      <span
                        className="h-3 w-3 rounded-full ring-1 ring-white dark:ring-[#090B12]"
                        style={{ backgroundColor: preset.palette.secondary }}
                      />
                    </span>
                    <span>{preset.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hex Fine-Tune Inputs */}
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Primary: Electric Violet */}
            <div className="space-y-2.5 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-4 dark:border-[#252D40] dark:bg-[#090B12]">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="accent-primary-hex"
                  className="text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]"
                >
                  Electric Violet (Primary)
                </label>
                <span className={`font-mono text-[10px] font-medium ${primaryContrast.tone}`}>
                  {primaryContrast.label}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <input
                  type="color"
                  aria-label="Pick primary accent color"
                  value={previewTokens.primary}
                  onChange={(e) => handlePrimaryText(e.target.value.toUpperCase())}
                  className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-[#D8E0EE] bg-transparent p-0.5 dark:border-[#252D40]"
                />
                <input
                  id="accent-primary-hex"
                  type="text"
                  value={primaryInput}
                  onChange={(e) => handlePrimaryText(e.target.value)}
                  onBlur={() => {
                    const norm = normalizeHexColor(primaryInput);
                    if (norm) setPrimaryInput(norm);
                  }}
                  placeholder="#8B5CF6"
                  maxLength={7}
                  spellCheck={false}
                  autoComplete="off"
                  className="w-full rounded-lg border border-[#D8E0EE] bg-white px-3 py-2 font-mono text-sm uppercase text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#101525] dark:text-[#F5F7FF]"
                />
              </div>
              {primaryError ? (
                <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">
                  {primaryError}
                </p>
              ) : (
                <p className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                  Highlight tint:{' '}
                  <span
                    className="font-mono font-medium"
                    style={{ color: darkMode ? previewTokens.highlight : previewTokens.deep }}
                  >
                    {previewTokens.highlight}
                  </span>
                </p>
              )}
            </div>

            {/* Secondary: Neon Cyan */}
            <div className="space-y-2.5 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-4 dark:border-[#252D40] dark:bg-[#090B12]">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="accent-secondary-hex"
                  className="text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]"
                >
                  Neon Cyan (Secondary)
                </label>
                <span className={`font-mono text-[10px] font-medium ${secondaryContrast.tone}`}>
                  {secondaryContrast.label}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <input
                  type="color"
                  aria-label="Pick secondary accent color"
                  value={previewTokens.secondary}
                  onChange={(e) => handleSecondaryText(e.target.value.toUpperCase())}
                  className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-[#D8E0EE] bg-transparent p-0.5 dark:border-[#252D40]"
                />
                <input
                  id="accent-secondary-hex"
                  type="text"
                  value={secondaryInput}
                  onChange={(e) => handleSecondaryText(e.target.value)}
                  onBlur={() => {
                    const norm = normalizeHexColor(secondaryInput);
                    if (norm) setSecondaryInput(norm);
                  }}
                  placeholder="#22D3EE"
                  maxLength={7}
                  spellCheck={false}
                  autoComplete="off"
                  className="w-full rounded-lg border border-[#D8E0EE] bg-white px-3 py-2 font-mono text-sm uppercase text-[#0F172A] focus:border-[#22D3EE] focus:outline-none dark:border-[#252D40] dark:bg-[#101525] dark:text-[#F5F7FF]"
                />
              </div>
              {secondaryError ? (
                <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">
                  {secondaryError}
                </p>
              ) : (
                <p className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                  Used for gradients, active code tokens &amp; source links.
                </p>
              )}
            </div>
          </div>

          {/* Live Component Preview */}
          <div className="space-y-3 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-4 dark:border-[#252D40] dark:bg-[#090B12]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#526079] uppercase dark:text-[#929AAF]">
              <Sparkles className="h-3.5 w-3.5" style={{ color: previewTokens.primary }} />
              <span>Live Preview</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <VesperMark
                  className="h-9 w-9 shrink-0"
                  primaryColor={previewTokens.primary}
                  highlightColor={previewTokens.highlight}
                  secondaryColor={previewTokens.secondary}
                />
                <div>
                  <div
                    className="font-display text-sm font-bold"
                    style={{
                      backgroundImage: darkMode
                        ? `linear-gradient(120deg, #F5F7FF 15%, ${previewTokens.highlight} 58%, ${previewTokens.secondary} 100%)`
                        : `linear-gradient(120deg, #0F172A 15%, ${previewTokens.primary} 58%, ${previewTokens.secondaryLight} 100%)`,
                      WebkitBackgroundClip: 'text',
                      backgroundClip: 'text',
                      color: 'transparent',
                    }}
                  >
                    Intelligence, distilled.
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-[#526079] dark:text-[#929AAF]">
                    <span style={{ color: darkMode ? previewTokens.highlight : previewTokens.deep }}>
                      const
                    </span>{' '}
                    accent ={' '}
                    <span style={{ color: darkMode ? previewTokens.secondary : previewTokens.secondaryLight }}>
                      &quot;{previewTokens.primary}&quot;
                    </span>
                    ;
                  </div>
                </div>
              </div>

              <span
                className="inline-flex items-center rounded-xl px-3.5 py-2 text-xs font-semibold text-white"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${previewTokens.primary} 0%, ${previewTokens.deep} 52%, ${previewTokens.secondary} 100%)`,
                  boxShadow: `0 8px 22px -10px rgba(${previewTokens.primaryRgb}, 0.72)`,
                }}
              >
                New Chat
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D8E0EE] bg-[#F6F8FC]/60 px-5 py-3.5 dark:border-[#252D40] dark:bg-[#0C101C]">
          <button
            type="button"
            onClick={handleReset}
            disabled={isDefault}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[#526079] transition-colors hover:bg-[#EEF2F9] hover:text-[#0F172A] disabled:opacity-40 dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Default</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#D8E0EE] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#EEF2F9] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#F5F7FF] dark:hover:bg-[#1A2136]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={hasErrors}
              className="vesper-gradient-btn rounded-xl px-4 py-2 text-xs font-semibold text-white transition-all disabled:opacity-40"
            >
              Save Accents
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
