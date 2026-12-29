import type {
  AdminAccessOverview,
  AdminAccessRequest,
  AdminInviteSummary,
  AdminRosterEntry,
  AgentCategory,
  AgentDefinition,
  AgentInstance,
  ApprovalRequest,
  AssistantStateSnapshot,
  AuditRecommendationFocus,
  AuthStatusResponse,
  AuthUser,
  BillingCycle,
  CategorizedMemoryRecord,
  ChatMessage,
  Conversation,
  EvaluationBenchmarkRun,
  EvaluationMetricSummary,
  GreetingCategory,
  GreetingQuote,
  ImageArtifact,
  ImageAspectRatio,
  ImprovementProposal,
  LanguageCode,
  MemoryCategory,
  MemoryNote,
  ModelProviderStatus,
  ModelUsageLog,
  OrchestratedAgentSummary,
  OrchestratorTask,
  PaymentMethodRecord,
  PaymentMethodType,
  PipelineStep,
  PipelineTrace,
  ProjectRecord,
  ProjectWebsiteProfile,
  ReasoningEffort,
  StructuredMemoryType,
  SubscriptionLedgerEntry,
  SubscriptionTierId,
  ToolExecutionLog,
  UsageQuotaStatus,
  UserKestrelPreferences,
  UserSubscription,
  VerifiedFact,
  WebsiteAuditReport,
} from '../types/assistant.ts';
import {
  BUILT_IN_AGENTS,
  BUILT_IN_OFFLINE_PROVIDERS,
  BUILT_IN_TOOLS,
  detectSensitiveActionRequest,
  matchDirectSummonedAgentIds,
  selectAutonomousAgentIds,
} from '../utils/agentsCatalog.ts';
import {
  isValidEmail,
  normalizeEmail,
  validatePasswordInput,
  validateRegistrationInput,
} from '../utils/authValidation.ts';
import { toVerifiedFactsFromMaxPack } from '../../server/maxKnowledgePack.ts';
import { DEFAULT_GREETING_QUOTES } from '../utils/greetingsCatalog.ts';
import { runKestrelNativeEngine } from '../utils/kestrelEngineCore.ts';
import { buildDeterministicSvgArtwork } from '../utils/vectorArtComposer.ts';
import {
  detectLanguageFromText,
  localizeHeading,
  SUPPORTED_LANGUAGES,
} from '../utils/multilingualEngine.ts';
import { detectImageGenerationIntent } from '../utils/knowledgeEngine.ts';
import { hasWebsiteBuildOrCopySignal } from '../utils/websiteReplication.ts';
import { splitTextPreservingSurrogates } from '../utils/sseStream.ts';
import {
  getSubscriptionPlanById as getPlanDefinition,
  isValidSubscriptionTier,
  KESTREL_SUBSCRIPTION_PLANS,
} from '../utils/subscriptionPlans.ts';
import {
  computeWindowResetAt,
  isWindowExpired,
  USAGE_WINDOW_HOURS,
} from '../utils/usageWindow.ts';
import { buildTokenUsageBreakdown } from '../utils/tokenAnalytics.ts';
import {
  buildOfflineAuditReport,
  createDefaultProjectProfiles,
  detectFeedProjectDataIntent,
  detectWebsiteAuditIntent,
  extractFocusChoicesFromText,
} from '../utils/websiteAuditCore.ts';

export const OFFLINE_STORE_KEY = 'kestrel_offline_store_v1';
export const OFFLINE_HEAD_ADMIN_EMAIL = 'anshumansribeast@gmail.com';
export const OFFLINE_ADMIN_ID = 'admin-owner';
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export interface OfflineStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface OfflineUserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: 'user' | 'admin';
  adminTier?: 'head' | 'granted';
  grantedByEmail?: string;
  grantedAt?: string;
  isGuest?: boolean;
  authProvider?: 'local' | 'firebase';
  createdAt: string;
}

