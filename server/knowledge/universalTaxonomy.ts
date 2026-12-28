/**
 * Vesper Four-Layer Universal Knowledge Taxonomy
 *
 * Maps flat/legacy categories and document text into a structured hierarchy:
 *   Layer  ->  Domain (6 core domains)  ->  Subcategory (55+ topics)
 *
 * Preserves strict separation between:
 *   - core_knowledge       (general scientific, educational, humanities)
 *   - live_knowledge       (current/web-grounded updates & news)
 *   - personal_memory      (user-private context — never mixed into public store)
 *   - technical_knowledge  (CS, AI, software, engineering, APIs & official docs)
 */

export type KnowledgeLayer =
  | 'core_knowledge'
  | 'live_knowledge'
  | 'personal_memory'
  | 'technical_knowledge';

export type KnowledgeDomainId =
  | 'science_research'
  | 'technology_cs'
  | 'engineering'
  | 'business_economics'
  | 'humanities_social'
  | 'education';

export interface SubcategoryDef {
  id: string;
  label: string;
  keywords: readonly string[];
  defaultLayer: KnowledgeLayer;
  /** Whether records in this subcategory age rapidly (e.g. AI, Cybersecurity) */
  fastMoving?: boolean;
}

export interface DomainDef {
  id: KnowledgeDomainId;
  label: string;
  defaultLayer: KnowledgeLayer;
  subcategories: readonly SubcategoryDef[];
}

