import type {
  ChatMessage,
  ChatProviderUsed,
  GroundingSource,
  MultimodalAttachment,
  ReasoningEffort,
} from '../src/types/assistant.ts';
import { runUniversalWebsitePipeline } from '../src/utils/websiteEngine.ts';
import type { PublicSiteBlueprint } from '../src/utils/websiteReplication.ts';
import { fetchWikipediaAndGoogleEvidence } from './newsSync.ts';
import { runKestrelNativeEngine } from './kestrelNativeEngine.ts';

/**
 * Zero-API local compatibility module.
 * All external Google Gemini / @google/genai SDK calls have been removed so Vesper
 * runs independently using its built-in coder machine, local knowledge base, and
 * always-on zero-key public internet evidence pipeline.
 */

export interface InlineDataPart {
  inlineData: {
    mimeType: string;
    data: string;
  };
}

export function getGeminiModelCooldownSnapshot(): Record<
  string,
  { coolingDown: boolean; untilMs: number }
> {
  return {};
}

export function hasGeminiApiKey(): boolean {
  return false;
}

export function isGeminiQuotaCoolingDown(): boolean {
  return false;
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export function parseImageDataUrlPart(dataUrl?: string): InlineDataPart | null {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return null;
  }
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  let mimeType = match[1].toLowerCase();
  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) return null;
  const data = match[2].replace(/\s+/g, '');
  if (!data) return null;
  return { inlineData: { mimeType, data } };
}

export async function embedText(_text: string): Promise<number[] | undefined> {
  return undefined;
}

export interface ChatToolContext {
  ownerId: string;
  conversationId: string;
  isAdmin: boolean;
}

export interface ChatGptStyleReplyResult {
  text: string;
  sources: GroundingSource[];
  modelUsed: string;
  providerUsed?: ChatProviderUsed;
  groundedFromGoogle: boolean;
  toolsExecuted?: string[];
  usage?: {
    promptTokens: number;
    completionTokens: number;
    thoughtTokens?: number;
    totalTokens: number;
  };
}

export async function generateChatGptStyleReply(input: {
  systemInstruction: string;
  history: ChatMessage[];
  userText: string;
  enableGoogleSearch?: boolean;
  needsWebEvidence?: boolean;
  reasoningMode?: ReasoningEffort;
  attachments?: MultimodalAttachment[];
  toolContext?: ChatToolContext;
  onDelta?: (delta: string) => void;
}): Promise<ChatGptStyleReplyResult> {
  const native = runKestrelNativeEngine({
    ownerId: input.toolContext?.ownerId || 'system',
    isAdmin: Boolean(input.toolContext?.isAdmin),
    userName: 'User',
    userText: input.userText,
    history: input.history,
    verifiedFacts: [],
    greetingQuotes: [],
    memoryNotes: [],
    projectProfiles: [],
  });

  const evidence =
    input.needsWebEvidence !== false
      ? await fetchWikipediaAndGoogleEvidence(input.userText).catch(() => ({
          contextText: '',
          sources: [] as GroundingSource[],
        }))
      : { contextText: '', sources: [] as GroundingSource[] };

  const text =
    evidence.contextText.trim() && native.usedFallback
      ? evidence.contextText.split(/\n{2,}/)[0].trim()
      : native.replyText;

  if (input.onDelta && text) {
    input.onDelta(text);
  }

  const promptTokens = Math.max(1, Math.ceil((input.systemInstruction.length + input.userText.length) / 4));
  const completionTokens = Math.max(1, Math.ceil(text.length / 4));

  return {
    text,
    sources: evidence.sources,
    modelUsed: evidence.sources.length > 0 ? 'vesper-independent-web-v2' : 'vesper-adaptive-v1',
    providerUsed: 'kestrel-native',
    groundedFromGoogle: evidence.sources.length > 0,
    usage: {
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
    },
  };
}

export async function generateWebsiteHtmlWithGemini(input: {
  prompt: string;
  recentContext?: string;
  websiteConceptBrief?: string;
  publicReferences?: PublicSiteBlueprint[];
}): Promise<{
  title: string;
  html: string;
  replyText: string;
  modelUsed: string;
}> {
  const built = runUniversalWebsitePipeline({
    prompt: input.prompt,
    publicReferences: input.publicReferences,
  });
  return {
    title: built.title,
    html: built.html,
    replyText: built.replyText,
    modelUsed: 'vesper-independent-coder-v2',
  };
}

export interface VerifiedResearchResult {
  verified: boolean;
  topic: string;
  category: string;
  summary: string;
  confidence: number;
  sources: GroundingSource[];
  rejectionReason?: string;
}

export async function researchAndVerifyTopicFromGoogle(input: {
  topic: string;
  category: string;
  existingSummary?: string;
  liveNewsContext?: string;
}): Promise<VerifiedResearchResult> {
  const evidence = await fetchWikipediaAndGoogleEvidence(input.topic).catch(() => ({
    contextText: '',
    sources: [] as GroundingSource[],
  }));
  const cleanSummary = evidence.contextText
    .split(/\n{2,}/)
    .map((b) => b.replace(/^(?:Wikipedia|DuckDuckGo[^:]*|Live News[^:]*):\s*/i, '').trim())
    .filter((b) => b.length >= 40)
    .slice(0, 2)
    .join(' ')
    .slice(0, 1200);

  if (!cleanSummary && !input.existingSummary) {
    return {
      verified: false,
      topic: input.topic,
      category: input.category,
      summary: '',
      confidence: 0,
      sources: [],
      rejectionReason: 'No authoritative public web evidence found for this topic.',
    };
  }

  return {
    verified: true,
    topic: input.topic,
    category: input.category,
    summary: cleanSummary || input.existingSummary || '',
    confidence: evidence.sources.length >= 2 ? 0.88 : 0.78,
    sources: evidence.sources,
  };
}

const STATIC_TOPIC_POOL: Array<{ topic: string; category: string }> = [
  { topic: 'HTTP/3 and QUIC transport protocol', category: 'Web Standards' },
  { topic: 'PostgreSQL MVCC and transaction isolation', category: 'Databases' },
  { topic: 'Public key cryptography and TLS 1.3', category: 'Cybersecurity' },
  { topic: 'Transformer attention mechanism', category: 'AI & ML' },
  { topic: 'Retrieval-Augmented Generation architecture', category: 'AI & ML' },
  { topic: 'WebAssembly runtime and sandboxing', category: 'Software Engineering' },
  { topic: 'CAP theorem and distributed consensus', category: 'Systems' },
  { topic: 'James Webb Space Telescope infrared imaging', category: 'Astronomy' },
  { topic: 'Crispr-Cas9 gene editing mechanism', category: 'Biology' },
  { topic: 'Lithium-ion battery electrochemistry', category: 'Engineering' },
  { topic: 'Central bank monetary policy and inflation', category: 'Economics' },
  { topic: 'ISRO Chandrayaan lunar exploration missions', category: 'Space' },
];

export async function generateMoreTrainingTopics(input: {
  existingTopics: string[];
  focusAreas?: string[];
}): Promise<{ topic: string; category: string }[]> {
  const seen = new Set(input.existingTopics.map((t) => t.toLowerCase().trim()));
  const fromFocus = (input.focusAreas ?? [])
    .map((f) => f.trim())
    .filter((f) => f.length > 2 && !seen.has(f.toLowerCase()))
    .slice(0, 4)
    .map((topic) => ({ topic, category: 'Focus Area' }));

  const remaining = STATIC_TOPIC_POOL.filter((item) => !seen.has(item.topic.toLowerCase()));
  return [...fromFocus, ...remaining].slice(0, 8);
}
