import type { ChatMessage } from '../src/types/assistant.ts';
import { detectAnimatedVideoIntent } from '../src/utils/animationStudio.ts';
import { detectImageGenerationIntent, detectWebsiteIntent } from '../src/utils/knowledgeEngine.ts';
import { hasWebsiteBuildOrCopySignal } from '../src/utils/websiteReplication.ts';
import { shouldTreatAsWebsiteFollowUpEdit } from './chatRoutingGuards.ts';

export type ResolvedTurnRoute =
  | 'image_generation'
  | 'animated_video'
  | 'website_builder'
  | 'chat_or_live_web';

export interface TurnRoutePrecedenceInput {
  trimmed: string;
  history: ChatMessage[];
  forceRoute?: 'auto' | 'website_builder' | 'image';
  isWebsiteAudit?: boolean;
}

export interface TurnRoutePrecedenceResult {
  route: ResolvedTurnRoute;
  reason: string;
  isFollowUpWebsiteEdit: boolean;
  imageAspectRatio?: string;
  imagePrompt?: string;
}

/**
 * Single authoritative precedence resolver replacing scattered regex checks.
 * Order:
 *   1. Explicit user mode toggle (Image Studio / Site Builder)
 *   2. Explicit website build/clone/app/tool/dashboard or follow-up website edit
 *      (always wins over standalone image/video detectors)
 *   3. Standalone Image Generation (/imagine, draw a logo, generate a poster)
 *   4. Standalone Animated Video (animated video, motion graphic explainer, etc.)
 *   5. Independent Chat + Live Internet Pipeline
 */
export function resolveTurnRoutePrecedence(
  input: TurnRoutePrecedenceInput,
): TurnRoutePrecedenceResult {
  const text = input.trimmed.trim();
  const isFollowUpWebsiteEdit = shouldTreatAsWebsiteFollowUpEdit({
    trimmed: text,
    history: input.history,
    isWebsiteAudit: input.isWebsiteAudit,
  });

  if (input.forceRoute === 'image') {
    const img = detectImageGenerationIntent(text);
    return {
      route: 'image_generation',
      reason: 'explicit_image_mode',
      isFollowUpWebsiteEdit: false,
      imageAspectRatio: img.aspectRatio,
      imagePrompt: img.prompt || text,
    };
  }

  if (input.forceRoute === 'website_builder') {
    return {
      route: 'website_builder',
      reason: 'explicit_site_builder_mode',
      isFollowUpWebsiteEdit,
    };
  }

  // Standalone website build/clone/app/tool/follow-up check runs BEFORE media detectors
  // so prompts like "Build a crypto price tracker dashboard" or "Create a video editing app"
  // never get hijacked into a video player or static image.
  const explicitWebCopy = hasWebsiteBuildOrCopySignal(text);
  const websiteIntent = detectWebsiteIntent(text);
  const looksLikeExplainerVideoOnly =
    /\b(motion\s+graphic\s+explainer|animated\s+video|animation\s+video|explainer\s+video|video\s+storyboard)\b/i.test(
      text,
    ) && !explicitWebCopy;

  if (
    !input.isWebsiteAudit &&
    (explicitWebCopy || isFollowUpWebsiteEdit || (websiteIntent && !looksLikeExplainerVideoOnly))
  ) {
    return {
      route: 'website_builder',
      reason: explicitWebCopy
        ? 'website_build_or_copy_signal'
        : isFollowUpWebsiteEdit
          ? 'website_follow_up_edit'
          : 'website_intent_detected',
      isFollowUpWebsiteEdit,
    };
  }

  const imgIntent = detectImageGenerationIntent(text);
  if (imgIntent.isImage) {
    return {
      route: 'image_generation',
      reason: 'standalone_image_intent',
      isFollowUpWebsiteEdit: false,
      imageAspectRatio: imgIntent.aspectRatio,
      imagePrompt: imgIntent.prompt || text,
    };
  }

  if (detectAnimatedVideoIntent(text)) {
    return {
      route: 'animated_video',
      reason: 'standalone_animated_video_intent',
      isFollowUpWebsiteEdit: false,
    };
  }

  return {
    route: 'chat_or_live_web',
    reason: 'default_adaptive_live_chat',
    isFollowUpWebsiteEdit: false,
  };
}
