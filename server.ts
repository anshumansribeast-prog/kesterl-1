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
  pgDeleteModelProviderConfig,
  pgDeleteVoiceProviderConfig,
  pgExportSanitizedBackup,
  pgGetAgentHealthStats,
  pgGetSystemAdminMetrics,
  pgGetVoiceSettings,
  pgListModelProviderConfigs,
  pgListRecentSystemLogs,
  pgListVoiceProviderConfigs,
  pgSeedAgentDefinitions,
  pgUpsertConversationAndMessages,
  pgUpsertModelProviderConfig,
  pgUpsertVoiceProviderConfig,
  pgUpsertVoiceSettings,
  pingPostgres,
} from './src/db/postgresRepo.ts';
import {
  getVoiceProviderCatalog,
  synthesizeWithVoiceProvider,
  testVoiceProvider,
  type VoiceProviderId,
} from './server/voiceProviderService.ts';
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
  revokeAdminAccessOrInvite,
  rewindConversationMessages,
  saveProjectAuditReport,
  submitAdminAccessRequest,
  updateMemoryNote,
  upsertFirebaseUserAccount,
  upsertProjectProfile,
  upsertVerifiedFact,
} from './server/store.ts';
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
import { extractReadableError } from './src/utils/modelRouter.ts';
import {
  reviewImprovementProposal,
  runControlledSelfEvaluationPass,
  submitUserEvaluationFeedback,
} from './server/evaluationEngine.ts';
import { runVersionedBenchmarkSuite } from './server/evaluationBenchmark.ts';
import {
  consumeDailyQuota,
  addPaymentMethod,
  deletePaymentMethod,
  getDailyUsage,
  getDatabaseDiagnostics,
  getEvaluationSummary,
  getPaymentMethodById,
  getUserPreferences,
  getUserSubscription,
  initSqliteDb,
  listCategorizedMemories,
  listEvaluationBenchmarkRuns,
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
import {
  generateImageWithGemini,
  normalizeAspectRatio,
} from './server/imageGenerator.ts';
import { detectImageGenerationIntent } from './src/utils/knowledgeEngine.ts';
import {
  KESTREL_SUBSCRIPTION_PLANS,
  isValidSubscriptionTier,
} from './src/utils/subscriptionPlans.ts';
import { SUPPORTED_LANGUAGES } from './src/utils/multilingualEngine.ts';
import {
  getSpeechPersona,
  getSpeechProfile,
  INDIAN_VOICE_PERSONAS,
  INDIAN_VOICE_PROFILES,
  resolveIndianBcp47,
} from './src/utils/indianSpeechEngine.ts';
import type {
  AgentCategory,
  AuditRecommendationFocus,
  AuthUser,
  BillingCycle,
  GreetingCategory,
  GreetingQuote,
  ImageAspectRatio,
  IndianVoicePersonaId,
  IndianVoiceProfileId,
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
}

function getBearerToken(req: Request): string {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return '';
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
  const isOwnerSession =
    verified.user.id === ADMIN_USER_ID ||
    verified.user.email.toLowerCase() === HEAD_ADMIN_EMAIL;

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
      isHeadAdmin: false,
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
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const origin = req.headers.origin;
    if (origin) {
      const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
      const isAiStudio = /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(origin);
      if (isLocal || isAiStudio || configuredOrigins.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      }
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  // Sliding-window rate limiters for sensitive routes
  const authLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 40, keyPrefix: 'auth' });
  const chatLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60, keyPrefix: 'chat' });
  const uploadLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25, keyPrefix: 'upload' });
  const modelTestLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15, keyPrefix: 'model-test' });
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register', authLimiter);
  app.use('/api/auth/admin-login', authLimiter);
  app.use('/api/chat', chatLimiter);
  app.use('/api/files/upload', uploadLimiter);
  app.use('/api/models/test', modelTestLimiter);

  // Genuine Health Monitoring Endpoints (live backend diagnostics only)
  app.get('/api/health', (_req, res) => {
    const mem = process.memoryUsage();
    const wsStats = getWebSocketStats();
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      nodeVersion: process.version,
      memory: {
        rssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
        heapUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
        heapTotalMb: Math.round((mem.heapTotal / (1024 * 1024)) * 10) / 10,
      },
      websocket: wsStats,
      vaultConfigured: isVaultSecretConfigured(),
    });
  });

  app.get('/api/health/database', async (_req, res) => {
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

  // (Model router & agent health routes removed; Gemini powers Knowledge Center & Chat internally)

  app.get('/api/health/voice', async (_req, res) => {
    const catalog = await getVoiceProviderCatalog();
    const configured = catalog.filter((p) => p.configured && p.id !== 'browser');
    res.json({
      status: configured.length > 0 ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      configuredNeuralCount: configured.length,
      activeProviders: configured.map((p) => p.id),
      recommendedProvider: configured.some((p) => p.id === 'elevenlabs')
        ? 'elevenlabs'
        : configured.some((p) => p.id === 'azure')
          ? 'azure'
          : configured.some((p) => p.id === 'gemini')
            ? 'gemini'
            : 'browser',
    });
  });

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
          configuredCount: hasGeminiApiKey() ? 1 : 0,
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

  // (Models UI removed — internal Gemini routing continues via server/gemini.ts)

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

  app.get('/api/plans', (_req, res) => {
    res.json({ plans: KESTREL_SUBSCRIPTION_PLANS });
  });

  app.get('/api/auth/status', (_req, res) => {
    res.json(getAdminAuthStatus());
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
    res.json({
      token,
      user,
      snapshot: getSnapshotForUser(user),
    });
  });

  app.post('/api/auth/guest', (_req, res) => {
    const user = createGuestAccount();
    const token = issueSessionToken(user);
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
      voiceMode,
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
          ? 'Daily image generation limit (2/day) reached on Free plan. Upgrade to Pro ($9/mo) for 40 daily images & HD studio export.'
          : 'Daily message limit (15/day) reached on Free. Use Upgrade in the sidebar for Pro ($9/mo).',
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
        voiceMode: Boolean(voiceMode),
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
      }).catch(() => {});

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
        snapshot: outcome.snapshot,
      });
    } catch (err) {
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
      voiceMode,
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
          ? 'Daily image generation limit (2/day) reached on Free plan. Upgrade to Pro ($9/mo) for 40 daily images & HD studio export.'
          : 'Daily message limit (15/day) reached on Free. Use Upgrade in the sidebar for Pro ($9/mo).',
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
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const abortController = new AbortController();
    let clientDisconnected = false;
    res.on('close', () => {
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
        voiceMode: Boolean(voiceMode),
        extraVerifiedFacts: sanitizedExtraFacts,
        extraGreetingQuotes: sanitizeExtraGreetings(extraGreetingQuotes),
        attachments: sanitizeAttachments(attachments),
        scopedDocumentIds: sanitizeScopedDocumentIds(scopedDocumentIds),
        abortSignal: abortController.signal,
        onDelta: (delta) => {
          if (clientDisconnected || !delta) return;
          streamedDeltaChunks += 1;
          res.write(`data: ${JSON.stringify({ type: 'delta', text: delta })}\n\n`);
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
      }).catch(() => {});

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
        const fullText = outcome.assistantMessage.content;
        const stepSize = voiceMode ? Math.max(120, Math.ceil(fullText.length / 4)) : 96;
        for (let i = 0; i < fullText.length; i += stepSize) {
          if (clientDisconnected) break;
          res.write(
            `data: ${JSON.stringify({ type: 'delta', text: fullText.slice(i, i + stepSize) })}\n\n`,
          );
        }
      }

      if (!clientDisconnected) {
        res.write(
          `data: ${JSON.stringify({
            type: 'done',
            payload: {
              conversation: outcome.conversation,
              userMessage: outcome.userMessage,
              assistantMessage: outcome.assistantMessage,
              extractedMemories: outcome.extractedMemories,
              updatedProjectProfiles: outcome.updatedProjectProfiles,
              snapshot: outcome.snapshot,
            },
          })}\n\n`,
        );
        res.end();
      }
    } catch (err) {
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
      res.write(`data: ${JSON.stringify({ type: 'error', error: messageText })}\n\n`);
      res.end();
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
      embedFn: hasGeminiApiKey() ? embedText : undefined,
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
          'Daily image generation limit (2/day) reached on Free plan. Upgrade to Pro ($9/mo) for 40 daily images.',
        code: 'FREE_LIMIT_REACHED',
        usage: quota.usage,
      });
      return;
    }

    try {
      const imageArtifact = await generateImageWithGemini({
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

  // --- Project Centre ---
  app.get(
    '/api/projects/overview',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      res.json({
        sqlProjects: listSqlProjects(req.authUser!.id),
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
      res.status(201).json({
        project: saved,
        sqlProjects: listSqlProjects(req.authUser!.id),
      });
    },
  );

  // (Activity & Approval Gate workspace removed)

  // --- Settings & Self-Evaluation ---
  app.get(
    '/api/settings/kestrel',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      res.json({
        preferences: getUserPreferences(req.authUser!.id),
        languages: SUPPORTED_LANGUAGES,
        database: getDatabaseDiagnostics(),
        evaluation: getEvaluationSummary(),
        proposals: listImprovementProposals(),
        subscription: getUserSubscription(req.authUser!.id),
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
        voiceInputEnabled,
        voiceOutputEnabled,
        voiceProfile,
        voicePersona,
        voiceRate,
        voicePitch,
        preferredModelProvider,
        preferredModelId,
        requireApprovalForSensitiveTools,
      } = req.body ?? {};

      const validProfile =
        typeof voiceProfile === 'string' && voiceProfile in INDIAN_VOICE_PROFILES
          ? (voiceProfile as IndianVoiceProfileId)
          : undefined;
      const validPersona =
        typeof voicePersona === 'string' && voicePersona in INDIAN_VOICE_PERSONAS
          ? (voicePersona as IndianVoicePersonaId)
          : undefined;
      const validRate =
        typeof voiceRate === 'number' && Number.isFinite(voiceRate)
          ? Math.max(0.75, Math.min(1.25, Number(voiceRate.toFixed(2))))
          : undefined;
      const validPitch =
        typeof voicePitch === 'number' && Number.isFinite(voicePitch)
          ? Math.max(0.8, Math.min(1.25, Number(voicePitch.toFixed(2))))
          : undefined;

      const updated = updateUserPreferences(req.authUser!.id, {
        ...(typeof preferredLanguage === 'string'
          ? { preferredLanguage: preferredLanguage as LanguageCode }
          : {}),
        ...(typeof autoDetectLanguage === 'boolean'
          ? { autoDetectLanguage }
          : {}),
        ...(typeof voiceInputEnabled === 'boolean'
          ? { voiceInputEnabled }
          : {}),
        ...(typeof voiceOutputEnabled === 'boolean'
          ? { voiceOutputEnabled }
          : {}),
        ...(validProfile ? { voiceProfile: validProfile } : {}),
        ...(validPersona ? { voicePersona: validPersona } : {}),
        ...(validRate !== undefined ? { voiceRate: validRate } : {}),
        ...(validPitch !== undefined ? { voicePitch: validPitch } : {}),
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

  const VALID_VOICE_PROVIDERS = new Set<VoiceProviderId>([
    'gemini',
    'elevenlabs',
    'openai',
    'azure',
    'google-cloud',
    'browser',
  ]);

  app.get(
    '/api/voice/providers',
    requireAuth,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const providers = await getVoiceProviderCatalog();
        const defaultProvider =
          providers.find((p) => p.id === 'gemini' && p.configured)?.id ||
          providers.find((p) => p.configured && p.id !== 'browser')?.id ||
          'browser';
        res.json({
          providers,
          defaultProvider,
        });
      } catch (err) {
        logger.error('voice.providers_failed', err instanceof Error ? err.message : 'Failed to load voice providers');
        res.status(500).json({ error: 'Unable to load voice providers.' });
      }
    },
  );

  app.get(
    '/api/voice/settings',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const settings = await pgGetVoiceSettings(req.authUser!.id);
        const providers = await getVoiceProviderCatalog();
        res.json({ settings, providers });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load voice settings.',
        });
      }
    },
  );

  app.put(
    '/api/voice/settings',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body ?? {};
        const provider =
          typeof body.provider === 'string' && VALID_VOICE_PROVIDERS.has(body.provider as VoiceProviderId)
            ? (body.provider as VoiceProviderId)
            : undefined;
        const language =
          typeof body.language === 'string' && ['auto', 'en', 'hi', 'hi-Latn'].includes(body.language)
            ? (body.language as 'auto' | 'en' | 'hi' | 'hi-Latn')
            : undefined;
        const updated = await pgUpsertVoiceSettings(
          req.authUser!.id,
          {
            ...(provider ? { provider } : {}),
            ...(typeof body.voiceId === 'string' ? { voiceId: body.voiceId } : {}),
            ...(language ? { language } : {}),
            ...(typeof body.autoDetectLanguage === 'boolean'
              ? { autoDetectLanguage: body.autoDetectLanguage }
              : {}),
            ...(typeof body.speakingSpeed === 'number' ? { speakingSpeed: body.speakingSpeed } : {}),
            ...(typeof body.pitch === 'number' ? { pitch: body.pitch } : {}),
            ...(typeof body.voiceEnabled === 'boolean' ? { voiceEnabled: body.voiceEnabled } : {}),
            ...(typeof body.micDeviceId === 'string' ? { micDeviceId: body.micDeviceId } : {}),
            ...(typeof body.bargeInEnabled === 'boolean' ? { bargeInEnabled: body.bargeInEnabled } : {}),
            ...(typeof body.vadSensitivity === 'number' ? { vadSensitivity: body.vadSensitivity } : {}),
            ...(typeof body.fallbackToBrowser === 'boolean'
              ? { fallbackToBrowser: body.fallbackToBrowser }
              : {}),
          },
          req.authUser!,
        );
        // Keep legacy preferences synchronized for voiceOutputEnabled/autoDetectLanguage
        updateUserPreferences(req.authUser!.id, {
          voiceOutputEnabled: updated.voiceEnabled,
          autoDetectLanguage: updated.autoDetectLanguage,
        });
        res.json({ settings: updated });
      } catch (err) {
        logger.error('voice.settings_save_failed', err instanceof Error ? err.message : 'Save failed');
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to save voice settings.',
        });
      }
    },
  );

  app.post(
    '/api/voice/synthesize',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const {
        text,
        provider: requestedProvider,
        voiceId,
        language,
        preferredLanguage,
        speakingSpeed,
        pitch,
        timeoutMs,
      } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ ok: false, available: false, error: 'Text for voice synthesis is required.' });
        return;
      }

      const userSettings = await pgGetVoiceSettings(req.authUser!.id);
      const chosenProvider: VoiceProviderId =
        typeof requestedProvider === 'string' && VALID_VOICE_PROVIDERS.has(requestedProvider as VoiceProviderId)
          ? (requestedProvider as VoiceProviderId)
          : userSettings.provider;

      const resolvedLanguage =
        typeof language === 'string' && ['auto', 'en', 'hi', 'hi-Latn'].includes(language)
          ? language
          : typeof preferredLanguage === 'string' && ['auto', 'en', 'hi', 'hi-Latn'].includes(preferredLanguage)
            ? preferredLanguage
            : userSettings.autoDetectLanguage
              ? 'auto'
              : userSettings.language;

      const synth = await synthesizeWithVoiceProvider({
        text,
        provider: chosenProvider,
        voiceId: typeof voiceId === 'string' && voiceId.trim() ? voiceId.trim() : userSettings.voiceId,
        language: resolvedLanguage,
        speakingSpeed: typeof speakingSpeed === 'number' ? speakingSpeed : userSettings.speakingSpeed,
        pitch: typeof pitch === 'number' ? pitch : userSettings.pitch,
        timeoutMs: typeof timeoutMs === 'number' ? timeoutMs : 8500,
      });

      if (!synth.ok) {
        res.status(502).json({
          ...synth,
          available: false,
          engine: synth.provider,
        });
        return;
      }

      if (synth.provider === 'browser') {
        res.json({
          ...synth,
          available: false,
          engine: 'browser',
        });
        return;
      }

      res.json({
        ...synth,
        available: true,
        engine: synth.provider,
      });
    },
  );

  app.post(
    '/api/voice/test',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const { provider, voiceId, language } = req.body ?? {};
      const chosenProvider: VoiceProviderId =
        typeof provider === 'string' && VALID_VOICE_PROVIDERS.has(provider as VoiceProviderId)
          ? (provider as VoiceProviderId)
          : 'gemini';
      const testLang: 'en' | 'hi' = language === 'hi' ? 'hi' : 'en';
      const result = await testVoiceProvider({
        provider: chosenProvider,
        voiceId: typeof voiceId === 'string' ? voiceId : undefined,
        language: testLang,
      });
      res.status(result.ok ? 200 : 502).json({
        ...result,
        byteLength: result.audioBase64 ? Buffer.from(result.audioBase64, 'base64').byteLength : 0,
      });
    },
  );

  app.get(
    '/api/voice/provider-configs',
    requireAdmin,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const rows = await pgListVoiceProviderConfigs();
        res.json({
          configs: rows.map((r) => ({
            id: r.id,
            provider: r.provider,
            displayName: r.displayName,
            region: r.region,
            defaultVoiceId: r.defaultVoiceId,
            isEnabled: r.isEnabled,
            hasEncryptedKey: Boolean(r.encryptedApiKey),
            maskedKey: r.encryptedApiKey ? '•••••••• (encrypted)' : null,
            lastTestStatus: r.lastTestStatus,
            lastTestLatencyMs: r.lastTestLatencyMs,
            lastTestedAt: r.lastTestedAt ? r.lastTestedAt.toISOString() : null,
            updatedAt: r.updatedAt.toISOString(),
          })),
        });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list configs.' });
      }
    },
  );

  app.post(
    '/api/voice/provider-configs',
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { provider, displayName, apiKey, region, defaultVoiceId, isEnabled } = req.body ?? {};
        if (typeof provider !== 'string' || !VALID_VOICE_PROVIDERS.has(provider as VoiceProviderId) || provider === 'browser') {
          res.status(400).json({ error: 'Valid neural voice provider is required.' });
          return;
        }
        const id = `vcfg-${provider}`;
        const encryptedApiKey =
          typeof apiKey === 'string' && apiKey.trim()
            ? encryptSecret(apiKey.trim())
            : undefined;
        const saved = await pgUpsertVoiceProviderConfig({
          id,
          provider,
          displayName: typeof displayName === 'string' && displayName.trim() ? displayName.trim() : provider,
          encryptedApiKey,
          region: typeof region === 'string' ? region.trim() || null : null,
          defaultVoiceId:
            typeof defaultVoiceId === 'string' && defaultVoiceId.trim()
              ? defaultVoiceId.trim()
              : provider === 'azure'
                ? 'hi-IN-SwaraNeural'
                : provider === 'elevenlabs'
                  ? 'EXAVITQu4vr4xnSDxMaL'
                  : provider === 'openai'
                    ? 'coral'
                    : provider === 'google-cloud'
                      ? 'hi-IN-Neural2-D'
                      : 'Zephyr',
          isEnabled: typeof isEnabled === 'boolean' ? isEnabled : true,
        });
        res.json({
          config: saved
            ? {
                id: saved.id,
                provider: saved.provider,
                displayName: saved.displayName,
                region: saved.region,
                defaultVoiceId: saved.defaultVoiceId,
                isEnabled: saved.isEnabled,
                hasEncryptedKey: Boolean(saved.encryptedApiKey),
                maskedKey: saved.encryptedApiKey ? '•••••••• (encrypted)' : null,
                updatedAt: saved.updatedAt.toISOString(),
              }
            : null,
        });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save voice provider config.' });
      }
    },
  );

  app.delete(
    '/api/voice/provider-configs/:id',
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      const removed = await pgDeleteVoiceProviderConfig(req.params.id);
      if (!removed) {
        res.status(404).json({ error: 'Voice provider config not found.' });
        return;
      }
      res.json({ ok: true });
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
    requireAuth,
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
    requireAuth,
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
          : err instanceof Error && err.message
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

  httpServer.listen(PORT, '0.0.0.0', () => {
    logger.info('server', `Vesper server listening on http://0.0.0.0:${PORT}`);
    initTrainingLoopOnServerStart();
  });
}

createApp();
