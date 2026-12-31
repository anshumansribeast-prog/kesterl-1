import type { WebsiteIntentCategoryId } from './websiteIntentClassifier';

export type WebsiteTemplateCategoryId =
  | 'all'
  | 'saas'
  | 'portfolio'
  | 'commerce'
  | 'software'
  | 'editorial'
  | 'wellness'
  | 'interactive';

export type WebsiteTemplateLayoutStyle =
  | 'split-hero'
  | 'pricing-funnel'
  | 'sidebar-dashboard'
  | 'bento-grid'
  | 'brutalist-agency'
  | 'editorial-magazine'
  | 'product-catalog'
  | 'full-bleed-hospitality'
  | 'listing-directory'
  | 'kanban-ops'
  | 'docs-hub'
  | 'centered-minimal'
  | 'canvas-game';

export interface WebsiteTemplatePalette {
  bg: string;
  surface: string;
  text: string;
  accent: string;
  secondary: string;
}

export interface WebsiteTemplateCategoryOption {
  id: Exclude<WebsiteTemplateCategoryId, 'all'>;
  label: string;
}

export interface WebsiteTemplatePreset {
  id: string;
  name: string;
  category: string;
  categoryId: Exclude<WebsiteTemplateCategoryId, 'all'>;
  layoutCategoryId: WebsiteIntentCategoryId;
  layoutStyle: WebsiteTemplateLayoutStyle;
  layoutLabel: string;
  themeTone: 'light' | 'dark';
  description: string;
  palette: WebsiteTemplatePalette;
  fontPairing: string;
  sections: readonly string[];
  styleDirective: string;
  prompt: string;
  featured?: boolean;
  hasInstantPreview?: boolean;
}

export const WEBSITE_TEMPLATE_CATEGORIES: readonly WebsiteTemplateCategoryOption[] = [
  { id: 'saas', label: 'Business & SaaS' },
  { id: 'portfolio', label: 'Portfolio & Agency' },
  { id: 'commerce', label: 'E-Commerce & Food' },
  { id: 'software', label: 'Apps & CMMS' },
  { id: 'editorial', label: 'Editorial & Edu' },
  { id: 'wellness', label: 'Health & Fitness' },
  { id: 'interactive', label: 'Games' },
];

