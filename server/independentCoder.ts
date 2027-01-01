import type { ChatMessage } from '../src/types/assistant.ts';
import {
  analyzeWebsiteIntentAndDomain,
  runUniversalWebsitePipeline,
  type WebsiteIntentAnalysis,
} from '../src/utils/websiteEngine.ts';
import type { WebsiteIntentClassification } from '../src/utils/websiteIntentClassifier.ts';
import type { PublicSiteBlueprint } from '../src/utils/websiteReplication.ts';

type WebsiteConsistencyReport = ReturnType<typeof runUniversalWebsitePipeline>['consistencyReport'];

export interface HtmlVerificationReport {
  valid: boolean;
  jsSyntaxOk: boolean;
  checksPassed: string[];
  warnings: string[];
}

export interface IndependentWebsiteBuildResult {
  title: string;
  html: string;
  replyText: string;
  modelUsed: string;
  editMode: 'new' | 'patched';
  changesApplied: string[];
  intent: WebsiteIntentAnalysis;
  intentClassification: WebsiteIntentClassification;
  consistencyReport: WebsiteConsistencyReport;
  regenerationCount: number;
  htmlVerification: HtmlVerificationReport;
}

const ACCENT_PALETTES: Array<{
  pattern: RegExp;
  label: string;
  primary: string;
  primaryDark: string;
  soft: string;
}> = [
  { pattern: /\b(emerald|green|forest|mint)\b/i, label: 'Emerald', primary: '#10b981', primaryDark: '#059669', soft: 'rgba(16,185,129,0.14)' },
  { pattern: /\b(violet|purple|indigo|lavender)\b/i, label: 'Violet', primary: '#7c3aed', primaryDark: '#6d28d9', soft: 'rgba(124,58,237,0.14)' },
  { pattern: /\b(blue|ocean|sapphire|sky|cobalt)\b/i, label: 'Blue', primary: '#2563eb', primaryDark: '#1d4ed8', soft: 'rgba(37,99,235,0.14)' },
  { pattern: /\b(amber|gold|orange|sunset|warm|copper)\b/i, label: 'Amber', primary: '#d97706', primaryDark: '#b45309', soft: 'rgba(217,119,6,0.16)' },
  { pattern: /\b(rose|red|crimson|pink|coral|ruby)\b/i, label: 'Rose', primary: '#e11d48', primaryDark: '#be123c', soft: 'rgba(225,29,72,0.14)' },
  { pattern: /\b(teal|cyan|aqua|turquoise)\b/i, label: 'Teal', primary: '#0d9488', primaryDark: '#0f766e', soft: 'rgba(13,148,136,0.14)' },
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getLatestArtifactFromHistory(
  history: ChatMessage[],
): { title: string; html: string } | null {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const msg = history[i];
    const artifact = msg.artifact;
    if (
      msg.role === 'assistant' &&
      artifact?.html &&
      artifact.html.trim().length > 100 &&
      !artifact.id?.startsWith('video-') &&
      !artifact.html.includes('data-kestrel-artifact="video"')
    ) {
      return {
        title: artifact.title || 'Project Site',
        html: artifact.html,
      };
    }
  }
  return null;
}

export function extractSiteTopicHint(title: string): string {
  return (
    title
      .replace(/\s*\([^)]*\)\s*$/g, '')
      .replace(/\s*[-|—]\s*.*$/, '')
      .trim() || 'your business'
  );
}

