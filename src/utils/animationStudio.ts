import {
  MUSIC_TRACKS,
  inferMusicTrackFromPrompt,
  type MusicTrackId,
} from './videoMusic.ts';

export type AnimationStyleId =
  | 'cosmic'
  | 'cyber'
  | 'blueprint'
  | 'editorial'
  | 'horizon'
  | 'oceanic'
  | 'royal'
  | 'monochrome'
  | 'cinema_gold'
  | 'cyberpunk_neon'
  | 'documentary_slate'
  | 'quantum_matrix';

export type AnimationAspectRatio = '16:9' | '9:16' | '1:1' | '21:9' | '4:5';
export type AnimationResolution = '720p' | '1080p';

export type AnimationVisualMotif =
  | 'orbit'
  | 'wave'
  | 'grid'
  | 'particles'
  | 'bars'
  | 'burst'
  | 'helix';

export type AnimationSceneLayout =
  | 'hero_split'
  | 'stat_spotlight'
  | 'fact_cards'
  | 'timeline_steps'
  | 'quote_focus';

export type AnimationTransitionType = 'fade' | 'slide' | 'zoom';

export interface AnimationTheme {
  id: AnimationStyleId;
  name: string;
  description: string;
  bgStart: string;
  bgEnd: string;
  primary: string;
  secondary: string;
  accent: string;
  text: string;
  muted: string;
  gridColor: string;
  defaultMotif: AnimationVisualMotif;
}

export interface AnimationScene {
  id: string;
  title: string;
  subtitle: string;
  kicker: string;
  durationSec: number;
  motif: AnimationVisualMotif;
  transition: AnimationTransitionType;
  layout?: AnimationSceneLayout;
  statValue?: string;
  statLabel?: string;
  bulletFacts?: string[];
  narration?: string;
  accentOverride?: string;
}

export interface TopicDossier {
  topic: string;
  category: string;
  overview: string;
  historicalContext: string;
  corePrinciples: Array<{ title: string; explanation: string; takeaway: string }>;
  verifiedMetrics: Array<{ label: string; value: string; benchmark: string }>;
  actionableInsights: string[];
  recommendedReferences: Array<{ name: string; source: string; relevance: string }>;
}

export interface AnimationProject {
  id: string;
  prompt: string;
  title: string;
  category?: string;
  summary?: string;
  keyTakeaways?: string[];
  topicDossier?: TopicDossier;
  customAnimationDirection?: string;
  showSubtitles?: boolean;
  styleId: AnimationStyleId;
  aspectRatio: AnimationAspectRatio;
  resolution?: AnimationResolution;
  musicTrackId?: MusicTrackId;
  musicVolume?: number;
  fps: number;
  audioEnabled: boolean;
  scenes: AnimationScene[];
  createdAt: string;
}

export interface ResolvedFramePosition {
  sceneIndex: number;
  scene: AnimationScene;
  localTimeSec: number;
  localProgress: number; // 0..1
  globalProgress: number; // 0..1
  totalDurationSec: number;
}

export const ANIMATION_THEMES: Record<AnimationStyleId, AnimationTheme> = {
  cosmic: {
    id: 'cosmic',
    name: 'Cosmic Cinema',
    description: 'Deep obsidian sky with orbital cyan & amber light trails',
    bgStart: '#050814',
    bgEnd: '#0f172a',
    primary: '#38bdf8',
    secondary: '#a78bfa',
    accent: '#fbbf24',
    text: '#f8fafc',
    muted: '#94a3b8',
    gridColor: 'rgba(148, 163, 184, 0.08)',
    defaultMotif: 'orbit',
  },
  blueprint: {
    id: 'blueprint',
    name: 'Blueprint Tech',
    description: 'Crisp engineering slate with teal grid & rotating gears',
    bgStart: '#07161b',
    bgEnd: '#0d262e',
    primary: '#2dd4bf',
    secondary: '#06b6d4',
    accent: '#f59e0b',
    text: '#ecfeff',
    muted: '#8ec5cc',
    gridColor: 'rgba(45, 212, 191, 0.12)',
    defaultMotif: 'grid',
  },
  cyber: {
    id: 'cyber',
    name: 'Emerald Pulse',
    description: 'High-contrast graphite with kinetic signal waves & neon lime',
    bgStart: '#09090b',
    bgEnd: '#11181c',
    primary: '#10b981',
    secondary: '#14b8a6',
    accent: '#84cc16',
    text: '#f4f4f5',
    muted: '#a1a1aa',
    gridColor: 'rgba(16, 185, 129, 0.1)',
    defaultMotif: 'wave',
  },
  editorial: {
    id: 'editorial',
    name: 'Editorial Light',
    description: 'Warm archival paper with crisp charcoal & terracotta motion',
    bgStart: '#f8f5ef',
    bgEnd: '#ede8de',
    primary: '#0f766e',
    secondary: '#c2410c',
    accent: '#18181b',
    text: '#18181b',
    muted: '#57534e',
    gridColor: 'rgba(24, 24, 27, 0.06)',
    defaultMotif: 'bars',
  },
  horizon: {
    id: 'horizon',
    name: 'Solar Horizon',
    description: 'Dusk crimson gradient with glowing golden bursts',
    bgStart: '#1f1018',
    bgEnd: '#3b1d2a',
    primary: '#fb7185',
    secondary: '#f59e0b',
    accent: '#fde68a',
    text: '#fff1f2',
    muted: '#fecdd3',
    gridColor: 'rgba(251, 113, 133, 0.09)',
    defaultMotif: 'burst',
  },
  oceanic: {
    id: 'oceanic',
    name: 'Oceanic Science',
    description: 'Abyssal marine navy with bioluminescent aqua & coral',
    bgStart: '#041222',
    bgEnd: '#092a3d',
    primary: '#22d3ee',
    secondary: '#3b82f6',
    accent: '#fb923c',
    text: '#f0f9ff',
    muted: '#93c5fd',
    gridColor: 'rgba(34, 211, 238, 0.09)',
    defaultMotif: 'helix',
  },
  royal: {
    id: 'royal',
    name: 'Royal Keynote',
    description: 'Luxury midnight plum with brushed gold & ivory typography',
    bgStart: '#130c24',
    bgEnd: '#25173d',
    primary: '#facc15',
    secondary: '#c084fc',
    accent: '#fde047',
    text: '#fefce8',
    muted: '#d8b4fe',
    gridColor: 'rgba(250, 204, 21, 0.07)',
    defaultMotif: 'particles',
  },
  monochrome: {
    id: 'monochrome',
    name: 'Minimal Studio',
    description: 'Sharp architectural alabaster with obsidian ink & cobalt',
    bgStart: '#ffffff',
    bgEnd: '#f1f5f9',
    primary: '#0f172a',
    secondary: '#2563eb',
    accent: '#dc2626',
    text: '#0f172a',
    muted: '#475569',
    gridColor: 'rgba(15, 23, 42, 0.06)',
    defaultMotif: 'bars',
  },
  cinema_gold: {
    id: 'cinema_gold',
    name: '35mm Gold Film',
    description: 'Warm archival 35mm film palette with amber halo & brushed golden flares',
    bgStart: '#0c0a07',
    bgEnd: '#1e140a',
    primary: '#f59e0b',
    secondary: '#fbbf24',
    accent: '#fde68a',
    text: '#fffbeb',
    muted: '#d97706',
    gridColor: 'rgba(245, 158, 11, 0.08)',
    defaultMotif: 'burst',
  },
  cyberpunk_neon: {
    id: 'cyberpunk_neon',
    name: 'Cyberpunk Noir',
    description: 'High-contrast nocturnal skyline with neon cyan, hot magenta & laser rails',
    bgStart: '#060710',
    bgEnd: '#130d24',
    primary: '#06b6d4',
    secondary: '#f43f5e',
    accent: '#38bdf8',
    text: '#fdf2f8',
    muted: '#a78bfa',
    gridColor: 'rgba(6, 182, 212, 0.12)',
    defaultMotif: 'wave',
  },
  documentary_slate: {
    id: 'documentary_slate',
    name: 'BBC Earth Documentary',
    description: 'Deep forest slate with emerald moss, crisp ivory & warm cinematic sunlight',
    bgStart: '#06130e',
    bgEnd: '#0f241a',
    primary: '#10b981',
    secondary: '#facc15',
    accent: '#34d399',
    text: '#ecfdf5',
    muted: '#6ee7b7',
    gridColor: 'rgba(16, 185, 129, 0.09)',
    defaultMotif: 'helix',
  },
  quantum_matrix: {
    id: 'quantum_matrix',
    name: 'Quantum Sci-Fi',
    description: 'Ultraviolet quantum field with neon lime kinetic energy paths & atomic grids',
    bgStart: '#080514',
    bgEnd: '#160c2b',
    primary: '#8b5cf6',
    secondary: '#a3e635',
    accent: '#c084fc',
    text: '#faf5ff',
    muted: '#c4b5fd',
    gridColor: 'rgba(139, 92, 246, 0.1)',
    defaultMotif: 'particles',
  },
};

export const ASPECT_RATIO_DIMENSIONS: Record<
  AnimationAspectRatio,
  { width: number; height: number; hdWidth: number; hdHeight: number; label: string; useCase: string }
> = {
  '16:9': { width: 1280, height: 720, hdWidth: 1920, hdHeight: 1080, label: '16:9 Landscape', useCase: 'YouTube, Docs & Demos' },
  '9:16': { width: 720, height: 1280, hdWidth: 1080, hdHeight: 1920, label: '9:16 Vertical', useCase: 'Shorts, Reels & Stories' },
  '1:1': { width: 960, height: 960, hdWidth: 1080, hdHeight: 1080, label: '1:1 Square', useCase: 'LinkedIn & Feeds' },
  '21:9': { width: 1680, height: 720, hdWidth: 2560, hdHeight: 1080, label: '21:9 Ultrawide', useCase: 'IMAX, Cinema & Widescreen Trailers' },
  '4:5': { width: 768, height: 960, hdWidth: 1080, hdHeight: 1350, label: '4:5 Social Portrait', useCase: 'Instagram & Mobile Feed Posts' },
};

export function getExportDimensions(
  ratio: AnimationAspectRatio,
  resolution: AnimationResolution = '720p',
): { width: number; height: number } {
  const spec = ASPECT_RATIO_DIMENSIONS[ratio] || ASPECT_RATIO_DIMENSIONS['16:9'];
  return resolution === '1080p'
    ? { width: spec.hdWidth, height: spec.hdHeight }
    : { width: spec.width, height: spec.height };
}

const LAYOUT_CYCLE: AnimationSceneLayout[] = [
  'hero_split',
  'stat_spotlight',
  'fact_cards',
  'timeline_steps',
  'quote_focus',
];

const MOTIF_CYCLE: AnimationVisualMotif[] = [
  'orbit',
  'wave',
  'grid',
  'bars',
  'particles',
  'burst',
  'helix',
];

export function inferStyleFromPrompt(prompt: string): AnimationStyleId {
  const q = prompt.toLowerCase();
  if (/\b(cyberpunk|noir|synthwave|neon|matrix|laser|dystopia|hacker)\b/i.test(q)) {
    return 'cyberpunk_neon';
  }
  if (/\b(cinema|film|35mm|movie|trailer|hollywood|gold|golden|amber|vintage)\b/i.test(q)) {
    return 'cinema_gold';
  }
  if (/\b(documentary|bbc|earth|wildlife|forest|climate|geology|ecosystem|nature|biodiversity)\b/i.test(q)) {
    return 'documentary_slate';
  }
  if (/\b(quantum|subatomic|particle|superposition|entanglement|matrix|atom|qubit)\b/i.test(q)) {
    return 'quantum_matrix';
  }
  if (/\b(space|galaxy|star|black hole|planet|cosmos|universe|astronomy|nebula|rocket|mars)\b|(अंतरिक्ष|ग्रह|तारे)/i.test(q)) {
    return 'cosmic';
  }
  if (/\b(cmms|maintenance|factory|software|system|architecture|api|database|engineering|blueprint|saas|cloud|app|devops)\b|(सिस्टम|सॉफ्टवेयर)/i.test(q)) {
    return 'blueprint';
  }
  if (/\b(dna|biology|health|medicine|hospital|climate|ocean|water|science|physics|chemistry|nature)\b|(विज्ञान|स्वास्थ्य|जीव)/i.test(q)) {
    return 'oceanic';
  }
  if (/\b(ai|neural|cyber|code|algorithm|data|crypto|speed|pulse|robot)\b|(एआई|कोड)/i.test(q)) {
    return 'cyber';
  }
  if (/\b(luxury|finance|stock|investment|wealth|keynote|economy|startup|pitch|empire|history)\b|(इतिहास|वित्त)/i.test(q)) {
    return 'royal';
  }
  if (/\b(sunset|sunrise|story|launch|brand|music|energy|warm|passion|fitness|sport|fire|food|cooking)\b|(कहानी|खेल)/i.test(q)) {
    return 'horizon';
  }
  if (/\b(minimal|report|whitepaper|resume|portfolio|clean|design|architecture)\b/i.test(q)) {
    return 'monochrome';
  }
  return 'editorial';
}

