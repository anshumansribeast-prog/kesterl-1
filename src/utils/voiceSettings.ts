export interface VesperVoiceSettings {
  recognitionLang: 'en-US' | 'en-IN' | 'hi-IN';
  autoSendOnStop: boolean;
  speakReplies: boolean;
}

const STORAGE_KEY = 'vesper_voice_settings_v1';

export const DEFAULT_VOICE_SETTINGS: VesperVoiceSettings = {
  recognitionLang: 'en-IN',
  autoSendOnStop: false,
  speakReplies: false,
};

export function loadVoiceSettings(): VesperVoiceSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VOICE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<VesperVoiceSettings>;
    const lang =
      parsed.recognitionLang === 'en-US' ||
      parsed.recognitionLang === 'en-IN' ||
      parsed.recognitionLang === 'hi-IN'
        ? parsed.recognitionLang
        : DEFAULT_VOICE_SETTINGS.recognitionLang;
    return {
      recognitionLang: lang,
      autoSendOnStop: Boolean(parsed.autoSendOnStop),
      speakReplies: Boolean(parsed.speakReplies),
    };
  } catch {
    return DEFAULT_VOICE_SETTINGS;
  }
}

export function saveVoiceSettings(next: VesperVoiceSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or iframe restrictions
  }
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}
