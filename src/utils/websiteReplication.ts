/**
 * Vesper Website Copy & Master-Prompt Blueprint Engine
 *
 * Parses complex multi-section master prompts and "copy / same as this website"
 * instructions (including public reference HTML inspection summaries) so Vesper
 * reproduces the exact brand identity, color tokens, navigation, typography,
 * layout sections, and interactive capabilities with zero false admin blocks.
 */

export interface PublicSiteBlueprint {
  url: string;
  title?: string;
  description?: string;
  themeColor?: string;
  navLabels: string[];
  headings: string[];
  leadCopy?: string;
  ctaLabels: string[];
  hexPalette: string[];
  looksDark?: boolean;
}

export interface MasterSectionSpec {
  id: string;
  heading: string;
  summary: string;
}

export interface MasterWebsiteBlueprint {
  isReplicationOrMaster: boolean;
  brandTitle?: string;
  themeMode?: 'dark' | 'light';
  bgHex?: string;
  surfaceHex?: string;
  accentHex?: string;
  fontFamilies: string[];
  navLabels: string[];
  sections: MasterSectionSpec[];
  heroHeadline?: string;
  heroSubtitle?: string;
  primaryCtaLabel?: string;
  requirementsChecklist: string[];
  referenceUrls: string[];
}

const STANDALONE_AUDIT_OR_FEED_RE =
  /^\s*(?:please\s+)?(?:audit|diagnose|scan|feed\s+data|update\s+project|review\s+(?:my|our|the)\s+(?:website|websites|projects?|sites?)|inspect\s+(?:my|our|the)\s+(?:website|websites|projects?|sites?))\b/i;

const COPY_OR_CLONE_PHRASE_RE =
  /\b(?:make\s+(?:a|an|the|exact)?\s*copy|exact\s+copy|copy\s+(?:of|my|our|the|this|a|an|that|websites?|sites?|pages?|https?:\/\/|(?:the\s+)?cosmos|cosmso|semicolon)|same\s+(?:as|like)|make\s+(?:the\s+)?same|clone(?:\s+of)?|replica(?:te)?|re-?create|remake|mirror|duplicate|mimic|emulate|rebuild(?:\s+(?:my|our|the|this))?|match\s+(?:the\s+)?(?:layout|design|website|site))\b/i;

const BUILD_ACTION_RE =
  /(?:\b(?:create|build|make|design|generate|code|write|develop|craft|launch|copy|clone|replicate|recreate|re-create|remake|mirror|rebuild|redesign|mimic|emulate|banao|banaye|banakar)\b|बनाओ|बनाइए|बनाना|तैयार\s*करो|डिज़ाइन\s*करो)/i;

const WEBSITE_TARGET_RE =
  /(?:\b(?:website|websites|web\s*page|webpage|landing\s*page|portfolio|web\s*app|application|software|platform|dashboard|site|sites|html|homepage|storefront|ecommerce|e-?commerce|layout|ui|frontend|hero\s+section|navbar|blog(?!\s+post\b))\b|वेबसाइट|वेबपेज|पोर्टफोलियो|ऐप)/i;

const NAMED_STUDIO_SITE_RE =
  /\b(?:the\s+cosmos|cosmso(?:\.punah\.pro)?|cosmos(?:\.punah\.pro)?|semicolon(?:\.punah\.pro)?)\b/i;

/**
 * Returns true when the prompt is clearly asking to build, copy, clone,
 * recreate, or follow a master website design prompt—even if it mentions
 * "the cosmos", "semicolon", or "check/inspect this layout".
 */
