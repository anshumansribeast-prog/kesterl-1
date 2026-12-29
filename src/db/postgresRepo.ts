import crypto from 'node:crypto';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { db, isPostgresConfigured, pgPool, schema } from './index.ts';
import type { AuthUser, UserRole } from '../types/assistant.ts';

function wrapDbError(operation: string, err: unknown): Error {
  const msg = err instanceof Error ? err.message : 'Database operation failed';
  return new Error(`Database error during ${operation}: ${msg}`, { cause: err });
}

export async function pingPostgres(): Promise<{
  connected: boolean;
  configured: boolean;
  latencyMs: number;
  tableCounts?: Record<string, number>;
  poolStats: { total: number; idle: number; waiting: number };
  error?: string;
}> {
  const poolStats = {
    total: pgPool.totalCount,
    idle: pgPool.idleCount,
    waiting: pgPool.waitingCount,
  };
  if (!isPostgresConfigured()) {
    return {
      connected: false,
      configured: false,
      latencyMs: 0,
      poolStats,
      error: 'PostgreSQL environment variables (SQL_HOST, SQL_DB_NAME, SQL_USER) are not configured.',
    };
  }
  const started = Date.now();
  try {
    await db.execute(sql`SELECT 1`);
    const latencyMs = Date.now() - started;

    const countsResult = await db.execute(sql`
      SELECT
        (SELECT COUNT(*)::int FROM users) AS users,
        (SELECT COUNT(*)::int FROM sessions WHERE revoked_at IS NULL AND expires_at > NOW()) AS active_sessions,
        (SELECT COUNT(*)::int FROM conversations) AS conversations,
        (SELECT COUNT(*)::int FROM messages) AS messages,
        (SELECT COUNT(*)::int FROM projects) AS projects,
        (SELECT COUNT(*)::int FROM memories) AS memories,
        (SELECT COUNT(*)::int FROM agent_definitions) AS agent_definitions,
        (SELECT COUNT(*)::int FROM agent_executions) AS agent_executions,
        (SELECT COUNT(*)::int FROM orchestrator_tasks) AS orchestrator_tasks,
        (SELECT COUNT(*)::int FROM knowledge_documents) AS knowledge_documents,
        (SELECT COUNT(*)::int FROM uploaded_files) AS uploaded_files,
        (SELECT COUNT(*)::int FROM model_provider_configs) AS model_provider_configs,
        (SELECT COUNT(*)::int FROM model_usage_logs) AS model_usage_logs,
        (SELECT COUNT(*)::int FROM tool_audit_logs) AS tool_audit_logs,
        (SELECT COUNT(*)::int FROM approval_requests) AS approval_requests,
        (SELECT COUNT(*)::int FROM system_logs) AS system_logs,
        (SELECT COUNT(*)::int FROM verified_facts) AS verified_facts
    `);
    const row = (countsResult.rows?.[0] ?? {}) as Record<string, unknown>;
    const tableCounts: Record<string, number> = {};
    for (const [k, v] of Object.entries(row)) {
      tableCounts[k] = Number(v ?? 0);
    }

    return {
      connected: true,
      configured: true,
      latencyMs,
      tableCounts,
      poolStats: {
        total: pgPool.totalCount,
        idle: pgPool.idleCount,
        waiting: pgPool.waitingCount,
      },
    };
  } catch (err) {
    return {
      connected: false,
      configured: true,
      latencyMs: Date.now() - started,
      poolStats,
      error: err instanceof Error ? err.message : 'Unable to connect to PostgreSQL.',
    };
  }
}

// --- Users ---

export async function pgUpsertUser(
  user: AuthUser & { passwordHash?: string | null; uid?: string | null; planTier?: string },
): Promise<void> {
  if (!isPostgresConfigured()) return;
  try {
    const emailNorm = user.email.trim().toLowerCase();
    await db
      .insert(schema.users)
      .values({
        id: user.id,
        uid: user.uid ?? (user.authProvider === 'firebase' ? user.id : null),
        email: emailNorm,
        name: user.name,
        passwordHash: user.passwordHash ?? null,
        role: user.role,
        adminTier: user.adminTier ?? null,
        isHeadAdmin: Boolean(user.isHeadAdmin),
        isGuest: Boolean(user.isGuest),
        authProvider: user.authProvider === 'firebase' ? 'firebase' : 'local',
        planTier: user.planTier ?? 'free',
        createdAt: new Date(user.createdAt || Date.now()),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.users.id,
        set: {
          name: user.name,
          role: user.role,
          adminTier: user.adminTier ?? null,
          isHeadAdmin: Boolean(user.isHeadAdmin),
          updatedAt: new Date(),
        },
      });
  } catch (err) {
    throw wrapDbError('upsert user', err);
  }
}

export async function pgFindUserByEmail(email: string) {
  if (!isPostgresConfigured()) return null;
  try {
    const rows = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email.trim().toLowerCase()))
      .limit(1);
    return rows[0] ?? null;
  } catch (err) {
    throw wrapDbError('find user by email', err);
  }
}

