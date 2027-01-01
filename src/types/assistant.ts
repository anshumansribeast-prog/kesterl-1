export type WorkspaceView =
  | 'chat'
  | 'projects'
  | 'memory'
  | 'audits'
  | 'greetings'
  | 'lab'
  | 'studio'
  | 'settings'
  | 'backend'
  | 'control'
  | 'timeMachine';

export type ChatProviderUsed =
  | 'gemini'
  | 'kestrel-native'
  | 'openai'
  | 'anthropic'
  | 'groq'
  | 'openrouter'
  | 'ollama';

export type VerificationStatus =
  | 'verified_web'
  | 'verified_database'
  | 'unverified_fallback'
  | 'conversational'
  | 'website_artifact'
  | 'image_artifact'
  | 'agent_orchestrated'
  | 'approval_required'
  | 'executed_tool'
  | 'none';

export type ReasoningEffort = 'fast' | 'balanced' | 'deep';

export type ImageAspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';

export type BillingCycle = 'monthly' | 'annual';

export type PaymentMethodType = 'card' | 'upi' | 'wallet';

export type SubscriptionTierId = 'free' | 'pro' | 'max';

export interface SubscriptionPlan {
  id: SubscriptionTierId;
  name: string;
  tagline: string;
  priceMonthlyUsd: number;
  priceAnnualUsd: number;
  maxConcurrentAgents: number;
  maxDailyTasks: number;
  maxDailyMessages: number | null;
  maxDailyImages: number | null;
  maxDailyTokens?: number | null;
  maxContextTurns: number;
  allowDeepReasoning: boolean;
  allowAllAspectRatios: boolean;
  allowHdExport: boolean;
  allowWebGrounding: boolean;
  allowLiveVoice: boolean;
  features: string[];
  recommended?: boolean;
}

export interface UserSubscription {
  userId: string;
  planId: SubscriptionTierId;
  planName: string;
  priceMonthlyUsd: number;
  billingCycle?: BillingCycle;
  status: 'active' | 'cancelled';
  maxConcurrentAgents: number;
  hasStripeSubscription?: boolean;
  startedAt?: string;
  updatedAt: string;
}

export interface StripeBillingStatus {
  configured: boolean;
  mode: 'test' | 'live' | 'unconfigured';
  webhookConfigured: boolean;
  hasStripeSubscription: boolean;
  configurationIssue?: string;
}

export interface SubscriptionLedgerEntry {
  id: string;
  userId: string;
  planId: SubscriptionTierId;
  priceMonthlyUsd: number;
  billingCycle?: BillingCycle;
  amountChargedUsd?: number;
  paymentMethodLabel?: string;
  action: 'activate' | 'activated' | 'upgrade' | 'upgraded' | 'downgrade' | 'downgraded';
  note?: string;
  createdAt: string;
}

export interface PaymentMethodRecord {
  id: string;
  userId: string;
  type: PaymentMethodType;
  label: string;
  brand?: string;
  last4?: string;
  expiryMonth?: number;
  expiryYear?: number;
  upiId?: string;
  walletProvider?: 'Apple Pay' | 'Google Pay';
  holderName?: string;
  isDefault: boolean;
  createdAt: string;
}

export interface UsageQuotaStatus {
  planId: SubscriptionTierId;
  dateUtc: string;
  messagesUsed: number;
  messagesLimit: number | null;
  imagesUsed: number;
  imagesLimit: number | null;
  tokensUsed?: number;
  promptTokens?: number;
  completionTokens?: number;
  tokensLimit?: number | null;
  remainingMessages: number | null;
  remainingImages: number | null;
  remainingTokens?: number | null;
  unlimited: boolean;
  windowStartedAt?: string;
  windowResetAt?: string;
  windowDurationHours?: number;
}

export type TokenUsageCategoryKey =
  | 'conversational'
  | 'coding'
  | 'web_search'
  | 'knowledge_db'
  | 'website_builder'
  | 'media_studio'
  | 'other';

export interface TokenUsageEventRecord {
  id: string;
  category: TokenUsageCategoryKey;
  modelUsed: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  createdAt: string;
}

export interface TokenUsageHourlyBucket {
  label: string;
  startIso: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  turns: number;
}

