export type OrchestrationMode = 'hybrid' | 'parallel_dag' | 'sequential';

export type AgentNodeCategory =
  | 'core'
  | 'routing'
  | 'engineering'
  | 'knowledge'
  | 'bilingual'
  | 'security'
  | 'learning';

export interface OrchestrationNode {
  id: string;
  code: string;
  label: string;
  sublabel: string;
  category: AgentNodeCategory;
  x: number;
  y: number;
  description: string;
  specialisation: string;
  capabilities: string[];
  permissions: Array<'READ' | 'WRITE' | 'EXECUTE' | 'SEARCH' | 'EMBED'>;
  modelTier: 'reasoning' | 'fast_lite' | 'balanced' | 'hybrid';
  latencyBudgetMs: number;
  status: 'active' | 'ready' | 'learning';
  exampleTask: string;
}

export interface OrchestrationEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  bidirectional: boolean;
  priority: number;
}

export interface SimulationScenario {
  id: string;
  title: string;
  tag: string;
  prompt: string;
  activeNodeIds: string[];
  activeEdgeIds: string[];
  steps: Array<{
    step: number;
    nodeId: string;
    action: string;
    detail: string;
  }>;
  resultSummary: string;
}

export const ORCHESTRATION_NODES: OrchestrationNode[] = [
  {
    id: 'kestrel-core',
    code: 'CORE-00',
    label: 'Kestrel Core Orchestrator',
    sublabel: 'Autonomous Hybrid LLM Brain',
    category: 'core',
    x: 400,
    y: 220,
    description:
      'Coordinates multi-agent dispatch, synthesizes verified context from SQLite & Google RAG, and enforces safety boundaries.',
    specialisation: 'Hybrid DAG Planning & CoT Output Synthesis',
    capabilities: [
      'Autonomous intent decomposition',
      'Specialist summoning & context fusion',
      'Code & live preview compilation',
      'Fact verification cross-referencing',
    ],
    permissions: ['READ', 'WRITE', 'EXECUTE', 'SEARCH', 'EMBED'],
    modelTier: 'hybrid',
    latencyBudgetMs: 120,
    status: 'active',
    exampleTask: 'Decomposes complex requests and coordinates specialists with zero 5-hour cutoff.',
  },
  {
    id: 'intent-router',
    code: 'ROUTER-01',
    label: 'Intent & Domain Engine',
    sublabel: 'Universal Domain Classifier',
    category: 'routing',
    x: 180,
    y: 90,
    description:
      'Dynamically identifies domain (Astronomy, Automotive, Healthcare, Finance, Code) without hardcoded static templates.',
    specialisation: 'Semantic Intent & Complexity Routing',
    capabilities: [
      'Multi-domain semantic extraction',
      'Direct vs Multi-Agent DAG triage',
      'Language detection (Hindi, Hinglish, en)',
    ],
    permissions: ['READ', 'SEARCH'],
    modelTier: 'fast_lite',
    latencyBudgetMs: 35,
    status: 'active',
    exampleTask: 'Identifies Astronomy vs Auto intent to prevent cross-domain template bleed.',
  },
  {
    id: 'fullstack-architect',
    code: 'ENG-02',
    label: 'Full-Stack Architect',
    sublabel: 'TypeScript & System Blueprints',
    category: 'engineering',
    x: 620,
    y: 90,
    description:
      'Architects multi-layer systems, database schemas, REST/RPC endpoints, and strict TypeScript contracts.',
    specialisation: 'Distributed Architecture & Clean Code',
    capabilities: [
      'TypeScript strict typing & interfaces',
      'PostgreSQL schema & B-Tree indexes',
      'Clean architecture & error boundaries',
    ],
    permissions: ['READ', 'WRITE', 'EXECUTE'],
    modelTier: 'reasoning',
    latencyBudgetMs: 95,
    status: 'ready',
    exampleTask: 'Architects database models with foreign keys and ACID transactional boundaries.',
  },
  {
    id: 'web-canvas-engine',
    code: 'ENG-03',
    label: 'Web & Canvas Architect',
    sublabel: 'HTML5, CSS Grid & Live Preview',
    category: 'engineering',
    x: 690,
    y: 230,
    description:
      'Generates self-contained, responsive HTML5 applications, CSS Grid layouts, and interactive canvas components.',
    specialisation: 'Dynamic Web & Live Preview Synthesis',
    capabilities: [
      'Zero-pill responsive CSS layouts',
      'Interactive vanilla JS / DOM events',
      'Standalone iframe rendering preview',
    ],
    permissions: ['READ', 'WRITE'],
    modelTier: 'reasoning',
    latencyBudgetMs: 85,
    status: 'ready',
    exampleTask: 'Builds a complete Astronomy observatory website with star charts and live filters.',
  },
  {
    id: 'rag-indexer',
    code: 'KNOW-04',
    label: 'RAG Vector Indexer',
    sublabel: 'SQLite Hybrid Semantic Store',
    category: 'knowledge',
    x: 610,
    y: 370,
    description:
      'Retrieves verified facts and chunked knowledge from SQLite with cosine similarity and lexical token bridging.',
    specialisation: 'Semantic Retrieval & Fact Verification',
    capabilities: [
      'Cosine similarity vector search',
      'Bilingual Hindi/English token expansion',
      'Authoritative source URL citations',
    ],
    permissions: ['READ', 'SEARCH', 'EMBED'],
    modelTier: 'fast_lite',
    latencyBudgetMs: 40,
    status: 'active',
    exampleTask: 'Cross-checks queries against 61+ verified foundation facts and 47 RAG docs.',
  },
  {
    id: 'bilingual-bridge',
    code: 'LING-05',
    label: 'Bilingual Hindi Bridge',
    sublabel: 'Devanagari & Hinglish Fluency',
    category: 'bilingual',
    x: 400,
    y: 400,
    description:
      'Preserves technical nuances across Hindi, Hinglish, and English without robotic literal translations.',
    specialisation: 'Devanagari Script & Indian Tech Lexicon',
    capabilities: [
      'Zero-mistake Devanagari grammar',
      'Indian speech pitch & cadence mapping',
      'Persistent Hindi Memory Notes',
    ],
    permissions: ['READ', 'WRITE'],
    modelTier: 'balanced',
    latencyBudgetMs: 65,
    status: 'ready',
    exampleTask: 'Explains complex data structures and algorithms in natural Hindi and Hinglish.',
  },
  {
    id: 'stem-solver',
    code: 'ENG-06',
    label: 'STEM & Logic Solver',
    sublabel: 'Algorithms & Discrete Math',
    category: 'engineering',
    x: 190,
    y: 370,
    description:
      'Solves algorithmic challenges, mathematical proofs, runtime complexity (Big-O), and low-level protocols.',
    specialisation: 'Quicksort, Graph Algorithms & Asymptotics',
    capabilities: [
      'Multi-line formatted code generation',
      'Algorithmic proof & invariant checks',
      'Type annotations & runtime profiling',
    ],
    permissions: ['READ', 'EXECUTE'],
    modelTier: 'reasoning',
    latencyBudgetMs: 80,
    status: 'ready',
    exampleTask: 'Generates recursive Quicksort with pivot partitioning and type annotations.',
  },
  {
    id: 'security-gate',
    code: 'SEC-07',
    label: 'Security & Safety Gate',
    sublabel: 'OWASP & RBAC Auditor',
    category: 'security',
    x: 110,
    y: 230,
    description:
      'Audits code for SQL injection, XSS, credential leakage, and enforces Head Admin / Member permission boundaries.',
    specialisation: 'Defensive Security & Access Control',
    capabilities: [
      'Static taint analysis & credential shield',
      'Role-based access control (RBAC) gates',
      'Approval gate for dangerous tool executions',
    ],
    permissions: ['READ', 'EXECUTE'],
    modelTier: 'reasoning',
    latencyBudgetMs: 45,
    status: 'active',
    exampleTask: 'Shields API keys and verifies authentication tokens before executing privileged ops.',
  },
  {
    id: 'training-loop',
    code: 'LEARN-08',
    label: 'Continuous Training Loop',
    sublabel: 'Autonomous Web Knowledge Sync',
    category: 'learning',
    x: 400,
    y: 40,
    description:
      'Autonomously learns across curriculum topics and Google/Wikipedia sources without requiring user data uploads.',
    specialisation: 'Autonomous Background Knowledge Expansion',
    capabilities: [
      'Wikipedia & DDG live search harvesting',
      'Semantic embedding backfill',
      'Factual ground truth verification',
    ],
    permissions: ['READ', 'WRITE', 'SEARCH', 'EMBED'],
    modelTier: 'fast_lite',
    latencyBudgetMs: 150,
    status: 'learning',
    exampleTask: 'Learns transformers, RAG, and Linux internals continuously every 45s.',
  },
];

