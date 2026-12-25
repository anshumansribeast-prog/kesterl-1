/**
 * Vesper Automated Website Intent Classifier
 *
 * Pure, zero-dependency, weighted multi-signal classifier shared across server
 * and client runtimes. Categorizes natural-language website generation prompts
 * (e.g., portfolio, SaaS landing page, e-commerce store, blog, restaurant,
 * event, real estate, clinic, education, fitness, finance, game, etc.),
 * scores competing intents accurately, and selects a tailored layout template
 * plus recommended interactive components.
 */

export type WebsiteIntentCategoryId =
  | 'portfolio'
  | 'saas'
  | 'ecommerce'
  | 'blog'
  | 'culinary'
  | 'healthcare'
  | 'education'
  | 'coding_education'
  | 'finance'
  | 'fitness'
  | 'astronomy'
  | 'automotive'
  | 'interactive_game'
  | 'event'
  | 'real_estate'
  | 'editorial_gallery'
  | 'community'
  | 'custom_service';

export type WebsiteLayoutTemplateId =
  | 'portfolio_showcase'
  | 'saas_product_landing'
  | 'ecommerce_storefront'
  | 'blog_publication'
  | 'culinary_hospitality'
  | 'clinical_portal'
  | 'learning_platform'
  | 'coding_academy'
  | 'fintech_dashboard'
  | 'fitness_athletic'
  | 'cosmos_explorer'
  | 'automotive_engineering'
  | 'playable_arcade'
  | 'event_schedule'
  | 'real_estate_listings'
  | 'editorial_gallery'
  | 'community_impact'
  | 'bento_service_hub';

export type CoreWebsiteLayoutCategory = 'portfolio' | 'saas' | 'ecommerce' | 'blog';

export interface CoreWebsiteLayoutTrackSpec {
  categoryId: CoreWebsiteLayoutCategory;
  shortLabel: string;
  layoutTemplateId: WebsiteLayoutTemplateId;
}

export const CORE_WEBSITE_LAYOUT_TRACKS: readonly CoreWebsiteLayoutTrackSpec[] = [
  {
    categoryId: 'portfolio',
    shortLabel: 'Portfolio',
    layoutTemplateId: 'portfolio_showcase',
  },
  {
    categoryId: 'saas',
    shortLabel: 'SaaS Landing',
    layoutTemplateId: 'saas_product_landing',
  },
  {
    categoryId: 'ecommerce',
    shortLabel: 'E-Commerce',
    layoutTemplateId: 'ecommerce_storefront',
  },
  {
    categoryId: 'blog',
    shortLabel: 'Blog',
    layoutTemplateId: 'blog_publication',
  },
];

export function toCoreWebsiteLayoutTrack(
  categoryId: WebsiteIntentCategoryId,
): CoreWebsiteLayoutCategory | null {
  if (
    categoryId === 'portfolio' ||
    categoryId === 'saas' ||
    categoryId === 'ecommerce' ||
    categoryId === 'blog'
  ) {
    return categoryId;
  }
  return null;
}

export interface WebsiteLayoutSpec {
  categoryId: WebsiteIntentCategoryId;
  categoryLabel: string;
  layoutTemplateId: WebsiteLayoutTemplateId;
  layoutLabel: string;
  summary: string;
  recommendedComponents: readonly string[];
  /** High-precision phrases carrying strong intent signal */
  phrases: readonly string[];
  /** Individual topic/domain keywords */
  keywords: readonly string[];
  /** Optional negative patterns that reduce false-positive overlap */
  antiPatterns?: readonly RegExp[];
  /** Optional regex for extracting a domain weight boost */
  priorityBoost?: (lowerPrompt: string) => number;
}

export interface WebsiteIntentClassification {
  categoryId: WebsiteIntentCategoryId;
  categoryLabel: string;
  layoutTemplateId: WebsiteLayoutTemplateId;
  layoutLabel: string;
  coreLayoutTrack: CoreWebsiteLayoutCategory | null;
  confidence: number;
  matchedSignals: string[];
  recommendedComponents: string[];
  secondaryCategories: {
    categoryId: WebsiteIntentCategoryId;
    categoryLabel: string;
    score: number;
  }[];
  reason: string;
  overridden?: boolean;
}

