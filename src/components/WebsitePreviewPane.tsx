import { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Film,
  Maximize2,
  Minimize2,
  Monitor,
  Smartphone,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { WebsiteArtifact } from '../types/assistant';
import { formatHtmlDocument } from '../utils/codeFormatter';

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
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const isVideoArtifact = artifact.html.includes('data-kestrel-artifact="video"');
  const formattedHtml = useMemo(
    () => formatHtmlDocument(artifact.html) || artifact.html,
    [artifact.html],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedHtml);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownload = () => {
    const blob = new Blob([formattedHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = artifact.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    a.href = url;
    a.download = `${safeName || 'website'}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-label={`Website preview for ${artifact.title}`}
      className={
        isExpanded
          ? 'fixed inset-0 z-50 flex h-screen w-screen flex-col bg-white dark:bg-zinc-900'
          : 'flex h-full w-full flex-col border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 lg:w-[54%]'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
        <div className="min-w-0">
          <h2 className="truncate font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {artifact.title}
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {isVideoArtifact ? 'Live Animated Video Player' : 'Interactive Software & Web Artifact'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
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
              className="inline-flex items-center gap-1 rounded-lg border border-teal-600/30 bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-500/40 dark:bg-teal-950/60 dark:text-teal-300 whitespace-nowrap"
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
            aria-label="Copy generated HTML code"
            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-teal-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            aria-label="Download HTML file"
            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close website preview"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto bg-zinc-100 p-3 dark:bg-zinc-950">
        {tab === 'preview' ? (
          <div
            className={`mx-auto h-full overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xs transition-all dark:border-zinc-800 ${
              viewport === 'mobile' ? 'max-w-[390px]' : 'w-full'
            }`}
          >
            <iframe
              title={artifact.title}
              srcDoc={artifact.html}
              sandbox="allow-scripts allow-same-origin allow-forms allow-modals"
              className="h-full w-full bg-white"
            />
          </div>
        ) : (
          <pre className="h-full overflow-auto rounded-lg border border-zinc-200 bg-zinc-900 p-4 font-mono text-xs leading-relaxed text-zinc-100 whitespace-pre dark:border-zinc-800">
            <code className="whitespace-pre">{formattedHtml}</code>
          </pre>
        )}
      </div>
    </section>
  );
}
