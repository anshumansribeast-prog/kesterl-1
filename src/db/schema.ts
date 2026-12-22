import {
  boolean,
  index,
  integer,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Users & Accounts
export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    uid: text('uid').unique(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    passwordHash: text('password_hash'),
    role: text('role').notNull().default('user'),
    adminTier: text('admin_tier'),
    isHeadAdmin: boolean('is_head_admin').notNull().default(false),
    isGuest: boolean('is_guest').notNull().default(false),
    authProvider: text('auth_provider').notNull().default('local'),
    planTier: text('plan_tier').notNull().default('free'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('idx_users_email').on(t.email),
    index('idx_users_role').on(t.role),
  ],
);

// 2. Persistent Sessions & Revocation
export const sessions = pgTable(
  'sessions',
  {
    jti: text('jti').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    userAgent: text('user_agent'),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_sessions_user').on(t.userId),
    index('idx_sessions_expires').on(t.expiresAt),
  ],
);

// 3. Projects (Project Memory Anchor)
export const projects = pgTable(
  'projects',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    techSpecs: text('tech_specs').notNull().default(''),
    architectureDecisions: text('architecture_decisions').notNull().default(''),
    fileManifestJson: text('file_manifest_json').notNull().default('[]'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_projects_owner_updated').on(t.ownerId, t.updatedAt)],
);

// 4. Conversations & Messages
export const conversations = pgTable(
  'conversations',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    title: text('title').notNull().default('New Conversation'),
    language: text('language').notNull().default('auto'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_conversations_owner_updated').on(t.ownerId, t.updatedAt)],
);

export const messages = pgTable(
  'messages',
  {
    id: text('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    content: text('content').notNull(),
    modelUsed: text('model_used'),
    providerUsed: text('provider_used'),
    verificationStatus: text('verification_status'),
    sourcesJson: text('sources_json').notNull().default('[]'),
    latencyMs: integer('latency_ms'),
    tokenEstimate: integer('token_estimate'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_messages_conv_created').on(t.conversationId, t.createdAt),
    index('idx_messages_owner').on(t.ownerId),
  ],
);

// 5. Three-Layer Persistent AI Memory
export const memories = pgTable(
  'memories',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    conversationId: text('conversation_id'),
    memoryType: text('memory_type').notNull(), // short_term | long_term | project | user | conversational
    content: text('content').notNull(),
    tagsJson: text('tags_json').notNull().default('[]'),
    relevanceScore: real('relevance_score').notNull().default(1.0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_memories_owner_type').on(t.ownerId, t.memoryType, t.updatedAt),
    index('idx_memories_project').on(t.projectId),
  ],
);

// 6. Specialist Agents & Execution History
export const agentDefinitions = pgTable('agent_definitions', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  specialisation: text('specialisation').notNull(),
  category: text('category').notNull(),
  allowedToolsJson: text('allowed_tools_json').notNull().default('[]'),
  requiredPermission: text('required_permission').notNull().default('READ'),
  systemPrompt: text('system_prompt').notNull().default(''),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const agentExecutions = pgTable(
  'agent_executions',
  {
    id: text('id').primaryKey(),
    requestId: text('request_id').notNull(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id').notNull(),
    agentId: text('agent_id').notNull(),
    modelUsed: text('model_used').notNull(),
    providerUsed: text('provider_used').notNull().default('kestrel-native'),
    status: text('status').notNull(),
    taskDescription: text('task_description').notNull(),
    outputSummary: text('output_summary'),
    deliverable: text('deliverable'),
    toolsUsedJson: text('tools_used_json').notNull().default('[]'),
    errorText: text('error_text'),
    retries: integer('retries').notNull().default(0),
    durationMs: integer('duration_ms'),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [
    index('idx_agent_exec_owner').on(t.ownerId, t.startedAt),
    index('idx_agent_exec_status').on(t.status),
    index('idx_agent_exec_agent').on(t.agentId),
  ],
);

export const orchestratorTasks = pgTable(
  'orchestrator_tasks',
  {
    id: text('id').primaryKey(),
    parentTaskId: text('parent_task_id'),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    conversationId: text('conversation_id').notNull(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    assignedAgentId: text('assigned_agent_id').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    priority: text('priority').notNull().default('normal'),
    dependenciesJson: text('dependencies_json').notNull().default('[]'),
    status: text('status').notNull(),
    expectedDeliverables: text('expected_deliverables').notNull(),
    actualDeliverables: text('actual_deliverables'),
    errorText: text('error_text'),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [
    index('idx_orch_tasks_owner').on(t.ownerId, t.startedAt),
    index('idx_orch_tasks_status').on(t.status),
  ],
);

// 7. Knowledge Base Documents & Uploaded Files
export const knowledgeDocuments = pgTable(
  'knowledge_documents',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    sourceType: text('source_type').notNull().default('manual_note'),
    category: text('category').notNull().default('general'),
    content: text('content').notNull(),
    chunksCount: integer('chunks_count').notNull().default(1),
    reviewStatus: text('review_status').notNull().default('approved'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_kdocs_pg_owner').on(t.ownerId, t.updatedAt)],
);

export const uploadedFiles = pgTable(
  'uploaded_files',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    originalName: text('original_name').notNull(),
    storedName: text('stored_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    storagePath: text('storage_path').notNull(),
    extractedText: text('extracted_text').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_uploads_owner').on(t.ownerId, t.createdAt)],
);

// 8. Model Provider Configurations (Encrypted API Keys) & Usage Logs
export const modelProviderConfigs = pgTable(
  'model_provider_configs',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id').references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    displayName: text('display_name').notNull(),
    baseUrl: text('base_url'),
    defaultModel: text('default_model').notNull(),
    fallbackModel: text('fallback_model'),
    encryptedApiKey: text('encrypted_api_key'),
    isEnabled: boolean('is_enabled').notNull().default(true),
    timeoutMs: integer('timeout_ms').notNull().default(15000),
    lastTestStatus: text('last_test_status'),
    lastTestLatencyMs: integer('last_test_latency_ms'),
    lastTestedAt: timestamp('last_tested_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_model_cfg_provider').on(t.provider),
    index('idx_model_cfg_owner').on(t.ownerId),
  ],
);

export const modelUsageLogs = pgTable(
  'model_usage_logs',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id'),
    provider: text('provider').notNull(),
    modelId: text('model_id').notNull(),
    taskType: text('task_type').notNull(),
    latencyMs: integer('latency_ms').notNull(),
    promptTokens: integer('prompt_tokens').notNull().default(0),
    completionTokens: integer('completion_tokens').notNull().default(0),
    totalTokens: integer('total_tokens').notNull().default(0),
    success: boolean('success').notNull(),
    errorText: text('error_text'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_model_usage_created').on(t.createdAt),
    index('idx_model_usage_provider').on(t.provider, t.success),
  ],
);

// 9. Tool Execution Audit Logs & Approval Gates
export const toolAuditLogs = pgTable(
  'tool_audit_logs',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id').notNull(),
    conversationId: text('conversation_id').notNull(),
    agentInstanceId: text('agent_instance_id'),
    toolId: text('tool_id').notNull(),
    permissionLevel: text('permission_level').notNull(),
    actionSummary: text('action_summary').notNull(),
    status: text('status').notNull(),
    inputJson: text('input_json').notNull().default('{}'),
    outputSummary: text('output_summary'),
    errorText: text('error_text'),
    durationMs: integer('duration_ms').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_tool_audit_pg_owner').on(t.ownerId, t.createdAt),
    index('idx_tool_audit_pg_tool').on(t.toolId),
  ],
);

export const approvalRequests = pgTable(
  'approval_requests',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id').notNull(),
    conversationId: text('conversation_id').notNull(),
    agentInstanceId: text('agent_instance_id'),
    toolId: text('tool_id').notNull(),
    permissionLevel: text('permission_level').notNull(),
    title: text('title').notNull(),
    actionSummary: text('action_summary').notNull(),
    targetResource: text('target_resource').notNull(),
    payloadPreview: text('payload_preview').notNull(),
    status: text('status').notNull().default('pending'),
    decisionNote: text('decision_note'),
    decidedBy: text('decided_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  (t) => [index('idx_approvals_pg_owner_status').on(t.ownerId, t.status)],
);

// 10. System Settings, Structured Logs & Verified Facts
export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  valueJson: text('value_json').notNull(),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const systemLogs = pgTable(
  'system_logs',
  {
    id: text('id').primaryKey(),
    level: text('level').notNull(), // info | warn | error
    source: text('source').notNull(),
    message: text('message').notNull(),
    metadataJson: text('metadata_json').notNull().default('{}'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_syslog_level_created').on(t.level, t.createdAt),
    index('idx_syslog_source').on(t.source),
  ],
);

export const verifiedFacts = pgTable(
  'verified_facts',
  {
    id: text('id').primaryKey(),
    topic: text('topic').notNull(),
    category: text('category').notNull(),
    summary: text('summary').notNull(),
    sourceUrlsJson: text('source_urls_json').notNull().default('[]'),
    sourceTitlesJson: text('source_titles_json').notNull().default('[]'),
    confidence: real('confidence').notNull().default(0.9),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_verified_facts_category').on(t.category)],
);

// 11. Persistent Per-User Voice Settings & Encrypted Voice Provider Configs
export const voiceSettings = pgTable('voice_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull().default('gemini'),
  voiceId: text('voice_id').notNull().default('Zephyr'),
  language: text('language').notNull().default('auto'),
  autoDetectLanguage: boolean('auto_detect_language').notNull().default(true),
  speakingSpeed: real('speaking_speed').notNull().default(1.0),
  pitch: real('pitch').notNull().default(1.0),
  voiceEnabled: boolean('voice_enabled').notNull().default(true),
  micDeviceId: text('mic_device_id').notNull().default('default'),
  bargeInEnabled: boolean('barge_in_enabled').notNull().default(true),
  vadSensitivity: real('vad_sensitivity').notNull().default(0.5),
  fallbackToBrowser: boolean('fallback_to_browser').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const voiceProviderConfigs = pgTable(
  'voice_provider_configs',
  {
    id: text('id').primaryKey(),
    provider: text('provider').notNull(),
    displayName: text('display_name').notNull(),
    encryptedApiKey: text('encrypted_api_key'),
    region: text('region'),
    defaultVoiceId: text('default_voice_id').notNull(),
    isEnabled: boolean('is_enabled').notNull().default(true),
    lastTestStatus: text('last_test_status'),
    lastTestLatencyMs: integer('last_test_latency_ms'),
    lastTestedAt: timestamp('last_tested_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_voice_cfg_provider').on(t.provider)],
);