export async function pgFindUserById(id: string) {
  if (!isPostgresConfigured()) return null;
  try {
    const rows = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, id))
      .limit(1);
    return rows[0] ?? null;
  } catch (err) {
    throw wrapDbError('find user by id', err);
  }
}

// --- Sessions (persistent across restarts) ---

export async function pgCreateSession(input: {
  jti: string;
  userId: string;
  expiresAt: Date;
  userAgent?: string;
  ipAddress?: string;
}): Promise<void> {
  if (!isPostgresConfigured()) return;
  try {
    await db
      .insert(schema.sessions)
      .values({
        jti: input.jti,
        userId: input.userId,
        expiresAt: input.expiresAt,
        userAgent: input.userAgent?.slice(0, 240) ?? null,
        ipAddress: input.ipAddress?.slice(0, 80) ?? null,
      })
      .onConflictDoNothing();
  } catch (err) {
    throw wrapDbError('create session', err);
  }
}

export async function pgIsSessionActive(jti: string): Promise<boolean> {
  if (!isPostgresConfigured()) return true;
  try {
    const rows = await db
      .select({ jti: schema.sessions.jti, revokedAt: schema.sessions.revokedAt, expiresAt: schema.sessions.expiresAt })
      .from(schema.sessions)
      .where(eq(schema.sessions.jti, jti))
      .limit(1);
    // If session row doesn't exist yet (e.g. legacy token before DB migration), allow HMAC-valid token
    if (rows.length === 0) return true;
    const row = rows[0];
    return row.revokedAt === null && row.expiresAt.getTime() > Date.now();
  } catch {
    return true;
  }
}

export async function pgRevokeSession(jti: string): Promise<void> {
  if (!isPostgresConfigured()) return;
  try {
    await db
      .update(schema.sessions)
      .set({ revokedAt: new Date() })
      .where(eq(schema.sessions.jti, jti));
  } catch (err) {
    throw wrapDbError('revoke session', err);
  }
}

export async function pgCountActiveSessions(): Promise<number> {
  if (!isPostgresConfigured()) return 0;
  try {
    const res = await db
      .select({ count: sql<number>`COUNT(*)::int` })
      .from(schema.sessions)
      .where(and(isNull(schema.sessions.revokedAt), gt(schema.sessions.expiresAt, new Date())));
    return Number(res[0]?.count ?? 0);
  } catch {
    return 0;
  }
}

// --- Conversations & Messages ---

export async function pgUpsertConversationAndMessages(input: {
  ownerId: string;
  ownerUser?: AuthUser;
  conversationId: string;
  title: string;
  language?: string;
  projectId?: string | null;
  messages: Array<{
    id: string;
    role: string;
    content: string;
    modelUsed?: string;
    providerUsed?: string;
    verificationStatus?: string;
    sources?: Array<{ title: string; uri: string }>;
    latencyMs?: number;
    tokenEstimate?: number;
    createdAt?: string;
  }>;
}): Promise<void> {
  if (!isPostgresConfigured()) return;
  try {
    if (input.ownerUser) {
      await pgUpsertUser(input.ownerUser);
    }
    const conversationRows = await db
      .insert(schema.conversations)
      .values({
        id: input.conversationId,
        ownerId: input.ownerId,
        title: input.title.slice(0, 140),
        language: input.language || 'auto',
        projectId: input.projectId ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.conversations.id,
        set: {
          title: input.title.slice(0, 140),
          updatedAt: new Date(),
        },
        // The ID alone is not authorization. Prevent an upsert collision from
        // mutating a different tenant's conversation.
        setWhere: eq(schema.conversations.ownerId, input.ownerId),
      })
      .returning({ id: schema.conversations.id });

    if (conversationRows.length === 0) {
      throw new Error('Conversation belongs to a different account.');
    }

    for (const msg of input.messages) {
      await db
        .insert(schema.messages)
        .values({
          id: msg.id,
          conversationId: input.conversationId,
          ownerId: input.ownerId,
          role: msg.role,
          content: msg.content,
          modelUsed: msg.modelUsed ?? null,
          providerUsed: msg.providerUsed ?? null,
          verificationStatus: msg.verificationStatus ?? null,
          sourcesJson: JSON.stringify(msg.sources ?? []),
          latencyMs: msg.latencyMs ?? null,
          tokenEstimate: msg.tokenEstimate ?? Math.ceil(msg.content.length / 4),
          createdAt: msg.createdAt ? new Date(msg.createdAt) : new Date(),
        })
        .onConflictDoNothing();
    }
  } catch (err) {
    throw wrapDbError('sync conversation', err);
  }
}

export async function pgGetConversationOwnerId(conversationId: string): Promise<string | null> {
  if (!isPostgresConfigured()) return null;
  try {
    const rows = await db
      .select({ ownerId: schema.conversations.ownerId })
      .from(schema.conversations)
      .where(eq(schema.conversations.id, conversationId))
      .limit(1);
    return rows[0]?.ownerId ?? null;
  } catch (err) {
    throw wrapDbError('get conversation owner', err);
  }
}

