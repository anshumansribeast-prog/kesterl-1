/**
 * Vesper Core — Answer Intelligence Engine
 *
 * Implements three core differentiators without exposing private internal scratchpads:
 *   1. Explainability on Demand (quick | detailed | technical | evidence | step_by_step)
 *   2. Answer Evolution ("Improve this answer") — preserves accurate facts while
 *      improving clarity, structure, completeness, and verification notes.
 *   3. Contextual Conversation Evolution — tracks continuation, deepening sub-topics
 *      (e.g., astronomy -> black holes -> gravitational waves), and topic shifts.
 */

import type { ExplanationLevel, GroundingSource } from '../../src/types/assistant.ts';
import type { VesperCoreModule } from './contracts.ts';

function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  return cleaned
    .split(/(?<=[.!?।])\s+(?=[A-Z0-9\u0900-\u097F`"*#])|\n{2,}/)
    .map((s) => s.replace(/^#+\s*/, '').trim())
    .filter((s) => s.length >= 12);
}

export function transformAnswerExplanation(input: {
  answer: string;
  level: ExplanationLevel;
  prompt?: string;
  sources?: GroundingSource[];
  confidenceTier?: string;
  confidenceLabel?: string;
}): {
  level: ExplanationLevel;
  title: string;
  content: string;
  note: string;
} {
  const raw = input.answer.trim();
  const sentences = splitSentences(raw);
  const sources = input.sources ?? [];
  const tierLabel = input.confidenceTier
    ? `Tier ${input.confidenceTier}${input.confidenceLabel ? ` (${input.confidenceLabel})` : ''}`
    : 'Unrated';

  if (!raw) {
    return {
      level: input.level,
      title: 'No answer available',
      content: 'Provide an answer to reformat at the selected explanation level.',
      note: 'Empty source text.',
    };
  }

  switch (input.level) {
    case 'quick': {
      const lead = sentences.slice(0, 2).join(' ') || raw.slice(0, 260);
      return {
        level: 'quick',
        title: 'Quick Answer',
        content: lead.length > 420 ? `${lead.slice(0, 417).trim()}...` : lead,
        note: 'Condensed to the core takeaway only.',
      };
    }
    case 'step_by_step': {
      const bullets = sentences.slice(0, 6);
      const body =
        bullets.length > 0
          ? bullets.map((s, idx) => `${idx + 1}. ${s}`).join('\n')
          : `1. ${raw}`;
      return {
        level: 'step_by_step',
        title: 'Step-by-Step Breakdown',
        content: `### Step-by-Step Walkthrough\n\n${body}`,
        note: 'Ordered into clear sequential points for easy review.',
      };
    }
    case 'evidence': {
      const srcLines =
        sources.length > 0
          ? sources.map((s, idx) => `- [${idx + 1}] **${s.title || s.uri}**${s.uri ? ` — ${s.uri}` : ''}${s.publishedAt ? ` (${s.publishedAt.slice(0, 10)})` : ''}`).join('\n')
          : '- No external URL citations were attached to this answer. Treat unverified claims cautiously and run a live search if current facts matter.';
      return {
        level: 'evidence',
        title: 'Evidence-Based View',
        content: `### Core Statement\n${sentences.slice(0, 3).join(' ') || raw}\n\n### Confidence & Evidence Basis\n- **Confidence Rating:** ${tierLabel}\n- **Source Count:** ${sources.length} traceable reference(s)\n\n### Attached Provenance\n${srcLines}`,
        note: 'Shows verifiable basis and sources without exposing private internal reasoning.',
      };
    }
    case 'technical': {
      const codeBlocks = raw.match(/```[\s\S]*?```/g) ?? [];
      const technicalTerms = Array.from(
        new Set(
          (raw.match(/\b(?:API|SQL|SQLite|PostgreSQL|HTTP|TLS|JSON|OAuth|JWT|CPU|RAM|UTC|BM25|RAG|HTML5|CSS|TypeScript|JavaScript|Node\.js|React|async|latency|index|schema|transaction|cache|circuit breaker|hash|vector|embedding)\b/gi) ?? []).map(
            (t) => t,
          ),
        ),
      );
      return {
        level: 'technical',
        title: 'Technical Explanation',
        content: [
          '### Technical Summary',
          raw,
          technicalTerms.length > 0
            ? `\n### Key Technical Concepts Referenced\n${technicalTerms.map((t) => `- \`${t}\``).join('\n')}`
            : '\n### Technical Scope\nNo code snippets or specialized protocol tokens detected in this answer; consider adding concrete constraints, interfaces, or performance targets for deeper technical analysis.',
          codeBlocks.length > 0
            ? `\n- Verified ${codeBlocks.length} formatted code block(s) preserved verbatim.`
            : '',
        ]
          .filter(Boolean)
          .join('\n'),
        note: 'Highlights architecture concepts, protocols, and code verbatim.',
      };
    }
    case 'detailed':
    default: {
      return {
        level: 'detailed',
        title: 'Detailed Explanation',
        content: [
          input.prompt ? `**Question:** ${input.prompt.trim()}\n` : '',
          raw,
          '\n---',
          `**Confidence:** ${tierLabel} · **Sources:** ${sources.length} traceable link(s)`,
        ]
          .filter(Boolean)
          .join('\n'),
        note: 'Full preserved explanation with provenance summary.',
      };
    }
  }
}

export function evolveAnswer(input: {
  answer: string;
  prompt?: string;
  sources?: GroundingSource[];
  confidenceTier?: string;
}): {
  improvedContent: string;
  improvementsApplied: string[];
  weakAreasDetected: string[];
} {
  const original = input.answer.trim();
  const sources = input.sources ?? [];
  const improvementsApplied: string[] = [];
  const weakAreasDetected: string[] = [];

  if (!original) {
    return {
      improvedContent: 'No previous answer text was provided to improve.',
      improvementsApplied: [],
      weakAreasDetected: ['Original response was empty'],
    };
  }

  const hasHeadings = /^#{1,3}\s/m.test(original);
  const hasBullets = /^\s*(?:[-*]|\d+\.)\s+/m.test(original);
  const hasUncertaintyOrLimits = /\b(caveat|limit|trade-?off|uncertain|verify|depends on|assumption|note:)\b/i.test(original);
  const hasSourceLine = /https?:\/\/|\bsource:/i.test(original) || sources.length > 0;
  const sentences = splitSentences(original);

  const sections: string[] = [];

  // 1. Add crisp TL;DR lead if original is a long wall of text
  if (!hasHeadings && original.length > 260) {
    weakAreasDetected.push('Missing scannable structure / executive takeaway');
    const summaryLead = sentences.slice(0, 2).join(' ') || original.slice(0, 220);
    sections.push(`### Key Takeaway\n${summaryLead}`);
    improvementsApplied.push('Added an upfront Key Takeaway summary for faster scanning.');
  }

  // 2. Preserve accurate core facts cleanly, converting dense paragraphs to readable bullets when helpful
  if (!hasBullets && sentences.length >= 4) {
    weakAreasDetected.push('Dense prose without bulleted points');
    sections.push(
      `### Refined Explanation\n${sentences.map((s) => `- ${s}`).join('\n')}`,
    );
    improvementsApplied.push('Reorganized long prose into structured bullet points while preserving all core facts.');
  } else {
    sections.push(original);
  }

  // 3. Add practical next-step / checklist if absent
  if (!/\b(next step|checklist|verify|how to apply|actionable|try this)\b/i.test(original)) {
    weakAreasDetected.push('No explicit verification or practical next step');
    const actionTip = input.prompt && /\b(code|build|api|bug|database|error|deploy)\b/i.test(input.prompt)
      ? '- Verify behavior with a targeted test or runtime check before shipping.\n- Confirm error handling, inputs, and edge cases.'
      : '- Double-check time-sensitive figures or external claims against primary dated sources.\n- Promote this response into an Answer Workspace if you want to track tasks and decisions.';
    sections.push(`### Practical Verification & Next Steps\n${actionTip}`);
    improvementsApplied.push('Added actionable verification guidance.');
  }

  // 4. Add transparent provenance / caveat note if missing
  if (!hasUncertaintyOrLimits || !hasSourceLine) {
    if (!hasSourceLine) weakAreasDetected.push('Missing source provenance disclosure');
    if (!hasUncertaintyOrLimits) weakAreasDetected.push('Missing assumption or boundary note');
    const provLine =
      sources.length > 0
        ? `**Provenance:** Based on ${sources.length} source reference(s) (${sources.slice(0, 3).map((s) => s.title || s.uri).join(', ')}).`
        : '**Provenance:** Generated without external URL citations; verify time-sensitive facts via live search.';
    const tierNote = input.confidenceTier ? ` Confidence: Tier ${input.confidenceTier}.` : '';
    sections.push(`${provLine}${tierNote}`);
    improvementsApplied.push('Disclosed evidence provenance and boundary conditions explicitly.');
  }

  return {
    improvedContent: sections.join('\n\n'),
    improvementsApplied,
    weakAreasDetected,
  };
}

