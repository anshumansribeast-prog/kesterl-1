import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AdminAccessOverview,
  AdminAccessRequest,
  AdminInviteSummary,
  AdminRosterEntry,
  AssistantStateSnapshot,
  AuthUser,
  ChatMessage,
  Conversation,
  GreetingCategory,
  GreetingQuote,
  MemoryCategory,
  MemoryNote,
  ProjectWebsiteProfile,
  TrainingLogEntry,
  TrainingLoopState,
  VerifiedFact,
  WebsiteAuditReport,
} from '../src/types/assistant.ts';
import { DEFAULT_GREETING_QUOTES } from '../src/utils/greetingsCatalog.ts';
import {
  buildSpecialCodePreview,
  generateSpecialAccessCode,
  hashSpecialCode,
  HEAD_ADMIN_EMAIL,
  INVITE_TTL_MS,
  MAX_INVITE_FAILED_ATTEMPTS,
  verifySpecialCode,
} from './adminAccess.ts';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  getFirebaseProjectId,
  hashPassword,
  verifyPassword,
} from './auth.ts';
import {
  getDailyUsage,
  getUserPreferences,
  getUserSubscription,
} from './sqliteDb.ts';
import { createDefaultProjectProfiles } from './websiteAuditor.ts';
import { toVerifiedFactsFromMaxPack } from './maxKnowledgePack.ts';
import { generateSemanticConversationTitle } from './core/titleGenerator.ts';

