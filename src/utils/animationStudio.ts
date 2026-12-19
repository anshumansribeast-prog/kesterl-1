export type AnimationStyleId =
  | 'cosmic'
  | 'cyber'
  | 'blueprint'
  | 'editorial'
  | 'horizon';

export type AnimationAspectRatio = '16:9' | '9:16' | '1:1';

export type AnimationVisualMotif =
  | 'orbit'
  | 'wave'
  | 'grid'
  | 'particles'
  | 'bars'
  | 'burst';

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
  accentOverride?: string;
}

export interface AnimationProject {
  id: string;
  prompt: string;
  title: string;
  styleId: AnimationStyleId;
  aspectRatio: AnimationAspectRatio;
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
    bgStart: '#060913',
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
    description: 'Crisp engineering slate with teal grid & technical vectors',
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
};

export const ASPECT_RATIO_DIMENSIONS: Record<
  AnimationAspectRatio,
  { width: number; height: number; label: string; useCase: string }
> = {
  '16:9': { width: 1280, height: 720, label: '16:9 Landscape', useCase: 'YouTube, Docs & Demos' },
  '9:16': { width: 720, height: 1280, label: '9:16 Vertical', useCase: 'Shorts, Reels & Stories' },
  '1:1': { width: 960, height: 960, label: '1:1 Square', useCase: 'LinkedIn & Feeds' },
};

const MOTIF_CYCLE: AnimationVisualMotif[] = [
  'orbit',
  'wave',
  'grid',
  'bars',
  'particles',
  'burst',
];

export function inferStyleFromPrompt(prompt: string): AnimationStyleId {
  const q = prompt.toLowerCase();
  if (/\b(space|galaxy|star|black hole|planet|cosmos|universe|astronomy|nebula)\b|(अंतरिक्ष|ग्रह|तारे)/i.test(q)) {
    return 'cosmic';
  }
  if (/\b(cmms|maintenance|factory|software|system|architecture|api|database|engineering|blueprint|saas|cloud|app)\b|(सिस्टम|सॉफ्टवेयर)/i.test(q)) {
    return 'blueprint';
  }
  if (/\b(ai|neural|cyber|code|algorithm|data|crypto|speed|pulse)\b|(एआई|कोड)/i.test(q)) {
    return 'cyber';
  }
  if (/\b(sunset|sunrise|story|launch|brand|music|energy|warm|passion|fitness|fire)\b|(कहानी)/i.test(q)) {
    return 'horizon';
  }
  return 'editorial';
}

export function detectAnimatedVideoIntent(query: string): boolean {
  const q = query.toLowerCase().trim();
  if (!q) return false;
  const hasVideoWord =
    /\b(animated\s*video|animation\s*video|motion\s*graphic|motion\s*video|explainer\s*video|video\s*animation|animate\s*this|animated\s*clip|animated\s*explainer|short\s*animation|video\s*storyboard|create\s*video|make\s*video|generate\s*video|build\s*video|webm\s*video|cartoon\s*video)\b/i.test(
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
    /\b(video|animation|reel|short|clip|trailer|intro|promo|storyboard)\b|(वीडियो|एनीमेशन|एनिमेशन)/i.test(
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
  const safeScenes = scenes.length > 0 ? scenes : buildDeterministicStoryboard('Kestrel Motion Story').scenes;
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
    'explain', 'show', 'how', 'why', 'what', 'to', 'of', 'in', 'on', 'by', 'is', 'are',
  ]);
  const words = prompt
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !stop.has(w.toLowerCase()));
  return Array.from(new Set(words)).slice(0, 6);
}

