import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyWebsiteRequestIntent,
  CORE_WEBSITE_LAYOUT_TRACKS,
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
      expectedTrack: string | null;
    }> = [
      {
        prompt: 'Build a personal portfolio website for a product designer with case studies',
        expectedCategory: 'portfolio',
        expectedLayout: 'portfolio_showcase',
        expectedTrack: 'portfolio',
      },
      {
        prompt: 'Create a SaaS landing page for a cloud observability API platform with pricing tiers',
        expectedCategory: 'saas',
        expectedLayout: 'saas_product_landing',
        expectedTrack: 'saas',
      },
      {
        prompt: 'Make an e-commerce online store selling handmade ceramics with shopping cart and checkout',
        expectedCategory: 'ecommerce',
        expectedLayout: 'ecommerce_storefront',
        expectedTrack: 'ecommerce',
      },
      {
        prompt: 'Build a tech blog and newsletter publication about distributed systems',
        expectedCategory: 'blog',
        expectedLayout: 'blog_publication',
        expectedTrack: 'blog',
      },
      {
        prompt: 'Create a restaurant website for an artisan sourdough bakery with table reservations',
        expectedCategory: 'culinary',
        expectedLayout: 'culinary_hospitality',
        expectedTrack: null,
      },
      {
        prompt: 'Design a healthcare clinic portal with cardiology doctors and appointment booking',
        expectedCategory: 'healthcare',
        expectedLayout: 'clinical_portal',
        expectedTrack: null,
      },
      {
        prompt: 'Build an online learning platform with courses, syllabus, and quiz',
        expectedCategory: 'education',
        expectedLayout: 'learning_platform',
        expectedTrack: null,
      },
      {
        prompt: 'Create a gym and fitness studio website with class schedule and calorie calculator',
        expectedCategory: 'fitness',
        expectedLayout: 'fitness_athletic',
        expectedTrack: null,
      },
      {
        prompt: 'Build an annual climate tech conference and summit with speakers and schedule',
        expectedCategory: 'event',
        expectedLayout: 'event_schedule',
        expectedTrack: null,
      },
      {
        prompt: 'Create a real estate property listings website for coastal villas',
        expectedCategory: 'real_estate',
        expectedLayout: 'real_estate_listings',
        expectedTrack: null,
      },
      {
        prompt: 'Build a nonprofit community beekeeping and volunteer conservation website',
        expectedCategory: 'community',
        expectedLayout: 'community_impact',
        expectedTrack: null,
      },
      {
        prompt: 'Build a bespoke watch repair and restoration studio website',
        expectedCategory: 'custom_service',
        expectedLayout: 'bento_service_hub',
        expectedTrack: null,
      },
    ];

    for (const tc of cases) {
      const result = classifyWebsiteRequestIntent(tc.prompt);
      assert.equal(result.categoryId, tc.expectedCategory, `Prompt: "${tc.prompt}"`);
      assert.equal(result.layoutTemplateId, tc.expectedLayout, `Prompt: "${tc.prompt}"`);
      assert.equal(result.coreLayoutTrack, tc.expectedTrack, `Prompt: "${tc.prompt}"`);
      assert.ok(result.confidence >= 0.55 && result.confidence <= 0.98);
      assert.ok(result.recommendedComponents.length >= 4);
    }
  });

  it('automatically classifies implicit phrasing into Portfolio, SaaS Landing, E-Commerce, and Blog', () => {
    const implicitPortfolio = classifyWebsiteRequestIntent(
      'Build a CV and case-study showcase for a UX designer with a hire me form',
    );
    assert.equal(implicitPortfolio.categoryId, 'portfolio');
    assert.equal(implicitPortfolio.layoutTemplateId, 'portfolio_showcase');
    assert.equal(implicitPortfolio.coreLayoutTrack, 'portfolio');

    const implicitSaas = classifyWebsiteRequestIntent(
      'Launch a B2B software waitlist landing page with early access, annual billing, and FAQ',
    );
    assert.equal(implicitSaas.categoryId, 'saas');
    assert.equal(implicitSaas.layoutTemplateId, 'saas_product_landing');
    assert.equal(implicitSaas.coreLayoutTrack, 'saas');

    const implicitEcommerce = classifyWebsiteRequestIntent(
      'Create a D2C boutique selling roasted coffee beans with price filters and add to bag',
    );
    assert.equal(implicitEcommerce.categoryId, 'ecommerce');
    assert.equal(implicitEcommerce.layoutTemplateId, 'ecommerce_storefront');
    assert.equal(implicitEcommerce.coreLayoutTrack, 'ecommerce');

    const implicitBlog = classifyWebsiteRequestIntent(
      'Design a Substack-style digital digest with weekly essays, reading time, and author bio',
    );
    assert.equal(implicitBlog.categoryId, 'blog');
    assert.equal(implicitBlog.layoutTemplateId, 'blog_publication');
    assert.equal(implicitBlog.coreLayoutTrack, 'blog');
  });

  it('disambiguates multi-intent prompts accurately and keeps blog form above topic keywords', () => {
    const foodBlog = classifyWebsiteRequestIntent(
      'Create a food blog with weekly recipes and newsletter signup',
    );
    assert.equal(foodBlog.categoryId, 'blog');
    assert.equal(foodBlog.layoutTemplateId, 'blog_publication');

    const saasTopicBlog = classifyWebsiteRequestIntent(
      'Build a blog about cloud APIs, SaaS metrics, and startup architecture',
    );
    assert.equal(saasTopicBlog.categoryId, 'blog');
    assert.equal(saasTopicBlog.layoutTemplateId, 'blog_publication');

    const telescopeStore = classifyWebsiteRequestIntent(
      'Build an astronomy telescope online store with shopping cart and checkout',
    );
    assert.equal(telescopeStore.categoryId, 'ecommerce');

    const devShowcase = classifyWebsiteRequestIntent(
      'Build a developer website showcasing Python and TypeScript projects with a resume and hire me form',
    );
    assert.equal(devShowcase.categoryId, 'portfolio');
    assert.equal(devShowcase.layoutTemplateId, 'portfolio_showcase');
  });

  it('honors explicit layout overrides end-to-end without polluting site titles', () => {
    const overridden = classifyWebsiteRequestIntent(
      'Build a website about coffee roasting',
      'blog',
    );
    assert.equal(overridden.categoryId, 'blog');
    assert.equal(overridden.layoutTemplateId, 'blog_publication');
    assert.equal(overridden.overridden, true);
    assert.equal(overridden.confidence, 1);

    const pipelineBlog = runUniversalWebsitePipeline({
      prompt: 'Build a website about coffee roasting',
      preferredLayoutCategory: 'blog',
    });
    assert.equal(pipelineBlog.intentClassification.categoryId, 'blog');
    assert.equal(pipelineBlog.consistencyReport.passed, true);
    assert.match(pipelineBlog.html, /data-vesper-layout="blog_publication"/);

    const pipelineDirective = runUniversalWebsitePipeline({
      prompt: 'Build a website about coffee roasting\n\n[Preferred layout: ecommerce]',
    });
    assert.equal(pipelineDirective.intentClassification.categoryId, 'ecommerce');
    assert.equal(pipelineDirective.intentClassification.overridden, true);
    assert.match(pipelineDirective.html, /data-vesper-layout="ecommerce_storefront"/);
    assert.doesNotMatch(pipelineDirective.intent.siteTitle, /Preferred Layout/i);
  });

  it('routes unified core layouts end-to-end in runUniversalWebsitePipeline', () => {
    const techBlog = runUniversalWebsitePipeline({
      prompt: 'Build a blog about cloud APIs, SaaS metrics, and startup architecture',
    });
    assert.equal(techBlog.intentClassification.categoryId, 'blog');
    assert.equal(techBlog.consistencyReport.passed, true);
    assert.match(techBlog.html, /data-vesper-layout="blog_publication"/);
    assert.ok(techBlog.html.includes('article-reader'), 'Expected interactive article reader modal');
    assert.ok(techBlog.html.includes('blog-cats'), 'Expected category filter pills');
    assert.ok(techBlog.html.includes('newsletter-form'), 'Expected newsletter signup form');
    assert.doesNotMatch(
      techBlog.html,
      /https?:\/\/(cdn\.|unpkg\.com|cdnjs\.cloudflare\.com|fonts\.googleapis\.com)/i,
    );

    const devPortfolio = runUniversalWebsitePipeline({
      prompt: 'Build a developer website showcasing Python and TypeScript projects with a resume and hire me form',
    });
    assert.equal(devPortfolio.intentClassification.categoryId, 'portfolio');
    assert.equal(devPortfolio.intent.domainId, 'portfolio');
    assert.equal(devPortfolio.consistencyReport.passed, true);
    assert.match(devPortfolio.html, /data-vesper-layout="portfolio_showcase"/);

    const b2bSaas = runUniversalWebsitePipeline({
      prompt: 'Launch a B2B waitlist landing page with early access and pricing tiers',
    });
    assert.equal(b2bSaas.intentClassification.categoryId, 'saas');
    assert.equal(b2bSaas.intent.domainId, 'saas');
    assert.equal(b2bSaas.consistencyReport.passed, true);
    assert.match(b2bSaas.html, /data-vesper-layout="saas_product_landing"/);

    const coffeeShop = runUniversalWebsitePipeline({
      prompt: 'Create a D2C boutique selling roasted coffee beans with price filters and add to bag',
    });
    assert.equal(coffeeShop.intentClassification.categoryId, 'ecommerce');
    assert.equal(coffeeShop.intent.domainId, 'ecommerce');
    assert.equal(coffeeShop.consistencyReport.passed, true);
    assert.match(coffeeShop.html, /data-vesper-layout="ecommerce_storefront"/);
  });

  it('defines unique layout metadata and the 4 core layout tracks', () => {
    const ids = new Set(WEBSITE_LAYOUT_CATALOG.map((item) => item.categoryId));
    assert.equal(ids.size, WEBSITE_LAYOUT_CATALOG.length);
    assert.ok(WEBSITE_LAYOUT_CATALOG.length >= 16);
    assert.deepEqual(
      CORE_WEBSITE_LAYOUT_TRACKS.map((t) => t.categoryId),
      ['portfolio', 'saas', 'ecommerce', 'blog'],
    );
  });

  it('detects implicit & explicit site requests without hijacking "write a blog post"', () => {
    assert.equal(
      detectWebsiteIntent('Build a tech blog and newsletter publication about distributed systems'),
      true,
    );
    assert.equal(detectWebsiteIntent('Create a SaaS landing page for analytics'), true);
    assert.equal(
      detectWebsiteIntent('Build a case-study showcase for a UX designer with hire me form'),
      true,
    );
    assert.equal(
      detectWebsiteIntent('Create a D2C boutique selling ceramics with add to bag'),
      true,
    );
    assert.equal(
      detectWebsiteIntent('Design a Substack-style digital digest with weekly essays'),
      true,
    );
    assert.equal(detectWebsiteIntent('Write a blog post about distributed systems'), false);
    assert.equal(detectWebsiteIntent('Audit my website https://example.com'), false);
  });
});