export const WEBSITE_TEMPLATES: WebsiteTemplatePreset[] = [
  {
    id: 'startup-launch',
    name: 'Startup Launch',
    category: 'Business & SaaS',
    categoryId: 'saas',
    layoutCategoryId: 'saas',
    layoutStyle: 'split-hero',
    layoutLabel: 'Split Hero',
    themeTone: 'dark',
    featured: true,
    description: 'High-contrast product launch page with asymmetric hero, metrics band, feature grid, testimonials, and waitlist CTA.',
    palette: {
      bg: '#090B12',
      surface: '#12182A',
      text: '#F5F7FF',
      accent: '#8B5CF6',
      secondary: '#22D3EE',
    },
    fontPairing: 'Bricolage Grotesque + Plus Jakarta Sans',
    sections: ['Split Hero + Visual', 'Logo Strip', 'Feature Bento', 'Metrics Row', 'Testimonials', 'Waitlist CTA'],
    styleDirective: 'Use an asymmetric split-hero layout on a deep midnight obsidian canvas with restrained violet and cyan accents, clean metric counters, and crisp hairline card borders.',
    prompt: 'Create a modern startup launch landing page using an asymmetric split-hero layout, product preview graphic, partner strip, 3-column feature bento grid, customer testimonials, interactive demo signup form, and clean footer.',
  },
  {
    id: 'saas-pricing',
    name: 'Cloud API & Pricing',
    category: 'Business & SaaS',
    categoryId: 'saas',
    layoutCategoryId: 'saas',
    layoutStyle: 'pricing-funnel',
    layoutLabel: 'Pricing Funnel',
    themeTone: 'light',
    featured: true,
    description: 'Crisp light-mode developer platform featuring code terminal preview, interactive tier pricing, usage slider, and FAQ.',
    palette: {
      bg: '#F8FAFC',
      surface: '#FFFFFF',
      text: '#0F172A',
      accent: '#4F46E5',
      secondary: '#0EA5E9',
    },
    fontPairing: 'Inter + JetBrains Mono',
    sections: ['Centered Hero + CLI', 'Code Tabs', 'Usage Calculator', 'Tiered Pricing', 'Comparison Table', 'FAQ Accordion'],
    styleDirective: 'Use a clean light-mode developer-docs aesthetic with crisp slate borders, monospace code tabs, an interactive billing toggle with usage estimator, and structured comparison rows.',
    prompt: 'Create a crisp light-mode SaaS cloud API website with a developer CLI preview, language-switching code tabs, interactive usage capacity calculator, monthly/annual pricing tier cards, comparison table, and FAQ accordions.',
  },
  {
    id: 'fintech-ledger',
    name: 'Fintech Dashboard',
    category: 'Business & SaaS',
    categoryId: 'saas',
    layoutCategoryId: 'finance',
    layoutStyle: 'sidebar-dashboard',
    layoutLabel: 'Sidebar Console',
    themeTone: 'dark',
    description: 'Executive treasury and analytics interface with persistent left navigation, KPI tiles, cash-flow chart, and ledger table.',
    palette: {
      bg: '#0A0F14',
      surface: '#111921',
      text: '#ECFDF5',
      accent: '#10B981',
      secondary: '#38BDF8',
    },
    fontPairing: 'Manrope + IBM Plex Mono',
    sections: ['Sidebar Nav', 'KPI Strip', 'Cash-Flow Chart', 'Transfer Modal', 'Account Table', 'Audit Log'],
    styleDirective: 'Use an institutional dark treasury layout with a slim left sidebar, tabular monospace numerals, emerald positive indicators, crisp SVG charts, and filterable transaction rows.',
    prompt: 'Create a modern fintech treasury dashboard web app with left sidebar navigation, balance and cash-flow KPIs, interactive revenue vs. expense chart, quick transfer modal, searchable transaction ledger, and CSV export.',
  },
  {
    id: 'engineer-portfolio',
    name: 'Developer Portfolio',
    category: 'Portfolio & Agency',
    categoryId: 'portfolio',
    layoutCategoryId: 'portfolio',
    layoutStyle: 'bento-grid',
    layoutLabel: 'Bento Showcase',
    themeTone: 'dark',
    featured: true,
    description: 'Tactile dark bento portfolio combining bio summary, filterable case studies, tech stack index, timeline, and inquiry form.',
    palette: {
      bg: '#0D0E11',
      surface: '#16181E',
      text: '#F4F4F5',
      accent: '#14B8A6',
      secondary: '#F59E0B',
    },
    fontPairing: 'Space Grotesk + JetBrains Mono',
    sections: ['Bento Intro Grid', 'Filterable Work', 'Case Study Modal', 'Career Timeline', 'Stack Matrix', 'Contact Form'],
    styleDirective: 'Use a structured bento-grid showcase on matte carbon with crisp teal highlights, generous card gutters, interactive category filters, and slide-over project detail sheets.',
    prompt: 'Create a clean developer portfolio website with a bento intro grid, filterable project case studies with detail modal, technical stack matrix, career timeline, and direct project inquiry form.',
  },
  {
    id: 'creative-studio',
    name: 'Creative Studio',
    category: 'Portfolio & Agency',
    categoryId: 'portfolio',
    layoutCategoryId: 'editorial_gallery',
    layoutStyle: 'brutalist-agency',
    layoutLabel: 'Editorial Agency',
    themeTone: 'light',
    description: 'Warm stone design agency site with oversized display serif headline, full-width work rows, manifesto, and client roster.',
    palette: {
      bg: '#F4F1EA',
      surface: '#FAF8F3',
      text: '#1C1917',
      accent: '#DC2626',
      secondary: '#78716C',
    },
    fontPairing: 'Playfair Display + DM Sans',
    sections: ['Oversized Masthead', 'Featured Reels', 'Services Index', 'Interactive Work Rows', 'Studio Manifesto', 'Brief Form'],
    styleDirective: 'Use a high-fashion editorial agency layout on warm alabaster paper with dramatic serif display headings, razor-thin horizontal rules, vermilion spot accents, and spacious index rows.',
    prompt: 'Create a boutique creative studio website on warm stone paper with oversized serif typography, interactive project index rows with hover preview summaries, capabilities breakdown, studio manifesto, and client inquiry form.',
  },
  {
    id: 'photography-gallery',
    name: 'Photography Gallery',
    category: 'Portfolio & Agency',
    categoryId: 'portfolio',
    layoutCategoryId: 'editorial_gallery',
    layoutStyle: 'editorial-magazine',
    layoutLabel: 'Minimal Gallery',
    themeTone: 'light',
    description: 'Pure ivory exhibition gallery with generous whitespace, masonry series selector, lightbox viewer, and print inquiry.',
    palette: {
      bg: '#FFFFFF',
      surface: '#F7F7F5',
      text: '#18181B',
      accent: '#27272A',
      secondary: '#A1A1AA',
    },
    fontPairing: 'Cormorant Garamond + Inter',
    sections: ['Minimal Header', 'Series Filter', 'Masonry Plates', 'Lightbox Modal', 'Artist Statement', 'Print Booking'],
    styleDirective: 'Use an ultra-clean gallery monograph layout with stark white framing, delicate serif captions, uncluttered negative space, and a smooth keyboard-navigable lightbox modal.',
    prompt: 'Create a minimalist photography exhibition website with series filters, responsive gallery grid, interactive lightbox viewer with EXIF metadata, artist biography, and fine-art print inquiry form.',
  },
  {
    id: 'artisan-store',
    name: 'Artisan Storefront',
    category: 'E-Commerce & Food',
    categoryId: 'commerce',
    layoutCategoryId: 'ecommerce',
    layoutStyle: 'product-catalog',
    layoutLabel: 'Store Catalog',
    themeTone: 'light',
    featured: true,
    description: 'Warm tactile storefront with editorial hero, category filters, sortable product grid, quick view, and slide-over cart.',
    palette: {
      bg: '#FBF7F2',
      surface: '#FFFFFF',
      text: '#292524',
      accent: '#C2410C',
      secondary: '#65A30D',
    },
    fontPairing: 'Fraunces + Plus Jakarta Sans',
    sections: ['Promo Header', 'Editorial Hero', 'Category Filters', 'Product Grid', 'Slide-Over Cart', 'Checkout Flow'],
    styleDirective: 'Use a warm boutique retail layout on soft cream with terracotta accents, clean product cards, quick-add actions, variant selectors, and a live slide-over shopping bag.',
    prompt: 'Create a tactile e-commerce storefront for artisan ceramics and home goods with category filters, price sorting, product quick-view modal, variant picker, slide-over shopping cart with quantity updates, and checkout form.',
  },
  {
    id: 'restaurant-bistro',
    name: 'Restaurant & Bistro',
    category: 'E-Commerce & Food',
    categoryId: 'commerce',
    layoutCategoryId: 'culinary',
    layoutStyle: 'full-bleed-hospitality',
    layoutLabel: 'Hospitality Hero',
    themeTone: 'dark',
    description: 'Atmospheric dining venue featuring full-bleed hero, tabbed seasonal menu, wine pairings, chef story, and table booking.',
    palette: {
      bg: '#14110F',
      surface: '#1F1A16',
      text: '#FAF5EE',
      accent: '#D4A373',
      secondary: '#8C6239',
    },
    fontPairing: 'Playfair Display + DM Sans',
    sections: ['Full-Bleed Hero', 'Seasonal Menu Tabs', 'Chef Pairing Notes', 'Hours & Location', 'Private Dining', 'Reservation Form'],
    styleDirective: 'Use a refined dark espresso hospitality aesthetic with warm champagne gold accents, classic serif menu headings, dotted leader prices, and an interactive table reservation drawer.',
    prompt: 'Create an atmospheric restaurant and bistro website with a dramatic full-bleed hero, tabbed seasonal dinner/wine/dessert menu with dietary tags, chef story section, hours and neighborhood map info, and interactive table reservation form.',
  },
  {
    id: 'real-estate',
    name: 'Real Estate Listings',
    category: 'E-Commerce & Food',
    categoryId: 'commerce',
    layoutCategoryId: 'real_estate',
    layoutStyle: 'listing-directory',
    layoutLabel: 'Listing Directory',
    themeTone: 'light',
    description: 'Bright architectural brokerage platform with property search filters, listing cards, mortgage estimator, and tour booking.',
    palette: {
      bg: '#F8F9F7',
      surface: '#FFFFFF',
      text: '#1A2421',
      accent: '#166534',
      secondary: '#CA8A04',
    },
    fontPairing: 'DM Serif Display + Inter',
    sections: ['Search Banner', 'Filter Bar', 'Listing Grid', 'Property Modal', 'Mortgage Calculator', 'Tour Scheduler'],
    styleDirective: 'Use an airy architectural real-estate layout on alabaster white with deep forest green accents, crisp price/bed/bath metadata rows, saved favorites toggle, and a live mortgage calculator.',
    prompt: 'Create a modern real estate brokerage website with property search and price/bedroom filters, responsive listing cards with favorites toggle, property detail modal, live mortgage estimator, and tour scheduling form.',
  },
  {
    id: 'cmms-ops',
    name: 'CMMS Maintenance Hub',
    category: 'Apps & CMMS',
    categoryId: 'software',
    layoutCategoryId: 'custom_service',
    layoutStyle: 'sidebar-dashboard',
    layoutLabel: 'Ops Console',
    themeTone: 'light',
    featured: true,
    hasInstantPreview: true,
    description: 'Industrial maintenance workspace with equipment tracking drawer, meter hours, preventive checklists, WO Kanban board, spare parts issuance, and CSV/JSON export.',
    palette: {
      bg: '#F1F5F9',
      surface: '#FFFFFF',
      text: '#0F172A',
      accent: '#2563EB',
      secondary: '#D97706',
    },
    fontPairing: 'Inter + JetBrains Mono',
    sections: ['Sidebar Modules', 'KPI Overview', 'Equipment Registry', 'PM Schedule', 'Work Order Queue', 'CSV Export'],
    styleDirective: 'Use a clean high-legibility industrial operations console on cool slate light mode with cobalt primary actions, amber overdue alerts, compact data tables, modal CRUD forms, and browser persistence.',
    prompt: 'Create a specialized CMMS (Computerized Maintenance Management System) web application with sidebar navigation, live KPI overview, equipment asset tracking table with CRUD modals, preventive maintenance schedule view, work order queue with status updates, search and priority filters, CSV export, and localStorage persistence.',
  },
  {
    id: 'project-kanban',
    name: 'Workflow & Kanban',
    category: 'Apps & CMMS',
    categoryId: 'software',
    layoutCategoryId: 'custom_service',
    layoutStyle: 'kanban-ops',
    layoutLabel: 'Kanban Board',
    themeTone: 'dark',
    description: 'Dark-mode operations workspace with interactive status columns, task composer, priority filters, sprint summary, and local storage.',
    palette: {
      bg: '#0E1117',
      surface: '#161B22',
      text: '#E6EDF3',
      accent: '#F59E0B',
      secondary: '#3B82F6',
    },
    fontPairing: 'Plus Jakarta Sans + JetBrains Mono',
    sections: ['Workspace Header', 'Filter Toolbar', 'Kanban Columns', 'Task Detail Modal', 'Sprint Metrics', 'Quick Create'],
    styleDirective: 'Use a sharp developer operations board with graphite columns, amber priority signals, inline card quick-actions to move tasks between columns, search filtering, and zero visual clutter.',
    prompt: 'Create a clean Kanban workflow management web app with Backlog, In Progress, Review, and Done columns, ability to add/edit/delete tasks and advance cards between stages, priority and assignee filters, sprint progress bar, and localStorage persistence.',
  },
  {
    id: 'tech-publication',
    name: 'Editorial Publication',
    category: 'Editorial & Edu',
    categoryId: 'editorial',
    layoutCategoryId: 'blog',
    layoutStyle: 'editorial-magazine',
    layoutLabel: 'Magazine Grid',
    themeTone: 'light',
    featured: true,
    description: 'Refined digital magazine with lead cover story, topic navigation, searchable archive, article reader modal, and newsletter.',
    palette: {
      bg: '#FAF9F6',
      surface: '#FFFFFF',
      text: '#111827',
      accent: '#991B1B',
      secondary: '#4B5563',
    },
    fontPairing: 'Newsreader + Inter',
    sections: ['Masthead Nav', 'Lead Story Split', 'Topic Filters', 'Article Grid', 'Reader Modal', 'Newsletter Box'],
    styleDirective: 'Use an authoritative newsprint-inspired magazine layout with crisp serif headlines, generous reading measure, thin horizontal dividers, burgundy editorial highlights, and a clean reader modal.',
    prompt: 'Create an editorial tech publication and blog website with a newspaper-inspired masthead, featured lead story, category filter tabs, searchable article archive, slide-over article reader modal, author profile strip, and newsletter signup.',
  },
  {
    id: 'coding-academy',
    name: 'Coding Academy',
    category: 'Editorial & Edu',
    categoryId: 'editorial',
    layoutCategoryId: 'coding_education',
    layoutStyle: 'docs-hub',
    layoutLabel: 'Curriculum Hub',
    themeTone: 'dark',
    description: 'Structured learning platform with module syllabus sidebar, interactive code sandbox snippets, lesson tracker, and quiz checks.',
    palette: {
      bg: '#0B1120',
      surface: '#111C33',
      text: '#F1F5F9',
      accent: '#38BDF8',
      secondary: '#A78BFA',
    },
    fontPairing: 'Bricolage Grotesque + JetBrains Mono',
    sections: ['Track Selector', 'Syllabus Sidebar', 'Interactive Code', 'Lesson Progress', 'Practice Quiz', 'Cohort Signup'],
    styleDirective: 'Use a focused midnight documentation layout with sky-blue highlights, monospace lesson blocks, interactive completion checkboxes, and a structured side-by-side curriculum outline.',
    prompt: 'Create an interactive coding academy and learning hub with course track filters, expandable module syllabus sidebar, syntax-formatted code lesson viewer, lesson completion progress tracker, short practice quiz, and enrollment form.',
  },
  {
    id: 'fitness-athletic',
    name: 'Athletic & Fitness Club',
    category: 'Health & Fitness',
    categoryId: 'wellness',
    layoutCategoryId: 'fitness',
    layoutStyle: 'split-hero',
    layoutLabel: 'Athletic Split',
    themeTone: 'dark',
    description: 'Energetic performance club featuring bold typographic hero, weekly class schedule, calorie/BMI calculator, and trial pass form.',
    palette: {
      bg: '#0C0D0C',
      surface: '#161816',
      text: '#F7FEE7',
      accent: '#A3E635',
      secondary: '#22C55E',
    },
    fontPairing: 'Space Grotesk + Inter',
    sections: ['Bold Hero', 'Class Timetable', 'BMI & Calorie Calc', 'Coach Profiles', 'Membership Plans', 'Free Trial Form'],
    styleDirective: 'Use a high-impact dark performance studio aesthetic with electric lime highlights, tight athletic display type, interactive day-of-week timetable filtering, and a clean nutrition/BMI calculator.',
    prompt: 'Create a high-energy athletic fitness center website with a bold typographic hero, filterable weekly class schedule, live BMI and daily calorie target calculator, coach roster, membership tiers, and free trial pass signup form.',
  },
  {
    id: 'clinical-portal',
    name: 'Clinic & Patient Portal',
    category: 'Health & Fitness',
    categoryId: 'wellness',
    layoutCategoryId: 'healthcare',
    layoutStyle: 'centered-minimal',
    layoutLabel: 'Calm Clinical',
    themeTone: 'light',
    description: 'Trustworthy healthcare clinic site with calm hierarchy, specialties directory, physician profiles, FAQ, and appointment booking.',
    palette: {
      bg: '#F4F9F9',
      surface: '#FFFFFF',
      text: '#0F292E',
      accent: '#0D9488',
      secondary: '#0284C7',
    },
    fontPairing: 'Plus Jakarta Sans + Inter',
    sections: ['Trust Header', 'Specialties Grid', 'Doctor Directory', 'Insurance FAQ', 'Clinic Hours', 'Booking Form'],
    styleDirective: 'Use a reassuring soft-mist clinical aesthetic with calm teal accents, accessible high-contrast copy, rounded approachable cards, and a step-by-step appointment request form.',
    prompt: 'Create a calm, trustworthy modern medical clinic website with care specialties overview, filterable doctor directory with availability, accepted insurance FAQ accordion, clinic hours and contact info, and interactive appointment booking form.',
  },
  {
    id: 'arcade-game',
    name: '2D Arcade Canvas',
    category: 'Games',
    categoryId: 'interactive',
    layoutCategoryId: 'interactive_game',
    layoutStyle: 'canvas-game',
    layoutLabel: 'Playable Canvas',
    themeTone: 'dark',
    description: 'Full-featured HTML5 canvas arcade frame with live score HUD, sound toggle, difficulty selector, keyboard/touch controls, and leaderboard.',
    palette: {
      bg: '#0B0918',
      surface: '#16112E',
      text: '#F5F3FF',
      accent: '#E879F9',
      secondary: '#22D3EE',
    },
    fontPairing: 'Space Grotesk + JetBrains Mono',
    sections: ['Arcade HUD Bar', 'HTML5 Canvas Stage', 'Start / Pause Controls', 'Difficulty Toggle', 'High Scores', 'How to Play'],
    styleDirective: 'Use a crisp dark arcade cabinet layout centered around a responsive HTML5 canvas stage with neon magenta and cyan accents, monospace score/lives HUD, touch buttons, and Web Audio sound effects toggle.',
    prompt: 'Create a fully playable 2D HTML5 canvas arcade game inside a sleek arcade layout with live score/level/lives HUD, difficulty switcher, smooth keyboard and mobile controls, Web Audio sound effects toggle, localStorage high scores, and clean start/pause/restart flow.',
  },
];

