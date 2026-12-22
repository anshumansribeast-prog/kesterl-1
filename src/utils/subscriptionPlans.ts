import type { SubscriptionPlan, SubscriptionTierId } from '../types/assistant';

export const KESTREL_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Personal Knowledge Center & Chat',
    priceMonthlyUsd: 0,
    maxConcurrentAgents: 2,
    maxDailyTasks: 25,
    features: [
      'Unified Knowledge Library with Markdown reader & editor',
      'Unlimited Assistant Chat with one-click Save to Library',
      'File uploads, web clipping & single-page website builder',
      'Active-recall flashcards & semantic deep search',
      'Auto-detect across 19+ languages & Hinglish',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Research Synthesis & Knowledge Graph',
    priceMonthlyUsd: 1,
    maxConcurrentAgents: 6,
    maxDailyTasks: 250,
    recommended: true,
    features: [
      'Everything in Free with expanded research storage',
      'Cited Synthesis, Knowledge Gaps & Source Comparison',
      'Interactive Knowledge Graph explorer & Memory Notes DB',
      'Auto-generated research briefs with verified sources',
      'Voice input & spoken replies in English, Hindi & 17+ languages',
    ],
  },
  {
    id: 'max',
    name: 'Max',
    tagline: 'Full Research & Media Studio',
    priceMonthlyUsd: 4,
    maxConcurrentAgents: 16,
    maxDailyTasks: 2000,
    features: [
      'Unlimited library documents, briefs & study decks',
      'HD Video Studio with multi-ratio cinematic export',
      'Continuous Knowledge Fact Training & curation tools',
      'Website Audit & Project Workspace management',
      'Priority synthesis & multimodal document analysis',
    ],
  },
];

export function getSubscriptionPlanById(
  planId?: string | null,
): SubscriptionPlan {
  const match = KESTREL_SUBSCRIPTION_PLANS.find((p) => p.id === planId);
  return match ?? KESTREL_SUBSCRIPTION_PLANS[0];
}

export function isValidSubscriptionTier(
  tier: unknown,
): tier is SubscriptionTierId {
  return tier === 'free' || tier === 'pro' || tier === 'max';
}