function titleCase(text: string): string {
  const acronyms = new Set(['AI', 'API', 'CMMS', 'ERP', 'CRM', 'HRMS', 'HMS', 'POS', 'RAG', 'SQL', 'LLM', 'DAG', 'UI', 'UX', 'CSV', 'SKU', 'KPI']);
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

export function buildDeterministicStoryboard(
  prompt: string,
  options?: {
    styleId?: AnimationStyleId;
    aspectRatio?: AnimationAspectRatio;
    sceneCount?: number;
  },
): AnimationProject {
  const cleanPrompt = prompt.trim() || 'How Autonomous AI Agents Collaborate';
  const styleId = options?.styleId ?? inferStyleFromPrompt(cleanPrompt);
  const aspectRatio = options?.aspectRatio ?? '16:9';
  const desiredCount = Math.max(3, Math.min(6, options?.sceneCount ?? 4));
  const theme = ANIMATION_THEMES[styleId];
  const keywords = extractKeywordsForStoryboard(cleanPrompt);
  const shortTitle =
    cleanPrompt.length <= 44
      ? titleCase(cleanPrompt)
      : `${titleCase(cleanPrompt.split(/\s+/).slice(0, 6).join(' '))}`;

  const isHindi = /[\u0900-\u097F]/.test(cleanPrompt);
  const k1 = keywords[0] ? titleCase(keywords[0]) : 'Core Concept';
  const k2 = keywords[1] ? titleCase(keywords[1]) : 'Key System';
  const k3 = keywords[2] ? titleCase(keywords[2]) : 'Workflow';

  const templateScenes: AnimationScene[] = isHindi
    ? [
        {
          id: 'scene-1',
          kicker: 'अध्याय 01 · परिचय',
          title: cleanPrompt.slice(0, 56),
          subtitle: 'मुख्य विचार और कहानी की शुरुआत एक स्पष्ट दृश्य के साथ।',
          durationSec: 3.5,
          motif: theme.defaultMotif,
          transition: 'fade',
        },
        {
          id: 'scene-2',
          kicker: 'अध्याय 02 · संरचना',
          title: `${k1} कैसे काम करता है`,
          subtitle: `${k2} और वास्तविक प्रक्रिया के बीच मुख्य संबंध समझें।`,
          durationSec: 4,
          motif: 'grid',
          transition: 'slide',
        },
        {
          id: 'scene-3',
          kicker: 'अध्याय 03 · गति और प्रभाव',
          title: `${k3} के प्रमुख चरण`,
          subtitle: 'डेटा, तर्क और क्रियाओं का सुचारू एनीमेशन प्रवाह।',
          durationSec: 4,
          motif: 'wave',
          transition: 'zoom',
        },
        {
          id: 'scene-4',
          kicker: 'निष्कर्ष',
          title: 'आगे कदम बढ़ाएं',
          subtitle: 'केस्टरल स्टूडियो से तुरंत शेयर करने योग्य वीडियो तैयार।',
          durationSec: 3.5,
          motif: 'burst',
          transition: 'fade',
        },
      ]
    : [
        {
          id: 'scene-1',
          kicker: 'Opening Hook',
          title: shortTitle,
          subtitle: `Visualizing ${cleanPrompt.toLowerCase().slice(0, 72)} in motion.`,
          durationSec: 3.5,
          motif: theme.defaultMotif,
          transition: 'fade',
        },
        {
          id: 'scene-2',
          kicker: 'Core Architecture',
          title: `Inside ${k1}`,
          subtitle: `How ${k1.toLowerCase()} connects with ${k2.toLowerCase()} to drive measurable outcomes.`,
          durationSec: 4,
          motif: MOTIF_CYCLE[(MOTIF_CYCLE.indexOf(theme.defaultMotif) + 2) % MOTIF_CYCLE.length],
          transition: 'slide',
        },
        {
          id: 'scene-3',
          kicker: 'Key Motion',
          title: `${k2} & ${k3} in Action`,
          subtitle: `Real-time signals move cleanly across each phase of the system.`,
          durationSec: 4,
          motif: MOTIF_CYCLE[(MOTIF_CYCLE.indexOf(theme.defaultMotif) + 1) % MOTIF_CYCLE.length],
          transition: 'zoom',
        },
        {
          id: 'scene-4',
          kicker: 'Data & Impact',
          title: 'Clarity at Scale',
          subtitle: `Turning complex ideas into clear, shareable visual storytelling.`,
          durationSec: 3.5,
          motif: 'bars',
          transition: 'slide',
        },
        {
          id: 'scene-5',
          kicker: 'Next Step',
          title: 'Built with Kestrel Studio',
          subtitle: `Export in HD WebM and share everywhere — zero external lock-in.`,
          durationSec: 3.5,
          motif: 'burst',
          transition: 'fade',
        },
      ];

  const scenes = templateScenes.slice(0, desiredCount).map((s, idx) => ({
    ...s,
    id: `scene-${idx + 1}`,
  }));

  return {
    id: `proj-${Date.now().toString(36)}`,
    prompt: cleanPrompt,
    title: shortTitle,
    styleId,
    aspectRatio,
    fps: 30,
    audioEnabled: true,
    scenes,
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

  ctx.beginPath();
  ctx.arc(0, 0, outerR * 0.14, 0, Math.PI * 2);
  ctx.fillStyle = stroke;
  ctx.fill();
  ctx.restore();
}

function drawMotif(
  ctx: CanvasRenderingContext2D,
  motif: AnimationVisualMotif,
  theme: AnimationTheme,
  width: number,
  height: number,
  t: number,
  localProgress: number,
): void {
  const minDim = Math.min(width, height);
  const isPortrait = height > width;
  const cx = isPortrait ? width * 0.5 : width * 0.73;
  const cy = isPortrait ? height * 0.29 : height * 0.5;
  const radius = minDim * (isPortrait ? 0.24 : 0.29);

  ctx.save();

  if (motif === 'orbit') {
    // Twinkling starfield around orbital core
    for (let s = 0; s < 26; s++) {
      const ang = s * 2.39996 + t * 0.06;
      const dist = radius * (0.55 + ((s * 29) % 100) / 110);
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.5 + s));
      ctx.globalAlpha = twinkle * 0.8;
      ctx.fillStyle = s % 4 === 0 ? theme.accent : theme.text;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.72, (s % 3) + 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (let ring = 1; ring <= 4; ring++) {
      const r = radius * (ring * 0.26 + 0.16);
      const tilt = Math.sin(t * 0.35) * 0.16 + ring * 0.24;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.strokeStyle = ring % 2 === 0 ? `${theme.primary}66` : `${theme.secondary}4d`;
      ctx.lineWidth = ring === 3 ? 2.4 : 1.5;
      ctx.ellipse(0, 0, r, r * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Glowing trailing arc
      const angle = t * (1.25 / Math.sqrt(ring)) + ring * 1.4;
      ctx.beginPath();
      ctx.strokeStyle = ring === 2 ? theme.accent : theme.primary;
      ctx.lineWidth = 3.2;
      ctx.ellipse(0, 0, r, r * 0.56, 0, angle - 0.9, angle);
      ctx.stroke();

      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r * 0.56;
      const planetGlow = ctx.createRadialGradient(px, py, 1, px, py, 18);
      planetGlow.addColorStop(0, ring === 2 ? theme.accent : theme.primary);
      planetGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = planetGlow;
      ctx.beginPath();
      ctx.arc(px, py, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.fillStyle = ring === 2 ? theme.accent : '#ffffff';
      ctx.arc(px, py, ring === 2 ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const corePulse = 1 + Math.sin(t * 3.2) * 0.08;
    const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius * 0.45 * corePulse);
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.22, `${theme.accent}ee`);
    coreGrad.addColorStop(0.55, `${theme.primary}88`);
    coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.45 * corePulse, 0, Math.PI * 2);
    ctx.fill();
  } else if (motif === 'wave') {
    for (let w = 0; w < 5; w++) {
      ctx.beginPath();
      ctx.strokeStyle =
        w === 0 ? theme.primary : w === 1 ? theme.secondary : `${theme.accent}88`;
      ctx.lineWidth = w === 0 ? 3.8 : 2;
      ctx.globalAlpha = 0.95 - w * 0.14;
      const span = width * 0.92;
      const startX = width * 0.04;
      const baseY = isPortrait ? height * 0.31 : height * 0.56;
      for (let x = 0; x <= span; x += 10) {
        const norm = x / span;
        const env = Math.sin(norm * Math.PI);
        const y =
          baseY +
          Math.sin(norm * 9 + t * (3.1 + w * 0.45) + w * 0.85) *
            (minDim * 0.12) *
            env +
          Math.cos(norm * 18 - t * 2.1 + w) * (minDim * 0.025) * env +
          (w - 2) * 18;
        if (x === 0) ctx.moveTo(startX + x, y);
        else ctx.lineTo(startX + x, y);
      }
      ctx.stroke();
    }
    // Travelling signal dot along primary wave
    ctx.globalAlpha = 1;
    for (let d = 0; d < 3; d++) {
      const norm = ((t * 0.34 + d * 0.33) % 1);
      const sx = width * 0.04 + norm * width * 0.92;
      const env = Math.sin(norm * Math.PI);
      const sy =
        (isPortrait ? height * 0.31 : height * 0.56) +
        Math.sin(norm * 9 + t * 3.1) * (minDim * 0.12) * env -
        36;
      ctx.beginPath();
      ctx.fillStyle = theme.accent;
      ctx.arc(sx, sy, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (motif === 'grid') {
    // Interlocking rotating mechanical gears + live sensor sweep ring
    const g1r = radius * 0.56;
    const g2r = radius * 0.38;
    const g3r = radius * 0.28;
    const g1x = cx - radius * 0.22;
    const g1y = cy + radius * 0.08;
    const g2x = g1x + g1r + g2r - 6;
    const g2y = g1y - g2r * 0.72;
    const g3x = g1x + g1r * 0.75;
    const g3y = g1y + g1r * 0.85;

    // Radar sweep ring
    const pulseR = radius * (0.45 + ((t * 0.55) % 1) * 0.85);
    const pulseAlpha = Math.max(0, 1 - ((t * 0.55) % 1));
    ctx.beginPath();
    ctx.strokeStyle = theme.primary;
    ctx.globalAlpha = pulseAlpha * 0.45;
    ctx.lineWidth = 2.2;
    ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    drawGear(ctx, g1x, g1y, g1r, 12, t * 0.85, theme.primary, `${theme.primary}26`);
    drawGear(ctx, g2x, g2y, g2r, 8, -t * (0.85 * 1.5) + 0.3, theme.accent, `${theme.accent}2a`);
    drawGear(ctx, g3x, g3y, g3r, 7, -t * (0.85 * 1.7) + 0.5, theme.secondary, `${theme.secondary}26`);

    // Live floating status chips positioned cleanly outside gear teeth
    const chips = [
      { label: 'MTBF', val: `${Math.round(310 + Math.sin(t * 1.4) * 14)}h`, x: cx - radius * 1.02, y: cy - radius * 0.94 },
      { label: 'UPTIME', val: `${(98.2 + Math.cos(t * 1.1) * 0.6).toFixed(1)}%`, x: cx + radius * 0.34, y: cy + radius * 0.86 },
    ];
    for (const chip of chips) {
      ctx.fillStyle = 'rgba(0,0,0,0.52)';
      ctx.strokeStyle = `${theme.primary}88`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(chip.x, chip.y, 122, 42, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = theme.muted;
      ctx.font = `700 10px "JetBrains Mono", monospace`;
      ctx.textBaseline = 'top';
      ctx.fillText(chip.label, chip.x + 12, chip.y + 8);
      ctx.fillStyle = theme.accent;
      ctx.font = `800 14px "JetBrains Mono", monospace`;
      ctx.fillText(chip.val, chip.x + 12, chip.y + 22);
    }
  } else if (motif === 'bars') {
    const barCount = 8;
    const barGap = minDim * 0.022;
    const totalW = minDim * (isPortrait ? 0.72 : 0.46);
    const barW = (totalW - barGap * (barCount - 1)) / barCount;
    const baseY = cy + radius * 0.66;
    const startX = cx - totalW / 2;
    const growth = easeOutCubic(Math.min(1, localProgress * 2.4));

    // Horizontal reference lines
    ctx.strokeStyle = `${theme.text}22`;
    ctx.lineWidth = 1;
    for (let l = 0; l < 4; l++) {
      const ly = baseY - (radius * 1.25 * l) / 3;
      ctx.beginPath();
      ctx.moveTo(startX - 10, ly);
      ctx.lineTo(startX + totalW + 10, ly);
      ctx.stroke();
    }

    for (let i = 0; i < barCount; i++) {
      const seed = Math.sin(i * 1.7 + 0.5) * 0.5 + 0.5;
      const pulse = Math.sin(t * 2.8 + i * 0.65) * 0.14;
      const ratio = Math.max(0.18, Math.min(1, (0.32 + seed * 0.56 + pulse) * growth));
      const h = radius * 1.28 * ratio;
      const x = startX + i * (barW + barGap);
      const grad = ctx.createLinearGradient(x, baseY - h, x, baseY);
      grad.addColorStop(0, i === barCount - 2 ? theme.accent : theme.primary);
      grad.addColorStop(1, `${theme.secondary}33`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x, baseY - h, barW, h, 8);
      ctx.fill();

      // Animated live numeric readout on top of bar
      ctx.fillStyle = theme.text;
      ctx.font = `700 11px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${Math.round(ratio * 100)}`, x + barW / 2, baseY - h - 6);
    }
    ctx.textAlign = 'left';
  } else if (motif === 'burst') {
    // Expanding shockwaves
    for (let ring = 0; ring < 3; ring++) {
      const phase = ((t * 0.65 + ring * 0.33) % 1);
      ctx.beginPath();
      ctx.strokeStyle = ring === 0 ? theme.accent : theme.primary;
      ctx.globalAlpha = (1 - phase) * 0.7;
      ctx.lineWidth = 3;
      ctx.arc(cx, cy, radius * (0.22 + phase * 1.05), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const rays = 28;
    const expand = 0.55 + easeOutCubic(Math.min(1, localProgress * 1.8)) * 0.65;
    for (let i = 0; i < rays; i++) {
      const angle = (i / rays) * Math.PI * 2 + t * 0.55;
      const inner = radius * 0.2;
      const outer = radius * (0.72 + Math.sin(t * 3.1 + i * 1.9) * 0.26) * expand;
      ctx.beginPath();
      ctx.strokeStyle =
        i % 4 === 0 ? theme.accent : i % 2 === 0 ? theme.primary : theme.secondary;
      ctx.lineWidth = i % 4 === 0 ? 4.2 : 2.2;
      ctx.globalAlpha = 0.85;
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.fillStyle = theme.accent;
    ctx.arc(cx, cy, minDim * 0.052, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Neural constellation with glowing firing data packets
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + t * (0.28 + (i % 3) * 0.1);
      const dist = radius * (0.34 + ((i * 37) % 100) / 145);
      pts.push({
        x: cx + Math.cos(a) * dist,
        y: cy + Math.sin(a * 1.15 + i) * dist * 0.86,
      });
    }
    ctx.strokeStyle = `${theme.primary}55`;
    ctx.lineWidth = 1.6;
    const edges: Array<[number, number]> = [];
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[i].x - pts[j].x;
        const dy = pts[i].y - pts[j].y;
        if (dx * dx + dy * dy < (radius * 0.68) ** 2) {
          edges.push([i, j]);
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[j].x, pts[j].y);
          ctx.stroke();
        }
      }
    }
    // Data packets firing along edges
    for (let k = 0; k < Math.min(edges.length, 10); k++) {
      const [aIdx, bIdx] = edges[k];
      const u = (t * 0.9 + k * 0.27) % 1;
      const px = pts[aIdx].x + (pts[bIdx].x - pts[aIdx].x) * u;
      const py = pts[aIdx].y + (pts[bIdx].y - pts[aIdx].y) * u;
      ctx.beginPath();
      ctx.fillStyle = theme.accent;
      ctx.arc(px, py, 3.8, 0, Math.PI * 2);
      ctx.fill();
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
  const minDim = Math.min(width, height);
  const isPortrait = height > width;

  // 1. Background gradient with subtle animated sheen
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, theme.bgStart);
  bg.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Sweeping cinematic light beam
  const beamX = ((timeSec * 140) % (width + 420)) - 210;
  const beamGrad = ctx.createLinearGradient(beamX - 180, 0, beamX + 180, height);
  beamGrad.addColorStop(0, 'rgba(255,255,255,0)');
  beamGrad.addColorStop(0.5, `${theme.primary}14`);
  beamGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = beamGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Drifting architectural grid background
  ctx.save();
  ctx.strokeStyle = theme.gridColor;
  ctx.lineWidth = 1;
  const step = Math.max(44, Math.round(minDim / 14));
  const driftX = (timeSec * 22) % step;
  const driftY = (timeSec * 12) % step;
  for (let x = -step; x < width + step; x += step) {
    ctx.beginPath();
    ctx.moveTo(x + driftX, 0);
    ctx.lineTo(x + driftX, height);
    ctx.stroke();
  }
  for (let y = -step; y < height + step; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y + driftY);
    ctx.lineTo(width, y + driftY);
    ctx.stroke();
  }
  ctx.restore();

  // 3. Ambient floating bokeh dust particles (continuous life on every frame)
  ctx.save();
  for (let p = 0; p < 28; p++) {
    const px = ((p * 173.3 + timeSec * (24 + (p % 5) * 9)) % (width + 40)) - 20;
    const py = ((p * 97.7 + Math.sin(timeSec * 1.4 + p) * 28 + height) % height);
    const pr = 1.6 + (p % 4) * 1.1;
    ctx.globalAlpha = 0.22 + (p % 3) * 0.14;
    ctx.fillStyle = p % 3 === 0 ? theme.accent : theme.primary;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 4. Soft ambient radial halo following gentle breathing motion
  const haloX = width * (isPortrait ? 0.5 : 0.72) + Math.sin(timeSec * 0.9) * 18;
  const haloY = height * (isPortrait ? 0.28 : 0.5) + Math.cos(timeSec * 0.7) * 14;
  const glow = ctx.createRadialGradient(haloX, haloY, 10, haloX, haloY, minDim * 0.68);
  glow.addColorStop(0, `${theme.primary}34`);
  glow.addColorStop(0.55, `${theme.secondary}16`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 5. Transition envelope + Ken Burns subtle drift
  const enter = easeOutCubic(Math.min(1, localProgress / 0.16));
  const exit = easeOutCubic(Math.min(1, (1 - localProgress) / 0.11));
  const opacity = Math.min(enter, exit);
  const shiftX = scene.transition === 'slide' ? (1 - enter) * 56 - (1 - exit) * 32 : 0;
  const kenBurns = 1 + localProgress * 0.035;
  const scale = scene.transition === 'zoom' ? (0.93 + enter * 0.07) * kenBurns : kenBurns;

  // 6. Procedural visual motif
  ctx.save();
  ctx.globalAlpha = Math.max(0.18, opacity);
  drawMotif(ctx, scene.motif, theme, width, height, timeSec, localProgress);
  ctx.restore();

  // 7. Kinetic Typography panel
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(shiftX, 0);
  ctx.translate(width * 0.35, height * 0.5);
  ctx.scale(scale, scale);
  ctx.translate(-width * 0.35, -height * 0.5);

  const padX = Math.round(width * 0.075);
  const textMaxW = isPortrait ? width - padX * 2 : width * 0.49;
  const anchorY = isPortrait ? height * 0.56 : height * 0.34;

  // Kicker line with pulsing dot
  const kickerSize = Math.max(15, Math.round(minDim * 0.024));
  ctx.font = `700 ${kickerSize}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.fillStyle = scene.accentOverride || theme.primary;
  ctx.textBaseline = 'top';
  const dotPulse = 0.65 + 0.35 * Math.sin(timeSec * 6);
  ctx.globalAlpha = opacity * dotPulse;
  ctx.beginPath();
  ctx.arc(padX + 5, anchorY + kickerSize * 0.45, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = opacity;
  ctx.fillText(scene.kicker.toUpperCase(), padX + 18, anchorY);

  // Animated accent bar sweep
  const barY = anchorY + kickerSize + 12;
  ctx.fillStyle = theme.accent;
  ctx.fillRect(padX, barY, Math.max(36, Math.round(minDim * 0.13 * enter)), 4);

  // Kinetic word-by-word title entrance
  const titleSize = Math.max(30, Math.round(minDim * (isPortrait ? 0.072 : 0.074)));
  ctx.font = `800 ${titleSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
  ctx.fillStyle = theme.text;
  const titleLines = wrapCanvasText(ctx, scene.title, textMaxW, 3);
  const lineHeight = titleSize * 1.14;
  let y = barY + 26;
  const totalWords = titleLines.join(' ').split(/\s+/).filter(Boolean).length || 1;
  let wordCounter = 0;

  for (const line of titleLines) {
    const words = line.split(/\s+/).filter(Boolean);
    let cursorX = padX;
    for (const w of words) {
      const revealStart = (wordCounter / Math.max(1, totalWords)) * 0.18;
      const wProg = easeOutCubic(Math.min(1, Math.max(0, (localProgress - revealStart) / 0.16)));
      ctx.save();
      ctx.globalAlpha = opacity * wProg;
      ctx.translate(0, (1 - wProg) * 18);
      ctx.fillText(w, cursorX, y);
      ctx.restore();
      cursorX += ctx.measureText(w + ' ').width;
      wordCounter++;
    }
    y += lineHeight;
  }

  // Subtitle staggered fade-up
  const subProg = easeOutCubic(Math.min(1, Math.max(0, (localProgress - 0.14) / 0.22)));
  const subSize = Math.max(18, Math.round(minDim * (isPortrait ? 0.036 : 0.031)));
  ctx.font = `500 ${subSize}px "DM Sans", -apple-system, sans-serif`;
  ctx.fillStyle = theme.muted;
  const subLines = wrapCanvasText(ctx, scene.subtitle, textMaxW, 3);
  y += 14 + (1 - subProg) * 14;
  ctx.globalAlpha = opacity * subProg;
  for (const line of subLines) {
    ctx.fillText(line, padX, y);
    y += subSize * 1.38;
  }
  ctx.restore();

  // 8. Brand watermark, scene counter & segmented chapter progress rail
  const topY = Math.round(height * 0.055);
  const footY = height - Math.round(height * 0.065);
  ctx.save();
  ctx.font = `700 ${Math.max(13, Math.round(minDim * 0.02))}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.fillStyle = `${theme.text}cc`;
  ctx.textBaseline = 'middle';
  ctx.fillText('KESTREL MOTION STUDIO', padX, topY);

  const counterText = `${String(sceneIndex + 1).padStart(2, '0')} / ${String(project.scenes.length).padStart(2, '0')}`;
  const counterW = ctx.measureText(counterText).width;
  ctx.fillStyle = theme.muted;
  ctx.fillText(counterText, width - padX - counterW, topY);

  // Segmented timeline bar (one bar per scene)
  const railW = width - padX * 2;
  const segGap = 6;
  const totalDur = getTotalDurationSec(project.scenes);
  let segX = padX;
  for (let i = 0; i < project.scenes.length; i++) {
    const segW = Math.max(
      10,
      (project.scenes[i].durationSec / totalDur) * railW - segGap,
    );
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
  const safeTitle = (project.title || 'Kestrel Animated Video')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const serializedProject = JSON.stringify(project).replace(/</g, '\\u003c');
  const serializedThemes = JSON.stringify(ANIMATION_THEMES).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="en" data-kestrel-artifact="video">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Kestrel Motion Video</title>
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
      flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 14px; gap: 12px;
    }
    canvas {
      width: 100%; max-width: 920px; aspect-ratio: 16 / 9;
      border-radius: 12px; background: #000; box-shadow: 0 24px 60px rgba(0,0,0,0.55);
      border: 1px solid #27272a;
    }
    .controls {
      width: 100%; max-width: 920px; background: #18181b; border: 1px solid #27272a;
      border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px;
    }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .btn {
      border: 1px solid #3f3f46; background: #27272a; color: #f4f4f5;
      padding: 7px 12px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .btn:hover { background: #3f3f46; }
    .btn-primary { background: #0f766e; border-color: #0f766e; color: #fff; }
    .btn-primary:hover { background: #115e59; }
    .mono { font-family: ui-monospace, monospace; font-size: 12px; color: #a1a1aa; }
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
    <nav style="display:flex;gap:8px;align-items:center;">
      <select id="theme-select" aria-label="Visual Theme"></select>
      <button type="button" class="btn btn-primary" id="export-btn">Export .webm</button>
    </nav>
  </header>

  <main class="stage-wrap">
    <canvas id="stage" width="1280" height="720"></canvas>
    <div class="controls">
      <div class="row">
        <div style="display:flex;gap:6px;align-items:center;">
          <button type="button" class="btn btn-primary" id="play-btn">Pause</button>
          <button type="button" class="btn" id="restart-btn">Restart</button>
        </div>
        <span class="mono" id="time-readout">0.0s / 0.0s · LIVE</span>
      </div>
      <input type="range" id="scrubber" min="0" max="15" step="0.05" value="0" aria-label="Timeline scrubber" />
      <div class="scene-strip" id="scene-strip"></div>
      <div class="mono" id="export-status" style="color:#2dd4bf;"></div>
    </div>
  </main>

  <script>
    (function() {
      var PROJECT = ${serializedProject};
      var THEMES = ${serializedThemes};
      var canvas = document.getElementById('stage');
      var ctx = canvas.getContext('2d');
      var playBtn = document.getElementById('play-btn');
      var restartBtn = document.getElementById('restart-btn');
      var scrubber = document.getElementById('scrubber');
      var timeReadout = document.getElementById('time-readout');
      var sceneStrip = document.getElementById('scene-strip');
      var themeSelect = document.getElementById('theme-select');
      var exportBtn = document.getElementById('export-btn');
      var exportStatus = document.getElementById('export-status');

      Object.keys(THEMES).forEach(function(id) {
        var opt = document.createElement('option');
        opt.value = id;
        opt.textContent = THEMES[id].name;
        if (id === PROJECT.styleId) opt.selected = true;
        themeSelect.appendChild(opt);
      });
      themeSelect.addEventListener('change', function() { PROJECT.styleId = themeSelect.value; });

      function totalDur() {
        return Math.max(1, PROJECT.scenes.reduce(function(a, s) { return a + Math.max(1, s.durationSec || 3); }, 0));
      }
      function easeOutCubic(x) { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 3); }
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
      function drawGear(cx, cy, r, teeth, ang, stroke, fill) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang); ctx.beginPath();
        var ir = r * 0.78, step = Math.PI * 2 / teeth;
        for (var i = 0; i < teeth; i++) {
          var a = i * step;
          if (i === 0) ctx.moveTo(Math.cos(a) * ir, Math.sin(a) * ir);
          else ctx.lineTo(Math.cos(a) * ir, Math.sin(a) * ir);
          ctx.lineTo(Math.cos(a + step * 0.25) * r, Math.sin(a + step * 0.25) * r);
          ctx.lineTo(Math.cos(a + step * 0.5) * r, Math.sin(a + step * 0.5) * r);
          ctx.lineTo(Math.cos(a + step * 0.75) * ir, Math.sin(a + step * 0.75) * ir);
        }
        ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = stroke; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      function draw(t) {
        var W = canvas.width, H = canvas.height, pos = resolvePos(t);
        var th = THEMES[PROJECT.styleId] || THEMES.cosmic;
        var bg = ctx.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, th.bgStart); bg.addColorStop(1, th.bgEnd);
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

        // Ambient light beam & drifting grid
        var bx = ((t * 150) % (W + 400)) - 200;
        var bGrad = ctx.createLinearGradient(bx - 160, 0, bx + 160, H);
        bGrad.addColorStop(0, 'rgba(255,255,255,0)'); bGrad.addColorStop(0.5, th.primary + '1a'); bGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = bGrad; ctx.fillRect(0, 0, W, H);

        ctx.strokeStyle = th.gridColor; ctx.lineWidth = 1;
        var st = 52, dx = (t * 24) % st, dy = (t * 12) % st;
        for (var x = -st; x < W + st; x += st) { ctx.beginPath(); ctx.moveTo(x + dx, 0); ctx.lineTo(x + dx, H); ctx.stroke(); }
        for (var y = -st; y < H + st; y += st) { ctx.beginPath(); ctx.moveTo(0, y + dy); ctx.lineTo(W, y + dy); ctx.stroke(); }

        for (var p = 0; p < 24; p++) {
          var px = ((p * 173 + t * (26 + (p % 5) * 9)) % (W + 40)) - 20;
          var py = ((p * 97 + Math.sin(t * 1.4 + p) * 28 + H) % H);
          ctx.globalAlpha = 0.25 + (p % 3) * 0.14;
          ctx.fillStyle = p % 3 === 0 ? th.accent : th.primary;
          ctx.beginPath(); ctx.arc(px, py, 2 + (p % 3), 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;

        var enter = easeOutCubic(Math.min(1, pos.p / 0.16));
        var exit = easeOutCubic(Math.min(1, (1 - pos.p) / 0.11));
        var op = Math.min(enter, exit);
        var cx = W * 0.73, cy = H * 0.5, R = 210;

        ctx.save(); ctx.globalAlpha = Math.max(0.2, op);
        if (pos.s.motif === 'grid') {
          drawGear(cx - 46, cy + 16, 118, 12, t * 0.9, th.primary, th.primary + '26');
          drawGear(cx + 124, cy - 38, 78, 8, -t * 1.35, th.accent, th.accent + '2a');
          drawGear(cx + 40, cy + 132, 58, 7, -t * 1.55, th.secondary, th.secondary + '26');
        } else if (pos.s.motif === 'wave') {
          for (var w = 0; w < 5; w++) {
            ctx.beginPath(); ctx.strokeStyle = w === 0 ? th.primary : w === 1 ? th.secondary : th.accent;
            ctx.lineWidth = w === 0 ? 4 : 2; ctx.globalAlpha = 0.9 - w * 0.14;
            for (var wx = 0; wx <= W * 0.92; wx += 12) {
              var n = wx / (W * 0.92), env = Math.sin(n * Math.PI);
              var wy = H * 0.54 + Math.sin(n * 9 + t * (3.2 + w * 0.4) + w) * 90 * env + (w - 2) * 18;
              if (wx === 0) ctx.moveTo(W * 0.04 + wx, wy); else ctx.lineTo(W * 0.04 + wx, wy);
            }
            ctx.stroke();
          }
        } else if (pos.s.motif === 'bars') {
          for (var b = 0; b < 8; b++) {
            var bh = 40 + (Math.sin(b * 1.7) * 0.5 + 0.5) * 170 * (0.85 + Math.sin(t * 2.8 + b) * 0.18) * enter;
            var bx2 = cx - 180 + b * 46;
            ctx.fillStyle = b === 6 ? th.accent : th.primary;
            ctx.beginPath(); ctx.roundRect(bx2, cy + 140 - bh, 34, bh, 6); ctx.fill();
          }
        } else if (pos.s.motif === 'burst') {
          for (var r = 0; r < 24; r++) {
            var a = (r / 24) * Math.PI * 2 + t * 0.6;
            var out = R * (0.65 + Math.sin(t * 3 + r * 1.9) * 0.28);
            ctx.beginPath(); ctx.strokeStyle = r % 3 === 0 ? th.accent : th.primary; ctx.lineWidth = 3;
            ctx.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40);
            ctx.lineTo(cx + Math.cos(a) * out, cy + Math.sin(a) * out); ctx.stroke();
          }
        } else {
          for (var ring = 1; ring <= 4; ring++) {
            var rr = ring * 52;
            ctx.beginPath(); ctx.strokeStyle = ring % 2 === 0 ? th.primary + '77' : th.secondary + '55';
            ctx.lineWidth = 2; ctx.ellipse(cx, cy, rr, rr * 0.56, 0.25 * ring, 0, Math.PI * 2); ctx.stroke();
            var ang = t * (1.4 / Math.sqrt(ring)) + ring;
            ctx.beginPath(); ctx.fillStyle = ring === 2 ? th.accent : th.primary;
            ctx.arc(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr * 0.56, 7, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.restore();

        // Typography
        ctx.save(); ctx.globalAlpha = op;
        var padX = 96;
        ctx.fillStyle = th.primary; ctx.font = '700 18px ui-monospace, monospace'; ctx.textBaseline = 'top';
        ctx.fillText(String(pos.s.kicker || '').toUpperCase(), padX, 240);
        ctx.fillStyle = th.accent; ctx.fillRect(padX, 270, 96 * enter, 4);
        ctx.fillStyle = th.text; ctx.font = '800 54px -apple-system, sans-serif';
        var lines = wrap(pos.s.title, 620, 3), yy = 294;
        lines.forEach(function(ln) { ctx.fillText(ln, padX, yy); yy += 62; });
        ctx.fillStyle = th.muted; ctx.font = '500 22px -apple-system, sans-serif';
        wrap(pos.s.subtitle, 600, 3).forEach(function(ln) { ctx.fillText(ln, padX, yy + 10); yy += 32; });
        ctx.restore();

        // Segmented chapter rail
        var railW = W - 192, sx = 96;
        PROJECT.scenes.forEach(function(sc, idx) {
          var sw = Math.max(12, ((sc.durationSec || 3) / pos.tot) * railW - 6);
          ctx.fillStyle = th.text + '26'; ctx.fillRect(sx, H - 44, sw, 5);
          var fr = idx < pos.i ? 1 : idx === pos.i ? pos.p : 0;
          if (fr > 0) { ctx.fillStyle = idx === pos.i ? th.accent : th.primary; ctx.fillRect(sx, H - 44, sw * fr, 5); }
          sx += sw + 6;
        });

        scrubber.max = String(pos.tot);
        scrubber.value = String(t.toFixed(2));
        timeReadout.textContent = t.toFixed(1) + 's / ' + pos.tot.toFixed(1) + 's · ' + (playing ? 'LIVE LOOP' : 'PAUSED');
        Array.prototype.forEach.call(sceneStrip.children, function(btn, idx) {
          btn.classList.toggle('active', idx === pos.i);
        });
      }

      var curStart = 0;
      PROJECT.scenes.forEach(function(sc, idx) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'scene-btn';
        var jump = curStart;
        b.innerHTML = '<strong>' + String(idx + 1).padStart(2, '0') + '</strong> · ' + String(sc.title || '').slice(0, 22);
        b.addEventListener('click', function() { time = jump + 0.1; draw(time); });
        sceneStrip.appendChild(b);
        curStart += Math.max(1, sc.durationSec || 3);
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
          var dt = Math.min(0.1, elapsedMs / 1000); last = now;
          time += dt;
          if (time >= totalDur()) time = 0;
          draw(time);
        }
        rafId = requestAnimationFrame(loop);
      }
      function startLoop() {
        if (rafId !== null) return;
        last = null;
        rafId = requestAnimationFrame(loop);
      }
      playBtn.addEventListener('click', function() {
        playing = !playing;
        playBtn.textContent = playing ? 'Pause' : 'Play';
        updateDot();
        if (playing) startLoop();
        else { if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; } draw(time); }
      });
      restartBtn.addEventListener('click', function() {
        time = 0; playing = true; playBtn.textContent = 'Pause'; updateDot(); startLoop();
      });
      scrubber.addEventListener('input', function() {
        playing = false; playBtn.textContent = 'Play'; updateDot();
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
        time = Number(scrubber.value); draw(time);
      });
      updateDot();
      startLoop();

      exportBtn.addEventListener('click', function() {
        if (exporting || typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
          exportStatus.textContent = 'WebM export requires Chrome, Edge, or Firefox.';
          return;
        }
        exporting = true; playing = false; exportBtn.disabled = true;
        var stream = canvas.captureStream(30), chunks = [];
        var rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm' });
        rec.ondataavailable = function(e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function() {
          var blob = new Blob(chunks, { type: 'video/webm' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a'); a.href = url; a.download = 'kestrel-animated-video.webm'; a.click();
          setTimeout(function() { URL.revokeObjectURL(url); }, 4000);
          exportStatus.textContent = 'Downloaded ' + (blob.size / 1048576).toFixed(2) + ' MB WebM video!';
          exporting = false; playing = true; exportBtn.disabled = false; updateDot(); startLoop();
        };
        var tot = totalDur(), start = performance.now();
        draw(0); rec.start(100);
        function step() {
          var e = (performance.now() - start) / 1000;
          time = Math.min(tot, e); draw(time);
          exportStatus.textContent = 'Rendering ' + Math.round((time / tot) * 100) + '%...';
          if (e >= tot) rec.stop(); else requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    })();
  </script>
</body>
</html>`;
}