export interface UserRecord {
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

export interface PersistedAdminInvite {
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

interface PersistedStore {
  users: UserRecord[];
  adminPasscodeHash?: string;
  adminAccessRequests: AdminAccessRequest[];
  adminInvites: PersistedAdminInvite[];
  conversations: Conversation[];
  memoryNotes: MemoryNote[];
  greetingQuotes: GreetingQuote[];
  projectProfiles: ProjectWebsiteProfile[];
  verifiedFacts: VerifiedFact[];
  trainingState: TrainingLoopState;
}

export function createDefaultTrainingState(): TrainingLoopState {
  return {
    status: 'idle',
    autoRun: true,
    intervalSeconds: 45,
    customTopics: [],
    cyclesCompleted: 0,
    factsAddedCount: 0,
    factsUpdatedCount: 0,
    lastError: null,
    recentLogs: [],
  };
}

const DATA_DIR = path.resolve(process.env.VESPER_DATA_DIR || path.join(process.cwd(), 'data'));
const STORE_PATH = path.join(DATA_DIR, 'kestrel-store.json');

export const ADMIN_USER_ID = 'admin-owner';

export function getAdminProfile(
  overrides?: Partial<Pick<AuthUser, 'name' | 'email' | 'authProvider'>>,
): AuthUser {
  return {
    id: ADMIN_USER_ID,
    name: overrides?.name || 'Head Admin',
    email: overrides?.email || HEAD_ADMIN_EMAIL,
    role: 'admin',
    adminTier: 'head',
    isHeadAdmin: true,
    authProvider: overrides?.authProvider || 'local',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function createInitialStore(): PersistedStore {
  const now = new Date();
  const minutesAgo = (mins: number) =>
    new Date(now.getTime() - mins * 60_000).toISOString();

  const initialConversation: Conversation = {
    id: 'conv-admin-welcome',
    ownerId: ADMIN_USER_ID,
    title: 'Admin Workspace',
    updatedAt: minutesAgo(10),
    messages: [
      {
        id: 'msg-welcome-1',
        role: 'assistant',
        createdAt: minutesAgo(10),
        content:
          'Welcome to your **Vesper Admin Workspace**.\n\nFrom here you can chat with persistent **Memory Notes**, generate editorial artwork in **Image Studio**, build live interactive websites, manage **Website Audits** for `cosmso.punah.pro` and `semicolon.punah.pro`, customize **Greetings & Verified Facts**, and manage **Team Admin Access**.',
        verificationStatus: 'none',
      },
    ],
  };

  return {
    users: [],
    adminAccessRequests: [],
    adminInvites: [],
    conversations: [initialConversation],
    memoryNotes: [],
    greetingQuotes: [...DEFAULT_GREETING_QUOTES],
    projectProfiles: createDefaultProjectProfiles(ADMIN_USER_ID),
    verifiedFacts: [],
    trainingState: createDefaultTrainingState(),
  };
}

let cachedStore: PersistedStore | null = null;

function ensureLoaded(): PersistedStore {
  if (cachedStore) {
    return cachedStore;
  }
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedStore> & Record<string, unknown>;
      if (parsed && Array.isArray(parsed.conversations)) {
        const cleanStore: PersistedStore = {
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
          conversations: parsed.conversations.map((c) => {
            if (
              c.id === 'conv-admin-welcome' &&
              Array.isArray(c.messages) &&
              c.messages.length === 1 &&
              /training data|External AI & Internet Pipeline|Laptop & Speech Bridge/i.test(
                c.messages[0]?.content || '',
              )
            ) {
              return {
                ...c,
                ownerId: c.ownerId || ADMIN_USER_ID,
                title: 'Admin Workspace',
                messages: [
                  {
                    id: c.messages[0].id || 'msg-welcome-1',
                    role: 'assistant',
                    createdAt: c.messages[0].createdAt || new Date().toISOString(),
                    content:
                      'Welcome to your **Vesper Admin Workspace**.\n\nFrom here you can chat with persistent **Memory Notes**, generate editorial artwork in **Image Studio**, build live interactive websites, manage **Website Audits** for `cosmso.punah.pro` and `semicolon.punah.pro`, customize **Greetings & Verified Facts**, and manage **Team Admin Access**.',
                    verificationStatus: 'none',
                  },
                ],
              };
            }
            return {
              ...c,
              ownerId: c.ownerId || ADMIN_USER_ID,
            };
          }),
          memoryNotes: Array.isArray(parsed.memoryNotes)
            ? parsed.memoryNotes
            : [],
          greetingQuotes:
            Array.isArray(parsed.greetingQuotes) && parsed.greetingQuotes.length > 0
              ? [...parsed.greetingQuotes]
              : [...DEFAULT_GREETING_QUOTES],
          projectProfiles:
            Array.isArray(parsed.projectProfiles) && parsed.projectProfiles.length > 0
              ? [...parsed.projectProfiles]
              : createDefaultProjectProfiles(ADMIN_USER_ID),
          verifiedFacts: (() => {
            const loadedFacts: VerifiedFact[] = Array.isArray(parsed.verifiedFacts)
              ? parsed.verifiedFacts
              : [];
            const byId = new Map(loadedFacts.map((f) => [f.id, f]));
            for (const foundation of toVerifiedFactsFromMaxPack()) {
              const prev = byId.get(foundation.id);
              if (!prev || prev.summary.trim().length < foundation.summary.trim().length) {
                byId.set(foundation.id, {
                  ...foundation,
                  ...(prev?.embedding ? { embedding: prev.embedding } : {}),
                });
              }
            }
            return Array.from(byId.values());
          })(),
          trainingState:
            parsed.trainingState && typeof parsed.trainingState === 'object'
              ? {
                  ...createDefaultTrainingState(),
                  ...parsed.trainingState,
                  status:
                    parsed.trainingState.status === 'stopped' ||
                    parsed.trainingState.autoRun === false
                      ? 'stopped'
                      : 'idle',
                  recentLogs: Array.isArray(parsed.trainingState.recentLogs)
                    ? parsed.trainingState.recentLogs.slice(0, 40)
                    : [],
                  customTopics: Array.isArray(parsed.trainingState.customTopics)
                    ? parsed.trainingState.customTopics.slice(0, 50)
                    : [],
                }
              : createDefaultTrainingState(),
        };

        const existingIds = new Set(cleanStore.greetingQuotes.map((g) => g.id));
        for (const seed of DEFAULT_GREETING_QUOTES) {
          if (!existingIds.has(seed.id)) {
            cleanStore.greetingQuotes.push(seed);
          }
        }

        const existingProjDomains = new Set(
          cleanStore.projectProfiles.map((p) => p.domain.toLowerCase()),
        );
        for (const seed of createDefaultProjectProfiles(ADMIN_USER_ID)) {
          if (!existingProjDomains.has(seed.domain.toLowerCase())) {
            cleanStore.projectProfiles.push(seed);
          }
        }

        const hasLegacyFields =
          'trainingDocs' in parsed ||
          'pipelineSettings' in parsed ||
          'speechState' in parsed ||
          'deviceTelemetry' in parsed ||
          'activityLog' in parsed ||
          'bridgeToken' in parsed;

        cachedStore = cleanStore;
        if (hasLegacyFields) {
          persistStore();
        }
        return cachedStore;
      }
    }
  } catch (err) {
    // Never silently replace an unreadable existing store with an empty one.
    if (fs.existsSync(STORE_PATH)) {
      const detail = err instanceof Error ? err.message : 'Unknown read/parse error';
      throw new Error(`Persistent store could not be loaded at ${STORE_PATH}: ${detail}. The original file was left untouched.`);
    }
  }
  cachedStore = createInitialStore();
  persistStore();
  return cachedStore;
}

let pendingPersistTimer: NodeJS.Timeout | null = null;
let persistInFlight = false;
let persistDirtyAfterInFlight = false;

export function persistStore(): void {
  if (!cachedStore) return;
  if (pendingPersistTimer) {
    clearTimeout(pendingPersistTimer);
    pendingPersistTimer = null;
  }
  persistDirtyAfterInFlight = false;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  // Same-directory temp + rename prevents crashes from leaving a partial JSON file.
  const tempPath = `${STORE_PATH}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify(cachedStore), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tempPath, STORE_PATH);
  } catch (err) {
    try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch { /* keep original error */ }
    throw err;
  }
}

async function flushDeferredStoreAsync(): Promise<void> {
  if (!cachedStore) return;
  if (persistInFlight) {
    persistDirtyAfterInFlight = true;
    return;
  }
  persistInFlight = true;
  const snapshotJson = JSON.stringify(cachedStore);
  const tempPath = `${STORE_PATH}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    await fs.promises.writeFile(tempPath, snapshotJson, { encoding: 'utf8', mode: 0o600 });
    await fs.promises.rename(tempPath, STORE_PATH);
  } catch {
    try {
      await fs.promises.unlink(tempPath);
    } catch {
      // Ignore cleanup error
    }
  } finally {
    persistInFlight = false;
    if (persistDirtyAfterInFlight) {
      persistDirtyAfterInFlight = false;
      void flushDeferredStoreAsync();
    }
  }
}

export function persistStoreDeferred(delayMs = 150): void {
  if (!cachedStore) return;
  if (pendingPersistTimer) {
    clearTimeout(pendingPersistTimer);
  }
  pendingPersistTimer = setTimeout(() => {
    pendingPersistTimer = null;
    void flushDeferredStoreAsync();
  }, Math.max(25, delayMs));
  if (typeof pendingPersistTimer.unref === 'function') {
    pendingPersistTimer.unref();
  }
}

export function flushPendingStoreWritesSync(): void {
  if (pendingPersistTimer || persistDirtyAfterInFlight) {
    persistStore();
  }
}

export function getStore(): PersistedStore {
  return ensureLoaded();
}

export function findUserByEmail(email: string): UserRecord | undefined {
  const store = ensureLoaded();
  const normalized = email.trim().toLowerCase();
  return store.users.find((u) => u.email.toLowerCase() === normalized);
}

export function findUserById(id: string): UserRecord | undefined {
  const store = ensureLoaded();
  return store.users.find((u) => u.id === id);
}

export function createUserAccount(
  name: string,
  email: string,
  passwordHash: string,
): AuthUser {
  const store = ensureLoaded();
  const now = new Date().toISOString();
  const user: UserRecord = {
    id: `usr-${crypto.randomUUID().slice(0, 10)}`,
    name,
    email: email.trim().toLowerCase(),
    passwordHash,
    role: 'user',
    authProvider: 'local',
    createdAt: now,
  };
  store.users.push(user);

  // Start each newly created account with a clean, empty conversation workspace
  store.conversations.unshift({
    id: `conv-${crypto.randomUUID().slice(0, 8)}`,
    ownerId: user.id,
    title: 'New Chat',
    updatedAt: now,
    messages: [],
  });

  persistStore();
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: 'user',
    authProvider: 'local',
    createdAt: user.createdAt,
  };
}

