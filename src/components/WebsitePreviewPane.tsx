import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Film,
  Globe,
  Maximize2,
  Minimize2,
  Monitor,
  Smartphone,
  Tablet,
  Type as TypeIcon,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { WebsiteArtifact } from '../types/assistant';
import { formatHtmlDocument } from '../utils/codeFormatter';
import { downloadWebsiteProjectZip } from '../utils/websiteZipExporter';
import { splitArtifactCodeFiles, highlightCode } from '../utils/codeHighlighter';
import {
  applyGoogleFontPairing,
  detectActiveFontPairingId,
  GOOGLE_FONT_PAIRINGS,
} from '../utils/typographyPairings';
import { SeoMetaEditorModal } from './SeoMetaEditorModal';

interface WebsitePreviewPaneProps {
  artifact: WebsiteArtifact;
  onClose: () => void;
}

export function WebsitePreviewPane({
  artifact,
  onClose,
}: WebsitePreviewPaneProps) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'preview' | 'code'>('preview');
  const [codeFile, setCodeFile] = useState<'html' | 'css' | 'js'>('html');
  const [currentHtml, setCurrentHtml] = useState(artifact.html);
  const [fontPairingId, setFontPairingId] = useState<string>(() =>
    detectActiveFontPairingId(artifact.html),
  );
  const [showSeoModal, setShowSeoModal] = useState(false);
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportedZip, setExportedZip] = useState(false);
  const isVideoArtifact = artifact.html.includes('data-kestrel-artifact="video"');

  useEffect(() => {
    setCurrentHtml(artifact.html);
    setFontPairingId(detectActiveFontPairingId(artifact.html));
  }, [artifact.html]);

  const handleFontPairingChange = (nextPairingId: string) => {
    setFontPairingId(nextPairingId);
    setCurrentHtml((prev) => applyGoogleFontPairing(prev, nextPairingId));
  };

  const shouldPrepareCode = tab === 'code';

  const formattedHtml = useMemo(
    () => (shouldPrepareCode ? formatHtmlDocument(currentHtml) || currentHtml : currentHtml),
    [currentHtml, shouldPrepareCode],
  );

  const previewSrcDoc = useMemo(() => {
    if (
      !/(?:localStorage|sessionStorage)/.test(currentHtml) ||
      currentHtml.includes('id="_kmem_shim"')
    ) {
      return currentHtml;
    }
    const shim =
      '<script id="_kmem_shim">(function(){var m=function(){var s={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(s,k)?s[k]:null;},setItem:function(k,v){s[String(k)]=String(v);},removeItem:function(k){delete s[String(k)];},clear:function(){s={};},key:function(i){return Object.keys(s)[i]||null;},get length(){return Object.keys(s).length;}};};try{void window.localStorage;}catch(_){try{Object.defineProperty(window,"localStorage",{value:m()});}catch(__){}}try{void window.sessionStorage;}catch(_){try{Object.defineProperty(window,"sessionStorage",{value:m()});}catch(__){}}})();</script>';
    if (/<head[^>]*>/i.test(currentHtml)) {
      return currentHtml.replace(/<head[^>]*>/i, (match) => `${match}${shim}`);
    }
    return `${shim}${currentHtml}`;
  }, [currentHtml]);

  const splitFiles = useMemo(
    () => (shouldPrepareCode ? splitArtifactCodeFiles(formattedHtml) : null),
    [formattedHtml, shouldPrepareCode],
  );

  const activeCodeContent = useMemo(() => {
    if (!splitFiles) return currentHtml;
    return codeFile === 'html'
      ? splitFiles.html
      : codeFile === 'css'
        ? splitFiles.css
        : splitFiles.js;
  }, [splitFiles, codeFile, currentHtml]);

  const highlightedHtml = useMemo(
    () =>
      shouldPrepareCode
        ? highlightCode(activeCodeContent, codeFile === 'js' ? 'javascript' : codeFile)
        : '',
    [activeCodeContent, codeFile, shouldPrepareCode],
  );

  const resolveFormattedExports = () => {
    const formatted = formatHtmlDocument(currentHtml) || currentHtml;
    const files = splitFiles ?? splitArtifactCodeFiles(formatted);
    return { formatted, files };
  };

  const handleCopy = async () => {
    try {
      const { files } = resolveFormattedExports();
      const textToCopy =
        codeFile === 'html'
          ? files.html
          : codeFile === 'css'
            ? files.css
            : files.js;
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownload = () => {
    const { formatted, files } = resolveFormattedExports();
    const content =
      codeFile === 'html'
        ? formatted
        : codeFile === 'css'
          ? files.css
          : files.js;
    const extension = codeFile === 'html' ? 'html' : codeFile === 'css' ? 'css' : 'js';
    const blob = new Blob([content], { type: `text/${extension};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = artifact.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    a.href = url;
    a.download = `${safeName || 'website'}.${extension}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportZip = () => {
    const { formatted } = resolveFormattedExports();
    downloadWebsiteProjectZip(formatted, artifact.title);
    setExportedZip(true);
    setTimeout(() => setExportedZip(false), 2000);
  };

  return (
    <section
      aria-label={`Website preview for ${artifact.title}`}
      className={
        isExpanded
          ? 'fixed inset-0 z-50 flex h-dvh w-full flex-col bg-white dark:bg-zinc-900'
          : 'flex h-full min-w-0 w-full flex-col border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 lg:w-[54%]'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2.5 sm:px-4 dark:border-zinc-800">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {artifact.title}
          </h2>
          <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
            {isVideoArtifact
              ? 'Live Animated Video Player'
              : artifact.websiteCategory && artifact.websiteLayout
                ? `${artifact.websiteCategory} · ${artifact.websiteLayout}`
                : 'Interactive Software & Web Artifact'}
          </p>
        </div>

        <div className="flex max-w-full flex-wrap items-center gap-1.5">
          <div className="flex items-center rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800">
            <button
              type="button"
              onClick={() => setTab('preview')}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'preview'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('code')}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'code'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>Code</span>
            </button>
          </div>

          {tab === 'preview' && (
            <div className="hidden sm:flex items-center rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800">
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                aria-label="Desktop preview width"
                className={`rounded-md p-1.5 transition-colors ${
                  viewport === 'desktop'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewport('tablet')}
                aria-label="Tablet preview width"
                className={`rounded-md p-1.5 transition-colors ${
                  viewport === 'tablet'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                <Tablet className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                aria-label="Mobile preview width"
                className={`rounded-md p-1.5 transition-colors ${
                  viewport === 'mobile'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {isVideoArtifact && (
            <button
              type="button"
              onClick={() => navigate('/studio')}
              className="inline-flex items-center gap-1 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 px-2.5 py-1.5 text-xs font-medium text-[#8B5CF6] hover:bg-[#8B5CF6]/20 whitespace-nowrap"
            >
              <Film className="h-3.5 w-3.5" />
              <span>Edit in Studio</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            aria-label={isExpanded ? 'Exit full screen preview' : 'Expand preview full screen'}
            title={isExpanded ? 'Exit full screen' : 'Expand full screen'}
            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {isExpanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy active code"
            title="Copy active code to clipboard"
            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#8B5CF6]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>

          {!isVideoArtifact && (
            <button
              type="button"
              onClick={() => setShowSeoModal(true)}
              aria-label="Edit SEO and OpenGraph meta tags"
              title="Customize SEO page title, description, and social preview image"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-[#8B5CF6] hover:text-[#8B5CF6] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 whitespace-nowrap"
            >
              <Globe className="h-3.5 w-3.5 text-[#8B5CF6]" />
              <span>SEO</span>
            </button>
          )}

          {!isVideoArtifact && (
            <button
              type="button"
              onClick={handleExportZip}
              aria-label="Export project as ZIP archive"
              title="Download ZIP containing index.html, styles.css, and script.js"
              className="inline-flex items-center gap-1 rounded-lg bg-[#8B5CF6] px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#7C3AED] whitespace-nowrap"
            >
              {exportedZip ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Exported</span>
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" />
                  <span>Export ZIP</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleDownload}
            aria-label="Download current file"
            title="Download active file"
            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close website preview"
            title="Close website preview"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {tab === 'preview' && !isVideoArtifact && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-3 py-1.5 sm:px-4 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <label
              htmlFor="vesper-font-pairing-select"
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
            >
              <TypeIcon className="h-3.5 w-3.5 text-[#8B5CF6]" />
              <span>Typography</span>
            </label>
            <select
              id="vesper-font-pairing-select"
              aria-label="Select Google Fonts heading and body pairing"
              value={fontPairingId}
              onChange={(e) => handleFontPairingChange(e.target.value)}
              className="max-w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 focus:border-[#8B5CF6] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              {GOOGLE_FONT_PAIRINGS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label} ({preset.category})
                </option>
              ))}
            </select>
          </div>
          <span className="hidden font-mono text-[11px] text-zinc-500 dark:text-zinc-400 sm:inline">
            Live Google Fonts pairing · included in HTML &amp; ZIP export
          </span>
        </div>
      )}

      {tab === 'code' && (
        <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-4 py-1.5 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCodeFile('html')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                codeFile === 'html'
                  ? 'bg-zinc-200 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100 font-semibold'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              index.html
            </button>
            <button
              type="button"
              onClick={() => setCodeFile('css')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                codeFile === 'css'
                  ? 'bg-zinc-200 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100 font-semibold'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              styles.css
            </button>
            <button
              type="button"
              onClick={() => setCodeFile('js')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                codeFile === 'js'
                  ? 'bg-zinc-200 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100 font-semibold'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              script.js
            </button>
          </div>
          <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            {codeFile === 'html' ? 'HTML5 markup' : codeFile === 'css' ? 'Cascading Stylesheets' : 'Client JavaScript'}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-auto bg-zinc-100 p-3 dark:bg-zinc-950">
        {tab === 'preview' ? (
          <div
            className={`mx-auto h-full overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xs transition-all dark:border-zinc-800 ${
              viewport === 'mobile'
                ? 'max-w-[390px]'
                : viewport === 'tablet'
                  ? 'max-w-[768px]'
                  : 'w-full'
            }`}
          >
            <iframe
              title={artifact.title}
              srcDoc={previewSrcDoc}
              sandbox="allow-scripts allow-forms allow-modals"
              className="h-full w-full bg-white"
            />
          </div>
        ) : (
          <pre className="h-full overflow-auto rounded-lg border border-zinc-200 bg-[#0C101C] p-4 font-mono text-xs leading-relaxed text-zinc-100 dark:border-zinc-800">
            <code
              className={`language-${codeFile === 'js' ? 'javascript' : codeFile}`}
              dangerouslySetInnerHTML={{ __html: highlightedHtml }}
            />
          </pre>
        )}
      </div>

      <SeoMetaEditorModal
        isOpen={showSeoModal}
        htmlContent={currentHtml}
        onClose={() => setShowSeoModal(false)}
        onSave={(updated) => setCurrentHtml(updated)}
      />
    </section>
  );
}