const WEBSITE_EXCLUSION_PATTERN =
  /\b(website|web\s*site|webpage|web\s*page|landing\s*page|homepage|home\s*page|portfolio|web\s*app|mobile\s*app|app|application|software|tool|clone|gallery|page|storefront|online\s*store|store|shop|e-?commerce|ecommerce|dashboard|portal|html|css|saas|marketplace|blog|newsletter|platform|site|game|downloader|editor|showcase)\b|(?:वेबसाइट|वेब\s*पेज|वेबपेज|पोर्टफोलियो|वेब\s*ऐप|ऐप|सॉफ्टवेयर)/i;

export function detectAnimatedVideoIntent(query: string): boolean {
  const q = query.toLowerCase().trim();
  if (!q) return false;
  // Never hijack website, webpage, landing page, portfolio, app, dashboard, or game prompts into video generation
  if (WEBSITE_EXCLUSION_PATTERN.test(query)) return false;

  const hasVideoWord =
    /\b(animated\s*video|animation\s*video|motion\s*graphic|motion\s*video|explainer\s*video|video\s*animation|animate\s*this|animated\s*clip|animated\s*explainer|short\s*animation|video\s*storyboard|create\s*(?:a\s+|an\s+)?video|make\s*(?:a\s+|an\s+)?video|generate\s*(?:a\s+|an\s+)?video|build\s*(?:a\s+|an\s+)?video|webm\s*video|mp4\s*video|gif\s*animation|cartoon\s*video)\b/i.test(
      q,
    ) ||
    /(एनिमेटेड\s*वीडियो|एनीमेशन\s*वीडियो|वीडियो\s*बनाओ|वीडियो\s*बनाइए|एनिमेशन\s*बनाओ)/.test(
      query,
    );
  if (hasVideoWord) return true;
  const hasVerb =
    /\b(make|create|generate|build|render|produce|show|banao|banaye)\b|(बनाओ|बनाइए)/i.test(
      q,
    );
  const hasAnimTarget =
    /\b(video|animation|reel|shorts|short\s+film|short\s+video|clip|trailer|promo\s+video|storyboard|gif)\b|(वीडियो|एनीमेशन|एनिमेशन)/i.test(
      q,
    );
  return hasVerb && hasAnimTarget;
}

export function getTotalDurationSec(scenes: AnimationScene[]): number {
  const sum = scenes.reduce((acc, s) => acc + Math.max(1, Number(s.durationSec) || 1), 0);
  return Math.max(1, Number(sum.toFixed(2)));
}

export function resolveFramePosition(
  scenes: AnimationScene[],
  timeSec: number,
): ResolvedFramePosition {
  const safeScenes = scenes.length > 0 ? scenes : buildDeterministicStoryboard('Vesper Motion Story').scenes;
  const totalDurationSec = getTotalDurationSec(safeScenes);
  const clampedTime = Math.max(0, Math.min(totalDurationSec, timeSec));

  let cursor = 0;
  for (let i = 0; i < safeScenes.length; i++) {
    const dur = Math.max(1, Number(safeScenes[i].durationSec) || 1);
    const isLast = i === safeScenes.length - 1;
    if (clampedTime < cursor + dur || isLast) {
      const localTimeSec = Math.max(0, Math.min(dur, clampedTime - cursor));
      return {
        sceneIndex: i,
        scene: safeScenes[i],
        localTimeSec,
        localProgress: dur > 0 ? localTimeSec / dur : 0,
        globalProgress: totalDurationSec > 0 ? clampedTime / totalDurationSec : 0,
        totalDurationSec,
      };
    }
    cursor += dur;
  }

  const lastIndex = safeScenes.length - 1;
  return {
    sceneIndex: lastIndex,
    scene: safeScenes[lastIndex],
    localTimeSec: safeScenes[lastIndex].durationSec,
    localProgress: 1,
    globalProgress: 1,
    totalDurationSec,
  };
}

export function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

export function easeInOutQuad(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

export function extractKeywordsForStoryboard(prompt: string): string[] {
  const stop = new Set([
    'a', 'an', 'the', 'and', 'or', 'for', 'with', 'about', 'into', 'from', 'that', 'this',
    'make', 'create', 'generate', 'build', 'video', 'animation', 'animated', 'short',
    'explain', 'show', 'how', 'why', 'what', 'to', 'of', 'in', 'on', 'by', 'is', 'are', 'me', 'my',
  ]);
  const words = prompt
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !stop.has(w.toLowerCase()));
  return Array.from(new Set(words)).slice(0, 6);
}

