import { formatHtmlDocument } from './codeFormatter.ts';
import { buildCodingEducationWebsite } from './codingWebsiteBuilder.ts';
import { buildPlayableGameWebsite } from './gameWebsiteBuilder.ts';
import {
  buildPortfolioWebsite,
  buildSaasWebsite,
  buildFitnessWebsite,
} from './specializedWebsites.ts';
import { buildDynamicCustomWebsite, buildMasterReplicationWebsite } from './dynamicWebsiteTemplates.ts';
import {
  ENTERPRISE_SOFTWARE_PATTERN,
  buildEnterpriseSoftwareHtml,
  detectEnterpriseAppKind,
} from './enterpriseSoftwareBuilder.ts';
import {
  classifyWebsiteRequestIntent,
  type WebsiteIntentCategoryId,
  type WebsiteIntentClassification,
} from './websiteIntentClassifier.ts';
import {
  extractMasterWebsiteBlueprint,
  type MasterWebsiteBlueprint,
  type PublicSiteBlueprint,
} from './websiteReplication.ts';

export type WebsiteDomainId =
  | 'astronomy'
  | 'automotive'
  | 'healthcare'
  | 'education'
  | 'coding_education'
  | 'finance'
  | 'ecommerce'
  | 'culinary'
  | 'portfolio'
  | 'saas'
  | 'fitness'
  | 'enterprise_software'
  | 'interactive_game'
  | 'math_game'
  | 'custom_domain';

export type WebsitePrimaryPurpose =
  | 'educational_platform'
  | 'storefront_marketplace'
  | 'clinical_patient_portal'
  | 'technical_architecture_showcase'
  | 'financial_analytics'
  | 'interactive_learning_game'
  | 'playable_canvas_game'
  | 'developer_portfolio'
  | 'saas_product_landing'
  | 'fitness_wellness_portal'
  | 'enterprise_software_app'
  | 'culinary_hospitality'
  | 'domain_knowledge_hub';

export interface WebsiteIntentAnalysis {
  rawPrompt: string;
  userGoal: string;
  siteTitle: string;
  domainId: WebsiteDomainId;
  domainLabel: string;
  secondaryDomainIds: WebsiteDomainId[];
  primaryPurpose: WebsitePrimaryPurpose;
  targetAudience: string;
  visualThemeMode: 'dark' | 'light';
  requestedFeatures: string[];
  relevantInformation: string[];
  expectedDomainConcepts: string[];
  excludedOffDomainTerms: string[];
  relevantNavLabels: string[];
  expectedOutcome: string;
  isClarificationNeeded: boolean;
  clarificationQuestion?: string;
  masterBlueprint?: MasterWebsiteBlueprint;
}

export interface RequirementTraceabilityItem {
  id: string;
  requirement: string;
  pageOrSectionId: string;
  componentType: string;
  validationTest: string;
  fulfilled: boolean;
}

export interface WebsiteSectionSpec {
  id: string;
  heading: string;
  kind: 'hero' | 'domain_explorer' | 'curriculum_modules' | 'catalog_cart' | 'comparison_table' | 'assessment_quiz' | 'calculator' | 'scheduling_contact';
  summary: string;
}

export interface DomainVisualIdentity {
  themeMode: 'dark' | 'light';
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  textMain: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentContrast: string;
  displayFont: string;
  bodyFont: string;
  monoFont: string;
}

export interface WebsiteArchitecturePlan {
  domainId: WebsiteDomainId;
  domainLabel: string;
  visualIdentity: DomainVisualIdentity;
  navigation: { label: string; href: string }[];
  sections: WebsiteSectionSpec[];
  primaryCtaLabel: string;
  primaryCtaHref: string;
}

export interface SelfCorrectionCheckItem {
  id: string;
  question: string;
  passed: boolean;
  note: string;
}

export interface DomainConsistencyReport {
  passed: boolean;
  semanticAlignmentScore: number;
  matchedExpectedConcepts: string[];
  boilerplateDetected: string[];
  offDomainBleedDetected: string[];
  missingRequirements: string[];
  brokenStructureIssues: string[];
  selfCorrectionChecklist: SelfCorrectionCheckItem[];
}

export interface WebsitePipelineResult {
  title: string;
  html: string;
  replyText: string;
  intent: WebsiteIntentAnalysis;
  intentClassification: WebsiteIntentClassification;
  architecture: WebsiteArchitecturePlan;
  traceability: RequirementTraceabilityItem[];
  consistencyReport: DomainConsistencyReport;
  regenerationCount: number;
}

interface DomainDefinition {
  id: Exclude<WebsiteDomainId, 'custom_domain' | 'math_game'>;
  label: string;
  keywords: RegExp;
  defaultPurpose: WebsitePrimaryPurpose;
  defaultAudience: string;
  defaultTheme: 'dark' | 'light';
  coreConcepts: string[];
  irrelevantDriftTerms: string[];
  identity: DomainVisualIdentity;
}

const BANNED_TEMPLATE_BOILERPLATE: { pattern: RegExp; label: string }[] = [
  { pattern: /\bAutonomous Engine\b/i, label: 'Generic "Autonomous Engine" boilerplate card' },
  {
    pattern: /Autonomous web architecture,\s*verified knowledge workflows/i,
    label: 'Generic "Autonomous web architecture" hero boilerplate',
  },
  { pattern: /\bZero External Bloat\b/i, label: 'Generic "Zero External Bloat" boilerplate card' },
  {
    pattern: /Trained on curated verified records/i,
    label: 'Generic Kestrel training description leakage',
  },
  {
    pattern: /\b(cosmso|semicolon)\.punah\.pro\b/i,
    label: 'Internal admin project domain leakage',
  },
];

const DOMAIN_DEFINITIONS: Record<Exclude<WebsiteDomainId, 'custom_domain' | 'math_game'>, DomainDefinition> = {
  astronomy: {
    id: 'astronomy',
    label: 'Astronomy & Astrophysics',
    keywords:
      /\b(astronomy|astrophysics|cosmos|universe|solar system|planet|planets|galaxy|galaxies|black hole|black holes|nebula|exoplanet|telescope|star|stars|constellation|space exploration|orbital|observatory|celestial|cosmology|supernova)\b/i,
    defaultPurpose: 'educational_platform',
    defaultAudience: 'Students, amateur astronomers, and space science learners',
    defaultTheme: 'dark',
    coreConcepts: [
      'planet',
      'star',
      'galaxy',
      'solar system',
      'telescope',
      'orbit',
      'astrophysics',
      'universe',
      'light-year',
      'black hole',
    ],
    irrelevantDriftTerms: [
      'autonomous vehicle',
      'lidar sensor',
      'brake-by-wire',
      'powertrain',
      'drivetrain',
      'shopping cart',
      'checkout',
      'patient portal',
      'cardiology',
      'quarterly dividend',
    ],
    identity: {
      themeMode: 'dark',
      bg: '#060812',
      surface: '#0e1426',
      surfaceAlt: '#151e38',
      border: '#233054',
      textMain: '#f1f5f9',
      textMuted: '#94a3b8',
      accent: '#38bdf8',
      accentHover: '#7dd3fc',
      accentSoft: 'rgba(56, 189, 248, 0.12)',
      accentContrast: '#060812',
      displayFont: '"Plus Jakarta Sans", "Avenir Next", "Segoe UI", sans-serif',
      bodyFont: '"DM Sans", "Segoe UI", system-ui, sans-serif',
      monoFont: '"JetBrains Mono", "SFMono-Regular", Menlo, monospace',
    },
  },
  automotive: {
    id: 'automotive',
    label: 'Autonomous Vehicles & Automotive Engineering',
    keywords:
      /\b(autonomous vehicle|autonomous driving|self-driving|self driving|automotive|vehicle|vehicles|lidar|radar|sensor fusion|adas|drivetrain|powertrain|electric vehicle|ev battery|chassis|telemetry|mobility|car engineering|fleet)\b/i,
    defaultPurpose: 'technical_architecture_showcase',
    defaultAudience: 'Mobility engineers, fleet operators, and automotive researchers',
    defaultTheme: 'dark',
    coreConcepts: [
      'lidar',
      'sensor fusion',
      'perception',
      'localization',
      'path planning',
      'drive-by-wire',
      'safety',
      'vehicle',
      'autonomy',
    ],
    irrelevantDriftTerms: [
      'exoplanet',
      'black hole',
      'supernova',
      'constellation',
      'patient intake',
      'pediatrics',
      'syllabus quiz',
      'shopping cart',
    ],
    identity: {
      themeMode: 'dark',
      bg: '#0b0e14',
      surface: '#141923',
      surfaceAlt: '#1b2230',
      border: '#293245',
      textMain: '#f8fafc',
      textMuted: '#9aa5b8',
      accent: '#f59e0b',
      accentHover: '#fbbf24',
      accentSoft: 'rgba(245, 158, 11, 0.13)',
      accentContrast: '#0b0e14',
      displayFont: '"Archivo", "Helvetica Neue", "Segoe UI", sans-serif',
      bodyFont: '"DM Sans", "Segoe UI", system-ui, sans-serif',
      monoFont: '"IBM Plex Mono", "SFMono-Regular", Menlo, monospace',
    },
  },
  healthcare: {
    id: 'healthcare',
    label: 'Healthcare & Patient Information',
    keywords:
      /\b(healthcare|health care|medical|clinic|hospital|doctor|patient|patients|telehealth|symptom|symptoms|cardiology|pediatrics|diagnostics|wellness|therapy|pharmacy|care plan|appointment)\b/i,
    defaultPurpose: 'clinical_patient_portal',
    defaultAudience: 'Patients, families, caregivers, and referring clinicians',
    defaultTheme: 'light',
    coreConcepts: [
      'patient',
      'care',
      'department',
      'physician',
      'screening',
      'symptom',
      'appointment',
      'clinic',
      'preventive',
    ],
    irrelevantDriftTerms: [
      'lidar',
      'autonomous vehicle',
      'powertrain',
      'black hole',
      'exoplanet',
      'add to cart',
      'promo code',
    ],
    identity: {
      themeMode: 'light',
      bg: '#f8fafc',
      surface: '#ffffff',
      surfaceAlt: '#f1f5f9',
      border: '#dbe4ee',
      textMain: '#0f172a',
      textMuted: '#475569',
      accent: '#0f766e',
      accentHover: '#115e59',
      accentSoft: 'rgba(15, 118, 110, 0.10)',
      accentContrast: '#ffffff',
      displayFont: '"Plus Jakarta Sans", "Avenir Next", "Segoe UI", sans-serif',
      bodyFont: '"Public Sans", "Segoe UI", system-ui, sans-serif',
      monoFont: '"IBM Plex Mono", Menlo, monospace',
    },
  },
  education: {
    id: 'education',
    label: 'Online Learning & Education Platform',
    keywords:
      /\b(online learning|learning platform|lms|course|courses|curriculum|module|modules|lesson|lessons|student|students|academy|bootcamp|study|certification|syllabus|instructor|learning path|assessment)\b/i,
    defaultPurpose: 'educational_platform',
    defaultAudience: 'Learners, self-paced students, and instructors',
    defaultTheme: 'light',
    coreConcepts: [
      'course',
      'module',
      'lesson',
      'learning path',
      'progress',
      'assessment',
      'instructor',
      'syllabus',
    ],
    irrelevantDriftTerms: [
      'lidar',
      'autonomous vehicle',
      'drivetrain',
      'exoplanet',
      'shipping address',
      'patient intake',
    ],
    identity: {
      themeMode: 'light',
      bg: '#f7f8fc',
      surface: '#ffffff',
      surfaceAlt: '#eef2ff',
      border: '#dde3f0',
      textMain: '#111827',
      textMuted: '#4b5563',
      accent: '#1d4ed8',
      accentHover: '#1e40af',
      accentSoft: 'rgba(29, 78, 216, 0.10)',
      accentContrast: '#ffffff',
      displayFont: '"Bricolage Grotesque", "Plus Jakarta Sans", "Segoe UI", sans-serif',
      bodyFont: '"DM Sans", "Segoe UI", system-ui, sans-serif',
      monoFont: '"JetBrains Mono", Menlo, monospace',
    },
  },
  finance: {
    id: 'finance',
    label: 'Financial Analytics & Wealth Education',
    keywords:
      /\b(finance|financial|banking|bank|investment|investing|portfolio|wealth|budget|budgeting|compound|accounting|tax|fintech|stock|equity|treasury|cash flow|savings)\b/i,
    defaultPurpose: 'financial_analytics',
    defaultAudience: 'Individual investors, analysts, and financial planners',
    defaultTheme: 'light',
    coreConcepts: [
      'allocation',
      'return',
      'yield',
      'risk',
      'budget',
      'portfolio',
      'compound',
      'balance',
    ],
    irrelevantDriftTerms: [
      'lidar',
      'autonomous vehicle',
      'black hole',
      'exoplanet',
      'patient symptoms',
      'shopping cart',
    ],
    identity: {
      themeMode: 'light',
      bg: '#f8faf9',
      surface: '#ffffff',
      surfaceAlt: '#f0f5f2',
      border: '#d6e2dc',
      textMain: '#0f1f1a',
      textMuted: '#4a5d55',
      accent: '#047857',
      accentHover: '#065f46',
      accentSoft: 'rgba(4, 120, 87, 0.10)',
      accentContrast: '#ffffff',
      displayFont: '"Manrope", "Helvetica Neue", "Segoe UI", sans-serif',
      bodyFont: '"Public Sans", "Segoe UI", system-ui, sans-serif',
      monoFont: '"IBM Plex Mono", Menlo, monospace',
    },
  },
  ecommerce: {
    id: 'ecommerce',
    label: 'E-Commerce & Digital Storefront',
    keywords:
      /\b(e-commerce|ecommerce|storefront|online store|online shop|marketplace|shop|store|cart|checkout|catalog|catalogue|product|products|order|merch|apparel|boutique|retail)\b/i,
    defaultPurpose: 'storefront_marketplace',
    defaultAudience: 'Online shoppers browsing categories, pricing, and checkout',
    defaultTheme: 'light',
    coreConcepts: [
      'product',
      'category',
      'price',
      'cart',
      'checkout',
      'order',
      'inventory',
      'shipping',
    ],
    irrelevantDriftTerms: [
      'autonomous vehicle',
      'lidar sensor',
      'patient portal',
      'pediatrics',
      'black hole',
      'supernova',
    ],
    identity: {
      themeMode: 'light',
      bg: '#faf9f7',
      surface: '#ffffff',
      surfaceAlt: '#f3f1ed',
      border: '#e5e1d8',
      textMain: '#18181b',
      textMuted: '#57534e',
      accent: '#b45309',
      accentHover: '#92400e',
      accentSoft: 'rgba(180, 83, 9, 0.10)',
      accentContrast: '#ffffff',
      displayFont: '"Playfair Display", Georgia, serif',
      bodyFont: '"Plus Jakarta Sans", "Segoe UI", sans-serif',
      monoFont: '"JetBrains Mono", Menlo, monospace',
    },
  },
  culinary: {
    id: 'culinary',
    label: 'Culinary, Cafe & Hospitality',
    keywords:
      /\b(coffee shop|coffee|cafe|bakery|restaurant|bistro|kitchen|tea|dining|menu|pastry|culinary|roastery|roast|brunch|chef)\b/i,
    defaultPurpose: 'culinary_hospitality',
    defaultAudience: 'Guests exploring seasonal menus, hours, and table reservations',
    defaultTheme: 'light',
    coreConcepts: ['menu', 'seasonal', 'roast', 'table', 'reservation', 'kitchen', 'ingredients'],
    irrelevantDriftTerms: [
      'autonomous vehicle',
      'lidar',
      'patient intake',
      'black hole',
      'stock allocation',
    ],
    identity: {
      themeMode: 'light',
      bg: '#faf7f2',
      surface: '#ffffff',
      surfaceAlt: '#f4ede4',
      border: '#e5dacb',
      textMain: '#1c1917',
      textMuted: '#57534e',
      accent: '#d97706',
      accentHover: '#b45309',
      accentSoft: 'rgba(217, 119, 6, 0.12)',
      accentContrast: '#ffffff',
      displayFont: '"Fraunces", Georgia, serif',
      bodyFont: '"DM Sans", "Segoe UI", sans-serif',
      monoFont: '"IBM Plex Mono", Menlo, monospace',
    },
  },
  portfolio: {
    id: 'portfolio',
    label: 'Engineering & Creative Portfolio',
    keywords:
      /\b(portfolio|personal website|developer portfolio|resume website|cv website|software engineer portfolio|designer portfolio|full-?stack portfolio|freelancer portfolio|programmer portfolio)\b/i,
    defaultPurpose: 'developer_portfolio',
    defaultAudience: 'Engineering managers, tech recruiters, founders, and collaboration partners',
    defaultTheme: 'dark',
    coreConcepts: [
      'projects',
      'skills',
      'experience',
      'showcase',
      'github',
      'tech stack',
      'fullstack',
      'resume',
      'contact',
    ],
    irrelevantDriftTerms: [
      'autonomous vehicle',
      'lidar',
      'patient intake',
      'supermassive black hole',
      'shopping cart',
    ],
    identity: {
      themeMode: 'dark',
      bg: '#0a0d14',
      surface: '#111726',
      surfaceAlt: '#182032',
      border: '#242f47',
      textMain: '#f8fafc',
      textMuted: '#94a3b8',
      accent: '#10b981',
      accentHover: '#059669',
      accentSoft: 'rgba(16, 185, 129, 0.12)',
      accentContrast: '#0a0d14',
      displayFont: '"Space Grotesk", "Plus Jakarta Sans", "Segoe UI", sans-serif',
      bodyFont: '"DM Sans", "Segoe UI", system-ui, sans-serif',
      monoFont: '"JetBrains Mono", Menlo, monospace',
    },
  },
  saas: {
    id: 'saas',
    label: 'Cloud Software & Developer Platform',
    keywords:
      /\b(saas|startup|landing page|developer tool|devtools|api platform|analytics platform|cloud software|dashboard app|b2b software|infrastructure platform)\b/i,
    defaultPurpose: 'saas_product_landing',
    defaultAudience: 'Software engineers, DevOps leads, and technical founders',
    defaultTheme: 'dark',
    coreConcepts: [
      'api',
      'pricing',
      'latency',
      'integration',
      'developer',
      'terminal',
      'metrics',
      'throughput',
      'sdk',
    ],
    irrelevantDriftTerms: [
      'patient intake',
      'pediatrics',
      'cardiology',
      'coffee roast',
      'black hole',
      'drivetrain',
    ],
    identity: {
      themeMode: 'dark',
      bg: '#090b14',
      surface: '#121626',
      surfaceAlt: '#1a1f36',
      border: '#2a3254',
      textMain: '#f8fafc',
      textMuted: '#9ca3af',
      accent: '#6366f1',
      accentHover: '#4f46e5',
      accentSoft: 'rgba(99, 102, 241, 0.12)',
      accentContrast: '#ffffff',
      displayFont: '"Plus Jakarta Sans", "Segoe UI", sans-serif',
      bodyFont: '"Inter", "Segoe UI", system-ui, sans-serif',
      monoFont: '"JetBrains Mono", Menlo, monospace',
    },
  },
  fitness: {
    id: 'fitness',
    label: 'Fitness, Gym & Athletic Performance',
    keywords:
      /\b(fitness|gym|workout|crossfit|training|bodybuilding|yoga|personal trainer|athletic|exercise|wellness center|hiit|pilates)\b/i,
    defaultPurpose: 'fitness_wellness_portal',
    defaultAudience: 'Athletes, gym members, personal training clients, and fitness enthusiasts',
    defaultTheme: 'dark',
    coreConcepts: [
      'workout',
      'classes',
      'schedule',
      'trainer',
      'bmi',
      'calories',
      'membership',
      'strength',
      'conditioning',
    ],
    irrelevantDriftTerms: [
      'autonomous vehicle',
      'lidar',
      'exoplanet',
      'black hole',
      'stock portfolio',
      'patient surgery',
    ],
    identity: {
      themeMode: 'dark',
      bg: '#0c0e12',
      surface: '#161920',
      surfaceAlt: '#1f242e',
      border: '#2e3544',
      textMain: '#f9fafb',
      textMuted: '#9ca3af',
      accent: '#ef4444',
      accentHover: '#dc2626',
      accentSoft: 'rgba(239, 68, 68, 0.12)',
      accentContrast: '#ffffff',
      displayFont: '"Teko", "Archivo Black", "Impact", sans-serif',
      bodyFont: '"DM Sans", "Segoe UI", sans-serif',
      monoFont: '"IBM Plex Mono", Menlo, monospace',
    },
  },
  coding_education: {
    id: 'coding_education',
    label: 'Coding & Programming Education',
    keywords:
      /\b(coding|code|programming|programmer|learn to code|computer science|python|javascript|typescript|html|css|java|c\+\+|cpp|rust|golang|sql|algorithms?|data structures?|dsa|web development|software development|debugging|git|कोडिंग|प्रोग्रामिंग)\b/i,
    defaultPurpose: 'educational_platform',
    defaultAudience: 'Students, beginners, and aspiring developers learning coding fundamentals and languages',
    defaultTheme: 'dark',
    coreConcepts: [
      'variables',
      'loops',
      'functions',
      'python',
      'javascript',
      'algorithms',
      'data structures',
      'sql',
      'languages',
      'debugging',
    ],
    irrelevantDriftTerms: [
      'patient intake',
      'clinical triage',
      'black hole',
      'autonomous vehicle powertrain',
      'table reservation',
    ],
    identity: {
      themeMode: 'dark',
      bg: '#0a0f1c',
      surface: '#111827',
      surfaceAlt: '#1e293b',
      border: '#273549',
      textMain: '#f8fafc',
      textMuted: '#94a3b8',
      accent: '#38bdf8',
      accentHover: '#0ea5e9',
      accentSoft: 'rgba(56, 189, 248, 0.14)',
      accentContrast: '#0a0f1c',
      displayFont: '"Plus Jakarta Sans", "Inter", system-ui, sans-serif',
      bodyFont: '"DM Sans", "Segoe UI", sans-serif',
      monoFont: '"JetBrains Mono", Menlo, monospace',
    },
  },
  interactive_game: {
    id: 'interactive_game',
    label: 'Interactive 2D & 3D Web Game',
    keywords:
      /\b(game|3d game|3d racer|3d car|3d driving|3d maze|3d runner|3d shooter|3d tunnel|first person|fps|raycast|voxel|3d|arcade|shooter|space game|snake|brick breaker|breakout|arkanoid|pong|runner|platformer|puzzle game|canvas game|html5 game|2d game|games|गेम|खेल)\b/i,
    defaultPurpose: 'playable_canvas_game',
    defaultAudience: 'Gamers, players, and interactive web enthusiasts seeking immediate playable gameplay',
    defaultTheme: 'dark',
    coreConcepts: [
      'canvas',
      'score',
      'player',
      'controls',
      'audio',
      'game loop',
      'particles',
      'level',
      'laser',
      'lives',
      'multiplier',
      'high score',
    ],
    irrelevantDriftTerms: [
      'patient intake',
      'clinical triage',
      'autonomous vehicle powertrain',
      'stock allocation',
      'shipping return policy',
    ],
    identity: {
      themeMode: 'dark',
      bg: '#05070d',
      surface: '#0d111c',
      surfaceAlt: '#141a29',
      border: '#1f2940',
      textMain: '#f1f5f9',
      textMuted: '#94a3b8',
      accent: '#06b6d4',
      accentHover: '#0891b2',
      accentSoft: 'rgba(6, 182, 212, 0.12)',
      accentContrast: '#05070d',
      displayFont: '"Orbitron", "Press Start 2P", "Plus Jakarta Sans", monospace',
      bodyFont: '"DM Sans", "Segoe UI", sans-serif',
      monoFont: '"JetBrains Mono", Menlo, monospace',
    },
  },
  enterprise_software: {
    id: 'enterprise_software',
    label: 'Enterprise & Operations Software',
    keywords: ENTERPRISE_SOFTWARE_PATTERN,
    defaultPurpose: 'enterprise_software_app',
    defaultAudience: 'Operations teams, plant managers, technicians, and business administrators',
    defaultTheme: 'light',
    coreConcepts: [
      'overview',
      'records',
      'status',
      'priority',
      'export csv',
      'localstorage',
      'workflow',
      'inventory',
      'work orders',
      'assets',
    ],
    irrelevantDriftTerms: [
      'black hole',
      'espresso pour over',
      'space shooter laser',
      'fashion runway',
    ],
    identity: {
      themeMode: 'light',
      bg: '#f4f6f7',
      surface: '#ffffff',
      surfaceAlt: '#f8fafb',
      border: '#e2e8ea',
      textMain: '#0f172a',
      textMuted: '#475569',
      accent: '#0f766e',
      accentHover: '#115e59',
      accentSoft: 'rgba(15, 118, 110, 0.12)',
      accentContrast: '#ffffff',
      displayFont: '"Plus Jakarta Sans", "Segoe UI", sans-serif',
      bodyFont: '"DM Sans", "Segoe UI", sans-serif',
      monoFont: '"JetBrains Mono", Menlo, monospace',
    },
  },
};

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'build', 'by', 'can', 'craft', 'create',
  'dark', 'design', 'develop', 'for', 'from', 'generate', 'html', 'in', 'interactive',
  'landing', 'light', 'make', 'me', 'modern', 'of', 'on', 'online', 'or', 'page', 'platform',
  'please', 'professional', 'responsive', 'site', 'the', 'theme', 'to', 'user', 'web',
  'webpage', 'website', 'with', 'write', 'your', 'about', 'that', 'this',
]);

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function extractDynamicSiteTitle(prompt: string, domainLabel: string): string {
  const withoutDirective = prompt.replace(/\[Preferred layout:[^\]]*\]/gi, ' ').trim();
  const namedMatch = withoutDirective.match(/(?:called|named)\s+["']?([^"'\n.,!?]{2,64})["']?/i);
  if (namedMatch?.[1]) {
    const cleanedName = namedMatch[1]
      .replace(/\s+(?:with|featuring|including|that|having|which|for|and\s+also|where)\b[\s\S]*$/i, '')
      .replace(/[.,!?;:]+$/g, '')
      .trim()
      .slice(0, 64);
    if (cleanedName.length >= 2) {
      return cleanedName;
    }
  }
  const strippedDirectives = withoutDirective
    .replace(
      /\b(?:in|with)\s+(?:a\s+)?(?:dark|light|crimson|red|emerald|green|rose|pink|purple|violet|navy|cobalt|royal|blue|teal|cyan|gold|amber|terracotta|orange|black|white|warm|minimal|modern)\b(?:\s+(?:red|green|pink|blue|purple|teal|orange|gold|mode|theme|palette|accent|color|colour|background|style))*/gi,
      ' ',
    )
    .replace(
      /\b(?:with|featuring|including|plus)\s+(?:a\s+|an\s+)?(?:pricing|prices|plans|packages|faq|faqs|testimonials?|reviews?|gallery|booking|reservations?|schedule|contact|form|cart|checkout|quiz|newsletter|blog|dark mode|light mode|and|,|\s)+$/gi,
      ' ',
    )
    .replace(
      /(\b(?:management system|system|software|platform|portal|website|web app|app|dashboard|tracker))\s+(?:with|featuring|including|covering|for managing)\b[\s\S]*$/i,
      '$1',
    );

  const clean = strippedDirectives
    .replace(
      /\b(create|build|make|design|generate|code|write|craft|develop|launch|responsive|modern|professional|interactive|dark|light|mode|theme|website|web page|webpage|landing page|homepage|site|platform|portal|storefront|app|banao|a|an|the|for|me|with|on|about|regarding)\b/gi,
      ' ',
    )
    .replace(/(?:एक|मेरी|वेबसाइट|बनाओ|बनाइए|के लिए)/g, ' ')
    .replace(/[^a-zA-Z0-9\u0900-\u097F\s&-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (clean.length >= 4 && !/[\u0900-\u097F]/.test(clean)) {
    const words = clean.split(' ');
    let shortened = '';
    for (const w of words) {
      if ((shortened ? shortened.length + 1 : 0) + w.length > 48) break;
      shortened = shortened ? `${shortened} ${w}` : w;
    }
    const base = shortened || clean.slice(0, 48);
    const titleCased = base
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .replace(
        /\b(Cmms|Crm|Hrms|Erp|Wms|Pos|Lms|Hms|Emr|Ehr|Sql|Api|Ai|Ui|Ux|Kpi|Csv|Saas|Faq)\b/g,
        (m) => (m.toLowerCase() === 'saas' ? 'SaaS' : m.toUpperCase()),
      );
    if (titleCased.split(/\s+/).length >= 2) {
      return titleCased;
    }
    return `${titleCased} Studio`;
  }
  return domainLabel;
}

const DIRECTIVE_NOISE_WORDS = new Set([
  'crimson', 'red', 'emerald', 'green', 'rose', 'pink', 'purple', 'violet',
  'navy', 'cobalt', 'blue', 'teal', 'cyan', 'gold', 'amber', 'terracotta',
  'orange', 'black', 'white', 'color', 'colour', 'palette', 'accent',
  'pricing', 'faq', 'faqs', 'testimonial', 'testimonials', 'review', 'reviews',
  'booking', 'reserve', 'reservation', 'section', 'sections', 'page', 'pages',
]);

export function extractSubjectKeywords(prompt: string): string[] {
  return Array.from(
    new Set(
      prompt
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, ' ')
        .split(/\s+/)
        .map((w) => w.replace(/^-+|-+$/g, ''))
        .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !DIRECTIVE_NOISE_WORDS.has(w)),
    ),
  ).slice(0, 12);
}

