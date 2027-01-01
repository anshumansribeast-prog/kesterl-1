import type { ChatMessage } from '../src/types/assistant.ts';

const NON_WEBSITE_CONTEXT_PATTERN =
  /\b(password|account|email|login|profile|python|pip|npm|yarn|pnpm|node\.?js|git|commit|branch|sql|postgres|sqlite|database|schema|migration|query|api key|token|regex|array|loop|function|class|algorithm|linux|docker|kubernetes|ubuntu|react hook|useeffect|typescript type)\b/i;

const EXPLICIT_WEBSITE_TARGET_PATTERN =
  /\b(website|web\s*site|web\s*page|landing\s*page|webpage|the\s+site|the\s+page|the\s+preview|template|html|css|navbar|nav\s*bar|hero\s*section|footer|color\s*scheme|palette|typography)\b/i;

const WEBSITE_EDIT_VERBS_OR_TOKENS_PATTERN =
  /\b(change|update|modify|edit|redesign|adjust|tweak|refine|add|insert|include|remove|delete|hide|switch|rename|make\s+it|darker|lighter|dark\s*theme|light\s*theme|dark\s*mode|light\s*mode|theme|accent|color|hero|navbar|header|footer|section|button|font|layout|card|grid|faq|pricing|testimonials?|reviews?|contact|search|filter)\b/i;

/**
 * Determines whether a follow-up turn in a conversation containing a generated
 * website/video artifact is actually requesting an edit to that artifact,
 * rather than hijacking unrelated follow-up questions into the Website Builder.
 */
export function shouldTreatAsWebsiteFollowUpEdit(input: {
  trimmed: string;
  history: ChatMessage[];
  isWebsiteAudit?: boolean;
}): boolean {
  if (input.isWebsiteAudit) return false;
  const text = input.trimmed.trim();
  if (!text) return false;

  const isWebsiteArtifact = (msg: ChatMessage | undefined): boolean =>
    Boolean(
      msg?.artifact?.html &&
        !msg.artifact.id?.startsWith('video-') &&
        !msg.artifact.html.includes('data-kestrel-artifact="video"'),
    );

  const hasWebsiteArtifactInHistory = input.history.some((m) => isWebsiteArtifact(m));
  if (!hasWebsiteArtifactInHistory) return false;

  if (!WEBSITE_EDIT_VERBS_OR_TOKENS_PATTERN.test(text)) {
    return false;
  }

  const mentionsExplicitSiteTarget = EXPLICIT_WEBSITE_TARGET_PATTERN.test(text);
  const looksLikeNonWebsiteQuestion =
    NON_WEBSITE_CONTEXT_PATTERN.test(text) ||
    /^(?:what|why|when|who|where|how)\s+(?:is|are|was|were|does|do|did)\b/i.test(text);

  if (looksLikeNonWebsiteQuestion && !mentionsExplicitSiteTarget) {
    return false;
  }

  if (mentionsExplicitSiteTarget) {
    return true;
  }

  // Only treat generic styling/edit phrases ("make it darker", "change the button")
  // as a website edit when the most recent assistant turn actually produced a website artifact.
  const assistantMessages = input.history.filter((m) => m.role === 'assistant');
  const lastAssistant = assistantMessages[assistantMessages.length - 1];
  return isWebsiteArtifact(lastAssistant);
}

/**
 * Only administrators may run server-wide continuous training loop chat commands.
 */
export function isAuthorizedForTrainingChatCommand(isAdmin: boolean): boolean {
  return isAdmin === true;
}
