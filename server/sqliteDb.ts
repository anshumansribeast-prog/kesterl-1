import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AgentInstance,
  ApprovalRequest,
  CategorizedMemoryRecord,
  EvaluationMetricSummary,
  ImprovementProposal,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  LanguageCode,
  ModelTaskType,
  ModelUsageLog,
  OrchestratorTask,
  ProjectRecord,
  StructuredMemoryType,
  SubscriptionLedgerEntry,
  SubscriptionTierId,
  ToolExecutionLog,
  ToolPermissionLevel,
  UserKestrelPreferences,
  UserSubscription,
} from '../src/types/assistant.ts';
import {
  getSubscriptionPlanById,
  isValidSubscriptionTier,
} from '../src/utils/subscriptionPlans.ts';

let dbInstance: DatabaseSync | null = null;
let currentDbPath: string | null = null;

const MIGRATIONS: { version: number; name: string; sql: string }[] = [
  {
    version: 1,
    name: 'initial_kestrel_relational_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_preferences (
        user_id TEXT PRIMARY KEY,
        preferred_language TEXT NOT NULL DEFAULT 'auto',
        auto_detect_language INTEGER NOT NULL DEFAULT 1,
        voice_input_enabled INTEGER NOT NULL DEFAULT 1,
        voice_output_enabled INTEGER NOT NULL DEFAULT 0,
        preferred_model_provider TEXT NOT NULL DEFAULT 'auto',
        preferred_model_id TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
        require_approval_for_sensitive_tools INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_subscriptions (
        user_id TEXT PRIMARY KEY,
        plan_id TEXT NOT NULL DEFAULT 'free',
        plan_name TEXT NOT NULL DEFAULT 'Free',
        price_monthly_usd REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active',
        max_concurrent_agents INTEGER NOT NULL DEFAULT 2,
        started_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS subscription_ledger (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        plan_id TEXT NOT NULL,
        price_monthly_usd REAL NOT NULL,
        action TEXT NOT NULL,
        note TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_sub_ledger_user ON subscription_ledger(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        tech_specs TEXT NOT NULL,
        architecture_decisions TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS agent_instances (
        id TEXT PRIMARY KEY,
        definition_id TEXT NOT NULL,
        agent_name TEXT NOT NULL,
        role TEXT NOT NULL,
        specialisation TEXT NOT NULL,
        category TEXT NOT NULL,
        conversation_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        request_id TEXT NOT NULL,
        model_id TEXT NOT NULL,
        status TEXT NOT NULL,
        permissions_json TEXT NOT NULL,
        task_description TEXT NOT NULL,
        output_summary TEXT,
        artifacts_json TEXT,
        tools_used_json TEXT,
        error_text TEXT,
        retries INTEGER NOT NULL DEFAULT 0,
        duration_ms INTEGER,
        started_at TEXT NOT NULL,
        completed_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_agent_instances_owner ON agent_instances(owner_id, started_at DESC);
      CREATE INDEX IF NOT EXISTS idx_agent_instances_conv ON agent_instances(conversation_id, started_at DESC);

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        parent_task_id TEXT,
        project_id TEXT,
        conversation_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        assigned_agent_id TEXT NOT NULL,
        assigned_agent_name TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        priority TEXT NOT NULL DEFAULT 'normal',
        dependencies_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL,
        expected_deliverables TEXT NOT NULL,
        actual_deliverables TEXT,
        error_text TEXT,
        started_at TEXT NOT NULL,
        completed_at TEXT,
        FOREIGN KEY (parent_task_id) REFERENCES tasks(id) ON DELETE SET NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_owner ON tasks(owner_id, started_at DESC);
      CREATE INDEX IF NOT EXISTS idx_tasks_parent ON tasks(parent_task_id);

      CREATE TABLE IF NOT EXISTS categorized_memories (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        project_id TEXT,
        memory_type TEXT NOT NULL,
        content TEXT NOT NULL,
        tags_json TEXT NOT NULL DEFAULT '[]',
        relevance_score REAL NOT NULL DEFAULT 1.0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_memories_owner_type ON categorized_memories(owner_id, memory_type, updated_at DESC);

      CREATE TABLE IF NOT EXISTS knowledge_nodes (
        id TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        node_type TEXT NOT NULL,
        category TEXT NOT NULL,
        summary TEXT NOT NULL,
        owner_scope TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_kgraph_nodes_scope ON knowledge_nodes(owner_scope);

      CREATE TABLE IF NOT EXISTS knowledge_edges (
        id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL,
        target_id TEXT NOT NULL,
        relation TEXT NOT NULL,
        owner_scope TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_kgraph_edges_scope ON knowledge_edges(owner_scope);

      CREATE TABLE IF NOT EXISTS model_usage_logs (
        id TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        model_id TEXT NOT NULL,
        task_type TEXT NOT NULL,
        latency_ms INTEGER NOT NULL,
        success INTEGER NOT NULL,
        estimated_tokens INTEGER NOT NULL,
        error_text TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_model_logs_created ON model_usage_logs(created_at DESC);

      CREATE TABLE IF NOT EXISTS tool_audit_logs (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        conversation_id TEXT NOT NULL,
        agent_instance_id TEXT,
        tool_id TEXT NOT NULL,
        permission_level TEXT NOT NULL,
        action_summary TEXT NOT NULL,
        status TEXT NOT NULL,
        duration_ms INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_tool_audit_owner ON tool_audit_logs(owner_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS approval_requests (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        conversation_id TEXT NOT NULL,
        agent_instance_id TEXT,
        tool_id TEXT NOT NULL,
        permission_level TEXT NOT NULL,
        title TEXT NOT NULL,
        action_summary TEXT NOT NULL,
        target_resource TEXT NOT NULL,
        payload_preview TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        reviewed_by TEXT,
        created_at TEXT NOT NULL,
        resolved_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_approvals_owner_status ON approval_requests(owner_id, status, created_at DESC);

      CREATE TABLE IF NOT EXISTS evaluation_runs (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        request_summary TEXT NOT NULL,
        agent_id TEXT,
        success INTEGER NOT NULL,
        failure_category TEXT,
        feedback_score INTEGER,
        feedback_note TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_eval_runs_created ON evaluation_runs(created_at DESC);

      CREATE TABLE IF NOT EXISTS improvement_proposals (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        failure_pattern TEXT NOT NULL,
        recommendation TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending_review',
        created_at TEXT NOT NULL
      );
    `,
  },
];

export function resolveDefaultSqlitePath(): string {
  return path.resolve(process.cwd(), 'data', 'kestrel-brain.sqlite');
}

export function initSqliteDb(customPath?: string): DatabaseSync {
  if (!customPath && dbInstance) {
    return dbInstance;
  }
  const targetPath = customPath || resolveDefaultSqlitePath();
  if (dbInstance && currentDbPath === targetPath) {
    return dbInstance;
  }
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // Ignore close error on reopen
    }
    dbInstance = null;
  }

  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedStmt = db.prepare('SELECT version FROM schema_migrations');
  const appliedRows = appliedStmt.all() as { version: number }[];
  const appliedVersions = new Set(appliedRows.map((r) => r.version));

  const now = new Date().toISOString();
  for (const mig of MIGRATIONS) {
    if (!appliedVersions.has(mig.version)) {
      db.exec('BEGIN TRANSACTION;');
      try {
        db.exec(mig.sql);
        db.prepare(
          'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        ).run(mig.version, mig.name, now);
        db.exec('COMMIT;');
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }
    }
  }

  dbInstance = db;
  currentDbPath = targetPath;
  return db;
}

export function resetSqliteDbForTests(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // Ignore
    }
  }
  dbInstance = null;
  currentDbPath = null;
}

function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  return initSqliteDb();
}

export function getDatabaseDiagnostics(): {
  engine: string;
  dbPath: string;
  migrationVersion: number;
  tables: Record<string, number>;
} {
  const db = getDb();
  const migRow = db
    .prepare('SELECT MAX(version) as v FROM schema_migrations')
    .get() as { v: number | null };

  const tableNames = [
    'user_subscriptions',
    'projects',
    'agent_instances',
    'tasks',
    'categorized_memories',
    'knowledge_nodes',
    'knowledge_edges',
    'model_usage_logs',
    'tool_audit_logs',
    'approval_requests',
    'evaluation_runs',
  ];
  const tables: Record<string, number> = {};
  for (const name of tableNames) {
    const row = db.prepare(`SELECT COUNT(*) as c FROM ${name}`).get() as {
      c: number;
    };
    tables[name] = Number(row?.c ?? 0);
  }

  return {
    engine: 'SQLite (node:sqlite Relational + Migrations)',
    dbPath: currentDbPath || resolveDefaultSqlitePath(),
    migrationVersion: Number(migRow?.v ?? 1),
    tables,
  };
}

// --- Subscriptions ($0 Free / $1 Pro / $4 Max) ---

export function getUserSubscription(userId: string): UserSubscription {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM user_subscriptions WHERE user_id = ?')
    .get(userId) as Record<string, unknown> | undefined;

  if (!row) {
    const now = new Date().toISOString();
    const freePlan = getSubscriptionPlanById('free');
    db.prepare(
      `INSERT INTO user_subscriptions (user_id, plan_id, plan_name, price_monthly_usd, status, max_concurrent_agents, started_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?, ?)`,
    ).run(
      userId,
      freePlan.id,
      freePlan.name,
      freePlan.priceMonthlyUsd,
      freePlan.maxConcurrentAgents,
      now,
      now,
    );
    return {
      userId,
      planId: freePlan.id,
      planName: freePlan.name,
      priceMonthlyUsd: freePlan.priceMonthlyUsd,
      status: 'active',
      maxConcurrentAgents: freePlan.maxConcurrentAgents,
      startedAt: now,
      updatedAt: now,
    };
  }

  const planId = isValidSubscriptionTier(row.plan_id) ? row.plan_id : 'free';
  return {
    userId: String(row.user_id),
    planId,
    planName: String(row.plan_name),
    priceMonthlyUsd: Number(row.price_monthly_usd),
    status: row.status === 'cancelled' ? 'cancelled' : 'active',
    maxConcurrentAgents: Number(row.max_concurrent_agents),
    startedAt: String(row.started_at),
    updatedAt: String(row.updated_at),
  };
}

export function setUserSubscriptionPlan(
  userId: string,
  tierId: SubscriptionTierId,
  note?: string,
): { subscription: UserSubscription; ledgerEntry: SubscriptionLedgerEntry } {
  const db = getDb();
  const current = getUserSubscription(userId);
  const targetPlan = getSubscriptionPlanById(tierId);
  const now = new Date().toISOString();
  const action: SubscriptionLedgerEntry['action'] =
    targetPlan.priceMonthlyUsd > current.priceMonthlyUsd
      ? 'upgrade'
      : targetPlan.priceMonthlyUsd < current.priceMonthlyUsd
        ? 'downgrade'
        : 'activate';

  const ledgerId = `sub-${crypto.randomUUID().slice(0, 10)}`;
  const cleanNote =
    note?.trim() ||
    `Activated ${targetPlan.name} plan ($${targetPlan.priceMonthlyUsd}/month)`;

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(
      `UPDATE user_subscriptions
       SET plan_id = ?, plan_name = ?, price_monthly_usd = ?, status = 'active', max_concurrent_agents = ?, updated_at = ?
       WHERE user_id = ?`,
    ).run(
      targetPlan.id,
      targetPlan.name,
      targetPlan.priceMonthlyUsd,
      targetPlan.maxConcurrentAgents,
      now,
      userId,
    );

    db.prepare(
      `INSERT INTO subscription_ledger (id, user_id, plan_id, price_monthly_usd, action, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      ledgerId,
      userId,
      targetPlan.id,
      targetPlan.priceMonthlyUsd,
      action,
      cleanNote,
      now,
    );
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return {
    subscription: getUserSubscription(userId),
    ledgerEntry: {
      id: ledgerId,
      userId,
      planId: targetPlan.id,
      priceMonthlyUsd: targetPlan.priceMonthlyUsd,
      action,
      note: cleanNote,
      createdAt: now,
    },
  };
}

export function listSubscriptionLedger(userId: string): SubscriptionLedgerEntry[] {
  const db = getDb();
  const rows = db
    .prepare(
      'SELECT * FROM subscription_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 25',
    )
    .all(userId) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    planId: isValidSubscriptionTier(r.plan_id) ? r.plan_id : 'free',
    priceMonthlyUsd: Number(r.price_monthly_usd),
    action:
      r.action === 'upgrade' || r.action === 'downgrade'
        ? r.action
        : 'activate',
    note: String(r.note),
    createdAt: String(r.created_at),
  }));
}

// --- User Kestrel Preferences ---

export function getUserPreferences(userId: string): UserKestrelPreferences {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM user_preferences WHERE user_id = ?')
    .get(userId) as Record<string, unknown> | undefined;

  if (!row) {
    const now = new Date().toISOString();
    const defaults: UserKestrelPreferences = {
      userId,
      preferredLanguage: 'auto',
      autoDetectLanguage: true,
      voiceInputEnabled: true,
      voiceOutputEnabled: false,
      preferredModelProvider: 'auto',
      preferredModelId: 'gemini-4-hydrogen',
      requireApprovalForSensitiveTools: true,
      updatedAt: now,
    };
    db.prepare(
      `INSERT INTO user_preferences (user_id, preferred_language, auto_detect_language, voice_input_enabled, voice_output_enabled, preferred_model_provider, preferred_model_id, require_approval_for_sensitive_tools, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      defaults.userId,
      defaults.preferredLanguage,
      1,
      1,
      0,
      defaults.preferredModelProvider,
      defaults.preferredModelId,
      1,
      now,
    );
    return defaults;
  }

  return {
    userId: String(row.user_id),
    preferredLanguage: String(row.preferred_language) as LanguageCode,
    autoDetectLanguage: Boolean(row.auto_detect_language),
    voiceInputEnabled: Boolean(row.voice_input_enabled),
    voiceOutputEnabled: Boolean(row.voice_output_enabled),
    preferredModelProvider: String(row.preferred_model_provider),
    preferredModelId: String(row.preferred_model_id),
    requireApprovalForSensitiveTools: Boolean(
      row.require_approval_for_sensitive_tools,
    ),
    updatedAt: String(row.updated_at),
  };
}

export function updateUserPreferences(
  userId: string,
  patch: Partial<Omit<UserKestrelPreferences, 'userId' | 'updatedAt'>>,
): UserKestrelPreferences {
  const current = getUserPreferences(userId);
  const now = new Date().toISOString();
  const merged: UserKestrelPreferences = {
    ...current,
    ...patch,
    userId,
    updatedAt: now,
  };
  getDb()
    .prepare(
      `UPDATE user_preferences
       SET preferred_language = ?, auto_detect_language = ?, voice_input_enabled = ?, voice_output_enabled = ?, preferred_model_provider = ?, preferred_model_id = ?, require_approval_for_sensitive_tools = ?, updated_at = ?
       WHERE user_id = ?`,
    )
    .run(
      merged.preferredLanguage,
      merged.autoDetectLanguage ? 1 : 0,
      merged.voiceInputEnabled ? 1 : 0,
      merged.voiceOutputEnabled ? 1 : 0,
      merged.preferredModelProvider,
      merged.preferredModelId,
      merged.requireApprovalForSensitiveTools ? 1 : 0,
      now,
      userId,
    );
  return merged;
}

// --- Projects ---

export function upsertSqlProject(input: {
  id?: string;
  ownerId: string;
  name: string;
  description: string;
  techSpecs?: string;
  architectureDecisions?: string;
}): ProjectRecord {
  const db = getDb();
  const now = new Date().toISOString();
  const id = input.id || `proj-${crypto.randomUUID().slice(0, 8)}`;
  const existing = db
    .prepare('SELECT created_at FROM projects WHERE id = ?')
    .get(id) as { created_at: string } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE projects
       SET name = ?, description = ?, tech_specs = ?, architecture_decisions = ?, updated_at = ?
       WHERE id = ? AND owner_id = ?`,
    ).run(
      input.name,
      input.description,
      input.techSpecs || '',
      input.architectureDecisions || '',
      now,
      id,
      input.ownerId,
    );
    return {
      id,
      ownerId: input.ownerId,
      name: input.name,
      description: input.description,
      techSpecs: input.techSpecs || '',
      architectureDecisions: input.architectureDecisions || '',
      createdAt: existing.created_at,
      updatedAt: now,
    };
  }

  db.prepare(
    `INSERT INTO projects (id, owner_id, name, description, tech_specs, architecture_decisions, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.ownerId,
    input.name,
    input.description,
    input.techSpecs || '',
    input.architectureDecisions || '',
    now,
    now,
  );
  return {
    id,
    ownerId: input.ownerId,
    name: input.name,
    description: input.description,
    techSpecs: input.techSpecs || '',
    architectureDecisions: input.architectureDecisions || '',
    createdAt: now,
    updatedAt: now,
  };
}

export function listSqlProjects(ownerId: string): ProjectRecord[] {
  const rows = getDb()
    .prepare(
      'SELECT * FROM projects WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 100',
    )
    .all(ownerId) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    ownerId: String(r.owner_id),
    name: String(r.name),
    description: String(r.description),
    techSpecs: String(r.tech_specs),
    architectureDecisions: String(r.architecture_decisions),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

// --- Agent Instances & Lifecycle ---

export function saveAgentInstance(instance: AgentInstance): void {
  const db = getDb();
  const exists = db
    .prepare('SELECT id FROM agent_instances WHERE id = ?')
    .get(instance.id);
  if (exists) {
    db.prepare(
      `UPDATE agent_instances
       SET status = ?, model_id = ?, output_summary = ?, artifacts_json = ?, tools_used_json = ?, error_text = ?, retries = ?, duration_ms = ?, completed_at = ?
       WHERE id = ?`,
    ).run(
      instance.status,
      instance.modelId,
      instance.outputSummary || null,
      JSON.stringify(instance.artifacts || []),
      JSON.stringify(instance.toolsUsed || []),
      instance.errorText || null,
      instance.retries,
      instance.durationMs ?? null,
      instance.completedAt || null,
      instance.id,
    );
    return;
  }

  db.prepare(
    `INSERT INTO agent_instances (id, definition_id, agent_name, role, specialisation, category, conversation_id, owner_id, request_id, model_id, status, permissions_json, task_description, output_summary, artifacts_json, tools_used_json, error_text, retries, duration_ms, started_at, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    instance.id,
    instance.definitionId,
    instance.agentName,
    instance.role,
    instance.specialisation,
    instance.category,
    instance.conversationId,
    instance.ownerId,
    instance.requestId,
    instance.modelId,
    instance.status,
    JSON.stringify(instance.permissions),
    instance.taskDescription,
    instance.outputSummary || null,
    JSON.stringify(instance.artifacts || []),
    JSON.stringify(instance.toolsUsed || []),
    instance.errorText || null,
    instance.retries,
    instance.durationMs ?? null,
    instance.startedAt,
    instance.completedAt || null,
  );
}

export function listAgentInstances(
  ownerId: string,
  limit = 80,
): AgentInstance[] {
  const rows = getDb()
    .prepare(
      'SELECT * FROM agent_instances WHERE owner_id = ? ORDER BY started_at DESC LIMIT ?',
    )
    .all(ownerId, limit) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    definitionId: String(r.definition_id),
    agentName: String(r.agent_name),
    role: String(r.role),
    specialisation: String(r.specialisation),
    category: r.category as AgentInstance['category'],
    conversationId: String(r.conversation_id),
    ownerId: String(r.owner_id),
    requestId: String(r.request_id),
    modelId: String(r.model_id),
    status: r.status as AgentInstance['status'],
    permissions: JSON.parse(String(r.permissions_json || '["READ"]')),
    taskDescription: String(r.task_description),
    outputSummary: r.output_summary ? String(r.output_summary) : undefined,
    artifacts: JSON.parse(String(r.artifacts_json || '[]')),
    toolsUsed: JSON.parse(String(r.tools_used_json || '[]')),
    errorText: r.error_text ? String(r.error_text) : undefined,
    retries: Number(r.retries || 0),
    durationMs: r.duration_ms != null ? Number(r.duration_ms) : undefined,
    startedAt: String(r.started_at),
    completedAt: r.completed_at ? String(r.completed_at) : undefined,
  }));
}

// --- Orchestrator Tasks ---

export function saveOrchestratorTask(task: OrchestratorTask): void {
  const db = getDb();
  const exists = db.prepare('SELECT id FROM tasks WHERE id = ?').get(task.id);
  if (exists) {
    db.prepare(
      `UPDATE tasks
       SET status = ?, actual_deliverables = ?, error_text = ?, completed_at = ?
       WHERE id = ?`,
    ).run(
      task.status,
      task.actualDeliverables || null,
      task.errorText || null,
      task.completedAt || null,
      task.id,
    );
    return;
  }

  db.prepare(
    `INSERT INTO tasks (id, parent_task_id, project_id, conversation_id, owner_id, assigned_agent_id, assigned_agent_name, title, description, priority, dependencies_json, status, expected_deliverables, actual_deliverables, error_text, started_at, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    task.id,
    task.parentTaskId || null,
    task.projectId || null,
    task.conversationId,
    task.ownerId,
    task.assignedAgentId,
    task.assignedAgentName,
    task.title,
    task.description,
    task.priority,
    JSON.stringify(task.dependencies),
    task.status,
    task.expectedDeliverables,
    task.actualDeliverables || null,
    task.errorText || null,
    task.startedAt,
    task.completedAt || null,
  );
}

export function listOrchestratorTasks(
  ownerId: string,
  limit = 100,
): OrchestratorTask[] {
  const rows = getDb()
    .prepare(
      'SELECT * FROM tasks WHERE owner_id = ? ORDER BY started_at DESC LIMIT ?',
    )
    .all(ownerId, limit) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    parentTaskId: r.parent_task_id ? String(r.parent_task_id) : null,
    projectId: r.project_id ? String(r.project_id) : null,
    conversationId: String(r.conversation_id),
    ownerId: String(r.owner_id),
    assignedAgentId: String(r.assigned_agent_id),
    assignedAgentName: String(r.assigned_agent_name),
    title: String(r.title),
    description: String(r.description),
    priority: r.priority as OrchestratorTask['priority'],
    dependencies: JSON.parse(String(r.dependencies_json || '[]')),
    status: r.status as OrchestratorTask['status'],
    expectedDeliverables: String(r.expected_deliverables),
    actualDeliverables: r.actual_deliverables
      ? String(r.actual_deliverables)
      : undefined,
    errorText: r.error_text ? String(r.error_text) : undefined,
    startedAt: String(r.started_at),
    completedAt: r.completed_at ? String(r.completed_at) : undefined,
  }));
}

// --- Categorized Memory Records ---

export function saveCategorizedMemory(input: {
  ownerId: string;
  projectId?: string | null;
  memoryType: StructuredMemoryType;
  content: string;
  tags?: string[];
  relevanceScore?: number;
}): CategorizedMemoryRecord {
  const db = getDb();
  const clean = input.content.trim().slice(0, 2000);
  const now = new Date().toISOString();

  // Deduplicate exact matches per owner + type
  const existing = db
    .prepare(
      'SELECT * FROM categorized_memories WHERE owner_id = ? AND memory_type = ? AND lower(content) = lower(?)',
    )
    .get(input.ownerId, input.memoryType, clean) as
    | Record<string, unknown>
    | undefined;

  if (existing) {
    db.prepare(
      'UPDATE categorized_memories SET updated_at = ?, tags_json = ? WHERE id = ?',
    ).run(now, JSON.stringify(input.tags || []), String(existing.id));
    return {
      id: String(existing.id),
      ownerId: input.ownerId,
      projectId: input.projectId || null,
      memoryType: input.memoryType,
      content: clean,
      tags: input.tags || [],
      relevanceScore: Number(existing.relevance_score || 1),
      createdAt: String(existing.created_at),
      updatedAt: now,
    };
  }

  const id = `cmem-${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO categorized_memories (id, owner_id, project_id, memory_type, content, tags_json, relevance_score, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.ownerId,
    input.projectId || null,
    input.memoryType,
    clean,
    JSON.stringify(input.tags || []),
    input.relevanceScore ?? 1.0,
    now,
    now,
  );
  return {
    id,
    ownerId: input.ownerId,
    projectId: input.projectId || null,
    memoryType: input.memoryType,
    content: clean,
    tags: input.tags || [],
    relevanceScore: input.relevanceScore ?? 1.0,
    createdAt: now,
    updatedAt: now,
  };
}

export function listCategorizedMemories(
  ownerId: string,
  memoryType?: StructuredMemoryType,
  limit = 120,
): CategorizedMemoryRecord[] {
  const db = getDb();
  const rows = memoryType
    ? (db
        .prepare(
          'SELECT * FROM categorized_memories WHERE owner_id = ? AND memory_type = ? ORDER BY updated_at DESC LIMIT ?',
        )
        .all(ownerId, memoryType, limit) as Record<string, unknown>[])
    : (db
        .prepare(
          'SELECT * FROM categorized_memories WHERE owner_id = ? ORDER BY updated_at DESC LIMIT ?',
        )
        .all(ownerId, limit) as Record<string, unknown>[]);

  return rows.map((r) => ({
    id: String(r.id),
    ownerId: String(r.owner_id),
    projectId: r.project_id ? String(r.project_id) : null,
    memoryType: r.memory_type as StructuredMemoryType,
    content: String(r.content),
    tags: JSON.parse(String(r.tags_json || '[]')),
    relevanceScore: Number(r.relevance_score || 1),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

// --- Knowledge Graph Tables ---

export function upsertGraphNode(
  node: KnowledgeGraphNode & { ownerScope: string },
): void {
  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM knowledge_nodes WHERE id = ?')
    .get(node.id);
  if (existing) {
    db.prepare(
      'UPDATE knowledge_nodes SET label = ?, summary = ?, category = ? WHERE id = ?',
    ).run(node.label, node.summary, node.category, node.id);
    return;
  }
  db.prepare(
    `INSERT INTO knowledge_nodes (id, label, node_type, category, summary, owner_scope, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    node.id,
    node.label,
    node.nodeType,
    node.category,
    node.summary,
    node.ownerScope,
    node.createdAt,
  );
}

export function upsertGraphEdge(
  edge: KnowledgeGraphEdge & { ownerScope: string },
): void {
  const db = getDb();
  const existing = db
    .prepare(
      'SELECT id FROM knowledge_edges WHERE id = ? OR (source_id = ? AND target_id = ? AND relation = ? AND owner_scope = ?)',
    )
    .get(edge.id, edge.source, edge.target, edge.relation, edge.ownerScope);
  if (existing) return;
  db.prepare(
    `INSERT OR IGNORE INTO knowledge_edges (id, source_id, target_id, relation, owner_scope, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    edge.id,
    edge.source,
    edge.target,
    edge.relation,
    edge.ownerScope,
    new Date().toISOString(),
  );
}

export function listStoredGraphForOwner(ownerScope: string): {
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
} {
  const db = getDb();
  const nodeRows = db
    .prepare(
      `SELECT * FROM knowledge_nodes WHERE owner_scope = ? OR owner_scope = 'global' ORDER BY created_at DESC LIMIT 120`,
    )
    .all(ownerScope) as Record<string, unknown>[];

  const edgeRows = db
    .prepare(
      `SELECT * FROM knowledge_edges WHERE owner_scope = ? OR owner_scope = 'global' ORDER BY created_at DESC LIMIT 240`,
    )
    .all(ownerScope) as Record<string, unknown>[];

  return {
    nodes: nodeRows.map((r) => ({
      id: String(r.id),
      label: String(r.label),
      nodeType: r.node_type as KnowledgeGraphNode['nodeType'],
      category: String(r.category),
      summary: String(r.summary),
      createdAt: String(r.created_at),
    })),
    edges: edgeRows.map((r) => ({
      id: String(r.id),
      source: String(r.source_id),
      target: String(r.target_id),
      relation: String(r.relation),
    })),
  };
}

// --- Model Usage Logs ---

export function recordModelUsage(input: {
  provider: string;
  modelId: string;
  taskType: ModelTaskType;
  latencyMs: number;
  success: boolean;
  estimatedTokens: number;
  errorText?: string;
}): ModelUsageLog {
  const id = `mlog-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO model_usage_logs (id, provider, model_id, task_type, latency_ms, success, estimated_tokens, error_text, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      input.provider,
      input.modelId,
      input.taskType,
      Math.max(0, Math.round(input.latencyMs)),
      input.success ? 1 : 0,
      Math.max(0, Math.round(input.estimatedTokens)),
      input.errorText || null,
      now,
    );
  return {
    id,
    provider: input.provider,
    modelId: input.modelId,
    taskType: input.taskType,
    latencyMs: Math.round(input.latencyMs),
    success: input.success,
    estimatedTokens: Math.round(input.estimatedTokens),
    errorText: input.errorText,
    createdAt: now,
  };
}

export function listModelUsageLogs(limit = 60): ModelUsageLog[] {
  const rows = getDb()
    .prepare(
      'SELECT * FROM model_usage_logs ORDER BY created_at DESC LIMIT ?',
    )
    .all(limit) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    provider: String(r.provider),
    modelId: String(r.model_id),
    taskType: r.task_type as ModelTaskType,
    latencyMs: Number(r.latency_ms),
    success: Boolean(r.success),
    estimatedTokens: Number(r.estimated_tokens),
    errorText: r.error_text ? String(r.error_text) : undefined,
    createdAt: String(r.created_at),
  }));
}

// --- Tool Audit & Approval Governance ---

export function saveToolAuditLog(entry: Omit<ToolExecutionLog, 'id' | 'createdAt'>): ToolExecutionLog {
  const id = `tlog-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO tool_audit_logs (id, owner_id, conversation_id, agent_instance_id, tool_id, permission_level, action_summary, status, duration_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      entry.ownerId,
      entry.conversationId,
      entry.agentInstanceId || null,
      entry.toolId,
      entry.permissionLevel,
      entry.actionSummary,
      entry.status,
      entry.durationMs,
      now,
    );
  return { ...entry, id, createdAt: now };
}

export function listToolAuditLogs(ownerId: string, limit = 80): ToolExecutionLog[] {
  const rows = getDb()
    .prepare(
      'SELECT * FROM tool_audit_logs WHERE owner_id = ? ORDER BY created_at DESC LIMIT ?',
    )
    .all(ownerId, limit) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    ownerId: String(r.owner_id),
    conversationId: String(r.conversation_id),
    agentInstanceId: r.agent_instance_id
      ? String(r.agent_instance_id)
      : undefined,
    toolId: String(r.tool_id),
    permissionLevel: r.permission_level as ToolPermissionLevel,
    actionSummary: String(r.action_summary),
    status: r.status as ToolExecutionLog['status'],
    durationMs: Number(r.duration_ms),
    createdAt: String(r.created_at),
  }));
}

export function createApprovalRequest(input: {
  ownerId: string;
  conversationId: string;
  agentInstanceId?: string;
  toolId: string;
  permissionLevel: ToolPermissionLevel;
  title: string;
  actionSummary: string;
  targetResource: string;
  payloadPreview: string;
}): ApprovalRequest {
  const id = `appr-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO approval_requests (id, owner_id, conversation_id, agent_instance_id, tool_id, permission_level, title, action_summary, target_resource, payload_preview, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
    )
    .run(
      id,
      input.ownerId,
      input.conversationId,
      input.agentInstanceId || null,
      input.toolId,
      input.permissionLevel,
      input.title,
      input.actionSummary,
      input.targetResource,
      input.payloadPreview,
      now,
    );
  return {
    id,
    ...input,
    status: 'pending',
    createdAt: now,
  };
}

export function listApprovalRequests(ownerId: string): ApprovalRequest[] {
  const rows = getDb()
    .prepare(
      'SELECT * FROM approval_requests WHERE owner_id = ? ORDER BY created_at DESC LIMIT 60',
    )
    .all(ownerId) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    ownerId: String(r.owner_id),
    conversationId: String(r.conversation_id),
    agentInstanceId: r.agent_instance_id
      ? String(r.agent_instance_id)
      : undefined,
    toolId: String(r.tool_id),
    permissionLevel: r.permission_level as ToolPermissionLevel,
    title: String(r.title),
    actionSummary: String(r.action_summary),
    targetResource: String(r.target_resource),
    payloadPreview: String(r.payload_preview),
    status: r.status as ApprovalRequest['status'],
    reviewedBy: r.reviewed_by ? String(r.reviewed_by) : undefined,
    createdAt: String(r.created_at),
    resolvedAt: r.resolved_at ? String(r.resolved_at) : undefined,
  }));
}

export function resolveApprovalRequest(input: {
  id: string;
  ownerId: string;
  decision: 'approved' | 'denied';
  reviewedBy: string;
}): ApprovalRequest | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM approval_requests WHERE id = ? AND owner_id = ?')
    .get(input.id, input.ownerId) as Record<string, unknown> | undefined;
  if (!row) return null;

  const now = new Date().toISOString();
  db.prepare(
    'UPDATE approval_requests SET status = ?, reviewed_by = ?, resolved_at = ? WHERE id = ?',
  ).run(input.decision, input.reviewedBy, now, input.id);

  saveToolAuditLog({
    ownerId: input.ownerId,
    conversationId: String(row.conversation_id),
    agentInstanceId: row.agent_instance_id
      ? String(row.agent_instance_id)
      : undefined,
    toolId: String(row.tool_id),
    permissionLevel: row.permission_level as ToolPermissionLevel,
    actionSummary:
      input.decision === 'approved'
        ? `Human approved sensitive operation: ${String(row.title)}`
        : `Human denied sensitive operation: ${String(row.title)}`,
    status: input.decision === 'approved' ? 'executed' : 'blocked_permission',
    durationMs: 0,
  });

  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    conversationId: String(row.conversation_id),
    agentInstanceId: row.agent_instance_id
      ? String(row.agent_instance_id)
      : undefined,
    toolId: String(row.tool_id),
    permissionLevel: row.permission_level as ToolPermissionLevel,
    title: String(row.title),
    actionSummary: String(row.action_summary),
    targetResource: String(row.target_resource),
    payloadPreview: String(row.payload_preview),
    status: input.decision,
    reviewedBy: input.reviewedBy,
    createdAt: String(row.created_at),
    resolvedAt: now,
  };
}

// --- Self-Evaluation & Improvement Proposals ---

export function recordEvaluationRun(input: {
  ownerId: string;
  requestSummary: string;
  agentId?: string;
  success: boolean;
  failureCategory?: string;
  feedbackScore?: number;
  feedbackNote?: string;
}): void {
  const id = `eval-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO evaluation_runs (id, owner_id, request_summary, agent_id, success, failure_category, feedback_score, feedback_note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      input.ownerId,
      input.requestSummary.slice(0, 240),
      input.agentId || null,
      input.success ? 1 : 0,
      input.failureCategory || null,
      input.feedbackScore ?? null,
      input.feedbackNote || null,
      now,
    );
}

export function getEvaluationSummary(): EvaluationMetricSummary {
  const db = getDb();
  const tot = db
    .prepare(
      `SELECT
        COUNT(*) as total,
        SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as ok,
        SUM(CASE WHEN feedback_score > 0 THEN 1 ELSE 0 END) as pos,
        SUM(CASE WHEN feedback_score < 0 THEN 1 ELSE 0 END) as neg
       FROM evaluation_runs`,
    )
    .get() as Record<string, unknown>;

  const totalRuns = Number(tot?.total ?? 0);
  const successfulRuns = Number(tot?.ok ?? 0);

  const catRows = db
    .prepare(
      `SELECT failure_category as cat, COUNT(*) as cnt
       FROM evaluation_runs
       WHERE failure_category IS NOT NULL
       GROUP BY failure_category
       ORDER BY cnt DESC LIMIT 10`,
    )
    .all() as { cat: string; cnt: number }[];

  return {
    totalRuns,
    successfulRuns,
    successRate: totalRuns > 0 ? Math.round((successfulRuns / totalRuns) * 100) : 100,
    positiveFeedbackCount: Number(tot?.pos ?? 0),
    negativeFeedbackCount: Number(tot?.neg ?? 0),
    failureCategories: catRows.map((r) => ({
      category: r.cat,
      count: Number(r.cnt),
    })),
  };
}

export function addImprovementProposal(input: {
  category: string;
  failurePattern: string;
  recommendation: string;
}): ImprovementProposal {
  const id = `prop-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO improvement_proposals (id, category, failure_pattern, recommendation, status, created_at)
       VALUES (?, ?, ?, ?, 'pending_review', ?)`,
    )
    .run(id, input.category, input.failurePattern, input.recommendation, now);
  return {
    id,
    ...input,
    status: 'pending_review',
    createdAt: now,
  };
}

export function listImprovementProposals(): ImprovementProposal[] {
  const rows = getDb()
    .prepare('SELECT * FROM improvement_proposals ORDER BY created_at DESC LIMIT 40')
    .all() as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    category: String(r.category),
    failurePattern: String(r.failure_pattern),
    recommendation: String(r.recommendation),
    status: r.status as ImprovementProposal['status'],
    createdAt: String(r.created_at),
  }));
}

export function updateImprovementProposalStatus(
  id: string,
  status: ImprovementProposal['status'],
): boolean {
  const info = getDb()
    .prepare('UPDATE improvement_proposals SET status = ? WHERE id = ?')
    .run(status, id);
  return Number(info.changes) > 0;
}
