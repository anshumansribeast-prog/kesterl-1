/**
 * Vesper Interactive Learning Mode
 *
 * Detects educational & progressive tutoring prompts (including beginner/intermediate/
 * advanced level signals), injects adaptive pedagogical directives for Gemini, tracks
 * topic mastery in SQLite (`learning_progress`), and provides structured step-by-step
 * tutoring scaffolds with worked examples and knowledge check questions.
 */

import crypto from 'node:crypto';
import type { VesperCoreModule } from './contracts.ts';
import { getSqliteDb } from '../sqliteDb.ts';

export type LearningLevel = 'beginner' | 'intermediate' | 'advanced';

export interface LearningProgressRecord {
  id: string;
  ownerId: string;
  topic: string;
  level: LearningLevel;
  conceptsCovered: string[];
  checkQuestionsAnswered: number;
  masteryPct: number;
  lastStudiedAt: string;
}

export interface LearningModePlan {
  isLearningMode: boolean;
  topic: string;
  level: LearningLevel;
  wantsQuizOrPractice: boolean;
  directiveBlock: string;
}

export function detectLearningLevel(text: string): LearningLevel {
  const lower = text.toLowerCase();
  if (
    /\b(beginner|newbie|eli5|like i(?:'m|\s+am)\s+(?:a\s+)?(?:beginner|five|5|kid|new)|from scratch|no prior|basic|simple terms)\b/i.test(
      lower,
    )
  ) {
    return 'beginner';
  }
  if (
    /\b(advanced|deep dive|internals|mathematical proof|asymptotic|production architecture|under the hood|expert)\b/i.test(
      lower,
    )
  ) {
    return 'advanced';
  }
  return 'intermediate';
}

export function extractLearningTopic(text: string): string {
  const stripped = text
    .replace(
      /^(?:can you\s+|please\s+)?(?:teach me(?:\s+about)?|help me learn|explain|tutorial on|lesson on|quiz me on|practice exercises? (?:on|for))\s+/i,
      '',
    )
    .replace(/\s+(?:like i(?:'m|\s+am)\s+a\s+beginner|for beginners?|step by step|at an? (?:intermediate|advanced) level).*$/i, '')
    .replace(/[?.!]+$/, '')
    .trim();
  return (stripped || text).slice(0, 80);
}

export function analyzeLearningRequest(userText: string): LearningModePlan {
  const q = userText.trim();
  const isLearning =
    /\b(teach me|help me learn|learn about|like i(?:'m|\s+am)\s+a\s+beginner|eli5|step[- ]by[- ]step guide|quiz me|test my understanding|practice exercise|interactive lesson|for beginners)\b/i.test(
      q,
    ) && !/\b(build|create|make)\s+(?:a|an|me)\s+(?:website|app|software|cmms)\b/i.test(q);

  if (!isLearning) {
    return {
      isLearningMode: false,
      topic: '',
      level: 'intermediate',
      wantsQuizOrPractice: false,
      directiveBlock: '',
    };
  }

  const level = detectLearningLevel(q);
  const topic = extractLearningTopic(q);
  const wantsQuizOrPractice = /\b(quiz|test me|practice|exercise|check my)\b/i.test(q);

  const directiveBlock = [
    `[VESPER INTERACTIVE LEARNING MODE — LEVEL: ${level.toUpperCase()}]`,
    `- Topic: ${topic}`,
    level === 'beginner'
      ? '- Adaptation: Use crystal-clear intuitive analogies, zero undefined jargon, concrete everyday examples, and short digestible steps.'
      : level === 'advanced'
        ? '- Adaptation: Dive into formal mechanics, edge cases, formal trade-offs, and precision engineering details.'
        : '- Adaptation: Balance clear intuition with practical real-world implementation examples.',
    '- Required Structure: (1) Core Idea in plain terms, (2) Step-by-Step Breakdown, (3) Concrete Worked Example, (4) One quick Knowledge Check question (or practice prompt) at the end inviting the learner to try before moving to the next step.',
  ].join('\n');

  return {
    isLearningMode: true,
    topic,
    level,
    wantsQuizOrPractice,
    directiveBlock,
  };
}

export function recordLearningProgress(input: {
  ownerId: string;
  topic: string;
  level: LearningLevel;
  conceptCovered?: string;
  incrementQuiz?: boolean;
}): LearningProgressRecord {
  const db = getSqliteDb();
  const now = new Date().toISOString();
  const cleanTopic = input.topic.trim().slice(0, 80) || 'General Concept';
  const existing = db
    .prepare(
      'SELECT * FROM learning_progress WHERE owner_id = ? AND lower(topic) = lower(?) LIMIT 1',
    )
    .get(input.ownerId, cleanTopic) as Record<string, unknown> | undefined;

  if (existing) {
    let prevConcepts: string[] = [];
    try {
      prevConcepts = JSON.parse(String(existing.concepts_json || '[]'));
    } catch {
      prevConcepts = [];
    }
    const nextConcepts = input.conceptCovered
      ? Array.from(new Set([...prevConcepts, input.conceptCovered])).slice(0, 20)
      : prevConcepts;
    const prevQuiz = Number(existing.check_questions_answered ?? 0);
    const nextQuiz = prevQuiz + (input.incrementQuiz ? 1 : 0);
    const masteryPct = Math.min(100, Math.max(15, nextConcepts.length * 20 + nextQuiz * 15));

    db.prepare(
      `UPDATE learning_progress
       SET level = ?, concepts_json = ?, check_questions_answered = ?, mastery_pct = ?, last_studied_at = ?
       WHERE id = ?`,
    ).run(input.level, JSON.stringify(nextConcepts), nextQuiz, masteryPct, now, String(existing.id));

    return {
      id: String(existing.id),
      ownerId: input.ownerId,
      topic: String(existing.topic),
      level: input.level,
      conceptsCovered: nextConcepts,
      checkQuestionsAnswered: nextQuiz,
      masteryPct,
      lastStudiedAt: now,
    };
  }

  const id = `learn-${crypto.randomUUID().slice(0, 10)}`;
  const concepts = input.conceptCovered ? [input.conceptCovered] : ['Core Intuition'];
  const quiz = input.incrementQuiz ? 1 : 0;
  const masteryPct = Math.min(100, 25 + quiz * 15);
  db.prepare(
    `INSERT INTO learning_progress (id, owner_id, topic, level, concepts_json, check_questions_answered, mastery_pct, last_studied_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, input.ownerId, cleanTopic, input.level, JSON.stringify(concepts), quiz, masteryPct, now);

  return {
    id,
    ownerId: input.ownerId,
    topic: cleanTopic,
    level: input.level,
    conceptsCovered: concepts,
    checkQuestionsAnswered: quiz,
    masteryPct,
    lastStudiedAt: now,
  };
}

export function listLearningProgress(ownerId: string, limit = 25): LearningProgressRecord[] {
  const rows = getSqliteDb()
    .prepare(
      'SELECT * FROM learning_progress WHERE owner_id = ? ORDER BY last_studied_at DESC LIMIT ?',
    )
    .all(ownerId, limit) as Record<string, unknown>[];

  return rows.map((r) => {
    let concepts: string[] = [];
    try {
      concepts = JSON.parse(String(r.concepts_json || '[]'));
    } catch {
      concepts = [];
    }
    return {
      id: String(r.id),
      ownerId: String(r.owner_id),
      topic: String(r.topic),
      level: String(r.level || 'intermediate') as LearningLevel,
      conceptsCovered: Array.isArray(concepts) ? concepts : [],
      checkQuestionsAnswered: Number(r.check_questions_answered ?? 0),
      masteryPct: Number(r.mastery_pct ?? 25),
      lastStudiedAt: String(r.last_studied_at),
    };
  });
}

export const learningModeModule: VesperCoreModule = {
  id: 'vesper-learning-mode',
  name: 'Vesper Interactive Learning Mode',
  version: '2.0.0',
  category: 'learning',
  capabilities: [
    'beginner_intermediate_advanced_adaptation',
    'worked_examples_and_knowledge_checks',
    'persistent_learning_progress_tracking',
  ],
  getHealth: () => ({
    ok: true,
    status: 'healthy',
    detail: 'Interactive Learning Mode and progress tracking active.',
    checkedAt: new Date().toISOString(),
  }),
};