export async function pgListConversationsForOwner(ownerId: string, limit = 50) {
  if (!isPostgresConfigured()) return [];
  try {
    return await db
      .select()
      .from(schema.conversations)
      .where(eq(schema.conversations.ownerId, ownerId))
      .orderBy(desc(schema.conversations.updatedAt))
      .limit(limit);
  } catch (err) {
    throw wrapDbError('list conversations', err);
  }
}

// --- 3-Layer Persistent Memories ---

export async function pgSaveMemory(input: {
  id?: string;
  ownerId: string;
  projectId?: string | null;
  conversationId?: string | null;
  memoryType: 'short_term' | 'long_term' | 'project' | 'user' | 'conversational' | 'agent' | 'knowledge';
  content: string;
  tags?: string[];
  relevanceScore?: number;
}) {
  if (!isPostgresConfigured()) return null;
  try {
    const id = input.id || `mem-${crypto.randomUUID().slice(0, 12)}`;
    const rows = await db
      .insert(schema.memories)
      .values({
        id,
        ownerId: input.ownerId,
        projectId: input.projectId ?? null,
        conversationId: input.conversationId ?? null,
        memoryType: input.memoryType,
        content: input.content.slice(0, 4000),
        tagsJson: JSON.stringify(input.tags ?? []),
        relevanceScore: input.relevanceScore ?? 1.0,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.memories.id,
        set: {
          content: input.content.slice(0, 4000),
          tagsJson: JSON.stringify(input.tags ?? []),
          updatedAt: new Date(),
        },
      })
      .returning();
    return rows[0] ?? null;
  } catch (err) {
    throw wrapDbError('save memory', err);
  }
}

export async function pgListMemories(ownerId: string, memoryType?: string, limit = 100) {
  if (!isPostgresConfigured()) return [];
  try {
    const whereClause = memoryType
      ? and(eq(schema.memories.ownerId, ownerId), eq(schema.memories.memoryType, memoryType))
      : eq(schema.memories.ownerId, ownerId);
    return await db
      .select()
      .from(schema.memories)
      .where(whereClause)
      .orderBy(desc(schema.memories.updatedAt))
      .limit(limit);
  } catch (err) {
    throw wrapDbError('list memories', err);
  }
}

// --- Specialist Agent Definitions & Execution Logs ---

export async function pgSeedAgentDefinitions(
  defs: Array<{
    id: string;
    name: string;
    role: string;
    specialisation: string;
    category: string;
    allowedTools: string[];
    requiredPermission: string;
    systemPrompt?: string;
  }>,
): Promise<void> {
  if (!isPostgresConfigured()) return;
  try {
    for (const def of defs) {
      await db
        .insert(schema.agentDefinitions)
        .values({
          id: def.id,
          name: def.name,
          role: def.role,
          specialisation: def.specialisation,
          category: def.category,
          allowedToolsJson: JSON.stringify(def.allowedTools),
          requiredPermission: def.requiredPermission,
          systemPrompt: def.systemPrompt ?? '',
          enabled: true,
        })
        .onConflictDoNothing();
    }
  } catch (err) {
    throw wrapDbError('seed agent definitions', err);
  }
}

export async function pgSaveAgentExecution(input: {
  id: string;
  requestId: string;
  ownerId: string;
  conversationId: string;
  agentId: string;
  modelUsed: string;
  providerUsed: string;
  status: string;
  taskDescription: string;
  outputSummary?: string;
  deliverable?: string;
  toolsUsed?: string[];
  errorText?: string;
  retries?: number;
  durationMs?: number;
  completedAt?: Date | null;
}): Promise<void> {
  if (!isPostgresConfigured()) return;
  try {
    await db
      .insert(schema.agentExecutions)
      .values({
        id: input.id,
        requestId: input.requestId,
        ownerId: input.ownerId,
        conversationId: input.conversationId,
        agentId: input.agentId,
        modelUsed: input.modelUsed,
        providerUsed: input.providerUsed,
        status: input.status,
        taskDescription: input.taskDescription.slice(0, 1500),
        outputSummary: input.outputSummary?.slice(0, 2000) ?? null,
        deliverable: input.deliverable?.slice(0, 8000) ?? null,
        toolsUsedJson: JSON.stringify(input.toolsUsed ?? []),
        errorText: input.errorText?.slice(0, 1000) ?? null,
        retries: input.retries ?? 0,
        durationMs: input.durationMs ?? null,
        completedAt: input.completedAt ?? null,
      })
      .onConflictDoUpdate({
        target: schema.agentExecutions.id,
        set: {
          status: input.status,
          outputSummary: input.outputSummary?.slice(0, 2000) ?? null,
          deliverable: input.deliverable?.slice(0, 8000) ?? null,
          toolsUsedJson: JSON.stringify(input.toolsUsed ?? []),
          errorText: input.errorText?.slice(0, 1000) ?? null,
          retries: input.retries ?? 0,
          durationMs: input.durationMs ?? null,
          completedAt: input.completedAt ?? null,
        },
      });
  } catch (err) {
    throw wrapDbError('save agent execution', err);
  }
}

