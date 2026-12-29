import type {
  AuditRecommendationFocus,
  ProjectWebsiteProfile,
  WebsiteAuditCheck,
  WebsiteAuditReport,
} from '../types/assistant.ts';
import { hasWebsiteBuildOrCopySignal } from './websiteReplication.ts';

export const AUDIT_FOCUS_OPTIONS: {
  id: AuditRecommendationFocus;
  label: string;
  description: string;
}[] = [
  {
    id: 'seo',
    label: 'SEO & Metadata',
    description: 'Titles, meta descriptions, canonical links, OpenGraph, and H1 hierarchy',
  },
  {
    id: 'security',
    label: 'Security & Headers',
    description: 'HTTPS/TLS, HSTS, CSP, X-Frame-Options, and X-Content-Type-Options',
  },
  {
    id: 'performance',
    label: 'Performance & Assets',
    description: 'Response latency, blocking scripts, stylesheet count, and page payload',
  },
  {
    id: 'accessibility',
    label: 'Accessibility & Mobile',
    description: 'Responsive viewport meta tag, image alt text coverage, and landmarks',
  },
  {
    id: 'design_ux',
    label: 'UI/UX & Structure',
    description: 'Visual hierarchy, heading flow, CTA clarity, and navigation structure',
  },
  {
    id: 'content',
    label: 'Content & Fed Goals',
    description: 'Alignment against your fed project data, positioning, and key topics',
  },
];

export function createDefaultProjectProfiles(ownerId = 'admin-owner'): ProjectWebsiteProfile[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'proj-cosmso-punah-pro',
      ownerId,
      name: 'Cosmso (cosmso.punah.pro)',
      domain: 'cosmso.punah.pro',
      url: 'https://cosmso.punah.pro',
      description: 'Personal web project hosted at cosmso.punah.pro.',
      fedData: '',
      recommendationChoices: ['seo', 'design_ux', 'performance', 'security', 'accessibility'],
      customGuidance: '',
      updatedAt: now,
    },
    {
      id: 'proj-semicolon-punah-pro',
      ownerId,
      name: 'Semicolon (semicolon.punah.pro)',
      domain: 'semicolon.punah.pro',
      url: 'https://semicolon.punah.pro',
      description: 'Personal web project hosted at semicolon.punah.pro.',
      fedData: '',
      recommendationChoices: ['seo', 'design_ux', 'performance', 'security', 'accessibility'],
      customGuidance: '',
      updatedAt: now,
    },
  ];
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaContent(
  html: string,
  key: string,
  attr: 'name' | 'property' = 'name',
): string | undefined {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(
    `<meta[^>]*\\b${attr}=["']${escaped}["'][^>]*\\bcontent=["']([^"']*)["'][^>]*>`,
    'i',
  );
  const re2 = new RegExp(
    `<meta[^>]*\\bcontent=["']([^"']*)["'][^>]*\\b${attr}=["']${escaped}["'][^>]*>`,
    'i',
  );
  const match = html.match(re1) || html.match(re2);
  return match?.[1] ? decodeBasicEntities(match[1]) : undefined;
}

export function extractFedKeywords(fedData: string): string[] {
  const stopwords = new Set([
    'about', 'after', 'also', 'always', 'another', 'because', 'before', 'being',
    'between', 'build', 'could', 'create', 'every', 'first', 'focus', 'important',
    'include', 'make', 'more', 'most', 'need', 'page', 'project', 'should', 'site',
    'some', 'such', 'that', 'their', 'there', 'these', 'they', 'this', 'those',
    'user', 'users', 'using', 'very', 'want', 'website', 'websites', 'with', 'work',
    'would', 'your',
  ]);
  const tokens = fedData
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopwords.has(w));
  return Array.from(new Set(tokens)).slice(0, 12);
}