export function createGuestAccount(): AuthUser {
  const store = ensureLoaded();
  const now = new Date().toISOString();
  const guestSuffix = crypto.randomUUID().slice(0, 8);
  const user: UserRecord = {
    id: `usr-guest-${guestSuffix}`,
    name: 'Free Chat Guest',
    email: `free-chat-${guestSuffix}@guest.kestrel.local`,
    passwordHash: '',
    role: 'user',
    isGuest: true,
    authProvider: 'local',
    createdAt: now,
  };
  store.users.push(user);

  store.conversations.unshift({
    id: `conv-${crypto.randomUUID().slice(0, 8)}`,
    ownerId: user.id,
    title: 'New Chat',
    updatedAt: now,
    messages: [],
  });

  persistStore();
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: 'user',
    isGuest: true,
    authProvider: 'local',
    createdAt: user.createdAt,
  };
}

export function upsertFirebaseUserAccount(input: {
  uid: string;
  name: string;
  email: string;
}): AuthUser {
  const store = ensureLoaded();
  const normalizedEmail = input.email.trim().toLowerCase();

  if (normalizedEmail === BOOTSTRAPPED_ADMIN_EMAIL) {
    return getAdminProfile({
      name: input.name || 'Administrator',
      email: normalizedEmail,
      authProvider: 'firebase',
    });
  }

  let existing = store.users.find(
    (u) => u.id === input.uid || u.email.toLowerCase() === normalizedEmail,
  );
  const now = new Date().toISOString();

  if (!existing) {
    existing = {
      id: input.uid,
      name: input.name,
      email: normalizedEmail,
      passwordHash: '',
      role: 'user',
      authProvider: 'firebase',
      createdAt: now,
    };
    store.users.push(existing);

    store.conversations.unshift({
      id: `conv-${crypto.randomUUID().slice(0, 8)}`,
      ownerId: existing.id,
      title: 'New Chat',
      updatedAt: now,
      messages: [],
    });
    persistStore();
  } else if (existing.name !== input.name || existing.authProvider !== 'firebase') {
    existing.name = input.name;
    existing.authProvider = 'firebase';
    persistStore();
  }

  return {
    id: existing.id,
    name: existing.name,
    email: existing.email,
    role: existing.role === 'admin' ? 'admin' : 'user',
    ...(existing.role === 'admin'
      ? {
          adminTier: existing.adminTier || 'granted',
          isHeadAdmin: existing.adminTier === 'head',
        }
      : {}),
    authProvider: 'firebase',
    createdAt: existing.createdAt,
  };
}