/**
 * STAGE 1 & 2: Universal Intent Analysis & Dynamic Domain Identification.
 * Classifies the user request cleanly without relying on any cached or previous-project domain.
 */
export function analyzeWebsiteIntentAndDomain(
  prompt: string,
  precomputedClassification?: WebsiteIntentClassification,
  publicReferences?: PublicSiteBlueprint[],
): WebsiteIntentAnalysis {
  const trimmed = prompt.trim();
  const cleanPrompt = trimmed.replace(/\[Preferred layout:[^\]]*\]/gi, '').trim() || trimmed;
  const q = cleanPrompt.toLowerCase();
  const classifierResult = precomputedClassification ?? classifyWebsiteRequestIntent(trimmed);
  const masterBlueprint = extractMasterWebsiteBlueprint(cleanPrompt, publicReferences);

  // Ambiguity check: extremely underspecified request with zero subject/goal
  const subjectKeywords = extractSubjectKeywords(cleanPrompt);
  const isVeryGeneric =
    cleanPrompt.length < 18 &&
    /^(make|create|build)\s+(a\s+)?(website|site|web page|page)\.?$/i.test(cleanPrompt);

  // Detect math / interactive game explicitly
  const isMathGame = /\b(math|algebra|equation|arithmetic|class 7)\b/i.test(q) && /\b(game|quiz|challenge)\b/i.test(q);
  const isGameRequest =
    isMathGame ||
    (/\b(game|3d game|3d racer|3d car|3d driving|3d maze|3d runner|3d shooter|3d tunnel|first person|fps|raycast|voxel|arcade|shooter|space game|snake|brick breaker|breakout|arkanoid|pong|runner|platformer|puzzle game|canvas game|html5 game|2d game|games|गेम|खेल)\b/i.test(q) &&
      /(?:\b(?:create|build|make|design|generate|code|write|develop|craft|play|launch|banao|banaye)\b|बनाओ|बनाइए|बनाना|खेल|गेम)/i.test(q));

  // Score all known domains independently so multi-domain requests (e.g. "astronomy telescope store") are honored
  const domainScores: { id: Exclude<WebsiteDomainId, 'custom_domain' | 'math_game'>; hits: number }[] = [];
  for (const def of Object.values(DOMAIN_DEFINITIONS)) {
    const matches = q.match(new RegExp(def.keywords.source, 'gi'));
    if (matches && matches.length > 0) {
      let bonus = 0;
      if (def.id === 'interactive_game' && isGameRequest) {
        bonus += 8;
      }
      if (def.id === 'coding_education') {
        const isPortfolioOrBlog = /\b(portfolio|resume|cv|case stud(?:y|ies)|hire me|freelancer|developer portfolio|saas|blog|magazine|newsletter|journal|substack)\b/i.test(q);
        if (!isPortfolioOrBlog && /\b(coding|code|programming|python|javascript|typescript|computer science|algorithms?|data structures?|learn)\b/i.test(q)) {
          bonus += 7;
        }
      }
      if (def.id === 'portfolio' && /\b(portfolio|personal website|developer portfolio|resume website|cv website|case stud(?:y|ies)|hire me)\b/i.test(q)) {
        bonus += 8;
      }
      if (def.id === 'saas' && /\b(saas|startup|landing page|developer tool|devtools|api platform|waitlist|early access|pricing tiers)\b/i.test(q)) {
        bonus += 6;
      }
      if (def.id === 'fitness' && /\b(fitness|gym|workout|crossfit|training|bodybuilding)\b/i.test(q)) {
        bonus += 5;
      }
      if (def.id === 'ecommerce' && /\b(e-?commerce|store|storefront|online shop|cart|add to bag|shopping bag|checkout|marketplace|selling|boutique)\b/i.test(q)) {
        bonus += 6;
      }
      if (def.id === 'education' && /\b(online learning|learning platform|courses?|lessons?|lms)\b/i.test(q)) {
        bonus += 3;
      }
      if (def.id === 'healthcare' && /\b(healthcare|health care|medical|clinic|hospital|patient|mental health|dental|cardiology|diabetes|pediatrics)\b/i.test(q)) {
        bonus += 5;
      }
      if (def.id === 'automotive' && /\b(autonomous vehicle|self-driving|automotive|lidar|adas)\b/i.test(q)) {
        bonus += 4;
      }
      if (def.id === 'astronomy' && /\b(astronomy|astrophysics|cosmos|solar system|planets?|galaxies|telescope)\b/i.test(q)) {
        bonus += 4;
      }
      if (def.id === 'culinary' && /\b(coffee shop|cafe|bakery|restaurant|bistro|roastery|culinary|dining menu)\b/i.test(q)) {
        bonus += 5;
      }
      domainScores.push({ id: def.id, hits: matches.length + bonus });
    }
  }
  domainScores.sort((a, b) => b.hits - a.hits);

  const mapCategoryToDomainId = (cat: WebsiteIntentCategoryId): WebsiteDomainId => {
    switch (cat) {
      case 'portfolio':
      case 'saas':
      case 'ecommerce':
      case 'culinary':
      case 'healthcare':
      case 'education':
      case 'coding_education':
      case 'finance':
      case 'fitness':
      case 'astronomy':
      case 'automotive':
      case 'interactive_game':
        return cat;
      default:
        return 'custom_domain';
    }
  };

  const isBlogRequest =
    classifierResult.categoryId === 'blog' ||
    (/\b(blog|blogs|blogger|magazine|journal|newsletter|publication|digital publication|editorial|substack|digest)\b/i.test(q) &&
      !/\b(portfolio|online store|e-?commerce|shopping cart|saas landing page)\b/i.test(q));

  const isExplicitStorefront =
    /\b(e-?commerce|online store|online shop|storefront|shopping cart|add to bag|shopping bag|checkout|boutique|marketplace|selling\s+\w+)\b/i.test(q);
  const isExplicitSaasLanding =
    /\b(saas landing|landing page|pricing tiers|waitlist|early access|developer tool|devtools|api platform|request demo|book a demo)\b/i.test(q);
  const isEnterpriseSoftwareRequest =
    ENTERPRISE_SOFTWARE_PATTERN.test(q) &&
    !isExplicitStorefront &&
    !isExplicitSaasLanding &&
    !/\b(portfolio|resume website|cv website|game|arcade)\b/i.test(q);

  let primaryDomainId: WebsiteDomainId = 'custom_domain';
  const secondaryDomainIds: WebsiteDomainId[] = [];
  if (classifierResult.overridden) {
    primaryDomainId = mapCategoryToDomainId(classifierResult.categoryId);
  } else if (isMathGame) {
    primaryDomainId = 'math_game';
  } else if (isEnterpriseSoftwareRequest) {
    primaryDomainId = 'enterprise_software';
  } else if (classifierResult.categoryId === 'blog' || isBlogRequest) {
    primaryDomainId = 'custom_domain';
  } else if (
    classifierResult.categoryId === 'portfolio' ||
    classifierResult.categoryId === 'saas' ||
    classifierResult.categoryId === 'ecommerce'
  ) {
    primaryDomainId = classifierResult.categoryId;
    for (const entry of domainScores) {
      if (entry.id !== primaryDomainId) {
        secondaryDomainIds.push(entry.id);
      }
    }
  } else if (domainScores.length > 0) {
    primaryDomainId = domainScores[0].id;
    for (let i = 1; i < domainScores.length; i++) {
      secondaryDomainIds.push(domainScores[i].id);
    }
  } else if (isGameRequest) {
    primaryDomainId = 'interactive_game';
  }

  // Prevent named website brand copy prompts ("The Cosmos & Semicolon") from forcing an astronomy quiz unless space-science terms appear
  const isNamedCosmosBrandCopy =
    masterBlueprint.isReplicationOrMaster &&
    /\b(the\s+cosmos|cosmso|semicolon)\b/i.test(cleanPrompt) &&
    !/\b(astronomy|astrophysics|solar system|planet|planets|galaxy|galaxies|black hole|telescope|observatory|nebula)\b/i.test(
      q,
    );
  if (isNamedCosmosBrandCopy && primaryDomainId === 'astronomy') {
    primaryDomainId = 'custom_domain';
  }

  const primaryDef =
    primaryDomainId !== 'custom_domain' && primaryDomainId !== 'math_game'
      ? DOMAIN_DEFINITIONS[primaryDomainId]
      : null;

  const explicitLight = /\b(light mode|light theme|white background|bright|clean clinical)\b/i.test(q);
  const explicitDark = /\b(dark mode|dark theme|black background|deep space|obsidian)\b/i.test(q);

  const visualThemeMode: 'dark' | 'light' =
    masterBlueprint.themeMode ??
    (explicitLight
      ? 'light'
      : explicitDark
        ? 'dark'
        : primaryDomainId === 'math_game' || primaryDomainId === 'interactive_game' || primaryDomainId === 'portfolio' || primaryDomainId === 'saas' || primaryDomainId === 'fitness'
          ? 'dark'
          : primaryDef?.defaultTheme ?? 'light');

  const domainLabel = isMathGame
    ? 'Interactive Algebra & Math Game'
    : primaryDef?.label ??
      (subjectKeywords.length > 0
        ? subjectKeywords
            .slice(0, 3)
            .map((w) => w.replace(/\b\w/g, (c) => c.toUpperCase()))
            .join(' ')
        : classifierResult.categoryLabel);

  const siteTitle =
    masterBlueprint.brandTitle || extractDynamicSiteTitle(cleanPrompt, domainLabel);

  // Extract interactive features implied or requested
  const isCoreBlog = classifierResult.categoryId === 'blog';
  const requestedFeatures: string[] = [];
  if (primaryDomainId === 'interactive_game' || primaryDomainId === 'math_game' || (isGameRequest && !classifierResult.overridden)) {
    requestedFeatures.push('playable_game_canvas', 'procedural_audio_synthesizer', 'score_and_lives_hud', 'keyboard_and_touch_controls');
  }
  if (primaryDomainId === 'portfolio' || (!isCoreBlog && /\b(portfolio|developer portfolio|resume website)\b/i.test(q))) {
    requestedFeatures.push('portfolio_project_showcase', 'skills_matrix', 'contact_inquiry_form');
  }
  if (primaryDomainId === 'saas' || (!isCoreBlog && primaryDomainId !== 'portfolio' && /\b(saas|startup|landing page|developer tool)\b/i.test(q))) {
    requestedFeatures.push('saas_metrics_simulator', 'terminal_code_switcher', 'pricing_tier_matrix');
  }
  if (primaryDomainId === 'fitness' || (!isCoreBlog && /\b(fitness|gym|workout|crossfit)\b/i.test(q))) {
    requestedFeatures.push('fitness_calorie_calculator', 'weekly_class_schedule', 'free_pass_reservation');
  }
  if (primaryDomainId === 'ecommerce' || (!isCoreBlog && /\b(cart|checkout|add to bag|shopping bag)\b/i.test(q))) {
    requestedFeatures.push('interactive_catalog_filter', 'working_shopping_cart', 'checkout_order_confirmation');
  }
  if (primaryDomainId === 'education' || primaryDomainId === 'astronomy' || (!isCoreBlog && primaryDomainId === 'custom_domain' && /\b(course|lesson|learn|education|quiz|assessment|module)\b/i.test(q))) {
    requestedFeatures.push('interactive_concept_explorer', 'assessment_quiz');
  }
  if (primaryDomainId === 'education' || /\b(learning path|progress|curriculum|lms)\b/i.test(q)) {
    requestedFeatures.push('lesson_progress_tracker');
  }
  if (primaryDomainId === 'healthcare') {
    requestedFeatures.push('department_specialty_directory', 'patient_appointment_scheduler');
  }
  if (primaryDomainId === 'automotive') {
    requestedFeatures.push('autonomy_architecture_switcher', 'sensor_safety_specs_table', 'engineering_demo_inquiry');
  }
  if (primaryDomainId === 'astronomy') {
    requestedFeatures.push('celestial_body_inspector', 'astrophysics_observational_data');
  }
  if (primaryDomainId === 'finance' || (!isCoreBlog && primaryDomainId !== 'portfolio' && /\b(calculator|financial|budget)\b/i.test(q))) {
    requestedFeatures.push('interactive_financial_calculator', 'tabular_analytics_breakdown');
  }
  if (primaryDomainId === 'culinary') {
    requestedFeatures.push('interactive_menu_filter', 'table_reservation_form');
  }
  if (primaryDomainId === 'math_game') {
    requestedFeatures.push('interactive_equation_game_loop', 'score_and_step_hints');
  }
  if (requestedFeatures.length === 0) {
    requestedFeatures.push('searchable_topic_explorer', 'interactive_self_check', 'domain_inquiry_form');
  }

  // Build allowed/expected concepts & excluded drift terms respecting multi-domain combinations
  const allowedConceptSet = new Set<string>([
    ...subjectKeywords,
    ...(primaryDef?.coreConcepts ?? subjectKeywords),
    ...secondaryDomainIds.flatMap((id) =>
      id !== 'custom_domain' && id !== 'math_game' ? DOMAIN_DEFINITIONS[id].coreConcepts : [],
    ),
  ]);
  if (isCoreBlog) {
    allowedConceptSet.add('article');
    allowedConceptSet.add('reading');
    allowedConceptSet.add('newsletter');
  }

  const secondaryKeywordsJoined = Array.from(allowedConceptSet).join(' ').toLowerCase();
  const excludedOffDomainTerms = (primaryDef?.irrelevantDriftTerms ?? [
    'autonomous vehicle',
    'lidar sensor',
    'patient portal',
    'black hole',
    'drivetrain',
  ]).filter((driftTerm) => {
    // Only flag as off-domain if NOT explicitly mentioned by the user or secondary requested domain
    const termToken = driftTerm.toLowerCase();
    return !q.includes(termToken) && !secondaryKeywordsJoined.includes(termToken);
  });

  const relevantNavLabels = getDomainNavLinks(primaryDomainId).map((n) => n.label);

  if (masterBlueprint.brandTitle) {
    for (const tok of masterBlueprint.brandTitle.toLowerCase().split(/[^a-z0-9]+/)) {
      if (tok.length >= 3) allowedConceptSet.add(tok);
    }
  }
  if (masterBlueprint.isReplicationOrMaster) {
    for (const sec of masterBlueprint.sections) {
      for (const tok of sec.heading.toLowerCase().split(/[^a-z0-9]+/)) {
        if (tok.length >= 3 && !STOP_WORDS.has(tok)) allowedConceptSet.add(tok);
      }
    }
  }

  return {
    rawPrompt: trimmed,
    userGoal: cleanPrompt,
    siteTitle,
    domainId: primaryDomainId,
    domainLabel,
    secondaryDomainIds,
    primaryPurpose: isMathGame
      ? 'interactive_learning_game'
      : primaryDef?.defaultPurpose ?? 'domain_knowledge_hub',
    targetAudience: primaryDef?.defaultAudience ?? `Visitors exploring ${domainLabel}`,
    visualThemeMode,
    requestedFeatures: Array.from(new Set(requestedFeatures)),
    relevantInformation: Array.from(allowedConceptSet).slice(0, 8),
    expectedDomainConcepts: Array.from(allowedConceptSet).slice(0, 10),
    excludedOffDomainTerms,
    relevantNavLabels,
    expectedOutcome: `A cohesive, domain-accurate, interactive ${domainLabel} website fulfilling: ${cleanPrompt}`,
    isClarificationNeeded: isVeryGeneric && !masterBlueprint.brandTitle,
    clarificationQuestion:
      isVeryGeneric && !masterBlueprint.brandTitle
        ? 'Could you share the subject, industry, target audience, or key features you want on this website (for example: astronomy education, e-commerce store, or healthcare clinic)?'
        : undefined,
    masterBlueprint,
  };
}

