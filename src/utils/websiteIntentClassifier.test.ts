import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyWebsiteRequestIntent,
  WEBSITE_LAYOUT_CATALOG,
} from './websiteIntentClassifier.ts';
import { runUniversalWebsitePipeline } from './websiteEngine.ts';
import { detectWebsiteIntent } from './knowledgeEngine.ts';

describe('Automated Website Intent Classifier', () => {
  it('categorizes core website types with calibrated confidence and tailored components', () => {
    const cases: Array<{
      prompt: string;
      expectedCategory: string;
      expectedLayout: string;
    }> = [
      {
        prompt: 'Build a personal portfolio website for a product designer with case studies',
        expectedCategory: 'portfolio',
        expectedLayout: 'portfolio_showcase',
      },
      {
        prompt: 'Create a SaaS landing page for a cloud observability API platform with pricing tiers',
        expectedCategory: 'saas',
        expectedLayout: 'saas_product_landing',
      },
      {
        prompt: 'Make an e-commerce online store selling handmade ceramics with shopping cart and checkout',
        expectedCategory: 'ecommerce',
        expectedLayout: 'ecommerce_storefront',
      },
      {
        prompt: 'Build a tech blog and newsletter publication about distributed systems',
        expectedCategory: 'blog',
        expectedLayout: 'blog_publication',
      },
      {
        prompt: 'Create a restaurant website for an artisan sourdough bakery with table reservations',
        expectedCategory: 'culinary',
        expectedLayout: 'culinary_hospitality',
      },
      {
        prompt: 'Design a healthcare clinic portal with cardiology doctors and appointment booking',
        expectedCategory: 'healthcare',
        expectedLayout: 'clinical_portal',
      },
      {
        prompt: 'Build an online learning platform with courses, syllabus, and quiz',
        expectedCategory: 'education',
        expectedLayout: 'learning_platform',
      },
      {
        prompt: 'Create a gym and fitness studio website with class schedule and calorie calculator',
        expectedCategory: 'fitness',
        expectedLayout: 'fitness_athletic',
      },
      {
        prompt: 'Build an annual climate tech conference and summit with speakers and schedule',
        expectedCategory: 'event',
        expectedLayout: 'event_schedule',
      },
      {
        prompt: 'Create a real estate property listings website for coastal villas',
        expectedCategory: 'real_estate',
        expectedLayout: 'real_estate_listings',
      },
      {
        prompt: 'Build a nonprofit community beekeeping and volunteer conservation website',
        expectedCategory: 'community',
        expectedLayout: 'community_impact',
      },
      {
        prompt: 'Build a bespoke watch repair and restoration studio website',
        expectedCategory: 'custom_service',
        expectedLayout: 'bento_service_hub',
      },
    ];

    for (const tc of cases) {
      const result = classifyWebsiteRequestIntent(tc.prompt);
      assert.equal(result.categoryId, tc.expectedCategory, `Prompt: "${tc.prompt}"`);
      assert.equal(result.layoutTemplateId, tc.expectedLayout, `Prompt: "${tc.prompt}"`);
      assert.ok(result.confidence >= 0.55 && result.confidence <= 0.98);
      assert.ok(result.recommendedComponents.length >= 4);
    }
  });

  it('disambiguates multi-intent prompts accurately', () => {
    const foodBlog = classifyWebsiteRequestIntent(
      'Create a food blog with weekly recipes and newsletter signup',
    );
    assert.equal(foodBlog.categoryId, 'blog');
    assert.equal(foodBlog.layoutTemplateId, 'blog_publication');

    const telescopeStore = classifyWebsiteRequestIntent(
      'Build an astronomy telescope online store with shopping cart and checkout',
    );
    assert.equal(telescopeStore.categoryId, 'ecommerce');

    const devPortfolio = classifyWebsiteRequestIntent(
      'Create a developer portfolio website showcasing Python and TypeScript projects',
    );
    assert.equal(devPortfolio.categoryId, 'portfolio');
    assert.ok(devPortfolio.secondaryCategories.length >= 0);
  });

  it('honors explicit layout overrides cleanly', () => {
    const overridden = classifyWebsiteRequestIntent(
      'Build a website about coffee roasting',
      'blog',
    );
    assert.equal(overridden.categoryId, 'blog');
    assert.equal(overridden.layoutTemplateId, 'blog_publication');
    assert.equal(overridden.overridden, true);
    assert.equal(overridden.confidence, 1);
  });

  it('renders a dedicated blog_publication HTML layout for blog prompts even on technical topics', () => {
    const res = runUniversalWebsitePipeline({
      prompt: 'Build a tech blog and editorial publication about Python distributed systems',
    });
    assert.equal(res.intentClassification.categoryId, 'blog');
    assert.match(res.html, /data-vesper-layout="blog_publication"/);
    assert.ok(res.html.includes('article-reader'), 'Expected interactive article reader modal');
    assert.ok(res.html.includes('blog-cats'), 'Expected category filter pills');
    assert.ok(res.html.includes('newsletter-form'), 'Expected newsletter signup form');
    assert.doesNotMatch(
      res.html,
      /https?:\/\/(cdn\.|unpkg\.com|cdnjs\.cloudflare\.com|fonts\.googleapis\.com)/i,
    );
  });

  it('defines unique layout metadata across the entire layout catalog', () => {
    const ids = new Set(WEBSITE_LAYOUT_CATALOG.map((item) => item.categoryId));
    assert.equal(ids.size, WEBSITE_LAYOUT_CATALOG.length);
    assert.ok(WEBSITE_LAYOUT_CATALOG.length >= 16);
  });

  it('detects blog/newsletter/gallery site requests without hijacking "write a blog post"', () => {
    assert.equal(
      detectWebsiteIntent('Build a tech blog and newsletter publication about distributed systems'),
      true,
    );
    assert.equal(detectWebsiteIntent('Create a SaaS landing page for analytics'), true);
    assert.equal(detectWebsiteIntent('Write a blog post about distributed systems'), false);
  });
});