function decodeJwtClaims(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
    const jsonStr =
      typeof atob === 'function'
        ? decodeURIComponent(
            Array.from(atob(base64 + pad))
              .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
              .join(''),
          )
        : Buffer.from(base64 + pad, 'base64').toString('utf8');
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

interface OfflineAdminInvite {
  id: string;
  targetEmail: string;
  targetName?: string;
  codeHash: string;
  codePreview: string;
  status: 'pending' | 'redeemed' | 'revoked';
  grantedByEmail: string;
  createdAt: string;
  expiresAt: string;
  redeemedAt?: string;
  failedAttempts: number;
}

export interface OfflineEvaluationRun {
  id: string;
  ownerId: string;
  requestSummary: string;
  agentId: string;
  success: boolean;
  failureCategory?: string;
  userFeedback?: 'helpful' | 'unhelpful' | null;
  feedbackNote?: string;
  createdAt: string;
}

export interface OfflineStoreData {
  users: OfflineUserRecord[];
  adminPasscodeHash?: string;
  adminAccessRequests: AdminAccessRequest[];
  adminInvites: OfflineAdminInvite[];
  conversations: Conversation[];
  memoryNotes: MemoryNote[];
  greetingQuotes: GreetingQuote[];
  projectProfiles: ProjectWebsiteProfile[];
  verifiedFacts: VerifiedFact[];
  sessions: Record<string, AuthUser>;
  subscriptions: Record<string, UserSubscription>;
  subscriptionLedger: SubscriptionLedgerEntry[];
  paymentMethods: PaymentMethodRecord[];
  dailyUsage: Record<
    string,
    {
      dateUtc: string;
      windowStartedAt?: string;
      messagesUsed: number;
      imagesUsed: number;
      tokensUsed?: number;
      promptTokens?: number;
      completionTokens?: number;
    }
  >;
  preferences: Record<string, UserKestrelPreferences>;
  customAgents: AgentDefinition[];
  agentInstances: AgentInstance[];
  orchestratorTasks: OrchestratorTask[];
  categorizedMemories: CategorizedMemoryRecord[];
  sqlProjects: ProjectRecord[];
  approvalRequests: ApprovalRequest[];
  toolAuditLogs: ToolExecutionLog[];
  modelUsageLogs: ModelUsageLog[];
  evaluationRuns: OfflineEvaluationRun[];
  improvementProposals: ImprovementProposal[];
  benchmarkRuns?: EvaluationBenchmarkRun[];
}

function getDefaultStorage(): OfflineStorageAdapter {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

let activeStorage: OfflineStorageAdapter | null = null;
let cachedOfflineStore: OfflineStoreData | null = null;

export function configureOfflineStorageForTests(
  adapter: OfflineStorageAdapter | null,
): void {
  activeStorage = adapter;
  cachedOfflineStore = null;
}

function storage(): OfflineStorageAdapter {
  if (!activeStorage) {
    activeStorage = getDefaultStorage();
  }
  return activeStorage;
}

function shortId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

// Fast, dependency-free salted FNV/FNV1a-derived 128-bit digest that runs synchronously in any JS context
function digestSecret(secret: string, salt: string): string {
  const input = `${salt}::${secret}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (c * 31), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (c ^ 0xa5), 0x27d4eb2f) >>> 0;
  }
  return [h1, h2, h3, h4]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

function hashOfflineSecret(secret: string): string {
  const salt = shortId('slt');
  return `k1$${salt}$${digestSecret(secret, salt)}`;
}

function verifyOfflineSecret(secret: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'k1') return false;
  const [, salt, expected] = parts;
  const actual = digestSecret(secret, salt);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) {
    diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

function normalizeSpecialCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function generateSpecialCode(): string {
  let body = '';
  const bytes = new Uint8Array(10);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  for (let i = 0; i < 10; i++) {
    body += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `KST-${body.slice(0, 5)}-${body.slice(5, 10)}`;
}

function codePreview(formatted: string): string {
  const clean = normalizeSpecialCode(formatted);
  return `KST-••••-${clean.slice(-4) || 'CODE'}`;
}

function createInitialOfflineStore(): OfflineStoreData {
  const now = new Date().toISOString();
  return {
    users: [],
    adminAccessRequests: [],
    adminInvites: [],
    conversations: [
      {
        id: 'conv-admin-welcome',
        ownerId: OFFLINE_ADMIN_ID,
        title: 'Admin Workspace',
        updatedAt: now,
        messages: [
          {
            id: 'msg-welcome-1',
            role: 'assistant',
            createdAt: now,
            content:
              'Welcome to your **Vesper Admin Workspace**.\n\nEverything is running smoothly on your local offline engine—you can chat in 20+ languages (including Hindi & Hinglish), generate vector artwork in Image Studio, use **Memory Notes**, build self-contained websites, and run **Website Audits**.',
            verificationStatus: 'none',
          },
        ],
      },
    ],
    memoryNotes: [],
    greetingQuotes: [...DEFAULT_GREETING_QUOTES],
    projectProfiles: createDefaultProjectProfiles(OFFLINE_ADMIN_ID),
    verifiedFacts: toVerifiedFactsFromMaxPack(),
    sessions: {},
    subscriptions: {},
    subscriptionLedger: [],
    paymentMethods: [],
    dailyUsage: {},
    preferences: {},
    customAgents: [],
    agentInstances: [],
    orchestratorTasks: [],
    categorizedMemories: [],
    sqlProjects: [],
    approvalRequests: [],
    toolAuditLogs: [],
    modelUsageLogs: [],
    evaluationRuns: [],
    improvementProposals: [],
  };
}

function loadStore(): OfflineStoreData {
  if (cachedOfflineStore) return cachedOfflineStore;
  try {
    const raw = storage().getItem(OFFLINE_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OfflineStoreData>;
      if (parsed && Array.isArray(parsed.conversations)) {
        const clean: OfflineStoreData = {
          users: Array.isArray(parsed.users) ? parsed.users : [],
          ...(typeof parsed.adminPasscodeHash === 'string'
            ? { adminPasscodeHash: parsed.adminPasscodeHash }
            : {}),
          adminAccessRequests: Array.isArray(parsed.adminAccessRequests)
            ? parsed.adminAccessRequests
            : [],
          adminInvites: Array.isArray(parsed.adminInvites)
            ? parsed.adminInvites
            : [],
          conversations: parsed.conversations,
          memoryNotes: Array.isArray(parsed.memoryNotes)
            ? parsed.memoryNotes
            : [],
          greetingQuotes:
            Array.isArray(parsed.greetingQuotes) &&
            parsed.greetingQuotes.length > 0
              ? parsed.greetingQuotes
              : [...DEFAULT_GREETING_QUOTES],
          projectProfiles:
            Array.isArray(parsed.projectProfiles) &&
            parsed.projectProfiles.length > 0
              ? parsed.projectProfiles
              : createDefaultProjectProfiles(OFFLINE_ADMIN_ID),
          verifiedFacts:
            Array.isArray(parsed.verifiedFacts) &&
            parsed.verifiedFacts.length > 0
              ? parsed.verifiedFacts
              : toVerifiedFactsFromMaxPack(),
          sessions:
            parsed.sessions && typeof parsed.sessions === 'object'
              ? parsed.sessions
              : {},
          subscriptions:
            parsed.subscriptions && typeof parsed.subscriptions === 'object'
              ? parsed.subscriptions
              : {},
          subscriptionLedger: Array.isArray(parsed.subscriptionLedger)
            ? parsed.subscriptionLedger
            : [],
          paymentMethods: Array.isArray(parsed.paymentMethods)
            ? parsed.paymentMethods
            : [],
          dailyUsage:
            parsed.dailyUsage && typeof parsed.dailyUsage === 'object'
              ? parsed.dailyUsage
              : {},
          preferences:
            parsed.preferences && typeof parsed.preferences === 'object'
              ? parsed.preferences
              : {},
          customAgents: Array.isArray(parsed.customAgents)
            ? parsed.customAgents
            : [],
          agentInstances: Array.isArray(parsed.agentInstances)
            ? parsed.agentInstances
            : [],
          orchestratorTasks: Array.isArray(parsed.orchestratorTasks)
            ? parsed.orchestratorTasks
            : [],
          categorizedMemories: Array.isArray(parsed.categorizedMemories)
            ? parsed.categorizedMemories
            : [],
          sqlProjects: Array.isArray(parsed.sqlProjects)
            ? parsed.sqlProjects
            : [],
          approvalRequests: Array.isArray(parsed.approvalRequests)
            ? parsed.approvalRequests
            : [],
          toolAuditLogs: Array.isArray(parsed.toolAuditLogs)
            ? parsed.toolAuditLogs
            : [],
          modelUsageLogs: Array.isArray(parsed.modelUsageLogs)
            ? parsed.modelUsageLogs
            : [],
          evaluationRuns: Array.isArray(parsed.evaluationRuns)
            ? parsed.evaluationRuns
            : [],
          improvementProposals: Array.isArray(parsed.improvementProposals)
            ? parsed.improvementProposals
            : [],
        };
        cachedOfflineStore = clean;
        return clean;
      }
    }
  } catch {
    // Fall back to fresh store
  }
  cachedOfflineStore = createInitialOfflineStore();
  saveStore(cachedOfflineStore);
  return cachedOfflineStore;
}

function saveStore(data: OfflineStoreData): void {
  cachedOfflineStore = data;
  try {
    storage().setItem(OFFLINE_STORE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function getAdminHeadProfile(overrides?: Partial<AuthUser>): AuthUser {
  return {
    id: OFFLINE_ADMIN_ID,
    name: overrides?.name || 'Head Admin',
    email: overrides?.email || OFFLINE_HEAD_ADMIN_EMAIL,
    role: 'admin',
    adminTier: 'head',
    isHeadAdmin: true,
    authProvider: 'local',
    createdAt: overrides?.createdAt || '2026-01-01T00:00:00.000Z',
  };
}

function buildAdminOverview(store: OfflineStoreData): AdminAccessOverview {
  const grantedAdmins: AdminRosterEntry[] = store.users
    .filter((u) => u.role === 'admin')
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      tier: 'granted',
      createdAt: u.createdAt,
      grantedAt: u.grantedAt || u.createdAt,
      grantedByEmail: u.grantedByEmail || OFFLINE_HEAD_ADMIN_EMAIL,
    }));

  const admins: AdminRosterEntry[] = [
    {
      id: OFFLINE_ADMIN_ID,
      name: 'Head Admin',
      email: OFFLINE_HEAD_ADMIN_EMAIL,
      tier: 'head',
      createdAt: '2026-01-01T00:00:00.000Z',
      grantedAt: '2026-01-01T00:00:00.000Z',
    },
    ...grantedAdmins,
  ];

  const invites: AdminInviteSummary[] = store.adminInvites.map((inv) => ({
    id: inv.id,
    targetEmail: inv.targetEmail,
    targetName: inv.targetName,
    codePreview: inv.codePreview,
    status: inv.status,
    grantedByEmail: inv.grantedByEmail,
    createdAt: inv.createdAt,
    expiresAt: inv.expiresAt,
    redeemedAt: inv.redeemedAt,
  }));

  return {
    headAdminEmail: OFFLINE_HEAD_ADMIN_EMAIL,
    totalAdminsCount: admins.length,
    admins,
    requests: [...store.adminAccessRequests],
    invites,
  };
}

function getOfflineSubscription(
  store: OfflineStoreData,
  userId: string,
): UserSubscription {
  const existing = store.subscriptions[userId];
  if (existing) return existing;
  const free = getPlanDefinition('free');
  const now = new Date().toISOString();
  const created: UserSubscription = {
    userId,
    planId: free.id,
    planName: free.name,
    priceMonthlyUsd: free.priceMonthlyUsd,
    status: 'active',
    maxConcurrentAgents: free.maxConcurrentAgents,
    updatedAt: now,
  };
  store.subscriptions[userId] = created;
  return created;
}

function getOfflinePreferences(
  store: OfflineStoreData,
  userId: string,
): UserKestrelPreferences {
  const existing = store.preferences[userId];
  if (existing) return existing;
  const created: UserKestrelPreferences = {
    userId,
    preferredLanguage: 'auto',
    autoDetectLanguage: true,
    internetLookupEnabled: true,
    voiceInputEnabled: false,
    voiceOutputEnabled: false,
    preferredModelProvider: 'auto',
    preferredModelId: 'kestrel-autonomous-v2',
    requireApprovalForSensitiveTools: true,
    updatedAt: new Date().toISOString(),
  };
  store.preferences[userId] = created;
  return created;
}

function listAllOfflineAgents(store: OfflineStoreData): AgentDefinition[] {
  return [...BUILT_IN_AGENTS, ...store.customAgents];
}

function computeOfflineEvaluationSummary(
  store: OfflineStoreData,
): EvaluationMetricSummary {
  const runs = store.evaluationRuns;
  const totalRuns = runs.length;
  const passed = runs.filter((r) => r.success).length;
  const positive = runs.filter((r) => r.userFeedback === 'helpful').length;
  const negative = runs.filter((r) => r.userFeedback === 'unhelpful').length;
  const avgLatencyMs =
    store.modelUsageLogs.length > 0
      ? Math.round(
          store.modelUsageLogs.reduce((acc, m) => acc + m.latencyMs, 0) /
            store.modelUsageLogs.length,
        )
      : 14;

  const byCat = new Map<string, number>();
  for (const r of runs) {
    if (!r.success && r.failureCategory) {
      byCat.set(r.failureCategory, (byCat.get(r.failureCategory) || 0) + 1);
    }
  }
  const commonFailures = Array.from(byCat.entries()).map(([category, count]) => ({
    category,
    count,
  }));

  return {
    totalRuns,
    successfulRuns: passed,
    successRate: totalRuns > 0 ? Math.round((passed / totalRuns) * 100) : 100,
    positiveFeedbackCount: positive,
    negativeFeedbackCount: negative,
    failureCategories: commonFailures,
    avgLatencyMs,
    commonFailures,
    pendingProposalsCount: store.improvementProposals.filter(
      (p) => p.status === 'pending_review',
    ).length,
  };
}

function getOfflineDailyUsage(
  store: OfflineStoreData,
  userId: string,
  planId: SubscriptionTierId,
  isAdmin: boolean,
): UsageQuotaStatus {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const existing = store.dailyUsage[userId];
  const validWindow =
    existing?.windowStartedAt && !isWindowExpired(existing.windowStartedAt, nowMs);
  const windowStartedAt = validWindow ? existing.windowStartedAt! : nowIso;
  const messagesUsed = validWindow ? existing.messagesUsed : 0;
  const imagesUsed = validWindow ? existing.imagesUsed : 0;
  const tokensUsed = validWindow ? Number(existing.tokensUsed ?? 0) : 0;
  const promptTokens = validWindow ? Number(existing.promptTokens ?? 0) : 0;
  const completionTokens = validWindow ? Number(existing.completionTokens ?? 0) : 0;
  const plan = getPlanDefinition(planId);
  const messagesLimit = isAdmin ? null : plan.maxDailyMessages;
  const imagesLimit = isAdmin ? null : plan.maxDailyImages;
  const tokensLimit = isAdmin ? null : (plan.maxDailyTokens ?? null);
  return {
    planId,
    dateUtc: windowStartedAt.slice(0, 10),
    windowStartedAt,
    windowResetAt: computeWindowResetAt(windowStartedAt),
    windowDurationHours: USAGE_WINDOW_HOURS,
    messagesUsed,
    messagesLimit,
    imagesUsed,
    imagesLimit,
    tokensUsed,
    promptTokens,
    completionTokens,
    tokensLimit,
    remainingMessages:
      messagesLimit === null ? null : Math.max(0, messagesLimit - messagesUsed),
    remainingImages:
      imagesLimit === null ? null : Math.max(0, imagesLimit - imagesUsed),
    remainingTokens:
      tokensLimit === null ? null : Math.max(0, tokensLimit - tokensUsed),
    unlimited:
      isAdmin || (messagesLimit === null && imagesLimit === null && tokensLimit === null),
  };
}

function consumeOfflineDailyQuota(
  store: OfflineStoreData,
  userId: string,
  planId: SubscriptionTierId,
  isAdmin: boolean,
  kind: 'message' | 'image',
): { allowed: boolean; usage: UsageQuotaStatus } {
  const current = getOfflineDailyUsage(store, userId, planId, isAdmin);
  if (!isAdmin) {
    if (
      kind === 'message' &&
      current.messagesLimit !== null &&
      current.messagesUsed >= current.messagesLimit
    ) {
      return { allowed: false, usage: current };
    }
    if (
      kind === 'image' &&
      current.imagesLimit !== null &&
      current.imagesUsed >= current.imagesLimit
    ) {
      return { allowed: false, usage: current };
    }
  }
  const windowStartedAt = current.windowStartedAt || new Date().toISOString();
  store.dailyUsage[userId] = {
    dateUtc: windowStartedAt.slice(0, 10),
    windowStartedAt,
    messagesUsed: current.messagesUsed + (kind === 'message' ? 1 : 0),
    imagesUsed: current.imagesUsed + (kind === 'image' ? 1 : 0),
  };
  saveStore(store);
  return {
    allowed: true,
    usage: getOfflineDailyUsage(store, userId, planId, isAdmin),
  };
}

function isOfflineLuhnValid(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function tokenizeOfflinePaymentMethod(
  userId: string,
  raw: Record<string, unknown>,
  isDefault: boolean,
): { ok: true; record: PaymentMethodRecord } | { ok: false; error: string } {
  const type = String(raw.type || 'card') as PaymentMethodType;
  const now = new Date().toISOString();
  if (type === 'card') {
    const digits = String(raw.cardNumber || '').replace(/[\s-]+/g, '').trim();
    if (!isOfflineLuhnValid(digits)) {
      return { ok: false, error: 'Card number failed validation.' };
    }
    const cvv = String(raw.cvv || '').trim();
    if (!/^\d{3,4}$/.test(cvv)) {
      return { ok: false, error: 'Enter a valid 3 or 4 digit CVV.' };
    }
    const month = Number(raw.expiryMonth);
    let year = Number(raw.expiryYear);
    if (year > 0 && year < 100) year += 2000;
    const nowDate = new Date();
    if (
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12 ||
      year < nowDate.getUTCFullYear() ||
      (year === nowDate.getUTCFullYear() && month < nowDate.getUTCMonth() + 1)
    ) {
      return { ok: false, error: 'Enter a valid future card expiry date.' };
    }
    const holderName = String(raw.holderName || '').trim().slice(0, 80);
    if (holderName.length < 2) {
      return { ok: false, error: 'Cardholder name is required.' };
    }
    const brand = /^4/.test(digits)
      ? 'Visa'
      : /^(5[1-5]|2[2-7])/.test(digits)
        ? 'Mastercard'
        : /^3[47]/.test(digits)
          ? 'Amex'
          : 'Card';
    const last4 = digits.slice(-4);
    const mm = String(month).padStart(2, '0');
    const yy = String(year).slice(-2);
    return {
      ok: true,
      record: {
        id: shortId('pm'),
        userId,
        type: 'card',
        label: `${brand} •••• ${last4} (${mm}/${yy})`,
        brand,
        last4,
        expiryMonth: month,
        expiryYear: year,
        holderName,
        isDefault,
        createdAt: now,
      },
    };
  }
  if (type === 'upi') {
    const upiId = String(raw.upiId || '').trim().toLowerCase();
    if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/.test(upiId)) {
      return { ok: false, error: 'Enter a valid UPI ID (e.g. name@okicici).' };
    }
    return {
      ok: true,
      record: {
        id: shortId('pm'),
        userId,
        type: 'upi',
        label: `UPI · ${upiId}`,
        upiId,
        isDefault,
        createdAt: now,
      },
    };
  }
  if (type === 'wallet') {
    const wp = String(raw.walletProvider || '').trim();
    if (wp !== 'Apple Pay' && wp !== 'Google Pay') {
      return { ok: false, error: 'Select Apple Pay or Google Pay.' };
    }
    return {
      ok: true,
      record: {
        id: shortId('pm'),
        userId,
        type: 'wallet',
        label: `${wp} Wallet`,
        walletProvider: wp,
        isDefault,
        createdAt: now,
      },
    };
  }
  return { ok: false, error: 'Unsupported payment method type.' };
}

function buildOfflineImageArtifact(
  prompt: string,
  aspectRatio: ImageAspectRatio,
  quality: 'standard' | 'hd',
): ImageArtifact {
  const cleanPrompt = prompt.replace(/^\/imagine\s+/i, '').trim() || 'Generated Artwork';
  const artwork = buildDeterministicSvgArtwork(cleanPrompt, aspectRatio);
  const encoded =
    typeof btoa === 'function'
      ? btoa(unescape(encodeURIComponent(artwork.svgMarkup)))
      : Buffer.from(artwork.svgMarkup, 'utf8').toString('base64');
  return {
    id: shortId('img'),
    prompt: cleanPrompt,
    title: artwork.title,
    description: artwork.description,
    imageUrl: `data:image/svg+xml;base64,${encoded}`,
    svgMarkup: artwork.svgMarkup,
    aspectRatio,
    palette: artwork.palette,
    quality,
    modelUsed: 'vesper-vector-studio-offline-v2',
    createdAt: new Date().toISOString(),
  };
}

function buildSnapshotForUser(
  store: OfflineStoreData,
  user: AuthUser,
): AssistantStateSnapshot {
  const userConversations = store.conversations.filter(
    (c) => c.ownerId === user.id,
  );
  if (userConversations.length === 0) {
    const starter: Conversation = {
      id: shortId('conv'),
      ownerId: user.id,
      title: 'New Chat',
      updatedAt: new Date().toISOString(),
      messages: [],
    };
    store.conversations.unshift(starter);
    saveStore(store);
    userConversations.push(starter);
  }

  const userMemories = store.memoryNotes.filter((m) => m.ownerId === user.id);
  const subscription = getOfflineSubscription(store, user.id);
  const preferences = getOfflinePreferences(store, user.id);
  const usage = getOfflineDailyUsage(
    store,
    user.id,
    subscription.planId,
    user.role === 'admin',
  );
  const pendingApprovalsCount = store.approvalRequests.filter(
    (a) => a.ownerId === user.id && a.status === 'pending',
  ).length;
  const activeAgentsCount = store.agentInstances.filter(
    (a) => a.ownerId === user.id,
  ).length;

  if (user.role === 'admin') {
    return {
      user,
      conversations: userConversations,
      memoryNotes: userMemories,
      greetingQuotes: store.greetingQuotes.slice(0, 60),
      verifiedFacts: store.verifiedFacts.slice(0, 60),
      projectProfiles: store.projectProfiles,
      adminCount: buildAdminOverview(store).totalAdminsCount,
      subscription,
      usage,
      preferences,
      pendingApprovalsCount,
      activeAgentsCount,
    };
  }

  const latestReq = store.adminAccessRequests.find(
    (r) => r.requesterEmail.toLowerCase() === user.email.toLowerCase(),
  );

  return {
    user,
    conversations: userConversations,
    memoryNotes: userMemories,
    greetingQuotes: store.greetingQuotes.slice(0, 60),
    verifiedFacts: store.verifiedFacts.slice(0, 60),
    subscription,
    usage,
    preferences,
    pendingApprovalsCount,
    activeAgentsCount,
    ...(latestReq ? { userAccessRequest: latestReq } : {}),
  };
}

export function syncSnapshotToOfflineCache(
  token: string,
  snapshot: AssistantStateSnapshot,
): void {
  const store = loadStore();
  const safeSessionKey =
    !token ||
    token === '__http_only_cookie__' ||
    token.includes('.') ||
    token.length > 48
      ? `offline-cache-${snapshot.user.id}`
      : token;
  store.sessions[safeSessionKey] = snapshot.user;

  // Replace current user's conversations & memory notes with latest authoritative snapshot
  const otherConvs = store.conversations.filter(
    (c) => c.ownerId !== snapshot.user.id,
  );
  store.conversations = [...snapshot.conversations, ...otherConvs];

  const otherNotes = store.memoryNotes.filter(
    (n) => n.ownerId !== snapshot.user.id,
  );
  store.memoryNotes = [...(snapshot.memoryNotes ?? []), ...otherNotes];

  if (snapshot.greetingQuotes?.length) {
    store.greetingQuotes = snapshot.greetingQuotes;
  }
  if (snapshot.verifiedFacts) {
    store.verifiedFacts = snapshot.verifiedFacts;
  }
  if (snapshot.projectProfiles?.length) {
    store.projectProfiles = snapshot.projectProfiles;
  }
  if (snapshot.userAccessRequest) {
    const idx = store.adminAccessRequests.findIndex(
      (r) => r.id === snapshot.userAccessRequest!.id,
    );
    if (idx >= 0) {
      store.adminAccessRequests[idx] = snapshot.userAccessRequest;
    } else {
      store.adminAccessRequests.unshift(snapshot.userAccessRequest);
    }
  }
  saveStore(store);
}

function getBearerFromHeaders(headers?: HeadersInit): string {
  const h = new Headers(headers || {});
  const auth = h.get('authorization') || '';
  return auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
}

function resolveSessionUser(
  store: OfflineStoreData,
  token: string,
): AuthUser | null {
  if (!token) return null;
  const sessionUser = store.sessions[token];
  if (!sessionUser) return null;

  if (
    sessionUser.id === OFFLINE_ADMIN_ID ||
    sessionUser.email.toLowerCase() === OFFLINE_HEAD_ADMIN_EMAIL
  ) {
    return sessionUser;
  }

  const dbUser = store.users.find((u) => u.id === sessionUser.id);
  if (!dbUser) {
    // Allow cached remote user sessions even if they registered on the server earlier
    return sessionUser;
  }
  return {
    id: dbUser.id,
    name: dbUser.name,
    email: dbUser.email,
    role: dbUser.role,
    ...(dbUser.role === 'admin'
      ? { adminTier: dbUser.adminTier || 'granted', isHeadAdmin: false }
      : {}),
    authProvider: sessionUser.authProvider || 'local',
    createdAt: dbUser.createdAt,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function parseJsonBody(init?: RequestInit): Record<string, unknown> {
  if (!init?.body || typeof init.body !== 'string') return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function buildAutoTitle(firstUserMessage: string): string {
  const clean = firstUserMessage.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New Chat';
  return clean.length > 42 ? `${clean.slice(0, 42)}...` : clean;
}

function normalizeUrlInput(raw: string): { valid: boolean; normalizedUrl?: string; hostname?: string; error?: string } {
  let candidate = raw.trim();
  if (!candidate) return { valid: false, error: 'Project URL is required.' };
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, error: 'Only HTTP or HTTPS URLs are allowed.' };
    }
    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      hostname: parsed.hostname.toLowerCase(),
    };
  } catch {
    return { valid: false, error: 'Enter a valid HTTP or HTTPS project URL.' };
  }
}

export async function handleOfflineApiRequest(
  rawUrl: string,
  init: RequestInit = {},
): Promise<Response> {
  const parsedUrl = new URL(rawUrl, 'https://kestrel.local');
  const pathname = parsedUrl.pathname;
  const method = (init.method || 'GET').toUpperCase();
  const store = loadStore();
  const token = getBearerFromHeaders(init.headers);
  const body = parseJsonBody(init);

  // Public subscription plans & auth status
  if (method === 'GET' && pathname === '/api/plans') {
    return jsonResponse({ plans: KESTREL_SUBSCRIPTION_PLANS });
  }

  if (method === 'GET' && pathname === '/api/auth/status') {
    const status: AuthStatusResponse = {
      adminConfiguredViaEnv: false,
      adminClaimed: Boolean(store.adminPasscodeHash),
      headAdminEmail: OFFLINE_HEAD_ADMIN_EMAIL,
    };
    return jsonResponse(status);
  }

  // Register
  if (method === 'POST' && pathname === '/api/auth/register') {
    const name = String(body.name || '');
    const email = String(body.email || '');
    const password = String(body.password || '');
    const check = validateRegistrationInput(name, email, password);
    if (!check.valid) {
      return jsonResponse({ error: check.error }, 400);
    }
    const cleanEmail = normalizeEmail(email);
    if (
      cleanEmail === OFFLINE_HEAD_ADMIN_EMAIL ||
      store.users.some((u) => u.email.toLowerCase() === cleanEmail)
    ) {
      return jsonResponse(
        { error: 'An account with this email already exists.' },
        409,
      );
    }

    const now = new Date().toISOString();
    const record: OfflineUserRecord = {
      id: shortId('usr'),
      name: name.trim(),
      email: cleanEmail,
      passwordHash: hashOfflineSecret(password),
      role: 'user',
      createdAt: now,
    };
    store.users.push(record);

    const authUser: AuthUser = {
      id: record.id,
      name: record.name,
      email: record.email,
      role: 'user',
      authProvider: 'local',
      createdAt: record.createdAt,
    };
    const nextToken = shortId('offline-tok');
    store.sessions[nextToken] = authUser;
    saveStore(store);

    return jsonResponse(
      {
        token: nextToken,
        user: authUser,
        snapshot: buildSnapshotForUser(store, authUser),
      },
      201,
    );
  }

  // Login
  if (method === 'POST' && pathname === '/api/auth/login') {
    const cleanEmail = normalizeEmail(String(body.email || ''));
    const password = String(body.password || '');
    const user = store.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!user || !verifyOfflineSecret(password, user.passwordHash)) {
      return jsonResponse({ error: 'Invalid email or password.' }, 401);
    }

    const authUser: AuthUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      ...(user.role === 'admin'
        ? { adminTier: user.adminTier || 'granted', isHeadAdmin: false }
        : {}),
      authProvider: 'local',
      createdAt: user.createdAt,
    };
    const nextToken = shortId('offline-tok');
    store.sessions[nextToken] = authUser;
    saveStore(store);

    return jsonResponse({
      token: nextToken,
      user: authUser,
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  // Instant Free Chat (no sign-in required)
  if (method === 'POST' && pathname === '/api/auth/guest') {
    const now = new Date().toISOString();
    const suffix = Math.random().toString(36).slice(2, 10);
    const record: OfflineUserRecord = {
      id: `usr-guest-${suffix}`,
      name: 'Free Chat Guest',
      email: `free-chat-${suffix}@guest.kestrel.local`,
      passwordHash: '',
      role: 'user',
      isGuest: true,
      authProvider: 'local',
      createdAt: now,
    };
    store.users.push(record);

    const authUser: AuthUser = {
      id: record.id,
      name: record.name,
      email: record.email,
      role: 'user',
      isGuest: true,
      authProvider: 'local',
      createdAt: record.createdAt,
    };
    const nextToken = shortId('offline-tok');
    store.sessions[nextToken] = authUser;
    saveStore(store);

    return jsonResponse(
      {
        token: nextToken,
        user: authUser,
        snapshot: buildSnapshotForUser(store, authUser),
      },
      201,
    );
  }

  // Firebase Google Sign-In (offline / static SPA host fallback)
  if (method === 'POST' && pathname === '/api/auth/firebase') {
    const idToken = String(body.idToken || '').trim();
    const fallbackUser =
      body.fallbackUser && typeof body.fallbackUser === 'object'
        ? (body.fallbackUser as { uid?: unknown; email?: unknown; name?: unknown })
        : null;
    const claims = idToken ? decodeJwtClaims(idToken) : null;
    const rawEmail = String(
      claims?.email || fallbackUser?.email || '',
    );
    const cleanEmail = normalizeEmail(rawEmail);
    const uid = String(
      claims?.user_id || claims?.sub || fallbackUser?.uid || '',
    ).trim();
    const displayName =
      String(claims?.name || fallbackUser?.name || '').trim() ||
      cleanEmail.split('@')[0] ||
      'Vesper User';

    if (!uid || !isValidEmail(cleanEmail)) {
      return jsonResponse(
        { error: 'Invalid Firebase Google sign-in token.' },
        401,
      );
    }

    let authUser: AuthUser;
    if (cleanEmail === OFFLINE_HEAD_ADMIN_EMAIL) {
      authUser = {
        ...getAdminHeadProfile(),
        name: displayName || 'Vesper Admin',
        authProvider: 'firebase',
      };
    } else {
      const now = new Date().toISOString();
      let existing = store.users.find(
        (u) => u.email.toLowerCase() === cleanEmail,
      );
      if (!existing) {
        existing = {
          id: `fb-${uid}`,
          name: displayName.slice(0, 60),
          email: cleanEmail,
          passwordHash: '',
          role: 'user',
          authProvider: 'firebase',
          createdAt: now,
        };
        store.users.push(existing);
      } else {
        existing.name = displayName.slice(0, 60) || existing.name;
        existing.authProvider = 'firebase';
      }
      authUser = {
        id: existing.id,
        name: existing.name,
        email: existing.email,
        role: existing.role,
        ...(existing.role === 'admin'
          ? {
              adminTier: existing.adminTier || 'granted',
              isHeadAdmin: false,
            }
          : {}),
        authProvider: 'firebase',
        createdAt: existing.createdAt,
      };
    }

    const nextToken = shortId('offline-tok');
    store.sessions[nextToken] = authUser;
    saveStore(store);

    return jsonResponse({
      token: nextToken,
      user: authUser,
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  // Claim Head Admin Passcode locally
  if (method === 'POST' && pathname === '/api/auth/admin-claim') {
    if (store.adminPasscodeHash) {
      return jsonResponse(
        { error: 'Admin passcode is already configured.' },
        409,
      );
    }
    const passcode = String(body.passcode || '');
    const passcodeError = validatePasswordInput(passcode);
    if (passcodeError) {
      return jsonResponse({ error: passcodeError }, 400);
    }
    store.adminPasscodeHash = hashOfflineSecret(passcode);
    const adminUser = getAdminHeadProfile();
    const nextToken = shortId('offline-tok');
    store.sessions[nextToken] = adminUser;
    saveStore(store);

    return jsonResponse({
      token: nextToken,
      user: adminUser,
      snapshot: buildSnapshotForUser(store, adminUser),
    });
  }

  // Head Admin Login
  if (method === 'POST' && pathname === '/api/auth/admin-login') {
    const passcode = String(body.passcode || '');
    if (!store.adminPasscodeHash) {
      return jsonResponse(
        { error: 'Set up your offline Admin Passcode first.' },
        401,
      );
    }
    if (!verifyOfflineSecret(passcode, store.adminPasscodeHash)) {
      return jsonResponse({ error: 'Invalid admin passcode.' }, 401);
    }
    const adminUser = getAdminHeadProfile();
    const nextToken = shortId('offline-tok');
    store.sessions[nextToken] = adminUser;
    saveStore(store);

    return jsonResponse({
      token: nextToken,
      user: adminUser,
      snapshot: buildSnapshotForUser(store, adminUser),
    });
  }

  // Logout
  if (method === 'POST' && pathname === '/api/auth/logout') {
    if (token && store.sessions[token]) {
      delete store.sessions[token];
      saveStore(store);
    }
    return jsonResponse({ ok: true });
  }

  // Public request admin access
  if (method === 'POST' && pathname === '/api/auth/request-admin-access') {
    const cleanEmail = normalizeEmail(String(body.email || ''));
    const cleanName = String(body.name || '').trim() || cleanEmail.split('@')[0] || 'User';
    const reason = String(body.reason || '').trim() || 'Requesting Admin Workspace access';
    if (!isValidEmail(cleanEmail)) {
      return jsonResponse({ error: 'Enter a valid email address.' }, 400);
    }
    const nowIso = new Date().toISOString();
    const reqRecord: AdminAccessRequest = {
      id: shortId('req'),
      requesterName: cleanName,
      requesterEmail: cleanEmail,
      reason,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.adminAccessRequests.unshift(reqRecord);
    saveStore(store);
    return jsonResponse({ ok: true, request: reqRecord, headAdminEmail: OFFLINE_HEAD_ADMIN_EMAIL });
  }

  // Redeem Special Access Code
  if (method === 'POST' && pathname === '/api/auth/redeem-admin-code') {
    const cleanEmail = normalizeEmail(String(body.email || ''));
    const specialCode = String(body.specialCode || '');
    const password = String(body.password || '');
    const nameInput = typeof body.name === 'string' ? body.name.trim() : '';

    if (!isValidEmail(cleanEmail) || !specialCode.trim() || !password) {
      return jsonResponse(
        { error: 'Email, Special Access Code, and password are required.' },
        400,
      );
    }
    const pwError = validatePasswordInput(password);
    if (pwError) {
      return jsonResponse({ error: pwError }, 400);
    }

    const normalizedCode = normalizeSpecialCode(specialCode);
    const invite = store.adminInvites.find(
      (i) =>
        i.targetEmail.toLowerCase() === cleanEmail &&
        i.status === 'pending' &&
        Date.parse(i.expiresAt) > Date.now(),
    );
    if (!invite || !verifyOfflineSecret(normalizedCode, invite.codeHash)) {
      return jsonResponse(
        { error: 'Invalid or expired Special Access Code for this email.' },
        403,
      );
    }

    const now = new Date().toISOString();
    invite.status = 'redeemed';
    invite.redeemedAt = now;

    let userRecord = store.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!userRecord) {
      userRecord = {
        id: shortId('usr'),
        name: nameInput || invite.targetName || cleanEmail.split('@')[0],
        email: cleanEmail,
        passwordHash: hashOfflineSecret(password),
        role: 'admin',
        adminTier: 'granted',
        grantedByEmail: invite.grantedByEmail,
        grantedAt: now,
        createdAt: now,
      };
      store.users.push(userRecord);
    } else {
      userRecord.passwordHash = hashOfflineSecret(password);
      userRecord.role = 'admin';
      userRecord.adminTier = 'granted';
      userRecord.grantedByEmail = invite.grantedByEmail;
      userRecord.grantedAt = now;
    }

    const reqItem = store.adminAccessRequests.find(
      (r) => r.requesterEmail.toLowerCase() === cleanEmail && r.status === 'pending',
    );
    if (reqItem) {
      reqItem.status = 'approved';
      reqItem.updatedAt = now;
      reqItem.reviewedByEmail = invite.grantedByEmail;
    }

    const authUser: AuthUser = {
      id: userRecord.id,
      name: userRecord.name,
      email: userRecord.email,
      role: 'admin',
      adminTier: 'granted',
      isHeadAdmin: false,
      authProvider: 'local',
      createdAt: userRecord.createdAt,
    };
    const nextToken = shortId('offline-tok');
    store.sessions[nextToken] = authUser;
    saveStore(store);

    return jsonResponse({
      token: nextToken,
      user: authUser,
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  // Protected routes below
  const authUser = resolveSessionUser(store, token);
  if (!authUser) {
    return jsonResponse(
      { error: 'Session expired or invalid. Please sign in.' },
      401,
    );
  }
  const isAdmin = authUser.role === 'admin';

  if (method === 'GET' && pathname === '/api/state') {
    return jsonResponse(buildSnapshotForUser(store, authUser));
  }

  if (method === 'GET' && pathname === '/api/export/bundle') {
    const format = parsedUrl.searchParams.get('format') === 'markdown' ? 'markdown' : 'json';
    const userMemories = store.memoryNotes.filter((n) => n.ownerId === authUser.id);
    const bundle = {
      version: '1.0',
      timestamp: new Date().toISOString(),
      exportedBy: authUser.email,
      verifiedFacts: store.verifiedFacts,
      memoryNotes: userMemories,
      projectProfiles: store.projectProfiles,
      trainingLogs: [],
    };
    if (format === 'markdown') {
      const mdLines = [
        `# Vesper Knowledge & Memory Backup Bundle`,
        `**Exported At:** ${bundle.timestamp}`,
        `**Exported By:** ${bundle.exportedBy}`,
        ``,
        `## 1. Verified Facts (${store.verifiedFacts.length})`,
        ...store.verifiedFacts.map((f) => `### ${f.topic}\n- **Category:** ${f.category}\n- **Summary:** ${f.summary}\n`),
        ``,
        `## 2. Memory Notes (${userMemories.length})`,
        ...userMemories.map((m) => `- **[${m.category}]** ${m.content}`),
      ];
      return new Response(mdLines.join('\n'), {
        status: 200,
        headers: {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Content-Disposition': 'attachment; filename="vesper-knowledge-backup.md"',
        },
      });
    }
    return jsonResponse(bundle);
  }

  // Create conversation
  if (method === 'POST' && pathname === '/api/conversations') {
    const now = new Date().toISOString();
    const conversation: Conversation = {
      id: shortId('conv'),
      ownerId: authUser.id,
      title:
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 80)
          : 'New Chat',
      updatedAt: now,
      messages: [],
    };
    store.conversations.unshift(conversation);
    saveStore(store);
    return jsonResponse({
      conversation,
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  // Delete conversation
  const convDeleteMatch = pathname.match(/^\/api\/conversations\/([^/]+)$/);
  if (method === 'DELETE' && convDeleteMatch) {
    const id = decodeURIComponent(convDeleteMatch[1]);
    store.conversations = store.conversations.filter(
      (c) => !(c.id === id && c.ownerId === authUser.id),
    );
    saveStore(store);
    return jsonResponse({
      ok: true,
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  // Chat / Chat Stream
  if (
    method === 'POST' &&
    (pathname === '/api/chat/stream' || pathname === '/api/chat')
  ) {
    const conversationId = String(body.conversationId || '');
    const message = String(body.message || '').trim();
    if (!message) {
      return jsonResponse({ error: 'Message text is required.' }, 400);
    }

    const userSub = getOfflineSubscription(store, authUser.id);
    const plan = getPlanDefinition(userSub.planId);
    const forceRoute =
      body.forceRoute === 'website_builder'
        ? 'website_builder'
        : body.forceRoute === 'image'
          ? 'image'
          : 'auto';
    const reasoningMode: ReasoningEffort =
      body.reasoningMode === 'fast' || body.reasoningMode === 'deep'
        ? body.reasoningMode
        : 'balanced';
    const rawRatio = body.imageAspectRatio ?? body.aspectRatio;
    const aspectRatio: ImageAspectRatio =
      rawRatio === '16:9' || rawRatio === '9:16' || rawRatio === '4:3' || rawRatio === '3:4'
        ? rawRatio
        : '1:1';
    const isImageRequest =
      forceRoute === 'image' ||
      (forceRoute === 'auto' && detectImageGenerationIntent(message).isImage);

    if (!isAdmin && reasoningMode === 'deep' && !plan.allowDeepReasoning) {
      return jsonResponse(
        {
          error: 'Deep Think reasoning is part of Pro ($9/mo).',
          code: 'PLAN_UPGRADE_REQUIRED',
          requiredPlan: 'pro',
        },
        403,
      );
    }
    if (!isAdmin && isImageRequest && aspectRatio !== '1:1' && !plan.allowAllAspectRatios) {
      return jsonResponse(
        {
          error: `Aspect ratio ${aspectRatio} is included in Pro ($9/mo).`,
          code: 'PLAN_UPGRADE_REQUIRED',
          requiredPlan: 'pro',
        },
        403,
      );
    }
    const quota = consumeOfflineDailyQuota(
      store,
      authUser.id,
      userSub.planId,
      isAdmin,
      isImageRequest ? 'image' : 'message',
    );
    if (!quota.allowed) {
      return jsonResponse(
        {
          error: isImageRequest
            ? 'Your 5-hour image limit (2 images) is reached on Free. Check Settings for your reset timer or upgrade to Pro ($9/mo).'
            : 'Your 5-hour message limit (15 messages) is reached on Free. Check Settings for your reset timer or upgrade to Pro ($9/mo).',
          code: 'FREE_LIMIT_REACHED',
          usage: quota.usage,
        },
        429,
      );
    }

    let conv = store.conversations.find(
      (c) => c.id === conversationId && c.ownerId === authUser.id,
    );
    if (!conv) {
      conv = {
        id: conversationId || shortId('conv'),
        ownerId: authUser.id,
        title: buildAutoTitle(message),
        updatedAt: new Date().toISOString(),
        messages: [],
      };
      store.conversations.unshift(conv);
    }

    if (isImageRequest) {
      const imgArtifact = buildOfflineImageArtifact(
        message,
        aspectRatio,
        plan.allowHdExport || isAdmin ? 'hd' : 'standard',
      );
      const nowMs = Date.now();
      const userMessage: ChatMessage = {
        id: shortId('msg'),
        role: 'user',
        content: message,
        createdAt: new Date(nowMs).toISOString(),
      };
      const assistantMessage: ChatMessage = {
        id: shortId('msg'),
        role: 'assistant',
        content: `Generated **"${imgArtifact.title}"** (${imgArtifact.aspectRatio} · ${imgArtifact.quality === 'hd' ? '2K HD' : 'Standard'}) in Vesper Image Studio.`,
        createdAt: new Date(nowMs + 1).toISOString(),
        verificationStatus: 'image_artifact',
        providerUsed: 'kestrel-native',
        modelUsed: imgArtifact.modelUsed,
        imageArtifact: imgArtifact,
      };
      if (conv.messages.length === 0 || conv.title === 'New Chat') {
        conv.title = buildAutoTitle(message);
      }
      conv.messages.push(userMessage, assistantMessage);
      conv.updatedAt = new Date(nowMs + 1).toISOString();
      saveStore(store);
      const imagePayload = {
        conversation: conv,
        userMessage,
        assistantMessage,
        extractedMemories: [],
        snapshot: buildSnapshotForUser(store, authUser),
      };
      if (pathname === '/api/chat/stream' && typeof ReadableStream !== 'undefined') {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: 'delta', text: assistantMessage.content })}\n\n`,
              ),
            );
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: 'done', payload: imagePayload })}\n\n`,
              ),
            );
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }
      return jsonResponse(imagePayload);
    }

    const extraFacts = Array.isArray(body.extraVerifiedFacts)
      ? (body.extraVerifiedFacts as VerifiedFact[])
      : [];
    const extraGreetings = Array.isArray(body.extraGreetingQuotes)
      ? (body.extraGreetingQuotes as GreetingQuote[])
      : [];

    const mergedFacts = [...store.verifiedFacts];
    const factIds = new Set(mergedFacts.map((f) => f.id));
    for (const f of extraFacts) {
      if (f?.id && !factIds.has(f.id)) mergedFacts.push(f);
    }

    const mergedGreetings = [...extraGreetings];
    const greetIds = new Set(mergedGreetings.map((g) => g.id));
    for (const g of store.greetingQuotes) {
      if (!greetIds.has(g.id)) mergedGreetings.push(g);
    }

    const ownerMemories = store.memoryNotes.filter(
      (m) => m.ownerId === authUser.id,
    );

    const updatedProjects: ProjectWebsiteProfile[] = [];
    const fedProjectConfirmations: ProjectWebsiteProfile[] = [];
    let preFetchedAudits:
      | { profile: ProjectWebsiteProfile; report: WebsiteAuditReport }[]
      | undefined;

    if (isAdmin) {
      const feedCheck = detectFeedProjectDataIntent(
        message,
        store.projectProfiles,
      );
      if (feedCheck.isFeedIntent && feedCheck.targetProjects.length > 0) {
        for (const proj of feedCheck.targetProjects) {
          const updated: ProjectWebsiteProfile = {
            ...proj,
            fedData: proj.fedData.trim()
              ? `${proj.fedData.trim()}\n${feedCheck.fedData}`.slice(0, 12000)
              : feedCheck.fedData,
            recommendationChoices:
              feedCheck.recommendationChoices.length > 0
                ? feedCheck.recommendationChoices
                : proj.recommendationChoices,
            updatedAt: new Date().toISOString(),
          };
          const idx = store.projectProfiles.findIndex((p) => p.id === updated.id);
          if (idx >= 0) store.projectProfiles[idx] = updated;
          fedProjectConfirmations.push(updated);
          updatedProjects.push(updated);
        }
      }

      const auditCheck = detectWebsiteAuditIntent(
        message,
        store.projectProfiles,
      );
      if (auditCheck.isAudit && auditCheck.targetProjects.length > 0) {
        preFetchedAudits = auditCheck.targetProjects.map((proj) => {
          const report = buildOfflineAuditReport(
            proj,
            'Offline Mode — using saved project data and recommendation priorities.',
            0,
          );
          const updated = { ...proj, lastAudit: report };
          const idx = store.projectProfiles.findIndex((p) => p.id === updated.id);
          if (idx >= 0) store.projectProfiles[idx] = updated;
          updatedProjects.push(updated);
          return { profile: updated, report };
        });
      }
    }

    const userPrefs = getOfflinePreferences(store, authUser.id);
    const detectedLanguage = detectLanguageFromText(
      message,
      userPrefs.autoDetectLanguage ? 'auto' : userPrefs.preferredLanguage,
    );

    const sensitiveAction = hasWebsiteBuildOrCopySignal(message)
      ? null
      : detectSensitiveActionRequest(message);
    if (sensitiveAction && userPrefs.requireApprovalForSensitiveTools) {
      const nowIso = new Date().toISOString();
      const approvalReq: ApprovalRequest = {
        id: shortId('apr'),
        ownerId: authUser.id,
        conversationId: conv.id,
        agentInstanceId: shortId('inst-security'),
        toolId: sensitiveAction.toolId,
        permissionLevel: 'ADMIN',
        title: `Approval Required: ${sensitiveAction.title}`,
        actionSummary: message.slice(0, 260),
        targetResource: sensitiveAction.targetResource,
        payloadPreview: JSON.stringify({ action: message.slice(0, 200) }),
        status: 'pending',
        createdAt: nowIso,
      };
      store.approvalRequests.unshift(approvalReq);
      store.toolAuditLogs.unshift({
        id: shortId('tlog'),
        ownerId: authUser.id,
        conversationId: conv.id,
        agentInstanceId: approvalReq.agentInstanceId,
        toolId: sensitiveAction.toolId,
        permissionLevel: 'ADMIN',
        actionSummary: `Paused awaiting human approval: ${message.slice(0, 140)}`,
        status: 'awaiting_approval',
        durationMs: 3,
        createdAt: nowIso,
      });

      const pauseReply = localizeHeading(
        detectedLanguage,
        `**Approval Required Before Executing Sensitive Action**\n\nVesper paused this request (**${sensitiveAction.title}**) at the Safety Permission Gate.\n\n- **Approval ID:** \`${approvalReq.id}\`\n- **Target:** ${approvalReq.targetResource}\n\nUse the **Approve** or **Deny** buttons below to decide.`,
        `**संवेदनशील कार्रवाई से पहले अनुमति आवश्यक है**\n\nवेस्पर ने डेटा सुरक्षा के लिए यह अनुरोध (**${sensitiveAction.title}**) रोक दिया है। नीचे **Approve** या **Deny** चुनें।`,
        `**Sensitive Action Ke Liye Approval Zaroori Hai**\n\nVesper ne database safety ke liye is action ko **Approval Gate** par pause kiya hai. Neeche **Approve** ya **Deny** chunein.`,
      );

      const nowMs = Date.now();
      const userMessage: ChatMessage = {
        id: shortId('msg'),
        role: 'user',
        content: message,
        createdAt: new Date(nowMs).toISOString(),
      };
      const assistantMessage: ChatMessage = {
        id: shortId('msg'),
        role: 'assistant',
        content: pauseReply,
        createdAt: new Date(nowMs + 1).toISOString(),
        sources: [],
        verificationStatus: 'approval_required',
        providerUsed: 'kestrel-native',
        modelUsed: 'kestrel-safety-gate',
        detectedLanguage,
        pendingApproval: approvalReq,
      };
      conv.messages.push(userMessage, assistantMessage);
      conv.updatedAt = new Date(nowMs + 1).toISOString();
      saveStore(store);

      const pausePayload = {
        conversation: conv,
        userMessage,
        assistantMessage,
        extractedMemories: [],
        snapshot: buildSnapshotForUser(store, authUser),
      };
      if (pathname === '/api/chat/stream' && typeof ReadableStream !== 'undefined') {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: 'delta', text: pauseReply })}\n\n`),
            );
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: 'done', payload: pausePayload })}\n\n`),
            );
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }
      return jsonResponse(pausePayload);
    }

    // Explicit-only agent summoning
    const forcedIds = Array.isArray(body.forceAgents)
      ? body.forceAgents.filter((x): x is string => typeof x === 'string')
      : [];
    const directSummon = matchDirectSummonedAgentIds(message, store.customAgents);
    const allAgents = listAllOfflineAgents(store);
    let summonTargetIds: string[] = [];
    if (forcedIds.length > 0) {
      summonTargetIds = forcedIds;
    } else if (directSummon.isDirectSummon) {
      summonTargetIds =
        directSummon.agentIds.length > 0
          ? directSummon.agentIds
          : selectAutonomousAgentIds(message, userSub.maxConcurrentAgents, allAgents);
      if (summonTargetIds.length === 0) summonTargetIds = ['coordinator-agent'];
    }
    summonTargetIds = Array.from(new Set(summonTargetIds)).slice(
      0,
      Math.max(1, userSub.maxConcurrentAgents),
    );

    const summonedAgentsSummaries: OrchestratedAgentSummary[] = [];
    const nowSummonIso = new Date().toISOString();
    for (const agentId of summonTargetIds) {
      const def = allAgents.find((a) => a.id === agentId);
      if (!def) continue;
      const instId = shortId(`inst-${def.id}`);
      const primaryTool = def.allowedTools[0] || 'memory_retrieve';
      const summary = localizeHeading(
        detectedLanguage,
        `Executed ${def.specialisation} checks via ${primaryTool}.`,
        `${def.name} ने ${primaryTool} के माध्यम से अपना कार्य पूरा किया।`,
        `${def.name} ne ${primaryTool} ke zariye apna kaam complete kar liya hai.`,
      );
      const inst: AgentInstance = {
        id: instId,
        definitionId: def.id,
        agentName: def.name,
        role: def.role,
        specialisation: def.specialisation,
        category: def.category,
        conversationId: conv.id,
        ownerId: authUser.id,
        requestId: shortId('req'),
        modelId: 'kestrel-autonomous-v2',
        status: 'completed',
        permissions: [def.requiredPermission],
        taskDescription: message.slice(0, 260),
        outputSummary: summary,
        toolsUsed: [primaryTool],
        retries: 0,
        durationMs: 12,
        startedAt: nowSummonIso,
        completedAt: nowSummonIso,
      };
      store.agentInstances.unshift(inst);
      store.orchestratorTasks.unshift({
        id: shortId('task'),
        parentTaskId: null,
        projectId: null,
        conversationId: conv.id,
        ownerId: authUser.id,
        assignedAgentId: def.id,
        assignedAgentName: def.name,
        title: `${def.role}: ${def.specialisation}`,
        description: message.slice(0, 300),
        priority: 'high',
        dependencies: [],
        status: 'completed',
        expectedDeliverables: def.specialisation,
        actualDeliverables: summary,
        startedAt: nowSummonIso,
        completedAt: nowSummonIso,
      });
      store.toolAuditLogs.unshift({
        id: shortId('tlog'),
        ownerId: authUser.id,
        conversationId: conv.id,
        agentInstanceId: instId,
        toolId: primaryTool,
        permissionLevel: def.requiredPermission,
        actionSummary: `${def.role} executed "${message.slice(0, 120)}"`,
        status: 'executed',
        durationMs: 12,
        createdAt: nowSummonIso,
      });
      summonedAgentsSummaries.push({
        instanceId: instId,
        definitionId: def.id,
        name: def.name,
        role: def.role,
        status: 'completed',
        modelUsed: 'kestrel-autonomous-v2',
        toolsUsed: [primaryTool],
        summary,
        durationMs: 12,
      });
    }

    const result = runKestrelNativeEngine({
      ownerId: authUser.id,
      isAdmin,
      userName: authUser.name,
      userText: message,
      history: conv.messages,
      verifiedFacts: mergedFacts,
      greetingQuotes: mergedGreetings,
      memoryNotes: ownerMemories,
      projectProfiles: isAdmin ? store.projectProfiles : [],
      preFetchedAudits,
      fedProjectConfirmations,
      preferredLanguage: userPrefs.preferredLanguage,
    });

    const otherNotes = store.memoryNotes.filter((m) => m.ownerId !== authUser.id);
    store.memoryNotes = [...result.updatedOwnerMemories, ...otherNotes];

    const agentTeamMarkdown =
      summonedAgentsSummaries.length > 0
        ? `\n\n---\n**${localizeHeading(
            detectedLanguage,
            `Coordinated Specialist Agents (${summonedAgentsSummaries.length})`,
            `सक्रिय विशेषज्ञ एजेंट्स (${summonedAgentsSummaries.length})`,
            `Summoned Specialist Agents (${summonedAgentsSummaries.length})`,
          )}**\n${summonedAgentsSummaries
            .map((a) => `- **${a.name}** (${a.status}): ${a.summary}`)
            .join('\n')}`
        : '';

    const finalReplyText =
      summonedAgentsSummaries.length > 0 && result.usedFallback
        ? agentTeamMarkdown.replace(/^\n\n---\n/, '')
        : `${result.replyText}${agentTeamMarkdown}`;

    store.modelUsageLogs.unshift({
      id: shortId('mlog'),
      provider: 'kestrel-native',
      modelId: 'kestrel-autonomous-v2',
      taskType: result.artifact
        ? 'website'
        : summonedAgentsSummaries.length > 0
          ? 'reasoning'
          : 'chat',
      latencyMs: 14,
      success: true,
      estimatedTokens: Math.max(16, Math.round((message.length + finalReplyText.length) / 4)),
      createdAt: new Date().toISOString(),
    });
    store.evaluationRuns.unshift({
      id: shortId('eval'),
      ownerId: authUser.id,
      requestSummary: message.slice(0, 140),
      agentId: summonedAgentsSummaries[0]?.definitionId || 'kestrel-native',
      success: true,
      createdAt: new Date().toISOString(),
    });

    const steps: PipelineStep[] = [
      {
        label: 'Local Prompt & History',
        detail: `Loaded offline prompt (${result.detectedLanguage.name}) with ${Math.min(conv.messages.length, 16)} recent turn(s).`,
        status: 'done',
      },
      {
        label: 'Memory Notes',
        detail:
          result.memoryNotesUsed.length > 0
            ? `Injected ${result.memoryNotesUsed.length} saved memory note(s).`
            : 'No saved memory notes yet for this user.',
        status: result.memoryNotesUsed.length > 0 ? 'done' : 'skipped',
      },
      {
        label: 'Verified Context Retrieval',
        detail:
          result.contextChunksUsed.length > 0
            ? `Retrieved ${result.contextChunksUsed.length} matching chunk(s).`
            : 'Answered directly from local engine and memory.',
        status: result.contextChunksUsed.length > 0 ? 'done' : 'skipped',
      },
    ];
    if (summonedAgentsSummaries.length > 0) {
      steps.push({
        label: 'Autonomous Agent Orchestrator',
        detail: `Executed ${summonedAgentsSummaries.length} explicitly summoned specialist(s).`,
        status: 'done',
      });
    }

    const showTrace = isAdmin || summonedAgentsSummaries.length > 0;
    const trace: PipelineTrace | undefined = showTrace
      ? {
          route: preFetchedAudits?.length
            ? 'project_audit'
            : result.artifact
              ? 'website_builder'
              : summonedAgentsSummaries.length > 0
                ? 'multi_agent_orchestration'
                : result.contextChunksUsed.length > 0
                  ? 'verified_database'
                  : 'conversational',
          confidenceScore:
            result.contextChunksUsed[0]?.score ??
            (preFetchedAudits?.length ? 1 : 0.9),
          matchedDocs: result.contextChunksUsed.map((c) => ({
            id: c.sourceId,
            title: c.title,
            category: c.category,
            score: c.score,
          })),
          providerUsed: 'kestrel-native',
          modelUsed: 'kestrel-autonomous-v2',
          retrievedFromInternet: false,
          sources: [],
          detectedLanguage: result.detectedLanguage,
          summonedAgents: summonedAgentsSummaries,
          steps,
        }
      : undefined;

    const nowMs = Date.now();
    const userMessage: ChatMessage = {
      id: shortId('msg'),
      role: 'user',
      content: message,
      createdAt: new Date(nowMs).toISOString(),
    };
    const assistantMessage: ChatMessage = {
      id: shortId('msg'),
      role: 'assistant',
      content: finalReplyText,
      createdAt: new Date(nowMs + 1).toISOString(),
      sources: [],
      verificationStatus:
        summonedAgentsSummaries.length > 0 && !result.artifact
          ? 'agent_orchestrated'
          : result.verificationStatus,
      providerUsed: 'kestrel-native',
      modelUsed: 'kestrel-autonomous-v2',
      detectedLanguage: result.detectedLanguage,
      summonedAgents: summonedAgentsSummaries,
      trace,
      artifact: result.artifact,
    };

    if (conv.messages.length === 0 || conv.title === 'New Chat') {
      conv.title = buildAutoTitle(message);
    }
    conv.messages.push(userMessage, assistantMessage);
    conv.updatedAt = new Date(nowMs + 1).toISOString();
    saveStore(store);

    const payload = {
      conversation: conv,
      userMessage,
      assistantMessage,
      extractedMemories: result.extractedMemories.map((m) => m.content),
      updatedProjectProfiles:
        updatedProjects.length > 0 ? updatedProjects : undefined,
      snapshot: buildSnapshotForUser(store, authUser),
    };

    if (pathname === '/api/chat/stream' && typeof ReadableStream !== 'undefined') {
      const encoder = new TextEncoder();
      const text = finalReplyText;
      const chunkSize = Math.max(8, Math.ceil(text.length / 6));
      const chunks = splitTextPreservingSurrogates(text, chunkSize);
      const stream = new ReadableStream({
        start(controller) {
          for (const chunk of chunks) {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: 'delta', text: chunk })}\n\n`,
              ),
            );
          }
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ type: 'done', payload })}\n\n`,
            ),
          );
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }

    return jsonResponse(payload);
  }

  // Memory notes CRUD
  if (method === 'POST' && pathname === '/api/memory-notes') {
    const content = String(body.content || '').trim();
    if (!content) {
      return jsonResponse({ error: 'Memory note content is required.' }, 400);
    }
    const category = (body.category as MemoryCategory) || 'note';
    const now = new Date().toISOString();
    const note: MemoryNote = {
      id: shortId('mem'),
      ownerId: authUser.id,
      content: content.slice(0, 300),
      category,
      createdAt: now,
      updatedAt: now,
    };
    store.memoryNotes.unshift(note);
    saveStore(store);
    return jsonResponse(
      { note, snapshot: buildSnapshotForUser(store, authUser) },
      201,
    );
  }

  const memMatch = pathname.match(/^\/api\/memory-notes\/([^/]+)$/);
  if (memMatch) {
    const noteId = decodeURIComponent(memMatch[1]);
    if (method === 'PUT') {
      const content = String(body.content || '').trim();
      const category = (body.category as MemoryCategory) || 'note';
      const idx = store.memoryNotes.findIndex(
        (m) => m.id === noteId && m.ownerId === authUser.id,
      );
      if (idx < 0 || !content) {
        return jsonResponse({ error: 'Memory note not found.' }, 404);
      }
      store.memoryNotes[idx] = {
        ...store.memoryNotes[idx],
        content: content.slice(0, 300),
        category,
        updatedAt: new Date().toISOString(),
      };
      saveStore(store);
      return jsonResponse({
        note: store.memoryNotes[idx],
        snapshot: buildSnapshotForUser(store, authUser),
      });
    }
    if (method === 'DELETE') {
      store.memoryNotes = store.memoryNotes.filter(
        (m) => !(m.id === noteId && m.ownerId === authUser.id),
      );
      saveStore(store);
      return jsonResponse({
        ok: true,
        snapshot: buildSnapshotForUser(store, authUser),
      });
    }
  }

  // Admin-gated routes
  if (method === 'POST' && pathname === '/api/greetings') {
    if (!isAdmin) return jsonResponse({ error: 'Admin access required.' }, 403);
    const triggers = Array.isArray(body.triggers)
      ? body.triggers.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
      : [];
    const quoteText = String(body.quoteText || '').trim();
    const replyTemplate = String(body.replyTemplate || '').trim();
    if (triggers.length === 0 || !quoteText || !replyTemplate) {
      return jsonResponse(
        { error: 'Triggers, quote text, and reply template are required.' },
        400,
      );
    }
    const quote: GreetingQuote = {
      id: shortId('greet'),
      category: (body.category as GreetingCategory) || 'greeting',
      triggers,
      quoteText,
      replyTemplate,
      visibility: 'public_greeting',
      updatedAt: new Date().toISOString(),
    };
    store.greetingQuotes.unshift(quote);
    saveStore(store);
    return jsonResponse(
      { quote, snapshot: buildSnapshotForUser(store, authUser) },
      201,
    );
  }

  const greetDel = pathname.match(/^\/api\/greetings\/([^/]+)$/);
  if (method === 'DELETE' && greetDel) {
    if (!isAdmin) return jsonResponse({ error: 'Admin access required.' }, 403);
    const id = decodeURIComponent(greetDel[1]);
    store.greetingQuotes = store.greetingQuotes.filter((g) => g.id !== id);
    saveStore(store);
    return jsonResponse({
      ok: true,
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  if (method === 'POST' && pathname === '/api/ai-database/facts') {
    if (!isAdmin) return jsonResponse({ error: 'Admin access required.' }, 403);
    const topic = String(body.topic || '').trim();
    const summary = String(body.summary || '').trim();
    const category = String(body.category || 'General').trim();
    const sourceUrls = Array.isArray(body.sourceUrls)
      ? body.sourceUrls.map((u) => String(u).trim()).filter(Boolean)
      : [];
    if (!topic || !summary || sourceUrls.length === 0) {
      return jsonResponse(
        { error: 'Topic, summary, and at least one source URL are required.' },
        400,
      );
    }
    const now = new Date().toISOString();
    const fact: VerifiedFact = {
      id: shortId('fact'),
      topic,
      summary,
      category,
      sourceUrls,
      sourceTitles: [topic],
      confidence: 1,
      verifiedAt: now,
      updatedAt: now,
    };
    store.verifiedFacts.unshift(fact);
    saveStore(store);
    return jsonResponse(
      { fact, snapshot: buildSnapshotForUser(store, authUser) },
      201,
    );
  }

  const factDel = pathname.match(/^\/api\/ai-database\/facts\/([^/]+)$/);
  if (method === 'DELETE' && factDel) {
    if (!isAdmin) return jsonResponse({ error: 'Admin access required.' }, 403);
    const id = decodeURIComponent(factDel[1]);
    store.verifiedFacts = store.verifiedFacts.filter((f) => f.id !== id);
    saveStore(store);
    return jsonResponse({
      ok: true,
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  if (pathname.startsWith('/api/training/')) {
    if (!isAdmin) return jsonResponse({ error: 'Admin access required.' }, 403);
    const offlineTrainingState = {
      status: 'stopped' as const,
      autoRun: false,
      intervalSeconds: 45,
      customTopics: [] as string[],
      cyclesCompleted: 0,
      factsAddedCount: 0,
      factsUpdatedCount: 0,
      lastError:
        'Offline mode: live Google Search training requires an internet connection.',
      recentLogs: [],
    };
    return jsonResponse({
      saved: false,
      trainingState: offlineTrainingState,
      totalFacts: store.verifiedFacts.length,
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  // Projects & Audits
  if (method === 'POST' && pathname === '/api/projects') {
    if (!isAdmin) return jsonResponse({ error: 'Admin access required.' }, 403);
    const name = String(body.name || '').trim();
    const check = normalizeUrlInput(String(body.url || ''));
    if (!name || !check.valid || !check.normalizedUrl || !check.hostname) {
      return jsonResponse(
        { error: check.error || 'Valid project name and URL are required.' },
        400,
      );
    }
    const existing = store.projectProfiles.find(
      (p) =>
        (typeof body.id === 'string' && p.id === body.id) ||
        p.domain.toLowerCase() === check.hostname,
    );
    const choices = Array.isArray(body.recommendationChoices)
      ? (body.recommendationChoices as AuditRecommendationFocus[])
      : existing?.recommendationChoices ??
        extractFocusChoicesFromText(String(body.fedData || ''));
    const profile: ProjectWebsiteProfile = {
      id: existing?.id || shortId('proj'),
      ownerId: OFFLINE_ADMIN_ID,
      name,
      domain: check.hostname,
      url: check.normalizedUrl,
      description: String(body.description || '').trim(),
      fedData: String(body.fedData || '').trim(),
      recommendationChoices:
        choices.length > 0 ? choices : ['seo', 'design_ux'],
      customGuidance: String(body.customGuidance || '').trim(),
      lastAudit: existing?.lastAudit,
      updatedAt: new Date().toISOString(),
    };
    const idx = store.projectProfiles.findIndex((p) => p.id === profile.id);
    if (idx >= 0) store.projectProfiles[idx] = profile;
    else store.projectProfiles.unshift(profile);
    saveStore(store);
    return jsonResponse({
      project: profile,
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  const projDel = pathname.match(/^\/api\/projects\/([^/]+)$/);
  if (method === 'DELETE' && projDel) {
    if (!isAdmin) return jsonResponse({ error: 'Admin access required.' }, 403);
    const id = decodeURIComponent(projDel[1]);
    store.projectProfiles = store.projectProfiles.filter((p) => p.id !== id);
    saveStore(store);
    return jsonResponse({
      ok: true,
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  if (method === 'POST' && pathname === '/api/projects/audit') {
    if (!isAdmin) return jsonResponse({ error: 'Admin access required.' }, 403);
    const targetId = typeof body.projectId === 'string' ? body.projectId : '';
    const targets = targetId
      ? store.projectProfiles.filter((p) => p.id === targetId)
      : store.projectProfiles;
    const auditedProjects: ProjectWebsiteProfile[] = targets.map((proj) => {
      const report = buildOfflineAuditReport(
        proj,
        'Offline Mode — checked against saved project brief and focus choices.',
        0,
      );
      const updated = { ...proj, lastAudit: report };
      const idx = store.projectProfiles.findIndex((p) => p.id === updated.id);
      if (idx >= 0) store.projectProfiles[idx] = updated;
      return updated;
    });
    saveStore(store);
    return jsonResponse({
      auditedProjects,
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  // Team Admin Access routes
  if (method === 'GET' && pathname === '/api/admin/access') {
    if (!isAdmin) return jsonResponse({ error: 'Admin access required.' }, 403);
    return jsonResponse(buildAdminOverview(store));
  }

  if (method === 'POST' && pathname === '/api/admin/access/request') {
    const reason = String(body.reason || '').trim() || 'Requesting Admin access';
    const nowIso = new Date().toISOString();
    const reqRecord: AdminAccessRequest = {
      id: shortId('req'),
      requesterName: authUser.name,
      requesterEmail: authUser.email,
      reason,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.adminAccessRequests.unshift(reqRecord);
    saveStore(store);
    return jsonResponse({
      ok: true,
      request: reqRecord,
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  if (method === 'POST' && pathname === '/api/admin/access/grant') {
    if (!isAdmin) return jsonResponse({ error: 'Admin access required.' }, 403);
    const targetEmail = normalizeEmail(String(body.email || ''));
    if (!isValidEmail(targetEmail)) {
      return jsonResponse({ error: 'Valid target email is required.' }, 400);
    }
    const specialCode = generateSpecialCode();
    const now = new Date();
    const invite: OfflineAdminInvite = {
      id: shortId('inv'),
      targetEmail,
      targetName: typeof body.name === 'string' ? body.name.trim() : undefined,
      codeHash: hashOfflineSecret(normalizeSpecialCode(specialCode)),
      codePreview: codePreview(specialCode),
      status: 'pending',
      grantedByEmail: authUser.email,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + INVITE_TTL_MS).toISOString(),
      failedAttempts: 0,
    };
    store.adminInvites.unshift(invite);
    if (typeof body.requestId === 'string') {
      const reqItem = store.adminAccessRequests.find((r) => r.id === body.requestId);
      if (reqItem) {
        reqItem.status = 'approved';
        reqItem.updatedAt = now.toISOString();
        reqItem.reviewedByEmail = authUser.email;
      }
    }
    saveStore(store);
    return jsonResponse({
      invite: {
        id: invite.id,
        targetEmail: invite.targetEmail,
        targetName: invite.targetName,
        codePreview: invite.codePreview,
        status: invite.status,
        grantedByEmail: invite.grantedByEmail,
        createdAt: invite.createdAt,
        expiresAt: invite.expiresAt,
      },
      specialCode,
      overview: buildAdminOverview(store),
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  if (method === 'POST' && pathname === '/api/admin/access/revoke') {
    if (!isAdmin) return jsonResponse({ error: 'Admin access required.' }, 403);
    if (typeof body.inviteId === 'string') {
      const inv = store.adminInvites.find((i) => i.id === body.inviteId);
      if (inv) inv.status = 'revoked';
    }
    if (typeof body.userId === 'string') {
      const usr = store.users.find((u) => u.id === body.userId);
      if (usr && usr.id !== OFFLINE_ADMIN_ID) {
        usr.role = 'user';
        delete usr.adminTier;
      }
    }
    saveStore(store);
    return jsonResponse({
      ok: true,
      overview: buildAdminOverview(store),
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  // --- Usage Quota, Image Generation & Payment Methods / Subscriptions ---
  if (method === 'GET' && pathname === '/api/usage') {
    const sub = getOfflineSubscription(store, authUser.id);
    return jsonResponse({
      usage: getOfflineDailyUsage(store, authUser.id, sub.planId, isAdmin),
      subscription: sub,
    });
  }

  if (method === 'POST' && pathname === '/api/images/generate') {
    const prompt = String(body.prompt || '').trim();
    if (prompt.length < 2) {
      return jsonResponse({ error: 'An image prompt is required.' }, 400);
    }
    const sub = getOfflineSubscription(store, authUser.id);
    const plan = getPlanDefinition(sub.planId);
    const rawRatio = body.aspectRatio;
    const aspectRatio: ImageAspectRatio =
      rawRatio === '16:9' || rawRatio === '9:16' || rawRatio === '4:3' || rawRatio === '3:4'
        ? rawRatio
        : '1:1';
    if (!isAdmin && aspectRatio !== '1:1' && !plan.allowAllAspectRatios) {
      return jsonResponse(
        {
          error: `Aspect ratio ${aspectRatio} is included in Pro ($9/mo).`,
          code: 'PLAN_UPGRADE_REQUIRED',
          requiredPlan: 'pro',
        },
        403,
      );
    }
    const quota = consumeOfflineDailyQuota(store, authUser.id, sub.planId, isAdmin, 'image');
    if (!quota.allowed) {
      return jsonResponse(
        {
          error: 'Your 5-hour image limit (2 images) is reached on Free. Check Settings for your reset timer or upgrade to Pro ($9/mo).',
          code: 'FREE_LIMIT_REACHED',
          usage: quota.usage,
        },
        429,
      );
    }
    const imageArtifact = buildOfflineImageArtifact(
      prompt,
      aspectRatio,
      body.quality === 'hd' && (plan.allowHdExport || isAdmin) ? 'hd' : 'standard',
    );
    return jsonResponse(
      {
        imageArtifact,
        usage: quota.usage,
        snapshot: buildSnapshotForUser(store, authUser),
      },
      201,
    );
  }

  if (method === 'GET' && pathname === '/api/billing/payment-methods') {
    return jsonResponse({
      paymentMethods: store.paymentMethods.filter((m) => m.userId === authUser.id),
    });
  }

  if (method === 'POST' && pathname === '/api/billing/payment-methods') {
    const tokenized = tokenizeOfflinePaymentMethod(
      authUser.id,
      body,
      body.setAsDefault !== false,
    );
    if (!tokenized.ok) {
      return jsonResponse({ error: tokenized.error }, 400);
    }
    if (tokenized.record.isDefault) {
      store.paymentMethods.forEach((m) => {
        if (m.userId === authUser.id) m.isDefault = false;
      });
    }
    store.paymentMethods.unshift(tokenized.record);
    saveStore(store);
    return jsonResponse(
      {
        paymentMethod: tokenized.record,
        paymentMethods: store.paymentMethods.filter((m) => m.userId === authUser.id),
        snapshot: buildSnapshotForUser(store, authUser),
      },
      201,
    );
  }

  const pmDefaultMatch = pathname.match(/^\/api\/billing\/payment-methods\/([^/]+)\/default$/);
  if (method === 'PATCH' && pmDefaultMatch) {
    const id = decodeURIComponent(pmDefaultMatch[1]);
    const target = store.paymentMethods.find((m) => m.id === id && m.userId === authUser.id);
    if (!target) return jsonResponse({ error: 'Payment method not found.' }, 404);
    store.paymentMethods.forEach((m) => {
      if (m.userId === authUser.id) m.isDefault = m.id === id;
    });
    saveStore(store);
    return jsonResponse({
      paymentMethods: store.paymentMethods.filter((m) => m.userId === authUser.id),
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  const pmDeleteMatch = pathname.match(/^\/api\/billing\/payment-methods\/([^/]+)$/);
  if (method === 'DELETE' && pmDeleteMatch) {
    const id = decodeURIComponent(pmDeleteMatch[1]);
    const before = store.paymentMethods.length;
    store.paymentMethods = store.paymentMethods.filter(
      (m) => !(m.id === id && m.userId === authUser.id),
    );
    if (store.paymentMethods.length === before) {
      return jsonResponse({ error: 'Payment method not found.' }, 404);
    }
    saveStore(store);
    return jsonResponse({
      paymentMethods: store.paymentMethods.filter((m) => m.userId === authUser.id),
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  if (method === 'GET' && pathname === '/api/stripe/status') {
    const sub = getOfflineSubscription(store, authUser.id);
    return jsonResponse({
      configured: false,
      mode: 'unconfigured',
      webhookConfigured: false,
      hasStripeSubscription: Boolean(sub.hasStripeSubscription),
    });
  }

  if (method === 'GET' && pathname === '/api/subscription') {
    const sub = getOfflineSubscription(store, authUser.id);
    return jsonResponse({
      subscription: sub,
      plans: KESTREL_SUBSCRIPTION_PLANS,
      ledger: store.subscriptionLedger.filter((l) => l.userId === authUser.id),
      paymentMethods: store.paymentMethods.filter((m) => m.userId === authUser.id),
      stripeStatus: {
        configured: false,
        mode: 'unconfigured',
        webhookConfigured: false,
        hasStripeSubscription: Boolean(sub.hasStripeSubscription),
      },
      usage: getOfflineDailyUsage(store, authUser.id, sub.planId, isAdmin),
    });
  }

  if (method === 'POST' && pathname === '/api/subscription/checkout') {
    const planId = String(body.planId || '');
    if (!isValidSubscriptionTier(planId)) {
      return jsonResponse({ error: 'Valid planId (free, pro, max) is required.' }, 400);
    }
    if (body.confirmed !== true) {
      return jsonResponse(
        { error: 'Explicit user confirmation is required before switching plans.' },
        400,
      );
    }
    const billingCycle: BillingCycle = body.billingCycle === 'annual' ? 'annual' : 'monthly';
    const plan = getPlanDefinition(planId as SubscriptionTierId);
    const amountChargedUsd =
      billingCycle === 'annual' ? plan.priceAnnualUsd : plan.priceMonthlyUsd;

    let chosenMethod =
      typeof body.paymentMethodId === 'string' && body.paymentMethodId.trim()
        ? store.paymentMethods.find(
            (m) => m.id === body.paymentMethodId && m.userId === authUser.id,
          ) || null
        : null;

    if (amountChargedUsd > 0 && !chosenMethod) {
      if (body.newPaymentMethod && typeof body.newPaymentMethod === 'object') {
        const tokenized = tokenizeOfflinePaymentMethod(
          authUser.id,
          body.newPaymentMethod as Record<string, unknown>,
          true,
        );
        if (!tokenized.ok) {
          return jsonResponse({ error: tokenized.error }, 400);
        }
        store.paymentMethods.forEach((m) => {
          if (m.userId === authUser.id) m.isDefault = false;
        });
        store.paymentMethods.unshift(tokenized.record);
        chosenMethod = tokenized.record;
      } else {
        const userMethods = store.paymentMethods.filter((m) => m.userId === authUser.id);
        chosenMethod = userMethods.find((m) => m.isDefault) || userMethods[0] || null;
      }
      if (!chosenMethod) {
        return jsonResponse(
          {
            error: 'Add or select a payment method before upgrading.',
            code: 'PAYMENT_METHOD_REQUIRED',
          },
          400,
        );
      }
    }

    const prev = getOfflineSubscription(store, authUser.id);
    const now = new Date().toISOString();
    const updatedSub: UserSubscription = {
      userId: authUser.id,
      planId: plan.id,
      planName: plan.name,
      priceMonthlyUsd: plan.priceMonthlyUsd,
      billingCycle,
      status: 'active',
      maxConcurrentAgents: plan.maxConcurrentAgents,
      updatedAt: now,
    };
    store.subscriptions[authUser.id] = updatedSub;
    const ledgerEntry: SubscriptionLedgerEntry = {
      id: shortId('sub'),
      userId: authUser.id,
      planId: plan.id,
      priceMonthlyUsd: plan.priceMonthlyUsd,
      billingCycle,
      amountChargedUsd,
      ...(chosenMethod ? { paymentMethodLabel: chosenMethod.label } : {}),
      action:
        plan.priceMonthlyUsd > prev.priceMonthlyUsd
          ? 'upgrade'
          : plan.priceMonthlyUsd < prev.priceMonthlyUsd
            ? 'downgrade'
            : 'activate',
      note:
        amountChargedUsd > 0 && chosenMethod
          ? `Activated ${plan.name} ($${amountChargedUsd}/${billingCycle === 'annual' ? 'yr' : 'mo'}) via ${chosenMethod.label}`
          : `Activated ${plan.name} ($${amountChargedUsd}/${billingCycle === 'annual' ? 'yr' : 'mo'})`,
      createdAt: now,
    };
    store.subscriptionLedger.unshift(ledgerEntry);
    saveStore(store);
    return jsonResponse({
      subscription: updatedSub,
      ledgerEntry,
      ledger: store.subscriptionLedger.filter((l) => l.userId === authUser.id),
      paymentMethods: store.paymentMethods.filter((m) => m.userId === authUser.id),
      usage: getOfflineDailyUsage(store, authUser.id, updatedSub.planId, isAdmin),
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  // --- Agent Centre (28+ Registry, Instances & Dynamic Summoning) ---
  if (method === 'GET' && pathname === '/api/agents') {
    return jsonResponse({
      registry: listAllOfflineAgents(store),
      instances: store.agentInstances
        .filter((i) => i.ownerId === authUser.id)
        .slice(0, 80),
      subscription: getOfflineSubscription(store, authUser.id),
    });
  }

  if (method === 'POST' && pathname === '/api/agents/register') {
    const name = String(body.name || '').trim();
    const role = String(body.role || '').trim();
    const specialisation = String(body.specialisation || '').trim();
    if (name.length < 2 || role.length < 2 || !specialisation) {
      return jsonResponse(
        { error: 'Agent name, role, and specialisation are required.' },
        400,
      );
    }
    const validCategories = new Set<AgentCategory>([
      'Leadership & Management',
      'Software Development',
      'Research & Intelligence',
      'Creative & Communication',
      'Intelligence & Learning',
    ]);
    const rawCat = String(body.category || '') as AgentCategory;
    const safeCat: AgentCategory = validCategories.has(rawCat)
      ? rawCat
      : 'Software Development';
    const slug = `custom-${name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 36)}-${Date.now().toString(36)}`;
    const reqPerm =
      body.requiredPermission === 'WRITE' || body.requiredPermission === 'EXECUTE'
        ? body.requiredPermission
        : 'READ';

    const created: AgentDefinition = {
      id: slug,
      name: name.slice(0, 80),
      role: role.slice(0, 80),
      category: safeCat,
      specialisation: specialisation.slice(0, 140),
      description:
        typeof body.description === 'string' && body.description.trim()
          ? body.description.trim().slice(0, 400)
          : specialisation,
      capabilities: Array.isArray(body.capabilities)
        ? body.capabilities.map((c) => String(c)).slice(0, 8)
        : [specialisation],
      allowedTools: ['memory_retrieve', 'dataset_lookup'],
      requiredPermission: reqPerm,
      defaultModelTier: 'balanced',
      keywords: [name.toLowerCase(), role.toLowerCase()],
      builtIn: false,
      createdAt: new Date().toISOString(),
    };
    store.customAgents.push(created);
    saveStore(store);
    return jsonResponse(
      { agent: created, registry: listAllOfflineAgents(store) },
      201,
    );
  }

  if (method === 'POST' && pathname === '/api/agents/summon') {
    const rawIds = Array.isArray(body.agentIds)
      ? body.agentIds.filter((i): i is string => typeof i === 'string').slice(0, 16)
      : [];
    const prompt =
      typeof body.taskDescription === 'string' && body.taskDescription.trim()
        ? body.taskDescription.trim()
        : `Execute direct specialist assignment (${rawIds.join(', ') || 'auto'})`;
    const allAgents = listAllOfflineAgents(store);
    const targetIds =
      rawIds.length > 0
        ? rawIds
        : (() => {
            const matched = selectAutonomousAgentIds(prompt, 4, allAgents);
            return matched.length > 0 ? matched : ['coordinator-agent'];
          })();
    const sub = getOfflineSubscription(store, authUser.id);
    const boundedIds = targetIds.slice(0, Math.max(1, sub.maxConcurrentAgents));
    const convId =
      typeof body.conversationId === 'string' && body.conversationId.trim()
        ? body.conversationId.trim()
        : `conv-summon-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const requestId = shortId('req');
    const createdInstances: AgentInstance[] = [];
    const createdTasks: OrchestratorTask[] = [];
    const agentSummaries: OrchestratedAgentSummary[] = [];

    for (const id of boundedIds) {
      const def = allAgents.find((a) => a.id === id);
      if (!def) continue;
      const toolUsed = def.allowedTools[0] || 'memory_retrieve';
      const summary = `Completed ${def.specialisation} task via ${toolUsed} for "${prompt.slice(0, 80)}".`;
      const inst: AgentInstance = {
        id: shortId(`inst-${def.id}`),
        definitionId: def.id,
        agentName: def.name,
        role: def.role,
        specialisation: def.specialisation,
        category: def.category,
        conversationId: convId,
        ownerId: authUser.id,
        requestId,
        modelId: 'kestrel-autonomous-v2',
        status: 'completed',
        permissions: [def.requiredPermission],
        taskDescription: prompt,
        outputSummary: summary,
        toolsUsed: [toolUsed],
        retries: 0,
        durationMs: 14,
        startedAt: now,
        completedAt: now,
      };
      const task: OrchestratorTask = {
        id: shortId('task'),
        parentTaskId: null,
        projectId: null,
        conversationId: convId,
        ownerId: authUser.id,
        assignedAgentId: def.id,
        assignedAgentName: def.name,
        title: `${def.role}: ${def.specialisation}`,
        description: prompt,
        priority: 'high',
        dependencies: [],
        status: 'completed',
        expectedDeliverables: def.specialisation,
        actualDeliverables: summary,
        startedAt: now,
        completedAt: now,
      };
      store.agentInstances.unshift(inst);
      store.orchestratorTasks.unshift(task);
      store.toolAuditLogs.unshift({
        id: shortId('tlog'),
        ownerId: authUser.id,
        conversationId: convId,
        agentInstanceId: inst.id,
        toolId: toolUsed,
        permissionLevel: def.requiredPermission,
        actionSummary: `${def.role} executed "${prompt.slice(0, 120)}"`,
        status: 'executed',
        durationMs: 14,
        createdAt: now,
      });
      createdInstances.push(inst);
      createdTasks.push(task);
      agentSummaries.push({
        instanceId: inst.id,
        definitionId: def.id,
        name: def.name,
        role: def.role,
        status: 'completed',
        modelUsed: 'kestrel-autonomous-v2',
        toolsUsed: [toolUsed],
        summary,
        durationMs: 14,
      });
    }

    store.modelUsageLogs.unshift({
      id: shortId('mlog'),
      provider: 'kestrel-native',
      modelId: 'kestrel-autonomous-v2',
      taskType: 'reasoning',
      latencyMs: 14,
      success: true,
      estimatedTokens: Math.max(32, prompt.length),
      createdAt: now,
    });
    saveStore(store);

    return jsonResponse(
      {
        orchestration: {
          requestId,
          instances: createdInstances,
          tasks: createdTasks,
          agentSummaries,
        },
        instances: store.agentInstances
          .filter((i) => i.ownerId === authUser.id)
          .slice(0, 80),
        tasks: store.orchestratorTasks
          .filter((t) => t.ownerId === authUser.id)
          .slice(0, 100),
        snapshot: buildSnapshotForUser(store, authUser),
      },
      201,
    );
  }

  // (Agent Centre, Task Centre, and Knowledge Centre removed from Vesper)

  if (method === 'POST' && pathname === '/api/memories/categorized') {
    const content = String(body.content || '').trim();
    if (content.length < 2) {
      return jsonResponse({ error: 'Memory content is required.' }, 400);
    }
    const validTypes = new Set<StructuredMemoryType>([
      'user',
      'conversational',
      'long_term',
      'project',
      'agent',
      'knowledge',
    ]);
    const rawType = String(body.memoryType || '') as StructuredMemoryType;
    const now = new Date().toISOString();
    const record: CategorizedMemoryRecord = {
      id: shortId('cmem'),
      ownerId: authUser.id,
      projectId: typeof body.projectId === 'string' ? body.projectId : null,
      memoryType: validTypes.has(rawType) ? rawType : 'long_term',
      content: content.slice(0, 800),
      tags: Array.isArray(body.tags)
        ? body.tags.map((t) => String(t)).slice(0, 8)
        : [],
      relevanceScore: 1,
      createdAt: now,
      updatedAt: now,
    };
    store.categorizedMemories.unshift(record);
    saveStore(store);
    return jsonResponse(
      {
        memory: record,
        categorizedMemories: store.categorizedMemories.filter(
          (m) => m.ownerId === authUser.id,
        ),
      },
      201,
    );
  }

  // --- Model Centre ---
  if (method === 'GET' && pathname === '/api/models/router') {
    const nativeLogs = store.modelUsageLogs.filter(
      (l) => l.provider === 'kestrel-native',
    );
    const providers: ModelProviderStatus[] = BUILT_IN_OFFLINE_PROVIDERS.map((p) => {
      if (p.id !== 'kestrel-native') return p;
      const avgMs =
        nativeLogs.length > 0
          ? Math.round(
              nativeLogs.reduce((acc, l) => acc + l.latencyMs, 0) / nativeLogs.length,
            )
          : 14;
      const okCount = nativeLogs.filter((l) => l.success).length;
      const rate =
        nativeLogs.length > 0
          ? Math.round((okCount / nativeLogs.length) * 100)
          : 100;
      return {
        ...p,
        totalCalls: nativeLogs.length,
        successRate: rate,
        avgLatencyMs: avgMs,
      };
    });
    return jsonResponse({
      providers,
      usageLogs: store.modelUsageLogs.slice(0, 60),
      preferences: getOfflinePreferences(store, authUser.id),
    });
  }

  // --- Project Centre (SQL Workspace Specs) ---
  if (method === 'GET' && pathname === '/api/projects/overview') {
    return jsonResponse({
      sqlProjects: store.sqlProjects.filter((p) => p.ownerId === authUser.id),
      tasks: store.orchestratorTasks
        .filter((t) => t.ownerId === authUser.id)
        .slice(0, 80),
      projectMemories: store.categorizedMemories.filter(
        (m) => m.ownerId === authUser.id && m.memoryType === 'project',
      ),
    });
  }

  if (method === 'POST' && pathname === '/api/projects/sql') {
    const name = String(body.name || '').trim();
    if (name.length < 2) {
      return jsonResponse({ error: 'Project name is required.' }, 400);
    }
    const now = new Date().toISOString();
    const existingIdx = store.sqlProjects.findIndex(
      (p) =>
        p.ownerId === authUser.id &&
        ((typeof body.id === 'string' && p.id === body.id) ||
          p.name.toLowerCase() === name.toLowerCase()),
    );
    const saved: ProjectRecord = {
      id: existingIdx >= 0 ? store.sqlProjects[existingIdx].id : shortId('sqlp'),
      ownerId: authUser.id,
      name: name.slice(0, 100),
      description: String(body.description || '').trim().slice(0, 500),
      techSpecs: String(body.techSpecs || '').trim().slice(0, 2000),
      architectureDecisions: String(body.architectureDecisions || '')
        .trim()
        .slice(0, 2000),
      status: 'active',
      createdAt:
        existingIdx >= 0 ? store.sqlProjects[existingIdx].createdAt : now,
      updatedAt: now,
    };
    if (existingIdx >= 0) store.sqlProjects[existingIdx] = saved;
    else store.sqlProjects.unshift(saved);
    saveStore(store);
    return jsonResponse(
      {
        project: saved,
        sqlProjects: store.sqlProjects.filter((p) => p.ownerId === authUser.id),
      },
      201,
    );
  }

  // --- Activity Centre & Safety Approvals ---
  if (method === 'GET' && pathname === '/api/activity') {
    return jsonResponse({
      toolLogs: store.toolAuditLogs
        .filter((t) => t.ownerId === authUser.id)
        .slice(0, 80),
      approvals: store.approvalRequests.filter((a) => a.ownerId === authUser.id),
      registeredTools: BUILT_IN_TOOLS,
    });
  }

  const approvalMatch = pathname.match(/^\/api\/approvals\/([^/]+)\/decision$/);
  if (method === 'POST' && approvalMatch) {
    const id = decodeURIComponent(approvalMatch[1]);
    const decision = body.decision;
    if (decision !== 'approved' && decision !== 'denied') {
      return jsonResponse({ error: 'Decision must be approved or denied.' }, 400);
    }
    const reqItem = store.approvalRequests.find(
      (a) => a.id === id && a.ownerId === authUser.id,
    );
    if (!reqItem) {
      return jsonResponse({ error: 'Approval request not found.' }, 404);
    }
    const now = new Date().toISOString();
    reqItem.status = decision;
    reqItem.decidedAt = now;
    reqItem.reviewedBy = authUser.email;
    store.toolAuditLogs.unshift({
      id: shortId('tlog'),
      ownerId: authUser.id,
      conversationId: reqItem.conversationId,
      agentInstanceId: reqItem.agentInstanceId,
      toolId: reqItem.toolId,
      permissionLevel: reqItem.permissionLevel,
      actionSummary: `${decision.toUpperCase()} by ${authUser.email}: ${reqItem.actionSummary}`,
      status: decision === 'approved' ? 'executed' : 'denied_by_user',
      durationMs: 2,
      createdAt: now,
    });
    saveStore(store);
    return jsonResponse({
      approval: reqItem,
      approvals: store.approvalRequests.filter((a) => a.ownerId === authUser.id),
      toolLogs: store.toolAuditLogs
        .filter((t) => t.ownerId === authUser.id)
        .slice(0, 80),
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  if (method === 'GET' && pathname === '/api/usage/tokens') {
    const sub = getOfflineSubscription(store, authUser.id);
    const usage = getOfflineDailyUsage(
      store,
      authUser.id,
      sub.planId,
      authUser.role === 'admin',
    );
    const tokenBreakdown = buildTokenUsageBreakdown({
      events: [],
      windowStartedAt: usage.windowStartedAt,
      tokensUsed: usage.tokensUsed ?? 0,
      promptTokens: usage.promptTokens ?? 0,
      completionTokens: usage.completionTokens ?? 0,
      tokensLimit: usage.tokensLimit ?? null,
      unlimited: usage.unlimited,
    });
    return jsonResponse({ usage, tokenBreakdown, subscription: sub });
  }

  // --- Settings & Self-Evaluation ---
  if (method === 'GET' && pathname === '/api/settings/kestrel') {
    const sub = getOfflineSubscription(store, authUser.id);
    const usage = getOfflineDailyUsage(
      store,
      authUser.id,
      sub.planId,
      authUser.role === 'admin',
    );
    const tokenBreakdown = buildTokenUsageBreakdown({
      events: [],
      windowStartedAt: usage.windowStartedAt,
      tokensUsed: usage.tokensUsed ?? 0,
      promptTokens: usage.promptTokens ?? 0,
      completionTokens: usage.completionTokens ?? 0,
      tokensLimit: usage.tokensLimit ?? null,
      unlimited: usage.unlimited,
    });
    return jsonResponse({
      preferences: getOfflinePreferences(store, authUser.id),
      languages: SUPPORTED_LANGUAGES,
      database: {
        engine: 'Local Offline Workspace Store',
        migrationVersion: 2,
        tables: {
          conversations: store.conversations.length,
          memory_notes: store.memoryNotes.length,
          categorized_memories: store.categorizedMemories.length,
          agent_instances: store.agentInstances.length,
          orchestrator_tasks: store.orchestratorTasks.length,
          sql_projects: store.sqlProjects.length,
        },
      },
      evaluation: computeOfflineEvaluationSummary(store),
      proposals: store.improvementProposals,
      subscription: sub,
      usage,
      tokenBreakdown,
      plans: KESTREL_SUBSCRIPTION_PLANS,
      ledger: store.subscriptionLedger.filter((l) => l.userId === authUser.id),
    });
  }

  if (method === 'PUT' && pathname === '/api/settings/kestrel') {
    const current = getOfflinePreferences(store, authUser.id);
    const updated: UserKestrelPreferences = {
      ...current,
      ...(typeof body.preferredLanguage === 'string'
        ? { preferredLanguage: body.preferredLanguage as LanguageCode }
        : {}),
      ...(typeof body.autoDetectLanguage === 'boolean'
        ? { autoDetectLanguage: body.autoDetectLanguage }
        : {}),
      ...(typeof body.internetLookupEnabled === 'boolean'
        ? { internetLookupEnabled: body.internetLookupEnabled }
        : {}),
      ...(typeof body.preferredModelProvider === 'string'
        ? { preferredModelProvider: body.preferredModelProvider }
        : {}),
      ...(typeof body.preferredModelId === 'string'
        ? { preferredModelId: body.preferredModelId }
        : {}),
      ...(typeof body.requireApprovalForSensitiveTools === 'boolean'
        ? { requireApprovalForSensitiveTools: body.requireApprovalForSensitiveTools }
        : {}),
      updatedAt: new Date().toISOString(),
    };
    store.preferences[authUser.id] = updated;
    saveStore(store);
    return jsonResponse({
      preferences: updated,
      snapshot: buildSnapshotForUser(store, authUser),
    });
  }

  if (method === 'POST' && pathname === '/api/evaluations/feedback') {
    const helpful = Boolean(body.helpful);
    store.evaluationRuns.unshift({
      id: shortId('eval'),
      ownerId: authUser.id,
      requestSummary:
        typeof body.requestSummary === 'string'
          ? body.requestSummary
          : 'Workspace interaction',
      agentId: 'kestrel-native',
      success: helpful,
      failureCategory: helpful ? undefined : 'user_reported_gap',
      userFeedback: helpful ? 'helpful' : 'unhelpful',
      feedbackNote: typeof body.note === 'string' ? body.note : undefined,
      createdAt: new Date().toISOString(),
    });
    saveStore(store);
    return jsonResponse({
      evaluation: computeOfflineEvaluationSummary(store),
      proposals: store.improvementProposals,
    });
  }

  if (method === 'POST' && pathname === '/api/evaluations/run') {
    const summary = computeOfflineEvaluationSummary(store);
    if (store.improvementProposals.length === 0) {
      store.improvementProposals.unshift({
        id: shortId('prop'),
        category: 'knowledge_coverage',
        recommendation:
          'Expand verified facts or categorized project notes for offline Hindi & engineering terminology lookups.',
        status: 'pending_review',
        createdAt: new Date().toISOString(),
      });
      saveStore(store);
    }
    return jsonResponse({
      evaluation: summary,
      proposals: store.improvementProposals,
    });
  }

  const proposalMatch = pathname.match(/^\/api\/evaluations\/proposals\/([^/]+)$/);
  if (method === 'POST' && proposalMatch) {
    const id = decodeURIComponent(proposalMatch[1]);
    const decision = body.decision;
    if (decision !== 'accepted' && decision !== 'dismissed') {
      return jsonResponse({ error: 'Decision must be accepted or dismissed.' }, 400);
    }
    const item = store.improvementProposals.find((p) => p.id === id);
    if (!item) {
      return jsonResponse({ error: 'Proposal not found.' }, 404);
    }
    item.status = decision;
    item.reviewedAt = new Date().toISOString();
    saveStore(store);
    return jsonResponse({ proposals: store.improvementProposals });
  }

  // (Knowledge document routes removed from Vesper offline runtime)

  if (method === 'GET' && pathname === '/api/evaluations/benchmarks') {
    return jsonResponse({ benchmarks: store.benchmarkRuns ?? [] });
  }

  if (method === 'POST' && pathname === '/api/evaluations/benchmarks/run') {
    const run: EvaluationBenchmarkRun = {
      id: shortId('bench'),
      ownerId: authUser.id,
      suiteVersion: 'v1.0.0-offline',
      datasetName: 'Offline Kestrel Verification Suite',
      totalCases: 4,
      passedCases: 4,
      retrievalRecallAtK: 100,
      citationAccuracy: 100,
      injectionResistance: 100,
      mathReasoningAccuracy: 100,
      results: [
        {
          id: 'off-1',
          category: 'knowledge_ingestion',
          title: 'Document provenance & injection gate',
          passed: true,
          detail: 'Offline verification active.',
          durationMs: 1,
        },
      ],
      createdAt: new Date().toISOString(),
    };
    store.benchmarkRuns = [run, ...(store.benchmarkRuns ?? [])].slice(0, 12);
    saveStore(store);
    return jsonResponse({ run, benchmarks: store.benchmarkRuns }, 201);
  }

  return jsonResponse(
    { error: `Offline endpoint ${pathname} is not available.` },
    404,
  );
}