export function getAdminAuthStatus(): {
  adminConfiguredViaEnv: boolean;
  adminClaimed: boolean;
  firebaseEnabled: boolean;
  headAdminEmail: string;
  trainingActive: boolean;
  verifiedFactsCount: number;
  totalRagDocs: number;
  totalSpecialistAgents: number;
} {
  const store = ensureLoaded();
  const envConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
  let liveRagDocs = 0;
  try {
    // Dynamic import avoids circular dependency during test bootstrap
    const sqlite = (globalThis as unknown as { __kestrelRagDocCount?: () => number }).__kestrelRagDocCount;
    if (typeof sqlite === 'function') {
      liveRagDocs = sqlite();
    }
  } catch {
    liveRagDocs = 0;
  }
  return {
    adminConfiguredViaEnv: envConfigured,
    adminClaimed: envConfigured || Boolean(store.adminPasscodeHash),
    firebaseEnabled: Boolean(getFirebaseProjectId()),
    headAdminEmail: HEAD_ADMIN_EMAIL,
    trainingActive: store.trainingState?.status === 'running',
    verifiedFactsCount: store.verifiedFacts?.length ?? 0,
    totalRagDocs: liveRagDocs,
    totalSpecialistAgents: 28,
  };
}

export function claimAdminPasscode(passwordHash: string): boolean {
  const store = ensureLoaded();
  if (process.env.ADMIN_PASSCODE?.trim() || store.adminPasscodeHash) {
    return false;
  }
  store.adminPasscodeHash = passwordHash;
  persistStore();
  return true;
}

export function getAdminPasscodeHash(): string | undefined {
  return ensureLoaded().adminPasscodeHash;
}

function stripEmbeddingsFromFact(fact: VerifiedFact): VerifiedFact {
  return {
    id: fact.id,
    topic: fact.topic,
    summary: fact.summary,
    category: fact.category,
    sourceUrls: fact.sourceUrls,
    sourceTitles: fact.sourceTitles,
    confidence: fact.confidence,
    verifiedAt: fact.verifiedAt,
    updatedAt: fact.updatedAt,
  };
}

export function getSnapshotForUser(
  user: AuthUser,
  options?: { compact?: boolean },
): AssistantStateSnapshot {
  const store = ensureLoaded();
  const compact = options?.compact === true;
  const userConversations = store.conversations.filter(
    (c) => c.ownerId === user.id,
  );
  const userMemoryNotes = store.memoryNotes.filter(
    (m) => m.ownerId === user.id,
  );
  const publicFacts = compact
    ? undefined
    : store.verifiedFacts.slice(0, 200).map(stripEmbeddingsFromFact);
  const publicGreetings = compact
    ? undefined
    : store.greetingQuotes.slice(0, 60);

  const subscription = getUserSubscription(user.id);
  const preferences = getUserPreferences(user.id);
  const usage = getDailyUsage(user.id, subscription.planId, user.role === 'admin');
  const enrichedUser: AuthUser = {
    ...user,
    subscription,
  };

  if (user.role === 'admin') {
    return {
      user: enrichedUser,
      conversations: userConversations,
      memoryNotes: userMemoryNotes,
      ...(publicGreetings ? { greetingQuotes: publicGreetings } : {}),
      ...(publicFacts ? { verifiedFacts: publicFacts } : {}),
      projectProfiles: store.projectProfiles,
      trainingState: {
        ...store.trainingState,
        recentLogs: store.trainingState.recentLogs.slice(0, 30),
      },
      adminCount: getAdminAccessOverview().totalAdminsCount,
      subscription,
      usage,
      preferences,
    };
  }

  const latestReq = store.adminAccessRequests.find(
    (r) => r.requesterEmail.toLowerCase() === user.email.toLowerCase(),
  );

  return {
    user: enrichedUser,
    conversations: userConversations,
    memoryNotes: userMemoryNotes,
    ...(publicGreetings ? { greetingQuotes: publicGreetings } : {}),
    ...(publicFacts ? { verifiedFacts: publicFacts } : {}),
    subscription,
    usage,
    preferences,
    ...(latestReq ? { userAccessRequest: latestReq } : {}),
  };
}

export function listAllVerifiedFacts(): VerifiedFact[] {
  return ensureLoaded().verifiedFacts;
}

export function findVerifiedFactByTopic(topic: string): VerifiedFact | undefined {
  const normalized = topic.trim().toLowerCase();
  return ensureLoaded().verifiedFacts.find(
    (f) => f.topic.trim().toLowerCase() === normalized,
  );
}

export function getTrainingState(): TrainingLoopState {
  const state = ensureLoaded().trainingState;
  return {
    ...state,
    recentLogs: state.recentLogs.slice(0, 30),
  };
}

export function updateTrainingState(
  patch: Partial<TrainingLoopState>,
): TrainingLoopState {
  const store = ensureLoaded();
  store.trainingState = {
    ...store.trainingState,
    ...patch,
    recentLogs: Array.isArray(patch.recentLogs)
      ? patch.recentLogs.slice(0, 40)
      : store.trainingState.recentLogs.slice(0, 40),
    customTopics: Array.isArray(patch.customTopics)
      ? patch.customTopics.slice(0, 50)
      : store.trainingState.customTopics.slice(0, 50),
  };
  persistStore();
  return getTrainingState();
}