export function analyzeHtmlForAudit(input: {
  url: string;
  finalUrl: string;
  httpStatus: number;
  latencyMs: number;
  html: string;
  headers: Record<string, string>;
  profile: ProjectWebsiteProfile;
}): WebsiteAuditReport {
  const { html, headers, profile, latencyMs, httpStatus } = input;
  const focusSet = new Set<AuditRecommendationFocus>(
    profile.recommendationChoices.length > 0
      ? profile.recommendationChoices
      : ['seo', 'security', 'performance', 'accessibility', 'design_ux'],
  );

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch?.[1] ? decodeBasicEntities(titleMatch[1]) : undefined;
  const metaDescription = extractMetaContent(html, 'description', 'name');
  const ogTitle = extractMetaContent(html, 'og:title', 'property');
  const ogDesc = extractMetaContent(html, 'og:description', 'property');
  const viewport = extractMetaContent(html, 'viewport', 'name');
  const hasViewport = Boolean(viewport);
  const hasCanonical = /<link[^>]*\brel=["']canonical["'][^>]*>/i.test(html);
  const hasOpenGraph = Boolean(ogTitle || ogDesc);

  const h1Matches = html.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi) ?? [];
  const h2Matches = html.match(/<h2\b[^>]*>[\s\S]*?<\/h2>/gi) ?? [];
  const imgTags = html.match(/<img\b[^>]*>/gi) ?? [];
  const imagesMissingAlt = imgTags.filter(
    (tag) => !/\balt=["'][^"']*["']/i.test(tag),
  ).length;
  const linkCount = (html.match(/<a\b[^>]*href=/gi) ?? []).length;
  const scriptCount = (html.match(/<script\b[^>]*>/gi) ?? []).length;
  const stylesheetCount = (
    html.match(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi) ?? []
  ).length;

  const isHttps = input.finalUrl.startsWith('https://');
  const securityHeaders = {
    hsts: Boolean(headers['strict-transport-security']),
    csp: Boolean(headers['content-security-policy']),
    xFrameOptions: Boolean(headers['x-frame-options']),
    xContentTypeOptions: Boolean(headers['x-content-type-options']),
  };

  const checks: WebsiteAuditCheck[] = [];

  checks.push({
    category: 'seo',
    label: 'Page Title',
    status: title && title.length >= 10 && title.length <= 70 ? 'pass' : title ? 'warn' : 'fail',
    detail: title
      ? `Title found (${title.length} chars): "${title.slice(0, 80)}".`
      : 'Missing <title> tag for search snippets and browser tabs.',
  });
  checks.push({
    category: 'seo',
    label: 'Meta Description & OpenGraph',
    status: metaDescription && hasOpenGraph ? 'pass' : metaDescription || hasOpenGraph ? 'warn' : 'fail',
    detail: metaDescription
      ? `Meta description present (${metaDescription.length} chars); OpenGraph tags ${hasOpenGraph ? 'detected' : 'missing'}.`
      : 'Missing <meta name="description"> tag; add one (120–155 chars) plus og:title/og:description.',
  });
  checks.push({
    category: 'seo',
    label: 'Canonical URL',
    status: hasCanonical ? 'pass' : 'warn',
    detail: hasCanonical
      ? 'Canonical link tag detected.'
      : 'No <link rel="canonical"> tag found; add one to consolidate URL indexing.',
  });

  checks.push({
    category: 'security',
    label: 'HTTPS Transport & HSTS',
    status: isHttps && securityHeaders.hsts ? 'pass' : isHttps ? 'warn' : 'fail',
    detail: isHttps
      ? securityHeaders.hsts
        ? 'Served over HTTPS with Strict-Transport-Security enabled.'
        : 'Served over HTTPS, but Strict-Transport-Security header is missing.'
      : 'Site resolved without HTTPS encryption.',
  });
  const headerCount = [
    securityHeaders.csp,
    securityHeaders.xFrameOptions,
    securityHeaders.xContentTypeOptions,
  ].filter(Boolean).length;
  checks.push({
    category: 'security',
    label: 'Browser Hardening Headers',
    status: headerCount === 3 ? 'pass' : headerCount >= 1 ? 'warn' : 'fail',
    detail: `Detected ${headerCount}/3 hardening headers (CSP: ${securityHeaders.csp ? 'yes' : 'no'}, X-Frame-Options: ${securityHeaders.xFrameOptions ? 'yes' : 'no'}, X-Content-Type-Options: ${securityHeaders.xContentTypeOptions ? 'yes' : 'no'}).`,
  });

  checks.push({
    category: 'performance',
    label: 'Server Response Time',
    status: latencyMs <= 600 ? 'pass' : latencyMs <= 1500 ? 'warn' : 'fail',
    detail: `HTTP ${httpStatus} returned in ${latencyMs}ms.`,
  });
  checks.push({
    category: 'performance',
    label: 'Asset Footprint',
    status: scriptCount <= 8 && html.length <= 250_000 ? 'pass' : 'warn',
    detail: `${scriptCount} <script> tags, ${stylesheetCount} external stylesheets, ${Math.round(html.length / 1024)} KB HTML payload.`,
  });

  checks.push({
    category: 'accessibility',
    label: 'Mobile Viewport & Image Alt Text',
    status:
      hasViewport && imagesMissingAlt === 0
        ? 'pass'
        : hasViewport && imagesMissingAlt <= 2
          ? 'warn'
          : 'fail',
    detail: hasViewport
      ? `Responsive viewport present; ${imagesMissingAlt} of ${imgTags.length} image(s) missing alt attributes.`
      : 'Missing <meta name="viewport"> tag for mobile scaling.',
  });

  checks.push({
    category: 'design_ux',
    label: 'Heading Hierarchy & Navigation Links',
    status: h1Matches.length === 1 && h2Matches.length >= 1 ? 'pass' : h1Matches.length >= 1 ? 'warn' : 'fail',
    detail: `Found ${h1Matches.length} <h1>, ${h2Matches.length} <h2> sections, and ${linkCount} links.`,
  });

  const fedTrimmed = profile.fedData.trim();
  const visibleText = stripTags(html).toLowerCase();
  const fedKeywords = fedTrimmed ? extractFedKeywords(fedTrimmed) : [];
  const matchedFedKeywords = fedKeywords.filter((kw) => visibleText.includes(kw));
  if (fedTrimmed) {
    const coverage =
      fedKeywords.length > 0 ? matchedFedKeywords.length / fedKeywords.length : 1;
    checks.push({
      category: 'content',
      label: 'Fed Project Brief Alignment',
      status: coverage >= 0.45 ? 'pass' : coverage > 0 ? 'warn' : 'fail',
      detail:
        fedKeywords.length > 0
          ? `Matched ${matchedFedKeywords.length}/${fedKeywords.length} key concepts from your fed project data (${matchedFedKeywords.slice(0, 5).join(', ') || 'none matched on landing page'}).`
          : 'Owner project brief fed and factored into audit recommendations.',
    });
  }

  let earnedPoints = 0;
  let totalPoints = 0;
  for (const check of checks) {
    const weight = focusSet.has(check.category) ? 2 : 1;
    totalPoints += weight;
    if (check.status === 'pass') earnedPoints += weight;
    else if (check.status === 'warn') earnedPoints += weight * 0.5;
  }
  const score = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 70;

  const prioritizedCategories: AuditRecommendationFocus[] = [
    ...profile.recommendationChoices,
    ...(['seo', 'security', 'performance', 'accessibility', 'design_ux', 'content'] as AuditRecommendationFocus[]).filter(
      (c) => !focusSet.has(c),
    ),
  ];

  const recommendations: string[] = [];
  for (const cat of prioritizedCategories) {
    for (const check of checks) {
      if (check.category !== cat || check.status === 'pass') continue;
      if (cat === 'seo' && check.label === 'Page Title') {
        recommendations.push(`[SEO] Set a concise 45–60 character <title> summarizing ${profile.domain}'s core value.`);
      } else if (cat === 'seo' && check.label === 'Meta Description & OpenGraph') {
        recommendations.push(`[SEO] Add a clear meta description and og:title/og:description tags for social & search previews.`);
      } else if (cat === 'seo' && check.label === 'Canonical URL') {
        recommendations.push(`[SEO] Include <link rel="canonical" href="${input.finalUrl}"> to prevent duplicate indexing.`);
      } else if (cat === 'security' && check.label === 'HTTPS Transport & HSTS') {
        recommendations.push(`[Security] Enforce HTTPS and send a Strict-Transport-Security header (max-age=31536000).`);
      } else if (cat === 'security' && check.label === 'Browser Hardening Headers') {
        recommendations.push(`[Security] Add Content-Security-Policy, X-Frame-Options: DENY, and X-Content-Type-Options: nosniff.`);
      } else if (cat === 'performance' && check.label === 'Server Response Time') {
        recommendations.push(`[Performance] Reduce TTFB/latency (currently ${latencyMs}ms) using edge caching or static asset compression.`);
      } else if (cat === 'performance' && check.label === 'Asset Footprint') {
        recommendations.push(`[Performance] Defer non-critical scripts (${scriptCount} loaded) and bundle styles to improve initial paint.`);
      } else if (cat === 'accessibility') {
        recommendations.push(`[Accessibility] ${!hasViewport ? 'Add a responsive viewport meta tag and ' : ''}Ensure all ${imgTags.length} images include descriptive alt attributes.`);
      } else if (cat === 'design_ux') {
        recommendations.push(`[UI/UX] Use one clear primary <h1> heading and structured <h2> sections with scannable CTAs.`);
      } else if (cat === 'content') {
        const missing = fedKeywords.filter((k) => !matchedFedKeywords.includes(k)).slice(0, 4);
        recommendations.push(
          `[Content / Your Data] Surface key topics from your fed brief${missing.length > 0 ? ` (${missing.join(', ')})` : ''} prominently above the fold.`,
        );
      }
    }
  }

  if (profile.customGuidance.trim()) {
    recommendations.unshift(
      `[Your Custom Choice] Align updates with your stated priority: "${profile.customGuidance.trim()}".`,
    );
  }

  if (recommendations.length === 0) {
    recommendations.push(
      `All primary checks in your selected categories (${profile.recommendationChoices.join(', ')}) look healthy!`,
    );
  }

  return {
    url: profile.url,
    finalUrl: input.finalUrl,
    reachable: true,
    httpStatus,
    latencyMs,
    score,
    title,
    metaDescription,
    h1Count: h1Matches.length,
    h2Count: h2Matches.length,
    imageCount: imgTags.length,
    imagesMissingAlt,
    linkCount,
    scriptCount,
    stylesheetCount,
    hasViewport,
    hasCanonical,
    hasOpenGraph,
    securityHeaders,
    checks,
    recommendations: recommendations.slice(0, 8),
    fedDataUsed: Boolean(fedTrimmed || profile.customGuidance.trim()),
    auditedAt: new Date().toISOString(),
  };
}

