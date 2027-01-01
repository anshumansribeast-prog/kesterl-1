/**
 * Vesper Core — Intent Classification & Topic-Aware Website Idea Engine
 *
 * 1. Classifies every incoming user prompt into a structured VesperIntent
 *    (primary intent, confidence, topic, sub-intents, tone).
 * 2. When a user requests a website, first classifies the website archetype
 *    and topic, then generates tailored layout, section, feature, brand,
 *    and visual ideas specifically matching that topic instead of reusing
 *    one fixed template.
 */

import type { VesperCoreModule } from './contracts.ts';
import { classifyWebsiteRequestIntent } from '../../src/utils/websiteIntentClassifier.ts';

import { hasWebsiteBuildOrCopySignal } from '../../src/utils/websiteReplication.ts';

export type VesperIntentKind =
  | 'website_build'
  | 'website_refine'
  | 'website_audit'
  | 'coding'
  | 'image_generation'
  | 'animated_video'
  | 'web_research'
  | 'math_logic'
  | 'planning_strategy'
  | 'comparison'
  | 'memory_recall'
  | 'document_qa'
  | 'general_chat';

export type AdaptiveResponseStyle =
  | 'academic'
  | 'programming'
  | 'business'
  | 'research'
  | 'creative'
  | 'technical'
  | 'conversational';

export interface IntentOutcomeSpec {
  objective: string;
  expectedOutput: string;
  components: string[];
  functionalRequirements: string[];
  verificationStrategy: string;
  adaptiveStyle: AdaptiveResponseStyle;
}

export interface VesperIntentResult {
  intent: VesperIntentKind;
  confidence: number;
  topic: string;
  subIntents: VesperIntentKind[];
  tone: 'technical' | 'creative' | 'analytical' | 'casual' | 'urgent';
  needsLiveWeb: boolean;
  isWebsiteRequest: boolean;
  summary: string;
  outcomeSpec: IntentOutcomeSpec;
}

export type WebsiteArchetypeId =
  | 'hospitality_restaurant'
  | 'ecommerce_store'
  | 'portfolio_creative'
  | 'enterprise_software'
  | 'saas_product'
  | 'education_learning'
  | 'healthcare_clinic'
  | 'event_conference'
  | 'community_nonprofit'
  | 'fitness_wellness'
  | 'real_estate'
  | 'travel_tourism'
  | 'agency_studio'
  | 'gaming_interactive'
  | 'media_publication'
  | 'fintech_finance'
  | 'local_service'
  | 'custom_topic';

export interface WebsiteIdeaBlueprint {
  archetypeId: WebsiteArchetypeId;
  archetypeLabel: string;
  topic: string;
  audience: string;
  layoutConcept: string;
  heroAngle: string;
  brandNameIdeas: string[];
  recommendedSections: string[];
  interactiveFeatureIdeas: string[];
  visualMood: {
    theme: 'light' | 'dark' | 'editorial';
    paletteHint: string;
    typographyVibe: string;
    imageryDirection: string;
  };
  briefPromptBlock: string;
  briefSummaryLine: string;
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'build', 'create', 'make', 'design', 'generate', 'me', 'for', 'my', 'our',
  'website', 'site', 'webpage', 'web', 'page', 'app', 'landing', 'with', 'about', 'that', 'this',
  'and', 'or', 'of', 'to', 'in', 'on', 'into', 'like', 'want', 'need', 'please', 'can', 'you',
  'modern', 'beautiful', 'nice', 'simple', 'full', 'interactive', 'responsive', 'called', 'named',
]);

export function extractTopicPhrase(prompt: string): string {
  const cleaned = prompt
    .replace(/\s+/g, ' ')
    .replace(/[!?.,;:()[\]{}"']/g, ' ')
    .trim();
  const explicitMatch = prompt.match(
    /(?:website|site|landing page|webpage|portal|app)\s+(?:for|about)\s+([^.!?\n]{3,65})/i,
  );
  if (explicitMatch?.[1]) {
    return explicitMatch[1]
      .replace(/\b(with|that has|including|featuring)\b.*$/i, '')
      .trim()
      .slice(0, 60);
  }
  const meaningful = cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w.toLowerCase()));
  if (meaningful.length === 0) return 'Custom Topic';
  return meaningful.slice(0, 5).join(' ').slice(0, 60);
}