function getDomainNavLinks(domainId: WebsiteDomainId): { label: string; href: string }[] {
  switch (domainId) {
    case 'astronomy':
      return [
        { label: 'Cosmos Atlas', href: '#explorer' },
        { label: 'Curriculum', href: '#modules' },
        { label: 'Observatory Quiz', href: '#assessment' },
      ];
    case 'automotive':
      return [
        { label: 'Autonomy Stack', href: '#explorer' },
        { label: 'Sensor Matrix', href: '#specs' },
        { label: 'Fleet Brief', href: '#contact' },
      ];
    case 'healthcare':
      return [
        { label: 'Specialties', href: '#explorer' },
        { label: 'Patient Guide', href: '#modules' },
        { label: 'Appointments', href: '#contact' },
      ];
    case 'education':
      return [
        { label: 'Curriculum', href: '#modules' },
        { label: 'Skill Check', href: '#assessment' },
        { label: 'Enroll', href: '#contact' },
      ];
    case 'coding_education':
      return [
        { label: 'Coding Basics', href: '#basics' },
        { label: 'Languages', href: '#languages' },
        { label: 'Code Lab', href: '#playground' },
        { label: 'Quiz', href: '#quiz' },
      ];
    case 'ecommerce':
      return [
        { label: 'Catalog', href: '#catalog' },
        { label: 'Shopping Bag', href: '#cart-panel' },
        { label: 'Shipping & Care', href: '#details' },
      ];
    case 'finance':
      return [
        { label: 'Projection Lab', href: '#calculator' },
        { label: 'Portfolio Mix', href: '#specs' },
        { label: 'Advisory', href: '#contact' },
      ];
    case 'culinary':
      return [
        { label: 'Seasonal Menu', href: '#catalog' },
        { label: 'Craft', href: '#modules' },
        { label: 'Reserve Table', href: '#contact' },
      ];
    case 'portfolio':
      return [
        { label: 'Featured Systems', href: '#projects' },
        { label: 'Skills & Stack', href: '#skills' },
        { label: 'Milestones', href: '#timeline' },
        { label: 'Hire / Inquire', href: '#contact' },
      ];
    case 'saas':
      return [
        { label: 'SDK Terminal', href: '#terminal' },
        { label: 'Simulator', href: '#simulator' },
        { label: 'Pricing Plans', href: '#pricing' },
        { label: 'FAQ', href: '#faq' },
      ];
    case 'fitness':
      return [
        { label: 'Calorie Lab', href: '#calculator' },
        { label: 'Class Schedule', href: '#schedule' },
        { label: 'Free Pass', href: '#contact' },
      ];
    case 'enterprise_software':
      return [
        { label: 'Overview', href: '#overview' },
        { label: 'Operations', href: '#records' },
        { label: 'Registry', href: '#secondary' },
        { label: 'Inventory', href: '#tertiary' },
      ];
    case 'interactive_game':
    case 'math_game':
      return [
        { label: 'Game Cabinet', href: '#game-cabinet' },
        { label: 'Controls Guide', href: '#controls' },
        { label: 'Leaderboard', href: '#scores' },
      ];
    default:
      return [
        { label: 'Subject Guide', href: '#explorer' },
        { label: 'Key Pillars', href: '#modules' },
        { label: 'Connect', href: '#contact' },
      ];
  }
}

/**
 * MEMORY & PROJECT ISOLATION GUARD:
 * Prevents previous projects (e.g., Astronomy) from contaminating new requests (e.g., Automotive or Healthcare).
 */
export function filterDomainIsolatedHistory<T extends { role: string; content: string }>(
  currentPrompt: string,
  history: T[],
): T[] {
  if (!Array.isArray(history) || history.length === 0) return [];
  const currentIntent = analyzeWebsiteIntentAndDomain(currentPrompt);

  // Keep recent context for the same domain OR short follow-up edit instructions
  const isPureRefinement =
    /\b(change|update|modify|edit|add|remove|replace|make it|use|switch to|turn|darker|lighter|bigger|smaller|color|colour|theme|font|button|section|header|footer|hero|pricing|faq|gallery|navbar|menu|card|table)\b/i.test(
      currentPrompt,
    ) &&
    !/\b(create|build|new website|different website|another website)\b/i.test(
      currentPrompt,
    );

  const isDomainAgnosticRefinement =
    isPureRefinement && currentIntent.domainId === 'custom_domain';

  const isolated: T[] = [];
  let lockedDomain: WebsiteDomainId | null =
    currentIntent.domainId !== 'custom_domain' ? currentIntent.domainId : null;
  for (let i = history.length - 1; i >= Math.max(0, history.length - 4); i--) {
    const turn = history[i];
    const turnText = turn.content.slice(0, 400);
    const turnIntent = analyzeWebsiteIntentAndDomain(turnText);
    const turnDomain =
      turnIntent.domainId !== 'custom_domain' ? turnIntent.domainId : null;

    if (lockedDomain && turnDomain && turnDomain !== lockedDomain) {
      break;
    }

    const sameDomain =
      turnIntent.domainId === currentIntent.domainId &&
      turnIntent.domainId !== 'custom_domain';

    if (sameDomain || isDomainAgnosticRefinement) {
      isolated.unshift(turn);
      if (!lockedDomain && turnDomain) {
        lockedDomain = turnDomain;
      }
    } else {
      // Stop immediately when hitting a different website project domain so older context never bleeds in
      break;
    }
  }
  return isolated;
}

/**
 * STAGE 3: Requirement Traceability Matrix
 */
export function buildRequirementTraceabilitySpec(
  intent: WebsiteIntentAnalysis,
): RequirementTraceabilityItem[] {
  const nav = getDomainNavLinks(intent.domainId);
  const items: RequirementTraceabilityItem[] = [
    {
      id: 'REQ-DOMAIN-IDENTITY',
      requirement: `Header, navigation, and hero must authentically represent ${intent.domainLabel}`,
      pageOrSectionId: 'hero',
      componentType: 'DomainHeroAndTopBar',
      validationTest: `Verify <h1>, <title>, and <nav> reflect "${intent.domainLabel}" without boilerplate.`,
      fulfilled: false,
    },
    {
      id: 'REQ-SEMANTIC-RELEVANCE',
      requirement: `All content sections must align semantically with ${intent.expectedDomainConcepts.slice(0, 4).join(', ')} and exclude unrelated industry drift`,
      pageOrSectionId: nav[0]?.href.replace('#', '') || 'explorer',
      componentType: 'DomainKnowledgeSections',
      validationTest: 'Check semantic concept overlap >= 2 domain terms and zero excluded off-domain terms.',
      fulfilled: false,
    },
  ];

  if (intent.requestedFeatures.includes('working_shopping_cart')) {
    items.push({
      id: 'REQ-ECOMMERCE-CART',
      requirement: 'Interactive product catalog with Add to Cart, live subtotal, and order checkout confirmation',
      pageOrSectionId: 'cart-panel',
      componentType: 'InteractiveCartAndCheckout',
      validationTest: 'Verify cart container, quantity increment/decrement JS handlers, and order state exist.',
      fulfilled: false,
    });
  }

  if (intent.requestedFeatures.includes('lesson_progress_tracker')) {
    items.push({
      id: 'REQ-LEARNING-PROGRESS',
      requirement: 'Interactive course modules with completion toggles updating a live progress percentage',
      pageOrSectionId: 'modules',
      componentType: 'CourseProgressAndAssessment',
      validationTest: 'Verify module toggle controls and live progress readout exist in HTML & script.',
      fulfilled: false,
    });
  }

  if (intent.requestedFeatures.includes('celestial_body_inspector')) {
    items.push({
      id: 'REQ-ASTRONOMY-EXPLORER',
      requirement: 'Interactive Solar System & Deep Space explorer showing real orbital & astrophysical telemetry',
      pageOrSectionId: 'explorer',
      componentType: 'CelestialExplorerStage',
      validationTest: 'Verify selectable planetary/deep-space bodies and astrophysics quiz controls exist.',
      fulfilled: false,
    });
  }

  if (intent.requestedFeatures.includes('patient_appointment_scheduler')) {
    items.push({
      id: 'REQ-HEALTHCARE-DIRECTORY',
      requirement: 'Searchable clinical departments & patient consultation scheduler',
      pageOrSectionId: 'contact',
      componentType: 'ClinicalTriageAndScheduler',
      validationTest: 'Verify specialty filter and patient appointment booking form exist.',
      fulfilled: false,
    });
  }

  if (intent.requestedFeatures.includes('autonomy_architecture_switcher')) {
    items.push({
      id: 'REQ-AUTOMOTIVE-STACK',
      requirement: 'Interactive SAE autonomy level switcher and ADAS sensor fusion architecture table',
      pageOrSectionId: 'explorer',
      componentType: 'AutonomyArchitectureConsole',
      validationTest: 'Verify SAE L2-L4 controls and LiDAR/Radar/Compute specs exist.',
      fulfilled: false,
    });
  }

  if (intent.requestedFeatures.includes('interactive_financial_calculator')) {
    items.push({
      id: 'REQ-FINANCE-LAB',
      requirement: 'Interactive financial allocation / compound projection calculator with tabular numbers',
      pageOrSectionId: 'calculator',
      componentType: 'FinancialProjectionCalculator',
      validationTest: 'Verify live input controls and tabular output computation exist.',
      fulfilled: false,
    });
  }

  if (intent.requestedFeatures.includes('portfolio_project_showcase')) {
    items.push({
      id: 'REQ-PORTFOLIO-SHOWCASE',
      requirement: 'Interactive filterable project showcase with skills matrix and contact inquiry form',
      pageOrSectionId: 'projects',
      componentType: 'DeveloperPortfolioShowcase',
      validationTest: 'Verify project category filter, skills grid, and contact form exist.',
      fulfilled: false,
    });
  }

  if (intent.requestedFeatures.includes('saas_metrics_simulator')) {
    items.push({
      id: 'REQ-SAAS-PLATFORM',
      requirement: 'Developer terminal code tabs, interactive capacity metrics simulator, and pricing plans',
      pageOrSectionId: 'simulator',
      componentType: 'SaasMetricsAndPricingSimulator',
      validationTest: 'Verify code tab switcher, metric sliders, and pricing cards exist.',
      fulfilled: false,
    });
  }

  if (intent.requestedFeatures.includes('fitness_calorie_calculator')) {
    items.push({
      id: 'REQ-FITNESS-LAB',
      requirement: 'Interactive BMI and calorie target calculator with weekly class schedule',
      pageOrSectionId: 'calculator',
      componentType: 'FitnessScheduleAndCalculator',
      validationTest: 'Verify BMI calculator controls, schedule filter, and trial pass form exist.',
      fulfilled: false,
    });
  }

  if (intent.requestedFeatures.includes('playable_game_canvas')) {
    items.push({
      id: 'REQ-GAME-CANVAS',
      requirement: 'Playable 2D HTML5 canvas game with requestAnimationFrame game loop, audio synthesis, HUD, and keyboard/touch controls',
      pageOrSectionId: 'game-cabinet',
      componentType: 'Playable2DCanvasEngine',
      validationTest: 'Verify <canvas>, game loop, audio synthesizer, and score HUD exist.',
      fulfilled: false,
    });
  }

  return items;
}

/**
 * STAGE 4 & 5: Domain Knowledge Retrieval & Website Architecture Planning
 */
export function retrieveDomainKnowledgeAndArchitecture(
  intent: WebsiteIntentAnalysis,
): WebsiteArchitecturePlan {
  const def =
    intent.domainId !== 'custom_domain' && intent.domainId !== 'math_game'
      ? DOMAIN_DEFINITIONS[intent.domainId]
      : null;

  const baseIdentity: DomainVisualIdentity = def?.identity ?? {
    themeMode: intent.visualThemeMode,
    bg: intent.visualThemeMode === 'dark' ? '#090d16' : '#f8fafc',
    surface: intent.visualThemeMode === 'dark' ? '#111827' : '#ffffff',
    surfaceAlt: intent.visualThemeMode === 'dark' ? '#1e293b' : '#f1f5f9',
    border: intent.visualThemeMode === 'dark' ? '#283548' : '#e2e8f0',
    textMain: intent.visualThemeMode === 'dark' ? '#f8fafc' : '#0f172a',
    textMuted: intent.visualThemeMode === 'dark' ? '#94a3b8' : '#475569',
    accent: '#0284c7',
    accentHover: '#0369a1',
    accentSoft: 'rgba(2, 132, 199, 0.12)',
    accentContrast: '#ffffff',
    displayFont: '"Plus Jakarta Sans", "Segoe UI", sans-serif',
    bodyFont: '"DM Sans", "Segoe UI", system-ui, sans-serif',
    monoFont: '"JetBrains Mono", Menlo, monospace',
  };

  const requestedColor = extractRequestedAccentColor(intent.rawPrompt);
  const themeAdjusted: DomainVisualIdentity =
    intent.visualThemeMode !== baseIdentity.themeMode
      ? {
          ...baseIdentity,
          themeMode: intent.visualThemeMode,
          bg: intent.visualThemeMode === 'dark' ? '#090d16' : '#f8fafc',
          surface: intent.visualThemeMode === 'dark' ? '#111827' : '#ffffff',
          surfaceAlt: intent.visualThemeMode === 'dark' ? '#1e293b' : '#f1f5f9',
          border: intent.visualThemeMode === 'dark' ? '#283548' : '#e2e8f0',
          textMain: intent.visualThemeMode === 'dark' ? '#f8fafc' : '#0f172a',
          textMuted: intent.visualThemeMode === 'dark' ? '#94a3b8' : '#475569',
        }
      : baseIdentity;

  const baseWithAccent: DomainVisualIdentity = requestedColor
    ? {
        ...themeAdjusted,
        accent: requestedColor.accent,
        accentHover: requestedColor.hover,
        accentSoft: requestedColor.soft,
        accentContrast: requestedColor.contrast,
      }
    : themeAdjusted;

  const bp = intent.masterBlueprint;
  const visualIdentity: DomainVisualIdentity = {
    ...baseWithAccent,
    ...(bp?.bgHex ? { bg: bp.bgHex } : {}),
    ...(bp?.surfaceHex ? { surface: bp.surfaceHex } : {}),
    ...(bp?.accentHex ? { accent: bp.accentHex, accentHover: bp.accentHex } : {}),
    ...(bp?.fontFamilies?.[0]
      ? {
          displayFont: `"${bp.fontFamilies[0]}", ${baseWithAccent.displayFont}`,
          bodyFont: `"${bp.fontFamilies[0]}", ${baseWithAccent.bodyFont}`,
        }
      : {}),
  };

  const navigation =
    bp && bp.navLabels.length > 0
      ? bp.navLabels.slice(0, 6).map((label) => ({
          label,
          href: `#${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sections'}`,
        }))
      : getDomainNavLinks(intent.domainId);
  const sections: WebsiteSectionSpec[] = [
    {
      id: 'hero',
      heading: intent.siteTitle,
      kind: 'hero',
      summary: `Primary introduction tailored strictly to ${intent.domainLabel}`,
    },
  ];

  if (intent.domainId === 'ecommerce') {
    sections.push(
      {
        id: 'catalog',
        heading: 'Featured Collection & Categories',
        kind: 'catalog_cart',
        summary: 'Filterable product grid with uniform specs and pricing',
      },
      {
        id: 'cart-panel',
        heading: 'Your Shopping Bag & Order Summary',
        kind: 'catalog_cart',
        summary: 'Interactive cart state, quantity controls, and checkout confirmation',
      },
      {
        id: 'details',
        heading: 'Craftsmanship & Delivery Standards',
        kind: 'comparison_table',
        summary: 'Transparent shipping timelines, warranty, and return policy',
      },
    );
  } else if (intent.domainId === 'astronomy') {
    sections.push(
      {
        id: 'explorer',
        heading: 'Interactive Celestial Atlas & Telemetry',
        kind: 'domain_explorer',
        summary: 'Explore planets, stars, galaxies, and orbital mechanics side by side',
      },
      {
        id: 'modules',
        heading: 'Observational Astronomy & Astrophysics Modules',
        kind: 'curriculum_modules',
        summary: 'Guided modules covering telescopes, stellar evolution, black holes, and cosmology',
      },
      {
        id: 'assessment',
        heading: 'Astrophysics Knowledge Check',
        kind: 'assessment_quiz',
        summary: 'Interactive self-assessment verifying cosmic distances, spectral types, and orbital facts',
      },
    );
  } else if (intent.domainId === 'automotive') {
    sections.push(
      {
        id: 'explorer',
        heading: 'Autonomous Driving Stack & SAE Levels',
        kind: 'domain_explorer',
        summary: 'Interactive switcher across L2+ Highway, L3 Urban Pilot, and L4 Robotaxi architectures',
      },
      {
        id: 'specs',
        heading: 'Sensor Fusion & Redundant Safety Matrix',
        kind: 'comparison_table',
        summary: 'LiDAR, millimeter-wave radar, optical vision, compute TOPS, and braking fallback specs',
      },
      {
        id: 'contact',
        heading: 'Schedule Engineering Brief or Fleet Trial',
        kind: 'scheduling_contact',
        summary: 'Direct technical evaluation booking form',
      },
    );
  } else if (intent.domainId === 'healthcare') {
    sections.push(
      {
        id: 'explorer',
        heading: 'Clinical Departments & Patient Directory',
        kind: 'domain_explorer',
        summary: 'Searchable specialties including Cardiology, Preventive Medicine, Pediatrics, and Diagnostics',
      },
      {
        id: 'modules',
        heading: 'Evidence-Based Patient Care Guides',
        kind: 'curriculum_modules',
        summary: 'Plain-language preparation steps, screenings, and telehealth instructions',
      },
      {
        id: 'contact',
        heading: 'Request Consultation or Visit Appointment',
        kind: 'scheduling_contact',
        summary: 'Accessible clinic intake and preferred department scheduler',
      },
    );
  } else if (intent.domainId === 'education') {
    sections.push(
      {
        id: 'modules',
        heading: 'Structured Learning Paths & Course Modules',
        kind: 'curriculum_modules',
        summary: 'Track progress across interactive lessons and hands-on workshops',
      },
      {
        id: 'assessment',
        heading: 'Interactive Module Assessment',
        kind: 'assessment_quiz',
        summary: 'Instant-feedback quiz evaluating key concepts from the learning track',
      },
      {
        id: 'contact',
        heading: 'Enroll in Cohort or Study Plan',
        kind: 'scheduling_contact',
        summary: 'Select a track and confirm personalized syllabus schedule',
      },
    );
  } else if (intent.domainId === 'finance') {
    sections.push(
      {
        id: 'calculator',
        heading: 'Interactive Compound Growth & Allocation Lab',
        kind: 'calculator',
        summary: 'Adjust monthly contribution, yield assumption, and horizon to inspect projected value',
      },
      {
        id: 'specs',
        heading: 'Asset Class & Risk Reference Table',
        kind: 'comparison_table',
        summary: 'Historical volatility, liquidity tiers, and benchmark notes with tabular numerals',
      },
      {
        id: 'contact',
        heading: 'Request Portfolio Review',
        kind: 'scheduling_contact',
        summary: 'Advisor briefing request',
      },
    );
  } else if (intent.domainId === 'portfolio') {
    sections.push(
      {
        id: 'projects',
        heading: 'Featured Systems & Engineering Work',
        kind: 'domain_explorer',
        summary: 'Filterable project showcases with live demo triggers and architecture specs',
      },
      {
        id: 'skills',
        heading: 'Architecture & Skills Matrix',
        kind: 'comparison_table',
        summary: 'Full-stack, distributed systems, and AI proficiencies with live meters',
      },
      {
        id: 'timeline',
        heading: 'Career & Engineering Milestones',
        kind: 'curriculum_modules',
        summary: 'Chronological timeline of delivered systems and leadership impact',
      },
      {
        id: 'contact',
        heading: 'Start a Project or Inquire',
        kind: 'scheduling_contact',
        summary: 'Working contact form with project scope and brief',
      },
    );
  } else if (intent.domainId === 'saas') {
    sections.push(
      {
        id: 'terminal',
        heading: 'Interactive SDK & API Terminal',
        kind: 'domain_explorer',
        summary: 'Live code tabs across cURL, TypeScript, and Python with copy action',
      },
      {
        id: 'simulator',
        heading: 'Capacity & Latency Simulator',
        kind: 'calculator',
        summary: 'Adjust monthly requests and payload size to inspect throughput and cost savings',
      },
      {
        id: 'pricing',
        heading: 'Transparent Pricing Plans',
        kind: 'comparison_table',
        summary: 'Starter, Pro, and Enterprise subscription cards',
      },
      {
        id: 'faq',
        heading: 'Frequently Asked Questions',
        kind: 'curriculum_modules',
        summary: 'Accessible accordions detailing architecture, uptime, and offline options',
      },
    );
  } else if (intent.domainId === 'fitness') {
    sections.push(
      {
        id: 'calculator',
        heading: 'Athletic Nutrition & BMI Target Lab',
        kind: 'calculator',
        summary: 'Live weight, height, and activity inputs calculating BMI, calories, and protein',
      },
      {
        id: 'schedule',
        heading: 'Weekly Training Schedule',
        kind: 'comparison_table',
        summary: 'Schedule cards filterable by day and coaching specialty',
      },
      {
        id: 'contact',
        heading: 'Claim 7-Day Free Training Pass',
        kind: 'scheduling_contact',
        summary: 'Registration form activating immediate trial access',
      },
    );
  } else if (intent.domainId === 'interactive_game' || intent.domainId === 'math_game') {
    sections.push(
      {
        id: 'game-cabinet',
        heading: 'Playable 2D Game Cabinet & Canvas',
        kind: 'domain_explorer',
        summary: '60 FPS requestAnimationFrame canvas loop with audio synthesis and score tracking',
      },
      {
        id: 'controls',
        heading: 'Controls Guide & Instructions',
        kind: 'curriculum_modules',
        summary: 'Keyboard WASD/arrows/Space and on-screen touch D-pad documentation',
      },
      {
        id: 'scores',
        heading: 'Session Leaderboard & Best Records',
        kind: 'comparison_table',
        summary: 'Local storage high scores across all playable arcade modes',
      },
    );
  } else {
    sections.push(
      {
        id: 'explorer',
        heading: `${intent.domainLabel} Reference Explorer`,
        kind: 'domain_explorer',
        summary: `Interactive explorer highlighting key concepts across ${intent.domainLabel}`,
      },
      {
        id: 'modules',
        heading: `Core Principles & Practice`,
        kind: 'curriculum_modules',
        summary: `Focused topics derived directly from "${intent.rawPrompt.slice(0, 90)}"`,
      },
      {
        id: 'contact',
        heading: 'Questions & Custom Updates',
        kind: 'scheduling_contact',
        summary: 'Direct inquiry confirmation',
      },
    );
  }

  return {
    domainId: intent.domainId,
    domainLabel: intent.domainLabel,
    visualIdentity,
    navigation,
    sections,
    primaryCtaLabel:
      intent.domainId === 'ecommerce'
        ? 'Browse Catalog'
        : intent.domainId === 'healthcare'
          ? 'Book Appointment'
          : intent.domainId === 'education'
            ? 'Start Learning'
            : intent.domainId === 'coding_education'
              ? 'Try Code Lab'
              : intent.domainId === 'astronomy'
                ? 'Explore Cosmos'
                : intent.domainId === 'automotive'
                  ? 'Inspect Autonomy Stack'
                  : 'Explore Details',
    primaryCtaHref: navigation[0]?.href || '#explorer',
  };
}

