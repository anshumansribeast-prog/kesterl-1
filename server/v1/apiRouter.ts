/**
 * Vesper Public Developer API Gateway (v1)
 *
 * Implements standard, versioned REST API endpoints:
 * - POST /api/v1/chat/completions (OpenAI-compatible streaming & non-streaming)
 * - GET  /api/v1/models
 * - POST /api/v1/embeddings
 * - POST /api/v1/files
 * - GET  /api/v1/conversations
 * - GET  /api/v1/usage
 * - GET  /api/v1/health
 * - GET  /api/v1/account
 * - GET  /api/v1/openapi.json
 */

import crypto from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { verifyApiKey } from '../apiKeys.ts';
import { verifySessionTokenPersistent } from '../auth.ts';
import { ADMIN_USER_ID, findUserById, getSnapshotForUser } from '../store.ts';
import { HEAD_ADMIN_EMAIL } from '../adminAccess.ts';
import {
  callProviderCompletion,
  computeEstimatedCostUsd,
  getConfiguredProviders,
  getModelCapabilities,
  MODEL_CAPABILITIES,
  selectOptimalModelRoute,
  type ModelProviderId,
} from '../modelRouterService.ts';
import { embedText, generateChatGptStyleReply, hasGeminiApiKey } from '../gemini.ts';
import { ingestDocument } from '../knowledge/documentPipeline.ts';
import { backgroundJobQueue } from '../queue/jobQueue.ts';
import { cacheService } from '../cache/cacheService.ts';
import {
  consumeDailyQuota,
  getDailyUsage,
  getDatabaseDiagnostics,
  getUserSubscription,
} from '../sqliteDb.ts';
import { pingPostgres } from '../../src/db/postgresRepo.ts';
import { splitTextPreservingSurrogates } from '../../src/utils/sseStream.ts';
import type { AuthUser } from '../../src/types/assistant.ts';
import { getDeveloperPortalHtml } from './portalHtml.ts';

// Ensure synthetic queue diagnostics worker is registered once
backgroundJobQueue.registerWorker('scheduled_maintenance', async (job, updateProgress) => {
  updateProgress(30);
  const payload = (job.payload || {}) as { label?: string; priority?: string };
  await new Promise((resolve) => setTimeout(resolve, 60));
  updateProgress(100);
  return {
    acknowledged: true,
    label: payload.label || 'maintenance_task',
    priority: payload.priority || 'normal',
    processedAt: new Date().toISOString(),
  };
});

export interface V1Request extends Request {
  requestId?: string;
  authUser?: AuthUser;
}

export const apiV1Router = Router();