export function hasWebsiteBuildOrCopySignal(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const q = trimmed.toLowerCase();

  // Explicit admin "feed data for <site>:" is always a project feed command
  if (/^\s*(?:please\s+)?feed\s+data\s+for\b/i.test(q)) {
    return false;
  }

  // Pure standalone audit / feed data requests must remain audits
  if (
    STANDALONE_AUDIT_OR_FEED_RE.test(q) &&
    !COPY_OR_CLONE_PHRASE_RE.test(q) &&
    !/\b(?:create|build|make|generate|code|develop|craft|recreate|re-create|remake|clone|copy\s+(?:of|website|site|the|my)|mirror|replicate)\b[\s\S]{0,60}\b(?:website|websites|site|sites|web\s*page|webpage|landing\s*page|copy|app|cosmos|cosmso|semicolon)\b/i.test(
      q,
    )
  ) {
    return false;
  }

  // 1. Explicit copy / clone / same-as / mirror / replicate website requests
  if (
    COPY_OR_CLONE_PHRASE_RE.test(q) &&
    (WEBSITE_TARGET_RE.test(q) || NAMED_STUDIO_SITE_RE.test(q) || /https?:\/\/|\b(?:[a-z0-9-]+\.)+(?:com|org|net|io|dev|app|pro|co|ai|tech|studio|design|in)\b/i.test(q))
  ) {
    return true;
  }

  // 2. Named websites ("the cosmos" / "cosmso.punah.pro" / "semicolon.punah.pro") with build/copy/design verbs
  if (
    NAMED_STUDIO_SITE_RE.test(q) &&
    BUILD_ACTION_RE.test(q) &&
    (WEBSITE_TARGET_RE.test(q) || /\b(?:design|page|layout|dark|theme|clone|mirror|same|like)\b/i.test(q) || /\bcopy\s+(?:the\s+|my\s+)?(?:cosmos|cosmso|semicolon|websites?|sites?)\b/i.test(q) || /\b(?:cosmos|cosmso)\b[\s\S]{0,20}\bsemicolon\b/i.test(q))
  ) {
    return true;
  }

  // 3. Long master specification prompt describing UI architecture (>= 220 chars)
  if (
    trimmed.length >= 220 &&
    BUILD_ACTION_RE.test(q) &&
    !/\b(?:blog\s+post|essay|article|report|summary|email)\b/i.test(q) &&
    /\b(hero|navbar|navigation|header|section|sections|footer|palette|typography|responsive|cards|grid)\b/i.test(
      q,
    )
  ) {
    return true;
  }

  return false;
}