export async function pgGetAgentHealthStats() {
  if (!isPostgresConfigured()) {
    return { totalRegistered: 0, totalExecutions: 0, completed: 0, failed: 0, avgDurationMs: 0 };
  }
  try {
    const res = await db.execute(sql`
      SELECT
        (SELECT COUNT(*)::int FROM agent_definitions WHERE enabled = true) AS total_registered,
        (SELECT COUNT(*)::int FROM agent_executions) AS total_executions,
        (SELECT COUNT(*)::int FROM agent_executions WHERE status = 'completed') AS completed,
        (SELECT COUNT(*)::int FROM agent_executions WHERE status = 'failed') AS failed,
        (SELECT COALESCE(AVG(duration_ms), 0)::int FROM agent_executions WHERE duration_ms IS NOT NULL) AS avg_duration_ms
    `);
    const r = (res.rows?.[0] ?? {}) as Record<string, unknown>;
    return {
      totalRegistered: Number(r.total_registered ?? 0),
      totalExecutions: Number(r.total_executions ?? 0),
      completed: Number(r.completed ?? 0),
      failed: Number(r.failed ?? 0),
      avgDurationMs: Number(r.avg_duration_ms ?? 0),
    };
  } catch {
    return { totalRegistered: 0, totalExecutions: 0, completed: 0, failed: 0, avgDurationMs: 0 };
  }
}

// --- Model Provider Configs & Usage Logs ---

export async function pgListModelProviderConfigs(ownerId?: string | null) {
  if (!isPostgresConfigured()) return [];
  try {
    if (ownerId) {
      return await db
        .select()
        .from(schema.modelProviderConfigs)
        .where(eq(schema.modelProviderConfigs.ownerId, ownerId))
        .orderBy(desc(schema.modelProviderConfigs.updatedAt));
    }
    return await db
      .select()
      .from(schema.modelProviderConfigs)
      .orderBy(desc(schema.modelProviderConfigs.updatedAt));
  } catch (err) {
    throw wrapDbError('list model provider configs', err);
  }
}

export async function pgUpsertModelProviderConfig(input: {
  id: string;
  ownerId?: string | null;
  provider: string;
  displayName: string;
  baseUrl?: string | null;
  defaultModel: string;
  fallbackModel?: string | null;
  encryptedApiKey?: string | null;
  isEnabled?: boolean;
  timeoutMs?: number;
}) {
  if (!isPostgresConfigured()) return null;
  try {
    const rows = await db
      .insert(schema.modelProviderConfigs)
      .values({
        id: input.id,
        ownerId: input.ownerId ?? null,
        provider: input.provider,
        displayName: input.displayName,
        baseUrl: input.baseUrl ?? null,
        defaultModel: input.defaultModel,
        fallbackModel: input.fallbackModel ?? null,
        encryptedApiKey: input.encryptedApiKey ?? null,
        isEnabled: input.isEnabled ?? true,
        timeoutMs: input.timeoutMs ?? 15000,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.modelProviderConfigs.id,
        set: {
          displayName: input.displayName,
          baseUrl: input.baseUrl ?? null,
          defaultModel: input.defaultModel,
          fallbackModel: input.fallbackModel ?? null,
          ...(input.encryptedApiKey !== undefined ? { encryptedApiKey: input.encryptedApiKey } : {}),
          isEnabled: input.isEnabled ?? true,
          timeoutMs: input.timeoutMs ?? 15000,
          updatedAt: new Date(),
        },
      })
      .returning();
    return rows[0] ?? null;
  } catch (err) {
    throw wrapDbError('upsert model provider config', err);
  }
}

export async function pgDeleteModelProviderConfig(id: string): Promise<boolean> {
  if (!isPostgresConfigured()) return false;
  try {
    const deleted = await db
      .delete(schema.modelProviderConfigs)
      .where(eq(schema.modelProviderConfigs.id, id))
      .returning({ id: schema.modelProviderConfigs.id });
    return deleted.length > 0;
  } catch (err) {
    throw wrapDbError('delete model provider config', err);
  }
}

export async function pgRecordModelTestResult(input: {
  provider: string;
  status: string;
  latencyMs: number;
}): Promise<void> {
  if (!isPostgresConfigured()) return;
  try {
    await db
      .update(schema.modelProviderConfigs)
      .set({
        lastTestStatus: input.status,
        lastTestLatencyMs: input.latencyMs,
        lastTestedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.modelProviderConfigs.provider, input.provider));
  } catch {
    // Non-critical diagnostic update
  }
}

