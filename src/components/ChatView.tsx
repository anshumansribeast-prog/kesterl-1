import { useEffect, useMemo, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowUp,
  BookmarkPlus,
  Bot,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe,
  Image as ImageIcon,
  Layout,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  PhoneCall,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AgentInstance,
  ChatMessage,
  IndianVoicePersonaId,
  IndianVoiceProfileId,
  LanguageCode,
  MultimodalAttachment,
  PipelineTrace,
  TrainingLoopState,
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
import { WebsitePreviewPane } from './WebsitePreviewPane';
import { LiveVoiceCallPane } from './LiveVoiceCallPane';

export type ForceRouteMode = 'auto' | 'website_builder';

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
  canRetry?: boolean;
  onRetry?: () => void;
  onStopTraining?: () => Promise<void>;
  onSendMessage: (
    text: string,
    forceRoute: ForceRouteMode,
    attachments?: MultimodalAttachment[],
    options?: { voiceMode?: boolean },
  ) => Promise<void>;
  verifiedFacts?: VerifiedFact[];
  authFetch?: (input: string, init?: RequestInit) => Promise<Response>;
}

const REGULAR_STARTER_PROMPTS: {
  title: string;
  prompt: string;
  hint: string;
  icon: typeof Sparkles;
}[] = [
  {
    title: 'Say hello & check in',
    prompt: 'Hi Kestrel, how are you today?',
    hint: 'Natural conversation personalized with your name & greetings',
    icon: Sparkles,
  },
  {
    title: 'Explain a concept cleanly',
    prompt: 'Explain how HTTPS and TLS certificates protect web traffic in plain language.',
    hint: 'Clear explanations without jargon overload',
    icon: Globe,
  },
  {
    title: 'Write or review code',
    prompt: 'Write a clean TypeScript helper that debounces async search requests safely.',
    hint: 'Practical TypeScript snippets & architecture advice',
    icon: Code2,
  },
  {
    title: 'Build a live website',
    prompt:
      'Create a clean personal portfolio website for an independent software engineer with a project showcase and contact section.',
    hint: 'Generates interactive HTML with split-pane live preview',
    icon: Layout,
  },
];

const ADMIN_STARTER_PROMPTS: {
  title: string;
  prompt: string;
  hint: string;
  icon: typeof Sparkles;
}[] = [
  {
    title: 'Train from Google in loop',
    prompt: 'Train my chatbot continuously from Google Search until I say stop',
    hint: 'Learns verified topics in a timed loop — type "stop" anytime to pause',
    icon: Sparkles,
  },
  {
    title: 'Ask anything (Google + Dataset)',
    prompt:
      'Explain how Retrieval-Augmented Generation works and what best practices make responses accurate.',
    hint: 'Searches Google + trained verified facts with source citations',
    icon: Globe,
  },
  {
    title: 'Audit my project websites',
    prompt: 'Audit my websites cosmso.punah.pro and semicolon.punah.pro',
    hint: 'Scans both websites using live checks + your fed briefs & choices',
    icon: Brain,
  },
  {
    title: 'Build a live website',
    prompt:
      'Create a clean personal portfolio website for an independent software engineer with a project showcase and contact section.',
    hint: 'Opens interactive split-pane live HTML preview & code view',
    icon: Layout,
  },
];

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

