import type { ImageAspectRatio } from '../types/assistant.ts';

export const ASPECT_RATIO_DIMENSIONS: Record<
  ImageAspectRatio,
  { width: number; height: number }
> = {
  '1:1': { width: 1024, height: 1024 },
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '4:3': { width: 1200, height: 900 },
  '3:4': { width: 900, height: 1200 },
};

export function normalizeAspectRatio(raw?: unknown): ImageAspectRatio {
  if (
    raw === '16:9' ||
    raw === '9:16' ||
    raw === '4:3' ||
    raw === '3:4' ||
    raw === '1:1'
  ) {
    return raw;
  }
  return '1:1';
}

/**
 * Strips any active script, event handler, foreignObject, or external URI
 * from generated SVG markup so inline/data-URI images cannot execute code or leak fetches.
 */
export function sanitizeSvgArtwork(
  rawMarkup: string,
  width: number,
  height: number,
): string {
  const clean = rawMarkup
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*\/?>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*\/?>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(
      /\s(?:href|xlink:href)\s*=\s*(?:"(?:javascript:|https?:|data:text\/html)[^"]*"|'(?:javascript:|https?:|data:text\/html)[^']*')/gi,
      '',
    )
    .replace(/javascript:/gi, '')
    .trim();

  const innerMatch = clean.match(/^<svg\b[^>]*>([\s\S]*)<\/svg>$/i);
  const inner = innerMatch
    ? innerMatch[1].trim()
    : clean.replace(/<\/?svg\b[^>]*>/gi, '').trim();

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">`,
    inner || `<rect width="${width}" height="${height}" fill="#1F1E1B" />`,
    `</svg>`,
  ].join('\n');
}

export type SceneKind =
  | 'vehicle'
  | 'cat'
  | 'dog'
  | 'bird'
  | 'rocket'
  | 'observatory'
  | 'space'
  | 'city'
  | 'lighthouse_ocean'
  | 'ocean'
  | 'flower'
  | 'forest'
  | 'coffee'
  | 'music'
  | 'castle'
  | 'cabin'
  | 'pyramid_desert'
  | 'robot'
  | 'dragon'
  | 'mountain_sunset'
  | 'abstract';

export interface PromptArtSpec {
  scene: SceneKind;
  timeOfDay: 'night' | 'sunset' | 'day' | 'sunrise';
  weather: 'rain' | 'snow' | 'fog' | 'clear';
  isNeon: boolean;
  primaryColor: string | null;
  secondaryColor: string | null;
  seed: number;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  accent: string;
  highlight: string;
  shadow: string;
  palette: string[];
  description: string;
}