export async function pgRecordModelUsage(input: {
  ownerId?: string | null;
  provider: string;
  modelId: string;
  taskType: string;
  latencyMs: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  success: boolean;
  errorText?: string;
}): Promise<void> {
  if (!isPostgresConfigured()) return;
  try {
    const promptTokens = Math.max(0, Math.round(input.promptTokens ?? 0));
    const completionTokens = Math.max(0, Math.round(input.completionTokens ?? 0));
    const totalTokens = Math.max(0, Math.round(input.totalTokens ?? promptTokens + completionTokens));
    await db.insert(schema.modelUsageLogs).values({
      id: `mlog-${crypto.randomUUID().slice(0, 12)}`,
      ownerId: input.ownerId ?? null,
      provider: input.provider,
      modelId: input.modelId,
      taskType: input.taskType,
      latencyMs: Math.max(0, Math.round(input.latencyMs)),
      promptTokens,
      completionTokens,
      totalTokens,
      success: input.success,
      errorText: input.errorText?.slice(0, 1000) ?? null,
    });
  } catch {
    // Swallow background telemetry write failure so main response succeeds
  }
}

// --- Uploaded Files ---

export async function pgSaveUploadedFile(input: {
  id: string;
  ownerId: string;
  projectId?: string | null;
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  extractedText: string;
}) {
  if (!isPostgresConfigured()) return null;
  try {
    const rows = await db
      .insert(schema.uploadedFiles)
      .values({
        id: input.id,
        ownerId: input.ownerId,
        projectId: input.projectId ?? null,
        originalName: input.originalName.slice(0, 240),
        storedName: input.storedName,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        storagePath: input.storagePath,
        extractedText: input.extractedText.slice(0, 50_000),
      })
      .returning();
    return rows[0] ?? null;
  } catch (err) {
    throw wrapDbError('save uploaded file', err);
  }
}

export async function pgListUploadedFiles(ownerId: string, limit = 100) {
  if (!isPostgresConfigured()) return [];
  try {
    return await db
      .select()
      .from(schema.uploadedFiles)
      .where(eq(schema.uploadedFiles.ownerId, ownerId))
      .orderBy(desc(schema.uploadedFiles.createdAt))
      .limit(limit);
  } catch (err) {
    throw wrapDbError('list uploaded files', err);
  }
}

export async function pgGetUploadedFileById(ownerId: string, fileId: string) {
  if (!isPostgresConfigured()) return null;
  try {
    const rows = await db
      .select()
      .from(schema.uploadedFiles)
      .where(and(eq(schema.uploadedFiles.id, fileId), eq(schema.uploadedFiles.ownerId, ownerId)))
      .limit(1);
    return rows[0] ?? null;
  } catch (err) {
    throw wrapDbError('get uploaded file', err);
  }
}

export async function pgDeleteUploadedFile(ownerId: string, fileId: string) {
  if (!isPostgresConfigured()) return null;
  try {
    const deleted = await db
      .delete(schema.uploadedFiles)
      .where(and(eq(schema.uploadedFiles.id, fileId), eq(schema.uploadedFiles.ownerId, ownerId)))
      .returning();
    return deleted[0] ?? null;
  } catch (err) {
    throw wrapDbError('delete uploaded file', err);
  }
}

// --- Tool Audit Logs & Knowledge Documents ---

export async function pgSaveToolAuditLog(input: {
  ownerId: string;
  conversationId: string;
  agentInstanceId?: string;
  toolId: string;
  permissionLevel: string;
  actionSummary: string;
  status: string;
  inputJson?: string;
  outputSummary?: string;
  errorText?: string;
  durationMs: number;
}): Promise<void> {
  if (!isPostgresConfigured()) return;
  try {
    await db.insert(schema.toolAuditLogs).values({
      id: `tlog-${crypto.randomUUID().slice(0, 12)}`,
      ownerId: input.ownerId,
      conversationId: input.conversationId,
      agentInstanceId: input.agentInstanceId ?? null,
      toolId: input.toolId,
      permissionLevel: input.permissionLevel,
      actionSummary: input.actionSummary.slice(0, 1000),
      status: input.status,
      inputJson: (input.inputJson ?? '{}').slice(0, 4000),
      outputSummary: input.outputSummary?.slice(0, 2000) ?? null,
      errorText: input.errorText?.slice(0, 1000) ?? null,
      durationMs: Math.max(0, Math.round(input.durationMs)),
    });
  } catch {
    // Non-blocking audit mirror
  }
}

export async function pgSaveKnowledgeDocument(input: {
  id: string;
  ownerId: string;
  title: string;
  sourceType: string;
  category: string;
  content: string;
  chunksCount?: number;
  reviewStatus?: string;
}) {
  if (!isPostgresConfigured()) return null;
  try {
    const rows = await db
      .insert(schema.knowledgeDocuments)
      .values({
        id: input.id,
        ownerId: input.ownerId,
        title: input.title.slice(0, 200),
        sourceType: input.sourceType,
        category: input.category,
        content: input.content.slice(0, 50_000),
        chunksCount: input.chunksCount ?? 1,
        reviewStatus: input.reviewStatus ?? 'approved',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.knowledgeDocuments.id,
        set: {
          title: input.title.slice(0, 200),
          content: input.content.slice(0, 50_000),
          updatedAt: new Date(),
        },
      })
      .returning();
    return rows[0] ?? null;
  } catch (err) {
    throw wrapDbError('save knowledge document', err);
  }
}

