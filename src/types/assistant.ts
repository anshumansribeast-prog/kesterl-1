export type WorkspaceView = 'chat' | 'memory' | 'audits' | 'greetings';

export type ChatProviderUsed = 'gemini' | 'kestrel-native';

export type VerificationStatus =
  | 'verified_web'
  | 'verified_database'
  | 'unverified_fallback'
  | 'conversational'
  | 'website_artifact'
  | 'none';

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
  | 'project_audit';

export interface MatchedDocSummary {
  id: string;
  title: string;
  category: string;
  score: number;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface PipelineStep {
  label: string;
  detail: string;
  status: 'done' | 'skipped';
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
}

export interface WebsiteArtifact {
  id: string;
  title: string;
  html: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  sources?: GroundingSource[];
  verificationStatus?: VerificationStatus;
  providerUsed?: ChatProviderUsed;
  modelUsed?: string;
  trace?: PipelineTrace;
  artifact?: WebsiteArtifact;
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
  adminConfiguredViaEnv: boolean;
  adminClaimed: boolean;
  firebaseEnabled?: boolean;
  headAdminEmail?: string;
}

export interface Conversation {
  id: string;
  ownerId: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export type MemoryCategory = 'identity' | 'preference' | 'project' | 'goal' | 'note';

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
}