export interface TokenUsageCategorySummary {
  key: TokenUsageCategoryKey;
  label: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  turns: number;
  sharePct: number;
}

export interface TokenUsageModelSummary {
  modelUsed: string;
  totalTokens: number;
  turns: number;
  sharePct: number;
}

export type QuotaHealthStatus = 'healthy' | 'warning' | 'critical' | 'unlimited';

export interface TokenUsageBreakdown {
  windowHours: number;
  windowStartedAt: string;
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  tokensLimit: number | null;
  remainingTokens: number | null;
  turns: number;
  avgTokensPerTurn: number;
  estimatedTurnsRemaining: number | null;
  quotaPct: number;
  status: QuotaHealthStatus;
  hourlyBuckets: TokenUsageHourlyBucket[];
  byCategory: TokenUsageCategorySummary[];
  byModel: TokenUsageModelSummary[];
  hasGranularEvents: boolean;
}

export interface ImageArtifact {
  id: string;
  prompt: string;
  title: string;
  description?: string;
  imageUrl: string;
  svgMarkup: string;
  aspectRatio: ImageAspectRatio;
  palette?: string[];
  quality: 'standard' | 'hd';
  modelUsed?: string;
  createdAt: string;
}

export type ToolPermissionLevel = 'READ' | 'WRITE' | 'EXECUTE' | 'ADMIN';

export type AgentCategory =
  | 'Leadership & Management'
  | 'Software Development'
  | 'Research & Intelligence'
  | 'Creative & Communication'
  | 'Intelligence & Learning';

export type AgentLifecycleStatus =
  | 'registered'
  | 'initialized'
  | 'assigned'
  | 'working'
  | 'waiting_dependencies'
  | 'under_review'
  | 'completed'
  | 'failed'
  | 'terminated';

export interface AgentDefinition {
  id: string;
  name: string;
  role: string;
  category: AgentCategory;
  specialisation: string;
  description: string;
  capabilities: string[];
  allowedTools: string[];
  requiredPermission: ToolPermissionLevel;
  defaultModelTier: 'fast' | 'balanced' | 'reasoning' | 'coding';
  keywords: string[];
  systemPrompt?: string;
  builtIn: boolean;
  createdAt: string;
}

export interface AgentInstance {
  id: string;
  definitionId: string;
  agentName: string;
  role: string;
  specialisation: string;
  category: AgentCategory;
  conversationId: string;
  ownerId: string;
  requestId: string;
  modelId: string;
  status: AgentLifecycleStatus;
  permissions: ToolPermissionLevel[];
  taskDescription: string;
  outputSummary?: string;
  artifacts?: string[];
  toolsUsed?: string[];
  errorText?: string;
  retries: number;
  durationMs?: number;
  startedAt: string;
  completedAt?: string;
}

export type TaskPriority = 'low' | 'normal' | 'high' | 'critical';

export interface OrchestratorTask {
  id: string;
  parentTaskId?: string | null;
  projectId?: string | null;
  conversationId: string;
  ownerId: string;
  assignedAgentId: string;
  assignedAgentName: string;
  title: string;
  description: string;
  priority: TaskPriority;
  dependencies: string[];
  status: AgentLifecycleStatus;
  expectedDeliverables: string;
  actualDeliverables?: string;
  errorText?: string;
  startedAt: string;
  completedAt?: string;
}

export type LanguageCode =
  | 'auto'
  | 'en'
  | 'hi'
  | 'hi-Latn'
  | 'es'
  | 'fr'
  | 'de'
  | 'pt'
  | 'ar'
  | 'zh'
  | 'ja'
  | 'ko'
  | 'ru'
  | 'it'
  | 'bn'
  | 'ur'
  | 'ta'
  | 'te'
  | 'mr'
  | 'gu'
  | 'pa';

export interface LanguageDefinition {
  code: Exclude<LanguageCode, 'auto'>;
  name: string;
  nativeName: string;
  bcp47: string;
  rtl?: boolean;
}

export interface DetectedLanguageResult {
  code: Exclude<LanguageCode, 'auto'>;
  name: string;
  isCodeSwitched: boolean;
  confidence: number;
  bcp47: string;
}

export type IndianVoiceProfileId =
  | 'indian-bilingual-warm'
  | 'hindi-native-fluent'
  | 'indian-english-crisp'
  | 'calm-storyteller';

