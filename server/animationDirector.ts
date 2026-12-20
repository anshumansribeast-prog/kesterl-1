import { GoogleGenAI } from '@google/genai';
import {
  buildDeterministicStoryboard,
  type AnimationAspectRatio,
  type AnimationProject,
  type AnimationResolution,
  type AnimationScene,
  type AnimationSceneLayout,
  type AnimationStyleId,
  type AnimationTransitionType,
  type AnimationVisualMotif,
} from '../src/utils/animationStudio.ts';
import type { MusicTrackId } from '../src/utils/videoMusic.ts';
import { FAST_LITE_MODEL } from '../src/utils/modelRouter.ts';
import { hasGeminiApiKey } from './gemini.ts';

const VALID_MOTIFS: AnimationVisualMotif[] = [
  'orbit',
  'wave',
  'grid',
  'particles',
  'bars',
  'burst',
  'helix',
];
const VALID_TRANSITIONS: AnimationTransitionType[] = ['fade', 'slide', 'zoom'];
const VALID_LAYOUTS: AnimationSceneLayout[] = [
  'hero_split',
  'stat_spotlight',
  'fact_cards',
  'timeline_steps',
  'quote_focus',
];
const VALID_MUSIC: MusicTrackId[] = [
  'ambient',
  'corporate',
  'lofi',
  'cinematic',
  'tech',
  'synthwave',
  'acoustic',
  'epic_orchestral',
  'deep_zen',
  'off',
];

export async function generateStoryboardProject(input: {
  prompt: string;
  styleId?: AnimationStyleId;
  aspectRatio?: AnimationAspectRatio;
  resolution?: AnimationResolution;
  musicTrackId?: MusicTrackId;
}): Promise<{ project: AnimationProject; mode: 'ai' | 'deterministic' }> {
  const fallback = buildDeterministicStoryboard(input.prompt, {
    styleId: input.styleId,
    aspectRatio: input.aspectRatio,
    resolution: input.resolution,
    musicTrackId: input.musicTrackId,
    sceneCount: 4,
  });

  if (!hasGeminiApiKey()) {
    return { project: fallback, mode: 'deterministic' };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: FAST_LITE_MODEL,
      contents: [input.prompt.trim().slice(0, 700)],
      config: {
        systemInstruction:
          'You are an educational documentary & motion graphics director. Convert ANY user topic (science, tech, history, coding, health, finance, cooking, CMMS, sports, etc.) into an accurate, knowledge-rich 4-to-5 scene animated video storyboard JSON. Vary the layout across scenes! Reply ONLY with valid JSON: {"title": string, "category": string, "summary": string, "keyTakeaways": [string, string, string], "musicTrackId": "ambient"|"corporate"|"lofi"|"cinematic"|"tech"|"synthwave"|"acoustic"|"epic_orchestral"|"deep_zen", "scenes": [{"kicker": string, "title": string, "subtitle": string, "durationSec": number (3.5-5), "layout": "hero_split"|"stat_spotlight"|"fact_cards"|"timeline_steps"|"quote_focus", "motif": "orbit"|"wave"|"grid"|"particles"|"bars"|"burst"|"helix", "transition": "fade"|"slide"|"zoom", "statValue": string (optional short metric like "99.4%" or "-35%" for stat_spotlight/quote_focus), "statLabel": string (optional), "bulletFacts": [string, string, string, string] (optional 4 crisp factual points for fact_cards/timeline_steps)}]}. Match the prompt language (English or Hindi Devanagari). Keep titles under 42 chars, subtitles under 100 chars, and each bulletFact under 56 chars. Include real verified knowledge and numbers where applicable.',
        responseMimeType: 'application/json',
      },
    });

    const raw = (response.text || '').trim();
    if (!raw) return { project: fallback, mode: 'deterministic' };

    const parsed = JSON.parse(raw) as {
      title?: string;
      category?: string;
      summary?: string;
      keyTakeaways?: string[];
      musicTrackId?: MusicTrackId;
      scenes?: Array<Partial<AnimationScene>>;
    };
    if (!Array.isArray(parsed.scenes) || parsed.scenes.length < 2) {
      return { project: fallback, mode: 'deterministic' };
    }

    const sanitizedScenes: AnimationScene[] = parsed.scenes.slice(0, 6).map((s, idx) => ({
      id: `scene-${idx + 1}`,
      kicker: String(s.kicker || `Chapter ${idx + 1}`).slice(0, 38),
      title: String(s.title || fallback.scenes[idx]?.title || `Scene ${idx + 1}`).slice(0, 56),
      subtitle: String(s.subtitle || '').slice(0, 125),
      durationSec: Math.max(2, Math.min(8, Number(s.durationSec) || 4)),
      motif: VALID_MOTIFS.includes(s.motif as AnimationVisualMotif)
        ? (s.motif as AnimationVisualMotif)
        : fallback.scenes[idx % fallback.scenes.length].motif,
      layout: VALID_LAYOUTS.includes(s.layout as AnimationSceneLayout)
        ? (s.layout as AnimationSceneLayout)
        : VALID_LAYOUTS[idx % VALID_LAYOUTS.length],
      transition: VALID_TRANSITIONS.includes(s.transition as AnimationTransitionType)
        ? (s.transition as AnimationTransitionType)
        : 'fade',
      statValue: s.statValue ? String(s.statValue).slice(0, 14) : undefined,
      statLabel: s.statLabel ? String(s.statLabel).slice(0, 68) : undefined,
      bulletFacts: Array.isArray(s.bulletFacts)
        ? s.bulletFacts.map((f) => String(f).slice(0, 64)).filter(Boolean).slice(0, 4)
        : undefined,
    }));

    const resolvedMusic =
      input.musicTrackId ??
      (parsed.musicTrackId && VALID_MUSIC.includes(parsed.musicTrackId)
        ? parsed.musicTrackId
        : fallback.musicTrackId);

    return {
      mode: 'ai',
      project: {
        ...fallback,
        title: String(parsed.title || fallback.title).slice(0, 64),
        category: String(parsed.category || fallback.category || 'Explainer').slice(0, 36),
        summary: String(parsed.summary || fallback.summary || '').slice(0, 260),
        keyTakeaways: Array.isArray(parsed.keyTakeaways)
          ? parsed.keyTakeaways.map((k) => String(k).slice(0, 120)).filter(Boolean).slice(0, 4)
          : fallback.keyTakeaways,
        musicTrackId: resolvedMusic,
        audioEnabled: resolvedMusic !== 'off',
        scenes: sanitizedScenes,
      },
    };
  } catch {
    return { project: fallback, mode: 'deterministic' };
  }
}