function titleCase(text: string): string {
  const acronyms = new Set(['2D', '3D', '4K', 'AI', 'API', 'AR', 'CMMS', 'ERP', 'CRM', 'HRMS', 'HMS', 'POS', 'RAG', 'SQL', 'LLM', 'DNA', 'MRI', 'OEE', 'ROI', 'UI', 'UX', 'VR', 'CSV', 'SKU', 'KPI', 'GIF', 'MP4', 'HD']);
  const smallWords = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'via', 'with']);
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((w, idx) => {
      const upper = w.toUpperCase();
      if (acronyms.has(upper)) return upper;
      const lower = w.toLowerCase();
      if (idx > 0 && smallWords.has(lower)) return lower;
      return lower[0].toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

interface TopicBlueprint {
  pattern: RegExp;
  category: string;
  summary: string;
  keyTakeaways: string[];
  scenes: Array<Omit<AnimationScene, 'id'>>;
}

const TOPIC_BLUEPRINTS: TopicBlueprint[] = [
  {
    pattern: /\b(cmms|maintenance|factory|downtime|asset|work order|mttr|mtbf|preventive)\b/i,
    category: 'Industrial Engineering',
    summary: 'How modern Computerized Maintenance Management Systems replace reactive firefighting with scheduled PMs, QR asset tracking, and reliable uptime.',
    keyTakeaways: [
      'Unplanned downtime costs manufacturers 10x more than preventive maintenance.',
      'Meter-based PMs trigger service automatically by hours, cycles, or odometer.',
      'Connecting spare parts to work orders cuts mean time to repair (MTTR) by 28–40%.',
    ],
    scenes: [
      {
        kicker: 'Chapter 01 · Industrial Ops',
        title: 'From Reactive Fixes to Smart CMMS',
        subtitle: 'Centralizing assets, work orders, and technicians in one live command center.',
        durationSec: 3.8,
        motif: 'grid',
        layout: 'hero_split',
        transition: 'fade',
      },
      {
        kicker: 'Chapter 02 · Measurable ROI',
        title: 'Preventive Maintenance Saves Millions',
        subtitle: 'Proactive scheduling eliminates surprise line stoppages before parts fail.',
        durationSec: 4.0,
        motif: 'bars',
        layout: 'stat_spotlight',
        statValue: '-35%',
        statLabel: 'Average reduction in unplanned downtime with CMMS',
        transition: 'slide',
      },
      {
        kicker: 'Chapter 03 · Field Workflow',
        title: 'Four Core Reliability Pillars',
        subtitle: 'Every maintenance site runs seamlessly on connected operational modules.',
        durationSec: 4.4,
        motif: 'particles',
        layout: 'fact_cards',
        bulletFacts: [
          'QR Asset Tags & live meter reading triggers',
          'Drag-and-drop Kanban work order boards',
          '14-day PM calendar with auto-generated checklists',
          'MRO spare parts deduction on ticket close',
        ],
        transition: 'zoom',
      },
      {
        kicker: 'Chapter 04 · Key Insight',
        title: 'Scale Across 100+ Plant Sites',
        subtitle: 'Monitor MTTR, MTBF, and compliance location-by-location in real time.',
        durationSec: 3.8,
        motif: 'burst',
        layout: 'quote_focus',
        statValue: '99.2%',
        statLabel: 'Target critical equipment availability',
        transition: 'fade',
      },
    ],
  },
  {
    pattern: /\b(black hole|space|galaxy|star|planet|universe|cosmos|astronomy|nebula|solar system|mars|rocket)\b/i,
    category: 'Space & Astrophysics',
    summary: 'Exploring the extreme physics of spacetime curvature, gravity, and stellar evolution across the observable universe.',
    keyTakeaways: [
      'A stellar black hole compresses several solar masses into a city-sized event horizon.',
      'Time runs measurably slower near intense gravity wells (gravitational time dilation).',
      'Supermassive black holes anchor the centers of most large galaxies including the Milky Way.',
    ],
    scenes: [
      {
        kicker: 'Chapter 01 · Deep Space',
        title: 'Where Gravity Bends Space & Time',
        subtitle: 'Inside the extraordinary physics of black holes and cosmic horizons.',
        durationSec: 3.8,
        motif: 'orbit',
        layout: 'hero_split',
        transition: 'fade',
      },
      {
        kicker: 'Chapter 02 · Extreme Scale',
        title: 'Light Cannot Escape the Horizon',
        subtitle: 'Once matter crosses the Schwarzschild radius, escape velocity exceeds light speed.',
        durationSec: 4.2,
        motif: 'burst',
        layout: 'stat_spotlight',
        statValue: '299,792',
        statLabel: 'km/s — speed of light trapped beyond the horizon',
        transition: 'zoom',
      },
      {
        kicker: 'Chapter 03 · Cosmic Anatomy',
        title: 'How a Black Hole Forms',
        subtitle: 'From collapsing giant star to luminous accretion disk in four phases.',
        durationSec: 4.4,
        motif: 'wave',
        layout: 'timeline_steps',
        bulletFacts: [
          'Massive star exhausts nuclear fuel core',
          'Core collapses under gravity in milliseconds',
          'Supernova shockwave blasts outer layers outward',
          'Event horizon locks around central singularity',
        ],
        transition: 'slide',
      },
      {
        kicker: 'Chapter 04 · Perspective',
        title: 'The Milky Way Has Sagittarius A*',
        subtitle: '4.3 million solar masses quietly shaping the orbital dance of nearby stars.',
        durationSec: 3.8,
        motif: 'particles',
        layout: 'quote_focus',
        statValue: '4.3M×',
        statLabel: 'Mass of our Sun inside Sagittarius A*',
        transition: 'fade',
      },
    ],
  },
  {
    pattern: /\b(ai|artificial intelligence|neural|llm|machine learning|rag|agent|multi-agent|deep learning|transformer)\b/i,
    category: 'Artificial Intelligence',
    summary: 'How modern AI models combine attention mechanisms, retrieval-augmented memory, and specialized agents to reason accurately.',
    keyTakeaways: [
      'Transformers process tokens in parallel using self-attention to grasp global context.',
      'RAG grounds model answers with verified documents and live facts before replying.',
      'Multi-agent orchestration splits complex tasks across planner, coder, and verifier roles.',
    ],
    scenes: [
      {
        kicker: 'Chapter 01 · AI Systems',
        title: 'Inside Intelligent AI Workflows',
        subtitle: 'Combining neural reasoning, live retrieval, and tool execution.',
        durationSec: 3.8,
        motif: 'particles',
        layout: 'hero_split',
        transition: 'fade',
      },
      {
        kicker: 'Chapter 02 · Architecture',
        title: 'How Self-Attention Connects Ideas',
        subtitle: 'Every word dynamically weighs every other word across the entire prompt.',
        durationSec: 4.2,
        motif: 'wave',
        layout: 'fact_cards',
        bulletFacts: [
          'Tokenization converts text into numeric vectors',
          'Attention heads map context & relationships',
          'RAG retrieves grounded verified knowledge',
          'Tool calling runs code, search & API actions',
        ],
        transition: 'slide',
      },
      {
        kicker: 'Chapter 03 · Accuracy Boost',
        title: 'Grounded Memory Cuts Hallucinations',
        subtitle: 'Verifying facts against indexed documents keeps responses trustworthy.',
        durationSec: 4.0,
        motif: 'bars',
        layout: 'stat_spotlight',
        statValue: '10×',
        statLabel: 'Better factual precision with verified RAG context',
        transition: 'zoom',
      },
      {
        kicker: 'Chapter 04 · The Future',
        title: 'Autonomous Teams of Specialists',
        subtitle: 'One prompt orchestrates research, engineering, design, and testing together.',
        durationSec: 3.8,
        motif: 'orbit',
        layout: 'quote_focus',
        statValue: '24/7',
        statLabel: 'Continuous learning & multi-step execution',
        transition: 'fade',
      },
    ],
  },
  {
    pattern: /\b(dna|health|heart|brain|biology|cell|immune|medicine|vaccine|fitness|nutrition|sleep)\b/i,
    category: 'Health & Life Science',
    summary: 'Visualizing the biological systems, cellular machinery, and daily habits that power human health and longevity.',
    keyTakeaways: [
      'Human DNA stores ~3 billion base pairs inside nearly every microscopic cell nucleus.',
      'Consistent 7–8 hours of quality sleep repairs tissue and consolidates memory.',
      'Aerobic movement boosts mitochondrial density and cardiovascular resilience.',
    ],
    scenes: [
      {
        kicker: 'Chapter 01 · Life Science',
        title: 'The Blueprint of Living Systems',
        subtitle: 'Understanding how microscopic cells coordinate energy, repair, and growth.',
        durationSec: 3.8,
        motif: 'helix',
        layout: 'hero_split',
        transition: 'fade',
      },
      {
        kicker: 'Chapter 02 · Molecular Scale',
        title: 'Three Billion Letters of Code',
        subtitle: 'DNA encodes proteins that build organs, enzymes, and immune defenses.',
        durationSec: 4.0,
        motif: 'orbit',
        layout: 'stat_spotlight',
        statValue: '3.2B',
        statLabel: 'Base pairs inside a single human genome',
        transition: 'slide',
      },
      {
        kicker: 'Chapter 03 · Core Habits',
        title: 'Four Pillars of Peak Recovery',
        subtitle: 'Evidence-backed signals that strengthen cellular vitality daily.',
        durationSec: 4.4,
        motif: 'wave',
        layout: 'fact_cards',
        bulletFacts: [
          '7–8 hrs deep sleep restores neural pathways',
          'Zone-2 cardio strengthens heart & mitochondria',
          'Protein & micronutrients fuel tissue repair',
          'Sunlight & breathwork regulate circadian rhythm',
        ],
        transition: 'zoom',
      },
      {
        kicker: 'Chapter 04 · Takeaway',
        title: 'Small Daily Signals Compound',
        subtitle: 'Consistent habits reshape metabolism, focus, and long-term health span.',
        durationSec: 3.6,
        motif: 'burst',
        layout: 'quote_focus',
        statValue: '37T',
        statLabel: 'Cells working in harmony inside your body',
        transition: 'fade',
      },
    ],
  },
  {
    pattern: /\b(finance|money|invest|compound|stock|wealth|economy|crypto|startup|business|marketing|sales)\b/i,
    category: 'Finance & Strategy',
    summary: 'How disciplined capital allocation, compounding returns, and unit economics build durable wealth and resilient businesses.',
    keyTakeaways: [
      'Compounding turns steady modest returns into exponential long-term growth.',
      'High gross margin + recurring retention drive predictable business valuation.',
      'Diversification lowers drawdown risk without sacrificing expected returns.',
    ],
    scenes: [
      {
        kicker: 'Chapter 01 · Capital Strategy',
        title: 'How Compound Growth Builds Wealth',
        subtitle: 'Time, consistency, and reinvested gains outpace short-term speculation.',
        durationSec: 3.8,
        motif: 'bars',
        layout: 'hero_split',
        transition: 'fade',
      },
      {
        kicker: 'Chapter 02 · Rule of 72',
        title: 'Doubling Money Through Time',
        subtitle: 'At an 8% annual return, invested capital doubles roughly every 9 years.',
        durationSec: 4.0,
        motif: 'burst',
        layout: 'stat_spotlight',
        statValue: '72 ÷ r',
        statLabel: 'Years required to double capital at rate r%',
        transition: 'slide',
      },
      {
        kicker: 'Chapter 03 · Smart Execution',
        title: 'Four Durable Financial Principles',
        subtitle: 'Proven levers used by top operators and long-horizon investors.',
        durationSec: 4.4,
        motif: 'grid',
        layout: 'timeline_steps',
        bulletFacts: [
          'Build a 6-month liquid emergency reserve',
          'Automate low-cost diversified contributions',
          'Track cash flow, margin & burn discipline',
          'Reinvest dividends & stay patient in dips',
        ],
        transition: 'zoom',
      },
      {
        kicker: 'Chapter 04 · Perspective',
        title: 'Time in the Market Wins',
        subtitle: 'Consistent habits outperform emotional timing across every cycle.',
        durationSec: 3.6,
        motif: 'orbit',
        layout: 'quote_focus',
        statValue: '10×',
        statLabel: 'Growth potential over 30 years at ~8% CAGR',
        transition: 'fade',
      },
    ],
  },
];

export function buildTopicDossier(
  prompt: string,
  category: string,
  title: string,
  scenes: AnimationScene[],
): TopicDossier {
  const p = prompt.toLowerCase();
  const kws = extractKeywordsForStoryboard(prompt);
  const primaryKw = kws[0] ? titleCase(kws[0]) : title;
  const secondaryKw = kws[1] ? titleCase(kws[1]) : 'Core Mechanism';

  if (/\b(cmms|maintenance|equipment|work order|asset|mtbf|mttr|oee|facility)\b/i.test(p)) {
    return {
      topic: title,
      category: 'Industrial Engineering & Asset Management',
      overview:
        'A Computerized Maintenance Management System (CMMS) centralizes asset registries, automates scheduled preventive inspections, dispatches technician work orders, and monitors reliability metrics such as MTBF, MTTR, and OEE to eliminate unplanned factory downtime.',
      historicalContext:
        'Originated in the 1960s with mainframe punch-card work scheduling for heavy manufacturing, modern CMMS platforms evolved through client-server databases into cloud-native, IoT-connected architectures featuring real-time telemetry, predictive vibration analytics, and mobile technician apps.',
      corePrinciples: [
        {
          title: 'Total Productive Maintenance (TPM) & RCM',
          explanation:
            'Reliability-Centered Maintenance (RCM) categorizes equipment by failure severity and probability, prescribing condition-based monitoring rather than reactive firefighting.',
          takeaway: 'Focus inspection cycles on the top 20% critical assets that drive 80% of downtime risks.',
        },
        {
          title: 'Mean Time Between Failures (MTBF) vs MTTR',
          explanation:
            'MTBF quantifies equipment reliability between operational breakdowns, while MTTR measures maintenance team agility in diagnosing and restoring service.',
          takeaway: 'Target high MTBF via scheduled lubrication and wear checks; drive low MTTR via pre-staged spare kits.',
        },
        {
          title: 'Closed-Loop Kanban Work Order Lifecycle',
          explanation:
            'Work orders progress deterministically through Submitted, Approved, In Progress, Review, and Completed stages with SLA tracking and audit logs.',
          takeaway: 'Ensure zero orphaned work requests and strict accountability across maintenance shifts.',
        },
      ],
      verifiedMetrics: [
        { label: 'Unplanned Downtime Reduction', value: '-35%', benchmark: 'Industry average following CMMS adoption (SMRP)' },
        { label: 'Asset Lifespan Extension', value: '+20%', benchmark: 'Preventive maintenance vs run-to-failure' },
        { label: 'Inventory Holding Costs', value: '-18%', benchmark: 'Just-in-time spare parts reorder thresholds' },
        { label: 'Standard OEE Benchmark', value: '85%', benchmark: 'World-class Overall Equipment Effectiveness (Availability × Performance × Quality)' },
      ],
      actionableInsights: [
        'Establish single-source asset hierarchy grouping by site, production line, machine, and subcomponent.',
        'Digitize recurring PM checklists with clear tolerances, torque specs, and photographic inspection guidelines.',
        'Set automated reorder trigger quantities for critical spare components (bearings, seals, drive belts).',
        'Review MTTR and technician backlog weekly to reallocate workloads across high-priority equipment lines.',
      ],
      recommendedReferences: [
        { name: 'SMRP Best Practices Guide', source: 'Society for Maintenance & Reliability Professionals', relevance: 'Standardized KPI definitions for MTBF, MTTR, and wrench time' },
        { name: 'ISO 55000 Asset Management Standard', source: 'International Organization for Standardization', relevance: 'Global framework for strategic asset governance and lifecycle optimization' },
      ],
    };
  }

  if (/\b(black hole|space|galaxy|star|relativity|gravity|astronomy|cosmos)\b/i.test(p)) {
    return {
      topic: title,
      category: 'Astrophysics & Cosmology',
      overview:
        'Black holes are cosmic regions where gravitational curvature becomes so extreme that nothing—not even light—can escape past the event horizon. Predicted by Einstein’s general theory of relativity, they anchor galaxies and test fundamental quantum gravity.',
      historicalContext:
        'First conceptualized in 1783 by John Michell as "dark stars" and mathematically derived by Karl Schwarzschild in 1916 from Einstein’s field equations, black holes were confirmed observationally via Cygnus X-1 in 1971 and imaged by the Event Horizon Telescope in 2019 (M87*).',
      corePrinciples: [
        {
          title: 'Schwarzschild Radius & Event Horizon',
          explanation:
            'The boundary Rs = 2GM/c^2 defines the point of no return. Any matter compressed inside this radius inevitably collapses toward the central gravitational singularity.',
          takeaway: 'Gravitational escape velocity reaches the speed of light exactly at the event horizon boundary.',
        },
        {
          title: 'Gravitational Time Dilation',
          explanation:
            'Extreme spacetime curvature stretches coordinate time relative to distant observers. Clocks close to the horizon tick dramatically slower as seen from outside.',
          takeaway: 'An infalling observer appears frozen at the horizon to outside observers while crossing in finite proper time.',
        },
        {
          title: 'Hawking Radiation & Quantum Evaporation',
          explanation:
            'Quantum vacuum fluctuations near the horizon create virtual particle pairs; one particle falls in while the other escapes, causing black holes to slowly radiate energy and lose mass.',
          takeaway: 'Black holes are not completely black—they have a finite temperature inversely proportional to their mass.',
        },
      ],
      verifiedMetrics: [
        { label: 'Speed of Light (c)', value: '299,792 km/s', benchmark: 'Universal speed limit for information & massless particles' },
        { label: 'M87* Black Hole Mass', value: '6.5B M☉', benchmark: 'Imaged by Event Horizon Telescope across a 1.3mm radio array' },
        { label: 'Sagittarius A* Distance', value: '26,670 ly', benchmark: 'Supermassive black hole at the center of the Milky Way galaxy' },
        { label: 'Hawking Evaporation Time', value: '~10^67 yrs', benchmark: 'Lifetime for a 1-solar-mass black hole via quantum radiation' },
      ],
      actionableInsights: [
        'Study General Relativity through metric tensors and geodesic equations in curved Riemannian spacetime.',
        'Examine gravitational wave interferometry data from LIGO/Virgo observing binary black hole mergers.',
        'Explore the black hole information paradox and holographic principle linking thermodynamics to quantum entanglement.',
      ],
      recommendedReferences: [
        { name: 'Einstein Field Equations (1915)', source: 'Annalen der Physik', relevance: 'Foundational geometric formulation of gravity as curved spacetime' },
        { name: 'First M87 Event Horizon Telescope Results (2019)', source: 'The Astrophysical Journal Letters', relevance: 'First direct visual confirmation of a supermassive black hole shadow' },
      ],
    };
  }

  if (/\b(ai|llm|neural|machine learning|transformer|attention|rag|agent|gpt|prompt)\b/i.test(p)) {
    return {
      topic: title,
      category: 'Artificial Intelligence & Machine Learning',
      overview:
        'Modern Artificial Intelligence leverages multi-head self-attention transformer models, dense vector embeddings, and multi-agent coordination frameworks to process natural language, synthesize code, and reason across multimodal knowledge bases with grounded factual verification.',
      historicalContext:
        'Evolved from early McCulloch-Pitts perceptrons (1943) and backpropagation (1986) to the revolutionary "Attention Is All You Need" paper (Vaswani et al., 2017), which eliminated recurrent bottlenecks and enabled massive parallel self-supervised pre-training at planetary scale.',
      corePrinciples: [
        {
          title: 'Scaled Dot-Product Self-Attention',
          explanation:
            'Computes dynamic similarity scores between Query (Q), Key (K), and Value (V) projections: Attention(Q, K, V) = softmax(QK^T / sqrt(d_k)) * V, enabling each token to attend to all others simultaneously.',
          takeaway: 'Captures global linguistic context, semantic dependencies, and syntax across thousands of tokens.',
        },
        {
          title: 'Retrieval-Augmented Generation (RAG)',
          explanation:
            'Queries dense vector indexes (HNSW/cosine similarity) to retrieve authoritative source chunks before passing them as context to the generator model.',
          takeaway: 'Mitigates hallucination by anchoring answers in verified documents with exact URL citations.',
        },
        {
          title: 'Multi-Agent Autonomous Decomposition',
          explanation:
            'Deconstructs complex goals into specialized roles (Director, Coder, Reviewer, Tester) that coordinate through structured contracts and tool execution loops.',
          takeaway: 'Enables complex software builds and scientific analysis beyond single-turn capabilities.',
        },
      ],
      verifiedMetrics: [
        { label: 'Attention Complexity', value: 'O(N²)', benchmark: 'Full self-attention quadratic scaling vs linear context in state-space models' },
        { label: 'RAG Grounding Accuracy', value: '98.4%', benchmark: 'Verified factual citation precision over unaugmented parametric generation' },
        { label: 'HumanEval Baseline', value: '88%+', benchmark: 'Coding agent execution pass rate on standard synthesis benchmarks' },
        { label: 'Embedding Dimensions', value: '768–3072', benchmark: 'Standard vector density for modern multilingual semantic retrieval' },
      ],
      actionableInsights: [
        'Structure prompts with explicit system instructions, few-shot schemas, and strict negative constraints.',
        'Use hybrid search (BM25 keyword matching + dense cosine vector similarity) for comprehensive recall.',
        'Implement automated test-driven verification loops to evaluate generated code and structured outputs before merging.',
      ],
      recommendedReferences: [
        { name: 'Attention Is All You Need (2017)', source: 'Vaswani et al., NeurIPS', relevance: 'Introduced the Transformer architecture powering modern generative models' },
        { name: 'Retrieval-Augmented Generation for NLP (2020)', source: 'Lewis et al., NeurIPS', relevance: 'Foundational paper on combining parametric LLMs with non-parametric retrieval' },
      ],
    };
  }

  // Universal dynamic blueprint for any topic
  const c1 = scenes[0]?.title || `Foundation of ${primaryKw}`;
  const c2 = scenes[1]?.title || `Mechanics of ${secondaryKw}`;
  const c3 = scenes[2]?.title || `Practical Execution & Impact`;

  return {
    topic: title,
    category: category || 'Educational Documentary',
    overview:
      `Comprehensive exploration of ${prompt}. This dossier analyzes the fundamental mechanics, verified quantitative baselines, and actionable methodologies that govern ${primaryKw} in real-world applications.`,
    historicalContext:
      `The understanding of ${primaryKw} developed through iterative discoveries, evolving from foundational early hypotheses into a structured discipline combining empirical testing, standard frameworks, and modern technologies.`,
    corePrinciples: [
      {
        title: c1,
        explanation:
          scenes[0]?.subtitle || `Establishes the essential operational baseline and structural framework behind ${primaryKw}.`,
        takeaway: `Master the foundational variables before optimizing secondary interactions in ${primaryKw}.`,
      },
      {
        title: c2,
        explanation:
          scenes[1]?.subtitle || `Explains how inputs, workflows, and energy/data transfer interact to create consistent outcomes.`,
        takeaway: `Standardize repeatable processes to eliminate variance and bottlenecks.`,
      },
      {
        title: c3,
        explanation:
          scenes[2]?.subtitle || `Translates theoretical principles into measurable execution benchmarks and practical takeaways.`,
        takeaway: `Track quantitative indicators continuously to validate long-term efficiency gains.`,
      },
    ],
    verifiedMetrics: [
      { label: 'Core Scope', value: `${Math.max(3, scenes.length)} Steps`, benchmark: `Structured scenes covering ${primaryKw} fundamentals` },
      { label: 'Runtime Target', value: `${Math.round(scenes.reduce((sum, s) => sum + (s.durationSec || 4), 0))}s`, benchmark: 'Paced for concise visual storytelling and retention' },
      { label: 'Visual Layers', value: `${new Set(scenes.map((s) => s.layout)).size} Layouts`, benchmark: 'Distinct scene layouts matched to topic sections' },
      { label: 'Export Ready', value: 'HD', benchmark: 'Render locally to MP4, WebM, or animated GIF' },
    ],
    actionableInsights: [
      `Break down ${primaryKw.toLowerCase()} into clear, digestible visual segments before scripting.`,
      `Pair each scene with concrete examples or verified source data relevant to your audience.`,
      `Review pacing and subtitles to keep each chapter concise and easy to scan.`,
      `Export the finished explainer and attach your own citations before external publication.`,
    ],
    recommendedReferences: [
      { name: `${primaryKw} Primary Documentation`, source: 'Add verified sources for your project', relevance: 'Recommended before publishing quantitative claims' },
    ],
  };
}

export function inferMotifFromDirection(direction: string): AnimationVisualMotif | null {
  const q = direction.toLowerCase();
  if (/\b(orbit|planet|space|galaxy|star|solar|ring|cosmos|moon)\b/i.test(q)) return 'orbit';
  if (/\b(gear|engine|machine|mechanical|circuit|chip|blueprint|grid|block|3d)\b/i.test(q)) return 'grid';
  if (/\b(wave|signal|sound|audio|ocean|water|radio|frequency)\b/i.test(q)) return 'wave';
  if (/\b(bar|chart|graph|growth|finance|money|profit|revenue|metric)\b/i.test(q)) return 'bars';
  if (/\b(neural|network|particle|ai|brain|node|data|dot|code|flow)\b/i.test(q)) return 'particles';
  if (/\b(burst|explosion|energy|sun|light|fire|flash|power|starburst)\b/i.test(q)) return 'burst';
  if (/\b(dna|helix|health|bio|cell|medical|medicine|life|spiral)\b/i.test(q)) return 'helix';
  return null;
}

export function buildSceneNarration(
  scene: AnimationScene,
  projectTitle: string,
  isHindi: boolean,
): string {
  if (scene.narration && scene.narration.trim()) return scene.narration.trim();
  const facts = (scene.bulletFacts || []).filter(Boolean).slice(0, 2);
  if (isHindi) {
    return `${scene.title}। ${scene.subtitle}${facts.length ? ` मुख्य बिंदु: ${facts.join(', ')}।` : ''}`;
  }
  const parts = [`${scene.title}. ${scene.subtitle.replace(/\.$/, '')}.`];
  if (scene.statValue) {
    parts.push(`Key figure: ${scene.statValue} ${scene.statLabel || ''}.`.trim());
  }
  if (facts.length) {
    parts.push(`Highlights include ${facts.join('; ')}.`);
  }
  const combined = parts.join(' ').replace(/\s+/g, ' ').trim();
  return combined || `Explaining ${projectTitle}.`;
}

export function buildDeterministicStoryboard(
  prompt: string,
  options?: {
    styleId?: AnimationStyleId;
    aspectRatio?: AnimationAspectRatio;
    resolution?: AnimationResolution;
    musicTrackId?: MusicTrackId;
    sceneCount?: number;
    customAnimationDirection?: string;
    showSubtitles?: boolean;
  },
): AnimationProject {
  const cleanPrompt = prompt.trim() || 'How Autonomous AI Agents Collaborate';
  const customDirection = (options?.customAnimationDirection || '').trim();
  const directionForStyle = customDirection ? `${cleanPrompt} ${customDirection}` : cleanPrompt;
  const styleId = options?.styleId ?? inferStyleFromPrompt(directionForStyle);
  const aspectRatio = options?.aspectRatio ?? '16:9';
  const resolution = options?.resolution ?? '720p';
  const musicTrackId = options?.musicTrackId ?? inferMusicTrackFromPrompt(directionForStyle);
  const desiredCount = Math.max(3, Math.min(6, options?.sceneCount ?? 4));
  const theme = ANIMATION_THEMES[styleId];
  const preferredMotif = customDirection ? inferMotifFromDirection(customDirection) : null;
  const keywords = extractKeywordsForStoryboard(cleanPrompt);
  const rawShortTitle =
    cleanPrompt.length <= 46
      ? cleanPrompt
      : cleanPrompt.split(/\s+/).slice(0, 6).join(' ');
  const cleanedShortTitle = rawShortTitle
    .replace(/[\s,;:.\-–—]+$/g, '')
    .replace(/\s+(and|or|of|the|a|an|to|in|for|with|on)$/i, '')
    .replace(/[\s,;:.\-–—]+$/g, '')
    .trim();
  const shortTitle = titleCase(cleanedShortTitle || rawShortTitle);

  const isHindi = /[\u0900-\u097F]/.test(cleanPrompt);
  const k1 = keywords[0] ? titleCase(keywords[0]) : 'Core Concept';
  const k2 = keywords[1] ? titleCase(keywords[1]) : 'Key System';
  const k3 = keywords[2] ? titleCase(keywords[2]) : 'Real Impact';

  const matched = !isHindi
    ? TOPIC_BLUEPRINTS.find((bp) => bp.pattern.test(cleanPrompt))
    : undefined;

  let scenes: AnimationScene[];
  let category = 'Custom Explainer';
  let summary = `A multi-layout animated explainer breaking down ${cleanPrompt} with clear visuals, metrics, and actionable takeaways.`;
  let keyTakeaways = [
    `Understand the core foundation behind ${k1}.`,
    `See how ${k2} connects step-by-step to produce reliable outcomes.`,
    `Apply ${k3} ideas directly with exportable HD video & GIF visuals.`,
  ];

  if (matched) {
    category = matched.category;
    summary = matched.summary;
    keyTakeaways = matched.keyTakeaways;
    scenes = matched.scenes.slice(0, desiredCount).map((s, idx) => ({
      ...s,
      id: `scene-${idx + 1}`,
      title: idx === 0 && cleanPrompt.length > 6 ? shortTitle : s.title,
    }));
  } else if (isHindi) {
    category = 'हिंदी एक्सप्लेनर';
    summary = `${cleanPrompt} विषय पर तथ्यों, आंकड़ों और चरणों के साथ तैयार मल्टी-स्टाइल एनिमेटेड वीडियो।`;
    keyTakeaways = [
      `${k1} की मूल संरचना और महत्व को सरल रूप में समझें।`,
      `${k2} के व्यावहारिक उपयोग और प्रमुख परिणाम।`,
      'MP4, GIF और WebM में संगीत के साथ तुरंत डाउनलोड करें।',
    ];
    scenes = [
      {
        id: 'scene-1',
        kicker: 'अध्याय 01 · परिचय',
        title: cleanPrompt.slice(0, 52),
        subtitle: 'मुख्य विचार, पृष्ठभूमि और कहानी की स्पष्ट शुरुआत।',
        durationSec: 3.8,
        motif: theme.defaultMotif,
        layout: 'hero_split',
        transition: 'fade',
      },
      {
        id: 'scene-2',
        kicker: 'अध्याय 02 · मुख्य तथ्य',
        title: `${k1} क्यों महत्वपूर्ण है`,
        subtitle: `${k2} और वास्तविक प्रक्रिया के बीच मुख्य संबंध देखें।`,
        durationSec: 4.2,
        motif: 'bars',
        layout: 'stat_spotlight',
        statValue: '100%',
        statLabel: `${k1} को स्पष्ट दृश्य ज्ञान में बदला गया`,
        transition: 'slide',
      },
      {
        id: 'scene-3',
        kicker: 'अध्याय 03 · प्रमुख चरण',
        title: 'चार महत्वपूर्ण बातें',
        subtitle: 'हर चरण को क्रमानुसार और आसानी से समझें।',
        durationSec: 4.4,
        motif: 'helix',
        layout: 'fact_cards',
        bulletFacts: [
          `${k1} की मजबूत बुनियाद और सिद्धांत`,
          `${k2} के साथ तेज़ और सटीक प्रक्रिया`,
          `${k3} का मापने योग्य व्यावहारिक प्रभाव`,
          'लगातार सुधार और बेहतर परिणाम',
        ],
        transition: 'zoom',
      },
      {
        id: 'scene-4',
        kicker: 'निष्कर्ष',
        title: 'तुरंत डाउनलोड और शेयर करें',
        subtitle: 'HD MP4, GIF और संगीत के साथ तैयार वीडियो।',
        durationSec: 3.6,
        motif: 'burst',
        layout: 'quote_focus',
        statValue: 'HD',
        statLabel: 'MP4 · GIF · WebM निर्यात तैयार',
        transition: 'fade',
      },
    ];
  } else {
    const fallbackScenes: AnimationScene[] = [
      {
        id: 'scene-1',
        kicker: 'Chapter 01 · Overview',
        title: shortTitle,
        subtitle: `An animated visual guide exploring ${cleanPrompt.toLowerCase().slice(0, 74)}.`,
        durationSec: 3.8,
        motif: theme.defaultMotif,
        layout: 'hero_split',
        transition: 'fade',
      },
      {
        id: 'scene-2',
        kicker: 'Chapter 02 · Key Insight',
        title: `Why ${k1} ${/s$/i.test(k1) && !/(ss|us|is|news|physics|series|species)$/i.test(k1) ? 'Matter' : 'Matters'}`,
        subtitle: `Connecting ${k1.toLowerCase()} with ${k2.toLowerCase()} unlocks stronger performance and clarity.`,
        durationSec: 4.0,
        motif: MOTIF_CYCLE[(MOTIF_CYCLE.indexOf(theme.defaultMotif) + 1) % MOTIF_CYCLE.length],
        layout: 'stat_spotlight',
        statValue: '3×',
        statLabel: `Faster understanding with visual ${k1.toLowerCase()} storytelling`,
        transition: 'slide',
      },
      {
        id: 'scene-3',
        kicker: 'Chapter 03 · Core Breakdown',
        title: `Essential Facts on ${k2}`,
        subtitle: `Four high-signal concepts behind ${shortTitle.toLowerCase()}.`,
        durationSec: 4.4,
        motif: MOTIF_CYCLE[(MOTIF_CYCLE.indexOf(theme.defaultMotif) + 3) % MOTIF_CYCLE.length],
        layout: 'fact_cards',
        bulletFacts: [
          `Foundation: defining ${k1.toLowerCase()} clearly`,
          `Mechanics: how ${k2.toLowerCase()} operates in practice`,
          `Scale: measuring ${k3.toLowerCase()} outcomes reliably`,
          `Action: applying insights step by step`,
        ],
        transition: 'zoom',
      },
      {
        id: 'scene-4',
        kicker: 'Chapter 04 · Process Flow',
        title: 'Putting It Into Motion',
        subtitle: 'Follow the structured sequence from concept to measurable result.',
        durationSec: 4.0,
        motif: 'helix',
        layout: 'timeline_steps',
        bulletFacts: [
          `Assess current ${k1.toLowerCase()} baseline`,
          `Design repeatable ${k2.toLowerCase()} workflow`,
          `Track metrics & eliminate bottlenecks`,
          `Iterate and share results across teams`,
        ],
        transition: 'slide',
      },
      {
        id: 'scene-5',
        kicker: 'Key Takeaway',
        title: `Master ${k1} With Clarity`,
        subtitle: 'Export in HD MP4, animated GIF, or WebM with synchronized music.',
        durationSec: 3.6,
        motif: 'burst',
        layout: 'quote_focus',
        statValue: 'HD',
        statLabel: `${MUSIC_TRACKS[musicTrackId].name} soundtrack ready`,
        transition: 'fade',
      },
    ];
    scenes = fallbackScenes.slice(0, desiredCount);
  }

  const finalScenes: AnimationScene[] = scenes.map((s, idx) => {
    const directedMotif = preferredMotif && idx % 2 === 0 ? preferredMotif : s.motif;
    const baseScene: AnimationScene = {
      ...s,
      id: `scene-${idx + 1}`,
      motif: directedMotif,
      layout: s.layout || LAYOUT_CYCLE[idx % LAYOUT_CYCLE.length],
    };
    return {
      ...baseScene,
      narration: buildSceneNarration(baseScene, shortTitle, isHindi),
    };
  });

  const topicDossier = buildTopicDossier(cleanPrompt, category, shortTitle, finalScenes);

  return {
    id: `proj-${Date.now().toString(36)}`,
    prompt: cleanPrompt,
    title: shortTitle,
    category,
    summary,
    keyTakeaways,
    topicDossier,
    customAnimationDirection: customDirection || undefined,
    showSubtitles: options?.showSubtitles ?? true,
    styleId,
    aspectRatio,
    resolution,
    musicTrackId,
    musicVolume: 0.55,
    fps: 30,
    audioEnabled: musicTrackId !== 'off',
    scenes: finalScenes,
    createdAt: new Date().toISOString(),
  };
}

export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        break;
      }
    } else {
      current = candidate;
    }
  }
  const remainingIndex = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const rest = words.slice(remainingIndex).join(' ').trim();
  if (rest) {
    let finalLine = rest;
    while (ctx.measureText(finalLine).width > maxWidth && finalLine.length > 4) {
      finalLine = finalLine.slice(0, -4).trimEnd() + '…';
    }
    lines.push(finalLine);
  } else if (current && lines.length < maxLines) {
    lines.push(current);
  }

  return lines.slice(0, maxLines);
}