export interface ConversationEvolutionReport {
  transition: 'initial' | 'continuation' | 'deepening' | 'topic_shift';
  previousTopic?: string;
  currentTopic: string;
  topicChain: string[];
  sharedConcepts: string[];
  explanation: string;
}

const EVOLUTION_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'what', 'when', 'where', 'which',
  'about', 'into', 'your', 'have', 'does', 'will', 'would', 'could', 'should', 'can',
  'tell', 'explain', 'show', 'give', 'make', 'create', 'build', 'please', 'more', 'also',
  'then', 'than', 'just', 'like', 'some', 'very', 'how', 'why', 'who', 'are', 'was',
]);

const TOPIC_CLUSTER_MAP: Array<{ cluster: string; regex: RegExp }> = [
  { cluster: 'astronomy_physics', regex: /\b(astronomy|space|planets?|stars?|galax(?:y|ies)|black holes?|event horizons?|gravitational waves?|ligo|relativity|orbits?|cosmos|telescopes?|nasa|isro)\b/i },
  { cluster: 'ai_ml', regex: /\b(ai|llms?|models?|transformers?|embeddings?|rag|training|datasets?|lora|neural|prompts?|vesper)\b/i },
  { cluster: 'software_dev', regex: /\b(code|typescript|javascript|python|react|node|express|apis?|sql|sqlite|postgres|databases?|bugs?|errors?|deploy|websites?|html|css|docker)\b/i },
  { cluster: 'finance_macro', regex: /\b(usd|inr|eur|fx|currenc(?:y|ies)|exchange rates?|bitcoin|crypto|ethereum|stocks?|inflation|gdp|markets?|prices?)\b/i },
  { cluster: 'weather_geo', regex: /\b(weather|temperatures?|rain|snow|forecasts?|wind|humidity|tokyo|delhi|mumbai|london)\b/i },
];