export function appendTrainingLog(entry: TrainingLogEntry): TrainingLoopState {
  const store = ensureLoaded();
  store.trainingState.recentLogs = [
    entry,
    ...store.trainingState.recentLogs,
  ].slice(0, 40);
  persistStore();
  return getTrainingState();
}

export function upsertVerifiedFact(fact: VerifiedFact): VerifiedFact {
  const store = ensureLoaded();
  if (!Array.isArray(fact.sourceUrls) || fact.sourceUrls.length === 0) {
    throw new Error('Verified AI database entries require at least one confirmed source URL.');
  }
  const normalizedTopic = fact.topic.trim().toLowerCase();
  const existingIdx = store.verifiedFacts.findIndex(
    (f) => f.id === fact.id || f.topic.trim().toLowerCase() === normalizedTopic,
  );
  if (existingIdx >= 0) {
    store.verifiedFacts.splice(existingIdx, 1);
    store.verifiedFacts.unshift(fact);
  } else {
    store.verifiedFacts.unshift(fact);
  }
  if (store.verifiedFacts.length > 600) {
    store.verifiedFacts = store.verifiedFacts.slice(0, 600);
  }
  persistStore();
  return fact;
}

export function deleteVerifiedFact(id: string): boolean {
  const store = ensureLoaded();
  const before = store.verifiedFacts.length;
  store.verifiedFacts = store.verifiedFacts.filter((f) => f.id !== id);
  if (store.verifiedFacts.length !== before) {
    persistStore();
    return true;
  }
  return false;
}

export function upsertConversationMessage(
  ownerId: string,
  conversationId: string,
  userMessage: ChatMessage,
  assistantMessage: ChatMessage,
): Conversation {
  const store = ensureLoaded();
  let conv = store.conversations.find(
    (c) => c.id === conversationId && c.ownerId === ownerId,
  );
  if (!conv) {
    conv = {
      id: conversationId,
      ownerId,
      title: userMessage.content.trim().slice(0, 48) || 'New Conversation',
      updatedAt: assistantMessage.createdAt,
      messages: [],
    };
    store.conversations.unshift(conv);
  } else if (
    conv.title === 'New Chat' ||
    ((conv.title === 'Admin System Overview' || conv.title === 'Admin Workspace') &&
      conv.messages.length <= 1)
  ) {
    const generatedTitle = generateSemanticConversationTitle({
      userText: userMessage.content,
      intent: assistantMessage.trace?.vesperIntent?.intent,
      artifactTitle: assistantMessage.artifact?.title,
    });
    conv.title = generatedTitle || conv.title;
  }

  conv.messages.push(userMessage, assistantMessage);
  conv.updatedAt = assistantMessage.createdAt;
  store.conversations = [
    conv,
    ...store.conversations.filter((c) => c.id !== conv!.id),
  ];
  persistStoreDeferred();
  return conv;
}

export function rewindConversationMessages(
  ownerId: string,
  conversationId: string,
  keepCount: number,
): Conversation | null {
  const store = ensureLoaded();
  const conv = store.conversations.find(
    (c) => c.id === conversationId && c.ownerId === ownerId,
  );
  if (!conv) return null;
  const safeKeep = Math.max(0, Math.min(conv.messages.length, Math.floor(keepCount)));
  conv.messages = conv.messages.slice(0, safeKeep);
  conv.updatedAt = new Date().toISOString();
  persistStore();
  return conv;
}

export function toggleMessagePin(
  ownerId: string,
  conversationId: string,
  messageId: string,
  pinned?: boolean,
): { conversation: Conversation; message: ChatMessage } | null {
  const store = ensureLoaded();
  const conv = store.conversations.find(
    (c) => c.id === conversationId && c.ownerId === ownerId,
  );
  if (!conv) return null;
  const msg = conv.messages.find((m) => m.id === messageId);
  if (!msg) return null;

  const nextPinned = typeof pinned === 'boolean' ? pinned : !msg.pinned;
  if (nextPinned) {
    msg.pinned = true;
    msg.pinnedAt = new Date().toISOString();
  } else {
    msg.pinned = false;
    delete msg.pinnedAt;
  }
  conv.updatedAt = new Date().toISOString();
  persistStore();
  return { conversation: conv, message: msg };
}

export function removeMessageArtifact(
  ownerId: string,
  conversationId: string,
  messageId: string,
): { conversation: Conversation; message: ChatMessage } | null {
  const store = ensureLoaded();
  const conv = store.conversations.find(
    (c) => c.id === conversationId && c.ownerId === ownerId,
  );
  if (!conv) return null;
  const msg = conv.messages.find((m) => m.id === messageId);
  if (!msg) return null;

  delete msg.artifact;
  conv.updatedAt = new Date().toISOString();
  persistStore();
  return { conversation: conv, message: msg };
}

export function listMemoryNotesForOwner(ownerId: string): MemoryNote[] {
  const store = ensureLoaded();
  return store.memoryNotes.filter((n) => n.ownerId === ownerId);
}

