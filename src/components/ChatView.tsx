import { isValidElement, memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Layout,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Unlock,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  ExecutionFileArtifact,
  ImageArtifact,
  ImageAspectRatio,
  KnowledgeConfidenceTier,
  LanguageCode,
  MultimodalAttachment,
  PipelineTrace,
  ReasoningEffort,
  SubscriptionTierId,
  TrainingLoopState,
  TransparentActivitySummary,
  VerifiedFact,
  VesperActivityMode,
  WebsiteArtifact,
} from '../types/assistant';
import { sanitizeAccountDisplayName } from '../utils/greetingsCatalog';
import { safeParseJsonResponse } from '../utils/kestrelApi';
import {
  buildPromptWithTemplate,
  getWebsiteTemplateById,
  type WebsiteTemplatePreset,
} from '../utils/websiteTemplates';
import { buildCmmsSoftwareHtml } from '../utils/cmmsTemplateBuilder';
import { WebsiteTemplateSelector } from './WebsiteTemplateSelector';
import { TaskPlanCard } from './TaskPlanCard';
import {
  classifyWebsiteRequestIntent,
  CORE_WEBSITE_LAYOUT_TRACKS,
  WEBSITE_LAYOUT_CATALOG,
  type WebsiteIntentCategoryId,
} from '../utils/websiteIntentClassifier';
import { detectWebsiteIntent } from '../utils/knowledgeEngine';
import {
  highlightCodeTokens,
  normalizeCodeLanguageLabel,
} from '../utils/prismHighlighter';
import {
  readAutoScrollLockPref,
  resolveAutoScrollOnScroll,
  shouldAutoFollowStream,
  writeAutoScrollLockPref,
} from '../utils/streamScroll';
import { shouldShowTrailingStreamCursor } from '../utils/sseStream';
import {
  formatPinnedPreview,
  getPinnedMessages,
} from '../utils/pinnedMessages';
import {
  DEFAULT_VOICE_SETTINGS,
  isSpeechRecognitionSupported,
  type VesperVoiceSettings,
} from '../utils/voiceSettings';
import {
  HTML_REMOVE_FOLLOWUP_DELAY_MS,
  isConfirmRemoveHtmlReply,
  isDeclineRemoveHtmlReply,
} from '../utils/htmlArtifactRemoval';
import { VesperMark } from './Sidebar';
import { WebsitePreviewPane } from './WebsitePreviewPane';

const ASSISTANT_MARKDOWN_CLASS =
  'space-y-2.5 text-[15px] leading-[1.72] text-[#0F172A] dark:text-[#F5F7FF] [&_h1]:font-display [&_h1]:mt-3 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:font-display [&_h2]:mt-3 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-2.5 [&_h3]:text-sm [&_h3]:font-semibold [&_p]:leading-[1.72] [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-[#8B5CF6]/70 [&_blockquote]:pl-3 [&_blockquote]:text-[#526079] dark:[&_blockquote]:text-[#929AAF] [&_pre_code]:whitespace-pre [&_code]:font-mono [&_:not(pre)>code]:rounded-md [&_:not(pre)>code]:border [&_:not(pre)>code]:border-[#D8E0EE] [&_:not(pre)>code]:bg-[#EEF2F9] [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:text-xs [&_:not(pre)>code]:text-[#6D28D9] dark:[&_:not(pre)>code]:border-[#252D40] dark:[&_:not(pre)>code]:bg-[#141A2E] dark:[&_:not(pre)>code]:text-[#B9A2FF] [&_a]:text-[#0891B2] [&_a]:underline dark:[&_a]:text-[#22D3EE] [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-[#D8E0EE] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left dark:[&_th]:border-[#252D40] [&_td]:border [&_td]:border-[#D8E0EE] [&_td]:px-2.5 [&_td]:py-1.5 dark:[&_td]:border-[#252D40]';

const MARKDOWN_REMARK_PLUGINS = [remarkGfm];
const MARKDOWN_COMPONENTS = {
  pre: ({ children }: { children?: ReactNode }) => (
    <MarkdownPreBlock>{children}</MarkdownPreBlock>
  ),
};

const AssistantMarkdownBody = memo(function AssistantMarkdownBody({
  content,
}: {
  content: string;
}) {
  return (
    <div className={ASSISTANT_MARKDOWN_CLASS}>
      <Markdown
        remarkPlugins={MARKDOWN_REMARK_PLUGINS}
        components={MARKDOWN_COMPONENTS}
      >
        {content}
      </Markdown>
    </div>
  );
});

export type ForceRouteMode = 'auto' | 'website_builder' | 'image';

interface ChatViewProps {
  isAdmin: boolean;
  userName: string;
  currentPlanId?: SubscriptionTierId;
  messages: ChatMessage[];
  trainingState?: TrainingLoopState;
  verifiedFactCount?: number;
  preferredLanguage?: LanguageCode;
  voiceSettings?: VesperVoiceSettings;
  isSending: boolean;
  pendingUserText?: string | null;
  streamingReplyText?: string | null;
  errorMessage: string | null;
  errorCode?: string | null;
  canRetry?: boolean;
  onRetry?: () => void;
  onStopGenerating?: () => void;
  onRegenerateLast?: (options?: {
    reasoningMode?: ReasoningEffort;
  }) => Promise<void>;
  onEditAndResend?: (
    messageIndex: number,
    newText: string,
    options?: { reasoningMode?: ReasoningEffort },
  ) => Promise<void>;
  onTogglePinMessage?: (messageId: string, pinned: boolean) => Promise<void> | void;
  conversationId?: string;
  onRemoveArtifact?: (messageId: string) => Promise<void> | void;
  onStopTraining?: () => Promise<void>;
  onSendMessage: (
    text: string,
    forceRoute: ForceRouteMode,
    attachments?: MultimodalAttachment[],
    options?: {
      reasoningMode?: ReasoningEffort;
      imageAspectRatio?: ImageAspectRatio;
    },
  ) => Promise<void>;
  verifiedFacts?: VerifiedFact[];
  authFetch?: (input: string, init?: RequestInit) => Promise<Response>;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const REGULAR_STARTER_PROMPTS: {
  title: string;
  prompt: string;
  hint: string;
  forceRoute?: ForceRouteMode;
  icon: typeof Sparkles;
}[] = [
  {
    title: 'Generate custom artwork',
    prompt:
      '/imagine Futuristic glass observatory beneath an electric violet nebula, minimal geometric composition',
    hint: 'Creates vector-sharp bespoke artwork with PNG & SVG export',
    forceRoute: 'image',
    icon: ImageIcon,
  },
  {
    title: 'Reason through an idea',
    prompt:
      'Explain how HTTPS, TLS certificates, and session keys protect web traffic in clear everyday language.',
    hint: 'Clear explanations in English, Hindi, or Hinglish',
    icon: Globe,
  },
  {
    title: 'Write & debug code',
    prompt:
      'Write a clean TypeScript helper that debounces async search requests safely with cancellation.',
    hint: 'Syntax-highlighted code blocks with one-click copy',
    icon: Code2,
  },
  {
    title: 'Build a live webpage',
    prompt:
      'Create a clean personal portfolio website for an independent software engineer with a project showcase and contact section.',
    hint: 'Generates interactive HTML with split-pane live preview',
    forceRoute: 'website_builder',
    icon: Layout,
  },
];

const ADMIN_STARTER_PROMPTS: {
  title: string;
  prompt: string;
  hint: string;
  forceRoute?: ForceRouteMode;
  icon: typeof Sparkles;
}[] = [
  {
    title: 'Generate custom artwork',
    prompt:
      '/imagine Architectural obsidian observatory beneath a violet and cyan aurora sky, crisp editorial render',
    hint: 'Creates 2K HD Image Studio artwork ready for zoom & export',
    forceRoute: 'image',
    icon: ImageIcon,
  },
  {
    title: 'Train from Google in loop',
    prompt: 'Train my chatbot continuously from Google Search until I say stop',
    hint: 'Learns verified topics in a timed loop — type "stop" anytime to pause',
    icon: Sparkles,
  },
  {
    title: 'Audit configured websites',
    prompt: 'Audit my configured project websites and summarize top priority fixes.',
    hint: 'Runs live SEO, security, performance, and UX checks on saved projects',
    icon: Brain,
  },
  {
    title: 'Build a live webpage',
    prompt:
      'Create a clean personal portfolio website for an independent software engineer with a project showcase and contact section.',
    hint: 'Opens interactive split-pane live HTML preview & code view',
    forceRoute: 'website_builder',
    icon: Layout,
  },
];

const ASPECT_RATIO_FRAME_CLASS: Record<ImageAspectRatio, string> = {
  '1:1': 'aspect-square max-w-[420px]',
  '16:9': 'aspect-video max-w-[560px]',
  '9:16': 'aspect-[9/16] max-w-[300px]',
  '4:3': 'aspect-[4/3] max-w-[480px]',
  '3:4': 'aspect-[3/4] max-w-[360px]',
};

const ASPECT_RATIO_DIMENSIONS: Record<ImageAspectRatio, { w: number; h: number }> = {
  '1:1': { w: 1024, h: 1024 },
  '16:9': { w: 1344, h: 756 },
  '9:16': { w: 756, h: 1344 },
  '4:3': { w: 1200, h: 900 },
  '3:4': { w: 900, h: 1200 },
};

function safeExternalUrl(uri: string): string | null {
  try {
    const parsed = new URL(uri);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function extractNodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractNodeText).join('');
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return '';
}

function MarkdownPreBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);

  const codeChild = Array.isArray(children) ? children[0] : children;
  const className =
    isValidElement<{ className?: string }>(codeChild) &&
    typeof codeChild.props.className === 'string'
      ? codeChild.props.className
      : '';
  const langMatch = className.match(/language-([a-z0-9_+-]+)/i);
  const rawLanguage = langMatch ? langMatch[1] : '';
  const languageLabel = normalizeCodeLanguageLabel(rawLanguage);
  const rawCode = extractNodeText(children).replace(/\n$/, '');

  const highlightedNodes = useMemo(
    () => highlightCodeTokens(rawCode, rawLanguage),
    [rawCode, rawLanguage],
  );

  const handleCopy = async () => {
    if (!rawCode) return;
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="my-3.5 overflow-hidden rounded-xl border border-[#252D40] bg-[#0C101C]">
      <div className="flex items-center justify-between border-b border-[#252D40] bg-[#111728] px-3.5 py-2 text-[11px] text-[#929AAF]">
        <span className="font-mono uppercase tracking-wider text-[#B9A2FF]">
          {languageLabel}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#F5F7FF] transition-colors hover:bg-[#1E2740]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[#22D3EE]" />
              <span className="text-[#22D3EE]">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="m-0 max-h-[420px] overflow-auto p-4 font-mono text-[13px] leading-relaxed text-[#E6ECFF]">
        <code>{highlightedNodes}</code>
      </pre>
    </div>
  );
}