// Middleware: Correlate every request with a unique ID
apiV1Router.use((req: V1Request, res: Response, next: NextFunction) => {
  const reqId = (req.headers['x-request-id'] as string) || `req_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  req.requestId = reqId;
  res.setHeader('x-request-id', reqId);
  res.setHeader('x-api-version', 'v1');
  next();
});

// Middleware: Authenticate via Bearer Token (Session or API Key)
async function requireV1Auth(req: V1Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  let token = '';

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.headers.cookie) {
    const match = req.headers.cookie.match(/(?:^|;\s*)vesper_session=([^;]+)/);
    if (match) {
      token = decodeURIComponent(match[1]);
    }
  }

  if (!token) {
    res.status(401).json({
      error: {
        message: 'Authentication required. Pass Authorization: Bearer <token_or_api_key>',
        type: 'authentication_error',
        code: 'unauthorized',
      },
    });
    return;
  }

  if (token.startsWith('vsk_live_')) {
    try {
      const apiVerified = await verifyApiKey(token);
      if (!apiVerified) {
        res.status(401).json({
          error: {
            message: 'Invalid, expired, or revoked API key.',
            type: 'authentication_error',
            code: 'invalid_api_key',
          },
        });
        return;
      }
      req.authUser = apiVerified.user;
      next();
      return;
    } catch {
      res.status(503).json({
        error: {
          message: 'API key verification is temporarily unavailable.',
          type: 'api_error',
          code: 'auth_unavailable',
        },
      });
      return;
    }
  }

  const verified = await verifySessionTokenPersistent(token);
  if (!verified) {
    res.status(401).json({
      error: {
        message: 'Invalid or expired API credentials.',
        type: 'authentication_error',
        code: 'invalid_api_key',
      },
    });
    return;
  }

  const isOwner = verified.user.id === ADMIN_USER_ID;
  if (!isOwner) {
    const dbUser = findUserById(verified.user.id);
    if (!dbUser) {
      res.status(401).json({
        error: {
          message: 'User account not found.',
          type: 'authentication_error',
          code: 'account_not_found',
        },
      });
      return;
    }
    verified.user = {
      ...verified.user,
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role === 'admin' ? 'admin' : 'user',
    };
  }

  req.authUser = verified.user;
  next();
}

function requireV1Admin(req: V1Request, res: Response, next: NextFunction): void {
  void requireV1Auth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({
        error: {
          message: 'Administrator access is required for this endpoint.',
          type: 'permission_error',
          code: 'forbidden',
        },
      });
      return;
    }
    next();
  });
}

/**
 * POST /api/v1/chat/completions
 * Standard OpenAI-compatible Chat Completion API with streaming and fallback
 */
apiV1Router.post('/chat/completions', requireV1Auth, async (req: V1Request, res: Response): Promise<void> => {
  const { model, messages, stream, max_tokens, temperature } = req.body || {};

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({
      error: {
        message: 'Field "messages" must be a non-empty array of message objects.',
        type: 'invalid_request_error',
        code: 'missing_required_parameter',
        param: 'messages',
      },
    });
    return;
  }

  const user = req.authUser!;
  const isAdmin = user.role === 'admin';
  const sub = getUserSubscription(user.id);
  const quota = consumeDailyQuota(user.id, sub.planId, isAdmin, 'message');
  if (!quota.allowed) {
    res.status(429).json({
      error: {
        message: `Your 5-hour message limit (${quota.usage.messagesLimit ?? 0}) has been reached on the ${sub.planName} plan.`,
        type: 'rate_limit_error',
        code: 'quota_exceeded',
      },
      usage: quota.usage,
    });
    return;
  }

  const normalizedMessages = messages
    .filter((m: unknown): m is { role: string; content: string } => Boolean(m && typeof m === 'object'))
    .map((m) => ({
      role: typeof m.role === 'string' ? m.role : 'user',
      content: typeof m.content === 'string' ? m.content : String(m.content ?? ''),
    }));

  const systemMessage = normalizedMessages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n');

  const conversationTurns = normalizedMessages.filter((m) => m.role !== 'system');
  const lastUserIdx = [...conversationTurns].map((m) => m.role).lastIndexOf('user');
  if (lastUserIdx === -1) {
    res.status(400).json({
      error: {
        message: 'Field "messages" must contain at least one message with role "user".',
        type: 'invalid_request_error',
        code: 'missing_user_message',
        param: 'messages',
      },
    });
    return;
  }

  const lastUserMsg = conversationTurns[lastUserIdx].content;
  const nowIso = new Date().toISOString();
  const history = conversationTurns.slice(0, lastUserIdx).map((m, idx) => ({
    id: `v1-msg-${idx}`,
    role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
    content: m.content,
    createdAt: nowIso,
  }));

  const parsedTemp =
    typeof temperature === 'number' && Number.isFinite(temperature)
      ? Math.max(0, Math.min(2, temperature))
      : undefined;
  const parsedMaxTokens =
    typeof max_tokens === 'number' && Number.isFinite(max_tokens)
      ? Math.max(1, Math.min(8192, Math.floor(max_tokens)))
      : undefined;

  const route = selectOptimalModelRoute({
    text: lastUserMsg,
    preferredModelId: typeof model === 'string' ? model : undefined,
  });

  const completionId = `chatcmpl_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const createdEpoch = Math.floor(Date.now() / 1000);

  // Streaming response mode
  if (stream === true) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let clientClosed = false;
    res.on('close', () => {
      clientClosed = true;
    });

    try {
      if (route.provider === 'gemini' && hasGeminiApiKey()) {
        const reply = await generateChatGptStyleReply({
          systemInstruction: systemMessage,
          history,
          userText: lastUserMsg,
          onDelta: (deltaText) => {
            if (clientClosed) return;
            const chunk = {
              id: completionId,
              object: 'chat.completion.chunk',
              created: createdEpoch,
              model: route.modelId,
              choices: [
                {
                  index: 0,
                  delta: { content: deltaText },
                  finish_reason: null,
                },
              ],
            };
            res.write(`data: ${JSON.stringify(chunk)}\n\n`);
          },
        });

        if (!clientClosed) {
          const finishChunk = {
            id: completionId,
            object: 'chat.completion.chunk',
            created: createdEpoch,
            model: reply.modelUsed || route.modelId,
            choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
          };
          res.write(`data: ${JSON.stringify(finishChunk)}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
        }
        return;
      }

      // Non-Gemini streaming or fallback chunking
      const completion = await callProviderCompletion({
        provider: route.provider,
        modelId: route.modelId,
        systemInstruction: systemMessage,
        history,
        userText: lastUserMsg,
        temperature: parsedTemp,
        maxTokens: parsedMaxTokens,
        ownerId: user.id,
      });

      if (!clientClosed) {
        const deltas = splitTextPreservingSurrogates(completion.text, 24);
        for (const d of deltas) {
          if (clientClosed) break;
          const chunk = {
            id: completionId,
            object: 'chat.completion.chunk',
            created: createdEpoch,
            model: completion.modelId,
            choices: [{ index: 0, delta: { content: d }, finish_reason: null }],
          };
          res.write(`data: ${JSON.stringify(chunk)}\n\n`);
        }
        if (!clientClosed) {
          res.write(`data: ${JSON.stringify({
            id: completionId,
            object: 'chat.completion.chunk',
            created: createdEpoch,
            model: completion.modelId,
            choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
          })}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
        }
      }
    } catch {
      if (!clientClosed) {
        res.write(`data: ${JSON.stringify({ error: { message: 'Upstream AI generation error.', type: 'api_error' } })}\n\n`);
        res.end();
      }
    }
    return;
  }

  // Non-streaming completion
  try {
    const result = await callProviderCompletion({
      provider: route.provider,
      modelId: route.modelId,
      systemInstruction: systemMessage,
      history,
      userText: lastUserMsg,
      temperature: parsedTemp,
      maxTokens: parsedMaxTokens,
      ownerId: user.id,
    });

    const costUsd = computeEstimatedCostUsd(
      result.provider,
      result.modelId,
      result.promptTokens,
      result.completionTokens,
    );

    res.json({
      id: completionId,
      object: 'chat.completion',
      created: createdEpoch,
      model: result.modelId,
      choices: [
        {
          index: 0,
          message: {
            role: 'assistant',
            content: result.text,
          },
          finish_reason: 'stop',
        },
      ],
      usage: {
        prompt_tokens: result.promptTokens,
        completion_tokens: result.completionTokens,
        total_tokens: result.totalTokens,
        estimated_cost_usd: costUsd,
      },
    });
  } catch {
    res.status(502).json({
      error: {
        message: 'Configured AI provider could not complete this request.',
        type: 'api_error',
        code: 'model_execution_error',
      },
    });
  }
});