export function buildOfflineAuditReport(
  profile: ProjectWebsiteProfile,
  errorMessage: string,
  latencyMs: number,
): WebsiteAuditReport {
  const fedTrimmed = profile.fedData.trim();
  const focusList = profile.recommendationChoices.length
    ? profile.recommendationChoices
    : ['seo', 'design_ux', 'security'];
  const recommendations: string[] = [];

  if (profile.customGuidance.trim()) {
    recommendations.push(
      `[Your Custom Choice] Priority logged: "${profile.customGuidance.trim()}".`,
    );
  }
  if (fedTrimmed) {
    const keywords = extractFedKeywords(fedTrimmed).slice(0, 5);
    recommendations.push(
      `[Fed Project Brief] Your saved context highlights ${keywords.length ? keywords.join(', ') : 'custom project specs'}—keep these aligned on the hero and metadata once live checks succeed.`,
    );
  }
  for (const focus of focusList.slice(0, 4)) {
    if (focus === 'seo') {
      recommendations.push(`[SEO] Verify <title>, <meta description>, canonical link, and OpenGraph cards on ${profile.domain}.`);
    } else if (focus === 'security') {
      recommendations.push(`[Security] Confirm TLS certificate renewal and HSTS/CSP headers on ${profile.domain}.`);
    } else if (focus === 'performance') {
      recommendations.push(`[Performance] Keep HTML payload lean, compress images, and defer non-critical scripts.`);
    } else if (focus === 'accessibility') {
      recommendations.push(`[Accessibility] Verify mobile viewport tag, semantic landmarks, and alt text across images.`);
    } else if (focus === 'design_ux') {
      recommendations.push(`[UI/UX] Maintain high-contrast surfaces, clear visual hierarchy, and a focused single <h1> hero.`);
    }
  }

  return {
    url: profile.url,
    reachable: false,
    latencyMs,
    score: 0,
    h1Count: 0,
    h2Count: 0,
    imageCount: 0,
    imagesMissingAlt: 0,
    linkCount: 0,
    scriptCount: 0,
    stylesheetCount: 0,
    hasViewport: false,
    hasCanonical: false,
    hasOpenGraph: false,
    securityHeaders: {
      hsts: false,
      csp: false,
      xFrameOptions: false,
      xContentTypeOptions: false,
    },
    checks: [
      {
        category: 'security',
        label: 'Live Reachability',
        status: 'fail',
        detail: `Live fetch could not reach ${profile.url} (${errorMessage}). Recommendations below combine your chosen focus areas and fed project data.`,
      },
    ],
    recommendations: recommendations.slice(0, 6),
    fedDataUsed: Boolean(fedTrimmed || profile.customGuidance.trim()),
    error: errorMessage,
    auditedAt: new Date().toISOString(),
  };
}