const ImageArtifactCard = memo(function ImageArtifactCard({
  artifact,
  allowHdExport,
  onZoom,
  onRefine,
}: {
  artifact: ImageArtifact;
  allowHdExport: boolean;
  onZoom: (art: ImageArtifact) => void;
  onRefine: (art: ImageArtifact) => void;
}) {
  const [downloadingPng, setDownloadingPng] = useState(false);

  const handleDownloadSvg = () => {
    const svgText =
      artifact.svgMarkup ||
      (artifact.imageUrl.startsWith('data:image/svg+xml')
        ? decodeURIComponent(artifact.imageUrl.split(',')[1] || '')
        : '');
    if (!svgText) return;
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.id}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = async () => {
    if (downloadingPng) return;
    setDownloadingPng(true);
    try {
      const baseDims =
        ASPECT_RATIO_DIMENSIONS[artifact.aspectRatio] ?? ASPECT_RATIO_DIMENSIONS['1:1'];
      const scale = allowHdExport ? 2 : 1;
      const width = baseDims.w * scale;
      const height = baseDims.h * scale;

      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = artifact.imageUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, width, height);

      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((blob) => resolve(blob), 'image/png'),
      );
      if (!pngBlob) return;
      const url = URL.createObjectURL(pngBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${artifact.id}-${allowHdExport ? '2k' : '1k'}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // Fallback gracefully if offscreen export fails
    } finally {
      setDownloadingPng(false);
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-[#D8E0EE] bg-white p-4 dark:border-[#252D40] dark:bg-[#101525]">
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-[#D8E0EE] bg-[#090B12] dark:border-[#252D40] ${
          ASPECT_RATIO_FRAME_CLASS[artifact.aspectRatio] ?? 'aspect-square max-w-[420px]'
        }`}
      >
        <img
          src={artifact.imageUrl}
          alt={artifact.title}
          onClick={() => onZoom(artifact)}
          className="h-full w-full cursor-zoom-in object-cover transition-transform duration-300 hover:scale-[1.015]"
        />
        <button
          type="button"
          onClick={() => onZoom(artifact)}
          aria-label="Inspect image fullscreen"
          className="absolute right-2.5 bottom-2.5 rounded-lg bg-[#090B12]/80 p-1.5 text-[#F5F7FF] transition-colors hover:bg-[#090B12]/95"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <div className="font-display font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
            {artifact.title}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-[#526079] dark:text-[#929AAF]">
            {artifact.aspectRatio} · {artifact.quality === 'hd' ? '2K HD ready' : '1K standard'}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleDownloadPng()}
            disabled={downloadingPng}
            className="vesper-gradient-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-white transition-all disabled:opacity-50"
          >
            <Download className="h-3 w-3" />
            <span>
              {downloadingPng
                ? 'Rendering...'
                : allowHdExport
                  ? 'PNG (2K HD)'
                  : 'PNG (1K)'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1 rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-2.5 py-1.5 text-[11px] font-medium text-[#0F172A] transition-colors hover:border-[#8B5CF6]/50 dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
          >
            <Download className="h-3 w-3" />
            <span>SVG</span>
          </button>
          <button
            type="button"
            onClick={() => onRefine(artifact)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-2.5 py-1.5 text-[11px] font-medium text-[#0F172A] transition-colors hover:border-[#8B5CF6]/50 hover:text-[#7C3AED] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF] dark:hover:text-[#B9A2FF]"
          >
            <Wand2 className="h-3 w-3" />
            <span>Refine</span>
          </button>
        </div>
      </div>
    </div>
  );
});

const ACTIVITY_MODE_META: Record<
  VesperActivityMode,
  { label: string; description: string; badgeClass: string }
> = {
  coding: {
    label: 'Coding Intelligence',
    description: 'Syntax-checked solutions, architecture & diffs',
    badgeClass:
      'border-[#8B5CF6]/40 bg-[#8B5CF6]/10 text-[#6D28D9] dark:text-[#B9A2FF]',
  },
  research: {
    label: 'Research & Live Sources',
    description: 'Timestamped references & cross-checked facts',
    badgeClass:
      'border-[#0891B2]/40 bg-[#0891B2]/10 text-[#0891B2] dark:text-[#22D3EE]',
  },
  documents: {
    label: 'Document Intelligence',
    description: 'Cross-document synthesis, citations & exports',
    badgeClass:
      'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  learning: {
    label: 'Interactive Learning',
    description: 'Adaptive explanations, examples & mastery checks',
    badgeClass:
      'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  creating: {
    label: 'Creator Studio',
    description: 'Live interactive preview & visual artifacts',
    badgeClass:
      'border-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300',
  },
  general: {
    label: 'Adaptive Workspace',
    description: 'Structured reasoning, memory & verification',
    badgeClass:
      'border-[#D8E0EE] bg-[#EEF2F9] text-[#526079] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#929AAF]',
  },
};

const CONFIDENCE_TIER_STYLES: Record<KnowledgeConfidenceTier, string> = {
  A: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  B: 'border-[#0891B2]/40 bg-[#0891B2]/10 text-[#0891B2] dark:text-[#22D3EE]',
  C: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  D: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300',
};

const TraceBanner = memo(function TraceBanner({ trace }: { trace: PipelineTrace }) {
  const [expanded, setExpanded] = useState(false);

  const routeLabel =
    trace.route === 'google_search'
      ? 'Live Web Search'
      : trace.route === 'training_loop'
        ? 'Research Index'
        : trace.route === 'conversational'
          ? 'Direct Conversation'
          : trace.route === 'image_generator'
            ? 'Image Studio'
            : trace.route === 'verified_database'
              ? 'Verified Facts'
              : trace.route === 'website_builder'
                ? 'Site Builder'
                : 'Website Audit';

  return (
    <div className="mb-2 border-b border-[#D8E0EE] pb-2 dark:border-[#252D40]">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#526079] dark:text-[#929AAF]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-[#7C3AED] dark:text-[#B9A2FF]">
            {routeLabel}
          </span>
          {trace.detectedLanguage && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {trace.detectedLanguage.name}
                {trace.detectedLanguage.isCodeSwitched ? ' (Code-switched)' : ''}
              </span>
            </>
          )}
          {trace.modelUsed && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] text-[#0891B2] dark:text-[#22D3EE]">
                {trace.modelUsed}
              </span>
            </>
          )}
          {trace.mirror && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                Tier {trace.mirror.confidenceTier} ({trace.mirror.confidenceLabel})
              </span>
            </>
          )}
        </div>

        {trace.steps.length > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 text-xs text-[#526079] transition-colors hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF] whitespace-nowrap"
          >
            <span>Trace</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {expanded && (
        <div className="mt-2 space-y-2 rounded-xl border border-[#D8E0EE] bg-[#EEF2F9]/70 p-3 text-xs dark:border-[#252D40] dark:bg-[#101525]">
          {trace.steps.map((step, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="font-mono text-[#526079] tabular-nums dark:text-[#929AAF]">
                0{i + 1}.
              </span>
              <div>
                <span className="font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                  {step.label}:
                </span>{' '}
                <span className="text-[#526079] dark:text-[#929AAF]">
                  {step.detail}
                </span>
              </div>
            </div>
          ))}
          {trace.mirror && trace.mirror.verificationChecks.length > 0 && (
            <div className="border-t border-[#D8E0EE] pt-2 dark:border-[#252D40]">
              <div className="mb-1 text-[11px] font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                Verification Checks (Tier {trace.mirror.confidenceTier} · {trace.mirror.confidenceLabel})
              </div>
              <ul className="space-y-1">
                {trace.mirror.verificationChecks.map((chk, idx) => (
                  <li key={idx} className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                    <span className={chk.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                      {chk.passed ? 'PASS' : 'FLAG'}
                    </span>{' '}
                    · {chk.label}: {chk.detail}
                  </li>
                ))}
              </ul>
              {trace.mirror.epistemicBreakdown && (
                <div className="mt-2 grid gap-1.5 border-t border-[#D8E0EE]/70 pt-2 text-[11px] dark:border-[#252D40]/70 sm:grid-cols-2">
                  <div>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">Tested / Grounded:</span>{' '}
                    <span className="text-[#526079] dark:text-[#929AAF]">
                      {trace.mirror.epistemicBreakdown.tested.length > 0
                        ? trace.mirror.epistemicBreakdown.tested.join('; ')
                        : 'Text synthesis only'}
                    </span>
                  </div>
                  {(trace.mirror.epistemicBreakdown.untested.length > 0 ||
                    trace.mirror.epistemicBreakdown.assumed.length > 0) && (
                    <div>
                      <span className="font-semibold text-amber-700 dark:text-amber-300">Untested / Assumed:</span>{' '}
                      <span className="text-[#526079] dark:text-[#929AAF]">
                        {[
                          ...trace.mirror.epistemicBreakdown.untested,
                          ...trace.mirror.epistemicBreakdown.assumed,
                        ].join('; ')}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

const ActivitySummaryCard = memo(function ActivitySummaryCard({
  summary,
}: {
  summary: TransparentActivitySummary;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div
      data-testid="activity-summary-card"
      className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC]/85 px-3 py-2 text-xs dark:border-[#252D40] dark:bg-[#0E1322]/90"
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-left text-[11px] font-medium text-[#526079] transition-colors hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]"
      >
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-3 w-3 text-[#7C3AED] dark:text-[#B9A2FF]" />
          <span className="font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
            Activity Summary
          </span>
          <span className="hidden truncate text-[#526079] sm:inline dark:text-[#929AAF]">
            · {summary.verified.length} verified check(s)
            {summary.remaining.length > 0 ? ` · ${summary.remaining.length} open item(s)` : ''}
          </span>
        </span>
        {open ? <ChevronUp className="h-3.5 w-3.5 shrink-0" /> : <ChevronDown className="h-3.5 w-3.5 shrink-0" />}
      </button>

      {open && (
        <dl className="mt-2.5 grid gap-2 border-t border-[#D8E0EE] pt-2.5 text-[11px] dark:border-[#252D40]">
          <div>
            <dt className="font-semibold uppercase tracking-wide text-[#7C3AED] dark:text-[#B9A2FF]">Understood</dt>
            <dd className="mt-0.5 text-[#0F172A] dark:text-[#F5F7FF]">{summary.understood}</dd>
          </div>
          <div>
            <dt className="font-semibold uppercase tracking-wide text-[#0891B2] dark:text-[#22D3EE]">Planned</dt>
            <dd className="mt-0.5 text-[#0F172A] dark:text-[#F5F7FF]">{summary.planned}</dd>
          </div>
          <div>
            <dt className="font-semibold uppercase tracking-wide text-[#526079] dark:text-[#929AAF]">Executed</dt>
            <dd className="mt-0.5 text-[#0F172A] dark:text-[#F5F7FF]">
              {summary.executed.join(' · ')}
            </dd>
          </div>
          <div>
            <dt className="font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Verified</dt>
            <dd className="mt-0.5 text-emerald-800 dark:text-emerald-200">
              {summary.verified.join(' · ')}
            </dd>
          </div>
          {summary.remaining.length > 0 && (
            <div>
              <dt className="font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">Remaining</dt>
              <dd className="mt-0.5 text-amber-800 dark:text-amber-200">
                {summary.remaining.join(' · ')}
              </dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
});

export function ChatView({
  isAdmin,
  userName,
  currentPlanId = 'free',
  messages,
  trainingState,
  verifiedFactCount = 0,
  voiceSettings = DEFAULT_VOICE_SETTINGS,
  isSending,
  pendingUserText,
  streamingReplyText,
  errorMessage,
  canRetry,
  onRetry,
  onStopGenerating,
  onRegenerateLast,
  onEditAndResend,
  onTogglePinMessage,
  conversationId,
  onRemoveArtifact,
  onStopTraining,
  onSendMessage,
  authFetch,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [forceRoute, setForceRoute] = useState<ForceRouteMode>('auto');
  const [layoutOverride, setLayoutOverride] = useState<'auto' | WebsiteIntentCategoryId>('auto');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [reasoningMode, setReasoningMode] = useState<ReasoningEffort>('balanced');
  const selectedWebsiteTemplate = useMemo(
    () => getWebsiteTemplateById(selectedTemplateId),
    [selectedTemplateId],
  );
  const [imageAspectRatio, setImageAspectRatio] = useState<ImageAspectRatio>('1:1');
  const [attachments, setAttachments] = useState<MultimodalAttachment[]>([]);
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const [saveNoteError, setSaveNoteError] = useState<string | null>(null);
  const [editingMsgIndex, setEditingMsgIndex] = useState<number | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [activeArtifact, setActiveArtifact] = useState<WebsiteArtifact | null>(null);
  const [pendingHtmlRemovalPrompt, setPendingHtmlRemovalPrompt] = useState<{
    artifactId: string;
    title: string;
    messageId?: string;
  } | null>(null);
  const [htmlRemovalNotice, setHtmlRemovalNotice] = useState<string | null>(null);
  const [zoomedImage, setZoomedImage] = useState<ImageArtifact | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [proHint, setProHint] = useState<string | null>(null);
  const [pinsExpanded, setPinsExpanded] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [exportMenuMsgId, setExportMenuMsgId] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const [localExportsByMsg, setLocalExportsByMsg] = useState<
    Record<string, ExecutionFileArtifact[]>
  >({});
  const highlightTimerRef = useRef<number | null>(null);

  // Real Web Speech API state
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const voiceTranscriptRef = useRef<string>('');
  const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const lastSpokenIdRef = useRef<string | null>(null);
  const prevMsgCountRef = useRef<number>(messages.length);
  const wasStreamingRef = useRef<boolean>(false);
  const [autoScrollLocked, setAutoScrollLocked] = useState<boolean>(() =>
    readAutoScrollLockPref(),
  );
  const [userDetached, setUserDetached] = useState<boolean>(false);

  const pinnedMessages = useMemo(() => getPinnedMessages(messages), [messages]);

  useEffect(() => {
    if (pinnedMessages.length === 0 && pinsExpanded) {
      setPinsExpanded(false);
    }
  }, [pinnedMessages.length, pinsExpanded]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const jumpToMessage = (messageId: string) => {
    const el = document.getElementById(`chat-msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === messageId ? null : prev));
      highlightTimerRef.current = null;
    }, 1800);
  };

  const isPaidOrAdmin = isAdmin || currentPlanId === 'pro' || currentPlanId === 'max';

  const lastAutoOpenedArtifactIdRef = useRef<string | null>(null);
  const prevConversationIdRef = useRef<string | undefined>(conversationId);
  const htmlRemovalTimerRef = useRef<number | null>(null);
  const htmlNoticeTimerRef = useRef<number | null>(null);

  const clearHtmlRemovalTimer = () => {
    if (htmlRemovalTimerRef.current !== null) {
      window.clearTimeout(htmlRemovalTimerRef.current);
      htmlRemovalTimerRef.current = null;
    }
  };

  const showHtmlNotice = (text: string) => {
    setHtmlRemovalNotice(text);
    if (htmlNoticeTimerRef.current !== null) {
      window.clearTimeout(htmlNoticeTimerRef.current);
    }
    htmlNoticeTimerRef.current = window.setTimeout(() => {
      setHtmlRemovalNotice((curr) => (curr === text ? null : curr));
      htmlNoticeTimerRef.current = null;
    }, 4500);
  };

  const openArtifactPreview = useCallback((artifact: WebsiteArtifact) => {
    clearHtmlRemovalTimer();
    setPendingHtmlRemovalPrompt((prev) =>
      prev?.artifactId === artifact.id ? null : prev,
    );
    lastAutoOpenedArtifactIdRef.current = artifact.id;
    setActiveArtifact(artifact);
  }, []);

  const handleClosePreviewPane = () => {
    const closed = activeArtifact;
    setActiveArtifact(null);
    if (!closed) return;
    lastAutoOpenedArtifactIdRef.current = closed.id;
    clearHtmlRemovalTimer();
    setPendingHtmlRemovalPrompt(null);
    const ownerMsg = messages.find((m) => m.artifact?.id === closed.id);
    htmlRemovalTimerRef.current = window.setTimeout(() => {
      htmlRemovalTimerRef.current = null;
      setPendingHtmlRemovalPrompt({
        artifactId: closed.id,
        title: closed.title,
        messageId: ownerMsg?.id,
      });
      if (autoScrollLocked && !userDetached) {
        window.setTimeout(() => {
          scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 40);
      }
    }, HTML_REMOVE_FOLLOWUP_DELAY_MS);
  };

  const handleConfirmRemovePendingHtml = async () => {
    const target = pendingHtmlRemovalPrompt;
    if (!target) return;
    clearHtmlRemovalTimer();
    setPendingHtmlRemovalPrompt(null);
    setActiveArtifact((prev) =>
      prev?.id === target.artifactId ? null : prev,
    );
    if (target.messageId && onRemoveArtifact) {
      await onRemoveArtifact(target.messageId);
    }
    showHtmlNotice(`Removed the HTML file for "${target.title}".`);
  };

  const handleKeepPendingHtml = () => {
    const target = pendingHtmlRemovalPrompt;
    clearHtmlRemovalTimer();
    setPendingHtmlRemovalPrompt(null);
    if (target) {
      showHtmlNotice(`Kept the HTML file for "${target.title}".`);
    }
  };

  useEffect(() => {
    return () => {
      clearHtmlRemovalTimer();
      if (htmlNoticeTimerRef.current !== null) {
        window.clearTimeout(htmlNoticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (prevConversationIdRef.current !== conversationId) {
      prevConversationIdRef.current = conversationId;
      clearHtmlRemovalTimer();
      setPendingHtmlRemovalPrompt(null);
      setHtmlRemovalNotice(null);
      lastAutoOpenedArtifactIdRef.current = null;
      setActiveArtifact(null);
    }

    const last = messages[messages.length - 1];
    if (
      last?.role === 'assistant' &&
      last.artifact &&
      last.artifact.id !== lastAutoOpenedArtifactIdRef.current
    ) {
      lastAutoOpenedArtifactIdRef.current = last.artifact.id;
      clearHtmlRemovalTimer();
      setPendingHtmlRemovalPrompt(null);
      setActiveArtifact(last.artifact);
    } else {
      setActiveArtifact((prev) => {
        if (!prev || prev.id.startsWith('preview-')) return prev;
        return messages.some((m) => m.artifact?.id === prev.id) ? prev : null;
      });
    }
  }, [messages, conversationId]);

  const handleChatScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const decision = resolveAutoScrollOnScroll(
      {
        scrollTop: el.scrollTop,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      },
      autoScrollLocked,
    );
    setUserDetached((prev) =>
      prev === decision.userDetached ? prev : decision.userDetached,
    );
  };

  const scrollToLatest = (behavior: ScrollBehavior = 'smooth') => {
    setUserDetached(false);
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior });
    } else {
      scrollEndRef.current?.scrollIntoView({ behavior });
    }
  };

  const toggleAutoScrollLock = () => {
    setAutoScrollLocked((prev) => {
      const next = !prev;
      writeAutoScrollLockPref(next);
      if (next) {
        setUserDetached(false);
        const el = scrollContainerRef.current;
        if (el) {
          el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        }
      }
      return next;
    });
  };

  useEffect(() => {
    const isNewMessage = messages.length > prevMsgCountRef.current;
    const isCurrentlyStreaming = Boolean(
      isSending && streamingReplyText && streamingReplyText.trim().length > 0,
    );
    const justFinishedStreaming =
      wasStreamingRef.current && !isSending && isNewMessage;
    prevMsgCountRef.current = messages.length;
    wasStreamingRef.current = isCurrentlyStreaming;

    if (!shouldAutoFollowStream({ autoScrollLocked, userDetached })) {
      return;
    }

    const scrollBehavior: ScrollBehavior =
      isCurrentlyStreaming || justFinishedStreaming ? 'auto' : isNewMessage || !streamingReplyText ? 'smooth' : 'auto';

    const el = scrollContainerRef.current;
    if (!el) {
      scrollEndRef.current?.scrollIntoView({ behavior: scrollBehavior });
      return;
    }

    const rafId = window.requestAnimationFrame(() => {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: scrollBehavior,
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [messages.length, isSending, streamingReplyText, autoScrollLocked, userDetached]);

  // Auto-resize composer textarea without forcing layout reflow when empty
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    if (!draft) {
      el.style.height = '40px';
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  // Ctrl/Cmd + K keyboard shortcut to focus composer
  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        composerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  useEffect(() => {
    if (!zoomedImage) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomedImage(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [zoomedImage]);

  // Cleanup speech recognition & synthesis on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors on unmount
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
  };

  const speakText = (msgId: string, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingMessageId === msgId) {
      stopSpeaking();
      return;
    }
    stopSpeaking();
    const cleaned = text
      .replace(/```[\s\S]*?```/g, ' code block omitted ')
      .replace(/[#*_`>]/g, '')
      .slice(0, 1200);
    if (!cleaned.trim()) return;
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = voiceSettings.recognitionLang;
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => setSpeakingMessageId(null);
    setSpeakingMessageId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  // Optional auto read-aloud when user explicitly enables speakReplies in Settings
  useEffect(() => {
    if (!voiceSettings.speakReplies || isSending) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== 'assistant') return;
    if (lastSpokenIdRef.current === last.id) return;
    lastSpokenIdRef.current = last.id;
    speakText(last.id, last.content);
  }, [messages, isSending, voiceSettings.speakReplies]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const next: MultimodalAttachment[] = [];
    for (const file of Array.from(files).slice(0, 4)) {
      const id = `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      if (file.type.startsWith('image/')) {
        if (file.size > 1_500_000) continue;
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
        if (dataUrl) {
          next.push({
            id,
            name: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            kind: 'image',
            dataUrl,
          });
        }
      } else if (/\.(pdf|docx|xlsx|pptx)$/i.test(file.name)) {
        let extractedText = '';
        if (authFetch && file.size <= 4_000_000) {
          try {
            const base64Data = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => {
                const res = String(reader.result || '');
                resolve(res.includes(',') ? res.split(',')[1] : res);
              };
              reader.onerror = () => resolve('');
              reader.readAsDataURL(file);
            });
            if (base64Data) {
              const upRes = await authFetch('/api/files/upload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  originalName: file.name,
                  mimeType: file.type || 'application/octet-stream',
                  base64Data,
                }),
              });
              const payload = await safeParseJsonResponse<{
                file?: { extractedTextPreview?: string };
              }>(upRes).catch(() => ({ file: undefined }));
              extractedText = payload.file?.extractedTextPreview || '';
            }
          } catch {
            extractedText = '';
          }
        }
        next.push({
          id,
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          kind: 'document',
          extractedText: extractedText.slice(0, 24000),
        });
      } else {
        const text = await file.text().catch(() => '');
        const isCode = /\.(ts|tsx|js|jsx|py|sql|html|css|json|yml|yaml)$/i.test(
          file.name,
        );
        next.push({
          id,
          name: file.name,
          mimeType: file.type || 'text/plain',
          sizeBytes: file.size,
          kind: isCode ? 'code' : 'document',
          extractedText: text.slice(0, 24000),
        });
      }
    }
    if (next.length > 0) {
      setAttachments((prev) => [...prev, ...next].slice(0, 4));
    }
  };

  const handleSubmit = async (
    textOverride?: string,
    sendOptions?: { forceRouteOverride?: ForceRouteMode },
  ) => {
    const raw = (textOverride ?? draft).trim();
    const pendingFiles = textOverride ? [] : attachments;

    if (
      pendingHtmlRemovalPrompt &&
      !textOverride &&
      pendingFiles.length === 0
    ) {
      if (isConfirmRemoveHtmlReply(raw)) {
        setDraft('');
        await handleConfirmRemovePendingHtml();
        return;
      }
      if (isDeclineRemoveHtmlReply(raw)) {
        setDraft('');
        handleKeepPendingHtml();
        return;
      }
    }

    const activeTemplate =
      forceRoute === 'website_builder' && !textOverride
        ? selectedWebsiteTemplate
        : null;
    const text =
      raw ||
      (pendingFiles.length > 0
        ? `Please analyze the attached file(s): ${pendingFiles.map((f) => f.name).join(', ')}`
        : activeTemplate
          ? activeTemplate.prompt
          : '');
    if (!text || isSending) {
      return;
    }
    stopSpeaking();
    if (!textOverride) {
      setDraft('');
      setAttachments([]);
    }
    const routeToUse: ForceRouteMode =
      sendOptions?.forceRouteOverride ??
      (forceRoute === 'image'
        ? 'image'
        : forceRoute === 'website_builder'
          ? 'website_builder'
          : 'auto');

    const isWebsitePromptDraft =
      routeToUse === 'website_builder' || detectWebsiteIntent(text);
    const mergedWithTemplate =
      routeToUse === 'website_builder' && activeTemplate
        ? buildPromptWithTemplate(activeTemplate, raw || '')
        : text;
    const finalPrompt =
      isWebsitePromptDraft && layoutOverride !== 'auto' && !textOverride && !activeTemplate
        ? `${mergedWithTemplate}\n\n[Preferred layout: ${layoutOverride.replace(/_/g, ' ')}]`
        : mergedWithTemplate;

    await onSendMessage(
      finalPrompt,
      routeToUse,
      pendingFiles.length > 0 ? pendingFiles : undefined,
      {
        reasoningMode,
        imageAspectRatio,
      },
    );
  };

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const handleSubmitRef = useRef(handleSubmit);
  handleSubmitRef.current = handleSubmit;

  const handleSelectWebsiteTemplate = useCallback(
    (tmpl: WebsiteTemplatePreset | null) => {
      setSelectedTemplateId(tmpl?.id ?? null);
      setLayoutOverride(tmpl ? tmpl.layoutCategoryId : 'auto');
    },
    [],
  );

  const handleBuildWebsiteTemplateNow = useCallback(
    (tmpl: WebsiteTemplatePreset) => {
      setSelectedTemplateId(tmpl.id);
      setLayoutOverride(tmpl.layoutCategoryId);
      const currentDraft = draftRef.current;
      const merged = buildPromptWithTemplate(tmpl, currentDraft);
      if (currentDraft.trim()) setDraft('');
      void handleSubmitRef.current(merged, { forceRouteOverride: 'website_builder' });
    },
    [],
  );

  const handlePreviewWebsiteTemplate = useCallback(
    (tmpl: WebsiteTemplatePreset) => {
      if (tmpl.id === 'cmms-ops') {
        const html = buildCmmsSoftwareHtml({
          title: 'PlantPulse CMMS',
          themeMode: 'light',
          accent: tmpl.palette.accent,
          secondary: tmpl.palette.secondary,
        });
        openArtifactPreview({
          id: `preview-${tmpl.id}-${Date.now()}`,
          title: 'PlantPulse CMMS — Interactive Suite',
          html,
          createdAt: new Date().toISOString(),
          websiteCategory: tmpl.category,
          websiteLayout: tmpl.layoutLabel,
          websiteComponents: [...tmpl.sections],
        });
      }
    },
    [openArtifactPreview],
  );

  const toggleVoiceInput = () => {
    setVoiceError(null);
    if (!speechSupported) {
      setVoiceError('Voice input is not supported in this browser. Try Chrome or Edge.');
      return;
    }
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      const recognition = new SpeechRec();
      recognition.lang = voiceSettings.recognitionLang;
      recognition.continuous = true;
      recognition.interimResults = false;
      voiceTranscriptRef.current = '';

      recognition.onresult = (event) => {
        let added = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal && result[0]?.transcript) {
            added += `${result[0].transcript.trim()} `;
          }
        }
        const cleaned = added.trim();
        if (cleaned) {
          voiceTranscriptRef.current = `${voiceTranscriptRef.current} ${cleaned}`.trim();
          setDraft((prev) => `${prev ? `${prev.trim()} ` : ''}${cleaned}`);
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setVoiceError('Microphone access was denied. Enable mic permissions to dictate.');
        } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
          setVoiceError(`Voice input error: ${event.error || 'unavailable'}.`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        const captured = voiceTranscriptRef.current.trim();
        voiceTranscriptRef.current = '';
        if (voiceSettings.autoSendOnStop && captured && !isSending) {
          void handleSubmit(captured);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setVoiceError('Could not start voice recognition.');
    }
  };

  const showLiveClassifier =
    (forceRoute === 'website_builder' && (draft.trim().length > 0 || layoutOverride !== 'auto')) ||
    (draft.trim().length >= 8 && detectWebsiteIntent(draft));

  const liveSiteIntent = useMemo(() => {
    if (!showLiveClassifier) return null;
    return classifyWebsiteRequestIntent(
      draft,
      layoutOverride === 'auto' ? undefined : layoutOverride,
    );
  }, [showLiveClassifier, draft, layoutOverride]);

  const handleCopyMessage = async (msgId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMessageId(msgId);
      setTimeout(() => setCopiedMessageId(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleExportMarkdown = () => {
    if (!isPaidOrAdmin) {
      setProHint('Markdown export is included in Pro — use Upgrade in the sidebar to unlock it.');
      return;
    }
    if (messages.length === 0) return;
    const mdLines = messages.map(
      (m) => `### ${m.role === 'user' ? 'You' : 'Vesper'}\n\n${m.content}\n`,
    );
    const blob = new Blob([mdLines.join('\n---\n\n')], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vesper-conversation-${Date.now()}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleGenerateAndDownloadExport = async (
    msg: ChatMessage,
    format: 'xlsx' | 'pdf' | 'docx' | 'pptx' | 'csv' | 'json',
  ) => {
    if (!authFetch || exportingFormat) return;
    setExportingFormat(`${msg.id}:${format}`);
    setExportMenuMsgId(null);
    try {
      const titleLine =
        msg.content
          .split('\n')[0]
          ?.replace(/[#*`]/g, '')
          .trim()
          .slice(0, 72) || 'Vesper Export';
      const genRes = await authFetch('/api/exports/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: titleLine,
          content: msg.content,
          format,
        }),
      });
      const payload = await safeParseJsonResponse<{
        artifact?: ExecutionFileArtifact;
      }>(genRes);
      const artifact = payload.artifact;
      if (!genRes.ok || !artifact) return;

      setLocalExportsByMsg((prev) => ({
        ...prev,
        [msg.id]: [...(prev[msg.id] ?? []).filter((f) => f.filename !== artifact.filename), artifact],
      }));

      const dlRes = await authFetch(artifact.downloadUrl);
      if (!dlRes.ok) return;
      const blob = await dlRes.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = artifact.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExportingFormat(null);
    }
  };

  const cleanDisplayName = sanitizeAccountDisplayName(userName);
  const firstName = cleanDisplayName ? cleanDisplayName.split(/\s+/)[0] : '';
  const starterPrompts = isAdmin ? ADMIN_STARTER_PROMPTS : REGULAR_STARTER_PROMPTS;
  const hasMessages = messages.length > 0 || Boolean(pendingUserText);
  const lastMessage = messages[messages.length - 1];
  const lastAssistantMode: VesperActivityMode = useMemo(() => {
    const rev = [...messages].reverse().find((m) => m.role === 'assistant');
    return rev?.activityMode ?? 'general';
  }, [messages]);
  const lastLearningMeta = useMemo(() => {
    const rev = [...messages]
      .reverse()
      .find((m) => m.role === 'assistant' && m.activityMode === 'learning');
    return rev
      ? { topic: rev.learningTopic, level: rev.learningLevel }
      : null;
  }, [messages]);

  const followUpSuggestions =
    !isSending && lastMessage?.role === 'assistant'
      ? lastMessage.imageArtifact
        ? [
            `/imagine ${lastMessage.imageArtifact.prompt}, golden hour sunset lighting`,
            `/imagine ${lastMessage.imageArtifact.prompt}, minimalist line-art variation`,
          ]
        : lastMessage.artifact
          ? [
              'Refine the layout spacing and typography',
              'Add an interactive FAQ section to the webpage',
            ]
          : /```/.test(lastMessage.content)
            ? [
                'Explain time and space complexity briefly',
                'Write clean edge-case unit tests for this code',
              ]
            : [
                'Summarize that in 3 crisp bullet points',
                'Show practical real-world examples for this',
              ]
      : [];

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden bg-[#F6F8FC] dark:bg-[#090B12]">
      <div
        className={`${
          activeArtifact ? 'hidden lg:flex' : 'flex'
        } min-w-0 flex-1 flex-col`}
      >
        {pinnedMessages.length > 0 && (
          <section
            aria-label="Pinned answers"
            data-testid="pinned-messages-bar"
            className="shrink-0 border-b border-[#D8E0EE] bg-white px-4 dark:border-[#252D40] dark:bg-[#0D111E] md:px-8"
          >
            <div className="mx-auto max-w-3xl">
              <div className="flex items-center gap-2 py-2">
                <button
                  type="button"
                  onClick={() => setPinsExpanded((prev) => !prev)}
                  aria-expanded={pinsExpanded}
                  aria-label={
                    pinsExpanded
                      ? 'Collapse pinned answers'
                      : `Expand ${pinnedMessages.length} pinned ${pinnedMessages.length === 1 ? 'answer' : 'answers'}`
                  }
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-0.5 text-left transition-colors hover:text-[#7C3AED] dark:hover:text-[#B9A2FF]"
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#8B5CF6]/35 bg-[#8B5CF6]/12 text-[#7C3AED] dark:text-[#B9A2FF]">
                    <Pin className="h-3.5 w-3.5" />
                  </span>
                  <span className="shrink-0 font-display text-xs font-semibold tracking-tight text-[#0F172A] dark:text-[#F5F7FF]">
                    Pinned · {pinnedMessages.length}
                  </span>
                  {!pinsExpanded && (
                    <span className="min-w-0 flex-1 truncate text-xs text-[#526079] dark:text-[#929AAF]">
                      {formatPinnedPreview(pinnedMessages[0].content, 96)}
                    </span>
                  )}
                  <span className="ml-auto shrink-0 text-[#526079] dark:text-[#929AAF]">
                    {pinsExpanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </span>
                </button>

                {!pinsExpanded && (
                  <button
                    type="button"
                    onClick={() => jumpToMessage(pinnedMessages[0].id)}
                    className="shrink-0 rounded-md px-2 py-1 text-[11px] font-medium text-[#7C3AED] transition-colors hover:bg-[#8B5CF6]/12 dark:text-[#B9A2FF] whitespace-nowrap"
                  >
                    Jump
                  </button>
                )}
              </div>

              {pinsExpanded && (
                <ul className="max-h-56 divide-y divide-[#D8E0EE]/70 overflow-y-auto border-t border-[#D8E0EE]/70 pb-1.5 dark:divide-[#252D40]/80 dark:border-[#252D40]/80">
                  {pinnedMessages.map((pinMsg) => (
                    <li
                      key={`pin-${pinMsg.id}`}
                      className="flex items-start gap-2.5 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => jumpToMessage(pinMsg.id)}
                        className="group min-w-0 flex-1 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-[#EEF2F9]/75 dark:hover:bg-[#151C32]/80"
                      >
                        <div className="flex items-center gap-2 text-[11px] font-medium">
                          <span
                            className={
                              pinMsg.role === 'assistant'
                                ? 'text-[#7C3AED] dark:text-[#B9A2FF]'
                                : 'text-[#526079] dark:text-[#929AAF]'
                            }
                          >
                            {pinMsg.role === 'assistant' ? 'Vesper' : 'You'}
                          </span>
                          <span className="text-[#526079]/70 transition-colors group-hover:text-[#0891B2] dark:text-[#929AAF]/70 dark:group-hover:text-[#22D3EE]">
                            Jump to message
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#0F172A] dark:text-[#E6ECFF]">
                          {formatPinnedPreview(pinMsg.content, 160)}
                        </p>
                      </button>

                      <div className="flex shrink-0 items-center gap-0.5 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(`pin-${pinMsg.id}`, pinMsg.content)}
                          aria-label="Copy pinned message"
                          className="rounded-md p-1.5 text-[#526079] transition-colors hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF]"
                        >
                          {copiedMessageId === `pin-${pinMsg.id}` ? (
                            <Check className="h-3.5 w-3.5 text-[#22D3EE]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {onTogglePinMessage && (
                          <button
                            type="button"
                            onClick={() => void onTogglePinMessage(pinMsg.id, false)}
                            aria-label={`Unpin ${pinMsg.role === 'assistant' ? 'Vesper answer' : 'prompt'}`}
                            className="rounded-md p-1.5 text-[#526079] transition-colors hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={scrollContainerRef}
          onScroll={handleChatScroll}
          className="vesper-chat-canvas flex-1 overflow-y-auto px-4 py-6 md:px-8"
        >
          <div className="mx-auto max-w-3xl">
            {!hasMessages ? (
              <div className="animate-vesper-in flex flex-col items-center py-10 text-center md:py-16">
                <div className="mb-5 flex flex-col items-center gap-3">
                  <div className="rounded-2xl border border-[#D8E0EE] bg-white p-2 shadow-[0_0_40px_-14px_rgba(139,92,246,0.45)] dark:border-[#252D40] dark:bg-[#101525]">
                    <VesperMark className="h-12 w-12" />
                  </div>
                  <div className="font-display text-xs font-bold tracking-[0.28em] text-[#7C3AED] dark:text-[#B9A2FF]">
                    VESPER
                  </div>
                </div>

                <h2 className="vesper-gradient-text font-display text-3xl font-bold tracking-tight sm:text-4xl md:text-[42px] [text-wrap:balance]">
                  {firstName
                    ? `How can I help today, ${firstName}?`
                    : 'Intelligence, distilled.'}
                </h2>
                <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#526079] dark:text-[#929AAF]">
                  Reason through complex problems, write clean code, speak in English, Hindi, or Hinglish, or create with{' '}
                  <span className="font-mono text-xs text-[#0891B2] dark:text-[#22D3EE]">
                    /imagine
                  </span>
                  .
                </p>

                <div className="mt-9 grid w-full gap-3 text-left sm:grid-cols-2">
                  {starterPrompts.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() =>
                          void handleSubmit(item.prompt, {
                            forceRouteOverride: item.forceRoute,
                          })
                        }
                        className="group flex flex-col items-start rounded-2xl border border-[#D8E0EE] bg-white p-4 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#8B5CF6]/60 hover:shadow-[0_12px_30px_-16px_rgba(139,92,246,0.4)] dark:border-[#252D40] dark:bg-[#101525] dark:hover:border-[#8B5CF6]/70"
                      >
                        <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] text-[#526079] transition-colors group-hover:border-[#8B5CF6]/40 group-hover:bg-[#8B5CF6]/12 group-hover:text-[#7C3AED] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#929AAF] dark:group-hover:text-[#B9A2FF]">
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                          {item.title}
                        </span>
                        <span className="mt-1 text-xs leading-relaxed text-[#526079] dark:text-[#929AAF]">
                          {item.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-6 pb-4">
                <div
                  data-testid="vesper-adaptive-mode-bar"
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8E0EE] pb-2.5 text-xs text-[#526079] dark:border-[#252D40] dark:text-[#929AAF]"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                        ACTIVITY_MODE_META[lastAssistantMode].badgeClass
                      }`}
                    >
                      {lastAssistantMode === 'learning' ? (
                        <GraduationCap className="h-3.5 w-3.5" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      <span>{ACTIVITY_MODE_META[lastAssistantMode].label}</span>
                    </span>
                    <span className="hidden text-[11px] text-[#526079] sm:inline dark:text-[#929AAF]">
                      {lastLearningMeta?.topic
                        ? `Topic: ${lastLearningMeta.topic} (${lastLearningMeta.level || 'adaptive'})`
                        : `${ACTIVITY_MODE_META[lastAssistantMode].description} · Independent Chat`}
                    </span>
                    <span
                      data-testid="independent-workspace-tag"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                      title="100% independent across normal chat, coding, Website Builder, Image Studio, and Video Studio — zero Gemini API calls. Live public internet pipeline active."
                    >
                      Independent · Live Web
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportMarkdown}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F172A] transition-colors hover:border-[#8B5CF6]/50 hover:text-[#7C3AED] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#F5F7FF] dark:hover:text-[#B9A2FF]"
                  >
                    <FileDown className="h-3 w-3" />
                    <span>Export .md</span>
                  </button>
                </div>

                {messages.map((msg, msgIdx) => {
                  if (msg.role === 'user') {
                    const isEditingThis = editingMsgIndex === msgIdx;
                    const isHighlighted = highlightedMsgId === msg.id;
                    return (
                      <div
                        key={msg.id}
                        id={`chat-msg-${msg.id}`}
                        className={`group animate-vesper-in flex flex-col items-end gap-1.5 rounded-2xl transition-colors duration-200 ${
                          isHighlighted
                            ? 'ring-2 ring-[#8B5CF6]/60 bg-[#8B5CF6]/[0.06] p-2 -mx-2'
                            : ''
                        }`}
                      >
                        {msg.pinned && (
                          <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7C3AED] dark:text-[#B9A2FF]">
                            <Pin className="h-3 w-3" />
                            <span>Pinned</span>
                          </div>
                        )}
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {msg.attachments.map((att) => (
                              <span
                                key={att.id}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-white px-2.5 py-1 text-[11px] text-[#0F172A] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#F5F7FF]"
                              >
                                {att.kind === 'image' ? (
                                  <ImageIcon className="h-3 w-3 text-[#22D3EE]" />
                                ) : (
                                  <FileText className="h-3 w-3 text-[#B9A2FF]" />
                                )}
                                <span>{att.name}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        {isEditingThis ? (
                          <div className="w-full max-w-[88%] rounded-2xl border border-[#8B5CF6]/60 bg-white p-3 shadow-sm dark:bg-[#101525]">
                            <textarea
                              rows={3}
                              value={editingDraft}
                              onChange={(e) => setEditingDraft(e.target.value)}
                              aria-label="Edit message"
                              className="w-full resize-none rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                            />
                            <div className="mt-2 flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgIndex(null);
                                  setEditingDraft('');
                                }}
                                className="rounded-lg px-2.5 py-1 text-xs font-medium text-[#526079] hover:bg-[#EEF2F9] dark:text-[#929AAF] dark:hover:bg-[#1A2136]"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={!editingDraft.trim() || isSending}
                                onClick={() => {
                                  const nextText = editingDraft.trim();
                                  setEditingMsgIndex(null);
                                  setEditingDraft('');
                                  if (nextText && onEditAndResend) {
                                    void onEditAndResend(msgIdx, nextText, {
                                      reasoningMode,
                                    });
                                  }
                                }}
                                className="vesper-gradient-btn rounded-lg px-3 py-1 text-xs font-semibold text-white disabled:opacity-40"
                              >
                                Save &amp; Send
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="max-w-[85%] rounded-2xl rounded-tr-md border border-[#D8E0EE] bg-[#EEF2F9] px-4 py-3 text-[15px] leading-relaxed text-[#0F172A] whitespace-pre-wrap break-words dark:border-[#252D40] dark:bg-[#151C32] dark:text-[#F5F7FF]">
                              {msg.content}
                            </div>
                            <div className="flex items-center gap-1">
                              {onTogglePinMessage && (
                                <button
                                  type="button"
                                  onClick={() => void onTogglePinMessage(msg.id, !msg.pinned)}
                                  aria-label={msg.pinned ? 'Unpin prompt' : 'Pin prompt'}
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] transition-opacity ${
                                    msg.pinned
                                      ? 'text-[#7C3AED] opacity-100 hover:bg-[#8B5CF6]/12 dark:text-[#B9A2FF]'
                                      : 'text-[#526079] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF]'
                                  }`}
                                >
                                  {msg.pinned ? (
                                    <>
                                      <PinOff className="h-3 w-3" />
                                      <span>Unpin</span>
                                    </>
                                  ) : (
                                    <>
                                      <Pin className="h-3 w-3" />
                                      <span>Pin</span>
                                    </>
                                  )}
                                </button>
                              )}
                              {onEditAndResend && !isSending && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMsgIndex(msgIdx);
                                    setEditingDraft(msg.content);
                                  }}
                                  aria-label="Edit and resend prompt"
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-[#526079] opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF]"
                                >
                                  <Pencil className="h-3 w-3" />
                                  <span>Edit</span>
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  }

                  const showTrace =
                    Boolean(msg.trace) &&
                    (isAdmin || msg.trace?.route === 'image_generator') &&
                    msg.trace!.route !== 'conversational';

                  const validSources = (msg.sources ?? []).filter((s) =>
                    Boolean(safeExternalUrl(s.uri)),
                  );

                  const isLastAssistantMsg = msgIdx === messages.length - 1;
                  const isHighlighted = highlightedMsgId === msg.id;

                  return (
                    <article
                      key={msg.id}
                      id={`chat-msg-${msg.id}`}
                      className={`animate-vesper-in space-y-3 rounded-2xl px-2 py-2 -mx-2 transition-colors duration-200 ${
                        isHighlighted
                          ? 'ring-2 ring-[#8B5CF6]/60 bg-[#8B5CF6]/[0.06]'
                          : ''
                      }`}
                    >
                      {msg.pinned && (
                        <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7C3AED] dark:text-[#B9A2FF]">
                          <Pin className="h-3 w-3" />
                          <span>Pinned answer</span>
                        </div>
                      )}
                      {showTrace && msg.trace && <TraceBanner trace={msg.trace} />}

                      <div className="flex items-start gap-3">
                        <VesperMark className="mt-0.5 h-7 w-7 shrink-0" />
                        <div className="min-w-0 flex-1 space-y-3">
                          <AssistantMarkdownBody content={msg.content} />

                          {msg.taskPlan && <TaskPlanCard plan={msg.taskPlan} />}

                          {msg.imageArtifact && (
                            <ImageArtifactCard
                              artifact={msg.imageArtifact}
                              allowHdExport={isPaidOrAdmin}
                              onZoom={(art) => setZoomedImage(art)}
                              onRefine={(art) => {
                                setForceRoute('image');
                                setImageAspectRatio(
                                  isPaidOrAdmin ? art.aspectRatio : '1:1',
                                );
                                setDraft(`Refine artwork: ${art.prompt}, `);
                                composerRef.current?.focus();
                              }}
                            />
                          )}

                          {validSources.length > 0 && (
                            <div className="rounded-xl border border-[#D8E0EE] bg-[#EEF2F9]/60 px-3 py-2.5 dark:border-[#252D40] dark:bg-[#101525]">
                              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[#526079] uppercase dark:text-[#929AAF]">
                                <Globe className="h-3 w-3 text-[#0891B2] dark:text-[#22D3EE]" />
                                <span>Verified Web Sources</span>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {validSources.slice(0, 6).map((src, idx) => {
                                  const validHref = safeExternalUrl(src.uri);
                                  if (!validHref) return null;
                                  const dateStamp = src.publishedAt || src.fetchedAt;
                                  const formattedDate = dateStamp
                                    ? new Date(dateStamp).toLocaleDateString(undefined, {
                                        month: 'short',
                                        day: 'numeric',
                                      })
                                    : '';
                                  return (
                                    <a
                                      key={`${msg.id}-src-${idx}`}
                                      href={validHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex max-w-[280px] items-center gap-1 rounded-lg border border-[#D8E0EE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0891B2] transition-colors hover:border-[#22D3EE] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#22D3EE]"
                                    >
                                      <span className="truncate">{src.title}</span>
                                      {formattedDate && (
                                        <span className="shrink-0 font-mono text-[10px] text-[#526079] dark:text-[#929AAF]">
                                          ({formattedDate})
                                        </span>
                                      )}
                                      <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                    </a>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {msg.knowledgeGaps?.hasGap &&
                            msg.knowledgeGaps.assumptionsOrUnverified.length > 0 && (
                              <div className="rounded-xl border border-amber-400/40 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
                                <span className="font-semibold">Uncertainty &amp; Gap Notice:</span>{' '}
                                {msg.knowledgeGaps.assumptionsOrUnverified[0]}
                              </div>
                            )}

                          {msg.activitySummary && (
                            <ActivitySummaryCard summary={msg.activitySummary} />
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {msg.confidenceTier && (
                                <span
                                  data-testid="confidence-badge"
                                  title={
                                    msg.epistemicBreakdown?.tested?.[0] ||
                                    `Confidence Tier ${msg.confidenceTier} calibrated from real verification checks & sources`
                                  }
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                                    CONFIDENCE_TIER_STYLES[msg.confidenceTier]
                                  }`}
                                >
                                  <ShieldCheck className="h-3 w-3" />
                                  <span>
                                    Tier {msg.confidenceTier} ·{' '}
                                    {msg.confidenceLabel || 'Verified'}
                                  </span>
                                </span>
                              )}

                              {msg.providerUsed === 'kestrel-native' && (
                                <span
                                  data-testid="independent-engine-badge"
                                  title="Generated autonomously by Vesper with zero external LLM API calls"
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-2 py-1 font-mono text-[10px] font-medium text-[#526079] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#929AAF] whitespace-nowrap"
                                >
                                  <span>{msg.artifact ? 'Independent Coder' : 'Adaptive · Independent'}</span>
                                </span>
                              )}

                              {msg.activityMode === 'learning' && msg.learningTopic && (
                                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                                  <GraduationCap className="h-3 w-3" />
                                  <span>
                                    {msg.learningLevel || 'adaptive'} · {msg.learningTopic}
                                  </span>
                                </span>
                              )}

                              {msg.artifact && (
                                <button
                                  type="button"
                                  onClick={() => openArtifactPreview(msg.artifact!)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/12 px-3 py-1.5 text-xs font-medium text-[#6D28D9] transition-colors hover:bg-[#8B5CF6]/20 dark:text-[#B9A2FF] whitespace-nowrap"
                                >
                                  <Layout className="h-3.5 w-3.5" />
                                  <span>Open Live Preview: {msg.artifact.title}</span>
                                </button>
                              )}
                              {[...(msg.fileArtifacts ?? []), ...(localExportsByMsg[msg.id] ?? [])].map(
                                (fileArt) => (
                                  <button
                                    key={fileArt.id}
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const res = authFetch
                                          ? await authFetch(fileArt.downloadUrl)
                                          : await fetch(fileArt.downloadUrl);
                                        if (!res.ok) return;
                                        const blob = await res.blob();
                                        const url = URL.createObjectURL(blob);
                                        const a = document.createElement('a');
                                        a.href = url;
                                        a.download = fileArt.filename;
                                        document.body.appendChild(a);
                                        a.click();
                                        a.remove();
                                        URL.revokeObjectURL(url);
                                      } catch {
                                        // ignore download error gracefully
                                      }
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#8B5CF6]/60 dark:border-[#252D40] dark:bg-[#101525] dark:text-[#F5F7FF] whitespace-nowrap"
                                  >
                                    <FileSpreadsheet className="h-3.5 w-3.5 text-[#22D3EE]" />
                                    <span>
                                      Download {fileArt.filename} ({fileArt.rowCount} rows)
                                    </span>
                                    <Download className="h-3 w-3" />
                                  </button>
                                ),
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1">
                              {authFetch && !msg.artifact && msg.content.trim().length > 20 && (
                                <div className="relative">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExportMenuMsgId((curr) =>
                                        curr === msg.id ? null : msg.id,
                                      )
                                    }
                                    aria-expanded={exportMenuMsgId === msg.id}
                                    aria-label="Export response as Excel, PDF, Word, or PowerPoint"
                                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#526079] transition-colors hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF] whitespace-nowrap"
                                  >
                                    <FileDown className="h-3.5 w-3.5" />
                                    <span>
                                      {exportingFormat?.startsWith(`${msg.id}:`)
                                        ? 'Exporting...'
                                        : 'Export'}
                                    </span>
                                  </button>
                                  {exportMenuMsgId === msg.id && (
                                    <div
                                      role="menu"
                                      className="absolute right-0 bottom-full z-30 mb-1.5 flex min-w-[160px] flex-col rounded-xl border border-[#D8E0EE] bg-white p-1 shadow-lg dark:border-[#252D40] dark:bg-[#101525]"
                                    >
                                      {(
                                        [
                                          { fmt: 'xlsx', label: 'Excel (.xlsx)' },
                                          { fmt: 'pdf', label: 'PDF Document (.pdf)' },
                                          { fmt: 'docx', label: 'Word Doc (.docx)' },
                                          { fmt: 'pptx', label: 'PowerPoint (.pptx)' },
                                          { fmt: 'csv', label: 'CSV Table (.csv)' },
                                          { fmt: 'json', label: 'Structured JSON (.json)' },
                                        ] as const
                                      ).map((item) => (
                                        <button
                                          key={item.fmt}
                                          type="button"
                                          role="menuitem"
                                          onClick={() =>
                                            void handleGenerateAndDownloadExport(msg, item.fmt)
                                          }
                                          className="rounded-lg px-2.5 py-1.5 text-left text-xs text-[#0F172A] transition-colors hover:bg-[#EEF2F9] dark:text-[#F5F7FF] dark:hover:bg-[#1A2136]"
                                        >
                                          {item.label}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                              {typeof window !== 'undefined' && 'speechSynthesis' in window && (
                                <button
                                  type="button"
                                  onClick={() => speakText(msg.id, msg.content)}
                                  aria-label={
                                    speakingMessageId === msg.id
                                      ? 'Stop reading response'
                                      : 'Read response aloud'
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#526079] transition-colors hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF] whitespace-nowrap"
                                >
                                  {speakingMessageId === msg.id ? (
                                    <>
                                      <VolumeX className="h-3.5 w-3.5 text-[#22D3EE]" />
                                      <span className="text-[#22D3EE]">Stop</span>
                                    </>
                                  ) : (
                                    <Volume2 className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}

                              {isLastAssistantMsg && !isSending && onRegenerateLast && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onRegenerateLast({ reasoningMode })
                                  }
                                  aria-label="Regenerate response"
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#526079] transition-colors hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF] whitespace-nowrap"
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  <span>Regenerate</span>
                                </button>
                              )}

                              {authFetch && (
                                <button
                                  type="button"
                                  disabled={savingNoteId === msg.id}
                                  onClick={async () => {
                                    if (!authFetch) return;
                                    setSavingNoteId(msg.id);
                                    setSaveNoteError(null);
                                    try {
                                      const snippet = msg.content
                                        .replace(/[#*_`>]/g, '')
                                        .trim()
                                        .slice(0, 290);
                                      const res = await authFetch('/api/memory-notes', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({
                                          content: snippet || 'Saved assistant insight',
                                          category: 'note',
                                        }),
                                      });
                                      const payload = await safeParseJsonResponse<{ error?: string }>(
                                        res,
                                      ).catch(() => ({ error: undefined }));
                                      if (!res.ok) {
                                        setSaveNoteError(
                                          payload.error || 'Could not save memory note.',
                                        );
                                        return;
                                      }
                                      setSavedNoteId(msg.id);
                                      setTimeout(() => setSavedNoteId(null), 2400);
                                    } catch {
                                      setSaveNoteError('Could not save note right now.');
                                    } finally {
                                      setSavingNoteId(null);
                                    }
                                  }}
                                  aria-label="Save response to Memory Notes"
                                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-[#526079] transition-colors hover:bg-[#EEF2F9] hover:text-[#0F172A] disabled:opacity-50 dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF] whitespace-nowrap"
                                >
                                  {savedNoteId === msg.id ? (
                                    <>
                                      <Check className="h-3.5 w-3.5 text-[#22D3EE]" />
                                      <span className="text-[#22D3EE]">Saved</span>
                                    </>
                                  ) : (
                                    <>
                                      <BookmarkPlus className="h-3.5 w-3.5" />
                                      <span>
                                        {savingNoteId === msg.id ? 'Saving...' : 'Save Note'}
                                      </span>
                                    </>
                                  )}
                                </button>
                              )}

                              {onTogglePinMessage && (
                                <button
                                  type="button"
                                  onClick={() => void onTogglePinMessage(msg.id, !msg.pinned)}
                                  aria-label={msg.pinned ? 'Unpin answer' : 'Pin answer'}
                                  aria-pressed={Boolean(msg.pinned)}
                                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs transition-colors whitespace-nowrap ${
                                    msg.pinned
                                      ? 'bg-[#8B5CF6]/12 font-medium text-[#7C3AED] hover:bg-[#8B5CF6]/20 dark:text-[#B9A2FF]'
                                      : 'text-[#526079] hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF]'
                                  }`}
                                >
                                  {msg.pinned ? (
                                    <>
                                      <PinOff className="h-3.5 w-3.5" />
                                      <span>Pinned</span>
                                    </>
                                  ) : (
                                    <>
                                      <Pin className="h-3.5 w-3.5" />
                                      <span>Pin</span>
                                    </>
                                  )}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleCopyMessage(msg.id, msg.content)}
                                aria-label="Copy response"
                                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-[#526079] transition-colors hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF] whitespace-nowrap"
                              >
                                {copiedMessageId === msg.id ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-[#22D3EE]" />
                                    <span className="text-[#22D3EE]">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}

                {saveNoteError && (
                  <div
                    role="status"
                    className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"
                  >
                    <span>{saveNoteError}</span>
                    <button
                      type="button"
                      onClick={() => setSaveNoteError(null)}
                      aria-label="Dismiss note save error"
                      className="text-amber-700 hover:text-amber-900 dark:text-amber-300"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {followUpSuggestions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {followUpSuggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => handleSubmit(suggestion)}
                        className="rounded-xl border border-[#D8E0EE] bg-white px-3 py-1.5 text-xs font-medium text-[#526079] transition-all hover:border-[#8B5CF6]/60 hover:text-[#7C3AED] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#929AAF] dark:hover:text-[#B9A2FF]"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}

                {pendingUserText && (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-md border border-[#D8E0EE] bg-[#EEF2F9] px-4 py-3 text-[15px] leading-relaxed text-[#0F172A] whitespace-pre-wrap break-words dark:border-[#252D40] dark:bg-[#151C32] dark:text-[#F5F7FF]">
                      {pendingUserText}
                    </div>
                  </div>
                )}

                {isSending && streamingReplyText && streamingReplyText.trim().length > 0 ? (
                  <article
                    aria-live="polite"
                    data-testid="streaming-message"
                    className="flex items-start gap-3"
                  >
                    <VesperMark className="mt-0.5 h-7 w-7 shrink-0" />
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className={`vesper-streaming-md ${ASSISTANT_MARKDOWN_CLASS}`}>
                        <Markdown
                          remarkPlugins={MARKDOWN_REMARK_PLUGINS}
                          components={MARKDOWN_COMPONENTS}
                        >
                          {streamingReplyText}
                        </Markdown>
                      </div>
                      {shouldShowTrailingStreamCursor(streamingReplyText) && (
                        <span
                          data-testid="streaming-cursor"
                          aria-hidden="true"
                          className="vesper-stream-cursor"
                        />
                      )}
                      <span
                        data-testid="streaming-cursor-indicator"
                        className="sr-only"
                      >
                        Streaming response in progress
                      </span>
                    </div>
                  </article>
                ) : isSending ? (
                  <div className="flex items-center gap-3 py-2 text-sm text-[#526079] dark:text-[#929AAF]">
                    <VesperMark className="h-6 w-6 shrink-0" />
                    <div className="flex items-center gap-1" aria-hidden="true">
                      <span className="vesper-dot-1 h-1.5 w-1.5 rounded-full bg-[#8B5CF6]" />
                      <span className="vesper-dot-2 h-1.5 w-1.5 rounded-full bg-[#B9A2FF]" />
                      <span className="vesper-dot-3 h-1.5 w-1.5 rounded-full bg-[#22D3EE]" />
                    </div>
                    <span className="text-xs">
                      {forceRoute === 'image'
                        ? 'Composing artwork...'
                        : reasoningMode === 'deep'
                          ? 'Deep thinking...'
                          : 'Thinking...'}
                    </span>
                    <span aria-hidden="true" className="vesper-stream-cursor !h-3.5 !w-1.5" />
                  </div>
                ) : null}

                <div ref={scrollEndRef} />
              </div>
            )}
          </div>
        </div>

        {(userDetached || (!autoScrollLocked && isSending)) && hasMessages && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-4">
            <button
              type="button"
              data-testid="jump-to-latest-btn"
              onClick={() => scrollToLatest('smooth')}
              className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#D8E0EE] bg-white/95 px-3.5 py-1.5 text-xs font-medium text-[#0F172A] shadow-[0_8px_28px_-8px_rgba(9,11,18,0.45)] lg:backdrop-blur-md transition hover:border-[#8B5CF6]/60 hover:text-[#7C3AED] dark:border-[#252D40] dark:bg-[#101525]/95 dark:text-[#F5F7FF] dark:hover:border-[#22D3EE]/50 dark:hover:text-[#22D3EE]"
            >
              {isSending && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22D3EE] shadow-[0_0_8px_rgba(34,211,238,0.9)]"
                />
              )}
              <ArrowDown className="h-3.5 w-3.5" />
              <span>{isSending ? 'Jump to live stream' : 'Jump to latest'}</span>
            </button>
          </div>
        )}
        </div>

        {(errorMessage || voiceError) && (
          <div role="alert" className="mx-auto mb-2 w-full max-w-3xl px-4 md:px-8">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-400/50 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              <span className="flex-1">{errorMessage || voiceError}</span>
              <div className="flex items-center gap-2">
                {voiceError && !errorMessage && (
                  <button
                    type="button"
                    onClick={() => setVoiceError(null)}
                    aria-label="Dismiss voice error"
                    className="rounded-md p-1 hover:bg-red-500/20"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                {canRetry && onRetry && !isSending && errorMessage && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1 rounded-md border border-red-400/50 bg-white/80 px-2.5 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:bg-[#090B12] dark:text-red-200 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {pendingHtmlRemovalPrompt && (
          <div className="mx-auto mb-2 w-full max-w-3xl px-4 md:px-8">
            <article
              data-testid="html-removal-prompt"
              role="status"
              aria-live="polite"
              className="flex items-start gap-3 rounded-2xl border border-[#8B5CF6]/40 bg-white px-4 py-3 shadow-sm dark:border-[#8B5CF6]/35 dark:bg-[#101525]"
            >
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#8B5CF6]/15 text-[#7C3AED] dark:text-[#B9A2FF]">
                <VesperMark className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <p className="text-sm font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                    Can I remove the HTML file for{' '}
                    <span className="font-semibold">
                      {pendingHtmlRemovalPrompt.title}
                    </span>
                    ?
                  </p>
                  <p className="mt-0.5 text-xs text-[#526079] dark:text-[#929AAF]">
                    Reply &ldquo;yes&rdquo; in chat to remove it, or choose an option below.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="confirm-remove-html-btn"
                    onClick={() => void handleConfirmRemovePendingHtml()}
                    className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700"
                  >
                    Yes, remove HTML file
                  </button>
                  <button
                    type="button"
                    data-testid="keep-html-btn"
                    onClick={handleKeepPendingHtml}
                    className="rounded-xl border border-[#D8E0EE] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#EEF2F9] dark:border-[#252D40] dark:bg-[#141A2E] dark:text-[#F5F7FF] dark:hover:bg-[#1C243D]"
                  >
                    No, keep it
                  </button>
                </div>
              </div>
            </article>
          </div>
        )}

        {htmlRemovalNotice && !pendingHtmlRemovalPrompt && (
          <div className="mx-auto mb-2 w-full max-w-3xl px-4 md:px-8">
            <div
              role="status"
              data-testid="html-removal-notice"
              className="flex items-center justify-between gap-2 rounded-xl border border-[#D8E0EE] bg-[#F4F7FC] px-3.5 py-2 text-xs text-[#334155] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#CBD5E1]"
            >
              <span>{htmlRemovalNotice}</span>
              <button
                type="button"
                onClick={() => setHtmlRemovalNotice(null)}
                aria-label="Dismiss HTML file notice"
                className="text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Floating Obsidian Composer */}
        <div className="kestrel-glass-dock border-t border-[#D8E0EE]/70 px-4 pt-2.5 pb-4 dark:border-[#252D40]/70 md:px-8">
          <div className="mx-auto max-w-3xl">
            <div className="mb-2 flex items-center justify-between gap-2 overflow-x-auto pb-0.5">
              <div className="flex shrink-0 items-center gap-2">
                {/* Reasoning Depth Selector */}
                <div
                  role="group"
                  aria-label="Reasoning depth"
                  className="inline-flex items-center gap-0.5 rounded-xl border border-[#D8E0EE] bg-white p-0.5 dark:border-[#252D40] dark:bg-[#101525]"
                >
                  {(
                    [
                      { id: 'fast', label: 'Fast', requiresPaid: false },
                      { id: 'balanced', label: 'Balanced', requiresPaid: false },
                      { id: 'deep', label: 'Deep Think', requiresPaid: true },
                    ] as const
                  ).map((mode) => {
                    const locked = mode.requiresPaid && !isPaidOrAdmin;
                    const active = reasoningMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          if (locked) {
                            setProHint('Deep Think is included in Pro — use Upgrade in the sidebar to unlock it.');
                            return;
                          }
                          setProHint(null);
                          setReasoningMode(mode.id);
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#8B5CF6]/16 text-[#6D28D9] dark:bg-[#8B5CF6]/24 dark:text-[#F5F7FF]'
                            : locked
                              ? 'text-[#526079]/60 hover:text-[#0F172A] dark:text-[#929AAF]/60 dark:hover:text-[#F5F7FF]'
                              : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
                        }`}
                      >
                        <span>{mode.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Image Mode Toggle */}
                <button
                  type="button"
                  onClick={() =>
                    setForceRoute((curr) => (curr === 'image' ? 'auto' : 'image'))
                  }
                  aria-pressed={forceRoute === 'image'}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    forceRoute === 'image'
                      ? 'border-[#8B5CF6] bg-[#8B5CF6]/15 text-[#6D28D9] dark:text-[#B9A2FF]'
                      : 'border-[#D8E0EE] bg-white text-[#526079] hover:border-[#8B5CF6]/40 hover:text-[#0F172A] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>Image Studio</span>
                </button>

                {/* Aspect Ratio Selector */}
                {forceRoute === 'image' && (
                  <div
                    role="group"
                    aria-label="Image aspect ratio"
                    className="inline-flex items-center gap-0.5 rounded-xl border border-[#D8E0EE] bg-white p-0.5 dark:border-[#252D40] dark:bg-[#101525]"
                  >
                    {(['1:1', '16:9', '9:16', '4:3', '3:4'] as const).map(
                      (ratio) => {
                        const locked = ratio !== '1:1' && !isPaidOrAdmin;
                        const active = imageAspectRatio === ratio;
                        return (
                          <button
                            key={ratio}
                            type="button"
                            onClick={() => {
                              if (locked) {
                                setProHint(`Aspect ratio ${ratio} is included in Pro — use Upgrade in the sidebar to unlock it.`);
                                return;
                              }
                              setProHint(null);
                              setImageAspectRatio(ratio);
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#8B5CF6]/18 text-[#7C3AED] dark:text-[#22D3EE]'
                                : locked
                                  ? 'text-[#526079]/60 hover:text-[#0F172A] dark:text-[#929AAF]/60'
                                  : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF]'
                            }`}
                          >
                            <span>{ratio}</span>
                          </button>
                        );
                      },
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setForceRoute((curr) =>
                      curr === 'website_builder' ? 'auto' : 'website_builder',
                    )
                  }
                  aria-pressed={forceRoute === 'website_builder'}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    forceRoute === 'website_builder'
                      ? 'border-[#22D3EE] bg-[#22D3EE]/12 text-[#0891B2] dark:text-[#22D3EE]'
                      : 'border-[#D8E0EE] bg-white text-[#526079] hover:border-[#22D3EE]/50 hover:text-[#0F172A] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
                  }`}
                >
                  <Layout className="h-3.5 w-3.5" />
                  <span>Site Builder</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {trainingState?.status === 'running' && onStopTraining && (
                  <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    <span className="whitespace-nowrap">
                      Training loop ({verifiedFactCount} facts)
                    </span>
                    <button
                      type="button"
                      onClick={() => onStopTraining()}
                      className="inline-flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-red-700 whitespace-nowrap"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                      <span>Stop</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  data-testid="auto-scroll-lock-toggle"
                  onClick={toggleAutoScrollLock}
                  aria-pressed={autoScrollLocked}
                  title={
                    autoScrollLocked
                      ? 'Auto-scroll lock is ON (follows new messages). Click to pause.'
                      : 'Auto-scroll lock is OFF (scroll stays where you read). Click to resume.'
                  }
                  className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    autoScrollLocked
                      ? 'border-[#22D3EE]/50 bg-[#22D3EE]/10 text-[#0891B2] hover:bg-[#22D3EE]/16 dark:text-[#22D3EE]'
                      : 'border-[#D8E0EE] bg-white text-[#526079] hover:border-[#8B5CF6]/50 hover:text-[#0F172A] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
                  }`}
                >
                  {autoScrollLocked ? (
                    <Lock className="h-3 w-3" />
                  ) : (
                    <Unlock className="h-3 w-3" />
                  )}
                  <span>{autoScrollLocked ? 'Auto-scroll' : 'Scroll paused'}</span>
                </button>

                <span className="hidden text-[11px] text-[#526079] dark:text-[#929AAF] md:inline">
                  Ctrl+K · Enter
                </span>
              </div>
            </div>

            {showLiveClassifier && liveSiteIntent && (
              <div
                data-testid="website-intent-classifier-bar"
                className="mb-2 rounded-xl border border-[#D8E0EE] bg-white px-3 py-2 text-xs dark:border-[#252D40] dark:bg-[#101525]"
              >
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Layout className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
                    <span className="shrink-0 font-semibold text-[#0891B2] dark:text-[#22D3EE]">
                      {liveSiteIntent.overridden ? 'Pinned:' : 'Auto-Detected:'}
                    </span>
                    <span className="truncate font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                      {liveSiteIntent.categoryLabel}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[#526079] dark:text-[#929AAF]">
                      ({Math.round(liveSiteIntent.confidence * 100)}%)
                    </span>
                    <span className="hidden truncate text-[#526079] dark:text-[#929AAF] xl:inline">
                      · {liveSiteIntent.layoutLabel}
                    </span>
                  </div>
                  <p
                    className="mt-0.5 truncate text-[11px] text-[#526079] dark:text-[#929AAF]"
                    title={liveSiteIntent.recommendedComponents.join(' · ')}
                  >
                    {liveSiteIntent.matchedSignals.length > 0 && !liveSiteIntent.overridden
                      ? `Signals: ${liveSiteIntent.matchedSignals.slice(0, 3).join(', ')} · `
                      : ''}
                    Components: {liveSiteIntent.recommendedComponents.slice(0, 3).join(' · ')}
                  </p>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#D8E0EE]/80 pt-1.5 dark:border-[#252D40]/80">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-[#526079] dark:text-[#929AAF]">
                      Core layouts:
                    </span>
                    {CORE_WEBSITE_LAYOUT_TRACKS.map((track) => {
                      const isSelected = liveSiteIntent.categoryId === track.categoryId;
                      const isPinned = layoutOverride === track.categoryId;
                      return (
                        <button
                          key={track.categoryId}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() =>
                            setLayoutOverride((prev) =>
                              prev === track.categoryId ? 'auto' : track.categoryId,
                            )
                          }
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            isSelected
                              ? isPinned
                                ? 'border-[#8B5CF6] bg-[#8B5CF6] text-white'
                                : 'border-[#8B5CF6] bg-[#8B5CF6]/15 text-[#6D28D9] dark:text-[#B9A2FF]'
                              : 'border-[#D8E0EE] bg-[#F6F8FC] text-[#526079] hover:border-[#8B5CF6]/60 hover:text-[#0F172A] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
                          }`}
                        >
                          {track.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                  <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-[#526079] dark:text-[#929AAF]">
                    <span className="hidden sm:inline">Layout:</span>
                    <select
                      aria-label="Website layout override"
                      value={layoutOverride}
                      onChange={(e) =>
                        setLayoutOverride(e.target.value as 'auto' | WebsiteIntentCategoryId)
                      }
                      className="max-w-[190px] rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-2 py-1 text-[11px] font-medium text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                    >
                      <option value="auto">Auto-detect</option>
                      {WEBSITE_LAYOUT_CATALOG.map((spec) => (
                        <option key={spec.categoryId} value={spec.categoryId}>
                          {spec.categoryLabel}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            )}

            {forceRoute === 'website_builder' && (
              <WebsiteTemplateSelector
                selectedTemplateId={selectedTemplateId}
                onSelectTemplate={handleSelectWebsiteTemplate}
                onBuildTemplateNow={handleBuildWebsiteTemplateNow}
                onPreviewTemplate={handlePreviewWebsiteTemplate}
              />
            )}

            {proHint && (
              <div className="mb-2 text-[11px] text-[#526079] dark:text-[#929AAF]">
                {proHint}
              </div>
            )}

            {attachments.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {attachments.map((att) => (
                  <span
                    key={att.id}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#D8E0EE] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#F5F7FF]"
                  >
                    {att.kind === 'image' && att.dataUrl ? (
                      <img
                        src={att.dataUrl}
                        alt={att.name}
                        className="h-7 w-7 rounded-md border border-[#D8E0EE] object-cover dark:border-[#252D40]"
                      />
                    ) : att.kind === 'image' ? (
                      <ImageIcon className="h-3.5 w-3.5 text-[#22D3EE]" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 text-[#B9A2FF]" />
                    )}
                    <span className="max-w-[160px] truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((a) => a.id !== att.id))
                      }
                      aria-label={`Remove ${att.name}`}
                      className="text-[#526079] hover:text-red-500 dark:text-[#929AAF]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmit();
              }}
              className="vesper-composer flex items-end gap-1.5 rounded-2xl border border-[#D8E0EE] bg-white p-2.5 shadow-sm transition-colors dark:border-[#252D40] dark:bg-[#101525]"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.pdf,.docx,.xlsx,.pptx,.txt,.md,.json,.ts,.tsx,.js,.jsx,.py,.sql,.csv,.html,.css,.yml,.yaml"
                className="hidden"
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach files or screenshots"
                title="Attach images, logs, docs, or source files"
                className="rounded-xl p-2 text-[#526079] transition-colors hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF]"
              >
                <Paperclip className="h-4 w-4" />
              </button>

              <textarea
                ref={composerRef}
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                aria-label="Message Vesper"
                placeholder={
                  isListening
                    ? 'Listening — speak now...'
                    : forceRoute === 'image'
                      ? 'Describe the artwork to create...'
                      : forceRoute === 'website_builder' && selectedWebsiteTemplate
                        ? `Describe your site using ${selectedWebsiteTemplate.name} (or press Send for starter)...`
                        : forceRoute === 'website_builder'
                          ? 'Describe your website or pick a template above...'
                          : 'Ask Vesper anything...'
                }
                className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-sm leading-5 text-[#0F172A] placeholder:truncate placeholder:text-[#6B7A96] focus:outline-none dark:text-[#F5F7FF] dark:placeholder:text-[#929AAF]/70"
              />

              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={!speechSupported && !isListening}
                aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                aria-pressed={isListening}
                title={
                  !speechSupported
                    ? 'Voice input unavailable in this browser'
                    : isListening
                      ? 'Stop voice input'
                      : `Dictate (${voiceSettings.recognitionLang})`
                }
                className={`rounded-xl p-2 transition-all disabled:cursor-not-allowed disabled:opacity-35 ${
                  isListening
                    ? 'vesper-voice-active bg-[#8B5CF6] text-white'
                    : 'text-[#526079] hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#B9A2FF]'
                }`}
              >
                {isListening ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>

              {isSending && onStopGenerating ? (
                <button
                  type="button"
                  onClick={onStopGenerating}
                  aria-label="Stop generating"
                  title="Stop generating response"
                  className="rounded-xl bg-red-600 p-2.5 text-white transition-all hover:bg-red-700"
                >
                  <Square className="h-4 w-4 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={
                    isSending ||
                    (!draft.trim() &&
                      attachments.length === 0 &&
                      !(forceRoute === 'website_builder' && selectedWebsiteTemplate))
                  }
                  aria-label="Send message"
                  className="vesper-gradient-btn rounded-xl p-2.5 text-white transition-all disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </form>
          </div>
        </div>
      </div>

      {activeArtifact && (
        <WebsitePreviewPane
          artifact={activeArtifact}
          onClose={handleClosePreviewPane}
        />
      )}

      {zoomedImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomedImage.title}
          onClick={() => setZoomedImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090B12]/88 p-4 lg:backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl border border-[#252D40] bg-[#101525] p-3 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setZoomedImage(null)}
              aria-label="Close image lightbox"
              className="absolute top-4 right-4 z-10 rounded-lg bg-[#090B12]/70 p-1.5 text-[#F5F7FF] hover:bg-[#090B12]"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={zoomedImage.imageUrl}
              alt={zoomedImage.title}
              className="max-h-[78vh] w-auto rounded-xl object-contain"
            />
            <div className="mt-2.5 flex items-center justify-between px-1 text-xs text-[#F5F7FF]">
              <span className="font-display font-medium">{zoomedImage.title}</span>
              <span className="font-mono text-[#929AAF]">
                {zoomedImage.aspectRatio}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
