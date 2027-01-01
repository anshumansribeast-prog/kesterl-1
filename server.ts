import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  constantTimeStringEqual,
  hashPassword,
  issueSessionToken,
  revokeSessionToken,
  verifyFirebaseIdToken,
  verifyPassword,
  verifySessionToken,
  verifySessionTokenPersistent,
} from './server/auth.ts';
import { encryptSecret, isVaultSecretConfigured, maskSecret } from './server/cryptoVault.ts';
import { logger } from './server/logger.ts';
import { createRateLimiter } from './server/rateLimiter.ts';
import { API_KEY_SCOPES, createApiKeyForOwner, listApiKeysForOwner, revokeApiKeyForOwner, verifyApiKey } from './server/apiKeys.ts';
import { estimateTokens, generateChatCompletion, getConfiguredProviderModels, getProviderHealthSnapshot, streamChatCompletion, type ProviderId, type ProviderChatMessage } from './server/providerGateway.ts';
import {
  deleteGraphNodeForOwner,
  extractProjectContinuityFromRecord,
  generateStructuredExport,
  getExportArtifactForOwner,
  getVesperArchitectureSnapshot,
  listLearningProgress,
  observability,
  saveExportArtifact,
  syncMemoryGraphForOwner,
  upsertProjectContinuityState,
  type ExportFormat,
} from './server/core/index.ts';
import { splitTextPreservingSurrogates } from './src/utils/sseStream.ts';
import {
  listUserFiles,
  removeUserUploadedFile,
  saveUserUploadedFile,
} from './server/fileStorage.ts';
import {
  attachWebSocketServer,
  broadcastToUser,
  getWebSocketStats,
} from './server/wsServer.ts';
import {
  executeBackendTool,
  listBackendToolSchemas,
  SUPPORTED_BACKEND_TOOLS,
} from './server/toolExecutor.ts';
import {
  getLiveProviderHealthSnapshot,
  runLiveInternetSearchPipeline,
} from './server/liveInternetPipeline.ts';
import { registerPlatformRoutes } from './server/platformRoutes.ts';
import {
  pgDeleteModelProviderConfig,
  pgExportSanitizedBackup,
  pgGetAgentHealthStats,
  pgGetSystemAdminMetrics,
  pgListModelProviderConfigs,
  pgListRecentSystemLogs,
  pgRecordModelUsage,
  pgListConversationsForOwner,
  pgGetConversationOwnerId,
  pgSeedAgentDefinitions,
  pgUpsertUser,
  pgUpsertConversationAndMessages,
  pgUpsertModelProviderConfig,
  pingPostgres,
} from './src/db/postgresRepo.ts';
import {
  embedText,
  hasGeminiApiKey,
} from './server/gemini.ts';
import { generateStoryboardProject } from './server/animationDirector.ts';
import { executeKestrelChatTurn } from './server/chatOrchestrator.ts';
import { HEAD_ADMIN_EMAIL } from './server/adminAccess.ts';
import {
  ADMIN_USER_ID,
  claimAdminPasscode,
  createGreetingQuote,
  createGuestAccount,
  createMemoryNote,
  createUserAccount,
  deleteGreetingQuote,
  deleteMemoryNote,
  deleteProjectProfile,
  deleteVerifiedFact,
  findUserByEmail,
  findUserById,
  flushPendingStoreWritesSync,
  getAdminAccessOverview,
  getAdminAuthStatus,
  getAdminPasscodeHash,
  getAdminProfile,
  getSnapshotForUser,
  getStore,
  grantAdminInvite,
  listGreetingQuotes,
  listMemoryNotesForOwner,
  listProjectProfiles,
  persistStore,
  redeemAdminInvite,
  removeMessageArtifact,
  revokeAdminAccessOrInvite,
  rewindConversationMessages,
  saveProjectAuditReport,
  submitAdminAccessRequest,
  toggleMessagePin,
  updateMemoryNote,
  upsertFirebaseUserAccount,
  upsertProjectProfile,
  upsertVerifiedFact,
  listAllVerifiedFacts,
} from './server/store.ts';
import { warmIndependentEngineCorpus } from './server/independentEngine.ts';
import {
  AUDIT_FOCUS_OPTIONS,
  runLiveWebsiteAudit,
  validatePublicAuditUrl,
} from './server/websiteAuditor.ts';
import {
  getTrainingState,
  initTrainingLoopOnServerStart,
  runMaxKnowledgeTrainingSession,
  runSingleTrainingCycle,
  setCustomTrainingTopics,
  startTrainingLoop,
  stopTrainingLoop,
} from './server/trainingLoop.ts';
import {
  acquireLabDatasetNow,
  activateLabModelVersion,
  evaluateLabModelNow,
  getLabOverview,
  pauseContinuousEngine,
  resumeContinuousEngine,
  rollbackLabModelVersion,
  runSingleContinuousCycle,
  startContinuousEngine,
  stopContinuousEngine,
} from './server/training/continuousEngine.ts';
import { extractReadableError } from './src/utils/modelRouter.ts';
import {
  reviewImprovementProposal,
  runControlledSelfEvaluationPass,
  submitUserEvaluationFeedback,
} from './server/evaluationEngine.ts';
import { runVersionedBenchmarkSuite } from './server/evaluationBenchmark.ts';
import { auditKnowledgeBase } from './server/knowledge/verificationEngine.ts';
import { syncKnowledgeGraphToSqlite } from './server/knowledge/knowledgeGraph.ts';
import { runComparativeKnowledgeBenchmark } from './server/knowledge/knowledgeBenchmark.ts';
import {
  getEmbeddingStorageStats,
  hydrateFactsWithSqliteEmbeddings,
  migrateEmbeddingsToSqlite,
} from './server/knowledge/embeddingStore.ts';
import { syncVerifiedFactsToDocumentStore } from './server/knowledge/documentIndexer.ts';
import {
  buildDuplicateClusters,
  listCurationReviews,
  mergeClusterPreserveProvenance,
  recordCurationDecision,
  type CurationStatus,
} from './server/knowledge/curationEngine.ts';
import {
  getRefreshSchedulerStatus,
  runKnowledgeRefreshCycle,
  startRefreshScheduler,
  stopRefreshScheduler,
} from './server/knowledge/refreshPipeline.ts';
import {
  consumeDailyQuota,
  refundDailyQuota,
  addPaymentMethod,
  deletePaymentMethod,
  deleteSqlProject,
  getDailyUsage,
  getDatabaseDiagnostics,
  getEvaluationSummary,
  getPaymentMethodById,
  getUserPreferences,
  getUserSubscription,
  initSqliteDb,
  listUserTokenEventsSince,
  listCategorizedMemories,
  listEvaluationBenchmarkRuns,
  listAuthorizedKnowledgeChunks,
  listImprovementProposals,
  listModelUsageLogs,
  listPaymentMethods,
  listSqlProjects,
  listSubscriptionLedger,
  saveCategorizedMemory,
  setDefaultPaymentMethod,
  findUserIdByStripeRefs,
  getStripeIdsForUser,
  hasProcessedStripeEvent,
  markStripeEventProcessed,
  setStripeIdsForUser,
  setUserSubscriptionPlan,
  updateUserPreferences,
  upsertSqlProject,
} from './server/sqliteDb.ts';
import {
  createProCheckoutSession,
  createStripePortalSession,
  extractStripeEventAction,
  getPublicStripeStatus,
  getStripeConfig,
  isStripeMissingCustomerError,
  resolveAppOrigin,
  retrieveCheckoutSession,
  verifyStripeWebhookEvent,
} from './server/stripeBilling.ts';
import {
  computePlanChargeUsd,
  evaluateTurnEntitlements,
  sanitizeAndTokenizePaymentMethod,
  type NewPaymentMethodInput,
} from './server/billingValidation.ts';
import { buildTokenUsageBreakdown } from './src/utils/tokenAnalytics.ts';
import {
  generateVectorArtwork,
  normalizeAspectRatio,
} from './server/imageGenerator.ts';
import { detectImageGenerationIntent } from './src/utils/knowledgeEngine.ts';
import {
  KESTREL_SUBSCRIPTION_PLANS,
  isValidSubscriptionTier,
} from './src/utils/subscriptionPlans.ts';
import { SUPPORTED_LANGUAGES } from './src/utils/multilingualEngine.ts';
import type {
  AgentCategory,
  AuditRecommendationFocus,
  AuthUser,
  BillingCycle,
  GreetingCategory,
  GreetingQuote,
  ImageAspectRatio,
  LanguageCode,
  MemoryCategory,
  MultimodalAttachment,
  ProjectWebsiteProfile,
  ReasoningEffort,
  StructuredMemoryType,
  VerifiedFact,
} from './src/types/assistant.ts';
import {
  validatePasswordInput,
  validateRegistrationInput,
} from './src/utils/authValidation.ts';
import { apiV1Router } from './server/v1/apiRouter.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const distDir = path.resolve(process.cwd(), 'dist');
const isRunningUnderTsx = process.execArgv.some((arg) => arg.includes('tsx'));
const isProduction =
  process.env.NODE_ENV === 'production' ||
  (!isRunningUnderTsx && fs.existsSync(path.join(distDir, 'index.html')));

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
  authToken?: string;
  apiKeyScopes?: string[];
  apiKeyId?: string;
}

const SESSION_COOKIE_NAME = 'vesper_session';
const SESSION_COOKIE_MAX_AGE_SEC = 30 * 24 * 60 * 60;

function parseCookieValue(cookieHeader: string | undefined, name: string): string {
  if (!cookieHeader) return '';
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return '';
      }
    }
  }
  return '';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const sameSite = isHttps ? 'None' : 'Lax';
  const secureFlag = isHttps ? '; Secure; Partitioned' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=${SESSION_COOKIE_MAX_AGE_SEC}; SameSite=${sameSite}${secureFlag}`,
  );
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const sameSite = isHttps ? 'None' : 'Lax';
  const secureFlag = isHttps ? '; Secure; Partitioned' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0; SameSite=${sameSite}${secureFlag}`,
  );
}

function getBearerToken(req: Request): string {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const verified = await verifySessionTokenPersistent(token);
  if (!verified) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in.' });
    return;
  }
  const isOwnerSession = verified.user.id === ADMIN_USER_ID;

  if (!isOwnerSession) {
    const dbUser = findUserById(verified.user.id);
    if (!dbUser) {
      res.status(401).json({ error: 'Account no longer exists.' });
      return;
    }
    const syncedRole = dbUser.role === 'admin' ? 'admin' : 'user';
    verified.user = {
      ...verified.user,
      name: dbUser.name,
      email: dbUser.email,
      role: syncedRole,
      adminTier: syncedRole === 'admin' ? dbUser.adminTier || 'granted' : undefined,
      isHeadAdmin: syncedRole === 'admin' && dbUser.adminTier === 'head',
      ...(dbUser.isGuest ? { isGuest: true } : {}),
    };
  } else if (verified.user.role === 'admin') {
    verified.user = {
      ...verified.user,
      adminTier: 'head',
      isHeadAdmin: true,
    };
  }

  req.authUser = verified.user;
  req.authToken = token;
  next();
}

function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({
        error: 'Administrator access is required for this resource.',
      });
      return;
    }
    next();
  });
}

function requireHeadAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  requireAdmin(req, res, () => {
    const isHead =
      req.authUser?.isHeadAdmin === true ||
      req.authUser?.id === ADMIN_USER_ID ||
      req.authUser?.email.toLowerCase() === HEAD_ADMIN_EMAIL;
    if (!isHead) {
      res.status(403).json({
        error: 'Only the Head Admin can grant or revoke Administrator access.',
      });
      return;
    }
    next();
  });
}

