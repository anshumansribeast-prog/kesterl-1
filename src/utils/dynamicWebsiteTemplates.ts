/**
 * Dynamic Layout & Component Template Selector for Vesper Website Builder
 *
 * Classifies custom website prompts that do not hit one of the 12 core builders
 * and dynamically chooses among 5 genuinely distinct structural layouts and
 * interactive component sets instead of falling back to one fixed template.
 */

import type {
  DomainVisualIdentity,
  WebsiteArchitecturePlan,
  WebsiteIntentAnalysis,
} from './websiteEngine.ts';
import { classifyWebsiteRequestIntent } from './websiteIntentClassifier.ts';
import { generateDefaultSitemapPages, renderSitemapHtmlSection, generateXmlSitemap } from './sitemapGenerator.ts';

export type DynamicLayoutTemplateId =
  | 'blog_publication'
  | 'editorial_gallery'
  | 'event_schedule'
  | 'real_estate_listings'
  | 'community_impact'
  | 'bento_service_hub';

export interface DynamicLayoutSelection {
  id: DynamicLayoutTemplateId;
  label: string;
  reason: string;
}

function esc(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

export function classifyDynamicLayoutTemplate(prompt: string): DynamicLayoutSelection {
  const result = classifyWebsiteRequestIntent(prompt);
  if (result.layoutTemplateId === 'blog_publication') {
    return {
      id: 'blog_publication',
      label: result.layoutLabel,
      reason: result.reason,
    };
  }
  if (result.layoutTemplateId === 'event_schedule') {
    return {
      id: 'event_schedule',
      label: result.layoutLabel,
      reason: result.reason,
    };
  }
  if (result.layoutTemplateId === 'real_estate_listings') {
    return {
      id: 'real_estate_listings',
      label: result.layoutLabel,
      reason: result.reason,
    };
  }
  if (result.layoutTemplateId === 'editorial_gallery') {
    return {
      id: 'editorial_gallery',
      label: result.layoutLabel,
      reason: result.reason,
    };
  }
  if (result.layoutTemplateId === 'community_impact') {
    return {
      id: 'community_impact',
      label: result.layoutLabel,
      reason: result.reason,
    };
  }
  return {
    id: 'bento_service_hub',
    label: 'Bento Service Hub & Interactive Process Layout',
    reason: result.reason,
  };
}

function buildOptionalSections(
  title: string,
  domainLabel: string,
  v: DomainVisualIdentity,
  prompt: string,
): { pricing: string; faq: string; reviews: string; navExtras: string[]; wantsBooking: boolean } {
  const wantsPricing = /\b(pricing|prices?|plans?|packages?|tiers?|rates?|subscription|membership)\b/i.test(prompt);
  const wantsFaq = /\b(faq|questions?|q&a|answers?)\b/i.test(prompt);
  const wantsTestimonials = /\b(testimonial|testimonials|reviews?|stories|clients?|ratings?)\b/i.test(prompt);
  const wantsBooking = /\b(book|booking|reserve|reservation|schedule|appointment|consult|consultation|rsvp)\b/i.test(prompt);

  const navExtras: string[] = [];
  if (wantsPricing) navExtras.push('<a href="#pricing">Pricing</a>');
  if (wantsFaq) navExtras.push('<a href="#faq">FAQ</a>');

  const pricing = wantsPricing
    ? `<section id="pricing">
      <div class="section-head">
        <h2>Plans &amp; Packages</h2>
        <p>Transparent options structured for ${esc(domainLabel)}.</p>
      </div>
      <div class="card-grid">
        <article class="panel"><h3>Starter</h3><div class="mono price-tag">$49</div><p class="muted-sm">Essential package covering core consultation, planning brief, and digital delivery.</p></article>
        <article class="panel featured-border"><h3>Signature</h3><div class="mono price-tag">$129</div><p class="muted-sm">Full-service experience with dedicated scheduling, revisions, and priority support.</p></article>
        <article class="panel"><h3>Bespoke</h3><div class="mono price-tag">$299</div><p class="muted-sm">End-to-end tailored engagement built around your exact goals and timeline.</p></article>
      </div>
    </section>`
    : '';

  const faq = wantsFaq
    ? `<section id="faq" class="panel">
      <div class="section-head">
        <h2>Frequently Asked Questions</h2>
        <p>Quick answers about getting started with ${title}.</p>
      </div>
      <div class="stack-sm">
        <details class="faq-item"><summary>How do I get started with ${title}?</summary><p class="muted-sm">Share your timeline and goals using the form below and we will follow up with tailored next steps.</p></details>
        <details class="faq-item"><summary>Can everything be tailored to my specific topic?</summary><p class="muted-sm">Yes. Every section, schedule, and deliverable adapts directly to your ${esc(domainLabel)} scope.</p></details>
      </div>
    </section>`
    : '';

  const reviews = wantsTestimonials
    ? `<section id="reviews">
      <div class="section-head">
        <h2>Featured Voices</h2>
        <p>Feedback from people who worked with ${title}.</p>
      </div>
      <div class="card-grid">
        <article class="panel"><p class="quote">&ldquo;Thoughtful execution from first brief to final delivery—clear communication and genuine attention to detail.&rdquo;</p><div class="accent-label">— Verified Guest</div></article>
        <article class="panel"><p class="quote">&ldquo;Clean layout, fast answers, and everything we needed for ${esc(domainLabel)} in one focused space.&rdquo;</p><div class="accent-label">— Returning Client</div></article>
      </div>
    </section>`
    : '';

  return { pricing, faq, reviews, navExtras, wantsBooking };
}

function dynamicExtraStyles(v: DomainVisualIdentity): string {
  return `
    .muted-sm { color: ${v.textMuted}; font-size: 0.9rem; line-height: 1.55; margin-top: 0.35rem; }
    .price-tag { font-size: 1.85rem; font-weight: 800; color: ${v.accent}; margin: 0.5rem 0; }
    .featured-border { border-color: ${v.accent}; }
    .stack-sm { display: grid; gap: 0.75rem; }
    .faq-item { padding: 0.9rem 1rem; border: 1px solid ${v.border}; border-radius: 0.65rem; background: ${v.surfaceAlt}; }
    .faq-item summary { cursor: pointer; font-weight: 600; }
    .quote { font-size: 0.95rem; line-height: 1.6; }
    .accent-label { margin-top: 0.75rem; font-size: 0.82rem; color: ${v.accent}; font-weight: 600; }
    .tab-row { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1.25rem; }
    .tab-btn { padding: 0.45rem 0.9rem; border-radius: 0.5rem; border: 1px solid ${v.border}; background: ${v.surfaceAlt}; color: ${v.textMain}; font-weight: 600; font-size: 0.82rem; cursor: pointer; }
    .tab-btn.active { background: ${v.accent}; border-color: ${v.accent}; color: ${v.accentContrast}; }
    .countdown-strip { display: grid; grid-template-columns: repeat(4, minmax(60px, 1fr)); gap: 0.75rem; margin-top: 1.25rem; }
    .count-box { padding: 0.85rem; border-radius: 0.65rem; border: 1px solid ${v.border}; background: ${v.surfaceAlt}; text-align: center; }
    .count-num { font-size: 1.5rem; font-weight: 800; color: ${v.accent}; }
    .count-lbl { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: ${v.textMuted}; }
    .agenda-row { display: grid; grid-template-columns: 110px 1fr auto; gap: 1rem; align-items: center; padding: 0.95rem 1rem; border: 1px solid ${v.border}; border-radius: 0.65rem; background: ${v.surfaceAlt}; }
    .gallery-masonry { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; }
    .gallery-tile { padding: 0; overflow: hidden; text-align: left; border: 1px solid ${v.border}; border-radius: 0.75rem; background: ${v.surfaceAlt}; cursor: pointer; color: inherit; transition: transform 0.16s ease, border-color 0.16s ease; }
    .gallery-tile:hover { transform: translateY(-2px); border-color: ${v.accent}; }
    .gallery-tile.tall { grid-row: span 2; }
    .gallery-meta { padding: 0.85rem 1rem; }
    .bento-grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 1rem; }
    .bento-wide { grid-column: span 8; }
    .bento-narrow { grid-column: span 4; }
    .bento-half { grid-column: span 6; }
    .impact-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; margin-top: 1.25rem; }
    .impact-stat { padding: 1.15rem; border: 1px solid ${v.border}; border-radius: 0.75rem; background: ${v.surfaceAlt}; }
    .impact-val { font-size: 2rem; font-weight: 800; color: ${v.accent}; line-height: 1.1; }
    .process-steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; }
    .step-badge { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 999px; background: ${v.accentSoft}; color: ${v.accent}; font-weight: 800; font-size: 0.82rem; margin-bottom: 0.65rem; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.68); display: none; align-items: center; justify-content: center; padding: 1rem; z-index: 60; }
    .modal-backdrop.open { display: flex; }
    .modal-card { max-width: 580px; width: 100%; max-height: 88vh; overflow-y: auto; background: ${v.surface}; border: 1px solid ${v.border}; border-radius: 0.9rem; padding: 1.5rem; }
    .blog-lead-grid { display: grid; grid-template-columns: 1.45fr 1fr; gap: 1.25rem; align-items: stretch; }
    .blog-card { display: flex; flex-direction: column; gap: 0.55rem; text-align: left; padding: 1.1rem; border-radius: 0.85rem; border: 1px solid ${v.border}; background: ${v.surfaceAlt}; color: inherit; cursor: pointer; transition: border-color 0.16s ease, transform 0.16s ease; }
    .blog-card:hover { border-color: ${v.accent}; transform: translateY(-2px); }
    .blog-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; font-size: 0.76rem; color: ${v.textMuted}; }
    .blog-cat { color: ${v.accent}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; }
    .blog-rail-item { padding: 0.9rem 0; border-bottom: 1px solid ${v.border}; cursor: pointer; text-align: left; background: none; border-left: none; border-right: none; border-top: none; color: inherit; width: 100%; }
    .blog-rail-item:last-child { border-bottom: none; }
    .blog-rail-item:hover h4 { color: ${v.accent}; }
    .author-bar { display: flex; flex-wrap: wrap; gap: 1.25rem; align-items: center; }
    .author-avatar { width: 56px; height: 56px; border-radius: 999px; background: ${v.accentSoft}; color: ${v.accent}; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 1.15rem; border: 1px solid ${v.border}; flex-shrink: 0; }
    @media (max-width: 900px) {
      .blog-lead-grid { grid-template-columns: 1fr; }
      .gallery-masonry, .impact-row, .process-steps { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .bento-wide, .bento-narrow, .bento-half { grid-column: span 12; }
      .agenda-row { grid-template-columns: 1fr; gap: 0.35rem; }
    }
    @media (max-width: 600px) {
      .gallery-masonry, .impact-row, .process-steps { grid-template-columns: 1fr; }
      .gallery-tile.tall { grid-row: span 1; }
      .countdown-strip { grid-template-columns: repeat(2, 1fr); }
    }
  `;
}

export function buildDynamicCustomWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  plan: WebsiteArchitecturePlan,
  intent: WebsiteIntentAnalysis,
  baseStyles: string,
  forcedLayoutId?: DynamicLayoutTemplateId,
): string {
  const detected = classifyDynamicLayoutTemplate(intent.rawPrompt);
  const layout: DynamicLayoutSelection = forcedLayoutId
    ? { id: forcedLayoutId, label: forcedLayoutId.replace(/_/g, ' '), reason: 'Selected layout override.' }
    : detected;
  const concepts =
    intent.expectedDomainConcepts.length > 0
      ? intent.expectedDomainConcepts
      : ['Overview', 'Highlights', 'Specifications', 'Community', 'Resources', 'Next Steps'];
  const opt = buildOptionalSections(title, intent.domainLabel, v, intent.rawPrompt);
  const domainEsc = esc(intent.domainLabel);
  const styleBlock = `${baseStyles}\n${dynamicExtraStyles(v)}`;

  const renderShell = (opts: {
    customNav: string;
    ctaLabel: string;
    ctaHref: string;
    bodyHtml: string;
    scriptJs: string;
  }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — ${domainEsc}</title>
  <style>${styleBlock}</style>
</head>
<body data-vesper-layout="${layout.id}">
  <header>
    <a href="#hero" class="brand">${title}</a>
    <nav>${opts.customNav || navHtml}</nav>
    <a href="${opts.ctaHref}" class="btn-primary">${opts.ctaLabel}</a>
  </header>
  <main>
    ${opts.bodyHtml}
    ${opt.pricing}
    ${opt.reviews}
    ${opt.faq}
  </main>
  <footer>${title} · ${domainEsc} · ${esc(layout.label)}</footer>
  <script>${opts.scriptJs}</script>
</body>
</html>`;

  // 0. Editorial Blog & Article Reader Layout
  if (layout.id === 'blog_publication') {
    const categories = ['Guides', 'Deep Dives', 'Essays', 'Notes'];
    const readTimes = ['6 min read', '9 min read', '5 min read', '7 min read', '11 min read', '4 min read'];
    const dates = ['Dec 18, 2026', 'Dec 11, 2026', 'Dec 03, 2026', 'Nov 24, 2026', 'Nov 15, 2026', 'Nov 02, 2026'];
    const articles = concepts.slice(0, 6).map((term, i) => {
      const cap = term.replace(/\b\w/g, (c) => c.toUpperCase());
      return {
        id: `art-${i + 1}`,
        category: categories[i % categories.length],
        title: `${cap}: Field Notes & Practical Perspectives`,
        excerpt: `A concise breakdown exploring how ${term} shapes modern thinking and real-world workflows in ${intent.domainLabel}.`,
        body: `In this edition of ${intent.siteTitle}, we examine ${term} from first principles. Start by mapping core trade-offs, documenting recurring constraints, and reviewing measurable outcomes before scaling changes. Readers across ${intent.domainLabel} can apply these patterns directly in their next review cycle and share observations in the next dispatch.`,
        date: dates[i % dates.length],
        readTime: readTimes[i % readTimes.length],
        author: 'Editorial Desk',
      };
    });
    const lead = articles[0];
    const rail = articles.slice(1, 4);
    const nav = [`<a href="#featured">Featured</a>`, `<a href="#articles">Articles</a>`, `<a href="#author">Author</a>`, ...opt.navExtras, `<a href="#newsletter">Subscribe</a>`].join('\n');
    const authorInitials = (intent.siteTitle.split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('') || 'ED').toUpperCase();

    return renderShell({
      customNav: nav,
      ctaLabel: 'Subscribe',
      ctaHref: '#newsletter',
      bodyHtml: `
        <section id="featured" class="blog-lead-grid">
          <article class="panel" style="display:flex;flex-direction:column;justify-content:space-between;gap:1rem;">
            <div>
              <div class="blog-meta" style="margin-bottom:0.75rem;">
                <span class="blog-cat">Featured · ${esc(lead.category)}</span>
                <span>·</span>
                <span>${esc(lead.date)}</span>
                <span>·</span>
                <span>${esc(lead.readTime)}</span>
              </div>
              <h1 style="font-size:clamp(1.75rem,3vw,2.6rem);line-height:1.12;margin-bottom:0.75rem;">${title}</h1>
              <p class="muted-sm" style="font-size:1rem;">${esc(lead.excerpt)}</p>
            </div>
            <svg viewBox="0 0 640 200" style="width:100%;height:auto;border-radius:0.75rem;border:1px solid ${v.border};display:block;" role="img" aria-label="${title} editorial cover">
              <rect width="640" height="200" fill="${v.surfaceAlt}" />
              <circle cx="520" cy="70" r="95" fill="${v.accent}" opacity="0.18" />
              <rect x="34" y="38" width="140" height="10" rx="5" fill="${v.accent}" />
              <rect x="34" y="64" width="320" height="16" rx="6" fill="${v.textMain}" opacity="0.72" />
              <rect x="34" y="92" width="260" height="10" rx="5" fill="${v.textMuted}" opacity="0.45" />
              <rect x="34" y="132" width="120" height="32" rx="8" fill="${v.accent}" opacity="0.9" />
            </svg>
            <div class="hero-actions" style="margin-top:0.25rem;">
              <button type="button" class="btn-primary" data-open-article="0">Read Lead Essay</button>
              <a href="#articles" class="btn-secondary">Browse All Issues</a>
            </div>
          </article>
          <aside class="panel">
            <div class="kicker" style="margin-bottom:0.35rem;">Latest Dispatches</div>
            <div id="blog-rail">
              ${rail
                .map(
                  (a, idx) => `<button type="button" class="blog-rail-item" data-open-article="${idx + 1}">
                    <div class="blog-meta"><span class="blog-cat">${esc(a.category)}</span><span>·</span><span>${esc(a.readTime)}</span></div>
                    <h4 style="margin-top:0.25rem;font-size:0.98rem;line-height:1.35;">${esc(a.title)}</h4>
                  </button>`,
                )
                .join('')}
            </div>
          </aside>
        </section>

        <section id="articles" class="panel">
          <div class="section-head">
            <h2>Archive &amp; Topic Feed</h2>
            <p>Filter essays, practical guides, and field notes written for ${domainEsc}.</p>
          </div>
          <div class="tab-row" id="blog-cats">
            <button type="button" class="tab-btn active" data-cat="All">All</button>
            ${categories.map((c) => `<button type="button" class="tab-btn" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
          </div>
          <input id="blog-search" type="search" placeholder="Search articles by keyword..." style="max-width:24rem;margin-bottom:1.25rem;" />
          <div class="card-grid" id="blog-grid"></div>
        </section>

        <section id="author" class="panel">
          <div class="author-bar">
            <div class="author-avatar">${esc(authorInitials)}</div>
            <div style="flex:1;min-width:220px;">
              <div class="kicker">About the Publication</div>
              <h3 style="margin-top:0.15rem;">${title} Editorial Desk</h3>
              <p class="muted-sm">Independent essays, structured guides, and practitioner notes covering ${domainEsc}. Published weekly with zero filler.</p>
            </div>
          </div>
        </section>

        <section id="newsletter" class="panel">
          <div class="section-head">
            <h2>Subscribe to the Weekly Digest</h2>
            <p>Get new essays and curated notes from ${title} straight in your inbox.</p>
          </div>
          <form id="newsletter-form" style="display:flex;flex-wrap:wrap;gap:0.75rem;">
            <input id="newsletter-email" type="email" required placeholder="reader@example.com" style="flex:1;min-width:240px;" />
            <button type="submit" class="btn-primary">Join Newsletter</button>
          </form>
          <div id="newsletter-status" class="accent-label"></div>
        </section>

        <div class="modal-backdrop" id="article-reader" role="dialog" aria-modal="true" aria-labelledby="reader-title">
          <div class="modal-card">
            <div class="blog-meta" style="justify-content:space-between;margin-bottom:0.75rem;">
              <span class="blog-cat" id="reader-cat"></span>
              <span id="reader-time"></span>
            </div>
            <h3 id="reader-title" style="font-size:1.35rem;line-height:1.25;"></h3>
            <p id="reader-meta" class="muted-sm" style="font-size:0.8rem;"></p>
            <p id="reader-body" style="margin-top:1rem;line-height:1.75;font-size:0.96rem;"></p>
            <div style="margin-top:1.25rem;display:flex;justify-content:flex-end;">
              <button type="button" class="btn-secondary" id="reader-close">Close Reader</button>
            </div>
          </div>
        </div>`,
      scriptJs: `
        var ARTICLES = ${safeJson(articles)};
        var activeCat = 'All';
        function openArticle(idx) {
          var a = ARTICLES[idx];
          if (!a) return;
          document.getElementById('reader-cat').textContent = a.category;
          document.getElementById('reader-time').textContent = a.readTime;
          document.getElementById('reader-title').textContent = a.title;
          document.getElementById('reader-meta').textContent = a.author + ' · ' + a.date;
          document.getElementById('reader-body').textContent = a.body;
          document.getElementById('article-reader').classList.add('open');
        }
        function renderBlog() {
          var q = document.getElementById('blog-search').value.trim().toLowerCase();
          var grid = document.getElementById('blog-grid');
          var rows = ARTICLES.map(function(a, i) { return { a: a, i: i }; }).filter(function(item) {
            var catOk = activeCat === 'All' || item.a.category === activeCat;
            var qOk = !q || (item.a.title + ' ' + item.a.excerpt + ' ' + item.a.category).toLowerCase().includes(q);
            return catOk && qOk;
          });
          grid.innerHTML = rows.map(function(item) {
            var a = item.a;
            return '<button type="button" class="blog-card" data-open-article="' + item.i + '">' +
              '<div class="blog-meta"><span class="blog-cat">' + a.category + '</span><span>·</span><span>' + a.readTime + '</span></div>' +
              '<h3 style="font-size:1.05rem;line-height:1.3;">' + a.title + '</h3>' +
              '<p class="muted-sm">' + a.excerpt + '</p>' +
              '<div class="blog-meta" style="margin-top:auto;padding-top:0.5rem;"><span>' + a.date + '</span><span>→ Read article</span></div>' +
              '</button>';
          }).join('') || '<div class="panel">No articles match that filter.</div>';
        }
        document.getElementById('blog-cats').addEventListener('click', function(e) {
          var btn = e.target.closest('[data-cat]');
          if (!btn) return;
          activeCat = btn.getAttribute('data-cat');
          document.querySelectorAll('#blog-cats .tab-btn').forEach(function(b) { b.classList.toggle('active', b === btn); });
          renderBlog();
        });
        document.getElementById('blog-search').addEventListener('input', renderBlog);
        document.addEventListener('click', function(e) {
          var trigger = e.target.closest('[data-open-article]');
          if (trigger) openArticle(Number(trigger.getAttribute('data-open-article')));
        });
        document.getElementById('reader-close').addEventListener('click', function() {
          document.getElementById('article-reader').classList.remove('open');
        });
        document.getElementById('article-reader').addEventListener('click', function(e) {
          if (e.target.id === 'article-reader') e.target.classList.remove('open');
        });
        document.addEventListener('keydown', function(e) {
          if (e.key === 'Escape') document.getElementById('article-reader').classList.remove('open');
        });
        document.getElementById('newsletter-form').addEventListener('submit', function(e) {
          e.preventDefault();
          var email = document.getElementById('newsletter-email').value.trim();
          document.getElementById('newsletter-status').textContent = 'Subscribed ' + email + ' to the weekly digest.';
          e.target.reset();
        });
        renderBlog();`,
    });
  }

  // 1. Editorial Magazine & Gallery Layout
  if (layout.id === 'editorial_gallery') {
    const items = concepts.slice(0, 6).map((term, i) => ({
      id: `item-${i + 1}`,
      title: term.replace(/\b\w/g, (c) => c.toUpperCase()),
      tag: i % 2 === 0 ? 'Feature' : 'Collection',
      caption: `Curated visual study and editorial notes centered on ${term} within ${intent.domainLabel}.`,
    }));
    const nav = [`<a href="#gallery">Gallery</a>`, `<a href="#story">Story</a>`, ...opt.navExtras, `<a href="#contact">${opt.wantsBooking ? 'Book' : 'Inquire'}</a>`].join('\n');
    const tiles = items
      .map(
        (it, idx) => `<button type="button" class="gallery-tile ${idx === 0 ? 'tall' : ''}" data-item-idx="${idx}">
          <svg viewBox="0 0 360 ${idx === 0 ? 340 : 190}" style="width:100%;display:block;" role="img" aria-label="${esc(it.title)}">
            <rect width="360" height="${idx === 0 ? 340 : 190}" fill="${idx % 2 === 0 ? v.surfaceAlt : v.accentSoft}" />
            <circle cx="${120 + idx * 35}" cy="${idx === 0 ? 150 : 88}" r="${idx === 0 ? 84 : 52}" fill="${v.accent}" opacity="${0.18 + (idx % 3) * 0.09}" />
            <rect x="28" y="${idx === 0 ? 275 : 138}" width="140" height="10" rx="5" fill="${v.accent}" opacity="0.7" />
          </svg>
          <div class="gallery-meta">
            <div class="kicker" style="margin-bottom:0.25rem;">${it.tag}</div>
            <h3>${esc(it.title)}</h3>
            <p class="muted-sm">${esc(it.caption)}</p>
          </div>
        </button>`,
      )
      .join('\n');

    return renderShell({
      customNav: nav,
      ctaLabel: opt.wantsBooking ? 'Book Session' : 'Inquire',
      ctaHref: '#contact',
      bodyHtml: `
        <section id="hero" style="padding:3rem 0 1.75rem;border-bottom:1px solid ${v.border};">
          <div class="kicker">${domainEsc} · Editorial Edition</div>
          <h1 style="font-size:clamp(2.2rem,5vw,3.8rem);line-height:1.05;margin-top:0.5rem;">${title}</h1>
          <p style="max-width:44rem;color:${v.textMuted};margin-top:0.9rem;font-size:1.08rem;">A visual-first showcase blending curated essays, asymmetric photography frames, and direct inquiries tailored to ${title}.</p>
          <div class="hero-actions" style="margin-top:1.4rem;">
            <a href="#gallery" class="btn-primary">Browse Collection</a>
            <a href="#story" class="btn-secondary">Read the Story</a>
          </div>
        </section>
        <section id="gallery">
          <div class="section-head">
            <h2>Curated Gallery</h2>
            <p>Select any frame to inspect its full editorial note.</p>
          </div>
          <div class="gallery-masonry">${tiles}</div>
        </section>
        <section id="story" class="panel">
          <div class="section-head">
            <h2>Editorial Note</h2>
            <p>Designed around ${domainEsc} with disciplined whitespace, clean contrast, and story-led sequencing.</p>
          </div>
          <p class="muted-sm">Every collection piece highlights the craft, context, and detail behind ${title}—built to be explored without clutter or distracting templates.</p>
        </section>
        <section id="contact" class="panel">
          <div class="section-head"><h2>${opt.wantsBooking ? 'Reserve a Date' : 'Editorial Inquiries'}</h2><p>Reach out for commissions, collaborations, or press requests.</p></div>
          <form id="gal-form" style="display:flex;flex-wrap:wrap;gap:0.75rem;">
            <input id="gal-name" type="text" required placeholder="Your name" style="flex:1;min-width:160px;" />
            <input id="gal-email" type="email" required placeholder="you@example.com" style="flex:1;min-width:200px;" />
            <button type="submit" class="btn-primary">${opt.wantsBooking ? 'Request Date' : 'Send Note'}</button>
          </form>
          <div id="gal-status" class="accent-label"></div>
        </section>
        <div id="lightbox" class="modal-backdrop" role="dialog" aria-modal="true">
          <div class="modal-card">
            <div class="kicker" id="lb-tag"></div>
            <h3 id="lb-title" style="font-size:1.35rem;margin-top:0.25rem;"></h3>
            <p id="lb-caption" class="muted-sm" style="margin-top:0.65rem;"></p>
            <button type="button" id="lb-close" class="btn-primary" style="margin-top:1.25rem;">Close</button>
          </div>
        </div>`,
      scriptJs: `
        var GAL_ITEMS = ${safeJson(items)};
        var lb = document.getElementById('lightbox');
        document.querySelectorAll('.gallery-tile').forEach(function(btn) {
          btn.addEventListener('click', function() {
            var it = GAL_ITEMS[Number(btn.getAttribute('data-item-idx'))];
            if (!it) return;
            document.getElementById('lb-tag').textContent = it.tag;
            document.getElementById('lb-title').textContent = it.title;
            document.getElementById('lb-caption').textContent = it.caption;
            lb.classList.add('open');
          });
        });
        document.getElementById('lb-close').addEventListener('click', function() { lb.classList.remove('open'); });
        lb.addEventListener('click', function(e) { if (e.target === lb) lb.classList.remove('open'); });
        document.getElementById('gal-form').addEventListener('submit', function(e) {
          e.preventDefault();
          var n = document.getElementById('gal-name').value.trim();
          document.getElementById('gal-status').textContent = 'Thank you, ' + n + ' — inquiry received for ${title}.';
          e.target.reset();
        });`,
    });
  }

  // 2. Event / Conference / Multi-Track Schedule Layout
  if (layout.id === 'event_schedule') {
    const agenda = concepts.slice(0, 6).map((term, i) => ({
      day: i < 3 ? 'day1' : 'day2',
      time: i < 3 ? `0${9 + i}:30 AM` : `${10 + (i - 3)}:00 AM`,
      title: `${term.replace(/\b\w/g, (c) => c.toUpperCase())} Session`,
      track: i % 2 === 0 ? 'Main Stage' : 'Workshop Lab',
      speaker: ['Dr. Maya Patel', 'Liam Chen', 'Sofia Morales', 'Arjun Mehta', 'Nadia Brooks', 'Devon Park'][i % 6],
    }));
    const nav = [`<a href="#agenda">Schedule</a>`, `<a href="#speakers">Speakers</a>`, ...opt.navExtras, `<a href="#rsvp">Register</a>`].join('\n');

    return renderShell({
      customNav: nav,
      ctaLabel: 'Register Now',
      ctaHref: '#rsvp',
      bodyHtml: `
        <section id="hero" class="panel" style="padding:2.5rem 2rem;">
          <div class="kicker">${domainEsc} · Live Program</div>
          <h1 style="font-size:clamp(2rem,4.5vw,3.4rem);margin-top:0.45rem;">${title}</h1>
          <p class="muted-sm" style="max-width:44rem;font-size:1.02rem;">Keynotes, hands-on sessions, and live networking crafted for ${domainEsc} attendees and builders.</p>
          <div class="countdown-strip" aria-label="Event countdown">
            <div class="count-box"><div class="count-num mono" id="cd-days">28</div><div class="count-lbl">Days</div></div>
            <div class="count-box"><div class="count-num mono" id="cd-hrs">14</div><div class="count-lbl">Hours</div></div>
            <div class="count-box"><div class="count-num mono" id="cd-min">32</div><div class="count-lbl">Minutes</div></div>
            <div class="count-box"><div class="count-num mono" id="cd-sec">09</div><div class="count-lbl">Seconds</div></div>
          </div>
          <div class="hero-actions" style="margin-top:1.4rem;">
            <a href="#rsvp" class="btn-primary">Claim Pass</a>
            <a href="#agenda" class="btn-secondary">View Schedule</a>
          </div>
        </section>
        <section id="agenda" class="panel">
          <div class="section-head"><h2>Tabbed Program Schedule</h2><p>Switch days to explore sessions and tracks.</p></div>
          <div class="tab-row">
            <button type="button" class="tab-btn active" data-day="all">All Days</button>
            <button type="button" class="tab-btn" data-day="day1">Day 1 — Foundations</button>
            <button type="button" class="tab-btn" data-day="day2">Day 2 — Deep Dives</button>
          </div>
          <div id="agenda-list" class="stack-sm"></div>
        </section>
        <section id="speakers">
          <div class="section-head"><h2>Featured Speakers</h2><p>Practitioners leading sessions at ${title}.</p></div>
          <div class="card-grid">
            ${agenda.slice(0, 3).map((s) => `<article class="panel"><div class="step-badge">${esc(s.speaker.charAt(0))}</div><h3>${esc(s.speaker)}</h3><p class="muted-sm">${esc(s.title)} · ${esc(s.track)}</p></article>`).join('')}
          </div>
        </section>
        <section id="rsvp" class="panel">
          <div class="section-head"><h2>RSVP &amp; Pass Registration</h2><p>Reserve your seat for ${title}.</p></div>
          <form id="rsvp-form" style="display:flex;flex-wrap:wrap;gap:0.75rem;">
            <input id="rsvp-name" type="text" required placeholder="Full name" style="flex:1;min-width:160px;" />
            <input id="rsvp-email" type="email" required placeholder="you@example.com" style="flex:1;min-width:200px;" />
            <select id="rsvp-tier" style="min-width:160px;">
              <option value="General Pass">General Pass</option>
              <option value="Workshop Pass">Workshop Pass</option>
              <option value="VIP Speaker Access">VIP Access</option>
            </select>
            <button type="submit" class="btn-primary">Confirm RSVP</button>
          </form>
          <div id="rsvp-status" class="accent-label"></div>
        </section>`,
      scriptJs: `
        var AGENDA = ${safeJson(agenda)};
        function renderAgenda(day) {
          var list = document.getElementById('agenda-list');
          var rows = AGENDA.filter(function(a) { return day === 'all' || a.day === day; });
          list.innerHTML = rows.map(function(a) {
            return '<div class="agenda-row"><div class="mono" style="color:${v.accent};font-weight:700;">' + a.time + '</div><div><strong>' + a.title + '</strong><div class="muted-sm">' + a.speaker + '</div></div><span class="kicker" style="margin:0;">' + a.track + '</span></div>';
          }).join('');
        }
        document.querySelectorAll('.tab-btn').forEach(function(b) {
          b.addEventListener('click', function() {
            document.querySelectorAll('.tab-btn').forEach(function(x) { x.classList.remove('active'); });
            b.classList.add('active');
            renderAgenda(b.getAttribute('data-day'));
          });
        });
        var targetMs = Date.now() + (28 * 86400 + 14 * 3600 + 32 * 60 + 9) * 1000;
        function tickCountdown() {
          var diff = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
          document.getElementById('cd-days').textContent = String(Math.floor(diff / 86400)).padStart(2, '0');
          document.getElementById('cd-hrs').textContent = String(Math.floor((diff % 86400) / 3600)).padStart(2, '0');
          document.getElementById('cd-min').textContent = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
          document.getElementById('cd-sec').textContent = String(diff % 60).padStart(2, '0');
        }
        setInterval(tickCountdown, 1000);
        document.getElementById('rsvp-form').addEventListener('submit', function(e) {
          e.preventDefault();
          var name = document.getElementById('rsvp-name').value.trim();
          var tier = document.getElementById('rsvp-tier').value;
          document.getElementById('rsvp-status').textContent = 'Seat reserved for ' + name + ' (' + tier + ').';
          e.target.reset();
        });
        renderAgenda('all');`,
    });
  }

  // 3. Real Estate / Property Listings + Mortgage Calculator Layout
  if (layout.id === 'real_estate_listings') {
    const listings = [
      { id: 1, name: `${title} Residence North`, beds: 3, price: 485000, type: 'House', area: '2,140 sq ft' },
      { id: 2, name: `Skyline Garden Loft`, beds: 2, price: 360000, type: 'Apartment', area: '1,420 sq ft' },
      { id: 3, name: `Courtyard Corner Villa`, beds: 4, price: 790000, type: 'Villa', area: '3,280 sq ft' },
      { id: 4, name: `Parkview Studio Suite`, beds: 1, price: 245000, type: 'Apartment', area: '860 sq ft' },
      { id: 5, name: `Cedar Ridge Townhome`, beds: 3, price: 540000, type: 'House', area: '2,310 sq ft' },
      { id: 6, name: `Harbor Terrace Penthouse`, beds: 4, price: 920000, type: 'Villa', area: '3,650 sq ft' },
    ];
    const nav = [`<a href="#listings">Listings</a>`, `<a href="#mortgage">Calculator</a>`, ...opt.navExtras, `<a href="#tour">Book Tour</a>`].join('\n');

    return renderShell({
      customNav: nav,
      ctaLabel: 'Schedule Tour',
      ctaHref: '#tour',
      bodyHtml: `
        <section id="hero" class="hero-grid">
          <div class="hero-copy">
            <div class="kicker">${domainEsc} · Curated Listings</div>
            <h1>${title}</h1>
            <p>Browse verified properties, filter by type or bedrooms, and estimate monthly payments before booking a private tour.</p>
            <div class="hero-actions">
              <a href="#listings" class="btn-primary">Browse Listings</a>
              <a href="#mortgage" class="btn-secondary">Estimate Mortgage</a>
            </div>
          </div>
          <div class="panel">
            <h3>Quick Property Snapshot</h3>
            <div class="impact-row" style="grid-template-columns:repeat(2,1fr);">
              <div class="impact-stat"><div class="impact-val mono">6</div><div class="muted-sm">Active listings</div></div>
              <div class="impact-stat"><div class="impact-val mono">$245k</div><div class="muted-sm">Starting price</div></div>
            </div>
          </div>
        </section>
        <section id="listings" class="panel">
          <div class="section-head"><h2>Available Properties</h2><p>Filter listings by property style.</p></div>
          <div class="tab-row">
            <button type="button" class="tab-btn active" data-type="All">All</button>
            <button type="button" class="tab-btn" data-type="House">Houses</button>
            <button type="button" class="tab-btn" data-type="Apartment">Apartments</button>
            <button type="button" class="tab-btn" data-type="Villa">Villas</button>
          </div>
          <div id="listing-grid" class="card-grid"></div>
        </section>
        <section id="mortgage" class="panel">
          <div class="section-head"><h2>Monthly Mortgage Estimator</h2><p>Adjust loan amount, down payment, and interest rate.</p></div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:1rem;">
            <label class="muted-sm">Property Price ($)<input id="m-price" type="number" value="485000" min="50000" step="5000" style="width:100%;margin-top:0.35rem;" /></label>
            <label class="muted-sm">Down Payment (%)<input id="m-down" type="number" value="20" min="0" max="80" style="width:100%;margin-top:0.35rem;" /></label>
            <label class="muted-sm">Annual Rate (%)<input id="m-rate" type="number" value="6.5" min="1" max="20" step="0.1" style="width:100%;margin-top:0.35rem;" /></label>
          </div>
          <div style="margin-top:1.1rem;font-size:1.35rem;font-weight:800;color:${v.accent};" class="mono" id="m-output">$2,452 / mo (30-yr fixed estimate)</div>
        </section>
        <section id="tour" class="panel">
          <div class="section-head"><h2>Schedule a Private Tour</h2><p>Pick a preferred contact email and we will confirm availability.</p></div>
          <form id="tour-form" style="display:flex;flex-wrap:wrap;gap:0.75rem;">
            <input id="tour-name" type="text" required placeholder="Full name" style="flex:1;min-width:160px;" />
            <input id="tour-email" type="email" required placeholder="you@example.com" style="flex:1;min-width:200px;" />
            <button type="submit" class="btn-primary">Request Tour</button>
          </form>
          <div id="tour-status" class="accent-label"></div>
        </section>`,
      scriptJs: `
        var LISTINGS = ${safeJson(listings)};
        function renderListings(type) {
          var grid = document.getElementById('listing-grid');
          var rows = LISTINGS.filter(function(l) { return type === 'All' || l.type === type; });
          grid.innerHTML = rows.map(function(l) {
            return '<article class="panel"><div class="kicker" style="margin-bottom:0.25rem;">' + l.type + '</div><h3>' + l.name + '</h3><div class="price-tag mono">$' + l.price.toLocaleString() + '</div><p class="muted-sm">' + l.beds + ' bed · ' + l.area + '</p></article>';
          }).join('');
        }
        function calcMortgage() {
          var price = Math.max(0, Number(document.getElementById('m-price').value) || 0);
          var downPct = Math.max(0, Math.min(95, Number(document.getElementById('m-down').value) || 0));
          var rate = Math.max(0.1, Number(document.getElementById('m-rate').value) || 0.1) / 100 / 12;
          var loan = price * (1 - downPct / 100);
          var n = 360;
          var monthly = (loan * rate * Math.pow(1 + rate, n)) / (Math.pow(1 + rate, n) - 1);
          document.getElementById('m-output').textContent = '$' + Math.round(monthly).toLocaleString() + ' / mo (30-yr fixed estimate)';
        }
        document.querySelectorAll('.tab-btn').forEach(function(b) {
          b.addEventListener('click', function() {
            document.querySelectorAll('.tab-btn').forEach(function(x) { x.classList.remove('active'); });
            b.classList.add('active');
            renderListings(b.getAttribute('data-type'));
          });
        });
        ['m-price', 'm-down', 'm-rate'].forEach(function(id) { document.getElementById(id).addEventListener('input', calcMortgage); });
        document.getElementById('tour-form').addEventListener('submit', function(e) {
          e.preventDefault();
          var n = document.getElementById('tour-name').value.trim();
          document.getElementById('tour-status').textContent = 'Tour request logged for ' + n + '.';
          e.target.reset();
        });
        renderListings('All'); calcMortgage();`,
    });
  }

  // 4. Community / Nonprofit / Cause & Impact Layout
  if (layout.id === 'community_impact') {
    const programs = concepts.slice(0, 4).map((term, i) => ({
      title: term.replace(/\b\w/g, (c) => c.toUpperCase()),
      detail: `Active community initiative advancing ${term} with transparent local milestones.`,
      status: i % 2 === 0 ? 'Active Now' : 'Open to Volunteers',
    }));
    const nav = [`<a href="#mission">Mission</a>`, `<a href="#impact">Impact</a>`, ...opt.navExtras, `<a href="#volunteer">Join Us</a>`].join('\n');

    return renderShell({
      customNav: nav,
      ctaLabel: 'Join Community',
      ctaHref: '#volunteer',
      bodyHtml: `
        <section id="hero" class="panel" style="padding:2.5rem 2rem;">
          <div class="kicker">${domainEsc} · Community Collective</div>
          <h1 style="font-size:clamp(2rem,4.5vw,3.4rem);margin-top:0.45rem;">${title}</h1>
          <p class="muted-sm" style="max-width:44rem;font-size:1.05rem;">Building measurable local progress around ${domainEsc} through open collaboration, transparent outcomes, and volunteer action.</p>
          <div class="impact-row">
            <div class="impact-stat"><div class="impact-val mono">1,240+</div><div class="muted-sm">Active members</div></div>
            <div class="impact-stat"><div class="impact-val mono">48</div><div class="muted-sm">Local projects completed</div></div>
            <div class="impact-stat"><div class="impact-val mono">92%</div><div class="muted-sm">Direct program allocation</div></div>
          </div>
        </section>
        <section id="mission">
          <div class="section-head"><h2>Active Programs</h2><p>Explore where community effort goes inside ${title}.</p></div>
          <div class="card-grid">
            ${programs.map((p) => `<article class="panel"><div class="kicker" style="margin-bottom:0.25rem;">${esc(p.status)}</div><h3>${esc(p.title)}</h3><p class="muted-sm">${esc(p.detail)}</p></article>`).join('')}
          </div>
        </section>
        <section id="impact" class="panel">
          <div class="section-head"><h2>Estimate Your Contribution Impact</h2><p>Slide to preview what monthly support enables.</p></div>
          <input id="impact-slider" type="range" min="10" max="200" step="10" value="40" style="width:100%;max-width:26rem;" />
          <div id="impact-preview" class="price-tag mono">$40 / mo → supports 4 community field kits</div>
        </section>
        <section id="volunteer" class="panel">
          <div class="section-head"><h2>Volunteer &amp; Member Sign-Up</h2><p>Join upcoming workshops and drives for ${title}.</p></div>
          <form id="vol-form" style="display:flex;flex-wrap:wrap;gap:0.75rem;">
            <input id="vol-name" type="text" required placeholder="Your name" style="flex:1;min-width:160px;" />
            <input id="vol-email" type="email" required placeholder="you@example.com" style="flex:1;min-width:200px;" />
            <button type="submit" class="btn-primary">Count Me In</button>
          </form>
          <div id="vol-status" class="accent-label"></div>
        </section>`,
      scriptJs: `
        var slider = document.getElementById('impact-slider');
        function updateImpact() {
          var amt = Number(slider.value) || 10;
          document.getElementById('impact-preview').textContent = '$' + amt + ' / mo → supports ' + Math.max(1, Math.round(amt / 10)) + ' community field kits';
        }
        slider.addEventListener('input', updateImpact);
        document.getElementById('vol-form').addEventListener('submit', function(e) {
          e.preventDefault();
          var n = document.getElementById('vol-name').value.trim();
          document.getElementById('vol-status').textContent = 'Welcome aboard, ' + n + '! We sent chapter details to your inbox.';
          e.target.reset();
        });
        updateImpact();`,
    });
  }

  // 5. Bento Service Hub & Interactive Process Layout
  const explorerTopics = concepts.slice(0, 6).map((term, idx) => ({
    id: `topic-${idx + 1}`,
    title: term.replace(/\b\w/g, (c) => c.toUpperCase()),
    detail: `Dedicated overview, key details, and practical highlights covering ${term} for ${intent.domainLabel}.`,
  }));
  const nav = [
    `<a href="#bento">Overview</a>`,
    `<a href="#explorer">Explore</a>`,
    ...opt.navExtras,
    `<a href="#contact">${opt.wantsBooking ? 'Book Now' : 'Contact'}</a>`,
  ].join('\n');

  return renderShell({
    customNav: nav,
    ctaLabel: opt.wantsBooking ? 'Book Now' : esc(plan.primaryCtaLabel),
    ctaHref: '#contact',
    bodyHtml: `
      <section id="hero" class="hero-grid">
        <div class="hero-copy">
          <div class="kicker">${domainEsc}</div>
          <h1>${title}</h1>
          <p>Explore tailored services, interactive topic highlights, and a straightforward 3-step workflow built specifically for ${title}.</p>
          <div class="hero-actions">
            <a href="#explorer" class="btn-primary">Explore Highlights</a>
            <a href="#contact" class="btn-secondary">${opt.wantsBooking ? 'Reserve a Date' : 'Get in Touch'}</a>
          </div>
        </div>
        <div class="panel">
          <svg viewBox="0 0 420 240" style="width:100%;height:auto;border-radius:0.75rem;display:block;border:1px solid ${v.border};" role="img" aria-label="${title} visual">
            <rect width="420" height="240" fill="${v.surfaceAlt}" />
            <circle cx="320" cy="78" r="82" fill="${v.accent}" opacity="0.2" />
            <rect x="34" y="42" width="160" height="12" rx="6" fill="${v.accent}" opacity="0.85" />
            <rect x="34" y="68" width="215" height="9" rx="4" fill="${v.textMuted}" opacity="0.38" />
            <rect x="34" y="120" width="110" height="78" rx="10" fill="${v.surface}" stroke="${v.border}" />
            <rect x="155" y="120" width="110" height="78" rx="10" fill="${v.surface}" stroke="${v.border}" />
            <rect x="276" y="120" width="110" height="78" rx="10" fill="${v.accent}" opacity="0.82" />
          </svg>
        </div>
      </section>
      <section id="bento" class="bento-grid">
        <article class="panel bento-wide">
          <div class="kicker">Focused Architecture</div>
          <h3>Built Around ${title}</h3>
          <p class="muted-sm">Modular bento layout tailored to ${domainEsc}, emphasizing clear navigation, instant search, and high readability across desktop and mobile.</p>
        </article>
        <article class="panel bento-narrow">
          <div class="kicker">Highlights</div>
          <div class="impact-val mono">${explorerTopics.length}</div>
          <p class="muted-sm">Interactive topic cards ready to search and filter.</p>
        </article>
      </section>
      <section id="explorer" class="panel">
        <div class="section-head"><h2>${domainEsc} Highlights</h2><p>Filter key topics and sections tailored directly to your request.</p></div>
        <input id="topic-filter" type="search" placeholder="Search highlights..." style="max-width:24rem;margin-bottom:1.25rem;" />
        <div class="card-grid" id="topic-grid"></div>
      </section>
      <section id="process">
        <div class="section-head"><h2>How It Works</h2><p>Simple three-step path from inquiry to completion.</p></div>
        <div class="process-steps">
          <article class="panel"><div class="step-badge">1</div><h3>Share Your Brief</h3><p class="muted-sm">Outline your scope, goals, and timeline for ${title}.</p></article>
          <article class="panel"><div class="step-badge">2</div><h3>Tailored Plan</h3><p class="muted-sm">Receive a customized recommendation matching ${domainEsc}.</p></article>
          <article class="panel"><div class="step-badge">3</div><h3>Launch &amp; Refine</h3><p class="muted-sm">Deliver smoothly with clear checkpoints and updates.</p></article>
        </div>
      </section>
      <section id="contact" class="panel">
        <div class="section-head"><h2>${opt.wantsBooking ? 'Book a Consultation or Reserve' : 'Connect With Us'}</h2><p>Share your email and request details for ${title}.</p></div>
        <form id="custom-form" style="display:flex;flex-wrap:wrap;gap:0.75rem;">
          <input id="custom-name" type="text" required placeholder="Your name" style="flex:1;min-width:160px;" />
          <input id="custom-email" type="email" required placeholder="you@example.com" style="flex:1;min-width:220px;" />
          <button type="submit" class="btn-primary">${opt.wantsBooking ? 'Confirm Booking' : 'Send Inquiry'}</button>
        </form>
        <div id="custom-status" class="accent-label"></div>
      </section>`,
    scriptJs: `
      var TOPICS = ${safeJson(explorerTopics)};
      function renderTopics(filterText) {
        var grid = document.getElementById('topic-grid');
        var matches = TOPICS.filter(function(t) { return !filterText || (t.title + ' ' + t.detail).toLowerCase().includes(filterText); });
        grid.innerHTML = matches.map(function(t) {
          return '<article class="panel"><div style="width:36px;height:4px;border-radius:999px;background:${v.accent};margin-bottom:0.75rem;"></div><h3>' + t.title + '</h3><p class="muted-sm">' + t.detail + '</p></article>';
        }).join('') || '<div class="panel">No matching highlights found.</div>';
      }
      document.getElementById('topic-filter').addEventListener('input', function(e) { renderTopics(e.target.value.trim().toLowerCase()); });
      document.getElementById('custom-form').addEventListener('submit', function(e) {
        e.preventDefault();
        var name = document.getElementById('custom-name').value.trim();
        var email = document.getElementById('custom-email').value.trim();
        document.getElementById('custom-status').textContent = 'Received for ' + name + ' (' + email + '). We will respond shortly.';
        e.target.reset();
      });
      renderTopics('');`,
  });
}

