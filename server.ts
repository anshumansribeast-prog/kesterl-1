import crypto from 'node:crypto';
import fs from 'node:fs';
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
} from './server/auth.ts';
import {
  embedText,
  hasGeminiApiKey,
  synthesizeBilingualIndianSpeech,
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
  listRegisteredAgents,
  registerCustomAgentDefinition,
  selectAutonomousAgentIds,
} from './server/agentRegistry.ts';
import {
  reviewImprovementProposal,
  runControlledSelfEvaluationPass,
  submitUserEvaluationFeedback,
} from './server/evaluationEngine.ts';
import { buildKnowledgeGraphForUser } from './server/knowledgeGraph.ts';
import { getConfiguredProviders } from './server/modelRouterService.ts';
import { runAutonomousOrchestration } from './server/orchestratorEngine.ts';
import { runVersionedBenchmarkSuite } from './server/evaluationBenchmark.ts';
import { retrieveContextChunks } from './server/contextRetrieval.ts';
import {
  ingestKnowledgeDocument,
  reindexKnowledgeDocument,
} from './server/knowledgeIngestion.ts';
import {
  deleteKnowledgeDocument,
  getDatabaseDiagnostics,
  getEvaluationSummary,
  getUserPreferences,
  getUserSubscription,
  initSqliteDb,
  listAgentInstances,
  listApprovalRequests,
  listAuthorizedKnowledgeChunks,
  listCategorizedMemories,
  listEvaluationBenchmarkRuns,
  listImprovementProposals,
  listKnowledgeDocuments,
  listModelUsageLogs,
  listOrchestratorTasks,
  listSqlProjects,
  listSubscriptionLedger,
  listToolAuditLogs,
  resolveApprovalRequest,
  saveCategorizedMemory,
  setUserSubscriptionPlan,
  updateKnowledgeDocumentReviewStatus,
  updateUserPreferences,
  upsertSqlProject,
} from './server/sqliteDb.ts';
import { REGISTERED_TOOLS } from './server/toolRegistry.ts';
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
  GreetingCategory,
  GreetingQuote,
  IndianVoicePersonaId,
  IndianVoiceProfileId,
  LanguageCode,
  MemoryCategory,
  MultimodalAttachment,
  ProjectWebsiteProfile,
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

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const verified = verifySessionToken(token);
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
  app.use(express.json({ limit: '16mb' }));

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
        ...(typeof a.dataUrl === 'string' && a.dataUrl.startsWith('data:image/')
          ? { dataUrl: a.dataUrl.slice(0, 600_000) }
          : {}),
      }));
  }

  app.post('/api/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const {
      conversationId,
      message,
      forceRoute,
      voiceMode,
      extraVerifiedFacts,
      extraGreetingQuotes,
      attachments,
      forceAgents,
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

    const cleanForceAgents = Array.isArray(forceAgents)
      ? forceAgents.filter((a): a is string => typeof a === 'string').slice(0, 16)
      : undefined;

    try {
      const outcome = await executeKestrelChatTurn({
        authUser,
        conversationId: targetConvId,
        userText: trimmed,
        forceRoute: forceRoute === 'website_builder' ? 'website_builder' : 'auto',
        voiceMode: Boolean(voiceMode),
        extraVerifiedFacts: sanitizedExtraFacts,
        extraGreetingQuotes: sanitizeExtraGreetings(extraGreetingQuotes),
        attachments: sanitizeAttachments(attachments),
        forceAgents: cleanForceAgents,
      });

      res.json({
        conversation: outcome.conversation,
        userMessage: outcome.userMessage,
        assistantMessage: outcome.assistantMessage,
        extractedMemories: outcome.extractedMemories,
        updatedProjectProfiles: outcome.updatedProjectProfiles,
        snapshot: outcome.snapshot,
      });
    } catch (err) {
      res.status(502).json({
        error: extractReadableError(err) || 'Chat generation failed.',
      });
    }
  });

  app.post('/api/chat/stream', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const {
      conversationId,
      message,
      forceRoute,
      voiceMode,
      extraVerifiedFacts,
      extraGreetingQuotes,
      attachments,
      forceAgents,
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

    const cleanForceAgents = Array.isArray(forceAgents)
      ? forceAgents.filter((a): a is string => typeof a === 'string').slice(0, 16)
      : undefined;

    let outcome;
    try {
      outcome = await executeKestrelChatTurn({
        authUser,
        conversationId: targetConvId,
        userText: trimmed,
        forceRoute: forceRoute === 'website_builder' ? 'website_builder' : 'auto',
        voiceMode: Boolean(voiceMode),
        extraVerifiedFacts: sanitizedExtraFacts,
        extraGreetingQuotes: sanitizeExtraGreetings(extraGreetingQuotes),
        attachments: sanitizeAttachments(attachments),
        forceAgents: cleanForceAgents,
      });
    } catch (err) {
      res.status(502).json({
        error: extractReadableError(err) || 'Chat generation failed.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const fullText = outcome.assistantMessage.content;
    const stepSize = voiceMode
      ? Math.max(120, Math.ceil(fullText.length / 4))
      : fullText.length > 6000
        ? 240
        : fullText.length > 1500
          ? 80
          : 24;
    const delayMs = voiceMode ? 0 : fullText.length > 6000 ? 4 : 8;
    const chunks: string[] = [];
    for (let i = 0; i < fullText.length; i += stepSize) {
      chunks.push(fullText.slice(i, i + stepSize));
    }
    if (chunks.length === 0) {
      chunks.push(fullText);
    }

    let clientDisconnected = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
      }
    });

    for (const piece of chunks) {
      if (clientDisconnected) break;
      res.write(`data: ${JSON.stringify({ type: 'delta', text: piece })}\n\n`);
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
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
          error: 'Your account already has Kestrel Admin Workspace access.',
        });
        return;
      }
      const { reason } = req.body ?? {};
      const cleanReason =
        typeof reason === 'string' && reason.trim()
          ? reason.trim().slice(0, 500)
          : 'Requesting Kestrel Admin Workspace access.';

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
        : 'Requesting Kestrel Admin Workspace access.';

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

  // --- Kestrel Subscription Plans ($0 Free / $1 Pro / $4 Max) ---
  app.get('/api/subscription', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    res.json({
      subscription: getUserSubscription(authUser.id),
      plans: KESTREL_SUBSCRIPTION_PLANS,
      ledger: listSubscriptionLedger(authUser.id),
    });
  });

  app.post(
    '/api/subscription/checkout',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const { planId, confirmed } = req.body ?? {};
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
      const outcome = setUserSubscriptionPlan(authUser.id, planId);
      res.json({
        subscription: outcome.subscription,
        ledgerEntry: outcome.ledgerEntry,
        ledger: listSubscriptionLedger(authUser.id),
        snapshot: getSnapshotForUser(authUser),
      });
    },
  );

  // --- Agent Centre (28+ Registry, Instances & Dynamic Summoning) ---
  app.get('/api/agents', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      registry: listRegisteredAgents(),
      instances: listAgentInstances(req.authUser!.id, 80),
      subscription: getUserSubscription(req.authUser!.id),
    });
  });

  app.post(
    '/api/agents/register',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const {
        name,
        role,
        category,
        specialisation,
        description,
        capabilities,
        requiredPermission,
      } = req.body ?? {};
      if (
        typeof name !== 'string' ||
        name.trim().length < 2 ||
        typeof role !== 'string' ||
        role.trim().length < 2 ||
        typeof specialisation !== 'string'
      ) {
        res
          .status(400)
          .json({ error: 'Agent name, role, and specialisation are required.' });
        return;
      }
      const validCategories = new Set<AgentCategory>([
        'Leadership & Management',
        'Software Development',
        'Research & Intelligence',
        'Creative & Communication',
        'Intelligence & Learning',
      ]);
      const safeCat: AgentCategory = validCategories.has(category)
        ? category
        : 'Software Development';

      try {
        const created = registerCustomAgentDefinition({
          name,
          role,
          category: safeCat,
          specialisation,
          description:
            typeof description === 'string' && description.trim()
              ? description.trim()
              : specialisation,
          capabilities: Array.isArray(capabilities) ? capabilities : undefined,
          requiredPermission:
            requiredPermission === 'WRITE' || requiredPermission === 'EXECUTE'
              ? requiredPermission
              : 'READ',
        });
        res.status(201).json({
          agent: created,
          registry: listRegisteredAgents(),
        });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to register agent.',
        });
      }
    },
  );

  app.post(
    '/api/agents/summon',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const { agentIds, taskDescription, conversationId } = req.body ?? {};
      const cleanIds = Array.isArray(agentIds)
        ? agentIds.filter((i): i is string => typeof i === 'string').slice(0, 16)
        : [];
      const prompt =
        typeof taskDescription === 'string' && taskDescription.trim()
          ? taskDescription.trim()
          : `Execute direct specialist assignment (${cleanIds.join(', ') || 'auto'})`;

      const explicitIds =
        cleanIds.length > 0
          ? cleanIds
          : (() => {
              const chosen = selectAutonomousAgentIds(prompt, 4);
              return chosen.length > 0 ? chosen : ['coordinator-agent'];
            })();

      const outcome = await runAutonomousOrchestration({
        authUser: req.authUser!,
        conversationId:
          typeof conversationId === 'string' && conversationId.trim()
            ? conversationId.trim()
            : `conv-summon-${Date.now().toString(36)}`,
        userText: prompt,
        forceAgents: explicitIds,
      });

      res.status(201).json({
        orchestration: outcome,
        instances: listAgentInstances(req.authUser!.id, 80),
        tasks: listOrchestratorTasks(req.authUser!.id, 100),
        snapshot: getSnapshotForUser(req.authUser!),
      });
    },
  );

  // --- Task Centre ---
  app.get('/api/tasks', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      tasks: listOrchestratorTasks(req.authUser!.id, 120),
    });
  });

  // --- Knowledge Centre & Knowledge Graph ---
  app.get(
    '/api/knowledge/graph',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const userConvs = store.conversations
        .filter((c) => c.ownerId === req.authUser!.id)
        .map((c) => ({ id: c.id, title: c.title }));
      const graph = buildKnowledgeGraphForUser({
        user: req.authUser!,
        verifiedFacts: store.verifiedFacts,
        conversationTitles: userConvs,
      });
      res.json({
        graph,
        categorizedMemories: listCategorizedMemories(req.authUser!.id),
        verifiedFactsCount: store.verifiedFacts.length,
        documents: listKnowledgeDocuments(req.authUser!.id),
      });
    },
  );

  // --- Knowledge Core Document Ingestion, Provenance, Search & Review Queue ---
  app.get(
    '/api/knowledge/documents',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const projectId =
        typeof req.query.projectId === 'string' && req.query.projectId.trim()
          ? req.query.projectId.trim()
          : undefined;
      res.json({
        documents: listKnowledgeDocuments(req.authUser!.id, projectId),
      });
    },
  );

  app.post(
    '/api/knowledge/documents',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const {
        title,
        content,
        fileName,
        sourceType,
        sourceUrl,
        publisher,
        version,
        licenseStatus,
        accessScope,
        projectId,
      } = req.body ?? {};

      if (typeof title !== 'string' || typeof content !== 'string') {
        res.status(400).json({ error: 'Document title and content are required.' });
        return;
      }

      const result = await ingestKnowledgeDocument({
        ownerId: req.authUser!.id,
        isAdmin: req.authUser!.role === 'admin',
        projectId: typeof projectId === 'string' ? projectId : null,
        title,
        content,
        fileName: typeof fileName === 'string' ? fileName : undefined,
        sourceType,
        sourceUrl: typeof sourceUrl === 'string' ? sourceUrl : undefined,
        publisher: typeof publisher === 'string' ? publisher : undefined,
        version: typeof version === 'string' ? version : undefined,
        licenseStatus,
        accessScope,
        embedFn: hasGeminiApiKey() ? embedText : undefined,
      });

      if (!result.ok || !result.document) {
        res.status(400).json({ error: result.error || 'Document ingestion failed.' });
        return;
      }

      res.status(201).json({
        document: result.document,
        documents: listKnowledgeDocuments(req.authUser!.id),
      });
    },
  );

  app.post(
    '/api/knowledge/documents/:id/reindex',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const { content, title, version } = req.body ?? {};
      const result = await reindexKnowledgeDocument({
        id: req.params.id,
        ownerId: req.authUser!.id,
        isAdmin: req.authUser!.role === 'admin',
        updatedContent: typeof content === 'string' ? content : undefined,
        updatedTitle: typeof title === 'string' ? title : undefined,
        updatedVersion: typeof version === 'string' ? version : undefined,
        embedFn: hasGeminiApiKey() ? embedText : undefined,
      });

      if (!result.ok || !result.document) {
        res.status(404).json({ error: result.error || 'Unable to re-index document.' });
        return;
      }

      res.json({
        document: result.document,
        documents: listKnowledgeDocuments(req.authUser!.id),
      });
    },
  );

  app.post(
    '/api/knowledge/documents/:id/review',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const { status } = req.body ?? {};
      if (status !== 'approved' && status !== 'rejected' && status !== 'awaiting_review') {
        res.status(400).json({ error: 'Review status must be approved, rejected, or awaiting_review.' });
        return;
      }
      const updated = updateKnowledgeDocumentReviewStatus({
        id: req.params.id,
        ownerId: req.authUser!.id,
        isAdmin: req.authUser!.role === 'admin',
        reviewStatus: status,
      });
      if (!updated) {
        res.status(404).json({ error: 'Document not found or permission denied.' });
        return;
      }
      res.json({
        document: updated,
        documents: listKnowledgeDocuments(req.authUser!.id),
      });
    },
  );

  app.delete(
    '/api/knowledge/documents/:id',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const removed = deleteKnowledgeDocument({
        id: req.params.id,
        ownerId: req.authUser!.id,
        isAdmin: req.authUser!.role === 'admin',
      });
      if (!removed) {
        res.status(404).json({ error: 'Knowledge document not found or access denied.' });
        return;
      }
      res.json({
        documents: listKnowledgeDocuments(req.authUser!.id),
      });
    },
  );

  app.get(
    '/api/knowledge/search',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const queryText = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (!queryText) {
        res.json({ chunks: [] });
        return;
      }
      const store = getStore();
      const authorizedChunks = listAuthorizedKnowledgeChunks(req.authUser!.id);
      const chunks = retrieveContextChunks({
        query: queryText,
        verifiedFacts: store.verifiedFacts,
        knowledgeChunks: authorizedChunks,
        projectProfiles: req.authUser!.role === 'admin' ? listProjectProfiles() : [],
        topK: 6,
        minScore: 0.2,
      });
      res.json({ chunks });
    },
  );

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

  // --- Model Centre ---
  app.get(
    '/api/models/router',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      res.json({
        providers: getConfiguredProviders(),
        usageLogs: listModelUsageLogs(60),
        preferences: getUserPreferences(req.authUser!.id),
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
        tasks: listOrchestratorTasks(req.authUser!.id, 80),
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

  // --- Activity Centre & Safety Approvals ---
  app.get('/api/activity', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      toolLogs: listToolAuditLogs(req.authUser!.id, 80),
      approvals: listApprovalRequests(req.authUser!.id),
      registeredTools: REGISTERED_TOOLS,
    });
  });

  app.post(
    '/api/approvals/:id/decision',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const { decision } = req.body ?? {};
      if (decision !== 'approved' && decision !== 'denied') {
        res.status(400).json({ error: 'Decision must be approved or denied.' });
        return;
      }
      const resolved = resolveApprovalRequest({
        id: req.params.id,
        ownerId: req.authUser!.id,
        decision,
        reviewedBy: req.authUser!.email,
      });
      if (!resolved) {
        res.status(404).json({ error: 'Approval request not found.' });
        return;
      }
      res.json({
        approval: resolved,
        approvals: listApprovalRequests(req.authUser!.id),
        toolLogs: listToolAuditLogs(req.authUser!.id, 80),
        snapshot: getSnapshotForUser(req.authUser!),
      });
    },
  );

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

  app.post(
    '/api/voice/synthesize',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const { text, profileId, personaId, preferredLanguage, hintedBcp47, timeoutMs } =
        req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Text for voice synthesis is required.' });
        return;
      }

      if (!hasGeminiApiKey()) {
        res.json({
          available: false,
          engine: 'indian-web-speech',
        });
        return;
      }

      const profile = getSpeechProfile(
        typeof profileId === 'string' ? profileId : undefined,
      );
      const persona = getSpeechPersona(
        typeof personaId === 'string' ? personaId : undefined,
      );
      const resolvedLocale = resolveIndianBcp47(
        typeof hintedBcp47 === 'string' ? hintedBcp47 : undefined,
        (typeof preferredLanguage === 'string'
          ? preferredLanguage
          : 'auto') as LanguageCode,
        text,
      );
      const targetLocale: 'hi-IN' | 'en-IN' =
        resolvedLocale === 'hi-IN' ? 'hi-IN' : 'en-IN';

      try {
        const synthesized = await synthesizeBilingualIndianSpeech({
          text,
          styleDirective: `${profile.ttsStyleDirective} Voice persona: ${persona.toneHint}.`,
          locale: targetLocale,
          voicePersona: persona.id,
          timeoutMs: typeof timeoutMs === 'number' ? timeoutMs : 1800,
        });
        res.json({
          available: true,
          engine: 'gemini-neural-indian',
          ...synthesized,
        });
      } catch {
        res.json({
          available: false,
          engine: 'indian-web-speech',
        });
      }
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kestrel server listening on http://0.0.0.0:${PORT}`);
    (globalThis as unknown as { __kestrelRagDocCount?: () => number }).__kestrelRagDocCount = () => {
      try {
        return listKnowledgeDocuments('admin-owner', undefined, 500).length;
      } catch {
        return 0;
      }
    };
    initTrainingLoopOnServerStart();
  });
}

createApp();