export type IndianVoicePersonaId =
  | 'Kore'
  | 'Puck'
  | 'Zephyr'
  | 'Charon'
  | 'Fenrir';

export interface UserKestrelPreferences {
  userId: string;
  preferredLanguage: LanguageCode;
  autoDetectLanguage: boolean;
  voiceInputEnabled: boolean;
  voiceOutputEnabled: boolean;
  voiceProfile?: IndianVoiceProfileId;
  voicePersona?: IndianVoicePersonaId;
  voiceRate?: number;
  voicePitch?: number;
  preferredModelProvider: string;
  preferredModelId: string;
  requireApprovalForSensitiveTools: boolean;
  internetLookupEnabled?: boolean;
  updatedAt: string;
}

export type ModelTaskType =
  | 'chat'
  | 'reasoning'
  | 'website'
  | 'simple_chat'
  | 'coding'
  | 'architecture'
  | 'research'
  | 'multilingual'
  | 'multimodal'
  | 'evaluation';

export interface ModelProviderStatus {
  id: string;
  name: string;
  configured: boolean;
  healthy: boolean;
  defaultModel: string;
  models: string[];
  notes: string;
  totalCalls: number;
  successRate: number;
  avgLatencyMs: number;
}

export interface ModelUsageLog {
  id: string;
  provider: string;
  modelId: string;
  taskType: ModelTaskType;
  latencyMs: number;
  success: boolean;
  estimatedTokens: number;
  errorText?: string;
  createdAt: string;
}

export interface ToolDefinition {
  id: string;
  name: string;
  description: string;
  permissionLevel: ToolPermissionLevel;
  requiresApproval: boolean;
  timeoutMs: number;
  allowedCategories: AgentCategory[];
}

export interface ToolExecutionLog {
  id: string;
  ownerId: string;
  conversationId: string;
  agentInstanceId?: string;
  toolId: string;
  permissionLevel: ToolPermissionLevel;
  actionSummary: string;
  status: 'executed' | 'blocked_permission' | 'awaiting_approval' | 'failed' | 'denied_by_user';
  durationMs: number;
  createdAt: string;
}

export interface ApprovalRequest {
  id: string;
  ownerId: string;
  conversationId: string;
  agentInstanceId?: string;
  toolId: string;
  permissionLevel: ToolPermissionLevel;
  title: string;
  actionSummary: string;
  targetResource: string;
  payloadPreview: string;
  status: 'pending' | 'approved' | 'denied';
  reviewedBy?: string;
  createdAt: string;
  resolvedAt?: string;
  decidedAt?: string;
}

export type MemoryCategory = 'identity' | 'preference' | 'project' | 'goal' | 'note';

export type StructuredMemoryType =
  | 'user'
  | 'conversational'
  | 'long_term'
  | 'project'
  | 'agent'
  | 'knowledge';

export interface CategorizedMemoryRecord {
  id: string;
  ownerId: string;
  projectId?: string | null;
  memoryType: StructuredMemoryType;
  content: string;
  tags: string[];
  relevanceScore: number;
  createdAt: string;
  updatedAt: string;
}

export type KnowledgeGraphNodeType =
  | 'user'
  | 'topic'
  | 'document'
  | 'project'
  | 'conversation'
  | 'task'
  | 'agent'
  | 'knowledge'
  | 'memory'
  | 'decision'
  | 'source';

export interface KnowledgeGraphNode {
  id: string;
  label: string;
  nodeType: KnowledgeGraphNodeType;
  category: string;
  summary: string;
  createdAt: string;
}

export interface KnowledgeGraphEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
  weight?: number;
  createdAt?: string;
}

export interface KnowledgeGraphData {
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
  generatedAt: string;
}

export interface EvaluationMetricSummary {
  totalRuns: number;
  successfulRuns: number;
  successRate: number;
  positiveFeedbackCount: number;
  negativeFeedbackCount: number;
  failureCategories: { category: string; count: number }[];
  avgLatencyMs?: number;
  commonFailures?: unknown;
  pendingProposalsCount?: number;
}

export interface ImprovementProposal {
  id: string;
  category: string;
  failurePattern?: string;
  recommendation: string;
  status: 'pending_review' | 'accepted' | 'dismissed';
  createdAt: string;
  reviewedAt?: string;
}

