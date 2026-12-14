import type {
  AdminAccessOverview,
  AdminAccessRequest,
  AdminInviteSummary,
  AdminRosterEntry,
  AssistantStateSnapshot,
  AuditRecommendationFocus,
  AuthStatusResponse,
  AuthUser,
  ChatMessage,
  Conversation,
  GreetingCategory,
  GreetingQuote,
  MemoryCategory,
  MemoryNote,
  PipelineStep,
  PipelineTrace,
  ProjectWebsiteProfile,
  VerifiedFact,
  WebsiteAuditReport,
} from '../types/assistant.ts';
import {
  isValidEmail,
  normalizeEmail,
  validatePasswordInput,
  validateRegistrationInput,
} from '../utils/authValidation.ts';
import { DEFAULT_GREETING_QUOTES } from '../utils/greetingsCatalog.ts';
import { runKestrelNativeEngine } from '../utils/kestrelEngineCore.ts';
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
              'Welcome to your **Kestrel Admin Workspace**.\n\nEverything is running smoothly on your local offline engine—you can chat with **Memory Notes**, build self-contained websites, run **Website Audits** for `cosmso.punah.pro` and `semicolon.punah.pro`, manage **Casual Greetings & Verified Facts**, and configure **Team Admin Access** without internet.',
            verificationStatus: 'none',
          },
        ],
      },
    ],
    memoryNotes: [],
    greetingQuotes: [...DEFAULT_GREETING_QUOTES],
    projectProfiles: createDefaultProjectProfiles(OFFLINE_ADMIN_ID),
    verifiedFacts: [],
    sessions: {},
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
          verifiedFacts: Array.isArray(parsed.verifiedFacts)
            ? parsed.verifiedFacts
            : [],
          sessions:
            parsed.sessions && typeof parsed.sessions === 'object'
              ? parsed.sessions
              : {},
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

  if (user.role === 'admin') {
    return {
      user,
      conversations: userConversations,
      memoryNotes: userMemories,
      greetingQuotes: store.greetingQuotes.slice(0, 60),
      verifiedFacts: store.verifiedFacts.slice(0, 60),
      projectProfiles: store.projectProfiles,
      adminCount: buildAdminOverview(store).totalAdminsCount,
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
    ...(latestReq ? { userAccessRequest: latestReq } : {}),
  };
}

export function syncSnapshotToOfflineCache(
  token: string,
  snapshot: AssistantStateSnapshot,
): void {
  const store = loadStore();
  store.sessions[token] = snapshot.user;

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

  // Public auth status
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
      'Kestrel User';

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
        name: displayName || 'Kestrel Admin',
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
    });

    const otherNotes = store.memoryNotes.filter((m) => m.ownerId !== authUser.id);
    store.memoryNotes = [...result.updatedOwnerMemories, ...otherNotes];

    const steps: PipelineStep[] = [
      {
        label: 'Local Prompt & History',
        detail: `Loaded offline prompt with ${Math.min(conv.messages.length, 16)} recent turn(s).`,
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

    const trace: PipelineTrace | undefined = isAdmin
      ? {
          route: preFetchedAudits?.length
            ? 'project_audit'
            : result.artifact
              ? 'website_builder'
              : result.contextChunksUsed.length > 0
                ? 'verified_database'
                : 'conversational',
          confidenceScore:
            result.contextChunksUsed[0]?.score ??
            (preFetchedAudits?.length ? 1 : 0),
          matchedDocs: result.contextChunksUsed.map((c) => ({
            id: c.sourceId,
            title: c.title,
            category: c.category,
            score: c.score,
          })),
          providerUsed: 'kestrel-native',
          modelUsed: 'kestrel-offline-engine',
          retrievedFromInternet: false,
          sources: [],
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
      content: result.replyText,
      createdAt: new Date(nowMs + 1).toISOString(),
      sources: [],
      verificationStatus: result.verificationStatus,
      providerUsed: 'kestrel-native',
      modelUsed: 'kestrel-offline-engine',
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
      const text = result.replyText;
      const chunkSize = Math.max(8, Math.ceil(text.length / 6));
      const stream = new ReadableStream({
        start(controller) {
          for (let i = 0; i < text.length; i += chunkSize) {
            const chunk = text.slice(i, i + chunkSize);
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

  return jsonResponse(
    { error: `Offline endpoint ${pathname} is not available.` },
    404,
  );
}
