import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type { ImageArtifact, ImageAspectRatio } from '../src/types/assistant.ts';
import {
  clearModelCooldown,
  DAILY_QUOTA_COOLDOWN_MS,
  DEFAULT_COOLDOWN_MS,
  FAST_LITE_MODEL,
  isDailyQuotaError,
  isModelCoolingDown,
  isTransientOrQuotaError,
  PRIMARY_MODEL,
  recordModelCooldown,
} from '../src/utils/modelRouter.ts';
import {
  ASPECT_RATIO_DIMENSIONS,
  buildDeterministicSvgArtwork,
  normalizeAspectRatio,
  sanitizeSvgArtwork,
} from '../src/utils/vectorArtComposer.ts';

export {
  ASPECT_RATIO_DIMENSIONS,
  buildDeterministicSvgArtwork,
  normalizeAspectRatio,
  sanitizeSvgArtwork,
};

const imageModelCooldowns = new Map<string, number>();

const IMAGE_ART_MODELS = ['gemini-helium', FAST_LITE_MODEL, PRIMARY_MODEL] as const;

export async function generateImageWithGemini(input: {
  prompt: string;
  aspectRatio?: ImageAspectRatio;
  quality?: 'standard' | 'hd';
}): Promise<ImageArtifact> {
  const aspectRatio = normalizeAspectRatio(input.aspectRatio);
  const quality = input.quality === 'hd' ? 'hd' : 'standard';
  const { width, height } = ASPECT_RATIO_DIMENSIONS[aspectRatio];
  const cleanPrompt = input.prompt.replace(/^\/imagine\s+/i, '').trim().slice(0, 600);
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (apiKey) {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const deadline = Date.now() + 10000;

    for (const model of IMAGE_ART_MODELS) {
      if (isModelCoolingDown(imageModelCooldowns, model)) {
        continue;
      }
      const remainingMs = deadline - Date.now();
      if (remainingMs < 1500) {
        break;
      }

      const controller = new AbortController();
      const attemptTimeoutMs = Math.min(7500, remainingMs);
      const timer = setTimeout(() => controller.abort(), attemptTimeoutMs);

      try {
        const interaction = await Promise.race([
          ai.interactions.create({
            model,
            input: [
              `Design a bespoke, gallery-grade editorial vector illustration faithfully matching every detail requested by the user.`,
              `User request: "${cleanPrompt}"`,
              `Canvas dimensions: viewBox="0 0 ${width} ${height}".`,
              `Strict requirements:`,
              `- Draw the EXACT subjects, objects, animals, vehicles, characters, colors, lighting, weather, and setting specified by the user. Never default to generic mountains or sunsets unless asked.`,
              `- Return JSON with title, description (1 concise sentence), palette (4-6 hex codes), and svgInner (ONLY inner SVG tags: <defs>, <linearGradient>, <radialGradient>, <rect>, <circle>, <ellipse>, <path>, <polygon>, <line>, <polyline>, <g> — NO outer <svg>, NO <script>, NO <foreignObject>, NO <style>, NO event handlers, NO external URLs, NO text overlays).`,
              `- Compose 28 to 65 layered, well-proportioned shapes with gradients, shadows, highlights, depth planes, and crisp focal composition sized to width=${width} and height=${height}.`,
            ].join('\n'),
            system_instruction:
              'You are Vesper Art Director. Create richly detailed, accurate, prompt-faithful SVG vector illustrations inside strict JSON. Every image must uniquely depict what the user asked for.',
            ...(model !== FAST_LITE_MODEL
              ? { generation_config: { thinking_level: 'low' as const } }
              : {}),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  palette: {
                    type: 'array',
                    items: { type: 'string' },
                  },
                  svgInner: { type: 'string' },
                },
                required: ['title', 'description', 'palette', 'svgInner'],
              },
            },
            store: false,
          }),
          new Promise<never>((_, reject) => {
            controller.signal.addEventListener('abort', () =>
              reject(new Error('Image generation timed out')),
            );
          }),
        ]);

        const rawJson = (interaction.output_text || '').trim();
        const parsed = JSON.parse(rawJson) as {
          title?: string;
          description?: string;
          palette?: string[];
          svgInner?: string;
        };

        if (
          parsed.svgInner &&
          /<(rect|path|circle|ellipse|polygon|line|g)\b/i.test(parsed.svgInner)
        ) {
          clearModelCooldown(imageModelCooldowns, model);
          const sanitizedSvg = sanitizeSvgArtwork(parsed.svgInner, width, height);
          const imageUrl = `data:image/svg+xml;base64,${Buffer.from(sanitizedSvg, 'utf8').toString('base64')}`;
          return {
            id: `img-${crypto.randomUUID().slice(0, 10)}`,
            prompt: cleanPrompt,
            title: (parsed.title || cleanPrompt).slice(0, 90),
            description: (parsed.description || '').slice(0, 220),
            imageUrl,
            svgMarkup: sanitizedSvg,
            aspectRatio,
            palette: Array.isArray(parsed.palette) ? parsed.palette.slice(0, 6) : undefined,
            quality,
            modelUsed: model,
            createdAt: new Date().toISOString(),
          };
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (isDailyQuotaError(err)) {
          recordModelCooldown(imageModelCooldowns, model, Date.now(), DAILY_QUOTA_COOLDOWN_MS);
        } else if (isTransientOrQuotaError(err) || /timed out|abort/i.test(msg)) {
          recordModelCooldown(imageModelCooldowns, model, Date.now(), DEFAULT_COOLDOWN_MS);
        }
      } finally {
        clearTimeout(timer);
      }
    }
  }

  const fallback = buildDeterministicSvgArtwork(cleanPrompt, aspectRatio);
  const imageUrl = `data:image/svg+xml;base64,${Buffer.from(fallback.svgMarkup, 'utf8').toString('base64')}`;
  return {
    id: `img-${crypto.randomUUID().slice(0, 10)}`,
    prompt: cleanPrompt,
    title: fallback.title,
    description: fallback.description,
    imageUrl,
    svgMarkup: fallback.svgMarkup,
    aspectRatio,
    palette: fallback.palette,
    quality,
    modelUsed: 'vesper-vector-studio-v2',
    createdAt: new Date().toISOString(),
  };
}
