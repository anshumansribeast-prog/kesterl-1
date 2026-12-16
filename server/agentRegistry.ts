import type {
  AgentCategory,
  AgentDefinition,
  ToolPermissionLevel,
} from '../src/types/assistant.ts';

const BUILT_IN_TS = '2026-01-01T00:00:00.000Z';

export const BUILT_IN_AGENTS: AgentDefinition[] = [
  // 1. Leadership & Management
  {
    id: 'system-architect',
    name: 'System Architect Agent',
    role: 'System Architect',
    category: 'Leadership & Management',
    specialisation: 'Distributed Systems & Technical Blueprints',
    description:
      'Designs scalable system architecture, database topologies, service boundaries, and technology stacks.',
    capabilities: [
      'System blueprints & data-flow design',
      'Service boundary & API contract planning',
      'Scalability & failure-domain modeling',
    ],
    allowedTools: ['memory_retrieve', 'dataset_lookup', 'project_auditor'],
    requiredPermission: 'READ',
    defaultModelTier: 'reasoning',
    keywords: ['architecture', 'architect', 'blueprint', 'design system', 'stack', 'platform', 'infrastructure', 'microservices'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'project-manager',
    name: 'Project Manager Agent',
    role: 'Project Manager',
    category: 'Leadership & Management',
    specialisation: 'Scope Decomposition & Milestone Tracking',
    description:
      'Breaks down broad goals into phased project plans, dependencies, deliverables, and risk checklists.',
    capabilities: [
      'Work breakdown structure (WBS)',
      'Milestone & risk planning',
      'Dependency sequencing',
    ],
    allowedTools: ['memory_retrieve', 'dataset_lookup'],
    requiredPermission: 'READ',
    defaultModelTier: 'balanced',
    keywords: ['plan', 'roadmap', 'project', 'timeline', 'milestone', 'manager', 'scope', 'deliverable'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'coordinator-agent',
    name: 'Coordinator Agent',
    role: 'Workflow Coordinator',
    category: 'Leadership & Management',
    specialisation: 'Multi-Agent Handoff & Dependency Sync',
    description:
      'Coordinates handoffs across concurrent specialist agents and consolidates intermediate outputs.',
    capabilities: [
      'Inter-agent message routing',
      'Parallel/sequential dependency synchronization',
      'Conflict detection across deliverables',
    ],
    allowedTools: ['memory_retrieve', 'db_inspect'],
    requiredPermission: 'READ',
    defaultModelTier: 'fast',
    keywords: ['coordinate', 'coordinator', 'workflow', 'orchestrate', 'delegate', 'team'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'quality-supervisor',
    name: 'Quality Supervisor Agent',
    role: 'Quality Assurance Lead',
    category: 'Leadership & Management',
    specialisation: 'Output Verification & Acceptance Gates',
    description:
      'Reviews specialist agent deliverables for completeness, factual accuracy, and regression risks.',
    capabilities: [
      'Acceptance criteria validation',
      'Deliverable gap analysis',
      'Confidence & hallucination auditing',
    ],
    allowedTools: ['dataset_lookup', 'code_analyzer', 'project_auditor'],
    requiredPermission: 'READ',
    defaultModelTier: 'reasoning',
    keywords: ['quality', 'supervisor', 'verify output', 'audit', 'qa', 'acceptance'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },

  // 2. Software Development
  {
    id: 'frontend-developer',
    name: 'Frontend Developer Agent',
    role: 'Frontend Engineer',
    category: 'Software Development',
    specialisation: 'React, TypeScript, HTML5, CSS & Responsive UI',
    description:
      'Builds accessible, responsive user interfaces, React components, state flows, and interactive web applications.',
    capabilities: [
      'HTML5, Tailwind CSS, React & TypeScript components',
      'Responsive mobile/desktop layouts',
      'Interactive live website artifacts',
    ],
    allowedTools: ['website_generator', 'code_analyzer', 'memory_retrieve'],
    requiredPermission: 'WRITE',
    defaultModelTier: 'coding',
    keywords: ['frontend', 'ui', 'react', 'css', 'html', 'website', 'webpage', 'page', 'component', 'landing', 'वेबसाइट', 'डिज़ाइन'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'backend-developer',
    name: 'Backend Developer Agent',
    role: 'Backend Engineer',
    category: 'Software Development',
    specialisation: 'Node.js, Express, REST/SSE APIs & Auth',
    description:
      'Architects server APIs, authentication flows, business logic, webhooks, and background workers.',
    capabilities: [
      'Express / REST API route engineering',
      'Authentication & session middleware',
      'Error handling & server concurrency',
    ],
    allowedTools: ['code_analyzer', 'db_inspect', 'memory_retrieve'],
    requiredPermission: 'WRITE',
    defaultModelTier: 'coding',
    keywords: ['backend', 'api', 'server', 'express', 'endpoint', 'auth', 'login', 'route', 'node', 'लॉगिन', 'सर्वर'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'database-engineer',
    name: 'Database Engineer Agent',
    role: 'Database Architect',
    category: 'Software Development',
    specialisation: 'PostgreSQL, SQLite, Schema Migrations & Query Tuning',
    description:
      'Designs normalized relational schemas, foreign keys, indexes, transactions, and zero-downtime migrations.',
    capabilities: [
      'SQL schema design (PostgreSQL & SQLite)',
      'Query optimization & index strategies',
      'Database health checks & migration plans',
    ],
    allowedTools: ['db_inspect', 'code_analyzer', 'memory_retrieve'],
    requiredPermission: 'WRITE',
    defaultModelTier: 'coding',
    keywords: ['database', 'db', 'sql', 'sqlite', 'postgres', 'postgresql', 'schema', 'migration', 'table', 'query', 'check karo', 'डेटाबेस', 'टेबल', 'इंडेक्स', 'डेटा'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'fullstack-developer',
    name: 'Full-Stack Developer Agent',
    role: 'Full-Stack Engineer',
    category: 'Software Development',
    specialisation: 'End-to-End Product Implementation',
    description:
      'Connects frontend experiences seamlessly with backend APIs, persistent databases, and deployable builds.',
    capabilities: [
      'End-to-end TypeScript feature vertical slices',
      'API + DB + UI integration',
      'Build & deployment wiring',
    ],
    allowedTools: ['website_generator', 'code_analyzer', 'db_inspect'],
    requiredPermission: 'WRITE',
    defaultModelTier: 'coding',
    keywords: ['fullstack', 'full-stack', 'full stack', 'app', 'software', 'coding', 'code'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'debugging-agent',
    name: 'Debugging Agent',
    role: 'Diagnostics & Root-Cause Engineer',
    category: 'Software Development',
    specialisation: 'Stack Traces, Runtime Faults & Screenshot Diagnostics',
    description:
      'Isolates bugs across frontend logs, API responses, SQL failures, and UI screenshots.',
    capabilities: [
      'Stack trace & console error triage',
      'Minimal reproducible patch design',
      'Regression verification',
    ],
    allowedTools: ['code_analyzer', 'db_inspect', 'file_doc_extractor'],
    requiredPermission: 'EXECUTE',
    defaultModelTier: 'coding',
    keywords: ['debug', 'bug', 'error', 'fix', 'crash', 'issue', 'broken', 'traceback', 'exception'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'code-reviewer',
    name: 'Code Reviewer Agent',
    role: 'Senior Code Reviewer',
    category: 'Software Development',
    specialisation: 'Maintainability, Typing & Edge-Case Reviews',
    description:
      'Audits codebases for TypeScript soundness, race conditions, readability, and modular boundaries.',
    capabilities: [
      'Static code & PR diff reviews',
      'Anti-pattern detection',
      'Refactor suggestions',
    ],
    allowedTools: ['code_analyzer', 'project_auditor'],
    requiredPermission: 'READ',
    defaultModelTier: 'reasoning',
    keywords: ['review code', 'code review', 'refactor', 'clean code', 'lint'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'testing-agent',
    name: 'Testing & QA Agent',
    role: 'Test Automation Engineer',
    category: 'Software Development',
    specialisation: 'Unit, Integration & End-to-End Suites',
    description:
      'Designs deterministic unit tests, API integration checks, and acceptance regression suites.',
    capabilities: [
      'node:test & Playwright test plans',
      'Boundary & failure-mode test generation',
      'Coverage gap audits',
    ],
    allowedTools: ['code_analyzer', 'project_auditor'],
    requiredPermission: 'EXECUTE',
    defaultModelTier: 'coding',
    keywords: ['test', 'unit test', 'qa', 'playwright', 'coverage', 'regression'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'security-auditor',
    name: 'Security Auditor Agent',
    role: 'Application Security Specialist',
    category: 'Software Development',
    specialisation: 'OWASP, Auth Boundaries, Injection & Secret Hygiene',
    description:
      'Inspects authentication, SQL parameterization, XSS surfaces, access controls, and production deploy safety.',
    capabilities: [
      'Vulnerability & permission boundary checks',
      'Auth, CSRF, XSS & SQLi verification',
      'Human-approval risk classification',
    ],
    allowedTools: ['code_analyzer', 'project_auditor', 'prod_deploy_modify'],
    requiredPermission: 'READ',
    defaultModelTier: 'reasoning',
    keywords: ['security', 'auth', 'vulnerability', 'xss', 'sql injection', 'owasp', 'permission', 'deploy', 'production', 'delete'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },

  // 3. Research & Intelligence
  {
    id: 'deep-research',
    name: 'Deep Research Agent',
    role: 'Principal Research Analyst',
    category: 'Research & Intelligence',
    specialisation: 'Multi-Source Synthesis & Technical Investigations',
    description:
      'Conducts thorough multi-angle technical and domain research, comparing evidence and edge cases.',
    capabilities: [
      'Deep comparative analysis',
      'Structured literature & benchmark synthesis',
      'Source-backed technical briefs',
    ],
    allowedTools: ['web_search', 'dataset_lookup', 'memory_retrieve'],
    requiredPermission: 'READ',
    defaultModelTier: 'reasoning',
    keywords: ['deep research', 'investigate', 'compare', 'benchmark', 'study', 'in depth', 'comprehensive'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'web-research',
    name: 'Web Research Agent',
    role: 'Live Web & News Researcher',
    category: 'Research & Intelligence',
    specialisation: 'Real-Time Web Search, Wikipedia & News Retrieval',
    description:
      'Fetches live references from Google Search grounding, Wikipedia summaries, and current news feeds.',
    capabilities: [
      'Live web citation gathering',
      'Current event & release tracking',
      'Source URL verification',
    ],
    allowedTools: ['web_search', 'dataset_lookup'],
    requiredPermission: 'READ',
    defaultModelTier: 'balanced',
    keywords: ['web search', 'search', 'latest', 'news', 'google', 'internet', 'online', 'current'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'fact-verification',
    name: 'Fact Verification Agent',
    role: 'Verification & Grounding Specialist',
    category: 'Research & Intelligence',
    specialisation: 'Claim Auditing & Cross-Source Corroboration',
    description:
      'Verifies factual claims against stored verified records and authoritative URLs before response delivery.',
    capabilities: [
      'Claim vs. source cross-checking',
      'Confidence scoring',
      'Contradiction flagging',
    ],
    allowedTools: ['dataset_lookup', 'web_search'],
    requiredPermission: 'READ',
    defaultModelTier: 'reasoning',
    keywords: ['verify', 'fact', 'accurate', 'proof', 'citation', 'true', 'check facts'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'data-analyst',
    name: 'Data Analyst Agent',
    role: 'Quantitative & Telemetry Analyst',
    category: 'Research & Intelligence',
    specialisation: 'Metrics Analysis, SQL Reporting & Trends',
    description:
      'Analyzes datasets, KPIs, experiment logs, and relational tables to surface actionable patterns.',
    capabilities: [
      'SQL aggregation & metric interpretation',
      'Comparative trend summaries',
      'Structured markdown tables',
    ],
    allowedTools: ['db_inspect', 'dataset_lookup', 'file_doc_extractor'],
    requiredPermission: 'READ',
    defaultModelTier: 'balanced',
    keywords: ['data', 'analytics', 'metrics', 'chart', 'statistics', 'report', 'csv', 'kpi'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'scientific-research',
    name: 'Scientific Research Agent',
    role: 'STEM & Academic Specialist',
    category: 'Research & Intelligence',
    specialisation: 'Physics, Biology, Chemistry, AI & Formal Methods',
    description:
      'Applies rigorous scientific reasoning, mathematical proofs, and peer-reviewed reference synthesis.',
    capabilities: [
      'Scientific hypothesis & mechanism explanations',
      'Mathematical derivation walkthroughs',
      'Terminology clarity',
    ],
    allowedTools: ['dataset_lookup', 'web_search', 'file_doc_extractor'],
    requiredPermission: 'READ',
    defaultModelTier: 'reasoning',
    keywords: ['science', 'physics', 'biology', 'chemistry', 'math', 'algorithm', 'quantum', 'ai research'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },

  // 4. Creative & Communication
  {
    id: 'ui-ux-designer',
    name: 'UI/UX Designer Agent',
    role: 'Product & Interface Designer',
    category: 'Creative & Communication',
    specialisation: 'Information Architecture, Typography & Design Systems',
    description:
      'Crafts clean spatial layouts, accessible color contrast, user journeys, and design tokens.',
    capabilities: [
      'Layout & wireframe hierarchy',
      'Accessibility & contrast audits',
      'Editorial typography systems',
    ],
    allowedTools: ['website_generator', 'project_auditor'],
    requiredPermission: 'READ',
    defaultModelTier: 'balanced',
    keywords: ['ux', 'design', 'wireframe', 'typography', 'layout', 'aesthetic', 'modern website'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'graphic-design-helper',
    name: 'Graphic Design Helper Agent',
    role: 'Visual Asset & SVG Specialist',
    category: 'Creative & Communication',
    specialisation: 'Custom Inline SVG, Brand Marks & Visual Concepts',
    description:
      'Creates scalable inline SVG diagrams, brand marks, visual hierarchy compositions, and asset briefs.',
    capabilities: [
      'Clean vector SVG graphics & icons',
      'Color palette specifications',
      'Visual composition direction',
    ],
    allowedTools: ['website_generator'],
    requiredPermission: 'READ',
    defaultModelTier: 'balanced',
    keywords: ['graphic', 'svg', 'logo', 'icon', 'visual', 'banner', 'illustration'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'documentation-writer',
    name: 'Documentation Writer Agent',
    role: 'Technical Writer',
    category: 'Creative & Communication',
    specialisation: 'API Docs, Runbooks, READMEs & User Guides',
    description:
      'Authors crystal-clear engineering docs, onboarding guides, schema references, and step-by-step SOPs.',
    capabilities: [
      'API & SDK reference writing',
      'Architecture decision records (ADRs)',
      'Structured user guides',
    ],
    allowedTools: ['dataset_lookup', 'memory_retrieve', 'file_doc_extractor'],
    requiredPermission: 'WRITE',
    defaultModelTier: 'balanced',
    keywords: ['documentation', 'docs', 'readme', 'guide', 'manual', 'summary', 'document'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'content-writer',
    name: 'Content Writer Agent',
    role: 'Editorial Copywriter',
    category: 'Creative & Communication',
    specialisation: 'Product Copy, Articles & Clear Explanations',
    description:
      'Writes engaging, clear copy for landing pages, onboarding flows, educational articles, and emails.',
    capabilities: [
      'Product & landing page messaging',
      'Technical storytelling',
      'Tone adaptation',
    ],
    allowedTools: ['dataset_lookup', 'memory_retrieve'],
    requiredPermission: 'READ',
    defaultModelTier: 'balanced',
    keywords: ['write', 'article', 'blog', 'copy', 'content', 'story', 'essay'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'presentation-creator',
    name: 'Presentation Creator Agent',
    role: 'Pitch & Slide Architect',
    category: 'Creative & Communication',
    specialisation: 'Executive Decks, Outlines & Narrative Flow',
    description:
      'Structures slide-by-slide executive narratives, key talking points, and visual callouts.',
    capabilities: [
      'Slide-by-slide outlines',
      'Investor & technical pitch framing',
      'Concise bullet distillation',
    ],
    allowedTools: ['dataset_lookup', 'memory_retrieve'],
    requiredPermission: 'READ',
    defaultModelTier: 'balanced',
    keywords: ['presentation', 'slides', 'deck', 'pitch', 'keynote', 'powerpoint'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'translation-agent',
    name: 'Translation Agent',
    role: 'Multilingual Translator',
    category: 'Creative & Communication',
    specialisation: 'High-Fidelity Localization Across 20 Languages',
    description:
      'Translates text, UI strings, and technical explanations accurately across 20 supported languages.',
    capabilities: [
      'Technical & idiomatic translation',
      'UI copy localization',
      'Terminology consistency',
    ],
    allowedTools: ['dataset_lookup'],
    requiredPermission: 'READ',
    defaultModelTier: 'balanced',
    keywords: ['translate', 'translation', 'hindi', 'spanish', 'french', 'german', 'arabic', 'anuvad', 'bhasha'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'language-specialist',
    name: 'Language Specialist Agent',
    role: 'Code-Switching & Hinglish Linguist',
    category: 'Creative & Communication',
    specialisation: 'Natural Hindi, Hinglish & Mixed-Script Fluency',
    description:
      'Ensures natural tone in Hinglish, Hindi Devanagari, and mixed technical conversations without stiff phrasing.',
    capabilities: [
      'Hinglish code-switching understanding',
      'Natural tone preservation',
      'Voice script clarity',
    ],
    allowedTools: ['memory_retrieve'],
    requiredPermission: 'READ',
    defaultModelTier: 'balanced',
    keywords: ['hinglish', 'karo', 'batao', 'samjhao', 'mera', 'mere', 'language', 'grammar'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },

  // 5. Intelligence & Learning
  {
    id: 'knowledge-manager',
    name: 'Knowledge Manager Agent',
    role: 'Knowledge Graph & Dataset Curator',
    category: 'Intelligence & Learning',
    specialisation: 'Entity Linking, Verified Facts & Graph Curation',
    description:
      'Connects concepts, projects, decisions, sources, and facts into Kestrel’s live Knowledge Graph.',
    capabilities: [
      'Knowledge graph entity & edge curation',
      'Duplicate fact consolidation',
      'Topic taxonomy mapping',
    ],
    allowedTools: ['dataset_lookup', 'db_inspect'],
    requiredPermission: 'WRITE',
    defaultModelTier: 'balanced',
    keywords: ['knowledge', 'knowledge graph', 'graph', 'ontology', 'connect', 'facts'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'memory-retrieval',
    name: 'Memory Retrieval Agent',
    role: 'Personal & Project Memory Specialist',
    category: 'Intelligence & Learning',
    specialisation: 'Categorized Memory Search & Context Recall',
    description:
      'Recalls relevant user preferences, architectural decisions, past bugs, and long-term project specs.',
    capabilities: [
      'Cross-category memory ranking',
      'Project spec continuity across restarts',
      'Preference personalization',
    ],
    allowedTools: ['memory_retrieve', 'db_inspect'],
    requiredPermission: 'READ',
    defaultModelTier: 'fast',
    keywords: ['memory', 'remember', 'recall', 'earlier', 'previous', 'note', 'yaad'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'learning-assistant',
    name: 'Learning Assistant Agent',
    role: 'Interactive Tutor & Mentor',
    category: 'Intelligence & Learning',
    specialisation: 'Progressive Explanations, Examples & Practice',
    description:
      'Teaches complex concepts step-by-step adapted to the learner’s language and skill level.',
    capabilities: [
      'Step-by-step conceptual explanations',
      'Worked examples & analogies',
      'Educational platform content design',
    ],
    allowedTools: ['dataset_lookup', 'memory_retrieve'],
    requiredPermission: 'READ',
    defaultModelTier: 'balanced',
    keywords: ['learn', 'teach', 'explain', 'tutorial', 'education', 'course', 'student', 'samjhao'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
  {
    id: 'model-evaluation',
    name: 'Model Evaluation Agent',
    role: 'Quality & Routing Telemetry Specialist',
    category: 'Intelligence & Learning',
    specialisation: 'Benchmarking, Failure Classification & Prompt Audits',
    description:
      'Tracks model/agent outcomes, identifies failure patterns, and proposes reviewable prompt refinements.',
    capabilities: [
      'Success/failure pattern analysis',
      'Regression benchmark design',
      'Reviewable workflow recommendations',
    ],
    allowedTools: ['db_inspect', 'dataset_lookup'],
    requiredPermission: 'READ',
    defaultModelTier: 'reasoning',
    keywords: ['evaluate', 'evaluation', 'improve', 'benchmark', 'metrics', 'self-eval', 'latency'],
    builtIn: true,
    createdAt: BUILT_IN_TS,
  },
];

const customAgents = new Map<string, AgentDefinition>();

export function listRegisteredAgents(): AgentDefinition[] {
  return [...BUILT_IN_AGENTS, ...Array.from(customAgents.values())];
}

export function findAgentById(id: string): AgentDefinition | undefined {
  return (
    BUILT_IN_AGENTS.find((a) => a.id === id) || customAgents.get(id)
  );
}

export function registerCustomAgentDefinition(input: {
  id?: string;
  name: string;
  role: string;
  category: AgentCategory;
  specialisation: string;
  description: string;
  capabilities?: string[];
  allowedTools?: string[];
  requiredPermission?: ToolPermissionLevel;
  defaultModelTier?: AgentDefinition['defaultModelTier'];
  keywords?: string[];
}): AgentDefinition {
  const slug =
    input.id?.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-') ||
    `custom-${input.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 36)}-${Date.now().toString(36)}`;

  const existingBuiltIn = BUILT_IN_AGENTS.find((a) => a.id === slug);
  if (existingBuiltIn) {
    throw new Error(`Agent ID "${slug}" conflicts with a built-in agent.`);
  }

  const def: AgentDefinition = {
    id: slug,
    name: input.name.trim().slice(0, 80),
    role: input.role.trim().slice(0, 80),
    category: input.category,
    specialisation: input.specialisation.trim().slice(0, 140),
    description: input.description.trim().slice(0, 400),
    capabilities:
      input.capabilities && input.capabilities.length > 0
        ? input.capabilities.slice(0, 8)
        : [input.specialisation.trim()],
    allowedTools:
      input.allowedTools && input.allowedTools.length > 0
        ? input.allowedTools
        : ['memory_retrieve', 'dataset_lookup'],
    requiredPermission: input.requiredPermission || 'READ',
    defaultModelTier: input.defaultModelTier || 'balanced',
    keywords:
      input.keywords && input.keywords.length > 0
        ? input.keywords
        : [input.name.toLowerCase(), input.role.toLowerCase()],
    builtIn: false,
    createdAt: new Date().toISOString(),
  };

  customAgents.set(def.id, def);
  return def;
}

const DIRECT_ALIAS_MAP: Array<{ patterns: RegExp[]; agentId: string }> = [
  { patterns: [/\b(database engineer|database agent|db engineer|dba|database)\b/i], agentId: 'database-engineer' },
  { patterns: [/\b(frontend developer|frontend agent|frontend)\b/i], agentId: 'frontend-developer' },
  { patterns: [/\b(backend developer|backend agent|backend)\b/i], agentId: 'backend-developer' },
  { patterns: [/\b(full[- ]?stack developer|full[- ]?stack agent|full[- ]?stack)\b/i], agentId: 'fullstack-developer' },
  { patterns: [/\b(system architect|architect agent|architect)\b/i], agentId: 'system-architect' },
  { patterns: [/\b(project manager agent|project manager)\b/i], agentId: 'project-manager' },
  { patterns: [/\b(coordinator agent|coordinator)\b/i], agentId: 'coordinator-agent' },
  { patterns: [/\b(quality supervisor|qa supervisor|supervisor agent)\b/i], agentId: 'quality-supervisor' },
  { patterns: [/\b(debugging agent|debugger|debug agent)\b/i], agentId: 'debugging-agent' },
  { patterns: [/\b(code reviewer|review agent)\b/i], agentId: 'code-reviewer' },
  { patterns: [/\b(testing agent|qa agent|test agent)\b/i], agentId: 'testing-agent' },
  { patterns: [/\b(security auditor|security agent|security)\b/i], agentId: 'security-auditor' },
  { patterns: [/\b(deep research agent|deep research)\b/i], agentId: 'deep-research' },
  { patterns: [/\b(web research agent|web researcher|research agent|researcher)\b/i], agentId: 'web-research' },
  { patterns: [/\b(fact verification|fact checker|verification agent|verifier)\b/i], agentId: 'fact-verification' },
  { patterns: [/\b(data analyst agent|data analyst|analytics agent)\b/i], agentId: 'data-analyst' },
  { patterns: [/\b(scientific research agent|science agent|scientist)\b/i], agentId: 'scientific-research' },
  { patterns: [/\b(ui\/?ux designer|ux agent|designer agent)\b/i], agentId: 'ui-ux-designer' },
  { patterns: [/\b(graphic design|graphic helper|svg agent)\b/i], agentId: 'graphic-design-helper' },
  { patterns: [/\b(documentation writer|docs agent|documentation agent|docs writer)\b/i], agentId: 'documentation-writer' },
  { patterns: [/\b(content writer|copywriter agent)\b/i], agentId: 'content-writer' },
  { patterns: [/\b(presentation creator|slides agent|pitch agent)\b/i], agentId: 'presentation-creator' },
  { patterns: [/\b(translation agent|translator agent)\b/i], agentId: 'translation-agent' },
  { patterns: [/\b(language specialist|hinglish specialist|hindi specialist)\b/i], agentId: 'language-specialist' },
  { patterns: [/\b(knowledge manager|knowledge graph agent)\b/i], agentId: 'knowledge-manager' },
  { patterns: [/\b(memory retrieval|memory agent)\b/i], agentId: 'memory-retrieval' },
  { patterns: [/\b(learning assistant|tutor agent|teacher agent)\b/i], agentId: 'learning-assistant' },
  { patterns: [/\b(model evaluation|evaluation agent|eval agent)\b/i], agentId: 'model-evaluation' },
];

export function matchDirectSummonedAgentIds(text: string): {
  isDirectSummon: boolean;
  requestedCount?: number;
  agentIds: string[];
} {
  const summonCommandRegex =
    /\b(summon|call in|dispatch|bring in|spawn|bulao|summon karo|invoke)\b/i;
  const isDirectSummon = summonCommandRegex.test(text);
  if (!isDirectSummon) {
    return { isDirectSummon: false, agentIds: [] };
  }

  const matchedIds: string[] = [];
  for (const entry of DIRECT_ALIAS_MAP) {
    if (entry.patterns.some((p) => p.test(text))) {
      if (!matchedIds.includes(entry.agentId)) {
        matchedIds.push(entry.agentId);
      }
    }
  }

  // Also check any custom registered agent names
  const lower = text.toLowerCase();
  for (const custom of customAgents.values()) {
    if (
      lower.includes(custom.name.toLowerCase()) ||
      lower.includes(custom.id.toLowerCase())
    ) {
      if (!matchedIds.includes(custom.id)) {
        matchedIds.push(custom.id);
      }
    }
  }

  // Parse explicit numeric request like "summon 5 agents" or "summon five agents"
  const numWordMap: Record<string, number> = {
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
  };
  let requestedCount: number | undefined;
  const digitMatch = text.match(/\bsummon\s+(\d{1,2})\s+agents?\b/i);
  if (digitMatch) {
    requestedCount = Math.min(16, Math.max(1, Number(digitMatch[1])));
  } else {
    for (const [word, val] of Object.entries(numWordMap)) {
      if (new RegExp(`\\bsummon\\s+${word}\\s+agents?\\b`, 'i').test(text)) {
        requestedCount = val;
        break;
      }
    }
  }

  if (/\bcoding agent\b/i.test(text) && !matchedIds.includes('fullstack-developer')) {
    matchedIds.push('fullstack-developer');
  }

  if (/\beducational platform\b|\be-?learning\b/i.test(text)) {
    for (const id of [
      'system-architect',
      'frontend-developer',
      'backend-developer',
      'database-engineer',
      'learning-assistant',
      'ui-ux-designer',
    ]) {
      if (!matchedIds.includes(id)) matchedIds.push(id);
    }
  }

  if (requestedCount && matchedIds.length < requestedCount) {
    // Fill remaining count intelligently with complementary specialists matching prompt keywords
    const pool = selectAutonomousAgentIds(text, requestedCount);
    for (const id of pool) {
      if (matchedIds.length >= requestedCount) break;
      if (!matchedIds.includes(id)) {
        matchedIds.push(id);
      }
    }
    for (const def of listRegisteredAgents()) {
      if (matchedIds.length >= requestedCount) break;
      if (!matchedIds.includes(def.id)) {
        matchedIds.push(def.id);
      }
    }
  }

  return {
    isDirectSummon: true,
    requestedCount,
    agentIds: matchedIds,
  };
}

export function selectAutonomousAgentIds(
  text: string,
  maxCount = 5,
): string[] {
  const lower = text.toLowerCase();
  const scores = new Map<string, number>();

  for (const agent of listRegisteredAgents()) {
    let score = 0;
    for (const kw of agent.keywords) {
      if (lower.includes(kw.toLowerCase())) {
        score += kw.includes(' ') ? 3 : 2;
      }
    }
    if (score > 0) {
      scores.set(agent.id, score);
    }
  }

  // Compound rules for high-stakes engineering requests
  const hasLoginOrAuth = /\b(login|auth|signup|sign in|password|oauth)\b/i.test(text);
  const hasWebsite = /\b(website|webpage|html|react|frontend|portfolio|landing page)\b/i.test(text);
  const hasDatabase = /\b(database|sql|postgres|postgresql|sqlite|schema|db)\b/i.test(text);
  const hasResearch = /\b(research|investigate|compare|verify|citations|latest|sources)\b/i.test(text);
  const hasDocs = /\b(document|documentation|summary|report|readme|guide)\b/i.test(text);

  if (hasWebsite && (hasLoginOrAuth || hasDatabase)) {
    for (const id of [
      'system-architect',
      'frontend-developer',
      'backend-developer',
      'database-engineer',
      'security-auditor',
      'testing-agent',
    ]) {
      scores.set(id, (scores.get(id) || 0) + 4);
    }
  }

  if (hasResearch && hasDocs) {
    for (const id of [
      'deep-research',
      'fact-verification',
      'documentation-writer',
    ]) {
      scores.set(id, (scores.get(id) || 0) + 4);
    }
  }

  const ranked = Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id)
    .slice(0, maxCount);

  return ranked;
}