export const ORCHESTRATION_EDGES: OrchestrationEdge[] = [
  { id: 'e-core-router', source: 'kestrel-core', target: 'intent-router', label: 'Intent Classification', bidirectional: true, priority: 1 },
  { id: 'e-core-architect', source: 'kestrel-core', target: 'fullstack-architect', label: 'Architecture & Specs', bidirectional: true, priority: 2 },
  { id: 'e-core-web', source: 'kestrel-core', target: 'web-canvas-engine', label: 'Layout & Live Preview', bidirectional: true, priority: 2 },
  { id: 'e-core-rag', source: 'kestrel-core', target: 'rag-indexer', label: 'Vector Retrieval', bidirectional: true, priority: 1 },
  { id: 'e-core-bilingual', source: 'kestrel-core', target: 'bilingual-bridge', label: 'Hindi / Hinglish Context', bidirectional: true, priority: 2 },
  { id: 'e-core-stem', source: 'kestrel-core', target: 'stem-solver', label: 'Algorithm Execution', bidirectional: true, priority: 2 },
  { id: 'e-core-sec', source: 'kestrel-core', target: 'security-gate', label: 'Safety & Taint Audit', bidirectional: true, priority: 1 },
  { id: 'e-core-train', source: 'kestrel-core', target: 'training-loop', label: 'Verified Facts Sync', bidirectional: true, priority: 1 },
  // Cross-agent bridges
  { id: 'e-router-web', source: 'intent-router', target: 'web-canvas-engine', label: 'Domain Constraints', bidirectional: false, priority: 3 },
  { id: 'e-train-rag', source: 'training-loop', target: 'rag-indexer', label: 'Embeddings Indexing', bidirectional: false, priority: 2 },
  { id: 'e-architect-sec', source: 'fullstack-architect', target: 'security-gate', label: 'Schema Audit', bidirectional: false, priority: 3 },
];