export function createMemoryNote(
  ownerId: string,
  content: string,
  category: MemoryCategory = 'note',
): MemoryNote {
  const store = ensureLoaded();
  const now = new Date().toISOString();
  const note: MemoryNote = {
    id: `mem-${crypto.randomUUID().slice(0, 8)}`,
    ownerId,
    content: content.trim().slice(0, 300),
    category,
    createdAt: now,
    updatedAt: now,
  };
  store.memoryNotes.unshift(note);
  persistStore();
  return note;
}

export function updateMemoryNote(
  ownerId: string,
  noteId: string,
  patch: { content?: string; category?: MemoryCategory },
): MemoryNote | null {
  const store = ensureLoaded();
  const note = store.memoryNotes.find(
    (n) => n.id === noteId && n.ownerId === ownerId,
  );
  if (!note) return null;
  if (typeof patch.content === 'string' && patch.content.trim()) {
    note.content = patch.content.trim().slice(0, 300);
  }
  if (patch.category) {
    note.category = patch.category;
  }
  note.updatedAt = new Date().toISOString();
  persistStore();
  return note;
}

export function deleteMemoryNote(ownerId: string, noteId: string): boolean {
  const store = ensureLoaded();
  const before = store.memoryNotes.length;
  store.memoryNotes = store.memoryNotes.filter(
    (n) => !(n.id === noteId && n.ownerId === ownerId),
  );
  if (store.memoryNotes.length !== before) {
    persistStore();
    return true;
  }
  return false;
}

export function saveAllMemoryNotesForOwner(
  ownerId: string,
  ownerNotes: MemoryNote[],
): void {
  const store = ensureLoaded();
  const others = store.memoryNotes.filter((n) => n.ownerId !== ownerId);
  store.memoryNotes = [...ownerNotes, ...others];
  persistStore();
}

export function listGreetingQuotes(): GreetingQuote[] {
  return ensureLoaded().greetingQuotes;
}

export function createGreetingQuote(input: {
  category: GreetingCategory;
  triggers: string[];
  quoteText: string;
  replyTemplate: string;
  createdByUid?: string;
}): GreetingQuote {
  const store = ensureLoaded();
  const entry: GreetingQuote = {
    id: `greet-${crypto.randomUUID().slice(0, 8)}`,
    category: input.category,
    triggers: input.triggers.slice(0, 16),
    quoteText: input.quoteText.trim().slice(0, 400),
    replyTemplate: input.replyTemplate.trim().slice(0, 600),
    visibility: 'public_greeting',
    createdByUid: input.createdByUid || ADMIN_USER_ID,
    updatedAt: new Date().toISOString(),
  };
  store.greetingQuotes.unshift(entry);
  persistStore();
  return entry;
}

export function deleteGreetingQuote(id: string): boolean {
  const store = ensureLoaded();
  const before = store.greetingQuotes.length;
  store.greetingQuotes = store.greetingQuotes.filter((g) => g.id !== id);
  if (store.greetingQuotes.length !== before) {
    persistStore();
    return true;
  }
  return false;
}

export function listProjectProfiles(): ProjectWebsiteProfile[] {
  return ensureLoaded().projectProfiles;
}

export function upsertProjectProfile(
  profile: ProjectWebsiteProfile,
): ProjectWebsiteProfile {
  const store = ensureLoaded();
  const normalizedDomain = profile.domain.trim().toLowerCase();
  const idx = store.projectProfiles.findIndex(
    (p) => p.id === profile.id || p.domain.toLowerCase() === normalizedDomain,
  );
  if (idx >= 0) {
    const existing = store.projectProfiles[idx];
    const updated: ProjectWebsiteProfile = {
      ...existing,
      ...profile,
      id: existing.id,
      lastAudit: profile.lastAudit ?? existing.lastAudit,
      updatedAt: new Date().toISOString(),
    };
    store.projectProfiles[idx] = updated;
    persistStore();
    return updated;
  }

  const created: ProjectWebsiteProfile = {
    ...profile,
    updatedAt: new Date().toISOString(),
  };
  store.projectProfiles.unshift(created);
  persistStore();
  return created;
}

export function saveProjectAuditReport(
  projectId: string,
  report: WebsiteAuditReport,
): ProjectWebsiteProfile | null {
  const store = ensureLoaded();
  const idx = store.projectProfiles.findIndex((p) => p.id === projectId);
  if (idx < 0) return null;
  store.projectProfiles[idx] = {
    ...store.projectProfiles[idx],
    lastAudit: report,
    updatedAt: new Date().toISOString(),
  };
  persistStore();
  return store.projectProfiles[idx];
}

export function deleteProjectProfile(id: string): boolean {
  const store = ensureLoaded();
  const before = store.projectProfiles.length;
  store.projectProfiles = store.projectProfiles.filter((p) => p.id !== id);
  if (store.projectProfiles.length !== before) {
    persistStore();
    return true;
  }
  return false;
}