/**
 * GET /api/v1/models
 * Returns available models and capability matrix
 */
apiV1Router.get('/models', requireV1Auth, (_req: V1Request, res: Response) => {
  const configured = getConfiguredProviders();
  const modelsList = Object.values(MODEL_CAPABILITIES).map((spec) => ({
    id: spec.modelId,
    object: 'model',
    created: 1700000000,
    owned_by: spec.provider,
    display_name: spec.displayName,
    context_window: spec.contextWindow,
    max_output_tokens: spec.maxOutputTokens,
    supports_streaming: spec.supportsStreaming,
    supports_tool_calling: spec.supportsToolCalling,
    supports_vision: spec.supportsVision,
    pricing: {
      prompt_tokens_per_1m: spec.costPer1mPromptTokensUsd,
      completion_tokens_per_1m: spec.costPer1mCompletionTokensUsd,
    },
    is_active_provider: configured.some((p) => p.id === spec.provider && p.configured),
  }));

  res.json({
    object: 'list',
    data: modelsList,
  });
});

/**
 * POST /api/v1/embeddings
 * Computes vector embeddings using real embedding models
 */
apiV1Router.post('/embeddings', requireV1Auth, async (req: V1Request, res: Response): Promise<void> => {
  const { input } = req.body || {};

  if (!input) {
    res.status(400).json({
      error: {
        message: 'Field "input" is required.',
        type: 'invalid_request_error',
        code: 'missing_required_parameter',
      },
    });
    return;
  }

  if (!hasGeminiApiKey()) {
    res.status(503).json({
      error: {
        message: 'Embedding model is not configured (requires GEMINI_API_KEY).',
        type: 'api_error',
        code: 'model_unavailable',
      },
    });
    return;
  }

  const inputs = (Array.isArray(input) ? input : [String(input)]).slice(0, 32);
  try {
    const data = [];
    let totalTokens = 0;

    for (let i = 0; i < inputs.length; i += 1) {
      const text = String(inputs[i]).slice(0, 6000);
      const embedding = await embedText(text);
      if (!embedding || !Array.isArray(embedding)) {
        res.status(502).json({
          error: {
            message: 'Embedding service did not return a vector for the provided input.',
            type: 'api_error',
            code: 'embedding_empty_response',
          },
        });
        return;
      }
      totalTokens += Math.ceil(text.length / 4);
      data.push({
        object: 'embedding',
        index: i,
        embedding,
      });
    }

    res.json({
      object: 'list',
      data,
      model: 'gemini-embedding-2',
      usage: {
        prompt_tokens: totalTokens,
        total_tokens: totalTokens,
      },
    });
  } catch {
    res.status(502).json({
      error: {
        message: 'Embedding generation failed at the upstream provider.',
        type: 'api_error',
        code: 'embedding_error',
      },
    });
  }
});

