/**
 * Vesper Conversation Intelligence — Semantic Auto-Titler
 *
 * Replaces raw truncated user prompts ("Explain the difference between TCP and UDP wi...")
 * with crisp, meaningful 2-5 word titles that summarize what the conversation is about.
 */

const STRIP_PREFIX_RE =
  /^(?:can you\s+(?:please\s+)?|could you\s+(?:please\s+)?|please\s+|hey vesper[,]?\s+|vesper[,]?\s+|i want you to\s+|help me\s+|tell me(?:\s+about)?\s+|explain\s+|(?:the\s+)?(?:key\s+)?differences?\s+between\s+|(?:a\s+)?comparison\s+(?:of|between)\s+|what(?:'s|\s+is|\s+are)\s+(?:the\s+)?(?:difference\s+between\s+)?|how\s+(?:do|does|can|to)\s+|why\s+(?:do|does|is|are)\s+|build(?:\s+me)?(?:\s+a|\s+an)?\s+|create(?:\s+me)?(?:\s+a|\s+an)?\s+|make(?:\s+me)?(?:\s+a|\s+an)?\s+|generate(?:\s+me)?(?:\s+a|\s+an)?\s+|design(?:\s+me)?(?:\s+a|\s+an)?\s+|teach me(?:\s+about)?\s+)/i;

const STRIP_SUFFIX_RE =
  /\s+(?:with\s+a\s+(?:compact|short|detailed|full)?\s*(?:comparison\s+table|table|examples?|summary|chart|diagram).*|like i(?:'m|\s+am)\s+a\s+beginner.*|for\s+me\s*)$/i;

const SPECIAL_CASE_ACRONYMS = new Set([
  'TCP', 'UDP', 'HTTP', 'HTTPS', 'DNS', 'SQL', 'NOSQL', 'API', 'REST', 'GRPC',
  'CMMS', 'ERP', 'CRM', 'HRMS', 'AI', 'ML', 'LLM', 'RAG', 'PDF', 'CSV', 'XLSX',
  'DOCX', 'PPTX', 'JWT', 'OAUTH', 'UI', 'UX', 'HTML', 'CSS', 'JS', 'TS', 'ISRO',
]);

function formatTitleWord(word: string, index: number): string {
  const upper = word.toUpperCase();
  if (SPECIAL_CASE_ACRONYMS.has(upper)) return upper;
  if (index > 0 && /^(vs|and|or|for|in|of|on|to|with)$/i.test(word)) {
    return word.toLowerCase() === 'vs.' ? 'vs' : word.toLowerCase();
  }
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

export function generateSemanticConversationTitle(input: {
  userText: string;
  intent?: string;
  artifactTitle?: string;
}): string {
  if (input.artifactTitle && input.artifactTitle.trim().length >= 3) {
    return input.artifactTitle.trim().slice(0, 48);
  }

  let working = input.userText.replace(/\s+/g, ' ').trim();
  if (!working) return 'New Chat';

  // Run prefix strip twice for nested prompts ("Can you please explain the difference between...")
  working = working.replace(STRIP_PREFIX_RE, '').replace(STRIP_PREFIX_RE, '').trim();
  working = working.replace(STRIP_SUFFIX_RE, '').replace(/[?.!:,;]+$/g, '').trim();

  if (/\b(?:difference\s+between)\b/i.test(input.userText) && /\band\b/i.test(working)) {
    working = working.replace(/\s+\band\b\s+/i, ' vs ');
  }

  if (/\bexport\b.*\b(excel|xlsx|spreadsheet)\b/i.test(input.userText)) {
    return 'Excel Spreadsheet Export';
  }
  if (/\bexport\b.*\b(cmms)\b/i.test(input.userText)) {
    return 'CMMS Maintenance Export';
  }

  const words = working
    .replace(/[^\p{L}\p{N}\s/+.-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 5);

  if (words.length === 0) {
    return input.userText.trim().slice(0, 42) || 'New Chat';
  }

  const title = words.map((w, idx) => formatTitleWord(w, idx)).join(' ');
  return title.length > 48 ? `${title.slice(0, 45).trim()}…` : title;
}
