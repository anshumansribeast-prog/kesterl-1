import type { Conversation, MemoryCategory, MemoryNote } from '../src/types/assistant.ts';

export interface ExtractedFactCandidate {
  content: string;
  category: MemoryCategory;
  replacesPrefix?: string;
}

function cleanValue(raw: string): string {
  return raw
    .replace(/[।.!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2),
  );
}

export function extractLastingFactsFromMessage(
  userText: string,
): ExtractedFactCandidate[] {
  const text = userText.trim();
  if (!text || text.length < 4) return [];

  // Skip English & Hindi questions ("what is my name?", "मेरा नाम क्या है?")
  if (
    (/^(what|who|where|when|why|how|do you|can you tell me)\b/i.test(text) &&
      text.includes('?')) ||
    /(?:क्या\s+है|कौन\s+है|कहाँ|कब|क्यों|कैसे\s+है|बताओ|याद\s+है\s+क्या)/.test(text)
  ) {
    return [];
  }

  const results: ExtractedFactCandidate[] = [];
  const seen = new Set<string>();

  const pushCandidate = (candidate: ExtractedFactCandidate) => {
    const key = `${candidate.category}:${candidate.content.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      results.push(candidate);
    }
  };

  // 1. User's name (English, Hinglish, Hindi Devanagari)
  const namePatterns = [
    /\bmy name is\s+([A-Za-z][A-Za-z' -]{1,40}?)(?:\s*(?:,|\.|\band\b|\bi\b|$))/i,
    /\bcall me\s+([A-Za-z][A-Za-z' -]{1,40}?)(?:\s*(?:,|\.|\band\b|\bi\b|$))/i,
    /\bi(?:'m| am)\s+([A-Z][a-zA-Z'-]{1,24})(?:\s*(?:,|\.|\band\b|$))/,
    /\bmera naam\s+([A-Za-z][A-Za-z' -]{1,36}?)(?:\s+(?:hai|h)\b|\s*(?:,|\.|aur|$))/i,
    /मेरा नाम\s+([^\s,।.!?]{2,32}?)\s+है/,
    /मुझे\s+([^\s,।.!?]{2,32}?)\s+(?:कहकर\s+)?बुला(?:ओ|इए)/,
  ];
  for (const re of namePatterns) {
    const match = text.match(re);
    if (match && match[1]) {
      const candidateName = cleanValue(match[1]);
      const lower = candidateName.toLowerCase();
      const nonNames = new Set([
        'working',
        'building',
        'trying',
        'good',
        'fine',
        'okay',
        'ok',
        'great',
        'happy',
        'tired',
        'busy',
        'here',
        'back',
        'ready',
        'learning',
        'student',
        'developer',
        'engineer',
        'looking',
        'asking',
        'not',
        'sure',
        'kya',
        'क्या',
      ]);
      if (candidateName && !nonNames.has(lower)) {
        pushCandidate({
          content: `User's name is ${candidateName}`,
          category: 'identity',
          replacesPrefix: "user's name is ",
        });
        break;
      }
    }
  }

  // 2. Role / profession / location (skip analogy phrasing such as "explain X like I'm a beginner")
  const roleMatch = text.match(
    /\bi(?:'m| am) (?:a|an)\s+([a-zA-Z0-9 ,/'-]{3,60}?)(?:\s*(?:\.|,|and i|who|$))/i,
  );
  if (roleMatch && roleMatch[1]) {
    const matchIndex = roleMatch.index ?? 0;
    const prefixBefore = text.slice(Math.max(0, matchIndex - 16), matchIndex).toLowerCase();
    const isAnalogyClause = /\b(like|as if|pretend|assume|suppose)\s*$/i.test(prefixBefore);
    const role = cleanValue(roleMatch[1]);
    if (
      role &&
      !isAnalogyClause &&
      !/^(bit|little|lot|beginner|kid|child|five|5|dummy|novice)\b/i.test(role)
    ) {
      pushCandidate({
        content: `User is a ${role}`,
        category: 'identity',
      });
    }
  }

  const locationMatch = text.match(
    /\bi (?:live|am based|stay) in\s+([A-Za-z0-9 ,'-]{2,60}?)(?:\s*(?:\.|,|and\b|$))/i,
  );
  if (locationMatch && locationMatch[1]) {
    const loc = cleanValue(locationMatch[1]);
    if (loc) {
      pushCandidate({
        content: `User is based in ${loc}`,
        category: 'identity',
        replacesPrefix: 'user is based in ',
      });
    }
  }

  const hiLocMatch = text.match(
    /मैं\s+([^\s,।.!?]{2,40}?)\s+(?:में रहता हूँ|में रहती हूँ|से हूँ)/,
  );
  if (hiLocMatch && hiLocMatch[1]) {
    const loc = cleanValue(hiLocMatch[1]);
    if (loc) {
      pushCandidate({
        content: `User is based in ${loc}`,
        category: 'identity',
        replacesPrefix: 'user is based in ',
      });
    }
  }

  const hinglishLocMatch = text.match(
    /\bmain\s+([A-Za-z][A-Za-z' -]{1,36}?)\s+(?:me|mein)\s+(?:rehta|rehti)\s+(?:hoon|hu|h)\b/i,
  );
  if (hinglishLocMatch?.[1]) {
    const loc = cleanValue(hinglishLocMatch[1]);
    if (loc) {
      pushCandidate({
        content: `User is based in ${loc}`,
        category: 'identity',
        replacesPrefix: 'user is based in ',
      });
    }
  }

  // 3. Projects
  const projectPatterns = [
    /\bi(?:'m| am) (?:working on|building|developing|creating|making)\s+(?:a |an |the )?([^.!?\n]{3,90})/i,
    /\bmy project is\s+(?:called |named )?([^.!?\n]{2,90})/i,
    /\bmain\s+([^,.!?\n]{2,75}?)\s+(?:pe|par)\s+kaam\s+kar\s+(?:raha|rahi)\s+(?:hoon|hu|h)\b/i,
    /\bmera\s+project\s+([^,.!?\n]{2,75}?)\s+(?:hai|h)\b/i,
    /मैं\s+([^,।.!?\n]{2,75}?)\s+(?:पर काम कर रहा हूँ|पर काम कर रही हूँ|बना रहा हूँ|बना रही हूँ)/,
    /मेरा प्रोजेक्ट\s+([^,।.!?\n]{2,75}?)\s+है/,
  ];
  for (const re of projectPatterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const proj = cleanValue(m[1]);
      if (proj && !/^(it|that|this|यह|इस|ek)$/i.test(proj)) {
        pushCandidate({
          content: `User is working on ${proj}`,
          category: 'project',
        });
      }
    }
  }

  // 4. Preferences
  const prefPatterns = [
    /\bi (?:prefer|really like|love|enjoy|usually use)\s+([^.!?\n]{2,90})/i,
    /\bmy favorite ([a-zA-Z ]{2,25}) is\s+([^.!?\n]{2,70})/i,
  ];
  const prefDirect = text.match(prefPatterns[0]);
  if (prefDirect && prefDirect[1]) {
    const pref = cleanValue(prefDirect[1]);
    if (pref && !/^(to know|you to|if you)\b/i.test(pref)) {
      pushCandidate({
        content: `User prefers ${pref}`,
        category: 'preference',
      });
    }
  }
  const hiPrefMatch = text.match(/मुझे\s+([^,।.!?\n]{2,70}?)\s+पसंद है/);
  if (hiPrefMatch && hiPrefMatch[1]) {
    const pref = cleanValue(hiPrefMatch[1]);
    if (pref) {
      pushCandidate({
        content: `User prefers ${pref}`,
        category: 'preference',
      });
    }
  }
  const hinglishPrefMatch = text.match(/\bmujhe\s+([^,.!?\n]{2,70}?)\s+pasand\s+(?:hai|h)\b/i);
  if (hinglishPrefMatch?.[1]) {
    const pref = cleanValue(hinglishPrefMatch[1]);
    if (pref) {
      pushCandidate({
        content: `User prefers ${pref}`,
        category: 'preference',
      });
    }
  }

  const favMatch = text.match(prefPatterns[1]);
  if (favMatch && favMatch[1] && favMatch[2]) {
    const label = cleanValue(favMatch[1]);
    const val = cleanValue(favMatch[2]);
    if (label && val) {
      pushCandidate({
        content: `User's favorite ${label} is ${val}`,
        category: 'preference',
        replacesPrefix: `user's favorite ${label.toLowerCase()} is `,
      });
    }
  }

  // 5. Goals
  const goalPatterns = [
    /\bmy goal is (?:to )?([^.!?\n]{3,90})/i,
    /\bi want to (?:learn|build|launch|master|finish)\s+([^.!?\n]{3,90})/i,
  ];
  for (const re of goalPatterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const goal = cleanValue(m[1]);
      if (goal) {
        pushCandidate({
          content: `User's goal: ${goal}`,
          category: 'goal',
        });
        break;
      }
    }
  }

  // 6. Explicit "remember that ..." / "yaad rakhna ..." / "याद रखो ..."
  const explicitMatch = text.match(
    /(?:\b(?:please )?remember(?: that)?\s+([^.!?\n]{3,140})|\byaad\s+rakh(?:na|o)\s+(?:ki\s+)?([^.!?\n]{3,140})|(?:कृपया\s+)?याद रख(?:ना|ो)\s+(?:कि\s+)?([^।.!?\n]{3,140}))/i,
  );
  const rawExplicit = explicitMatch?.[1] || explicitMatch?.[2] || explicitMatch?.[3];
  if (rawExplicit) {
    const note = cleanValue(rawExplicit);
    if (note && !/^my name is/i.test(note)) {
      pushCandidate({
        content: note.charAt(0).toUpperCase() + note.slice(1),
        category: 'note',
      });
    }
  }

  return results;
}

export function mergeExtractedMemories(
  existingNotes: MemoryNote[],
  ownerId: string,
  candidates: ExtractedFactCandidate[],
  nowIso = new Date().toISOString(),
): { updatedNotes: MemoryNote[]; addedOrUpdated: MemoryNote[] } {
  if (candidates.length === 0) {
    return { updatedNotes: existingNotes, addedOrUpdated: [] };
  }

  const nextNotes = [...existingNotes];
  const addedOrUpdated: MemoryNote[] = [];

  for (const cand of candidates) {
    const lowerContent = cand.content.toLowerCase();
    const duplicate = nextNotes.find(
      (n) =>
        n.ownerId === ownerId &&
        n.content.trim().toLowerCase() === lowerContent,
    );
    if (duplicate) {
      continue;
    }

    if (cand.replacesPrefix) {
      const existingPrefixIdx = nextNotes.findIndex(
        (n) =>
          n.ownerId === ownerId &&
          n.content.trim().toLowerCase().startsWith(cand.replacesPrefix!),
      );
      if (existingPrefixIdx >= 0) {
        const updated: MemoryNote = {
          ...nextNotes[existingPrefixIdx],
          content: cand.content,
          category: cand.category,
          updatedAt: nowIso,
        };
        nextNotes[existingPrefixIdx] = updated;
        addedOrUpdated.push(updated);
        continue;
      }
    }

    const created: MemoryNote = {
      id: `mem-${globalThis.crypto.randomUUID().slice(0, 8)}`,
      ownerId,
      content: cand.content,
      category: cand.category,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    nextNotes.unshift(created);
    addedOrUpdated.push(created);
  }

  return { updatedNotes: nextNotes, addedOrUpdated };
}

export function selectMemoryNotesForTurn(
  notes: MemoryNote[],
  query: string,
  maxNotes = 10,
): MemoryNote[] {
  if (notes.length === 0) return [];
  const qTokens = tokenize(query);

  const scored = notes.map((note) => {
    const nTokens = tokenize(note.content);
    let overlap = 0;
    for (const t of qTokens) {
      if (nTokens.has(t)) overlap += 1;
    }
    const identityBoost = note.category === 'identity' ? 2 : 0;
    const recencyScore = Date.parse(note.updatedAt) || 0;
    return {
      note,
      score: overlap * 3 + identityBoost,
      recencyScore,
    };
  });

  scored.sort((a, b) => b.score - a.score || b.recencyScore - a.recencyScore);
  return scored.slice(0, maxNotes).map((s) => s.note);
}

export function formatMemoryNotesBlock(notes: MemoryNote[]): string {
  if (notes.length === 0) return '';
  return notes.map((n) => `- [${n.category}] ${n.content}`).join('\n');
}

export function extractRememberedUserName(notes: MemoryNote[]): string | null {
  for (const note of notes) {
    const m = note.content.match(/^user's name is\s+(.+)$/i);
    if (m && m[1]) {
      return m[1].trim();
    }
  }
  return null;
}

export interface HistoricalTurnMatch {
  conversationId: string;
  conversationTitle: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  score: number;
}

const HISTORY_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'what', 'when',
  'where', 'which', 'how', 'why', 'who', 'can', 'could', 'would', 'should',
  'will', 'about', 'into', 'your', 'our', 'their', 'they', 'them', 'then',
  'just', 'like', 'also', 'please', 'tell', 'explain', 'does', 'did', 'are',
  'was', 'were', 'been', 'being', 'has', 'had', 'not', 'but', 'yes', 'you',
  'me', 'my', 'kya', 'hai', 'hain', 'kaise', 'kyu', 'kyon', 'batao', 'karo',
]);

function tokenizeForHistory(text: string): Set<string> {
  const tokens = tokenize(text);
  const filtered = new Set<string>();
  for (const t of tokens) {
    if (t.length >= 3 && !HISTORY_STOPWORDS.has(t)) {
      filtered.add(t);
    }
  }
  return filtered;
}

/**
 * Retrieves strictly owner-isolated historical turns relevant to the current query,
 * excluding messages already present in the active sliding context window.
 * Returns [] when no turn meets the relevance threshold so context is never bloated.
 */
export function retrieveRelevantPastConversationTurns(input: {
  ownerId: string;
  conversations: Conversation[];
  activeConversationId: string;
  activeWindowMessageIds: ReadonlySet<string>;
  query: string;
  maxResults?: number;
  minScore?: number;
}): HistoricalTurnMatch[] {
  if (!input.ownerId) return [];
  const qTokens = tokenizeForHistory(input.query);
  if (qTokens.size === 0) return [];

  const maxResults = Math.max(1, Math.min(8, input.maxResults ?? 4));
  const minScore = input.minScore ?? 0.34;
  const nowMs = Date.now();
  const matches: HistoricalTurnMatch[] = [];

  for (const conv of input.conversations) {
    // Hard tenant isolation boundary — never read another user's conversations
    if (conv.ownerId !== input.ownerId) continue;

    for (const msg of conv.messages) {
      if (
        conv.id === input.activeConversationId &&
        input.activeWindowMessageIds.has(msg.id)
      ) {
        continue;
      }
      if (!msg.content || msg.content.trim().length < 12) continue;

      const mTokens = tokenizeForHistory(msg.content);
      if (mTokens.size === 0) continue;

      let overlap = 0;
      for (const qt of qTokens) {
        if (mTokens.has(qt)) overlap += 1;
      }
      if (overlap === 0) continue;

      const queryCoverage = overlap / qTokens.size;
      // Require meaningful multi-term match when query is multi-word
      if (qTokens.size >= 3 && overlap < 2) continue;

      const ageDays = Math.max(
        0,
        (nowMs - (Date.parse(msg.createdAt) || nowMs)) / (24 * 60 * 60 * 1000),
      );
      const recencyBonus = Math.exp(-ageDays / 30) * 0.12;
      const sameConvBonus = conv.id === input.activeConversationId ? 0.08 : 0;
      const score = Number(
        Math.min(1, queryCoverage * 0.85 + recencyBonus + sameConvBonus).toFixed(3),
      );

      if (score >= minScore) {
        matches.push({
          conversationId: conv.id,
          conversationTitle: conv.title || 'Previous Conversation',
          role: msg.role,
          content: msg.content.trim().slice(0, 420),
          createdAt: msg.createdAt,
          score,
        });
      }
    }
  }

  matches.sort(
    (a, b) =>
      b.score - a.score || (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0),
  );
  return matches.slice(0, maxResults);
}

export function formatPastConversationsBlock(matches: HistoricalTurnMatch[]): string {
  if (matches.length === 0) return '';
  const lines = matches.map((m) => {
    const dateLabel = typeof m.createdAt === 'string' && m.createdAt.length >= 10
      ? m.createdAt.slice(0, 10)
      : 'past';
    return `- [${dateLabel} · "${m.conversationTitle}" · ${m.role}] ${m.content.replace(/\s+/g, ' ')}`;
  });
  return `[RELEVANT PAST CONVERSATION RECALL — strictly user-owned history, use only if pertinent]\n${lines.join('\n')}`;
}

