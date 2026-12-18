import { useEffect, useRef, useState } from 'react';
import {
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
  DEFAULT_VOICE_PERSONA_ID,
  DEFAULT_VOICE_PROFILE_ID,
  getSpeechProfile,
  INDIAN_VOICE_PERSONA_LIST,
  INDIAN_VOICE_PROFILE_LIST,
  speakWithIndianVoicePipeline,
  stopIndianSpeechPlayback,
} from '../utils/indianSpeechEngine';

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

export function LiveVoiceCallPane({
  isOpen,
  onClose,
  onSendMessage,
  lastAssistantMessage,
  isSending,
  preferredLanguage = 'auto',
  voiceProfile = DEFAULT_VOICE_PROFILE_ID,
  voicePersona = DEFAULT_VOICE_PERSONA_ID,
  voiceRate,
  voicePitch,
  authFetch,
  onVoicePreferencesChange,
}: LiveVoiceCallPaneProps) {
  const [callState, setCallState] = useState<
    'idle' | 'listening' | 'thinking' | 'speaking'
  >('idle');
  const [transcript, setTranscript] = useState('');
  const [quickPrompt, setQuickPrompt] = useState('');
  const [spokenLang, setSpokenLang] = useState<'auto' | 'hi' | 'en'>(
    preferredLanguage === 'hi'
      ? 'hi'
      : preferredLanguage === 'en'
        ? 'en'
        : 'auto',
  );
  const [activeProfile, setActiveProfile] =
    useState<IndianVoiceProfileId>(voiceProfile);
  const [activePersona, setActivePersona] =
    useState<IndianVoicePersonaId>(voicePersona);

  const profileDef = getSpeechProfile(activeProfile);
  const [cadenceRate, setCadenceRate] = useState<number>(
    voiceRate ?? profileDef.baseRate,
  );
  const [pitchMod, setPitchMod] = useState<number>(
    voicePitch ?? profileDef.basePitch,
  );

  const [isMuted, setIsMuted] = useState(false);
  const [voiceVolume, setVoiceVolume] = useState(true);
  const [voiceSpeedMode, setVoiceSpeedMode] = useState<'instant' | 'neural'>(
    'instant',
  );
  const [showTuning, setShowTuning] = useState(true);
  const [micAvailable, setMicAvailable] = useState(true);
  const [activeEngineLabel, setActiveEngineLabel] = useState<string>(
    'Instant Bilingual Voice · Hi-IN / En-IN (<200ms)',
  );

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const transcriptRef = useRef('');
  const lastProcessedMsgIdRef = useRef<string | null>(
    lastAssistantMessage?.id ?? null,
  );
  const isComponentMountedRef = useRef(true);
  const activeCallRef = useRef(isOpen);
  activeCallRef.current = isOpen;

  // Sync external preference updates cleanly
  useEffect(() => {
    setActiveProfile(voiceProfile);
  }, [voiceProfile]);

  useEffect(() => {
    setActivePersona(voicePersona);
  }, [voicePersona]);

  useEffect(() => {
    if (typeof voiceRate === 'number') setCadenceRate(voiceRate);
  }, [voiceRate]);

  useEffect(() => {
    if (typeof voicePitch === 'number') setPitchMod(voicePitch);
  }, [voicePitch]);

  // Cleanup on unmount
  useEffect(() => {
    isComponentMountedRef.current = true;
    return () => {
      isComponentMountedRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      stopIndianSpeechPlayback();
    };
  }, []);

  // Determine speech recognition BCP-47 tag (Indian English / Hindi — never en-US)
  const getRecognitionBcp47 = (): string => {
    if (spokenLang === 'hi') return 'hi-IN';
    if (spokenLang === 'en') return 'en-IN';
    if (preferredLanguage === 'hi') return 'hi-IN';
    // hi-IN recognizes natural Hindi + Hinglish + English terms seamlessly
    return activeProfile === 'indian-english-crisp' ? 'en-IN' : 'hi-IN';
  };

  const effectivePrefLang: LanguageCode =
    spokenLang === 'hi'
      ? 'hi'
      : spokenLang === 'en'
        ? 'en'
        : preferredLanguage;

  const startListening = () => {
    if (
      typeof window === 'undefined' ||
      !activeCallRef.current ||
      isMuted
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
      setCallState('idle');
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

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
        if (!activeCallRef.current || !isComponentMountedRef.current) return;
        const captured = transcriptRef.current.trim();
        transcriptRef.current = '';
        setTranscript('');

        if (captured) {
          setCallState('thinking');
          void onSendMessage(captured, { voiceMode: true });
          return;
        }

        if (activeCallRef.current && !isMuted && micAvailable) {
          setTimeout(() => {
            if (activeCallRef.current && isComponentMountedRef.current) {
              startListening();
            }
          }, 150);
        } else {
          setCallState('idle');
        }
      };

      rec.onerror = (evt) => {
        if (
          evt?.error === 'not-allowed' ||
          evt?.error === 'service-not-allowed' ||
          evt?.error === 'audio-capture'
        ) {
          setMicAvailable(false);
          setCallState('idle');
          return;
        }
        if (activeCallRef.current && !isMuted && micAvailable) {
          setTimeout(() => {
            if (activeCallRef.current && isComponentMountedRef.current) {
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
  };

  const speakAssistantReply = async (text: string, bcp47Lang?: string) => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

    if (!voiceVolume) {
      setCallState('idle');
      setTimeout(() => {
        if (activeCallRef.current && isComponentMountedRef.current && !isMuted) {
          startListening();
        }
      }, 250);
      return;
    }

    setCallState('speaking');
    await speakWithIndianVoicePipeline({
      text,
      authFetch,
      preferNeuralTts: voiceSpeedMode === 'neural',
      options: {
        profileId: activeProfile,
        personaId: activePersona,
        preferredLanguage: effectivePrefLang,
        hintedBcp47: bcp47Lang,
        rateOverride: cadenceRate,
        pitchOverride: pitchMod,
        lexiconEnabled: true,
        bilingualSegmentSwitch: true,
        fastCadence: true,
        ttsTimeoutMs: 1350,
      },
      onStart: (meta) => {
        if (!isComponentMountedRef.current) return;
        setActiveEngineLabel(
          meta.engine === 'gemini-neural-indian'
            ? `Neural Indian · ${meta.voiceName || activePersona}`
            : `Instant Indian Voice · ${meta.voiceName || meta.locale || 'hi-IN / en-IN'}`,
        );
      },
      onEnd: () => {
        if (
          activeCallRef.current &&
          isComponentMountedRef.current &&
          !isMuted &&
          micAvailable
        ) {
          startListening();
        } else if (isComponentMountedRef.current) {
          setCallState('idle');
        }
      },
      onError: () => {
        if (isComponentMountedRef.current) {
          setCallState('idle');
        }
      },
    });
  };

  // Watch for new assistant messages arriving during the active call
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
      void speakAssistantReply(
        lastAssistantMessage.content,
        lastAssistantMessage.detectedLanguage?.bcp47,
      );
    }
  }, [isOpen, isSending, lastAssistantMessage]);

  // Initialize / teardown when call opens or closes
  useEffect(() => {
    if (isOpen) {
      stopIndianSpeechPlayback();
      lastProcessedMsgIdRef.current = lastAssistantMessage?.id ?? null;
      startListening();
    } else {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      stopIndianSpeechPlayback();
      transcriptRef.current = '';
      setCallState('idle');
      setTranscript('');
    }
  }, [isOpen, spokenLang, isMuted]);

  const handleProfileChange = (nextProfile: IndianVoiceProfileId) => {
    const def = getSpeechProfile(nextProfile);
    setActiveProfile(nextProfile);
    setCadenceRate(def.baseRate);
    setPitchMod(def.basePitch);
    onVoicePreferencesChange?.({
      voiceProfile: nextProfile,
      voiceRate: def.baseRate,
      voicePitch: def.basePitch,
    });
  };

  const handlePersonaChange = (nextPersona: IndianVoicePersonaId) => {
    setActivePersona(nextPersona);
    onVoicePreferencesChange?.({ voicePersona: nextPersona });
  };

  const handleRateChange = (nextRate: number) => {
    setCadenceRate(nextRate);
    onVoicePreferencesChange?.({ voiceRate: nextRate });
  };

  const handlePitchChange = (nextPitch: number) => {
    setPitchMod(nextPitch);
    onVoicePreferencesChange?.({ voicePitch: nextPitch });
  };

  const handlePreviewIndianVoice = () => {
    const sampleText =
      spokenLang === 'en'
        ? 'Namaste! I am Kestrel, tuned with an Indian English accent and clear bilingual pronunciation.'
        : 'नमस्ते! मैं केस्टरल हूँ। आज हम हिन्दी और Indian English में बिल्कुल सहज और स्पष्ट आवाज़ में बात कर सकते हैं।';
    void speakAssistantReply(sampleText, spokenLang === 'en' ? 'en-IN' : 'hi-IN');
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
            aria-label="Toggle voice cadence tuning"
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
            onClick={onClose}
            aria-label="End Voice Call"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Scrollable Call Body */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
        {/* Call Visualizer + Status */}
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="relative flex items-center justify-center pt-2">
            {callState === 'listening' && (
              <div className="absolute h-28 w-28 rounded-full bg-teal-500/20 animate-ping" />
            )}
            {callState === 'speaking' && (
              <div className="absolute h-32 w-32 rounded-full bg-emerald-500/20 animate-pulse" />
            )}
            {callState === 'thinking' && (
              <div className="absolute h-28 w-28 rounded-full bg-amber-500/20 animate-spin" />
            )}

            <div
              className={`relative flex h-22 w-22 items-center justify-center rounded-full transition-all duration-300 shadow-lg ${
                callState === 'listening'
                  ? 'bg-teal-700 text-white shadow-teal-700/30 ring-4 ring-teal-500/30'
                  : callState === 'speaking'
                    ? 'bg-emerald-600 text-white shadow-emerald-600/30 ring-4 ring-emerald-500/30'
                    : callState === 'thinking'
                      ? 'bg-amber-600 text-white shadow-amber-600/30'
                      : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              {callState === 'listening' ? (
                <Mic className="h-8 w-8 animate-pulse" />
              ) : callState === 'speaking' ? (
                <Volume2 className="h-8 w-8 animate-bounce" />
              ) : callState === 'thinking' ? (
                <Loader2 className="h-8 w-8 animate-spin" />
              ) : (
                <MicOff className="h-8 w-8" />
              )}
            </div>
          </div>

          <div className="space-y-1">
            <div className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-50">
              {callState === 'listening'
                ? 'Listening in Hindi & English...'
                : callState === 'speaking'
                  ? 'Kestrel Speaking (Indian Cadence)...'
                  : callState === 'thinking'
                    ? 'Thinking & Formulating...'
                    : micAvailable
                      ? 'Voice Ready'
                      : 'Mic Unavailable — Type Below to Speak'}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {profileDef.subtitle}
            </p>
          </div>

          {/* Live Transcript / Last Reply Bubble */}
          <div className="w-full rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs leading-relaxed dark:border-zinc-800 dark:bg-zinc-950/60 min-h-[60px] flex items-center justify-center">
            {transcript ? (
              <p className="font-medium text-zinc-900 dark:text-zinc-100 italic">
                &ldquo;{transcript}&rdquo;
              </p>
            ) : callState === 'speaking' && lastAssistantMessage ? (
              <p className="text-zinc-700 dark:text-zinc-300 line-clamp-3">
                {lastAssistantMessage.content.slice(0, 180)}
              </p>
            ) : (
              <span className="text-zinc-500 dark:text-zinc-400">
                {callState === 'listening'
                  ? 'Speak naturally ("नमस्ते केस्टरल..." or Indian English)...'
                  : 'Use the mic or send a quick voice prompt below'}
              </span>
            )}
          </div>
        </div>

        {/* Language Mode Switcher */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <span className="mr-1 flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
            <Languages className="h-3.5 w-3.5" />
            <span>Language:</span>
          </span>
          {(
            [
              { id: 'auto', label: 'Bilingual (Hi + En-IN)' },
              { id: 'hi', label: 'हिन्दी (hi-IN)' },
              { id: 'en', label: 'Indian English (en-IN)' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSpokenLang(item.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                spokenLang === item.id
                  ? 'bg-teal-700 text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Response Speed Mode Switcher */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <span className="mr-1 text-xs text-zinc-500 dark:text-zinc-400">
            Voice Response:
          </span>
          {(
            [
              { id: 'instant', label: 'Instant (<200ms)' },
              { id: 'neural', label: 'Neural HD (1.4s cap)' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setVoiceSpeedMode(mode.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                voiceSpeedMode === mode.id
                  ? 'bg-teal-700 text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {/* Indian Accent, Pitch & Cadence Tuning Panel */}
        {showTuning && (
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4 space-y-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Indian Accent &amp; Cadence Profile
              </span>
              <button
                type="button"
                onClick={handlePreviewIndianVoice}
                className="inline-flex items-center gap-1 rounded-lg border border-teal-600/30 bg-teal-50 px-2.5 py-1 text-[11px] font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-500/30 dark:bg-teal-950/60 dark:text-teal-300"
              >
                <Volume2 className="h-3 w-3" />
                <span>Test Voice</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="voice-call-profile"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Pronunciation &amp; Accent Profile
                </label>
                <select
                  id="voice-call-profile"
                  value={activeProfile}
                  onChange={(e) =>
                    handleProfileChange(e.target.value as IndianVoiceProfileId)
                  }
                  className="w-full rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {INDIAN_VOICE_PROFILE_LIST.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="voice-call-persona"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Voice Persona
                </label>
                <select
                  id="voice-call-persona"
                  value={activePersona}
                  onChange={(e) =>
                    handlePersonaChange(e.target.value as IndianVoicePersonaId)
                  }
                  className="w-full rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {INDIAN_VOICE_PERSONA_LIST.map((persona) => (
                    <option key={persona.id} value={persona.id}>
                      {persona.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-400">
                  <label htmlFor="voice-call-rate">Cadence Pace</label>
                  <span className="font-mono tabular-nums">
                    {cadenceRate.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="voice-call-rate"
                  type="range"
                  min={0.78}
                  max={1.2}
                  step={0.02}
                  value={cadenceRate}
                  onChange={(e) => handleRateChange(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-400">
                  <label htmlFor="voice-call-pitch">Pitch Modulation</label>
                  <span className="font-mono tabular-nums">
                    {pitchMod.toFixed(2)}
                  </span>
                </div>
                <input
                  id="voice-call-pitch"
                  type="range"
                  min={0.85}
                  max={1.2}
                  step={0.01}
                  value={pitchMod}
                  onChange={(e) => handlePitchChange(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
              </div>
            </div>
          </div>
        )}

        {/* Quick Text-to-Voice Turn Bar (works anytime, including when mic is blocked) */}
        <form onSubmit={handleQuickPromptSubmit} className="flex gap-2">
          <input
            type="text"
            value={quickPrompt}
            onChange={(e) => setQuickPrompt(e.target.value)}
            aria-label="Send spoken turn in Hindi or English"
            placeholder="Or type Hindi / Hinglish / English to hear spoken reply..."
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

      {/* Bottom Controls Bar */}
      <div className="flex items-center justify-around border-t border-zinc-200 bg-zinc-50/50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/40">
        <button
          type="button"
          onClick={() => {
            if (callState === 'speaking') {
              stopIndianSpeechPlayback();
              startListening();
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
          {isMuted ? (
            <MicOff className="h-4 w-4" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
          <span>{isMuted ? 'Unmute' : 'Mute Mic'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setVoiceVolume((prev) => {
              const next = !prev;
              if (!next) stopIndianSpeechPlayback();
              return next;
            });
          }}
          className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
            !voiceVolume
              ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
              : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
          }`}
        >
          {voiceVolume ? (
            <Volume2 className="h-4 w-4" />
          ) : (
            <VolumeX className="h-4 w-4" />
          )}
          <span>{voiceVolume ? 'Voice On' : 'Voice Off'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            stopIndianSpeechPlayback();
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