export function submitAdminAccessRequest(input: {
  requesterUid?: string;
  requesterName: string;
  requesterEmail: string;
  reason: string;
}): AdminAccessRequest {
  const store = ensureLoaded();
  const normalizedEmail = input.requesterEmail.trim().toLowerCase();
  const now = new Date().toISOString();

  const existing = store.adminAccessRequests.find(
    (r) => r.requesterEmail.toLowerCase() === normalizedEmail && r.status === 'pending',
  );
  if (existing) {
    existing.requesterName = input.requesterName.trim().slice(0, 80) || existing.requesterName;
    existing.reason = input.reason.trim().slice(0, 500) || existing.reason;
    existing.updatedAt = now;
    persistStore();
    return existing;
  }

  const created: AdminAccessRequest = {
    id: `req-${crypto.randomUUID().slice(0, 8)}`,
    ...(input.requesterUid ? { requesterUid: input.requesterUid } : {}),
    requesterName: input.requesterName.trim().slice(0, 80) || normalizedEmail.split('@')[0] || 'User',
    requesterEmail: normalizedEmail,
    reason: input.reason.trim().slice(0, 500) || 'Requesting Vesper Admin Workspace access.',
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  store.adminAccessRequests.unshift(created);
  if (store.adminAccessRequests.length > 100) {
    store.adminAccessRequests = store.adminAccessRequests.slice(0, 100);
  }
  persistStore();
  return created;
}

export function grantAdminInvite(input: {
  targetEmail: string;
  targetName?: string;
  requestId?: string;
  grantedByEmail?: string;
}): { invite: AdminInviteSummary; specialCode: string } {
  const store = ensureLoaded();
  const normalizedEmail = input.targetEmail.trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('A valid user email is required to grant Admin access.');
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS).toISOString();
  const specialCode = generateSpecialAccessCode();
  const grantedBy = (input.grantedByEmail || HEAD_ADMIN_EMAIL).trim().toLowerCase();

  // Revoke any older unredeemed pending invites for the same email
  for (const prev of store.adminInvites) {
    if (prev.targetEmail.toLowerCase() === normalizedEmail && prev.status === 'pending') {
      prev.status = 'revoked';
    }
  }

  const existingUser = store.users.find(
    (u) => u.email.toLowerCase() === normalizedEmail,
  );
  const resolvedName =
    input.targetName?.trim().slice(0, 80) ||
    existingUser?.name ||
    normalizedEmail.split('@')[0];

  const inviteRecord: PersistedAdminInvite = {
    id: `inv-${crypto.randomUUID().slice(0, 8)}`,
    targetEmail: normalizedEmail,
    targetName: resolvedName,
    codeHash: hashSpecialCode(specialCode),
    codePreview: buildSpecialCodePreview(specialCode),
    status: 'pending',
    grantedByEmail: grantedBy,
    createdAt: now.toISOString(),
    expiresAt,
    failedAttempts: 0,
  };
  store.adminInvites.unshift(inviteRecord);

  // Mark any matching access request approved
  for (const req of store.adminAccessRequests) {
    if (
      req.id === input.requestId ||
      (req.requesterEmail.toLowerCase() === normalizedEmail && req.status === 'pending')
    ) {
      req.status = 'approved';
      req.reviewedByEmail = grantedBy;
      req.updatedAt = now.toISOString();
    }
  }

  persistStore();

  const summary: AdminInviteSummary = {
    id: inviteRecord.id,
    targetEmail: inviteRecord.targetEmail,
    targetName: inviteRecord.targetName,
    codePreview: inviteRecord.codePreview,
    status: inviteRecord.status,
    grantedByEmail: inviteRecord.grantedByEmail,
    createdAt: inviteRecord.createdAt,
    expiresAt: inviteRecord.expiresAt,
  };

  return { invite: summary, specialCode };
}