export function normalizeDomainAlias(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^cosmos\.punah\.pro$/, 'cosmso.punah.pro');
}

export function detectWebsiteAuditIntent(
  userText: string,
  projects: ProjectWebsiteProfile[],
): {
  isAudit: boolean;
  targetProjects: ProjectWebsiteProfile[];
} {
  if (hasWebsiteBuildOrCopySignal(userText)) {
    return { isAudit: false, targetProjects: [] };
  }
  const q = userText.toLowerCase();
  const mentionsAuditVerb =
    /\b(audit|inspect|check|review|scan|analyze|analyse|diagnose|report on|status of)\b/.test(
      q,
    );
  const mentionsSitesGroup =
    /\b(my websites|my website|my projects|my project|my sites|all websites|all projects)\b/.test(
      q,
    );
  const mentionsCosmso = /\b(cosmso|cosmos)(?:\.punah\.pro)?\b/.test(q);
  const mentionsSemicolon = /\bsemicolon(?:\.punah\.pro)?\b/.test(q);

  const explicitlyMatched = projects.filter((p) => {
    const domLower = p.domain.toLowerCase();
    const shortName = domLower.split('.')[0];
    if (q.includes(domLower)) return true;
    if (domLower === 'cosmso.punah.pro' && mentionsCosmso) return true;
    if (domLower === 'semicolon.punah.pro' && mentionsSemicolon) return true;
    if (shortName.length >= 4 && new RegExp(`\\b${shortName}\\b`).test(q)) return true;
    return false;
  });

  if (
    mentionsAuditVerb &&
    (mentionsSitesGroup ||
      explicitlyMatched.length > 0 ||
      mentionsCosmso ||
      mentionsSemicolon)
  ) {
    return {
      isAudit: true,
      targetProjects:
        explicitlyMatched.length > 0 ? explicitlyMatched : projects,
    };
  }

  return { isAudit: false, targetProjects: [] };
}

