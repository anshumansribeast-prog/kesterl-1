import type {
  ProjectWebsiteProfile,
  VerifiedFact,
} from '../src/types/assistant.ts';

export interface KnowledgeChunk {
  id: string;
  sourceId: string;
  sourceType: 'verified_fact' | 'project_profile';
  title: string;
  category: string;
  text: string;
  score: number;
  verifiedAt?: string;
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'should', 'could',
  'can', 'may', 'might', 'what', 'which', 'who', 'whom', 'this', 'that', 'these',
  'those', 'it', 'its', 'my', 'your', 'our', 'about', 'me', 'tell', 'explain',
  'please', 'more', 'how', 'why',
]);

export function tokenizeForRetrieval(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s._-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[._-]+|[._-]+$/g, ''))
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

export function chunkText(
  text: string,
  maxChunkChars = 360,
  overlapChars = 60,
): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChunkChars) return [normalized];

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(normalized.length, start + maxChunkChars);
    if (end < normalized.length) {
      const sentenceBreak = Math.max(
        normalized.lastIndexOf('. ', end),
        normalized.lastIndexOf('\n', end),
      );
      if (sentenceBreak > start + Math.floor(maxChunkChars * 0.45)) {
        end = sentenceBreak + 1;
      } else {
        const spaceBreak = normalized.lastIndexOf(' ', end);
        if (spaceBreak > start + Math.floor(maxChunkChars * 0.5)) {
          end = spaceBreak;
        }
      }
    }

    const slice = normalized.slice(start, end).trim();
    if (slice) chunks.push(slice);
    if (end >= normalized.length) break;
    start = Math.max(end - overlapChars, start + 1);
  }

  return chunks;
}

function scoreChunk(
  queryTokens: string[],
  rawQuery: string,
  title: string,
  category: string,
  chunkBody: string,
  tags: string[] = [],
): number {
  if (queryTokens.length === 0) return 0;
  const titleLower = title.toLowerCase();
  const catLower = category.toLowerCase();
  const bodyLower = chunkBody.toLowerCase();
  const tagsLower = tags.map((t) => t.toLowerCase());
  const qLower = rawQuery.toLowerCase();

  let weightedHits = 0;
  for (const token of queryTokens) {
    let tokenScore = 0;
    if (titleLower.includes(token)) tokenScore = Math.max(tokenScore, 1.0);
    if (tagsLower.some((t) => t.includes(token))) tokenScore = Math.max(tokenScore, 0.9);
    if (catLower.includes(token)) tokenScore = Math.max(tokenScore, 0.75);
    if (bodyLower.includes(token)) tokenScore = Math.max(tokenScore, 0.65);
    weightedHits += tokenScore;
  }

  let baseScore = weightedHits / queryTokens.length;
  if (qLower.length >= 4 && bodyLower.includes(qLower)) {
    baseScore = Math.min(1, baseScore + 0.25);
  }
  return Number(Math.min(1, baseScore).toFixed(3));
}

export function retrieveContextChunks(input: {
  query: string;
  verifiedFacts: VerifiedFact[];
  projectProfiles?: ProjectWebsiteProfile[];
  topK?: number;
  minScore?: number;
}): KnowledgeChunk[] {
  const queryTokens = Array.from(new Set(tokenizeForRetrieval(input.query)));
  if (queryTokens.length === 0) return [];

  const minScore = input.minScore ?? 0.24;
  const topK = input.topK ?? 4;
  const candidates: KnowledgeChunk[] = [];

  for (const fact of input.verifiedFacts) {
    const pieces = chunkText(fact.summary);
    pieces.forEach((piece, idx) => {
      const score = scoreChunk(
        queryTokens,
        input.query,
        fact.topic,
        fact.category,
        piece,
      );
      if (score >= minScore) {
        candidates.push({
          id: `${fact.id}-c${idx}`,
          sourceId: fact.id,
          sourceType: 'verified_fact',
          title: fact.topic,
          category: fact.category,
          text: piece,
          score,
          verifiedAt: fact.verifiedAt,
        });
      }
    });
  }

  for (const project of input.projectProfiles ?? []) {
    const combined = [
      project.description,
      project.fedData ? `Fed data: ${project.fedData}` : '',
      project.customGuidance ? `Owner guidance: ${project.customGuidance}` : '',
      project.recommendationChoices.length > 0
        ? `Audit recommendation focus: ${project.recommendationChoices.join(', ')}`
        : '',
      project.lastAudit
        ? `Latest audit (${project.lastAudit.reachable ? `HTTP ${project.lastAudit.httpStatus}, score ${project.lastAudit.score}/100` : project.lastAudit.error}): ${project.lastAudit.recommendations.join(' ')}`
        : '',
    ]
      .filter(Boolean)
      .join(' ');

    const pieces = chunkText(combined);
    pieces.forEach((piece, idx) => {
      const score = scoreChunk(
        queryTokens,
        input.query,
        `${project.name} (${project.domain})`,
        'Project Website',
        piece,
        [project.domain, project.domain.split('.')[0], ...project.recommendationChoices],
      );
      if (score >= minScore) {
        candidates.push({
          id: `${project.id}-c${idx}`,
          sourceId: project.id,
          sourceType: 'project_profile',
          title: project.name,
          category: 'Project Website',
          text: piece,
          score,
        });
      }
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, topK);
}

export function formatContextBlock(chunks: KnowledgeChunk[]): string {
  if (chunks.length === 0) return '';
  return chunks
    .map(
      (chunk, idx) =>
        `[Context ${idx + 1} | ${
          chunk.sourceType === 'project_profile'
            ? 'Project Website'
            : 'Verified Record'
        }: "${chunk.title}" (${chunk.category}) | Match ${(chunk.score * 100).toFixed(0)}%]\n${chunk.text}`,
    )
    .join('\n\n');
}