export interface MultimodalAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'document' | 'code';
  dataUrl?: string;
  extractedText?: string;
}

export interface OrchestratedAgentSummary {
  instanceId: string;
  definitionId: string;
  name: string;
  role: string;
  status: AgentLifecycleStatus;
  modelUsed: string;
  toolsUsed: string[];
  summary: string;
  durationMs: number;
}

export interface VerifiedFact {
  id: string;
  topic: string;
  summary: string;
  category: string;
  sourceUrls: string[];
  sourceTitles: string[];
  embedding?: number[];
  confidence: number;
  verifiedAt: string;
  updatedAt: string;
}

export type RouteDecision =
  | 'conversational'
  | 'verified_database'
  | 'google_search'
  | 'training_loop'
  | 'website_builder'
  | 'image_generator'
  | 'project_audit'
  | 'multi_agent_orchestration'
  | 'cmms_execution';

export interface MatchedDocSummary {
  id: string;
  title: string;
  category: string;
  score: number;
}

export interface GroundingSource {
  title: string;
  uri: string;
  documentId?: string;
  sourceType?: 'web' | 'knowledge_document' | 'verified_fact';
  publishedAt?: string;
  fetchedAt?: string;
}

export interface PipelineStep {
  label: string;
  detail: string;
  status: 'done' | 'skipped';
}

export type VesperActivityMode =
  | 'coding'
  | 'research'
  | 'documents'
  | 'learning'
  | 'creating'
  | 'general';

export type KnowledgeConfidenceTier = 'A' | 'B' | 'C' | 'D';

export interface EpistemicBreakdown {
  tested: string[];
  untested: string[];
  assumed: string[];
}

export interface TransparentActivitySummary {
  understood: string;
  planned: string;
  executed: string[];
  verified: string[];
  remaining: string[];
}

export interface IntelligenceMirrorTrace {
  confidenceTier: KnowledgeConfidenceTier;
  confidenceLabel: string;
  mirrorScore?: number;
  issuesFound: string[];
  repairsApplied: string[];
  verificationChecks: Array<{
    kind: string;
    label: string;
    ran: boolean;
    passed: boolean;
    detail: string;
  }>;
  epistemicBreakdown?: EpistemicBreakdown;
  knowledgeGaps: {
    hasGap: boolean;
    missingTopics: string[];
    needsExternalResearch: boolean;
    verifiedClaimsSummary: string[];
    assumptionsOrUnverified: string[];
  };
}

export interface PipelineTrace {
  route: RouteDecision;
  confidenceScore: number;
  matchedDocs: MatchedDocSummary[];
  providerUsed?: ChatProviderUsed;
  modelUsed?: string;
  retrievedFromInternet: boolean;
  sources: GroundingSource[];
  steps: PipelineStep[];
  detectedLanguage?: DetectedLanguageResult;
  summonedAgents?: OrchestratedAgentSummary[];
  pendingApprovalId?: string;
  executionMode?: 'parallel' | 'sequential' | 'hybrid';
  vesperIntent?: {
    intent: string;
    confidence: number;
    topic: string;
    subIntents: string[];
    tone: string;
    websiteArchetype?: string;
    websiteLayout?: string;
    websiteComponents?: string[];
    websiteIdeas?: string[];
  };
  mirror?: IntelligenceMirrorTrace;
}

export interface WebsiteArtifact {
  id: string;
  title: string;
  html: string;
  createdAt: string;
  websiteCategory?: string;
  websiteLayout?: string;
  websiteComponents?: string[];
  websiteClassificationConfidence?: number;
}

export interface ExecutionFileArtifact {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  module: string;
  rowCount: number;
  downloadUrl: string;
  createdAt: string;
}

export type TaskPlanComplexity =
  | 'simple'
  | 'normal'
  | 'moderate'
  | 'large'
  | 'specialized_exceeds_scope';

export type TaskExecutionStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'blocked'
  | 'failed'
  | 'skipped';

export interface StructuredPlanTask {
  id: string;
  label: string;
  status: TaskExecutionStatus;
  dependsOn: string[];
  note?: string;
  errorText?: string;
  recoveryNote?: string;
}

