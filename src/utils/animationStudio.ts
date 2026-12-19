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
  const cx = isPortrait ? width * 0.5 : width * 0.72;
  const cy = isPortrait ? height * 0.3 : height * 0.5;
  const radius = minDim * (isPortrait ? 0.24 : 0.28);

  ctx.save();

  if (motif === 'orbit') {
    for (let ring = 1; ring <= 4; ring++) {
      const r = radius * (ring * 0.28 + 0.14);
      ctx.beginPath();
      ctx.strokeStyle = ring % 2 === 0 ? `${theme.primary}44` : `${theme.secondary}38`;
      ctx.lineWidth = ring === 3 ? 2.2 : 1.3;
      ctx.ellipse(cx, cy, r, r * 0.62, Math.sin(t * 0.25) * 0.18 + ring * 0.22, 0, Math.PI * 2);
      ctx.stroke();

      const angle = t * (0.9 / ring) + ring * 1.4;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r * 0.62;
      ctx.beginPath();
      ctx.fillStyle = ring === 2 ? theme.accent : ring % 2 === 0 ? theme.primary : theme.secondary;
      ctx.arc(px, py, ring === 2 ? 8 : 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const coreGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius * 0.42);
    coreGrad.addColorStop(0, `${theme.accent}ee`);
    coreGrad.addColorStop(0.45, `${theme.primary}88`);
    coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
  } else if (motif === 'wave') {
    for (let w = 0; w < 5; w++) {
      ctx.beginPath();
      ctx.strokeStyle =
        w === 0 ? theme.primary : w === 1 ? theme.secondary : `${theme.accent}66`;
      ctx.lineWidth = w === 0 ? 3.2 : 1.8;
      ctx.globalAlpha = 0.85 - w * 0.14;
      const span = width * 0.92;
      const startX = width * 0.04;
      const baseY = isPortrait ? height * 0.32 : height * 0.56;
      for (let x = 0; x <= span; x += 12) {
        const norm = x / span;
        const env = Math.sin(norm * Math.PI);
        const y =
          baseY +
          Math.sin(norm * 8 + t * (2.2 + w * 0.35) + w * 0.9) *
            (minDim * 0.11) *
            env +
          (w - 2) * 18;
        if (x === 0) ctx.moveTo(startX + x, y);
        else ctx.lineTo(startX + x, y);
      }
      ctx.stroke();
    }
  } else if (motif === 'grid') {
    const cols = 6;
    const rows = 5;
    const cell = minDim * 0.085;
    const startX = cx - (cols * cell) / 2;
    const startY = cy - (rows * cell) / 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wave = Math.sin(t * 2.4 + c * 0.65 + r * 0.45);
        const size = cell * (0.42 + (wave + 1) * 0.18);
        const x = startX + c * cell + (cell - size) / 2;
        const y = startY + r * cell + (cell - size) / 2;
        ctx.fillStyle =
          (r + c) % 3 === 0
            ? `${theme.accent}cc`
            : wave > 0.25
              ? `${theme.primary}cc`
              : `${theme.secondary}44`;
        ctx.beginPath();
        ctx.roundRect(x, y, size, size, 6);
        ctx.fill();
      }
    }
  } else if (motif === 'bars') {
    const barCount = 9;
    const barGap = minDim * 0.018;
    const totalW = minDim * (isPortrait ? 0.68 : 0.44);
    const barW = (totalW - barGap * (barCount - 1)) / barCount;
    const baseY = cy + radius * 0.68;
    const startX = cx - totalW / 2;
    const growth = easeOutCubic(Math.min(1, localProgress * 2.1));

    for (let i = 0; i < barCount; i++) {
      const seed = Math.sin(i * 1.7 + 0.5) * 0.5 + 0.5;
      const pulse = Math.sin(t * 2.1 + i * 0.6) * 0.12;
      const h = Math.max(18, radius * 1.25 * (0.3 + seed * 0.65 + pulse) * growth);
      const x = startX + i * (barW + barGap);
      const grad = ctx.createLinearGradient(x, baseY - h, x, baseY);
      grad.addColorStop(0, i === barCount - 2 ? theme.accent : theme.primary);
      grad.addColorStop(1, `${theme.secondary}55`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x, baseY - h, barW, h, 8);
      ctx.fill();
    }
  } else if (motif === 'burst') {
    const rays = 24;
    const expand = 0.5 + easeOutCubic(Math.min(1, localProgress * 1.6)) * 0.75;
    for (let i = 0; i < rays; i++) {
      const angle = (i / rays) * Math.PI * 2 + t * 0.35;
      const inner = radius * 0.25;
      const outer = radius * (0.68 + Math.sin(t * 2 + i * 1.9) * 0.28) * expand;
      ctx.beginPath();
      ctx.strokeStyle =
        i % 4 === 0 ? theme.accent : i % 2 === 0 ? theme.primary : theme.secondary;
      ctx.lineWidth = i % 4 === 0 ? 4 : 2;
      ctx.globalAlpha = 0.75;
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.9;
    ctx.arc(cx, cy, minDim * 0.045, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // particles constellation
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + t * (0.18 + (i % 3) * 0.08);
      const dist = radius * (0.35 + ((i * 37) % 100) / 140);
      pts.push({
        x: cx + Math.cos(a) * dist,
        y: cy + Math.sin(a * 1.2 + i) * dist * 0.85,
      });
    }
    ctx.strokeStyle = `${theme.primary}44`;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[i].x - pts[j].x;
        const dy = pts[i].y - pts[j].y;
        if (dx * dx + dy * dy < (radius * 0.65) ** 2) {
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
      ctx.arc(pts[i].x, pts[i].y, i % 3 === 0 ? 6 : 4, 0, Math.PI * 2);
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
  const { scene, localProgress, globalProgress, sceneIndex } = pos;
  const minDim = Math.min(width, height);
  const isPortrait = height > width;

  // 1. Background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, theme.bgStart);
  bg.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Subtle moving architectural dot/grid background
  ctx.save();
  ctx.strokeStyle = theme.gridColor;
  ctx.lineWidth = 1;
  const step = Math.max(44, Math.round(minDim / 14));
  const drift = (timeSec * 12) % step;
  for (let x = -step; x < width + step; x += step) {
    ctx.beginPath();
    ctx.moveTo(x + drift, 0);
    ctx.lineTo(x + drift, height);
    ctx.stroke();
  }
  for (let y = -step; y < height + step; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y + drift);
    ctx.lineTo(width, y + drift);
    ctx.stroke();
  }
  ctx.restore();

  // 3. Soft ambient halo
  const glow = ctx.createRadialGradient(
    width * (isPortrait ? 0.5 : 0.72),
    height * (isPortrait ? 0.28 : 0.5),
    10,
    width * (isPortrait ? 0.5 : 0.72),
    height * (isPortrait ? 0.28 : 0.5),
    minDim * 0.65,
  );
  glow.addColorStop(0, `${theme.primary}26`);
  glow.addColorStop(0.55, `${theme.secondary}12`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 4. Transition envelope (smooth enter + exit)
  const enter = easeOutCubic(Math.min(1, localProgress / 0.16));
  const exit = easeOutCubic(Math.min(1, (1 - localProgress) / 0.12));
  const opacity = Math.min(enter, exit);
  const shiftX = scene.transition === 'slide' ? (1 - enter) * 48 - (1 - exit) * 28 : 0;
  const scale = scene.transition === 'zoom' ? 0.94 + enter * 0.06 : 1;

  // 5. Procedural visual motif
  ctx.save();
  ctx.globalAlpha = Math.max(0.15, opacity);
  drawMotif(ctx, scene.motif, theme, width, height, timeSec, localProgress);
  ctx.restore();

  // 6. Typography panel (clean, editorial, high contrast)
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(shiftX, 0);
  if (scale !== 1) {
    ctx.translate(width * 0.35, height * 0.5);
    ctx.scale(scale, scale);
    ctx.translate(-width * 0.35, -height * 0.5);
  }

  const padX = Math.round(width * 0.075);
  const textMaxW = isPortrait ? width - padX * 2 : width * 0.5;
  const anchorY = isPortrait ? height * 0.56 : height * 0.36;

  // Kicker line
  const kickerSize = Math.max(15, Math.round(minDim * 0.024));
  ctx.font = `700 ${kickerSize}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.fillStyle = scene.accentOverride || theme.primary;
  ctx.textBaseline = 'top';
  ctx.fillText(scene.kicker.toUpperCase(), padX, anchorY);

  // Accent bar
  const barY = anchorY + kickerSize + 12;
  ctx.fillStyle = theme.accent;
  ctx.fillRect(padX, barY, Math.max(48, Math.round(minDim * 0.11 * enter)), 4);

  // Main scene title
  const titleSize = Math.max(30, Math.round(minDim * (isPortrait ? 0.072 : 0.074)));
  ctx.font = `800 ${titleSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
  ctx.fillStyle = theme.text;
  const titleLines = wrapCanvasText(ctx, scene.title, textMaxW, 3);
  let y = barY + 26;
  const lineHeight = titleSize * 1.14;
  for (const line of titleLines) {
    ctx.fillText(line, padX, y);
    y += lineHeight;
  }

  // Subtitle / narration caption
  const subSize = Math.max(18, Math.round(minDim * (isPortrait ? 0.036 : 0.032)));
  ctx.font = `500 ${subSize}px "DM Sans", -apple-system, sans-serif`;
  ctx.fillStyle = theme.muted;
  const subLines = wrapCanvasText(ctx, scene.subtitle, textMaxW, 3);
  y += 16;
  for (const line of subLines) {
    ctx.fillText(line, padX, y);
    y += subSize * 1.38;
  }
  ctx.restore();

  // 7. Subtle brand watermark & scene counter + timeline progress rail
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

  // Segmented timeline bar at bottom
  const railW = width - padX * 2;
  ctx.fillStyle = `${theme.text}22`;
  ctx.fillRect(padX, footY, railW, 4);
  ctx.fillStyle = theme.primary;
  ctx.fillRect(padX, footY, Math.max(4, railW * globalProgress), 4);
  ctx.restore();

  return pos;
}
