import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Volume2,
  VolumeX,
  Languages,
  Sparkles,
  Loader2,
  X,
} from 'lucide-react';
import type { ChatMessage, LanguageCode } from '../types/assistant';
import { getLanguageDefinition } from '../utils/multilingualEngine';

interface LiveVoiceCallPaneProps {
  isOpen: boolean;
  onClose: () => void;
  onSendMessage: (text: string) => Promise<void>;
  lastAssistantMessage?: ChatMessage | null;
  isSending: boolean;
  preferredLanguage?: LanguageCode;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: {
    resultIndex?: number;
    results: ArrayLike<ArrayLike<{ transcript: string; confidence?: number }>>;
  }) => void) | null;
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
}: LiveVoiceCallPaneProps) {
  const [callState, setCallState] = useState<
    'idle' | 'listening' | 'thinking' | 'speaking'
  >('idle');
  const [transcript, setTranscript] = useState('');
  const [spokenLang, setSpokenLang] = useState<'auto' | 'hi' | 'en'>(
    preferredLanguage === 'hi' ? 'hi' : 'auto',
  );
  const [isMuted, setIsMuted] = useState(false);
  const [voiceVolume, setVoiceVolume] = useState(true);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const lastProcessedMsgIdRef = useRef<string | null>(null);
  const isComponentMountedRef = useRef(true);
  const activeCallRef = useRef(isOpen);
  activeCallRef.current = isOpen;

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
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Determine speech BCP-47 tag
  const getBcp47 = () => {
    if (spokenLang === 'hi') return 'hi-IN';
    if (spokenLang === 'en') return 'en-US';
    return getLanguageDefinition(preferredLanguage).bcp47 || 'hi-IN';
  };

  // Start speech recognition loop
  const startListening = () => {
    if (typeof window === 'undefined' || !activeCallRef.current || isMuted) return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setCallState('idle');
      return;
    }

    // Stop existing
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

    try {
      const rec = new SpeechRec();
      rec.lang = getBcp47();
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        const results = event.results;
        if (!results || results.length === 0) return;
        const lastResult = results[results.length - 1];
        const text = lastResult?.[0]?.transcript?.trim() || '';
        if (text) {
          setTranscript(text);
        }
      };

      rec.onend = () => {
        if (!activeCallRef.current || !isComponentMountedRef.current) return;
        setTranscript((current) => {
          const finalTrimmed = current.trim();
          if (finalTrimmed) {
            setCallState('thinking');
            void onSendMessage(finalTrimmed);
            return '';
          }
          // If no speech captured and still active, loop back to listen
          if (activeCallRef.current && !isMuted) {
            setTimeout(() => {
              if (activeCallRef.current && isComponentMountedRef.current) {
                startListening();
              }
            }, 600);
          }
          return '';
        });
      };

      rec.onerror = () => {
        if (activeCallRef.current && !isMuted) {
          setTimeout(() => {
            if (activeCallRef.current && isComponentMountedRef.current) {
              startListening();
            }
          }, 1000);
        }
      };

      recognitionRef.current = rec;
      setCallState('listening');
      rec.start();
    } catch {
      setCallState('idle');
    }
  };

  // Speak assistant reply aloud and resume listening once done
  const speakAssistantReply = (text: string, bcp47Lang?: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      startListening();
      return;
    }
    window.speechSynthesis.cancel();
    if (!voiceVolume) {
      // Muted audio output, wait briefly then listen
      setTimeout(startListening, 1500);
      return;
    }

    // Clean markdown code blocks for vocal reading
    const clean = text
      .replace(/```[\s\S]*?```/g, ' Code snippet provided. ')
      .replace(/[#*_`]/g, '')
      .slice(0, 1000);

    const utterance = new SpeechSynthesisUtterance(clean);
    // Auto-detect Hindi characters for native Hindi speech
    const isHindiText = /[\u0900-\u097F]/.test(clean);
    utterance.lang = isHindiText ? 'hi-IN' : bcp47Lang || getBcp47();
    utterance.rate = 1.0;

    utterance.onend = () => {
      if (activeCallRef.current && isComponentMountedRef.current) {
        startListening();
      }
    };

    utterance.onerror = () => {
      if (activeCallRef.current && isComponentMountedRef.current) {
        startListening();
      }
    };

    setCallState('speaking');
    window.speechSynthesis.speak(utterance);
  };

  // Watch for new assistant message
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
      speakAssistantReply(
        lastAssistantMessage.content,
        lastAssistantMessage.detectedLanguage?.bcp47,
      );
    }
  }, [isOpen, isSending, lastAssistantMessage]);

  // Initial call start
  useEffect(() => {
    if (isOpen) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      startListening();
    } else {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setCallState('idle');
      setTranscript('');
    }
  }, [isOpen, spokenLang, isMuted]);

  if (!isOpen) return null;

  return (
    <div
      role="region"
      aria-label="Live 2-Way Voice Conversation"
      className="flex h-full w-full flex-col border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 lg:w-[45%]"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
            <PhoneCall className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-50">
              Live 2-Way Voice Call
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Hindi &amp; English fluent · Speak &amp; listen naturally
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="End Voice Call"
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Center Call Visualizer */}
      <div className="flex flex-1 flex-col items-center justify-center p-6 text-center space-y-6">
        <div className="relative flex items-center justify-center">
          {/* Pulsing rings */}
          {callState === 'listening' && (
            <div className="absolute h-36 w-36 rounded-full bg-teal-500/20 animate-ping" />
          )}
          {callState === 'speaking' && (
            <div className="absolute h-40 w-40 rounded-full bg-emerald-500/20 animate-pulse" />
          )}
          {callState === 'thinking' && (
            <div className="absolute h-32 w-32 rounded-full bg-amber-500/20 animate-spin" />
          )}

          {/* Main Voice Orb */}
          <div
            className={`relative flex h-28 w-28 items-center justify-center rounded-full transition-all duration-300 shadow-lg ${
              callState === 'listening'
                ? 'bg-teal-700 text-white shadow-teal-700/30 ring-4 ring-teal-500/30'
                : callState === 'speaking'
                  ? 'bg-emerald-600 text-white shadow-emerald-600/30 ring-4 ring-emerald-500/30'
                  : callState === 'thinking'
                    ? 'bg-amber-600 text-white shadow-amber-600/30'
                    : 'bg-zinc-700 text-zinc-300'
            }`}
          >
            {callState === 'listening' ? (
              <Mic className="h-10 w-10 animate-pulse" />
            ) : callState === 'speaking' ? (
              <Volume2 className="h-10 w-10 animate-bounce" />
            ) : callState === 'thinking' ? (
              <Loader2 className="h-10 w-10 animate-spin" />
            ) : (
              <MicOff className="h-10 w-10" />
            )}
          </div>
        </div>

        {/* Status Text */}
        <div className="space-y-1">
          <div className="font-display text-base font-semibold capitalize text-zinc-900 dark:text-zinc-50">
            {callState === 'listening'
              ? 'Listening to you...'
              : callState === 'speaking'
                ? 'Kestrel Speaking...'
                : callState === 'thinking'
                  ? 'Thinking & Formulating...'
                  : 'Ready to Talk'}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {callState === 'listening'
              ? 'Speak naturally in Hindi or English — pauses will submit automatically'
              : callState === 'speaking'
                ? 'Speaking aloud with natural Hindi/English pronunciation'
                : 'Formulating precise response...'}
          </p>
        </div>

        {/* Live Transcript / Bubble */}
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 text-xs leading-relaxed dark:border-zinc-800 dark:bg-zinc-950/60 min-h-[72px] flex items-center justify-center">
          {transcript ? (
            <p className="font-medium text-zinc-900 dark:text-zinc-100 italic">
              &ldquo;{transcript}&rdquo;
            </p>
          ) : callState === 'speaking' && lastAssistantMessage ? (
            <p className="text-zinc-700 dark:text-zinc-300 line-clamp-3">
              {lastAssistantMessage.content.slice(0, 180)}...
            </p>
          ) : (
            <span className="text-zinc-400">
              {callState === 'listening'
                ? 'Speak in Hindi ("नमस्ते केस्टरल...") or English...'
                : 'Waiting for dialogue...'}
            </span>
          )}
        </div>

        {/* Language selector chips */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
          <span className="text-xs text-zinc-500 mr-1 flex items-center gap-1">
            <Languages className="h-3 w-3" />
            <span>Voice Language:</span>
          </span>
          <button
            type="button"
            onClick={() => setSpokenLang('auto')}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              spokenLang === 'auto'
                ? 'bg-teal-700 text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            Auto-Detect
          </button>
          <button
            type="button"
            onClick={() => setSpokenLang('hi')}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              spokenLang === 'hi'
                ? 'bg-teal-700 text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            हिन्दी (Hindi)
          </button>
          <button
            type="button"
            onClick={() => setSpokenLang('en')}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              spokenLang === 'en'
                ? 'bg-teal-700 text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            English
          </button>
        </div>
      </div>

      {/* Bottom Controls Bar */}
      <div className="flex items-center justify-around border-t border-zinc-200 p-4 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40">
        <button
          type="button"
          onClick={() => {
            if (callState === 'speaking') {
              if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
              }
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
          {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          <span>{isMuted ? 'Unmute' : 'Mute Mic'}</span>
        </button>

        <button
          type="button"
          onClick={() => setVoiceVolume((prev) => !prev)}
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
          onClick={onClose}
          className="flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-red-700 transition-colors"
        >
          <PhoneOff className="h-4 w-4" />
          <span>End Call</span>
        </button>
      </div>
    </div>
  );
}