export const UNIVERSAL_TAXONOMY: readonly DomainDef[] = [
  {
    id: 'science_research',
    label: 'Science & Research',
    defaultLayer: 'core_knowledge',
    subcategories: [
      { id: 'physics', label: 'Physics', keywords: ['physics', 'thermodynamics', 'relativity', 'mechanics', 'optics', 'electromagnetism', 'gravity', 'cern', 'particle', 'photon', 'nuclear'], defaultLayer: 'core_knowledge' },
      { id: 'chemistry', label: 'Chemistry', keywords: ['chemistry', 'chemical', 'molecule', 'atom', 'reaction', 'periodic', 'polymer', 'catalyst', 'acid', 'battery', 'material'], defaultLayer: 'core_knowledge' },
      { id: 'biology', label: 'Biology', keywords: ['biology', 'cell', 'microorganism', 'bacteria', 'virus', 'fungi', 'photosynthesis', 'mitochondria', 'anatomy', 'organ', 'heart', 'brain', 'physiology', 'medicine', 'healthcare', 'ecology'], defaultLayer: 'core_knowledge' },
      { id: 'astronomy', label: 'Astronomy', keywords: ['astronomy', 'star', 'planet', 'galaxy', 'solar', 'telescope', 'isro', 'nasa', 'space', 'orbit', 'satellite', 'moon', 'mars', 'exoplanet'], defaultLayer: 'core_knowledge' },
      { id: 'astrophysics', label: 'Astrophysics', keywords: ['astrophysics', 'black hole', 'supernova', 'neutron star', 'stellar evolution', 'cosmology', 'dark matter', 'redshift', 'gravitational wave'], defaultLayer: 'core_knowledge' },
      { id: 'mathematics', label: 'Mathematics', keywords: ['mathematics', 'math', 'algebra', 'geometry', 'calculus', 'linear algebra', 'statistics', 'probability', 'bayesian', 'theorem', 'equation', 'prime', 'derivative', 'integral', 'matrix'], defaultLayer: 'core_knowledge' },
      { id: 'genetics', label: 'Genetics', keywords: ['genetics', 'dna', 'rna', 'gene', 'genome', 'crispr', 'chromosome', 'mutation', 'heredity', 'mrna'], defaultLayer: 'core_knowledge' },
      { id: 'environmental_science', label: 'Environmental Science', keywords: ['environment', 'climate', 'ecosystem', 'carbon', 'renewable', 'sustainability', 'biodiversity', 'pollution', 'energy'], defaultLayer: 'core_knowledge' },
      { id: 'quantum_mechanics', label: 'Quantum Mechanics', keywords: ['quantum', 'qubit', 'superposition', 'entanglement', 'schrodinger', 'heisenberg', 'wavefunction'], defaultLayer: 'core_knowledge' },
      { id: 'scientific_discoveries', label: 'Scientific Discoveries', keywords: ['discovery', 'nobel', 'experiment', 'breakthrough', 'scientific method', 'hypothesis', 'theory'], defaultLayer: 'core_knowledge' },
    ],
  },
  {
    id: 'technology_cs',
    label: 'Technology & Computer Science',
    defaultLayer: 'technical_knowledge',
    subcategories: [
      { id: 'artificial_intelligence', label: 'Artificial Intelligence', keywords: ['artificial intelligence', 'ai', 'reasoning', 'agent', 'knowledge graph', 'expert system', 'search heuristic'], defaultLayer: 'technical_knowledge', fastMoving: true },
      { id: 'machine_learning', label: 'Machine Learning', keywords: ['machine learning', 'ml', 'supervised', 'unsupervised', 'reinforcement', 'regression', 'classification', 'gradient descent', 'overfitting'], defaultLayer: 'technical_knowledge', fastMoving: true },
      { id: 'deep_learning', label: 'Deep Learning', keywords: ['deep learning', 'cnn', 'rnn', 'diffusion', 'backpropagation', 'embedding', 'vector', 'attention'], defaultLayer: 'technical_knowledge', fastMoving: true },
      { id: 'neural_networks', label: 'Neural Networks', keywords: ['neural network', 'perceptron', 'activation', 'layer', 'weights', 'transformer'], defaultLayer: 'technical_knowledge', fastMoving: true },
      { id: 'large_language_models', label: 'Large Language Models', keywords: ['llm', 'large language model', 'gpt', 'gemini', 'prompt engineering', 'rag', 'retrieval-augmented', 'fine-tuning', 'tokenization', 'context engineering', 'hallucination', 'generative ai'], defaultLayer: 'technical_knowledge', fastMoving: true },
      { id: 'software_engineering', label: 'Software Engineering', keywords: ['software engineering', 'architecture', 'design pattern', 'testing', 'ci/cd', 'devops', 'git', 'adr', 'microservices', 'refactoring', 'api', 'rest', 'graphql', 'websocket', 'distributed', 'backend', 'frontend', 'web engineering'], defaultLayer: 'technical_knowledge', fastMoving: true },
      { id: 'programming_languages', label: 'Programming Languages', keywords: ['python', 'javascript', 'typescript', 'java', 'c++', 'rust', 'go', 'react', 'next.js', 'node.js', 'html', 'css', 'compiler', 'async'], defaultLayer: 'technical_knowledge', fastMoving: true },
      { id: 'cloud_computing', label: 'Cloud Computing', keywords: ['cloud', 'kubernetes', 'docker', 'container', 'linux', 'cgroups', 'namespace', 'serverless', 'aws', 'gcp', 'azure', 'scaling', 'load balancing', 'systemd'], defaultLayer: 'technical_knowledge', fastMoving: true },
      { id: 'cybersecurity', label: 'Cybersecurity', keywords: ['cybersecurity', 'security', 'oauth', 'oidc', 'tls', 'https', 'ssl', 'x.509', 'pki', 'encryption', 'cryptography', 'zero trust', 'csrf', 'xss', 'sql injection', 'authentication', 'authorization', 'jwt', 'certificate', 'firewall', 'networking', 'http/2', 'http/3', 'tcp', 'dns'], defaultLayer: 'technical_knowledge', fastMoving: true },
      { id: 'robotics', label: 'Robotics', keywords: ['robotics', 'robot', 'actuator', 'sensor', 'kinematics', 'autonomous', 'slam', 'ros'], defaultLayer: 'technical_knowledge', fastMoving: true },
      { id: 'database_engineering', label: 'Database Engineering', keywords: ['database', 'sql', 'postgresql', 'postgres', 'sqlite', 'index', 'b-tree', 'acid', 'transaction', 'normalization', 'sharding', 'replication', 'nosql', 'redis', 'pgvector', 'wal'], defaultLayer: 'technical_knowledge', fastMoving: true },
      { id: 'computer_architecture', label: 'Computer Architecture', keywords: ['cpu', 'gpu', 'memory', 'cache', 'operating system', 'kernel', 'instruction set', 'pipeline', 'hardware', 'semiconductor', 'transistor', 'riscv', 'arm'], defaultLayer: 'technical_knowledge' },
    ],
  },
  {
    id: 'engineering',
    label: 'Engineering',
    defaultLayer: 'technical_knowledge',
    subcategories: [
      { id: 'mechanical_engineering', label: 'Mechanical Engineering', keywords: ['mechanical', 'cad', 'stress', 'fluid', 'heat transfer', 'gear', 'turbine', 'manufacturing'], defaultLayer: 'technical_knowledge' },
      { id: 'electrical_engineering', label: 'Electrical Engineering', keywords: ['electrical', 'power grid', 'transformer', 'voltage', 'circuit', 'motor', 'ac/dc', 'grid'], defaultLayer: 'technical_knowledge' },
      { id: 'civil_engineering', label: 'Civil Engineering', keywords: ['civil', 'concrete', 'bridge', 'structural', 'foundation', 'surveying', 'geotechnical'], defaultLayer: 'technical_knowledge' },
      { id: 'aerospace_engineering', label: 'Aerospace Engineering', keywords: ['aerospace', 'aerodynamics', 'propulsion', 'rocket', 'avionics', 'wing', 'mach', 'spacecraft'], defaultLayer: 'technical_knowledge' },
      { id: 'electronics', label: 'Electronics', keywords: ['electronics', 'pcb', 'microcontroller', 'diode', 'mosfet', 'fpga', 'signal processing', 'amplifier'], defaultLayer: 'technical_knowledge' },
      { id: 'industrial_engineering', label: 'Industrial Engineering', keywords: ['industrial', 'lean', 'six sigma', 'supply chain', 'ergonomics', 'quality control'], defaultLayer: 'technical_knowledge' },
      { id: 'automotive_engineering', label: 'Automotive Engineering', keywords: ['automotive', 'electric vehicle', 'ev', 'drivetrain', 'chassis', 'brake', 'sae', 'mobility', 'adas'], defaultLayer: 'technical_knowledge', fastMoving: true },
    ],
  },
  {
    id: 'business_economics',
    label: 'Business & Economics',
    defaultLayer: 'core_knowledge',
    subcategories: [
      { id: 'business_management', label: 'Business Management', keywords: ['management', 'leadership', 'organization', 'productivity', 'okr', 'governance'], defaultLayer: 'core_knowledge' },
      { id: 'entrepreneurship', label: 'Entrepreneurship', keywords: ['entrepreneurship', 'startup', 'venture', 'founder', 'mvp', 'seed funding'], defaultLayer: 'core_knowledge' },
      { id: 'marketing', label: 'Marketing', keywords: ['marketing', 'brand', 'seo', 'funnel', 'conversion', 'positioning', 'customer acquisition'], defaultLayer: 'core_knowledge' },
      { id: 'finance', label: 'Finance', keywords: ['finance', 'valuation', 'investment', 'interest rate', 'bond', 'equity', 'capital', 'portfolio'], defaultLayer: 'core_knowledge' },
      { id: 'accounting', label: 'Accounting', keywords: ['accounting', 'balance sheet', 'income statement', 'cash flow', 'gaap', 'ifrs', 'ledger'], defaultLayer: 'core_knowledge' },
      { id: 'economics', label: 'Economics', keywords: ['economics', 'economy', 'inflation', 'gdp', 'monetary', 'fiscal', 'supply and demand', 'imf', 'central bank', 'trade'], defaultLayer: 'core_knowledge' },
      { id: 'business_strategy', label: 'Business Strategy', keywords: ['strategy', 'moat', 'competitive advantage', 'porter', 'pricing', 'market share'], defaultLayer: 'core_knowledge' },
      { id: 'operations_management', label: 'Operations Management', keywords: ['operations', 'logistics', 'inventory', 'throughput', 'sla', 'bottleneck'], defaultLayer: 'core_knowledge' },
      { id: 'project_management', label: 'Project Management', keywords: ['project management', 'agile', 'scrum', 'kanban', 'gantt', 'milestone', 'risk register'], defaultLayer: 'core_knowledge' },
    ],
  },
  {
    id: 'humanities_social',
    label: 'Humanities & Social Sciences',
    defaultLayer: 'core_knowledge',
    subcategories: [
      { id: 'history', label: 'History', keywords: ['history', 'historical', 'ancient', 'empire', 'revolution', 'medieval', 'renaissance', 'civilization', 'independence'], defaultLayer: 'core_knowledge' },
      { id: 'geography', label: 'Geography', keywords: ['geography', 'continent', 'river', 'mountain', 'ocean', 'latitude', 'longitude', 'topography', 'country'], defaultLayer: 'core_knowledge' },
      { id: 'philosophy', label: 'Philosophy', keywords: ['philosophy', 'ethics', 'epistemology', 'logic', 'metaphysics', 'aristotle', 'kant', 'stoicism'], defaultLayer: 'core_knowledge' },
      { id: 'psychology', label: 'Psychology', keywords: ['psychology', 'cognitive', 'memory', 'behavior', 'bias', 'perception', 'emotion'], defaultLayer: 'core_knowledge' },
      { id: 'sociology', label: 'Sociology', keywords: ['sociology', 'society', 'institution', 'demographics', 'social norm', 'stratification'], defaultLayer: 'core_knowledge' },
      { id: 'political_science', label: 'Political Science', keywords: ['political', 'constitution', 'civics', 'democracy', 'parliament', 'law', 'legislation', 'sovereignty', 'policy'], defaultLayer: 'core_knowledge' },
      { id: 'literature', label: 'Literature', keywords: ['literature', 'novel', 'poetry', 'drama', 'author', 'narrative', 'shakespeare'], defaultLayer: 'core_knowledge' },
      { id: 'languages', label: 'Languages', keywords: ['language', 'linguistics', 'grammar', 'syntax', 'hindi', 'english', 'hinglish', 'devanagari', 'sanskrit', 'translation'], defaultLayer: 'core_knowledge' },
      { id: 'world_cultures', label: 'World Cultures', keywords: ['culture', 'heritage', 'tradition', 'festival', 'art', 'music', 'religion', 'mythology'], defaultLayer: 'core_knowledge' },
    ],
  },
  {
    id: 'education',
    label: 'Education',
    defaultLayer: 'core_knowledge',
    subcategories: [
      { id: 'school_level', label: 'School-Level Subjects', keywords: ['school', 'ncert', 'cbse', 'high school', 'secondary', 'curriculum', 'syllabus'], defaultLayer: 'core_knowledge' },
      { id: 'university_level', label: 'University-Level Concepts', keywords: ['university', 'undergraduate', 'graduate', 'lecture', 'textbook', 'degree'], defaultLayer: 'core_knowledge' },
      { id: 'competitive_exams', label: 'Competitive Examinations', keywords: ['jee', 'neet', 'upsc', 'gate', 'sat', 'gre', 'exam', 'aptitude'], defaultLayer: 'core_knowledge' },
      { id: 'professional_education', label: 'Professional Education', keywords: ['certification', 'career', 'craft', 'mentorship', 'study method', 'spaced repetition'], defaultLayer: 'core_knowledge' },
      { id: 'technical_education', label: 'Technical Education', keywords: ['tutorial', 'bootcamp', 'lab', 'hands-on', 'workshop', 'documentation guide'], defaultLayer: 'technical_knowledge' },
      { id: 'research_methodology', label: 'Research Methodologies', keywords: ['research methodology', 'peer review', 'meta-analysis', 'p-value', 'citation', 'literature review', 'experimental design'], defaultLayer: 'core_knowledge' },
    ],
  },
] as const;

