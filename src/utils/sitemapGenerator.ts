/**
 * Vesper Multi-Page Sitemap Generator & Export Utility
 *
 * Generates standards-compliant XML sitemaps (`sitemap.xml`), JSON sitemap indexes,
 * and multi-page site architecture definitions for exported website templates.
 */

export interface SitemapPageItem {
  id: string;
  path: string;
  title: string;
  description: string;
  changefreq: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  priority: number;
}

export function generateDefaultSitemapPages(siteTitle: string, domainLabel: string): SitemapPageItem[] {
  return [
    {
      id: 'home',
      path: '/',
      title: `${siteTitle} — Home`,
      description: `Primary overview and core capabilities of ${siteTitle} (${domainLabel}).`,
      changefreq: 'daily',
      priority: 1.0,
    },
    {
      id: 'features',
      path: '/features',
      title: `${siteTitle} — Features & Modules`,
      description: `Interactive modules, architecture components, and capabilities for ${siteTitle}.`,
      changefreq: 'weekly',
      priority: 0.8,
    },
    {
      id: 'catalog-or-ops',
      path: '/operations',
      title: `${siteTitle} — Live Operations & Catalog`,
      description: `Interactive CRUD data, search filters, and record management for ${siteTitle}.`,
      changefreq: 'daily',
      priority: 0.9,
    },
    {
      id: 'pricing-or-specs',
      path: '/specs',
      title: `${siteTitle} — Specifications & Pricing`,
      description: `Detailed plans, system requirements, and technical specifications.`,
      changefreq: 'monthly',
      priority: 0.7,
    },
    {
      id: 'sitemap-view',
      path: '/sitemap',
      title: `${siteTitle} — Multi-Page Sitemap`,
      description: `Complete XML and JSON sitemap directory for ${siteTitle}.`,
      changefreq: 'monthly',
      priority: 0.5,
    },
    {
      id: 'contact',
      path: '/contact',
      title: `${siteTitle} — Contact & Support`,
      description: `Get in touch, book a consultation, or request support.`,
      changefreq: 'monthly',
      priority: 0.6,
    },
  ];
}

export function generateXmlSitemap(pages: SitemapPageItem[], baseUrl = 'https://vesper.app'): string {
  const urlEntries = pages
    .map(
      (p) => `  <url>
    <loc>${baseUrl}${p.path}</loc>
    <lastmod>${new Date().toISOString().slice(0, 10)}</lastmod>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority.toFixed(1)}</priority>
  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntries}
</urlset>
`;
}

export function generateJsonSitemap(pages: SitemapPageItem[], siteTitle: string, domainLabel: string): string {
  return JSON.stringify(
    {
      generator: 'Vesper Multi-Page Sitemap Engine',
      siteTitle,
      domainLabel,
      generatedAt: new Date().toISOString(),
      totalPages: pages.length,
      pages,
    },
    null,
    2,
  );
}

export function renderSitemapHtmlSection(pages: SitemapPageItem[]): string {
  const cards = pages
    .map(
      (p) => `<div class="panel" style="padding: 1rem; border: 1px solid var(--border); border-radius: 0.65rem; background: var(--surface-alt);">
      <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 0.5rem; margin-bottom: 0.35rem;">
        <h4 style="font-size: 1rem; font-weight: 700;"><a href="${p.path}" style="color: var(--accent); text-decoration: none;">${esc(p.title)}</a></h4>
        <span class="mono" style="font-size: 0.76rem; padding: 0.15rem 0.4rem; border-radius: 4px; background: var(--accent-soft); color: var(--accent);">Priority ${p.priority.toFixed(1)}</span>
      </div>
      <p style="font-size: 0.88rem; color: var(--text-muted); line-height: 1.5; margin-bottom: 0.5rem;">${esc(p.description)}</p>
      <div class="mono" style="font-size: 0.75rem; color: var(--text-muted);">Path: <code>${p.path}</code> &bull; Changefreq: ${p.changefreq}</div>
    </div>`,
    )
    .join('\n');

  return `<section id="sitemap" style="padding: 2.5rem 0;">
  <div class="section-head" style="margin-bottom: 1.5rem;">
    <h2>Multi-Page Sitemap &amp; Architecture Index</h2>
    <p>Complete directory of all generated pages, XML sitemap protocols, and deep links.</p>
  </div>
  <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1rem; margin-bottom: 1.5rem;">
    ${cards}
  </div>
  <div style="display: flex; flex-wrap: wrap; gap: 1rem; align-items: center;">
    <button onclick="navigator.clipboard.writeText(document.getElementById('xml-sitemap-preview').innerText); alert('XML sitemap copied to clipboard!');" class="btn-primary" style="padding: 0.5rem 1rem; font-size: 0.85rem; cursor: pointer;">Copy XML Sitemap</button>
    <a href="./sitemap.xml" download="sitemap.xml" class="btn-primary" style="padding: 0.5rem 1rem; font-size: 0.85rem; text-decoration: none;">Download sitemap.xml</a>
    <a href="./sitemap.json" download="sitemap.json" class="btn-primary" style="padding: 0.5rem 1rem; font-size: 0.85rem; text-decoration: none; background: var(--surface-alt); color: var(--text-main); border: 1px solid var(--border);">Download sitemap.json</a>
  </div>
</section>`;
}

function esc(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
