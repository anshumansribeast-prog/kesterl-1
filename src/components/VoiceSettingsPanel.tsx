import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  Mic,
  Play,
  Square,
  Volume2,
} from 'lucide-react';
import {
  DEFAULT_VOICE_SETTINGS,
  listMicrophoneDevices,
  playAudioBase64,
  stopNeuralVoicePlayback,
  type MicDeviceOption,
  type VoiceProviderCatalogEntry,
  type VoiceProviderId,
  type VoiceSettingsState,
} from '../utils/voiceClient';

interface VoiceSettingsPanelProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onSaved?: (settings: VoiceSettingsState) => void;
}

export function VoiceSettingsPanel({ authFetch, onSaved }: VoiceSettingsPanelProps) {
  const [settings, setSettings] = useState<VoiceSettingsState>(DEFAULT_VOICE_SETTINGS);
  const [providers, setProviders] = useState<VoiceProviderCatalogEntry[]>([]);
  const [mics, setMics] = useState<MicDeviceOption[]>([
    { deviceId: 'default', label: 'System Default Microphone' },
  ]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingLang, setTestingLang] = useState<'en' | 'hi' | null>(null);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/voice/settings');
      const data = (await res.json().catch(() => ({}))) as {
        settings?: VoiceSettingsState;
        providers?: VoiceProviderCatalogEntry[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load voice settings.');
      }
      if (data.settings) setSettings(data.settings);
      if (Array.isArray(data.providers)) setProviders(data.providers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load voice settings.');
    } finally {
      setLoading(false);
    }
    const devices = await listMicrophoneDevices();
    setMics(devices);
  }, [authFetch]);

  useEffect(() => {
    void loadData();
    return () => stopNeuralVoicePlayback();
  }, [loadData]);

  const activeProvider =
    providers.find((p) => p.id === settings.provider) ?? providers[0];

  const persistPatch = async (patch: Partial<VoiceSettingsState>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    setSaving(true);
    setSavedNotice(null);
    setError(null);
    try {
      const res = await authFetch('/api/voice/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = (await res.json().catch(() => ({}))) as {
        settings?: VoiceSettingsState;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save voice settings.');
      }
      if (data.settings) {
        setSettings(data.settings);
        onSaved?.(data.settings);
      }
      setSavedNotice('Voice settings saved to PostgreSQL.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save voice settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleProviderChange = (providerId: VoiceProviderId) => {
    const entry = providers.find((p) => p.id === providerId);
    const defaultVoice = entry?.voices[0]?.id || 'Zephyr';
    setTestResult(null);
    void persistPatch({ provider: providerId, voiceId: defaultVoice });
  };

  const handlePreview = async (lang: 'en' | 'hi') => {
    setTestingLang(lang);
    setTestResult(null);
    setError(null);
    try {
      const res = await authFetch('/api/voice/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: settings.provider,
          voiceId: settings.voiceId,
          language: lang,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        audioBase64?: string;
        mimeType?: string;
        latencyMs?: number;
        byteLength?: number;
        cached?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setTestResult({
          ok: false,
          message: data.error || `Preview failed (HTTP ${res.status}).`,
        });
        return;
      }
      if (settings.provider === 'browser') {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(
            lang === 'hi'
              ? 'नमस्ते! मैं केस्टरल हूँ। यह ब्राउज़र की ऑफ़लाइन आवाज़ है।'
              : 'Hi! I am Kestrel using your browser offline voice.',
          );
          u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
          u.rate = settings.speakingSpeed;
          u.pitch = settings.pitch;
          window.speechSynthesis.speak(u);
        }
        setTestResult({
          ok: true,
          message: `Played ${lang === 'hi' ? 'Hindi' : 'English'} via device browser voice.`,
        });
        return;
      }
      if (data.audioBase64) {
        await playAudioBase64(
          data.audioBase64,
          data.mimeType || 'audio/wav',
          settings.provider === 'gemini' ? settings.speakingSpeed : 1.0,
        );
      }
      setTestResult({
        ok: true,
        message: `${lang === 'hi' ? 'Hindi' : 'English'} preview OK · ${data.latencyMs ?? 0}ms${data.cached ? ' (cached)' : ''} · ${Math.round((data.byteLength ?? 0) / 1024)} KB`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Preview request failed.',
      });
    } finally {
      setTestingLang(null);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading voice providers &amp; saved preferences...</span>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Voice Provider and Audio Settings"
      className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-5 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Volume2 className="h-4 w-4 text-teal-700 dark:text-teal-400" />
          <div>
            <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Next-Gen Voice System &amp; Provider Settings
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Modular neural speech for English, Hindi &amp; Hinglish — persisted per user in PostgreSQL.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={testingLang !== null}
            onClick={() => void handlePreview('hi')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-600/30 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100 disabled:opacity-50 dark:border-teal-500/30 dark:bg-teal-950/60 dark:text-teal-300"
          >
            {testingLang === 'hi' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span>Preview Hindi</span>
          </button>
          <button
            type="button"
            disabled={testingLang !== null}
            onClick={() => void handlePreview('en')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          >
            {testingLang === 'en' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span>Preview English</span>
          </button>
          <button
            type="button"
            onClick={() => stopNeuralVoicePlayback()}
            aria-label="Stop preview playback"
            className="rounded-xl border border-zinc-200 p-1.5 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            <Square className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {testResult && (
        <div
          role={testResult.ok ? 'status' : 'alert'}
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs ${
            testResult.ok
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
          }`}
        >
          {testResult.ok ? (
            <Check className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{testResult.message}</span>
        </div>
      )}

      {/* Provider Selector Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {providers.map((prov) => {
          const selected = settings.provider === prov.id;
          return (
            <button
              key={prov.id}
              type="button"
              onClick={() => handleProviderChange(prov.id)}
              className={`rounded-xl border p-3 text-left transition-colors ${
                selected
                  ? 'border-teal-600 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/30'
                  : 'border-zinc-200 bg-zinc-50/40 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950/40 dark:hover:border-zinc-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {prov.name}
                </span>
                <span
                  className={`shrink-0 text-[10px] font-medium ${
                    prov.configured
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {prov.configured ? 'Ready' : 'Needs Key'}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                <span>HI: {prov.hindiQuality}</span>
                <span>EN: {prov.englishQuality}</span>
                <span>{prov.typicalLatencyMs}</span>
              </div>
            </button>
          );
        })}
      </div>

      {activeProvider && !activeProvider.configured && activeProvider.envRequired.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          {activeProvider.name} is not active yet. Configure{' '}
          <span className="font-mono font-semibold">
            {activeProvider.envRequired.join(', ')}
          </span>{' '}
          on the server (or store an encrypted key via admin voice config) to enable real synthesis.
        </div>
      )}

      {/* Voice, Language, Mic Controls */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label
            htmlFor="voice-settings-voice"
            className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            Voice
          </label>
          <select
            id="voice-settings-voice"
            disabled={saving}
            value={settings.voiceId}
            onChange={(e) => void persistPatch({ voiceId: e.target.value })}
            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            {(activeProvider?.voices ?? []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.label} — {v.style}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="voice-settings-language"
            className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            Spoken Language
          </label>
          <select
            id="voice-settings-language"
            disabled={saving}
            value={settings.language}
            onChange={(e) =>
              void persistPatch({
                language: e.target.value as VoiceSettingsState['language'],
              })
            }
            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="auto">Auto (English / Hindi / Hinglish)</option>
            <option value="en">English (en-IN)</option>
            <option value="hi">Hindi (hi-IN Devanagari)</option>
            <option value="hi-Latn">Hinglish (Conversational Mix)</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="voice-settings-mic"
            className="mb-1 flex items-center gap-1 text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            <Mic className="h-3.5 w-3.5 text-zinc-400" />
            <span>Microphone Device</span>
          </label>
          <select
            id="voice-settings-mic"
            disabled={saving}
            value={settings.micDeviceId}
            onChange={(e) => void persistPatch({ micDeviceId: e.target.value })}
            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            {mics.map((m) => (
              <option key={m.deviceId} value={m.deviceId}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Sliders: Speed, Pitch, VAD Sensitivity */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <div className="mb-1 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
            <label htmlFor="voice-settings-speed">Speaking Speed</label>
            <span className="font-mono tabular-nums">{settings.speakingSpeed.toFixed(2)}x</span>
          </div>
          <input
            id="voice-settings-speed"
            type="range"
            min={0.75}
            max={1.4}
            step={0.05}
            value={settings.speakingSpeed}
            onChange={(e) => void persistPatch({ speakingSpeed: Number(e.target.value) })}
            className="w-full accent-teal-700"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
            <label htmlFor="voice-settings-pitch">
              Voice Pitch {activeProvider && !activeProvider.supportsPitch ? '(provider fixed)' : ''}
            </label>
            <span className="font-mono tabular-nums">{settings.pitch.toFixed(2)}</span>
          </div>
          <input
            id="voice-settings-pitch"
            type="range"
            min={0.8}
            max={1.25}
            step={0.02}
            disabled={activeProvider ? !activeProvider.supportsPitch : false}
            value={settings.pitch}
            onChange={(e) => void persistPatch({ pitch: Number(e.target.value) })}
            className="w-full accent-teal-700 disabled:opacity-40"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
            <label htmlFor="voice-settings-vad">Barge-In Mic Sensitivity</label>
            <span className="font-mono tabular-nums">{Math.round(settings.vadSensitivity * 100)}%</span>
          </div>
          <input
            id="voice-settings-vad"
            type="range"
            min={0.1}
            max={0.95}
            step={0.05}
            value={settings.vadSensitivity}
            onChange={(e) => void persistPatch({ vadSensitivity: Number(e.target.value) })}
            className="w-full accent-teal-700"
          />
        </div>
      </div>

      {/* Toggles */}
      <div className="grid grid-cols-1 gap-3 border-t border-zinc-100 pt-4 sm:grid-cols-2 dark:border-zinc-800">
        <label className="flex items-center justify-between gap-3 text-xs">
          <span className="text-zinc-700 dark:text-zinc-300">Enable Voice Responses</span>
          <input
            type="checkbox"
            checked={settings.voiceEnabled}
            onChange={(e) => void persistPatch({ voiceEnabled: e.target.checked })}
            className="h-4 w-4 accent-teal-700"
          />
        </label>

        <label className="flex items-center justify-between gap-3 text-xs">
          <span className="text-zinc-700 dark:text-zinc-300">Automatic Language Detection</span>
          <input
            type="checkbox"
            checked={settings.autoDetectLanguage}
            onChange={(e) => void persistPatch({ autoDetectLanguage: e.target.checked })}
            className="h-4 w-4 accent-teal-700"
          />
        </label>

        <label className="flex items-center justify-between gap-3 text-xs">
          <span className="text-zinc-700 dark:text-zinc-300">
            Interrupt Kestrel by Speaking (Barge-In)
          </span>
          <input
            type="checkbox"
            checked={settings.bargeInEnabled}
            onChange={(e) => void persistPatch({ bargeInEnabled: e.target.checked })}
            className="h-4 w-4 accent-teal-700"
          />
        </label>

        <label className="flex items-center justify-between gap-3 text-xs">
          <span className="text-zinc-700 dark:text-zinc-300">
            Allow Browser Speech Fallback on Error
          </span>
          <input
            type="checkbox"
            checked={settings.fallbackToBrowser}
            onChange={(e) => void persistPatch({ fallbackToBrowser: e.target.checked })}
            className="h-4 w-4 accent-teal-700"
          />
        </label>
      </div>
    </section>
  );
}