export function filterWebsiteTemplates(
  templates: readonly WebsiteTemplatePreset[],
  categoryId: WebsiteTemplateCategoryId,
  searchQuery: string,
): WebsiteTemplatePreset[] {
  const q = searchQuery.trim().toLowerCase();
  return templates.filter((tmpl) => {
    const matchesCategory = categoryId === 'all' || tmpl.categoryId === categoryId;
    if (!matchesCategory) return false;
    if (!q) return true;
    return (
      tmpl.name.toLowerCase().includes(q) ||
      tmpl.category.toLowerCase().includes(q) ||
      tmpl.layoutLabel.toLowerCase().includes(q) ||
      tmpl.description.toLowerCase().includes(q) ||
      tmpl.fontPairing.toLowerCase().includes(q) ||
      tmpl.sections.some((section) => section.toLowerCase().includes(q))
    );
  });
}

export function getWebsiteTemplateById(
  id: string | null | undefined,
): WebsiteTemplatePreset | null {
  if (!id) return null;
  return WEBSITE_TEMPLATES.find((tmpl) => tmpl.id === id) ?? null;
}

export function buildPromptWithTemplate(
  template: WebsiteTemplatePreset,
  userPrompt: string,
): string {
  const cleanedUser = userPrompt.trim();
  const baseRequest = cleanedUser || template.prompt;
  const directiveLines = [
    `[Selected template: ${template.name} — ${template.layoutLabel} (${template.themeTone} theme)]`,
    `[Color palette: background ${template.palette.bg}, surface ${template.palette.surface}, text ${template.palette.text}, accent ${template.palette.accent}, secondary ${template.palette.secondary}]`,
    `[Typography pairing: ${template.fontPairing}]`,
    `[Section architecture: ${template.sections.join(' -> ')}]`,
    `[Design direction: ${template.styleDirective}]`,
  ];
  return `${baseRequest}\n\n${directiveLines.join('\n')}`;
}