/**
 * POST /api/v1/files
 * Ingests files into the RAG knowledge system
 */
apiV1Router.post('/files', requireV1Auth, async (req: V1Request, res: Response): Promise<void> => {
  const { filename, content, mimeType, title } = req.body || {};

  const resolvedTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 140) : '';
  const rawFilename =
    typeof filename === 'string' && filename.trim()
      ? filename.trim().slice(0, 140)
      : resolvedTitle
        ? `${resolvedTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'document'}.md`
        : '';

  if (!rawFilename || typeof content !== 'string' || !content.trim()) {
    res.status(400).json({
      error: {
        message: 'Field "content" and either "filename" or "title" are required.',
        type: 'invalid_request_error',
        code: 'missing_required_parameter',
      },
    });
    return;
  }

  if (content.length > 2_000_000) {
    res.status(413).json({
      error: {
        message: 'File content exceeds the 2,000,000 character upload limit.',
        type: 'invalid_request_error',
        code: 'payload_too_large',
      },
    });
    return;
  }

  try {
    const metadata = await ingestDocument({
      ownerId: req.authUser!.id,
      title: resolvedTitle || rawFilename,
      filename: rawFilename,
      mimeType: typeof mimeType === 'string' && mimeType.trim() ? mimeType.trim() : 'text/plain',
      rawContent: content,
    });

    res.status(201).json({
      id: metadata.id,
      document_id: metadata.id,
      object: 'file',
      title: metadata.title,
      filename: metadata.filename,
      char_count: metadata.charCount,
      chunk_count: metadata.chunkCount,
      chunks_indexed: metadata.chunkCount,
      status: 'indexed',
      created_at: metadata.createdAt,
    });
  } catch {
    res.status(500).json({
      error: {
        message: 'Document ingestion failed.',
        type: 'api_error',
        code: 'ingestion_failed',
      },
    });
  }
});

/**
 * POST /api/v1/queue/jobs (Admin-only)
 * Enqueues a real priority job into the background job queue
 */
