export interface WebsiteTemplatePreset {
  id: string;
  name: string;
  category: string;
  description: string;
  prompt: string;
}

export const WEBSITE_TEMPLATES: WebsiteTemplatePreset[] = [
  {
    id: 'landing-page',
    name: 'Landing Page & Startup',
    category: 'Startup',
    description: 'Hero section, value props, feature grid, testimonials, and CTA.',
    prompt: 'Create a stunning modern startup landing page with a bold hero headline, animated gradient glow, feature grid, customer testimonials, pricing breakdown, and interactive contact form.',
  },
  {
    id: 'portfolio',
    name: 'Professional Portfolio',
    category: 'Personal',
    description: 'Projects showcase, skills matrix, career timeline, and contact form.',
    prompt: 'Create a clean personal portfolio website for an independent software engineer with a project showcase filter, skills progress bars, career timeline, and direct project inquiry form.',
  },
  {
    id: 'saas-pricing',
    name: 'SaaS Pricing & Cloud API',
    category: 'B2B SaaS',
    description: 'Tiered pricing cards, usage calculator, interactive terminal snippet, and FAQ.',
    prompt: 'Create a high-end SaaS cloud platform website with a developer terminal code preview, interactive pricing tier cards, capacity calculator slider, and FAQ accordions.',
  },
  {
    id: 'fitness-gym',
    name: 'Fitness & Athletic Center',
    category: 'Wellness',
    description: 'Workout schedules, BMI & calorie nutrition calculator, and trainer roster.',
    prompt: 'Create a high-energy athletic fitness center website featuring a class schedule grid, live BMI and daily calorie target calculator, and free trial pass request form.',
  },
  {
    id: 'blog-publication',
    name: 'Blog & Publication',
    category: 'Editorial',
    description: 'Featured lead essay, category filter pills, article reader modal, and newsletter signup.',
    prompt: 'Create a modern tech blog and editorial publication website with a featured lead article, category filters, searchable archive, article reader modal, author bio, and newsletter signup.',
  },
  {
    id: 'ecommerce-store',
    name: 'E-Commerce Store',
    category: 'Retail',
    description: 'Category chips, filterable product catalog, slide-over shopping cart, and checkout.',
    prompt: 'Create a clean e-commerce online store for artisan ceramics with category filters, product catalog cards, working shopping cart drawer, and checkout form.',
  },
  {
    id: 'arcade-game',
    name: '2D Arcade Canvas Game',
    category: 'Gaming',
    description: 'Playable 2D HTML5 canvas game with score counter, start/pause, and high scores.',
    prompt: 'Create a fully playable 2D HTML5 canvas arcade game with smooth keyboard controls, score tracking, obstacles, sound effects (Web Audio API), and restart button.',
  },
];
