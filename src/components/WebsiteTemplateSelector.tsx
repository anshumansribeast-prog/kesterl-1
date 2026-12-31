import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Eye,
  LayoutGrid,
  Monitor,
  Play,
  Search,
  Smartphone,
  Sparkles,
  Tablet,
  X,
} from 'lucide-react';
import {
  filterWebsiteTemplates,
  getTemplateCardBadgeSummary,
  WEBSITE_TEMPLATE_CATEGORIES,
  WEBSITE_TEMPLATES,
  type WebsiteTemplateCategoryId,
  type WebsiteTemplateLayoutStyle,
  type WebsiteTemplatePalette,
  type WebsiteTemplatePreset,
  type WebsiteTemplatePreviewViewport,
} from '../utils/websiteTemplates';

interface WebsiteTemplateSelectorProps {
  selectedTemplateId: string | null;
  onSelectTemplate: (template: WebsiteTemplatePreset | null) => void;
  onBuildTemplateNow: (template: WebsiteTemplatePreset) => void;
  onPreviewTemplate?: (template: WebsiteTemplatePreset) => void;
}

function TemplateWireframePreview({
  layoutStyle,
  palette,
  compact = false,
  previewViewport = 'desktop',
}: {
  layoutStyle: WebsiteTemplateLayoutStyle;
  palette: WebsiteTemplatePalette;
  compact?: boolean;
  previewViewport?: WebsiteTemplatePreviewViewport;
}) {
  const heightClass = compact ? 'h-14' : 'h-32';
  const pad = compact ? 'p-1.5' : 'p-2.5';
  const lineBg = palette.text;
  const mutedLine = { backgroundColor: lineBg, opacity: 0.22 };
  const strongLine = { backgroundColor: lineBg, opacity: 0.85 };
  const midLine = { backgroundColor: lineBg, opacity: 0.45 };
  const cardStyle = {
    backgroundColor: palette.surface,
    borderColor: `${palette.text}1f`,
  };

  const frameWidthClass =
    !compact && previewViewport === 'mobile'
      ? 'mx-auto w-[42%] rounded-md border border-black/15 shadow-xs dark:border-white/15'
      : !compact && previewViewport === 'tablet'
        ? 'mx-auto w-[68%] rounded-md border border-black/15 shadow-xs dark:border-white/15'
        : 'w-full';

  return (
    <div
      className={`relative w-full overflow-hidden ${heightClass} ${
        !compact && previewViewport !== 'desktop' ? 'bg-black/[0.04] px-2 pt-2 dark:bg-white/[0.03]' : ''
      } select-none`}
      style={!compact && previewViewport !== 'desktop' ? undefined : { backgroundColor: palette.bg }}
      aria-hidden="true"
    >
      <div
        className={`relative h-full overflow-hidden ${frameWidthClass} ${pad}`}
        style={{ backgroundColor: palette.bg }}
      >
      {/* Top chrome bar */}
      <div className={`flex items-center justify-between ${compact ? 'mb-1.5' : 'mb-2'}`}>
        <div className="flex items-center gap-1">
          <span
            className={`${compact ? 'h-1.5 w-1.5' : 'h-2 w-2'} rounded-full`}
            style={{ backgroundColor: palette.accent }}
          />
          <span
            className={`${compact ? 'h-1 w-5' : 'h-1.5 w-8'} rounded-full`}
            style={strongLine}
          />
        </div>
        <div className="flex items-center gap-1">
          <span className={`${compact ? 'h-0.5 w-2.5' : 'h-1 w-4'} rounded-full`} style={mutedLine} />
          <span className={`${compact ? 'h-0.5 w-2.5' : 'h-1 w-4'} rounded-full`} style={mutedLine} />
          {!compact && (
            <span
              className="h-2.5 w-6 rounded-sm"
              style={{ backgroundColor: palette.accent }}
            />
          )}
        </div>
      </div>

      {/* Layout-specific miniature wireframe body */}
      {layoutStyle === 'split-hero' && (
        <div className="grid h-[calc(100%-16px)] grid-cols-12 gap-1.5">
          <div className="col-span-6 flex flex-col justify-center gap-1">
            <span className={`${compact ? 'h-1.5 w-4/5' : 'h-2.5 w-5/6'} rounded-sm`} style={strongLine} />
            <span className={`${compact ? 'h-1 w-3/5' : 'h-2 w-2/3'} rounded-sm`} style={midLine} />
            {!compact && (
              <>
                <span className="h-1 w-4/5 rounded-sm" style={mutedLine} />
                <div className="mt-1 flex gap-1">
                  <span className="h-3 w-10 rounded-sm" style={{ backgroundColor: palette.accent }} />
                  <span className="h-3 w-8 rounded-sm border" style={cardStyle} />
                </div>
              </>
            )}
          </div>
          <div
            className="col-span-6 flex flex-col justify-between rounded border p-1.5"
            style={cardStyle}
          >
            <div className="flex gap-1">
              <span className="h-1 w-4 rounded-full" style={{ backgroundColor: palette.secondary }} />
              <span className="h-1 w-3 rounded-full" style={mutedLine} />
            </div>
            <div
              className="h-2/3 w-full rounded-sm"
              style={{
                background: `linear-gradient(135deg, ${palette.accent}55, ${palette.secondary}44)`,
              }}
            />
          </div>
        </div>
      )}

      {layoutStyle === 'pricing-funnel' && (
        <div className="flex h-[calc(100%-16px)] flex-col gap-1.5">
          <div className="mx-auto flex w-2/3 flex-col items-center gap-1">
            <span className={`${compact ? 'h-1 w-3/4' : 'h-2 w-3/4'} rounded-sm`} style={strongLine} />
            {!compact && <span className="h-1 w-1/2 rounded-sm" style={mutedLine} />}
          </div>
          <div className="grid flex-1 grid-cols-3 gap-1">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between rounded border p-1"
                style={{
                  backgroundColor: palette.surface,
                  borderColor: idx === 1 ? palette.accent : `${palette.text}1f`,
                }}
              >
                <span
                  className={`${compact ? 'h-1 w-4' : 'h-1.5 w-6'} rounded-sm`}
                  style={{ backgroundColor: idx === 1 ? palette.accent : `${palette.text}44` }}
                />
                {!compact && (
                  <div className="flex flex-col gap-0.5">
                    <span className="h-1 w-full rounded-sm" style={mutedLine} />
                    <span className="h-1 w-3/4 rounded-sm" style={mutedLine} />
                  </div>
                )}
                <span
                  className={`${compact ? 'h-1.5' : 'h-2.5'} w-full rounded-sm`}
                  style={{
                    backgroundColor: idx === 1 ? palette.accent : `${palette.text}18`,
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {layoutStyle === 'sidebar-dashboard' && (
        <div className="grid h-[calc(100%-16px)] grid-cols-12 gap-1.5">
          <div
            className="col-span-3 flex flex-col gap-1 rounded border p-1"
            style={cardStyle}
          >
            <span className="h-1 w-full rounded-sm" style={{ backgroundColor: palette.accent }} />
            <span className="h-1 w-4/5 rounded-sm" style={mutedLine} />
            <span className="h-1 w-3/4 rounded-sm" style={mutedLine} />
            {!compact && <span className="h-1 w-2/3 rounded-sm" style={mutedLine} />}
          </div>
          <div className="col-span-9 flex flex-col gap-1">
            <div className="grid grid-cols-3 gap-1">
              {[palette.accent, palette.secondary, `${palette.text}55`].map((dot, idx) => (
                <div key={idx} className="rounded border p-1" style={cardStyle}>
                  <span className="block h-1 w-1/2 rounded-sm" style={{ backgroundColor: dot }} />
                  {!compact && <span className="mt-1 block h-2 w-2/3 rounded-sm" style={strongLine} />}
                </div>
              ))}
            </div>
            <div className="flex flex-1 flex-col justify-end gap-1 rounded border p-1" style={cardStyle}>
              <div className="flex h-full items-end gap-1">
                {[35, 58, 42, 78, 64, 90, 72].map((pct, i) => (
                  <span
                    key={i}
                    className="flex-1 rounded-t-[2px]"
                    style={{
                      height: `${pct}%`,
                      backgroundColor: i === 5 ? palette.accent : `${palette.secondary}66`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {layoutStyle === 'bento-grid' && (
        <div className="grid h-[calc(100%-16px)] grid-cols-4 grid-rows-2 gap-1">
          <div
            className="col-span-2 row-span-2 flex flex-col justify-end rounded border p-1.5"
            style={cardStyle}
          >
            <span className={`${compact ? 'h-1 w-1/2' : 'h-2 w-3/4'} rounded-sm`} style={strongLine} />
            {!compact && (
              <span
                className="mt-1 h-1 w-1/3 rounded-sm"
                style={{ backgroundColor: palette.accent }}
              />
            )}
          </div>
          <div
            className="col-span-2 rounded border p-1"
            style={{
              backgroundColor: `${palette.accent}22`,
              borderColor: `${palette.accent}66`,
            }}
          />
          <div className="rounded border p-1" style={cardStyle} />
          <div
            className="rounded border p-1"
            style={{
              backgroundColor: `${palette.secondary}22`,
              borderColor: `${palette.secondary}55`,
            }}
          />
        </div>
      )}

      {layoutStyle === 'brutalist-agency' && (
        <div className="flex h-[calc(100%-16px)] flex-col justify-between">
          <div className="flex flex-col gap-0.5">
            <span className={`${compact ? 'h-2 w-4/5' : 'h-3.5 w-11/12'} rounded-[2px]`} style={strongLine} />
            {!compact && <span className="h-3 w-2/3 rounded-[2px]" style={{ backgroundColor: palette.accent }} />}
          </div>
          <div className="flex flex-col gap-1 border-t pt-1" style={{ borderColor: `${palette.text}28` }}>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between border-b pb-0.5"
                style={{ borderColor: `${palette.text}1f` }}
              >
                <span className="h-1 w-2/5 rounded-sm" style={midLine} />
                <span className="h-1 w-5 rounded-sm" style={{ backgroundColor: palette.accent }} />
              </div>
            ))}
          </div>
        </div>
      )}

      {layoutStyle === 'editorial-magazine' && (
        <div className="grid h-[calc(100%-16px)] grid-cols-12 gap-1.5">
          <div className="col-span-7 flex flex-col gap-1">
            <div
              className="flex-1 rounded-sm"
              style={{
                background: `linear-gradient(155deg, ${palette.text}22, ${palette.accent}33)`,
              }}
            />
            <span className={`${compact ? 'h-1 w-4/5' : 'h-1.5 w-4/5'} rounded-sm`} style={strongLine} />
          </div>
          <div className="col-span-5 flex flex-col justify-between gap-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-1 border-b pb-1" style={{ borderColor: `${palette.text}1a` }}>
                <span className="h-3 w-3 shrink-0 rounded-[2px]" style={{ backgroundColor: i === 0 ? palette.accent : `${palette.text}26` }} />
                <div className="flex flex-1 flex-col gap-0.5">
                  <span className="h-1 w-full rounded-sm" style={midLine} />
                  {!compact && <span className="h-1 w-2/3 rounded-sm" style={mutedLine} />}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {layoutStyle === 'product-catalog' && (
        <div className="flex h-[calc(100%-16px)] flex-col gap-1.5">
          <div className="flex gap-1">
            {[palette.accent, `${palette.text}22`, `${palette.text}22`, `${palette.text}22`].map((bg, i) => (
              <span key={i} className={`${compact ? 'h-1 w-4' : 'h-2 w-7'} rounded-sm`} style={{ backgroundColor: bg }} />
            ))}
          </div>
          <div className="grid flex-1 grid-cols-4 gap-1">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex flex-col gap-0.5 rounded border p-1" style={cardStyle}>
                <div
                  className="flex-1 rounded-[2px]"
                  style={{
                    backgroundColor: i % 2 === 0 ? `${palette.accent}28` : `${palette.secondary}28`,
                  }}
                />
                {!compact && <span className="h-1 w-3/4 rounded-sm" style={midLine} />}
                <span className="h-1 w-1/2 rounded-sm" style={{ backgroundColor: palette.accent }} />
              </div>
            ))}
          </div>
        </div>
      )}

      {layoutStyle === 'full-bleed-hospitality' && (
        <div
          className="relative flex h-[calc(100%-16px)] flex-col items-center justify-center rounded border p-2"
          style={{
            background: `linear-gradient(180deg, ${palette.surface}, ${palette.accent}24)`,
            borderColor: `${palette.accent}44`,
          }}
        >
          <span className={`${compact ? 'h-1.5 w-1/2' : 'h-2.5 w-3/5'} rounded-sm`} style={strongLine} />
          <span className={`${compact ? 'mt-1 h-1 w-1/3' : 'mt-1.5 h-1.5 w-2/5'} rounded-sm`} style={{ backgroundColor: palette.accent }} />
          {!compact && (
            <div className="mt-2.5 flex w-4/5 justify-between border-t pt-1.5" style={{ borderColor: `${palette.accent}44` }}>
              <span className="h-1 w-8 rounded-sm" style={mutedLine} />
              <span className="h-1 w-6 rounded-sm" style={{ backgroundColor: palette.accent }} />
            </div>
          )}
        </div>
      )}

      {layoutStyle === 'listing-directory' && (
        <div className="flex h-[calc(100%-16px)] flex-col gap-1.5">
          <div className="flex items-center gap-1 rounded border p-1" style={cardStyle}>
            <span className="h-1.5 flex-1 rounded-sm" style={mutedLine} />
            <span className="h-2 w-6 rounded-sm" style={{ backgroundColor: palette.accent }} />
          </div>
          <div className="grid flex-1 grid-cols-3 gap-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex flex-col overflow-hidden rounded border" style={cardStyle}>
                <div
                  className="h-1/2 w-full"
                  style={{
                    background: `linear-gradient(135deg, ${palette.accent}35, ${palette.secondary}28)`,
                  }}
                />
                <div className="flex flex-1 flex-col justify-center gap-0.5 p-1">
                  <span className="h-1 w-2/3 rounded-sm" style={strongLine} />
                  {!compact && <span className="h-1 w-1/2 rounded-sm" style={mutedLine} />}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {layoutStyle === 'kanban-ops' && (
        <div className="grid h-[calc(100%-16px)] grid-cols-4 gap-1">
          {[palette.text, palette.accent, palette.secondary, '#10B981'].map((colColor, colIdx) => (
            <div key={colIdx} className="flex flex-col gap-1 rounded border p-1" style={cardStyle}>
              <span className="h-1 w-2/3 rounded-sm" style={{ backgroundColor: colColor, opacity: 0.75 }} />
              <div className="h-2.5 w-full rounded-[2px]" style={{ backgroundColor: `${palette.text}14` }} />
              {!compact && colIdx < 3 && (
                <div className="h-2.5 w-full rounded-[2px]" style={{ backgroundColor: `${palette.text}10` }} />
              )}
            </div>
          ))}
        </div>
      )}

      {layoutStyle === 'docs-hub' && (
        <div className="grid h-[calc(100%-16px)] grid-cols-12 gap-1.5">
          <div className="col-span-4 flex flex-col gap-1 border-r pr-1" style={{ borderColor: `${palette.text}1f` }}>
            <span className="h-1 w-4/5 rounded-sm" style={{ backgroundColor: palette.accent }} />
            <span className="h-1 w-3/4 rounded-sm" style={mutedLine} />
            <span className="h-1 w-2/3 rounded-sm" style={mutedLine} />
          </div>
          <div className="col-span-8 flex flex-col gap-1">
            <span className="h-1.5 w-3/5 rounded-sm" style={strongLine} />
            <div className="flex-1 rounded border p-1" style={{ backgroundColor: palette.surface, borderColor: `${palette.accent}44` }}>
              <span className="block h-1 w-2/3 rounded-sm" style={{ backgroundColor: palette.accent }} />
              {!compact && <span className="mt-1 block h-1 w-1/2 rounded-sm" style={{ backgroundColor: palette.secondary }} />}
              {!compact && <span className="mt-1 block h-1 w-4/5 rounded-sm" style={mutedLine} />}
            </div>
          </div>
        </div>
      )}

      {layoutStyle === 'centered-minimal' && (
        <div className="flex h-[calc(100%-16px)] flex-col items-center justify-center gap-1.5">
          <span className={`${compact ? 'h-1.5 w-1/2' : 'h-2.5 w-3/5'} rounded-sm`} style={strongLine} />
          <span className={`${compact ? 'h-1 w-2/3' : 'h-1.5 w-1/2'} rounded-sm`} style={mutedLine} />
          <div className="flex gap-1.5">
            <span className={`${compact ? 'h-2 w-8' : 'h-3 w-12'} rounded-sm`} style={{ backgroundColor: palette.accent }} />
            <span className={`${compact ? 'h-2 w-8' : 'h-3 w-12'} rounded-sm border`} style={cardStyle} />
          </div>
        </div>
      )}

      {layoutStyle === 'canvas-game' && (
        <div
          className="relative flex h-[calc(100%-16px)] flex-col justify-between rounded border p-1.5"
          style={{
            backgroundColor: palette.surface,
            borderColor: `${palette.accent}66`,
          }}
        >
          <div className="flex justify-between">
            <span className="h-1 w-6 rounded-sm" style={{ backgroundColor: palette.secondary }} />
            <span className="h-1 w-6 rounded-sm" style={{ backgroundColor: palette.accent }} />
          </div>
          <div className="relative flex-1">
            <span
              className="absolute left-1/4 top-1/3 h-2 w-2 rounded-full"
              style={{ backgroundColor: palette.accent }}
            />
            <span
              className="absolute right-1/4 top-1/2 h-2 w-4 rounded-sm"
              style={{ backgroundColor: palette.secondary }}
            />
            <span
              className="absolute bottom-1 left-1/2 h-1.5 w-8 -translate-x-1/2 rounded-full"
              style={strongLine}
            />
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

function PaletteSwatches({ palette }: { palette: WebsiteTemplatePalette }) {
  const swatches = [palette.bg, palette.surface, palette.accent, palette.secondary];
  return (
    <span className="inline-flex shrink-0 items-center gap-1" aria-label="Template color palette">
      {swatches.map((hex, idx) => (
        <span
          key={`${hex}-${idx}`}
          className="h-2.5 w-2.5 rounded-full border border-black/15 dark:border-white/20"
          style={{ backgroundColor: hex }}
          title={hex}
        />
      ))}
    </span>
  );
}

export const WebsiteTemplateSelector = memo(function WebsiteTemplateSelector({
  selectedTemplateId,
  onSelectTemplate,
  onBuildTemplateNow,
  onPreviewTemplate,
}: WebsiteTemplateSelectorProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<WebsiteTemplateCategoryId>('all');
  const [toneFilter, setToneFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [previewViewport, setPreviewViewport] = useState<WebsiteTemplatePreviewViewport>('desktop');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(
    selectedTemplateId,
  );
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedTemplate = useMemo(
    () => WEBSITE_TEMPLATES.find((t) => t.id === selectedTemplateId) ?? null,
    [selectedTemplateId],
  );

  // Quick bar shows featured templates, ensuring the currently selected template is always first/visible
  const quickStripTemplates = useMemo(() => {
    const featured = WEBSITE_TEMPLATES.filter((t) => t.featured);
    if (selectedTemplate && !featured.some((t) => t.id === selectedTemplate.id)) {
      return [selectedTemplate, ...featured.slice(0, 5)];
    }
    return featured;
  }, [selectedTemplate]);

  const filteredTemplates = useMemo(() => {
    const byCatAndSearch = filterWebsiteTemplates(
      WEBSITE_TEMPLATES,
      activeCategory,
      searchQuery,
    );
    if (toneFilter === 'all') return byCatAndSearch;
    return byCatAndSearch.filter((t) => t.themeTone === toneFilter);
  }, [activeCategory, searchQuery, toneFilter]);

  const previewTemplate = useMemo(() => {
    if (previewTemplateId) {
      const match = WEBSITE_TEMPLATES.find((t) => t.id === previewTemplateId);
      if (match) return match;
    }
    return selectedTemplate ?? filteredTemplates[0] ?? WEBSITE_TEMPLATES[0];
  }, [previewTemplateId, selectedTemplate, filteredTemplates]);

  useEffect(() => {
    if (!modalOpen) return;
    setPreviewTemplateId(selectedTemplateId ?? WEBSITE_TEMPLATES[0].id);
    const focusTimer = window.setTimeout(() => searchInputRef.current?.focus(), 40);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [modalOpen, selectedTemplateId]);

  return (
    <>
      <div
        data-testid="website-template-selector"
        className="mb-2 rounded-xl border border-[#D8E0EE] bg-white p-2.5 text-xs dark:border-[#252D40] dark:bg-[#101525]"
      >
        {/* Header row */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-[#0891B2] dark:text-[#22D3EE]" />
            <span className="font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
              Website Templates
            </span>
            <span className="text-[11px] text-[#526079] dark:text-[#929AAF]">
              {selectedTemplate
                ? `Active: ${selectedTemplate.name} · ${selectedTemplate.layoutLabel}`
                : `${WEBSITE_TEMPLATES.length} layouts available`}
            </span>
            {selectedTemplate && <PaletteSwatches palette={selectedTemplate.palette} />}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {selectedTemplate && (
              <button
                type="button"
                onClick={() => onSelectTemplate(null)}
                className="whitespace-nowrap rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-2 py-1 text-[11px] font-medium text-[#526079] transition-colors hover:border-[#8B5CF6]/60 hover:text-[#0F172A] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              data-testid="browse-all-templates-btn"
              onClick={() => setModalOpen(true)}
              className="whitespace-nowrap shrink-0 rounded-lg border border-[#8B5CF6]/50 bg-[#8B5CF6]/10 px-2.5 py-1 text-[11px] font-semibold text-[#6D28D9] transition-colors hover:bg-[#8B5CF6] hover:text-white dark:text-[#C4B5FD] dark:hover:text-white"
            >
              Browse All ({WEBSITE_TEMPLATES.length})
            </button>
          </div>
        </div>

        {/* Compact visual quick-pick strip */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {quickStripTemplates.map((tmpl) => {
            const isSelected = tmpl.id === selectedTemplateId;
            const badges = getTemplateCardBadgeSummary(tmpl);
            return (
              <button
                key={tmpl.id}
                type="button"
                aria-pressed={isSelected}
                data-testid={`quick-template-${tmpl.id}`}
                onClick={() => onSelectTemplate(isSelected ? null : tmpl)}
                className={`group flex w-[224px] shrink-0 flex-col overflow-hidden rounded-lg border text-left transition-all ${
                  isSelected
                    ? 'border-[#8B5CF6] ring-1 ring-[#8B5CF6] bg-[#8B5CF6]/5 dark:bg-[#8B5CF6]/12'
                    : 'border-[#D8E0EE] bg-[#F6F8FC] hover:border-[#8B5CF6]/60 dark:border-[#252D40] dark:bg-[#090B12] dark:hover:border-[#8B5CF6]/60'
                }`}
                title={tmpl.description}
              >
                <div className="relative w-full border-b border-[#D8E0EE]/70 dark:border-[#252D40]/70">
                  <TemplateWireframePreview
                    layoutStyle={tmpl.layoutStyle}
                    palette={tmpl.palette}
                    compact
                  />
                  {isSelected && (
                    <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#8B5CF6] text-white shadow-sm">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-1.5 px-2.5 py-2">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-[11px] font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                      {tmpl.name}
                    </span>
                    <span className="shrink-0 text-[10px] text-[#526079] dark:text-[#929AAF]">
                      {tmpl.themeTone === 'light' ? 'Light' : 'Dark'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      data-testid={`quick-template-category-${tmpl.id}`}
                      className={`inline-flex min-w-0 items-center truncate rounded-md border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap ${badges.categoryBadgeClass}`}
                    >
                      {badges.categoryLabel}
                    </span>
                    <span
                      data-testid={`quick-template-responsive-${tmpl.id}`}
                      title="Desktop, tablet, and mobile responsive preview"
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap ${
                        badges.hasInstantPreview
                          ? 'border-[#22D3EE]/45 bg-[#22D3EE]/12 text-[#0E7490] dark:text-[#67E8F9]'
                          : 'border-[#D8E0EE] bg-white text-[#475569] dark:border-[#252D40] dark:bg-[#141A2E] dark:text-[#CBD5E1]'
                      }`}
                    >
                      <Monitor className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      <Smartphone className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      <span>{badges.responsiveShortLabel}</span>
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active template helper note */}
        {selectedTemplate && (
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#D8E0EE]/70 pt-1.5 text-[11px] text-[#526079] dark:border-[#252D40]/70 dark:text-[#929AAF]">
            <p className="min-w-0 truncate">
              <span className="font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                {selectedTemplate.fontPairing}
              </span>
              {' · '}
              {selectedTemplate.sections.slice(0, 4).join(' → ')}
            </p>
            <div className="flex shrink-0 items-center gap-3">
              {selectedTemplate.hasInstantPreview && onPreviewTemplate && (
                <button
                  type="button"
                  data-testid="template-live-preview-inline-btn"
                  onClick={() => onPreviewTemplate(selectedTemplate)}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold text-[#6D28D9] transition-colors hover:text-[#0891B2] dark:text-[#C4B5FD] dark:hover:text-[#22D3EE]"
                >
                  <Eye className="h-3 w-3" />
                  <span>Live Preview</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onBuildTemplateNow(selectedTemplate)}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold text-[#0891B2] transition-colors hover:text-[#6D28D9] dark:text-[#22D3EE] dark:hover:text-[#C4B5FD]"
              >
                <Play className="h-3 w-3" />
                <span>Generate Starter</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Expanded Visual Template Gallery Modal (portaled to document.body to escape composer stacking context) */}
      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/72 p-3 lg:backdrop-blur-xs sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Choose a website template"
            onClick={(e) => {
              if (e.target === e.currentTarget) setModalOpen(false);
            }}
          >
          <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#D8E0EE] bg-[#F6F8FC] shadow-2xl dark:border-[#252D40] dark:bg-[#090B12]">
            {/* Modal header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#D8E0EE] bg-white px-4 py-3 sm:px-5 sm:py-3.5 dark:border-[#252D40] dark:bg-[#101525]">
              <div className="min-w-0 flex-1">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A] dark:text-[#F5F7FF]">
                  <Sparkles className="h-4 w-4 shrink-0 text-[#8B5CF6]" />
                  <span>Choose a Website Template</span>
                </h2>
                <p className="mt-0.5 text-xs text-[#526079] dark:text-[#929AAF]">
                  Pick a layout, color system, and section blueprint. Your own topic and brand details are preserved when you send.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close template gallery"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] text-[#526079] transition-colors hover:border-[#8B5CF6] hover:text-[#0F172A] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Filters toolbar */}
            <div className="flex flex-col gap-2.5 border-b border-[#D8E0EE] bg-white px-5 py-3 dark:border-[#252D40] dark:bg-[#101525]">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#526079] dark:text-[#929AAF]" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search templates, layouts, fonts, or features..."
                    aria-label="Search website templates"
                    className="w-full rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] py-1.5 pl-8 pr-3 text-xs text-[#0F172A] placeholder:text-[#526079] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF] dark:placeholder:text-[#929AAF]"
                  />
                </div>
                <div className="flex shrink-0 items-center rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] p-0.5 dark:border-[#252D40] dark:bg-[#090B12]">
                  {(['all', 'light', 'dark'] as const).map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      onClick={() => setToneFilter(tone)}
                      className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        toneFilter === tone
                          ? 'bg-white text-[#0F172A] shadow-xs dark:bg-[#1A2238] dark:text-[#F5F7FF]'
                          : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
                      }`}
                    >
                      {tone === 'all' ? 'All Tones' : tone === 'light' ? 'Light' : 'Dark'}
                    </button>
                  ))}
                </div>
                <div
                  role="group"
                  aria-label="Preview responsive viewport"
                  className="flex shrink-0 items-center rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] p-0.5 dark:border-[#252D40] dark:bg-[#090B12]"
                >
                  {([
                    { id: 'desktop', label: 'Desktop', Icon: Monitor },
                    { id: 'tablet', label: 'Tablet', Icon: Tablet },
                    { id: 'mobile', label: 'Mobile', Icon: Smartphone },
                  ] as const).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      data-testid={`gallery-viewport-${id}`}
                      aria-pressed={previewViewport === id}
                      onClick={() => setPreviewViewport(id)}
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                        previewViewport === id
                          ? 'bg-white text-[#0F172A] shadow-xs dark:bg-[#1A2238] dark:text-[#F5F7FF]'
                          : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
                      }`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      <span className="hidden sm:inline">{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  aria-pressed={activeCategory === 'all'}
                  onClick={() => setActiveCategory('all')}
                  className={`whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    activeCategory === 'all'
                      ? 'border-[#8B5CF6] bg-[#8B5CF6] text-white'
                      : 'border-[#D8E0EE] bg-[#F6F8FC] text-[#526079] hover:border-[#8B5CF6]/60 hover:text-[#0F172A] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
                  }`}
                >
                  All ({WEBSITE_TEMPLATES.length})
                </button>
                {WEBSITE_TEMPLATE_CATEGORIES.map((cat) => {
                  const isActive = activeCategory === cat.id;
                  const count = WEBSITE_TEMPLATES.filter((t) => t.categoryId === cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setActiveCategory(cat.id)}
                      className={`whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        isActive
                          ? 'border-[#8B5CF6] bg-[#8B5CF6] text-white'
                          : 'border-[#D8E0EE] bg-[#F6F8FC] text-[#526079] hover:border-[#8B5CF6]/60 hover:text-[#0F172A] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
                      }`}
                    >
                      {cat.label} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Template Grid */}
            <div className="flex-1 overflow-y-auto p-5">
              {filteredTemplates.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D8E0EE] bg-white px-6 py-12 text-center dark:border-[#252D40] dark:bg-[#101525]">
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                    No templates match your filter
                  </p>
                  <p className="mt-1 text-xs text-[#526079] dark:text-[#929AAF]">
                    Try clearing the search query or switching to All categories.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCategory('all');
                      setToneFilter('all');
                      setSearchQuery('');
                    }}
                    className="mt-3 rounded-lg border border-[#8B5CF6] bg-[#8B5CF6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#7C3AED]"
                  >
                    Clear Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredTemplates.map((tmpl) => {
                    const isFocused = previewTemplate?.id === tmpl.id;
                    const isActiveSelected = selectedTemplateId === tmpl.id;
                    const badges = getTemplateCardBadgeSummary(tmpl);
                    return (
                      <div
                        key={tmpl.id}
                        role="button"
                        tabIndex={0}
                        data-testid={`gallery-template-${tmpl.id}`}
                        aria-pressed={isActiveSelected}
                        onClick={() => setPreviewTemplateId(tmpl.id)}
                        onDoubleClick={() => {
                          onSelectTemplate(tmpl);
                          setModalOpen(false);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setPreviewTemplateId(tmpl.id);
                          }
                        }}
                        className={`flex cursor-pointer flex-col overflow-hidden rounded-xl border text-left transition-all focus:outline-none focus:ring-2 focus:ring-[#8B5CF6] ${
                          isFocused
                            ? 'border-[#8B5CF6] bg-white shadow-md ring-1 ring-[#8B5CF6] dark:bg-[#101525]'
                            : 'border-[#D8E0EE] bg-white hover:border-[#8B5CF6]/60 dark:border-[#252D40] dark:bg-[#101525]'
                        }`}
                      >
                        <div className="relative border-b border-[#D8E0EE] dark:border-[#252D40]">
                          <TemplateWireframePreview
                            layoutStyle={tmpl.layoutStyle}
                            palette={tmpl.palette}
                            previewViewport={previewViewport}
                          />
                          {isActiveSelected && (
                            <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-[#8B5CF6] px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                              <Check className="h-3 w-3" />
                              Selected
                            </span>
                          )}
                          <span
                            data-testid={`gallery-template-responsive-${tmpl.id}`}
                            className={`absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold shadow-xs whitespace-nowrap ${
                              badges.hasInstantPreview
                                ? 'border-[#22D3EE]/55 bg-[#090B12]/92 text-[#67E8F9]'
                                : 'border-white/20 bg-[#090B12]/90 text-[#F5F7FF]'
                            }`}
                          >
                            <Monitor className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <Tablet className="hidden h-3 w-3 shrink-0 sm:inline" aria-hidden="true" />
                            <Smartphone className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span className="sm:hidden">{badges.responsiveShortLabel}</span>
                            <span className="hidden sm:inline">{badges.responsiveLabel}</span>
                          </span>
                        </div>
                        <div className="flex flex-1 flex-col p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F5F7FF]">
                              {tmpl.name}
                            </h3>
                            <PaletteSwatches palette={tmpl.palette} />
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span
                              data-testid={`gallery-template-category-${tmpl.id}`}
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${badges.categoryBadgeClass}`}
                            >
                              {badges.categoryLabel}
                            </span>
                            <span className="text-[11px] font-medium text-[#526079] dark:text-[#929AAF]">
                              {tmpl.layoutLabel} · {tmpl.themeTone === 'light' ? 'Light' : 'Dark'}
                            </span>
                          </div>
                          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#526079] dark:text-[#B4BED4]">
                            {tmpl.description}
                          </p>
                          <p className="mt-auto pt-2.5 text-[11px] text-[#526079] dark:text-[#929AAF]">
                            {tmpl.sections.length} sections · {tmpl.fontPairing}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bottom preview & action bar */}
            {previewTemplate && (
              <div className="flex flex-col gap-3 border-t border-[#D8E0EE] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5 dark:border-[#252D40] dark:bg-[#101525]">
                <div className="min-w-0 sm:flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#0F172A] dark:text-[#F5F7FF]">
                      {previewTemplate.name}
                    </span>
                    <PaletteSwatches palette={previewTemplate.palette} />
                    <span className="text-xs text-[#526079] dark:text-[#929AAF]">
                      {previewTemplate.layoutLabel} · {previewTemplate.fontPairing}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#526079] dark:text-[#929AAF]">
                    Sections: {previewTemplate.sections.join(' → ')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 sm:shrink-0">
                  {previewTemplate.hasInstantPreview && onPreviewTemplate && (
                    <button
                      type="button"
                      data-testid="template-live-preview-modal-btn"
                      onClick={() => {
                        onSelectTemplate(previewTemplate);
                        setModalOpen(false);
                        onPreviewTemplate(previewTemplate);
                      }}
                      className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#22D3EE]/60 bg-[#22D3EE]/10 px-3 py-2 text-xs font-semibold text-[#0E7490] transition-colors hover:bg-[#22D3EE]/20 dark:text-[#67E8F9]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Live Preview</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="template-build-now-btn"
                    onClick={() => {
                      onSelectTemplate(previewTemplate);
                      setModalOpen(false);
                      onBuildTemplateNow(previewTemplate);
                    }}
                    className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#22D3EE] hover:text-[#0891B2] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF] dark:hover:text-[#22D3EE]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Build Starter Now</span>
                  </button>
                  <button
                    type="button"
                    data-testid="template-use-selected-btn"
                    onClick={() => {
                      onSelectTemplate(previewTemplate);
                      setModalOpen(false);
                    }}
                    className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg bg-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7C3AED]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Use Template</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
});