export function buildMasterReplicationWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  plan: WebsiteArchitecturePlan,
  intent: WebsiteIntentAnalysis,
  baseStyles: string,
): string {
  const bp = intent.masterBlueprint;
  const opt = buildOptionalSections(title, intent.domainLabel, v, intent.rawPrompt);
  const styleBlock = `${baseStyles}\n${dynamicExtraStyles(v)}`;

  const navItems =
    bp && bp.navLabels.length > 0
      ? bp.navLabels
          .slice(0, 6)
          .map((lbl) => {
            if (/^contact/i.test(lbl.trim())) {
              return `<a href="#contact">${esc(lbl)}</a>`;
            }
            const matchedSec = bp.sections.find(
              (s) => s.heading.toLowerCase().includes(lbl.toLowerCase()),
            );
            const href = matchedSec ? `#${matchedSec.id}` : '#sections';
            return `<a href="${esc(href)}">${esc(lbl)}</a>`;
          })
          .join('\n        ')
      : navHtml;
  const hasContactNav = Boolean(bp?.navLabels?.some((lbl) => /^contact/i.test(lbl.trim()))) || /href="#contact"/i.test(navHtml);

  const sectionsList =
    bp && bp.sections.length > 0
      ? bp.sections.filter((s) => !/^(hero|hero\s+section|footer|navbar|header)$/i.test(s.heading))
      : plan.sections
          .filter((s) => s.kind !== 'hero')
          .map((s) => ({ id: s.id, heading: s.heading, summary: s.summary }));

  const finalSections =
    sectionsList.length > 0
      ? sectionsList
      : [
          {
            id: 'overview',
            heading: 'Core Capabilities & Architecture',
            summary: `Key capabilities, design tokens, and interactive structure built faithfully for ${intent.siteTitle}.`,
          },
          {
            id: 'showcase',
            heading: 'Featured Modules & Highlights',
            summary: `Explore core workflows and structured content blocks tailored to ${intent.siteTitle}.`,
          },
        ];

  const heroTitle = esc(bp?.heroHeadline || intent.siteTitle);
  const heroSubtitle = esc(
    bp?.heroSubtitle ||
      `Crafted with faithful structural hierarchy, visual identity, and responsive interaction for ${intent.siteTitle}.`,
  );
  const ctaLabel = esc(bp?.primaryCtaLabel || plan.primaryCtaLabel || 'Explore Sections');
  const glassBackdrop = v.themeMode === 'dark'
    ? 'linear-gradient(135deg, rgba(255,255,255,0.03), rgba(255,255,255,0.01))'
    : 'linear-gradient(135deg, rgba(0,0,0,0.02), rgba(0,0,0,0.005))';

  const cardItems = finalSections.map((sec, idx) => ({
    id: sec.id,
    num: String(idx + 1).padStart(2, '0'),
    title: sec.heading,
    summary: sec.summary,
  }));

  const sectionBlocksHtml = finalSections
    .filter((sec) => !/^(pricing|plans|faq|contact(?:\s+footer)?|testimonials?|reviews?)$/i.test(sec.heading))
    .map(
      (sec, idx) => `<section id="${esc(sec.id)}" class="panel" style="background:${glassBackdrop};">
        <div class="section-head">
          <div class="kicker">Section ${String(idx + 1).padStart(2, '0')}</div>
          <h2>${esc(sec.heading)}</h2>
          <p>${esc(sec.summary)}</p>
        </div>
        <div class="card-grid">
          <article class="panel">
            <h3>Key Experience</h3>
            <p class="muted-sm">Interactive ${esc(sec.heading)} layout implemented directly for ${title}.</p>
          </article>
          <article class="panel">
            <h3>Responsive Structure</h3>
            <p class="muted-sm">Adaptive desktop grid &amp; mobile stacking matching ${esc(v.themeMode)} palette tokens (${esc(v.accent)}).</p>
          </article>
        </div>
      </section>`,
    )
    .join('\n      ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    ${styleBlock}
    .palette-picker { display:flex; gap:0.55rem; align-items:center; background:rgba(255,255,255,0.04); padding:0.35rem 0.75rem; border-radius:999px; border:1px solid ${v.border}; margin-left:auto; margin-right:1rem; }
    .swatch { width:18px; height:18px; border-radius:50%; border:2px solid transparent; cursor:pointer; transition:transform 0.15s ease; }
    .swatch:hover { transform:scale(1.15); }
    .swatch.active { border-color:#fff; transform:scale(1.1); }
    .page-tabs { display:flex; gap:0.5rem; background:rgba(0,0,0,0.25); padding:0.35rem; border-radius:0.75rem; border:1px solid ${v.border}; margin-bottom:1.5rem; }
    .page-tab { background:transparent; border:none; color:${v.textMuted}; padding:0.5rem 1rem; border-radius:0.5rem; font-weight:600; font-size:0.9rem; cursor:pointer; transition:all 0.15s ease; }
    .page-tab.active { background:${v.accent}; color:#fff; }
    .page-content { display:none; }
    .page-content.active { display:block; animation:fadeIn 0.2s ease; }
    @keyframes fadeIn { from { opacity:0; transform:translateY(4px); } to { opacity:1; transform:translateY(0); } }
  </style>
</head>
<body data-vesper-layout="master_blueprint">
  <header>
    <a href="#hero" class="brand">${title}</a>
    <nav>${navItems}
      ${opt.navExtras.join('\n      ')}
      ${hasContactNav ? '' : '<a href="#contact">Contact</a>'}
    </nav>
    <div class="palette-picker" title="Switch Accent Palette">
      <div class="swatch active" style="background:#8b5cf6;" onclick="setAccent('#8b5cf6','#7c3aed')" title="Obsidian Violet"></div>
      <div class="swatch" style="background:#2dd4bf;" onclick="setAccent('#2dd4bf','#14b8a6')" title="Electric Teal"></div>
      <div class="swatch" style="background:#d97706;" onclick="setAccent('#d97706','#b45309')" title="Amber Gold"></div>
      <div class="swatch" style="background:#e11d48;" onclick="setAccent('#e11d48','#be123c')" title="Crimson Rose"></div>
      <div class="swatch" style="background:#3b82f6;" onclick="setAccent('#3b82f6','#2563eb')" title="Indigo Blue"></div>
    </div>
    <a href="#sections" class="btn-primary">${ctaLabel}</a>
  </header>
  <main>
    <div class="page-tabs">
      <button class="page-tab active" onclick="switchPage('home')">Home &amp; Overview</button>
      <button class="page-tab" onclick="switchPage('architecture')">Architecture &amp; Specs</button>
      <button class="page-tab" onclick="switchPage('css-inspector')">CSS Asset Inspector</button>
      <button class="page-tab" onclick="switchPage('sitemap-generator')">Multi-Page Sitemap</button>
      <button class="page-tab" onclick="switchPage('contact-page')">Contact &amp; Inquiry</button>
    </div>

    <div id="page-home" class="page-content active">
      <section id="hero" class="hero-grid">
        <div class="hero-copy">
          <div class="kicker">${esc(intent.siteTitle)} · Bespoke Architecture</div>
          <h1>${heroTitle}</h1>
          <p>${heroSubtitle}</p>
          <div class="hero-actions">
            <a href="#sections" class="btn-primary">${ctaLabel}</a>
            <a href="#contact" class="btn-secondary">Get in Touch</a>
          </div>
        </div>
        <div class="panel" style="background:${glassBackdrop};">
          <svg viewBox="0 0 420 240" style="width:100%;height:auto;border-radius:0.75rem;display:block;border:1px solid ${v.border};" role="img" aria-label="${title} blueprint preview">
            <rect width="420" height="240" fill="${v.surfaceAlt}" />
            <circle cx="335" cy="70" r="76" fill="${v.accent}" opacity="0.22" />
            <rect x="28" y="34" width="148" height="12" rx="6" fill="${v.accent}" opacity="0.9" />
            <rect x="28" y="58" width="224" height="9" rx="4" fill="${v.textMuted}" opacity="0.4" />
            <rect x="28" y="102" width="112" height="98" rx="10" fill="${v.surface}" stroke="${v.border}" />
            <rect x="154" y="102" width="112" height="98" rx="10" fill="${v.surface}" stroke="${v.border}" />
            <rect x="280" y="102" width="112" height="98" rx="10" fill="${v.accent}" opacity="0.78" />
          </svg>
        </div>
      </section>

      <section id="sections" class="panel">
        <div class="section-head">
          <h2>Interactive Section Navigator</h2>
          <p>Filter or inspect every implemented section for ${title}.</p>
        </div>
        <input id="bp-search" type="search" placeholder="Filter sections by keyword..." style="max-width:24rem;margin-bottom:1.25rem;" />
        <div class="card-grid" id="bp-grid"></div>
      </section>

      ${sectionBlocksHtml}
      ${opt.pricing}
      ${opt.reviews}
      ${opt.faq}
    </div>

    <div id="page-architecture" class="page-content">
      <section class="panel">
        <div class="section-head">
          <h2>Multi-Page Site Architecture &amp; Traceability</h2>
          <p>Verified specifications and structural blueprint for ${title}.</p>
        </div>
        <div class="card-grid">
          <article class="panel">
            <h3>Domain Identity</h3>
            <p class="muted-sm">Primary Domain: ${esc(intent.domainLabel)} · Theme: ${esc(v.themeMode)}</p>
          </article>
          <article class="panel">
            <h3>Requirements Check</h3>
            <p class="muted-sm">${safeJson(bp?.requirementsChecklist || ['Verified layout tokens', 'Responsive CSS', 'Interactive controls']).length} verified constraints satisfied.</p>
          </article>
        </div>
      </section>
    </div>

    <div id="page-css-inspector" class="page-content">
      <section class="panel">
        <div class="section-head">
          <h2>Full CSS Asset &amp; Computed Style Inspector</h2>
          <p>Inspected color tokens, fonts, and computed rules for ${title}.</p>
        </div>
        <div class="card-grid">
          <article class="panel">
            <h3>Color Palette</h3>
            <div style="display:flex;gap:0.75rem;margin-top:0.5rem;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:0.4rem;"><div style="width:16px;height:16px;background:${v.bg};border-radius:4px;border:1px solid #444;"></div><span class="mono">BG: ${v.bg}</span></div>
              <div style="display:flex;align-items:center;gap:0.4rem;"><div style="width:16px;height:16px;background:${v.surface};border-radius:4px;border:1px solid #444;"></div><span class="mono">Surface: ${v.surface}</span></div>
              <div style="display:flex;align-items:center;gap:0.4rem;"><div style="width:16px;height:16px;background:${v.accent};border-radius:4px;"></div><span class="mono">Accent: ${v.accent}</span></div>
            </div>
          </article>
          <article class="panel">
            <h3>Typography Hierarchy</h3>
            <p class="mono muted-sm" style="margin-top:0.5rem;">Display: ${v.displayFont}<br>Body: ${v.bodyFont}</p>
          </article>
        </div>
      </section>
    </div>

    <div id="page-sitemap-generator" class="page-content">
      ${renderSitemapHtmlSection(generateDefaultSitemapPages(title, intent.domainLabel))}
      <div style="display:none;" id="xml-sitemap-preview">${esc(generateXmlSitemap(generateDefaultSitemapPages(title, intent.domainLabel)))}</div>
    </div>

    <div id="page-contact-page" class="page-content">
      <section id="contact" class="panel">
        <div class="section-head">
          <h2>Contact &amp; Inquiry</h2>
          <p>Reach out regarding ${title}.</p>
        </div>
        <form id="bp-form" style="display:flex;flex-wrap:wrap;gap:0.75rem;">
          <input id="bp-name" type="text" required placeholder="Your name" style="flex:1;min-width:170px;" />
          <input id="bp-email" type="email" required placeholder="you@example.com" style="flex:1;min-width:210px;" />
          <button type="submit" class="btn-primary">Send Message</button>
        </form>
        <div id="bp-status" class="accent-label"></div>
      </section>
    </div>
  </main>
  <footer>${title} · Tailored Master Specification &amp; Multi-Page Architecture</footer>
  <script>
    var BP_SECTIONS = ${safeJson(cardItems)};
    function renderBpSections(filterText) {
      var grid = document.getElementById('bp-grid');
      if (!grid) return;
      var matches = BP_SECTIONS.filter(function(item) {
        return !filterText || (item.title + ' ' + item.summary).toLowerCase().indexOf(filterText) !== -1;
      });
      grid.innerHTML = matches.map(function(item) {
        return '<article class="panel"><div class="step-badge">' + item.num + '</div><h3>' + item.title + '</h3><p class="muted-sm">' + item.summary + '</p><div style="margin-top:0.75rem;"><a href="#' + item.id + '" class="btn-secondary" style="font-size:0.78rem;padding:0.4rem 0.8rem;">Jump to Section</a></div></article>';
      }).join('') || '<div class="panel">No matching sections found.</div>';
    }
    var searchEl = document.getElementById('bp-search');
    if (searchEl) {
      searchEl.addEventListener('input', function(e) {
        renderBpSections(String(e.target.value || '').trim().toLowerCase());
      });
    }
    var BP_SITE_NAME = ${safeJson(intent.siteTitle)};
    var formEl = document.getElementById('bp-form');
    if (formEl) {
      formEl.addEventListener('submit', function(e) {
        e.preventDefault();
        var name = document.getElementById('bp-name').value.trim();
        var status = document.getElementById('bp-status');
        if (status) status.textContent = 'Thank you, ' + name + '! Your inquiry for ' + BP_SITE_NAME + ' is logged.';
        e.target.reset();
      });
    }
    function switchPage(pageId) {
      document.querySelectorAll('.page-content').forEach(function(el) { el.classList.remove('active'); });
      document.querySelectorAll('.page-tab').forEach(function(el) { el.classList.remove('active'); });
      var target = document.getElementById('page-' + pageId);
      if (target) target.classList.add('active');
      event.currentTarget.classList.add('active');
    }
    function setAccent(hex, hexHover) {
      document.documentElement.style.setProperty('--accent', hex);
      document.querySelectorAll('.btn-primary').forEach(function(el) { el.style.background = hex; });
      document.querySelectorAll('.swatch').forEach(function(el) { el.classList.remove('active'); });
      event.currentTarget.classList.add('active');
    }
    renderBpSections('');
  </script>
</body>
</html>`;
}