export function extractFocusChoicesFromText(text: string): AuditRecommendationFocus[] {
  const q = text.toLowerCase();
  const found: AuditRecommendationFocus[] = [];
  if (/\b(seo|meta|metadata|opengraph|search engine)\b/.test(q)) found.push('seo');
  if (/\b(security|https|ssl|tls|csp|headers)\b/.test(q)) found.push('security');
  if (/\b(performance|speed|fast|latency|ttfb|core web vitals)\b/.test(q)) {
    found.push('performance');
  }
  if (/\b(accessibility|a11y|mobile|alt text|viewport|wcag)\b/.test(q)) {
    found.push('accessibility');
  }
  if (/\b(design|ux|ui|layout|typography|dark theme)\b/.test(q)) {
    found.push('design_ux');
  }
  if (/\b(content|copy|brief|features|specs|positioning)\b/.test(q)) {
    found.push('content');
  }
  return Array.from(new Set(found));
}

export function detectFeedProjectDataIntent(
  userText: string,
  projects: ProjectWebsiteProfile[],
): {
  isFeedIntent: boolean;
  targetProjects: ProjectWebsiteProfile[];
  fedData: string;
  recommendationChoices: AuditRecommendationFocus[];
  customGuidance?: string;
} {
  const trimmed = userText.trim();
  if (hasWebsiteBuildOrCopySignal(trimmed)) {
    return {
      isFeedIntent: false,
      targetProjects: [],
      fedData: '',
      recommendationChoices: [],
    };
  }
  const q = trimmed.toLowerCase();
  const hasFeedVerb =
    /\b(feed|save|store|add|update|load)\b[\s\S]{0,50}\b(data|details|info|context|brief|specs|notes|recommendation|recommendations|choice|choices)\b/i.test(
      q,
    ) || /^(?:feed|update project)\b/i.test(q);

  if (!hasFeedVerb) {
    return {
      isFeedIntent: false,
      targetProjects: [],
      fedData: '',
      recommendationChoices: [],
    };
  }

  const mentionsCosmso = /\b(cosmso|cosmos)(?:\.punah\.pro)?\b/.test(q);
  const mentionsSemicolon = /\bsemicolon(?:\.punah\.pro)?\b/.test(q);
  const mentionsBothOrAll =
    /\b(both|my websites|my projects|all projects|my sites)\b/.test(q);

  const matched = projects.filter((p) => {
    const domLower = p.domain.toLowerCase();
    if (q.includes(domLower)) return true;
    if (domLower === 'cosmso.punah.pro' && mentionsCosmso) return true;
    if (domLower === 'semicolon.punah.pro' && mentionsSemicolon) return true;
    return false;
  });

  if (matched.length === 0 && !mentionsBothOrAll) {
    return {
      isFeedIntent: false,
      targetProjects: [],
      fedData: '',
      recommendationChoices: [],
    };
  }

  const colonIdx = trimmed.indexOf(':');
  const payload =
    colonIdx !== -1 && trimmed.slice(colonIdx + 1).trim().length >= 6
      ? trimmed.slice(colonIdx + 1).trim()
      : trimmed;

  const headerBeforeColon = colonIdx !== -1 ? trimmed.slice(0, colonIdx) : trimmed;
  const choices = extractFocusChoicesFromText(headerBeforeColon);

  return {
    isFeedIntent: true,
    targetProjects: matched.length > 0 ? matched : projects,
    fedData: payload.slice(0, 12000),
    recommendationChoices: choices,
  };
}

