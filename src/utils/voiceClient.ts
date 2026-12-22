export type VoiceProviderId =
  | 'gemini'
  | 'elevenlabs'
  | 'openai'
  | 'azure'
  | 'google-cloud'
  | 'browser';

export interface VoiceOption {
  id: string;
  label: string;
  gender: 'female' | 'male' | 'neutral';
  languages: string[];
  style: string;
}

export interface VoiceProviderCatalogEntry {
  id: VoiceProviderId;
  name: string;
  configured: boolean;
  supportsStreaming: boolean;
  supportsPitch: boolean;
  supportsSpeed: boolean;
  hindiQuality: 'excellent' | 'good' | 'fair' | 'varies-by-device';
  englishQuality: 'excellent' | 'good' | 'fair' | 'varies-by-device';
  hinglishFluency: 'excellent' | 'good' | 'fair' | 'poor';
  typicalLatencyMs: string;
  pricingTier: string;
  notes: string;
  envRequired: string[];
  voices: VoiceOption[];
}

export interface VoiceSettingsState {
  userId?: string;
  provider: VoiceProviderId;
  voiceId: string;
  language: 'auto' | 'en' | 'hi' | 'hi-Latn';
  autoDetectLanguage: boolean;
  speakingSpeed: number;
  pitch: number;
  voiceEnabled: boolean;
  micDeviceId: string;
  bargeInEnabled: boolean;
  vadSensitivity: number;
  fallbackToBrowser: boolean;
  updatedAt?: string;
}

export interface MicDeviceOption {
  deviceId: string;
  label: string;
}

export interface VoiceSynthesisResult {
  ok: boolean;
  provider: VoiceProviderId;
  voiceId: string;
  locale?: string;
  latencyMs: number;
  cached?: boolean;
  usedBrowserFallback?: boolean;
  error?: string;
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettingsState = {
  provider: 'gemini',
  voiceId: 'Zephyr',
  language: 'auto',
  autoDetectLanguage: true,
  speakingSpeed: 1.0,
  pitch: 1.0,
  voiceEnabled: true,
  micDeviceId: 'default',
  bargeInEnabled: true,
  vadSensitivity: 0.5,
  fallbackToBrowser: false,
};

let activeAudioEl: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeResolvePlay: (() => void) | null = null;

export function stopNeuralVoicePlayback(): void {
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.src = '';
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // ignore
    }
    activeObjectUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  if (activeResolvePlay) {
    const done = activeResolvePlay;
    activeResolvePlay = null;
    done();
  }
}

export async function listMicrophoneDevices(): Promise<MicDeviceOption[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [{ deviceId: 'default', label: 'System Default Microphone' }];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const mics = devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, idx) => ({
        deviceId: d.deviceId || `mic-${idx}`,
        label: d.label || `Microphone ${idx + 1}`,
      }));
    if (mics.length === 0) {
      return [{ deviceId: 'default', label: 'System Default Microphone' }];
    }
    return mics;
  } catch {
    return [{ deviceId: 'default', label: 'System Default Microphone' }];
  }
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const byteChars = atob(base64);
  const bytes = new Uint8Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i += 1) {
    bytes[i] = byteChars.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'audio/wav' });
}

export function playAudioBase64(
  audioBase64: string,
  mimeType: string,
  speakingSpeed = 1.0,
): Promise<void> {
  stopNeuralVoicePlayback();
  return new Promise<void>((resolve, reject) => {
    try {
      const blob = base64ToBlob(audioBase64, mimeType);
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.playbackRate = Math.max(0.75, Math.min(1.4, speakingSpeed));
      activeAudioEl = audio;
      activeObjectUrl = url;
      activeResolvePlay = resolve;

      const cleanup = () => {
        if (activeObjectUrl === url) {
          URL.revokeObjectURL(url);
          activeObjectUrl = null;
        }
        if (activeAudioEl === audio) {
          activeAudioEl = null;
        }
        if (activeResolvePlay === resolve) {
          activeResolvePlay = null;
        }
      };

      audio.onended = () => {
        cleanup();
        resolve();
      };
      audio.onerror = () => {
        cleanup();
        reject(new Error('Browser failed to decode or play synthesized audio.'));
      };
      void audio.play().catch((err) => {
        cleanup();
        reject(
          err instanceof Error
            ? new Error(`Audio playback blocked: ${err.message}`)
            : new Error('Audio playback was blocked by the browser.'),
        );
      });
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Failed to decode audio payload.'));
    }
  });
}

