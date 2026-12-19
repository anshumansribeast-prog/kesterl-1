import { GoogleGenAI } from '@google/genai';
import {
  buildDeterministicStoryboard,
  type AnimationAspectRatio,
  type AnimationProject,
  type AnimationScene,
  type AnimationStyleId,
  type AnimationTransitionType,
  type AnimationVisualMotif,
} from '../src/utils/animationStudio.ts';
import { FAST_LITE_MODEL } from '../src/utils/modelRouter.ts';
import { hasGeminiApiKey } from './gemini.ts';

const VALID_MOTIFS: AnimationVisualMotif[] = [
  'orbit',
  'wave',
  'grid',
  'particles',
  'bars',
  'burst',
];
const VALID_TRANSITIONS: AnimationTransitionType[] = ['fade', 'slide', 'zoom'];

export async function generateStoryboardProject(input: {
  prompt: string;
  styleId?: AnimationStyleId;
  aspectRatio?: AnimationAspectRatio;
}): Promise<{ project: AnimationProject; mode: 'ai' | 'deterministic' }> {
  const fallback = buildDeterministicStoryboard(input.prompt, {
    styleId: input.styleId,
    aspectRatio: input.aspectRatio,
    sceneCount: 4,
  });

  if (!hasGeminiApiKey()) {
    return { project: fallback, mode: 'deterministic' };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: FAST_LITE_MODEL,
      contents: [input.prompt.trim().slice(0, 600)],
      config: {
        systemInstruction:
          'You are a motion graphics director. Convert the user prompt into a crisp 4-to-5 scene animated video storyboard JSON. Reply ONLY with valid JSON: {"title": string, "scenes": [{"kicker": string, "title": string, "subtitle": string, "durationSec": number (3-5), "motif": "orbit"|"wave"|"grid"|"particles"|"bars"|"burst", "transition": "fade"|"slide"|"zoom"}]}. Match the prompt language (English or Hindi Devanagari). Keep titles under 42 chars and subtitles under 100 chars.',
        responseMimeType: 'application/json',
      },
    });

    const raw = (response.text || '').trim();
    if (!raw) return { project: fallback, mode: 'deterministic' };

    const parsed = JSON.parse(raw) as {
      title?: string;
      scenes?: Array<Partial<AnimationScene>>;
    };
    if (!Array.isArray(parsed.scenes) || parsed.scenes.length < 2) {
      return { project: fallback, mode: 'deterministic' };
    }

    const sanitizedScenes: AnimationScene[] = parsed.scenes.slice(0, 6).map((s, idx) => ({
      id: `scene-${idx + 1}`,
      kicker: String(s.kicker || `Chapter ${idx + 1}`).slice(0, 36),
      title: String(s.title || fallback.scenes[idx]?.title || `Scene ${idx + 1}`).slice(0, 56),
      subtitle: String(s.subtitle || '').slice(0, 120),
      durationSec: Math.max(2, Math.min(8, Number(s.durationSec) || 3.5)),
      motif: VALID_MOTIFS.includes(s.motif as AnimationVisualMotif)
        ? (s.motif as AnimationVisualMotif)
        : fallback.scenes[idx % fallback.scenes.length].motif,
      transition: VALID_TRANSITIONS.includes(s.transition as AnimationTransitionType)
        ? (s.transition as AnimationTransitionType)
        : 'fade',
    }));

    return {
      mode: 'ai',
      project: {
        ...fallback,
        title: String(parsed.title || fallback.title).slice(0, 64),
        scenes: sanitizedScenes,
      },
    };
  } catch {
    return { project: fallback, mode: 'deterministic' };
  }
}