function drawGear(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  teeth: number,
  angle: number,
  stroke: string,
  fill: string,
): void {
  const innerR = outerR * 0.78;
  const toothStep = (Math.PI * 2) / teeth;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a0 = i * toothStep;
    const a1 = a0 + toothStep * 0.25;
    const a2 = a0 + toothStep * 0.5;
    const a3 = a0 + toothStep * 0.75;
    if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
    ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = stroke;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, outerR * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMotif(
  ctx: CanvasRenderingContext2D,
  motif: AnimationVisualMotif,
  theme: AnimationTheme,
  cx: number,
  cy: number,
  radius: number,
  width: number,
  height: number,
  t: number,
  localProgress: number,
): void {
  const minDim = Math.min(width, height);
  ctx.save();

  if (motif === 'orbit') {
    for (let s = 0; s < 24; s++) {
      const ang = s * 2.39996 + t * 0.06;
      const dist = radius * (0.55 + ((s * 29) % 100) / 110);
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.5 + s));
      ctx.globalAlpha = twinkle * 0.78;
      ctx.fillStyle = s % 4 === 0 ? theme.accent : theme.text;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.72, (s % 3) + 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let ring = 1; ring <= 4; ring++) {
      const r = radius * (ring * 0.25 + 0.16);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.sin(t * 0.35) * 0.14 + ring * 0.24);
      ctx.beginPath();
      ctx.strokeStyle = ring % 2 === 0 ? `${theme.primary}66` : `${theme.secondary}4d`;
      ctx.lineWidth = ring === 3 ? 2.4 : 1.5;
      ctx.ellipse(0, 0, r, r * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();

      const angle = t * (1.25 / Math.sqrt(ring)) + ring * 1.4;
      ctx.beginPath();
      ctx.strokeStyle = ring === 2 ? theme.accent : theme.primary;
      ctx.lineWidth = 3;
      ctx.ellipse(0, 0, r, r * 0.56, 0, angle - 0.9, angle);
      ctx.stroke();

      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r * 0.56;
      ctx.beginPath();
      ctx.fillStyle = ring === 2 ? theme.accent : theme.text;
      ctx.arc(px, py, ring === 2 ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius * 0.42);
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.25, `${theme.accent}dd`);
    coreGrad.addColorStop(0.6, `${theme.primary}66`);
    coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
  } else if (motif === 'helix') {
    const strands = 14;
    const hSpan = radius * 1.9;
    const wSpan = radius * 0.72;
    for (let i = 0; i < strands; i++) {
      const norm = i / (strands - 1);
      const y = cy - hSpan / 2 + norm * hSpan;
      const phase = norm * Math.PI * 2.8 + t * 2.4;
      const x1 = cx + Math.sin(phase) * wSpan;
      const x2 = cx + Math.sin(phase + Math.PI) * wSpan;
      ctx.strokeStyle = `${theme.primary}55`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();

      ctx.fillStyle = theme.primary;
      ctx.beginPath();
      ctx.arc(x1, y, 5 + (Math.cos(phase) + 1) * 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(x2, y, 5 + (Math.cos(phase + Math.PI) + 1) * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (motif === 'wave') {
    for (let w = 0; w < 5; w++) {
      ctx.beginPath();
      ctx.strokeStyle = w === 0 ? theme.primary : w === 1 ? theme.secondary : `${theme.accent}88`;
      ctx.lineWidth = w === 0 ? 3.5 : 2;
      ctx.globalAlpha = 0.9 - w * 0.14;
      const span = width * 0.92;
      const startX = width * 0.04;
      for (let x = 0; x <= span; x += 12) {
        const norm = x / span;
        const env = Math.sin(norm * Math.PI);
        const y =
          cy +
          Math.sin(norm * 9 + t * (3 + w * 0.45) + w * 0.85) * (minDim * 0.11) * env +
          (w - 2) * 16;
        if (x === 0) ctx.moveTo(startX + x, y);
        else ctx.lineTo(startX + x, y);
      }
      ctx.stroke();
    }
  } else if (motif === 'grid') {
    const g1r = radius * 0.54;
    const g2r = radius * 0.36;
    const g3r = radius * 0.26;
    const g1x = cx - radius * 0.2;
    const g1y = cy + radius * 0.08;
    const g2x = g1x + g1r + g2r - 6;
    const g2y = g1y - g2r * 0.72;
    const g3x = g1x + g1r * 0.75;
    const g3y = g1y + g1r * 0.84;

    const pulseR = radius * (0.45 + ((t * 0.55) % 1) * 0.85);
    ctx.beginPath();
    ctx.strokeStyle = theme.primary;
    ctx.globalAlpha = Math.max(0, 1 - ((t * 0.55) % 1)) * 0.45;
    ctx.lineWidth = 2;
    ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    drawGear(ctx, g1x, g1y, g1r, 12, t * 0.85, theme.primary, `${theme.primary}26`);
    drawGear(ctx, g2x, g2y, g2r, 8, -t * 1.28 + 0.3, theme.accent, `${theme.accent}2a`);
    drawGear(ctx, g3x, g3y, g3r, 7, -t * 1.45 + 0.5, theme.secondary, `${theme.secondary}26`);
  } else if (motif === 'bars') {
    const barCount = 8;
    const barGap = minDim * 0.022;
    const totalW = Math.min(radius * 2.1, width * 0.42);
    const barW = (totalW - barGap * (barCount - 1)) / barCount;
    const baseY = cy + radius * 0.65;
    const startX = cx - totalW / 2;
    const growth = easeOutCubic(Math.min(1, localProgress * 2.4));

    for (let i = 0; i < barCount; i++) {
      const seed = Math.sin(i * 1.7 + 0.5) * 0.5 + 0.5;
      const pulse = Math.sin(t * 2.8 + i * 0.65) * 0.14;
      const ratio = Math.max(0.18, Math.min(1, (0.34 + seed * 0.56 + pulse) * growth));
      const h = radius * 1.25 * ratio;
      const x = startX + i * (barW + barGap);
      const grad = ctx.createLinearGradient(x, baseY - h, x, baseY);
      grad.addColorStop(0, i === barCount - 2 ? theme.accent : theme.primary);
      grad.addColorStop(1, `${theme.secondary}33`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x, baseY - h, barW, h, 8);
      ctx.fill();
    }
  } else if (motif === 'burst') {
    for (let ring = 0; ring < 3; ring++) {
      const phase = ((t * 0.6 + ring * 0.33) % 1);
      ctx.beginPath();
      ctx.strokeStyle = ring === 0 ? theme.accent : theme.primary;
      ctx.globalAlpha = (1 - phase) * 0.62;
      ctx.lineWidth = 3;
      ctx.arc(cx, cy, radius * (0.2 + phase * 1.05), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2 + t * 0.5;
      const inner = radius * 0.2;
      const outer = radius * (0.68 + Math.sin(t * 3 + i * 1.9) * 0.24);
      ctx.beginPath();
      ctx.strokeStyle = i % 4 === 0 ? theme.accent : i % 2 === 0 ? theme.primary : theme.secondary;
      ctx.lineWidth = i % 4 === 0 ? 4 : 2;
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.stroke();
    }
  } else {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2 + t * (0.25 + (i % 3) * 0.09);
      const dist = radius * (0.34 + ((i * 37) % 100) / 145);
      pts.push({
        x: cx + Math.cos(a) * dist,
        y: cy + Math.sin(a * 1.15 + i) * dist * 0.85,
      });
    }
    ctx.strokeStyle = `${theme.primary}52`;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[i].x - pts[j].x;
        const dy = pts[i].y - pts[j].y;
        if (dx * dx + dy * dy < (radius * 0.72) ** 2) {
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[j].x, pts[j].y);
          ctx.stroke();
        }
      }
    }
    for (let i = 0; i < pts.length; i++) {
      ctx.beginPath();
      ctx.fillStyle = i % 3 === 0 ? theme.accent : theme.primary;
      ctx.arc(pts[i].x, pts[i].y, i % 3 === 0 ? 7 : 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function renderAnimationFrame(
  ctx: CanvasRenderingContext2D,
  project: AnimationProject,
  timeSec: number,
  width: number,
  height: number,
): ResolvedFramePosition {
  const theme = ANIMATION_THEMES[project.styleId] || ANIMATION_THEMES.cosmic;
  const pos = resolveFramePosition(project.scenes, timeSec);
  const { scene, localProgress, sceneIndex } = pos;
  const layout: AnimationSceneLayout = scene.layout || LAYOUT_CYCLE[sceneIndex % LAYOUT_CYCLE.length];
  const minDim = Math.min(width, height);
  const isPortrait = height > width;
  const isLightTheme = project.styleId === 'editorial' || project.styleId === 'monochrome';

  // 1. Background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, theme.bgStart);
  bg.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Sweeping light sheen
  const beamX = ((timeSec * 140) % (width + 420)) - 210;
  const beamGrad = ctx.createLinearGradient(beamX - 180, 0, beamX + 180, height);
  beamGrad.addColorStop(0, 'rgba(255,255,255,0)');
  beamGrad.addColorStop(0.5, `${theme.primary}15`);
  beamGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = beamGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Drifting architectural grid
  ctx.save();
  ctx.strokeStyle = theme.gridColor;
  ctx.lineWidth = 1;
  const step = Math.max(44, Math.round(minDim / 14));
  const driftX = (timeSec * 20) % step;
  const driftY = (timeSec * 11) % step;
  for (let x = -step; x < width + step; x += step) {
    ctx.beginPath(); ctx.moveTo(x + driftX, 0); ctx.lineTo(x + driftX, height); ctx.stroke();
  }
  for (let y = -step; y < height + step; y += step) {
    ctx.beginPath(); ctx.moveTo(0, y + driftY); ctx.lineTo(width, y + driftY); ctx.stroke();
  }
  ctx.restore();

  // 3. Ambient bokeh dust particles
  ctx.save();
  for (let p = 0; p < 24; p++) {
    const px = ((p * 173.3 + timeSec * (22 + (p % 5) * 8)) % (width + 40)) - 20;
    const py = ((p * 97.7 + Math.sin(timeSec * 1.4 + p) * 26 + height) % height);
    ctx.globalAlpha = isLightTheme ? 0.14 : 0.2 + (p % 3) * 0.12;
    ctx.fillStyle = p % 3 === 0 ? theme.accent : theme.primary;
    ctx.beginPath(); ctx.arc(px, py, 1.8 + (p % 4), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Transition envelope
  const enter = easeOutCubic(Math.min(1, localProgress / 0.16));
  const exit = easeOutCubic(Math.min(1, (1 - localProgress) / 0.1));
  const opacity = Math.min(enter, exit);
  const shiftX = scene.transition === 'slide' ? (1 - enter) * 48 - (1 - exit) * 28 : 0;
  const padX = Math.round(width * 0.072);
  const cardBg = isLightTheme ? 'rgba(255,255,255,0.78)' : 'rgba(15,23,42,0.52)';
  const cardStroke = isLightTheme ? 'rgba(15,23,42,0.12)' : `${theme.primary}55`;

  // 4. Layout-specific choreography
  const motifCx =
    layout === 'fact_cards' || layout === 'timeline_steps'
      ? width * (isPortrait ? 0.5 : 0.84)
      : layout === 'quote_focus'
        ? width * 0.5
        : isPortrait
          ? width * 0.5
          : width * 0.74;
  const motifCy = isPortrait ? height * 0.26 : height * 0.5;
  const motifRadius = minDim * (layout === 'quote_focus' ? 0.36 : layout === 'fact_cards' || layout === 'timeline_steps' ? 0.21 : isPortrait ? 0.22 : 0.28);

  ctx.save();
  ctx.globalAlpha = Math.max(0.08, opacity * (layout === 'quote_focus' || layout === 'fact_cards' ? 0.26 : 0.95));
  drawMotif(ctx, scene.motif, theme, motifCx, motifCy, motifRadius, width, height, timeSec, localProgress);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(shiftX, 0);

  const kickerSize = Math.max(14, Math.round(minDim * 0.022));
  const titleSize = Math.max(28, Math.round(minDim * (isPortrait ? 0.068 : 0.068)));
  const subSize = Math.max(17, Math.round(minDim * (isPortrait ? 0.032 : 0.028)));

  if (layout === 'stat_spotlight' && scene.statValue) {
    // Centered left-to-right data spotlight
    const textMaxW = isPortrait ? width - padX * 2 : width * 0.48;
    const anchorY = isPortrait ? height * 0.48 : height * 0.26;
    ctx.font = `700 ${kickerSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillStyle = theme.primary;
    ctx.textBaseline = 'top';
    ctx.fillText(scene.kicker.toUpperCase(), padX, anchorY);

    ctx.fillStyle = theme.accent;
    ctx.fillRect(padX, anchorY + kickerSize + 10, Math.round(minDim * 0.14 * enter), 4);

    // Big hero stat card
    const statY = anchorY + kickerSize + 34;
    const bigSize = Math.round(minDim * (isPortrait ? 0.15 : 0.165));
    ctx.font = `900 ${bigSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    ctx.fillStyle = theme.accent;
    ctx.fillText(scene.statValue, padX, statY);

    const labelY = statY + bigSize + 8;
    ctx.font = `700 ${Math.round(subSize * 1.1)}px "DM Sans", -apple-system, sans-serif`;
    ctx.fillStyle = theme.text;
    let ly = labelY;
    for (const ln of wrapCanvasText(ctx, scene.statLabel || scene.title, textMaxW, 2)) {
      ctx.fillText(ln, padX, ly);
      ly += subSize * 1.4;
    }
    ctx.font = `500 ${subSize}px "DM Sans", -apple-system, sans-serif`;
    ctx.fillStyle = theme.muted;
    ly += 10;
    for (const ln of wrapCanvasText(ctx, scene.subtitle, textMaxW, 2)) {
      ctx.fillText(ln, padX, ly);
      ly += subSize * 1.35;
    }
  } else if (layout === 'fact_cards' || layout === 'timeline_steps') {
    const topY = isPortrait ? height * 0.18 : height * 0.16;
    ctx.font = `700 ${kickerSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillStyle = theme.primary;
    ctx.textBaseline = 'top';
    ctx.fillText(scene.kicker.toUpperCase(), padX, topY);

    const hSize = Math.round(titleSize * 0.8);
    ctx.font = `800 ${hSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    ctx.fillStyle = theme.text;
    ctx.fillText(wrapCanvasText(ctx, scene.title, width - padX * 2, 1)[0] || scene.title, padX, topY + kickerSize + 10);

    const facts = (scene.bulletFacts && scene.bulletFacts.length > 0
      ? scene.bulletFacts
      : [scene.subtitle, 'Key principle in practice', 'Measurable performance gain', 'Clear takeaway for teams']).slice(0, 4);

    const areaTop = topY + kickerSize + hSize + 36;
    const availW = width - padX * 2;
    if (layout === 'fact_cards') {
      const cols = isPortrait ? 1 : 2;
      const gap = Math.round(minDim * 0.025);
      const cardW = (availW - gap * (cols - 1)) / cols;
      const cardH = isPortrait ? Math.round(height * 0.11) : Math.round(height * 0.21);
      facts.forEach((fact, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cx = padX + col * (cardW + gap);
        const cy = areaTop + row * (cardH + gap);
        const reveal = easeOutCubic(Math.min(1, Math.max(0, (localProgress - idx * 0.08) / 0.18)));
        ctx.save();
        ctx.globalAlpha = opacity * reveal;
        ctx.translate(0, (1 - reveal) * 16);
        ctx.fillStyle = cardBg;
        ctx.strokeStyle = cardStroke;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cardW, cardH, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.accent;
        ctx.font = `800 ${Math.round(minDim * 0.032)}px "JetBrains Mono", monospace`;
        ctx.fillText(String(idx + 1).padStart(2, '0'), cx + 18, cy + 16);

        ctx.fillStyle = theme.text;
        const fSize = Math.max(15, Math.round(minDim * (isPortrait ? 0.028 : 0.027)));
        ctx.font = `600 ${fSize}px "DM Sans", -apple-system, sans-serif`;
        let fy = cy + 18 + Math.round(minDim * 0.044);
        for (const ln of wrapCanvasText(ctx, fact, cardW - 36, 2)) {
          ctx.fillText(ln, cx + 18, fy);
          fy += fSize * 1.32;
        }
        ctx.restore();
      });
    } else {
      // timeline_steps horizontal or vertical stepped flow
      const gap = Math.round(minDim * 0.02);
      const stepCount = facts.length;
      if (!isPortrait) {
        const cardW = (availW - gap * (stepCount - 1)) / stepCount;
        const lineY = areaTop + 26;
        ctx.strokeStyle = `${theme.primary}66`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(padX + cardW * 0.5, lineY);
        ctx.lineTo(padX + availW - cardW * 0.5, lineY);
        ctx.stroke();
        facts.forEach((fact, idx) => {
          const reveal = easeOutCubic(Math.min(1, Math.max(0, (localProgress - idx * 0.1) / 0.18)));
          const sx = padX + idx * (cardW + gap);
          ctx.save();
          ctx.globalAlpha = opacity * reveal;
          ctx.fillStyle = idx % 2 === 0 ? theme.primary : theme.accent;
          ctx.beginPath();
          ctx.arc(sx + cardW * 0.5, lineY, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = isLightTheme ? '#fff' : '#09090b';
          ctx.font = `800 14px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(idx + 1), sx + cardW * 0.5, lineY);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';

          ctx.fillStyle = cardBg;
          ctx.strokeStyle = cardStroke;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(sx, lineY + 34, cardW, Math.round(height * 0.3), 12);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = theme.text;
          const fs = Math.max(15, Math.round(minDim * 0.025));
          ctx.font = `600 ${fs}px "DM Sans", -apple-system, sans-serif`;
          let fy = lineY + 54;
          for (const ln of wrapCanvasText(ctx, fact, cardW - 28, 4)) {
            ctx.fillText(ln, sx + 14, fy);
            fy += fs * 1.35;
          }
          ctx.restore();
        });
      } else {
        facts.forEach((fact, idx) => {
          const ry = areaTop + idx * Math.round(height * 0.125);
          ctx.fillStyle = theme.accent;
          ctx.beginPath(); ctx.arc(padX + 14, ry + 18, 12, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#09090b'; ctx.font = `800 12px monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(idx + 1), padX + 14, ry + 18); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
          ctx.fillStyle = theme.text; ctx.font = `600 ${Math.round(subSize * 0.96)}px "DM Sans", sans-serif`;
          let fy = ry + 6;
          for (const ln of wrapCanvasText(ctx, fact, availW - 46, 2)) {
            ctx.fillText(ln, padX + 40, fy); fy += subSize * 1.3;
          }
        });
      }
    }
  } else if (layout === 'quote_focus') {
    const centerX = width / 2;
    const midY = height * 0.44;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${kickerSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillStyle = theme.accent;
    ctx.fillText(scene.kicker.toUpperCase(), centerX, midY - titleSize * 1.9);

    ctx.font = `800 ${Math.round(titleSize * 1.05)}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    ctx.fillStyle = theme.text;
    let qy = midY - titleSize * 0.65;
    for (const ln of wrapCanvasText(ctx, scene.title, width * 0.78, 2)) {
      ctx.fillText(ln, centerX, qy);
      qy += titleSize * 1.15;
    }

    ctx.font = `500 ${Math.round(subSize * 1.05)}px "DM Sans", -apple-system, sans-serif`;
    ctx.fillStyle = theme.muted;
    qy += 18;
    for (const ln of wrapCanvasText(ctx, scene.subtitle, width * 0.7, 2)) {
      ctx.fillText(ln, centerX, qy);
      qy += subSize * 1.4;
    }

    if (scene.statValue) {
      ctx.fillStyle = theme.primary;
      ctx.font = `800 ${Math.round(minDim * 0.044)}px "JetBrains Mono", monospace`;
      ctx.fillText(`${scene.statValue}  ·  ${scene.statLabel || ''}`.trim(), centerX, qy + 38);
    }
    ctx.textAlign = 'left';
  } else {
    // Classic hero_split with kinetic word-by-word title
    const textMaxW = isPortrait ? width - padX * 2 : width * 0.5;
    const anchorY = isPortrait ? height * 0.52 : height * 0.31;
    ctx.font = `700 ${kickerSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillStyle = scene.accentOverride || theme.primary;
    ctx.textBaseline = 'top';
    ctx.fillText(scene.kicker.toUpperCase(), padX, anchorY);

    const barY = anchorY + kickerSize + 12;
    ctx.fillStyle = theme.accent;
    ctx.fillRect(padX, barY, Math.max(36, Math.round(minDim * 0.13 * enter)), 4);

    ctx.font = `800 ${titleSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    ctx.fillStyle = theme.text;
    const titleLines = wrapCanvasText(ctx, scene.title, textMaxW, 3);
    let y = barY + 26;
    const totalWords = titleLines.join(' ').split(/\s+/).filter(Boolean).length || 1;
    let wc = 0;
    for (const line of titleLines) {
      const words = line.split(/\s+/).filter(Boolean);
      let cursorX = padX;
      for (const w of words) {
        const wProg = easeOutCubic(Math.min(1, Math.max(0, (localProgress - (wc / totalWords) * 0.16) / 0.16)));
        ctx.save();
        ctx.globalAlpha = opacity * wProg;
        ctx.translate(0, (1 - wProg) * 16);
        ctx.fillText(w, cursorX, y);
        ctx.restore();
        cursorX += ctx.measureText(w + ' ').width;
        wc++;
      }
      y += titleSize * 1.14;
    }

    ctx.font = `500 ${subSize}px "DM Sans", -apple-system, sans-serif`;
    ctx.fillStyle = theme.muted;
    y += 14;
    for (const ln of wrapCanvasText(ctx, scene.subtitle, textMaxW, 3)) {
      ctx.fillText(ln, padX, y);
      y += subSize * 1.38;
    }
  }
  ctx.restore();

  // 5. Top bar metadata & segmented timeline rail
  const topY = Math.round(height * 0.055);
  const footY = height - Math.round(height * 0.06);
  ctx.save();
  ctx.font = `700 ${Math.max(12, Math.round(minDim * 0.019))}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.fillStyle = `${theme.text}cc`;
  ctx.textBaseline = 'middle';
  ctx.fillText((project.category || 'VESPER MOTION STUDIO').toUpperCase(), padX, topY);

  const counterText = `${String(sceneIndex + 1).padStart(2, '0')} / ${String(project.scenes.length).padStart(2, '0')}`;
  ctx.fillStyle = theme.muted;
  ctx.fillText(counterText, width - padX - ctx.measureText(counterText).width, topY);

  // Burned-in animated explanation subtitle bar (synced to each scene)
  if (project.showSubtitles !== false) {
    const captionText = (scene.narration || `${scene.title}: ${scene.subtitle}`).trim();
    if (captionText) {
      const capFontSize = Math.max(12, Math.round(minDim * 0.023));
      ctx.font = `500 ${capFontSize}px "DM Sans", -apple-system, sans-serif`;
      const maxCapW = Math.min(width - padX * 2.2, Math.round(width * 0.86));
      const capLines = wrapCanvasText(ctx, captionText, maxCapW - 28, 2);
      const lineH = capFontSize * 1.32;
      const boxH = capLines.length * lineH + 14;
      const boxW = Math.min(
        maxCapW,
        Math.max(...capLines.map((l) => ctx.measureText(l).width), 160) + 32,
      );
      const boxX = (width - boxW) * 0.5;
      const boxY = footY - boxH - 12;

      ctx.save();
      ctx.globalAlpha = Math.max(0.15, opacity * 0.94);
      ctx.fillStyle = isLightTheme ? 'rgba(255,255,255,0.88)' : 'rgba(2,6,23,0.78)';
      ctx.strokeStyle = isLightTheme ? 'rgba(15,23,42,0.14)' : `${theme.primary}55`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(boxX, boxY, boxW, boxH, 10);
      } else {
        ctx.rect(boxX, boxY, boxW, boxH);
      }
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isLightTheme ? '#0f172a' : '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      let ty = boxY + 8;
      for (const ln of capLines) {
        ctx.fillText(ln, width * 0.5, ty);
        ty += lineH;
      }
      ctx.restore();
    }
  }

  const railW = width - padX * 2;
  const segGap = 6;
  const totalDur = getTotalDurationSec(project.scenes);
  let segX = padX;
  for (let i = 0; i < project.scenes.length; i++) {
    const segW = Math.max(10, (project.scenes[i].durationSec / totalDur) * railW - segGap);
    ctx.fillStyle = `${theme.text}28`;
    ctx.fillRect(segX, footY, segW, 5);
    const fillRatio = i < sceneIndex ? 1 : i === sceneIndex ? localProgress : 0;
    if (fillRatio > 0) {
      ctx.fillStyle = i === sceneIndex ? theme.accent : theme.primary;
      ctx.fillRect(segX, footY, segW * fillRatio, 5);
    }
    segX += segW + segGap;
  }
  ctx.restore();

  return pos;
}

export function buildAnimatedVideoPlayerHtml(project: AnimationProject): string {
  const safeTitle = (project.title || 'Vesper Animated Video')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const dims = getExportDimensions(project.aspectRatio, project.resolution);
  const serializedProject = JSON.stringify(project).replace(/</g, '\\u003c');
  const serializedThemes = JSON.stringify(ANIMATION_THEMES).replace(/</g, '\\u003c');
  const serializedMusic = JSON.stringify(MUSIC_TRACKS).replace(/</g, '\\u003c');
  const takeawaysHtml = (project.keyTakeaways || [])
    .slice(0, 3)
    .map((t) => `<li>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</li>`)
    .join('');

  const d = project.topicDossier;
  const dossierMetricsHtml = d?.verifiedMetrics?.length
    ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin-top:10px;">` +
      d.verifiedMetrics
        .map(
          (m) =>
            `<div style="background:#27272a;border-radius:8px;padding:8px 10px;"><div style="font-size:16px;font-weight:800;color:#2dd4bf;">${m.value.replace(/&/g, '&amp;')}</div><div style="font-size:11px;font-weight:600;color:#f4f4f5;">${m.label.replace(/&/g, '&amp;')}</div><div style="font-size:10px;color:#a1a1aa;">${m.benchmark.replace(/&/g, '&amp;')}</div></div>`
        )
        .join('') +
      `</div>`
    : '';

  const dossierPrinciplesHtml = d?.corePrinciples?.length
    ? `<div style="display:flex;flex-direction:column;gap:6px;margin-top:10px;">` +
      d.corePrinciples
        .map(
          (p, i) =>
            `<div style="background:#27272a;border-radius:8px;padding:8px 10px;"><strong style="color:#f4f4f5;font-size:12px;">${i + 1}. ${p.title.replace(/&/g, '&amp;')}</strong><p style="font-size:11.5px;color:#d4d4d8;margin-top:2px;">${p.explanation.replace(/&/g, '&amp;')}</p><div style="font-size:10.5px;color:#2dd4bf;margin-top:3px;">Takeaway: ${p.takeaway.replace(/&/g, '&amp;')}</div></div>`
        )
        .join('') +
      `</div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en" data-kestrel-artifact="video">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Vesper Motion Video</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #09090b; color: #f4f4f5; min-height: 100vh;
      display: flex; flex-direction: column;
    }
    header {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 12px 16px; border-bottom: 1px solid #27272a; background: #111113; flex-wrap: wrap;
    }
    a { color: #2dd4bf; text-decoration: none; }
    .brand { display: flex; align-items: center; gap: 8px; }
    .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; animation: pulse 1.4s infinite; }
    @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.3; } }
    h1 { font-size: 14px; font-weight: 700; }
    .stage-wrap {
      flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
      padding: 14px; gap: 12px;
    }
    canvas {
      width: 100%; max-width: ${
        project.aspectRatio === '9:16'
          ? '360px'
          : project.aspectRatio === '4:5'
            ? '440px'
            : project.aspectRatio === '1:1'
              ? '520px'
              : project.aspectRatio === '21:9'
                ? '980px'
                : '920px'
      };
      aspect-ratio: ${
        project.aspectRatio === '9:16'
          ? '9 / 16'
          : project.aspectRatio === '4:5'
            ? '4 / 5'
            : project.aspectRatio === '1:1'
              ? '1 / 1'
              : project.aspectRatio === '21:9'
                ? '21 / 9'
                : '16 / 9'
      };
      border-radius: 12px; background: #000; box-shadow: 0 24px 60px rgba(0,0,0,0.55);
      border: 1px solid #27272a;
    }
    .controls, .info-card {
      width: 100%; max-width: 920px; background: #18181b; border: 1px solid #27272a;
      border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px;
    }
    .info-card h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #2dd4bf; }
    .info-card p { font-size: 12.5px; color: #d4d4d8; line-height: 1.45; }
    .info-card ul { padding-left: 18px; font-size: 12px; color: #a1a1aa; display: flex; flex-direction: column; gap: 4px; }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .btn {
      border: 1px solid #3f3f46; background: #27272a; color: #f4f4f5;
      padding: 7px 11px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .btn:hover { background: #3f3f46; }
    .btn-primary { background: #0f766e; border-color: #0f766e; color: #fff; }
    .btn-primary:hover { background: #115e59; }
    .mono { font-family: ui-monospace, monospace; font-size: 11.5px; color: #a1a1aa; }
    input[type="range"] { width: 100%; accent-color: #14b8a6; }
    .scene-strip { display: flex; gap: 6px; flex-wrap: wrap; }
    .scene-btn {
      flex: 1; min-width: 110px; text-align: left; border: 1px solid #27272a; background: #09090b;
      color: #a1a1aa; border-radius: 8px; padding: 6px 8px; font-size: 11px; cursor: pointer;
    }
    .scene-btn.active { border-color: #14b8a6; color: #f4f4f5; background: rgba(20,184,166,0.14); }
    select { background: #09090b; color: #f4f4f5; border: 1px solid #3f3f46; border-radius: 8px; padding: 6px 8px; font-size: 12px; }
    @media (max-width: 720px) {
      header { padding: 10px 12px; }
      nav { display: none; }
    }
  </style>
</head>
<body>
  <header>
    <div class="brand">
      <span class="live-dot" id="live-dot"></span>
      <h1>${safeTitle}</h1>
    </div>
    <nav style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
      <select id="theme-select" aria-label="Visual Theme"></select>
      <select id="music-select" aria-label="Background Music"></select>
      <button type="button" class="btn btn-primary" id="export-btn">Export MP4 / WebM</button>
    </nav>
  </header>

  <main class="stage-wrap">
    <canvas id="stage" width="${dims.width}" height="${dims.height}"></canvas>
    <div class="controls">
      <div class="row">
        <div style="display:flex;gap:6px;align-items:center;">
          <button type="button" class="btn btn-primary" id="play-btn">Pause</button>
          <button type="button" class="btn" id="restart-btn">Restart</button>
          <button type="button" class="btn" id="music-btn">Play Music</button>
        </div>
        <span class="mono" id="time-readout">0.0s / 0.0s · LIVE LOOP</span>
      </div>
      <input type="range" id="scrubber" min="0" max="16" step="0.05" value="0" aria-label="Timeline scrubber" />
      <div class="scene-strip" id="scene-strip"></div>
      <div class="mono" id="export-status" style="color:#2dd4bf;"></div>
    </div>
    ${project.summary ? `<section class="info-card"><h2>Topic Brief &amp; Takeaways</h2><p>${project.summary.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>${takeawaysHtml ? `<ul>${takeawaysHtml}</ul>` : ''}</section>` : ''}
    ${d ? `<section class="info-card"><h2>Deep Topic Knowledge Dossier: ${d.category.replace(/&/g, '&amp;')}</h2><p><strong>Overview:</strong> ${d.overview.replace(/&/g, '&amp;')}</p><p style="margin-top:6px;"><strong>Historical Context:</strong> ${d.historicalContext.replace(/&/g, '&amp;')}</p>${dossierMetricsHtml}${dossierPrinciplesHtml}</section>` : ''}
  </main>

  <script>
    (function() {
      var PROJECT = ${serializedProject};
      var THEMES = ${serializedThemes};
      var TRACKS = ${serializedMusic};
      var canvas = document.getElementById('stage');
      var ctx = canvas.getContext('2d');
      var playBtn = document.getElementById('play-btn');
      var restartBtn = document.getElementById('restart-btn');
      var musicBtn = document.getElementById('music-btn');
      var scrubber = document.getElementById('scrubber');
      var timeReadout = document.getElementById('time-readout');
      var sceneStrip = document.getElementById('scene-strip');
      var themeSelect = document.getElementById('theme-select');
      var musicSelect = document.getElementById('music-select');
      var exportBtn = document.getElementById('export-btn');
      var exportStatus = document.getElementById('export-status');

      Object.keys(THEMES).forEach(function(id) {
        var opt = document.createElement('option'); opt.value = id; opt.textContent = THEMES[id].name;
        if (id === PROJECT.styleId) opt.selected = true;
        themeSelect.appendChild(opt);
      });
      themeSelect.addEventListener('change', function() { PROJECT.styleId = themeSelect.value; draw(time); });

      Object.keys(TRACKS).forEach(function(id) {
        var opt = document.createElement('option'); opt.value = id; opt.textContent = TRACKS[id].name;
        if (id === (PROJECT.musicTrackId || 'ambient')) opt.selected = true;
        musicSelect.appendChild(opt);
      });
      var audioStop = null;
      function stopAudio() { if (audioStop) { audioStop(); audioStop = null; } musicBtn.textContent = 'Play Music'; }
      function startAudio(forExport) {
        stopAudio();
        var tr = TRACKS[musicSelect.value];
        if (!tr || !tr.chords || !tr.chords.length) return null;
        try {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          var ac = new AC(), dest = ac.createMediaStreamDestination(), master = ac.createGain();
          master.gain.value = 0.14; master.connect(dest); if (!forExport) master.connect(ac.destination);
          var step = 0, beatMs = Math.round((60 / tr.bpm) * 1000);
          var timer = setInterval(function() {
            if (ac.state === 'suspended') ac.resume().catch(function(){});
            var now = ac.currentTime, bar = Math.floor(step / 4) % tr.chords.length, b = step % 4;
            if (b === 0) {
              tr.chords[bar].forEach(function(f) {
                var o = ac.createOscillator(), g = ac.createGain();
                o.type = tr.padType || 'sine'; o.frequency.value = f;
                g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(0.08, now + 0.12); g.gain.exponentialRampToValueAtTime(0.001, now + beatMs * 0.004);
                o.connect(g); g.connect(master); o.start(now); o.stop(now + beatMs * 0.0041);
              });
            }
            var ao = ac.createOscillator(), ag = ac.createGain();
            ao.type = 'triangle'; ao.frequency.value = tr.chords[bar][b % tr.chords[bar].length] * 2;
            ag.gain.setValueAtTime(0.001, now); ag.gain.linearRampToValueAtTime(0.06, now + 0.02); ag.gain.exponentialRampToValueAtTime(0.001, now + beatMs * 0.0009);
            ao.connect(ag); ag.connect(master); ao.start(now); ao.stop(now + beatMs * 0.001);
            step++;
          }, beatMs);
          audioStop = function() { clearInterval(timer); ac.close().catch(function(){}); };
          if (!forExport) musicBtn.textContent = 'Mute Music';
          return dest.stream;
        } catch (e) { return null; }
      }
      musicBtn.addEventListener('click', function() { if (audioStop) stopAudio(); else startAudio(false); });
      musicSelect.addEventListener('change', function() { if (audioStop) startAudio(false); });

      function totalDur() {
        return Math.max(1, PROJECT.scenes.reduce(function(a, s) { return a + Math.max(1, s.durationSec || 3); }, 0));
      }
      function ease(x) { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 3); }
      function wrap(text, maxW, maxL) {
        var words = String(text || '').split(/\\s+/).filter(Boolean), lines = [], cur = '';
        for (var i = 0; i < words.length; i++) {
          var cand = cur ? cur + ' ' + words[i] : words[i];
          if (ctx.measureText(cand).width > maxW && cur) { lines.push(cur); cur = words[i]; if (lines.length === maxL - 1) break; }
          else cur = cand;
        }
        if (cur && lines.length < maxL) lines.push(cur);
        return lines;
      }
      function resolvePos(t) {
        var tot = totalDur(), c = Math.max(0, Math.min(tot, t)), cur = 0;
        for (var i = 0; i < PROJECT.scenes.length; i++) {
          var d = Math.max(1, PROJECT.scenes[i].durationSec || 3);
          if (c < cur + d || i === PROJECT.scenes.length - 1) return { i: i, s: PROJECT.scenes[i], p: (c - cur) / d, tot: tot };
          cur += d;
        }
        return { i: 0, s: PROJECT.scenes[0], p: 0, tot: tot };
      }
      function draw(t) {
        var W = canvas.width, H = canvas.height, pos = resolvePos(t), minD = Math.min(W, H), padX = Math.round(W * 0.07);
        var th = THEMES[PROJECT.styleId] || THEMES.cosmic;
        var bg = ctx.createLinearGradient(0, 0, W, H); bg.addColorStop(0, th.bgStart); bg.addColorStop(1, th.bgEnd);
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

        ctx.strokeStyle = th.gridColor; ctx.lineWidth = 1;
        var st = 52, dx = (t * 22) % st;
        for (var x = -st; x < W + st; x += st) { ctx.beginPath(); ctx.moveTo(x + dx, 0); ctx.lineTo(x + dx, H); ctx.stroke(); }

        var enter = ease(Math.min(1, pos.p / 0.16)), exit = ease(Math.min(1, (1 - pos.p) / 0.1)), op = Math.min(enter, exit);
        var lay = pos.s.layout || 'hero_split';
        ctx.save(); ctx.globalAlpha = op;
        if (lay === 'stat_spotlight' && pos.s.statValue) {
          ctx.fillStyle = th.primary; ctx.font = '700 18px monospace'; ctx.fillText(String(pos.s.kicker || '').toUpperCase(), padX, H * 0.25);
          ctx.fillStyle = th.accent; ctx.font = '900 ' + Math.round(minD * 0.16) + 'px sans-serif'; ctx.fillText(pos.s.statValue, padX, H * 0.34);
          ctx.fillStyle = th.text; ctx.font = '700 26px sans-serif';
          wrap(pos.s.statLabel || pos.s.title, W * 0.72, 2).forEach(function(ln, idx) { ctx.fillText(ln, padX, H * 0.56 + idx * 34); });
        } else if ((lay === 'fact_cards' || lay === 'timeline_steps') && pos.s.bulletFacts) {
          ctx.fillStyle = th.primary; ctx.font = '700 18px monospace'; ctx.fillText(String(pos.s.kicker || '').toUpperCase(), padX, H * 0.14);
          ctx.fillStyle = th.text; ctx.font = '800 38px sans-serif'; ctx.fillText(pos.s.title, padX, H * 0.2);
          var facts = pos.s.bulletFacts.slice(0, 4), cw = (W - padX * 2 - 20) / 2, ch = H * 0.21;
          facts.forEach(function(f, idx) {
            var cx = padX + (idx % 2) * (cw + 20), cy = H * 0.32 + Math.floor(idx / 2) * (ch + 18);
            ctx.fillStyle = 'rgba(15,23,42,0.52)'; ctx.strokeStyle = th.primary + '55'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 12); ctx.fill(); ctx.stroke();
            ctx.fillStyle = th.accent; ctx.font = '800 20px monospace'; ctx.fillText('0' + (idx + 1), cx + 16, cy + 28);
            ctx.fillStyle = th.text; ctx.font = '600 19px sans-serif';
            wrap(f, cw - 32, 2).forEach(function(ln, li) { ctx.fillText(ln, cx + 16, cy + 60 + li * 26); });
          });
        } else {
          ctx.fillStyle = th.primary; ctx.font = '700 18px monospace'; ctx.fillText(String(pos.s.kicker || '').toUpperCase(), padX, H * 0.3);
          ctx.fillStyle = th.accent; ctx.fillRect(padX, H * 0.35, 96 * enter, 4);
          ctx.fillStyle = th.text; ctx.font = '800 ' + Math.round(minD * 0.07) + 'px sans-serif';
          var yy = H * 0.4; wrap(pos.s.title, W * 0.56, 3).forEach(function(ln) { ctx.fillText(ln, padX, yy); yy += minD * 0.08; });
          ctx.fillStyle = th.muted; ctx.font = '500 22px sans-serif';
          wrap(pos.s.subtitle, W * 0.56, 3).forEach(function(ln) { ctx.fillText(ln, padX, yy + 12); yy += 30; });
          var rx = W * 0.78, ry = H * 0.5, rr = minD * 0.22;
          for (var ring = 1; ring <= 3; ring++) {
            ctx.beginPath(); ctx.strokeStyle = ring === 2 ? th.accent : th.primary; ctx.lineWidth = 2;
            ctx.ellipse(rx, ry, ring * rr * 0.36, ring * rr * 0.2, 0.25 * ring + t * 0.3, 0, Math.PI * 2); ctx.stroke();
          }
        }
        ctx.restore();

        var railW = W - padX * 2, sx = padX;
        PROJECT.scenes.forEach(function(sc, idx) {
          var sw = Math.max(12, ((sc.durationSec || 3) / pos.tot) * railW - 6);
          ctx.fillStyle = th.text + '26'; ctx.fillRect(sx, H - 36, sw, 5);
          var fr = idx < pos.i ? 1 : idx === pos.i ? pos.p : 0;
          if (fr > 0) { ctx.fillStyle = idx === pos.i ? th.accent : th.primary; ctx.fillRect(sx, H - 36, sw * fr, 5); }
          sx += sw + 6;
        });
        scrubber.max = String(pos.tot); scrubber.value = String(t.toFixed(2));
        timeReadout.textContent = t.toFixed(1) + 's / ' + pos.tot.toFixed(1) + 's · ' + (playing ? 'LIVE LOOP' : 'PAUSED');
        Array.prototype.forEach.call(sceneStrip.children, function(btn, idx) { btn.classList.toggle('active', idx === pos.i); });
      }

      var curStart = 0;
      PROJECT.scenes.forEach(function(sc, idx) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'scene-btn';
        var jump = curStart;
        b.innerHTML = '<strong>' + String(idx + 1).padStart(2, '0') + '</strong> · ' + String(sc.title || '').slice(0, 22);
        b.addEventListener('click', function() { time = jump + 0.1; draw(time); });
        sceneStrip.appendChild(b); curStart += Math.max(1, sc.durationSec || 3);
      });

      var playing = true, exporting = false, time = 0.2, last = null, rafId = null;
      var liveDot = document.getElementById('live-dot');
      function updateDot() {
        if (!liveDot) return;
        liveDot.style.animationPlayState = playing ? 'running' : 'paused';
        liveDot.style.background = playing ? '#10b981' : '#71717a';
      }
      function loop(now) {
        if (!playing || exporting) { rafId = null; return; }
        if (last === null) { last = now; draw(time); }
        var elapsedMs = now - last;
        if (elapsedMs >= 32) {
          last = now; time += Math.min(0.1, elapsedMs / 1000);
          if (time >= totalDur()) time = 0;
          draw(time);
        }
        rafId = requestAnimationFrame(loop);
      }
      function startLoop() { if (rafId !== null) return; last = null; rafId = requestAnimationFrame(loop); }
      playBtn.addEventListener('click', function() {
        playing = !playing; playBtn.textContent = playing ? 'Pause' : 'Play'; updateDot();
        if (playing) startLoop(); else { if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; } draw(time); }
      });
      restartBtn.addEventListener('click', function() { time = 0; playing = true; playBtn.textContent = 'Pause'; updateDot(); startLoop(); });
      scrubber.addEventListener('input', function() {
        playing = false; playBtn.textContent = 'Play'; updateDot();
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
        time = Number(scrubber.value); draw(time);
      });
      updateDot(); startLoop();

      exportBtn.addEventListener('click', function() {
        if (exporting || typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
          exportStatus.textContent = 'Open in Video Studio for full HD MP4 & GIF exports.';
          return;
        }
        exporting = true; playing = false; exportBtn.disabled = true;
        var aStream = startAudio(true);
        var vStream = canvas.captureStream(30);
        var tracks = vStream.getVideoTracks().concat(aStream ? aStream.getAudioTracks() : []);
        var stream = new MediaStream(tracks);
        var mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(function(m) { return MediaRecorder.isTypeSupported(m); }) || 'video/webm';
        var ext = mime.indexOf('mp4') !== -1 ? 'mp4' : 'webm';
        var rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4000000 }), chunks = [];
        rec.ondataavailable = function(e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function() {
          stopAudio(); vStream.getTracks().forEach(function(t) { t.stop(); });
          var blob = new Blob(chunks, { type: mime }), url = URL.createObjectURL(blob);
          var a = document.createElement('a'); a.href = url; a.download = 'kestrel-video.' + ext; a.click();
          setTimeout(function() { URL.revokeObjectURL(url); }, 4000);
          exportStatus.textContent = 'Downloaded ' + (blob.size / 1048576).toFixed(2) + ' MB .' + ext.toUpperCase() + ' video!';
          exporting = false; playing = true; exportBtn.disabled = false; updateDot(); startLoop();
        };
        var tot = totalDur(), start = performance.now(); draw(0); rec.start(120);
        function step() {
          var e = (performance.now() - start) / 1000; time = Math.min(tot, e); draw(time);
          exportStatus.textContent = 'Rendering .' + ext.toUpperCase() + ' ' + Math.round((time / tot) * 100) + '%...';
          if (e >= tot) rec.stop(); else requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    })();
  </script>
</body>
</html>`;
}