apiV1Router.post('/queue/jobs', requireV1Admin, (req: V1Request, res: Response) => {
  const { priority, label } = req.body || {};
  const allowedPriorities = new Set(['critical', 'high', 'normal', 'low']);
  const safePriority =
    typeof priority === 'string' && allowedPriorities.has(priority)
      ? (priority as 'critical' | 'high' | 'normal' | 'low')
      : 'normal';
  const safeLabel =
    typeof label === 'string' && label.trim()
      ? label.trim().slice(0, 120)
      : `Admin Maintenance Job (${safePriority.toUpperCase()})`;

  const job = backgroundJobQueue.enqueue(
    'scheduled_maintenance',
    { label: safeLabel, priority: safePriority, requestedBy: req.authUser?.id },
    { priority: safePriority },
  );

  res.status(202).json({
    job_id: job.id,
    type: job.type,
    priority: safePriority,
    status: job.status,
    created_at: job.createdAt,
  });
});

/**
 * GET /api/v1/conversations
 * Lists user conversations
 */
apiV1Router.get('/conversations', requireV1Auth, (req: V1Request, res: Response) => {
  const snapshot = getSnapshotForUser(req.authUser!);
  const conversations = snapshot.conversations.map((c) => ({
    id: c.id,
    title: c.title,
    created_at: c.messages[0]?.createdAt || c.updatedAt,
    updated_at: c.updatedAt,
    message_count: c.messages.length,
    last_message_preview: c.messages[c.messages.length - 1]?.content?.slice(0, 100) || '',
  }));

  res.json({
    object: 'list',
    data: conversations,
    total: conversations.length,
  });
});

/**
 * GET /api/v1/usage
 * Detailed token and quota metrics
 */
apiV1Router.get('/usage', requireV1Auth, (req: V1Request, res: Response) => {
  const user = req.authUser!;
  const sub = getUserSubscription(user.id);
  const usage = getDailyUsage(user.id, sub.planId, user.role === 'admin');

  res.json({
    object: 'usage',
    plan_id: sub.planId,
    plan_name: sub.planName,
    window_started_at: usage.windowStartedAt,
    window_reset_at: usage.windowResetAt,
    messages_used: usage.messagesUsed,
    messages_limit: usage.messagesLimit,
    tokens_used: usage.tokensUsed,
    tokens_limit: usage.tokensLimit,
    prompt_tokens: usage.promptTokens,
    completion_tokens: usage.completionTokens,
    unlimited: usage.unlimited,
  });
});

/**
 * GET /api/v1/health
 * Production health and readiness inspection
 */
apiV1Router.get('/health', async (_req: V1Request, res: Response) => {
  let sqliteHealthy = false;
  try {
    sqliteHealthy = Boolean(getDatabaseDiagnostics());
  } catch {
    sqliteHealthy = false;
  }
  const pgPing = await pingPostgres().catch(() => ({ connected: false, configured: false, latencyMs: 0 }));
  const cacheStats = cacheService.getStats();
  const queueStats = backgroundJobQueue.getMetrics();

  const isHealthy = sqliteHealthy && (!pgPing.configured || pgPing.connected);
  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'healthy' : 'degraded',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    services: {
      database_sqlite: { status: sqliteHealthy ? 'healthy' : 'unhealthy' },
      database_postgres: {
        configured: pgPing.configured,
        connected: pgPing.connected,
        latency_ms: pgPing.latencyMs,
      },
      cache: {
        engine: cacheStats.engine,
        hit_rate_pct: cacheStats.hitRate,
        keys_count: cacheStats.keysCount,
      },
      background_queue: {
        pending_jobs: queueStats.pendingCount,
        processing_jobs: queueStats.processingCount,
        completed_jobs: queueStats.completedCount,
        failed_jobs: queueStats.failedCount,
        dead_letter_jobs: queueStats.deadLetterCount,
      },
      ai_providers: {
        gemini_configured: hasGeminiApiKey(),
      },
    },
  });
});

/**
 * GET /api/v1/account
 * Returns current authenticated user account profile
 */
apiV1Router.get('/account', requireV1Auth, (req: V1Request, res: Response) => {
  const user = req.authUser!;
  const sub = getUserSubscription(user.id);

  res.json({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    plan: {
      id: sub.planId,
      name: sub.planName,
      billing_cycle: sub.billingCycle,
      status: sub.status,
    },
  });
});

