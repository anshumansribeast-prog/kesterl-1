import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Hand,
  Languages,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  IndianVoicePersonaId,
  IndianVoiceProfileId,
  LanguageCode,
  UserKestrelPreferences,
} from '../types/assistant';
import {
  DEFAULT_VOICE_SETTINGS,
  listMicrophoneDevices,
  speakWithConfiguredProvider,
  stopNeuralVoicePlayback,
  type MicDeviceOption,
  type VoiceProviderCatalogEntry,
  type VoiceProviderId,
  type VoiceSettingsState,
} from '../utils/voiceClient';

interface LiveVoiceCallPaneProps {
  isOpen: boolean;
  onClose: () => void;
  onSendMessage: (text: string, opts?: { voiceMode?: boolean }) => Promise<void>;
  lastAssistantMessage?: ChatMessage | null;
  isSending: boolean;
  preferredLanguage?: LanguageCode;
  voiceProfile?: IndianVoiceProfileId;
  voicePersona?: IndianVoicePersonaId;
  voiceRate?: number;
  voicePitch?: number;
  authFetch?: (input: string, init?: RequestInit) => Promise<Response>;
  onVoicePreferencesChange?: (
    patch: Partial<Omit<UserKestrelPreferences, 'userId' | 'updatedAt'>>,
  ) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult:
    | ((event: {
        resultIndex?: number;
        results: ArrayLike<
          ArrayLike<{ transcript: string; confidence?: number }>
        >;
      }) => void)
    | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const BAR_COUNT = 12;

export function LiveVoiceCallPane({
  isOpen,
  onClose,
  onSendMessage,
  lastAssistantMessage,
  isSending,
  preferredLanguage = 'auto',
  authFetch,
}: LiveVoiceCallPaneProps) {
  const [callState, setCallState] = useState<
    'idle' | 'listening' | 'thinking' | 'speaking'
  >('idle');
  const [transcript, setTranscript] = useState('');
  const [quickPrompt, setQuickPrompt] = useState('');
  const [settings, setSettings] = useState<VoiceSettingsState>({
    ...DEFAULT_VOICE_SETTINGS,
    language:
      preferredLanguage === 'hi'
        ? 'hi'
        : preferredLanguage === 'en'
          ? 'en'
          : 'auto',
  });
  const [providers, setProviders] = useState<VoiceProviderCatalogEntry[]>([]);
  const [mics, setMics] = useState<MicDeviceOption[]>([
    { deviceId: 'default', label: 'System Default Microphone' },
  ]);
  const [isMuted, setIsMuted] = useState(false);
  const [showTuning, setShowTuning] = useState(true);
  const [micAvailable, setMicAvailable] = useState(true);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [activeEngineLabel, setActiveEngineLabel] = useState<string>(
    'Neural Voice · Gemini Zephyr (Auto Hi/En)',
  );
  const [audioLevels, setAudioLevels] = useState<number[]>(() =>
    Array.from({ length: BAR_COUNT }, () => 0.08),
  );
  const [bargeInNotice, setBargeInNotice] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const transcriptRef = useRef('');
  const lastProcessedMsgIdRef = useRef<string | null>(
    lastAssistantMessage?.id ?? null,
  );
  const isMountedRef = useRef(true);
  const activeCallRef = useRef(isOpen);
  const callStateRef = useRef(callState);
  const settingsRef = useRef(settings);
  const isMutedRef = useRef(isMuted);
  const speakStartTimeRef = useRef<number>(0);

  // Web Audio VAD / visualizer refs
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const vadHitsRef = useRef<number>(0);

  activeCallRef.current = isOpen;
  callStateRef.current = callState;
  settingsRef.current = settings;
  isMutedRef.current = isMuted;

  const stopMicMonitor = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // ignore
      }
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    vadHitsRef.current = 0;
  }, []);

  const stopRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  // Load saved PostgreSQL voice settings and provider catalog when pane opens
  useEffect(() => {
    if (!isOpen || !authFetch) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await authFetch('/api/voice/settings');
        if (!res.ok) return;
        const data = (await res.json()) as {
          settings?: VoiceSettingsState;
          providers?: VoiceProviderCatalogEntry[];
        };
        if (cancelled) return;
        if (data.settings) {
          setSettings(data.settings);
          setActiveEngineLabel(
            `Neural · ${data.settings.provider} (${data.settings.voiceId})`,
          );
        }
        if (Array.isArray(data.providers)) {
          setProviders(data.providers);
        }
      } catch {
        // Keep current defaults cleanly
      }
      const devices = await listMicrophoneDevices();
      if (!cancelled) setMics(devices);
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, authFetch]);

  const persistVoiceSetting = useCallback(
    async (patch: Partial<VoiceSettingsState>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
      if (!authFetch) return;
      try {
        const res = await authFetch('/api/voice/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) {
          const d = (await res.json().catch(() => ({}))) as { error?: string };
          setVoiceError(d.error || 'Could not persist voice setting.');
        }
      } catch {
        // non-blocking
      }
    },
    [authFetch],
  );

  const getRecognitionBcp47 = useCallback((): string => {
    const lang = settingsRef.current.language;
    if (lang === 'hi' || lang === 'hi-Latn') return 'hi-IN';
    if (lang === 'en') return 'en-IN';
    // hi-IN handles Hindi, Hinglish, and English terms naturally in Chrome/Edge
    return 'hi-IN';
  }, []);

  const startListening = useCallback(() => {
    if (
      typeof window === 'undefined' ||
      !activeCallRef.current ||
      isMutedRef.current
    ) {
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicAvailable(false);
      setVoiceError('Browser speech recognition is unavailable. Type below to talk with voice replies.');
      setCallState('idle');
      return;
    }

    stopRecognition();

    try {
      const rec = new SpeechRec();
      rec.lang = getRecognitionBcp47();
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        const results = event.results;
        if (!results || results.length === 0) return;
        const lastResult = results[results.length - 1];
        const text = lastResult?.[0]?.transcript?.trim() || '';
        if (text) {
          transcriptRef.current = text;
          setTranscript(text);
        }
      };

      rec.onend = () => {
        if (!activeCallRef.current || !isMountedRef.current) return;
        const captured = transcriptRef.current.trim();
        transcriptRef.current = '';
        setTranscript('');

        if (captured) {
          setCallState('thinking');
          void onSendMessage(captured, { voiceMode: true });
          return;
        }

        if (
          activeCallRef.current &&
          !isMutedRef.current &&
          callStateRef.current !== 'speaking' &&
          callStateRef.current !== 'thinking'
        ) {
          setTimeout(() => {
            if (
              activeCallRef.current &&
              isMountedRef.current &&
              callStateRef.current !== 'speaking'
            ) {
              startListening();
            }
          }, 160);
        }
      };

      rec.onerror = (evt) => {
        if (
          evt?.error === 'not-allowed' ||
          evt?.error === 'service-not-allowed' ||
          evt?.error === 'audio-capture'
        ) {
          setMicAvailable(false);
          setVoiceError('Microphone access was denied or no mic was detected. Allow mic permission or type below.');
          setCallState('idle');
          return;
        }
        if (
          activeCallRef.current &&
          !isMutedRef.current &&
          callStateRef.current !== 'speaking'
        ) {
          setTimeout(() => {
            if (
              activeCallRef.current &&
              isMountedRef.current &&
              callStateRef.current !== 'speaking'
            ) {
              startListening();
            }
          }, 300);
        }
      };

      recognitionRef.current = rec;
      setMicAvailable(true);
      setCallState('listening');
      rec.start();
    } catch {
      setMicAvailable(false);
      setCallState('idle');
    }
  }, [getRecognitionBcp47, onSendMessage, stopRecognition]);

  const handleInterruptSpeech = useCallback(
    (triggeredByVad = false) => {
      stopNeuralVoicePlayback();
      if (triggeredByVad) {
        setBargeInNotice(true);
        setTimeout(() => {
          if (isMountedRef.current) setBargeInNotice(false);
        }, 1600);
      }
      if (activeCallRef.current && !isMutedRef.current) {
        startListening();
      } else {
        setCallState('idle');
      }
    },
    [startListening],
  );

  // Real Web Audio AnalyserNode monitor for live mic level bars AND barge-in interruption
  const startMicMonitor = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      !activeCallRef.current ||
      isMutedRef.current
    ) {
      return;
    }
    stopMicMonitor();
    try {
      const deviceId = settingsRef.current.micDeviceId;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          ...(deviceId && deviceId !== 'default'
            ? { deviceId: { ideal: deviceId } }
            : {}),
        },
      });
      if (!activeCallRef.current || !isMountedRef.current) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      mediaStreamRef.current = stream;
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;

      const bins = new Uint8Array(analyser.frequencyBinCount);
      const sampleLoop = () => {
        if (!activeCallRef.current || !isMountedRef.current || !analyserRef.current) {
          return;
        }
        analyserRef.current.getByteFrequencyData(bins);

        // Compute normalized visualizer bars from real mic energy
        const nextBars: number[] = [];
        let energySum = 0;
        for (let i = 0; i < BAR_COUNT; i += 1) {
          const v = (bins[i % bins.length] ?? 0) / 255;
          energySum += v;
          nextBars.push(Math.max(0.08, Math.min(1, v * 1.45)));
        }
        setAudioLevels(nextBars);

        // Real Barge-In detection while Kestrel is speaking
        const avgEnergy = energySum / BAR_COUNT;
        const threshold = Math.max(
          0.14,
          Math.min(0.65, 0.62 - settingsRef.current.vadSensitivity * 0.45),
        );
        const msSinceSpeakStart = Date.now() - speakStartTimeRef.current;

        if (
          settingsRef.current.bargeInEnabled &&
          callStateRef.current === 'speaking' &&
          !isMutedRef.current &&
          msSinceSpeakStart > 450
        ) {
          if (avgEnergy > threshold) {
            vadHitsRef.current += 1;
            if (vadHitsRef.current >= 9) {
              // ~150ms of sustained user speech interrupts Kestrel immediately
              vadHitsRef.current = 0;
              handleInterruptSpeech(true);
            }
          } else {
            vadHitsRef.current = Math.max(0, vadHitsRef.current - 1);
          }
        } else {
          vadHitsRef.current = 0;
        }

        rafRef.current = requestAnimationFrame(sampleLoop);
      };
      rafRef.current = requestAnimationFrame(sampleLoop);
    } catch {
      // Mic analyser optional when blocked; SpeechRecognition error handler shows real status
    }
  }, [handleInterruptSpeech, stopMicMonitor]);

  const speakAssistantReply = useCallback(
    async (text: string) => {
      stopRecognition();
      setVoiceError(null);

      if (!settingsRef.current.voiceEnabled) {
        setCallState('idle');
        if (activeCallRef.current && !isMutedRef.current) {
          setTimeout(() => startListening(), 200);
        }
        return;
      }

      if (!authFetch) {
        setVoiceError('Authentication handler unavailable for neural voice.');
        setCallState('idle');
        return;
      }

      setCallState('speaking');
      speakStartTimeRef.current = Date.now();

      const result = await speakWithConfiguredProvider({
        text,
        settings: settingsRef.current,
        authFetch,
        onStart: (meta) => {
          if (!isMountedRef.current) return;
          setActiveEngineLabel(
            meta.usedBrowserFallback
              ? `Offline Browser Fallback (${meta.locale || 'hi-IN'})`
              : `${meta.provider} · ${meta.voiceId}${meta.cached ? ' · cached' : ''}`,
          );
        },
      });

      if (!isMountedRef.current) return;

      if (!result.ok) {
        setVoiceError(result.error || 'Voice provider failed to generate speech.');
      } else if (result.usedBrowserFallback && result.error) {
        setVoiceError(`Primary voice failed (${result.error}). Played browser fallback.`);
      }

      if (
        activeCallRef.current &&
        isMountedRef.current &&
        !isMutedRef.current &&
        micAvailable &&
        callStateRef.current === 'speaking'
      ) {
        startListening();
      } else if (isMountedRef.current && callStateRef.current === 'speaking') {
        setCallState('idle');
      }
    },
    [authFetch, micAvailable, startListening, stopRecognition],
  );

  // Trigger speech when a new assistant message completes
  useEffect(() => {
    if (!isOpen) return;
    if (isSending) {
      setCallState('thinking');
      return;
    }
    if (
      lastAssistantMessage?.role === 'assistant' &&
      lastAssistantMessage.id !== lastProcessedMsgIdRef.current
    ) {
      lastProcessedMsgIdRef.current = lastAssistantMessage.id;
      void speakAssistantReply(lastAssistantMessage.content);
    }
  }, [isOpen, isSending, lastAssistantMessage, speakAssistantReply]);

  // Lifecycle open/close/mute
  useEffect(() => {
    isMountedRef.current = true;
    if (isOpen) {
      stopNeuralVoicePlayback();
      lastProcessedMsgIdRef.current = lastAssistantMessage?.id ?? null;
      if (!isMuted) {
        startListening();
        void startMicMonitor();
      } else {
        stopRecognition();
        stopMicMonitor();
        setCallState('idle');
      }
    } else {
      stopRecognition();
      stopMicMonitor();
      stopNeuralVoicePlayback();
      transcriptRef.current = '';
      setCallState('idle');
      setTranscript('');
    }
    return () => {
      stopRecognition();
      stopMicMonitor();
      stopNeuralVoicePlayback();
    };
  }, [isOpen, isMuted, settings.micDeviceId]);

  const activeProvider =
    providers.find((p) => p.id === settings.provider) ?? providers[0];

  const handlePreviewVoice = () => {
    const sample =
      settings.language === 'en'
        ? 'Hey! I am Kestrel. My neural voice is tuned to feel clear, light, and natural.'
        : 'नमस्ते! मैं केस्टरल हूँ। आज हम बिल्कुल सहज हिंदी और इंग्लिश में बात कर सकते हैं।';
    void speakAssistantReply(sample);
  };

  const handleQuickPromptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = quickPrompt.trim();
    if (!clean || isSending) return;
    setQuickPrompt('');
    setCallState('thinking');
    await onSendMessage(clean, { voiceMode: true });
  };

  if (!isOpen) return null;

  return (
    <div
      role="region"
      aria-label="Live 2-Way Voice Conversation"
      className="fixed inset-0 z-40 flex h-full w-full flex-col border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 lg:static lg:inset-auto lg:z-auto lg:w-[45%]"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
            <PhoneCall className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-semibold text-zinc-900 dark:text-zinc-50">
              Live 2-Way Voice Call
            </h2>
            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
              {activeEngineLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowTuning((v) => !v)}
            aria-label="Toggle voice settings"
            aria-expanded={showTuning}
            className={`rounded-lg p-1.5 transition-colors ${
              showTuning
                ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              stopNeuralVoicePlayback();
              stopMicMonitor();
              stopRecognition();
              onClose();
            }}
            aria-label="End Voice Call"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Call Body */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
        {voiceError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{voiceError}</span>
          </div>
        )}

        {/* Visualizer + Real Audio Levels */}
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="relative flex items-center justify-center pt-1">
            <div
              className={`relative flex h-20 w-20 items-center justify-center rounded-full transition-all duration-300 shadow-lg ${
                callState === 'listening'
                  ? 'bg-teal-700 text-white shadow-teal-700/30 ring-4 ring-teal-500/25'
                  : callState === 'speaking'
                    ? 'bg-emerald-600 text-white shadow-emerald-600/30 ring-4 ring-emerald-500/25'
                    : callState === 'thinking'
                      ? 'bg-amber-600 text-white shadow-amber-600/30'
                      : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              {callState === 'listening' ? (
                <Mic className="h-7 w-7" />
              ) : callState === 'speaking' ? (
                <Volume2 className="h-7 w-7" />
              ) : callState === 'thinking' ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : (
                <MicOff className="h-7 w-7" />
              )}
            </div>
          </div>

          {/* Live Web Audio Level Bars */}
          <div
            aria-label="Live microphone level"
            className="flex h-8 items-center justify-center gap-1"
          >
            {audioLevels.map((lvl, idx) => (
              <div
                key={idx}
                className={`w-1.5 rounded-full transition-all duration-75 ${
                  callState === 'speaking'
                    ? 'bg-emerald-500'
                    : callState === 'listening'
                      ? 'bg-teal-500'
                      : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
                style={{ height: `${Math.round(lvl * 30)}px` }}
              />
            ))}
          </div>

          <div className="space-y-1">
            <div className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-50">
              {bargeInNotice
                ? 'Interrupted — Listening to you...'
                : callState === 'listening'
                  ? 'Listening (English, Hindi & Hinglish)...'
                  : callState === 'speaking'
                    ? settings.bargeInEnabled
                      ? 'Kestrel Speaking (Speak anytime to interrupt)'
                      : 'Kestrel Speaking...'
                    : callState === 'thinking'
                      ? 'Thinking...'
                      : micAvailable
                        ? 'Voice Ready'
                        : 'Mic Unavailable — Type Below'}
            </div>
          </div>

          {callState === 'speaking' && (
            <button
              type="button"
              onClick={() => handleInterruptSpeech(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
            >
              <Hand className="h-3.5 w-3.5" />
              <span>Interrupt Now</span>
            </button>
          )}

          {/* Live Transcript / Active Speech Bubble */}
          <div className="w-full rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs leading-relaxed dark:border-zinc-800 dark:bg-zinc-950/60 min-h-[60px] flex items-center justify-center">
            {transcript ? (
              <p className="font-medium text-zinc-900 dark:text-zinc-100 italic">
                &ldquo;{transcript}&rdquo;
              </p>
            ) : callState === 'speaking' && lastAssistantMessage ? (
              <p className="text-zinc-700 dark:text-zinc-300 line-clamp-3">
                {lastAssistantMessage.content.slice(0, 200)}
              </p>
            ) : (
              <span className="text-zinc-500 dark:text-zinc-400">
                {callState === 'listening'
                  ? 'Speak naturally in English, Hindi, or Hinglish...'
                  : 'Use the mic or send a quick voice turn below'}
              </span>
            )}
          </div>
        </div>

        {/* Language Quick Switch */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <span className="mr-1 flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
            <Languages className="h-3.5 w-3.5" />
            <span>Mode:</span>
          </span>
          {(
            [
              { id: 'auto', label: 'Auto (En/Hi/Hinglish)' },
              { id: 'hi', label: 'हिन्दी' },
              { id: 'hi-Latn', label: 'Hinglish' },
              { id: 'en', label: 'English' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void persistVoiceSetting({ language: item.id })}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                settings.language === item.id
                  ? 'bg-teal-700 text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Quick Voice Controls */}
        {showTuning && (
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4 space-y-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Neural Voice &amp; Mic Controls
              </span>
              <button
                type="button"
                onClick={handlePreviewVoice}
                className="inline-flex items-center gap-1 rounded-lg border border-teal-600/30 bg-teal-50 px-2.5 py-1 text-[11px] font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-500/30 dark:bg-teal-950/60 dark:text-teal-300"
              >
                <Volume2 className="h-3 w-3" />
                <span>Test Voice</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="live-voice-provider"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Voice Provider
                </label>
                <select
                  id="live-voice-provider"
                  value={settings.provider}
                  onChange={(e) => {
                    const nextId = e.target.value as VoiceProviderId;
                    const entry = providers.find((p) => p.id === nextId);
                    void persistVoiceSetting({
                      provider: nextId,
                      voiceId: entry?.voices[0]?.id || 'Zephyr',
                    });
                  }}
                  className="w-full rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {providers.length > 0 ? (
                    providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} {p.configured ? '(Ready)' : '(Needs Key)'}
                      </option>
                    ))
                  ) : (
                    <option value="gemini">Gemini Expressive Neural TTS</option>
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="live-voice-id"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Voice
                </label>
                <select
                  id="live-voice-id"
                  value={settings.voiceId}
                  onChange={(e) =>
                    void persistVoiceSetting({ voiceId: e.target.value })
                  }
                  className="w-full rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {(activeProvider?.voices ?? [{ id: 'Zephyr', label: 'Zephyr (Bright & Natural)' }]).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-400">
                  <label htmlFor="live-voice-speed">Speaking Speed</label>
                  <span className="font-mono tabular-nums">
                    {settings.speakingSpeed.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="live-voice-speed"
                  type="range"
                  min={0.75}
                  max={1.4}
                  step={0.05}
                  value={settings.speakingSpeed}
                  onChange={(e) =>
                    void persistVoiceSetting({ speakingSpeed: Number(e.target.value) })
                  }
                  className="w-full accent-teal-700"
                />
              </div>

              <div>
                <label
                  htmlFor="live-voice-mic"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Microphone
                </label>
                <select
                  id="live-voice-mic"
                  value={settings.micDeviceId}
                  onChange={(e) =>
                    void persistVoiceSetting({ micDeviceId: e.target.value })
                  }
                  className="w-full rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {mics.map((m) => (
                    <option key={m.deviceId} value={m.deviceId}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Quick Text-to-Voice Bar */}
        <form onSubmit={handleQuickPromptSubmit} className="flex gap-2">
          <input
            type="text"
            value={quickPrompt}
            onChange={(e) => setQuickPrompt(e.target.value)}
            aria-label="Send spoken turn in English, Hindi, or Hinglish"
            placeholder="Or type English / Hindi / Hinglish to hear reply..."
            className="flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
          <button
            type="submit"
            disabled={isSending || !quickPrompt.trim()}
            aria-label="Send voice prompt"
            className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Ask</span>
          </button>
        </form>
      </div>

      {/* Bottom Controls */}
      <div className="flex items-center justify-around border-t border-zinc-200 bg-zinc-50/50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/40">
        <button
          type="button"
          onClick={() => {
            if (callState === 'speaking') {
              handleInterruptSpeech(false);
            } else {
              setIsMuted((prev) => !prev);
            }
          }}
          className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
            isMuted
              ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
              : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
          }`}
        >
          {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          <span>{isMuted ? 'Unmute' : 'Mute Mic'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const next = !settings.voiceEnabled;
            if (!next) stopNeuralVoicePlayback();
            void persistVoiceSetting({ voiceEnabled: next });
          }}
          className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
            !settings.voiceEnabled
              ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
              : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
          }`}
        >
          {settings.voiceEnabled ? (
            <Volume2 className="h-4 w-4" />
          ) : (
            <VolumeX className="h-4 w-4" />
          )}
          <span>{settings.voiceEnabled ? 'Voice On' : 'Voice Off'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            stopNeuralVoicePlayback();
            stopMicMonitor();
            stopRecognition();
            onClose();
          }}
          className="flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-red-700"
        >
          <PhoneOff className="h-4 w-4" />
          <span>End Call</span>
        </button>
      </div>
    </div>
  );
}
