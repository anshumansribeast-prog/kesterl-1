import { isValidElement, type ReactNode, useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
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
  Image as ImageIcon,
  Layout,
  Loader2,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Paperclip,
  Pencil,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  ImageArtifact,
  ImageAspectRatio,
  IndianVoicePersonaId,
  IndianVoiceProfileId,
  LanguageCode,
  MultimodalAttachment,
  PipelineTrace,
  ReasoningEffort,
  SubscriptionTierId,
  TrainingLoopState,
  UsageQuotaStatus,
  UserKestrelPreferences,
  VerifiedFact,
  WebsiteArtifact,
} from '../types/assistant';
import {
  DEFAULT_VOICE_PERSONA_ID,
  DEFAULT_VOICE_PROFILE_ID,
  resolveIndianBcp47,
  speakWithIndianVoicePipeline,
  stopIndianSpeechPlayback,
} from '../utils/indianSpeechEngine';
import { sanitizeAccountDisplayName } from '../utils/greetingsCatalog';
import { safeParseJsonResponse } from '../utils/kestrelApi';
import { VesperMark } from './Sidebar';
import { WebsitePreviewPane } from './WebsitePreviewPane';
import { LiveVoiceCallPane } from './LiveVoiceCallPane';

export type ForceRouteMode = 'auto' | 'website_builder' | 'image';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface ChatViewProps {
  isAdmin: boolean;
  userName: string;
  currentPlanId?: SubscriptionTierId;
  usage?: UsageQuotaStatus;
  messages: ChatMessage[];
  trainingState?: TrainingLoopState;
  verifiedFactCount?: number;
  preferredLanguage?: LanguageCode;
  voiceOutputEnabled?: boolean;
  voiceProfile?: IndianVoiceProfileId;
  voicePersona?: IndianVoicePersonaId;
  voiceRate?: number;
  voicePitch?: number;
  onVoicePreferencesChange?: (
    patch: Partial<Omit<UserKestrelPreferences, 'userId' | 'updatedAt'>>,
  ) => void;
  isSending: boolean;
  pendingUserText?: string | null;
  streamingReplyText?: string | null;
  errorMessage: string | null;
  errorCode?: string | null;
  canRetry?: boolean;
  onRetry?: () => void;
  onOpenPlansModal?: () => void;
  onStopGenerating?: () => void;
  onRegenerateLast?: (options?: {
    reasoningMode?: ReasoningEffort;
  }) => Promise<void>;
  onEditAndResend?: (
    messageIndex: number,
    newText: string,
    options?: { reasoningMode?: ReasoningEffort },
  ) => Promise<void>;
  onStopTraining?: () => Promise<void>;
  onSendMessage: (
    text: string,
    forceRoute: ForceRouteMode,
    attachments?: MultimodalAttachment[],
    options?: {
      voiceMode?: boolean;
      reasoningMode?: ReasoningEffort;
      imageAspectRatio?: ImageAspectRatio;
    },
  ) => Promise<void>;
  verifiedFacts?: VerifiedFact[];
  authFetch?: (input: string, init?: RequestInit) => Promise<Response>;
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
      '/imagine Mist-covered alpine peaks bathed in warm terracotta twilight, minimalist editorial poster style',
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
    hint: 'Clean multi-line code blocks with one-click copy',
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
      '/imagine Architectural desert observatory beneath a starry sky, warm bronze and obsidian palette',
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
  const languageLabel = langMatch ? langMatch[1] : 'code';
  const rawCode = extractNodeText(children).replace(/\n$/, '');

  const handleCopy = async () => {
    if (!rawCode) return;
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[#3A3832] bg-[#1E1D1A]">
      <div className="flex items-center justify-between border-b border-[#3A3832] bg-[#262520] px-3.5 py-1.5 text-[11px] text-[#A39F95]">
        <span className="font-mono uppercase tracking-wider">{languageLabel}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#F0EEE6] transition-colors hover:bg-[#3A3832]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[#D97757]" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="m-0 max-h-96 overflow-auto p-4 text-xs leading-relaxed text-[#F0EEE6]">
        {children}
      </pre>
    </div>
  );
}

function ImageArtifactCard({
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
    <div className="my-3 overflow-hidden rounded-2xl border border-[#E6E3DA] bg-[#FFFFFF] p-4 shadow-xs dark:border-[#3A3832] dark:bg-[#292824]">
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-[#E6E3DA] bg-[#1A1917] dark:border-[#3A3832] ${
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
          className="absolute right-2.5 bottom-2.5 rounded-lg bg-black/55 p-1.5 text-white backdrop-blur-xs transition-colors hover:bg-black/80"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <div className="font-display font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
            {artifact.title}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-[#6E6B63] dark:text-[#A39F95]">
            {artifact.aspectRatio} · {artifact.quality === 'hd' ? '2K HD ready' : '1K standard'}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleDownloadPng()}
            disabled={downloadingPng}
            className="inline-flex items-center gap-1 rounded-lg bg-[#D97757] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#C66242] disabled:opacity-50"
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
            className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3DA] bg-[#FAF9F5] px-2.5 py-1.5 text-[11px] font-medium text-[#1A1918] transition-colors hover:bg-[#F3F1EA] dark:border-[#3A3832] dark:bg-[#21201D] dark:text-[#F0EEE6] dark:hover:bg-[#3A3832]"
          >
            <Download className="h-3 w-3" />
            <span>SVG</span>
          </button>
          <button
            type="button"
            onClick={() => onRefine(artifact)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3DA] bg-[#FAF9F5] px-2.5 py-1.5 text-[11px] font-medium text-[#1A1918] transition-colors hover:border-[#D97757]/50 hover:text-[#D97757] dark:border-[#3A3832] dark:bg-[#21201D] dark:text-[#F0EEE6]"
          >
            <Wand2 className="h-3 w-3" />
            <span>Refine</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function TraceBanner({ trace }: { trace: PipelineTrace }) {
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
    <div className="mb-2.5 border-b border-[#E6E3DA] pb-2 dark:border-[#3A3832]">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E6B63] dark:text-[#A39F95]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-[#D97757]">{routeLabel}</span>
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
              <span className="font-mono text-[11px]">{trace.modelUsed}</span>
            </>
          )}
        </div>

        {trace.steps.length > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 text-xs text-[#6E6B63] transition-colors hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:text-[#F0EEE6] whitespace-nowrap"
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
        <div className="mt-2 space-y-1.5 rounded-xl bg-[#F3F1EA] p-3 text-xs dark:bg-[#21201D]">
          {trace.steps.map((step, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="font-mono text-[#6E6B63] tabular-nums dark:text-[#A39F95]">
                0{i + 1}.
              </span>
              <div>
                <span className="font-medium text-[#1A1918] dark:text-[#F0EEE6]">
                  {step.label}:
                </span>{' '}
                <span className="text-[#6E6B63] dark:text-[#A39F95]">
                  {step.detail}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ChatView({
  isAdmin,
  userName,
  currentPlanId = 'free',
  messages,
  trainingState,
  verifiedFactCount = 0,
  preferredLanguage = 'auto',
  voiceOutputEnabled = false,
  voiceProfile = DEFAULT_VOICE_PROFILE_ID,
  voicePersona = DEFAULT_VOICE_PERSONA_ID,
  voiceRate,
  voicePitch,
  onVoicePreferencesChange,
  isSending,
  pendingUserText,
  streamingReplyText,
  errorMessage,
  errorCode,
  canRetry,
  onRetry,
  onOpenPlansModal,
  onStopGenerating,
  onRegenerateLast,
  onEditAndResend,
  onStopTraining,
  onSendMessage,
  authFetch,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [forceRoute, setForceRoute] = useState<ForceRouteMode>('auto');
  const [reasoningMode, setReasoningMode] = useState<ReasoningEffort>('balanced');
  const [imageAspectRatio, setImageAspectRatio] = useState<ImageAspectRatio>('1:1');
  const [attachments, setAttachments] = useState<MultimodalAttachment[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const [saveNoteError, setSaveNoteError] = useState<string | null>(null);
  const [editingMsgIndex, setEditingMsgIndex] = useState<number | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [activeArtifact, setActiveArtifact] = useState<WebsiteArtifact | null>(
    null,
  );
  const [zoomedImage, setZoomedImage] = useState<ImageArtifact | null>(null);
  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const lastAutoSpokenIdRef = useRef<string | null>(null);

  const isPaidOrAdmin = isAdmin || currentPlanId === 'pro' || currentPlanId === 'max';

  useEffect(() => {
    const last = messages[messages.length - 1];
    if (last?.role === 'assistant' && last.artifact) {
      setActiveArtifact((prev) =>
        prev?.id === last.artifact?.id ? prev : last.artifact ?? null,
      );
    } else if (
      activeArtifact &&
      !messages.some((m) => m.artifact?.id === activeArtifact.id)
    ) {
      setActiveArtifact(null);
    }
  }, [messages, activeArtifact]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending, streamingReplyText]);

  useEffect(() => {
    if (!zoomedImage) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomedImage(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [zoomedImage]);

  const speakText = (msgId: string, text: string, bcp47?: string) => {
    stopIndianSpeechPlayback();
    if (speakingMessageId === msgId) {
      setSpeakingMessageId(null);
      return;
    }
    setSpeakingMessageId(msgId);
    void speakWithIndianVoicePipeline({
      text,
      authFetch,
      preferNeuralTts: !voiceOutputEnabled,
      options: {
        profileId: voiceProfile,
        personaId: voicePersona,
        preferredLanguage,
        hintedBcp47: bcp47,
        rateOverride: voiceRate,
        pitchOverride: voicePitch,
        lexiconEnabled: true,
        bilingualSegmentSwitch: true,
        fastCadence: voiceOutputEnabled,
        ttsTimeoutMs: 1450,
      },
      onEnd: () =>
        setSpeakingMessageId((curr) => (curr === msgId ? null : curr)),
      onError: () =>
        setSpeakingMessageId((curr) => (curr === msgId ? null : curr)),
    });
  };

  useEffect(() => {
    if (!voiceOutputEnabled || voiceCallOpen) return;
    const last = messages[messages.length - 1];
    if (
      last?.role === 'assistant' &&
      last.id !== lastAutoSpokenIdRef.current &&
      !isSending
    ) {
      lastAutoSpokenIdRef.current = last.id;
      speakText(last.id, last.content, last.detectedLanguage?.bcp47);
    }
  }, [messages, voiceOutputEnabled, voiceCallOpen, isSending]);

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

  const toggleVoiceInput = () => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = resolveIndianBcp47(
      preferredLanguage === 'hi' ? 'hi-IN' : 'en-IN',
      preferredLanguage,
    );
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const first = event.results?.[0]?.[0]?.transcript;
      if (first) {
        setDraft((prev) => (prev.trim() ? `${prev.trim()} ${first}` : first));
      }
    };
    recognition.onerror = () => setIsRecording(false);
    recognition.onend = () => setIsRecording(false);
    recognitionRef.current = recognition;
    setIsRecording(true);
    recognition.start();
  };

  const speechInputSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition,
    );

  const handleSubmit = async (
    textOverride?: string,
    sendOptions?: { voiceMode?: boolean; forceRouteOverride?: ForceRouteMode },
  ) => {
    const raw = (textOverride ?? draft).trim();
    const pendingFiles = textOverride ? [] : attachments;
    const text =
      raw ||
      (pendingFiles.length > 0
        ? `Please analyze the attached file(s): ${pendingFiles.map((f) => f.name).join(', ')}`
        : '');
    if (!text || isSending) {
      return;
    }
    if (!textOverride) {
      setDraft('');
      setAttachments([]);
    }
    const routeToUse: ForceRouteMode =
      sendOptions?.forceRouteOverride ??
      (forceRoute === 'image'
        ? 'image'
        : isAdmin
          ? forceRoute
          : 'auto');
    const useVoice = Boolean(sendOptions?.voiceMode || voiceOutputEnabled);

    await onSendMessage(
      text,
      routeToUse,
      pendingFiles.length > 0 ? pendingFiles : undefined,
      {
        ...(useVoice ? { voiceMode: true } : {}),
        reasoningMode,
        imageAspectRatio,
      },
    );
  };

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
      onOpenPlansModal?.();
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

  const cleanDisplayName = sanitizeAccountDisplayName(userName);
  const firstName = cleanDisplayName ? cleanDisplayName.split(/\s+/)[0] : '';
  const starterPrompts = isAdmin ? ADMIN_STARTER_PROMPTS : REGULAR_STARTER_PROMPTS;
  const hasMessages = messages.length > 0 || Boolean(pendingUserText);
  const lastMessage = messages[messages.length - 1];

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
    <div className="flex h-full min-h-0 flex-1 overflow-hidden bg-[#FAF9F5] dark:bg-[#1A1917]">
      <div
        className={`${
          activeArtifact ? 'hidden lg:flex' : 'flex'
        } min-w-0 flex-1 flex-col`}
      >
        <div className="kestrel-chat-canvas flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <div className="mx-auto max-w-3xl">
            {!hasMessages ? (
              <div className="animate-kestrel-in py-8 md:py-16">
                <div className="mb-4 flex items-center gap-3">
                  <VesperMark className="h-9 w-9 shrink-0" />
                  <span className="text-xs font-medium tracking-wide text-[#6E6B63] dark:text-[#A39F95]">
                    {isAdmin
                      ? 'Vesper Admin Studio'
                      : `${currentPlanId.toUpperCase()} Workspace`}
                  </span>
                </div>

                <h1 className="font-display text-3xl font-semibold tracking-tight text-[#1A1918] dark:text-[#F0EEE6] md:text-4xl [text-wrap:balance]">
                  {firstName
                    ? `How can I help you today, ${firstName}?`
                    : 'How can I help you today?'}
                </h1>
                <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#6E6B63] dark:text-[#A39F95]">
                  Ask naturally in English, Hindi, or Hinglish — generate artwork with{' '}
                  <span className="font-mono text-xs text-[#D97757]">/imagine</span>,
                  write clean code, build interactive websites, or save Memory Notes.
                </p>

                <div className="mt-8 grid gap-3 sm:grid-cols-2">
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
                        className="group flex flex-col items-start rounded-2xl border border-[#E6E3DA] bg-[#FFFFFF] p-4 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#D97757]/60 hover:shadow-sm dark:border-[#3A3832] dark:bg-[#292824] dark:hover:border-[#D97757]/60"
                      >
                        <div className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-[#F3F1EA] text-[#6E6B63] transition-colors group-hover:bg-[#D97757]/15 group-hover:text-[#D97757] dark:bg-[#21201D] dark:text-[#A39F95]">
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className="font-display text-sm font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                          {item.title}
                        </span>
                        <span className="mt-1 text-xs leading-relaxed text-[#6E6B63] dark:text-[#A39F95]">
                          {item.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-6 pb-4">
                <div className="flex items-center justify-between border-b border-[#E6E3DA] pb-2.5 text-xs text-[#6E6B63] dark:border-[#3A3832] dark:text-[#A39F95]">
                  <span>
                    {messages.length} message{messages.length === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    onClick={handleExportMarkdown}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E3DA] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-medium text-[#1A1918] transition-colors hover:border-[#D97757]/50 hover:text-[#D97757] dark:border-[#3A3832] dark:bg-[#292824] dark:text-[#F0EEE6]"
                  >
                    {!isPaidOrAdmin && <Lock className="h-3 w-3 text-[#D97757]" />}
                    <FileDown className="h-3 w-3" />
                    <span>Export .md</span>
                  </button>
                </div>

                {messages.map((msg, msgIdx) => {
                  if (msg.role === 'user') {
                    const isEditingThis = editingMsgIndex === msgIdx;
                    return (
                      <div
                        key={msg.id}
                        className="group animate-kestrel-in flex flex-col items-end gap-1.5"
                      >
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {msg.attachments.map((att) => (
                              <span
                                key={att.id}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3DA] bg-[#FFFFFF] px-2.5 py-1 text-[11px] text-[#1A1918] dark:border-[#3A3832] dark:bg-[#292824] dark:text-[#F0EEE6]"
                              >
                                {att.kind === 'image' ? (
                                  <ImageIcon className="h-3 w-3 text-[#D97757]" />
                                ) : (
                                  <FileText className="h-3 w-3 text-[#D97757]" />
                                )}
                                <span>{att.name}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        {isEditingThis ? (
                          <div className="w-full max-w-[88%] rounded-2xl border border-[#D97757]/50 bg-[#FFFFFF] p-3 shadow-sm dark:bg-[#292824]">
                            <textarea
                              rows={3}
                              value={editingDraft}
                              onChange={(e) => setEditingDraft(e.target.value)}
                              aria-label="Edit message"
                              className="w-full resize-none rounded-lg border border-[#E6E3DA] bg-[#FAF9F5] px-3 py-2 text-sm text-[#1A1918] focus:border-[#D97757] focus:outline-none dark:border-[#3A3832] dark:bg-[#1A1917] dark:text-[#F0EEE6]"
                            />
                            <div className="mt-2 flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgIndex(null);
                                  setEditingDraft('');
                                }}
                                className="rounded-lg px-2.5 py-1 text-xs font-medium text-[#6E6B63] hover:bg-[#F3F1EA] dark:text-[#A39F95] dark:hover:bg-[#3A3832]"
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
                                className="rounded-lg bg-[#D97757] px-3 py-1 text-xs font-medium text-white hover:bg-[#C66242] disabled:opacity-40"
                              >
                                Save &amp; Send
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="max-w-[85%] rounded-2xl bg-[#EFECE4] px-4 py-3 text-[15px] leading-relaxed text-[#1A1918] whitespace-pre-wrap break-words dark:bg-[#2A2824] dark:text-[#F0EEE6]">
                              {msg.content}
                            </div>
                            {onEditAndResend && !isSending && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgIndex(msgIdx);
                                  setEditingDraft(msg.content);
                                }}
                                aria-label="Edit and resend prompt"
                                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-[#6E6B63] opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 hover:bg-[#F3F1EA] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:bg-[#292824] dark:hover:text-[#F0EEE6]"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>Edit</span>
                              </button>
                            )}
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

                  return (
                    <article
                      key={msg.id}
                      className="animate-kestrel-in space-y-3 py-1"
                    >
                      {showTrace && msg.trace && <TraceBanner trace={msg.trace} />}

                      <div className="flex items-start gap-3">
                        <VesperMark className="mt-1 h-6 w-6 shrink-0" />
                        <div className="min-w-0 flex-1 space-y-3">
                          <div className="space-y-2.5 text-[15px] leading-[1.7] text-[#1A1918] dark:text-[#F0EEE6] [&_h1]:font-display [&_h1]:mt-3 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:font-display [&_h2]:mt-3 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-2.5 [&_h3]:text-sm [&_h3]:font-semibold [&_p]:leading-[1.7] [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-[#D97757]/60 [&_blockquote]:pl-3 [&_blockquote]:text-[#6E6B63] dark:[&_blockquote]:text-[#A39F95] [&_pre_code]:whitespace-pre [&_code]:font-mono [&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-[#EAE7DD] [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:text-xs dark:[&_:not(pre)>code]:bg-[#292824] [&_a]:text-[#D97757] [&_a]:underline [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-[#E6E3DA] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left dark:[&_th]:border-[#3A3832] [&_td]:border [&_td]:border-[#E6E3DA] [&_td]:px-2.5 [&_td]:py-1.5 dark:[&_td]:border-[#3A3832]">
                            <Markdown
                              remarkPlugins={[remarkGfm]}
                              components={{
                                pre: ({ children }) => (
                                  <MarkdownPreBlock>{children}</MarkdownPreBlock>
                                ),
                              }}
                            >
                              {msg.content}
                            </Markdown>
                          </div>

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
                              }}
                            />
                          )}

                          {validSources.length > 0 && (
                            <div className="rounded-xl border border-[#E6E3DA] bg-[#F3F1EA]/70 px-3 py-2.5 dark:border-[#3A3832] dark:bg-[#21201D]">
                              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[#6E6B63] uppercase dark:text-[#A39F95]">
                                <Globe className="h-3 w-3 text-[#D97757]" />
                                <span>Verified Web Sources</span>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {validSources.slice(0, 6).map((src, idx) => {
                                  const validHref = safeExternalUrl(src.uri);
                                  if (!validHref) return null;
                                  return (
                                    <a
                                      key={`${msg.id}-src-${idx}`}
                                      href={validHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex max-w-[260px] items-center gap-1 rounded-lg border border-[#E6E3DA] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium text-[#D97757] transition-colors hover:border-[#D97757] dark:border-[#3A3832] dark:bg-[#292824]"
                                    >
                                      <span className="truncate">{src.title}</span>
                                      <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                    </a>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {msg.artifact && (
                                <button
                                  type="button"
                                  onClick={() => setActiveArtifact(msg.artifact!)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D97757]/40 bg-[#D97757]/10 px-3 py-1.5 text-xs font-medium text-[#D97757] transition-colors hover:bg-[#D97757]/20 whitespace-nowrap"
                                >
                                  <Layout className="h-3.5 w-3.5" />
                                  <span>Open Live Preview: {msg.artifact.title}</span>
                                </button>
                              )}
                              {msg.fileArtifacts &&
                                msg.fileArtifacts.map((fileArt) => (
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
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E3DA] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#1A1918] transition-colors hover:border-[#D97757] dark:border-[#3A3832] dark:bg-[#292824] dark:text-[#F0EEE6] whitespace-nowrap"
                                  >
                                    <FileSpreadsheet className="h-3.5 w-3.5 text-[#D97757]" />
                                    <span>
                                      Download {fileArt.filename} ({fileArt.rowCount} rows)
                                    </span>
                                    <Download className="h-3 w-3" />
                                  </button>
                                ))}
                            </div>

                            <div className="flex flex-wrap items-center gap-1">
                              {isLastAssistantMsg && !isSending && onRegenerateLast && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onRegenerateLast({ reasoningMode })
                                  }
                                  aria-label="Regenerate response"
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#6E6B63] transition-colors hover:bg-[#F3F1EA] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:bg-[#292824] dark:hover:text-[#F0EEE6] whitespace-nowrap"
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  <span>Regenerate</span>
                                </button>
                              )}

                              {typeof window !== 'undefined' && 'speechSynthesis' in window && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    speakText(
                                      msg.id,
                                      msg.content,
                                      msg.detectedLanguage?.bcp47,
                                    )
                                  }
                                  aria-label="Read response aloud"
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#6E6B63] transition-colors hover:bg-[#F3F1EA] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:bg-[#292824] dark:hover:text-[#F0EEE6] whitespace-nowrap"
                                >
                                  <Volume2
                                    className={`h-3.5 w-3.5 ${
                                      speakingMessageId === msg.id ? 'text-[#D97757]' : ''
                                    }`}
                                  />
                                  <span>
                                    {speakingMessageId === msg.id ? 'Stop' : 'Speak'}
                                  </span>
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
                                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-[#6E6B63] transition-colors hover:bg-[#F3F1EA] hover:text-[#1A1918] disabled:opacity-50 dark:text-[#A39F95] dark:hover:bg-[#292824] dark:hover:text-[#F0EEE6] whitespace-nowrap"
                                >
                                  {savedNoteId === msg.id ? (
                                    <>
                                      <Check className="h-3.5 w-3.5 text-[#D97757]" />
                                      <span>Saved Note</span>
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

                              <button
                                type="button"
                                onClick={() => handleCopyMessage(msg.id, msg.content)}
                                aria-label="Copy response"
                                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-[#6E6B63] transition-colors hover:bg-[#F3F1EA] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:bg-[#292824] dark:hover:text-[#F0EEE6] whitespace-nowrap"
                              >
                                {copiedMessageId === msg.id ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-[#D97757]" />
                                    <span>Copied</span>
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
                        className="rounded-xl border border-[#E6E3DA] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#6E6B63] transition-all hover:border-[#D97757] hover:text-[#D97757] dark:border-[#3A3832] dark:bg-[#292824] dark:text-[#A39F95] dark:hover:text-[#D97757]"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}

                {pendingUserText && (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl bg-[#EFECE4] px-4 py-3 text-[15px] leading-relaxed text-[#1A1918] whitespace-pre-wrap break-words dark:bg-[#2A2824] dark:text-[#F0EEE6]">
                      {pendingUserText}
                    </div>
                  </div>
                )}

                {isSending && streamingReplyText ? (
                  <article aria-live="polite" className="flex items-start gap-3 py-1">
                    <VesperMark className="mt-1 h-6 w-6 shrink-0" />
                    <div className="min-w-0 flex-1 space-y-2.5 text-[15px] leading-[1.7] text-[#1A1918] dark:text-[#F0EEE6] [&_pre_code]:whitespace-pre [&_code]:font-mono">
                      <Markdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          pre: ({ children }) => <MarkdownPreBlock>{children}</MarkdownPreBlock>,
                        }}
                      >
                        {streamingReplyText}
                      </Markdown>
                    </div>
                  </article>
                ) : isSending ? (
                  <div className="flex items-center gap-3 py-2 text-sm text-[#6E6B63] dark:text-[#A39F95]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#D97757]" />
                    <span>
                      {forceRoute === 'image'
                        ? 'Composing artwork...'
                        : reasoningMode === 'deep'
                          ? 'Deep thinking...'
                          : 'Thinking...'}
                    </span>
                  </div>
                ) : null}

                <div ref={scrollEndRef} />
              </div>
            )}
          </div>
        </div>

        {errorMessage && (
          <div role="alert" className="mx-auto mb-2 w-full max-w-3xl px-4 md:px-8">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <span className="flex-1">{errorMessage}</span>
              <div className="flex items-center gap-2">
                {(errorCode === 'FREE_LIMIT_REACHED' ||
                  errorCode === 'PLAN_UPGRADE_REQUIRED') &&
                  onOpenPlansModal && (
                    <button
                      type="button"
                      onClick={onOpenPlansModal}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#D97757] px-3 py-1 text-xs font-semibold text-white hover:bg-[#C66242] whitespace-nowrap"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Upgrade Plan</span>
                    </button>
                  )}
                {canRetry && onRetry && !isSending && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 dark:border-red-800 dark:bg-red-950 dark:text-red-200 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Claude-style Composer */}
        <div className="border-t border-[#E6E3DA] bg-[#FAF9F5]/95 px-4 py-3.5 dark:border-[#3A3832] dark:bg-[#1A1917]/95 md:px-8">
          <div className="mx-auto max-w-3xl">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {/* Reasoning Depth Selector */}
                <div
                  role="group"
                  aria-label="Reasoning depth"
                  className="inline-flex items-center gap-0.5 rounded-lg border border-[#E6E3DA] bg-[#F3F1EA] p-0.5 dark:border-[#3A3832] dark:bg-[#21201D]"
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
                            onOpenPlansModal?.();
                            return;
                          }
                          setReasoningMode(mode.id);
                        }}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#FFFFFF] text-[#1A1918] shadow-2xs dark:bg-[#292824] dark:text-[#F0EEE6]'
                            : 'text-[#6E6B63] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:text-[#F0EEE6]'
                        }`}
                      >
                        {locked && <Lock className="h-2.5 w-2.5 text-[#D97757]" />}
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
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    forceRoute === 'image'
                      ? 'border-[#D97757] bg-[#D97757]/12 text-[#D97757]'
                      : 'border-[#E6E3DA] bg-[#F3F1EA] text-[#6E6B63] hover:text-[#1A1918] dark:border-[#3A3832] dark:bg-[#21201D] dark:text-[#A39F95] dark:hover:text-[#F0EEE6]'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>Image Studio</span>
                </button>

                {/* Aspect Ratio Selector (visible in Image Mode) */}
                {forceRoute === 'image' && (
                  <div
                    role="group"
                    aria-label="Image aspect ratio"
                    className="inline-flex items-center gap-0.5 rounded-lg border border-[#E6E3DA] bg-[#F3F1EA] p-0.5 dark:border-[#3A3832] dark:bg-[#21201D]"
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
                                onOpenPlansModal?.();
                                return;
                              }
                              setImageAspectRatio(ratio);
                            }}
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#FFFFFF] text-[#D97757] shadow-2xs dark:bg-[#292824]'
                                : 'text-[#6E6B63] hover:text-[#1A1918] dark:text-[#A39F95]'
                            }`}
                          >
                            {locked && <Lock className="h-2.5 w-2.5" />}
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
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    forceRoute === 'website_builder'
                      ? 'border-[#D97757] bg-[#D97757]/12 text-[#D97757]'
                      : 'border-[#E6E3DA] bg-[#F3F1EA] text-[#6E6B63] hover:text-[#1A1918] dark:border-[#3A3832] dark:bg-[#21201D] dark:text-[#A39F95] dark:hover:text-[#F4F3EE]'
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

                <span className="hidden text-[11px] text-[#6E6B63] dark:text-[#A39F95] sm:inline">
                  Enter to send · Shift+Enter for new line
                </span>
              </div>
            </div>

            {attachments.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {attachments.map((att) => (
                  <span
                    key={att.id}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#E6E3DA] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#1A1918] dark:border-[#3A3832] dark:bg-[#292824] dark:text-[#F0EEE6]"
                  >
                    {att.kind === 'image' && att.dataUrl ? (
                      <img
                        src={att.dataUrl}
                        alt={att.name}
                        className="h-7 w-7 rounded-md border border-[#E6E3DA] object-cover dark:border-[#3A3832]"
                      />
                    ) : att.kind === 'image' ? (
                      <ImageIcon className="h-3.5 w-3.5 text-[#D97757]" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 text-[#D97757]" />
                    )}
                    <span className="max-w-[160px] truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((a) => a.id !== att.id))
                      }
                      aria-label={`Remove ${att.name}`}
                      className="text-[#6E6B63] hover:text-red-500"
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
              className="flex items-end gap-1.5 rounded-2xl border border-[#E6E3DA] bg-[#FFFFFF] p-2.5 shadow-sm transition-all focus-within:border-[#D97757] focus-within:ring-2 focus-within:ring-[#D97757]/20 dark:border-[#3A3832] dark:bg-[#292824] dark:focus-within:border-[#D97757]"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.txt,.md,.json,.ts,.tsx,.js,.jsx,.py,.sql,.csv,.html,.css,.yml,.yaml"
                className="hidden"
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                onClick={() => setVoiceCallOpen((prev) => !prev)}
                aria-label="Toggle Live Voice Call"
                title="Start live 2-way voice conversation in Hindi or English"
                className={`rounded-xl p-2 transition-colors ${
                  voiceCallOpen
                    ? 'bg-[#D97757] text-white'
                    : 'text-[#6E6B63] hover:bg-[#F3F1EA] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:bg-[#3A3832] dark:hover:text-[#F0EEE6]'
                }`}
              >
                <PhoneCall className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach files or screenshots"
                title="Attach images, logs, docs, or source files"
                className="rounded-xl p-2 text-[#6E6B63] transition-colors hover:bg-[#F3F1EA] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:bg-[#3A3832] dark:hover:text-[#F0EEE6]"
              >
                <Paperclip className="h-4 w-4" />
              </button>

              {speechInputSupported && (
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  aria-label={isRecording ? 'Stop voice input' : 'Start voice input'}
                  title="Speak in English, Hindi, Hinglish, or 17+ languages"
                  className={`rounded-xl p-2 transition-colors ${
                    isRecording
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'text-[#6E6B63] hover:bg-[#F3F1EA] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:bg-[#3A3832] dark:hover:text-[#F0EEE6]'
                  }`}
                >
                  {isRecording ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>
              )}

              <textarea
                rows={2}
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
                  forceRoute === 'image'
                    ? 'Describe the artwork or scene you want Vesper Image Studio to create...'
                    : 'Reply to Vesper in English, Hindi, or Hinglish, or type /imagine ...'
                }
                className="max-h-40 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-[#1A1918] placeholder:text-[#6E6B63]/70 focus:outline-none dark:text-[#F0EEE6] dark:placeholder:text-[#A39F95]/70"
              />

              {isSending && onStopGenerating ? (
                <button
                  type="button"
                  onClick={onStopGenerating}
                  aria-label="Stop generating"
                  title="Stop generating response"
                  className="rounded-full bg-red-600 p-2.5 text-white transition-all hover:bg-red-700"
                >
                  <Square className="h-4 w-4 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isSending || (!draft.trim() && attachments.length === 0)}
                  aria-label="Send message"
                  className="rounded-full bg-[#D97757] p-2.5 text-white transition-all hover:bg-[#C66242] disabled:cursor-not-allowed disabled:opacity-40"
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
          onClose={() => setActiveArtifact(null)}
        />
      )}

      {zoomedImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomedImage.title}
          onClick={() => setZoomedImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl border border-[#3A3832] bg-[#1A1917] p-3 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setZoomedImage(null)}
              aria-label="Close image lightbox"
              className="absolute right-4 top-4 z-10 rounded-lg bg-black/60 p-1.5 text-white hover:bg-black/85"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={zoomedImage.imageUrl}
              alt={zoomedImage.title}
              className="max-h-[78vh] w-auto rounded-xl object-contain"
            />
            <div className="mt-2.5 flex items-center justify-between px-1 text-xs text-[#F0EEE6]">
              <span className="font-display font-medium">{zoomedImage.title}</span>
              <span className="font-mono text-[#A39F95]">
                {zoomedImage.aspectRatio}
              </span>
            </div>
          </div>
        </div>
      )}

      {voiceCallOpen && (
        <LiveVoiceCallPane
          isOpen={voiceCallOpen}
          onClose={() => setVoiceCallOpen(false)}
          onSendMessage={async (text, opts) => {
            await handleSubmit(text, opts);
          }}
          lastAssistantMessage={messages[messages.length - 1]}
          isSending={isSending}
          preferredLanguage={preferredLanguage}
          voiceProfile={voiceProfile}
          voicePersona={voicePersona}
          voiceRate={voiceRate}
          voicePitch={voicePitch}
          authFetch={authFetch}
          onVoicePreferencesChange={onVoicePreferencesChange}
        />
      )}
    </div>
  );
}