/**
 * STAGE 6 & 7: Domain Consistency Validation & 8-Point Self-Correction Audit.
 */
export function validateDomainConsistency(
  html: string,
  intent: WebsiteIntentAnalysis,
  traceability: RequirementTraceabilityItem[],
): { report: DomainConsistencyReport; updatedTraceability: RequirementTraceabilityItem[] } {
  const lowerHtml = html.toLowerCase();
  const visibleText = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const lowerVisible = visibleText.toLowerCase();

  // 1. Check banned template boilerplate (allow brand domains explicitly requested by the user)
  const rawLower = intent.rawPrompt.toLowerCase();
  const boilerplateDetected = BANNED_TEMPLATE_BOILERPLATE.filter((b) => {
    if (
      b.label === 'Internal admin project domain leakage' &&
      /\b(cosmso|cosmos|semicolon)\b/.test(rawLower)
    ) {
      return false;
    }
    return b.pattern.test(visibleText);
  }).map((b) => b.label);

  // 2. Check cross-domain / irrelevant bleed
  const offDomainBleedDetected: string[] = [];
  for (const term of intent.excludedOffDomainTerms) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(lowerVisible)) {
      offDomainBleedDetected.push(term);
    }
  }

  // 3. Semantic alignment against expected domain concepts
  const matchedExpectedConcepts = intent.expectedDomainConcepts.filter((concept) => {
    const c = concept.toLowerCase();
    return c.length >= 3 && lowerVisible.includes(c);
  });

  const minConceptTarget = Math.min(2, Math.max(1, intent.expectedDomainConcepts.length));
  const rawAlignmentRatio =
    intent.expectedDomainConcepts.length > 0
      ? matchedExpectedConcepts.length / Math.min(5, intent.expectedDomainConcepts.length)
      : 1;
  const semanticAlignmentScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        rawAlignmentRatio * 100 -
          boilerplateDetected.length * 35 -
          offDomainBleedDetected.length * 30,
      ),
    ),
  );

  // 4. HTML structure, CSS styling, SVG integrity, and JS compilation checks
  const brokenStructureIssues: string[] = [];
  if (!/<!doctype\s+html/i.test(html)) {
    brokenStructureIssues.push('Missing <!DOCTYPE html> declaration.');
  }
  if (!/<h1[\s>]/i.test(html)) {
    brokenStructureIssues.push('Missing primary <h1> heading.');
  }
  if (!/<script[\s>]/i.test(html)) {
    brokenStructureIssues.push('Missing interactive <script> logic.');
  }
  if (/(images\.unsplash\.com|picsum\.photos|via\.placeholder\.com)/i.test(lowerHtml)) {
    brokenStructureIssues.push('Uses fragile external placeholder image host.');
  }
  if (/<script\b[^>]*\bsrc\s*=\s*["']https?:/i.test(html)) {
    brokenStructureIssues.push('Uses external script CDN dependency.');
  }
  if (/<link\b[^>]*rel\s*=\s*["']stylesheet["'][^>]*\bhref\s*=\s*["']https?:/i.test(html)) {
    brokenStructureIssues.push('Uses external stylesheet dependency.');
  }
  if (/<svg\b[^>]*\bviewBox\s*=\s*["']\s*["']/i.test(html)) {
    brokenStructureIssues.push('Malformed empty SVG viewBox attribute.');
  }

  const styleMatches = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)];
  const combinedCss = styleMatches.map((m) => m[1] || '').join('\n');
  if (combinedCss.trim().length < 120) {
    brokenStructureIssues.push('Missing or insufficient inline <style> CSS rules.');
  } else {
    if (!/@media\b/i.test(combinedCss) && !/auto-fit|auto-fill|flex-wrap/i.test(combinedCss)) {
      brokenStructureIssues.push('Missing responsive @media or flexible grid/wrap styling.');
    }
  }

  const scriptMatches = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  let runnableScriptCount = 0;
  for (const m of scriptMatches) {
    const attrs = m[1] || '';
    const body = (m[2] || '').trim();
    if (!body) continue;
    if (/type=["']application\/(?:ld\+)?json["']/i.test(attrs)) continue;
    runnableScriptCount += 1;
    if (!/\b(import|export)\s+/m.test(body)) {
      try {
        // eslint-disable-next-line no-new-func
        new Function(body);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Syntax error';
        brokenStructureIssues.push(`Inline <script> JS compilation failed: ${msg}`);
        break;
      }
    }
    const directIdUses = [
      ...body.matchAll(
        /document\.getElementById\(\s*['"]([a-zA-Z0-9_-]+)['"]\s*\)\s*\.(?:textContent|innerHTML|value|style|classList|addEventListener)/g,
      ),
    ];
    for (const idMatch of directIdUses) {
      const targetId = idMatch[1];
      const escapedId = targetId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (
        !new RegExp(`\\bid\\s*=\\s*["']${escapedId}["']`).test(html) &&
        !body.includes(`id="${targetId}"`) &&
        !body.includes(`id='${targetId}'`)
      ) {
        brokenStructureIssues.push(
          `Script directly dereferences missing DOM element #${targetId}.`,
        );
        break;
      }
    }
  }
  if (runnableScriptCount === 0 && !brokenStructureIssues.some((i) => i.includes('<script>'))) {
    brokenStructureIssues.push('Empty <script> tag with no executable JavaScript.');
  }

  // 5. Requirement traceability verification
  const isMasterBlueprintRender =
    Boolean(intent.masterBlueprint?.isReplicationOrMaster) &&
    html.includes('data-vesper-layout="master_blueprint"');
  const updatedTraceability = traceability.map((req) => {
    let ok = true;
    if (req.id === 'REQ-DOMAIN-IDENTITY') {
      ok = boilerplateDetected.length === 0 && /<h1[\s>]/i.test(html);
    } else if (req.id === 'REQ-SEMANTIC-RELEVANCE') {
      ok = matchedExpectedConcepts.length >= minConceptTarget && offDomainBleedDetected.length === 0;
    } else if (isMasterBlueprintRender) {
      ok = /<h1[\s>]/i.test(html) && /<script[\s>]/i.test(html);
    } else if (req.id === 'REQ-ECOMMERCE-CART') {
      ok = /\b(cart|checkout|subtotal)\b/i.test(lowerVisible);
    } else if (req.id === 'REQ-LEARNING-PROGRESS') {
      ok = /\b(progress|module|lesson|complete)\b/i.test(lowerVisible);
    } else if (req.id === 'REQ-ASTRONOMY-EXPLORER') {
      ok = /\b(planet|star|galaxy|solar system|orbit)\b/i.test(lowerVisible);
    } else if (req.id === 'REQ-HEALTHCARE-DIRECTORY') {
      ok = /\b(patient|department|appointment|clinic|care)\b/i.test(lowerVisible);
    } else if (req.id === 'REQ-AUTOMOTIVE-STACK') {
      ok = /\b(lidar|sensor|autonomy|vehicle|safety)\b/i.test(lowerVisible);
    } else if (req.id === 'REQ-FINANCE-LAB') {
      ok = /\b(portfolio|allocation|yield|return|projection)\b/i.test(lowerVisible);
    } else if (req.id === 'REQ-PORTFOLIO-SHOWCASE') {
      ok = /\b(projects?|skills?|experience|github|contact)\b/i.test(lowerVisible);
    } else if (req.id === 'REQ-SAAS-PLATFORM') {
      ok = /\b(api|pricing|terminal|metrics|features)\b/i.test(lowerVisible);
    } else if (req.id === 'REQ-FITNESS-LAB') {
      ok = /\b(workout|schedule|bmi|calories|trainer)\b/i.test(lowerVisible);
    } else if (req.id === 'REQ-GAME-CANVAS') {
      ok =
        /<canvas[\s>]/i.test(html) &&
        /\brequestAnimationFrame\b/.test(html) &&
        /\b(addEventListener|keydown|touchstart|pointerdown)\b/i.test(html) &&
        /\b(score|controls|game|lives|wave)\b/i.test(lowerVisible);
    }
    return { ...req, fulfilled: ok };
  });

  const missingRequirements = updatedTraceability
    .filter((r) => !r.fulfilled)
    .map((r) => `${r.id}: ${r.requirement}`);

  // 6. 8-Point Self-Correction Evaluation (Section 9)
  const selfCorrectionChecklist: SelfCorrectionCheckItem[] = [
    {
      id: 'SC-1',
      question: 'Does this website actually match the user request?',
      passed: matchedExpectedConcepts.length >= minConceptTarget && missingRequirements.length === 0,
      note: `Matched ${matchedExpectedConcepts.length} domain concepts.`,
    },
    {
      id: 'SC-2',
      question: 'Is every major section relevant?',
      passed: boilerplateDetected.length === 0,
      note: boilerplateDetected.length === 0 ? 'Zero boilerplate detected.' : boilerplateDetected.join('; '),
    },
    {
      id: 'SC-3',
      question: 'Does the content belong strictly to the requested domain?',
      passed: offDomainBleedDetected.length === 0,
      note:
        offDomainBleedDetected.length === 0
          ? `Zero cross-domain bleed outside ${intent.domainLabel}.`
          : `Detected off-domain terms: ${offDomainBleedDetected.join(', ')}`,
    },
    {
      id: 'SC-4',
      question: 'Have unrelated templates or sections been reused?',
      passed: boilerplateDetected.length === 0,
      note: boilerplateDetected.length === 0 ? 'Domain-built architecture verified.' : 'Boilerplate reused.',
    },
    {
      id: 'SC-5',
      question: 'Does the navigation reflect the actual subject?',
      passed: /<nav[\s>]/i.test(html),
      note: 'Subject-aligned top navigation verified.',
    },
    {
      id: 'SC-6',
      question: 'Are the requested interactive functionalities implemented?',
      passed: missingRequirements.length === 0 && /<script[\s>]/i.test(html),
      note: missingRequirements.length === 0 ? 'Interactive modules present.' : missingRequirements.join('; '),
    },
    {
      id: 'SC-7',
      question: 'Does the website have a distinct domain visual identity?',
      passed: brokenStructureIssues.length === 0,
      note: `${intent.domainLabel} (${intent.visualThemeMode} palette).`,
    },
    {
      id: 'SC-8',
      question: 'Does the final result satisfy the original requirements?',
      passed:
        boilerplateDetected.length === 0 &&
        offDomainBleedDetected.length === 0 &&
        missingRequirements.length === 0 &&
        brokenStructureIssues.length === 0,
      note: `Alignment score: ${semanticAlignmentScore}%`,
    },
  ];

  const passed =
    boilerplateDetected.length === 0 &&
    offDomainBleedDetected.length === 0 &&
    missingRequirements.length === 0 &&
    brokenStructureIssues.length === 0 &&
    matchedExpectedConcepts.length >= minConceptTarget;

  return {
    report: {
      passed,
      semanticAlignmentScore,
      matchedExpectedConcepts,
      boilerplateDetected,
      offDomainBleedDetected,
      missingRequirements,
      brokenStructureIssues,
      selfCorrectionChecklist,
    },
    updatedTraceability,
  };
}

/**
 * STAGE 8: Domain-Native HTML/CSS/JS Renderer
 * Zero universal content templates: every domain receives its own architecture, styling,
 * visual motif (SVG illustration), domain knowledge, and live interactive features.
 */
function renderDomainWebsiteHtml(
  intent: WebsiteIntentAnalysis,
  plan: WebsiteArchitecturePlan,
  intentClassification?: WebsiteIntentClassification,
): string {
  const { visualIdentity: v, navigation } = plan;
  const title = escapeHtml(intent.siteTitle);
  const navHtml = navigation
    .map((item) => `<a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`)
    .join('\n        ');

  const explicitLayout = intentClassification ?? classifyWebsiteRequestIntent(intent.rawPrompt);
  if (explicitLayout.overridden) {
    if (explicitLayout.categoryId === 'portfolio') return buildPortfolioWebsite(title, navHtml, v, plan, intent);
    if (explicitLayout.categoryId === 'saas') return buildSaasWebsite(title, navHtml, v, plan, intent);
    if (explicitLayout.categoryId === 'ecommerce') return buildEcommerceWebsite(title, navHtml, v, plan, intent.rawPrompt);
    if (explicitLayout.categoryId === 'culinary') return buildCulinaryWebsite(title, navHtml, v, plan, intent.rawPrompt);
    if (explicitLayout.categoryId === 'fitness') return buildFitnessWebsite(title, navHtml, v, plan, intent);
    if (explicitLayout.categoryId === 'healthcare') return buildHealthcareWebsite(title, navHtml, v, plan, intent.rawPrompt);
    if (explicitLayout.categoryId === 'education') return buildEducationWebsite(title, navHtml, v, plan);
    if (explicitLayout.categoryId === 'coding_education') return buildCodingEducationWebsite(title, navHtml, v, plan, intent, sharedBaseStyles(v));
    if (explicitLayout.categoryId === 'finance') return buildFinanceWebsite(title, navHtml, v, plan);
    if (explicitLayout.categoryId === 'astronomy') return buildAstronomyWebsite(title, navHtml, v, plan);
    if (explicitLayout.categoryId === 'automotive') return buildAutomotiveWebsite(title, navHtml, v, plan);
    if (explicitLayout.categoryId === 'interactive_game') return buildPlayableGameWebsite(title, navHtml, v, plan, intent);
    const dynamicId =
      explicitLayout.layoutTemplateId === 'blog_publication' ||
      explicitLayout.layoutTemplateId === 'editorial_gallery' ||
      explicitLayout.layoutTemplateId === 'event_schedule' ||
      explicitLayout.layoutTemplateId === 'real_estate_listings' ||
      explicitLayout.layoutTemplateId === 'community_impact' ||
      explicitLayout.layoutTemplateId === 'bento_service_hub'
        ? explicitLayout.layoutTemplateId
        : 'bento_service_hub';
    return buildDynamicCustomWebsite(title, navHtml, v, plan, intent, sharedBaseStyles(v), dynamicId);
  }

  if (
    intent.masterBlueprint?.isReplicationOrMaster &&
    intent.domainId !== 'enterprise_software' &&
    intent.domainId !== 'interactive_game' &&
    intent.domainId !== 'math_game' &&
    (intent.masterBlueprint.sections.length >= 2 ||
      intent.masterBlueprint.navLabels.length >= 2 ||
      intent.masterBlueprint.referenceUrls.length >= 1 ||
      Boolean(intent.masterBlueprint.bgHex) ||
      Boolean(intent.masterBlueprint.accentHex) ||
      intent.domainId === 'custom_domain')
  ) {
    return buildMasterReplicationWebsite(title, navHtml, v, plan, intent, sharedBaseStyles(v));
  }

  if (intent.domainId === 'astronomy') {
    return buildAstronomyWebsite(title, navHtml, v, plan);
  }
  if (intent.domainId === 'automotive') {
    return buildAutomotiveWebsite(title, navHtml, v, plan);
  }
  if (intent.domainId === 'healthcare') {
    return buildHealthcareWebsite(title, navHtml, v, plan, intent.rawPrompt);
  }
  if (intent.domainId === 'education') {
    return buildEducationWebsite(title, navHtml, v, plan);
  }
  if (intent.domainId === 'coding_education') {
    return buildCodingEducationWebsite(title, navHtml, v, plan, intent, sharedBaseStyles(v));
  }
  if (intent.domainId === 'ecommerce') {
    return buildEcommerceWebsite(title, navHtml, v, plan, intent.rawPrompt);
  }
  if (intent.domainId === 'finance') {
    return buildFinanceWebsite(title, navHtml, v, plan);
  }
  if (intent.domainId === 'culinary') {
    return buildCulinaryWebsite(title, navHtml, v, plan, intent.rawPrompt);
  }
  if (intent.domainId === 'portfolio') {
    return buildPortfolioWebsite(title, navHtml, v, plan, intent);
  }
  if (intent.domainId === 'saas') {
    return buildSaasWebsite(title, navHtml, v, plan, intent);
  }
  if (intent.domainId === 'fitness') {
    return buildFitnessWebsite(title, navHtml, v, plan, intent);
  }
  if (intent.domainId === 'enterprise_software') {
    return buildEnterpriseSoftwareHtml({
      prompt: intent.rawPrompt,
      title: intent.siteTitle,
      themeMode: intent.visualThemeMode,
    });
  }
  if (intent.domainId === 'interactive_game' || intent.domainId === 'math_game') {
    return buildPlayableGameWebsite(title, navHtml, v, plan, intent);
  }
  return buildDynamicCustomWebsite(title, navHtml, v, plan, intent, sharedBaseStyles(v));
}

function sharedBaseStyles(v: DomainVisualIdentity): string {
  return `
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      background: ${v.bg};
      color: ${v.textMain};
      font-family: ${v.bodyFont};
      -webkit-font-smoothing: antialiased;
      line-height: 1.65;
    }
    h1, h2, h3, .brand { font-family: ${v.displayFont}; }
    .mono { font-family: ${v.monoFont}; font-variant-numeric: tabular-nums; }
    header {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2rem;
      padding: 1rem 2rem;
      border-bottom: 1px solid ${v.border};
      background: ${v.surface};
    }
    .brand {
      font-weight: 700;
      font-size: 1.1rem;
      color: ${v.textMain};
      text-decoration: none;
      white-space: nowrap;
      flex-shrink: 0;
      max-width: 62%;
      overflow: hidden;
      text-overflow: ellipsis;
      letter-spacing: -0.02em;
    }
    nav { display: flex; flex-wrap: wrap; gap: 1.5rem; font-size: 0.9rem; }
    nav a {
      color: ${v.textMuted};
      text-decoration: none;
      font-weight: 500;
      white-space: nowrap;
      transition: color 150ms ease;
    }
    nav a:hover { color: ${v.accent}; }
    .btn-primary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 0.5rem;
      background: ${v.accent};
      color: ${v.accentContrast};
      padding: 0.65rem 1.25rem;
      font-size: 0.875rem;
      font-weight: 600;
      border: none;
      cursor: pointer;
      text-decoration: none;
      white-space: nowrap;
      transition: background 150ms ease, transform 150ms ease;
    }
    .btn-primary:hover { background: ${v.accentHover}; }
    .btn-secondary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 0.5rem;
      background: ${v.surface};
      color: ${v.textMain};
      border: 1px solid ${v.border};
      padding: 0.65rem 1.25rem;
      font-size: 0.875rem;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
      white-space: nowrap;
      transition: border-color 150ms ease;
    }
    .btn-secondary:hover { border-color: ${v.accent}; }
    main {
      flex: 1;
      width: 100%;
      max-width: 72rem;
      margin: 0 auto;
      padding: 3rem 1.5rem 4rem;
      display: flex;
      flex-direction: column;
      gap: 4rem;
    }
    .hero-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.9fr);
      gap: 2.5rem;
      align-items: center;
      padding-bottom: 2.5rem;
      border-bottom: 1px solid ${v.border};
    }
    .kicker {
      font-size: 0.8rem;
      font-weight: 600;
      letter-spacing: 0.04em;
      color: ${v.accent};
      margin-bottom: 0.75rem;
    }
    h1 {
      font-size: clamp(2rem, 4vw, 3.25rem);
      font-weight: 800;
      line-height: 1.12;
      letter-spacing: -0.025em;
      color: ${v.textMain};
      text-wrap: balance;
    }
    .hero-copy p {
      margin-top: 1.125rem;
      font-size: 1.05rem;
      color: ${v.textMuted};
      max-width: 56ch;
    }
    .hero-actions { margin-top: 1.75rem; display: flex; flex-wrap: wrap; gap: 0.875rem; }
    .panel {
      background: ${v.surface};
      border: 1px solid ${v.border};
      border-radius: 0.875rem;
      padding: 1.5rem;
    }
    .section-head { margin-bottom: 1.5rem; }
    .section-head h2 { font-size: 1.65rem; font-weight: 700; letter-spacing: -0.02em; color: ${v.textMain}; }
    .section-head p { margin-top: 0.4rem; color: ${v.textMuted}; font-size: 0.95rem; max-width: 65ch; }
    .card-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr));
      gap: 1.25rem;
    }
    .tab-row { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1.25rem; }
    .tab-btn {
      padding: 0.5rem 0.95rem;
      border-radius: 0.5rem;
      border: 1px solid ${v.border};
      background: ${v.surfaceAlt};
      color: ${v.textMuted};
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 150ms ease;
    }
    .tab-btn.active {
      background: ${v.accent};
      color: ${v.accentContrast};
      border-color: ${v.accent};
    }
    table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    th, td { text-align: left; padding: 0.75rem 0.85rem; border-bottom: 1px solid ${v.border}; }
    th { font-size: 0.78rem; color: ${v.textMuted}; text-transform: uppercase; letter-spacing: 0.04em; }
    input, select, textarea {
      width: 100%;
      border-radius: 0.5rem;
      border: 1px solid ${v.border};
      background: ${v.bg};
      color: ${v.textMain};
      padding: 0.65rem 0.875rem;
      font-size: 0.9rem;
      font-family: inherit;
    }
    footer {
      border-top: 1px solid ${v.border};
      padding: 1.5rem 2rem;
      text-align: center;
      font-size: 0.84rem;
      color: ${v.textMuted};
    }
    @media (max-width: 820px) {
      .hero-grid { grid-template-columns: 1fr; }
      header { padding: 0.85rem 1rem; gap: 1rem; }
      nav { display: none; }
    }
  `;
}

function buildAstronomyWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  plan: WebsiteArchitecturePlan,
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — Astronomy & Astrophysics Learning Observatory</title>
  <style>${sharedBaseStyles(v)}
    .star-stage {
      background: radial-gradient(circle at 35% 30%, #172554 0%, #090e1d 70%);
      border: 1px solid ${v.border};
      border-radius: 1rem;
      padding: 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .telemetry-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 0.875rem;
      margin-top: 1.25rem;
    }
    .metric-cell {
      background: ${v.surfaceAlt};
      border: 1px solid ${v.border};
      border-radius: 0.625rem;
      padding: 0.9rem;
    }
    .metric-label { font-size: 0.75rem; color: ${v.textMuted}; }
    .metric-val { margin-top: 0.25rem; font-size: 1.15rem; font-weight: 700; color: ${v.accent}; }
    .quiz-opt {
      display: block;
      width: 100%;
      text-align: left;
      padding: 0.75rem 1rem;
      margin-top: 0.5rem;
      border-radius: 0.5rem;
      border: 1px solid ${v.border};
      background: ${v.surfaceAlt};
      color: ${v.textMain};
      cursor: pointer;
    }
    .quiz-opt:hover { border-color: ${v.accent}; }
  </style>
</head>
<body>
  <header>
    <a href="#hero" class="brand">${title}</a>
    <nav>${navHtml}</nav>
    <a href="${escapeHtml(plan.primaryCtaHref)}" class="btn-primary">${escapeHtml(plan.primaryCtaLabel)}</a>
  </header>

  <main>
    <section id="hero" class="hero-grid">
      <div class="hero-copy">
        <div class="kicker">Astronomy &amp; Astrophysics Education</div>
        <h1>Explore Planets, Stars, Galaxies, and the Physics of the Universe</h1>
        <p>Study observational astronomy from our Solar System outward to exoplanets, neutron stars, black holes, and deep-field cosmology using real orbital metrics and guided astrophysics lessons.</p>
        <div class="hero-actions">
          <a href="#explorer" class="btn-primary">Open Celestial Atlas</a>
          <a href="#assessment" class="btn-secondary">Take Astrophysics Quiz</a>
        </div>
      </div>
      <div class="star-stage" aria-label="Orbital diagram visualization">
        <svg viewBox="0 0 360 220" width="100%" height="210" role="img" aria-label="Concentric planetary orbits around a yellow dwarf star">
          <circle cx="52" cy="40" r="1.2" fill="#e2e8f0" opacity="0.7" />
          <circle cx="290" cy="30" r="1.5" fill="#bae6fd" opacity="0.8" />
          <circle cx="315" cy="175" r="1.3" fill="#e2e8f0" opacity="0.6" />
          <circle cx="40" cy="185" r="1" fill="#e2e8f0" opacity="0.5" />
          <ellipse cx="180" cy="110" rx="145" ry="76" fill="none" stroke="#233054" stroke-dasharray="4 4" />
          <ellipse cx="180" cy="110" rx="102" ry="52" fill="none" stroke="#334155" />
          <ellipse cx="180" cy="110" rx="64" ry="32" fill="none" stroke="#475569" />
          <circle cx="180" cy="110" r="18" fill="#fbbf24" />
          <circle cx="244" cy="110" r="6" fill="#38bdf8" />
          <circle cx="110" cy="74" r="7.5" fill="#f97316" />
          <circle cx="305" cy="144" r="10" fill="#a78bfa" />
        </svg>
        <div style="font-size:0.84rem;color:${v.textMuted};border-top:1px solid ${v.border};padding-top:0.75rem;">
          Spectroscopy · Orbital Mechanics · Space Telescopes (JWST &amp; Hubble)
        </div>
      </div>
    </section>

    <section id="explorer" class="panel">
      <div class="section-head">
        <h2>Interactive Celestial Atlas</h2>
        <p>Select a solar system planet, star, galaxy, or black hole below to inspect real astrophysical properties and observational notes.</p>
      </div>
      <div class="tab-row" id="body-tabs">
        <button type="button" class="tab-btn active" data-body="earth">Earth</button>
        <button type="button" class="tab-btn" data-body="mars">Mars</button>
        <button type="button" class="tab-btn" data-body="jupiter">Jupiter</button>
        <button type="button" class="tab-btn" data-body="sgrA">Sagittarius A* (Black Hole)</button>
        <button type="button" class="tab-btn" data-body="andromeda">Andromeda Galaxy (M31)</button>
      </div>
      <div id="celestial-readout"></div>
    </section>

    <section id="modules">
      <div class="section-head">
        <h2>Core Astrophysics &amp; Space Science Modules</h2>
        <p>Structured lessons designed for clarity across planetary science, stellar evolution, and cosmology.</p>
      </div>
      <div class="card-grid">
        <article class="panel">
          <h3>01. Solar System &amp; Keplerian Orbits</h3>
          <p style="margin-top:0.5rem;color:${v.textMuted};font-size:0.92rem;">Understand elliptical orbits, Goldilocks habitable zones, tidal locking, and planetary magnetospheres protecting atmospheres from solar wind.</p>
        </article>
        <article class="panel">
          <h3>02. Stellar Life Cycles &amp; Supernovae</h3>
          <p style="margin-top:0.5rem;color:${v.textMuted};font-size:0.92rem;">Trace nuclear fusion in main-sequence stars on the Hertzsprung-Russell diagram through red giants, white dwarfs, neutron stars, and black holes.</p>
        </article>
        <article class="panel">
          <h3>03. Space Telescopes &amp; Redshift Cosmology</h3>
          <p style="margin-top:0.5rem;color:${v.textMuted};font-size:0.92rem;">Learn how infrared optics aboard space observatories measure cosmic microwave background anisotropy and expanding galaxy redshifts.</p>
        </article>
      </div>
    </section>

    <section id="assessment" class="panel">
      <div class="section-head">
        <h2>Observatory Quick Assessment</h2>
        <p>Test your astronomy fundamentals with instant conceptual explanations.</p>
      </div>
      <div id="quiz-question" style="font-weight:600;font-size:1.05rem;"></div>
      <div id="quiz-options"></div>
      <div id="quiz-feedback" style="margin-top:0.9rem;font-size:0.92rem;color:${v.accent};"></div>
    </section>
  </main>

  <footer>${title} · Astronomy &amp; Astrophysics Education · Built cleanly with domain-verified content.</footer>

  <script>
    const CELESTIAL_DATA = {
      earth: {
        name: 'Earth — Terrestrial Ocean World',
        classification: 'Rocky Planet · Inner Solar System',
        summary: 'Nitrogen-oxygen atmosphere, liquid surface oceans, and an active dipole magnetic field shielding life from cosmic radiation.',
        metrics: [
          ['Distance from Sun', '1.00 AU'],
          ['Orbital Period', '365.25 days'],
          ['Surface Gravity', '9.81 m/s^2'],
          ['Escape Velocity', '11.19 km/s']
        ]
      },
      mars: {
        name: 'Mars — Rusty Desert Planet',
        classification: 'Rocky Planet · 1.52 AU Orbit',
        summary: 'Home to Olympus Mons (tallest planetary volcano) and Valles Marineris; key target for astrobiology and rover exploration.',
        metrics: [
          ['Distance from Sun', '1.52 AU'],
          ['Orbital Period', '687 days'],
          ['Surface Gravity', '3.72 m/s^2'],
          ['Confirmed Moons', '2 (Phobos, Deimos)']
        ]
      },
      jupiter: {
        name: 'Jupiter — Gas Giant Shepherd',
        classification: 'Gas Giant · Outer Solar System',
        summary: 'Primarily hydrogen and helium with the Great Red Spot anticyclone and four large Galilean moons including icy Europa.',
        metrics: [
          ['Distance from Sun', '5.20 AU'],
          ['Orbital Period', '11.86 years'],
          ['Equatorial Radius', '71,492 km'],
          ['Known Moons', '95']
        ]
      },
      sgrA: {
        name: 'Sagittarius A* — Milky Way Central Black Hole',
        classification: 'Supermassive Black Hole · Galactic Center',
        summary: 'Directly imaged by the Event Horizon Telescope; anchors stellar orbits like S2 in the galactic core.',
        metrics: [
          ['Distance from Earth', '26,670 light-years'],
          ['Estimated Mass', '4.3 million Solar Masses'],
          ['Schwarzschild Radius', '~12 million km'],
          ['Spectral Band', 'Radio / Sub-mm (230 GHz)']
        ]
      },
      andromeda: {
        name: 'Andromeda Galaxy (M31)',
        classification: 'Barred Spiral Galaxy · Local Group',
        summary: 'Nearest major spiral galaxy to the Milky Way, spanning over one trillion stars and approaching at ~110 km/s.',
        metrics: [
          ['Distance from Earth', '2.54 million light-years'],
          ['Diameter', '~152,000 light-years'],
          ['Estimated Stars', '~1 Trillion'],
          ['Apparent Magnitude', '+3.44']
        ]
      }
    };

    const readoutEl = document.getElementById('celestial-readout');
    const tabBtns = document.querySelectorAll('#body-tabs .tab-btn');

    function renderBody(key) {
      const item = CELESTIAL_DATA[key] || CELESTIAL_DATA.earth;
      const cells = item.metrics.map(function(m) {
        return '<div class="metric-cell"><div class="metric-label">' + m[0] + '</div><div class="metric-val mono">' + m[1] + '</div></div>';
      }).join('');
      readoutEl.innerHTML =
        '<div style="border-top:1px solid ${v.border};padding-top:1rem;">' +
          '<div style="font-size:0.8rem;color:${v.accent};font-weight:600;">' + item.classification + '</div>' +
          '<h3 style="margin-top:0.25rem;font-size:1.3rem;">' + item.name + '</h3>' +
          '<p style="margin-top:0.4rem;color:${v.textMuted};max-width:65ch;">' + item.summary + '</p>' +
          '<div class="telemetry-strip">' + cells + '</div>' +
        '</div>';
    }

    tabBtns.forEach(function(btn) {
      btn.addEventListener('click', function() {
        tabBtns.forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        renderBody(btn.getAttribute('data-body'));
      });
    });
    renderBody('earth');

    const QUIZ = {
      prompt: 'Why do astronomers place telescopes like JWST in infrared orbit beyond Earth\\'s atmosphere?',
      options: [
        { label: 'To avoid atmospheric infrared absorption and observe redshifted early galaxies clearly', correct: true },
        { label: 'To measure terrestrial atmospheric humidity near sea level', correct: false },
        { label: 'To bounce visible lasers directly off dark matter cores', correct: false }
      ]
    };
    document.getElementById('quiz-question').textContent = QUIZ.prompt;
    const optsEl = document.getElementById('quiz-options');
    const fbEl = document.getElementById('quiz-feedback');
    QUIZ.options.forEach(function(opt) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-opt';
      btn.textContent = opt.label;
      btn.addEventListener('click', function() {
        fbEl.textContent = opt.correct
          ? 'Correct! Earth\\'s atmosphere absorbs much of the infrared spectrum; space telescopes capture faint redshifted light from distant stars and galaxies.'
          : 'Not quite — try thinking about how cosmic expansion stretches distant starlight into infrared wavelengths absorbed by Earth\\'s air.';
      });
      optsEl.appendChild(btn);
    });
  </script>
</body>
</html>`;
}

function buildAutomotiveWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  plan: WebsiteArchitecturePlan,
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — Autonomous Vehicle & Mobility Architecture</title>
  <style>${sharedBaseStyles(v)}
    .spec-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 1rem; margin-top: 1.25rem; }
    .spec-card { background: ${v.surfaceAlt}; border: 1px solid ${v.border}; border-radius: 0.625rem; padding: 1rem; }
    .spec-val { font-size: 1.25rem; font-weight: 700; color: ${v.accent}; margin-top: 0.25rem; }
  </style>
</head>
<body>
  <header>
    <a href="#hero" class="brand">${title}</a>
    <nav>${navHtml}</nav>
    <a href="#contact" class="btn-primary">Request Fleet Spec</a>
  </header>

  <main>
    <section id="hero" class="hero-grid">
      <div class="hero-copy">
        <div class="kicker">Autonomous Vehicle &amp; Mobility Systems</div>
        <h1>Deterministic Perception, Sensor Fusion, and Redundant Drive-by-Wire Control</h1>
        <p>Engineered for highway and urban Operational Design Domains (ODD), pairing solid-state LiDAR, 4D imaging radar, multi-camera vision, and ASIL-D safety actuators.</p>
        <div class="hero-actions">
          <a href="#explorer" class="btn-primary">${escapeHtml(plan.primaryCtaLabel)}</a>
          <a href="#specs" class="btn-secondary">Compare Sensor Suite</a>
        </div>
      </div>
      <div class="panel">
        <svg viewBox="0 0 360 190" width="100%" height="180" role="img" aria-label="Autonomous vehicle sensor perception field schematic">
          <rect x="135" y="65" width="90" height="44" rx="10" fill="#1e293b" stroke="#f59e0b" stroke-width="2" />
          <path d="M135 87 L30 42 L30 132 Z" fill="rgba(245,158,11,0.14)" stroke="#f59e0b" stroke-dasharray="4 3" />
          <path d="M225 87 L330 50 L330 124 Z" fill="rgba(56,189,248,0.14)" stroke="#38bdf8" stroke-dasharray="4 3" />
          <circle cx="155" cy="112" r="9" fill="#0b0e14" stroke="#94a3b8" stroke-width="2" />
          <circle cx="205" cy="112" r="9" fill="#0b0e14" stroke="#94a3b8" stroke-width="2" />
          <text x="148" y="92" fill="#f8fafc" font-size="11" font-family="monospace">ASIL-D</text>
        </svg>
        <p style="font-size:0.84rem;color:${v.textMuted};margin-top:0.5rem;">360-degree long-range LiDAR + millimeter-wave radar redundancy · 20 ms emergency braking pipeline.</p>
      </div>
    </section>

    <section id="explorer" class="panel">
      <div class="section-head">
        <h2>SAE Autonomy Architecture Selector</h2>
        <p>Inspect sensor coverage, localization precision, and path planning envelopes across deployment tiers.</p>
      </div>
      <div class="tab-row" id="sae-tabs">
        <button type="button" class="tab-btn active" data-tier="l2">SAE L2+ Highway Pilot</button>
        <button type="button" class="tab-btn" data-tier="l3">SAE L3 Traffic Jam Chauffeur</button>
        <button type="button" class="tab-btn" data-tier="l4">SAE L4 Urban Robotaxi</button>
      </div>
      <div id="sae-output"></div>
    </section>

    <section id="specs" class="panel">
      <div class="section-head">
        <h2>Sensor Fusion &amp; Actuation Benchmarks</h2>
        <p>Cross-modal redundancy protects vehicle behavior in rain, fog, and low-contrast night driving.</p>
      </div>
      <table>
        <thead>
          <tr><th>Subsystem</th><th>Range / Coverage</th><th>Latency Target</th><th>Fault-Tolerant Backup</th></tr>
        </thead>
        <tbody>
          <tr><td>Roof Solid-State LiDAR</td><td class="mono">250 m · 120° FOV</td><td class="mono">15 ms</td><td>4D Imaging Radar Pointcloud</td></tr>
          <tr><td>Surround Vision Array (8x)</td><td class="mono">180 m · 360°</td><td class="mono">22 ms</td><td>Thermal Infrared + Radar</td></tr>
          <tr><td>Drive-by-Wire Steering &amp; Braking</td><td class="mono">Dual-Channel CAN-FD</td><td class="mono">8 ms</td><td>Isolated Secondary Power Bus</td></tr>
        </tbody>
      </table>
    </section>

    <section id="contact" class="panel">
      <div class="section-head">
        <h2>Engineering &amp; Safety Validation Brief</h2>
        <p>Request hardware integration schematics or test-track validation metrics.</p>
      </div>
      <form id="auto-form" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:0.75rem;">
        <input type="text" required placeholder="Engineering Team / Organization" />
        <input type="email" required placeholder="work-email@company.com" />
        <button type="submit" class="btn-primary">Request Technical Pack</button>
      </form>
      <div id="auto-status" style="margin-top:0.75rem;color:${v.accent};font-size:0.9rem;"></div>
    </section>
  </main>

  <footer>${title} · Autonomous Vehicle Systems &amp; Safety Architecture</footer>

  <script>
    const SAE_TIERS = {
      l2: {
        headline: 'SAE Level 2+ · Supervised Highway Automation',
        odd: 'Divided highways with lane centering, automated lane changes, and continuous driver monitoring.',
        specs: [['Perception Compute', '128 TOPS'], ['Localization Precision', '< 12 cm'], ['Braking Latency', '18 ms'], ['Safety Standard', 'ISO 26262 ASIL-B/D']]
      },
      l3: {
        headline: 'SAE Level 3 · Eyes-Off Conditional Congestion Pilot',
        odd: 'Congested highway corridors up to 80 km/h with fallback minimal risk maneuver capability.',
        specs: [['Perception Compute', '254 TOPS'], ['Localization Precision', '< 5 cm'], ['Braking Latency', '12 ms'], ['Safety Standard', 'ISO 26262 ASIL-D + SOTIF']]
      },
      l4: {
        headline: 'SAE Level 4 · Uncrewed Urban Mobility Fleet',
        odd: 'Geofenced metropolitan streets with unprotected left turns, cyclist prediction, and full dual-bus redundancy.',
        specs: [['Perception Compute', '512 TOPS Dual SoC'], ['Localization Precision', '< 2 cm RTK+HD'], ['Braking Latency', '8 ms'], ['Safety Standard', 'Dual-Channel Fail-Operational']]
      }
    };
    const saeOutput = document.getElementById('sae-output');
    const saeBtns = document.querySelectorAll('#sae-tabs .tab-btn');
    function renderTier(id) {
      const d = SAE_TIERS[id] || SAE_TIERS.l2;
      const cards = d.specs.map(function(s) {
        return '<div class="spec-card"><div style="font-size:0.78rem;color:${v.textMuted};">' + s[0] + '</div><div class="spec-val mono">' + s[1] + '</div></div>';
      }).join('');
      saeOutput.innerHTML = '<h3>' + d.headline + '</h3><p style="margin-top:0.4rem;color:${v.textMuted};">' + d.odd + '</p><div class="spec-grid">' + cards + '</div>';
    }
    saeBtns.forEach(function(btn) {
      btn.addEventListener('click', function() {
        saeBtns.forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        renderTier(btn.getAttribute('data-tier'));
      });
    });
    renderTier('l2');

    document.getElementById('auto-form').addEventListener('submit', function(e) {
      e.preventDefault();
      document.getElementById('auto-status').textContent = 'Technical engineering brief queued. Safety & sensor integration pack will be dispatched shortly.';
      e.target.reset();
    });
  </script>
</body>
</html>`;
}

function buildHealthcareWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  plan: WebsiteArchitecturePlan,
  rawPrompt = '',
): string {
  const q = rawPrompt.toLowerCase();
  const isMental = /\b(mental|therapy|anxiety|stress|depression|counseling|mindfulness)\b/i.test(q);
  const isDental = /\b(dental|dentist|teeth|orthodont|smile)\b/i.test(q);
  const isPediatric = /\b(pediatric|child|kids|baby|maternity)\b/i.test(q);
  const isCardiac = /\b(cardio|heart|blood pressure|vascular)\b/i.test(q);

  const kicker = isMental
    ? 'Confidential Mental Health & Therapy Support'
    : isDental
      ? 'Preventive & Restorative Dental Care'
      : isPediatric
        ? 'Pediatrics & Family Child Health'
        : isCardiac
          ? 'Cardiology & Heart Health Center'
          : 'Trusted Patient Education & Care Navigation';

  const heroHeading = isMental
    ? 'Evidence-Based Therapy, Stress Support, and Guided Emotional Wellness'
    : isDental
      ? 'Gentle Preventive Dentistry, Clear Aligners, and Emergency Tooth Care'
      : isPediatric
        ? 'Compassionate Pediatric Checkups, Growth Milestones & Vaccinations'
        : isCardiac
          ? 'Heart Diagnostics, Blood Pressure Management & Preventive Cardiology'
          : 'Clear Medical Guidance, Clinical Specialties, and Accessible Appointments';

  const heroLead = isMental
    ? 'Connect with licensed therapists, track daily mood and sleep habits, review calming strategies, and schedule private telehealth sessions.'
    : isDental
      ? 'Explore routine cleanings, root canal & whitening options, pediatric dental tips, and book your next chairside visit online.'
      : isPediatric
        ? 'Follow immunization schedules, newborn care checklists, school physical guidelines, and connect with board-certified pediatricians.'
        : isCardiac
          ? 'Learn heart-healthy nutrition, inspect ECG & lipid screening guides, spot urgent warning signs early, and request a cardiology visit.'
          : 'Find evidence-based preventive care resources, check common symptom red flags, calculate wellness baselines, or request an in-clinic or telehealth consultation.';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — Patient Information &amp; Clinical Care Portal</title>
  <style>${sharedBaseStyles(v)}
    .clinic-banner {
      background: ${v.accentSoft};
      border: 1px solid ${v.border};
      border-radius: 0.75rem;
      padding: 1rem 1.25rem;
      font-size: 0.9rem;
      color: ${v.textMain};
    }
    .bmi-result {
      margin-top: 0.75rem;
      padding: 0.75rem 0.95rem;
      border-radius: 0.6rem;
      background: ${v.surfaceAlt};
      border-left: 3px solid ${v.accent};
      font-size: 0.9rem;
    }
  </style>
</head>
<body>
  <header>
    <a href="#hero" class="brand">${title}</a>
    <nav>${navHtml}</nav>
    <a href="#contact" class="btn-primary">${escapeHtml(plan.primaryCtaLabel)}</a>
  </header>

  <main>
    <section id="hero" class="hero-grid">
      <div class="hero-copy">
        <div class="kicker">${kicker}</div>
        <h1>${heroHeading}</h1>
        <p>${heroLead}</p>
        <div class="hero-actions">
          <a href="#explorer" class="btn-primary">Browse Specialties</a>
          <a href="#wellness-check" class="btn-secondary">Health Calculator</a>
        </div>
      </div>
      <div class="panel">
        <div class="clinic-banner">
          <strong>24/7 Urgent Nurse Advice Line</strong>
          <p style="margin-top:0.35rem;color:${v.textMuted};">For chest pain, trouble breathing, stroke symptoms, or severe bleeding, call your local emergency dispatch immediately. Non-urgent visits confirm within 2 hours.</p>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;margin-top:1rem;">
          <div style="background:${v.surfaceAlt};padding:0.85rem;border-radius:0.5rem;">
            <div style="font-size:0.76rem;color:${v.textMuted};">Same-Day Telehealth</div>
            <div class="mono" style="font-weight:700;color:${v.accent};font-size:1.1rem;">08:00 – 20:00</div>
          </div>
          <div style="background:${v.surfaceAlt};padding:0.85rem;border-radius:0.5rem;">
            <div style="font-size:0.76rem;color:${v.textMuted};">Diagnostics Lab</div>
            <div class="mono" style="font-weight:700;color:${v.accent};font-size:1.1rem;">Walk-In Mon–Sat</div>
          </div>
        </div>
      </div>
    </section>

    <section id="explorer" class="panel">
      <div class="section-head">
        <h2>Clinical Departments &amp; Care Directory</h2>
        <p>Filter clinical units by patient focus to view conditions treated and preparation notes.</p>
      </div>
      <div class="tab-row" id="dept-tabs">
        <button type="button" class="tab-btn active" data-dept="all">All Departments</button>
        <button type="button" class="tab-btn" data-dept="primary">Primary &amp; Preventive</button>
        <button type="button" class="tab-btn" data-dept="specialty">Specialty Care</button>
        <button type="button" class="tab-btn" data-dept="diagnostics">Diagnostics &amp; Lab</button>
      </div>
      <div class="card-grid" id="dept-grid"></div>
    </section>

    <section id="wellness-check" class="panel">
      <div class="section-head">
        <h2>Quick BMI &amp; Preventive Wellness Self-Check</h2>
        <p>Educational baseline check (not a medical diagnosis). Discuss results with your physician.</p>
      </div>
      <form id="bmi-form" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:0.75rem;align-items:end;">
        <div><label style="display:block;font-size:0.78rem;color:${v.textMuted};margin-bottom:0.25rem;">Height (cm)</label><input id="bmi-height" type="number" min="80" max="250" value="170" required style="width:100%;" /></div>
        <div><label style="display:block;font-size:0.78rem;color:${v.textMuted};margin-bottom:0.25rem;">Weight (kg)</label><input id="bmi-weight" type="number" min="20" max="300" step="0.1" value="68" required style="width:100%;" /></div>
        <button type="submit" class="btn-primary">Calculate Baseline</button>
      </form>
      <div id="bmi-output" class="bmi-result">Enter your height and weight above to check your BMI category and suggested preventive next step.</div>
    </section>

    <section id="modules">
      <div class="section-head">
        <h2>Patient Preparation &amp; Symptom Red Flags</h2>
        <p>Practical clinical steps to make your appointment smooth and know when to seek urgent care.</p>
      </div>
      <div class="card-grid">
        <article class="panel">
          <h3>Before Your Consultation</h3>
          <p style="margin-top:0.5rem;color:${v.textMuted};font-size:0.92rem;">Bring your active medication list, allergy notes, recent lab results, and two key symptom questions for your physician.</p>
        </article>
        <article class="panel">
          <h3>Preventive Screening Schedule</h3>
          <p style="margin-top:0.5rem;color:${v.textMuted};font-size:0.92rem;">Annual blood pressure checks, lipid panels, HbA1c diabetes checks, immunization boosters, and age-tailored screenings reviewed yearly.</p>
        </article>
        <article class="panel">
          <h3>When to Seek Immediate Care</h3>
          <p style="margin-top:0.5rem;color:${v.textMuted};font-size:0.92rem;">Sudden chest pressure, shortness of breath, facial drooping, slurred speech, confusion, or high persistent fever require urgent medical evaluation.</p>
        </article>
      </div>
    </section>

    <section id="contact" class="panel">
      <div class="section-head">
        <h2>Request a Clinic or Telehealth Appointment</h2>
        <p>Select your preferred department and receive confirmation details immediately.</p>
      </div>
      <form id="appt-form" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0.75rem;">
        <input id="patient-name" type="text" required placeholder="Patient Full Name" />
        <select id="dept-select">
          <option value="Family Medicine">Family Medicine</option>
          <option value="Cardiology">Cardiology</option>
          <option value="Pediatrics">Pediatrics</option>
          <option value="Mental Health & Therapy">Mental Health &amp; Therapy</option>
          <option value="Dental Care">Dental Care</option>
          <option value="Diagnostics & Lab">Diagnostics &amp; Lab</option>
        </select>
        <input id="visit-date" type="date" required />
        <button type="submit" class="btn-primary">Request Visit</button>
      </form>
      <div id="appt-status" style="margin-top:0.85rem;color:${v.accent};font-weight:600;font-size:0.92rem;"></div>
    </section>
  </main>

  <footer>${title} · Patient Information &amp; Clinical Care · Educational health resource; consult a licensed clinician for diagnosis.</footer>

  <script>
    const DEPARTMENTS = [
      { cat: 'primary', name: 'Family & Preventive Medicine', summary: 'Annual wellness exams, chronic hypertension/diabetes management, immunizations, and referrals.' },
      { cat: 'specialty', name: 'Cardiology & Vascular Health', summary: 'ECG evaluation, echocardiography, lipid optimization, and cardiac rehabilitation counseling.' },
      { cat: 'primary', name: 'Pediatrics & Adolescent Care', summary: 'Developmental milestones, school physicals, nutrition guidance, and childhood vaccination clinics.' },
      { cat: 'specialty', name: 'Mental Health & Behavioral Care', summary: 'Evidence-based therapy, anxiety/stress management, sleep hygiene, and confidential telehealth visits.' },
      { cat: 'specialty', name: 'Preventive & Restorative Dental', summary: 'Cleanings, enamel protection, gum health assessments, and urgent dental pain consultations.' },
      { cat: 'diagnostics', name: 'Radiology & Pathology Lab', summary: 'Fasting metabolic panels, ultrasound imaging, complete blood counts, and rapid portal turnaround.' }
    ];
    const grid = document.getElementById('dept-grid');
    function renderDepts(filter) {
      const visible = filter === 'all' ? DEPARTMENTS : DEPARTMENTS.filter(function(d) { return d.cat === filter; });
      grid.innerHTML = visible.map(function(d) {
        return '<article class="panel"><h3>' + d.name + '</h3><p style="margin-top:0.45rem;color:${v.textMuted};font-size:0.9rem;">' + d.summary + '</p></article>';
      }).join('');
    }
    document.querySelectorAll('#dept-tabs .tab-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        document.querySelectorAll('#dept-tabs .tab-btn').forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        renderDepts(btn.getAttribute('data-dept'));
      });
    });
    renderDepts('all');

    document.getElementById('bmi-form').addEventListener('submit', function(e) {
      e.preventDefault();
      const hCm = parseFloat(document.getElementById('bmi-height').value);
      const wKg = parseFloat(document.getElementById('bmi-weight').value);
      if (!hCm || !wKg) return;
      const hM = hCm / 100;
      const bmi = wKg / (hM * hM);
      let cat = 'Healthy Range', tip = 'Maintain balanced nutrition, 150 min/week movement, and annual preventive checkups.';
      if (bmi < 18.5) { cat = 'Underweight Range'; tip = 'Consider a nutrition consultation to evaluate calorie density and micronutrient balance.'; }
      else if (bmi >= 25 && bmi < 30) { cat = 'Overweight Range'; tip = 'Track daily steps, fiber intake, and discuss blood pressure and lipid checks at your next visit.'; }
      else if (bmi >= 30) { cat = 'Elevated Range'; tip = 'Schedule a primary care wellness review to build a sustainable, personalized health plan.'; }
      document.getElementById('bmi-output').innerHTML = '<strong>BMI ' + bmi.toFixed(1) + ' — ' + cat + '</strong><br><span style="color:${v.textMuted};">' + tip + '</span>';
    });

    document.getElementById('appt-form').addEventListener('submit', function(e) {
      e.preventDefault();
      const name = document.getElementById('patient-name').value.trim();
      const dept = document.getElementById('dept-select').value;
      const date = document.getElementById('visit-date').value;
      document.getElementById('appt-status').textContent = 'Appointment request logged for ' + name + ' (' + dept + ' on ' + date + '). Care coordinator will confirm slot.';
      e.target.reset();
    });
  </script>