export function extractReferenceUrlsFromPrompt(prompt: string): string[] {
  const found = new Set<string>();
  const urlMatches = prompt.match(/https?:\/\/[^\s"'<>)]+/gi) ?? [];
  for (const raw of urlMatches) {
    const cleaned = raw.replace(/[.,;!?]+$/g, '');
    if (cleaned.length >= 10) {
      found.add(cleaned);
    }
  }

  // Also capture explicit bare domains like cosmso.punah.pro / semicolon.punah.pro / example.com
  const domainMatches =
    prompt.match(/\b(?:[a-z0-9-]+\.)+(?:com|org|net|io|dev|app|pro|co|ai|tech|studio|design|in)\b/gi) ??
    [];
  for (const dom of domainMatches) {
    const lower = dom.toLowerCase();
    const normalized = lower === 'cosmos.punah.pro' ? 'https://cosmso.punah.pro/' : `https://${lower}/`;
    if (!Array.from(found).some((u) => u.toLowerCase().includes(lower))) {
      found.add(normalized);
    }
  }

  // Infer public Cosmos / Semicolon URLs when copying by brand name without explicit domain
  if (hasWebsiteBuildOrCopySignal(prompt) && COPY_OR_CLONE_PHRASE_RE.test(prompt)) {
    const lowerPrompt = prompt.toLowerCase();
    if (
      /\b(?:the\s+cosmos|cosmso|cosmos)\b/.test(lowerPrompt) &&
      !Array.from(found).some((u) => /cosmso|cosmos/i.test(u))
    ) {
      found.add('https://cosmso.punah.pro/');
    }
    if (
      /\bsemicolon\b/.test(lowerPrompt) &&
      !Array.from(found).some((u) => /semicolon/i.test(u))
    ) {
      found.add('https://semicolon.punah.pro/');
    }
  }

  return Array.from(found).slice(0, 3);
}

function stripTags(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPublicHtmlBlueprint(
  html: string,
  sourceUrl: string,
): PublicSiteBlueprint {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]).slice(0, 90) : undefined;

  const descMatch =
    html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*name=["']description["']/i);
  const description = descMatch ? stripTags(descMatch[1]).slice(0, 220) : undefined;

  const themeColorMatch =
    html.match(/<meta[^>]*name=["']theme-color["'][^>]*content=["'](#[0-9a-fA-F]{3,8})["']/i);
  const themeColor = themeColorMatch?.[1];

  const navBlock = html.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/i)?.[1] ?? '';
  const navLabels = Array.from(
    new Set(
      [...navBlock.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)]
        .map((m) => stripTags(m[1]))
        .filter((lbl) => lbl.length >= 2 && lbl.length <= 32),
    ),
  ).slice(0, 8);

  const headings = Array.from(
    new Set(
      [...html.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
        .map((m) => stripTags(m[1]))
        .filter((h) => h.length >= 3 && h.length <= 100),
    ),
  ).slice(0, 14);

  const ctaLabels = Array.from(
    new Set(
      [...html.matchAll(/<(?:button|a)\b[^>]*class=["'][^"']*(?:btn|cta|primary|button)[^"']*["'][^>]*>([\s\S]*?)<\/(?:button|a)>/gi)]
        .map((m) => stripTags(m[1]))
        .filter((c) => c.length >= 2 && c.length <= 36),
    ),
  ).slice(0, 5);

  const leadParagraph = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => stripTags(m[1]))
    .find((p) => p.length >= 30 && p.length <= 320);

  const styleContent = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)]
    .map((m) => m[1] || '')
    .join('\n');
  const hexPalette = Array.from(
    new Set(
      (styleContent.match(/#[0-9a-fA-F]{6}\b/g) ?? []).map((h) => h.toLowerCase()),
    ),
  ).slice(0, 8);

  const looksDark =
    /#0[0-9a-f]{5}|#1[0-5][0-9a-f]{4}|background\s*:\s*(?:#0|#1|rgb\(\s*[0-2]?\d\s*,|black)/i.test(
      styleContent,
    );

  return {
    url: sourceUrl,
    title,
    description,
    themeColor,
    navLabels,
    headings,
    leadCopy: leadParagraph,
    ctaLabels,
    hexPalette,
    looksDark,
  };
}

function slugifyId(raw: string, idx: number): string {
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return clean || `section-${idx + 1}`;
}

export function extractMasterWebsiteBlueprint(
  prompt: string,
  publicReferences: PublicSiteBlueprint[] = [],
): MasterWebsiteBlueprint {
  const trimmed = prompt.trim();
  const q = trimmed.toLowerCase();
  const referenceUrls = extractReferenceUrlsFromPrompt(trimmed);
  const isReplicationOrMaster =
    COPY_OR_CLONE_PHRASE_RE.test(q) ||
    trimmed.length >= 220 ||
    publicReferences.length > 0;

  // 1. Extract explicit Brand / Website Title cleanly
  let brandTitle: string | undefined;
  const mentionsCosmos = /\b(the\s+cosmos|cosmso(?:\.punah\.pro)?|cosmos(?:\.punah\.pro)?)\b/i.test(
    trimmed,
  );
  const mentionsSemicolon = /\bsemicolon(?:\.punah\.pro)?\b/i.test(trimmed);

  const explicitBrandLine = trimmed.match(
    /(?:brand\s*name|site\s*name|website\s*name|project\s*name|title)\s*[:=-]\s*["']?([^\n"']{2,60})["']?/i,
  );
  const namedMatch = trimmed.match(
    /\b(?:called|named)\s+["']([^"'\n]{2,56})["']|\b(?:called|named)\s+([A-Z][A-Za-z0-9 &.-]{2,48})(?:\s+(?:with|featuring|in|for|that|using)\b|[.,\n]|$)/,
  );
  const copyOfMatch = trimmed.match(
    /\b(?:copy\s+of(?:\s+my)?(?:\s+website)?|same\s+as(?:\s+my)?(?:\s+website)?|clone\s+of|replicate(?:\s+my)?(?:\s+website)?)\s+["']?([A-Za-z0-9][A-Za-z0-9 .&_-]{1,56}?)(?=\s+(?:in\s+a|with|using|featuring|that|having)\b|\s*\n|[.,!?]|$)/i,
  );

  if (mentionsCosmos && mentionsSemicolon) {
    brandTitle = 'The Cosmos & Semicolon';
  } else if (explicitBrandLine?.[1]) {
    brandTitle = explicitBrandLine[1].trim();
  } else if (namedMatch?.[1] || namedMatch?.[2]) {
    brandTitle = (namedMatch[1] || namedMatch[2]).trim();
  } else if (mentionsCosmos) {
    brandTitle = /\bcosmso\.punah\.pro\b/i.test(trimmed) ? 'Cosmso' : 'The Cosmos';
  } else if (mentionsSemicolon) {
    brandTitle = 'Semicolon';
  } else if (copyOfMatch?.[1] && !/^(this website|that website|this site|my website)$/i.test(copyOfMatch[1].trim())) {
    brandTitle = copyOfMatch[1]
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  } else if (publicReferences[0]?.title) {
    brandTitle = publicReferences[0].title.split(/[—|-]/)[0]?.trim() || publicReferences[0].title;
  }

  // 2. Palette & Theme extraction
  const hexMatches = Array.from(
    new Set((trimmed.match(/#[0-9a-fA-F]{6}\b/g) ?? []).map((h) => h.toLowerCase())),
  );
  let themeMode: 'dark' | 'light' | undefined;
  if (/\b(dark\s*mode|dark\s*theme|obsidian|midnight|black\s*bg|black\s*background|cosmic\s*dark|deep\s*space)\b/i.test(q)) {
    themeMode = 'dark';
  } else if (/\b(light\s*mode|light\s*theme|white\s*background|bright\s*minimal|clean\s*white)\b/i.test(q)) {
    themeMode = 'light';
  } else if (publicReferences[0]?.looksDark !== undefined) {
    themeMode = publicReferences[0].looksDark ? 'dark' : 'light';
  }

  let bgHex: string | undefined;
  let surfaceHex: string | undefined;
  let accentHex: string | undefined;

  const bgExplicit = trimmed.match(/(?:background|bg|canvas)\s*(?:color|colour)?\s*[:=-]?\s*(#[0-9a-fA-F]{6})/i);
  const surfaceExplicit = trimmed.match(/(?:surface|card)\s*(?:color|colour)?\s*[:=-]?\s*(#[0-9a-fA-F]{6})/i);
  const accentExplicit = trimmed.match(/(?:accent|primary|highlight|brand)\s*(?:color|colour)?\s*[:=-]?\s*(#[0-9a-fA-F]{6})/i);
  if (bgExplicit?.[1]) bgHex = bgExplicit[1].toLowerCase();
  if (surfaceExplicit?.[1]) surfaceHex = surfaceExplicit[1].toLowerCase();
  if (accentExplicit?.[1]) accentHex = accentExplicit[1].toLowerCase();

  for (const hex of [...hexMatches, ...(publicReferences[0]?.hexPalette ?? [])]) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const saturation = Math.max(r, g, b) - Math.min(r, g, b);
    if (!bgHex && (luminance < 0.12 || luminance > 0.92)) {
      bgHex = hex;
      themeMode = themeMode ?? (luminance < 0.12 ? 'dark' : 'light');
    } else if (!accentHex && saturation >= 45) {
      accentHex = hex;
    } else if (!surfaceHex && hex !== bgHex && hex !== accentHex) {
      surfaceHex = hex;
    }
  }

  // 3. Fonts requested
  const fontCandidates = [
    'Inter',
    'Plus Jakarta Sans',
    'Space Grotesk',
    'DM Sans',
    'JetBrains Mono',
    'Playfair Display',
    'Poppins',
    'Outfit',
    'Sora',
    'Syne',
  ];
  const fontFamilies = fontCandidates.filter((f) =>
    new RegExp(`\\b${f.replace(/\s+/g, '\\s+')}\\b`, 'i').test(trimmed),
  );

  // 4. Navigation & Sections extraction from master prompt lines & inline specs
  const navMatch = trimmed.match(
    /(?:nav(?:bar|igation)?|menu\s*(?:links|items)?)\s*(?:[:=-]\s*([^\n.;]+)|\(\s*([^)\n]{3,120})\s*\))/i,
  );
  const rawNavList = navMatch?.[1] || navMatch?.[2];
  const promptNavLabels = rawNavList
    ? rawNavList
        .split(/[,|>/]/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && s.length <= 28)
    : [];

  const sections: MasterSectionSpec[] = [];
  const seenHeadings = new Set<string>();
  const addSection = (heading: string, summary: string) => {
    const cleanHeading = heading
      .replace(/^#+\s*|^\d+[.)]\s*|^[-*•]\s*/, '')
      .replace(/[.:;!?]+$/, '')
      .trim();
    const norm = cleanHeading.toLowerCase();
    if (!cleanHeading || cleanHeading.length < 2 || cleanHeading.length > 64 || seenHeadings.has(norm)) {
      return;
    }
    seenHeadings.add(norm);
    sections.push({
      id: slugifyId(cleanHeading, sections.length),
      heading: cleanHeading,
      summary: summary.trim() || `Structured section implementing ${cleanHeading}.`,
    });
  };

  // Match structured lines: "1. Hero: ..." / "- Capabilities Grid: ..." / "## Architecture"
  for (const line of trimmed.split(/\r?\n/)) {
    const cleanLine = line.trim();
    if (!cleanLine || cleanLine.length > 260) continue;
    const secLineMatch = cleanLine.match(
      /^(?:##+\s*|\d+[.)]\s*|[-*•]\s*)?(Hero(?:\s+Section)?|Navbar|Header|Navigation|Capabilities(?:\s+Grid)?|Features|About(?:\s+Us)?|Architecture|Showcase|Portfolio|Projects|Work|Services|Pricing|Plans|Testimonials|Reviews|Metrics|Stats|FAQ|Team|Roadmap|Contact|CTA|Footer|Overview|Modules|Gallery)\s*(?:[:\-–—]\s*(.*))?$/i,
    );
    if (secLineMatch?.[1]) {
      addSection(secLineMatch[1], secLineMatch[2] || `Tailored ${secLineMatch[1]} module matching your brief.`);
      continue;
    }
    const bulletColon = cleanLine.match(/^(?:\d+[.)]\s+|[-*•]\s+|##+\s+)([^:]{3,46}):\s+(.{6,200})$/);
    if (bulletColon?.[1] && !/^(brand|title|color|colors|palette|theme|font|fonts|url|link)$/i.test(bulletColon[1].trim())) {
      addSection(bulletColon[1], bulletColon[2]);
    }
  }

  // Inline list extraction ("with Hero, Capabilities Grid, Portfolio Showcase, and Contact Footer")
  const scrubbedInlineSource = trimmed.replace(/\([^)\n]{1,120}\)/g, '');
  const inlineMatches = [
    ...scrubbedInlineSource.matchAll(
      /\b(?:with|including|sections?\s*(?:are|:)|featuring|layout(?:\s+with)?|having|containing)\s+([^\n!?]{8,240})/gi,
    ),
  ];
  for (const m of inlineMatches) {
    const chunks = (m[1] || '')
      .replace(/\s+and\s+/gi, ', ')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length >= 3 && s.length <= 48);
    for (const ch of chunks) {
      if (/\b(hero|capabilit|feature|showcase|portfolio|project|about|pricing|faq|contact|footer|testimonial|service|gallery|metric|stat|module|roadmap|workflow|blog|team|architecture|overview)\b/i.test(ch)) {
        addSection(ch, `Custom "${ch}" section built per specification.`);
      }
    }
  }

  // Natural prose compound section phrases ("Hero section, Capabilities Grid, Portfolio Showcase, Contact Footer")
  const compoundSectionMatches = [
    ...scrubbedInlineSource.matchAll(
      /\b((?:[A-Za-z]+\s+){0,2}(?:Hero\s+Section|Capabilities\s+Grid|Portfolio\s+Showcase|Product\s+Showcase|Feature\s+Grid|Features\s+Grid|Pricing\s+Tiers|Pricing\s+Plans|Case\s+Studies|Contact\s+Footer|Contact\s+Section|FAQ\s+Section|Testimonials|Architecture\s+Overview|Team\s+Section))\b/gi,
    ),
  ];
  for (const nm of compoundSectionMatches) {
    const raw = (nm[1] || '').replace(/^(?:and|with|a|an|the)\s+/i, '').trim();
    if (raw) {
      addSection(raw, `Custom "${raw}" section built per specification.`);
    }
  }

  // Merge public fetched reference headings if available
  for (const ref of publicReferences) {
    for (const h of ref.headings.slice(0, 6)) {
      addSection(h, `Mirrored structure from reference page (${ref.url}).`);
    }
  }

  const headlineMatch = trimmed.match(/(?:headline|h1|hero\s+title)\s*[:=-]\s*["']?([^\n"']{6,140})["']?/i);
  const subMatch = trimmed.match(/(?:subtitle|subheadline|tagline)\s*[:=-]\s*["']?([^\n"']{10,200})["']?/i);
  const ctaMatch = trimmed.match(/(?:cta|primary\s+button|button\s+label)\s*[:=-]\s*["']?([^\n"']{2,40})["']?/i);

  const navLabels =
    promptNavLabels.length > 0
      ? promptNavLabels
      : publicReferences[0]?.navLabels?.length
        ? publicReferences[0].navLabels
        : sections
            .filter((s) => !/hero|footer|navbar|header/i.test(s.heading))
            .slice(0, 5)
            .map((s) => s.heading);

  const requirementsChecklist: string[] = [];
  if (brandTitle) requirementsChecklist.push(`Exact brand & header identity: "${brandTitle}"`);
  if (themeMode) requirementsChecklist.push(`Visual theme polarity: ${themeMode} mode`);
  if (accentHex) requirementsChecklist.push(`Preserve exact accent hex: ${accentHex}`);
  if (bgHex) requirementsChecklist.push(`Preserve exact canvas background hex: ${bgHex}`);
  if (sections.length > 0) {
    requirementsChecklist.push(`Implement exact requested sections (${sections.length}): ${sections.map((s) => s.heading).join(', ')}`);
  }
  if (publicReferences.length > 0) {
    requirementsChecklist.push(`Honor inspected public reference architecture from: ${publicReferences.map((r) => r.url).join(', ')}`);
  }

  return {
    isReplicationOrMaster,
    brandTitle,
    themeMode,
    bgHex,
    surfaceHex,
    accentHex,
    fontFamilies,
    navLabels,
    sections: sections.slice(0, 10),
    heroHeadline: headlineMatch?.[1]?.trim() || publicReferences[0]?.headings?.[0],
    heroSubtitle: subMatch?.[1]?.trim() || publicReferences[0]?.leadCopy || publicReferences[0]?.description,
    primaryCtaLabel: ctaMatch?.[1]?.trim() || publicReferences[0]?.ctaLabels?.[0],
    requirementsChecklist,
    referenceUrls,
  };
}

export function formatMasterBlueprintPromptBlock(
  blueprint: MasterWebsiteBlueprint,
  publicReferences: PublicSiteBlueprint[] = [],
): string {
  const lines: string[] = [];
  if (blueprint.isReplicationOrMaster) {
    lines.push('MASTER PROMPT & WEBSITE REPLICATION FIDELITY BRIEF (FOLLOW CAREFULLY):');
  }
  if (blueprint.brandTitle) {
    lines.push(`- Exact Brand / Site Title: "${blueprint.brandTitle}" (use verbatim in <title>, .brand, and footer)`);
  }
  if (blueprint.themeMode || blueprint.bgHex || blueprint.accentHex) {
    lines.push(
      `- Color & Theme Spec: theme=${blueprint.themeMode || 'auto'}, bg=${blueprint.bgHex || 'match brief'}, surface=${blueprint.surfaceHex || 'match brief'}, accent=${blueprint.accentHex || 'match brief'}`,
    );
  }
  if (blueprint.fontFamilies.length > 0) {
    lines.push(`- Typography Preferences: ${blueprint.fontFamilies.join(', ')} (with system sans/mono fallbacks, no external font CDN required)`);
  }
  if (blueprint.navLabels.length > 0) {
    lines.push(`- Navigation Links: ${blueprint.navLabels.join(' | ')}`);
  }
  if (blueprint.sections.length > 0) {
    lines.push(`- Required Page Sections (render every single one cleanly with interactive controls):`);
    for (const s of blueprint.sections) {
      lines.push(`  * ${s.heading}: ${s.summary}`);
    }
  }
  if (publicReferences.length > 0) {
    lines.push(`- Public Reference Inspection Snapshots:`);
    for (const ref of publicReferences) {
      lines.push(
        `  * ${ref.url} — title="${ref.title || 'n/a'}", nav=[${ref.navLabels.join(', ')}], headings=[${ref.headings.slice(0, 6).join(' | ')}], palette=[${ref.hexPalette.join(', ')}]`,
      );
    }
  }
  return lines.join('\n');
}
