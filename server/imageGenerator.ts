import crypto from 'node:crypto';
import type { ImageArtifact, ImageAspectRatio } from '../src/types/assistant.ts';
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

/**
 * Generates bespoke vector artwork locally via Vesper Vector Studio
 * with zero external AI API calls.
 */
export async function generateVectorArtwork(input: {
  prompt: string;
  aspectRatio?: ImageAspectRatio;
  quality?: 'standard' | 'hd';
}): Promise<ImageArtifact> {
  const aspectRatio = normalizeAspectRatio(input.aspectRatio);
  const quality = input.quality === 'hd' ? 'hd' : 'standard';
  const cleanPrompt = input.prompt.replace(/^\/imagine\s+/i, '').trim().slice(0, 600);

  const composed = buildDeterministicSvgArtwork(cleanPrompt, aspectRatio);
  const imageUrl = `data:image/svg+xml;base64,${Buffer.from(composed.svgMarkup, 'utf8').toString('base64')}`;

  return {
    id: `img-${crypto.randomUUID().slice(0, 10)}`,
    prompt: cleanPrompt,
    title: composed.title,
    description: composed.description,
    imageUrl,
    svgMarkup: composed.svgMarkup,
    aspectRatio,
    palette: composed.palette,
    quality,
    modelUsed: 'vesper-vector-studio-v2',
    createdAt: new Date().toISOString(),
  };
}

/** @deprecated Use generateVectorArtwork instead. */
export const generateImageWithGemini = generateVectorArtwork;