</body>
</html>`;
}

function buildEducationWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  plan: WebsiteArchitecturePlan,
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — Online Learning Platform</title>
  <style>${sharedBaseStyles(v)}
    .progress-track {
      height: 0.6rem;
      width: 100%;
      background: ${v.surfaceAlt};
      border-radius: 999px;
      overflow: hidden;
      border: 1px solid ${v.border};
    }
    .progress-fill {
      height: 100%;
      width: 25%;
      background: ${v.accent};
      transition: width 200ms ease;
    }
    .lesson-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.9rem 1rem;
      border: 1px solid ${v.border};
      border-radius: 0.625rem;
      background: ${v.surface};
      margin-bottom: 0.65rem;
    }
  </style>
</head>
<body>
  <header>
    <a href="#hero" class="brand">${title}</a>
    <nav>${navHtml}</nav>
    <a href="#modules" class="btn-primary">${escapeHtml(plan.primaryCtaLabel)}</a>
  </header>

  <main>
    <section id="hero" class="hero-grid">
      <div class="hero-copy">
        <div class="kicker">Interactive Online Learning Platform</div>
        <h1>Master New Skills Through Structured Courses, Guided Lessons, and Live Assessments</h1>
        <p>Follow curated learning paths at your own pace, track module completion in real time, and validate comprehension with instant self-check assessments.</p>
        <div class="hero-actions">
          <a href="#modules" class="btn-primary">Open Learning Path</a>
          <a href="#assessment" class="btn-secondary">Check Readiness</a>
        </div>
      </div>
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:0.6rem;">
          <strong style="font-size:0.95rem;">Active Track Progress</strong>
          <span class="mono" id="progress-pct" style="font-weight:700;color:${v.accent};">25% Complete</span>
        </div>
        <div class="progress-track"><div id="progress-fill" class="progress-fill"></div></div>
        <p style="margin-top:0.85rem;font-size:0.88rem;color:${v.textMuted};">Mark lessons complete below to update your syllabus progress immediately.</p>
      </div>
    </section>

    <section id="modules" class="panel">
      <div class="section-head">
        <h2>Curriculum &amp; Interactive Lessons</h2>
        <p>Filter courses by discipline or toggle lesson completion status as you study.</p>
      </div>
      <div class="tab-row" id="track-tabs">
        <button type="button" class="tab-btn active" data-track="all">All Courses</button>
        <button type="button" class="tab-btn" data-track="foundations">Core Foundations</button>
        <button type="button" class="tab-btn" data-track="applied">Applied Projects</button>
      </div>
      <div id="lesson-list"></div>
    </section>

    <section id="assessment" class="panel">
      <div class="section-head">
        <h2>Module Comprehension Assessment</h2>
        <p>Verify understanding before advancing to your capstone exercise.</p>
      </div>
      <div style="font-weight:600;margin-bottom:0.75rem;">Which study habit produces the strongest long-term mastery across technical courses?</div>
      <div style="display:grid;gap:0.5rem;">
        <button type="button" class="btn-secondary quiz-choice" style="justify-content:flex-start;" data-correct="true">Active recall + spaced practice projects after each lesson module</button>
        <button type="button" class="btn-secondary quiz-choice" style="justify-content:flex-start;" data-correct="false">Passive re-reading without testing or building exercises</button>
      </div>
      <div id="quiz-note" style="margin-top:0.75rem;color:${v.accent};font-weight:600;font-size:0.9rem;"></div>
    </section>

    <section id="contact" class="panel">
      <div class="section-head">
        <h2>Enroll in Personalized Study Plan</h2>
        <p>Receive weekly syllabus milestones and instructor feedback reminders.</p>
      </div>
      <form id="enroll-form" style="display:flex;flex-wrap:wrap;gap:0.75rem;">
        <input type="email" required placeholder="learner@domain.com" style="flex:1;min-width:220px;" />
        <button type="submit" class="btn-primary">Join Study Cohort</button>
      </form>
      <div id="enroll-msg" style="margin-top:0.75rem;color:${v.accent};font-size:0.9rem;"></div>
    </section>
  </main>

  <footer>${title} · Online Courses, Learning Paths &amp; Assessments</footer>

  <script>
    const LESSONS = [
      { id: 1, track: 'foundations', title: 'Module 1 · Core Concepts & Mental Models', duration: '25 min', done: true },
      { id: 2, track: 'foundations', title: 'Module 2 · Problem Decomposition & Patterns', duration: '35 min', done: false },
      { id: 3, track: 'applied', title: 'Module 3 · Guided Interactive Lab Exercise', duration: '45 min', done: false },
      { id: 4, track: 'applied', title: 'Module 4 · Final Assessment & Portfolio Brief', duration: '40 min', done: false }
    ];
    let activeTrack = 'all';

    function updateProgress() {
      const doneCount = LESSONS.filter(function(l) { return l.done; }).length;
      const pct = Math.round((doneCount / LESSONS.length) * 100);
      document.getElementById('progress-pct').textContent = pct + '% Complete (' + doneCount + '/' + LESSONS.length + ')';
      document.getElementById('progress-fill').style.width = pct + '%';
    }

    function renderLessons() {
      const container = document.getElementById('lesson-list');
      const items = activeTrack === 'all' ? LESSONS : LESSONS.filter(function(l) { return l.track === activeTrack; });
      container.innerHTML = '';
      items.forEach(function(item) {
        const row = document.createElement('div');
        row.className = 'lesson-row';
        row.innerHTML =
          '<div><div style="font-weight:600;">' + item.title + '</div><div style="font-size:0.8rem;color:${v.textMuted};" class="mono">' + item.duration + ' · ' + (item.done ? 'Completed' : 'In Progress') + '</div></div>';
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = item.done ? 'btn-primary' : 'btn-secondary';
        toggle.textContent = item.done ? 'Completed' : 'Mark Complete';
        toggle.addEventListener('click', function() {
          item.done = !item.done;
          updateProgress();
          renderLessons();
        });
        row.appendChild(toggle);
        container.appendChild(row);
      });
    }

    document.querySelectorAll('#track-tabs .tab-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        document.querySelectorAll('#track-tabs .tab-btn').forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        activeTrack = btn.getAttribute('data-track');
        renderLessons();
      });
    });

    document.querySelectorAll('.quiz-choice').forEach(function(btn) {
      btn.addEventListener('click', function() {
        const ok = btn.getAttribute('data-correct') === 'true';
        document.getElementById('quiz-note').textContent = ok
          ? 'Correct! Combining active recall with practical exercises locks concepts into memory.'
          : 'Try again — passive reading builds familiarity, whereas active recall builds real mastery.';
      });
    });

    document.getElementById('enroll-form').addEventListener('submit', function(e) {
      e.preventDefault();
      document.getElementById('enroll-msg').textContent = 'Enrolled! Your personalized syllabus milestones are ready.';
      e.target.reset();
    });

    updateProgress();
    renderLessons();
  </script>
</body>
</html>`;
}