export interface TaxonomyClassification {
  layer: KnowledgeLayer;
  domainId: KnowledgeDomainId;
  domainLabel: string;
  subcategoryId: string;
  subcategoryLabel: string;
  fastMoving: boolean;
  confidence: number;
  matchedKeywords: string[];
}

function escapeRe(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countKeywordHit(textLower: string, keyword: string): boolean {
  if (keyword.includes(' ') || keyword.includes('/') || keyword.includes('+') || keyword.includes('-')) {
    return textLower.includes(keyword);
  }
  const re = new RegExp(`\\b${escapeRe(keyword)}\\b`, 'i');
  return re.test(textLower);
}

/**
 * Deterministically classifies any knowledge record (verified fact, document,
 * or user query) into Vesper's 4-layer / 6-domain universal taxonomy.
 */
export function classifyKnowledgeTaxonomy(input: {
  title?: string;
  summary?: string;
  rawCategory?: string;
}): TaxonomyClassification {
  const titleLower = (input.title ?? '').toLowerCase();
  const catLower = (input.rawCategory ?? '').toLowerCase();
  const bodyLower = (input.summary ?? '').toLowerCase();

  let bestScore = -1;
  let bestDomain: DomainDef = UNIVERSAL_TAXONOMY[1]; // Technology default only if nothing matches
  let bestSub: SubcategoryDef = UNIVERSAL_TAXONOMY[1].subcategories[5];
  let bestKeywords: string[] = [];

  for (const domain of UNIVERSAL_TAXONOMY) {
    for (const sub of domain.subcategories) {
      let score = 0;
      const matched: string[] = [];
      const labelLower = sub.label.toLowerCase();
      if (titleLower && titleLower.includes(labelLower)) {
        score += 6;
        matched.push(sub.label);
      }
      for (const kw of sub.keywords) {
        const kwLower = kw.toLowerCase();
        const isPhrase = kwLower.includes(' ');
        const specificity = (isPhrase ? 1.8 : 0) + Math.min(0.8, kwLower.length * 0.04);
        let hit = false;
        if (titleLower && countKeywordHit(titleLower, kwLower)) {
          score += 3 + specificity;
          hit = true;
        }
        if (catLower && countKeywordHit(catLower, kwLower)) {
          score += 2.2 + specificity * 0.5;
          hit = true;
        }
        if (bodyLower && countKeywordHit(bodyLower, kwLower)) {
          score += 1 + (isPhrase ? 0.6 : 0);
          hit = true;
        }
        if (hit) matched.push(kw);
      }

      if (score > bestScore) {
        bestScore = score;
        bestDomain = domain;
        bestSub = sub;
        bestKeywords = matched;
      }
    }
  }

  // Fallback check if category itself hints strongly at a domain
  if (bestScore <= 0) {
    if (/bio|chem|phys|space|astro|science|health|med/.test(catLower)) {
      bestDomain = UNIVERSAL_TAXONOMY[0];
      bestSub = UNIVERSAL_TAXONOMY[0].subcategories[0];
    } else if (/econ|financ|business|market/.test(catLower)) {
      bestDomain = UNIVERSAL_TAXONOMY[3];
      bestSub = UNIVERSAL_TAXONOMY[3].subcategories[5];
    } else if (/hist|civic|geog|lang|culture|humanit/.test(catLower)) {
      bestDomain = UNIVERSAL_TAXONOMY[4];
      bestSub = UNIVERSAL_TAXONOMY[4].subcategories[0];
    } else if (/edu|learn|study/.test(catLower)) {
      bestDomain = UNIVERSAL_TAXONOMY[5];
      bestSub = UNIVERSAL_TAXONOMY[5].subcategories[0];
    } else if (/auto|mech|electr|civil|aero/.test(catLower)) {
      bestDomain = UNIVERSAL_TAXONOMY[2];
      bestSub = UNIVERSAL_TAXONOMY[2].subcategories[0];
    }
  }

  const confidence =
    bestScore <= 0
      ? 0.2
      : Number(Math.min(0.99, 0.35 + bestScore * 0.08).toFixed(2));

  return {
    layer: bestSub.defaultLayer,
    domainId: bestDomain.id,
    domainLabel: bestDomain.label,
    subcategoryId: bestSub.id,
    subcategoryLabel: bestSub.label,
    fastMoving: Boolean(bestSub.fastMoving),
    confidence,
    matchedKeywords: bestKeywords.slice(0, 8),
  };
}

export function listAllTaxonomyNodes(): Array<{
  domainId: KnowledgeDomainId;
  domainLabel: string;
  subcategoryId: string;
  subcategoryLabel: string;
  defaultLayer: KnowledgeLayer;
  fastMoving: boolean;
}> {
  const rows: Array<{
    domainId: KnowledgeDomainId;
    domainLabel: string;
    subcategoryId: string;
    subcategoryLabel: string;
    defaultLayer: KnowledgeLayer;
    fastMoving: boolean;
  }> = [];
  for (const domain of UNIVERSAL_TAXONOMY) {
    for (const sub of domain.subcategories) {
      rows.push({
        domainId: domain.id,
        domainLabel: domain.label,
        subcategoryId: sub.id,
        subcategoryLabel: sub.label,
        defaultLayer: sub.defaultLayer,
        fastMoving: Boolean(sub.fastMoving),
      });
    }
  }
  return rows;
}