const COLOR_MAP: Array<{ regex: RegExp; hex: string; name: string }> = [
  { regex: /\b(crimson|ruby|scarlet|red)\b/i, hex: '#C83E37', name: 'crimson' },
  { regex: /\b(emerald|jade|forest green|green|mint|sage)\b/i, hex: '#2F8A5D', name: 'emerald' },
  { regex: /\b(cobalt|sapphire|navy|royal blue|blue|azure)\b/i, hex: '#2C6AB0', name: 'cobalt' },
  { regex: /\b(cyan|turquoise|aqua|teal)\b/i, hex: '#2799A8', name: 'teal' },
  { regex: /\b(purple|violet|amethyst|lavender|indigo|plum)\b/i, hex: '#7652A8', name: 'violet' },
  { regex: /\b(pink|rose|sakura|magenta|coral|blush|cherry)\b/i, hex: '#DB6A8C', name: 'rose' },
  { regex: /\b(gold|golden|yellow|amber|honey|mustard)\b/i, hex: '#E3AA45', name: 'golden' },
  { regex: /\b(terracotta|rust|copper|burnt orange|orange)\b/i, hex: '#D97757', name: 'terracotta' },
  { regex: /\b(silver|chrome|steel|gray|grey|slate)\b/i, hex: '#94A0AD', name: 'silver' },
  { regex: /\b(ivory|cream|white|pearl)\b/i, hex: '#EFECE4', name: 'ivory' },
  { regex: /\b(obsidian|charcoal|black|midnight|ebony)\b/i, hex: '#1B1A1F', name: 'obsidian' },
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRand(seed: number, salt: number): number {
  let x = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return x / 4294967296;
}

function detectSceneKind(lower: string): SceneKind {
  if (/\b(car|sports car|supercar|sedan|racecar|ferrari|porsche|mustang|suv|truck|bus|motorcycle|bike|scooter|driving|road|highway)\b/.test(lower)) {
    return 'vehicle';
  }
  if (/\b(dragon|wyvern|drake)\b/.test(lower)) return 'dragon';
  if (/\b(robot|android|mech|cyborg|ai bot|automaton)\b/.test(lower)) return 'robot';
  if (/\b(cat|kitten|feline|kitty|panther|tiger|lion)\b/.test(lower)) return 'cat';
  if (/\b(dog|puppy|canine|wolf|fox|corgi|shiba)\b/.test(lower)) return 'dog';
  if (/\b(bird|owl|eagle|raven|crow|crane|flamingo|swan|parrot|phoenix)\b/.test(lower)) return 'bird';
  if (/\b(observatory|telescope|dome)\b/.test(lower)) return 'observatory';
  if (/\b(rocket|spaceship|shuttle|launch|astronaut|liftoff)\b/.test(lower)) return 'rocket';
  if (/\b(space|galaxy|nebula|planet|saturn|cosmos|stars?|moon|orbit|aurora|milky way)\b/.test(lower)) {
    return 'space';
  }
  if (/\b(lighthouse|harbor|pier)\b/.test(lower)) return 'lighthouse_ocean';
  if (/\b(ocean|sea|wave|waves|beach|lake|river|island|sailboat|boat|ship|water|underwater|waterfall)\b/.test(lower)) {
    return 'ocean';
  }
  if (/\b(coffee|espresso|latte|tea|chai|cup|mug|cafe|bakery|cake|ramen|noodle|soup|pizza|breakfast|donut)\b/.test(lower)) {
    return 'coffee';
  }
  if (/\b(vinyl|record|turntable|music|guitar|piano|headphones|concert|jazz|synth|radio|speaker)\b/.test(lower)) {
    return 'music';
  }
  if (/\b(castle|palace|fortress|citadel|kingdom|medieval|tower)\b/.test(lower)) return 'castle';
  if (/\b(cabin|cottage|house|home|chalet|hut|village|barn)\b/.test(lower)) return 'cabin';
  if (/\b(pyramid|egypt|sphinx|giza|temple|pagoda|taj mahal|monument)\b/.test(lower)) return 'pyramid_desert';
  if (/\b(flower|rose|lotus|tulip|sunflower|sakura|cherry blossom|bloom|petal|bouquet|botanical|garden)\b/.test(lower)) {
    return 'flower';
  }
  if (/\b(city|tokyo|cyberpunk|neon|skyline|skyscraper|street|alley|downtown|architecture|building|bridge|paris|nyc|mumbai)\b/.test(lower)) {
    return 'city';
  }
  if (/\b(forest|tree|trees|jungle|woods|pine|bamboo|meadow|grove)\b/.test(lower)) return 'forest';
  if (/\b(mountain|mountains|alpine|peaks?|sunset|sunrise|dusk|dawn|valley|cliff|canyon|desert|dune|dunes|horizon)\b/.test(lower)) {
    return 'mountain_sunset';
  }
  return 'abstract';
}

export function analyzePromptForArt(prompt: string): PromptArtSpec {
  const clean = prompt.replace(/^\/imagine\s+/i, '').trim() || 'Abstract composition';
  const lower = clean.toLowerCase();
  const seed = hashSeed(clean);
  const scene = detectSceneKind(lower);

  const matchedColors = COLOR_MAP.filter((c) => c.regex.test(lower));
  const primaryColor = matchedColors[0]?.hex ?? null;
  const secondaryColor = matchedColors[1]?.hex ?? null;

  const isNeon = /\b(neon|cyberpunk|synthwave|vaporwave|laser|hologram|electric)\b/.test(lower);
  const weather: PromptArtSpec['weather'] = /\b(rain|rainy|storm|drizzle|wet)\b/.test(lower)
    ? 'rain'
    : /\b(snow|snowing|snowy|winter|blizzard|frost|ice)\b/.test(lower)
      ? 'snow'
      : /\b(fog|foggy|mist|misty|haze|hazy)\b/.test(lower)
        ? 'fog'
        : 'clear';

  let timeOfDay: PromptArtSpec['timeOfDay'] = 'sunset';
  if (/\b(night|midnight|moon|moonlight|stars?|starry|galaxy|nebula|dark|noir|cyberpunk|tokyo)\b/.test(lower)) {
    timeOfDay = 'night';
  } else if (/\b(day|daylight|sunny|morning|noon|bright|clear sky|spring|summer)\b/.test(lower)) {
    timeOfDay = 'day';
  } else if (/\b(sunrise|dawn|pastel)\b/.test(lower)) {
    timeOfDay = 'sunrise';
  }

  // Build scene- and mood-specific palette
  let skyTop = '#1F1B24';
  let skyMid = '#6A3A33';
  let skyBottom = '#D97757';
  let accent = primaryColor || '#D97757';
  let highlight = '#F7DFB3';
  let shadow = '#181418';

  if (timeOfDay === 'night') {
    skyTop = isNeon ? '#090918' : '#080B18';
    skyMid = isNeon ? '#1E1340' : '#162040';
    skyBottom = isNeon ? '#3D1E54' : '#2C375E';
    accent = primaryColor || (isNeon ? '#FF4D8D' : '#E3B06D');
    highlight = isNeon ? '#69F0FF' : '#F2E7CF';
    shadow = '#0A0B12';
  } else if (timeOfDay === 'day') {
    skyTop = '#3C7DA8';
    skyMid = '#7EB5D6';
    skyBottom = '#DCEBF4';
    accent = primaryColor || '#D97757';
    highlight = '#FFF8E8';
    shadow = '#22333E';
  } else if (timeOfDay === 'sunrise') {
    skyTop = '#3D3B63';
    skyMid = '#BD6E79';
    skyBottom = '#F5CAA0';
    accent = primaryColor || '#E07A5F';
    highlight = '#FFF3DC';
    shadow = '#282230';
  }

  // Subject-specific palette refinements
  if (scene === 'flower' && !primaryColor) {
    accent = '#DC6E8A';
    if (timeOfDay === 'sunset') {
      skyTop = '#2D3A34';
      skyMid = '#5D7765';
      skyBottom = '#E8DFCF';
      highlight = '#F6CE7E';
    }
  } else if (scene === 'coffee') {
    skyTop = '#241B17';
    skyMid = '#4A3429';
    skyBottom = '#C2916A';
    accent = primaryColor || '#D97757';
    highlight = '#FAF1E2';
    shadow = '#17110E';
  } else if (scene === 'forest' && !primaryColor) {
    skyTop = timeOfDay === 'night' ? '#0C1714' : '#1D3326';
    skyMid = timeOfDay === 'night' ? '#1E3A2F' : '#3C664C';
    skyBottom = timeOfDay === 'night' ? '#365947' : '#C8D6B9';
    accent = '#598B68';
  } else if (scene === 'ocean' || scene === 'lighthouse_ocean') {
    if (timeOfDay !== 'night') {
      skyTop = '#102836';
      skyMid = '#22596F';
      skyBottom = '#D9B898';
    }
    accent = primaryColor || '#2C8A99';
  } else if (scene === 'pyramid_desert' && !primaryColor) {
    skyTop = '#2A1D29';
    skyMid = '#9F4E3A';
    skyBottom = '#F1C27D';
    accent = '#D48A45';
    shadow = '#2C1B17';
  } else if (scene === 'abstract') {
    const palettes = [
      { top: '#F3EFE6', mid: '#E7E0D2', bot: '#D9CFC0', acc: '#D97757', hi: '#2B5B6C', sh: '#1E1D1B' },
      { top: '#181A20', mid: '#252936', bot: '#343A4E', acc: '#E07A5F', hi: '#81B29A', sh: '#0E0F14' },
      { top: '#1E2A28', mid: '#2E4742', bot: '#4A6E65', acc: '#E8A86D', hi: '#F4ECE0', sh: '#111817' },
      { top: '#241B29', mid: '#48314D', bot: '#8A5260', acc: '#F2C18D', hi: '#EFE8DF', sh: '#17111A' },
    ];
    const picked = palettes[seed % palettes.length];
    skyTop = picked.top;
    skyMid = picked.mid;
    skyBottom = picked.bot;
    accent = primaryColor || picked.acc;
    highlight = secondaryColor || picked.hi;
    shadow = picked.sh;
  }

  const palette = [shadow, skyTop, skyMid, accent, secondaryColor || highlight].slice(0, 5);

  const descriptions: Record<SceneKind, string> = {
    vehicle: `Stylized ${matchedColors[0]?.name ? `${matchedColors[0].name} ` : ''}sports vehicle scene${weather === 'rain' ? ' with rain streaks and wet street reflections' : ''}.`,
    cat: `Editorial vector illustration of a stylized cat beneath warm ambient light.`,
    dog: `Stylized vector illustration of a loyal canine companion in a layered backdrop.`,
    bird: `Atmospheric vector illustration of a bird silhouette framed by sky gradients.`,
    rocket: `Dynamic rocket launch rising into the sky with glowing exhaust plume and stars.`,
    observatory: `Minimalist domed astronomical observatory silhouetted beneath a celestial sky.`,
    space: `Deep cosmic vista featuring ringed planet, crescent moon, and glowing nebula.`,
    city: `${isNeon ? 'Neon-lit' : 'Minimalist'} skyline scene${weather === 'rain' ? ' reflecting across rain-slicked avenues' : ' with glowing window geometry'}.`,
    lighthouse_ocean: `Coastal lighthouse sweeping a golden beam across layered twilight waves.`,
    ocean: `Layered oceanic swells beneath horizon glow with stylized sailboat silhouette.`,
    flower: `Botanical editorial composition of layered petals radiating from a luminous core.`,
    forest: `Deep multi-layered woodland scene with tall trunks and atmospheric canopy haze.`,
    coffee: `Warm cafe still-life featuring a steaming ceramic cup with rising vapor wisps.`,
    music: `Retro-editorial vinyl turntable composition surrounded by concentric soundwaves.`,
    castle: `Spired fairy-tale castle silhouette crowned with glowing arched windows.`,
    cabin: `Cozy timber cabin nestled among pines with warm lit windows and chimney smoke.`,
    pyramid_desert: `Monumental desert pyramids bathed in warm golden light across sweeping dunes.`,
    robot: `Minimalist futuristic robot bust with glowing visor optics and geometric chassis.`,
    dragon: `Winged dragon silhouette soaring through dramatic twilight clouds.`,
    mountain_sunset: `Layered alpine peaks illuminated under a glowing sunset sky.`,
    abstract: `Bespoke geometric Bauhaus composition uniquely arranged from your prompt.`,
  };

  return {
    scene,
    timeOfDay,
    weather,
    isNeon,
    primaryColor,
    secondaryColor,
    seed,
    skyTop,
    skyMid,
    skyBottom,
    accent,
    highlight,
    shadow,
    palette,
    description: descriptions[scene],
  };
}

function renderStars(w: number, h: number, seed: number, count: number, maxHFrac = 0.55): string {
  return Array.from({ length: count }, (_, i) => {
    const sx = Math.round(seededRand(seed, i * 13 + 1) * (w - 30) + 15);
    const sy = Math.round(seededRand(seed, i * 17 + 3) * (h * maxHFrac) + 12);
    const sr = (i % 4 === 0 ? 2.2 : i % 2 === 0 ? 1.5 : 1.0);
    const op = (0.35 + seededRand(seed, i * 19 + 5) * 0.6).toFixed(2);
    return `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="#FAF9F5" opacity="${op}" />`;
  }).join('\n');
}

function renderWeather(w: number, h: number, spec: PromptArtSpec): string {
  if (spec.weather === 'rain') {
    const drops = Array.from({ length: 54 }, (_, i) => {
      const rx = Math.round(seededRand(spec.seed, i * 29 + 101) * w);
      const ry = Math.round(seededRand(spec.seed, i * 31 + 203) * h);
      const len = 18 + Math.round(seededRand(spec.seed, i * 37 + 307) * 28);
      const op = (0.18 + seededRand(spec.seed, i * 41 + 409) * 0.28).toFixed(2);
      return `<line x1="${rx}" y1="${ry}" x2="${rx - Math.round(len * 0.24)}" y2="${ry + len}" stroke="${spec.isNeon ? '#8BE9FD' : '#E2EDF5'}" stroke-width="1.4" opacity="${op}" stroke-linecap="round" />`;
    }).join('\n');
    return `<g>${drops}</g>`;
  }
  if (spec.weather === 'snow') {
    const flakes = Array.from({ length: 48 }, (_, i) => {
      const sx = Math.round(seededRand(spec.seed, i * 23 + 501) * w);
      const sy = Math.round(seededRand(spec.seed, i * 29 + 601) * h);
      const sr = (1.5 + seededRand(spec.seed, i * 31 + 701) * 3.2).toFixed(1);
      const op = (0.45 + seededRand(spec.seed, i * 37 + 801) * 0.45).toFixed(2);
      return `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="#FAF9F5" opacity="${op}" />`;
    }).join('\n');
    return `<g>${flakes}</g>`;
  }
  if (spec.weather === 'fog') {
    return [
      `<rect x="0" y="${Math.round(h * 0.56)}" width="${w}" height="${Math.round(h * 0.18)}" fill="#F0EEE6" opacity="0.14" />`,
      `<rect x="0" y="${Math.round(h * 0.72)}" width="${w}" height="${Math.round(h * 0.22)}" fill="#F0EEE6" opacity="0.18" />`,
    ].join('\n');
  }
  return '';
}

function renderMoonOrSun(w: number, h: number, spec: PromptArtSpec): string {
  const cx = Math.round(w * (0.24 + seededRand(spec.seed, 91) * 0.52));
  const cy = Math.round(h * (spec.timeOfDay === 'night' ? 0.24 : 0.34));
  const r = Math.round(Math.min(w, h) * 0.11);
  if (spec.timeOfDay === 'night') {
    return `
      <defs>
        <mask id="vesperMoonMask">
          <rect width="${w}" height="${h}" fill="white" />
          <circle cx="${cx + Math.round(r * 0.42)}" cy="${cy - Math.round(r * 0.16)}" r="${Math.round(r * 0.84)}" fill="black" />
        </mask>
      </defs>
      <circle cx="${cx}" cy="${cy}" r="${Math.round(r * 2.0)}" fill="url(#vesperGlow)" opacity="0.55" />
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${spec.highlight}" opacity="0.96" mask="url(#vesperMoonMask)" />
    `;
  }
  return `
    <circle cx="${cx}" cy="${cy}" r="${Math.round(r * 2.3)}" fill="url(#vesperGlow)" />
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${spec.highlight}" opacity="0.94" />
  `;
}

function renderCityBackdrop(w: number, h: number, spec: PromptArtSpec, horizonY: number): string {
  const bars: string[] = [];
  const count = 18;
  const bw = Math.ceil(w / count);
  for (let i = 0; i < count; i++) {
    const bh = Math.round(h * (0.14 + seededRand(spec.seed, i * 43 + 12) * 0.34));
    const bx = i * bw;
    const by = horizonY - bh;
    const shade = i % 3 === 0 ? '#12131B' : i % 3 === 1 ? '#1C1D29' : '#252434';
    bars.push(`<rect x="${bx}" y="${by}" width="${bw + 1}" height="${bh}" fill="${shade}" />`);
    const winRows = Math.min(6, Math.floor(bh / 32));
    for (let r = 0; r < winRows; r++) {
      if (seededRand(spec.seed, i * 71 + r * 19) > 0.35) {
        const winColor =
          spec.isNeon && (i + r) % 3 === 0
            ? '#FF4D8D'
            : spec.isNeon && (i + r) % 3 === 1
              ? '#5EF2FF'
              : '#F2C18D';
        bars.push(
          `<rect x="${bx + Math.round(bw * 0.22)}" y="${by + 16 + r * 26}" width="${Math.max(8, Math.round(bw * 0.22))}" height="8" rx="1.5" fill="${winColor}" opacity="${(0.55 + (r % 2) * 0.25).toFixed(2)}" />`,
        );
      }
      if (seededRand(spec.seed, i * 89 + r * 23) > 0.5) {
        bars.push(
          `<rect x="${bx + Math.round(bw * 0.56)}" y="${by + 20 + r * 26}" width="${Math.max(6, Math.round(bw * 0.2))}" height="8" rx="1.5" fill="${spec.accent}" opacity="0.6" />`,
        );
      }
    }
    if (spec.isNeon && i % 4 === 1 && bh > h * 0.22) {
      const signColor = i % 8 === 1 ? '#FF4D8D' : '#56F0FF';
      bars.push(`<rect x="${bx + Math.round(bw * 0.44)}" y="${by + 36}" width="8" height="44" rx="2" fill="${signColor}" opacity="0.88" />`);
    }
  }
  return bars.join('\n');
}

function renderVehicleScene(w: number, h: number, spec: PromptArtSpec): string {
  const roadY = Math.round(h * 0.68);
  const cx = Math.round(w * 0.5);
  const carScale = Math.min(w, h) / 720;
  const carBodyColor = spec.primaryColor || '#C83E37';
  const bodyW = Math.round(420 * carScale);
  const carX = cx - Math.round(bodyW * 0.5);
  const carY = roadY + Math.round(20 * carScale);

  const city = renderCityBackdrop(w, h, { ...spec, isNeon: spec.isNeon || spec.timeOfDay === 'night' }, roadY);
  const reflections = Array.from({ length: 12 }, (_, i) => {
    const rx = Math.round((w / 12) * i + 20);
    const rw = 16 + Math.round(seededRand(spec.seed, i * 11) * 32);
    const color = i % 2 === 0 ? (spec.isNeon ? '#5EF2FF' : spec.accent) : '#FF5E8A';
    return `<rect x="${rx}" y="${roadY + 14}" width="${rw}" height="${Math.round(h * 0.25)}" rx="8" fill="${color}" opacity="0.09" />`;
  }).join('\n');

  return `
    ${spec.timeOfDay === 'night' ? renderStars(w, h, spec.seed, 26, 0.36) : ''}
    ${city}
    <!-- Wet Asphalt Road -->
    <rect x="0" y="${roadY}" width="${w}" height="${h - roadY}" fill="#111118" />
    ${reflections}
    <rect x="0" y="${roadY + Math.round(h * 0.14)}" width="${w}" height="6" fill="#FAF9F5" opacity="0.22" />
    <line x1="0" y1="${roadY + 2}" x2="${w}" y2="${roadY + 2}" stroke="${spec.highlight}" stroke-width="2" opacity="0.28" />
    <!-- Glowing Headlight & Taillight Beams -->
    <polygon points="${carX + bodyW - Math.round(12 * carScale)},${carY + Math.round(12 * carScale)} ${w},${carY - Math.round(18 * carScale)} ${w},${carY + Math.round(80 * carScale)} ${carX + bodyW - Math.round(12 * carScale)},${carY + Math.round(30 * carScale)}" fill="#FFF2CE" opacity="0.18" />
    <ellipse cx="${cx}" cy="${carY + Math.round(52 * carScale)}" rx="${Math.round(230 * carScale)}" ry="${Math.round(18 * carScale)}" fill="#000000" opacity="0.62" />
    <!-- Sleek Sports Car Silhouette -->
    <g transform="translate(${carX}, ${carY - Math.round(58 * carScale)}) scale(${carScale.toFixed(3)})">
      <path d="M 18 82 L 42 54 L 118 46 L 178 14 L 284 14 L 336 46 L 404 58 L 418 82 L 408 100 L 14 100 Z" fill="${carBodyColor}" />
      <path d="M 42 54 L 118 46 L 178 14 L 284 14 L 336 46 L 404 58 L 330 62 L 44 62 Z" fill="#FFFFFF" opacity="0.16" />
      <path d="M 134 45 L 184 22 L 274 22 L 316 45 Z" fill="#162133" />
      <path d="M 148 42 L 190 25 L 222 25 L 210 42 Z" fill="#6EC6FF" opacity="0.28" />
      <rect x="6" y="72" width="22" height="10" rx="3" fill="#FF3D47" />
      <rect x="392" y="68" width="26" height="10" rx="3" fill="#FFF4D2" />
      <circle cx="96" cy="100" r="34" fill="#101014" />
      <circle cx="96" cy="100" r="21" fill="#3B3D47" />
      <circle cx="96" cy="100" r="8" fill="#D5D8E0" />
      <circle cx="328" cy="100" r="34" fill="#101014" />
      <circle cx="328" cy="100" r="21" fill="#3B3D47" />
      <circle cx="328" cy="100" r="8" fill="#D5D8E0" />
    </g>
    ${renderWeather(w, h, spec)}
  `;
}

function renderCatScene(w: number, h: number, spec: PromptArtSpec): string {
  const cx = Math.round(w * 0.5);
  const floorY = Math.round(h * 0.78);
  const sc = Math.min(w, h) / 720;
  const fur = spec.primaryColor || '#262328';
  return `
    ${spec.timeOfDay === 'night' ? renderStars(w, h, spec.seed, 28, 0.52) : ''}
    ${renderMoonOrSun(w, h, spec)}
    <!-- Window / Arch Frame -->
    <path d="M ${cx - Math.round(240 * sc)} ${floorY} L ${cx - Math.round(240 * sc)} ${Math.round(h * 0.34)} A ${Math.round(240 * sc)} ${Math.round(240 * sc)} 0 0 1 ${cx + Math.round(240 * sc)} ${Math.round(h * 0.34)} L ${cx + Math.round(240 * sc)} ${floorY} Z" fill="none" stroke="${spec.highlight}" stroke-width="6" opacity="0.22" />
    <rect x="0" y="${floorY}" width="${w}" height="${h - floorY}" fill="${spec.shadow}" />
    <!-- Stylized Cat -->
    <g transform="translate(${cx}, ${floorY}) scale(${sc.toFixed(3)})">
      <path d="M 48 -14 C 122 -14, 152 -74, 128 -122 C 118 -142, 92 -136, 100 -114 C 114 -82, 86 -34, 42 -34 Z" fill="${fur}" />
      <ellipse cx="0" cy="-98" rx="68" ry="96" fill="${fur}" />
      <circle cx="0" cy="-214" r="54" fill="${fur}" />
      <polygon points="-44,-240 -52,-298 -10,-258" fill="${fur}" />
      <polygon points="44,-240 52,-298 10,-258" fill="${fur}" />
      <polygon points="-38,-244 -42,-282 -16,-256" fill="${spec.accent}" opacity="0.55" />
      <polygon points="38,-244 42,-282 16,-256" fill="${spec.accent}" opacity="0.55" />
      <ellipse cx="-20" cy="-216" rx="10" ry="7" fill="${spec.highlight}" />
      <ellipse cx="20" cy="-216" rx="10" ry="7" fill="${spec.highlight}" />
      <ellipse cx="-20" cy="-216" rx="3" ry="6" fill="#111014" />
      <ellipse cx="20" cy="-216" rx="3" ry="6" fill="#111014" />
      <polygon points="-6,-198 6,-198 0,-190" fill="${spec.accent}" />
      <line x1="-22" y1="-194" x2="-72" y2="-200" stroke="${spec.highlight}" stroke-width="2" opacity="0.5" />
      <line x1="-22" y1="-188" x2="-70" y2="-184" stroke="${spec.highlight}" stroke-width="2" opacity="0.5" />
      <line x1="22" y1="-194" x2="72" y2="-200" stroke="${spec.highlight}" stroke-width="2" opacity="0.5" />
      <line x1="22" y1="-188" x2="70" y2="-184" stroke="${spec.highlight}" stroke-width="2" opacity="0.5" />
      <ellipse cx="0" cy="-148" rx="32" ry="12" fill="${spec.accent}" opacity="0.88" />
    </g>
    ${renderWeather(w, h, spec)}
  `;
}

function renderDogScene(w: number, h: number, spec: PromptArtSpec): string {
  const cx = Math.round(w * 0.5);
  const floorY = Math.round(h * 0.78);
  const sc = Math.min(w, h) / 720;
  const fur = spec.primaryColor || '#C2824F';
  return `
    ${renderMoonOrSun(w, h, spec)}
    <rect x="0" y="${floorY}" width="${w}" height="${h - floorY}" fill="${spec.shadow}" />
    <g transform="translate(${cx}, ${floorY}) scale(${sc.toFixed(3)})">
      <path d="M 48 -38 C 102 -64, 118 -118, 92 -148 C 72 -136, 78 -86, 36 -56 Z" fill="${fur}" />
      <ellipse cx="0" cy="-98" rx="74" ry="96" fill="${fur}" />
      <ellipse cx="0" cy="-84" rx="44" ry="68" fill="#F2DEC6" opacity="0.72" />
      <ellipse cx="0" cy="-214" rx="58" ry="52" fill="${fur}" />
      <ellipse cx="-52" cy="-206" rx="22" ry="52" fill="${spec.shadow}" transform="rotate(14 -52 -206)" />
      <ellipse cx="52" cy="-206" rx="22" ry="52" fill="${spec.shadow}" transform="rotate(-14 52 -206)" />
      <ellipse cx="0" cy="-196" rx="28" ry="22" fill="#F2DEC6" />
      <circle cx="-22" cy="-222" r="7" fill="#181414" />
      <circle cx="22" cy="-222" r="7" fill="#181414" />
      <ellipse cx="0" cy="-202" rx="11" ry="8" fill="#181414" />
      <path d="M -28 -160 Q 0 -144 28 -160" stroke="${spec.accent}" stroke-width="10" stroke-linecap="round" fill="none" />
    </g>
    ${renderWeather(w, h, spec)}
  `;
}

function renderBirdScene(w: number, h: number, spec: PromptArtSpec): string {
  const cx = Math.round(w * 0.5);
  const cy = Math.round(h * 0.48);
  const sc = Math.min(w, h) / 720;
  return `
    ${spec.timeOfDay === 'night' ? renderStars(w, h, spec.seed, 28, 0.6) : ''}
    ${renderMoonOrSun(w, h, spec)}
    <g transform="translate(${cx}, ${cy}) scale(${sc.toFixed(3)})">
      <path d="M -20 12 C -90 -90, -230 -120, -290 -60 C -210 -20, -140 10, -40 34 Z" fill="${spec.shadow}" />
      <path d="M 10 8 C 90 -100, 240 -130, 300 -65 C 215 -18, 140 16, 36 38 Z" fill="${spec.primaryColor || spec.accent}" />
      <ellipse cx="0" cy="24" rx="44" ry="24" fill="${spec.shadow}" transform="rotate(-12)" />
      <circle cx="42" cy="8" r="16" fill="${spec.shadow}" />
      <polygon points="55,6 82,12 56,18" fill="${spec.highlight}" />
      <path d="M -38 28 L -116 74 L -88 32 Z" fill="${spec.shadow}" />
    </g>
    ${renderWeather(w, h, spec)}
  `;
}

function renderObservatoryScene(w: number, h: number, spec: PromptArtSpec): string {
  const groundY = Math.round(h * 0.72);
  const cx = Math.round(w * (0.48 + (seededRand(spec.seed, 3) - 0.5) * 0.16));
  const sc = Math.min(w, h) / 720;
  return `
    ${renderStars(w, h, spec.seed, 48, 0.68)}
    ${renderMoonOrSun(w, h, spec)}
    <!-- Desert Dune Ridge -->
    <path d="M 0 ${h} L 0 ${groundY + 28} Q ${Math.round(w * 0.25)} ${groundY - 24} ${Math.round(w * 0.55)} ${groundY + 12} T ${w} ${groundY - 8} L ${w} ${h} Z" fill="${spec.shadow}" />
    <path d="M 0 ${h} L 0 ${groundY + 72} Q ${Math.round(w * 0.4)} ${groundY + 30} ${Math.round(w * 0.75)} ${groundY + 62} T ${w} ${groundY + 46} L ${w} ${h} Z" fill="#0B0C14" />
    <!-- Domed Observatory -->
    <g transform="translate(${cx}, ${groundY + 8}) scale(${sc.toFixed(3)})">
      <rect x="-86" y="-82" width="172" height="92" rx="4" fill="#2A2F42" />
      <rect x="-86" y="-82" width="46" height="92" fill="#FFFFFF" opacity="0.08" />
      <path d="M -92 -82 A 92 92 0 0 1 92 -82 Z" fill="#3B425C" />
      <path d="M -92 -82 A 92 92 0 0 1 20 -171 L 6 -82 Z" fill="${spec.highlight}" opacity="0.14" />
      <!-- Telescope Tube Emerging -->
      <line x1="22" y1="-118" x2="108" y2="-198" stroke="#181B28" stroke-width="26" stroke-linecap="round" />
      <line x1="22" y1="-118" x2="108" y2="-198" stroke="${spec.highlight}" stroke-width="3" opacity="0.35" />
      <!-- Warm Lit Slit & Door -->
      <rect x="-12" y="-38" width="24" height="48" rx="12" fill="${spec.accent}" opacity="0.92" />
      <circle cx="-46" cy="-42" r="8" fill="${spec.highlight}" opacity="0.72" />
      <circle cx="46" cy="-42" r="8" fill="${spec.highlight}" opacity="0.72" />
    </g>
    ${renderWeather(w, h, spec)}
  `;
}

function renderRocketScene(w: number, h: number, spec: PromptArtSpec): string {
  const cx = Math.round(w * 0.5);
  const cy = Math.round(h * 0.44);
  const sc = Math.min(w, h) / 720;
  return `
    ${renderStars(w, h, spec.seed, 54, 0.9)}
    <!-- Nebula Glow -->
    <ellipse cx="${Math.round(w * 0.3)}" cy="${Math.round(h * 0.3)}" rx="${Math.round(w * 0.28)}" ry="${Math.round(h * 0.16)}" fill="${spec.accent}" opacity="0.16" />
    <!-- Smoke & Exhaust Plume -->
    <g transform="translate(${cx}, ${cy}) scale(${sc.toFixed(3)})">
      <polygon points="-28,110 28,110 68,280 0,248 -68,280" fill="${spec.accent}" opacity="0.88" />
      <polygon points="-16,110 16,110 34,218 0,198 -34,218" fill="${spec.highlight}" />
      <path d="M 0 -180 C 48 -110, 56 -10, 48 92 L -48 92 C -56 -10, -48 -110, 0 -180 Z" fill="#F4EFE6" />
      <path d="M 0 -180 C 30 -128, 36 -80, 36 -60 L -36 -60 C -36 -80, -30 -128, 0 -180 Z" fill="${spec.primaryColor || '#C83E37'}" />
      <path d="M -48 44 L -94 114 L -48 92 Z" fill="${spec.primaryColor || '#C83E37'}" />
      <path d="M 48 44 L 94 114 L 48 92 Z" fill="${spec.primaryColor || '#C83E37'}" />
      <circle cx="0" cy="-10" r="24" fill="#1D2A44" stroke="#9AA6B8" stroke-width="6" />
      <circle cx="-7" cy="-16" r="6" fill="#FFFFFF" opacity="0.4" />
      <rect x="-28" y="92" width="56" height="18" rx="4" fill="#2A2C36" />
    </g>
    <!-- Distant Horizon Cloud Bank -->
    <circle cx="${Math.round(w * 0.28)}" cy="${h}" r="${Math.round(h * 0.24)}" fill="#E9E4DB" opacity="0.16" />
    <circle cx="${Math.round(w * 0.72)}" cy="${h}" r="${Math.round(h * 0.24)}" fill="#E9E4DB" opacity="0.14" />
  `;
}

function renderSpaceScene(w: number, h: number, spec: PromptArtSpec): string {
  const cx = Math.round(w * (0.45 + (seededRand(spec.seed, 19) - 0.5) * 0.2));
  const cy = Math.round(h * 0.46);
  const pr = Math.round(Math.min(w, h) * 0.19);
  return `
    ${renderStars(w, h, spec.seed, 72, 0.94)}
    <ellipse cx="${Math.round(w * 0.25)}" cy="${Math.round(h * 0.7)}" rx="${Math.round(w * 0.35)}" ry="${Math.round(h * 0.18)}" fill="${spec.accent}" opacity="0.18" />
    <ellipse cx="${Math.round(w * 0.78)}" cy="${Math.round(h * 0.24)}" rx="${Math.round(w * 0.28)}" ry="${Math.round(h * 0.14)}" fill="${spec.highlight}" opacity="0.12" />
    <!-- Back Ring -->
    <ellipse cx="${cx}" cy="${cy}" rx="${Math.round(pr * 2.15)}" ry="${Math.round(pr * 0.46)}" fill="none" stroke="${spec.highlight}" stroke-width="${Math.round(pr * 0.18)}" opacity="0.45" transform="rotate(-18 ${cx} ${cy})" />
    <!-- Planet Body -->
    <circle cx="${cx}" cy="${cy}" r="${pr}" fill="${spec.primaryColor || spec.accent}" />
    <path d="M ${cx - pr} ${cy} A ${pr} ${pr} 0 0 0 ${cx + pr} ${cy} A ${pr} ${Math.round(pr * 0.65)} 0 0 1 ${cx - pr} ${cy} Z" fill="${spec.shadow}" opacity="0.58" />
    <circle cx="${cx - Math.round(pr * 0.32)}" cy="${cy - Math.round(pr * 0.32)}" r="${Math.round(pr * 0.2)}" fill="${spec.highlight}" opacity="0.28" />
    <!-- Front Ring Arc -->
    <path d="M ${cx - Math.round(pr * 2.1)} ${cy} A ${Math.round(pr * 2.15)} ${Math.round(pr * 0.46)} 0 0 0 ${cx + Math.round(pr * 2.1)} ${cy}" fill="none" stroke="${spec.highlight}" stroke-width="${Math.round(pr * 0.14)}" opacity="0.85" transform="rotate(-18 ${cx} ${cy})" />
    <!-- Small Orbiting Moon -->
    <circle cx="${cx + Math.round(pr * 1.45)}" cy="${cy - Math.round(pr * 1.05)}" r="${Math.round(pr * 0.2)}" fill="#E9E2D4" />
  `;
}

function renderCityScene(w: number, h: number, spec: PromptArtSpec): string {
  const streetY = Math.round(h * 0.74);
  return `
    ${spec.timeOfDay === 'night' ? renderStars(w, h, spec.seed, 28, 0.35) : ''}
    ${renderMoonOrSun(w, h, spec)}
    ${renderCityBackdrop(w, h, spec, streetY)}
    <rect x="0" y="${streetY}" width="${w}" height="${h - streetY}" fill="#0F1016" />
    <line x1="0" y1="${streetY + 4}" x2="${w}" y2="${streetY + 4}" stroke="${spec.accent}" stroke-width="3" opacity="0.48" />
    <rect x="${Math.round(w * 0.12)}" y="${streetY + 26}" width="${Math.round(w * 0.18)}" height="12" rx="6" fill="${spec.highlight}" opacity="0.16" />
    <rect x="${Math.round(w * 0.56)}" y="${streetY + 42}" width="${Math.round(w * 0.22)}" height="12" rx="6" fill="${spec.accent}" opacity="0.22" />
    ${renderWeather(w, h, spec)}
  `;
}

function renderOceanScene(w: number, h: number, spec: PromptArtSpec, withLighthouse: boolean): string {
  const seaY = Math.round(h * 0.62);
  const wave = (y: number, amp: number, phase: number) => {
    const pts = [`M 0 ${h}`, `L 0 ${y}`];
    for (let i = 1; i <= 10; i++) {
      const x = Math.round((w / 10) * i);
      pts.push(`L ${x} ${Math.round(y + Math.sin(i * 1.1 + phase) * amp)}`);
    }
    pts.push(`L ${w} ${h}`, 'Z');
    return pts.join(' ');
  };
  const sc = Math.min(w, h) / 720;
  const boatX = Math.round(w * 0.36);

  return `
    ${spec.timeOfDay === 'night' ? renderStars(w, h, spec.seed, 28, 0.48) : ''}
    ${renderMoonOrSun(w, h, spec)}
    <path d="${wave(seaY, 14, 0.4)}" fill="#1E5F74" opacity="0.92" />
    <path d="${wave(seaY + 46, 18, 1.8)}" fill="#144354" />
    <path d="${wave(seaY + 102, 22, 3.2)}" fill="#0D2835" />
    ${
      withLighthouse
        ? `
          <g transform="translate(${Math.round(w * 0.72)}, ${seaY + 18}) scale(${sc.toFixed(3)})">
            <polygon points="-14,-210 -620,-340 -620,-110 -14,-186" fill="${spec.highlight}" opacity="0.22" />
            <ellipse cx="0" cy="18" rx="95" ry="26" fill="${spec.shadow}" />
            <polygon points="-32,0 -20,-195 20,-195 32,0" fill="#F2EDE4" />
            <polygon points="-29,-52 29,-52 26,-92 -26,-92" fill="${spec.primaryColor || '#C83E37'}" />
            <polygon points="-24,-132 24,-132 21,-168 -21,-168" fill="${spec.primaryColor || '#C83E37'}" />
            <rect x="-24" y="-212" width="48" height="22" fill="${spec.highlight}" />
            <polygon points="-30,-212 0,-244 30,-212" fill="${spec.shadow}" />
          </g>
        `
        : `
          <g transform="translate(${boatX}, ${seaY + 10}) scale(${sc.toFixed(3)})">
            <path d="M -54 0 L 58 0 L 38 22 L -38 22 Z" fill="${spec.shadow}" />
            <polygon points="-4,-2 -4,-118 44,-14" fill="#FAF5EA" />
            <polygon points="-12,-2 -12,-90 -46,-14" fill="${spec.accent}" opacity="0.92" />
          </g>
        `
    }
    ${renderWeather(w, h, spec)}
  `;
}

function renderFlowerScene(w: number, h: number, spec: PromptArtSpec): string {
  const cx = Math.round(w * 0.5);
  const cy = Math.round(h * 0.44);
  const r = Math.round(Math.min(w, h) * 0.19);
  const petalColor = spec.primaryColor || spec.accent;
  const petals = Array.from({ length: 12 }, (_, i) => {
    const angle = i * 30;
    const op = i % 2 === 0 ? '0.94' : '0.78';
    return `<ellipse cx="${cx}" cy="${cy - Math.round(r * 0.78)}" rx="${Math.round(r * 0.34)}" ry="${Math.round(r * 0.86)}" fill="${petalColor}" opacity="${op}" transform="rotate(${angle} ${cx} ${cy})" />`;
  }).join('\n');
  return `
    <path d="M ${cx} ${cy + r * 0.4} Q ${cx - 24} ${Math.round(h * 0.72)} ${cx + 8} ${h}" stroke="#2D5A3D" stroke-width="18" fill="none" stroke-linecap="round" />
    <ellipse cx="${cx - 68}" cy="${Math.round(h * 0.72)}" rx="74" ry="26" fill="#3B724E" transform="rotate(-26 ${cx - 68} ${Math.round(h * 0.72)})" />
    <ellipse cx="${cx + 72}" cy="${Math.round(h * 0.78)}" rx="70" ry="24" fill="#2A5339" transform="rotate(24 ${cx + 72} ${Math.round(h * 0.78)})" />
    ${petals}
    <circle cx="${cx}" cy="${cy}" r="${Math.round(r * 0.42)}" fill="${spec.highlight}" />
    <circle cx="${cx}" cy="${cy}" r="${Math.round(r * 0.24)}" fill="#C48636" />
    ${renderWeather(w, h, spec)}
  `;
}

function renderForestScene(w: number, h: number, spec: PromptArtSpec): string {
  const groundY = Math.round(h * 0.82);
  const trees = Array.from({ length: 11 }, (_, i) => {
    const tx = Math.round((w / 10) * i + (seededRand(spec.seed, i * 17) - 0.5) * 36);
    const th = Math.round(h * (0.38 + seededRand(spec.seed, i * 23) * 0.34));
    const tw = Math.round(52 + seededRand(spec.seed, i * 29) * 48);
    const fill = i % 3 === 0 ? '#182D21' : i % 3 === 1 ? '#234231' : '#315A42';
    return [
      `<rect x="${tx - 8}" y="${groundY - Math.round(th * 0.28)}" width="16" height="${Math.round(th * 0.34)}" fill="#261B16" />`,
      `<polygon points="${tx},${groundY - th} ${tx - tw},${groundY - Math.round(th * 0.2)} ${tx + tw},${groundY - Math.round(th * 0.2)}" fill="${fill}" />`,
      `<polygon points="${tx},${groundY - Math.round(th * 1.12)} ${tx - Math.round(tw * 0.76)},${groundY - Math.round(th * 0.48)} ${tx + Math.round(tw * 0.76)},${groundY - Math.round(th * 0.48)}" fill="${fill}" />`,
    ].join('\n');
  }).join('\n');
  return `
    ${renderMoonOrSun(w, h, spec)}
    ${trees}
    <rect x="0" y="${groundY}" width="${w}" height="${h - groundY}" fill="${spec.shadow}" />
    ${renderWeather(w, h, spec)}
  `;
}

function renderCoffeeScene(w: number, h: number, spec: PromptArtSpec): string {
  const cx = Math.round(w * 0.5);
  const tableY = Math.round(h * 0.7);
  const sc = Math.min(w, h) / 720;
  return `
    <rect x="0" y="${tableY}" width="${w}" height="${h - tableY}" fill="${spec.shadow}" />
    <g transform="translate(${cx}, ${tableY}) scale(${sc.toFixed(3)})">
      <!-- Steam Wisps -->
      <path d="M -38 -190 C -62 -236, -12 -272, -36 -318" stroke="${spec.highlight}" stroke-width="10" fill="none" stroke-linecap="round" opacity="0.48" />
      <path d="M 6 -202 C 32 -252, -16 -290, 12 -338" stroke="${spec.highlight}" stroke-width="10" fill="none" stroke-linecap="round" opacity="0.62" />
      <path d="M 46 -184 C 70 -226, 28 -258, 52 -300" stroke="${spec.highlight}" stroke-width="8" fill="none" stroke-linecap="round" opacity="0.38" />
      <!-- Saucer & Handle -->
      <ellipse cx="0" cy="8" rx="164" ry="26" fill="#E9DFD2" />
      <path d="M 102 -128 C 174 -128, 174 -34, 102 -34" stroke="#F4ECE1" stroke-width="24" fill="none" />
      <!-- Ceramic Cup -->
      <path d="M -108 -150 L 108 -150 L 92 -22 C 88 2, -88 2, -92 -22 Z" fill="${spec.primaryColor || '#FAF3E7'}" />
      <ellipse cx="0" cy="-150" rx="108" ry="22" fill="#47281B" />
      <ellipse cx="0" cy="-150" rx="76" ry="12" fill="#9E623D" opacity="0.58" />
    </g>
  `;
}

function renderMusicScene(w: number, h: number, spec: PromptArtSpec): string {
  const cx = Math.round(w * 0.5);
  const cy = Math.round(h * 0.5);
  const r = Math.round(Math.min(w, h) * 0.34);
  const grooves = [0.88, 0.76, 0.64, 0.52].map(
    (f) => `<circle cx="${cx}" cy="${cy}" r="${Math.round(r * f)}" fill="none" stroke="#FFFFFF" stroke-width="1.5" opacity="0.14" />`,
  ).join('\n');
  return `
    <!-- Soundwave Rings -->
    <circle cx="${cx}" cy="${cy}" r="${Math.round(r * 1.28)}" fill="none" stroke="${spec.accent}" stroke-width="3" opacity="0.22" />
    <circle cx="${cx}" cy="${cy}" r="${Math.round(r * 1.5)}" fill="none" stroke="${spec.highlight}" stroke-width="2" opacity="0.14" />
    <!-- Vinyl Disc -->
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#141316" />
    ${grooves}
    <circle cx="${cx}" cy="${cy}" r="${Math.round(r * 0.36)}" fill="${spec.accent}" />
    <circle cx="${cx}" cy="${cy}" r="${Math.round(r * 0.08)}" fill="#FAF9F5" />
    <!-- Tonearm -->
    <line x1="${cx + Math.round(r * 0.96)}" y1="${cy - Math.round(r * 0.72)}" x2="${cx + Math.round(r * 0.42)}" y2="${cy + Math.round(r * 0.16)}" stroke="${spec.highlight}" stroke-width="10" stroke-linecap="round" />
    <circle cx="${cx + Math.round(r * 0.96)}" cy="${cy - Math.round(r * 0.72)}" r="20" fill="#2E2C33" stroke="${spec.highlight}" stroke-width="4" />
  `;
}

function renderCastleScene(w: number, h: number, spec: PromptArtSpec): string {
  const groundY = Math.round(h * 0.76);
  const cx = Math.round(w * 0.5);
  const sc = Math.min(w, h) / 720;
  return `
    ${spec.timeOfDay === 'night' ? renderStars(w, h, spec.seed, 42, 0.55) : ''}
    ${renderMoonOrSun(w, h, spec)}
    <rect x="0" y="${groundY}" width="${w}" height="${h - groundY}" fill="${spec.shadow}" />
    <g transform="translate(${cx}, ${groundY}) scale(${sc.toFixed(3)})">
      <rect x="-180" y="-160" width="360" height="170" fill="#1C1824" />
      <rect x="-188" y="-250" width="66" height="260" fill="#241F2E" />
      <rect x="122" y="-250" width="66" height="260" fill="#241F2E" />
      <rect x="-52" y="-310" width="104" height="320" fill="#2A2336" />
      <polygon points="-198,-250 -155,-342 -112,-250" fill="${spec.primaryColor || spec.accent}" />
      <polygon points="112,-250 155,-342 198,-250" fill="${spec.primaryColor || spec.accent}" />
      <polygon points="-64,-310 0,-428 64,-310" fill="${spec.primaryColor || spec.accent}" />
      <path d="M -36 10 L -36 -66 A 36 36 0 0 1 36 -66 L 36 10 Z" fill="${spec.highlight}" opacity="0.88" />
      <rect x="-164" y="-208" width="18" height="32" rx="9" fill="${spec.highlight}" opacity="0.8" />
      <rect x="146" y="-208" width="18" height="32" rx="9" fill="${spec.highlight}" opacity="0.8" />
      <rect x="-14" y="-242" width="28" height="44" rx="14" fill="${spec.highlight}" opacity="0.85" />
    </g>
    ${renderWeather(w, h, spec)}
  `;
}

function renderCabinScene(w: number, h: number, spec: PromptArtSpec): string {
  const groundY = Math.round(h * 0.76);
  const cx = Math.round(w * 0.5);
  const sc = Math.min(w, h) / 720;
  return `
    ${renderForestScene(w, h, spec)}
    <g transform="translate(${cx}, ${groundY + 12}) scale(${sc.toFixed(3)})">
      <rect x="52" y="-176" width="26" height="68" fill="#2E2522" />
      <circle cx="68" cy="-214" r="18" fill="#FAF9F5" opacity="0.22" />
      <circle cx="88" cy="-252" r="24" fill="#FAF9F5" opacity="0.16" />
      <rect x="-112" y="-110" width="224" height="120" fill="#462F24" />
      <polygon points="-138,-106 0,-210 138,-106" fill="${spec.weather === 'snow' ? '#EFECE6' : '#261D1A'}" />
      <rect x="-24" y="-64" width="48" height="74" fill="#2B1C16" />
      <rect x="-86" y="-76" width="44" height="42" rx="3" fill="${spec.highlight}" opacity="0.92" />
      <rect x="42" y="-76" width="44" height="42" rx="3" fill="${spec.highlight}" opacity="0.92" />
    </g>
  `;
}

function renderPyramidDesertScene(w: number, h: number, spec: PromptArtSpec): string {
  const groundY = Math.round(h * 0.72);
  const cx = Math.round(w * 0.5);
  const sc = Math.min(w, h) / 720;
  return `
    ${renderMoonOrSun(w, h, spec)}
    <!-- Back Pyramid -->
    <polygon points="${cx - Math.round(310 * sc)},${groundY} ${cx - Math.round(130 * sc)},${groundY - Math.round(210 * sc)} ${cx + Math.round(30 * sc)},${groundY}" fill="#A6653B" />
    <polygon points="${cx - Math.round(130 * sc)},${groundY - Math.round(210 * sc)} ${cx + Math.round(30 * sc)},${groundY} ${cx - Math.round(105 * sc)},${groundY}" fill="#6B3C26" opacity="0.65" />
    <!-- Main Pyramid -->
    <polygon points="${cx - Math.round(120 * sc)},${groundY + 12} ${cx + Math.round(110 * sc)},${groundY - Math.round(290 * sc)} ${cx + Math.round(340 * sc)},${groundY + 12}" fill="#D9985A" />
    <polygon points="${cx + Math.round(110 * sc)},${groundY - Math.round(290 * sc)} ${cx + Math.round(340 * sc)},${groundY + 12} ${cx + Math.round(145 * sc)},${groundY + 12}" fill="#7C4428" opacity="0.72" />
    <!-- Sweeping Dunes -->
    <path d="M 0 ${h} L 0 ${groundY + 16} Q ${Math.round(w * 0.35)} ${groundY - 22} ${Math.round(w * 0.72)} ${groundY + 24} T ${w} ${groundY - 6} L ${w} ${h} Z" fill="#3D221A" />
  `;
}

function renderRobotScene(w: number, h: number, spec: PromptArtSpec): string {
  const cx = Math.round(w * 0.5);
  const cy = Math.round(h * 0.54);
  const sc = Math.min(w, h) / 720;
  return `
    ${renderStars(w, h, spec.seed, 24, 0.9)}
    <g transform="translate(${cx}, ${cy}) scale(${sc.toFixed(3)})">
      <line x1="0" y1="-186" x2="0" y2="-242" stroke="${spec.highlight}" stroke-width="8" />
      <circle cx="0" cy="-252" r="14" fill="${spec.accent}" />
      <rect x="-106" y="-186" width="212" height="164" rx="34" fill="#DCD8CE" />
      <rect x="-78" y="-142" width="156" height="62" rx="18" fill="#181A22" />
      <circle cx="-34" cy="-111" r="16" fill="${spec.isNeon ? '#5EF2FF' : spec.accent}" />
      <circle cx="34" cy="-111" r="16" fill="${spec.isNeon ? '#5EF2FF' : spec.accent}" />
      <rect x="-32" y="-56" width="64" height="10" rx="5" fill="#7D7A72" />
      <rect x="-126" y="-134" width="20" height="58" rx="8" fill="${spec.accent}" />
      <rect x="106" y="-134" width="20" height="58" rx="8" fill="${spec.accent}" />
      <rect x="-88" y="4" width="176" height="146" rx="26" fill="#C4BFB3" />
      <circle cx="0" cy="76" r="28" fill="#181A22" />
      <circle cx="0" cy="76" r="14" fill="${spec.accent}" />
    </g>
  `;
}

function renderDragonScene(w: number, h: number, spec: PromptArtSpec): string {
  const cx = Math.round(w * 0.5);
  const cy = Math.round(h * 0.48);
  const sc = Math.min(w, h) / 720;
  return `
    ${renderMoonOrSun(w, h, spec)}
    <g transform="translate(${cx}, ${cy}) scale(${sc.toFixed(3)})">
      <path d="M -30 0 C -110 -150, -280 -190, -340 -60 C -260 -70, -200 -20, -140 24 C -100 -8, -60 -4, -30 0 Z" fill="${spec.shadow}" />
      <path d="M 30 0 C 120 -150, 290 -190, 340 -60 C 260 -70, 200 -20, 140 24 C 100 -8, 60 -4, 30 0 Z" fill="${spec.primaryColor || spec.shadow}" />
      <path d="M 0 10 C 48 -46, 98 -82, 134 -64 C 108 -34, 80 -14, 46 28 Z" fill="${spec.shadow}" />
      <path d="M -28 24 C -12 108, -82 146, -158 190 C -100 120, -64 68, -42 18 Z" fill="${spec.shadow}" />
      <circle cx="116" cy="-56" r="5" fill="${spec.highlight}" />
    </g>
    <path d="M 0 ${h} L 0 ${Math.round(h * 0.78)} Q ${Math.round(w * 0.35)} ${Math.round(h * 0.68)} ${Math.round(w * 0.7)} ${Math.round(h * 0.8)} T ${w} ${Math.round(h * 0.72)} L ${w} ${h} Z" fill="${spec.shadow}" opacity="0.65" />
  `;
}

function renderMountainSunsetScene(w: number, h: number, spec: PromptArtSpec): string {
  const ridgePath = (baseY: number, amp: number, phase: number) => {
    const pts: string[] = [`M 0 ${h}`, `L 0 ${Math.round(baseY)}`];
    const segs = 12;
    for (let i = 1; i <= segs; i++) {
      const x = Math.round((w / segs) * i);
      const wave =
        Math.sin(i * 0.85 + phase) * amp +
        Math.cos(i * 1.45 + phase * 1.7) * (amp * 0.48);
      pts.push(`L ${x} ${Math.round(baseY + wave)}`);
    }
    pts.push(`L ${w} ${h}`, 'Z');
    return pts.join(' ');
  };
  return `
    ${renderStars(w, h, spec.seed, spec.timeOfDay === 'night' ? 42 : 18, 0.48)}
    ${renderMoonOrSun(w, h, spec)}
    <path d="${ridgePath(h * 0.58, h * 0.08, (spec.seed % 7) + 0.4)}" fill="${spec.accent}" opacity="0.54" />
    <path d="${ridgePath(h * 0.68, h * 0.065, (spec.seed % 11) + 1.8)}" fill="#4E2627" opacity="0.9" />
    <path d="${ridgePath(h * 0.80, h * 0.045, (spec.seed % 13) + 3.1)}" fill="#1E181A" />
    ${renderWeather(w, h, spec)}
  `;
}

function renderAbstractScene(w: number, h: number, spec: PromptArtSpec): string {
  const shapes: string[] = [];
  const count = 9;
  for (let i = 0; i < count; i++) {
    const kind = Math.floor(seededRand(spec.seed, i * 13 + 7) * 3);
    const sx = Math.round(seededRand(spec.seed, i * 17 + 2) * w);
    const sy = Math.round(seededRand(spec.seed, i * 23 + 3) * h);
    const sr = Math.round(Math.min(w, h) * (0.09 + seededRand(spec.seed, i * 29 + 5) * 0.24));
    const color = spec.palette[(i + (spec.seed % 5)) % spec.palette.length];
    const op = (0.45 + seededRand(spec.seed, i * 31 + 11) * 0.48).toFixed(2);
    if (kind === 0) {
      shapes.push(`<circle cx="${sx}" cy="${sy}" r="${sr}" fill="${color}" opacity="${op}" />`);
    } else if (kind === 1) {
      const rot = Math.round(seededRand(spec.seed, i * 37) * 180);
      shapes.push(`<rect x="${sx - sr}" y="${sy - Math.round(sr * 0.45)}" width="${sr * 2}" height="${Math.round(sr * 0.9)}" rx="${Math.round(sr * 0.25)}" fill="${color}" opacity="${op}" transform="rotate(${rot} ${sx} ${sy})" />`);
    } else {
      shapes.push(`<polygon points="${sx},${sy - sr} ${sx + sr},${sy + sr} ${sx - sr},${sy + sr}" fill="${color}" opacity="${op}" />`);
    }
  }
  const arcX = Math.round(w * (0.3 + seededRand(spec.seed, 99) * 0.4));
  const arcY = Math.round(h * (0.3 + seededRand(spec.seed, 103) * 0.4));
  shapes.push(
    `<circle cx="${arcX}" cy="${arcY}" r="${Math.round(Math.min(w, h) * 0.28)}" fill="none" stroke="${spec.accent}" stroke-width="6" opacity="0.68" />`,
  );
  return shapes.join('\n');
}

export function buildDeterministicSvgArtwork(
  prompt: string,
  aspectRatio: ImageAspectRatio,
): { title: string; description: string; palette: string[]; svgMarkup: string } {
  const { width, height } = ASPECT_RATIO_DIMENSIONS[aspectRatio];
  const spec = analyzePromptForArt(prompt);

  let sceneBody = '';
  switch (spec.scene) {
    case 'vehicle':
      sceneBody = renderVehicleScene(width, height, spec);
      break;
    case 'cat':
      sceneBody = renderCatScene(width, height, spec);
      break;
    case 'dog':
      sceneBody = renderDogScene(width, height, spec);
      break;
    case 'bird':
      sceneBody = renderBirdScene(width, height, spec);
      break;
    case 'observatory':
      sceneBody = renderObservatoryScene(width, height, spec);
      break;
    case 'rocket':
      sceneBody = renderRocketScene(width, height, spec);
      break;
    case 'space':
      sceneBody = renderSpaceScene(width, height, spec);
      break;
    case 'city':
      sceneBody = renderCityScene(width, height, spec);
      break;
    case 'lighthouse_ocean':
      sceneBody = renderOceanScene(width, height, spec, true);
      break;
    case 'ocean':
      sceneBody = renderOceanScene(width, height, spec, false);
      break;
    case 'flower':
      sceneBody = renderFlowerScene(width, height, spec);
      break;
    case 'forest':
      sceneBody = renderForestScene(width, height, spec);
      break;
    case 'coffee':
      sceneBody = renderCoffeeScene(width, height, spec);
      break;
    case 'music':
      sceneBody = renderMusicScene(width, height, spec);
      break;
    case 'castle':
      sceneBody = renderCastleScene(width, height, spec);
      break;
    case 'cabin':
      sceneBody = renderCabinScene(width, height, spec);
      break;
    case 'pyramid_desert':
      sceneBody = renderPyramidDesertScene(width, height, spec);
      break;
    case 'robot':
      sceneBody = renderRobotScene(width, height, spec);
      break;
    case 'dragon':
      sceneBody = renderDragonScene(width, height, spec);
      break;
    case 'mountain_sunset':
      sceneBody = renderMountainSunsetScene(width, height, spec);
      break;
    default:
      sceneBody = renderAbstractScene(width, height, spec);
  }

  const rawTitle = prompt
    .replace(/^\/imagine\s+/i, '')
    .trim()
    .slice(0, 60);
  const title = rawTitle ? rawTitle[0].toUpperCase() + rawTitle.slice(1) : 'Generated Artwork';

  const rawSvg = `
    <defs>
      <linearGradient id="vesperSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${spec.skyTop}" />
        <stop offset="52%" stop-color="${spec.skyMid}" />
        <stop offset="100%" stop-color="${spec.skyBottom}" />
      </linearGradient>
      <radialGradient id="vesperGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${spec.highlight}" stop-opacity="0.92" />
        <stop offset="48%" stop-color="${spec.accent}" stop-opacity="0.35" />
        <stop offset="100%" stop-color="${spec.accent}" stop-opacity="0" />
      </radialGradient>
    </defs>
    <rect width="${width}" height="${height}" fill="url(#vesperSky)" />
    ${sceneBody}
  `;

  return {
    title,
    description: spec.description,
    palette: spec.palette,
    svgMarkup: sanitizeSvgArtwork(rawSvg, width, height),
  };
}