export const WEBSITE_LAYOUT_CATALOG: readonly WebsiteLayoutSpec[] = [
  {
    categoryId: 'interactive_game',
    categoryLabel: 'Interactive Game / Arcade',
    layoutTemplateId: 'playable_arcade',
    layoutLabel: 'Playable Canvas Arcade Stage',
    summary: '60 FPS canvas viewport, score/lives HUD, difficulty switcher, and touch/keyboard controls.',
    recommendedComponents: [
      'Playable Canvas Stage',
      'Score & High-Score HUD',
      'Start / Pause Overlay',
      'Procedural Web Audio SFX',
      'Keyboard & Touch Controls',
    ],
    phrases: [
      'playable game',
      'browser game',
      'arcade game',
      'canvas game',
      'html5 game',
      '2d game',
      '3d game',
      '3d racer',
      '3d maze',
      'first person',
      'brick breaker',
      'puzzle game',
      'math game',
      'space shooter',
      'quiz game',
    ],
    keywords: [
      'game',
      'games',
      'arcade',
      'shooter',
      'snake',
      'breakout',
      'arkanoid',
      'pong',
      'platformer',
      'racer',
      'maze',
      'voxel',
      'raycast',
      'fps',
      'gameplay',
    ],
    priorityBoost: (q) =>
      /\b(build|create|make|design|code|play)\b/i.test(q) && /\bgame\b/i.test(q) ? 5 : 0,
  },
  {
    categoryId: 'ecommerce',
    categoryLabel: 'E-Commerce / Online Store',
    layoutTemplateId: 'ecommerce_storefront',
    layoutLabel: 'Merchandising Grid & Cart Drawer',
    summary: 'Category chips, filterable product catalog, live slide-over shopping cart, and checkout validation.',
    recommendedComponents: [
      'Announcement Bar & Flagship Hero',
      'Category & Price Filters',
      'Product Catalog Grid',
      'Slide-Over Shopping Cart',
      'Checkout Confirmation Form',
    ],
    phrases: [
      'online store',
      'e-commerce store',
      'ecommerce store',
      'e-commerce website',
      'ecommerce website',
      'e-commerce platform',
      'online shop',
      'shopping cart',
      'shopping bag',
      'add to cart',
      'add to bag',
      'product catalog',
      'product grid',
      'product page',
      'storefront',
      'telescope store',
      'clothing store',
      'shoe store',
      'sneaker store',
      'candle shop',
      'gift shop',
      'd2c brand',
      'dtc store',
      'price filters',
      'free shipping',
      'promo code',
    ],
    keywords: [
      'ecommerce',
      'e-commerce',
      'store',
      'shop',
      'checkout',
      'cart',
      'bag',
      'wishlist',
      'marketplace',
      'boutique',
      'merch',
      'merchandise',
      'products',
      'product',
      'sneakers',
      'apparel',
      'jewelry',
      'candles',
      'ceramics',
      'skincare',
      'retail',
      'buy',
      'sell',
      'selling',
      'shoppers',
      'inventory',
      'sku',
    ],
    antiPatterns: [/\b(blog|newsletter|magazine|publication|journal)\s+(?:about|for|on|covering)\b/i],
    priorityBoost: (q) => {
      let boost = 0;
      if (/\b(cart|add to bag|shopping bag|checkout|e-?commerce|storefront|online store|online shop|buy now|shoppers)\b/i.test(q)) {
        boost += 6;
      }
      if (/\b(selling|shop|boutique|store)\b/i.test(q) && /\b(products?|catalog|prices?|filter|bag|wishlist|shipping)\b/i.test(q)) {
        boost += 4;
      }
      return boost;
    },
  },
  {
    categoryId: 'portfolio',
    categoryLabel: 'Portfolio / Personal Showcase',
    layoutTemplateId: 'portfolio_showcase',
    layoutLabel: 'Asymmetric Case-Study Portfolio',
    summary: 'Statement hero, discipline-filtered project gallery, skills matrix, timeline, and inquiry form.',
    recommendedComponents: [
      'Editorial Availability Hero',
      'Filterable Project Showcase',
      'Skills & Capabilities Matrix',
      'Career Timeline',
      'Direct Project Inquiry Form',
    ],
    phrases: [
      'personal portfolio',
      'developer portfolio',
      'designer portfolio',
      'creative portfolio',
      'portfolio website',
      'portfolio site',
      'resume website',
      'resume site',
      'cv website',
      'cv site',
      'personal website',
      'case studies',
      'case study',
      'selected work',
      'selected works',
      'work samples',
      'career timeline',
      'client work',
      'product designer',
      'ux designer',
      'ui/ux designer',
      'creative director',
      'freelance engineer',
      'freelance designer',
      'hire me',
      'about me',
    ],
    keywords: [
      'portfolio',
      'resume',
      'cv',
      'freelancer',
      'freelance',
      'showcase',
      'works',
      'projects',
      'designer',
      'developer',
      'engineer',
      'illustrator',
      'filmmaker',
      'bio',
      'skills',
    ],
    antiPatterns: [/\bonline store\b|\be-?commerce\b|\bshopping cart\b|\badd to cart\b|\badd to bag\b|\bcheckout\b/i],
    priorityBoost: (q) => {
      let boost = 0;
      if (/\b(portfolio|resume website|cv website|hire me|case stud(?:y|ies)|selected works?|work samples)\b/i.test(q)) {
        boost += 6;
      }
      if (/\b(cv|resume|bio|about me|client work)\b/i.test(q) && /\b(showcase|projects|designer|developer|engineer|creative|work)\b/i.test(q)) {
        boost += 5;
      }
      return boost;
    },
  },
  {
    categoryId: 'saas',
    categoryLabel: 'SaaS / Software Product',
    layoutTemplateId: 'saas_product_landing',
    layoutLabel: 'SaaS Conversion & Pricing Layout',
    summary: 'Outcome hero with product/terminal preview, feature bento, interactive pricing tiers, and FAQ.',
    recommendedComponents: [
      'Outcome Hero & Terminal Preview',
      'Capabilities Bento Grid',
      'Interactive Metrics Simulator',
      'Tiered Pricing Matrix',
      'FAQ Accordion & CTA',
    ],
    phrases: [
      'saas landing page',
      'saas landing',
      'saas platform',
      'saas website',
      'startup landing page',
      'product landing page',
      'software landing page',
      'app landing page',
      'developer tool',
      'api platform',
      'cloud platform',
      'b2b saas',
      'b2b software',
      'pricing page',
      'pricing tiers',
      'software product',
      'analytics platform',
      'ai platform',
      'waitlist page',
      'early access',
      'free trial',
      'book a demo',
      'request demo',
      'feature grid',
      'annual billing',
    ],
    keywords: [
      'saas',
      'startup',
      'software',
      'cloud',
      'platform',
      'dashboard',
      'analytics',
      'crm',
      'devtools',
      'api',
      'sdk',
      'subscription',
      'workflow',
      'automation',
      'waitlist',
      'copilot',
      'integrations',
      'enterprise',
      'uptime',
    ],
    antiPatterns: [/\b(blog|newsletter|magazine|publication|journal|essays)\s+(?:about|for|on|covering)\b/i],
    priorityBoost: (q) => {
      let boost = 0;
      if (/\b(saas|b2b\s+(?:saas|software|platform)|startup landing|developer tool|api platform|pricing tiers|waitlist|early access)\b/i.test(q)) {
        boost += 6;
      }
      if (/\b(landing page|free trial|request demo|book a demo)\b/i.test(q) && /\b(saas|software|app|product|startup|api|platform|waitlist|b2b|tool)\b/i.test(q)) {
        boost += 3;
      }
      return boost;
    },
  },
  {
    categoryId: 'blog',
    categoryLabel: 'Blog / Editorial Publication',
    layoutTemplateId: 'blog_publication',
    layoutLabel: 'Editorial Blog & Article Reader',
    summary: 'Featured lead essay, category filter pills, live search, interactive article reader modal, author bio, and newsletter signup.',
    recommendedComponents: [
      'Masthead & Featured Article Hero',
      'Category Filter Pills & Search',
      'Article Feed with Reading Time',
      'Interactive Article Reader Modal',
      'Author Bio & Newsletter Form',
    ],
    phrases: [
      'tech blog',
      'personal blog',
      'travel blog',
      'food blog',
      'engineering blog',
      'company blog',
      'blog website',
      'blog site',
      'news portal',
      'online magazine',
      'digital publication',
      'newsletter site',
      'article platform',
      'writing platform',
      'content hub',
      'substack style',
      'substack-style',
      'digital digest',
      'weekly essays',
      'reading time',
      'article archive',
      'latest posts',
    ],
    keywords: [
      'blog',
      'blogs',
      'blogger',
      'articles',
      'article',
      'essays',
      'essay',
      'magazine',
      'journal',
      'newsletter',
      'publication',
      'editorial',
      'posts',
      'post',
      'stories',
      'author',
      'writers',
      'writing',
      'column',
      'digest',
      'dispatches',
      'changelog',
      'substack',
      'writeups',
      'devlog',
    ],
    priorityBoost: (q) => {
      let boost = 0;
      if (/\b(blog|newsletter|magazine|publication|journal|substack)\b/i.test(q)) {
        boost += 6;
      }
      if (/\b(essays|articles|digest|dispatches|writeups|editorial|reading time|devlog)\b/i.test(q)) {
        boost += 4;
      }
      if (/\b(blog|newsletter|magazine|publication|journal|essays|digest)\s+(?:about|for|on|covering)\b/i.test(q)) {
        boost += 6;
      }
      return boost;
    },
  },
  {
    categoryId: 'coding_education',
    categoryLabel: 'Coding & Programming Academy',
    layoutTemplateId: 'coding_academy',
    layoutLabel: 'Interactive Coding Lab & Curriculum',
    summary: 'Programming tracks, multi-language snippet explorer, live code playground, and technical quiz.',
    recommendedComponents: [
      'Language & Track Selector',
      'Interactive Code Lab',
      'Curriculum Modules',
      'Syntax Reference Cards',
      'Programming Knowledge Quiz',
    ],
    phrases: [
      'learn coding',
      'learn programming',
      'coding education',
      'coding academy',
      'coding bootcamp',
      'learn python',
      'learn javascript',
      'learn typescript',
      'programming basics',
      'coding tutorial',
      'computer science',
      'data structures',
    ],
    keywords: [
      'coding',
      'programming',
      'algorithms',
      'algorithm',
      'python',
      'javascript',
      'typescript',
      'bootcamp',
      'compiler',
      'syntax',
      'tutorial',
      'tutorials',
      'cs50',
      'leetcode',
    ],
    antiPatterns: [/\b(portfolio|resume|cv|case stud(?:y|ies)|hire me|blog|magazine|newsletter|substack)\b/i],
  },
  {
    categoryId: 'culinary',
    categoryLabel: 'Restaurant / Cafe & Culinary',
    layoutTemplateId: 'culinary_hospitality',
    layoutLabel: 'Menu Showcase & Table Reservations',
    summary: 'Sensory hero, dietary-filterable menu grid, chef story, and interactive reservation booking form.',
    recommendedComponents: [
      'Sensory Hero & Hours Strip',
      'Dietary-Filterable Menu Grid',
      'Seasonal Specials Spotlight',
      'Chef & Sourcing Story',
      'Table Reservation Form',
    ],
    phrases: [
      'coffee shop',
      'tea house',
      'pizza shop',
      'fine dining',
      'table reservation',
      'food truck',
      'artisan bakery',
      'sourdough bakery',
      'matcha cafe',
      'restaurant website',
    ],
    keywords: [
      'restaurant',
      'cafe',
      'coffee',
      'bakery',
      'bistro',
      'roastery',
      'pizza',
      'sushi',
      'bar',
      'brunch',
      'dining',
      'menu',
      'chef',
      'catering',
      'culinary',
      'kitchen',
      'pastry',
      'matcha',
      'food',
    ],
    antiPatterns: [
      /\bfood blog\b|\brecipe blog\b|\b(blog|newsletter|magazine)\s+(?:about|for|on|covering)\b/i,
      /\b(add to cart|add to bag|shopping cart|shopping bag|e-?commerce|online store|online shop|storefront|checkout)\b/i,
    ],
    priorityBoost: (q) =>
      /\b(restaurant|cafe|bakery|bistro|roastery|pizza|sushi)\b/i.test(q) &&
      !/\b(blog|newsletter|magazine|add to cart|add to bag|shopping cart|checkout|e-?commerce|online store)\b/i.test(q)
        ? 4
        : 0,
  },
  {
    categoryId: 'healthcare',
    categoryLabel: 'Healthcare / Clinic & Medical',
    layoutTemplateId: 'clinical_portal',
    layoutLabel: 'Accessible Clinical Portal & Booking',
    summary: 'High-contrast patient navigation, specialty directory, doctor credentials, and appointment scheduler.',
    recommendedComponents: [
      'Calm Patient Hero & Hours',
      'Medical Specialties Directory',
      'Care Team Credentials',
      'Appointment Scheduler Form',
      'Patient Prep Checklist & FAQ',
    ],
    phrases: [
      'mental health',
      'patient portal',
      'medical clinic',
      'dental clinic',
      'healthcare website',
      'health care',
      'therapy practice',
      'doctor directory',
      'hospital portal',
    ],
    keywords: [
      'healthcare',
      'medical',
      'clinic',
      'hospital',
      'doctor',
      'patient',
      'patients',
      'dental',
      'dentist',
      'therapy',
      'therapist',
      'cardiology',
      'pediatrics',
      'pharmacy',
      'diagnosis',
      'telehealth',
      'appointment',
    ],
    priorityBoost: (q) => (/\b(healthcare|hospital|medical clinic|dental|cardiology|pediatrics)\b/i.test(q) ? 4 : 0),
  },
  {
    categoryId: 'education',
    categoryLabel: 'Education / Online Learning',
    layoutTemplateId: 'learning_platform',
    layoutLabel: 'Curriculum Tracker & Quiz Platform',
    summary: 'Structured tracks, checkable module progress tracker, interactive syllabus cards, and knowledge quiz.',
    recommendedComponents: [
      'Learning Path Hero',
      'Difficulty Track Selector',
      'Checkable Module Progress Bar',
      'Interactive Syllabus Cards',
      'Instant-Feedback Quiz',
    ],
    phrases: [
      'online learning',
      'learning platform',
      'online course',
      'e-learning',
      'study guide',
      'course platform',
      'education website',
      'university portal',
    ],
    keywords: [
      'education',
      'course',
      'courses',
      'curriculum',
      'syllabus',
      'lesson',
      'lessons',
      'academy',
      'school',
      'university',
      'lms',
      'tutor',
      'student',
      'students',
      'study',
      'learn',
      'quiz',
    ],
  },
  {
    categoryId: 'finance',
    categoryLabel: 'Fintech / Finance & Analytics',
    layoutTemplateId: 'fintech_dashboard',
    layoutLabel: 'Trust-First Fintech & Calculator Layout',
    summary: 'Compliance cues, tabular fee comparisons, interactive compounding/ROI calculator, and account signup.',
    recommendedComponents: [
      'Trust-First Hero & Metrics',
      'Interactive Financial Calculator',
      'Tabular Fee & Plan Breakdown',
      'Security & Compliance Strip',
      'Advisory Inquiry Form',
    ],
    keywords: [
      'finance',
      'fintech',
      'banking',
      'bank',
      'investment',
      'investing',
      'wealth',
      'accounting',
      'tax',
      'budget',
      'mortgage',
      'dividend',
      'crypto',
      'insurance',
      'loan',
      'treasury',
      'payroll',
      'ledger',
    ],
    phrases: [
      'personal finance',
      'wealth management',
      'financial analytics',
      'investment platform',
      'tax advisory',
      'budget tracker',
    ],
  },
  {
    categoryId: 'fitness',
    categoryLabel: 'Fitness / Gym & Wellness',
    layoutTemplateId: 'fitness_athletic',
    layoutLabel: 'Athletic Schedule & Nutrition Calculator',
    summary: 'Bold workout tracks, filterable weekly class timetable, live BMI/calorie estimator, and trial pass booking.',
    recommendedComponents: [
      'Athletic Hero & Trial CTA',
      'Weekly Class Schedule Grid',
      'Live BMI & Calorie Calculator',
      'Coach & Program Cards',
      'Free Pass Sign-Up Form',
    ],
    phrases: [
      'fitness center',
      'personal trainer',
      'yoga studio',
      'pilates studio',
      'workout plan',
      'class schedule',
      'athletic club',
    ],
    keywords: [
      'fitness',
      'gym',
      'workout',
      'workouts',
      'crossfit',
      'yoga',
      'pilates',
      'bodybuilding',
      'athlete',
      'athletic',
      'nutrition',
      'calorie',
      'boxing',
      'marathon',
      'training',
    ],
    priorityBoost: (q) => (/\b(gym|fitness|crossfit|yoga|pilates)\b/i.test(q) ? 4 : 0),
  },
  {
    categoryId: 'astronomy',
    categoryLabel: 'Astronomy / Space Science',
    layoutTemplateId: 'cosmos_explorer',
    layoutLabel: 'Interactive Celestial Atlas & Quiz',
    summary: 'Deep-space palette, filterable celestial body inspector, curriculum modules, and astrophysics quiz.',
    recommendedComponents: [
      'Deep-Space Hero',
      'Interactive Celestial Atlas',
      'Orbital Data Cards',
      'Astrophysics Modules',
      'Observatory Quiz',
    ],
    phrases: ['solar system', 'black hole', 'black holes', 'space exploration', 'deep space'],
    keywords: [
      'astronomy',
      'astrophysics',
      'cosmos',
      'universe',
      'planet',
      'planets',
      'galaxy',
      'galaxies',
      'nebula',
      'exoplanet',
      'telescope',
      'observatory',
      'constellation',
      'supernova',
      'celestial',
    ],
    antiPatterns: [/\btelescope store\b|\btelescope shop\b/i],
  },
  {
    categoryId: 'automotive',
    categoryLabel: 'Automotive & Autonomy Engineering',
    layoutTemplateId: 'automotive_engineering',
    layoutLabel: 'Autonomy Architecture & Specs Matrix',
    summary: 'Interactive autonomy pipeline switcher, sensor/safety specifications table, and fleet demo inquiry.',
    recommendedComponents: [
      'Engineering Telemetry Hero',
      'Autonomy Stack Switcher',
      'Sensor & Safety Specs Matrix',
      'Fleet Performance Metrics',
      'Demo Brief Inquiry Form',
    ],
    phrases: [
      'autonomous vehicle',
      'autonomous driving',
      'self-driving',
      'sensor fusion',
      'electric vehicle',
      'car engineering',
    ],
    keywords: [
      'automotive',
      'vehicle',
      'vehicles',
      'lidar',
      'radar',
      'adas',
      'drivetrain',
      'powertrain',
      'chassis',
      'telemetry',
      'fleet',
      'mobility',
    ],
  },
  {
    categoryId: 'event',
    categoryLabel: 'Event / Conference / Summit',
    layoutTemplateId: 'event_schedule',
    layoutLabel: 'Event Countdown & Multi-Track Agenda',
    summary: 'Live countdown banner, speaker spotlight grid, tabbed multi-track schedule, and RSVP registration form.',
    recommendedComponents: [
      'Event Hero & Live Countdown',
      'Speaker Spotlight Grid',
      'Tabbed Multi-Track Agenda',
      'Ticket / Pass Summary',
      'RSVP Registration Form',
    ],
    phrases: [
      'tech conference',
      'developer conference',
      'music festival',
      'annual summit',
      'event website',
      'virtual webinar',
    ],
    keywords: [
      'conference',
      'summit',
      'festival',
      'hackathon',
      'workshop',
      'webinar',
      'meetup',
      'concert',
      'expo',
      'keynote',
      'symposium',
      'event',
      'events',
      'rsvp',
    ],
    priorityBoost: (q) => (/\b(conference|summit|festival|hackathon|webinar|symposium)\b/i.test(q) ? 4 : 0),
  },
  {
    categoryId: 'real_estate',
    categoryLabel: 'Real Estate / Architecture',
    layoutTemplateId: 'real_estate_listings',
    layoutLabel: 'Property Listings & Mortgage Estimator',
    summary: 'Bedroom/price filter bar, architectural listing cards, live monthly mortgage calculator, and tour form.',
    recommendedComponents: [
      'Property Search Hero',
      'Bedroom & Price Filters',
      'Architectural Listing Grid',
      'Live Mortgage Calculator',
      'Tour Scheduling Form',
    ],
    phrases: [
      'real estate',
      'property listings',
      'luxury villas',
      'interior design',
      'floor plan',
      'housing portal',
    ],
    keywords: [
      'property',
      'properties',
      'apartment',
      'apartments',
      'villa',
      'villas',
      'housing',
      'realtor',
      'broker',
      'homes',
      'condo',
      'rental',
      'rentals',
      'estate',
    ],
    priorityBoost: (q) => (/\b(real estate|realtor|property listings|villas|apartments)\b/i.test(q) ? 4 : 0),
  },
  {
    categoryId: 'editorial_gallery',
    categoryLabel: 'Visual Gallery / Photography & Travel',
    layoutTemplateId: 'editorial_gallery',
    layoutLabel: 'Asymmetric Gallery & Lightbox Showcase',
    summary: 'Visual masthead, asymmetric masonry gallery grid, interactive lightbox preview modal, and narrative story strip.',
    recommendedComponents: [
      'Visual Masthead Hero',
      'Asymmetric Masonry Gallery',
      'Interactive Lightbox Modal',
      'Editorial Story Strip',
      'Booking / Inquiry Form',
    ],
    phrases: [
      'photography gallery',
      'art exhibition',
      'wedding website',
      'travel guide',
      'museum exhibition',
      'lookbook site',
      'photo gallery',
    ],
    keywords: [
      'photography',
      'photographer',
      'photo',
      'gallery',
      'museum',
      'exhibition',
      'art',
      'wedding',
      'travel',
      'tourism',
      'destination',
      'lookbook',
      'fashion',
      'architecture',
      'film',
      'cinema',
    ],
    antiPatterns: [/\b(travel blog|photo blog|fashion blog|blog)\b/i],
  },
  {
    categoryId: 'community',
    categoryLabel: 'Community / Nonprofit & Cause',
    layoutTemplateId: 'community_impact',
    layoutLabel: 'Mission Impact Tracker & Volunteer Hub',
    summary: 'Mission hero, live impact metrics, contribution calculator slider, initiatives timeline, and volunteer sign-up.',
    recommendedComponents: [
      'Mission Hero & Impact Strip',
      'Impact Contribution Calculator',
      'Programs & Drives Timeline',
      'Transparency Metrics Grid',
      'Volunteer / Join Form',
    ],
    phrases: [
      'animal shelter',
      'open source',
      'climate action',
      'nonprofit organization',
      'charity foundation',
    ],
    keywords: [
      'nonprofit',
      'charity',
      'ngo',
      'foundation',
      'community',
      'club',
      'volunteer',
      'climate',
      'sustainability',
      'beekeeping',
      'conservation',
      'civic',
      'cause',
      'fundraiser',
      'donate',
    ],
  },
  {
    categoryId: 'custom_service',
    categoryLabel: 'Bespoke Service / Topic Hub',
    layoutTemplateId: 'bento_service_hub',
    layoutLabel: 'Modular Bento Hub & 3-Step Process',
    summary: 'Split hero with topic-matched SVG artwork, bento overview, searchable highlights, 3-step workflow, and inquiry form.',
    recommendedComponents: [
      'Split Identity Hero',
      'Modular Bento Overview',
      'Searchable Highlights Grid',
      '3-Step Process Timeline',
      'Validated Inquiry Form',
    ],
    phrases: [],
    keywords: [],
  },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildPhraseRegex(phrase: string): RegExp {
  return new RegExp(`\\b${escapeRegex(phrase).replace(/\s+/g, '\\s+')}\\b`, 'i');
}

export function getWebsiteLayoutPreset(
  categoryId: WebsiteIntentCategoryId,
): WebsiteLayoutSpec {
  return (
    WEBSITE_LAYOUT_CATALOG.find((item) => item.categoryId === categoryId) ??
    WEBSITE_LAYOUT_CATALOG[WEBSITE_LAYOUT_CATALOG.length - 1]
  );
}

/**
 * Automated weighted multi-signal intent classifier for website generation prompts.
 */
export function classifyWebsiteRequestIntent(
  prompt: string,
  overrideCategory?: WebsiteIntentCategoryId,
): WebsiteIntentClassification {
  if (overrideCategory) {
    const preset = getWebsiteLayoutPreset(overrideCategory);
    return {
      categoryId: preset.categoryId,
      categoryLabel: preset.categoryLabel,
      layoutTemplateId: preset.layoutTemplateId,
      layoutLabel: preset.layoutLabel,
      coreLayoutTrack: toCoreWebsiteLayoutTrack(preset.categoryId),
      confidence: 1,
      matchedSignals: ['user-selected override'],
      recommendedComponents: [...preset.recommendedComponents],
      secondaryCategories: [],
      reason: `Layout pinned to ${preset.layoutLabel} (${preset.categoryLabel}).`,
      overridden: true,
    };
  }

  const trimmed = prompt.trim();
  const directive = trimmed.match(/\[Preferred layout:\s*([a-z_ -]+)\]/i);
  if (directive?.[1]) {
    const normalized = directive[1].trim().toLowerCase().replace(/[\s-]+/g, '_');
    const matchSpec = WEBSITE_LAYOUT_CATALOG.find(
      (item) => item.categoryId === normalized || item.layoutTemplateId === normalized,
    );
    if (matchSpec) {
      return {
        categoryId: matchSpec.categoryId,
        categoryLabel: matchSpec.categoryLabel,
        layoutTemplateId: matchSpec.layoutTemplateId,
        layoutLabel: matchSpec.layoutLabel,
        coreLayoutTrack: toCoreWebsiteLayoutTrack(matchSpec.categoryId),
        confidence: 1,
        matchedSignals: ['user-selected override'],
        recommendedComponents: [...matchSpec.recommendedComponents],
        secondaryCategories: [],
        reason: `Layout pinned to ${matchSpec.layoutLabel} (${matchSpec.categoryLabel}).`,
        overridden: true,
      };
    }
  }
  const lower = trimmed.toLowerCase();

  if (!trimmed) {
    const fallback = getWebsiteLayoutPreset('custom_service');
    return {
      categoryId: fallback.categoryId,
      categoryLabel: fallback.categoryLabel,
      layoutTemplateId: fallback.layoutTemplateId,
      layoutLabel: fallback.layoutLabel,
      coreLayoutTrack: null,
      confidence: 0.55,
      matchedSignals: [],
      recommendedComponents: [...fallback.recommendedComponents],
      secondaryCategories: [],
      reason: 'Awaiting prompt details — defaults to modular bento service hub.',
    };
  }

  const scored: {
    spec: WebsiteLayoutSpec;
    score: number;
    matchedSignals: string[];
  }[] = [];

  for (const spec of WEBSITE_LAYOUT_CATALOG) {
    if (spec.categoryId === 'custom_service') continue;

    let score = 0;
    const signals: string[] = [];

    for (const phrase of spec.phrases) {
      if (buildPhraseRegex(phrase).test(lower)) {
        score += 4;
        signals.push(phrase);
      }
    }

    for (const keyword of spec.keywords) {
      const rx = new RegExp(`\\b${escapeRegex(keyword)}\\b`, 'i');
      if (rx.test(lower)) {
        score += 2;
        if (!signals.includes(keyword)) signals.push(keyword);
      }
    }

    if (spec.priorityBoost && score > 0) {
      score += spec.priorityBoost(lower);
    }

    if (spec.antiPatterns && score > 0) {
      for (const anti of spec.antiPatterns) {
        if (anti.test(lower)) {
          score -= 5;
        }
      }
    }

    if (score > 0) {
      scored.push({ spec, score, matchedSignals: signals.slice(0, 6) });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    const fallback = getWebsiteLayoutPreset('custom_service');
    return {
      categoryId: fallback.categoryId,
      categoryLabel: fallback.categoryLabel,
      layoutTemplateId: fallback.layoutTemplateId,
      layoutLabel: fallback.layoutLabel,
      coreLayoutTrack: null,
      confidence: 0.62,
      matchedSignals: [],
      recommendedComponents: [...fallback.recommendedComponents],
      secondaryCategories: [],
      reason:
        'No fixed niche keyword dominated — selected the modular bento hub tailored to your topic highlights.',
    };
  }

  const winner = scored[0];
  const runnerUpScore = scored[1]?.score ?? 0;
  const margin = winner.score - runnerUpScore;

  // Calibrated confidence: reflects both signal strength and margin over runner-up
  const rawConfidence = 0.64 + Math.min(winner.score * 0.025, 0.24) + Math.min(margin * 0.02, 0.1);
  const confidence = Math.round(Math.min(0.98, Math.max(0.58, rawConfidence)) * 100) / 100;

  const secondaryCategories = scored
    .slice(1, 3)
    .filter((entry) => entry.score >= 2)
    .map((entry) => ({
      categoryId: entry.spec.categoryId,
      categoryLabel: entry.spec.categoryLabel,
      score: entry.score,
    }));

  const signalSummary =
    winner.matchedSignals.length > 0
      ? `Matched ${winner.matchedSignals.slice(0, 3).map((s) => `"${s}"`).join(', ')}`
      : 'Matched domain intent';

  return {
    categoryId: winner.spec.categoryId,
    categoryLabel: winner.spec.categoryLabel,
    layoutTemplateId: winner.spec.layoutTemplateId,
    layoutLabel: winner.spec.layoutLabel,
    coreLayoutTrack: toCoreWebsiteLayoutTrack(winner.spec.categoryId),
    confidence,
    matchedSignals: winner.matchedSignals,
    recommendedComponents: [...winner.spec.recommendedComponents],
    secondaryCategories,
    reason: `${signalSummary} → selected ${winner.spec.layoutLabel}.`,
  };
}