export function redeemAdminInvite(input: {
  email: string;
  specialCode: string;
  password: string;
  name?: string;
  signedInUserId?: string;
}): { ok: true; user: AuthUser } | { ok: false; error: string; status: number } {
  const store = ensureLoaded();
  const normalizedEmail = input.email.trim().toLowerCase();
  if (!normalizedEmail) {
    return { ok: false, error: 'Email is required.', status: 400 };
  }
  if (!input.password || input.password.length < 8) {
    return {
      ok: false,
      error: 'Password must be at least 8 characters.',
      status: 400,
    };
  }

  const invite = store.adminInvites.find(
    (inv) =>
      inv.targetEmail.toLowerCase() === normalizedEmail &&
      inv.status === 'pending',
  );
  if (!invite) {
    return {
      ok: false,
      error:
        'No pending Admin Special Code found for this email. Request access from the team first.',
      status: 403,
    };
  }

  if (new Date(invite.expiresAt).getTime() < Date.now()) {
    invite.status = 'revoked';
    persistStore();
    return {
      ok: false,
      error: 'This Special Code has expired. Ask the Head Admin for a new one.',
      status: 403,
    };
  }

  if (!verifySpecialCode(input.specialCode, invite.codeHash)) {
    invite.failedAttempts += 1;
    if (invite.failedAttempts >= MAX_INVITE_FAILED_ATTEMPTS) {
      invite.status = 'revoked';
    }
    persistStore();
    return {
      ok: false,
      error:
        invite.status === 'revoked'
          ? 'Too many incorrect code attempts. Ask the Head Admin to issue a new Special Code.'
          : 'Invalid Special Access Code.',
      status: 401,
    };
  }

  const now = new Date().toISOString();
  let userRecord = store.users.find(
    (u) =>
      (input.signedInUserId && u.id === input.signedInUserId) ||
      u.email.toLowerCase() === normalizedEmail,
  );

  if (userRecord) {
    if (userRecord.email.toLowerCase() !== normalizedEmail) {
      return {
        ok: false,
        error: 'The email does not match your currently signed-in account.',
        status: 403,
      };
    }
    if (userRecord.passwordHash) {
      if (!verifyPassword(input.password, userRecord.passwordHash)) {
        return {
          ok: false,
          error: 'Incorrect password for this account.',
          status: 401,
        };
      }
    } else {
      userRecord.passwordHash = hashPassword(input.password);
    }
    userRecord.role = 'admin';
    userRecord.adminTier = 'granted';
    userRecord.grantedByEmail = invite.grantedByEmail;
    userRecord.grantedAt = now;
  } else {
    const cleanName =
      input.name?.trim().slice(0, 80) ||
      invite.targetName ||
      normalizedEmail.split('@')[0] ||
      'Granted Admin';
    userRecord = {
      id: `usr-${crypto.randomUUID().slice(0, 10)}`,
      name: cleanName,
      email: normalizedEmail,
      passwordHash: hashPassword(input.password),
      role: 'admin',
      adminTier: 'granted',
      grantedByEmail: invite.grantedByEmail,
      grantedAt: now,
      authProvider: 'local',
      createdAt: now,
    };
    store.users.push(userRecord);
    store.conversations.unshift({
      id: `conv-${crypto.randomUUID().slice(0, 8)}`,
      ownerId: userRecord.id,
      title: 'New Chat',
      updatedAt: now,
      messages: [],
    });
  }

  invite.status = 'redeemed';
  invite.redeemedAt = now;
  persistStore();

  return {
    ok: true,
    user: {
      id: userRecord.id,
      name: userRecord.name,
      email: userRecord.email,
      role: 'admin',
      adminTier: 'granted',
      isHeadAdmin: false,
      authProvider: userRecord.authProvider || 'local',
      createdAt: userRecord.createdAt,
    },
  };
}

export function revokeAdminAccessOrInvite(input: {
  inviteId?: string;
  userId?: string;
}): boolean {
  const store = ensureLoaded();
  let changed = false;
  const now = new Date().toISOString();

  if (input.inviteId) {
    const inv = store.adminInvites.find((i) => i.id === input.inviteId);
    if (inv && inv.status === 'pending') {
      inv.status = 'revoked';
      changed = true;
    }
  }

  if (input.userId && input.userId !== ADMIN_USER_ID) {
    const targetUser = store.users.find((u) => u.id === input.userId);
    if (
      targetUser &&
      targetUser.role === 'admin' &&
      targetUser.email.toLowerCase() !== HEAD_ADMIN_EMAIL
    ) {
      targetUser.role = 'user';
      targetUser.adminTier = undefined;
      for (const req of store.adminAccessRequests) {
        if (req.requesterEmail.toLowerCase() === targetUser.email.toLowerCase()) {
          req.status = 'revoked';
          req.updatedAt = now;
        }
      }
      changed = true;
    }
  }

  if (changed) {
    persistStore();
  }
  return changed;
}

export function getAdminAccessOverview(): AdminAccessOverview {
  const store = ensureLoaded();
  const headEntry: AdminRosterEntry = {
    id: ADMIN_USER_ID,
    name: 'Head Admin (Owner)',
    email: HEAD_ADMIN_EMAIL,
    tier: 'head',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  const grantedEntries: AdminRosterEntry[] = store.users
    .filter(
      (u) =>
        u.role === 'admin' && u.email.toLowerCase() !== HEAD_ADMIN_EMAIL,
    )
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      tier: 'granted',
      grantedByEmail: u.grantedByEmail || HEAD_ADMIN_EMAIL,
      createdAt: u.createdAt,
      grantedAt: u.grantedAt || u.createdAt,
    }));

  const admins = [headEntry, ...grantedEntries];
  const invites: AdminInviteSummary[] = store.adminInvites
    .slice(0, 60)
    .map((i) => ({
      id: i.id,
      targetEmail: i.targetEmail,
      targetName: i.targetName,
      codePreview: i.codePreview,
      status: i.status,
      grantedByEmail: i.grantedByEmail,
      createdAt: i.createdAt,
      expiresAt: i.expiresAt,
      redeemedAt: i.redeemedAt,
    }));

  return {
    headAdminEmail: HEAD_ADMIN_EMAIL,
    totalAdminsCount: admins.length,
    admins,
    requests: store.adminAccessRequests.slice(0, 60),
    invites,
  };
}