export interface StructuredPlanPhase {
  id: string;
  index: number;
  title: string;
  objective: string;
  status: TaskExecutionStatus;
  dependsOnPhaseIds: string[];
  tasks: StructuredPlanTask[];
}

export interface StructuredTaskPlan {
  id: string;
  projectTitle: string;
  objective: string;
  complexity: TaskPlanComplexity;
  exceedsNormalScope?: boolean;
  scopeNote?: string;
  planAction: 'created' | 'updated' | 'progress_report' | 'advanced' | 'skipped_independent';
  revision: number;
  currentPhaseId: string | null;
  phases: StructuredPlanPhase[];
  progress: {
    totalPhases: number;
    completedPhases: number;
    pendingPhases: number;
    totalTasks: number;
    completedTasks: number;
    pendingTasks: number;
    blockedTasks: number;
    failedTasks: number;
    skippedTasks: number;
    percentComplete: number;
  };
  decisions: string[];
  limitations: string[];
  errors: string[];
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  sources?: GroundingSource[];
  verificationStatus?: VerificationStatus;
  confidenceTier?: KnowledgeConfidenceTier;
  confidenceLabel?: string;
  mirrorScore?: number;
  epistemicBreakdown?: EpistemicBreakdown;
  activitySummary?: TransparentActivitySummary;
  activityMode?: VesperActivityMode;
  learningTopic?: string;
  learningLevel?: 'beginner' | 'intermediate' | 'advanced';
  knowledgeGaps?: IntelligenceMirrorTrace['knowledgeGaps'];
  providerUsed?: ChatProviderUsed;
  modelUsed?: string;
  reasoningMode?: ReasoningEffort;
  detectedLanguage?: DetectedLanguageResult;
  summonedAgents?: OrchestratedAgentSummary[];
  pendingApproval?: ApprovalRequest;
  attachments?: Omit<MultimodalAttachment, 'dataUrl'>[];
  trace?: PipelineTrace;
  artifact?: WebsiteArtifact;
  imageArtifact?: ImageArtifact;
  fileArtifacts?: ExecutionFileArtifact[];
  taskPlan?: StructuredTaskPlan;
  pinned?: boolean;
  pinnedAt?: string;
}

export interface ProjectContinuityState {
  projectId: string;
  projectName: string;
  objective: string;
  architecture: string;
  stack: string[];
  components: string[];
  knownBugs: string[];
  completedTasks: string[];
  pendingTasks: string[];
  decisions: string[];
  updatedAt: string;
}

export type UserRole = 'user' | 'admin';

export type AdminTier = 'head' | 'granted';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  adminTier?: AdminTier;
  isHeadAdmin?: boolean;
  isGuest?: boolean;
  authProvider?: 'local' | 'firebase';
  subscription?: UserSubscription;
  createdAt: string;
}

