import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { pgListVoiceProviderConfigs, pgRecordVoiceProviderTest } from '../src/db/postgresRepo.ts';
import { decryptSecret } from './cryptoVault.ts';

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

export interface VoiceSynthesisRequest {
  text: string;
  provider: VoiceProviderId;
  voiceId?: string;
  language?: 'auto' | 'en' | 'hi' | 'hi-Latn' | string;
  speakingSpeed?: number;
  pitch?: number;
  timeoutMs?: number;
}

export interface VoiceSynthesisResponse {
  ok: boolean;
  provider: VoiceProviderId;
  voiceId: string;
  locale: 'hi-IN' | 'en-IN';
  audioBase64?: string;
  mimeType?: string;
  latencyMs: number;
  cached?: boolean;
  error?: string;
}

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const HINGLISH_HINT_RE =
  /\b(namaste|kaise ho|kya haal|mujhe|batao|banao|karo|samjhao|accha|theek|hai|hain|hoon|nahi|yaar|dost|bhai|shukriya|banani|karni)\b/i;

export const VOICE_PROVIDER_CATALOG_BASE: Omit<VoiceProviderCatalogEntry, 'configured'>[] = [
  {
    id: 'gemini',
    name: 'Gemini Expressive Neural TTS',
    supportsStreaming: false,
    supportsPitch: false,
    supportsSpeed: true,
    hindiQuality: 'good',
    englishQuality: 'excellent',
    hinglishFluency: 'good',
    typicalLatencyMs: '2400–3500ms',
    pricingTier: 'Included with GEMINI_API_KEY',
    notes:
      'Active immediately with your server GEMINI_API_KEY. Uses light, natural conversational voices (Zephyr/Kore/Leda/Aoede) instead of deep/heavy presets.',
    envRequired: ['GEMINI_API_KEY'],
    voices: [
      { id: 'Zephyr', label: 'Zephyr (Bright & Natural)', gender: 'neutral', languages: ['en-IN', 'hi-IN'], style: 'Clear, light, modern conversational tone' },
      { id: 'Kore', label: 'Kore (Warm & Balanced)', gender: 'female', languages: ['en-IN', 'hi-IN'], style: 'Friendly, smooth everyday assistant' },
      { id: 'Leda', label: 'Leda (Gentle & Youthful)', gender: 'female', languages: ['en-IN', 'hi-IN'], style: 'Soft, articulate, zero heaviness' },
      { id: 'Aoede', label: 'Aoede (Expressive & Crisp)', gender: 'female', languages: ['en-IN', 'hi-IN'], style: 'Fluid bilingual storytelling' },
      { id: 'Puck', label: 'Puck (Upbeat & Friendly)', gender: 'male', languages: ['en-IN', 'hi-IN'], style: 'Light, energetic everyday chat' },
    ],
  },
  {
    id: 'elevenlabs',
    name: 'ElevenLabs Multilingual v2',
    supportsStreaming: true,
    supportsPitch: false,
    supportsSpeed: true,
    hindiQuality: 'excellent',
    englishQuality: 'excellent',
    hinglishFluency: 'excellent',
    typicalLatencyMs: '350–900ms',
    pricingTier: 'Paid per character (free tier available)',
    notes:
      'Top-tier human-like prosody and natural code-switching between Hindi and English. Configure ELEVENLABS_API_KEY to activate.',
    envRequired: ['ELEVENLABS_API_KEY'],
    voices: [
      { id: 'EXAVITQu4vr4xnSDxMaL', label: 'Sarah (Soft, Conversational)', gender: 'female', languages: ['en', 'hi'], style: 'Warm natural companion' },
      { id: '21m00Tcm4TlvDq8ikWAM', label: 'Rachel (Calm & Clear)', gender: 'female', languages: ['en', 'hi'], style: 'Balanced, crisp articulation' },
      { id: 'cgSgspJ2msm6clMCkdW9', label: 'Jessica (Expressive & Light)', gender: 'female', languages: ['en', 'hi'], style: 'Conversational, upbeat' },
      { id: 'iP95p4xoKVk53GoZ742B', label: 'Chris (Natural Casual Male)', gender: 'male', languages: ['en', 'hi'], style: 'Relaxed, non-announcer tone' },
    ],
  },
  {
    id: 'azure',
    name: 'Azure AI Neural Speech (India)',
    supportsStreaming: true,
    supportsPitch: true,
    supportsSpeed: true,
    hindiQuality: 'excellent',
    englishQuality: 'excellent',
    hinglishFluency: 'good',
    typicalLatencyMs: '250–650ms',
    pricingTier: 'Generous free tier (500k chars/mo)',
    notes:
      'Dedicated Indian neural voices (Swara, Ananya, Neerja, Prabhat) with SSML pitch and speed control. Best dedicated Hindi accent accuracy.',
    envRequired: ['AZURE_SPEECH_KEY', 'AZURE_SPEECH_REGION'],
    voices: [
      { id: 'hi-IN-SwaraNeural', label: 'Swara (Native Hindi Female)', gender: 'female', languages: ['hi-IN', 'en-IN'], style: 'Smooth, natural Hindi & Hinglish' },
      { id: 'hi-IN-AnanyaNeural', label: 'Ananya (Warm Hindi Female)', gender: 'female', languages: ['hi-IN', 'en-IN'], style: 'Conversational North Indian prosody' },
      { id: 'en-IN-NeerjaExpressiveNeural', label: 'Neerja Expressive (Indian English)', gender: 'female', languages: ['en-IN', 'hi-IN'], style: 'Crisp, cheerful Indian English' },
      { id: 'hi-IN-MadhurNeural', label: 'Madhur (Balanced Hindi Male)', gender: 'male', languages: ['hi-IN'], style: 'Clear, steady pacing' },
      { id: 'en-IN-PrabhatNeural', label: 'Prabhat (Indian English Male)', gender: 'male', languages: ['en-IN'], style: 'Clean professional English' },
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI Speech (gpt-4o-mini-tts)',
    supportsStreaming: true,
    supportsPitch: false,
    supportsSpeed: true,
    hindiQuality: 'good',
    englishQuality: 'excellent',
    hinglishFluency: 'excellent',
    typicalLatencyMs: '350–850ms',
    pricingTier: 'Paid per minute/token',
    notes:
      'Natural steerability via conversational instructions, smooth Hinglish transitions, low streaming latency.',
    envRequired: ['OPENAI_API_KEY'],
    voices: [
      { id: 'coral', label: 'Coral (Warm & Expressive)', gender: 'female', languages: ['en', 'hi'], style: 'Modern natural assistant' },
      { id: 'nova', label: 'Nova (Bright & Clear)', gender: 'female', languages: ['en', 'hi'], style: 'Crisp everyday dialogue' },
      { id: 'shimmer', label: 'Shimmer (Soft & Pleasant)', gender: 'female', languages: ['en', 'hi'], style: 'Gentle, calm tone' },
      { id: 'alloy', label: 'Alloy (Balanced Neutral)', gender: 'neutral', languages: ['en', 'hi'], style: 'Even, clear pacing' },
    ],
  },
  {
    id: 'google-cloud',
    name: 'Google Cloud Text-to-Speech',
    supportsStreaming: false,
    supportsPitch: true,
    supportsSpeed: true,
    hindiQuality: 'excellent',
    englishQuality: 'excellent',
    hinglishFluency: 'good',
    typicalLatencyMs: '300–750ms',
    pricingTier: 'Free tier (1M Neural2 chars/mo)',
    notes:
      'Reliable hi-IN and en-IN Neural2/WaveNet voices with exact pitch and speakingRate parameters.',
    envRequired: ['GOOGLE_CLOUD_TTS_API_KEY'],
    voices: [
      { id: 'hi-IN-Neural2-A', label: 'Hindi Neural2-A (Clear Female)', gender: 'female', languages: ['hi-IN'], style: 'Natural Indian Hindi' },
      { id: 'hi-IN-Neural2-D', label: 'Hindi Neural2-D (Warm Female)', gender: 'female', languages: ['hi-IN'], style: 'Smooth conversational Hindi' },
      { id: 'en-IN-Neural2-A', label: 'Indian English Neural2-A (Female)', gender: 'female', languages: ['en-IN'], style: 'Crisp Indian English' },
      { id: 'en-IN-Neural2-C', label: 'Indian English Neural2-C (Male)', gender: 'male', languages: ['en-IN'], style: 'Balanced neutral male' },
    ],
  },
  {
    id: 'browser',
    name: 'Device Browser Speech (Offline Fallback)',
    supportsStreaming: false,
    supportsPitch: true,
    supportsSpeed: true,
    hindiQuality: 'varies-by-device',
    englishQuality: 'varies-by-device',
    hinglishFluency: 'poor',
    typicalLatencyMs: '<150ms',
    pricingTier: 'Free (local OS engine)',
    notes:
      'Optional offline fallback only. Quality varies sharply by OS/browser and may sound robotic compared to neural providers.',
    envRequired: [],
    voices: [
      { id: 'auto', label: 'Best Installed Device Voice', gender: 'neutral', languages: ['en-IN', 'hi-IN'], style: 'Offline OS speech synthesis' },
    ],
  },
];

// Simple bounded in-memory audio cache to make repeated previews/phrases instant
const audioCache = new Map<string, { audioBase64: string; mimeType: string; locale: 'hi-IN' | 'en-IN' }>();
const MAX_CACHE = 40;

function putCache(key: string, val: { audioBase64: string; mimeType: string; locale: 'hi-IN' | 'en-IN' }) {
  if (audioCache.size >= MAX_CACHE) {
    const first = audioCache.keys().next().value;
    if (first) audioCache.delete(first);
  }
  audioCache.set(key, val);
}

function detectTargetLocale(text: string, preferred?: string): 'hi-IN' | 'en-IN' {
  if (preferred === 'hi') return 'hi-IN';
  if (preferred === 'en') return 'en-IN';
  if (DEVANAGARI_RE.test(text) || HINGLISH_HINT_RE.test(text)) return 'hi-IN';
  return 'en-IN';
}

function sanitizeSpokenText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' Code snippet shown on screen. ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, 'link')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`~>|]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 750);
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function resolveProviderKey(
  provider: VoiceProviderId,
): Promise<{ apiKey?: string; region?: string; defaultVoiceId?: string }> {
  const dbRows = await pgListVoiceProviderConfigs().catch(() => []);
  const row = dbRows.find((r) => r.provider === provider && r.isEnabled);
  let dbKey: string | undefined;
  if (row?.encryptedApiKey) {
    try {
      dbKey = decryptSecret(row.encryptedApiKey);
    } catch {
      dbKey = undefined;
    }
  }

  switch (provider) {
    case 'gemini':
      return {
        apiKey: dbKey || process.env.GEMINI_API_KEY?.trim(),
        defaultVoiceId: row?.defaultVoiceId || 'Zephyr',
      };
    case 'elevenlabs':
      return {
        apiKey: dbKey || process.env.ELEVENLABS_API_KEY?.trim(),
        defaultVoiceId: row?.defaultVoiceId || 'EXAVITQu4vr4xnSDxMaL',
      };
    case 'openai':
      return {
        apiKey: dbKey || process.env.OPENAI_API_KEY?.trim(),
        defaultVoiceId: row?.defaultVoiceId || 'coral',
      };
    case 'azure':
      return {
        apiKey: dbKey || process.env.AZURE_SPEECH_KEY?.trim(),
        region: row?.region || process.env.AZURE_SPEECH_REGION?.trim(),
        defaultVoiceId: row?.defaultVoiceId || 'hi-IN-SwaraNeural',
      };
    case 'google-cloud':
      return {
        apiKey: dbKey || process.env.GOOGLE_CLOUD_TTS_API_KEY?.trim(),
        defaultVoiceId: row?.defaultVoiceId || 'hi-IN-Neural2-D',
      };
    default:
      return { defaultVoiceId: 'auto' };
  }
}

export async function getVoiceProviderCatalog(): Promise<VoiceProviderCatalogEntry[]> {
  const results = await Promise.all(
    VOICE_PROVIDER_CATALOG_BASE.map(async (entry) => {
      if (entry.id === 'browser') {
        return { ...entry, configured: true };
      }
      const creds = await resolveProviderKey(entry.id);
      const configured =
        entry.id === 'azure'
          ? Boolean(creds.apiKey && creds.region)
          : Boolean(creds.apiKey);
      return { ...entry, configured };
    }),
  );
  return results;
}

export async function synthesizeWithVoiceProvider(
  req: VoiceSynthesisRequest,
): Promise<VoiceSynthesisResponse> {
  const started = Date.now();
  const cleanText = sanitizeSpokenText(req.text);
  const locale = detectTargetLocale(cleanText, req.language);
  const speed = Math.max(0.75, Math.min(1.4, Number(req.speakingSpeed ?? 1.0)));
  const pitch = Math.max(0.8, Math.min(1.25, Number(req.pitch ?? 1.0)));
  const timeoutMs = Math.max(2500, Math.min(12000, req.timeoutMs ?? 8000));

  if (!cleanText) {
    return {
      ok: false,
      provider: req.provider,
      voiceId: req.voiceId || '',
      locale,
      latencyMs: 0,
      error: 'No speakable text provided.',
    };
  }

  if (req.provider === 'browser') {
    return {
      ok: true,
      provider: 'browser',
      voiceId: req.voiceId || 'auto',
      locale,
      latencyMs: 0,
    };
  }

  const creds = await resolveProviderKey(req.provider);
  const voiceId = req.voiceId?.trim() || creds.defaultVoiceId || 'Zephyr';
  const cacheKey = crypto
    .createHash('sha256')
    .update(`${req.provider}:${voiceId}:${locale}:${speed.toFixed(2)}:${pitch.toFixed(2)}:${cleanText}`)
    .digest('hex');

  const cached = audioCache.get(cacheKey);
  if (cached) {
    return {
      ok: true,
      provider: req.provider,
      voiceId,
      locale: cached.locale,
      audioBase64: cached.audioBase64,
      mimeType: cached.mimeType,
      latencyMs: 1,
      cached: true,
    };
  }

  try {
    if (req.provider === 'elevenlabs') {
      if (!creds.apiKey) {
        throw new Error('ElevenLabs API key is not configured (set ELEVENLABS_API_KEY).');
      }
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'xi-api-key': creds.apiKey,
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text: cleanText,
            model_id: 'eleven_multilingual_v2',
            voice_settings: {
              stability: 0.48,
              similarity_boost: 0.78,
              style: 0.35,
              use_speaker_boost: true,
              speed,
            },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`ElevenLabs HTTP ${res.status}: ${body.slice(0, 180)}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      const out = { audioBase64: buf.toString('base64'), mimeType: 'audio/mpeg', locale };
      putCache(cacheKey, out);
      return { ok: true, provider: 'elevenlabs', voiceId, ...out, latencyMs: Date.now() - started };
    }

    if (req.provider === 'openai') {
      if (!creds.apiKey) {
        throw new Error('OpenAI API key is not configured (set OPENAI_API_KEY).');
      }
      const res = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${creds.apiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini-tts',
          voice: voiceId,
          input: cleanText,
          response_format: 'mp3',
          speed,
          instructions:
            locale === 'hi-IN'
              ? 'Speak naturally, warmly, and clearly like a friendly bilingual Indian companion. Smooth Hindi and Hinglish pronunciation, light conversational tone, zero heavy bass or robotic pauses.'
              : 'Speak naturally, warmly, and clearly like a modern conversational AI companion. Light, friendly, expressive, zero announcer tone.',
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`OpenAI Speech HTTP ${res.status}: ${body.slice(0, 180)}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      const out = { audioBase64: buf.toString('base64'), mimeType: 'audio/mpeg', locale };
      putCache(cacheKey, out);
      return { ok: true, provider: 'openai', voiceId, ...out, latencyMs: Date.now() - started };
    }

    if (req.provider === 'azure') {
      if (!creds.apiKey || !creds.region) {
        throw new Error('Azure AI Speech requires AZURE_SPEECH_KEY and AZURE_SPEECH_REGION.');
      }
      const ratePct = Math.round((speed - 1) * 100);
      const pitchPct = Math.round((pitch - 1) * 50);
      const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${locale}"><voice name="${escapeXml(voiceId)}"><prosody rate="${ratePct >= 0 ? `+${ratePct}` : ratePct}%" pitch="${pitchPct >= 0 ? `+${pitchPct}` : pitchPct}%">${escapeXml(cleanText)}</prosody></voice></speak>`;
      const res = await fetch(
        `https://${encodeURIComponent(creds.region)}.tts.speech.microsoft.com/cognitiveservices/v1`,
        {
          method: 'POST',
          headers: {
            'Ocp-Apim-Subscription-Key': creds.apiKey,
            'Content-Type': 'application/ssml+xml',
            'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
            'User-Agent': 'Kestrel-Voice-Engine',
          },
          body: ssml,
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`Azure Speech HTTP ${res.status}: ${body.slice(0, 180)}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      const out = { audioBase64: buf.toString('base64'), mimeType: 'audio/mpeg', locale };
      putCache(cacheKey, out);
      return { ok: true, provider: 'azure', voiceId, ...out, latencyMs: Date.now() - started };
    }

    if (req.provider === 'google-cloud') {
      if (!creds.apiKey) {
        throw new Error('Google Cloud TTS requires GOOGLE_CLOUD_TTS_API_KEY.');
      }
      const langCode = voiceId.startsWith('hi-IN') ? 'hi-IN' : voiceId.startsWith('en-IN') ? 'en-IN' : locale;
      const semitones = Math.max(-6, Math.min(6, (pitch - 1) * 12));
      const res = await fetch(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(creds.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: { text: cleanText },
            voice: { languageCode: langCode, name: voiceId },
            audioConfig: {
              audioEncoding: 'MP3',
              speakingRate: speed,
              pitch: semitones,
            },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`Google Cloud TTS HTTP ${res.status}: ${body.slice(0, 180)}`);
      }
      const data = (await res.json()) as { audioContent?: string };
      if (!data.audioContent) {
        throw new Error('Google Cloud TTS returned empty audio content.');
      }
      const out = { audioBase64: data.audioContent, mimeType: 'audio/mpeg', locale };
      putCache(cacheKey, out);
      return { ok: true, provider: 'google-cloud', voiceId, ...out, latencyMs: Date.now() - started };
    }

    if (req.provider === 'gemini') {
      if (!creds.apiKey) {
        throw new Error('Gemini API key is not configured.');
      }
      const ai = new GoogleGenAI({
        apiKey: creds.apiKey,
        apiVersion: 'v1beta',
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const safeVoice = ['Zephyr', 'Kore', 'Leda', 'Aoede', 'Puck', 'Charon', 'Fenrir'].includes(voiceId)
        ? voiceId
        : 'Zephyr';
      const paceHint =
        speed >= 1.12
          ? ' Use a slightly brisk, energetic pace.'
          : speed <= 0.88
            ? ' Use a calm, unhurried, slightly slower pace.'
            : ' Keep a natural, comfortable conversational pace.';
      const styleDirective =
        (locale === 'hi-IN'
          ? 'Speak in a light, warm, clear, natural conversational voice — fluent everyday Hindi and smooth Indian English code-switching. Do NOT sound heavy, overly deep, robotic, or like a radio announcer. Keep natural rhythm with zero awkward pauses.'
          : 'Speak in a light, clear, warm, friendly conversational voice like a modern human assistant. Smooth expressive pacing, zero heavy bass, zero robotic pauses.') +
        paceHint;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const interaction = await Promise.race([
          ai.interactions.create({
            model: 'gemini-3.8-flash-lite-tts',
            input: [
              {
                type: 'text',
                text: cleanText,
                annotations: [{ type: 'speech_metadata', style: styleDirective }],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [{ language: locale, voice: safeVoice }],
            },
            store: false,
          }),
          new Promise<never>((_, reject) =>
            setTimeout(
              () => reject(new Error(`Gemini TTS timed out after ${timeoutMs}ms`)),
              timeoutMs,
            ),
          ),
        ]);
        const audio = interaction.output_audio;
        if (!audio?.data) {
          throw new Error('Gemini TTS returned no audio payload.');
        }
        const out = {
          audioBase64: audio.data,
          mimeType: audio.mime_type || 'audio/wav',
          locale,
        };
        putCache(cacheKey, out);
        return { ok: true, provider: 'gemini', voiceId: safeVoice, ...out, latencyMs: Date.now() - started };
      } finally {
        clearTimeout(timer);
      }
    }

    throw new Error(`Unsupported voice provider: ${req.provider}`);
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Voice synthesis failed.';
    return {
      ok: false,
      provider: req.provider,
      voiceId,
      locale,
      latencyMs: Date.now() - started,
      error,
    };
  }
}

export async function testVoiceProvider(input: {
  provider: VoiceProviderId;
  voiceId?: string;
  language?: 'en' | 'hi';
}): Promise<VoiceSynthesisResponse> {
  const sampleText =
    input.language === 'hi'
      ? 'नमस्ते! मैं केस्टरल हूँ। आज हम बिल्कुल सहज हिंदी और इंग्लिश में बात कर सकते हैं।'
      : 'Hi! I am Kestrel. My voice is tuned to be clear, natural, and conversational.';
  const res = await synthesizeWithVoiceProvider({
    text: sampleText,
    provider: input.provider,
    voiceId: input.voiceId,
    language: input.language ?? 'hi',
    timeoutMs: 9000,
  });
  await pgRecordVoiceProviderTest({
    provider: input.provider,
    status: res.ok ? 'connected' : 'failed',
    latencyMs: res.latencyMs,
  });
  return res;
}