// --- System Logs & Admin Metrics ---

export async function pgInsertSystemLog(input: {
  level: 'info' | 'warn' | 'error';
  source: string;
  message: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  if (!isPostgresConfigured()) return;
  try {
    await db.insert(schema.systemLogs).values({
      id: `log-${crypto.randomUUID().slice(0, 12)}`,
      level: input.level,
      source: input.source.slice(0, 80),
      message: input.message.slice(0, 1500),
      metadataJson: JSON.stringify(input.metadata ?? {}).slice(0, 4000),
    });
  } catch {
    // Never recurse logging errors
  }
}

export async function pgListRecentSystemLogs(level?: string, limit = 50) {
  if (!isPostgresConfigured()) return [];
  try {
    const q = level
      ? db
          .select()
          .from(schema.systemLogs)
          .where(eq(schema.systemLogs.level, level))
          .orderBy(desc(schema.systemLogs.createdAt))
          .limit(limit)
      : db
          .select()
          .from(schema.systemLogs)
          .orderBy(desc(schema.systemLogs.createdAt))
          .limit(limit);
    return await q;
  } catch {
    return [];
  }
}

export async function pgGetSystemAdminMetrics() {
  const dbHealth = await pingPostgres();
  const agentStats = await pgGetAgentHealthStats();
  const recentErrors = await pgListRecentSystemLogs('error', 20);

  let failedModelCalls = 0;
  let totalModelCalls = 0;
  let totalTokens = 0;
  if (isPostgresConfigured() && dbHealth.connected) {
    try {
      const mRes = await db.execute(sql`
        SELECT
          COUNT(*)::int AS total_calls,
          COUNT(*) FILTER (WHERE success = false)::int AS failed_calls,
          COALESCE(SUM(total_tokens), 0)::int AS total_tokens
        FROM model_usage_logs
      `);
      const mr = (mRes.rows?.[0] ?? {}) as Record<string, unknown>;
      totalModelCalls = Number(mr.total_calls ?? 0);
      failedModelCalls = Number(mr.failed_calls ?? 0);
      totalTokens = Number(mr.total_tokens ?? 0);
    } catch {
      // ignore
    }
  }

  return {
    database: dbHealth,
    agents: agentStats,
    modelUsage: {
      totalCalls: totalModelCalls,
      failedCalls: failedModelCalls,
      totalTokens,
    },
    recentErrors: recentErrors.map((e) => ({
      id: e.id,
      source: e.source,
      message: e.message,
      createdAt: e.createdAt.toISOString(),
    })),
    registeredUsers: dbHealth.tableCounts?.users ?? 0,
    activeSessions: dbHealth.tableCounts?.active_sessions ?? 0,
  };
}

export async function pgExportSanitizedBackup() {
  if (!isPostgresConfigured()) {
    return { exportedAt: new Date().toISOString(), source: 'unavailable', tables: {} };
  }
  try {
    const [
      userRows,
      projectRows,
      convRows,
      memoryRows,
      docRows,
      factRows,
      agentDefRows,
      settingsRows,
    ] = await Promise.all([
      db
        .select({
          id: schema.users.id,
          email: schema.users.email,
          name: schema.users.name,
          role: schema.users.role,
          authProvider: schema.users.authProvider,
          planTier: schema.users.planTier,
          createdAt: schema.users.createdAt,
        })
        .from(schema.users),
      db.select().from(schema.projects),
      db.select().from(schema.conversations),
      db.select().from(schema.memories),
      db.select().from(schema.knowledgeDocuments),
      db.select().from(schema.verifiedFacts),
      db.select().from(schema.agentDefinitions),
      db.select().from(schema.systemSettings),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      source: 'postgresql',
      note: 'Sanitized logical backup — excludes password hashes, session tokens, and encrypted API keys.',
      tables: {
        users: userRows,
        projects: projectRows,
        conversations: convRows,
        memories: memoryRows,
        knowledgeDocuments: docRows,
        verifiedFacts: factRows,
        agentDefinitions: agentDefRows,
        systemSettings: settingsRows,
      },
    };
  } catch (err) {
    throw wrapDbError('export backup', err);
  }
}

// --- Voice Settings & Voice Provider Configs ---

export interface VoiceSettingsRecord {
  userId: string;
  provider: 'gemini' | 'elevenlabs' | 'openai' | 'azure' | 'google-cloud' | 'browser';
  voiceId: string;
  language: 'auto' | 'en' | 'hi' | 'hi-Latn';
  autoDetectLanguage: boolean;
  speakingSpeed: number;
  pitch: number;
  voiceEnabled: boolean;
  micDeviceId: string;
  bargeInEnabled: boolean;
  vadSensitivity: number;
  fallbackToBrowser: boolean;
  updatedAt: string;
}

const DEFAULT_VOICE_PROVIDERS = new Set([
  'gemini',
  'elevenlabs',
  'openai',
  'azure',
  'google-cloud',
  'browser',
]);

const DEFAULT_VOICE_LANGUAGES = new Set(['auto', 'en', 'hi', 'hi-Latn']);

export function buildDefaultVoiceSettings(userId: string): VoiceSettingsRecord {
  return {
    userId,
    provider: 'gemini',
    voiceId: 'Zephyr',
    language: 'auto',
    autoDetectLanguage: true,
    speakingSpeed: 1.0,
    pitch: 1.0,
    voiceEnabled: true,
    micDeviceId: 'default',
    bargeInEnabled: true,
    vadSensitivity: 0.5,
    fallbackToBrowser: false,
    updatedAt: new Date().toISOString(),
  };
}

function mapPgVoiceSettings(row: typeof schema.voiceSettings.$inferSelect): VoiceSettingsRecord {
  const provider = DEFAULT_VOICE_PROVIDERS.has(row.provider)
    ? (row.provider as VoiceSettingsRecord['provider'])
    : 'gemini';
  const language = DEFAULT_VOICE_LANGUAGES.has(row.language)
    ? (row.language as VoiceSettingsRecord['language'])
    : 'auto';
  return {
    userId: row.userId,
    provider,
    voiceId: row.voiceId || 'Zephyr',
    language,
    autoDetectLanguage: row.autoDetectLanguage,
    speakingSpeed: Math.max(0.75, Math.min(1.4, Number(row.speakingSpeed ?? 1.0))),
    pitch: Math.max(0.8, Math.min(1.25, Number(row.pitch ?? 1.0))),
    voiceEnabled: row.voiceEnabled,
    micDeviceId: row.micDeviceId || 'default',
    bargeInEnabled: row.bargeInEnabled,
    vadSensitivity: Math.max(0.1, Math.min(0.95, Number(row.vadSensitivity ?? 0.5))),
    fallbackToBrowser: row.fallbackToBrowser,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function pgGetVoiceSettings(userId: string): Promise<VoiceSettingsRecord> {
  if (!isPostgresConfigured() || !userId) {
    return buildDefaultVoiceSettings(userId || 'default');
  }
  try {
    const rows = await db
      .select()
      .from(schema.voiceSettings)
      .where(eq(schema.voiceSettings.userId, userId))
      .limit(1);
    if (rows.length === 0) {
      return buildDefaultVoiceSettings(userId);
    }
    return mapPgVoiceSettings(rows[0]);
  } catch {
    return buildDefaultVoiceSettings(userId);
  }
}

export async function pgUpsertVoiceSettings(
  userId: string,
  patch: Partial<Omit<VoiceSettingsRecord, 'userId' | 'updatedAt'>>,
  ownerUser?: AuthUser,
): Promise<VoiceSettingsRecord> {
  const current = await pgGetVoiceSettings(userId);
  const next: Omit<VoiceSettingsRecord, 'userId' | 'updatedAt'> = {
    provider:
      patch.provider && DEFAULT_VOICE_PROVIDERS.has(patch.provider)
        ? patch.provider
        : current.provider,
    voiceId:
      typeof patch.voiceId === 'string' && patch.voiceId.trim()
        ? patch.voiceId.trim().slice(0, 120)
        : current.voiceId,
    language:
      patch.language && DEFAULT_VOICE_LANGUAGES.has(patch.language)
        ? patch.language
        : current.language,
    autoDetectLanguage:
      typeof patch.autoDetectLanguage === 'boolean'
        ? patch.autoDetectLanguage
        : current.autoDetectLanguage,
    speakingSpeed:
      typeof patch.speakingSpeed === 'number' && Number.isFinite(patch.speakingSpeed)
        ? Math.max(0.75, Math.min(1.4, Number(patch.speakingSpeed.toFixed(2))))
        : current.speakingSpeed,
    pitch:
      typeof patch.pitch === 'number' && Number.isFinite(patch.pitch)
        ? Math.max(0.8, Math.min(1.25, Number(patch.pitch.toFixed(2))))
        : current.pitch,
    voiceEnabled:
      typeof patch.voiceEnabled === 'boolean' ? patch.voiceEnabled : current.voiceEnabled,
    micDeviceId:
      typeof patch.micDeviceId === 'string' && patch.micDeviceId.trim()
        ? patch.micDeviceId.trim().slice(0, 200)
        : current.micDeviceId,
    bargeInEnabled:
      typeof patch.bargeInEnabled === 'boolean' ? patch.bargeInEnabled : current.bargeInEnabled,
    vadSensitivity:
      typeof patch.vadSensitivity === 'number' && Number.isFinite(patch.vadSensitivity)
        ? Math.max(0.1, Math.min(0.95, Number(patch.vadSensitivity.toFixed(2))))
        : current.vadSensitivity,
    fallbackToBrowser:
      typeof patch.fallbackToBrowser === 'boolean'
        ? patch.fallbackToBrowser
        : current.fallbackToBrowser,
  };

  if (!isPostgresConfigured()) {
    return {
      userId,
      ...next,
      updatedAt: new Date().toISOString(),
    };
  }

  try {
    if (ownerUser) {
      await pgUpsertUser(ownerUser);
    }
    const rows = await db
      .insert(schema.voiceSettings)
      .values({
        userId,
        provider: next.provider,
        voiceId: next.voiceId,
        language: next.language,
        autoDetectLanguage: next.autoDetectLanguage,
        speakingSpeed: next.speakingSpeed,
        pitch: next.pitch,
        voiceEnabled: next.voiceEnabled,
        micDeviceId: next.micDeviceId,
        bargeInEnabled: next.bargeInEnabled,
        vadSensitivity: next.vadSensitivity,
        fallbackToBrowser: next.fallbackToBrowser,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.voiceSettings.userId,
        set: {
          provider: next.provider,
          voiceId: next.voiceId,
          language: next.language,
          autoDetectLanguage: next.autoDetectLanguage,
          speakingSpeed: next.speakingSpeed,
          pitch: next.pitch,
          voiceEnabled: next.voiceEnabled,
          micDeviceId: next.micDeviceId,
          bargeInEnabled: next.bargeInEnabled,
          vadSensitivity: next.vadSensitivity,
          fallbackToBrowser: next.fallbackToBrowser,
          updatedAt: new Date(),
        },
      })
      .returning();
    return rows[0] ? mapPgVoiceSettings(rows[0]) : { userId, ...next, updatedAt: new Date().toISOString() };
  } catch (err) {
    throw wrapDbError('upsert voice settings', err);
  }
}

export async function pgListVoiceProviderConfigs() {
  if (!isPostgresConfigured()) return [];
  try {
    return await db
      .select()
      .from(schema.voiceProviderConfigs)
      .orderBy(desc(schema.voiceProviderConfigs.updatedAt));
  } catch (err) {
    throw wrapDbError('list voice provider configs', err);
  }
}

export async function pgUpsertVoiceProviderConfig(input: {
  id: string;
  provider: string;
  displayName: string;
  encryptedApiKey?: string | null;
  region?: string | null;
  defaultVoiceId: string;
  isEnabled?: boolean;
}) {
  if (!isPostgresConfigured()) return null;
  try {
    const rows = await db
      .insert(schema.voiceProviderConfigs)
      .values({
        id: input.id,
        provider: input.provider,
        displayName: input.displayName,
        encryptedApiKey: input.encryptedApiKey ?? null,
        region: input.region ?? null,
        defaultVoiceId: input.defaultVoiceId,
        isEnabled: input.isEnabled ?? true,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.voiceProviderConfigs.id,
        set: {
          displayName: input.displayName,
          ...(input.encryptedApiKey !== undefined ? { encryptedApiKey: input.encryptedApiKey } : {}),
          region: input.region ?? null,
          defaultVoiceId: input.defaultVoiceId,
          isEnabled: input.isEnabled ?? true,
          updatedAt: new Date(),
        },
      })
      .returning();
    return rows[0] ?? null;
  } catch (err) {
    throw wrapDbError('upsert voice provider config', err);
  }
}

export async function pgDeleteVoiceProviderConfig(id: string): Promise<boolean> {
  if (!isPostgresConfigured()) return false;
  try {
    const deleted = await db
      .delete(schema.voiceProviderConfigs)
      .where(eq(schema.voiceProviderConfigs.id, id))
      .returning({ id: schema.voiceProviderConfigs.id });
    return deleted.length > 0;
  } catch (err) {
    throw wrapDbError('delete voice provider config', err);
  }
}

export async function pgRecordVoiceProviderTest(input: {
  provider: string;
  status: string;
  latencyMs: number;
}): Promise<void> {
  if (!isPostgresConfigured()) return;
  try {
    await db
      .update(schema.voiceProviderConfigs)
      .set({
        lastTestStatus: input.status,
        lastTestLatencyMs: Math.max(0, Math.round(input.latencyMs)),
        lastTestedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.voiceProviderConfigs.provider, input.provider));
  } catch {
    // Non-critical diagnostic update
  }
}

export function mapPgUserToAuthUser(row: typeof schema.users.$inferSelect): AuthUser {
  const role: UserRole = row.role === 'admin' ? 'admin' : 'user';
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role,
    ...(row.adminTier === 'head' || row.adminTier === 'granted' ? { adminTier: row.adminTier } : {}),
    ...(role === 'admin' ? { isHeadAdmin: row.isHeadAdmin } : {}),
    ...(row.isGuest ? { isGuest: true } : {}),
    authProvider: row.authProvider === 'firebase' ? 'firebase' : 'local',
    createdAt: row.createdAt.toISOString(),
  };
}