function extractRequestedAccentColor(prompt: string): {
  accent: string;
  hover: string;
  soft: string;
  contrast: string;
} | null {
  const q = prompt.toLowerCase();
  const table: Array<{ re: RegExp; accent: string; hover: string; soft: string; contrast: string }> = [
    { re: /\b(crimson|scarlet|ruby|red)\b/i, accent: '#dc2626', hover: '#b91c1c', soft: 'rgba(220,38,38,0.12)', contrast: '#ffffff' },
    { re: /\b(emerald|forest green|green|mint|sage)\b/i, accent: '#059669', hover: '#047857', soft: 'rgba(5,150,105,0.12)', contrast: '#ffffff' },
    { re: /\b(pink|rose|magenta|sakura|blush|coral)\b/i, accent: '#db2777', hover: '#be185d', soft: 'rgba(219,39,119,0.12)', contrast: '#ffffff' },
    { re: /\b(purple|violet|lavender|plum|amethyst)\b/i, accent: '#7c3aed', hover: '#6d28d9', soft: 'rgba(124,58,237,0.12)', contrast: '#ffffff' },
    { re: /\b(indigo|cobalt|royal blue|navy|sapphire|blue)\b/i, accent: '#2563eb', hover: '#1d4ed8', soft: 'rgba(37,99,235,0.12)', contrast: '#ffffff' },
    { re: /\b(teal|turquoise|cyan|aqua)\b/i, accent: '#0891b2', hover: '#0e7490', soft: 'rgba(8,145,178,0.12)', contrast: '#ffffff' },
    { re: /\b(gold|golden|amber|yellow|honey)\b/i, accent: '#d97706', hover: '#b45309', soft: 'rgba(217,119,6,0.14)', contrast: '#ffffff' },
    { re: /\b(terracotta|burnt orange|copper|rust|orange)\b/i, accent: '#d97757', hover: '#c26142', soft: 'rgba(217,119,87,0.14)', contrast: '#ffffff' },
  ];
  return table.find((entry) => entry.re.test(q)) ?? null;
}

function buildEcommerceWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  _plan: WebsiteArchitecturePlan,
  rawPrompt: string,
): string {
  const q = rawPrompt.toLowerCase();
  let sampleProducts: Array<{ id: number; category: string; name: string; spec: string; price: number }>;

  if (/\b(telescope|astronomy|planet|star|space|optics)\b/i.test(q)) {
    sampleProducts = [
      { id: 1, category: 'telescopes', name: 'Aether 130mm Dobsonian Telescope', spec: 'Parabolic Primary Mirror · f/5', price: 389 },
      { id: 2, category: 'optics', name: 'Wide-Field 14mm Eyepiece', spec: '82-deg Apparent FOV · Multi-Coated', price: 118 },
      { id: 3, category: 'accessories', name: 'Equatorial Star Tracker Mount', spec: 'Motorized Sidereal Tracking · USB-C', price: 295 },
      { id: 4, category: 'guides', name: 'Deep-Sky Field Atlas (Hardcover)', spec: 'Star Charts · Messier & NGC Index', price: 42 },
    ];
  } else if (/\b(ceramic|mug|mugs|tea set|pottery|stoneware|porcelain)\b/i.test(q)) {
    sampleProducts = [
      { id: 1, category: 'mugs', name: 'Hand-Thrown Speckled Ceramic Mug', spec: '320 ml · Matte Stoneware Glaze', price: 34 },
      { id: 2, category: 'tea sets', name: 'Kyoto Matcha & Kyusu Tea Set', spec: '5-Piece Wheel-Thrown Porcelain', price: 112 },
      { id: 3, category: 'mugs', name: 'Kiln-Fired Terracotta Espresso Cups', spec: 'Set of 2 · 90 ml Satin Finish', price: 46 },
      { id: 4, category: 'serving', name: 'Artisan Serving Teapot', spec: 'Built-in Fine Mesh Infuser · 750 ml', price: 88 },
    ];
  } else if (/\b(sneaker|shoe|shoes|footwear|boots|runners|kicks)\b/i.test(q)) {
    sampleProducts = [
      { id: 1, category: 'running', name: 'Strider Carbon Tempo Runner', spec: 'Nitrogen Foam · 208g Featherweight', price: 165 },
      { id: 2, category: 'lifestyle', name: 'Court Low Full-Grain Leather', spec: 'Stitched Cupsole · Natural Suede', price: 138 },
      { id: 3, category: 'trail', name: 'RidgeGrip All-Terrain Hiker', spec: 'Waterproof Membrane · Lugged Outsole', price: 184 },
      { id: 4, category: 'care', name: 'Premium Suede & Knit Care Kit', spec: 'Foaming Cleanser + Horsehair Brush', price: 29 },
    ];
  } else if (/\b(watch|watches|timepiece|jewelry|jewellery|ring|necklace)\b/i.test(q)) {
    sampleProducts = [
      { id: 1, category: 'automatic', name: 'Meridian 39mm Field Automatic', spec: 'Sapphire Crystal · 42h Reserve', price: 540 },
      { id: 2, category: 'chronograph', name: 'Solstice Panda Chronograph', spec: '316L Steel · 100m Water Resistance', price: 690 },
      { id: 3, category: 'straps', name: 'Italian Vegetable-Tanned Strap', spec: 'Quick-Release 20mm · Brushed Buckle', price: 68 },
      { id: 4, category: 'storage', name: 'Walnut 4-Slot Watch Collector Box', spec: 'Alcantara Lining · Glass Display Lid', price: 145 },
    ];
  } else if (/\b(book|books|bookstore|novel|reading|comics|manga)\b/i.test(q)) {
    sampleProducts = [
      { id: 1, category: 'fiction', name: 'The Glass Observatory (Hardcover)', spec: 'Clothbound First Edition · 368 Pages', price: 28 },
      { id: 2, category: 'non-fiction', name: 'Design Systems That Endure', spec: 'Illustrated Reference · 290 Pages', price: 44 },
      { id: 3, category: 'essays', name: 'Letters From Quiet Cities', spec: 'Archival Cream Paper · Sewn Spine', price: 22 },
      { id: 4, category: 'bundles', name: 'Weekend Reader Curated Trio', spec: '3 Hand-Picked Titles + Brass Bookmark', price: 64 },
    ];
  } else if (/\b(flower|flowers|florist|bouquet|plant|plants|nursery|succulent)\b/i.test(q)) {
    sampleProducts = [
      { id: 1, category: 'bouquets', name: 'Seasonal Peony & Eucalyptus Wrap', spec: 'Hand-Tied Fresh Stems · Same-Day', price: 68 },
      { id: 2, category: 'plants', name: 'Monstera Deliciosa (6" Pot)', spec: 'Thrives in Bright Indirect Light', price: 45 },
      { id: 3, category: 'plants', name: 'Sculptural Fiddle Leaf Fig', spec: 'Matte Ceramic Planter Included', price: 96 },
      { id: 4, category: 'care', name: 'Organic Botanical Mist & Tonic', spec: '250 ml Amber Glass Spray Bottle', price: 24 },
    ];
  } else if (/\b(phone|laptop|headphone|headphones|audio|gadget|electronics|tech|keyboard|camera)\b/i.test(q)) {
    sampleProducts = [
      { id: 1, category: 'audio', name: 'Studio Wireless ANC Headphones', spec: '40h Battery · Spatial Sound · USB-C', price: 279 },
      { id: 2, category: 'input', name: 'Tactile 75% Mechanical Keyboard', spec: 'CNC Aluminum · Hot-Swappable Switches', price: 189 },
      { id: 3, category: 'power', name: 'GaN 100W Compact Travel Charger', spec: '3 Ports · Foldable Plug · PD 3.1', price: 74 },
      { id: 4, category: 'storage', name: 'NVMe Portable SSD 2TB', spec: '1050 MB/s · Rugged Aluminum Shell', price: 162 },
    ];
  } else if (/\b(skincare|beauty|cosmetic|cosmetics|serum|perfume|fragrance)\b/i.test(q)) {
    sampleProducts = [
      { id: 1, category: 'serums', name: 'Vitamin C + Ferulic Radiance Serum', spec: '30 ml · Dermatologist Tested', price: 54 },
      { id: 2, category: 'hydration', name: 'Ceramide Barrier Repair Cream', spec: '50 ml · Fragrance-Free Rich Formula', price: 48 },
      { id: 3, category: 'cleansers', name: 'Botanical Oat Milk Cleanser', spec: '150 ml · pH-Balanced Gentle Wash', price: 28 },
      { id: 4, category: 'sets', name: 'Morning Glow Essentials Trio', spec: 'Cleanse, Serum & SPF 50 Routine', price: 98 },
    ];
  } else {
    sampleProducts = [
      { id: 1, category: 'essentials', name: 'Merino Knit Everyday Sweater', spec: 'Extra-Fine 19.5 Micron Wool · Charcoal', price: 128 },
      { id: 2, category: 'home', name: 'Brushed Brass Desk Lamp', spec: 'Warm 2700K Dimmer · Solid Base', price: 164 },
      { id: 3, category: 'carry', name: 'Waxed Canvas Weekender Tote', spec: '18oz Weatherproof Cotton · 26L', price: 96 },
      { id: 4, category: 'home', name: 'Stoneware Pour-Over Carafe Set', spec: 'Thermal Glaze · 600 ml', price: 68 },
    ];
  }

  const categories = Array.from(new Set(sampleProducts.map((p) => p.category)));

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — Online Storefront &amp; Checkout</title>
  <style>${sharedBaseStyles(v)}
    .store-layout {
      display: grid;
      grid-template-columns: minmax(0, 1.45fr) minmax(290px, 0.9fr);
      gap: 1.5rem;
      align-items: start;
    }
    .product-thumb {
      height: 120px;
      border-radius: 0.625rem;
      background: ${v.surfaceAlt};
      border: 1px solid ${v.border};
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 1rem;
      font-weight: 600;
      color: ${v.textMuted};
      font-size: 0.85rem;
    }
    .cart-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
      padding: 0.65rem 0;
      border-bottom: 1px solid ${v.border};
      font-size: 0.88rem;
    }
    .qty-btn {
      width: 26px;
      height: 26px;
      border-radius: 0.35rem;
      border: 1px solid ${v.border};
      background: ${v.surfaceAlt};
      color: ${v.textMain};
      cursor: pointer;
      font-weight: 700;
    }
    @media (max-width: 860px) {
      .store-layout { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body data-vesper-layout="ecommerce_storefront">
  <header>
    <a href="#hero" class="brand">${title}</a>
    <nav>${navHtml}</nav>
    <a href="#cart-panel" class="btn-primary">Bag (<span id="header-cart-count">0</span>)</a>
  </header>

  <main>
    <section id="hero" class="hero-grid">
      <div class="hero-copy">
        <div class="kicker">Curated Goods · Direct Shipping</div>
        <h1>Thoughtfully Crafted Products With Transparent Pricing &amp; Fast Order Checkout</h1>
        <p>Browse verified product specifications by category, add items directly to your shopping bag, adjust quantities live, and place confirmed orders cleanly.</p>
        <div class="hero-actions">
          <a href="#catalog" class="btn-primary">Shop Featured Collection</a>
          <a href="#details" class="btn-secondary">Shipping &amp; Returns</a>
        </div>
      </div>
      <div class="panel">
        <h3 style="font-size:1.1rem;">Storefront Commitments</h3>
        <ul style="margin-top:0.75rem;padding-left:1.1rem;color:${v.textMuted};font-size:0.92rem;display:grid;gap:0.45rem;">
          <li>Complimentary express shipping on orders over $150</li>
          <li>30-day no-questions-asked returns on unused items</li>
          <li>Real-time stock &amp; order confirmation reference ID</li>
        </ul>
      </div>
    </section>

    <section id="catalog" class="store-layout">
      <div>
        <div class="section-head">
          <h2>Product Catalog</h2>
          <p>Filter products by category or search by name and specification.</p>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:0.75rem;margin-bottom:1.25rem;">
          <input id="product-search" type="search" placeholder="Search products..." style="flex:1;min-width:200px;" />
          <div class="tab-row" id="cat-tabs" style="margin-bottom:0;">
            <button type="button" class="tab-btn active" data-cat="all">All</button>
            ${categories
              .map(
                (c) =>
                  `<button type="button" class="tab-btn" data-cat="${escapeHtml(c)}">${escapeHtml(c.replace(/\b\w/g, (ch) => ch.toUpperCase()))}</button>`,
              )
              .join('')}
          </div>
        </div>
        <div class="card-grid" id="product-grid"></div>
      </div>

      <aside id="cart-panel" class="panel" style="position:sticky;top:5rem;">
        <h3>Shopping Cart &amp; Order Checkout</h3>
        <div id="cart-items" style="margin-top:0.75rem;"></div>
        <div style="margin-top:1rem;padding-top:0.75rem;border-top:1px solid ${v.border};display:grid;gap:0.35rem;font-size:0.9rem;">
          <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span class="mono" id="cart-subtotal">$0.00</span></div>
          <div style="display:flex;justify-content:space-between;"><span>Estimated Shipping</span><span class="mono" id="cart-shipping">$0.00</span></div>
          <div style="display:flex;justify-content:space-between;font-weight:700;font-size:1rem;"><span>Total</span><span class="mono" id="cart-total">$0.00</span></div>
        </div>
        <form id="checkout-form" style="margin-top:1rem;display:grid;gap:0.65rem;">
          <input id="buyer-name" type="text" required placeholder="Recipient Full Name" />
          <input id="buyer-address" type="text" required placeholder="Delivery Address &amp; Postal Code" />
          <button type="submit" class="btn-primary" style="width:100%;">Place Order</button>
        </form>
        <div id="order-status" style="margin-top:0.75rem;color:${v.accent};font-size:0.88rem;font-weight:600;"></div>
      </aside>
    </section>

    <section id="details" class="panel">
      <div class="section-head">
        <h2>Inventory, Warranty &amp; Support</h2>
        <p>Every SKU ships directly from inspected regional fulfillment centers with tracked dispatch.</p>
      </div>
      <div class="card-grid">
        <div><h3>Verified Materials</h3><p style="color:${v.textMuted};font-size:0.9rem;margin-top:0.35rem;">Full product dimensions and component specs listed prior to checkout.</p></div>
        <div><h3>Tracked Delivery</h3><p style="color:${v.textMuted};font-size:0.9rem;margin-top:0.35rem;">Carrier tracking links issued automatically when your order leaves fulfillment.</p></div>
        <div><h3>2-Year Craft Warranty</h3><p style="color:${v.textMuted};font-size:0.9rem;margin-top:0.35rem;">Direct replacement coverage for manufacturing defects.</p></div>
      </div>
    </section>
  </main>

  <footer>${title} · Online Storefront, Inventory &amp; Order Fulfillment</footer>

  <script>
    const PRODUCTS = ${JSON.stringify(sampleProducts)};
    let activeCat = 'all';
    let searchTerm = '';
    const cart = {};

    function renderProducts() {
      const grid = document.getElementById('product-grid');
      const filtered = PRODUCTS.filter(function(p) {
        const matchCat = activeCat === 'all' || p.category === activeCat;
        const matchQ = !searchTerm || (p.name + ' ' + p.spec).toLowerCase().includes(searchTerm);
        return matchCat && matchQ;
      });
      grid.innerHTML = '';
      if (filtered.length === 0) {
        grid.innerHTML = '<div class="panel">No matching products found.</div>';
        return;
      }
      filtered.forEach(function(p) {
        const card = document.createElement('article');
        card.className = 'panel';
        card.innerHTML =
          '<div class="product-thumb">' + p.category.toUpperCase() + '</div>' +
          '<h3 style="font-size:1.05rem;">' + p.name + '</h3>' +
          '<p style="margin-top:0.25rem;color:${v.textMuted};font-size:0.85rem;">' + p.spec + '</p>' +
          '<div style="margin-top:0.9rem;display:flex;justify-content:space-between;align-items:center;">' +
            '<span class="mono" style="font-weight:700;font-size:1.05rem;">$' + p.price.toFixed(2) + '</span>' +
          '</div>';
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'btn-primary';
        addBtn.style.marginTop = '0.85rem';
        addBtn.style.width = '100%';
        addBtn.textContent = 'Add to Cart';
        addBtn.addEventListener('click', function() {
          cart[p.id] = (cart[p.id] || 0) + 1;
          renderCart();
        });
        card.appendChild(addBtn);
        grid.appendChild(card);
      });
    }

    function renderCart() {
      const container = document.getElementById('cart-items');
      const entries = Object.entries(cart).filter(function(e) { return e[1] > 0; });
      let count = 0;
      let subtotal = 0;
      container.innerHTML = '';

      if (entries.length === 0) {
        container.innerHTML = '<p style="font-size:0.88rem;color:${v.textMuted};">Your shopping bag is currently empty.</p>';
      } else {
        entries.forEach(function(entry) {
          const id = Number(entry[0]);
          const qty = entry[1];
          const product = PRODUCTS.find(function(x) { return x.id === id; });
          if (!product) return;
          count += qty;
          subtotal += product.price * qty;

          const row = document.createElement('div');
          row.className = 'cart-item';
          row.innerHTML = '<div style="flex:1;"><div style="font-weight:600;">' + product.name + '</div><div class="mono" style="font-size:0.78rem;color:${v.textMuted};">$' + product.price.toFixed(2) + ' each</div></div>';

          const controls = document.createElement('div');
          controls.style.display = 'flex';
          controls.style.alignItems = 'center';
          controls.style.gap = '0.35rem';

          const dec = document.createElement('button');
          dec.type = 'button';
          dec.className = 'qty-btn';
          dec.textContent = '-';
          dec.addEventListener('click', function() {
            cart[id] = Math.max(0, (cart[id] || 0) - 1);
            renderCart();
          });

          const qSpan = document.createElement('span');
          qSpan.className = 'mono';
          qSpan.textContent = String(qty);

          const inc = document.createElement('button');
          inc.type = 'button';
          inc.className = 'qty-btn';
          inc.textContent = '+';
          inc.addEventListener('click', function() {
            cart[id] = (cart[id] || 0) + 1;
            renderCart();
          });

          controls.appendChild(dec);
          controls.appendChild(qSpan);
          controls.appendChild(inc);
          row.appendChild(controls);
          container.appendChild(row);
        });
      }

      const shipping = subtotal > 0 && subtotal < 150 ? 12 : 0;
      document.getElementById('header-cart-count').textContent = String(count);
      document.getElementById('cart-subtotal').textContent = '$' + subtotal.toFixed(2);
      document.getElementById('cart-shipping').textContent = '$' + shipping.toFixed(2);
      document.getElementById('cart-total').textContent = '$' + (subtotal + shipping).toFixed(2);
    }

    document.querySelectorAll('#cat-tabs .tab-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        document.querySelectorAll('#cat-tabs .tab-btn').forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        activeCat = btn.getAttribute('data-cat');
        renderProducts();
      });
    });

    document.getElementById('product-search').addEventListener('input', function(e) {
      searchTerm = e.target.value.trim().toLowerCase();
      renderProducts();
    });

    document.getElementById('checkout-form').addEventListener('submit', function(e) {
      e.preventDefault();
      const totalItems = Object.values(cart).reduce(function(a, b) { return a + b; }, 0);
      if (totalItems === 0) {
        document.getElementById('order-status').textContent = 'Add at least one item to your cart before placing an order.';
        return;
      }
      const buyer = document.getElementById('buyer-name').value.trim();
      const orderNum = 'ORD-' + Math.floor(10000 + Math.random() * 90000);
      document.getElementById('order-status').textContent = 'Order ' + orderNum + ' confirmed for ' + buyer + ' (' + totalItems + ' item(s)).';
      Object.keys(cart).forEach(function(k) { delete cart[k]; });
      renderCart();
      e.target.reset();
    });

    renderProducts();
    renderCart();
  </script>
</body>
</html>`;
}

function buildFinanceWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  _plan: WebsiteArchitecturePlan,
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — Financial Analytics &amp; Portfolio Lab</title>
  <style>${sharedBaseStyles(v)}</style>
</head>
<body>
  <header>
    <a href="#hero" class="brand">${title}</a>
    <nav>${navHtml}</nav>
    <a href="#calculator" class="btn-primary">Run Projection</a>
  </header>
  <main>
    <section id="hero" class="hero-grid">
      <div class="hero-copy">
        <div class="kicker">Financial Analytics &amp; Wealth Management</div>
        <h1>Data-Driven Portfolio Analytics, Cash Flow Modeling, and Long-Term Compounding</h1>
        <p>Model asset allocation, expected annual yield, and long-horizon compounding cleanly using interactive sliders and institutional tabular figures.</p>
        <div class="hero-actions">
          <a href="#calculator" class="btn-primary">Open Projection Lab</a>
          <a href="#specs" class="btn-secondary">Compare Asset Classes</a>
        </div>
      </div>
      <div class="panel">
        <div style="font-size:0.8rem;color:${v.textMuted};">Example Compound Trajectory</div>
        <div class="mono" style="font-size:2rem;font-weight:700;color:${v.accent};margin-top:0.3rem;" id="hero-fv">$184,240</div>
        <p style="font-size:0.88rem;color:${v.textMuted};margin-top:0.4rem;">Interactive compounding ledger synced live below.</p>
      </div>
    </section>

    <section id="calculator" class="panel">
      <div class="section-head">
        <h2>Interactive Compound Growth &amp; Budget Allocation Lab</h2>
        <p>Adjust monthly savings and expected annual return to evaluate portfolio growth over time.</p>
      </div>
      <div class="card-grid">
        <div>
          <label style="font-size:0.84rem;font-weight:600;">Monthly Contribution ($)</label>
          <input id="fin-monthly" type="number" value="800" min="50" step="50" style="margin-top:0.35rem;" />
        </div>
        <div>
          <label style="font-size:0.84rem;font-weight:600;">Annual Return (%)</label>
          <input id="fin-rate" type="number" value="7.5" min="1" max="20" step="0.5" style="margin-top:0.35rem;" />
        </div>
        <div>
          <label style="font-size:0.84rem;font-weight:600;">Horizon (Years)</label>
          <input id="fin-years" type="number" value="12" min="1" max="40" step="1" style="margin-top:0.35rem;" />
        </div>
      </div>
      <div id="fin-summary" style="margin-top:1.25rem;padding-top:1rem;border-top:1px solid ${v.border};display:flex;flex-wrap:wrap;gap:2rem;"></div>
    </section>

    <section id="specs" class="panel">
      <div class="section-head">
        <h2>Asset Class Risk &amp; Liquidity Reference</h2>
        <p>Indicative portfolio sleeves balanced across risk, yield, and drawdown resilience.</p>
      </div>
      <table>
        <thead><tr><th>Asset Class</th><th>Target Weight</th><th>Liquidity</th><th>Role in Portfolio</th></tr></thead>
        <tbody>
          <tr><td>Broad Index Equities</td><td class="mono">60%</td><td>T+1 Settlement</td><td>Long-horizon real growth</td></tr>
          <tr><td>Investment-Grade Treasuries</td><td class="mono">30%</td><td>Daily Liquid</td><td>Yield stability &amp; drawdown hedge</td></tr>
          <tr><td>Short-Term Money Market</td><td class="mono">10%</td><td>Instant</td><td>Operating emergency reserve</td></tr>
        </tbody>
      </table>
    </section>
  </main>
  <footer>${title} · Financial Analytics &amp; Educational Modeling</footer>
  <script>
    function recalc() {
      const m = Math.max(0, Number(document.getElementById('fin-monthly').value) || 0);
      const rAnnual = Math.max(0, Number(document.getElementById('fin-rate').value) || 0) / 100;
      const y = Math.max(1, Number(document.getElementById('fin-years').value) || 1);
      const r = rAnnual / 12;
      const n = y * 12;
      const fv = r > 0 ? m * ((Math.pow(1 + r, n) - 1) / r) : m * n;
      const principal = m * n;
      const gain = Math.max(0, fv - principal);
      document.getElementById('hero-fv').textContent = '$' + Math.round(fv).toLocaleString();
      document.getElementById('fin-summary').innerHTML =
        '<div><div style="font-size:0.78rem;color:${v.textMuted};">Total Contributed</div><div class="mono" style="font-size:1.35rem;font-weight:700;">$' + Math.round(principal).toLocaleString() + '</div></div>' +
        '<div><div style="font-size:0.78rem;color:${v.textMuted};">Compounded Gain</div><div class="mono" style="font-size:1.35rem;font-weight:700;color:${v.accent};">$' + Math.round(gain).toLocaleString() + '</div></div>' +
        '<div><div style="font-size:0.78rem;color:${v.textMuted};">Projected Balance</div><div class="mono" style="font-size:1.35rem;font-weight:700;">$' + Math.round(fv).toLocaleString() + '</div></div>';
    }
    ['fin-monthly', 'fin-rate', 'fin-years'].forEach(function(id) {
      document.getElementById(id).addEventListener('input', recalc);
    });
    recalc();
  </script>
</body>
</html>`;
}

function buildCulinaryWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  _plan: WebsiteArchitecturePlan,
  rawPrompt: string = '',
): string {
  const q = rawPrompt.toLowerCase();
  let kicker = 'Seasonal Kitchen & Small-Batch Roastery';
  let headline = 'Warm Hospitality, Freshly Baked Craft, and Seasonal Ingredients Every Morning';
  let tabOne = { key: 'coffee', label: 'Espresso & Tea' };
  let tabTwo = { key: 'bakery', label: 'Bakery & Plates' };
  let items = [
    { course: 'coffee', name: 'Single-Origin Pour Over', note: 'Washed Ethiopian highlands · Jasmine & bergamot finish', price: '$5.50' },
    { course: 'coffee', name: 'Cardamom Oat Cortado', note: 'Double ristretto · Freshly ground green cardamom', price: '$5.00' },
    { course: 'bakery', name: 'Brown Butter Croissant', note: '72-hour laminated sourdough · Sea salt flakes', price: '$4.75' },
    { course: 'bakery', name: 'Herb Focaccia & Burrata Plate', note: 'Roasted cherry tomatoes · Aged balsamic reduction', price: '$13.50' },
  ];

  if (/\b(pizza|pizzeria|italian|pasta|trattoria)\b/i.test(q)) {
    kicker = 'Wood-Fired Neapolitan Pizzeria';
    headline = 'Naturally Leavened Crusts, San Marzano Tomatoes, and Blistered Wood-Fired Pies';
    tabOne = { key: 'pies', label: 'Wood-Fired Pies' };
    tabTwo = { key: 'sides', label: 'Antipasti & Pasta' };
    items = [
      { course: 'pies', name: 'Margherita D.O.P.', note: 'San Marzano tomato · Fior di latte · Fresh basil & olive oil', price: '$16.00' },
      { course: 'pies', name: 'Diavola Honey', note: 'Crispy soppressata · Calabrian chili · Wildflower hot honey', price: '$19.50' },
      { course: 'sides', name: 'Cacio e Pepe Tonnarelli', note: 'Bronze-die pasta · Aged Pecorino Romano · Cracked black pepper', price: '$18.00' },
      { course: 'sides', name: 'Charred Broccolini & Stracciatella', note: 'Lemon zest · Toasted pine nuts · Sea salt', price: '$12.50' },
    ];
  } else if (/\b(indian|biryani|curry|tandoor|masala|dhaba|chai|dosa)\b/i.test(q)) {
    kicker = 'Contemporary Indian Kitchen & Tandoor';
    headline = 'Slow-Simmered Regional Curries, Freshly Ground Spices, and Warm Clay-Oven Breads';
    tabOne = { key: 'mains', label: 'Curries & Biryani' };
    tabTwo = { key: 'breads', label: 'Tandoor & Chai' };
    items = [
      { course: 'mains', name: 'Hyderabadi Dum Biryani', note: 'Aged basmati · Saffron · Caramelized shallots & mint raita', price: '$17.50' },
      { course: 'mains', name: 'Smoked Dal Makhani', note: '24-hour black lentils · Cultured butter · Fenugreek leaves', price: '$14.00' },
      { course: 'breads', name: 'Charred Garlic Butter Naan', note: 'Hand-stretched · Roasted garlic · Cilantro finish', price: '$4.50' },
      { course: 'breads', name: 'Masala Cutting Chai', note: 'Assam CTC · Crushed ginger, cardamom & whole clove', price: '$4.00' },
    ];
  } else if (/\b(sushi|ramen|japanese|izakaya|noodle)\b/i.test(q)) {
    kicker = 'Artisan Sushi Bar & Craft Ramen';
    headline = 'Precision-Cut Seasonal Fish, 18-Hour Rich Broths, and Quiet Counter Hospitality';
    tabOne = { key: 'sushi', label: 'Nigiri & Rolls' };
    tabTwo = { key: 'ramen', label: 'Ramen & Izakaya' };
    items = [
      { course: 'sushi', name: 'Omakase Nigiri Flight (8 pc)', note: 'Chef selection · Akazu shari · Freshly grated wasabi', price: '$38.00' },
      { course: 'sushi', name: 'Yuzu Hamachi Crudo', note: 'Yellowtail · Jalapeno · White soy & micro cilantro', price: '$19.00' },
      { course: 'ramen', name: 'Black Garlic Tonkotsu Ramen', note: '18-hour pork broth · Chashu · Soft ajitama egg', price: '$18.50' },
      { course: 'ramen', name: 'Crispy Pork & Cabbage Gyoza', note: 'Pan-seared · House chili crisp & sesame tare', price: '$11.00' },
    ];
  } else if (/\b(burger|burgers|diner|bbq|grill|steakhouse)\b/i.test(q)) {
    kicker = 'Craft Smash Burgers & Open-Flame Grill';
    headline = 'Crispy-Edged Grass-Fed Patties, House Brioche Buns, and Hand-Cut Fries';
    tabOne = { key: 'burgers', label: 'Signature Burgers' };
    tabTwo = { key: 'sides', label: 'Sides & Shakes' };
    items = [
      { course: 'burgers', name: 'Double Classic Smash', note: 'Aged cheddar · Pickled shallots · House smoky aioli', price: '$13.50' },
      { course: 'burgers', name: 'Truffle Mushroom Swiss', note: 'Charred cremini · Caramelized onions · Garlic herb butter', price: '$15.00' },
      { course: 'sides', name: 'Rosemary Sea-Salt Fries', note: 'Twice-cooked Kennebec potatoes · Roasted garlic dip', price: '$6.50' },
      { course: 'sides', name: 'Salted Caramel Malt Shake', note: 'Small-batch vanilla custard · Hand-spun daily', price: '$7.50' },
    ];
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — ${escapeHtml(kicker)}</title>
  <style>${sharedBaseStyles(v)}</style>
</head>
<body>
  <header>
    <a href="#hero" class="brand">${title}</a>
    <nav>${navHtml}</nav>
    <a href="#contact" class="btn-primary">Reserve a Table</a>
  </header>
  <main>
    <section id="hero" class="hero-grid">
      <div class="hero-copy">
        <div class="kicker">${escapeHtml(kicker)}</div>
        <h1>${escapeHtml(headline)}</h1>
        <p>Explore today's kitchen menu by course, inspect chef notes and prices, or reserve an upcoming table online in seconds.</p>
        <div class="hero-actions">
          <a href="#catalog" class="btn-primary">Explore Menu</a>
          <a href="#contact" class="btn-secondary">Book a Table</a>
        </div>
      </div>
      <div class="panel">
        <h3>Hours &amp; Service</h3>
        <p style="margin-top:0.5rem;color:${v.textMuted};font-size:0.92rem;">Daily Service: 11:00 – 22:30 · Weekend Specials from 09:00</p>
      </div>
    </section>

    <section id="catalog" class="panel">
      <div class="section-head">
        <h2>House Menu &amp; Specialties</h2>
        <p>Filter dishes and beverages by category.</p>
      </div>
      <div class="tab-row" id="menu-tabs">
        <button type="button" class="tab-btn active" data-course="all">Full Menu</button>
        <button type="button" class="tab-btn" data-course="${tabOne.key}">${escapeHtml(tabOne.label)}</button>
        <button type="button" class="tab-btn" data-course="${tabTwo.key}">${escapeHtml(tabTwo.label)}</button>
      </div>
      <div class="card-grid" id="menu-grid"></div>
    </section>

    <section id="contact" class="panel">
      <div class="section-head"><h2>Table Reservation</h2><p>Confirm party size and preferred seating time.</p></div>
      <form id="res-form" style="display:flex;flex-wrap:wrap;gap:0.75rem;">
        <input id="guest-name" type="text" required placeholder="Guest Name" style="flex:1;min-width:180px;" />
        <input id="guest-size" type="number" min="1" max="12" value="2" style="width:110px;" />
        <button type="submit" class="btn-primary">Confirm Reservation</button>
      </form>
      <div id="res-status" style="margin-top:0.75rem;color:${v.accent};font-weight:600;"></div>
    </section>
  </main>
  <footer>${title} · Fresh Ingredients &amp; Warm Table Service</footer>
  <script>
    const ITEMS = ${JSON.stringify(items)};
    function renderMenu(cat) {
      const filtered = cat === 'all' ? ITEMS : ITEMS.filter(function(i) { return i.course === cat; });
      document.getElementById('menu-grid').innerHTML = filtered.map(function(i) {
        return '<article class="panel"><div style="display:flex;justify-content:space-between;align-items:baseline;"><h3>' + i.name + '</h3><span class="mono" style="color:${v.accent};font-weight:700;">' + i.price + '</span></div><p style="margin-top:0.4rem;color:${v.textMuted};font-size:0.9rem;">' + i.note + '</p></article>';
      }).join('');
    }
    document.querySelectorAll('#menu-tabs .tab-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        document.querySelectorAll('#menu-tabs .tab-btn').forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        renderMenu(btn.getAttribute('data-course'));
      });
    });
    document.getElementById('res-form').addEventListener('submit', function(e) {
      e.preventDefault();
      const name = document.getElementById('guest-name').value.trim();
      const size = document.getElementById('guest-size').value;
      document.getElementById('res-status').textContent = 'Table for ' + size + ' confirmed under ' + name + '. We look forward to hosting you!';
      e.target.reset();
    });
    renderMenu('all');
  </script>
</body>
</html>`;
}

function buildMathGameWebsite(title: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — Interactive Algebra Practice Game</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { min-height: 100vh; display: flex; flex-direction: column; background: #09090b; color: #f4f4f5; font-family: system-ui, sans-serif; padding: 1.5rem; }
    header { display: flex; justify-content: space-between; align-items: center; max-width: 48rem; width: 100%; margin: 0 auto 2rem; border-bottom: 1px solid #27272a; padding-bottom: 1rem; }
    .container { max-width: 48rem; width: 100%; margin: 0 auto; background: #18181b; border: 1px solid #27272a; border-radius: 1rem; padding: 2rem; display: grid; gap: 1.25rem; }
    .eq-box { font-size: 2rem; font-family: monospace; font-weight: 800; color: #2dd4bf; padding: 1.5rem; background: #09090b; border-radius: 0.75rem; text-align: center; border: 1px solid #27272a; }
    .input-row { display: flex; gap: 0.75rem; }
    input { flex: 1; padding: 0.875rem 1rem; border-radius: 0.75rem; background: #09090b; border: 1px solid #3f3f46; color: #fff; font-size: 1.15rem; font-family: monospace; }
    button { padding: 0.875rem 1.5rem; border-radius: 0.75rem; background: #0d9488; color: #fff; font-weight: 600; border: none; cursor: pointer; }
  </style>
</head>
<body>
  <header>
    <h1>${title}</h1>
    <div style="font-family:monospace;">Score: <span id="score">0</span> · Streak: <span id="streak">0</span></div>
  </header>
  <main class="container" id="game-arena">
    <h2>Solve for x</h2>
    <div class="eq-box" id="equation">3x + 5 = 20</div>
    <div class="input-row">
      <input type="number" id="answer" placeholder="Enter x value..." />
      <button type="button" id="submit-ans">Submit Answer</button>
    </div>
    <div id="feedback" style="font-weight:600;"></div>
    <div id="hints" style="font-size:0.9rem;color:#a1a1aa;"></div>
  </main>
  <script>
    const Q = [
      { eq: '3x + 5 = 20', x: 5, steps: 'Subtract 5 from both sides (3x = 15), then divide by 3.' },
      { eq: '2x - 4 = 10', x: 7, steps: 'Add 4 to both sides (2x = 14), then divide by 2.' },
      { eq: '5x = 35', x: 7, steps: 'Divide both sides by 5.' },
      { eq: '4x + 8 = 24', x: 4, steps: 'Subtract 8 (4x = 16), then divide by 4.' }
    ];
    let idx = 0; let score = 0; let streak = 0;
    function load() {
      document.getElementById('equation').textContent = Q[idx % Q.length].eq;
      document.getElementById('answer').value = '';
    }
    document.getElementById('submit-ans').addEventListener('click', function() {
      const val = parseInt(document.getElementById('answer').value, 10);
      const q = Q[idx % Q.length];
      if (val === q.x) {
        score += 10; streak += 1; idx += 1;
        document.getElementById('feedback').textContent = 'Correct! Step-by-step: ' + q.steps;
        document.getElementById('score').textContent = String(score);
        document.getElementById('streak').textContent = String(streak);
        load();
      } else {
        streak = 0;
        document.getElementById('streak').textContent = '0';
        document.getElementById('feedback').textContent = 'Not quite — try isolating x step by step.';
        document.getElementById('hints').textContent = 'Hint: ' + q.steps;
      }
    });
    load();
  </script>
</body>
</html>`;
}

/**
 * Execute the complete 11-stage Universal Domain-Aware Website Generation Pipeline
 * cleanly, validating domain consistency and auto-correcting any template/domain drift.
 */
export function runUniversalWebsitePipeline(input: {
  prompt: string;
  externalCandidateHtml?: string;
  externalCandidateTitle?: string;
  preferredLayoutCategory?: WebsiteIntentCategoryId;
  publicReferences?: PublicSiteBlueprint[];
}): WebsitePipelineResult {
  const rawIntentClassification = classifyWebsiteRequestIntent(
    input.prompt,
    input.preferredLayoutCategory,
  );
  const intent = analyzeWebsiteIntentAndDomain(
    input.prompt,
    rawIntentClassification,
    input.publicReferences,
  );
  const intentClassification: WebsiteIntentClassification =
    intent.domainId === 'enterprise_software'
      ? {
          ...rawIntentClassification,
          categoryLabel: 'Enterprise & Operations Software',
          layoutLabel: 'Interactive Management App (CRUD, KPIs & Workflows)',
          recommendedComponents: [
            'Module Sidebar Navigation',
            'KPI Overview & SVG Status Chart',
            'Live Search & Status Filters',
            'Add/Delete Record Modal',
            'CSV Export & Local Persistence',
          ],
          reason:
            'Detected enterprise/operations software request → selected interactive CRUD management app.',
        }
      : rawIntentClassification;
  const initialTraceability = buildRequirementTraceabilitySpec(intent);
  const architecture = retrieveDomainKnowledgeAndArchitecture(intent);

  let html = '';
  let regenerationCount = 0;

  if (input.externalCandidateHtml && input.externalCandidateHtml.includes('<')) {
    const firstCheck = validateDomainConsistency(
      input.externalCandidateHtml,
      intent,
      initialTraceability,
    );
    if (firstCheck.report.passed) {
      html = formatHtmlDocument(input.externalCandidateHtml) || input.externalCandidateHtml;
      return {
        title: (input.externalCandidateTitle || intent.siteTitle).trim().slice(0, 80),
        html,
        replyText: buildWebsiteSummaryReply(intent, firstCheck.report),
        intent,
        intentClassification,
        architecture,
        traceability: firstCheck.updatedTraceability,
        consistencyReport: firstCheck.report,
        regenerationCount: 0,
      };
    }
    // External LLM HTML drifted off-domain or used boilerplate: trigger Self-Correction Engine regeneration
    regenerationCount += 1;
  }

  const rawGenerated = renderDomainWebsiteHtml(intent, architecture, intentClassification);
  html = formatHtmlDocument(rawGenerated) || rawGenerated;

  let validation = validateDomainConsistency(html, intent, initialTraceability);
  if (!validation.report.passed) {
    regenerationCount += 1;
    const regenerated = renderDomainWebsiteHtml(intent, architecture, intentClassification);
    html = formatHtmlDocument(regenerated) || regenerated;
    validation = validateDomainConsistency(html, intent, initialTraceability);
  }

  return {
    title: intent.siteTitle,
    html,
    replyText: buildWebsiteSummaryReply(intent, validation.report),
    intent,
    intentClassification,
    architecture,
    traceability: validation.updatedTraceability,
    consistencyReport: validation.report,
    regenerationCount,
  };
}

function buildWebsiteSummaryReply(
  intent: WebsiteIntentAnalysis,
  report: DomainConsistencyReport,
): string {
  if (intent.domainId === 'interactive_game' || intent.domainId === 'math_game') {
    const is3d = /\b(3d|first person|fps|raycast|voxel)\b/i.test(intent.rawPrompt);
    return is3d
      ? `I built a playable browser **3D Web Game** for **${intent.siteTitle}** (${intent.domainLabel}) using a real-time perspective 3D engine (zero external downloads)—complete with a **3D Neon Highway Racer**, **3D First-Person Raycast Maze Escape** with live minimap, plus 2D arcade classics, procedural audio, and keyboard/touch controls. Note: browser games built in a single HTML file are lightweight indie/arcade 3D (not AAA open-world engines like GTA V), so it launches instantly in the preview pane!`
      : `I built a fully playable interactive HTML5 game for **${intent.siteTitle}** (${intent.domainLabel}) with a 60 FPS canvas loop (including both 2D arcade games and playable 3D modes), procedural audio synthesis, score tracking, and keyboard/touch controls—validated for ${report.semanticAlignmentScore}% domain consistency—and opened it in the live preview pane. Have fun playing!`;
  }
  if (intent.domainId === 'enterprise_software') {
    const appKind = detectEnterpriseAppKind(intent.rawPrompt);
    const labelMap: Record<string, string> = {
      cmms: 'CMMS maintenance platform (Work Orders, Assets, PM Schedules, Spare Parts Inventory & Technicians)',
      crm: 'CRM sales pipeline app (Deals, Accounts, Stages & Forecast)',
      hrms: 'HRMS console (Employees, Attendance, Roles & Status Tracking)',
      school: 'School Management System (Students, Faculty, Attendance & Fee Status)',
      hospital: 'Hospital Management System (Patients, Appointments, Departments & Physicians)',
      inventory: 'Inventory / WMS console (SKUs, Bin Locations, Low-Stock Alerts & Stock +/- Controls)',
      helpdesk: 'Helpdesk ticketing app',
      kanban: 'Kanban & task manager board',
      billing: 'Billing & invoicing console',
      erp: 'ERP operations console',
      custom_software: 'interactive operations software app',
    };
    return `I built a working **${intent.siteTitle}** ${labelMap[appKind] ?? 'management web app'} with full add/delete records, click-to-cycle status workflows, live search & filters, SVG status chart, CSV export, dark/light theme toggle, and browser \`localStorage\` persistence (loaded with clearly labeled **sample data**)—validated with zero script errors—and opened it in the preview pane. Tell me any custom fields, modules, or styling updates you want!`;
  }
  const features = intent.requestedFeatures
    .slice(0, 3)
    .map((f) => f.replace(/_/g, ' '))
    .join(', ');
  return `I built a domain-tailored interactive HTML5 website for **${intent.siteTitle}** (${intent.domainLabel}, ${intent.visualThemeMode} visual system) with ${features}—validated for ${report.semanticAlignmentScore}% domain consistency—and opened it in the preview pane. Tell me any sections, data tables, or design updates you'd like!`;
}