export function formatWebsiteAuditMarkdown(
  entries: { profile: ProjectWebsiteProfile; report: WebsiteAuditReport }[],
): string {
  const sections = entries.map(({ profile, report }) => {
    const statusHeader = report.reachable
      ? `**Live (${report.httpStatus})** · ${report.latencyMs}ms · Audit Score: **${report.score}/100**`
      : `**Offline / Unreachable** (${report.error || 'Connection failed'})`;

    const focusLabels = profile.recommendationChoices.length
      ? profile.recommendationChoices.map((c) => c.replace('_', '/').toUpperCase()).join(', ')
      : 'SEO, DESIGN/UX, PERFORMANCE, SECURITY';

    const metaSummary = report.reachable
      ? [
          `- **Title**: ${report.title || '_Missing_'}`,
          `- **Meta Description**: ${report.metaDescription ? `${report.metaDescription.slice(0, 120)}${report.metaDescription.length > 120 ? '...' : ''}` : '_Missing_'}`,
          `- **Structure**: ${report.h1Count} \`<h1>\`, ${report.h2Count} \`<h2>\`, ${report.linkCount} links, ${report.imagesMissingAlt}/${report.imageCount} images missing alt`,
          `- **Security Headers**: HTTPS ${report.finalUrl?.startsWith('https://') ? 'Yes' : 'No'}, HSTS ${report.securityHeaders.hsts ? 'Yes' : 'No'}, CSP ${report.securityHeaders.csp ? 'Yes' : 'No'}`,
        ].join('\n')
      : `- **Note**: Live HTML scan could not reach \`${profile.url}\` right now, so I combined your saved project brief and audit focus preferences.`;

    const fedContextNote = profile.fedData.trim()
      ? `- **Your Fed Project Data Applied**: Included (${profile.fedData.trim().slice(0, 160)}${profile.fedData.trim().length > 160 ? '...' : ''})\n`
      : '';

    const recsList = report.recommendations
      .map((rec, idx) => `${idx + 1}. ${rec}`)
      .join('\n');

    return `### ${profile.name}\n- **URL**: \`${profile.url}\` · ${statusHeader}\n- **Prioritized Focus Choices**: ${focusLabels}\n${fedContextNote}${metaSummary}\n\n**Recommended Actions (Tailored to Your Choices)**:\n${recsList}`;
  });

  return `Here is the latest audit of your project websites:\n\n${sections.join('\n\n---\n\n')}\n\nYou can also feed new project details or adjust your recommendation focus checkboxes anytime in **Website Audits**, or tell me right here (e.g., *"Feed data for cosmso.punah.pro: ..."*).`;
}
