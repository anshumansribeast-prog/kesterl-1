import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import type { ImageArtifact, ImageAspectRatio } from '../src/types/assistant.ts';
import { PRIMARY_MODEL } from '../src/utils/modelRouter.ts';

export const ASPECT_RATIO_DIMENSIONS: Record<
  ImageAspectRatio,
  { width: number; height: number }
> = {
  '1:1': { width: 1024, height: 1024 },
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '4:3': { width: 1200, height: 900 },
  '3:4': { width: 900, height: 1200 },
};

export function normalizeAspectRatio(raw?: unknown): ImageAspectRatio {
  if (
    raw === '16:9' ||
    raw === '9:16' ||
    raw === '4:3' ||
    raw === '3:4' ||
    raw === '1:1'
  ) {
    return raw;
  }
  return '1:1';
}

/**
 * Strips any active script, event handler, foreignObject, or external URI
 * from generated SVG markup so inline/data-URI images cannot execute code or leak fetches.
 */
export function sanitizeSvgArtwork(
  rawMarkup: string,
  width: number,
  height: number,
): string {
  let clean = rawMarkup
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*\/?>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*\/?>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:href|xlink:href)\s*=\s*(?:"(?:javascript:|https?:|data:text\/html)[^"]*"|'(?:javascript:|https?:|data:text\/html)[^']*')/gi, '')
    .replace(/javascript:/gi, '')
    .trim();

  const innerMatch = clean.match(/^<svg\b[^>]*>([\s\S]*)<\/svg>$/i);
  const inner = innerMatch ? innerMatch[1].trim() : clean.replace(/<\/?svg\b[^>]*>/gi, '').trim();

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">`,
    inner || `<rect width="${width}" height="${height}" fill="#1F1E1B" />`,
    `</svg>`,
  ].join('\n');
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildDeterministicSvgArtwork(
  prompt: string,
  aspectRatio: ImageAspectRatio,
): { title: string; description: string; palette: string[]; svgMarkup: string } {
  const { width, height } = ASPECT_RATIO_DIMENSIONS[aspectRatio];
  const lower = prompt.toLowerCase();
  const seed = hashSeed(prompt);

  const isSpace = /\b(space|galaxy|nebula|planet|cosmos|stars?|moon|astronaut)\b/.test(lower);
  const isOcean = /\b(ocean|sea|wave|water|underwater|beach|lake)\b/.test(lower);
  const isForest = /\b(forest|tree|jungle|nature|botanical|green|emerald|leaf)\b/.test(lower);
  const isMountainSunset = /\b(sunset|sunrise|mountain|peaks?|dawn|dusk|horizon|golden|alpine|valley)\b/.test(lower);
  const isCity = /\b(city|cyberpunk|neon|skyline|architecture|building|street|tokyo)\b/.test(lower);

  let palette = ['#FAF9F5', '#D97757', '#C89B6E', '#3A322C', '#1D1B19'];
  let skyStops = ['#1E1917', '#6B3626', '#D97757', '#F2C18D'];
  let themeDesc = 'Editorial warm amber & terracotta geometric composition.';

  if (isSpace) {
    palette = ['#F3EFE6', '#E8B87D', '#D97757', '#2B2F5A', '#111428'];
    skyStops = ['#080A12', '#171C3A', '#3B2C52', '#D97757'];
    themeDesc = 'Deep celestial horizon with glowing planetary crescent and starfield.';
  } else if (isOcean) {
    palette = ['#F4EFE6', '#E6B89C', '#2C7887', '#1A4E60', '#0C1C24'];
    skyStops = ['#0E1E28', '#1A4B5C', '#4E8E99', '#EFD3B5'];
    themeDesc = 'Layered coastal swells beneath warm golden twilight haze.';
  } else if (isForest) {
    palette = ['#EFECE4', '#C49A6C', '#487354', '#264733', '#132018'];
    skyStops = ['#17281E', '#2D523A', '#6D936C', '#E4D8BE'];
    themeDesc = 'Misty atmospheric forest ridges bathed in soft morning light.';
  } else if (isCity) {
    palette = ['#F0EEE6', '#E2B47D', '#D97757', '#27262E', '#141418'];
    skyStops = ['#121216', '#25232A', '#473634', '#D97757'];
    themeDesc = 'Minimalist skyline silhouettes glowing with warm amber window light.';
  } else if (isMountainSunset) {
    palette = ['#F7D29C', '#D97757', '#9E4738', '#4E2627', '#1E181A'];
    skyStops = ['#241B22', '#70352E', '#D97757', '#F7D29C'];
    themeDesc = 'Layered alpine peaks illuminated under a glowing sunset sky.';
  }

  const sunX = Math.round(width * (0.28 + ((seed % 44) / 100)));
  const sunY = Math.round(height * (isSpace ? 0.28 : 0.36));
  const sunR = Math.round(Math.min(width, height) * 0.14);

  const ridgePath = (baseY: number, amp: number, phase: number) => {
    const pts: string[] = [`M 0 ${height}`, `L 0 ${Math.round(baseY)}`];
    const segs = 12;
    for (let i = 1; i <= segs; i++) {
      const x = Math.round((width / segs) * i);
      const wave =
        Math.sin(i * 0.85 + phase) * amp +
        Math.cos(i * 1.45 + phase * 1.7) * (amp * 0.48);
      const y = Math.round(baseY + wave);
      pts.push(`L ${x} ${y}`);
    }
    pts.push(`L ${width} ${height}`, 'Z');
    return pts.join(' ');
  };

  let sceneLayers = '';
  if (isCity) {
    const bars: string[] = [];
    const count = 16;
    const barW = Math.ceil(width / count);
    for (let i = 0; i < count; i++) {
      const hFrac = 0.22 + (((seed + i * 73) % 45) / 100);
      const bh = Math.round(height * hFrac);
      const bx = i * barW;
      const by = height - bh;
      const fill = i % 3 === 0 ? '#18171B' : i % 3 === 1 ? '#232026' : '#2E282A';
      bars.push(`<rect x="${bx}" y="${by}" width="${barW + 1}" height="${bh}" fill="${fill}" />`);
      if (i % 2 === 0) {
        bars.push(
          `<rect x="${bx + Math.round(barW * 0.28)}" y="${by + 24}" width="${Math.max(6, Math.round(barW * 0.18))}" height="10" rx="2" fill="#F2C18D" opacity="0.72" />`,
        );
        bars.push(
          `<rect x="${bx + Math.round(barW * 0.56)}" y="${by + 56}" width="${Math.max(6, Math.round(barW * 0.18))}" height="10" rx="2" fill="#D97757" opacity="0.65" />`,
        );
      }
    }
    sceneLayers = bars.join('\n');
  } else {
    sceneLayers = [
      `<path d="${ridgePath(height * 0.58, height * 0.08, (seed % 7) + 0.4)}" fill="${skyStops[2]}" opacity="0.52" />`,
      `<path d="${ridgePath(height * 0.68, height * 0.065, (seed % 11) + 1.8)}" fill="${palette[3]}" opacity="0.88" />`,
      `<path d="${ridgePath(height * 0.80, height * 0.045, (seed % 13) + 3.1)}" fill="${palette[4]}" />`,
    ].join('\n');
  }

  const stars = Array.from({ length: 24 }, (_, idx) => {
    const sx = ((seed + idx * 197) % (width - 40)) + 20;
    const sy = ((seed + idx * 313) % Math.round(height * 0.48)) + 16;
    const sr = (idx % 3) + 1;
    const op = isSpace ? 0.85 : 0.35;
    return `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="#FAF9F5" opacity="${op}" />`;
  }).join('\n');

  const rawTitle = prompt
    .replace(/^\/imagine\s+/i, '')
    .trim()
    .slice(0, 60);
  const title = rawTitle ? rawTitle[0].toUpperCase() + rawTitle.slice(1) : 'Generated Artwork';

  const rawSvg = `
    <defs>
      <linearGradient id="vesperSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${skyStops[0]}" />
        <stop offset="45%" stop-color="${skyStops[1]}" />
        <stop offset="82%" stop-color="${skyStops[2]}" />
        <stop offset="100%" stop-color="${skyStops[3]}" />
      </linearGradient>
      <radialGradient id="vesperGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#FFF4DF" stop-opacity="0.96" />
        <stop offset="45%" stop-color="${skyStops[3]}" stop-opacity="0.65" />
        <stop offset="100%" stop-color="${skyStops[2]}" stop-opacity="0" />
      </radialGradient>
    </defs>
    <rect width="${width}" height="${height}" fill="url(#vesperSky)" />
    ${stars}
    <circle cx="${sunX}" cy="${sunY}" r="${sunR * 1.9}" fill="url(#vesperGlow)" />
    <circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="#FFF1D6" opacity="0.92" />
    ${sceneLayers}
  `;

  return {
    title,
    description: themeDesc,
    palette,
    svgMarkup: sanitizeSvgArtwork(rawSvg, width, height),
  };
}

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
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 11000);

      try {
        const res = await ai.models.generateContent({
          model: PRIMARY_MODEL,
          contents: [
            `Create a gallery-grade, highly detailed editorial vector illustration as clean SVG primitives for the user's prompt.`,
            `Prompt: "${cleanPrompt}"`,
            `Canvas dimensions: viewBox="0 0 ${width} ${height}".`,
            `Rules:`,
            `- Return JSON with title, description (1 short sentence), palette (4-6 hex codes), and svgInner (ONLY the inner SVG tags like <defs>, <linearGradient>, <radialGradient>, <rect>, <circle>, <ellipse>, <path>, <polygon>, <g>—do NOT include outer <svg>, <script>, <foreignObject>, or event attributes).`,
            `- Use at least 14 layered atmospheric shapes: sky/background gradients, soft radial lighting glows, crisp foreground and midground subjects, shadows, highlights, and fine geometric/organic details directly depicting the user's prompt.`,
            `- Make shapes proportional to width=${width} and height=${height}.`,
          ].join('\n'),
          config: {
            systemInstruction:
              'You are Vesper Art Director. Generate intricate, aesthetic, layered vector illustrations using clean SVG shapes and gradients inside JSON. Never output <script>, event handlers, or external URLs.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                palette: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                svgInner: { type: Type.STRING },
              },
              required: ['title', 'description', 'palette', 'svgInner'],
            },
            abortSignal: controller.signal,
          },
        });

        const parsed = JSON.parse((res.text || '').trim()) as {
          title?: string;
          description?: string;
          palette?: string[];
          svgInner?: string;
        };

        if (parsed.svgInner && /<(rect|path|circle|ellipse|polygon|g)\b/i.test(parsed.svgInner)) {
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
            modelUsed: PRIMARY_MODEL,
            createdAt: new Date().toISOString(),
          };
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Gracefully fall back to deterministic vector composer below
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
    modelUsed: 'vesper-vector-studio-v1',
    createdAt: new Date().toISOString(),
  };
}
