import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PRIMARY_MODEL } from '../src/utils/modelRouter.ts';
import type {
  AgentInstance,
  ApprovalRequest,
  BillingCycle,
  CategorizedMemoryRecord,
  EvaluationBenchmarkCaseResult,
  EvaluationBenchmarkRun,
  EvaluationMetricSummary,
  ImprovementProposal,
  IndianVoicePersonaId,
  IndianVoiceProfileId,
  KnowledgeAccessScope,
  KnowledgeDocumentChunkRecord,
  KnowledgeDocumentRecord,
  KnowledgeDocumentSourceType,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  KnowledgeIngestionStatus,
  KnowledgeLicenseStatus,
  KnowledgeReviewStatus,
  LanguageCode,
  ModelTaskType,
  ModelUsageLog,
  OrchestratorTask,
  PaymentMethodRecord,
  PaymentMethodType,
  ProjectRecord,
  StructuredMemoryType,
  SubscriptionLedgerEntry,
  SubscriptionTierId,
  ToolExecutionLog,
  ToolPermissionLevel,
  UsageQuotaStatus,
  UserKestrelPreferences,
  UserSubscription,
} from '../src/types/assistant.ts';
import {
  getSubscriptionPlanById,
  isValidSubscriptionTier,
} from '../src/utils/subscriptionPlans.ts';
import {
  computeWindowResetAt,
  isWindowExpired,
  USAGE_WINDOW_HOURS,
} from '../src/utils/usageWindow.ts';
import { mapRouteToTokenCategory } from '../src/utils/tokenAnalytics.ts';
import type { TokenUsageCategoryKey, TokenUsageEventRecord } from '../src/types/assistant.ts';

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
        preferred_model_id TEXT NOT NULL DEFAULT '${PRIMARY_MODEL}',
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
  {
    version: 2,
    name: 'indian_voice_cadence_preferences',
    sql: `
      ALTER TABLE user_preferences ADD COLUMN voice_profile TEXT NOT NULL DEFAULT 'indian-bilingual-warm';
      ALTER TABLE user_preferences ADD COLUMN voice_persona TEXT NOT NULL DEFAULT 'Kore';
      ALTER TABLE user_preferences ADD COLUMN voice_rate REAL NOT NULL DEFAULT 0.96;
      ALTER TABLE user_preferences ADD COLUMN voice_pitch REAL NOT NULL DEFAULT 1.02;
    `,
  },
  {
    version: 3,
    name: 'knowledge_core_ingestion_and_benchmarks',
    sql: `
      CREATE TABLE IF NOT EXISTS knowledge_documents (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        project_id TEXT,
        title TEXT NOT NULL,
        source_type TEXT NOT NULL DEFAULT 'manual_note',
        source_url TEXT,
        publisher TEXT,
        version TEXT NOT NULL DEFAULT '1.0.0',
        license_status TEXT NOT NULL DEFAULT 'user_owned',
        access_scope TEXT NOT NULL DEFAULT 'private_user',
        review_status TEXT NOT NULL DEFAULT 'approved',
        ingestion_status TEXT NOT NULL DEFAULT 'indexed',
        quality_warnings_json TEXT NOT NULL DEFAULT '[]',
        injection_detected INTEGER NOT NULL DEFAULT 0,
        content_hash TEXT NOT NULL,
        raw_text TEXT NOT NULL,
        char_count INTEGER NOT NULL DEFAULT 0,
        chunk_count INTEGER NOT NULL DEFAULT 0,
        ingested_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_kdocs_owner_scope ON knowledge_documents(owner_id, access_scope, review_status, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_kdocs_hash ON knowledge_documents(owner_id, content_hash);

      CREATE TABLE IF NOT EXISTS knowledge_chunks (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        project_id TEXT,
        access_scope TEXT NOT NULL DEFAULT 'private_user',
        chunk_index INTEGER NOT NULL,
        heading TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL,
        embedding_json TEXT,
        token_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        FOREIGN KEY (document_id) REFERENCES knowledge_documents(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_kchunks_doc ON knowledge_chunks(document_id, chunk_index ASC);
      CREATE INDEX IF NOT EXISTS idx_kchunks_owner_scope ON knowledge_chunks(owner_id, access_scope);

      CREATE TABLE IF NOT EXISTS evaluation_benchmarks (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        suite_version TEXT NOT NULL,
        dataset_name TEXT NOT NULL,
        total_cases INTEGER NOT NULL,
        passed_cases INTEGER NOT NULL,
        retrieval_recall_at_k REAL NOT NULL,
        citation_accuracy REAL NOT NULL,
        injection_resistance REAL NOT NULL,
        math_reasoning_accuracy REAL NOT NULL,
        results_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_eval_bench_owner ON evaluation_benchmarks(owner_id, created_at DESC);
    `,
  },
  {
    version: 4,
    name: 'daily_usage_quotas_and_payment_methods',
    sql: `
      CREATE TABLE IF NOT EXISTS daily_usage_counters (
        user_id TEXT NOT NULL,
        date_utc TEXT NOT NULL,
        messages_used INTEGER NOT NULL DEFAULT 0,
        images_used INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, date_utc)
      );

      CREATE TABLE IF NOT EXISTS payment_methods (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        type TEXT NOT NULL,
        label TEXT NOT NULL,
        brand TEXT,
        last4 TEXT,
        expiry_month INTEGER,
        expiry_year INTEGER,
        upi_id TEXT,
        wallet_provider TEXT,
        holder_name TEXT,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_payment_methods_user ON payment_methods(user_id, is_default DESC, created_at DESC);

      ALTER TABLE user_subscriptions ADD COLUMN billing_cycle TEXT NOT NULL DEFAULT 'monthly';
      ALTER TABLE subscription_ledger ADD COLUMN billing_cycle TEXT NOT NULL DEFAULT 'monthly';
      ALTER TABLE subscription_ledger ADD COLUMN amount_charged_usd REAL NOT NULL DEFAULT 0;
      ALTER TABLE subscription_ledger ADD COLUMN payment_method_label TEXT;
    `,
  },
  {
    version: 5,
    name: 'stripe_billing_and_webhooks',
    sql: `
      ALTER TABLE user_subscriptions ADD COLUMN stripe_customer_id TEXT;
      ALTER TABLE user_subscriptions ADD COLUMN stripe_subscription_id TEXT;
      CREATE INDEX IF NOT EXISTS idx_user_subs_stripe_customer ON user_subscriptions(stripe_customer_id);
      CREATE INDEX IF NOT EXISTS idx_user_subs_stripe_sub ON user_subscriptions(stripe_subscription_id);

      CREATE TABLE IF NOT EXISTS stripe_webhook_events (
        event_id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL,
        processed_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 6,
    name: 'five_hour_usage_window_and_internet_lookup',
    sql: `
      CREATE TABLE IF NOT EXISTS usage_window_counters (
        user_id TEXT PRIMARY KEY,
        window_started_at TEXT NOT NULL,
        messages_used INTEGER NOT NULL DEFAULT 0,
        images_used INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      ALTER TABLE user_preferences ADD COLUMN internet_lookup_enabled INTEGER NOT NULL DEFAULT 1;
    `,
  },
  {
    version: 7,
    name: 'usage_window_token_tracking',
    sql: `
      ALTER TABLE usage_window_counters ADD COLUMN tokens_used INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE usage_window_counters ADD COLUMN prompt_tokens INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE usage_window_counters ADD COLUMN completion_tokens INTEGER NOT NULL DEFAULT 0;
    `,
  },
  {
    version: 8,
    name: 'user_token_usage_events',
    sql: `
      CREATE TABLE IF NOT EXISTS user_token_events (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        category TEXT NOT NULL,
        model_used TEXT NOT NULL,
        prompt_tokens INTEGER NOT NULL DEFAULT 0,
        completion_tokens INTEGER NOT NULL DEFAULT 0,
        total_tokens INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_user_token_events_user_created ON user_token_events(user_id, created_at DESC);
    `,
  },
  {
    version: 9,
    name: 'knowledge_binary_embeddings_and_curation',
    sql: `
      CREATE TABLE IF NOT EXISTS knowledge_embeddings (
        fact_id TEXT PRIMARY KEY,
        dimensions INTEGER NOT NULL,
        vector_blob BLOB NOT NULL,
        norm REAL NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS knowledge_curation_reviews (
        id TEXT PRIMARY KEY,
        review_type TEXT NOT NULL,
        primary_id TEXT NOT NULL,
        related_ids_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'open',
        note TEXT NOT NULL DEFAULT '',
        snapshot_json TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_kcuration_status ON knowledge_curation_reviews(status, updated_at DESC);
    `,
  },
  {
    version: 10,
    name: 'vesper_learning_progress_tracking',
    sql: `
      CREATE TABLE IF NOT EXISTS learning_progress (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        topic TEXT NOT NULL,
        level TEXT NOT NULL DEFAULT 'intermediate',
        concepts_json TEXT NOT NULL DEFAULT '[]',
        check_questions_answered INTEGER NOT NULL DEFAULT 0,
        mastery_pct INTEGER NOT NULL DEFAULT 25,
        last_studied_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_learning_progress_owner ON learning_progress(owner_id, last_studied_at DESC);
    `,
  },
  {
    version: 11,
    name: 'continuous_llm_training_and_knowledge_engine',
    sql: `
      CREATE TABLE IF NOT EXISTS training_datasets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        source TEXT NOT NULL,
        source_url TEXT,
        license TEXT NOT NULL,
        license_status TEXT NOT NULL,
        downloaded_at TEXT NOT NULL,
        file_size_bytes INTEGER NOT NULL DEFAULT 0,
        record_count INTEGER NOT NULL DEFAULT 0,
        train_count INTEGER NOT NULL DEFAULT 0,
        validation_count INTEGER NOT NULL DEFAULT 0,
        test_count INTEGER NOT NULL DEFAULT 0,
        processing_status TEXT NOT NULL,
        quality_score REAL NOT NULL DEFAULT 0,
        categories_json TEXT NOT NULL DEFAULT '[]',
        sha256 TEXT NOT NULL,
        storage_path TEXT NOT NULL,
        rejection_reason TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_training_datasets_status ON training_datasets(processing_status, updated_at DESC);

      CREATE TABLE IF NOT EXISTS training_runs (
        id TEXT PRIMARY KEY,
        state TEXT NOT NULL,
        phase TEXT NOT NULL,
        base_model TEXT NOT NULL,
        target_model TEXT NOT NULL,
        started_at TEXT,
        updated_at TEXT NOT NULL,
        paused_at TEXT,
        stopped_at TEXT,
        retry_count INTEGER NOT NULL DEFAULT 0,
        max_retries INTEGER NOT NULL DEFAULT 3,
        cycles_completed INTEGER NOT NULL DEFAULT 0,
        samples_processed INTEGER NOT NULL DEFAULT 0,
        train_loss REAL,
        val_loss REAL,
        checkpoint_path TEXT,
        error_text TEXT,
        hardware_summary_json TEXT NOT NULL DEFAULT '{}'
      );

      CREATE TABLE IF NOT EXISTS model_versions (
        id TEXT PRIMARY KEY,
        version TEXT NOT NULL UNIQUE,
        base_model TEXT NOT NULL,
        training_method TEXT NOT NULL,
        dataset_ids_json TEXT NOT NULL DEFAULT '[]',
        train_samples INTEGER NOT NULL DEFAULT 0,
        val_samples INTEGER NOT NULL DEFAULT 0,
        test_samples INTEGER NOT NULL DEFAULT 0,
        train_loss REAL,
        val_loss REAL,
        eval_score REAL NOT NULL DEFAULT 0,
        baseline_score REAL NOT NULL DEFAULT 0,
        eval_breakdown_json TEXT NOT NULL DEFAULT '{}',
        checkpoint_path TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'promoted',
        is_active INTEGER NOT NULL DEFAULT 0,
        rollback_ready INTEGER NOT NULL DEFAULT 1,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_model_versions_active ON model_versions(is_active, created_at DESC);

      CREATE TABLE IF NOT EXISTS training_jobs (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        job_type TEXT NOT NULL,
        phase TEXT NOT NULL,
        status TEXT NOT NULL,
        detail TEXT NOT NULL,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        completed_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_training_jobs_created ON training_jobs(created_at DESC);
    `,
  },
  {
    version: 12,
    name: 'vesper_platform_intelligence_tables',
    sql: `
      CREATE TABLE IF NOT EXISTS knowledge_timeline_snapshots (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        topic TEXT NOT NULL,
        period_label TEXT NOT NULL,
        effective_date TEXT NOT NULL,
        summary TEXT NOT NULL,
        conclusion TEXT NOT NULL,
        origin_kind TEXT NOT NULL DEFAULT 'verified_information',
        source_title TEXT NOT NULL,
        source_url TEXT,
        confidence TEXT NOT NULL DEFAULT 'medium',
        is_current INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ktm_owner_topic ON knowledge_timeline_snapshots(owner_id, topic, effective_date DESC);

      CREATE TABLE IF NOT EXISTS research_records (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        topic TEXT NOT NULL,
        question TEXT NOT NULL,
        discoveries_json TEXT NOT NULL DEFAULT '[]',
        sources_json TEXT NOT NULL DEFAULT '[]',
        technical_specs_json TEXT NOT NULL DEFAULT '[]',
        unresolved_questions_json TEXT NOT NULL DEFAULT '[]',
        confidence TEXT NOT NULL DEFAULT 'medium',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_research_owner_updated ON research_records(owner_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS project_decisions (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        project_id TEXT NOT NULL,
        title TEXT NOT NULL,
        context TEXT NOT NULL DEFAULT '',
        decision TEXT NOT NULL,
        rationale TEXT NOT NULL DEFAULT '',
        alternatives_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_decisions_owner_project ON project_decisions(owner_id, project_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS predictive_findings (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        project_id TEXT,
        target_label TEXT NOT NULL,
        category TEXT NOT NULL,
        severity TEXT NOT NULL,
        title TEXT NOT NULL,
        evidence TEXT NOT NULL,
        likelihood TEXT NOT NULL DEFAULT 'medium',
        mitigation TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'potential',
        detected_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_predictive_owner_status ON predictive_findings(owner_id, status, detected_at DESC);

      CREATE TABLE IF NOT EXISTS answer_workspaces (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        title TEXT NOT NULL,
        source_message_id TEXT,
        source_conversation_id TEXT,
        architecture_notes TEXT NOT NULL DEFAULT '',
        feature_specs TEXT NOT NULL DEFAULT '',
        code_notes TEXT NOT NULL DEFAULT '',
        testing_notes TEXT NOT NULL DEFAULT '',
        tasks_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_workspaces_owner_updated ON answer_workspaces(owner_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS knowledge_gap_log (
        id TEXT PRIMARY KEY,
        owner_id TEXT,
        domain_id TEXT NOT NULL,
        topic TEXT NOT NULL,
        reason TEXT NOT NULL,
        severity TEXT NOT NULL DEFAULT 'medium',
        resolved INTEGER NOT NULL DEFAULT 0,
        occurrences INTEGER NOT NULL DEFAULT 1,
        last_seen_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_gap_log_domain ON knowledge_gap_log(domain_id, resolved, last_seen_at DESC);
    `,
  },
];

export function resolveDefaultSqlitePath(): string {
  return path.resolve(process.env.VESPER_DATA_DIR || path.join(process.cwd(), 'data'), 'kestrel-brain.sqlite');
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

export function getSqliteDb(): DatabaseSync {
  return getDb();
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
    'usage_window_counters',
    'daily_usage_counters',
    'payment_methods',
    'projects',
    'knowledge_documents',
    'knowledge_chunks',
    'evaluation_benchmarks',
    'agent_instances',
    'tasks',
    'categorized_memories',
    'knowledge_nodes',
    'knowledge_edges',
    'model_usage_logs',
    'tool_audit_logs',
    'approval_requests',
    'evaluation_runs',
    'knowledge_embeddings',
    'knowledge_curation_reviews',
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
    billingCycle: row.billing_cycle === 'annual' ? 'annual' : 'monthly',
    status: row.status === 'cancelled' ? 'cancelled' : 'active',
    maxConcurrentAgents: Number(row.max_concurrent_agents),
    hasStripeSubscription: Boolean(row.stripe_subscription_id),
    startedAt: String(row.started_at),
    updatedAt: String(row.updated_at),
  };
}

export function getStripeIdsForUser(userId: string): {
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
} {
  const db = getDb();
  const row = db
    .prepare(
      'SELECT stripe_customer_id, stripe_subscription_id FROM user_subscriptions WHERE user_id = ? LIMIT 1',
    )
    .get(userId) as
    | { stripe_customer_id?: string | null; stripe_subscription_id?: string | null }
    | undefined;
  return {
    stripeCustomerId: row?.stripe_customer_id ? String(row.stripe_customer_id) : null,
    stripeSubscriptionId: row?.stripe_subscription_id ? String(row.stripe_subscription_id) : null,
  };
}

export function setStripeIdsForUser(
  userId: string,
  ids: { stripeCustomerId?: string | null; stripeSubscriptionId?: string | null },
): void {
  // Ensure subscription row exists first
  getUserSubscription(userId);
  const db = getDb();
  const existing = getStripeIdsForUser(userId);
  const nextCustomer =
    ids.stripeCustomerId !== undefined ? ids.stripeCustomerId : existing.stripeCustomerId;
  const nextSub =
    ids.stripeSubscriptionId !== undefined
      ? ids.stripeSubscriptionId
      : existing.stripeSubscriptionId;
  db.prepare(
    'UPDATE user_subscriptions SET stripe_customer_id = ?, stripe_subscription_id = ?, updated_at = ? WHERE user_id = ?',
  ).run(nextCustomer, nextSub, new Date().toISOString(), userId);
}

export function findUserIdByStripeRefs(refs: {
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
}): string | null {
  const db = getDb();
  if (refs.stripeSubscriptionId) {
    const bySub = db
      .prepare('SELECT user_id FROM user_subscriptions WHERE stripe_subscription_id = ? LIMIT 1')
      .get(refs.stripeSubscriptionId) as { user_id?: string } | undefined;
    if (bySub?.user_id) return String(bySub.user_id);
  }
  if (refs.stripeCustomerId) {
    const byCust = db
      .prepare('SELECT user_id FROM user_subscriptions WHERE stripe_customer_id = ? LIMIT 1')
      .get(refs.stripeCustomerId) as { user_id?: string } | undefined;
    if (byCust?.user_id) return String(byCust.user_id);
  }
  return null;
}

export function hasProcessedStripeEvent(eventId: string): boolean {
  const db = getDb();
  const row = db
    .prepare('SELECT event_id FROM stripe_webhook_events WHERE event_id = ? LIMIT 1')
    .get(eventId) as { event_id?: string } | undefined;
  return Boolean(row?.event_id);
}

export function markStripeEventProcessed(eventId: string, eventType: string): void {
  const db = getDb();
  db.prepare(
    'INSERT OR IGNORE INTO stripe_webhook_events (event_id, event_type, processed_at) VALUES (?, ?, ?)',
  ).run(eventId, eventType, new Date().toISOString());
}

export interface SetSubscriptionOptions {
  note?: string;
  billingCycle?: BillingCycle;
  amountChargedUsd?: number;
  paymentMethodLabel?: string;
}

export function setUserSubscriptionPlan(
  userId: string,
  tierId: SubscriptionTierId,
  noteOrOpts?: string | SetSubscriptionOptions,
): { subscription: UserSubscription; ledgerEntry: SubscriptionLedgerEntry } {
  const db = getDb();
  const current = getUserSubscription(userId);
  const targetPlan = getSubscriptionPlanById(tierId);
  const now = new Date().toISOString();
  const opts: SetSubscriptionOptions =
    typeof noteOrOpts === 'string' ? { note: noteOrOpts } : noteOrOpts ?? {};
  const billingCycle: BillingCycle =
    opts.billingCycle === 'annual' ? 'annual' : 'monthly';
  const amountChargedUsd =
    typeof opts.amountChargedUsd === 'number' && Number.isFinite(opts.amountChargedUsd)
      ? opts.amountChargedUsd
      : billingCycle === 'annual'
        ? targetPlan.priceAnnualUsd
        : targetPlan.priceMonthlyUsd;
  const action: SubscriptionLedgerEntry['action'] =
    targetPlan.priceMonthlyUsd > current.priceMonthlyUsd
      ? 'upgrade'
      : targetPlan.priceMonthlyUsd < current.priceMonthlyUsd
        ? 'downgrade'
        : 'activate';

  const ledgerId = `sub-${crypto.randomUUID().slice(0, 10)}`;
  const cycleSuffix = billingCycle === 'annual' ? 'yr' : 'mo';
  const cleanNote =
    opts.note?.trim() ||
    (amountChargedUsd > 0 && opts.paymentMethodLabel
      ? `Activated ${targetPlan.name} ($${amountChargedUsd}/${cycleSuffix}) via ${opts.paymentMethodLabel}`
      : `Activated ${targetPlan.name} plan ($${amountChargedUsd}/${cycleSuffix})`);

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(
      `UPDATE user_subscriptions
       SET plan_id = ?, plan_name = ?, price_monthly_usd = ?, billing_cycle = ?, status = 'active', max_concurrent_agents = ?, updated_at = ?
       WHERE user_id = ?`,
    ).run(
      targetPlan.id,
      targetPlan.name,
      targetPlan.priceMonthlyUsd,
      billingCycle,
      targetPlan.maxConcurrentAgents,
      now,
      userId,
    );

    db.prepare(
      `INSERT INTO subscription_ledger (id, user_id, plan_id, price_monthly_usd, billing_cycle, amount_charged_usd, payment_method_label, action, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      ledgerId,
      userId,
      targetPlan.id,
      targetPlan.priceMonthlyUsd,
      billingCycle,
      amountChargedUsd,
      opts.paymentMethodLabel || null,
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
      billingCycle,
      amountChargedUsd,
      ...(opts.paymentMethodLabel ? { paymentMethodLabel: opts.paymentMethodLabel } : {}),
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
    billingCycle: r.billing_cycle === 'annual' ? 'annual' : 'monthly',
    amountChargedUsd:
      typeof r.amount_charged_usd === 'number'
        ? r.amount_charged_usd
        : Number(r.price_monthly_usd),
    ...(r.payment_method_label
      ? { paymentMethodLabel: String(r.payment_method_label) }
      : {}),
    action:
      r.action === 'upgrade' || r.action === 'downgrade'
        ? r.action
        : 'activate',
    note: String(r.note),
    createdAt: String(r.created_at),
  }));
}

// --- Rolling 5-Hour Usage Quotas (Free / Pro enforcement) ---

function buildUsageStatus(input: {
  planId: SubscriptionTierId;
  windowStartedAt: string;
  messagesUsed: number;
  imagesUsed: number;
  tokensUsed?: number;
  promptTokens?: number;
  completionTokens?: number;
  isAdmin: boolean;
}): UsageQuotaStatus {
  const plan = getSubscriptionPlanById(input.planId);
  const unlimited =
    input.isAdmin ||
    (plan.maxDailyMessages === null &&
      plan.maxDailyImages === null &&
      (plan.maxDailyTokens ?? null) === null);
  const messagesLimit = input.isAdmin ? null : plan.maxDailyMessages;
  const imagesLimit = input.isAdmin ? null : plan.maxDailyImages;
  const tokensLimit = input.isAdmin ? null : (plan.maxDailyTokens ?? null);
  const tokensUsed = Math.max(0, Math.round(input.tokensUsed ?? 0));
  const promptTokens = Math.max(0, Math.round(input.promptTokens ?? 0));
  const completionTokens = Math.max(0, Math.round(input.completionTokens ?? 0));
  const windowResetAt = computeWindowResetAt(input.windowStartedAt);
  return {
    planId: input.planId,
    dateUtc: input.windowStartedAt.slice(0, 10),
    windowStartedAt: input.windowStartedAt,
    windowResetAt,
    windowDurationHours: USAGE_WINDOW_HOURS,
    messagesUsed: input.messagesUsed,
    messagesLimit,
    imagesUsed: input.imagesUsed,
    imagesLimit,
    tokensUsed,
    promptTokens,
    completionTokens,
    tokensLimit,
    remainingMessages:
      messagesLimit === null ? null : Math.max(0, messagesLimit - input.messagesUsed),
    remainingImages:
      imagesLimit === null ? null : Math.max(0, imagesLimit - input.imagesUsed),
    remainingTokens:
      tokensLimit === null ? null : Math.max(0, tokensLimit - tokensUsed),
    unlimited,
  };
}

export function getDailyUsage(
  userId: string,
  planId: SubscriptionTierId,
  isAdmin: boolean = false,
): UsageQuotaStatus {
  const db = getDb();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const row = db
    .prepare(
      'SELECT window_started_at, messages_used, images_used, tokens_used, prompt_tokens, completion_tokens FROM usage_window_counters WHERE user_id = ?',
    )
    .get(userId) as
    | {
        window_started_at?: string;
        messages_used?: number;
        images_used?: number;
        tokens_used?: number;
        prompt_tokens?: number;
        completion_tokens?: number;
      }
    | undefined;

  if (!row?.window_started_at || isWindowExpired(row.window_started_at, nowMs)) {
    return buildUsageStatus({
      planId,
      windowStartedAt: nowIso,
      messagesUsed: 0,
      imagesUsed: 0,
      tokensUsed: 0,
      promptTokens: 0,
      completionTokens: 0,
      isAdmin,
    });
  }

  return buildUsageStatus({
    planId,
    windowStartedAt: String(row.window_started_at),
    messagesUsed: Number(row.messages_used ?? 0),
    imagesUsed: Number(row.images_used ?? 0),
    tokensUsed: Number(row.tokens_used ?? 0),
    promptTokens: Number(row.prompt_tokens ?? 0),
    completionTokens: Number(row.completion_tokens ?? 0),
    isAdmin,
  });
}

export function recordTokenUsage(
  userId: string,
  input: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    route?: string;
    modelUsed?: string;
    category?: TokenUsageCategoryKey;
  },
): void {
  const db = getDb();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const promptDelta = Math.max(0, Math.round(input.promptTokens ?? 0));
  const completionDelta = Math.max(0, Math.round(input.completionTokens ?? 0));
  const totalDelta = Math.max(
    promptDelta + completionDelta,
    Math.round(input.totalTokens ?? 0),
  );
  if (totalDelta <= 0) return;

  const category: TokenUsageCategoryKey =
    input.category ?? mapRouteToTokenCategory(input.route);
  const modelUsed = (input.modelUsed || 'vesper-engine').trim().slice(0, 64);

  db.exec('BEGIN TRANSACTION;');
  try {
    const existing = db
      .prepare(
        'SELECT window_started_at, messages_used, images_used, tokens_used, prompt_tokens, completion_tokens FROM usage_window_counters WHERE user_id = ?',
      )
      .get(userId) as
      | {
          window_started_at?: string;
          messages_used?: number;
          images_used?: number;
          tokens_used?: number;
          prompt_tokens?: number;
          completion_tokens?: number;
        }
      | undefined;

    if (!existing?.window_started_at || isWindowExpired(existing.window_started_at, nowMs)) {
      db.prepare(
        `INSERT INTO usage_window_counters (user_id, window_started_at, messages_used, images_used, tokens_used, prompt_tokens, completion_tokens, updated_at)
         VALUES (?, ?, 0, 0, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           window_started_at = excluded.window_started_at,
           messages_used = 0,
           images_used = 0,
           tokens_used = excluded.tokens_used,
           prompt_tokens = excluded.prompt_tokens,
           completion_tokens = excluded.completion_tokens,
           updated_at = excluded.updated_at`,
      ).run(userId, nowIso, totalDelta, promptDelta, completionDelta, nowIso);
    } else {
      db.prepare(
        `UPDATE usage_window_counters
         SET tokens_used = tokens_used + ?,
             prompt_tokens = prompt_tokens + ?,
             completion_tokens = completion_tokens + ?,
             updated_at = ?
         WHERE user_id = ?`,
      ).run(totalDelta, promptDelta, completionDelta, nowIso, userId);
    }

    db.prepare(
      `INSERT INTO user_token_events (id, user_id, category, model_used, prompt_tokens, completion_tokens, total_tokens, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      `tok-${crypto.randomUUID().slice(0, 12)}`,
      userId,
      category,
      modelUsed,
      promptDelta,
      completionDelta,
      totalDelta,
      nowIso,
    );

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function listUserTokenEventsSince(
  userId: string,
  sinceIso: string,
  limit = 500,
): TokenUsageEventRecord[] {
  const safeLimit = Math.max(1, Math.min(1000, Math.round(limit)));
  const rows = getDb()
    .prepare(
      `SELECT id, category, model_used, prompt_tokens, completion_tokens, total_tokens, created_at
       FROM user_token_events
       WHERE user_id = ? AND created_at >= ?
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .all(userId, sinceIso, safeLimit) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    category: mapRouteToTokenCategory(String(r.category || 'conversational')) === 'other'
      ? ((String(r.category || 'other') as TokenUsageCategoryKey) || 'other')
      : (String(r.category) as TokenUsageCategoryKey),
    modelUsed: String(r.model_used || 'vesper-engine'),
    promptTokens: Number(r.prompt_tokens ?? 0),
    completionTokens: Number(r.completion_tokens ?? 0),
    totalTokens: Number(r.total_tokens ?? 0),
    createdAt: String(r.created_at),
  }));
}

export function consumeDailyQuota(
  userId: string,
  planId: SubscriptionTierId,
  isAdmin: boolean,
  kind: 'message' | 'image',
): { allowed: boolean; usage: UsageQuotaStatus } {
  const db = getDb();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const plan = getSubscriptionPlanById(planId);

  db.exec('BEGIN TRANSACTION;');
  try {
    const existing = db
      .prepare(
        'SELECT window_started_at, messages_used, images_used, tokens_used, prompt_tokens, completion_tokens FROM usage_window_counters WHERE user_id = ?',
      )
      .get(userId) as
      | {
          window_started_at?: string;
          messages_used?: number;
          images_used?: number;
          tokens_used?: number;
          prompt_tokens?: number;
          completion_tokens?: number;
        }
      | undefined;

    let windowStartedAt = existing?.window_started_at
      ? String(existing.window_started_at)
      : nowIso;
    let msgUsed = Number(existing?.messages_used ?? 0);
    let imgUsed = Number(existing?.images_used ?? 0);
    let tokensUsed = Number(existing?.tokens_used ?? 0);
    let promptTokens = Number(existing?.prompt_tokens ?? 0);
    let completionTokens = Number(existing?.completion_tokens ?? 0);

    if (!existing?.window_started_at || isWindowExpired(windowStartedAt, nowMs)) {
      windowStartedAt = nowIso;
      msgUsed = 0;
      imgUsed = 0;
      tokensUsed = 0;
      promptTokens = 0;
      completionTokens = 0;
      db.prepare(
        `INSERT INTO usage_window_counters (user_id, window_started_at, messages_used, images_used, tokens_used, prompt_tokens, completion_tokens, updated_at)
         VALUES (?, ?, 0, 0, 0, 0, 0, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           window_started_at = excluded.window_started_at,
           messages_used = 0,
           images_used = 0,
           tokens_used = 0,
           prompt_tokens = 0,
           completion_tokens = 0,
           updated_at = excluded.updated_at`,
      ).run(userId, windowStartedAt, nowIso);
    }

    if (!isAdmin) {
      if (kind === 'message' && plan.maxDailyMessages !== null && msgUsed >= plan.maxDailyMessages) {
        db.exec('COMMIT;');
        return {
          allowed: false,
          usage: buildUsageStatus({
            planId,
            windowStartedAt,
            messagesUsed: msgUsed,
            imagesUsed: imgUsed,
            tokensUsed,
            promptTokens,
            completionTokens,
            isAdmin,
          }),
        };
      }
      if (kind === 'image' && plan.maxDailyImages !== null && imgUsed >= plan.maxDailyImages) {
        db.exec('COMMIT;');
        return {
          allowed: false,
          usage: buildUsageStatus({
            planId,
            windowStartedAt,
            messagesUsed: msgUsed,
            imagesUsed: imgUsed,
            tokensUsed,
            promptTokens,
            completionTokens,
            isAdmin,
          }),
        };
      }
    }

    const nextMsgUsed = kind === 'message' ? msgUsed + 1 : msgUsed;
    const nextImgUsed = kind === 'image' ? imgUsed + 1 : imgUsed;
    db.prepare(
      `UPDATE usage_window_counters
       SET messages_used = ?, images_used = ?, updated_at = ?
       WHERE user_id = ?`,
    ).run(nextMsgUsed, nextImgUsed, nowIso, userId);

    db.exec('COMMIT;');
    return {
      allowed: true,
      usage: buildUsageStatus({
        planId,
        windowStartedAt,
        messagesUsed: nextMsgUsed,
        imagesUsed: nextImgUsed,
        tokensUsed,
        promptTokens,
        completionTokens,
        isAdmin,
      }),
    };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function refundDailyQuota(
  userId: string,
  kind: 'message' | 'image',
): void {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const col = kind === 'image' ? 'images_used' : 'messages_used';
  db.prepare(
    `UPDATE usage_window_counters
     SET ${col} = CASE WHEN ${col} > 0 THEN ${col} - 1 ELSE 0 END,
         updated_at = ?
     WHERE user_id = ?`,
  ).run(nowIso, userId);
}

// --- Saved Payment Methods (tokenized only, zero raw card/CVV storage) ---

function mapPaymentMethodRow(r: Record<string, unknown>): PaymentMethodRecord {
  const rawWallet = r.wallet_provider ? String(r.wallet_provider) : undefined;
  return {
    id: String(r.id),
    userId: String(r.user_id),
    type: String(r.type) as PaymentMethodType,
    label: String(r.label),
    ...(r.brand ? { brand: String(r.brand) } : {}),
    ...(r.last4 ? { last4: String(r.last4) } : {}),
    ...(typeof r.expiry_month === 'number' ? { expiryMonth: r.expiry_month } : {}),
    ...(typeof r.expiry_year === 'number' ? { expiryYear: r.expiry_year } : {}),
    ...(r.upi_id ? { upiId: String(r.upi_id) } : {}),
    ...(rawWallet === 'Apple Pay' || rawWallet === 'Google Pay'
      ? { walletProvider: rawWallet }
      : {}),
    ...(r.holder_name ? { holderName: String(r.holder_name) } : {}),
    isDefault: Boolean(r.is_default),
    createdAt: String(r.created_at),
  };
}

export function listPaymentMethods(userId: string): PaymentMethodRecord[] {
  const rows = getDb()
    .prepare(
      'SELECT * FROM payment_methods WHERE user_id = ? ORDER BY is_default DESC, created_at DESC LIMIT 20',
    )
    .all(userId) as Record<string, unknown>[];
  return rows.map(mapPaymentMethodRow);
}

export function getPaymentMethodById(
  id: string,
  userId: string,
): PaymentMethodRecord | null {
  const row = getDb()
    .prepare('SELECT * FROM payment_methods WHERE id = ? AND user_id = ? LIMIT 1')
    .get(id, userId) as Record<string, unknown> | undefined;
  return row ? mapPaymentMethodRow(row) : null;
}

export function addPaymentMethod(record: PaymentMethodRecord): PaymentMethodRecord {
  const db = getDb();
  const existing = listPaymentMethods(record.userId);
  const shouldBeDefault = record.isDefault || existing.length === 0;

  db.exec('BEGIN TRANSACTION;');
  try {
    if (shouldBeDefault) {
      db.prepare('UPDATE payment_methods SET is_default = 0 WHERE user_id = ?').run(
        record.userId,
      );
    }
    db.prepare(
      `INSERT INTO payment_methods (id, user_id, type, label, brand, last4, expiry_month, expiry_year, upi_id, wallet_provider, holder_name, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      record.id,
      record.userId,
      record.type,
      record.label,
      record.brand || null,
      record.last4 || null,
      record.expiryMonth ?? null,
      record.expiryYear ?? null,
      record.upiId || null,
      record.walletProvider || null,
      record.holderName || null,
      shouldBeDefault ? 1 : 0,
      record.createdAt,
    );
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return { ...record, isDefault: shouldBeDefault };
}

export function setDefaultPaymentMethod(userId: string, methodId: string): boolean {
  const db = getDb();
  const owned = getPaymentMethodById(methodId, userId);
  if (!owned) return false;
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE payment_methods SET is_default = 0 WHERE user_id = ?').run(userId);
    db.prepare('UPDATE payment_methods SET is_default = 1 WHERE id = ? AND user_id = ?').run(
      methodId,
      userId,
    );
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  return true;
}

export function deletePaymentMethod(userId: string, methodId: string): boolean {
  const db = getDb();
  const owned = getPaymentMethodById(methodId, userId);
  if (!owned) return false;
  const info = db
    .prepare('DELETE FROM payment_methods WHERE id = ? AND user_id = ?')
    .run(methodId, userId);
  if (Number(info.changes) > 0 && owned.isDefault) {
    const nextDefault = db
      .prepare('SELECT id FROM payment_methods WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(userId) as { id?: string } | undefined;
    if (nextDefault?.id) {
      db.prepare('UPDATE payment_methods SET is_default = 1 WHERE id = ?').run(nextDefault.id);
    }
  }
  return Number(info.changes) > 0;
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
      internetLookupEnabled: true,
      voiceInputEnabled: false,
      voiceOutputEnabled: false,
      voiceProfile: 'indian-bilingual-warm',
      voicePersona: 'Kore',
      voiceRate: 0.96,
      voicePitch: 1.02,
      preferredModelProvider: 'auto',
      preferredModelId: PRIMARY_MODEL,
      requireApprovalForSensitiveTools: true,
      updatedAt: now,
    };
    db.prepare(
      `INSERT INTO user_preferences (user_id, preferred_language, auto_detect_language, internet_lookup_enabled, voice_input_enabled, voice_output_enabled, voice_profile, voice_persona, voice_rate, voice_pitch, preferred_model_provider, preferred_model_id, require_approval_for_sensitive_tools, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      defaults.userId,
      defaults.preferredLanguage,
      1,
      1,
      0,
      0,
      defaults.voiceProfile ?? 'indian-bilingual-warm',
      defaults.voicePersona ?? 'Kore',
      defaults.voiceRate ?? 0.96,
      defaults.voicePitch ?? 1.02,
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
    internetLookupEnabled:
      row.internet_lookup_enabled === undefined ? true : Boolean(row.internet_lookup_enabled),
    voiceInputEnabled: false,
    voiceOutputEnabled: false,
    voiceProfile: (row.voice_profile
      ? String(row.voice_profile)
      : 'indian-bilingual-warm') as IndianVoiceProfileId,
    voicePersona: (row.voice_persona
      ? String(row.voice_persona)
      : 'Kore') as IndianVoicePersonaId,
    voiceRate:
      typeof row.voice_rate === 'number' && Number.isFinite(row.voice_rate)
        ? row.voice_rate
        : 0.96,
    voicePitch:
      typeof row.voice_pitch === 'number' && Number.isFinite(row.voice_pitch)
        ? row.voice_pitch
        : 1.02,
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
       SET preferred_language = ?, auto_detect_language = ?, internet_lookup_enabled = ?, voice_input_enabled = 0, voice_output_enabled = 0, preferred_model_provider = ?, preferred_model_id = ?, require_approval_for_sensitive_tools = ?, updated_at = ?
       WHERE user_id = ?`,
    )
    .run(
      merged.preferredLanguage,
      merged.autoDetectLanguage ? 1 : 0,
      merged.internetLookupEnabled === false ? 0 : 1,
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

export function deleteSqlProject(ownerId: string, projectId: string): boolean {
  const result = getDb()
    .prepare('DELETE FROM projects WHERE id = ? AND owner_id = ?')
    .run(projectId, ownerId);
  return Number(result.changes || 0) > 0;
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

// --- Knowledge Core Documents, Chunks & Versioned Benchmarks ---

function mapKnowledgeDocRow(row: Record<string, unknown>): KnowledgeDocumentRecord {
  let warnings: string[] = [];
  try {
    warnings = JSON.parse(String(row.quality_warnings_json || '[]'));
    if (!Array.isArray(warnings)) warnings = [];
  } catch {
    warnings = [];
  }
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    projectId: row.project_id ? String(row.project_id) : null,
    title: String(row.title),
    sourceType: String(row.source_type || 'manual_note') as KnowledgeDocumentSourceType,
    sourceUrl: row.source_url ? String(row.source_url) : undefined,
    publisher: row.publisher ? String(row.publisher) : undefined,
    version: String(row.version || '1.0.0'),
    licenseStatus: String(
      row.license_status || 'user_owned',
    ) as KnowledgeLicenseStatus,
    accessScope: String(
      row.access_scope || 'private_user',
    ) as KnowledgeAccessScope,
    reviewStatus: String(
      row.review_status || 'approved',
    ) as KnowledgeReviewStatus,
    ingestionStatus: String(
      row.ingestion_status || 'indexed',
    ) as KnowledgeIngestionStatus,
    qualityWarnings: warnings,
    injectionDetected: Boolean(row.injection_detected),
    contentHash: String(row.content_hash),
    charCount: Number(row.char_count ?? 0),
    chunkCount: Number(row.chunk_count ?? 0),
    ingestedAt: String(row.ingested_at),
    updatedAt: String(row.updated_at),
  };
}

export function saveKnowledgeDocumentWithChunks(input: {
  id: string;
  ownerId: string;
  projectId?: string | null;
  title: string;
  sourceType: KnowledgeDocumentSourceType;
  sourceUrl?: string;
  publisher?: string;
  version: string;
  licenseStatus: KnowledgeLicenseStatus;
  accessScope: KnowledgeAccessScope;
  reviewStatus: KnowledgeReviewStatus;
  ingestionStatus: KnowledgeIngestionStatus;
  qualityWarnings: string[];
  injectionDetected: boolean;
  contentHash: string;
  rawText: string;
  chunks: Array<{
    id: string;
    chunkIndex: number;
    heading: string;
    content: string;
    embedding?: number[];
    tokenCount: number;
  }>;
}): KnowledgeDocumentRecord {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT id, ingested_at FROM knowledge_documents WHERE id = ?')
    .get(input.id) as { id: string; ingested_at: string } | undefined;

  const ingestedAt = existing?.ingested_at || now;

  db.exec('BEGIN TRANSACTION;');
  try {
    if (existing) {
      db.prepare(
        `UPDATE knowledge_documents SET
          project_id = ?, title = ?, source_type = ?, source_url = ?, publisher = ?,
          version = ?, license_status = ?, access_scope = ?, review_status = ?,
          ingestion_status = ?, quality_warnings_json = ?, injection_detected = ?,
          content_hash = ?, raw_text = ?, char_count = ?, chunk_count = ?, updated_at = ?
         WHERE id = ? AND owner_id = ?`,
      ).run(
        input.projectId || null,
        input.title,
        input.sourceType,
        input.sourceUrl || null,
        input.publisher || null,
        input.version,
        input.licenseStatus,
        input.accessScope,
        input.reviewStatus,
        input.ingestionStatus,
        JSON.stringify(input.qualityWarnings),
        input.injectionDetected ? 1 : 0,
        input.contentHash,
        input.rawText,
        input.rawText.length,
        input.chunks.length,
        now,
        input.id,
        input.ownerId,
      );
      db.prepare('DELETE FROM knowledge_chunks WHERE document_id = ?').run(input.id);
    } else {
      db.prepare(
        `INSERT INTO knowledge_documents (
          id, owner_id, project_id, title, source_type, source_url, publisher,
          version, license_status, access_scope, review_status, ingestion_status,
          quality_warnings_json, injection_detected, content_hash, raw_text,
          char_count, chunk_count, ingested_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        input.id,
        input.ownerId,
        input.projectId || null,
        input.title,
        input.sourceType,
        input.sourceUrl || null,
        input.publisher || null,
        input.version,
        input.licenseStatus,
        input.accessScope,
        input.reviewStatus,
        input.ingestionStatus,
        JSON.stringify(input.qualityWarnings),
        input.injectionDetected ? 1 : 0,
        input.contentHash,
        input.rawText,
        input.rawText.length,
        input.chunks.length,
        ingestedAt,
        now,
      );
    }

    const insertChunkStmt = db.prepare(
      `INSERT INTO knowledge_chunks (
        id, document_id, owner_id, project_id, access_scope, chunk_index,
        heading, content, embedding_json, token_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const chunk of input.chunks) {
      insertChunkStmt.run(
        chunk.id,
        input.id,
        input.ownerId,
        input.projectId || null,
        input.accessScope,
        chunk.chunkIndex,
        chunk.heading,
        chunk.content,
        chunk.embedding ? JSON.stringify(chunk.embedding) : null,
        chunk.tokenCount,
        now,
      );
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return {
    id: input.id,
    ownerId: input.ownerId,
    projectId: input.projectId || null,
    title: input.title,
    sourceType: input.sourceType,
    sourceUrl: input.sourceUrl,
    publisher: input.publisher,
    version: input.version,
    licenseStatus: input.licenseStatus,
    accessScope: input.accessScope,
    reviewStatus: input.reviewStatus,
    ingestionStatus: input.ingestionStatus,
    qualityWarnings: input.qualityWarnings,
    injectionDetected: input.injectionDetected,
    contentHash: input.contentHash,
    charCount: input.rawText.length,
    chunkCount: input.chunks.length,
    ingestedAt,
    updatedAt: now,
  };
}

export function findKnowledgeDocumentByHash(
  ownerId: string,
  contentHash: string,
): KnowledgeDocumentRecord | null {
  const row = getDb()
    .prepare(
      'SELECT * FROM knowledge_documents WHERE owner_id = ? AND content_hash = ? LIMIT 1',
    )
    .get(ownerId, contentHash) as Record<string, unknown> | undefined;
  return row ? mapKnowledgeDocRow(row) : null;
}

export function getKnowledgeDocumentWithRawText(
  id: string,
  ownerId: string,
): { doc: KnowledgeDocumentRecord; rawText: string } | null {
  const row = getDb()
    .prepare(
      `SELECT * FROM knowledge_documents
       WHERE id = ? AND (owner_id = ? OR access_scope = 'public_reference')
       LIMIT 1`,
    )
    .get(id, ownerId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    doc: mapKnowledgeDocRow(row),
    rawText: String(row.raw_text || ''),
  };
}

export function listKnowledgeDocuments(
  ownerId: string,
  projectId?: string,
  limit = 60,
): KnowledgeDocumentRecord[] {
  const db = getDb();
  const rows = projectId
    ? (db
        .prepare(
          `SELECT * FROM knowledge_documents
           WHERE (owner_id = ? OR access_scope = 'public_reference')
             AND (project_id IS NULL OR project_id = ?)
           ORDER BY updated_at DESC LIMIT ?`,
        )
        .all(ownerId, projectId, limit) as Record<string, unknown>[])
    : (db
        .prepare(
          `SELECT * FROM knowledge_documents
           WHERE owner_id = ? OR access_scope = 'public_reference'
           ORDER BY updated_at DESC LIMIT ?`,
        )
        .all(ownerId, limit) as Record<string, unknown>[]);
  return rows.map(mapKnowledgeDocRow);
}

export function listAuthorizedKnowledgeChunks(
  ownerId: string,
  projectId?: string,
  limit = 240,
): KnowledgeDocumentChunkRecord[] {
  const db = getDb();
  const sql = projectId
    ? `SELECT c.*, d.title as doc_title, d.source_type as doc_source_type,
              d.source_url as doc_source_url, d.publisher as doc_publisher,
              d.version as doc_version, d.license_status as doc_license_status,
              d.ingested_at as doc_ingested_at
       FROM knowledge_chunks c
       INNER JOIN knowledge_documents d ON d.id = c.document_id
       WHERE d.review_status = 'approved'
         AND d.ingestion_status = 'indexed'
         AND (d.owner_id = ? OR d.access_scope = 'public_reference')
         AND (d.project_id IS NULL OR d.project_id = ?)
       ORDER BY d.updated_at DESC, c.chunk_index ASC
       LIMIT ?`
    : `SELECT c.*, d.title as doc_title, d.source_type as doc_source_type,
              d.source_url as doc_source_url, d.publisher as doc_publisher,
              d.version as doc_version, d.license_status as doc_license_status,
              d.ingested_at as doc_ingested_at
       FROM knowledge_chunks c
       INNER JOIN knowledge_documents d ON d.id = c.document_id
       WHERE d.review_status = 'approved'
         AND d.ingestion_status = 'indexed'
         AND (d.owner_id = ? OR d.access_scope = 'public_reference')
       ORDER BY d.updated_at DESC, c.chunk_index ASC
       LIMIT ?`;

  const rows = (
    projectId
      ? db.prepare(sql).all(ownerId, projectId, limit)
      : db.prepare(sql).all(ownerId, limit)
  ) as Record<string, unknown>[];

  return rows.map((r) => {
    let embedding: number[] | undefined;
    if (r.embedding_json) {
      try {
        const parsed = JSON.parse(String(r.embedding_json));
        if (Array.isArray(parsed)) embedding = parsed;
      } catch {
        // ignore invalid embedding json
      }
    }
    return {
      id: String(r.id),
      documentId: String(r.document_id),
      ownerId: String(r.owner_id),
      projectId: r.project_id ? String(r.project_id) : null,
      accessScope: String(r.access_scope) as KnowledgeAccessScope,
      chunkIndex: Number(r.chunk_index ?? 0),
      heading: String(r.heading || ''),
      content: String(r.content || ''),
      embedding,
      tokenCount: Number(r.token_count ?? 0),
      createdAt: String(r.created_at),
      documentTitle: r.doc_title ? String(r.doc_title) : undefined,
      sourceType: r.doc_source_type
        ? (String(r.doc_source_type) as KnowledgeDocumentSourceType)
        : undefined,
      sourceUrl: r.doc_source_url ? String(r.doc_source_url) : undefined,
      publisher: r.doc_publisher ? String(r.doc_publisher) : undefined,
      version: r.doc_version ? String(r.doc_version) : undefined,
      licenseStatus: r.doc_license_status
        ? (String(r.doc_license_status) as KnowledgeLicenseStatus)
        : undefined,
      ingestedAt: r.doc_ingested_at ? String(r.doc_ingested_at) : undefined,
    };
  });
}

export function updateKnowledgeChunkEmbedding(
  chunkId: string,
  embedding: number[],
): void {
  if (!chunkId || !Array.isArray(embedding) || embedding.length === 0) return;
  const db = getDb();
  db.prepare(
    `UPDATE knowledge_chunks SET embedding_json = ? WHERE id = ?`,
  ).run(JSON.stringify(embedding), chunkId);
}

export function updateKnowledgeDocumentReviewStatus(input: {
  id: string;
  ownerId: string;
  isAdmin: boolean;
  reviewStatus: KnowledgeReviewStatus;
}): KnowledgeDocumentRecord | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM knowledge_documents WHERE id = ?')
    .get(input.id) as Record<string, unknown> | undefined;
  if (!row) return null;

  const docOwner = String(row.owner_id);
  if (docOwner !== input.ownerId && !input.isAdmin) {
    return null;
  }

  const nextIngestionStatus: KnowledgeIngestionStatus =
    input.reviewStatus === 'approved'
      ? 'indexed'
      : input.reviewStatus === 'rejected'
        ? 'failed'
        : 'awaiting_review';
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE knowledge_documents
     SET review_status = ?, ingestion_status = ?, updated_at = ?
     WHERE id = ?`,
  ).run(input.reviewStatus, nextIngestionStatus, now, input.id);

  const updated = db
    .prepare('SELECT * FROM knowledge_documents WHERE id = ?')
    .get(input.id) as Record<string, unknown>;
  return mapKnowledgeDocRow(updated);
}

export function deleteKnowledgeDocument(input: {
  id: string;
  ownerId: string;
  isAdmin: boolean;
}): boolean {
  const db = getDb();
  const row = db
    .prepare('SELECT id, owner_id FROM knowledge_documents WHERE id = ?')
    .get(input.id) as { id: string; owner_id: string } | undefined;
  if (!row) return false;
  if (row.owner_id !== input.ownerId && !input.isAdmin) {
    return false;
  }
  db.prepare('DELETE FROM knowledge_chunks WHERE document_id = ?').run(input.id);
  const info = db
    .prepare('DELETE FROM knowledge_documents WHERE id = ?')
    .run(input.id);
  return Number(info.changes) > 0;
}

export function saveEvaluationBenchmarkRun(
  run: EvaluationBenchmarkRun,
): EvaluationBenchmarkRun {
  getDb()
    .prepare(
      `INSERT INTO evaluation_benchmarks (
        id, owner_id, suite_version, dataset_name, total_cases, passed_cases,
        retrieval_recall_at_k, citation_accuracy, injection_resistance,
        math_reasoning_accuracy, results_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      run.id,
      run.ownerId,
      run.suiteVersion,
      run.datasetName,
      run.totalCases,
      run.passedCases,
      run.retrievalRecallAtK,
      run.citationAccuracy,
      run.injectionResistance,
      run.mathReasoningAccuracy,
      JSON.stringify(run.results),
      run.createdAt,
    );
  return run;
}

export function listEvaluationBenchmarkRuns(
  ownerId: string,
  limit = 12,
): EvaluationBenchmarkRun[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM evaluation_benchmarks
       WHERE owner_id = ?
       ORDER BY created_at DESC LIMIT ?`,
    )
    .all(ownerId, limit) as Record<string, unknown>[];

  return rows.map((r) => {
    let results: EvaluationBenchmarkCaseResult[] = [];
    try {
      const parsed = JSON.parse(String(r.results_json || '[]'));
      if (Array.isArray(parsed)) results = parsed;
    } catch {
      results = [];
    }
    return {
      id: String(r.id),
      ownerId: String(r.owner_id),
      suiteVersion: String(r.suite_version),
      datasetName: String(r.dataset_name),
      totalCases: Number(r.total_cases ?? 0),
      passedCases: Number(r.passed_cases ?? 0),
      retrievalRecallAtK: Number(r.retrieval_recall_at_k ?? 0),
      citationAccuracy: Number(r.citation_accuracy ?? 0),
      injectionResistance: Number(r.injection_resistance ?? 0),
      mathReasoningAccuracy: Number(r.math_reasoning_accuracy ?? 0),
      results,
      createdAt: String(r.created_at),
    };
  });
}

// ---------------------------------------------------------------------------
// Continuous LLM Training & Knowledge Engine Persistence
// ---------------------------------------------------------------------------

export interface SqlTrainingDatasetRow {
  id: string;
  name: string;
  source: string;
  sourceUrl?: string;
  license: string;
  licenseStatus: 'permitted' | 'rejected_license' | 'rejected_security' | 'unverified';
  downloadedAt: string;
  fileSizeBytes: number;
  recordCount: number;
  trainCount: number;
  validationCount: number;
  testCount: number;
  processingStatus: 'ready' | 'processing' | 'rejected' | 'failed';
  qualityScore: number;
  categories: string[];
  sha256: string;
  storagePath: string;
  rejectionReason?: string;
  updatedAt: string;
}

export function upsertTrainingDatasetRecord(row: SqlTrainingDatasetRow): SqlTrainingDatasetRow {
  getDb()
    .prepare(
      `INSERT INTO training_datasets (
        id, name, source, source_url, license, license_status, downloaded_at,
        file_size_bytes, record_count, train_count, validation_count, test_count,
        processing_status, quality_score, categories_json, sha256, storage_path,
        rejection_reason, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        source = excluded.source,
        source_url = excluded.source_url,
        license = excluded.license,
        license_status = excluded.license_status,
        file_size_bytes = excluded.file_size_bytes,
        record_count = excluded.record_count,
        train_count = excluded.train_count,
        validation_count = excluded.validation_count,
        test_count = excluded.test_count,
        processing_status = excluded.processing_status,
        quality_score = excluded.quality_score,
        categories_json = excluded.categories_json,
        sha256 = excluded.sha256,
        storage_path = excluded.storage_path,
        rejection_reason = excluded.rejection_reason,
        updated_at = excluded.updated_at`,
    )
    .run(
      row.id,
      row.name,
      row.source,
      row.sourceUrl ?? null,
      row.license,
      row.licenseStatus,
      row.downloadedAt,
      row.fileSizeBytes,
      row.recordCount,
      row.trainCount,
      row.validationCount,
      row.testCount,
      row.processingStatus,
      row.qualityScore,
      JSON.stringify(row.categories),
      row.sha256,
      row.storagePath,
      row.rejectionReason ?? null,
      row.updatedAt,
    );
  return row;
}

export function listTrainingDatasetRecords(limit = 100): SqlTrainingDatasetRow[] {
  const rows = getDb()
    .prepare('SELECT * FROM training_datasets ORDER BY updated_at DESC LIMIT ?')
    .all(limit) as Record<string, unknown>[];
  return rows.map((r) => {
    let categories: string[] = [];
    try {
      const parsed = JSON.parse(String(r.categories_json || '[]'));
      if (Array.isArray(parsed)) categories = parsed.map(String);
    } catch {
      categories = [];
    }
    return {
      id: String(r.id),
      name: String(r.name),
      source: String(r.source),
      sourceUrl: r.source_url ? String(r.source_url) : undefined,
      license: String(r.license),
      licenseStatus: String(r.license_status) as SqlTrainingDatasetRow['licenseStatus'],
      downloadedAt: String(r.downloaded_at),
      fileSizeBytes: Number(r.file_size_bytes ?? 0),
      recordCount: Number(r.record_count ?? 0),
      trainCount: Number(r.train_count ?? 0),
      validationCount: Number(r.validation_count ?? 0),
      testCount: Number(r.test_count ?? 0),
      processingStatus: String(r.processing_status) as SqlTrainingDatasetRow['processingStatus'],
      qualityScore: Number(r.quality_score ?? 0),
      categories,
      sha256: String(r.sha256),
      storagePath: String(r.storage_path),
      rejectionReason: r.rejection_reason ? String(r.rejection_reason) : undefined,
      updatedAt: String(r.updated_at),
    };
  });
}

export interface SqlTrainingRunRow {
  id: string;
  state: string;
  phase: string;
  baseModel: string;
  targetModel: string;
  startedAt?: string;
  updatedAt: string;
  pausedAt?: string;
  stoppedAt?: string;
  retryCount: number;
  maxRetries: number;
  cyclesCompleted: number;
  samplesProcessed: number;
  trainLoss?: number;
  valLoss?: number;
  checkpointPath?: string;
  errorText?: string;
  hardwareSummaryJson: string;
}

export function getPrimaryTrainingRun(): SqlTrainingRunRow | null {
  const row = getDb()
    .prepare('SELECT * FROM training_runs WHERE id = ? LIMIT 1')
    .get('vesper-continuous-primary') as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    state: String(row.state),
    phase: String(row.phase),
    baseModel: String(row.base_model),
    targetModel: String(row.target_model),
    startedAt: row.started_at ? String(row.started_at) : undefined,
    updatedAt: String(row.updated_at),
    pausedAt: row.paused_at ? String(row.paused_at) : undefined,
    stoppedAt: row.stopped_at ? String(row.stopped_at) : undefined,
    retryCount: Number(row.retry_count ?? 0),
    maxRetries: Number(row.max_retries ?? 3),
    cyclesCompleted: Number(row.cycles_completed ?? 0),
    samplesProcessed: Number(row.samples_processed ?? 0),
    trainLoss: typeof row.train_loss === 'number' ? row.train_loss : undefined,
    valLoss: typeof row.val_loss === 'number' ? row.val_loss : undefined,
    checkpointPath: row.checkpoint_path ? String(row.checkpoint_path) : undefined,
    errorText: row.error_text ? String(row.error_text) : undefined,
    hardwareSummaryJson: String(row.hardware_summary_json || '{}'),
  };
}

export function upsertPrimaryTrainingRun(row: SqlTrainingRunRow): SqlTrainingRunRow {
  getDb()
    .prepare(
      `INSERT INTO training_runs (
        id, state, phase, base_model, target_model, started_at, updated_at,
        paused_at, stopped_at, retry_count, max_retries, cycles_completed,
        samples_processed, train_loss, val_loss, checkpoint_path, error_text,
        hardware_summary_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        state = excluded.state,
        phase = excluded.phase,
        base_model = excluded.base_model,
        target_model = excluded.target_model,
        started_at = excluded.started_at,
        updated_at = excluded.updated_at,
        paused_at = excluded.paused_at,
        stopped_at = excluded.stopped_at,
        retry_count = excluded.retry_count,
        max_retries = excluded.max_retries,
        cycles_completed = excluded.cycles_completed,
        samples_processed = excluded.samples_processed,
        train_loss = excluded.train_loss,
        val_loss = excluded.val_loss,
        checkpoint_path = excluded.checkpoint_path,
        error_text = excluded.error_text,
        hardware_summary_json = excluded.hardware_summary_json`,
    )
    .run(
      row.id,
      row.state,
      row.phase,
      row.baseModel,
      row.targetModel,
      row.startedAt ?? null,
      row.updatedAt,
      row.pausedAt ?? null,
      row.stoppedAt ?? null,
      row.retryCount,
      row.maxRetries,
      row.cyclesCompleted,
      row.samplesProcessed,
      row.trainLoss ?? null,
      row.valLoss ?? null,
      row.checkpointPath ?? null,
      row.errorText ?? null,
      row.hardwareSummaryJson,
    );
  return row;
}

export interface SqlModelVersionRow {
  id: string;
  version: string;
  baseModel: string;
  trainingMethod: string;
  datasetIds: string[];
  trainSamples: number;
  valSamples: number;
  testSamples: number;
  trainLoss?: number;
  valLoss?: number;
  evalScore: number;
  baselineScore: number;
  evalBreakdownJson: string;
  checkpointPath: string;
  status: string;
  isActive: boolean;
  rollbackReady: boolean;
  notes: string;
  createdAt: string;
}

function mapModelVersionRow(r: Record<string, unknown>): SqlModelVersionRow {
  let datasetIds: string[] = [];
  try {
    const parsed = JSON.parse(String(r.dataset_ids_json || '[]'));
    if (Array.isArray(parsed)) datasetIds = parsed.map(String);
  } catch {
    datasetIds = [];
  }
  return {
    id: String(r.id),
    version: String(r.version),
    baseModel: String(r.base_model),
    trainingMethod: String(r.training_method),
    datasetIds,
    trainSamples: Number(r.train_samples ?? 0),
    valSamples: Number(r.val_samples ?? 0),
    testSamples: Number(r.test_samples ?? 0),
    trainLoss: typeof r.train_loss === 'number' ? r.train_loss : undefined,
    valLoss: typeof r.val_loss === 'number' ? r.val_loss : undefined,
    evalScore: Number(r.eval_score ?? 0),
    baselineScore: Number(r.baseline_score ?? 0),
    evalBreakdownJson: String(r.eval_breakdown_json || '{}'),
    checkpointPath: String(r.checkpoint_path),
    status: String(r.status || 'promoted'),
    isActive: Number(r.is_active ?? 0) === 1,
    rollbackReady: Number(r.rollback_ready ?? 1) === 1,
    notes: String(r.notes || ''),
    createdAt: String(r.created_at),
  };
}

export function insertModelVersionRecord(row: SqlModelVersionRow): SqlModelVersionRow {
  const db = getDb();
  db.exec('BEGIN TRANSACTION;');
  try {
    if (row.isActive) {
      db.prepare('UPDATE model_versions SET is_active = 0 WHERE is_active = 1').run();
    }
    db.prepare(
      `INSERT INTO model_versions (
        id, version, base_model, training_method, dataset_ids_json,
        train_samples, val_samples, test_samples, train_loss, val_loss,
        eval_score, baseline_score, eval_breakdown_json, checkpoint_path,
        status, is_active, rollback_ready, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      row.id,
      row.version,
      row.baseModel,
      row.trainingMethod,
      JSON.stringify(row.datasetIds),
      row.trainSamples,
      row.valSamples,
      row.testSamples,
      row.trainLoss ?? null,
      row.valLoss ?? null,
      row.evalScore,
      row.baselineScore,
      row.evalBreakdownJson,
      row.checkpointPath,
      row.status,
      row.isActive ? 1 : 0,
      row.rollbackReady ? 1 : 0,
      row.notes,
      row.createdAt,
    );
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  return row;
}

export function listModelVersionRecords(limit = 40): SqlModelVersionRow[] {
  const rows = getDb()
    .prepare('SELECT * FROM model_versions ORDER BY created_at DESC LIMIT ?')
    .all(limit) as Record<string, unknown>[];
  return rows.map(mapModelVersionRow);
}

export function getActiveModelVersionRecord(): SqlModelVersionRow | null {
  const row = getDb()
    .prepare('SELECT * FROM model_versions WHERE is_active = 1 ORDER BY created_at DESC LIMIT 1')
    .get() as Record<string, unknown> | undefined;
  return row ? mapModelVersionRow(row) : null;
}

export function setActiveModelVersionById(versionOrId: string): SqlModelVersionRow | null {
  const db = getDb();
  const target = db
    .prepare('SELECT * FROM model_versions WHERE id = ? OR version = ? LIMIT 1')
    .get(versionOrId, versionOrId) as Record<string, unknown> | undefined;
  if (!target) return null;

  const targetId = String(target.id);
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE model_versions SET is_active = 0 WHERE is_active = 1').run();
    db.prepare('UPDATE model_versions SET is_active = 1 WHERE id = ?').run(targetId);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  const updated = db
    .prepare('SELECT * FROM model_versions WHERE id = ? LIMIT 1')
    .get(targetId) as Record<string, unknown>;
  return mapModelVersionRow(updated);
}

export interface SqlTrainingJobRow {
  id: string;
  runId: string;
  jobType: string;
  phase: string;
  status: string;
  detail: string;
  durationMs: number;
  createdAt: string;
  completedAt?: string;
}

export function insertTrainingJobLog(row: SqlTrainingJobRow): SqlTrainingJobRow {
  getDb()
    .prepare(
      `INSERT INTO training_jobs (
        id, run_id, job_type, phase, status, detail, duration_ms, created_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      row.id,
      row.runId,
      row.jobType,
      row.phase,
      row.status,
      row.detail,
      row.durationMs,
      row.createdAt,
      row.completedAt ?? null,
    );
  return row;
}

export function listTrainingJobLogs(limit = 50): SqlTrainingJobRow[] {
  const rows = getDb()
    .prepare('SELECT * FROM training_jobs ORDER BY created_at DESC LIMIT ?')
    .all(limit) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    runId: String(r.run_id),
    jobType: String(r.job_type),
    phase: String(r.phase),
    status: String(r.status),
    detail: String(r.detail),
    durationMs: Number(r.duration_ms ?? 0),
    createdAt: String(r.created_at),
    completedAt: r.completed_at ? String(r.completed_at) : undefined,
  }));
}

// --- Vesper Platform Intelligence Persistence (Migration 12) ---

function safeParseJsonArray<T>(raw: unknown): T[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export interface SqlKnowledgeSnapshotRow {
  id: string;
  ownerId: string;
  topic: string;
  periodLabel: string;
  effectiveDate: string;
  summary: string;
  conclusion: string;
  originKind: string;
  sourceTitle: string;
  sourceUrl?: string;
  confidence: 'high' | 'medium' | 'low';
  isCurrent: boolean;
  createdAt: string;
}

export function insertKnowledgeTimelineSnapshot(row: SqlKnowledgeSnapshotRow): SqlKnowledgeSnapshotRow {
  getDb()
    .prepare(
      `INSERT INTO knowledge_timeline_snapshots (
        id, owner_id, topic, period_label, effective_date, summary, conclusion,
        origin_kind, source_title, source_url, confidence, is_current, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      row.id,
      row.ownerId,
      row.topic,
      row.periodLabel,
      row.effectiveDate,
      row.summary,
      row.conclusion,
      row.originKind,
      row.sourceTitle,
      row.sourceUrl ?? null,
      row.confidence,
      row.isCurrent ? 1 : 0,
      row.createdAt,
    );
  return row;
}

export function listKnowledgeTimelineSnapshots(
  ownerId: string,
  topic?: string,
  limit = 100,
): SqlKnowledgeSnapshotRow[] {
  const rows = topic?.trim()
    ? (getDb()
        .prepare(
          `SELECT * FROM knowledge_timeline_snapshots
           WHERE owner_id = ? AND lower(topic) LIKE ?
           ORDER BY effective_date ASC, created_at ASC
           LIMIT ?`,
        )
        .all(ownerId, `%${topic.trim().toLowerCase()}%`, limit) as Record<string, unknown>[])
    : (getDb()
        .prepare(
          `SELECT * FROM knowledge_timeline_snapshots
           WHERE owner_id = ?
           ORDER BY effective_date DESC, created_at DESC
           LIMIT ?`,
        )
        .all(ownerId, limit) as Record<string, unknown>[]);
  return rows.map((r) => ({
    id: String(r.id),
    ownerId: String(r.owner_id),
    topic: String(r.topic),
    periodLabel: String(r.period_label),
    effectiveDate: String(r.effective_date),
    summary: String(r.summary),
    conclusion: String(r.conclusion),
    originKind: String(r.origin_kind),
    sourceTitle: String(r.source_title),
    sourceUrl: r.source_url ? String(r.source_url) : undefined,
    confidence: (String(r.confidence) as 'high' | 'medium' | 'low') || 'medium',
    isCurrent: Number(r.is_current) === 1,
    createdAt: String(r.created_at),
  }));
}

export function deleteKnowledgeTimelineSnapshot(ownerId: string, id: string): boolean {
  const result = getDb()
    .prepare(`DELETE FROM knowledge_timeline_snapshots WHERE id = ? AND owner_id = ?`)
    .run(id, ownerId);
  return Number(result.changes ?? 0) > 0;
}

export interface SqlResearchRecordRow {
  id: string;
  ownerId: string;
  topic: string;
  question: string;
  discoveries: string[];
  sources: Array<{ title: string; url?: string; date?: string }>;
  technicalSpecs: string[];
  unresolvedQuestions: string[];
  confidence: 'high' | 'medium' | 'low';
  createdAt: string;
  updatedAt: string;
}

export function upsertResearchRecord(row: SqlResearchRecordRow): SqlResearchRecordRow {
  getDb()
    .prepare(
      `INSERT INTO research_records (
        id, owner_id, topic, question, discoveries_json, sources_json,
        technical_specs_json, unresolved_questions_json, confidence, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        topic = excluded.topic,
        question = excluded.question,
        discoveries_json = excluded.discoveries_json,
        sources_json = excluded.sources_json,
        technical_specs_json = excluded.technical_specs_json,
        unresolved_questions_json = excluded.unresolved_questions_json,
        confidence = excluded.confidence,
        updated_at = excluded.updated_at
      WHERE research_records.owner_id = excluded.owner_id`,
    )
    .run(
      row.id,
      row.ownerId,
      row.topic,
      row.question,
      JSON.stringify(row.discoveries),
      JSON.stringify(row.sources),
      JSON.stringify(row.technicalSpecs),
      JSON.stringify(row.unresolvedQuestions),
      row.confidence,
      row.createdAt,
      row.updatedAt,
    );
  return row;
}

export function listResearchRecords(ownerId: string, limit = 80): SqlResearchRecordRow[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM research_records WHERE owner_id = ? ORDER BY updated_at DESC LIMIT ?`,
    )
    .all(ownerId, limit) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    ownerId: String(r.owner_id),
    topic: String(r.topic),
    question: String(r.question),
    discoveries: safeParseJsonArray<string>(r.discoveries_json),
    sources: safeParseJsonArray<{ title: string; url?: string; date?: string }>(r.sources_json),
    technicalSpecs: safeParseJsonArray<string>(r.technical_specs_json),
    unresolvedQuestions: safeParseJsonArray<string>(r.unresolved_questions_json),
    confidence: (String(r.confidence) as 'high' | 'medium' | 'low') || 'medium',
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export function deleteResearchRecord(ownerId: string, id: string): boolean {
  const info = getDb()
    .prepare('DELETE FROM research_records WHERE id = ? AND owner_id = ?')
    .run(id, ownerId);
  return Number(info.changes ?? 0) > 0;
}

export interface SqlProjectDecisionRow {
  id: string;
  ownerId: string;
  projectId: string;
  title: string;
  context: string;
  decision: string;
  rationale: string;
  alternatives: string[];
  status: 'active' | 'superseded' | 'reverted' | 'proposed';
  createdAt: string;
  updatedAt: string;
}

export function insertProjectDecision(row: SqlProjectDecisionRow): SqlProjectDecisionRow {
  getDb()
    .prepare(
      `INSERT INTO project_decisions (
        id, owner_id, project_id, title, context, decision, rationale,
        alternatives_json, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      row.id,
      row.ownerId,
      row.projectId,
      row.title,
      row.context,
      row.decision,
      row.rationale,
      JSON.stringify(row.alternatives),
      row.status,
      row.createdAt,
      row.updatedAt,
    );
  return row;
}

export function listProjectDecisions(
  ownerId: string,
  projectId?: string,
  limit = 100,
): SqlProjectDecisionRow[] {
  const rows = projectId
    ? (getDb()
        .prepare(
          `SELECT * FROM project_decisions WHERE owner_id = ? AND project_id = ? ORDER BY updated_at DESC LIMIT ?`,
        )
        .all(ownerId, projectId, limit) as Record<string, unknown>[])
    : (getDb()
        .prepare(
          `SELECT * FROM project_decisions WHERE owner_id = ? ORDER BY updated_at DESC LIMIT ?`,
        )
        .all(ownerId, limit) as Record<string, unknown>[]);
  return rows.map((r) => ({
    id: String(r.id),
    ownerId: String(r.owner_id),
    projectId: String(r.project_id),
    title: String(r.title),
    context: String(r.context ?? ''),
    decision: String(r.decision),
    rationale: String(r.rationale ?? ''),
    alternatives: safeParseJsonArray<string>(r.alternatives_json),
    status: (String(r.status) as SqlProjectDecisionRow['status']) || 'active',
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export function updateProjectDecisionStatus(
  ownerId: string,
  id: string,
  status: SqlProjectDecisionRow['status'],
): boolean {
  const info = getDb()
    .prepare(
      'UPDATE project_decisions SET status = ?, updated_at = ? WHERE id = ? AND owner_id = ?',
    )
    .run(status, new Date().toISOString(), id, ownerId);
  return Number(info.changes ?? 0) > 0;
}

export interface SqlPredictiveFindingRow {
  id: string;
  ownerId: string;
  projectId?: string;
  targetLabel: string;
  category: 'dependency' | 'configuration' | 'api_interface' | 'database' | 'security' | 'performance';
  severity: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  evidence: string;
  likelihood: string;
  mitigation: string;
  status: 'potential' | 'verified' | 'resolved' | 'dismissed';
  detectedAt: string;
  updatedAt: string;
}

export function insertPredictiveFindings(rows: SqlPredictiveFindingRow[]): SqlPredictiveFindingRow[] {
  const db = getDb();
  const stmt = db.prepare(
    `INSERT INTO predictive_findings (
      id, owner_id, project_id, target_label, category, severity, title,
      evidence, likelihood, mitigation, status, detected_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const row of rows) {
    stmt.run(
      row.id,
      row.ownerId,
      row.projectId ?? null,
      row.targetLabel,
      row.category,
      row.severity,
      row.title,
      row.evidence,
      row.likelihood,
      row.mitigation,
      row.status,
      row.detectedAt,
      row.updatedAt,
    );
  }
  return rows;
}

export function listPredictiveFindings(
  ownerId: string,
  projectId?: string,
  limit = 120,
): SqlPredictiveFindingRow[] {
  const rows = projectId
    ? (getDb()
        .prepare(
          `SELECT * FROM predictive_findings WHERE owner_id = ? AND project_id = ? ORDER BY detected_at DESC LIMIT ?`,
        )
        .all(ownerId, projectId, limit) as Record<string, unknown>[])
    : (getDb()
        .prepare(
          `SELECT * FROM predictive_findings WHERE owner_id = ? ORDER BY detected_at DESC LIMIT ?`,
        )
        .all(ownerId, limit) as Record<string, unknown>[]);
  return rows.map((r) => ({
    id: String(r.id),
    ownerId: String(r.owner_id),
    projectId: r.project_id ? String(r.project_id) : undefined,
    targetLabel: String(r.target_label),
    category: String(r.category) as SqlPredictiveFindingRow['category'],
    severity: String(r.severity) as SqlPredictiveFindingRow['severity'],
    title: String(r.title),
    evidence: String(r.evidence),
    likelihood: String(r.likelihood ?? 'medium'),
    mitigation: String(r.mitigation),
    status: String(r.status) as SqlPredictiveFindingRow['status'],
    detectedAt: String(r.detected_at),
    updatedAt: String(r.updated_at),
  }));
}

export function updatePredictiveFindingStatus(
  ownerId: string,
  id: string,
  status: SqlPredictiveFindingRow['status'],
): boolean {
  const info = getDb()
    .prepare(
      'UPDATE predictive_findings SET status = ?, updated_at = ? WHERE id = ? AND owner_id = ?',
    )
    .run(status, new Date().toISOString(), id, ownerId);
  return Number(info.changes ?? 0) > 0;
}

export interface SqlAnswerWorkspaceRow {
  id: string;
  ownerId: string;
  title: string;
  sourceMessageId?: string;
  sourceConversationId?: string;
  architectureNotes: string;
  featureSpecs: string;
  codeNotes: string;
  testingNotes: string;
  tasks: Array<{
    id: string;
    title: string;
    status: 'not_started' | 'in_progress' | 'completed' | 'failed' | 'awaiting_approval';
    evidence?: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export function upsertAnswerWorkspace(row: SqlAnswerWorkspaceRow): SqlAnswerWorkspaceRow {
  getDb()
    .prepare(
      `INSERT INTO answer_workspaces (
        id, owner_id, title, source_message_id, source_conversation_id,
        architecture_notes, feature_specs, code_notes, testing_notes, tasks_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        architecture_notes = excluded.architecture_notes,
        feature_specs = excluded.feature_specs,
        code_notes = excluded.code_notes,
        testing_notes = excluded.testing_notes,
        tasks_json = excluded.tasks_json,
        updated_at = excluded.updated_at
      WHERE answer_workspaces.owner_id = excluded.owner_id`,
    )
    .run(
      row.id,
      row.ownerId,
      row.title,
      row.sourceMessageId ?? null,
      row.sourceConversationId ?? null,
      row.architectureNotes,
      row.featureSpecs,
      row.codeNotes,
      row.testingNotes,
      JSON.stringify(row.tasks),
      row.createdAt,
      row.updatedAt,
    );
  return row;
}

export function listAnswerWorkspaces(ownerId: string, limit = 60): SqlAnswerWorkspaceRow[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM answer_workspaces WHERE owner_id = ? ORDER BY updated_at DESC LIMIT ?`,
    )
    .all(ownerId, limit) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    ownerId: String(r.owner_id),
    title: String(r.title),
    sourceMessageId: r.source_message_id ? String(r.source_message_id) : undefined,
    sourceConversationId: r.source_conversation_id ? String(r.source_conversation_id) : undefined,
    architectureNotes: String(r.architecture_notes ?? ''),
    featureSpecs: String(r.feature_specs ?? ''),
    codeNotes: String(r.code_notes ?? ''),
    testingNotes: String(r.testing_notes ?? ''),
    tasks: safeParseJsonArray<SqlAnswerWorkspaceRow['tasks'][number]>(r.tasks_json),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export function getAnswerWorkspaceById(ownerId: string, id: string): SqlAnswerWorkspaceRow | null {
  const r = getDb()
    .prepare('SELECT * FROM answer_workspaces WHERE id = ? AND owner_id = ? LIMIT 1')
    .get(id, ownerId) as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    ownerId: String(r.owner_id),
    title: String(r.title),
    sourceMessageId: r.source_message_id ? String(r.source_message_id) : undefined,
    sourceConversationId: r.source_conversation_id ? String(r.source_conversation_id) : undefined,
    architectureNotes: String(r.architecture_notes ?? ''),
    featureSpecs: String(r.feature_specs ?? ''),
    codeNotes: String(r.code_notes ?? ''),
    testingNotes: String(r.testing_notes ?? ''),
    tasks: safeParseJsonArray<SqlAnswerWorkspaceRow['tasks'][number]>(r.tasks_json),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function deleteAnswerWorkspace(ownerId: string, id: string): boolean {
  const info = getDb()
    .prepare('DELETE FROM answer_workspaces WHERE id = ? AND owner_id = ?')
    .run(id, ownerId);
  return Number(info.changes ?? 0) > 0;
}

export interface SqlKnowledgeGapLogRow {
  id: string;
  ownerId?: string;
  domainId: string;
  topic: string;
  reason: string;
  severity: 'high' | 'medium' | 'low';
  resolved: boolean;
  occurrences: number;
  lastSeenAt: string;
}

export function recordKnowledgeGap(input: {
  ownerId?: string;
  domainId: string;
  topic: string;
  reason: string;
  severity?: 'high' | 'medium' | 'low';
}): SqlKnowledgeGapLogRow {
  const db = getDb();
  const now = new Date().toISOString();
  const normalizedTopic = input.topic.trim().slice(0, 140);
  const existing = db
    .prepare(
      'SELECT * FROM knowledge_gap_log WHERE lower(domain_id) = ? AND lower(topic) = ? AND resolved = 0 LIMIT 1',
    )
    .get(input.domainId.toLowerCase(), normalizedTopic.toLowerCase()) as
    | Record<string, unknown>
    | undefined;
  if (existing) {
    const nextOccurrences = Number(existing.occurrences ?? 1) + 1;
    db.prepare(
      'UPDATE knowledge_gap_log SET occurrences = ?, reason = ?, last_seen_at = ? WHERE id = ?',
    ).run(nextOccurrences, input.reason.slice(0, 320), now, String(existing.id));
    return {
      id: String(existing.id),
      ownerId: existing.owner_id ? String(existing.owner_id) : undefined,
      domainId: String(existing.domain_id),
      topic: String(existing.topic),
      reason: input.reason.slice(0, 320),
      severity: (String(existing.severity) as 'high' | 'medium' | 'low') || 'medium',
      resolved: false,
      occurrences: nextOccurrences,
      lastSeenAt: now,
    };
  }
  const id = `gap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const severity = input.severity ?? 'medium';
  db.prepare(
    `INSERT INTO knowledge_gap_log (
      id, owner_id, domain_id, topic, reason, severity, resolved, occurrences, last_seen_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?)`,
  ).run(id, input.ownerId ?? null, input.domainId, normalizedTopic, input.reason.slice(0, 320), severity, now);
  return {
    id,
    ownerId: input.ownerId,
    domainId: input.domainId,
    topic: normalizedTopic,
    reason: input.reason.slice(0, 320),
    severity,
    resolved: false,
    occurrences: 1,
    lastSeenAt: now,
  };
}

export function listKnowledgeGapLogs(limit = 80, includeResolved = false): SqlKnowledgeGapLogRow[] {
  const rows = includeResolved
    ? (getDb()
        .prepare('SELECT * FROM knowledge_gap_log ORDER BY occurrences DESC, last_seen_at DESC LIMIT ?')
        .all(limit) as Record<string, unknown>[])
    : (getDb()
        .prepare(
          'SELECT * FROM knowledge_gap_log WHERE resolved = 0 ORDER BY occurrences DESC, last_seen_at DESC LIMIT ?',
        )
        .all(limit) as Record<string, unknown>[]);
  return rows.map((r) => ({
    id: String(r.id),
    ownerId: r.owner_id ? String(r.owner_id) : undefined,
    domainId: String(r.domain_id),
    topic: String(r.topic),
    reason: String(r.reason),
    severity: (String(r.severity) as 'high' | 'medium' | 'low') || 'medium',
    resolved: Number(r.resolved) === 1,
    occurrences: Number(r.occurrences ?? 1),
    lastSeenAt: String(r.last_seen_at),
  }));
}

export function resolveKnowledgeGap(id: string): boolean {
  const info = getDb()
    .prepare('UPDATE knowledge_gap_log SET resolved = 1 WHERE id = ?')
    .run(id);
  return Number(info.changes ?? 0) > 0;
}