export const SIMULATION_SCENARIOS: SimulationScenario[] = [
  {
    id: 'astronomy-site',
    title: 'Domain-Aware Website Generation',
    tag: 'Web & Astronomy',
    prompt: 'Create a professional astronomy observatory website with interactive star tracker.',
    activeNodeIds: ['intent-router', 'kestrel-core', 'rag-indexer', 'web-canvas-engine', 'security-gate'],
    activeEdgeIds: ['e-core-router', 'e-core-rag', 'e-core-web', 'e-core-sec', 'e-router-web'],
    steps: [
      { step: 1, nodeId: 'intent-router', action: 'Classify Domain', detail: 'Identifies Science/Astronomy domain; excludes unrelated automotive or commerce templates.' },
      { step: 2, nodeId: 'rag-indexer', action: 'Fetch Astronomy Facts', detail: 'Retrieves verified celestial coordinates, telescope specs, and observatory data.' },
      { step: 3, nodeId: 'kestrel-core', action: 'Plan Site Hierarchy', detail: 'Structures hero telescope viewport, solar system catalog, and star chart canvas.' },
      { step: 4, nodeId: 'web-canvas-engine', action: 'Generate Live Preview', detail: 'Compiles responsive HTML5/CSS Grid layout with interactive JavaScript star chart.' },
      { step: 5, nodeId: 'security-gate', action: 'Audit Artifact', detail: 'Verifies zero external script dependencies and clean inline DOM sandboxing.' },
    ],
    resultSummary: 'Standalone Astronomy Observatory website generated with zero template cross-contamination.',
  },
  {
    id: 'bilingual-coding',
    title: 'Bilingual Hindi Programming',
    tag: 'Hindi & Code',
    prompt: 'नमस्ते केस्टरल, Python में Quicksort एल्गोरिदम को हिंदी में समझाइए।',
    activeNodeIds: ['intent-router', 'bilingual-bridge', 'stem-solver', 'kestrel-core'],
    activeEdgeIds: ['e-core-router', 'e-core-bilingual', 'e-core-stem'],
    steps: [
      { step: 1, nodeId: 'intent-router', action: 'Detect Language & Code Intent', detail: 'Recognizes Hindi Devanagari query requesting algorithmic sorting explanation.' },
      { step: 2, nodeId: 'bilingual-bridge', action: 'Contextualize Technical Terminology', detail: 'Maps pivot, recursion, and partitioning to natural Hindi/Hinglish explanations.' },
      { step: 3, nodeId: 'stem-solver', action: 'Formulate Typed Implementation', detail: 'Generates clean recursive Quicksort in Python with type hints and pivot logic.' },
      { step: 4, nodeId: 'kestrel-core', action: 'Synthesize Bilingual Response', detail: 'Fuses verified Hindi explanation with multi-line formatted code block.' },
    ],
    resultSummary: 'Fluent Hindi explanation with copy-ready typed Python Quicksort implementation.',
  },
  {
    id: 'autonomous-training',
    title: 'Autonomous LLM Training Cycle',
    tag: 'Autonomous Training',
    prompt: 'Run continuous training loop: Transformer Attention & PostgreSQL Indexing.',
    activeNodeIds: ['training-loop', 'rag-indexer', 'kestrel-core'],
    activeEdgeIds: ['e-core-train', 'e-train-rag', 'e-core-rag'],
    steps: [
      { step: 1, nodeId: 'training-loop', action: 'Harvest Verified Ground Truth', detail: 'Pulls multi-source verified data from Google/Wikipedia on B-Trees & Attention.' },
      { step: 2, nodeId: 'rag-indexer', action: 'Chunk & Backfill Embeddings', detail: 'Generates 768-dimensional vector embeddings and upserts into SQLite store.' },
      { step: 3, nodeId: 'kestrel-core', action: 'Update Model Memory', detail: 'Integrates new verified records into the active context retrieval pipeline.' },
    ],
    resultSummary: 'New verified facts and vector embeddings indexed without requiring user data files.',
  },
];

export function getNodeById(id: string): OrchestrationNode | undefined {
  return ORCHESTRATION_NODES.find((n) => n.id === id);
}

export function getConnectedEdgesForNode(nodeId: string): OrchestrationEdge[] {
  return ORCHESTRATION_EDGES.filter(
    (e) => e.source === nodeId || e.target === nodeId,
  );
}

export function getScenarioById(id: string): SimulationScenario | undefined {
  return SIMULATION_SCENARIOS.find((s) => s.id === id);
}