export interface AdminAccessRequest {
  id: string;
  requesterUid?: string;
  requesterName: string;
  requesterEmail: string;
  reason: string;
  status: 'pending' | 'approved' | 'revoked';
  reviewedByEmail?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminInviteSummary {
  id: string;
  targetEmail: string;
  targetName?: string;
  codePreview: string;
  status: 'pending' | 'redeemed' | 'revoked';
  grantedByEmail: string;
  createdAt: string;
  expiresAt: string;
  redeemedAt?: string;
}

export interface AdminRosterEntry {
  id: string;
  name: string;
  email: string;
  tier: AdminTier;
  grantedByEmail?: string;
  createdAt: string;
  grantedAt?: string;
}

export interface AdminAccessOverview {
  headAdminEmail: string;
  totalAdminsCount: number;
  admins: AdminRosterEntry[];
  requests: AdminAccessRequest[];
  invites: AdminInviteSummary[];
}

export interface AuthStatusResponse {
  authenticated?: boolean;
  adminConfiguredViaEnv: boolean;
  adminClaimed: boolean;
  firebaseEnabled?: boolean;
  headAdminEmail?: string;
  trainingActive?: boolean;
  verifiedFactsCount?: number;
  totalRagDocs?: number;
  totalSpecialistAgents?: number;
}

export interface Conversation {
  id: string;
  ownerId: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface MemoryNote {
  id: string;
  ownerId: string;
  content: string;
  category: MemoryCategory;
  createdAt: string;
  updatedAt: string;
}

export type GreetingCategory =
  | 'greeting'
  | 'how_are_you'
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'night'
  | 'thanks'
  | 'farewell';

export interface GreetingQuote {
  id: string;
  category: GreetingCategory;
  triggers: string[];
  quoteText: string;
  replyTemplate: string;
  visibility: 'public_greeting';
  createdByUid?: string;
  updatedAt: string;
}

export type AuditRecommendationFocus =
  | 'seo'
  | 'security'
  | 'performance'
  | 'accessibility'
  | 'design_ux'
  | 'content';

export interface WebsiteAuditCheck {
  category: AuditRecommendationFocus;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface WebsiteAuditReport {
  url: string;
  finalUrl?: string;
  reachable: boolean;
  httpStatus?: number;
  latencyMs: number;
  score: number;
  title?: string;
  metaDescription?: string;
  h1Count: number;
  h2Count: number;
  imageCount: number;
  imagesMissingAlt: number;
  linkCount: number;
  scriptCount: number;
  stylesheetCount: number;
  hasViewport: boolean;
  hasCanonical: boolean;
  hasOpenGraph: boolean;
  securityHeaders: {
    hsts: boolean;
    csp: boolean;
    xFrameOptions: boolean;
    xContentTypeOptions: boolean;
  };
  checks: WebsiteAuditCheck[];
  recommendations: string[];
  fedDataUsed: boolean;
  error?: string;
  auditedAt: string;
}

export interface ProjectWebsiteProfile {
  id: string;
  ownerId: string;
  name: string;
  domain: string;
  url: string;
  description: string;
  fedData: string;
  recommendationChoices: AuditRecommendationFocus[];
  customGuidance: string;
  lastAudit?: WebsiteAuditReport;
  updatedAt: string;
}

export interface ProjectRecord {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  techSpecs: string;
  architectureDecisions: string;
  status?: string;
  createdAt: string;
  updatedAt: string;
}

export type TrainingLoopStatus =
  | 'idle'
  | 'running'
  | 'paused_quota'
  | 'stopped';

export interface TrainingLogEntry {
  id: string;
  timestamp: string;
  topic: string;
  category: string;
  status: 'added' | 'updated' | 'rejected' | 'error' | 'info';
  confidence?: number;
  sourceCount: number;
  detail: string;
}

export interface TrainingLoopState {
  status: TrainingLoopStatus;
  autoRun: boolean;
  intervalSeconds: number;
  customTopics: string[];
  cyclesCompleted: number;
  factsAddedCount: number;
  factsUpdatedCount: number;
  currentTopic?: string;
  startedAt?: string;
  stoppedAt?: string;
  lastCycleAt?: string;
  nextCycleAt?: string;
  lastError?: string | null;
  recentLogs: TrainingLogEntry[];
  overnightMode?: boolean;
  overnightCheckpoints?: number;
  overnightStartedAt?: string;
  lastPipelineBenchmarkScore?: number;
}

export type KnowledgeDocumentSourceType =
  | 'uploaded_file'
  | 'official_docs'
  | 'licensed_dataset'
  | 'public_reference'
  | 'manual_note';

export type KnowledgeLicenseStatus =
  | 'verified_permitted'
  | 'user_owned'
  | 'public_domain'
  | 'pending_review';

export type KnowledgeAccessScope =
  | 'private_user'
  | 'project_scoped'
  | 'public_reference';

export type KnowledgeReviewStatus = 'approved' | 'awaiting_review' | 'rejected';

export type KnowledgeIngestionStatus =
  | 'queued'
  | 'processing'
  | 'indexed'
  | 'failed'
  | 'awaiting_review';

export interface KnowledgeDocumentRecord {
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
  charCount: number;
  chunkCount: number;
  ingestedAt: string;
  updatedAt: string;
}

export interface KnowledgeDocumentChunkRecord {
  id: string;
  documentId: string;
  ownerId: string;
  projectId?: string | null;
  accessScope: KnowledgeAccessScope;
  chunkIndex: number;
  heading: string;
  content: string;
  embedding?: number[];
  tokenCount: number;
  createdAt: string;
  documentTitle?: string;
  sourceType?: KnowledgeDocumentSourceType;
  sourceUrl?: string;
  publisher?: string;
  version?: string;
  licenseStatus?: KnowledgeLicenseStatus;
  ingestedAt?: string;
}

export interface EvaluationBenchmarkCaseResult {
  id: string;
  category:
    | 'knowledge_ingestion'
    | 'retrieval_citation'
    | 'tenant_isolation'
    | 'prompt_injection'
    | 'math_reasoning'
    | 'deletion_reindex';
  title: string;
  passed: boolean;
  detail: string;
  durationMs: number;
}

export interface EvaluationBenchmarkRun {
  id: string;
  ownerId: string;
  suiteVersion: string;
  datasetName: string;
  totalCases: number;
  passedCases: number;
  retrievalRecallAtK: number;
  citationAccuracy: number;
  injectionResistance: number;
  mathReasoningAccuracy: number;
  results: EvaluationBenchmarkCaseResult[];
  createdAt: string;
}

export interface AssistantStateSnapshot {
  user: AuthUser;
  conversations: Conversation[];
  memoryNotes?: MemoryNote[];
  greetingQuotes?: GreetingQuote[];
  verifiedFacts?: VerifiedFact[];
  projectProfiles?: ProjectWebsiteProfile[];
  trainingState?: TrainingLoopState;
  adminCount?: number;
  userAccessRequest?: AdminAccessRequest;
  subscription?: UserSubscription;
  usage?: UsageQuotaStatus;
  preferences?: UserKestrelPreferences;
  pendingApprovalsCount?: number;
  activeAgentsCount?: number;
}

export type VerifiedTaskStatus =
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'failed'
  | 'awaiting_approval';

export type ExplanationLevel =
  | 'quick'
  | 'detailed'
  | 'technical'
  | 'evidence'
  | 'step_by_step';

export type ProvenanceOriginKind =
  | 'internal_knowledge'
  | 'uploaded_document'
  | 'external_website'
  | 'external_ai'
  | 'calculated_result'
  | 'verified_information'
  | 'historical_record';

export interface KnowledgeTimelineSnapshot {
  id: string;
  ownerId: string;
  topic: string;
  periodLabel: string;
  effectiveDate: string;
  summary: string;
  conclusion: string;
  originKind: ProvenanceOriginKind;
  sourceTitle: string;
  sourceUrl?: string;
  confidence: 'high' | 'medium' | 'low';
  isCurrent: boolean;
  createdAt: string;
}

export interface ResearchRecord {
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

export type DecisionStatus = 'active' | 'superseded' | 'reverted' | 'proposed';

export interface ProjectDecisionRecord {
  id: string;
  ownerId: string;
  projectId: string;
  title: string;
  context: string;
  decision: string;
  rationale: string;
  alternatives: string[];
  status: DecisionStatus;
  createdAt: string;
  updatedAt: string;
}

export type ProblemCategory =
  | 'dependency'
  | 'configuration'
  | 'api_interface'
  | 'database'
  | 'security'
  | 'performance';

export type ProblemSeverity = 'critical' | 'high' | 'medium' | 'low';
export type ProblemFindingStatus = 'potential' | 'verified' | 'resolved' | 'dismissed';

export interface PredictiveProblemFinding {
  id: string;
  ownerId: string;
  projectId?: string;
  targetLabel: string;
  category: ProblemCategory;
  severity: ProblemSeverity;
  title: string;
  evidence: string;
  likelihood: string;
  mitigation: string;
  status: ProblemFindingStatus;
  detectedAt: string;
  updatedAt: string;
}

export interface AlternativeSolutionOption {
  id: string;
  title: string;
  summary: string;
  scores: {
    simplicity: number;
    reliability: number;
    performance: number;
    maintenance: number;
    cost: number;
    scalability: number;
  };
  weightedTotal: number;
  pros: string[];
  tradeOffs: string[];
  bestWhen: string;
  recommended: boolean;
}

export interface WorkspaceTaskItem {
  id: string;
  title: string;
  status: VerifiedTaskStatus;
  evidence?: string;
}

export interface AnswerWorkspace {
  id: string;
  ownerId: string;
  title: string;
  sourceMessageId?: string;
  sourceConversationId?: string;
  architectureNotes: string;
  featureSpecs: string;
  codeNotes: string;
  testingNotes: string;
  tasks: WorkspaceTaskItem[];
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeGapLogEntry {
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

