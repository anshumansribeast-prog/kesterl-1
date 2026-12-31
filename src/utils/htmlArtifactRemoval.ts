/**
 * Helpers for the post-close HTML artifact removal confirmation workflow.
 * When a user closes a live website/HTML preview pane, Vesper waits 10 seconds
 * and asks in chat whether to permanently remove the HTML file from the thread.
 */

export const HTML_REMOVE_FOLLOWUP_DELAY_MS = 10_000;

const CONFIRM_REMOVE_RE =
  /^(?:yes|yeah|yep|yup|sure|ok|okay|haan|ha|haa|pls|please)?[\s,.-]*(?:please\s+)?(?:yes|yeah|yep|yup|sure|remove(?:\s+it|\s+the\s+html(?:\s+file)?)?|delete(?:\s+it|\s+the\s+html(?:\s+file)?)?|drop\s+it|hata\s*do|kar\s*do)(?:\s+please|\s+thanks)?[.!]*$/i;

const DECLINE_REMOVE_RE =
  /^(?:no|nope|nah|cancel|keep(?:\s+it|\s+the\s+html(?:\s+file)?)?|leave\s+it|don'?t(?:\s+remove(?:\s+it)?)?|do\s+not(?:\s+remove(?:\s+it)?)?|nahi|mat\s+hatao)[.!]*$/i;

export function isConfirmRemoveHtmlReply(input: string): boolean {
  const cleaned = input.trim();
  if (!cleaned || cleaned.length > 48) return false;
  if (/^(?:ok|okay|sure|please)[.!]*$/i.test(cleaned)) return false;
  return CONFIRM_REMOVE_RE.test(cleaned);
}

export function isDeclineRemoveHtmlReply(input: string): boolean {
  const cleaned = input.trim();
  if (!cleaned || cleaned.length > 48) return false;
  return DECLINE_REMOVE_RE.test(cleaned);
}
