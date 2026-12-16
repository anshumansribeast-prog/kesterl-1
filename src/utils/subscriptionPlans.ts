import type { SubscriptionPlan, SubscriptionTierId } from '../types/assistant';

export const KESTREL_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Unlimited Chat & Starter Intelligence',
    priceMonthlyUsd: 0,
    maxConcurrentAgents: 2,
    maxDailyTasks: 25,
    features: [
      'Unlimited Free Chat with zero time limit',
      'Kestrel Autonomous Database & Code Studio',
      'Single-page HTML5 Website Builder',
      'Up to 2 concurrent specialist agents per task',
      'Auto-detect across 19+ languages & Hinglish',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Multi-Agent Builder & Knowledge Graph',
    priceMonthlyUsd: 1,
    maxConcurrentAgents: 6,
    maxDailyTasks: 250,
    recommended: true,
    features: [
      'Everything in Free with priority execution',
      'Up to 6 concurrent agents with parallel DAG pipelines',
      'Live Knowledge Graph explorer & categorized Memory DB',
      'Multimodal document & screenshot debugging workspace',
      'Voice input & spoken replies in English, Hindi & 17+ languages',
    ],
  },
  {
    id: 'max',
    name: 'Max',
    tagline: 'Full 28-Agent Autonomous Studio',
    priceMonthlyUsd: 4,
    maxConcurrentAgents: 16,
    maxDailyTasks: 2000,
    features: [
      'Full 28-specialist agent ecosystem & custom agent registration',
      'Up to 16 parallel agents per multi-stage workflow',
      'Multi-provider Model Intelligence Router & latency telemetry',
      'Human-in-the-loop Tool Approval Governance & audit trail',
      'Continuous Self-Evaluation, benchmarks & prompt improvement reviews',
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