function TraceBanner({ trace }: { trace: PipelineTrace }) {
  const [expanded, setExpanded] = useState(false);

  const baseRouteLabel =
    trace.route === 'multi_agent_orchestration'
      ? `Multi-Agent Team (${trace.summonedAgents?.length || 1})`
      : trace.route === 'google_search'
        ? 'Google Search & Dataset'
        : trace.route === 'training_loop'
          ? 'Training Loop Control'
          : trace.route === 'conversational'
            ? 'Direct Conversation'
            : trace.route === 'verified_database'
              ? 'Verified Records & Context'
              : trace.route === 'website_builder'
                ? 'Website Artifact Builder'
                : 'Website Project Audit';

  const routeLabel =
    trace.summonedAgents &&
    trace.summonedAgents.length > 0 &&
    trace.route !== 'multi_agent_orchestration'
      ? `Multi-Agent Team (${trace.summonedAgents.length}) · ${baseRouteLabel}`
      : baseRouteLabel;

  return (
    <div className="mb-3 border-b border-zinc-200 pb-2.5 dark:border-zinc-800">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-teal-700 dark:text-teal-400">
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
          {trace.executionMode && (
            <>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{trace.executionMode}</span>
            </>
          )}
          {trace.matchedDocs.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {(trace.confidenceScore * 100).toFixed(0)}% context match (
                {trace.matchedDocs.map((d) => d.title).join(', ')})
              </span>
            </>
          )}
        </div>

        {(trace.steps.length > 0 || (trace.summonedAgents && trace.summonedAgents.length > 0)) && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 text-xs text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200 whitespace-nowrap"
          >
            <span>Orchestration details</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {expanded && (
        <div className="mt-2.5 space-y-2 rounded-xl bg-zinc-50 p-3 text-xs dark:bg-zinc-950/60">
          {trace.summonedAgents && trace.summonedAgents.length > 0 && (
            <div className="space-y-1 border-b border-zinc-200 pb-2 dark:border-zinc-800">
              <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                Summoned Specialists
              </div>
              {trace.summonedAgents.map((agent) => (
                <div
                  key={agent.instanceId}
                  className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">
                    {agent.name} ({agent.role})
                  </span>
                  <span className="font-mono text-zinc-500 tabular-nums">
                    {agent.status} · {agent.durationMs}ms · {agent.modelUsed}
                  </span>
                </div>
              ))}
            </div>
          )}

          {trace.steps.map((step, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="font-mono text-zinc-400 tabular-nums">
                0{i + 1}.
              </span>
              <div>
                <span className="font-medium text-zinc-800 dark:text-zinc-200">
                  {step.label}:
                </span>{' '}
                <span className="text-zinc-600 dark:text-zinc-400">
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
  canRetry,
  onRetry,
  onStopTraining,
  onSendMessage,
  verifiedFacts = [],
  authFetch,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [forceRoute, setForceRoute] = useState<ForceRouteMode>('auto');
  const [attachments, setAttachments] = useState<MultimodalAttachment[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [savingKnowledgeId, setSavingKnowledgeId] = useState<string | null>(null);
  const [savedKnowledgeId, setSavedKnowledgeId] = useState<string | null>(null);
  const [activeArtifact, setActiveArtifact] = useState<WebsiteArtifact | null>(
    null,
  );
  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const lastAutoSpokenIdRef = useRef<string | null>(null);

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
    sendOptions?: { voiceMode?: boolean },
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
    await onSendMessage(
      text,
      isAdmin ? forceRoute : 'auto',
      pendingFiles.length > 0 ? pendingFiles : undefined,
      sendOptions?.voiceMode || voiceOutputEnabled
        ? { voiceMode: true }
        : undefined,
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

  const cleanDisplayName = sanitizeAccountDisplayName(userName);
  const firstName = cleanDisplayName ? cleanDisplayName.split(/\s+/)[0] : '';
  const starterPrompts = isAdmin ? ADMIN_STARTER_PROMPTS : REGULAR_STARTER_PROMPTS;
  const hasMessages = messages.length > 0 || Boolean(pendingUserText);
  const lastMessage = messages[messages.length - 1];

  const followUpSuggestions =
    !isSending && lastMessage?.role === 'assistant'
      ? lastMessage.artifact
        ? [
            'Refine the layout spacing and typography',
            'Add an interactive FAQ section to the webpage',
          ]
        : lastMessage.trace?.route === 'project_audit'
          ? [
              'Audit cosmso.punah.pro in detail',
              'Summarize top priority fixes first',
            ]
          : [
              'Tell me more detail about that',
              'Summarize that in 3 short bullet points',
            ]
      : [];

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      <div
        className={`${
          activeArtifact ? 'hidden lg:flex' : 'flex'
        } min-w-0 flex-1 flex-col`}
      >
        <div className="kestrel-chat-canvas flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <div className="mx-auto max-w-3xl">
            {!hasMessages ? (
              <div className="animate-kestrel-in py-8 md:py-14">
                <div className="mb-3.5 inline-flex items-center gap-2 rounded-full border border-teal-600/20 bg-teal-500/10 px-3.5 py-1.5 text-xs font-medium text-teal-800 shadow-2xs backdrop-blur-xs dark:border-teal-500/20 dark:bg-teal-500/10 dark:text-teal-300">
                  <Sparkles className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  <span>
                    {isAdmin
                      ? 'Kestrel Admin Workspace'
                      : firstName
                        ? `Welcome back, ${firstName}`
                        : 'Free Chat Workspace'}
                  </span>
                </div>

                <h1 className="font-display text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 md:text-3xl [text-wrap:balance]">
                  {isAdmin
                    ? `Ready when you are${firstName ? `, ${firstName}` : ''}.`
                    : firstName
                      ? `Hello, ${firstName}. What are we building today?`
                      : 'Hello. What are we building today?'}
                </h1>
                <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {isAdmin
                    ? 'Chat naturally with persistent Memory Notes, generate live interactive websites, or run tailored audits across cosmso.punah.pro and semicolon.punah.pro.'
                    : 'Ask questions across multi-turn conversations, save personal Memory Notes, write clean TypeScript, or build a webpage with live preview.'}
                </p>

                <div className="mt-8 grid gap-3 sm:grid-cols-2">
                  {starterPrompts.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => handleSubmit(item.prompt)}
                        className="group flex flex-col items-start rounded-2xl border border-zinc-200/80 bg-white/85 p-4 text-left shadow-xs backdrop-blur-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-teal-600/40 hover:bg-white hover:shadow-sm dark:border-zinc-800/80 dark:bg-[#0e1416]/85 dark:hover:border-teal-500/40 dark:hover:bg-[#0e1416]"
                      >
                        <div className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700 transition-colors group-hover:bg-teal-50 group-hover:text-teal-700 dark:bg-zinc-800 dark:text-zinc-300 dark:group-hover:bg-teal-950/60 dark:group-hover:text-teal-400">
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.title}
                        </span>
                        <span className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                          {item.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-5 pb-4">
                {messages.map((msg) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="animate-kestrel-in flex flex-col items-end gap-1.5">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {msg.attachments.map((att) => (
                              <span
                                key={att.id}
                                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                              >
                                {att.kind === 'image' ? (
                                  <ImageIcon className="h-3 w-3 text-teal-600" />
                                ) : (
                                  <FileText className="h-3 w-3 text-teal-600" />
                                )}
                                <span>{att.name}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="max-w-[85%] rounded-2xl border border-teal-700/20 bg-teal-700 px-4 py-3 text-sm leading-relaxed text-white shadow-xs whitespace-pre-wrap break-words dark:border-teal-500/20 dark:bg-teal-800">
                          {msg.content}
                        </div>
                      </div>
                    );
                  }

                  const showTrace =
                    Boolean(msg.trace) &&
                    isAdmin &&
                    msg.trace!.route !== 'conversational';

                  return (
                    <article
                      key={msg.id}
                      className="animate-kestrel-in rounded-2xl border border-zinc-200/80 bg-white/90 p-5 shadow-xs backdrop-blur-xs transition-colors hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-[#0e1416]/90 dark:hover:border-zinc-700"
                    >
                      {showTrace && msg.trace && <TraceBanner trace={msg.trace} />}

                      {msg.summonedAgents && msg.summonedAgents.length > 0 && !showTrace && (
                        <div className="mb-3 flex flex-wrap items-center gap-1.5 border-b border-zinc-100 pb-2 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                          <Bot className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                          <span className="font-medium text-zinc-700 dark:text-zinc-200">
                            {msg.summonedAgents.map((a) => a.name).join(', ')}
                          </span>
                          {msg.detectedLanguage && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{msg.detectedLanguage.name}</span>
                            </>
                          )}
                        </div>
                      )}

                      <div className="space-y-2.5 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 [&_h1]:mt-3 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:mt-3 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-2.5 [&_h3]:text-sm [&_h3]:font-semibold [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-teal-600/50 [&_blockquote]:pl-3 [&_blockquote]:text-zinc-500 dark:[&_blockquote]:text-zinc-400 [&_pre]:max-h-96 [&_pre]:overflow-auto [&_pre]:rounded-xl [&_pre]:bg-zinc-950 [&_pre]:p-3.5 [&_pre]:text-xs [&_pre]:leading-relaxed [&_pre]:text-zinc-100 [&_pre_code]:whitespace-pre [&_code]:font-mono [&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-zinc-100 [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:text-xs dark:[&_:not(pre)>code]:bg-zinc-800 [&_a]:text-teal-700 [&_a]:underline dark:[&_a]:text-teal-400 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-zinc-300 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left dark:[&_th]:border-zinc-700 [&_td]:border [&_td]:border-zinc-300 [&_td]:px-2.5 [&_td]:py-1.5 dark:[&_td]:border-zinc-700">
                        <Markdown remarkPlugins={[remarkGfm]}>
                          {msg.content}
                        </Markdown>
                      </div>

                      {msg.sources &&
                        msg.sources.some((s) => Boolean(safeExternalUrl(s.uri))) && (
                          <div className="mt-3.5 rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
                              <Globe className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                              <span>Verified Sources</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.sources.slice(0, 6).map((src, idx) => {
                                const validHref = safeExternalUrl(src.uri);
                                if (!validHref) return null;
                                return (
                                  <a
                                    key={`${msg.id}-src-${idx}`}
                                    href={validHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex max-w-[260px] items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-teal-700 transition-colors hover:border-teal-500/50 hover:text-teal-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-teal-400 dark:hover:border-teal-500/50 dark:hover:text-teal-300"
                                  >
                                    <span className="truncate">{src.title}</span>
                                    <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        )}

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800/80">
                        <div className="flex flex-wrap items-center gap-2">
                          {msg.artifact && (
                            <button
                              type="button"
                              onClick={() => setActiveArtifact(msg.artifact!)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600/30 bg-teal-50/70 px-3 py-1.5 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100/70 dark:border-teal-500/30 dark:bg-teal-950/40 dark:text-teal-300 dark:hover:bg-teal-950/70 whitespace-nowrap"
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
                                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600/30 bg-emerald-50/80 px-3 py-1.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70 whitespace-nowrap"
                              >
                                <FileSpreadsheet className="h-3.5 w-3.5" />
                                <span>
                                  Download {fileArt.filename} ({fileArt.rowCount} rows)
                                </span>
                                <Download className="h-3 w-3" />
                              </button>
                            ))}
                        </div>

                        <div className="flex items-center gap-1">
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
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 whitespace-nowrap"
                            >
                              <Volume2
                                className={`h-3.5 w-3.5 ${
                                  speakingMessageId === msg.id
                                    ? 'text-teal-600 dark:text-teal-400'
                                    : ''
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
                              disabled={savingKnowledgeId === msg.id}
                              onClick={async () => {
                                if (!authFetch) return;
                                setSavingKnowledgeId(msg.id);
                                try {
                                  const firstHeading = msg.content.match(/^#{1,3}\s+([^\n]+)/m)?.[1];
                                  const fallbackTitle = msg.content
                                    .replace(/[#*_`>]/g, '')
                                    .trim()
                                    .slice(0, 64);
                                  const res = await authFetch('/api/knowledge/documents', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      title: (firstHeading || fallbackTitle || 'Saved Chat Insight').slice(0, 120),
                                      content: msg.content,
                                      sourceType: 'manual_note',
                                      publisher: 'Assistant Chat',
                                    }),
                                  });
                                  if (res.ok) {
                                    setSavedKnowledgeId(msg.id);
                                    setTimeout(() => setSavedKnowledgeId(null), 2400);
                                  }
                                } finally {
                                  setSavingKnowledgeId(null);
                                }
                              }}
                              aria-label="Save response to Knowledge Center"
                              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 whitespace-nowrap"
                            >
                              {savedKnowledgeId === msg.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                                  <span>Saved</span>
                                </>
                              ) : (
                                <>
                                  <BookmarkPlus className="h-3.5 w-3.5" />
                                  <span>{savingKnowledgeId === msg.id ? 'Saving...' : 'Save Note'}</span>
                                </>
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg.id, msg.content)}
                            aria-label="Copy response"
                            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 whitespace-nowrap"
                          >
                            {copiedMessageId === msg.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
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
                    </article>
                  );
                })}

                {followUpSuggestions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {followUpSuggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => handleSubmit(suggestion)}
                        className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition-all hover:border-teal-600/50 hover:text-teal-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-teal-500/50 dark:hover:text-teal-300"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}

                {pendingUserText && (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl border border-teal-700/20 bg-teal-700 px-4 py-3 text-sm leading-relaxed text-white whitespace-pre-wrap break-words dark:border-teal-500/20 dark:bg-teal-800">
                      {pendingUserText}
                    </div>
                  </div>
                )}

                {isSending && streamingReplyText ? (
                  <article
                    aria-live="polite"
                    className="rounded-2xl border border-zinc-200/80 bg-white/90 p-5 shadow-xs backdrop-blur-xs dark:border-zinc-800/80 dark:bg-[#0e1416]/90"
                  >
                    <div className="space-y-2.5 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 [&_h1]:mt-3 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:mt-3 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-2.5 [&_h3]:text-sm [&_h3]:font-semibold [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-teal-600/50 [&_blockquote]:pl-3 [&_blockquote]:text-zinc-500 dark:[&_blockquote]:text-zinc-400 [&_pre]:max-h-96 [&_pre]:overflow-auto [&_pre]:rounded-xl [&_pre]:bg-zinc-950 [&_pre]:p-3.5 [&_pre]:text-xs [&_pre]:leading-relaxed [&_pre]:text-zinc-100 [&_pre_code]:whitespace-pre [&_code]:font-mono [&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-zinc-100 [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:text-xs dark:[&_:not(pre)>code]:bg-zinc-800 [&_a]:text-teal-700 [&_a]:underline dark:[&_a]:text-teal-400">
                      <Markdown remarkPlugins={[remarkGfm]}>
                        {streamingReplyText}
                      </Markdown>
                    </div>
                  </article>
                ) : isSending ? (
                  <div className="flex items-center gap-2.5 rounded-2xl border border-zinc-200/80 bg-white/90 px-5 py-4 text-sm text-zinc-600 shadow-xs backdrop-blur-xs dark:border-zinc-800/80 dark:bg-[#0e1416]/90 dark:text-zinc-400">
                    <Loader2 className="h-4 w-4 animate-spin text-teal-700 dark:text-teal-400" />
                    <span>Thinking...</span>
                  </div>
                ) : null}

                <div ref={scrollEndRef} />
              </div>
            )}
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mx-auto mb-2 w-full max-w-3xl px-4 md:px-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <span className="flex-1">{errorMessage}</span>
              {canRetry && onRetry && !isSending && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 dark:border-red-800 dark:bg-red-950 dark:text-red-200 dark:hover:bg-red-900/60 whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          </div>
        )}

        <div className="border-t border-zinc-200/80 bg-white/80 px-4 py-3.5 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#080c0d]/80 md:px-8">
          <div className="mx-auto max-w-3xl">
            {isAdmin && (
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label="Assistant mode"
                  className="flex items-center gap-1 rounded-lg bg-zinc-200/70 p-0.5 dark:bg-zinc-800"
                >
                  {(
                    [
                      { id: 'auto', label: 'Smart Assistant' },
                      { id: 'website_builder', label: 'Website Builder' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setForceRoute(mode.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        forceRoute === mode.id
                          ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                          : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {trainingState?.status === 'running' && onStopTraining && (
                    <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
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

                  <span className="hidden text-[11px] text-zinc-400 sm:inline">
                    Enter to send · Shift+Enter for new line
                  </span>
                </div>
              </div>
            )}

            {attachments.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {attachments.map((att) => (
                  <span
                    key={att.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    {att.kind === 'image' ? (
                      <ImageIcon className="h-3.5 w-3.5 text-teal-600" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 text-teal-600" />
                    )}
                    <span className="max-w-[160px] truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((a) => a.id !== att.id))
                      }
                      aria-label={`Remove ${att.name}`}
                      className="text-zinc-400 hover:text-red-500"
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
                handleSubmit();
              }}
              className="flex items-end gap-1.5 rounded-2xl border border-zinc-300/80 bg-white/95 p-2.5 shadow-sm transition-all focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/20 dark:border-zinc-700/80 dark:bg-[#0d1315]/95 dark:focus-within:border-teal-400 dark:focus-within:ring-teal-400/20"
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
                    ? 'bg-teal-700 text-white'
                    : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                }`}
              >
                <PhoneCall className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach files or screenshots"
                title="Attach images, logs, docs, or source files"
                className="rounded-xl p-2 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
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
                      : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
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
                    handleSubmit();
                  }
                }}
                aria-label="Message Kestrel"
                placeholder={
                  isAdmin
                    ? 'Ask in English, Hindi, or Hinglish, attach code, or audit projects...'
                    : 'Ask Kestrel in English, Hindi, or Hinglish...'
                }
                className="max-h-40 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100"
              />

              <button
                type="submit"
                disabled={isSending || (!draft.trim() && attachments.length === 0)}
                aria-label="Send message"
                className="rounded-xl bg-teal-700 p-2.5 text-white transition-all hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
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
