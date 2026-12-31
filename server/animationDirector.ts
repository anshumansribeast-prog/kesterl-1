import {
  buildDeterministicStoryboard,
  type AnimationAspectRatio,
  type AnimationProject,
  type AnimationResolution,
  type AnimationStyleId,
} from '../src/utils/animationStudio.ts';
import type { MusicTrackId } from '../src/utils/videoMusic.ts';

/**
 * Builds animated motion video storyboards locally via Vesper Motion Director
 * with zero external AI API calls.
 */
export async function generateStoryboardProject(input: {
  prompt: string;
  styleId?: AnimationStyleId;
  aspectRatio?: AnimationAspectRatio;
  resolution?: AnimationResolution;
  musicTrackId?: MusicTrackId;
}): Promise<{ project: AnimationProject; mode: 'ai' | 'deterministic' }> {
  const project = buildDeterministicStoryboard(input.prompt, {
    styleId: input.styleId,
    aspectRatio: input.aspectRatio,
    resolution: input.resolution,
    musicTrackId: input.musicTrackId,
    sceneCount: 4,
  });
  return { project, mode: 'deterministic' };
}