function extractKeyConcepts(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !EVOLUTION_STOP_WORDS.has(w));
  return Array.from(new Set(words)).slice(0, 12);
}

function detectCluster(text: string): string | null {
  for (const entry of TOPIC_CLUSTER_MAP) {
    if (entry.regex.test(text)) return entry.cluster;
  }
  return null;
}

function summarizeTopicLabel(text: string): string {
  const concepts = extractKeyConcepts(text).slice(0, 3);
  if (concepts.length === 0) return text.trim().slice(0, 36) || 'General';
  return concepts.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

export function analyzeConversationEvolution(
  previousUserMessages: string[],
  currentMessage: string,
): ConversationEvolutionReport {
  const currentTopic = summarizeTopicLabel(currentMessage);
  const currentConcepts = new Set(extractKeyConcepts(currentMessage));
  const currentCluster = detectCluster(currentMessage);

  const history = previousUserMessages.map((m) => m.trim()).filter(Boolean);
  if (history.length === 0) {
    return {
      transition: 'initial',
      currentTopic,
      topicChain: [currentTopic],
      sharedConcepts: [],
      explanation: 'Started a new conversation topic thread.',
    };
  }

  const prevMsg = history[history.length - 1];
  const prevTopic = summarizeTopicLabel(prevMsg);
  const prevConcepts = new Set(extractKeyConcepts(prevMsg));
  const prevCluster = detectCluster(prevMsg);

  const sharedConcepts = Array.from(currentConcepts).filter((c) => prevConcepts.has(c));
  const recentChain = Array.from(
    new Set([...history.slice(-4).map(summarizeTopicLabel), currentTopic]),
  );

  // Follow-up pronouns or continuation cues always inherit previous context
  const hasPronounFollowUp = /\b(it|its|they|them|their|this|that|these|those|above|previous|more detail|elaborate|example|why|and how)\b/i.test(
    currentMessage,
  );

  if (sharedConcepts.length >= 2 || (hasPronounFollowUp && !currentCluster)) {
    return {
      transition: 'continuation',
      previousTopic: prevTopic,
      currentTopic,
      topicChain: recentChain,
      sharedConcepts,
      explanation: `Continuing "${prevTopic}" (${sharedConcepts.length > 0 ? `shared: ${sharedConcepts.join(', ')}` : 'contextual follow-up'}).`,
    };
  }

  if ((currentCluster && prevCluster && currentCluster === prevCluster) || sharedConcepts.length === 1) {
    return {
      transition: 'deepening',
      previousTopic: prevTopic,
      currentTopic,
      topicChain: recentChain,
      sharedConcepts,
      explanation: `Deepening related branch from "${prevTopic}" into "${currentTopic}" within the same domain (${currentCluster ?? sharedConcepts[0]}).`,
    };
  }

  return {
    transition: 'topic_shift',
    previousTopic: prevTopic,
    currentTopic,
    topicChain: recentChain,
    sharedConcepts: [],
    explanation: `Detected topic shift from "${prevTopic}" to "${currentTopic}". Previous context stays preserved in history without bleeding into the new subject.`,
  };
}

export const answerIntelligenceModule: VesperCoreModule = {
  id: 'vesper-answer-intelligence',
  name: 'Vesper Answer Evolution & Explainability Engine',
  version: '1.0.0',
  category: 'reasoning',
  capabilities: [
    'explainability_on_demand_5_levels',
    'answer_evolution_refinement',
    'contextual_topic_evolution',
  ],
  getHealth: () => ({
    ok: true,
    status: 'healthy',
    detail: '5-level explainability, Answer Evolution, and topic-evolution tracker active.',
    checkedAt: new Date().toISOString(),
  }),
};