export type WebsiteTemplatePreviewViewport = 'desktop' | 'tablet' | 'mobile';

export const TEMPLATE_CATEGORY_BADGE_CLASSES: Record<
  Exclude<WebsiteTemplateCategoryId, 'all'>,
  string
> = {
  saas: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:border-indigo-400/35 dark:bg-indigo-500/15 dark:text-indigo-200',
  portfolio:
    'border-teal-500/30 bg-teal-500/10 text-teal-800 dark:border-teal-400/35 dark:bg-teal-500/15 dark:text-teal-200',
  commerce:
    'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200',
  software:
    'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-200',
  editorial:
    'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200',
  wellness:
    'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200',
  interactive:
    'border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-700 dark:border-fuchsia-400/35 dark:bg-fuchsia-500/15 dark:text-fuchsia-200',
};

export interface TemplateCardBadgeSummary {
  categoryLabel: string;
  categoryBadgeClass: string;
  responsiveLabel: string;
  responsiveShortLabel: string;
  breakpoints: readonly WebsiteTemplatePreviewViewport[];
  hasInstantPreview: boolean;
}

export function getTemplateCardBadgeSummary(
  template: WebsiteTemplatePreset,
): TemplateCardBadgeSummary {
  return {
    categoryLabel: template.category,
    categoryBadgeClass: TEMPLATE_CATEGORY_BADGE_CLASSES[template.categoryId],
    responsiveLabel: template.hasInstantPreview
      ? 'Responsive · Live Preview'
      : 'Responsive Preview',
    responsiveShortLabel: template.hasInstantPreview ? 'Live · Resp.' : 'Responsive',
    breakpoints: ['desktop', 'tablet', 'mobile'],
    hasInstantPreview: Boolean(template.hasInstantPreview),
  };
}