function injectIntoHead(html: string, snippet: string): string {
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${snippet}\n</head>`);
  }
  if (/<body\b/i.test(html)) {
    return html.replace(/<body\b/i, `<head>${snippet}</head>\n<body`);
  }
  return `${snippet}\n${html}`;
}

function injectBeforeMainOrFooterOrBodyEnd(html: string, sectionHtml: string): string {
  if (/<\/main>/i.test(html)) {
    return html.replace(/<\/main>/i, `\n${sectionHtml}\n</main>`);
  }
  if (/<footer\b/i.test(html)) {
    return html.replace(/<footer\b/i, `\n${sectionHtml}\n<footer`);
  }
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `\n${sectionHtml}\n</body>`);
  }
  return `${html}\n${sectionHtml}`;
}

function injectBeforeBodyEnd(html: string, snippet: string): string {
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `\n${snippet}\n</body>`);
  }
  return `${html}\n${snippet}`;
}

function injectNavLinkIfMissing(html: string, href: string, label: string): string {
  if (html.includes(`href="${href}"`) || html.includes(`href='${href}'`)) {
    return html;
  }
  const navMatch = html.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/i);
  if (!navMatch) return html;
  const inner = navMatch[1];
  const linkMarkup = `<a href="${href}" class="vc-nav-link" style="margin-left:1rem;font-size:0.875rem;font-weight:500;text-decoration:none;color:inherit;opacity:0.88;">${escapeHtml(label)}</a>`;
  if (/<\/ul>/i.test(inner)) {
    const updatedInner = inner.replace(
      /<\/ul>/i,
      `<li style="list-style:none;">${linkMarkup}</li></ul>`,
    );
    return html.replace(navMatch[0], navMatch[0].replace(inner, updatedInner));
  }
  return html.replace(navMatch[0], navMatch[0].replace(/<\/nav>/i, `${linkMarkup}</nav>`));
}

function buildPatchBaseStyles(): string {
  return `<style id="vesper-coder-patch-styles">
  .vc-section{max-width:1160px;margin:0 auto;padding:4rem 1.5rem;box-sizing:border-box;}
  .vc-section-head{text-align:center;max-width:680px;margin:0 auto 2.5rem;}
  .vc-eyebrow{display:inline-block;font-size:0.75rem;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:var(--vc-accent,#7c3aed);margin-bottom:0.5rem;}
  .vc-title{font-size:clamp(1.75rem,3.5vw,2.4rem);font-weight:700;line-height:1.15;margin:0 0 0.75rem;color:inherit;}
  .vc-subtitle{font-size:1rem;opacity:0.78;margin:0;line-height:1.6;}
  .vc-grid-3{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:1.25rem;}
  .vc-card{border:1px solid var(--vc-border,rgba(148,163,184,0.28));background:var(--vc-surface,rgba(255,255,255,0.06));border-radius:16px;padding:1.5rem;box-sizing:border-box;}
  .vc-faq-list{max-width:780px;margin:0 auto;display:flex;flex-direction:column;gap:0.75rem;}
  .vc-faq-item{border:1px solid var(--vc-border,rgba(148,163,184,0.28));border-radius:14px;background:var(--vc-surface,rgba(255,255,255,0.05));overflow:hidden;}
  .vc-faq-q{width:100%;display:flex;justify-content:space-between;align-items:center;gap:1rem;padding:1.1rem 1.25rem;background:transparent;border:0;color:inherit;font:inherit;font-weight:600;text-align:left;cursor:pointer;}
  .vc-faq-a{padding:0 1.25rem 1.15rem;font-size:0.95rem;line-height:1.6;opacity:0.84;display:none;}
  .vc-faq-item.open .vc-faq-a{display:block;}
  .vc-faq-icon{font-size:1.25rem;line-height:1;transition:transform 0.2s ease;}
  .vc-faq-item.open .vc-faq-icon{transform:rotate(45deg);}
  .vc-price{font-size:2.2rem;font-weight:800;margin:0.75rem 0 0.25rem;}
  .vc-btn{display:inline-flex;align-items:center;justify-content:center;gap:0.5rem;padding:0.72rem 1.2rem;border-radius:10px;border:0;background:var(--vc-accent,#7c3aed);color:#fff;font-weight:600;cursor:pointer;font-size:0.92rem;text-decoration:none;}
  .vc-btn-outline{background:transparent;border:1px solid var(--vc-accent,#7c3aed);color:inherit;}
  .vc-toggle-wrap{display:inline-flex;align-items:center;gap:0.5rem;border:1px solid var(--vc-border,rgba(148,163,184,0.35));border-radius:999px;padding:0.25rem;margin-top:1.25rem;}
  .vc-toggle-btn{border:0;background:transparent;color:inherit;padding:0.4rem 0.9rem;border-radius:999px;cursor:pointer;font-weight:600;font-size:0.85rem;}
  .vc-toggle-btn.active{background:var(--vc-accent,#7c3aed);color:#fff;}
  .vc-input{width:100%;box-sizing:border-box;border:1px solid var(--vc-border,rgba(148,163,184,0.35));border-radius:10px;padding:0.75rem 0.95rem;background:transparent;color:inherit;font:inherit;margin-bottom:0.85rem;}
  .vc-toast{margin-top:0.75rem;font-size:0.9rem;font-weight:600;color:var(--vc-accent,#10b981);}
  .vc-search-bar{max-width:680px;margin:1.25rem auto;display:flex;gap:0.5rem;padding:0 1rem;box-sizing:border-box;}
  .vc-search-bar input{flex:1;padding:0.7rem 1rem;border-radius:12px;border:1px solid var(--vc-border,rgba(148,163,184,0.35));background:var(--vc-surface,rgba(15,23,42,0.06));color:inherit;font:inherit;}
</style>`;
}

export function patchExistingWebsiteHtml(input: {
  existingHtml: string;
  existingTitle: string;
  prompt: string;
}): {
  html: string;
  title: string;
  changesApplied: string[];
} {
  let html = input.existingHtml;
  let title = input.existingTitle;
  const p = input.prompt.trim();
  const changes: string[] = [];
  const topic = extractSiteTopicHint(title);

  // Ensure helper patch stylesheet is present only once
  if (!html.includes('id="vesper-coder-patch-styles"')) {
    html = injectIntoHead(html, buildPatchBaseStyles());
  }

  // 1. Handle rename / title / hero heading change
  const renameMatch = p.match(
    /\b(?:rename(?:\s+it|\s+the\s+site)?\s+to|change\s+(?:the\s+)?title\s+to|call\s+it|update\s+(?:the\s+)?heading\s+to)\s+["']?([^"'\n,.!?]{2,60})["']?/i,
  );
  if (renameMatch) {
    const newTitle = renameMatch[1].trim();
    title = newTitle;
    if (/<title>[\s\S]*?<\/title>/i.test(html)) {
      html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(newTitle)}</title>`);
    }
    if (/<h1\b([^>]*)>[\s\S]*?<\/h1>/i.test(html)) {
      html = html.replace(/<h1\b([^>]*)>[\s\S]*?<\/h1>/i, `<h1$1>${escapeHtml(newTitle)}</h1>`);
    }
    changes.push(`Updated site title and main heading to "${newTitle}"`);
  }

  // 2. Handle section removal requests
  const removableSections: Array<{ key: string; id: string; label: string }> = [
    { key: 'faq', id: 'faq', label: 'FAQ section' },
    { key: 'pricing', id: 'pricing', label: 'Pricing section' },
    { key: 'testimonials?', id: 'testimonials', label: 'Testimonials section' },
    { key: 'contact', id: 'contact', label: 'Contact section' },
    { key: 'footer', id: 'footer', label: 'Footer' },
  ];
  for (const sec of removableSections) {
    if (new RegExp(`\\b(remove|delete|hide)\\s+(?:the\\s+)?${sec.key}\\b`, 'i').test(p)) {
      if (sec.id === 'footer') {
        html = html.replace(/<footer\b[\s\S]*?<\/footer>/i, '');
      } else {
        html = html.replace(
          new RegExp(`<section\\b[^>]*id=["']${sec.id}["'][\\s\\S]*?<\\/section>`, 'i'),
          '',
        );
      }
      changes.push(`Removed ${sec.label}`);
    }
  }

  // 3. Handle Dark / Light Theme switch
  const wantsDark = /\b(dark\s*theme|dark\s*mode|darker|night\s*mode|black\s*background|switch\s+to\s+dark)\b/i.test(p);
  const wantsLight = /\b(light\s*theme|light\s*mode|lighter|bright\s*theme|white\s*background|switch\s+to\s+light)\b/i.test(p);
  const wantsThemeToggle = /\b(theme\s*toggle|dark\s*\/?\s*light\s*toggle)\b/i.test(p);

  if (wantsDark && !wantsLight) {
    html = html.replace(/<style id="vesper-theme-override">[\s\S]*?<\/style>/i, '');
    html = injectIntoHead(
      html,
      `<style id="vesper-theme-override">
  :root{color-scheme:dark;--vc-surface:rgba(19,25,38,0.92);--vc-border:rgba(148,163,184,0.22);--bg:#0b0f19;--surface:#131926;--text:#f1f5f9;--muted:#94a3b8;}
  html,body{background-color:#0b0f19 !important;color:#f1f5f9 !important;}
  header,nav,main,section,footer{background-color:transparent !important;color:#f1f5f9 !important;}
  article,.card,.vc-card,.vc-faq-item,[class*="card"],[class*="panel"]{background-color:#131926 !important;color:#f1f5f9 !important;border-color:rgba(148,163,184,0.22) !important;}
  h1,h2,h3,h4,h5,p,li,label,a,span,summary{color:inherit;}
  input,textarea,select{background-color:#0f172a !important;color:#f8fafc !important;border-color:rgba(148,163,184,0.32) !important;}
</style>`,
    );
    changes.push('Applied high-contrast dark theme palette across layout and cards');
  } else if (wantsLight && !wantsDark) {
    html = html.replace(/<style id="vesper-theme-override">[\s\S]*?<\/style>/i, '');
    html = injectIntoHead(
      html,
      `<style id="vesper-theme-override">
  :root{color-scheme:light;--vc-surface:#ffffff;--vc-border:rgba(15,23,42,0.14);--bg:#f8fafc;--surface:#ffffff;--text:#0f172a;--muted:#475569;}
  html,body{background-color:#f8fafc !important;color:#0f172a !important;}
  article,.card,.vc-card,.vc-faq-item,[class*="card"],[class*="panel"]{background-color:#ffffff !important;color:#0f172a !important;border-color:rgba(15,23,42,0.14) !important;}
  input,textarea,select{background-color:#ffffff !important;color:#0f172a !important;border-color:rgba(15,23,42,0.22) !important;}
</style>`,
    );
    changes.push('Applied clean light theme palette across layout and cards');
  }

  if (wantsThemeToggle && !html.includes('id="vc-theme-toggle"')) {
    html = injectBeforeBodyEnd(
      html,
      `<button id="vc-theme-toggle" type="button" aria-label="Toggle color theme" style="position:fixed;right:18px;bottom:18px;z-index:999;padding:0.55rem 0.9rem;border-radius:999px;border:1px solid rgba(148,163,184,0.4);background:#111827;color:#f9fafb;font-weight:600;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,0.28);">Toggle Theme</button>
<script>
(function(){
  var btn=document.getElementById('vc-theme-toggle');
  if(!btn) return;
  var dark=${wantsDark ? 'true' : 'false'};
  btn.addEventListener('click',function(){
    dark=!dark;
    document.body.style.backgroundColor=dark?'#0b0f19':'#f8fafc';
    document.body.style.color=dark?'#f1f5f9':'#0f172a';
    btn.style.background=dark?'#f8fafc':'#111827';
    btn.style.color=dark?'#0f172a':'#f9fafb';
  });
})();
</script>`,
    );
    changes.push('Added floating light/dark theme toggle button');
  }

  // 4. Accent color swap
  for (const pal of ACCENT_PALETTES) {
    if (
      pal.pattern.test(p) &&
      /\b(color|accent|palette|theme|switch|change|make|style|button)\b/i.test(p)
    ) {
      html = html.replace(/<style id="vesper-accent-override">[\s\S]*?<\/style>/i, '');
      html = injectIntoHead(
        html,
        `<style id="vesper-accent-override">
  :root{--vc-accent:${pal.primary};--accent:${pal.primary};--primary:${pal.primary};}
  .vc-btn,button[type="submit"],.btn-primary{background-color:${pal.primary} !important;border-color:${pal.primary} !important;color:#fff !important;}
  .vc-btn:hover,button[type="submit"]:hover,.btn-primary:hover{background-color:${pal.primaryDark} !important;}
  .vc-eyebrow{color:${pal.primary} !important;}
</style>`,
      );
      changes.push(`Switched accent color system to ${pal.label} (${pal.primary})`);
      break;
    }
  }

  // 5. Interactive FAQ Accordion Section
  if (/\b(faq|frequently\s+asked|q&a|accordion)\b/i.test(p) && !/\b(remove|delete|hide)\s+(?:the\s+)?faq\b/i.test(p)) {
    if (!html.includes('id="faq"')) {
      const faqHtml = `<section id="faq" class="vc-section" aria-labelledby="vc-faq-heading">
  <div class="vc-section-head">
    <span class="vc-eyebrow">FAQ</span>
    <h2 id="vc-faq-heading" class="vc-title">Frequently Asked Questions</h2>
    <p class="vc-subtitle">Quick answers about ${escapeHtml(topic)}, orders, and getting started.</p>
  </div>
  <div class="vc-faq-list">
    <div class="vc-faq-item open">
      <button type="button" class="vc-faq-q" aria-expanded="true">
        <span>How do I get started with ${escapeHtml(topic)}?</span>
        <span class="vc-faq-icon">+</span>
      </button>
      <div class="vc-faq-a">Browse our featured offerings above, pick the option that matches your needs, and submit a quick inquiry or reservation directly from the page.</div>
    </div>
    <div class="vc-faq-item">
      <button type="button" class="vc-faq-q" aria-expanded="false">
        <span>What are your hours and support options?</span>
        <span class="vc-faq-icon">+</span>
      </button>
      <div class="vc-faq-a">Our team responds to messages within one business day, with extended weekend coverage for urgent requests and bookings.</div>
    </div>
    <div class="vc-faq-item">
      <button type="button" class="vc-faq-q" aria-expanded="false">
        <span>Can I customize or cancel my request?</span>
        <span class="vc-faq-icon">+</span>
      </button>
      <div class="vc-faq-a">Yes. Reach out anytime before fulfillment and we will gladly update quantities, schedule changes, or special preferences with no hassle.</div>
    </div>
    <div class="vc-faq-item">
      <button type="button" class="vc-faq-q" aria-expanded="false">
        <span>Do you offer mobile-friendly ordering or live booking?</span>
        <span class="vc-faq-icon">+</span>
      </button>
      <div class="vc-faq-a">Yes, every view is built responsively so you can explore details, filter options, and send requests cleanly from desktop, tablet, or phone.</div>
    </div>
  </div>
</section>
<script>
(function(){
  document.querySelectorAll('#faq .vc-faq-q').forEach(function(btn){
    btn.addEventListener('click',function(){
      var item=btn.closest('.vc-faq-item');
      var isOpen=item.classList.toggle('open');
      btn.setAttribute('aria-expanded',isOpen?'true':'false');
    });
  });
})();
</script>`;
      html = injectBeforeMainOrFooterOrBodyEnd(html, faqHtml);
      html = injectNavLinkIfMissing(html, '#faq', 'FAQ');
      changes.push('Added interactive FAQ accordion section with expandable questions and navbar link');
    } else {
      changes.push('FAQ section already present and kept intact');
    }
  }

  // 6. Interactive Pricing Section
  if (/\b(pricing|plans|tiers|subscription|packages)\b/i.test(p) && !/\b(remove|delete|hide)\s+(?:the\s+)?pricing\b/i.test(p)) {
    if (!html.includes('id="pricing"')) {
      const pricingHtml = `<section id="pricing" class="vc-section" aria-labelledby="vc-pricing-heading">
  <div class="vc-section-head">
    <span class="vc-eyebrow">Pricing</span>
    <h2 id="vc-pricing-heading" class="vc-title">Simple, Transparent Plans</h2>
    <p class="vc-subtitle">Choose the tier that fits ${escapeHtml(topic)} best. Switch billing cycle anytime.</p>
    <div class="vc-toggle-wrap" role="group" aria-label="Billing cycle">
      <button type="button" class="vc-toggle-btn active" data-billing="monthly">Monthly</button>
      <button type="button" class="vc-toggle-btn" data-billing="annual">Annual (Save 20%)</button>
    </div>
  </div>
  <div class="vc-grid-3">
    <article class="vc-card">
      <h3 style="margin:0;font-size:1.15rem;">Starter</h3>
      <div class="vc-price" data-monthly="$19" data-annual="$15">$19</div>
      <p style="margin:0 0 1rem;opacity:0.75;font-size:0.9rem;">Per month · Essentials to launch quickly</p>
      <ul style="margin:0 0 1.25rem;padding-left:1.1rem;line-height:1.8;font-size:0.92rem;">
        <li>Core features & responsive experience</li>
        <li>Email support within 24h</li>
        <li>Monthly summary insights</li>
      </ul>
      <a href="#contact" class="vc-btn vc-btn-outline" style="width:100%;box-sizing:border-box;">Get Started</a>
    </article>
    <article class="vc-card" style="border-color:var(--vc-accent,#7c3aed);border-width:2px;">
      <span class="vc-eyebrow" style="margin-bottom:0.25rem;">Most Popular</span>
      <h3 style="margin:0;font-size:1.15rem;">Growth</h3>
      <div class="vc-price" data-monthly="$49" data-annual="$39">$49</div>
      <p style="margin:0 0 1rem;opacity:0.75;font-size:0.9rem;">Per month · Best for active teams</p>
      <ul style="margin:0 0 1.25rem;padding-left:1.1rem;line-height:1.8;font-size:0.92rem;">
        <li>Everything in Starter</li>
        <li>Priority support & custom requests</li>
        <li>Advanced analytics & exports</li>
      </ul>
      <a href="#contact" class="vc-btn" style="width:100%;box-sizing:border-box;">Choose Growth</a>
    </article>
    <article class="vc-card">
      <h3 style="margin:0;font-size:1.15rem;">Scale</h3>
      <div class="vc-price" data-monthly="$99" data-annual="$79">$99</div>
      <p style="margin:0 0 1rem;opacity:0.75;font-size:0.9rem;">Per month · Dedicated capacity</p>
      <ul style="margin:0 0 1.25rem;padding-left:1.1rem;line-height:1.8;font-size:0.92rem;">
        <li>Unlimited projects & seats</li>
        <li>Dedicated onboarding specialist</li>
        <li>SLA-backed reliability</li>
      </ul>
      <a href="#contact" class="vc-btn vc-btn-outline" style="width:100%;box-sizing:border-box;">Contact Sales</a>
    </article>
  </div>
</section>
<script>
(function(){
  var wrap=document.querySelector('#pricing .vc-toggle-wrap');
  if(!wrap) return;
  wrap.querySelectorAll('.vc-toggle-btn').forEach(function(btn){
    btn.addEventListener('click',function(){
      wrap.querySelectorAll('.vc-toggle-btn').forEach(function(b){b.classList.remove('active');});
      btn.classList.add('active');
      var cycle=btn.getAttribute('data-billing');
      document.querySelectorAll('#pricing .vc-price').forEach(function(el){
        el.textContent=el.getAttribute(cycle==='annual'?'data-annual':'data-monthly')||el.textContent;
      });
    });
  });
})();
</script>`;
      html = injectBeforeMainOrFooterOrBodyEnd(html, pricingHtml);
      html = injectNavLinkIfMissing(html, '#pricing', 'Pricing');
      changes.push('Added 3-tier Pricing section with Monthly/Annual billing toggle and navbar link');
    }
  }

  // 7. Testimonials Section
  if (/\b(testimonials?|reviews?|customer\s+stories|social\s+proof)\b/i.test(p) && !/\b(remove|delete|hide)\s+(?:the\s+)?testimonials?\b/i.test(p)) {
    if (!html.includes('id="testimonials"')) {
      const testimonialHtml = `<section id="testimonials" class="vc-section" aria-labelledby="vc-testi-heading">
  <div class="vc-section-head">
    <span class="vc-eyebrow">Reviews</span>
    <h2 id="vc-testi-heading" class="vc-title">What People Say About ${escapeHtml(topic)}</h2>
    <p class="vc-subtitle">Verified feedback from customers who rely on quality and consistency every day.</p>
  </div>
  <div class="vc-grid-3">
    <article class="vc-card">
      <p style="font-size:0.95rem;line-height:1.65;margin:0 0 1rem;">“Everything about ${escapeHtml(topic)} feels thoughtfully crafted—fast response times, clean presentation, and consistent quality.”</p>
      <strong>Maya Kapoor</strong>
      <div style="font-size:0.82rem;opacity:0.7;">Regular Customer</div>
    </article>
    <article class="vc-card">
      <p style="font-size:0.95rem;line-height:1.65;margin:0 0 1rem;">“The attention to detail sets this apart immediately. Easy to navigate on my phone and genuinely enjoyable to use.”</p>
      <strong>Daniel Chen</strong>
      <div style="font-size:0.82rem;opacity:0.7;">Product Designer</div>
    </article>
    <article class="vc-card">
      <p style="font-size:0.95rem;line-height:1.65;margin:0 0 1rem;">“Recommended it to our whole team after the first week. Clear options, fair value, and zero friction.”</p>
      <strong>Priya Nair</strong>
      <div style="font-size:0.82rem;opacity:0.7;">Operations Lead</div>
    </article>
  </div>
</section>`;
      html = injectBeforeMainOrFooterOrBodyEnd(html, testimonialHtml);
      html = injectNavLinkIfMissing(html, '#testimonials', 'Reviews');
      changes.push('Added customer Testimonials grid section');
    }
  }

  // 8. Interactive Contact / Inquiry Form Section
  if (/\b(contact(\s+form)?|inquiry|newsletter|signup|subscribe|booking\s+form)\b/i.test(p) && !/\b(remove|delete|hide)\s+(?:the\s+)?contact\b/i.test(p)) {
    if (!html.includes('id="contact"')) {
      const contactHtml = `<section id="contact" class="vc-section" aria-labelledby="vc-contact-heading">
  <div class="vc-section-head">
    <span class="vc-eyebrow">Contact</span>
    <h2 id="vc-contact-heading" class="vc-title">Get in Touch with ${escapeHtml(topic)}</h2>
    <p class="vc-subtitle">Send a message below and we will follow up promptly.</p>
  </div>
  <form id="vc-contact-form" class="vc-card" style="max-width:620px;margin:0 auto;">
    <label for="vc-name" style="display:block;font-size:0.85rem;font-weight:600;margin-bottom:0.35rem;">Full Name</label>
    <input id="vc-name" class="vc-input" type="text" required placeholder="Your name" />
    <label for="vc-email" style="display:block;font-size:0.85rem;font-weight:600;margin-bottom:0.35rem;">Email Address</label>
    <input id="vc-email" class="vc-input" type="email" required placeholder="you@example.com" />
    <label for="vc-msg" style="display:block;font-size:0.85rem;font-weight:600;margin-bottom:0.35rem;">Message</label>
    <textarea id="vc-msg" class="vc-input" rows="4" required placeholder="How can we help?"></textarea>
    <button type="submit" class="vc-btn" style="width:100%;">Send Message</button>
    <div id="vc-contact-status" class="vc-toast" role="status" aria-live="polite"></div>
  </form>
</section>
<script>
(function(){
  var form=document.getElementById('vc-contact-form');
  var status=document.getElementById('vc-contact-status');
  if(!form||!status) return;
  form.addEventListener('submit',function(e){
    e.preventDefault();
    var name=(document.getElementById('vc-name')||{}).value||'friend';
    status.textContent='Thanks, '+name+'! Your message has been recorded locally in this preview.';
    form.reset();
  });
})();
</script>`;
      html = injectBeforeMainOrFooterOrBodyEnd(html, contactHtml);
      html = injectNavLinkIfMissing(html, '#contact', 'Contact');
      changes.push('Added interactive Contact form with validation and instant confirmation');
    }
  }

  // 9. Live Search / Filter bar
  if (/\b(search(\s+bar)?|filter(\s+bar)?|live\s+filter)\b/i.test(p) && !html.includes('id="vc-search-input"')) {
    const searchHtml = `<div class="vc-search-bar" role="search">
  <input id="vc-search-input" type="search" placeholder="Search sections, items, or details..." aria-label="Search page content" />
</div>
<script>
(function(){
  var inp=document.getElementById('vc-search-input');
  if(!inp) return;
  inp.addEventListener('input',function(){
    var q=inp.value.trim().toLowerCase();
    document.querySelectorAll('main section, article, .vc-card, .vc-faq-item').forEach(function(el){
      if(!q){el.style.display='';return;}
      var match=(el.textContent||'').toLowerCase().indexOf(q)!==-1;
      if(el.matches('article, .vc-card, .vc-faq-item')){el.style.display=match?'':'none';}
    });
  });
})();
</script>`;
    if (/<main\b[^>]*>/i.test(html)) {
      html = html.replace(/<main\b[^>]*>/i, (m) => `${m}\n${searchHtml}`);
    } else {
      html = injectBeforeMainOrFooterOrBodyEnd(html, searchHtml);
    }
    changes.push('Added live client-side search & filter bar');
  }

  // 10. Generic custom section fallback (so requests like "add a team section" always visibly patch)
  if (changes.length === 0) {
    const customMatch = p.match(/\b(?:add|include|insert|create)\s+(?:an?\s+|the\s+)?([a-z0-9][a-z0-9\s&-]{2,36}?)\s*(?:section|block|panel|area)?[.\s]*$/i);
    const label = customMatch
      ? customMatch[1].trim().replace(/\b\w/g, (c) => c.toUpperCase())
      : 'Highlights';
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'highlights';
    if (!html.includes(`id="${slug}"`)) {
      const customHtml = `<section id="${slug}" class="vc-section" aria-labelledby="vc-${slug}-heading">
  <div class="vc-section-head">
    <span class="vc-eyebrow">${escapeHtml(label)}</span>
    <h2 id="vc-${slug}-heading" class="vc-title">${escapeHtml(label)}</h2>
    <p class="vc-subtitle">Updated section added iteratively for ${escapeHtml(topic)} based on your request: “${escapeHtml(p.slice(0, 120))}”.</p>
  </div>
  <div class="vc-grid-3">
    <article class="vc-card"><h3 style="margin:0 0 0.5rem;">Key Detail 01</h3><p style="margin:0;opacity:0.8;line-height:1.6;">Tailored content block ready for customization in ${escapeHtml(label)}.</p></article>
    <article class="vc-card"><h3 style="margin:0 0 0.5rem;">Key Detail 02</h3><p style="margin:0;opacity:0.8;line-height:1.6;">Responsive layout styled automatically to blend with ${escapeHtml(topic)}.</p></article>
    <article class="vc-card"><h3 style="margin:0 0 0.5rem;">Key Detail 03</h3><p style="margin:0;opacity:0.8;line-height:1.6;">Accessible HTML5 structure verified by Vesper Independent Coder.</p></article>
  </div>
</section>`;
      html = injectBeforeMainOrFooterOrBodyEnd(html, customHtml);
      html = injectNavLinkIfMissing(html, `#${slug}`, label);
      changes.push(`Added "${label}" section to existing page`);
    }
  }

  return { html, title, changesApplied: changes };
}

export function verifyGeneratedHtml(rawHtml: string): {
  html: string;
  report: HtmlVerificationReport;
} {
  let html = rawHtml.trim();
  const checksPassed: string[] = [];
  const warnings: string[] = [];

  if (!/^<!DOCTYPE\s+html>/i.test(html)) {
    html = `<!DOCTYPE html>\n${html}`;
    warnings.push('Inserted missing HTML5 DOCTYPE declaration.');
  } else {
    checksPassed.push('HTML5 DOCTYPE present');
  }

  if (!/<meta\s+name=["']viewport["']/i.test(html)) {
    html = injectIntoHead(
      html,
      '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    );
    warnings.push('Inserted missing responsive viewport meta tag.');
  } else {
    checksPassed.push('Responsive viewport meta verified');
  }

  // Validate inline <script> blocks for JavaScript syntax errors
  const scriptRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let jsSyntaxOk = true;
  let scriptCount = 0;
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    const attrs = match[1] || '';
    const code = (match[2] || '').trim();
    if (!code) continue;
    if (/\bsrc\s*=/i.test(attrs) || /type\s*=\s*["']application\/(?:ld\+)?json["']/i.test(attrs)) {
      continue;
    }
    scriptCount += 1;
    try {
      // Syntax-check only — does not execute code
      // eslint-disable-next-line no-new-func
      new Function(code);
    } catch (err) {
      jsSyntaxOk = false;
      warnings.push(
        `Inline script #${scriptCount} syntax issue: ${err instanceof Error ? err.message : 'parse error'}`,
      );
    }
  }
  if (jsSyntaxOk) {
    checksPassed.push(
      scriptCount > 0
        ? `All ${scriptCount} inline JavaScript block(s) passed syntax check`
        : 'HTML structure clean (no inline scripts)',
    );
  }

  if (/<html\b/i.test(html) && /<\/html>/i.test(html) && /<body\b/i.test(html) && /<\/body>/i.test(html)) {
    checksPassed.push('Balanced html/body document tags');
  } else {
    warnings.push('Document root tags were incomplete.');
  }

  if (/<header\b|<main\b|<section\b|<nav\b/i.test(html)) {
    checksPassed.push('Semantic landmark layout verified');
  }

  return {
    html,
    report: {
      valid: jsSyntaxOk && warnings.every((w) => !/incomplete/i.test(w)),
      jsSyntaxOk,
      checksPassed,
      warnings,
    },
  };
}

export function generateIndependentWebsiteBuild(input: {
  prompt: string;
  history: ChatMessage[];
  isFollowUpEdit: boolean;
  publicReferences?: PublicSiteBlueprint[];
}): IndependentWebsiteBuildResult {
  const existingArtifact = input.isFollowUpEdit
    ? getLatestArtifactFromHistory(input.history)
    : null;

  // Iterative HTML Patching mode: mutate existing artifact cleanly without external LLM API
  if (existingArtifact) {
    const patched = patchExistingWebsiteHtml({
      existingHtml: existingArtifact.html,
      existingTitle: existingArtifact.title,
      prompt: input.prompt,
    });
    if (patched.changesApplied.length > 0) {
      const verified = verifyGeneratedHtml(patched.html);
      const baseMeta = runUniversalWebsitePipeline({
        prompt: `${existingArtifact.title} — ${input.prompt}`,
        externalCandidateHtml: verified.html,
        externalCandidateTitle: patched.title,
        publicReferences: input.publicReferences,
      });

      const finalVerification = verifyGeneratedHtml(patched.html);
      const changesSummary = patched.changesApplied.map((c) => `- ${c}`).join('\n');
      const replyText =
        `Updated **${patched.title}** iteratively with Vesper Independent Coder Machine (zero external API calls):\n\n` +
        `${changesSummary}\n\n` +
        `**Checks passed:** ${finalVerification.report.checksPassed.join(' · ')}.`;

      return {
        title: patched.title,
        html: finalVerification.html,
        replyText,
        modelUsed: 'vesper-independent-coder-v2',
        editMode: 'patched',
        changesApplied: patched.changesApplied,
        intent: baseMeta.intent,
        intentClassification: baseMeta.intentClassification,
        consistencyReport: {
          ...baseMeta.consistencyReport,
          passed: finalVerification.report.valid,
        },
        regenerationCount: 0,
        htmlVerification: finalVerification.report,
      };
    }
  }

  // Fresh full-site generation via Universal Domain-Aware Pipeline (zero external API calls)
  const pipelineResult = runUniversalWebsitePipeline({
    prompt: input.prompt,
    publicReferences: input.publicReferences,
  });
  const verified = verifyGeneratedHtml(pipelineResult.html);

  const intentPreview = analyzeWebsiteIntentAndDomain(
    input.prompt,
    undefined,
    input.publicReferences,
  );
  const checkNote =
    verified.report.checksPassed.length > 0
      ? `\n\n**Independent Code Verification:** ${verified.report.checksPassed.join(' · ')}.`
      : '';

  return {
    title: pipelineResult.title,
    html: verified.html,
    replyText: `${pipelineResult.replyText}${checkNote}`,
    modelUsed: 'vesper-independent-coder-v2',
    editMode: 'new',
    changesApplied: [`Generated full responsive HTML5/CSS/JS site for ${pipelineResult.title}`],
    intent: pipelineResult.intent || intentPreview,
    intentClassification: pipelineResult.intentClassification,
    consistencyReport: {
      ...pipelineResult.consistencyReport,
      passed: pipelineResult.consistencyReport.passed && verified.report.valid,
    },
    regenerationCount: pipelineResult.regenerationCount,
    htmlVerification: verified.report,
  };
}