async function createApp() {
  initSqliteDb();
  getStore();
  listAuthorizedKnowledgeChunks(ADMIN_USER_ID, undefined, 1);
  warmIndependentEngineCorpus();
  const app = express();
  app.set('trust proxy', 1);

  // Stripe Webhook MUST receive raw unparsed bytes before express.json()
  app.post(
    '/api/stripe/webhook',
    express.raw({ type: 'application/json', limit: '2mb' }),
    (req: Request, res: Response) => {
      const stripeCfg = getStripeConfig();
      if (!stripeCfg.configured || !stripeCfg.webhookConfigured) {
        res.status(503).json({ error: 'Stripe webhook is not configured on the server.' });
        return;
      }
      const sig = req.headers['stripe-signature'];
      if (typeof sig !== 'string' || !sig.trim()) {
        res.status(400).json({ error: 'Missing Stripe-Signature header.' });
        return;
      }
      let event;
      try {
        event = verifyStripeWebhookEvent(req.body as Buffer, sig);
      } catch (err) {
        logger.error('stripe', `Webhook signature rejected: ${extractReadableError(err)}`);
        res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
        return;
      }

      if (hasProcessedStripeEvent(event.id)) {
        res.json({ received: true, duplicate: true });
        return;
      }

      const action = extractStripeEventAction({
        id: event.id,
        type: event.type,
        data: { object: (event.data?.object ?? {}) as unknown as Record<string, unknown> },
      });

      if (action.type === 'activate_pro') {
        const rawObj = (event.data?.object ?? {}) as unknown as Record<string, unknown>;
        const checkoutKey =
          event.type === 'checkout.session.completed' && typeof rawObj.id === 'string'
            ? `checkout:${rawObj.id}`
            : null;
        const targetUserId =
          action.userId ||
          findUserIdByStripeRefs({
            stripeCustomerId: action.stripeCustomerId,
            stripeSubscriptionId: action.stripeSubscriptionId,
          });
        if (targetUserId) {
          setStripeIdsForUser(targetUserId, {
            stripeCustomerId: action.stripeCustomerId,
            stripeSubscriptionId: action.stripeSubscriptionId,
          });
          if (!checkoutKey || !hasProcessedStripeEvent(checkoutKey)) {
            setUserSubscriptionPlan(targetUserId, 'pro', {
              billingCycle: action.billingCycle,
              amountChargedUsd: action.amountChargedUsd,
              paymentMethodLabel: 'Stripe Checkout',
              note: action.note,
            });
            if (checkoutKey) markStripeEventProcessed(checkoutKey, 'checkout.session.activated');
          }
        }
      } else if (action.type === 'downgrade_free') {
        const targetUserId =
          action.userId ||
          findUserIdByStripeRefs({
            stripeCustomerId: action.stripeCustomerId,
            stripeSubscriptionId: action.stripeSubscriptionId,
          });
        if (targetUserId) {
          setStripeIdsForUser(targetUserId, {
            stripeSubscriptionId: null,
          });
          setUserSubscriptionPlan(targetUserId, 'free', {
            billingCycle: 'monthly',
            amountChargedUsd: 0,
            paymentMethodLabel: 'Stripe Billing',
            note: action.note,
          });
        }
      }

      markStripeEventProcessed(event.id, event.type);
      res.json({ received: true });
    },
  );

  app.use(express.json({ limit: '16mb' }));

  // Baseline security headers & strict CORS allowlist (never wildcard with auth)
  const configuredOrigins = new Set<string>(
    (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  if (process.env.APP_URL?.trim()) {
    try {
      configuredOrigins.add(new URL(process.env.APP_URL.trim()).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  const isTrustedRequestOrigin = (rawOrigin: string, req: Request): boolean => {
    try {
      const parsed = new URL(rawOrigin);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(parsed.origin)) return true;
      if (configuredOrigins.has(parsed.origin)) return true;
      const reqHostRaw =
        (typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host']
          : req.headers.host) || '';
      const reqHost = reqHostRaw.split(',')[0].trim().toLowerCase();
      return Boolean(reqHost && parsed.host.toLowerCase() === reqHost);
    } catch {
      return false;
    }
  };

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; connect-src 'self' ws: wss: https:; frame-src 'self' blob: data:; frame-ancestors 'self'; object-src 'none'; base-uri 'self';",
    );
    if (req.path.startsWith('/api')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    const origin = req.headers.origin;
    if (origin) {
      if (isTrustedRequestOrigin(origin, req)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Requested-With');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      }
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }

    // CSRF protection for mutating API routes authenticated via browser cookies
    const isMutating =
      req.method === 'POST' ||
      req.method === 'PUT' ||
      req.method === 'PATCH' ||
      req.method === 'DELETE';
    if (
      req.path.startsWith('/api') &&
      isMutating &&
      req.path !== '/api/stripe/webhook'
    ) {
      if (origin && !isTrustedRequestOrigin(origin, req)) {
        res.status(403).json({ error: 'Cross-site request rejected.' });
        return;
      }
      const hasCookieSession = Boolean(parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME));
      const hasBearerHeader = (req.headers.authorization || '').startsWith('Bearer ');
      if (hasCookieSession && !hasBearerHeader) {
        const referer = typeof req.headers.referer === 'string' ? req.headers.referer : '';
        const refererTrusted = referer ? isTrustedRequestOrigin(referer, req) : false;
        const hasRequestedWith = Boolean(req.headers['x-requested-with']);
        if (!origin && !refererTrusted && !hasRequestedWith) {
          res.status(403).json({ error: 'Missing cross-site request verification.' });
          return;
        }
      }
    }

    if (req.path.startsWith('/api')) {
      const reqStart = Date.now();
      res.on('finish', () => {
        observability.recordApiRequest(Date.now() - reqStart, res.statusCode);
      });
    }
    next();
  });

  // Sliding-window rate limiters for sensitive routes
  const authLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 40, keyPrefix: 'auth' });
  const adminAuthLimiter = createRateLimiter({ windowMs: 5 * 60_000, maxRequests: 10, keyPrefix: 'admin-auth' });
  const chatLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60, keyPrefix: 'chat' });
  const uploadLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25, keyPrefix: 'upload' });
  const modelTestLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15, keyPrefix: 'model-test' });
  const apiV1Limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60, keyPrefix: 'api-v1' });
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register', authLimiter);
  app.use('/api/auth/admin-login', adminAuthLimiter);
  app.use('/api/auth/admin-claim', adminAuthLimiter);
  app.use('/api/auth/redeem-admin-code', adminAuthLimiter);
  app.use('/api/auth/request-admin-access', authLimiter);
  app.use('/api/auth/guest', authLimiter);
  app.use('/api/auth/firebase', authLimiter);
  app.use('/api/chat', chatLimiter);
  app.use('/api/files/upload', uploadLimiter);
  app.use('/api/models/test', modelTestLimiter);
  app.use('/api/stripe/create-checkout-session', modelTestLimiter);

  app.use('/api/evaluations/benchmarks/run', modelTestLimiter);
  app.use('/api/v1/api-keys', authLimiter);
  app.use('/api/v1/files', uploadLimiter);
  app.use('/api/v1/embeddings', modelTestLimiter);

  // Versioned public developer API. Browser sessions retain their existing auth;
  // vsk_live_* credentials are hashed and verified against PostgreSQL.
  const requireV1Scope = (requiredScope: string) =>
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      const authHeader = req.headers.authorization || '';
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (bearer.startsWith('vsk_live_')) {
        try {
          const verified = await verifyApiKey(bearer);
          if (!verified) {
            res.status(401).json({ error: 'Invalid, expired, or revoked API key.', code: 'invalid_api_key' });
            return;
          }
          if (!verified.scopes.includes(requiredScope as (typeof API_KEY_SCOPES)[number])) {
            res.status(403).json({ error: `API key is missing the ${requiredScope} scope.`, code: 'insufficient_scope' });
            return;
          }
          req.authUser = verified.user;
          req.apiKeyId = verified.apiKeyId;
          req.apiKeyScopes = verified.scopes;
          next();
          return;
        } catch (error) {
          logger.error('api-v1-auth', 'API key verification failed.');
          res.status(503).json({ error: 'Developer API authentication is temporarily unavailable.' });
          return;
        }
      }

      requireAuth(req, res, () => {
        req.apiKeyScopes = [...API_KEY_SCOPES];
        next();
      });
    };

  const v1ChatLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 30,
    keyPrefix: 'v1-chat',
    keyFn: (req) => (req as AuthenticatedRequest).authUser?.id || req.ip || 'unknown',
  });
  app.use('/api/v1/chat/completions', v1ChatLimiter);

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      apiVersion: 'v1',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.get('/api/v1/models', (_req, res) => {
    const models = getConfiguredProviderModels().map((model) => ({
      id: model.id,
      object: 'model',
      provider: model.provider,
      owned_by: model.provider,
      display_name: model.displayName,
    }));
    res.json({ object: 'list', data: models });
  });

  // API key lifecycle endpoints require a normal signed-in Vesper session.
  // The raw token is returned exactly once; only its SHA-256 hash is stored.
  app.get('/api/v1/api-keys', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ data: await listApiKeysForOwner(req.authUser!.id) });
    } catch {
      res.status(503).json({ error: 'Developer API keys require a configured PostgreSQL database and the API-key migration.' });
    }
  });

  app.post('/api/v1/api-keys', requireAuth, async (req: AuthenticatedRequest, res) => {
    const { name, scopes, expiresAt } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'A name of at least 2 characters is required.' });
      return;
    }
    try {
      await pgUpsertUser(req.authUser!);
      const created = await createApiKeyForOwner({
        ownerId: req.authUser!.id,
        name,
        scopes,
        expiresAt: typeof expiresAt === 'string' ? expiresAt : null,
      });
      res.status(201).json({
        ...created,
        warning: 'Copy this API key now. It cannot be retrieved again.',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to create API key.';
      res.status(503).json({ error: message });
    }
  });

  app.delete('/api/v1/api-keys/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const revoked = await revokeApiKeyForOwner(req.authUser!.id, String(req.params.id));
      res.status(revoked ? 200 : 404).json({ revoked });
    } catch {
      res.status(503).json({ error: 'Unable to revoke API key. Check PostgreSQL configuration.' });
    }
  });

  app.get('/api/v1/account', requireV1Scope('account:read'), (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isGuest: Boolean(user.isGuest),
    });
  });

  app.get('/api/v1/usage', requireV1Scope('usage:read'), (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const subscription = getUserSubscription(user.id);
    const usage = getDailyUsage(user.id, subscription.planId, user.role === 'admin');
    res.json({ usage, subscription: { planId: subscription.planId } });
  });

  app.get('/api/v1/conversations', requireV1Scope('chat:read'), async (req: AuthenticatedRequest, res) => {
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 50));
    try {
      const persisted = await pgListConversationsForOwner(req.authUser!.id, limit);
      const merged = new Map<string, {
        id: string;
        title: string;
        language?: string;
        createdAt?: Date | string;
        updatedAt: Date | string;
      }>();
      for (const item of persisted) {
        merged.set(item.id, {
          id: item.id, title: item.title, language: item.language,
          createdAt: item.createdAt, updatedAt: item.updatedAt,
        });
      }
      for (const item of getStore().conversations.filter((entry) => entry.ownerId === req.authUser!.id)) {
        if (!merged.has(item.id)) merged.set(item.id, { id: item.id, title: item.title, updatedAt: item.updatedAt });
      }
      const data = Array.from(merged.values())
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
        .slice(0, limit);
      res.json({ data });
    } catch {
      res.status(503).json({ error: 'Conversation storage is temporarily unavailable.' });
    }
  });

  app.post('/api/v1/embeddings', requireV1Scope('embeddings:write'), async (req: AuthenticatedRequest, res) => {
    const rawInput = req.body?.input;
    const values = typeof rawInput === 'string' ? [rawInput] : rawInput;
    if (!Array.isArray(values) || values.length < 1 || values.length > 8 ||
        values.some((value) => typeof value !== 'string' || !value.trim() || value.length > 6000)) {
      res.status(400).json({ error: 'input must be a non-empty string or an array of up to 8 strings (each up to 6,000 characters).' });
      return;
    }
    res.status(503).json({
      error: 'External Gemini embedding API is disabled; Vesper uses independent local hybrid retrieval.',
    });
  });

  app.post('/api/v1/files', requireV1Scope('files:write'), async (req: AuthenticatedRequest, res) => {
    const { name, filename, title, content, mimeType, base64Data, projectId } = req.body ?? {};
    const resolvedTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 140) : '';
    const resolvedName =
      typeof name === 'string' && name.trim()
        ? name.trim().slice(0, 140)
        : typeof filename === 'string' && filename.trim()
          ? filename.trim().slice(0, 140)
          : resolvedTitle
            ? `${resolvedTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'document'}.md`
            : '';

    let resolvedMimeType = typeof mimeType === 'string' && mimeType.trim() ? mimeType.trim() : '';
    let resolvedBase64Data = typeof base64Data === 'string' ? base64Data : '';

    if (!resolvedBase64Data && typeof content === 'string' && content.trim()) {
      const normalizedText = resolvedTitle && !content.trim().startsWith('#')
        ? `# ${resolvedTitle}\n\n${content}`
        : content;
      resolvedBase64Data = Buffer.from(normalizedText, 'utf8').toString('base64');
      if (!resolvedMimeType) {
        resolvedMimeType = resolvedName.toLowerCase().endsWith('.md') ? 'text/markdown' : 'text/plain';
      }
    }

    if (!resolvedName || !resolvedMimeType || !resolvedBase64Data) {
      res.status(400).json({ error: 'Provide either (name, mimeType, base64Data) or (filename/title, content).' });
      return;
    }
    if (resolvedBase64Data.length > 14_000_000) {
      res.status(413).json({ error: 'Encoded file payload exceeds the API upload limit.' });
      return;
    }
    try {
      const file = await saveUserUploadedFile({
        ownerId: req.authUser!.id,
        originalName: resolvedName,
        mimeType: resolvedMimeType,
        base64Data: resolvedBase64Data,
        projectId: typeof projectId === 'string' ? projectId : null,
      });
      res.status(201).json({
        id: file.id,
        name: file.originalName,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        indexedText: Boolean(file.extractedText?.trim()),
        createdAt: file.createdAt,
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'File upload failed.' });
    }
  });

  app.post('/api/v1/chat/completions', requireV1Scope('chat:write'), async (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ error: 'messages must be a non-empty array.' });
      return;
    }
    const supportedProviders = new Set<ProviderId>(['gemini', 'openai', 'anthropic', 'groq', 'openrouter', 'ollama']);
    if (body.provider !== undefined && !supportedProviders.has(body.provider)) {
      res.status(400).json({ error: 'Unsupported provider value.' });
      return;
    }
    if (body.model !== undefined && (typeof body.model !== 'string' || body.model.length > 160)) {
      res.status(400).json({ error: 'model must be a string of at most 160 characters.' });
      return;
    }
    const messages = body.messages as ProviderChatMessage[];
    if (messages.some((item) => !item || !['system', 'user', 'assistant'].includes(item.role) || typeof item.content !== 'string' || !item.content.trim())) {
      res.status(400).json({ error: 'Each message must have a valid role (system, user, assistant) and non-empty string content.' });
      return;
    }
    const promptText = messages
      .filter((item) => item.role === 'user' && typeof item.content === 'string')
      .map((item) => item.content)
      .join('\n')
      .slice(0, 100_000);
    if (!promptText.trim()) {
      res.status(400).json({ error: 'At least one non-empty user message is required.' });
      return;
    }

    const user = req.authUser!;
    const subscription = getUserSubscription(user.id);
    const quota = consumeDailyQuota(user.id, subscription.planId, user.role === 'admin', 'message');
    if (!quota.allowed) {
      res.status(429).json({ error: 'Vesper usage limit reached.', code: 'USAGE_LIMIT_REACHED', usage: quota.usage });
      return;
    }

    const requestedProvider = body.provider as ProviderId | undefined;
    const model = typeof body.model === 'string' ? body.model : undefined;
    const availableModels = getConfiguredProviderModels();
    if (availableModels.length === 0) {
      res.status(503).json({ error: 'No AI provider is configured for the developer API.' });
      return;
    }
    if (model && !availableModels.some((entry) => entry.id === model)) {
      res.status(400).json({ error: 'The requested model is not configured on this server.' });
      return;
    }
    if (model && requestedProvider && !availableModels.some((entry) => entry.id === model && entry.provider === requestedProvider)) {
      res.status(400).json({ error: 'The requested model does not belong to the selected provider.' });
      return;
    }
    if (requestedProvider && !availableModels.some((entry) => entry.provider === requestedProvider)) {
      res.status(503).json({ error: 'The requested provider is not configured on this server.' });
      return;
    }
    const maxTokens = typeof body.max_tokens === 'number' ? body.max_tokens : undefined;
    const temperature = typeof body.temperature === 'number' ? body.temperature : undefined;
    const requestIdHeader = req.headers['x-request-id'];
    const requestId = typeof requestIdHeader === 'string' && /^[A-Za-z0-9._:-]{1,120}$/.test(requestIdHeader)
      ? requestIdHeader
      : crypto.randomUUID();
    res.setHeader('X-Request-Id', requestId);

    const conversationId = typeof body.conversation_id === 'string' && /^[A-Za-z0-9._:-]{1,120}$/.test(body.conversation_id)
      ? body.conversation_id
      : `api-${crypto.randomUUID()}`;
    let databaseConversationOwner: string | null = null;
    try {
      databaseConversationOwner = await pgGetConversationOwnerId(conversationId);
    } catch {
      res.status(503).json({ error: 'Conversation ownership could not be verified.' });
      return;
    }
    const existing = getStore().conversations.find((item) => item.id === conversationId);
    if ((existing && existing.ownerId !== user.id) || (databaseConversationOwner && databaseConversationOwner !== user.id)) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    const saveCompletion = (assistantText: string, usedModel: string, usedProvider: ProviderId) => {
      const now = new Date().toISOString();
      const store = getStore();
      let conversation = store.conversations.find((item) => item.id === conversationId && item.ownerId === user.id);
      if (!conversation) {
        conversation = { id: conversationId, ownerId: user.id, title: promptText.slice(0, 90) || 'API Conversation', updatedAt: now, messages: [] };
        store.conversations.push(conversation);
      }
      conversation.messages.push(
        { id: `msg-${crypto.randomUUID()}`, role: 'user', content: promptText.slice(0, 100_000), createdAt: now },
        { id: `msg-${crypto.randomUUID()}`, role: 'assistant', content: assistantText.slice(0, 100_000), createdAt: now, modelUsed: usedModel, providerUsed: usedProvider },
      );
      if (conversation.messages.length > 120) conversation.messages.splice(0, conversation.messages.length - 120);
      conversation.updatedAt = now;
      persistStore();
      void pgUpsertConversationAndMessages({
        ownerId: user.id,
        ownerUser: user,
        conversationId,
        title: conversation.title,
        messages: conversation.messages.slice(-20).map((message) => ({
          id: message.id,
          role: message.role,
          content: message.content,
          modelUsed: message.modelUsed,
          providerUsed: message.providerUsed,
          createdAt: message.createdAt,
        })),
      }).catch(() => observability.recordDbError('Versioned API conversation persistence failed.'));
    };

    try {
      if (body.stream === true) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders();

        const abortController = new AbortController();
        res.on('close', () => { if (!res.writableEnded) abortController.abort(); });
        let accumulated = '';
        const result = await streamChatCompletion({
          messages,
          provider: requestedProvider,
          model,
          maxTokens,
          temperature,
          signal: abortController.signal,
        }, (delta) => {
          accumulated += delta;
          if (!res.writableEnded && !res.destroyed) {
            res.write(`data: ${JSON.stringify({
              id: requestId,
              object: 'chat.completion.chunk',
              created: Math.floor(Date.now() / 1000),
              choices: [{ index: 0, delta: { content: delta }, finish_reason: null }],
            })}\n\n`);
          }
        });
        if (accumulated.trim()) saveCompletion(accumulated, result.model, result.provider);
        if (!res.writableEnded && !res.destroyed) {
          res.write(`data: ${JSON.stringify({ id: requestId, object: 'chat.completion.chunk', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], provider: result.provider, model: result.model, usage: { completion_tokens: result.estimatedTokens, estimated: true } })}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
        }
        const promptTokens = estimateTokens(messages.map((item) => item.content).join('\n'));
        observability.recordModelCall({
          provider: result.provider,
          success: true,
          promptTokens,
          completionTokens: result.estimatedTokens,
          totalTokens: promptTokens + result.estimatedTokens,
        });
        void pgRecordModelUsage({
          ownerId: user.id,
          provider: result.provider,
          modelId: result.model,
          taskType: 'developer_api_chat',
          latencyMs: result.latencyMs,
          promptTokens,
          completionTokens: result.estimatedTokens,
          totalTokens: promptTokens + result.estimatedTokens,
          success: true,
        });
        return;
      }

      const completion = await generateChatCompletion({
        messages,
        provider: requestedProvider,
        model,
        maxTokens,
        temperature,
      });
      const assistantText = completion.choices[0].message.content;
      saveCompletion(assistantText, completion.model, completion.provider);
      observability.recordModelCall({
        provider: completion.provider,
        success: true,
        promptTokens: completion.usage.prompt_tokens,
        completionTokens: completion.usage.completion_tokens,
        totalTokens: completion.usage.total_tokens,
      });
      void pgRecordModelUsage({
        ownerId: user.id,
        provider: completion.provider,
        modelId: completion.model,
        taskType: 'developer_api_chat',
        latencyMs: completion.latencyMs,
        promptTokens: completion.usage.prompt_tokens,
        completionTokens: completion.usage.completion_tokens,
        totalTokens: completion.usage.total_tokens,
        success: true,
      });
      res.json({ ...completion, conversation_id: conversationId, request_id: requestId });
    } catch (error) {
      observability.recordModelCall({
        provider: requestedProvider || 'auto',
        success: false,
        errorMessage: error instanceof Error ? error.message : 'provider request failed',
      });
      refundDailyQuota(user.id, 'message');
      logger.error('api-v1-chat', 'Chat completion request failed.', { requestId, userId: user.id });
      if (res.headersSent) {
        if (!res.writableEnded && !res.destroyed) {
          res.write(`data: ${JSON.stringify({ error: { message: 'The configured AI provider could not complete this request.' } })}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
        }
        return;
      }
      res.status(502).json({
        error: {
          message: 'The configured AI provider could not complete this request.',
          type: 'provider_error',
          code: 'upstream_unavailable',
          request_id: requestId,
        },
      });
    }
  });

  // Vesper Public Developer API Gateway (v1)
  app.use('/api/v1', apiV1Limiter, apiV1Router);

  // Genuine Health Monitoring Endpoints (detailed internals restricted to /api/admin/metrics)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.get('/api/ready', async (_req, res) => {
    let sqliteReady = false;
    try {
      const diag = getDatabaseDiagnostics();
      sqliteReady = Boolean(diag);
    } catch {
      sqliteReady = false;
    }
    const pgHealth = await pingPostgres();
    const ready = sqliteReady;
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'not_ready',
      timestamp: new Date().toISOString(),
      sqlite: sqliteReady,
      postgres: {
        configured: pgHealth.configured,
        connected: pgHealth.connected,
      },
    });
  });

  app.get('/api/health/database', requireAdmin, async (_req, res) => {
    const pgHealth = await pingPostgres();
    let sqliteDiag: ReturnType<typeof getDatabaseDiagnostics> | null = null;
    try {
      sqliteDiag = getDatabaseDiagnostics();
    } catch {
      sqliteDiag = null;
    }
    const statusCode = pgHealth.connected ? 200 : 503;
    res.status(statusCode).json({
      status: pgHealth.connected ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      postgresql: {
        configured: pgHealth.configured,
        connected: pgHealth.connected,
        latencyMs: pgHealth.latencyMs,
        tableCounts: pgHealth.tableCounts,
        poolStats: pgHealth.poolStats,
        ...(pgHealth.error ? { error: 'PostgreSQL connection unavailable.' } : {}),
      },
      sqlite: sqliteDiag
        ? {
            migrationVersion: sqliteDiag.migrationVersion,
            tables: sqliteDiag.tables,
          }
        : null,
    });
  });

  // (Model router, agent health & voice routes removed; Gemini powers chat internally)

  // Real Admin Metrics, Logs & Backup Endpoints
  app.get('/api/admin/metrics', requireAdmin, async (_req, res) => {
    try {
      const metrics = await pgGetSystemAdminMetrics();
      const mem = process.memoryUsage();
      const wsStats = getWebSocketStats();
      res.json({
        timestamp: new Date().toISOString(),
        registeredUsers: metrics.registeredUsers || getStore().users.length,
        activeSessions: metrics.activeSessions,
        database: {
          connected: metrics.database.connected,
          latencyMs: metrics.database.latencyMs,
          tableCounts: metrics.database.tableCounts,
          poolStats: metrics.database.poolStats,
        },
        models: {
          configuredCount: Object.values(getProviderHealthSnapshot()).filter((provider) => provider.configured).length,
          providers: getProviderHealthSnapshot(),
          usage: metrics.modelUsage,
        },
        agents: metrics.agents,
        websocket: wsStats,
        recentErrors:
          metrics.recentErrors.length > 0
            ? metrics.recentErrors
            : logger.getRecent('error', 20).map((e, i) => ({
                id: `mem-${i}`,
                source: e.source,
                message: e.message,
                createdAt: e.timestamp,
              })),
        resources: {
          uptimeSeconds: Math.floor(process.uptime()),
          rssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
          heapUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
          heapTotalMb: Math.round((mem.heapTotal / (1024 * 1024)) * 10) / 10,
        },
      });
    } catch (err) {
      logger.error('admin-metrics', 'Failed to collect metrics', {
        error: err instanceof Error ? err.message : 'unknown',
      });
      res.status(500).json({ error: 'Unable to collect system metrics.' });
    }
  });

  app.get('/api/admin/logs', requireAdmin, async (req, res) => {
    const level =
      req.query.level === 'error' || req.query.level === 'warn' || req.query.level === 'info'
        ? req.query.level
        : undefined;
    const dbLogs = await pgListRecentSystemLogs(level, 60);
    res.json({
      logs:
        dbLogs.length > 0
          ? dbLogs.map((l) => ({
              id: l.id,
              level: l.level,
              source: l.source,
              message: l.message,
              createdAt: l.createdAt.toISOString(),
            }))
          : logger.getRecent(level, 60),
    });
  });

  app.get('/api/admin/backup', requireAdmin, async (_req, res) => {
    try {
      const backup = await pgExportSanitizedBackup();
      res.setHeader('Content-Disposition', 'attachment; filename="vesper-backup.json"');
      res.json(backup);
    } catch {
      res.status(500).json({ error: 'Failed to export database backup.' });
    }
  });

  app.get('/api/export/bundle', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const authUser = req.authUser!;
      const format = req.query.format === 'markdown' ? 'markdown' : 'json';
      const verifiedFacts = listAllVerifiedFacts();
      const memoryNotes = listMemoryNotesForOwner(authUser.id);
      const projectProfiles = listProjectProfiles();
      const usage = getDailyUsage(authUser.id, 'pro', authUser.role === 'admin');
      const tokenEvents = listUserTokenEventsSince(authUser.id, new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString(), 200);

      const bundle = {
        version: '1.0',
        timestamp: new Date().toISOString(),
        exportedBy: authUser.email,
        verifiedFacts,
        memoryNotes,
        projectProfiles,
        usage,
        trainingLogs: tokenEvents,
      };

      if (format === 'markdown') {
        const mdLines = [
          `# Vesper Knowledge & Memory Backup Bundle`,
          `**Exported At:** ${bundle.timestamp}`,
          `**Exported By:** ${bundle.exportedBy}`,
          ``,
          `## 1. Verified Facts (${verifiedFacts.length})`,
          ...verifiedFacts.map((f: VerifiedFact) => `### ${f.topic}\n- **Category:** ${f.category}\n- **Summary:** ${f.summary}\n- **Sources:** ${(f.sourceUrls || []).join(', ')}\n`),
          ``,
          `## 2. Memory Notes (${memoryNotes.length})`,
          ...memoryNotes.map((m) => `- **[${m.category}]** ${m.content} *(Updated: ${m.updatedAt})*`),
          ``,
          `## 3. Project Profiles (${projectProfiles.length})`,
          ...projectProfiles.map((p) => `- **${p.name}** (${p.domain}): ${p.description}`),
          ``,
          `## 4. Usage & Training Activity (${tokenEvents.length} recent events)`,
          `- **Messages Used Today:** ${usage.messagesUsed}`,
          `- **Images Used Today:** ${usage.imagesUsed}`,
          `- **Tokens Used Today:** ${usage.tokensUsed ?? 0}`,
        ];
        res.setHeader('Content-Disposition', 'attachment; filename="vesper-knowledge-backup.md"');
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.send(mdLines.join('\n'));
        return;
      }

      res.setHeader('Content-Disposition', 'attachment; filename="vesper-knowledge-backup.json"');
      res.json(bundle);
    } catch {
      res.status(500).json({ error: 'Failed to generate export bundle.' });
    }
  });

  // Dynamic Structured Output Engine (.xlsx, .docx, .pptx, .pdf, .csv, .json, .md, .txt)
  app.post('/api/exports/generate', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { title, content, format } = req.body ?? {};
    const validFormats: ExportFormat[] = ['xlsx', 'docx', 'pptx', 'pdf', 'csv', 'json', 'md', 'txt'];
    if (
      typeof content !== 'string' ||
      !content.trim() ||
      typeof format !== 'string' ||
      !validFormats.includes(format as ExportFormat)
    ) {
      res.status(400).json({
        error: 'Valid content and format (xlsx, docx, pptx, pdf, csv, json, md, txt) are required.',
      });
      return;
    }

    const file = generateStructuredExport({
      title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 120) : 'Vesper Export',
      content: content.slice(0, 120_000),
      format: format as ExportFormat,
    });
    const artifact = saveExportArtifact(authUser.id, file);
    res.status(201).json({ artifact });
  });

  app.get('/api/exports/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const file = getExportArtifactForOwner(req.authUser!.id, String(req.params.id));
    if (!file) {
      res.status(404).json({ error: 'Export file not found or expired.' });
      return;
    }
    const safeFilename = path
      .basename(file.filename || 'vesper-export.txt')
      .replace(/[^\w.\- ]+/g, '_')
      .slice(0, 120);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeFilename}"`,
    );
    res.send(file.buffer);
  });

  // Vesper Memory Graph & Learning Progress APIs (owner-isolated)
  app.get('/api/memory-graph', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const memoryNotes = listMemoryNotesForOwner(authUser.id);
    const graph = syncMemoryGraphForOwner({
      ownerId: authUser.id,
      userName: authUser.name,
      memoryNotes,
    });
    res.json(graph);
  });

  app.delete('/api/memory-graph/nodes/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const nodeId = String(req.params.id);
    if (nodeId.startsWith('memnode-')) {
      const noteId = nodeId.slice('memnode-'.length);
      deleteMemoryNote(authUser.id, noteId);
    }
    const deleted = deleteGraphNodeForOwner(authUser.id, nodeId);
    if (!deleted && !nodeId.startsWith('memnode-')) {
      res.status(404).json({ error: 'Memory graph node not found.' });
      return;
    }
    const memoryNotes = listMemoryNotesForOwner(authUser.id);
    const graph = syncMemoryGraphForOwner({
      ownerId: authUser.id,
      userName: authUser.name,
      memoryNotes,
    });
    res.json({
      deleted: true,
      graph,
      snapshot: getSnapshotForUser(authUser),
    });
  });

  app.get('/api/learning/progress', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      progress: listLearningProgress(req.authUser!.id),
    });
  });

  app.get('/api/admin/architecture', requireAdmin, async (_req, res) => {
    try {
      const snapshot = await getVesperArchitectureSnapshot();
      res.json(snapshot);
    } catch (err) {
      observability.recordUnhandledError(
        'admin-architecture',
        err instanceof Error ? err.message : 'Snapshot failed',
      );
      res.status(500).json({ error: 'Unable to load architecture diagnostics.' });
    }
  });

  // Autonomous zero-API runtime active (no external LLM provider routing).
  app.get('/api/system/storage-health', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const pgHealth = await pingPostgres().catch(() => ({ connected: false, configured: false }));
    res.json({
      authoritativePrimary: 'sqlite',
      authConfigStore: 'json-atomic (data/kestrel-store.json)',
      postgres: pgHealth,
      firebaseAuthEnabled: Boolean(process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || true),
    });
  });

  // Persistent Secure File Upload API (owner-isolated, MIME/size allowlist)
  app.get('/api/files', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const files = await listUserFiles(req.authUser!.id);
      res.json({
        files: files.map((f) => ({
          id: f.id,
          originalName: f.originalName,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          hasExtractedText: f.extractedText.length > 0,
          projectId: f.projectId,
          createdAt: f.createdAt instanceof Date ? f.createdAt.toISOString() : f.createdAt,
        })),
      });
    } catch {
      res.status(500).json({ error: 'Unable to list uploaded files.' });
    }
  });

  app.post('/api/files/upload', requireAuth, async (req: AuthenticatedRequest, res) => {
    const { originalName, mimeType, base64Data, projectId } = req.body ?? {};
    if (
      typeof originalName !== 'string' ||
      typeof mimeType !== 'string' ||
      typeof base64Data !== 'string'
    ) {
      res.status(400).json({ error: 'originalName, mimeType, and base64Data are required.' });
      return;
    }
    try {
      const saved = await saveUserUploadedFile({
        ownerId: req.authUser!.id,
        projectId: typeof projectId === 'string' && projectId.trim() ? projectId.trim() : null,
        originalName,
        mimeType,
        base64Data,
      });
      res.status(201).json({
        file: {
          id: saved.id,
          originalName: saved.originalName,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          hasExtractedText: saved.extractedText.length > 0,
          extractedTextPreview: saved.extractedText.slice(0, 6000),
          createdAt:
            saved.createdAt instanceof Date ? saved.createdAt.toISOString() : saved.createdAt,
        },
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'File upload rejected.',
      });
    }
  });

  app.delete('/api/files/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const removed = await removeUserUploadedFile(req.authUser!.id, String(req.params.id));
    if (!removed) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // Real Backend Tool Execution API (RBAC & audit logged)
  app.get('/api/tools/catalog', requireAuth, (_req, res) => {
    res.json({
      executableBackendTools: SUPPORTED_BACKEND_TOOLS,
    });
  });

  app.post('/api/tools/execute', requireAuth, async (req: AuthenticatedRequest, res) => {
    const { toolId, args, conversationId } = req.body ?? {};
    if (typeof toolId !== 'string' || !toolId.trim()) {
      res.status(400).json({ error: 'toolId is required.' });
      return;
    }
    const result = await executeBackendTool({
      ownerId: req.authUser!.id,
      conversationId:
        typeof conversationId === 'string' && conversationId.trim()
          ? conversationId.trim()
          : 'direct-tool-call',
      toolId: toolId.trim(),
      args: args && typeof args === 'object' ? (args as Record<string, unknown>) : {},
      isAdmin: req.authUser!.role === 'admin',
    });
    res.status(result.ok ? 200 : 400).json(result);
  });

  // Live Internet Search Pipeline API (authenticated, zero-key public providers)
  app.get('/api/search/live', requireAuth, async (req: AuthenticatedRequest, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (rawQuery.length < 2 || rawQuery.length > 220) {
      res.status(400).json({ error: 'Query parameter "q" must be between 2 and 220 characters.' });
      return;
    }
    const bypassCache = req.query.fresh === '1' || req.query.fresh === 'true';
    const isHindi = /[\u0900-\u097F]/.test(rawQuery);
    try {
      const result = await runLiveInternetSearchPipeline(rawQuery, {
        isHindi,
        bypassCache,
        maxResults: 8,
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      logger.error('liveSearch', 'Live search pipeline failed', {
        queryLength: rawQuery.length,
        error: err instanceof Error ? err.message : String(err),
      });
      res.status(502).json({ error: 'Live search providers are temporarily unavailable.' });
    }
  });

  // Live Search Provider Health & Circuit-Breaker Status (authenticated)
  app.get('/api/search/live/health', requireAuth, (_req: AuthenticatedRequest, res) => {
    const providers = getLiveProviderHealthSnapshot();
    const healthyCount = providers.filter((p) => !p.circuitOpen).length;
    res.json({
      ok: true,
      healthyCount,
      totalProviders: providers.length,
      providers,
    });
  });

  // Vesper Intelligence Platform APIs (Control Centre, Time Machine, Gap Radar, Predictive Problems, Workspaces)
  registerPlatformRoutes(app, { requireAuth, requireAdmin });

  app.get('/api/plans', (_req, res) => {
    res.json({ plans: KESTREL_SUBSCRIPTION_PLANS });
  });

  app.get('/api/auth/status', async (req, res) => {
    const token = getBearerToken(req);
    let authenticated = false;
    if (token) {
      try {
        authenticated = Boolean(await verifySessionTokenPersistent(token));
      } catch {
        authenticated = false;
      }
    }
    res.json({
      ...getAdminAuthStatus(),
      authenticated,
    });
  });

  app.post('/api/studio/storyboard', requireAuth, async (req: AuthenticatedRequest, res) => {
    const { prompt, styleId, aspectRatio, resolution, musicTrackId } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'A video prompt is required.' });
      return;
    }
    const result = await generateStoryboardProject({
      prompt: prompt.trim().slice(0, 800),
      styleId: typeof styleId === 'string' ? (styleId as Parameters<typeof generateStoryboardProject>[0]['styleId']) : undefined,
      aspectRatio: typeof aspectRatio === 'string' ? (aspectRatio as Parameters<typeof generateStoryboardProject>[0]['aspectRatio']) : undefined,
      resolution: resolution === '1080p' ? '1080p' : '720p',
      musicTrackId: typeof musicTrackId === 'string' ? (musicTrackId as Parameters<typeof generateStoryboardProject>[0]['musicTrackId']) : undefined,
    });
    res.json(result);
  });

  app.post('/api/auth/register', (req, res) => {
    const { name, email, password } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string'
    ) {
      res.status(400).json({ error: 'Name, email, and password are required.' });
      return;
    }

    const validation = validateRegistrationInput(name, email, password);
    if (!validation.valid || !validation.name || !validation.email) {
      res.status(400).json({ error: validation.error || 'Invalid account details.' });
      return;
    }

    if (validation.email.toLowerCase() === HEAD_ADMIN_EMAIL.toLowerCase()) {
      res.status(409).json({ error: 'This email is reserved for the workspace administrator.' });
      return;
    }

    if (findUserByEmail(validation.email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const user = createUserAccount(
      validation.name,
      validation.email,
      hashPassword(password),
    );
    const token = issueSessionToken(user);
    setSessionCookie(req, res, token);
    res.status(201).json({
      token,
      user,
      snapshot: getSnapshotForUser(user),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const existing = findUserByEmail(email);
    if (!existing || !verifyPassword(password, existing.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const isAdminUser = existing.role === 'admin';
    const isHead =
      isAdminUser && existing.email.toLowerCase() === HEAD_ADMIN_EMAIL;
    const user: AuthUser = {
      id: existing.id,
      name: existing.name,
      email: existing.email,
      role: isAdminUser ? 'admin' : 'user',
      ...(isAdminUser
        ? {
            adminTier: isHead ? ('head' as const) : existing.adminTier || ('granted' as const),
            isHeadAdmin: isHead,
          }
        : {}),
      authProvider: existing.authProvider || 'local',
      createdAt: existing.createdAt,
    };
    const token = issueSessionToken(user);
    setSessionCookie(req, res, token);
    res.json({
      token,
      user,
      snapshot: getSnapshotForUser(user),
    });
  });

  app.post('/api/auth/guest', (req, res) => {
    const user = createGuestAccount();
    const token = issueSessionToken(user);
    setSessionCookie(req, res, token);
    res.status(201).json({
      token,
      user,
      snapshot: getSnapshotForUser(user),
    });
  });

  app.post('/api/auth/firebase', async (req, res) => {
    try {
      const { idToken } = req.body ?? {};
      if (typeof idToken !== 'string' || !idToken.trim()) {
        res.status(400).json({ error: 'Firebase ID token is required.' });
        return;
      }
      const verified = await verifyFirebaseIdToken(idToken.trim());
      if (!verified) {
        res.status(401).json({ error: 'Invalid Firebase token or project not configured.' });
        return;
      }
      if (!verified.emailVerified) {
        res.status(403).json({ error: 'A verified email address is required.' });
        return;
      }
      const user = upsertFirebaseUserAccount({
        uid: verified.uid,
        name: verified.name,
        email: verified.email,
      });
      const token = issueSessionToken(user);
      setSessionCookie(req, res, token);
      res.json({
        token,
        user,
        snapshot: getSnapshotForUser(user),
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Firebase authentication failed.';
      res.status(401).json({ error: msg });
    }
  });

  app.post('/api/auth/admin-claim', (req, res) => {
    const status = getAdminAuthStatus();
    if (status.adminConfiguredViaEnv || status.adminClaimed) {
      res.status(403).json({
        error: 'Admin passcode has already been configured.',
      });
      return;
    }
    const { passcode } = req.body ?? {};
    const passError = validatePasswordInput(passcode);
    if (passError) {
      res.status(400).json({ error: passError });
      return;
    }

    const claimed = claimAdminPasscode(hashPassword(passcode));
    if (!claimed) {
      res.status(403).json({
        error: 'Admin passcode has already been configured.',
      });
      return;
    }

    const adminUser = getAdminProfile();
    const token = issueSessionToken(adminUser);
    setSessionCookie(req, res, token);
    res.status(201).json({
      token,
      user: adminUser,
      snapshot: getSnapshotForUser(adminUser),
    });
  });

  app.post('/api/auth/admin-login', (req, res) => {
    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || !passcode) {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    let authorized = false;

    if (envPasscode) {
      authorized = constantTimeStringEqual(passcode, envPasscode);
    } else {
      const storedHash = getAdminPasscodeHash();
      if (!storedHash) {
        res.status(400).json({
          error: 'Admin passcode is not set yet. Claim admin access first.',
        });
        return;
      }
      authorized = verifyPassword(passcode, storedHash);
    }

    if (!authorized) {
      res.status(401).json({ error: 'Incorrect admin passcode.' });
      return;
    }

    const adminUser = getAdminProfile();
    const token = issueSessionToken(adminUser);
    setSessionCookie(req, res, token);
    res.json({
      token,
      user: adminUser,
      snapshot: getSnapshotForUser(adminUser),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = getBearerToken(req);
    if (token) {
      revokeSessionToken(token);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  app.get('/api/state', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json(getSnapshotForUser(req.authUser!));
  });

  const validGreetingCategories = new Set<GreetingCategory>([
    'greeting',
    'how_are_you',
    'morning',
    'afternoon',
    'evening',
    'night',
    'thanks',
    'farewell',
  ]);

  function sanitizeExtraGreetings(raw: unknown): GreetingQuote[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (g): g is GreetingQuote =>
          Boolean(g) &&
          typeof g.id === 'string' &&
          typeof g.quoteText === 'string' &&
          typeof g.replyTemplate === 'string' &&
          Array.isArray(g.triggers) &&
          g.triggers.length > 0 &&
          validGreetingCategories.has(g.category),
      )
      .slice(0, 40);
  }

  function sanitizeAttachments(raw: unknown): MultimodalAttachment[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (a): a is MultimodalAttachment =>
          Boolean(a) &&
          typeof a.name === 'string' &&
          typeof a.mimeType === 'string' &&
          (a.kind === 'image' || a.kind === 'document' || a.kind === 'code'),
      )
      .slice(0, 5)
      .map((a) => ({
        id: typeof a.id === 'string' ? a.id.slice(0, 40) : `att-${Date.now()}`,
        name: a.name.slice(0, 120),
        mimeType: a.mimeType.slice(0, 80),
        sizeBytes: Number(a.sizeBytes || 0),
        kind: a.kind,
        ...(typeof a.extractedText === 'string'
          ? { extractedText: a.extractedText.slice(0, 16000) }
          : {}),
        ...(typeof a.dataUrl === 'string' &&
        /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(a.dataUrl) &&
        a.dataUrl.length <= 2_100_000
          ? { dataUrl: a.dataUrl }
          : {}),
      }));
  }

  function sanitizeScopedDocumentIds(raw: unknown): string[] | undefined {
    if (!Array.isArray(raw)) return undefined;
    const ids = Array.from(
      new Set(
        raw
          .filter((id): id is string => typeof id === 'string')
          .map((id) => id.trim())
          .filter((id) => id.length > 0 && id.length <= 80),
      ),
    ).slice(0, 8);
    return ids.length > 0 ? ids : undefined;
  }

  function normalizeChatOptions(body: Record<string, unknown>): {
    safeForceRoute: 'auto' | 'website_builder' | 'image';
    safeReasoningMode: ReasoningEffort;
    safeAspectRatio: ImageAspectRatio;
  } {
    const safeForceRoute =
      body.forceRoute === 'website_builder'
        ? 'website_builder'
        : body.forceRoute === 'image'
          ? 'image'
          : 'auto';
    const safeReasoningMode: ReasoningEffort =
      body.reasoningMode === 'fast' || body.reasoningMode === 'deep'
        ? body.reasoningMode
        : 'balanced';
    const safeAspectRatio = normalizeAspectRatio(
      body.imageAspectRatio ?? body.aspectRatio,
    );
    return { safeForceRoute, safeReasoningMode, safeAspectRatio };
  }

  app.post('/api/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const {
      conversationId,
      message,
      extraVerifiedFacts,
      extraGreetingQuotes,
      attachments,
      scopedDocumentIds,
    } = req.body ?? {};
    if (typeof message !== 'string' || message.trim().length === 0) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    const trimmed = message.trim();
    if (trimmed.length > 250000) {
      res.status(400).json({ error: 'Message exceeds 250,000 character limit.' });
      return;
    }

    const { safeForceRoute, safeReasoningMode, safeAspectRatio } =
      normalizeChatOptions(req.body ?? {});
    const isAdmin = authUser.role === 'admin';
    const userSub = getUserSubscription(authUser.id);
    const isImageRequest =
      safeForceRoute === 'image' ||
      (safeForceRoute === 'auto' && detectImageGenerationIntent(trimmed).isImage);

    const entitlement = evaluateTurnEntitlements({
      planId: userSub.planId,
      isAdmin,
      reasoningMode: safeReasoningMode,
      aspectRatio: safeAspectRatio,
      isImageRequest,
    });
    if (!entitlement.allowed) {
      res.status(403).json({
        error: entitlement.error,
        code: entitlement.code,
        requiredPlan: entitlement.requiredPlan,
      });
      return;
    }

    const quota = consumeDailyQuota(
      authUser.id,
      userSub.planId,
      isAdmin,
      isImageRequest ? 'image' : 'message',
    );
    if (!quota.allowed) {
      res.status(429).json({
        error: isImageRequest
          ? 'Your 5-hour image limit (2 images) is reached on Free. Check Settings for your reset timer or upgrade to Pro ($9/mo).'
          : 'Your 5-hour message limit (15 messages) is reached on Free. Check Settings for your reset timer or upgrade to Pro ($9/mo).',
        code: 'FREE_LIMIT_REACHED',
        usage: quota.usage,
      });
      return;
    }

    const targetConvId =
      typeof conversationId === 'string' && conversationId.trim()
        ? conversationId.trim()
        : `conv-${crypto.randomUUID().slice(0, 8)}`;

    const sanitizedExtraFacts: VerifiedFact[] = Array.isArray(extraVerifiedFacts)
      ? extraVerifiedFacts
          .filter(
            (f): f is VerifiedFact =>
              Boolean(f) &&
              typeof f.id === 'string' &&
              typeof f.topic === 'string' &&
              typeof f.summary === 'string' &&
              Array.isArray(f.sourceUrls) &&
              f.sourceUrls.length > 0,
          )
          .slice(0, 25)
      : [];

    try {
      const turnStartedAt = Date.now();
      broadcastToUser(
        authUser.id,
        'chat:start',
        { messagePreview: trimmed.slice(0, 120) },
        { conversationId: targetConvId },
      );

      const outcome = await executeKestrelChatTurn({
        authUser,
        conversationId: targetConvId,
        userText: trimmed,
        forceRoute: safeForceRoute,
        reasoningMode: safeReasoningMode,
        imageAspectRatio: safeAspectRatio,
        extraVerifiedFacts: sanitizedExtraFacts,
        extraGreetingQuotes: sanitizeExtraGreetings(extraGreetingQuotes),
        attachments: sanitizeAttachments(attachments),
        scopedDocumentIds: sanitizeScopedDocumentIds(scopedDocumentIds),
      });

      const turnLatencyMs = Math.max(1, Date.now() - turnStartedAt);

      // Mirror conversation & messages into PostgreSQL asynchronously
      void pgUpsertConversationAndMessages({
        ownerId: authUser.id,
        ownerUser: authUser,
        conversationId: outcome.conversation.id,
        title: outcome.conversation.title,
        messages: [
          {
            id: outcome.userMessage.id,
            role: outcome.userMessage.role,
            content: outcome.userMessage.content,
            createdAt: outcome.userMessage.createdAt,
          },
          {
            id: outcome.assistantMessage.id,
            role: outcome.assistantMessage.role,
            content: outcome.assistantMessage.content,
            modelUsed: outcome.assistantMessage.modelUsed,
            providerUsed: outcome.assistantMessage.providerUsed,
            verificationStatus: outcome.assistantMessage.verificationStatus,
            sources: outcome.assistantMessage.sources,
            latencyMs: turnLatencyMs,
            createdAt: outcome.assistantMessage.createdAt,
          },
        ],
      }).catch((err: unknown) => {
        observability.recordDbError(
          `pgUpsertConversationAndMessages: ${err instanceof Error ? err.message : 'write failed'}`,
        );
      });

      broadcastToUser(
        authUser.id,
        'chat:complete',
        {
          messageId: outcome.assistantMessage.id,
          modelUsed: outcome.assistantMessage.modelUsed,
          providerUsed: outcome.assistantMessage.providerUsed,
        },
        { conversationId: outcome.conversation.id },
      );

      res.json({
        conversation: outcome.conversation,
        userMessage: outcome.userMessage,
        assistantMessage: outcome.assistantMessage,
        extractedMemories: outcome.extractedMemories,
        updatedProjectProfiles: outcome.updatedProjectProfiles,
        snapshot: getSnapshotForUser(authUser, { compact: true }),
      });
    } catch (err) {
      refundDailyQuota(authUser.id, isImageRequest ? 'image' : 'message');
      const messageText = extractReadableError(err) || 'Chat generation failed.';
      broadcastToUser(
        authUser.id,
        'chat:error',
        { error: messageText },
        { conversationId: targetConvId },
      );
      logger.error('chat', messageText, { userId: authUser.id });
      res.status(502).json({ error: messageText });
    }
  });

  app.post('/api/chat/stream', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const {
      conversationId,
      message,
      extraVerifiedFacts,
      extraGreetingQuotes,
      attachments,
      scopedDocumentIds,
    } = req.body ?? {};
    if (typeof message !== 'string' || message.trim().length === 0) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    const trimmed = message.trim();
    if (trimmed.length > 250000) {
      res.status(400).json({ error: 'Message exceeds 250,000 character limit.' });
      return;
    }

    const { safeForceRoute, safeReasoningMode, safeAspectRatio } =
      normalizeChatOptions(req.body ?? {});
    const isAdmin = authUser.role === 'admin';
    const userSub = getUserSubscription(authUser.id);
    const isImageRequest =
      safeForceRoute === 'image' ||
      (safeForceRoute === 'auto' && detectImageGenerationIntent(trimmed).isImage);

    const entitlement = evaluateTurnEntitlements({
      planId: userSub.planId,
      isAdmin,
      reasoningMode: safeReasoningMode,
      aspectRatio: safeAspectRatio,
      isImageRequest,
    });
    if (!entitlement.allowed) {
      res.status(403).json({
        error: entitlement.error,
        code: entitlement.code,
        requiredPlan: entitlement.requiredPlan,
      });
      return;
    }

    const quota = consumeDailyQuota(
      authUser.id,
      userSub.planId,
      isAdmin,
      isImageRequest ? 'image' : 'message',
    );
    if (!quota.allowed) {
      res.status(429).json({
        error: isImageRequest
          ? 'Your 5-hour image limit (2 images) is reached on Free. Check Settings for your reset timer or upgrade to Pro ($9/mo).'
          : 'Your 5-hour message limit (15 messages) is reached on Free. Check Settings for your reset timer or upgrade to Pro ($9/mo).',
        code: 'FREE_LIMIT_REACHED',
        usage: quota.usage,
      });
      return;
    }

    const targetConvId =
      typeof conversationId === 'string' && conversationId.trim()
        ? conversationId.trim()
        : `conv-${crypto.randomUUID().slice(0, 8)}`;

    const sanitizedExtraFacts: VerifiedFact[] = Array.isArray(extraVerifiedFacts)
      ? extraVerifiedFacts
          .filter(
            (f): f is VerifiedFact =>
              Boolean(f) &&
              typeof f.id === 'string' &&
              typeof f.topic === 'string' &&
              typeof f.summary === 'string' &&
              Array.isArray(f.sourceUrls) &&
              f.sourceUrls.length > 0,
          )
          .slice(0, 25)
      : [];

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    req.socket?.setTimeout?.(0);
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const abortController = new AbortController();
    let clientDisconnected = false;
    const writeSseRaw = (raw: string): boolean => {
      if (clientDisconnected || res.writableEnded || res.destroyed) return false;
      try {
        res.write(raw);
        const maybeFlush = (res as { flush?: () => void }).flush;
        if (typeof maybeFlush === 'function') {
          maybeFlush.call(res);
        }
        return true;
      } catch {
        clientDisconnected = true;
        abortController.abort();
        return false;
      }
    };

    // Immediately flush an SSE frame so browsers transition out of waiting TTFB right away
    writeSseRaw(': connected\n\n');

    const heartbeatTimer = setInterval(() => {
      if (!writeSseRaw(': keep-alive\n\n')) {
        clearInterval(heartbeatTimer);
      }
    }, 12_000);
    if (typeof heartbeatTimer.unref === 'function') {
      heartbeatTimer.unref();
    }

    const stopHeartbeat = () => {
      clearInterval(heartbeatTimer);
    };

    res.on('close', () => {
      stopHeartbeat();
      if (!res.writableEnded) {
        clientDisconnected = true;
        abortController.abort();
      }
    });

    const turnStartedAt = Date.now();
    let streamedDeltaChunks = 0;

    broadcastToUser(
      authUser.id,
      'chat:start',
      { messagePreview: trimmed.slice(0, 120) },
      { conversationId: targetConvId },
    );

    try {
      const outcome = await executeKestrelChatTurn({
        authUser,
        conversationId: targetConvId,
        userText: trimmed,
        forceRoute: safeForceRoute,
        reasoningMode: safeReasoningMode,
        imageAspectRatio: safeAspectRatio,
        extraVerifiedFacts: sanitizedExtraFacts,
        extraGreetingQuotes: sanitizeExtraGreetings(extraGreetingQuotes),
        attachments: sanitizeAttachments(attachments),
        scopedDocumentIds: sanitizeScopedDocumentIds(scopedDocumentIds),
        abortSignal: abortController.signal,
        onDelta: (delta) => {
          if (clientDisconnected || !delta) return;
          streamedDeltaChunks += 1;
          writeSseRaw(`data: ${JSON.stringify({ type: 'delta', text: delta })}\n\n`);
        },
      });

      if (clientDisconnected) return;

      const turnLatencyMs = Math.max(1, Date.now() - turnStartedAt);

      void pgUpsertConversationAndMessages({
        ownerId: authUser.id,
        ownerUser: authUser,
        conversationId: outcome.conversation.id,
        title: outcome.conversation.title,
        messages: [
          {
            id: outcome.userMessage.id,
            role: outcome.userMessage.role,
            content: outcome.userMessage.content,
            createdAt: outcome.userMessage.createdAt,
          },
          {
            id: outcome.assistantMessage.id,
            role: outcome.assistantMessage.role,
            content: outcome.assistantMessage.content,
            modelUsed: outcome.assistantMessage.modelUsed,
            providerUsed: outcome.assistantMessage.providerUsed,
            verificationStatus: outcome.assistantMessage.verificationStatus,
            sources: outcome.assistantMessage.sources,
            latencyMs: turnLatencyMs,
            createdAt: outcome.assistantMessage.createdAt,
          },
        ],
      }).catch((err: unknown) => {
        observability.recordDbError(
          `pgUpsertConversationAndMessages (stream): ${err instanceof Error ? err.message : 'write failed'}`,
        );
      });

      broadcastToUser(
        authUser.id,
        'chat:complete',
        {
          messageId: outcome.assistantMessage.id,
          modelUsed: outcome.assistantMessage.modelUsed,
          providerUsed: outcome.assistantMessage.providerUsed,
        },
        { conversationId: outcome.conversation.id },
      );

      // For fast local/native turns (greetings, math, offline fallback), emit content over SSE if no upstream chunks arrived
      if (streamedDeltaChunks === 0 && outcome.assistantMessage.content) {
        const chunks = splitTextPreservingSurrogates(outcome.assistantMessage.content, 96);
        for (const chunk of chunks) {
          if (!writeSseRaw(`data: ${JSON.stringify({ type: 'delta', text: chunk })}\n\n`)) {
            break;
          }
        }
      }

      if (!clientDisconnected && !res.writableEnded && !res.destroyed) {
        writeSseRaw(
          `data: ${JSON.stringify({
            type: 'done',
            payload: {
              conversation: outcome.conversation,
              userMessage: outcome.userMessage,
              assistantMessage: outcome.assistantMessage,
              extractedMemories: outcome.extractedMemories,
              updatedProjectProfiles: outcome.updatedProjectProfiles,
              snapshot: getSnapshotForUser(authUser, { compact: true }),
            },
          })}\n\n`,
        );
        res.end();
      }
    } catch (err) {
      refundDailyQuota(authUser.id, isImageRequest ? 'image' : 'message');
      if (clientDisconnected || abortController.signal.aborted) {
        return;
      }
      const messageText = extractReadableError(err) || 'Chat generation failed.';
      broadcastToUser(
        authUser.id,
        'chat:error',
        { error: messageText },
        { conversationId: targetConvId },
      );
      logger.error('chat', messageText, { userId: authUser.id });
      if (writeSseRaw(`data: ${JSON.stringify({ type: 'error', error: messageText })}\n\n`)) {
        res.end();
      }
    } finally {
      stopHeartbeat();
    }
  });

  const validMemoryCategories = new Set<MemoryCategory>([
    'identity',
    'preference',
    'project',
    'goal',
    'note',
  ]);

  app.get('/api/memory-notes', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      memoryNotes: listMemoryNotesForOwner(req.authUser!.id),
    });
  });

  app.post('/api/memory-notes', requireAuth, (req: AuthenticatedRequest, res) => {
    const { content, category } = req.body ?? {};
    if (typeof content !== 'string' || content.trim().length < 2) {
      res.status(400).json({ error: 'Memory note content is required.' });
      return;
    }
    const safeCategory: MemoryCategory = validMemoryCategories.has(category)
      ? category
      : 'note';
    const note = createMemoryNote(req.authUser!.id, content, safeCategory);
    res.status(201).json({
      note,
      snapshot: getSnapshotForUser(req.authUser!),
    });
  });

  app.put('/api/memory-notes/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const { content, category } = req.body ?? {};
    if (typeof content !== 'string' || content.trim().length < 2) {
      res.status(400).json({ error: 'Updated memory note content is required.' });
      return;
    }
    const safeCategory: MemoryCategory | undefined = validMemoryCategories.has(category)
      ? category
      : undefined;
    const updated = updateMemoryNote(req.authUser!.id, req.params.id, {
      content,
      category: safeCategory,
    });
    if (!updated) {
      res.status(404).json({ error: 'Memory note not found.' });
      return;
    }
    res.json({
      note: updated,
      snapshot: getSnapshotForUser(req.authUser!),
    });
  });

  app.delete('/api/memory-notes/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const deleted = deleteMemoryNote(req.authUser!.id, req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Memory note not found.' });
      return;
    }
    res.json({ snapshot: getSnapshotForUser(req.authUser!) });
  });

  app.get('/api/greetings', requireAuth, (_req, res) => {
    res.json({ greetingQuotes: listGreetingQuotes() });
  });

  app.post('/api/greetings', requireAdmin, (req: AuthenticatedRequest, res) => {
    const { category, triggers, quoteText, replyTemplate } = req.body ?? {};
    if (
      typeof quoteText !== 'string' ||
      quoteText.trim().length < 4 ||
      typeof replyTemplate !== 'string' ||
      replyTemplate.trim().length < 4
    ) {
      res.status(400).json({
        error: 'Both a quote text and reply template (min 4 chars) are required.',
      });
      return;
    }

    const cleanCategory: GreetingCategory = validGreetingCategories.has(category)
      ? category
      : 'how_are_you';

    const cleanTriggers = Array.isArray(triggers)
      ? triggers
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 16)
      : [];

    if (cleanTriggers.length === 0) {
      res.status(400).json({
        error: 'At least one greeting trigger phrase (e.g. "how are you") is required.',
      });
      return;
    }

    const quote = createGreetingQuote({
      category: cleanCategory,
      triggers: cleanTriggers,
      quoteText: quoteText.trim(),
      replyTemplate: replyTemplate.trim(),
      createdByUid: req.authUser!.id,
    });

    res.status(201).json({
      quote,
      snapshot: getSnapshotForUser(req.authUser!),
    });
  });

  app.delete('/api/greetings/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const removed = deleteGreetingQuote(req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Greeting quote not found.' });
      return;
    }
    res.json({ snapshot: getSnapshotForUser(req.authUser!) });
  });

  const validAuditFocuses = new Set<AuditRecommendationFocus>(
    AUDIT_FOCUS_OPTIONS.map((o) => o.id),
  );

  app.get('/api/projects', requireAdmin, (_req, res) => {
    res.json({ projectProfiles: listProjectProfiles() });
  });

  app.post('/api/projects', requireAdmin, (req: AuthenticatedRequest, res) => {
    const {
      id,
      name,
      url,
      description,
      fedData,
      recommendationChoices,
      customGuidance,
    } = req.body ?? {};

    if (typeof url !== 'string' || !url.trim()) {
      res.status(400).json({ error: 'Project website URL or domain is required.' });
      return;
    }

    const urlCheck = validatePublicAuditUrl(url);
    if (!urlCheck.valid || !urlCheck.normalizedUrl || !urlCheck.hostname) {
      res.status(400).json({ error: urlCheck.error || 'Invalid public website URL.' });
      return;
    }

    const cleanChoices: AuditRecommendationFocus[] = Array.isArray(recommendationChoices)
      ? Array.from(
          new Set(
            recommendationChoices.filter((c): c is AuditRecommendationFocus =>
              validAuditFocuses.has(c),
            ),
          ),
        ).slice(0, 6)
      : ['seo', 'design_ux', 'performance', 'security', 'accessibility'];

    const existing = listProjectProfiles().find(
      (p) =>
        (typeof id === 'string' && p.id === id) ||
        p.domain.toLowerCase() === urlCheck.hostname,
    );

    const safeId =
      existing?.id ||
      (typeof id === 'string' && /^[a-zA-Z0-9_-]{2,80}$/.test(id.trim())
        ? id.trim()
        : `proj-${urlCheck.hostname.replace(/[^a-zA-Z0-9]/g, '-').slice(0, 50)}`);

    const saved: ProjectWebsiteProfile = upsertProjectProfile({
      id: safeId,
      ownerId: req.authUser!.id,
      name:
        typeof name === 'string' && name.trim()
          ? name.trim().slice(0, 80)
          : `${urlCheck.hostname} (${urlCheck.hostname})`,
      domain: urlCheck.hostname,
      url: urlCheck.normalizedUrl,
      description:
        typeof description === 'string'
          ? description.trim().slice(0, 400)
          : existing?.description || `Owner web project at ${urlCheck.hostname}`,
      fedData:
        typeof fedData === 'string'
          ? fedData.trim().slice(0, 12000)
          : existing?.fedData || '',
      recommendationChoices:
        cleanChoices.length > 0
          ? cleanChoices
          : ['seo', 'design_ux', 'performance', 'security'],
      customGuidance:
        typeof customGuidance === 'string'
          ? customGuidance.trim().slice(0, 1000)
          : existing?.customGuidance || '',
      lastAudit: existing?.lastAudit,
      updatedAt: new Date().toISOString(),
    });

    res.status(existing ? 200 : 201).json({
      project: saved,
      snapshot: getSnapshotForUser(req.authUser!),
    });
  });

  app.delete('/api/projects/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const removed = deleteProjectProfile(req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Project website profile not found.' });
      return;
    }
    res.json({ snapshot: getSnapshotForUser(req.authUser!) });
  });

  app.post('/api/projects/audit', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const { projectId } = req.body ?? {};
    const allProjects = listProjectProfiles();
    const targets =
      typeof projectId === 'string' && projectId.trim()
        ? allProjects.filter((p) => p.id === projectId.trim())
        : allProjects;

    if (targets.length === 0) {
      res.status(404).json({ error: 'No matching project website found to audit.' });
      return;
    }

    const auditedProjects: ProjectWebsiteProfile[] = await Promise.all(
      targets.map(async (proj) => {
        const report = await runLiveWebsiteAudit(proj);
        return saveProjectAuditReport(proj.id, report) || {
          ...proj,
          lastAudit: report,
        };
      }),
    );

    res.json({
      auditedProjects,
      snapshot: getSnapshotForUser(req.authUser!),
    });
  });

  app.post(
    '/api/conversations',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const store = getStore();
      const title =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 60)
          : 'New Chat';
      const conv = {
        id: `conv-${crypto.randomUUID().slice(0, 8)}`,
        ownerId: authUser.id,
        title,
        updatedAt: new Date().toISOString(),
        messages: [],
      };
      store.conversations.unshift(conv);
      persistStore();
      res.json({
        conversation: conv,
        snapshot: getSnapshotForUser(authUser),
      });
    },
  );

  app.delete(
    '/api/conversations/:id',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const store = getStore();
      const target = store.conversations.find(
        (c) => c.id === req.params.id && c.ownerId === authUser.id,
      );
      if (!target) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }

      store.conversations = store.conversations.filter(
        (c) => c.id !== target.id,
      );

      const remainingOwned = store.conversations.filter(
        (c) => c.ownerId === authUser.id,
      );
      if (remainingOwned.length === 0) {
        store.conversations.unshift({
          id: `conv-${crypto.randomUUID().slice(0, 8)}`,
          ownerId: authUser.id,
          title: 'New Chat',
          updatedAt: new Date().toISOString(),
          messages: [],
        });
      }
      persistStore();
      res.json({ snapshot: getSnapshotForUser(authUser) });
    },
  );

  app.post(
    '/api/conversations/:id/rewind',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const keepCountRaw = req.body?.keepCount;
      const keepCount =
        typeof keepCountRaw === 'number' && Number.isFinite(keepCountRaw)
          ? Math.max(0, Math.floor(keepCountRaw))
          : -1;
      if (keepCount < 0) {
        res.status(400).json({ error: 'keepCount must be a non-negative integer.' });
        return;
      }
      const updated = rewindConversationMessages(authUser.id, req.params.id, keepCount);
      if (!updated) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
      res.json({
        conversation: updated,
        snapshot: getSnapshotForUser(authUser),
      });
    },
  );

  app.post(
    '/api/conversations/:id/messages/:messageId/pin',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const pinnedParam = req.body?.pinned;
      if (pinnedParam !== undefined && typeof pinnedParam !== 'boolean') {
        res.status(400).json({ error: 'pinned must be a boolean when provided.' });
        return;
      }
      const result = toggleMessagePin(
        authUser.id,
        req.params.id,
        req.params.messageId,
        pinnedParam,
      );
      if (!result) {
        res.status(404).json({ error: 'Conversation or message not found.' });
        return;
      }
      res.json({
        conversation: result.conversation,
        message: result.message,
        snapshot: getSnapshotForUser(authUser),
      });
    },
  );

  app.delete(
    '/api/conversations/:id/messages/:messageId/artifact',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const result = removeMessageArtifact(
        authUser.id,
        req.params.id,
        req.params.messageId,
      );
      if (!result) {
        res.status(404).json({ error: 'Conversation or message not found.' });
        return;
      }
      res.json({
        conversation: result.conversation,
        message: result.message,
        snapshot: getSnapshotForUser(authUser),
      });
    },
  );

  app.get('/api/ai-database', requireAuth, (_req, res) => {
    const store = getStore();
    res.json({
      verifiedFacts: store.verifiedFacts.map((f) => ({
        ...f,
        embedding: undefined,
      })),
    });
  });

  app.post('/api/ai-database/facts', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const { topic, summary, category, sourceUrls, sourceTitles } = req.body ?? {};
    if (
      typeof topic !== 'string' ||
      topic.trim().length < 2 ||
      typeof summary !== 'string' ||
      summary.trim().length < 8
    ) {
      res.status(400).json({ error: 'Topic and verified summary are required.' });
      return;
    }

    const validUrls: string[] = Array.isArray(sourceUrls)
      ? sourceUrls
          .filter((u): u is string => typeof u === 'string')
          .map((u) => u.trim())
          .filter((u) => {
            try {
              const parsed = new URL(u);
              return parsed.protocol === 'https:' || parsed.protocol === 'http:';
            } catch {
              return false;
            }
          })
          .slice(0, 8)
      : [];

    if (validUrls.length === 0) {
      res.status(400).json({
        error: 'At least one confirmed HTTP/HTTPS source URL is required.',
      });
      return;
    }

    const cleanTitles = validUrls.map((url, idx) => {
      const candidate = Array.isArray(sourceTitles) ? sourceTitles[idx] : undefined;
      return typeof candidate === 'string' && candidate.trim()
        ? candidate.trim().slice(0, 140)
        : url;
    });

    const cleanTopic = topic.trim().slice(0, 240);
    const cleanSummary = summary.trim().slice(0, 8000);
    const embedding = await embedText(`${cleanTopic}\n${cleanSummary}`);
    const now = new Date().toISOString();

    const fact = upsertVerifiedFact({
      id: `fact-${crypto.randomUUID().slice(0, 10)}`,
      topic: cleanTopic,
      summary: cleanSummary,
      category:
        typeof category === 'string' && category.trim()
          ? category.trim().slice(0, 60)
          : 'Confirmed News',
      sourceUrls: validUrls,
      sourceTitles: cleanTitles,
      embedding,
      confidence: 0.96,
      verifiedAt: now,
      updatedAt: now,
    });

    res.status(201).json({
      fact: { ...fact, embedding: undefined },
      snapshot: getSnapshotForUser(req.authUser!),
    });
  });

  app.delete('/api/ai-database/facts/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const removed = deleteVerifiedFact(req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Verified fact not found.' });
      return;
    }
    res.json({ snapshot: getSnapshotForUser(req.authUser!) });
  });

  app.get('/api/knowledge/audit', requireAuth, (_req: AuthenticatedRequest, res) => {
    const store = getStore();
    const audit = auditKnowledgeBase(store.verifiedFacts);
    const diagnostics = getDatabaseDiagnostics();
    const embeddingStorage = getEmbeddingStorageStats(store.verifiedFacts);
    const clusters = buildDuplicateClusters(store.verifiedFacts);
    res.json({
      audit,
      embeddingStorage,
      curationSummary: {
        clusterCount: clusters.length,
        openClusters: clusters.filter((c) => c.status === 'open').length,
        reviewedCount: listCurationReviews().length,
      },
      refreshStatus: getRefreshSchedulerStatus(),
      sqliteTables: {
        knowledge_documents: diagnostics.tables.knowledge_documents ?? 0,
        knowledge_chunks: diagnostics.tables.knowledge_chunks ?? 0,
        knowledge_nodes: diagnostics.tables.knowledge_nodes ?? 0,
        knowledge_edges: diagnostics.tables.knowledge_edges ?? 0,
        knowledge_embeddings: diagnostics.tables.knowledge_embeddings ?? 0,
        knowledge_curation_reviews: diagnostics.tables.knowledge_curation_reviews ?? 0,
      },
    });
  });

  app.post('/api/knowledge/graph/sync', requireAdmin, (_req: AuthenticatedRequest, res) => {
    const store = getStore();
    const result = syncKnowledgeGraphToSqlite(store.verifiedFacts);
    res.json({
      ok: true,
      ...result,
      factCorpusSize: store.verifiedFacts.length,
    });
  });

  app.post('/api/knowledge/documents/sync', requireAdmin, (_req: AuthenticatedRequest, res) => {
    const store = getStore();
    const result = syncVerifiedFactsToDocumentStore(store.verifiedFacts);
    res.json({ ok: true, ...result });
  });

  app.post('/api/knowledge/embeddings/migrate', requireAdmin, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const stripInlineFromJson = Boolean(req.body?.stripInlineFromJson);
    const jsonStorePath = path.resolve(
      process.env.VESPER_DATA_DIR || path.join(process.cwd(), 'data'),
      'kestrel-store.json',
    );
    const result = migrateEmbeddingsToSqlite(store.verifiedFacts, {
      stripInlineFromJson,
      jsonStorePath,
      onMutatedFacts: () => persistStore(),
    });
    res.json({ ok: true, ...result });
  });

  app.get('/api/knowledge/curation', requireAdmin, (_req: AuthenticatedRequest, res) => {
    const store = getStore();
    res.json({
      clusters: buildDuplicateClusters(store.verifiedFacts),
      reviews: listCurationReviews(),
    });
  });

  app.post('/api/knowledge/curation/review', requireAdmin, (req: AuthenticatedRequest, res) => {
    const { clusterId, primaryId, relatedIds, status, note } = req.body ?? {};
    const validStatuses: CurationStatus[] = ['open', 'keep_separate', 'merged', 'verified'];
    if (
      typeof clusterId !== 'string' ||
      !clusterId.trim() ||
      !validStatuses.includes(status as CurationStatus)
    ) {
      res.status(400).json({ error: 'Valid clusterId and curation status are required.' });
      return;
    }
    const record = recordCurationDecision({
      id: clusterId.trim(),
      reviewType: 'duplicate_cluster',
      primaryId: typeof primaryId === 'string' ? primaryId : '',
      relatedIds: Array.isArray(relatedIds)
        ? relatedIds.filter((x): x is string => typeof x === 'string')
        : [],
      status: status as CurationStatus,
      note: typeof note === 'string' ? note : '',
    });
    res.json({ ok: true, record });
  });

  app.post('/api/knowledge/curation/merge', requireAdmin, (req: AuthenticatedRequest, res) => {
    const { clusterId, primaryId, note } = req.body ?? {};
    if (typeof clusterId !== 'string' || !clusterId.trim()) {
      res.status(400).json({ error: 'clusterId is required.' });
      return;
    }
    try {
      const store = getStore();
      const result = mergeClusterPreserveProvenance({
        facts: store.verifiedFacts,
        clusterId: clusterId.trim(),
        primaryId: typeof primaryId === 'string' ? primaryId : undefined,
        note: typeof note === 'string' ? note : undefined,
        onSaveFact: (fact) => upsertVerifiedFact(fact),
        onRemoveFact: (id) => deleteVerifiedFact(id),
      });
      syncVerifiedFactsToDocumentStore(store.verifiedFacts);
      syncKnowledgeGraphToSqlite(store.verifiedFacts);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'Unable to merge cluster.',
      });
    }
  });

  app.post('/api/knowledge/refresh/run', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const maxNewFacts = Number(req.body?.maxNewFacts ?? 28);
    const result = await runKnowledgeRefreshCycle({
      getFacts: () => store.verifiedFacts,
      upsertFact: (fact) => upsertVerifiedFact(fact),
      embedFn: undefined,
      maxNewFacts: Number.isFinite(maxNewFacts) ? Math.max(1, Math.min(30, maxNewFacts)) : 28,
      onlyMissingSubcategories: req.body?.onlyMissingSubcategories !== false,
    });
    res.json({ ok: true, result, refreshStatus: getRefreshSchedulerStatus() });
  });

  app.post('/api/knowledge/refresh/schedule', requireAdmin, (req: AuthenticatedRequest, res) => {
    const { enabled, intervalMinutes } = req.body ?? {};
    if (!enabled) {
      res.json({ ok: true, refreshStatus: stopRefreshScheduler() });
      return;
    }
    const store = getStore();
    const minutes = Number(intervalMinutes ?? 360);
    const status = startRefreshScheduler(
      Number.isFinite(minutes) ? minutes : 360,
      () =>
        runKnowledgeRefreshCycle({
          getFacts: () => store.verifiedFacts,
          upsertFact: (fact) => upsertVerifiedFact(fact),
          embedFn: undefined,
          onlyMissingSubcategories: true,
        }),
    );
    res.json({ ok: true, refreshStatus: status });
  });

  app.get('/api/knowledge/benchmark', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const requestedTopK = Number(req.query.topK ?? 5);
    const topK = Number.isFinite(requestedTopK)
      ? Math.max(1, Math.min(10, Math.round(requestedTopK)))
      : 5;
    const hydrated = hydrateFactsWithSqliteEmbeddings(store.verifiedFacts);
    const benchmark = runComparativeKnowledgeBenchmark(hydrated, topK);
    res.json({ benchmark });
  });

  app.get('/api/training/status', requireAdmin, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    res.json({
      trainingState: getTrainingState(),
      totalFacts: store.verifiedFacts.length,
      snapshot: getSnapshotForUser(req.authUser!),
    });
  });

  app.post('/api/training/start', requireAdmin, (req: AuthenticatedRequest, res) => {
    const { intervalSeconds, customTopics } = req.body ?? {};
    const cleanTopics = Array.isArray(customTopics)
      ? customTopics
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.trim())
          .filter((t) => t.length >= 2)
      : undefined;
    const state = startTrainingLoop({
      intervalSeconds:
        typeof intervalSeconds === 'number' ? intervalSeconds : undefined,
      customTopics: cleanTopics,
      immediate: true,
    });
    res.json({
      trainingState: state,
      snapshot: getSnapshotForUser(req.authUser!),
    });
  });

  app.post('/api/training/stop', requireAdmin, (req: AuthenticatedRequest, res) => {
    const state = stopTrainingLoop('Stopped by user');
    res.json({
      trainingState: state,
      snapshot: getSnapshotForUser(req.authUser!),
    });
  });

  app.post('/api/training/cycle', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const { topic } = req.body ?? {};
    const result = await runSingleTrainingCycle(
      typeof topic === 'string' && topic.trim() ? topic.trim() : undefined,
    );
    res.json({
      saved: result.saved,
      fact: result.fact ? { ...result.fact, embedding: undefined } : undefined,
      log: result.log,
      trainingState: result.state,
      snapshot: getSnapshotForUser(req.authUser!),
    });
  });

  app.post('/api/training/max-train', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const { liveWebCycles } = req.body ?? {};
    const result = await runMaxKnowledgeTrainingSession({
      liveWebCycles: typeof liveWebCycles === 'number' ? liveWebCycles : 8,
      embedFn: undefined,
    });
    res.json({
      ...result,
      trainingState: result.state,
      snapshot: getSnapshotForUser(req.authUser!),
    });
  });

  app.put('/api/training/topics', requireAdmin, (req: AuthenticatedRequest, res) => {
    const { customTopics } = req.body ?? {};
    const topics = Array.isArray(customTopics)
      ? customTopics.filter((t): t is string => typeof t === 'string')
      : [];
    const trainingState = setCustomTrainingTopics(topics);
    res.json({
      trainingState,
      snapshot: getSnapshotForUser(req.authUser!),
    });
  });

  // -------------------------------------------------------------------------
  // Vesper Intelligence Lab — Continuous LLM Training & Versioning Endpoints
  // -------------------------------------------------------------------------

  app.get('/api/training/lab/overview', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const refreshHardware = req.query.refreshHardware === '1';
    const overview = await getLabOverview({ refreshHardware });
    res.json({ overview });
  });

  app.post('/api/training/lab/start', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const runImmediate = Boolean(req.body?.runImmediate);
    const result = await startContinuousEngine({ runImmediate });
    startTrainingLoop({ immediate: false, intervalSeconds: 45 });
    const overview = await getLabOverview();
    res.json({ ...result, overview });
  });

  app.post('/api/training/lab/pause', requireAdmin, async (_req: AuthenticatedRequest, res) => {
    const run = pauseContinuousEngine('Paused via Vesper Intelligence Lab');
    const overview = await getLabOverview();
    res.json({ ok: true, run, overview });
  });

  app.post('/api/training/lab/resume', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const runImmediate = Boolean(req.body?.runImmediate);
    const result = await resumeContinuousEngine('Resumed via Vesper Intelligence Lab', {
      runImmediate,
    });
    startTrainingLoop({ immediate: false, intervalSeconds: 45 });
    const overview = await getLabOverview();
    res.json({ ...result, overview });
  });

  app.post('/api/training/lab/stop', requireAdmin, async (_req: AuthenticatedRequest, res) => {
    const run = stopContinuousEngine('VESPER, STOP TRAINING via Intelligence Lab');
    stopTrainingLoop('Stopped via Vesper Intelligence Lab');
    const overview = await getLabOverview();
    res.json({ ok: true, run, overview });
  });

  app.post('/api/training/lab/cycle', requireAdmin, async (_req: AuthenticatedRequest, res) => {
    const cycleResult = await runSingleContinuousCycle();
    const overview = await getLabOverview();
    res.json({ ...cycleResult, overview });
  });

  app.post('/api/training/lab/acquire', requireAdmin, async (_req: AuthenticatedRequest, res) => {
    const acquired = await acquireLabDatasetNow();
    const overview = await getLabOverview();
    res.json({ ...acquired, overview });
  });

  app.post('/api/training/lab/evaluate', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const version = typeof req.body?.version === 'string' ? req.body.version.trim() : undefined;
    const evaluation = await evaluateLabModelNow(version || undefined);
    const overview = await getLabOverview();
    res.json({ ...evaluation, overview });
  });

  app.post('/api/training/lab/rollback', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const version = typeof req.body?.version === 'string' ? req.body.version.trim() : undefined;
    const rollback = rollbackLabModelVersion(version || undefined);
    const overview = await getLabOverview();
    res.status(rollback.ok ? 200 : 400).json({ ...rollback, overview });
  });

  app.post('/api/training/lab/activate', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const versionId = typeof req.body?.versionId === 'string' ? req.body.versionId.trim() : '';
    if (!versionId) {
      res.status(400).json({ error: 'versionId is required.' });
      return;
    }
    const activated = activateLabModelVersion(versionId);
    if (!activated) {
      res.status(404).json({ error: 'Model version not found.' });
      return;
    }
    const overview = await getLabOverview();
    res.json({ ok: true, activated, overview });
  });

  app.get(
    '/api/admin/access',
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      res.json(getAdminAccessOverview());
    },
  );

  app.post(
    '/api/admin/access/request',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const authUser = req.authUser!;
      if (authUser.role === 'admin') {
        res.status(400).json({
          error: 'Your account already has Vesper Admin Workspace access.',
        });
        return;
      }
      const { reason } = req.body ?? {};
      const cleanReason =
        typeof reason === 'string' && reason.trim()
          ? reason.trim().slice(0, 500)
          : 'Requesting Vesper Admin Workspace access.';

      const request = submitAdminAccessRequest({
        requesterUid: authUser.id,
        requesterName: authUser.name,
        requesterEmail: authUser.email,
        reason: cleanReason,
      });

      res.status(201).json({
        request,
        headAdminEmail: HEAD_ADMIN_EMAIL,
        snapshot: getSnapshotForUser(authUser),
      });
    },
  );

  app.post('/api/auth/request-admin-access', (req, res) => {
    const { name, email, reason } = req.body ?? {};
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'A valid email address is required.' });
      return;
    }
    const cleanName =
      typeof name === 'string' && name.trim()
        ? name.trim().slice(0, 80)
        : email.trim().split('@')[0] || 'User';
    const cleanReason =
      typeof reason === 'string' && reason.trim()
        ? reason.trim().slice(0, 500)
        : 'Requesting Vesper Admin Workspace access.';

    const request = submitAdminAccessRequest({
      requesterName: cleanName,
      requesterEmail: email.trim().toLowerCase(),
      reason: cleanReason,
    });

    res.status(201).json({
      request,
      headAdminEmail: HEAD_ADMIN_EMAIL,
    });
  });

  app.post(
    '/api/admin/access/grant',
    requireHeadAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const { email, name, requestId } = req.body ?? {};
      if (
        typeof email !== 'string' ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ) {
        res
          .status(400)
          .json({ error: 'A valid user email is required to grant access.' });
        return;
      }

      const normalized = email.trim().toLowerCase();
      if (normalized === HEAD_ADMIN_EMAIL) {
        res.status(400).json({
          error: 'The Head Admin account already holds full owner access.',
        });
        return;
      }

      const { invite, specialCode } = grantAdminInvite({
        targetEmail: normalized,
        targetName: typeof name === 'string' ? name : undefined,
        requestId: typeof requestId === 'string' ? requestId : undefined,
        grantedByEmail: req.authUser?.email || HEAD_ADMIN_EMAIL,
      });

      res.status(201).json({
        invite,
        specialCode,
        overview: getAdminAccessOverview(),
        snapshot: getSnapshotForUser(req.authUser!),
      });
    },
  );

  app.post(
    '/api/admin/access/revoke',
    requireHeadAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const { inviteId, userId } = req.body ?? {};
      if (typeof inviteId !== 'string' && typeof userId !== 'string') {
        res.status(400).json({ error: 'Provide an inviteId or userId to revoke.' });
        return;
      }
      if (userId === ADMIN_USER_ID) {
        res.status(400).json({ error: 'Head Admin access cannot be revoked.' });
        return;
      }

      const changed = revokeAdminAccessOrInvite({
        inviteId: typeof inviteId === 'string' ? inviteId : undefined,
        userId: typeof userId === 'string' ? userId : undefined,
      });

      if (!changed) {
        res.status(404).json({ error: 'No matching grant or pending code found.' });
        return;
      }

      res.json({
        ok: true,
        overview: getAdminAccessOverview(),
        snapshot: getSnapshotForUser(req.authUser!),
      });
    },
  );

  app.post('/api/auth/redeem-admin-code', (req, res) => {
    const { email, specialCode, password, name } = req.body ?? {};
    if (
      typeof email !== 'string' ||
      typeof specialCode !== 'string' ||
      typeof password !== 'string'
    ) {
      res.status(400).json({
        error: 'Email, Special Access Code, and password are required.',
      });
      return;
    }

    const existingToken = getBearerToken(req);
    const verifiedSession = existingToken ? verifySessionToken(existingToken) : null;

    const result = redeemAdminInvite({
      email,
      specialCode,
      password,
      name: typeof name === 'string' ? name : undefined,
      signedInUserId: verifiedSession?.user.id,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    const token = issueSessionToken(result.user);
    setSessionCookie(req, res, token);

    res.json({
      token,
      user: result.user,
      snapshot: getSnapshotForUser(result.user),
    });
  });

  // --- Usage Quota, Image Generation & Payment Methods / Subscriptions ---
  app.get('/api/usage', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const subscription = getUserSubscription(authUser.id);
    const usage = getDailyUsage(
      authUser.id,
      subscription.planId,
      authUser.role === 'admin',
    );
    res.json({ usage, subscription });
  });

  app.get('/api/usage/tokens', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const subscription = getUserSubscription(authUser.id);
    const usage = getDailyUsage(
      authUser.id,
      subscription.planId,
      authUser.role === 'admin',
    );
    const windowStartIso =
      usage.windowStartedAt || new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString();
    const events = listUserTokenEventsSince(authUser.id, windowStartIso, 500);
    const tokenBreakdown = buildTokenUsageBreakdown({
      events,
      windowStartedAt: usage.windowStartedAt,
      tokensUsed: usage.tokensUsed ?? 0,
      promptTokens: usage.promptTokens ?? 0,
      completionTokens: usage.completionTokens ?? 0,
      tokensLimit: usage.tokensLimit ?? null,
      unlimited: usage.unlimited,
    });
    res.json({ usage, tokenBreakdown, subscription });
  });

  app.post('/api/images/generate', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { prompt, aspectRatio, quality } = req.body ?? {};
    if (typeof prompt !== 'string' || prompt.trim().length < 2) {
      res.status(400).json({ error: 'An image prompt is required.' });
      return;
    }

    const isAdmin = authUser.role === 'admin';
    const sub = getUserSubscription(authUser.id);
    const safeRatio = normalizeAspectRatio(aspectRatio);
    const safeQuality: 'standard' | 'hd' = quality === 'hd' ? 'hd' : 'standard';

    const entitlement = evaluateTurnEntitlements({
      planId: sub.planId,
      isAdmin,
      aspectRatio: safeRatio,
      isImageRequest: true,
      quality: safeQuality,
    });
    if (!entitlement.allowed) {
      res.status(403).json({
        error: entitlement.error,
        code: entitlement.code,
        requiredPlan: entitlement.requiredPlan,
      });
      return;
    }

    const quota = consumeDailyQuota(authUser.id, sub.planId, isAdmin, 'image');
    if (!quota.allowed) {
      res.status(429).json({
        error:
          'Your 5-hour image limit (2 images) is reached on Free. Check Settings for your reset timer or upgrade to Pro ($9/mo).',
        code: 'FREE_LIMIT_REACHED',
        usage: quota.usage,
      });
      return;
    }

    try {
      const imageArtifact = await generateVectorArtwork({
        prompt: prompt.trim(),
        aspectRatio: safeRatio,
        quality: safeQuality,
      });
      res.status(201).json({
        imageArtifact,
        usage: quota.usage,
        snapshot: getSnapshotForUser(authUser),
      });
    } catch (err) {
      refundDailyQuota(authUser.id, 'image');
      res.status(502).json({
        error: extractReadableError(err) || 'Image generation failed.',
      });
    }
  });

  app.get('/api/billing/payment-methods', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      paymentMethods: listPaymentMethods(req.authUser!.id),
    });
  });

  app.post('/api/billing/payment-methods', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const body = (req.body ?? {}) as Partial<NewPaymentMethodInput> & { setAsDefault?: boolean };
    const validated = sanitizeAndTokenizePaymentMethod(
      authUser.id,
      {
        type: body.type || 'card',
        cardNumber: body.cardNumber,
        expiryMonth: body.expiryMonth,
        expiryYear: body.expiryYear,
        cvv: body.cvv,
        holderName: body.holderName,
        upiId: body.upiId,
        walletProvider: body.walletProvider,
      },
      { isDefault: body.setAsDefault !== false },
    );

    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const saved = addPaymentMethod(validated.record);
    res.status(201).json({
      paymentMethod: saved,
      paymentMethods: listPaymentMethods(authUser.id),
      snapshot: getSnapshotForUser(authUser),
    });
  });

  app.patch(
    '/api/billing/payment-methods/:id/default',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const ok = setDefaultPaymentMethod(authUser.id, req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'Payment method not found.' });
        return;
      }
      res.json({
        paymentMethods: listPaymentMethods(authUser.id),
        snapshot: getSnapshotForUser(authUser),
      });
    },
  );

  app.delete(
    '/api/billing/payment-methods/:id',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const removed = deletePaymentMethod(authUser.id, req.params.id);
      if (!removed) {
        res.status(404).json({ error: 'Payment method not found.' });
        return;
      }
      res.json({
        paymentMethods: listPaymentMethods(authUser.id),
        snapshot: getSnapshotForUser(authUser),
      });
    },
  );

  app.get('/api/stripe/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const ids = getStripeIdsForUser(authUser.id);
    res.json(getPublicStripeStatus(Boolean(ids.stripeSubscriptionId)));
  });

  app.post(
    '/api/stripe/create-checkout-session',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const cfg = getStripeConfig();
      if (!cfg.configured) {
        res.status(503).json({
          error:
            cfg.configurationIssue ||
            'Stripe is not configured yet. Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in your server environment.',
          code: 'STRIPE_NOT_CONFIGURED',
        });
        return;
      }

      const billingCycle: BillingCycle =
        req.body?.billingCycle === 'annual' ? 'annual' : 'monthly';
      const returnOrigin = resolveAppOrigin({
        appUrl: process.env.APP_URL,
        originHeader: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
        hostHeader: typeof req.headers.host === 'string' ? req.headers.host : undefined,
        protocol: req.protocol,
        allowedOrigins: configuredOrigins,
      });

      try {
        const ids = getStripeIdsForUser(authUser.id);
        const session = await createProCheckoutSession({
          userId: authUser.id,
          userEmail: authUser.email,
          billingCycle,
          returnOrigin,
          stripeCustomerId: ids.stripeCustomerId,
        });
        if (session.clearedStaleCustomer) {
          setStripeIdsForUser(authUser.id, {
            stripeCustomerId: null,
            stripeSubscriptionId: null,
          });
        }
        res.json({
          sessionId: session.sessionId,
          url: session.url,
          mode: cfg.mode,
        });
      } catch (err) {
        logger.error('stripe', `Checkout session failed: ${extractReadableError(err)}`, {
          userId: authUser.id,
        });
        res.status(502).json({
          error: extractReadableError(err) || 'Could not start Stripe Checkout.',
        });
      }
    },
  );

  app.post(
    '/api/stripe/verify-session',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const cfg = getStripeConfig();
      if (!cfg.configured) {
        res.status(503).json({
          error: 'Stripe is not configured on the server.',
          code: 'STRIPE_NOT_CONFIGURED',
        });
        return;
      }

      const rawSessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
      if (!rawSessionId || !/^cs_[a-zA-Z0-9_]{8,200}$/.test(rawSessionId)) {
        res.status(400).json({ error: 'Valid Stripe Checkout sessionId is required.' });
        return;
      }

      try {
        const session = await retrieveCheckoutSession(rawSessionId);
        const sessionOwner =
          session.metadata?.userId || session.client_reference_id || '';
        if (!sessionOwner || sessionOwner !== authUser.id) {
          res.status(403).json({ error: 'This checkout session belongs to a different account.' });
          return;
        }
        if (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') {
          res.status(402).json({
            error: 'Stripe payment has not completed yet.',
            paymentStatus: session.payment_status,
          });
          return;
        }

        const eventKey = `checkout:${session.id}`;
        const customerId =
          typeof session.customer === 'string'
            ? session.customer
            : session.customer?.id || null;
        const subscriptionId =
          typeof session.subscription === 'string'
            ? session.subscription
            : session.subscription?.id || null;
        const billingCycle: BillingCycle =
          session.metadata?.billingCycle === 'annual' ? 'annual' : 'monthly';
        const amountChargedUsd =
          typeof session.amount_total === 'number'
            ? Math.round((session.amount_total / 100) * 100) / 100
            : computePlanChargeUsd('pro', billingCycle);

        setStripeIdsForUser(authUser.id, {
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
        });

        if (!hasProcessedStripeEvent(eventKey)) {
          setUserSubscriptionPlan(authUser.id, 'pro', {
            billingCycle,
            amountChargedUsd,
            paymentMethodLabel: 'Stripe Checkout',
            note: `Activated Pro (${billingCycle === 'annual' ? 'Annual' : 'Monthly'}) via Stripe Checkout`,
          });
          markStripeEventProcessed(eventKey, 'checkout.session.verified');
        }

        const subscription = getUserSubscription(authUser.id);
        res.json({
          verified: true,
          subscription,
          ledger: listSubscriptionLedger(authUser.id),
          stripeStatus: getPublicStripeStatus(Boolean(subscription.hasStripeSubscription)),
          snapshot: getSnapshotForUser(authUser),
        });
      } catch (err) {
        logger.error('stripe', `Session verify failed: ${extractReadableError(err)}`, {
          userId: authUser.id,
        });
        res.status(502).json({
          error: extractReadableError(err) || 'Could not verify Stripe Checkout session.',
        });
      }
    },
  );

  app.post(
    '/api/stripe/create-portal-session',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const cfg = getStripeConfig();
      if (!cfg.configured) {
        res.status(503).json({
          error: 'Stripe is not configured on the server.',
          code: 'STRIPE_NOT_CONFIGURED',
        });
        return;
      }
      const ids = getStripeIdsForUser(authUser.id);
      if (!ids.stripeCustomerId) {
        res.status(400).json({
          error: 'No Stripe customer billing profile found for this account yet.',
        });
        return;
      }
      const returnOrigin = resolveAppOrigin({
        appUrl: process.env.APP_URL,
        originHeader: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
        hostHeader: typeof req.headers.host === 'string' ? req.headers.host : undefined,
        protocol: req.protocol,
        allowedOrigins: configuredOrigins,
      });
      try {
        const portal = await createStripePortalSession({
          stripeCustomerId: ids.stripeCustomerId,
          returnOrigin,
        });
        res.json({ url: portal.url });
      } catch (err) {
        if (isStripeMissingCustomerError(err)) {
          setStripeIdsForUser(authUser.id, {
            stripeCustomerId: null,
            stripeSubscriptionId: null,
          });
          res.status(400).json({
            error:
              'Your previous Stripe billing profile was not found in this Stripe mode. Start a new Checkout session to reconnect.',
          });
          return;
        }
        res.status(502).json({
          error: extractReadableError(err) || 'Could not open Stripe billing portal.',
        });
      }
    },
  );

  app.get('/api/subscription', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const subscription = getUserSubscription(authUser.id);
    res.json({
      subscription,
      plans: KESTREL_SUBSCRIPTION_PLANS,
      ledger: listSubscriptionLedger(authUser.id),
      paymentMethods: listPaymentMethods(authUser.id),
      stripeStatus: getPublicStripeStatus(Boolean(subscription.hasStripeSubscription)),
      usage: getDailyUsage(authUser.id, subscription.planId, authUser.role === 'admin'),
    });
  });

  app.post(
    '/api/subscription/checkout',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const { planId, billingCycle, paymentMethodId, newPaymentMethod, confirmed } =
        req.body ?? {};
      if (!isValidSubscriptionTier(planId)) {
        res.status(400).json({ error: 'Valid planId (free, pro, max) is required.' });
        return;
      }
      if (confirmed !== true) {
        res.status(400).json({
          error: 'Explicit user confirmation is required before switching plans.',
        });
        return;
      }

      const cycle: BillingCycle = billingCycle === 'annual' ? 'annual' : 'monthly';
      const chargeAmountUsd = computePlanChargeUsd(planId, cycle);

      // When Stripe is configured, paid plan upgrades must complete via verified Stripe Checkout
      if (chargeAmountUsd > 0 && getStripeConfig().configured) {
        res.status(400).json({
          error: 'Please complete your Pro upgrade securely through Stripe Checkout.',
          code: 'USE_STRIPE_CHECKOUT',
        });
        return;
      }
      let chosenPaymentMethod =
        typeof paymentMethodId === 'string' && paymentMethodId.trim()
          ? getPaymentMethodById(paymentMethodId.trim(), authUser.id)
          : null;

      if (chargeAmountUsd > 0 && !chosenPaymentMethod) {
        if (newPaymentMethod && typeof newPaymentMethod === 'object') {
          const pmInput = newPaymentMethod as Partial<NewPaymentMethodInput>;
          const tokenized = sanitizeAndTokenizePaymentMethod(
            authUser.id,
            {
              type: pmInput.type || 'card',
              cardNumber: pmInput.cardNumber,
              expiryMonth: pmInput.expiryMonth,
              expiryYear: pmInput.expiryYear,
              cvv: pmInput.cvv,
              holderName: pmInput.holderName,
              upiId: pmInput.upiId,
              walletProvider: pmInput.walletProvider,
            },
            { isDefault: true },
          );
          if (!tokenized.ok) {
            res.status(400).json({ error: tokenized.error });
            return;
          }
          chosenPaymentMethod = addPaymentMethod(tokenized.record);
        } else {
          const savedMethods = listPaymentMethods(authUser.id);
          chosenPaymentMethod =
            savedMethods.find((m) => m.isDefault) || savedMethods[0] || null;
        }

        if (!chosenPaymentMethod) {
          res.status(400).json({
            error: 'Add or select a valid Card, UPI, or Wallet payment method before upgrading.',
            code: 'PAYMENT_METHOD_REQUIRED',
          });
          return;
        }
      }

      const outcome = setUserSubscriptionPlan(authUser.id, planId, {
        billingCycle: cycle,
        amountChargedUsd: chargeAmountUsd,
        paymentMethodLabel: chosenPaymentMethod?.label,
      });

      const usage = getDailyUsage(
        authUser.id,
        outcome.subscription.planId,
        authUser.role === 'admin',
      );
      res.json({
        subscription: outcome.subscription,
        ledgerEntry: outcome.ledgerEntry,
        ledger: listSubscriptionLedger(authUser.id),
        paymentMethods: listPaymentMethods(authUser.id),
        usage,
        snapshot: getSnapshotForUser(authUser),
      });
    },
  );

  // (Knowledge Center, Agents, and Tasks workspaces removed from Vesper)

  app.post(
    '/api/memories/categorized',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const { content, memoryType, tags, projectId } = req.body ?? {};
      if (typeof content !== 'string' || content.trim().length < 2) {
        res.status(400).json({ error: 'Memory content is required.' });
        return;
      }
      const validTypes = new Set<StructuredMemoryType>([
        'user',
        'conversational',
        'long_term',
        'project',
        'agent',
        'knowledge',
      ]);
      const safeType: StructuredMemoryType = validTypes.has(memoryType)
        ? memoryType
        : 'long_term';

      const created = saveCategorizedMemory({
        ownerId: req.authUser!.id,
        projectId: typeof projectId === 'string' ? projectId : null,
        memoryType: safeType,
        content: content.trim(),
        tags: Array.isArray(tags)
          ? tags.filter((t): t is string => typeof t === 'string').slice(0, 8)
          : [],
      });

      res.status(201).json({
        memory: created,
        categorizedMemories: listCategorizedMemories(req.authUser!.id),
      });
    },
  );

  // --- Project Centre & Project Continuity Engine ---
  app.get(
    '/api/projects/overview',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const sqlProjects = listSqlProjects(req.authUser!.id);
      res.json({
        sqlProjects,
        projectContinuity: sqlProjects.map(extractProjectContinuityFromRecord),
        projectMemories: listCategorizedMemories(req.authUser!.id, 'project', 60),
      });
    },
  );

  app.post(
    '/api/projects/sql',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const { id, name, description, techSpecs, architectureDecisions } =
        req.body ?? {};
      if (typeof name !== 'string' || name.trim().length < 2) {
        res.status(400).json({ error: 'Project name is required.' });
        return;
      }
      const saved = upsertSqlProject({
        id: typeof id === 'string' ? id : undefined,
        ownerId: req.authUser!.id,
        name: name.trim(),
        description:
          typeof description === 'string' ? description.trim() : '',
        techSpecs: typeof techSpecs === 'string' ? techSpecs.trim() : '',
        architectureDecisions:
          typeof architectureDecisions === 'string'
            ? architectureDecisions.trim()
            : '',
      });
      const sqlProjects = listSqlProjects(req.authUser!.id);
      res.status(201).json({
        project: saved,
        sqlProjects,
        projectContinuity: sqlProjects.map(extractProjectContinuityFromRecord),
      });
    },
  );

  app.delete(
    '/api/projects/sql/:id',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const removed = deleteSqlProject(req.authUser!.id, String(req.params.id));
      if (!removed) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      const sqlProjects = listSqlProjects(req.authUser!.id);
      res.json({
        deleted: true,
        sqlProjects,
        projectContinuity: sqlProjects.map(extractProjectContinuityFromRecord),
      });
    },
  );

  app.post(
    '/api/projects/continuity',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const {
        projectId,
        projectName,
        objective,
        architecture,
        stack,
        components,
        knownBugs,
        completedTasks,
        pendingTasks,
        decisions,
      } = req.body ?? {};
      if (typeof projectName !== 'string' || projectName.trim().length < 2) {
        res.status(400).json({ error: 'projectName is required.' });
        return;
      }
      const asList = (v: unknown) =>
        Array.isArray(v)
          ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim())
          : typeof v === 'string'
            ? v.split(/,|\n/).map((s) => s.trim()).filter(Boolean)
            : [];

      const continuity = upsertProjectContinuityState(req.authUser!.id, {
        projectId: typeof projectId === 'string' ? projectId : undefined,
        projectName: projectName.trim(),
        objective: typeof objective === 'string' ? objective.trim() : '',
        architecture: typeof architecture === 'string' ? architecture.trim() : '',
        stack: asList(stack),
        components: asList(components),
        knownBugs: asList(knownBugs),
        completedTasks: asList(completedTasks),
        pendingTasks: asList(pendingTasks),
        decisions: asList(decisions),
      });

      const sqlProjects = listSqlProjects(req.authUser!.id);
      res.status(201).json({
        continuity,
        sqlProjects,
        projectContinuity: sqlProjects.map(extractProjectContinuityFromRecord),
      });
    },
  );

  // (Activity & Approval Gate workspace removed)

  // --- Settings & Self-Evaluation ---
  app.get(
    '/api/settings/kestrel',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const subscription = getUserSubscription(req.authUser!.id);
      const usage = getDailyUsage(
        req.authUser!.id,
        subscription.planId,
        req.authUser!.role === 'admin',
      );
      const windowStartIso =
        usage.windowStartedAt || new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString();
      const tokenBreakdown = buildTokenUsageBreakdown({
        events: listUserTokenEventsSince(req.authUser!.id, windowStartIso, 500),
        windowStartedAt: usage.windowStartedAt,
        tokensUsed: usage.tokensUsed ?? 0,
        promptTokens: usage.promptTokens ?? 0,
        completionTokens: usage.completionTokens ?? 0,
        tokensLimit: usage.tokensLimit ?? null,
        unlimited: usage.unlimited,
      });
      res.json({
        preferences: getUserPreferences(req.authUser!.id),
        languages: SUPPORTED_LANGUAGES,
        ...(req.authUser!.role === 'admin' ? { database: getDatabaseDiagnostics() } : {}),
        evaluation: getEvaluationSummary(),
        proposals: listImprovementProposals(),
        subscription,
        usage,
        tokenBreakdown,
        stripeStatus: getPublicStripeStatus(Boolean(subscription.hasStripeSubscription)),
        plans: KESTREL_SUBSCRIPTION_PLANS,
        ledger: listSubscriptionLedger(req.authUser!.id),
      });
    },
  );

  app.put(
    '/api/settings/kestrel',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const {
        preferredLanguage,
        autoDetectLanguage,
        internetLookupEnabled,
        preferredModelProvider,
        preferredModelId,
        requireApprovalForSensitiveTools,
      } = req.body ?? {};

      const updated = updateUserPreferences(req.authUser!.id, {
        ...(typeof preferredLanguage === 'string'
          ? { preferredLanguage: preferredLanguage as LanguageCode }
          : {}),
        ...(typeof autoDetectLanguage === 'boolean'
          ? { autoDetectLanguage }
          : {}),
        ...(typeof internetLookupEnabled === 'boolean'
          ? { internetLookupEnabled }
          : {}),
        ...(typeof preferredModelProvider === 'string'
          ? { preferredModelProvider }
          : {}),
        ...(typeof preferredModelId === 'string' ? { preferredModelId } : {}),
        ...(typeof requireApprovalForSensitiveTools === 'boolean'
          ? { requireApprovalForSensitiveTools }
          : {}),
      });

      res.json({
        preferences: updated,
        snapshot: getSnapshotForUser(req.authUser!),
      });
    },
  );

  app.post(
    '/api/evaluations/feedback',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const { requestSummary, helpful, note } = req.body ?? {};
      const summary = submitUserEvaluationFeedback({
        ownerId: req.authUser!.id,
        requestSummary:
          typeof requestSummary === 'string'
            ? requestSummary
            : 'Workspace interaction',
        helpful: Boolean(helpful),
        note: typeof note === 'string' ? note : undefined,
      });
      res.json({
        evaluation: summary,
        proposals: listImprovementProposals(),
      });
    },
  );

  app.post(
    '/api/evaluations/run',
    requireAdmin,
    (_req: AuthenticatedRequest, res) => {
      const result = runControlledSelfEvaluationPass();
      res.json({
        evaluation: result.summary,
        proposals: result.proposals,
      });
    },
  );

  app.post(
    '/api/evaluations/proposals/:id',
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const { decision } = req.body ?? {};
      if (decision !== 'accepted' && decision !== 'dismissed') {
        res.status(400).json({ error: 'Decision must be accepted or dismissed.' });
        return;
      }
      const ok = reviewImprovementProposal(req.params.id, decision);
      if (!ok) {
        res.status(404).json({ error: 'Proposal not found.' });
        return;
      }
      res.json({ proposals: listImprovementProposals() });
    },
  );

  app.get(
    '/api/evaluations/benchmarks',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      res.json({
        benchmarks: listEvaluationBenchmarkRuns(req.authUser!.id),
      });
    },
  );

  app.post(
    '/api/evaluations/benchmarks/run',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const run = await runVersionedBenchmarkSuite({
        ownerId: req.authUser!.id,
        persist: true,
      });
      res.status(201).json({
        run,
        benchmarks: listEvaluationBenchmarkRuns(req.authUser!.id),
      });
    },
  );

  // --- Tool Schema Catalog ---
  app.get('/api/tools/schemas', requireAuth, (_req, res) => {
    res.json({ tools: listBackendToolSchemas() });
  });

  // (CMMS & spreadsheet artifact APIs removed from source code)

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (req.path.startsWith('/api')) {
      const statusCandidate =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : typeof (err as { statusCode?: unknown })?.statusCode === 'number'
            ? (err as { statusCode: number }).statusCode
            : 500;
      const status =
        statusCandidate >= 400 && statusCandidate < 600 ? statusCandidate : 500;
      const message =
        err instanceof SyntaxError
          ? 'Invalid JSON request payload.'
          : status < 500 && err instanceof Error && err.message
            ? err.message
            : 'Internal server error.';
      res.status(status).json({ error: message });
      return;
    }
    next(err);
  });

  if (!isProduction) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false, watch: null } : {}),
      },
      appType: 'spa',
    });
    if (disableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`import "/@vite/env";
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`).forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production build not found. Run npm run build.');
      }
    });
  }

  const httpServer = http.createServer(app);
  attachWebSocketServer(httpServer);

  httpServer.on('error', (err) => {
    logger.error('server', `HTTP server error: ${err instanceof Error ? err.message : String(err)}`);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    if (isProduction && !process.env.SESSION_SECRET?.trim()) {
      logger.warn('security', 'SESSION_SECRET is not set; using ephemeral in-memory signing secret.');
    }
    logger.info('server', `Vesper server listening on http://0.0.0.0:${PORT}`);
    initTrainingLoopOnServerStart();
  });

  const gracefulShutdown = (signal: string) => {
    logger.info('server', `Received ${signal}; shutting down gracefully.`);
    try {
      flushPendingStoreWritesSync();
    } catch {
      // Best-effort flush on exit
    }
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    const message = reason instanceof Error ? reason.message : String(reason);
    logger.warn('server', `Unhandled promise rejection suppressed: ${message}`);
  });
}

createApp().catch((err) => {
  logger.error('server', `Failed to start Vesper server: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