function titleCase(text: string): string {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function detectTone(prompt: string): VesperIntentResult['tone'] {
  if (/\b(asap|urgent|quick|now|immediately|fast|fix now)\b/i.test(prompt)) return 'urgent';
  if (/\b(design|creative|brand|story|aesthetic|art|poetic|video|image|draw|illustrate)\b/i.test(prompt)) {
    return 'creative';
  }
  if (/\b(compare|analyze|audit|evaluate|benchmark|trade-?off|pros and cons|derive|calculate)\b/i.test(prompt)) {
    return 'analytical';
  }
  if (/\b(code|api|sql|typescript|python|react|bug|deploy|docker|schema|regex|function)\b/i.test(prompt)) {
    return 'technical';
  }
  return 'casual';
}

export function classifyVesperIntent(
  prompt: string,
  options?: { hasExistingWebsiteArtifact?: boolean },
): VesperIntentResult {
  const q = prompt.trim();
  const lower = q.toLowerCase();
  const subIntents: VesperIntentKind[] = [];
  const topic = extractTopicPhrase(q);
  const tone = detectTone(q);

  const hasBuildOrCopy = hasWebsiteBuildOrCopySignal(q);
  const isAudit =
    !hasBuildOrCopy &&
    /\b(audit|inspect|seo check|lighthouse|review|check\s+karo|jaanch)\b/i.test(lower) &&
    /(https?:\/\/|\.[a-z]{2,}\b|website|site|page|वेबसाइट)/i.test(lower);
  const isVideo =
    (/\b(animate|animation|storyboard|short video|promo video|reel|motion clip|video\s+banao)\b/i.test(lower) ||
      /(?:वीडियो|एनिमेशन)\s*बना/i.test(q)) &&
    !/\b(website|web\s*site|webpage|web\s*page|landing\s*page|homepage|portfolio|web\s*app|app|application|software|tool|clone|gallery|page|dashboard|portal|storefront|store|shop|e-?commerce|ecommerce|html|css|saas|game|downloader|editor|showcase)\b/i.test(lower);
  const isImage =
    (/\b(generate|create|draw|make|render|design|banao|banaye|chitra|tasveer)\b/i.test(lower) || /(?:बनाओ|बनाइए|ड्रॉ)/.test(q)) &&
    (/\b(image|picture|photo|illustration|logo|poster|icon|banner|wallpaper|artwork)\b/i.test(lower) || /(?:इमेज|फोटो|तस्वीर|चित्र|लोगो|पोस्टर)/.test(q)) &&
    !/\b(website|webpage|landing page|html|css)\b/i.test(lower);
  const isWebsiteRefine =
    Boolean(options?.hasExistingWebsiteArtifact) &&
    !hasBuildOrCopy &&
    /\b(change|update|make the|add a section|switch|turn it|darker|lighter|bigger|font|color|footer|navbar|hero|badlo|badal do)\b/i.test(
      lower,
    ) &&
    !/\b(new website|another website|different website|nayi website)\b/i.test(lower);
  const isWebsiteBuild =
    !isAudit &&
    !isWebsiteRefine &&
    (hasBuildOrCopy ||
      /\b(cmms|computerized maintenance|preventive maintenance|maintenance management|maintenance software|work orders?|spare parts|erp|enterprise resource|crm|customer relationship|hrms|human resource|payroll system|employee management|school management|hospital management|inventory management|inventory tracking|business management\s+(?:app|application|system|software)|helpdesk|kanban|pos system|billing system)\b/i.test(lower) ||
      ((/\b(build|create|make|design|generate|develop|banao|banaye|banakar|tayar\s*karo)\b/i.test(lower) ||
        /(?:बनाओ|बनाइए|बनाना|तैयार\s*करो|डिज़ाइन\s*करो)/.test(q)) &&
        (/\b(website|web site|webpage|web page|landing page|portfolio site|portfolio|online store|e-?commerce site|e-?commerce|ecommerce|web app|homepage|cafe site|restaurant site|saas page|playable game|browser game|chat website|chat app|cmms|dashboard|portal|blog(?!\s+post\b))\b/i.test(
          lower,
        ) ||
          /(?:वेबसाइट|वेबपेज|पोर्टफोलियो|वेब\s*ऐप)/.test(q))));
  const isMath =
    /^\s*(?:calculate|compute|solve|what\s+is)?\s*[-+]?[\d(][\d\s+\-*/%^().,]*[\d)]\s*\??\s*$/i.test(q) ||
    /\b(calculate|calcuate|calclate|compute|equation|integral|derivative|probability|percentage|percent|compound interest|solve for|algebra|calculus|matrix|sqrt|cube root|ka\s+\d+%|\d+%\s*(?:of|ka)|kitna\s+hoga|kitna\s+hai|ganana)\b/i.test(lower) ||
    /(?:गणना|प्रतिशत|समीकरण|गुणा|भाग|जोड़|घटाना|कितना\s+होगा|वर्गमूल)/.test(q);
  const isCompare =
    /\b(compare|compar|vs\.?|versus|difference between|diffrence|pros and cons|trade-?offs?|which is better|fark|antar|behtar|tulna)\b/i.test(lower) ||
    /(?:अंतर|फर्क|तुलना|बेहतर)/.test(q);
  const isPlan =
    /\b(plan|roadmap|strategy|milestone|schedule|architecture|system design|step[- ]by[- ]step|kaise\s+banaye|kaise\s+kare)\b/i.test(lower) ||
    /(?:रोडमैप|योजना|रणनीति|आर्किटेक्चर)/.test(q);
  const isCoding =
    /\b(code|coding|program|debug|debg|refactor|refactr|typescript|javascript|python|pythn|java|c\+\+|cpp|rust|go\b|golang|sql|postgres|sqlite|react|next\.?js|node\.?js|express|html|css|regex|stack trace|unit test|endpoint|api|bug|error|exception|function|class|component|database|schema|fix\s+karo)\b/i.test(
      lower,
    ) ||
    /(?:कोड|कोडिंग|प्रोग्राम|डिबग|एरर|बग|पायथन|जावास्क्रिप्ट|टाइपस्क्रिप्ट|रिएक्ट|डेटाबेस|फंक्शन)/.test(q) ||
    /```/.test(q);
  const isResearch =
    /\b(latest|today|current|news|who is|who was|release date|price of|search|look up|cite|sources|verify|khabar|samachar|aaj\s+ka|nayi\s+news|taaza)\b/i.test(lower) ||
    /(?:ताज़ा|ताजा|आज\s+की|नवीनतम|समाचार|खबर|खोजो|सर्च)/.test(q);
  const isMemory =
    /\b(remember|what did i tell you|my name|my favorite|earlier we|last time|recall|mera\s+naam|yaad\s+hai|yaad\s+rakhna|maine\s+kya\s+bataya)\b/i.test(lower) ||
    /(?:मेरा\s+नाम|याद\s+है|याद\s+रखो|याद\s+रखना|मैंने\s+क्या\s+बताया)/.test(q);
  const isDocQa =
    /\b(uploaded|document|pdf|spreadsheet|attached file|summarize this file|from my notes|export\s+(?:my|the)|cmms\s+format|list\s+my\s+files|meri\s+file|notes\s+se)\b/i.test(lower) ||
    /(?:मेरी\s+फाइल|दस्तावेज़|पीडीएफ|निर्यात|एक्सपोर्ट)/.test(q);

  if (isCompare) subIntents.push('comparison');
  if (isPlan) subIntents.push('planning_strategy');
  if (isCoding) subIntents.push('coding');
  if (isResearch) subIntents.push('web_research');
  if (isMath) subIntents.push('math_logic');
  if (isMemory) subIntents.push('memory_recall');
  if (isDocQa) subIntents.push('document_qa');

  let intent: VesperIntentKind = 'general_chat';
  let confidence = 0.72;

  if (isAudit) {
    intent = 'website_audit';
    confidence = 0.93;
  } else if (isWebsiteRefine) {
    intent = 'website_refine';
    confidence = 0.9;
  } else if (isWebsiteBuild) {
    intent = 'website_build';
    confidence = 0.94;
  } else if (isVideo) {
    intent = 'animated_video';
    confidence = 0.91;
  } else if (isImage) {
    intent = 'image_generation';
    confidence = 0.9;
  } else if (isMath) {
    intent = 'math_logic';
    confidence = 0.92;
  } else if (isCompare) {
    intent = 'comparison';
    confidence = 0.88;
  } else if (isPlan) {
    intent = 'planning_strategy';
    confidence = 0.86;
  } else if (isCoding) {
    intent = 'coding';
    confidence = 0.89;
  } else if (isDocQa) {
    intent = 'document_qa';
    confidence = 0.88;
  } else if (isMemory) {
    intent = 'memory_recall';
    confidence = 0.87;
  } else if (isResearch) {
    intent = 'web_research';
    confidence = 0.85;
  }

  const dedupedSubs = subIntents.filter((s) => s !== intent);
  const isWebsiteRequest = intent === 'website_build' || intent === 'website_refine';
  const needsLiveWeb = intent === 'web_research' || isResearch;
  const outcomeSpec = buildIntentOutcomeSpec({
    prompt: q,
    intent,
    topic,
    subIntents: dedupedSubs,
    needsLiveWeb,
  });

  return {
    intent,
    confidence,
    topic,
    subIntents: dedupedSubs,
    tone,
    needsLiveWeb,
    isWebsiteRequest,
    summary: `Intent: ${intent.replace(/_/g, ' ')} on topic "${topic}" [${outcomeSpec.adaptiveStyle}]`,
    outcomeSpec,
  };
}

export function inferAdaptiveStyle(
  prompt: string,
  intent: VesperIntentKind,
): AdaptiveResponseStyle {
  const lower = prompt.toLowerCase();
  if (intent === 'coding' || intent === 'website_build' || intent === 'website_refine') {
    return 'programming';
  }
  if (intent === 'website_audit' || /\b(debug|troubleshoot|diagnose|error|broken|stack trace|fix)\b/i.test(lower)) {
    return 'technical';
  }
  if (/\b(business|revenue|pricing|saas|startup|roi|strategy|market|kpi|customer|sales|cmms|erp|crm)\b/i.test(lower)) {
    return 'business';
  }
  if (
    intent === 'web_research' ||
    intent === 'comparison' ||
    intent === 'document_qa' ||
    /\b(research|sources|evidence|benchmark|study|citations)\b/i.test(lower)
  ) {
    return 'research';
  }
  if (
    intent === 'image_generation' ||
    intent === 'animated_video' ||
    /\b(story|poem|creative|brand|concept|tagline|design|write a script)\b/i.test(lower)
  ) {
    return 'creative';
  }
  if (
    intent === 'math_logic' ||
    /\b(explain|what is|how does|define|theory|biology|physics|chemistry|theorem|algorithm|concept)\b/i.test(lower)
  ) {
    return 'academic';
  }
  return 'conversational';
}

export function buildIntentOutcomeSpec(input: {
  prompt: string;
  intent: VesperIntentKind;
  topic: string;
  subIntents: VesperIntentKind[];
  needsLiveWeb: boolean;
}): IntentOutcomeSpec {
  const adaptiveStyle = inferAdaptiveStyle(input.prompt, input.intent);

  if (input.intent === 'website_build' || input.intent === 'website_refine') {
    return {
      objective: `Deliver an interactive web application for "${input.topic}".`,
      expectedOutput: 'Working responsive HTML/CSS/JS application with live preview',
      components: ['Responsive UI layout', 'Domain modules & controls', 'Interactive state & validation'],
      functionalRequirements: ['Responsive mobile/desktop layout', 'Zero runtime script errors', 'Topic-accurate content'],
      verificationStrategy: 'Validate structural DOM completeness, JS syntax, and interactive controls.',
      adaptiveStyle,
    };
  }

  if (input.intent === 'coding') {
    return {
      objective: `Solve engineering/programming request regarding "${input.topic}".`,
      expectedOutput: 'Working, secure implementation or root-cause fix',
      components: ['Architecture / module design', 'Implementation code', 'Edge-case & error handling'],
      functionalRequirements: ['Syntactically valid code', 'Input & security safety', 'Clear distinction of verified vs untested steps'],
      verificationStrategy: 'Parse syntax/JSON checks and flag any unexecuted runtime steps honestly.',
      adaptiveStyle,
    };
  }

  if (adaptiveStyle === 'business') {
    return {
      objective: `Provide actionable business/planning guidance for "${input.topic}".`,
      expectedOutput: 'Structured recommendations, components, risks, and next actions',
      components: ['Objective & scope', 'Core operational capabilities', 'Risks & execution steps'],
      functionalRequirements: ['Practical prioritization', 'Explicit trade-offs'],
      verificationStrategy: 'Check completeness across constraints and ground claims in provided context.',
      adaptiveStyle,
    };
  }

  if (adaptiveStyle === 'research' || input.needsLiveWeb) {
    return {
      objective: `Synthesize verified research findings for "${input.topic}".`,
      expectedOutput: 'Evidence-backed comparison or summary with explicit sources and gaps',
      components: ['Core answer', 'Multi-source comparison', 'Source reliability & recency'],
      functionalRequirements: ['Traceable URLs/records', 'Contradiction & gap disclosure'],
      verificationStrategy: 'Cross-check source URLs, publication recency, and numeric discrepancies.',
      adaptiveStyle,
    };
  }

  if (adaptiveStyle === 'academic') {
    return {
      objective: `Explain "${input.topic}" with clear first-principles depth.`,
      expectedOutput: 'Clear definition, breakdown/taxonomy, and concrete examples',
      components: ['Core definition', 'Key mechanisms / classes', 'Concrete example'],
      functionalRequirements: ['Accessible clarity', 'Accurate domain terminology'],
      verificationStrategy: 'Verify deterministic math expressions or definitions against retrieved knowledge.',
      adaptiveStyle,
    };
  }

  return {
    objective: `Respond accurately and concisely regarding "${input.topic}".`,
    expectedOutput: 'Clear, context-aware answer aligned with user intent',
    components: ['Direct answer', 'Relevant supporting context'],
    functionalRequirements: ['No filler', 'Honest uncertainty disclosure'],
    verificationStrategy: 'Confirm alignment with active memory, conversation history, and evidence.',
    adaptiveStyle,
  };
}

interface ArchetypeTemplate {
  id: WebsiteArchetypeId;
  label: string;
  pattern: RegExp;
  audience: string;
  layoutConcept: string;
  heroAngle: (topicLabel: string) => string;
  sections: string[];
  features: string[];
  visualMood: WebsiteIdeaBlueprint['visualMood'];
  brandSuffixes: string[];
}

const ARCHETYPES: readonly ArchetypeTemplate[] = [
  {
    id: 'hospitality_restaurant',
    label: 'Hospitality / Food & Beverage',
    pattern: /\b(restaurant|cafe|coffee|bakery|bistro|bar|pizza|sushi|tea|catering|kitchen|chef|hotel|diner|food)\b/i,
    audience: 'Local diners, food enthusiasts, and reservation seekers',
    layoutConcept: 'Story-first sensory editorial layout alternating full-bleed hero imagery, categorized menu cards, and a pinned booking CTA.',
    heroAngle: (t) => `Open with aroma/craft storytelling for ${t}, paired with instant menu jump and table reservation controls.`,
    sections: ['Atmospheric Hero & Hours', 'Filterable Signature Menu', 'Chef / Sourcing Story', 'Seasonal Specials Grid', 'Guest Reviews', 'Reservation & Map Footer'],
    features: ['Category & dietary menu filter (Veg/Vegan/Spicy)', 'Interactive table reservation form with guest count', 'Opening hours & live status badge'],
    visualMood: { theme: 'editorial', paletteHint: 'Warm parchment/cream or deep espresso with saffron/terracotta accents', typographyVibe: 'Expressive serif display + warm legible sans body', imageryDirection: 'Plated dishes, ambient interior lighting, fresh ingredients' },
    brandSuffixes: ['Kitchen', 'Table', 'Roastery'],
  },
  {
    id: 'ecommerce_store',
    label: 'E-Commerce / Online Store',
    pattern: /\b(store|shop|ecommerce|e-?commerce|boutique|marketplace|merch|clothing|sneakers|jewelry|candles|skincare|sell|products|telescope store)\b/i,
    audience: 'Online shoppers comparing quality, price, and shipping trust',
    layoutConcept: 'Clean merchandising grid anchored by a crisp announcement bar, category chips, visual product cards, and slide-over cart drawer.',
    heroAngle: (t) => `Lead with flagship product showcase for ${t}, clear value promise, and one-click collection browse.`,
    sections: ['Promo Bar & Flagship Hero', 'Shop by Category', 'Filterable Product Catalog', 'Product Spotlight / Materials', 'Shipping & Return Trust Strip', 'Customer Photos & Newsletter'],
    features: ['Live category/price filter and sort controls', 'Working shopping cart drawer with subtotal & qty', 'Variant selector (size/color) & mock checkout validation'],
    visualMood: { theme: 'light', paletteHint: 'Neutral stone/white canvas with high-contrast charcoal text and one focused accent', typographyVibe: 'Crisp geometric sans headings + clean tabular pricing numerals', imageryDirection: 'Clean studio product cutouts and lifestyle usage frames' },
    brandSuffixes: ['Goods', 'Supply', 'Co.'],
  },
  {
    id: 'portfolio_creative',
    label: 'Portfolio / Personal Showcase',
    pattern: /\b(portfolio|resume|cv|designer|developer|photographer|artist|illustrator|architect|filmmaker|writer|freelancer)\b/i,
    audience: 'Hiring managers, creative directors, and prospective clients',
    layoutConcept: 'Asymmetric gallery layout prioritizing curated case studies, disciplined whitespace, and an effortless project inquiry flow.',
    heroAngle: (t) => `Statement intro summarizing who ${t} is, specialty discipline, and immediate scroll into selected work.`,
    sections: ['Editorial Intro & Availability', 'Filterable Selected Works', 'Case Study Detail Modal', 'Capabilities & Tools Matrix', 'Experience Timeline', 'Direct Inquiry Form'],
    features: ['Discipline filter tabs for project cards', 'Expandable case-study modal with outcomes', 'Copy-email button & validated contact form'],
    visualMood: { theme: 'editorial', paletteHint: 'Monochrome slate/ivory with restrained signature accent', typographyVibe: 'Editorial display font or crisp neo-grotesk paired with mono metadata', imageryDirection: 'Sharp project mockups, studio shots, clean inline SVG diagrams' },
    brandSuffixes: ['Studio', 'Works', 'Archive'],
  },
  {
    id: 'enterprise_software',
    label: 'Enterprise & Operations Software',
    pattern: /\b(cmms|computerized maintenance|preventive maintenance|maintenance management|maintenance software|work orders?|spare parts|erp|enterprise resource|crm|customer relationship|sales pipeline|hrms|human resource|payroll system|employee management|school management|student management|college management|hospital management|clinic management|patient management|pharmacy management|hotel management|fleet management|warehouse management|wms|inventory management|inventory system|inventory tracker|inventory software|stock management|pos system|point of sale|billing system|billing software|invoicing system|accounting software|helpdesk|help desk|ticketing system|ticket tracker|issue tracker|bug tracker|kanban|task manager|task management|project management|project tracker|management system|tracking system|operations software|enterprise software|business software)\b/i,
    audience: 'Operations teams, managers, technicians, and staff managing daily workflows',
    layoutConcept: 'Interactive management workspace with module navigation, KPI overview cards, live SVG status distribution chart, searchable/filterable CRUD tables, status cycling, CSV export, and browser persistence.',
    heroAngle: (t) => `Launch directly into the ${t} operations overview with live module counts, key status KPIs, and instant record creation.`,
    sections: ['Module Sidebar Navigation', 'KPI Overview Cards', 'SVG Status Distribution Chart', 'Search & Status Filter Toolbar', 'Interactive CRUD Data Table', 'Add Record Modal & CSV Export'],
    features: ['Working add/delete records with localStorage persistence', 'Click-to-cycle status badges & stock +/- controls', 'Live search, filtering, theme toggle, and CSV export'],
    visualMood: { theme: 'light', paletteHint: 'Crisp slate/white operational workspace with dark mode toggle and restrained teal/indigo accents', typographyVibe: 'Clean neo-grotesk UI font with tabular numbers for KPIs and IDs', imageryDirection: 'Inline SVG status charts, crisp status pills, and zero decorative clutter' },
    brandSuffixes: ['Ops', 'Desk', 'Core'],
  },
  {
    id: 'saas_product',
    label: 'SaaS / Software Product',
    pattern: /\b(saas|software|platform|dashboard|analytics|developer tool|api|cloud|ai tool|productivity|app landing|startup)\b/i,
    audience: 'Product teams, engineers, and business buyers evaluating ROI',
    layoutConcept: 'Modular conversion layout pairing an interactive product preview in the hero with tabbed workflow demos, transparent pricing, and FAQ.',
    heroAngle: (t) => `Sharp outcome-driven headline for ${t} above an interactive product or code preview card.`,
    sections: ['Outcome Hero & Live Preview', 'Core Capabilities Bento', 'Interactive Workflow / Code Tabs', 'Metrics & Social Proof', 'Monthly/Annual Pricing Tiers', 'FAQ & Final CTA'],
    features: ['Interactive demo or code-snippet tab switcher', 'Monthly vs annual billing toggle calculator', 'Searchable/expandable FAQ accordion'],
    visualMood: { theme: 'dark', paletteHint: 'Obsidian/graphite surfaces with electric indigo, teal, or warm amber accents', typographyVibe: 'Tight modern sans headings + monospace for code and metrics', imageryDirection: 'UI product frames, crisp vector diagrams, minimal chrome' },
    brandSuffixes: ['Cloud', 'HQ', 'OS'],
  },
  {
    id: 'media_publication',
    label: 'Blog / Editorial Publication',
    pattern: /\b(blog|blogs|blogger|magazine|journal|newsletter|publication|editorial|essays|articles|digest|column)\b/i,
    audience: 'Readers, subscribers, and practitioners following ongoing writing',
    layoutConcept: 'Editorial reading layout pairing a featured lead story and trending rail with category filter pills, live search, article reader modal, author bio, and newsletter signup.',
    heroAngle: (t) => `Open with a crisp featured lead essay for ${t}, reading time metadata, and immediate access to the searchable article feed.`,
    sections: ['Masthead & Featured Lead Essay', 'Latest Dispatches Rail', 'Category Filter Pills & Search', 'Article Card Feed', 'Interactive Article Reader Modal', 'Author Bio & Newsletter Form'],
    features: ['Category filter pills & live article search', 'Interactive article reader modal with Esc close', 'Validated weekly newsletter subscription form'],
    visualMood: { theme: 'editorial', paletteHint: 'Warm paper/ivory or calm slate canvas with restrained serif contrast and editorial accent', typographyVibe: 'Editorial display serif or refined sans paired with highly legible long-form reading rhythm', imageryDirection: 'Clean cover art compositions and subtle typographic hierarchy' },
    brandSuffixes: ['Journal', 'Dispatch', 'Review'],
  },
  {
    id: 'education_learning',
    label: 'Education / Learning Platform',
    pattern: /\b(course|learn|academy|school|university|tutor|bootcamp|education|tutorial|quiz|study|astronomy|coding basics|lms)\b/i,
    audience: 'Students, self-learners, and educators tracking mastery',
    layoutConcept: 'Structured curriculum layout with clear difficulty tracks, progress tracker bar, interactive lesson cards, and instant quiz feedback.',
    heroAngle: (t) => `Highlight what learners will master in ${t} with a clear starting path and interactive syllabus preview.`,
    sections: ['Learning Goal Hero', 'Track & Difficulty Selector', 'Interactive Syllabus Modules', 'Hands-On Sandbox / Lesson Preview', 'Knowledge Check Quiz', 'Instructor & Enrollment CTA'],
    features: ['Checkable module progress bar with completion %', 'Interactive quiz with instant explanations', 'Beginner/Intermediate/Advanced track filter'],
    visualMood: { theme: 'light', paletteHint: 'Approachable bright canvas with deep navy/indigo trust tones and emerald progress cues', typographyVibe: 'Readable humanist sans headings and generous body line-height', imageryDirection: 'Structured diagrams, milestone cards, topic-native SVG visuals' },
    brandSuffixes: ['Academy', 'Learn', 'Institute'],
  },
  {
    id: 'healthcare_clinic',
    label: 'Healthcare / Medical & Clinic',
    pattern: /\b(health|clinic|doctor|hospital|dental|medical|therapy|mental health|patient|pharmacy|wellness clinic|care)\b/i,
    audience: 'Patients, caregivers, and families seeking trustworthy care',
    layoutConcept: 'Calm, high-accessibility layout prioritizing clear navigation, physician credentials, service clarity, and effortless appointment booking.',
    heroAngle: (t) => `Reassuring patient-first headline for ${t} with immediate booking CTA and emergency/hours clarity.`,
    sections: ['Calm Hero & Quick Actions', 'Services & Specialties Grid', 'Care Team Profiles', 'Appointment Request Form', 'Interactive Health Self-Check Tool', 'Insurance, Accessibility & FAQ'],
    features: ['Specialty-filtered doctor directory', 'Appointment slot picker with confirmation state', 'Accessible FAQ & optional BMI/symptom prep checklist'],
    visualMood: { theme: 'light', paletteHint: 'Clean off-white with soothing teal, sage, or clinical slate blue', typographyVibe: 'Highly legible accessible sans with high contrast (WCAG AA+)', imageryDirection: 'Clean medical iconography, reassuring human tone, clear spacing' },
    brandSuffixes: ['Health', 'Care', 'Clinic'],
  },
  {
    id: 'gaming_interactive',
    label: 'Interactive Game / Entertainment',
    pattern: /\b(game|arcade|shooter|puzzle|snake|platformer|racer|maze|rpg|quiz game|interactive toy)\b/i,
    audience: 'Players expecting instant responsiveness, controls clarity, and replayability',
    layoutConcept: 'Canvas-centered arcade stage with minimal chrome, compact HUD (score/lives/high score), crisp start/pause overlay, and touch/key controls.',
    heroAngle: (t) => `Drop players directly into the playable arena for ${t} with a prominent Play button and one-line control hint.`,
    sections: ['Compact Top HUD Bar', 'Full-Focus Playable Canvas Stage', 'Start / Game Over Overlay', 'Difficulty & Audio Controls', 'Controls Legend & High Score Board'],
    features: ['Smooth requestAnimationFrame game loop', 'Keyboard + touch/button controls', 'Score/high-score tracking with instant restart'],
    visualMood: { theme: 'dark', paletteHint: 'High-contrast deep charcoal/midnight with vivid neon or retro arcade accents', typographyVibe: 'Bold geometric/mono arcade display numerals', imageryDirection: 'Crisp procedural Canvas 2D/3D visuals with particle feedback' },
    brandSuffixes: ['Arcade', 'Play', 'Lab'],
  },
  {
    id: 'event_conference',
    label: 'Event / Conference / Summit',
    pattern: /\b(event|conference|summit|festival|hackathon|webinar|meetup|concert|workshop|expo|wedding)\b/i,
    audience: 'Attendees, speakers, and sponsors planning schedules and tickets',
    layoutConcept: 'Time-sensitive editorial layout with live countdown bar, speaker spotlight grid, tabbed multi-day agenda, and RSVP/ticket selector.',
    heroAngle: (t) => `Lead with date, location, and energy of ${t} plus live countdown and Register action.`,
    sections: ['Date/Venue Hero & Countdown', 'Featured Speakers Grid', 'Tabbed Multi-Day Schedule', 'Venue & Travel Guide', 'Ticket Tiers & Sponsors', 'RSVP Form'],
    features: ['Live countdown timer', 'Day/Track schedule filter tabs', 'Interactive RSVP/ticket selector with summary'],
    visualMood: { theme: 'dark', paletteHint: 'Bold contrast dark slate with electric coral, lime, or violet highlights', typographyVibe: 'High-impact condensed/display headlines + crisp schedule metadata', imageryDirection: 'Stage energy, geometric poster motifs, speaker cards' },
    brandSuffixes: ['Summit', 'Live', 'Fest'],
  },
  {
    id: 'fitness_wellness',
    label: 'Fitness / Yoga / Gym',
    pattern: /\b(gym|fitness|yoga|pilates|crossfit|workout|training|nutrition|personal trainer|running|martial arts|boxing)\b/i,
    audience: 'Members looking for class schedules, coaches, and motivating progress',
    layoutConcept: 'Energetic modular layout pairing bold visual momentum with weekly class schedule filtering, membership comparison, and interactive calculators.',
    heroAngle: (t) => `Motivating transformation headline for ${t} with a Free Trial CTA and quick glance at weekly classes.`,
    sections: ['Energetic Hero & Trial CTA', 'Training Programs & Classes', 'Filterable Weekly Schedule', 'Coaches & Certifications', 'Membership Plans', 'Goal/BMI Calculator & Sign-Up'],
    features: ['Class schedule filter by day & intensity', 'Interactive pace/calorie/goal estimator', 'Trial pass booking form'],
    visualMood: { theme: 'dark', paletteHint: 'Charcoal matte base with crisp white typography and volt/orange accent', typographyVibe: 'Strong athletic display headings + tabular schedule grid', imageryDirection: 'Dynamic diagonal shapes, bold stat counters, clean SVG badges' },
    brandSuffixes: ['Athletics', 'Club', 'Fit'],
  },
  {
    id: 'real_estate',
    label: 'Real Estate / Architecture',
    pattern: /\b(real estate|property|apartment|villa|housing|realtor|broker|homes|architecture firm|interior design)\b/i,
    audience: 'Buyers, renters, and investors comparing listings and neighborhoods',
    layoutConcept: 'Spacious showcase layout with structured property filter bar, crisp listing cards, neighborhood insights, and mortgage estimator.',
    heroAngle: (t) => `Highlight architectural quality and location value for ${t} with instant search/filter bar.`,
    sections: ['Showcase Hero & Quick Search', 'Filterable Property Listings', 'Neighborhood Highlights', 'Interactive Mortgage Calculator', 'Agent / Studio Profile', 'Schedule Tour Form'],
    features: ['Filter listings by price range, bedrooms, and type', 'Interactive monthly mortgage payment calculator', 'Property tour booking request form'],
    visualMood: { theme: 'light', paletteHint: 'Architectural warm alabaster, deep forest/charcoal, subtle brass accents', typographyVibe: 'Refined serif headlines + crisp numeric listing specs', imageryDirection: 'Spacious architectural grids, floor-plan SVGs, calm luxury spacing' },
    brandSuffixes: ['Estates', 'Properties', 'Realty'],
  },
  {
    id: 'travel_tourism',
    label: 'Travel / Tourism / Experiences',
    pattern: /\b(travel|tourism|tour|destination|airline|booking|adventure|trek|vacation|resort|guide|trip|city guide)\b/i,
    audience: 'Travelers researching itineraries, costs, seasons, and curated stays',
    layoutConcept: 'Magazine-style visual itinerary flow with destination cards, day-by-day trip builder, and seasonal travel tips.',
    heroAngle: (t) => `Evoke discovery and local flavor for ${t} with quick itinerary selector and trip cost estimator.`,
    sections: ['Destination Hero & Season Badge', 'Curated Experiences Grid', 'Interactive Day-by-Day Itinerary', 'Local Tips & Map Highlights', 'Trip Budget Estimator', 'Booking Inquiry'],
    features: ['Filter experiences by vibe (Culture/Food/Nature/Adventure)', 'Interactive trip budget estimator', 'Expandable itinerary accordion'],
    visualMood: { theme: 'editorial', paletteHint: 'Sunlit sand/sky canvas with ocean teal and terracotta accents', typographyVibe: 'Warm travel-magazine serif + airy sans body', imageryDirection: 'Postcard proportions, clean compass/map inline SVGs' },
    brandSuffixes: ['Journeys', 'Trails', 'Escapes'],
  },
  {
    id: 'fintech_finance',
    label: 'Fintech / Personal Finance',
    pattern: /\b(fintech|bank|banking|finance|crypto|investing|budget|wealth|accounting|tax|insurance|payment|loan)\b/i,
    audience: 'Savvy users and businesses demanding clarity, security, and accurate calculators',
    layoutConcept: 'Precision-engineered grid highlighting trust indicators, clean visual charts, transparent fee tables, and live financial calculators.',
    heroAngle: (t) => `Lead with clarity, security, and measurable savings for ${t} backed by a live interactive calculator.`,
    sections: ['Trust-First Hero & Calculator', 'Security & Compliance Strip', 'Core Financial Features', 'Transparent Fee Comparison', 'Scenario / Compounding Simulator', 'FAQ & Open Account CTA'],
    features: ['Interactive compounding / savings / EMI calculator', 'Side-by-side plan or fee comparison table', 'Clear privacy & risk disclosure note'],
    visualMood: { theme: 'light', paletteHint: 'Crisp porcelain white with deep navy/emerald trust accents', typographyVibe: 'Disciplined grotesque sans + strict tabular numerals', imageryDirection: 'Clean bar/trend SVG visualizations, minimal trustworthy layout' },
    brandSuffixes: ['Capital', 'Ledger', 'Finance'],
  },
  {
    id: 'community_nonprofit',
    label: 'Community / Nonprofit / Cause',
    pattern: /\b(nonprofit|charity|ngo|foundation|community|club|volunteer|climate|sustainability|open source|beekeeping|animal shelter|cause)\b/i,
    audience: 'Supporters, volunteers, and members who want impact transparency',
    layoutConcept: 'Impact-narrative layout foregrounding real mission goals, transparent outcome counters, upcoming actions, and simple volunteer/donate forms.',
    heroAngle: (t) => `Center the mission and tangible community impact of ${t} with a direct Join or Support action.`,
    sections: ['Mission Hero & Impact Strip', 'Our Story & Programs', 'Impact Metrics & Transparency', 'Upcoming Events & Drives', 'Volunteer / Member Sign-Up', 'Newsletter & Local Chapters'],
    features: ['Interactive impact/contribution calculator', 'Volunteer role filter & registration form', 'Upcoming event RSVP toggle'],
    visualMood: { theme: 'light', paletteHint: 'Grounded earthy tones (sage, warm ochre, deep slate on off-white)', typographyVibe: 'Warm approachable serif/sans pairing', imageryDirection: 'Community emblems, botanical/nature inline SVGs, clear progress bars' },
    brandSuffixes: ['Collective', 'Commons', 'Alliance'],
  },
];

export function classifyWebsiteAndGenerateIdeas(prompt: string): WebsiteIdeaBlueprint {
  const topicRaw = extractTopicPhrase(prompt);
  const topicLabel = titleCase(topicRaw);
  const autoIntent = classifyWebsiteRequestIntent(prompt);
  const categoryToArchetype: Partial<Record<string, WebsiteArchetypeId>> = {
    portfolio: 'portfolio_creative',
    saas: 'saas_product',
    ecommerce: 'ecommerce_store',
    blog: 'media_publication',
    culinary: 'hospitality_restaurant',
    healthcare: 'healthcare_clinic',
    education: 'education_learning',
    coding_education: 'education_learning',
    finance: 'fintech_finance',
    fitness: 'fitness_wellness',
    event: 'event_conference',
    real_estate: 'real_estate',
    editorial_gallery: 'travel_tourism',
    community: 'community_nonprofit',
    interactive_game: 'gaming_interactive',
  };
  const mappedArchetypeId = categoryToArchetype[autoIntent.categoryId];
  const matched =
    (mappedArchetypeId ? ARCHETYPES.find((a) => a.id === mappedArchetypeId) : undefined) ??
    ARCHETYPES.find((a) => a.pattern.test(prompt));

  if (matched) {
    const brandBase = topicLabel.split(/\s+/).slice(0, 2).join(' ') || 'Nova';
    const brandNameIdeas = matched.brandSuffixes.map((suf) =>
      brandBase.toLowerCase().includes(suf.toLowerCase()) ? brandBase : `${brandBase} ${suf}`,
    );
    const briefPromptBlock = [
      `WEBSITE CLASSIFICATION & TAILORED CONCEPT BRIEF:`,
      `- Classified Type: ${matched.label}`,
      `- Topic: ${topicLabel}`,
      `- Target Audience: ${matched.audience}`,
      `- Layout Concept (NO generic fixed template): ${matched.layoutConcept}`,
      `- Hero Direction: ${matched.heroAngle(topicLabel)}`,
      `- Suggested Brand Directions: ${brandNameIdeas.join(' | ')}`,
      `- Topic-Matched Sections: ${matched.sections.join(' → ')}`,
      `- Tailored Interactive Features: ${matched.features.join('; ')}`,
      `- Visual Mood: ${matched.visualMood.theme} mode — ${matched.visualMood.paletteHint}; typography: ${matched.visualMood.typographyVibe}.`,
    ].join('\n');

    return {
      archetypeId: matched.id,
      archetypeLabel: matched.label,
      topic: topicLabel,
      audience: matched.audience,
      layoutConcept: matched.layoutConcept,
      heroAngle: matched.heroAngle(topicLabel),
      brandNameIdeas,
      recommendedSections: [...matched.sections],
      interactiveFeatureIdeas: [...matched.features],
      visualMood: matched.visualMood,
      briefPromptBlock,
      briefSummaryLine: `Classified as **${matched.label}** for **${topicLabel}** — concept: ${matched.layoutConcept}`,
    };
  }

  // Bespoke custom topic path — tailors everything dynamically to the user's exact subject
  const shortBase = topicLabel.split(/\s+/).slice(0, 2).join(' ') || 'Custom';
  const brandNameIdeas = [`${shortBase} Hub`, `${shortBase} Studio`, `${shortBase} Guide`];
  const sections = [
    `${topicLabel} Identity Hero`,
    `What Makes ${topicLabel} Unique`,
    `Interactive ${topicLabel} Explorer / Catalog`,
    `Practical Guide & Key Facts`,
    `Testimonials or Community Highlights`,
    `Contact & Next-Step Action`,
  ];
  const features = [
    `Filterable cards or topic explorer dedicated to ${topicLabel}`,
    `Interactive estimator, checklist, or quick-planner tailored to ${topicLabel}`,
    `Validated inquiry or signup form specific to ${topicLabel}`,
  ];
  const layoutConcept = `Bespoke editorial-plus-utility layout built specifically around "${topicLabel}", alternating narrative context with an interactive subject explorer.`;
  const visualMood: WebsiteIdeaBlueprint['visualMood'] = {
    theme: /\b(dark|night|space|cyber|neon|noir|obsidian)\b/i.test(prompt) ? 'dark' : 'editorial',
    paletteHint: `Choose a palette authentically tied to ${topicLabel} (avoid generic SaaS purple-blue gradients)`,
    typographyVibe: 'Expressive display heading paired with clean, highly readable body typography',
    imageryDirection: `Topic-authentic inline SVG illustrations and visual motifs representing ${topicLabel}`,
  };

  const briefPromptBlock = [
    `WEBSITE CLASSIFICATION & TAILORED CONCEPT BRIEF:`,
    `- Classified Type: Bespoke Topic Website (${topicLabel})`,
    `- Topic: ${topicLabel}`,
    `- Target Audience: Visitors specifically interested in ${topicLabel}`,
    `- Layout Concept (NO generic fixed template): ${layoutConcept}`,
    `- Hero Direction: Introduce "${topicLabel}" with domain-specific copy, authentic visual motif, and immediate navigation.`,
    `- Suggested Brand Directions: ${brandNameIdeas.join(' | ')}`,
    `- Topic-Matched Sections: ${sections.join(' → ')}`,
    `- Tailored Interactive Features: ${features.join('; ')}`,
    `- Visual Mood: ${visualMood.theme} mode — ${visualMood.paletteHint}.`,
  ].join('\n');

  return {
    archetypeId: 'custom_topic',
    archetypeLabel: `Custom Topic (${topicLabel})`,
    topic: topicLabel,
    audience: `Visitors specifically interested in ${topicLabel}`,
    layoutConcept,
    heroAngle: `Introduce "${topicLabel}" with domain-authentic framing and immediate exploration.`,
    brandNameIdeas,
    recommendedSections: sections,
    interactiveFeatureIdeas: features,
    visualMood,
    briefPromptBlock,
    briefSummaryLine: `Classified as **Custom Topic (${topicLabel})** — bespoke layout tailored directly to your subject.`,
  };
}

export const intentEngineModule: VesperCoreModule = {
  id: 'vesper-intent-engine',
  name: 'Vesper Intent & Website Concept Engine',
  version: '2.0.0',
  category: 'reasoning',
  capabilities: [
    'prompt_intent_classification',
    'website_archetype_classification',
    'topic_matched_website_ideas',
    'anti_template_concept_briefs',
  ],
  getHealth: () => ({
    ok: true,
    status: 'healthy',
    detail: `13 intent classes and ${ARCHETYPES.length + 1} topic-aware website concept archetypes active.`,
    checkedAt: new Date().toISOString(),
  }),
};