/**
 * GET /api/v1/openapi.json
 * OpenAPI 3.0.3 specification
 */
apiV1Router.get('/openapi.json', (_req: V1Request, res: Response) => {
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'Vesper AI Enterprise Developer API',
      version: '1.0.0',
      description: 'Production-ready REST and SSE developer API for Vesper conversational intelligence, RAG document pipelines, and model inference.',
    },
    servers: [{ url: '/api/v1', description: 'Vesper v1 API Gateway' }],
    paths: {
      '/chat/completions': {
        post: {
          summary: 'Generate Chat Completion',
          operationId: 'createChatCompletion',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['messages'],
                  properties: {
                    model: { type: 'string', example: 'gemini-helium' },
                    messages: {
                      type: 'array',
                      items: {
                        type: 'object',
                        required: ['role', 'content'],
                        properties: {
                          role: { type: 'string', enum: ['system', 'user', 'assistant'] },
                          content: { type: 'string' },
                        },
                      },
                    },
                    stream: { type: 'boolean', default: false },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Successful chat completion' },
            '401': { description: 'Unauthorized' },
          },
        },
      },
      '/models': {
        get: {
          summary: 'List Models',
          operationId: 'listModels',
          responses: { '200': { description: 'List of supported AI models and capabilities' } },
        },
      },
      '/embeddings': {
        post: {
          summary: 'Create Embeddings',
          operationId: 'createEmbeddings',
          responses: { '200': { description: 'Vector embeddings array' } },
        },
      },
      '/files': {
        post: {
          summary: 'Ingest Document for RAG',
          operationId: 'ingestFile',
          responses: { '201': { description: 'File indexed successfully' } },
        },
      },
      '/conversations': {
        get: {
          summary: 'List User Conversations',
          operationId: 'listConversations',
          responses: { '200': { description: 'List of conversations for the authenticated user' } },
        },
      },
      '/account': {
        get: {
          summary: 'Get Current Account Profile',
          operationId: 'getAccount',
          responses: { '200': { description: 'Authenticated user profile and plan details' } },
        },
      },
      '/queue/jobs': {
        post: {
          summary: 'Enqueue Background Priority Job (Admin)',
          operationId: 'enqueueQueueJob',
          responses: {
            '202': { description: 'Job accepted into background priority queue' },
            '403': { description: 'Administrator privileges required' },
          },
        },
      },
      '/docs': {
        get: {
          summary: 'Interactive API Developer Portal',
          operationId: 'getDeveloperDocs',
          responses: { '200': { description: 'HTML developer portal or JSON endpoint index' } },
        },
      },
      '/health': {
        get: {
          summary: 'System Health Check',
          operationId: 'getHealth',
          responses: {
            '200': { description: 'All critical services healthy' },
            '503': { description: 'One or more services degraded' },
          },
        },
      },
      '/usage': {
        get: {
          summary: 'Get Quota & Token Usage',
          operationId: 'getUsage',
          responses: { '200': { description: 'Usage and quota statistics' } },
        },
      },
    },
  });
});

/**
 * GET /api/v1 and GET /api/v1/docs
 * Serves the interactive developer portal UI or index JSON
 */
apiV1Router.get(['/', '/docs'], (req: Request, res: Response) => {
  if (req.accepts('html') && !req.query.json) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(getDeveloperPortalHtml());
    return;
  }
  res.json({
    name: 'Vesper AI Enterprise Developer API Gateway',
    version: '1.0.0',
    docs_url: '/api/v1/docs',
    openapi_url: '/api/v1/openapi.json',
    endpoints: {
      health: 'GET /api/v1/health',
      models: 'GET /api/v1/models',
      chat: 'POST /api/v1/chat/completions',
      embeddings: 'POST /api/v1/embeddings',
      files: 'POST /api/v1/files',
      conversations: 'GET /api/v1/conversations',
      usage: 'GET /api/v1/usage',
      account: 'GET /api/v1/account',
      openapi: 'GET /api/v1/openapi.json',
    },
  });
});