function speakWithBrowserFallback(
  text: string,
  locale: 'hi-IN' | 'en-IN',
  speed = 1.0,
  pitch = 1.0,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      reject(new Error('Browser speech synthesis is unavailable.'));
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(
        text.replace(/```[\s\S]*?```/g, ' Code shown on screen. ').replace(/[*_`~#|]/g, ' ').slice(0, 700),
      );
      utterance.lang = locale;
      utterance.rate = Math.max(0.75, Math.min(1.4, speed));
      utterance.pitch = Math.max(0.8, Math.min(1.25, pitch));
      const voices = window.speechSynthesis.getVoices();
      const match =
        voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(locale.slice(0, 2).toLowerCase())) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ||
        voices[0];
      if (match) utterance.voice = match;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Browser speech playback failed.'));
    }
  });
}

export async function speakWithConfiguredProvider(input: {
  text: string;
  settings: VoiceSettingsState;
  languageOverride?: 'auto' | 'en' | 'hi' | 'hi-Latn';
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onStart?: (meta: { provider: VoiceProviderId; voiceId: string; locale?: string; cached?: boolean; usedBrowserFallback?: boolean }) => void;
}): Promise<VoiceSynthesisResult> {
  const { text, settings, languageOverride, authFetch, onStart } = input;
  const cleanText = text.trim();
  if (!cleanText) {
    return {
      ok: false,
      provider: settings.provider,
      voiceId: settings.voiceId,
      latencyMs: 0,
      error: 'No text to speak.',
    };
  }

  const effectiveLang = languageOverride ?? (settings.autoDetectLanguage ? 'auto' : settings.language);
  const guessedLocale: 'hi-IN' | 'en-IN' =
    effectiveLang === 'hi' || /[\u0900-\u097F]/.test(cleanText) ? 'hi-IN' : 'en-IN';

  if (settings.provider === 'browser') {
    onStart?.({ provider: 'browser', voiceId: 'auto', locale: guessedLocale, usedBrowserFallback: true });
    await speakWithBrowserFallback(cleanText, guessedLocale, settings.speakingSpeed, settings.pitch);
    return {
      ok: true,
      provider: 'browser',
      voiceId: 'auto',
      locale: guessedLocale,
      latencyMs: 0,
      usedBrowserFallback: true,
    };
  }

  try {
    const res = await authFetch('/api/voice/synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleanText,
        provider: settings.provider,
        voiceId: settings.voiceId,
        language: effectiveLang,
        speakingSpeed: settings.speakingSpeed,
        pitch: settings.pitch,
        timeoutMs: 9000,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      provider?: VoiceProviderId;
      voiceId?: string;
      locale?: string;
      audioBase64?: string;
      mimeType?: string;
      latencyMs?: number;
      cached?: boolean;
      error?: string;
    };

    if (!res.ok || !data.ok || !data.audioBase64) {
      const errMsg = data.error || `Voice synthesis failed (HTTP ${res.status}).`;
      if (settings.fallbackToBrowser) {
        onStart?.({ provider: 'browser', voiceId: 'auto', locale: guessedLocale, usedBrowserFallback: true });
        await speakWithBrowserFallback(cleanText, guessedLocale, settings.speakingSpeed, settings.pitch);
        return {
          ok: true,
          provider: settings.provider,
          voiceId: settings.voiceId,
          locale: guessedLocale,
          latencyMs: data.latencyMs ?? 0,
          usedBrowserFallback: true,
          error: errMsg,
        };
      }
      return {
        ok: false,
        provider: settings.provider,
        voiceId: settings.voiceId,
        latencyMs: data.latencyMs ?? 0,
        error: errMsg,
      };
    }

    onStart?.({
      provider: data.provider ?? settings.provider,
      voiceId: data.voiceId ?? settings.voiceId,
      locale: data.locale,
      cached: data.cached,
      usedBrowserFallback: false,
    });
    await playAudioBase64(
      data.audioBase64,
      data.mimeType || 'audio/wav',
      // Only adjust client playbackRate for providers whose server endpoint ignores numeric speed
      settings.provider === 'gemini' ? settings.speakingSpeed : 1.0,
    );
    return {
      ok: true,
      provider: data.provider ?? settings.provider,
      voiceId: data.voiceId ?? settings.voiceId,
      locale: data.locale,
      latencyMs: data.latencyMs ?? 0,
      cached: data.cached,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Network error calling voice synthesis.';
    if (settings.fallbackToBrowser) {
      onStart?.({ provider: 'browser', voiceId: 'auto', locale: guessedLocale, usedBrowserFallback: true });
      await speakWithBrowserFallback(cleanText, guessedLocale, settings.speakingSpeed, settings.pitch);
      return {
        ok: true,
        provider: settings.provider,
        voiceId: settings.voiceId,
        locale: guessedLocale,
        latencyMs: 0,
        usedBrowserFallback: true,
        error: errMsg,
      };
    }
    return {
      ok: false,
      provider: settings.provider,
      voiceId: settings.voiceId,
      latencyMs: 0,
      error: errMsg,
    };
  }
}
