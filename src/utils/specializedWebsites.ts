import type {
  DomainVisualIdentity,
  WebsiteArchitecturePlan,
  WebsiteIntentAnalysis,
} from './websiteEngine.ts';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildPortfolioWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  plan: WebsiteArchitecturePlan,
  intent: WebsiteIntentAnalysis,
): string {
  const safeTitle = escapeHtml(title);
  const q = intent.rawPrompt.toLowerCase();
  let roleHeadline = 'Full-Stack Systems Engineer &amp; Autonomous AI Architect';
  let roleLead =
    'I build resilient distributed systems, real-time web applications, and autonomous agents engineered for reliability and sub-millisecond responsiveness.';
  let roleTitleSuffix = 'Software Engineer &amp; Systems Architect';
  let focusTitle = 'Core Engineering Focus';
  let focusItems = [
    'TypeScript',
    'PostgreSQL &amp; SQLite',
    'WebSockets &amp; Realtime',
    'LLM Tool Calling',
    'Docker &amp; Linux',
    'Tailwind CSS',
  ];

  if (/\b(photographer|photography|photojournalist|portrait)\b/i.test(q)) {
    roleHeadline = 'Editorial &amp; Portrait Photographer';
    roleLead =
      'Capturing quiet light, honest human stories, and architectural geometry across weddings, travel commissions, and commercial campaigns.';
    roleTitleSuffix = 'Photography Portfolio';
    focusTitle = 'Camera Craft &amp; Specialties';
    focusItems = ['Editorial Portraits', 'Architectural Light', 'Medium Format Film', 'Color Grading', 'Commercial Campaigns', 'Print Editions'];
  } else if (/\b(ui\/ux|ux designer|graphic designer|product designer|designer|illustrator)\b/i.test(q)) {
    roleHeadline = 'Product Designer &amp; Visual Systems Craftsperson';
    roleLead =
      'Turning complex workflows into calm, high-clarity interfaces, accessible design systems, and memorable brand identities.';
    roleTitleSuffix = 'Design Portfolio';
    focusTitle = 'Design Disciplines';
    focusItems = ['Design Systems', 'Figma Prototyping', 'Brand Identity', 'Interaction Design', 'Typography', 'User Research'];
  } else if (/\b(video editor|filmmaker|cinematographer|motion designer|animator)\b/i.test(q)) {
    roleHeadline = 'Filmmaker, Motion Designer &amp; Editor';
    roleLead =
      'Shaping rhythm, sound design, and cinematic pacing for documentary shorts, product launches, and brand films.';
    roleTitleSuffix = 'Film &amp; Motion Portfolio';
    focusTitle = 'Production Capabilities';
    focusItems = ['Editorial Cuts', 'Color Grading', 'Motion Graphics', 'Sound Mixing', 'Title Design', '4K Delivery'];
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — ${roleTitleSuffix}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      background: ${v.bg};
      color: ${v.textMain};
      font-family: ${v.bodyFont};
      -webkit-font-smoothing: antialiased;
      line-height: 1.65;
    }
    h1, h2, h3, .brand { font-family: ${v.displayFont}; }
    .mono { font-family: ${v.monoFont}; }
    header {
      position: sticky;
      top: 0;
      z-index: 30;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1.5rem;
      padding: 1rem 2rem;
      background: ${v.surface};
      border-bottom: 1px solid ${v.border};
    }
    .brand {
      font-weight: 700;
      font-size: 1.05rem;
      color: ${v.textMain};
      text-decoration: none;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      white-space: nowrap;
      flex-shrink: 0;
      max-width: 65%;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .status-dot {
      width: 8px;
      height: 8px;
      flex-shrink: 0;
      background: #10b981;
      border-radius: 9999px;
      box-shadow: 0 0 10px #10b981;
    }
    nav { display: flex; flex-wrap: wrap; gap: 1.25rem; font-size: 0.9rem; }
    nav a {
      color: ${v.textMuted};
      text-decoration: none;
      font-weight: 500;
      white-space: nowrap;
      transition: color 150ms ease;
    }
    nav a:hover { color: ${v.accent}; }
    .btn-primary {
      background: ${v.accent};
      color: ${v.accentContrast};
      padding: 0.55rem 1.15rem;
      border-radius: 0.5rem;
      font-weight: 600;
      font-size: 0.88rem;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.4rem;
      white-space: nowrap;
      flex-shrink: 0;
      transition: opacity 150ms ease;
    }
    .btn-primary:hover { opacity: 0.9; }
    .btn-secondary {
      background: ${v.surfaceAlt};
      border: 1px solid ${v.border};
      color: ${v.textMain};
      padding: 0.55rem 1.15rem;
      border-radius: 0.5rem;
      font-weight: 600;
      font-size: 0.88rem;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.4rem;
      white-space: nowrap;
      flex-shrink: 0;
      transition: all 150ms ease;
    }
    .btn-secondary:hover { border-color: ${v.accent}; color: ${v.accent}; }
    main {
      flex: 1;
      width: 100%;
      max-width: 1100px;
      margin: 0 auto;
      padding: 2.5rem 1.5rem 4rem;
      display: flex;
      flex-direction: column;
      gap: 3.5rem;
    }
    main > section { width: 100%; min-width: 0; }
    .hero {
      display: grid;
      grid-template-columns: 1.2fr 0.8fr;
      gap: 2.5rem;
      align-items: center;
    }
    .hero > * { min-width: 0; }
    .kicker {
      font-family: ${v.monoFont};
      font-size: 0.85rem;
      color: ${v.accent};
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin-bottom: 0.5rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    h1 {
      font-size: clamp(2.2rem, 4vw, 3.2rem);
      font-weight: 800;
      line-height: 1.15;
      letter-spacing: -0.03em;
      margin-bottom: 1rem;
    }
    .hero-lead {
      font-size: 1.1rem;
      color: ${v.textMuted};
      margin-bottom: 1.75rem;
      max-width: 540px;
    }
    .hero-actions { display: flex; flex-wrap: wrap; gap: 0.85rem; margin-bottom: 2rem; }
    .stat-row {
      display: flex;
      flex-wrap: wrap;
      gap: 1.5rem 2rem;
      padding-top: 1.25rem;
      border-top: 1px solid ${v.border};
    }
    .stat-item h4 { font-family: ${v.monoFont}; font-size: 1.6rem; color: ${v.textMain}; }
    .stat-item p { font-size: 0.82rem; color: ${v.textMuted}; }
    .hero-card {
      background: ${v.surface};
      border: 1px solid ${v.border};
      border-radius: 1rem;
      padding: 1.75rem;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
    }
    .hero-card h3 { font-size: 1.1rem; margin-bottom: 1rem; color: ${v.textMain}; }
    .pill-list { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .pill {
      background: ${v.surfaceAlt};
      border: 1px solid ${v.border};
      color: ${v.textMain};
      padding: 0.35rem 0.75rem;
      border-radius: 9999px;
      font-size: 0.82rem;
      font-weight: 500;
    }
    .section-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      flex-wrap: wrap;
      gap: 1rem;
      margin-bottom: 1.75rem;
    }
    .section-head h2 { font-size: 1.85rem; font-weight: 700; letter-spacing: -0.02em; }
    .filter-tabs { display: flex; gap: 0.5rem; flex-wrap: wrap; }
    .filter-tab {
      background: ${v.surface};
      border: 1px solid ${v.border};
      color: ${v.textMuted};
      padding: 0.4rem 0.85rem;
      border-radius: 0.5rem;
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 150ms ease;
    }
    .filter-tab.active {
      background: ${v.accent};
      color: ${v.accentContrast};
      border-color: ${v.accent};
    }
    .project-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr));
      gap: 1.5rem;
    }
    .project-card {
      background: ${v.surface};
      border: 1px solid ${v.border};
      border-radius: 0.85rem;
      padding: 1.5rem;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      transition: transform 150ms ease, border-color 150ms ease;
    }
    .project-card:hover {
      transform: translateY(-3px);
      border-color: ${v.accent};
    }
    .project-tag {
      font-family: ${v.monoFont};
      font-size: 0.75rem;
      color: ${v.accent};
      text-transform: uppercase;
      margin-bottom: 0.5rem;
      font-weight: 600;
    }
    .project-title { font-size: 1.25rem; font-weight: 700; margin-bottom: 0.6rem; }
    .project-desc { font-size: 0.9rem; color: ${v.textMuted}; margin-bottom: 1.25rem; flex: 1; }
    .project-tech { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 1.25rem; }
    .tech-chip {
      background: ${v.surfaceAlt};
      color: ${v.textMuted};
      padding: 0.2rem 0.5rem;
      border-radius: 0.35rem;
      font-size: 0.75rem;
      font-family: ${v.monoFont};
    }
    .project-actions { display: flex; gap: 0.75rem; }
    .skills-matrix {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 1.5rem;
    }
    .skill-category {
      background: ${v.surface};
      border: 1px solid ${v.border};
      border-radius: 0.75rem;
      padding: 1.25rem;
    }
    .skill-category h3 { font-size: 1.05rem; margin-bottom: 1rem; color: ${v.accent}; }
    .skill-bars { display: grid; gap: 0.75rem; }
    .skill-bar-row { display: flex; flex-direction: column; gap: 0.3rem; }
    .skill-label-row { display: flex; justify-content: space-between; font-size: 0.82rem; }
    .bar-bg { width: 100%; height: 6px; background: ${v.surfaceAlt}; border-radius: 9999px; overflow: hidden; }
    .bar-fill { height: 100%; background: ${v.accent}; border-radius: 9999px; }
    .timeline {
      display: grid;
      gap: 1.25rem;
      position: relative;
      padding-left: 1.5rem;
      border-left: 2px solid ${v.border};
    }
    .timeline-node { position: relative; }
    .timeline-node::before {
      content: '';
      position: absolute;
      left: -1.95rem;
      top: 0.3rem;
      width: 12px;
      height: 12px;
      border-radius: 9999px;
      background: ${v.accent};
      border: 2px solid ${v.bg};
    }
    .timeline-date { font-family: ${v.monoFont}; font-size: 0.8rem; color: ${v.accent}; margin-bottom: 0.2rem; }
    .timeline-role { font-size: 1.05rem; font-weight: 700; }
    .timeline-company { font-size: 0.9rem; color: ${v.textMuted}; margin-bottom: 0.5rem; }
    .contact-form {
      background: ${v.surface};
      border: 1px solid ${v.border};
      border-radius: 1rem;
      padding: 2rem;
      display: grid;
      gap: 1.25rem;
      max-width: 680px;
    }
    .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
    .form-group { display: flex; flex-direction: column; gap: 0.4rem; }
    .form-group label { font-size: 0.85rem; font-weight: 600; color: ${v.textMain}; }
    input, textarea, select {
      background: ${v.surfaceAlt};
      border: 1px solid ${v.border};
      color: ${v.textMain};
      padding: 0.7rem 0.9rem;
      border-radius: 0.5rem;
      font-family: inherit;
      font-size: 0.92rem;
      outline: none;
      transition: border-color 150ms ease;
    }
    input:focus, textarea:focus, select:focus { border-color: ${v.accent}; }
    footer {
      border-top: 1px solid ${v.border};
      background: ${v.surface};
      padding: 2rem;
      text-align: center;
      color: ${v.textMuted};
      font-size: 0.88rem;
    }
    @media (max-width: 780px) {
      header { padding: 0.75rem 1rem; gap: 0.75rem; }
      nav { display: none; }
      .hero { grid-template-columns: 1fr; }
      .form-row { grid-template-columns: 1fr; }
      .stat-row { flex-wrap: wrap; gap: 1.25rem; }
    }
  </style>
</head>
<body data-vesper-layout="portfolio_showcase">
  <header>
    <a href="#hero" class="brand">
      <div class="status-dot"></div>
      ${safeTitle}
    </a>
    <nav>${navHtml}</nav>
    <a href="#contact" class="btn-primary">Hire / Inquire</a>
  </header>

  <main>
    <section class="hero" id="hero">
      <div>
        <div class="kicker">Available for Contracts &amp; High-Impact Systems</div>
        <h1>${roleHeadline}</h1>
        <p class="hero-lead">${roleLead}</p>
        <div class="hero-actions">
          <a href="#projects" class="btn-primary">Explore Featured Work</a>
          <a href="#contact" class="btn-secondary">Download Bio &amp; Resume</a>
        </div>
        <div class="stat-row">
          <div class="stat-item"><h4>6+</h4><p>Years Experience</p></div>
          <div class="stat-item"><h4>28+</h4><p>Shipped Projects</p></div>
          <div class="stat-item"><h4>1.4M+</h4><p>Audience Reached</p></div>
        </div>
      </div>
      <div class="hero-card">
        <h3>${focusTitle}</h3>
        <p style="color:${v.textMuted};font-size:0.9rem;margin-bottom:1rem;">Selected capabilities and disciplines tailored to high-craft execution.</p>
        <div class="pill-list">
          ${focusItems.map((i) => `<span class="pill">${i}</span>`).join('\n          ')}
        </div>
      </div>
    </section>

    <section id="projects">
      <div class="section-head">
        <div>
          <h2>Featured Systems &amp; Work</h2>
          <p style="color:${v.textMuted};font-size:0.92rem;">Filter engineering projects by domain and architecture.</p>
        </div>
        <div class="filter-tabs" id="project-filters">
          <button type="button" class="filter-tab active" data-filter="all">All</button>
          <button type="button" class="filter-tab" data-filter="fullstack">Full-Stack</button>
          <button type="button" class="filter-tab" data-filter="ai">AI Systems</button>
          <button type="button" class="filter-tab" data-filter="infra">Infrastructure</button>
        </div>
      </div>

      <div class="project-grid" id="project-container">
        <!-- Rendered by JS -->
      </div>
    </section>

    <section id="skills">
      <div class="section-head">
        <h2>Architecture &amp; Skills Matrix</h2>
        <p style="color:${v.textMuted};font-size:0.92rem;">Production-hardened proficiencies across the stack.</p>
      </div>
      <div class="skills-matrix">
        <div class="skill-category">
          <h3>Frontend Engineering</h3>
          <div class="skill-bars">
            <div class="skill-bar-row"><div class="skill-label-row"><span>React &amp; TypeScript</span><span>98%</span></div><div class="bar-bg"><div class="bar-fill" style="width:98%;"></div></div></div>
            <div class="skill-bar-row"><div class="skill-label-row"><span>HTML5 Canvas &amp; Web Audio</span><span>90%</span></div><div class="bar-bg"><div class="bar-fill" style="width:90%;"></div></div></div>
            <div class="skill-bar-row"><div class="skill-label-row"><span>Tailwind CSS Architecture</span><span>95%</span></div><div class="bar-bg"><div class="bar-fill" style="width:95%;"></div></div></div>
          </div>
        </div>
        <div class="skill-category">
          <h3>Backend &amp; Distributed</h3>
          <div class="skill-bars">
            <div class="skill-bar-row"><div class="skill-label-row"><span>Node.js / Express / Bun</span><span>95%</span></div><div class="bar-bg"><div class="bar-fill" style="width:95%;"></div></div></div>
            <div class="skill-bar-row"><div class="skill-label-row"><span>PostgreSQL &amp; SQLite WAL</span><span>92%</span></div><div class="bar-bg"><div class="bar-fill" style="width:92%;"></div></div></div>
            <div class="skill-bar-row"><div class="skill-label-row"><span>REST / gRPC / WebSockets</span><span>90%</span></div><div class="bar-bg"><div class="bar-fill" style="width:90%;"></div></div></div>
          </div>
        </div>
        <div class="skill-category">
          <h3>AI &amp; Intelligent Systems</h3>
          <div class="skill-bars">
            <div class="skill-bar-row"><div class="skill-label-row"><span>RAG &amp; Vector Embeddings</span><span>94%</span></div><div class="bar-bg"><div class="bar-fill" style="width:94%;"></div></div></div>
            <div class="skill-bar-row"><div class="skill-label-row"><span>Multi-Agent Task Routing</span><span>92%</span></div><div class="bar-bg"><div class="bar-fill" style="width:92%;"></div></div></div>
            <div class="skill-bar-row"><div class="skill-label-row"><span>Tool Calling &amp; Schema Validation</span><span>96%</span></div><div class="bar-bg"><div class="bar-fill" style="width:96%;"></div></div></div>
          </div>
        </div>
      </div>
    </section>

    <section id="timeline">
      <div class="section-head">
        <h2>Career &amp; Engineering Milestones</h2>
      </div>
      <div class="timeline">
        <div class="timeline-node">
          <div class="timeline-date">2024 — Present</div>
          <div class="timeline-role">Lead Distributed Systems Architect</div>
          <div class="timeline-company">Cognitive Software Systems</div>
          <p style="color:${v.textMuted};font-size:0.9rem;">Architected multi-provider model routing, local SQLite knowledge core, and domain-isolated website &amp; game pipelines.</p>
        </div>
        <div class="timeline-node">
          <div class="timeline-date">2022 — 2024</div>
          <div class="timeline-role">Senior Full-Stack Engineer</div>
          <div class="timeline-company">HyperScale Cloud Infrastructure</div>
          <p style="color:${v.textMuted};font-size:0.9rem;">Engineered low-latency telemetry pipelines and reactive dashboards serving 10,000+ simultaneous WebSocket connections.</p>
        </div>
      </div>
    </section>

    <section id="contact">
      <div class="section-head">
        <h2>Start a Project or Send an Inquiry</h2>
        <p style="color:${v.textMuted};font-size:0.92rem;">Direct inquiries receive replies within 24 business hours.</p>
      </div>
      <form class="contact-form" id="contact-form">
        <div class="form-row">
          <div class="form-group">
            <label for="name">Your Name</label>
            <input type="text" id="name" required placeholder="Elena Vance" />
          </div>
          <div class="form-group">
            <label for="email">Work Email</label>
            <input type="email" id="email" required placeholder="elena@example.com" />
          </div>
        </div>
        <div class="form-group">
          <label for="scope">Project Focus</label>
          <select id="scope">
            <option value="fullstack">Full-Stack Web Application</option>
            <option value="ai">AI Agent &amp; RAG Architecture</option>
            <option value="infra">Performance &amp; Database Optimization</option>
          </select>
        </div>
        <div class="form-group">
          <label for="message">Project Brief</label>
          <textarea id="message" rows="4" required placeholder="Tell me about your timeline, stack preference, and key goals..."></textarea>
        </div>
        <button type="submit" class="btn-primary" style="justify-content:center;padding:0.75rem;">Send Project Inquiry</button>
        <div id="contact-feedback" style="display:none;color:${v.accent};font-weight:600;font-size:0.9rem;"></div>
      </form>
    </section>
  </main>

  <footer>
    ${safeTitle} · Built with Kestrel Universal Web Architecture
  </footer>

  <script>
    (function() {
      const PROJECTS = [
        {
          id: 'p1',
          tag: 'fullstack',
          title: 'Kestrel Universal Web Studio',
          desc: 'Domain-adaptive single-file HTML5/JS website & 2D canvas game generation engine with self-correction checks.',
          tech: ['TypeScript', 'Canvas', 'SQLite', 'Web Audio'],
          demo: 'https://github.com'
        },
        {
          id: 'p2',
          tag: 'ai',
          title: 'PulseRAG Semantic Search Core',
          desc: 'High-density vector indexing engine computing cosine similarities with zero external cloud dependencies.',
          tech: ['Node.js', 'Vector Math', 'BM25', 'SQLite'],
          demo: 'https://github.com'
        },
        {
          id: 'p3',
          tag: 'infra',
          title: 'Aether Distributed Event Bus',
          desc: 'Sub-millisecond event streaming hub with Raft leader election and failover recovery.',
          tech: ['Go', 'Raft', 'gRPC', 'RocksDB'],
          demo: 'https://github.com'
        },
        {
          id: 'p4',
          tag: 'fullstack',
          title: 'Cosmic Atlas 3D',
          desc: 'Interactive celestial navigation simulator with orbital mechanics and real stellar catalog lookup.',
          tech: ['WebGL', 'Three.js', 'React', 'GLSL'],
          demo: 'https://github.com'
        }
      ];

      function renderProjects(filter) {
        const container = document.getElementById('project-container');
        const list = filter === 'all' ? PROJECTS : PROJECTS.filter(p => p.tag === filter);
        container.innerHTML = list.map(p => \`
          <article class="project-card">
            <div>
              <div class="project-tag">\${p.tag}</div>
              <h3 class="project-title">\${p.title}</h3>
              <p class="project-desc">\${p.desc}</p>
            </div>
            <div>
              <div class="project-tech">
                \${p.tech.map(t => \`<span class="tech-chip">\${t}</span>\`).join('')}
              </div>
              <div class="project-actions">
                <a href="#contact" class="btn-primary" style="font-size:0.8rem;padding:0.4rem 0.8rem;">Request Demo</a>
                <a href="#contact" class="btn-secondary" style="font-size:0.8rem;padding:0.4rem 0.8rem;">Architecture Specs</a>
              </div>
            </div>
          </article>
        \`).join('');
      }

      document.querySelectorAll('#project-filters .filter-tab').forEach(btn => {
        btn.addEventListener('click', function() {
          document.querySelectorAll('#project-filters .filter-tab').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          renderProjects(btn.getAttribute('data-filter'));
        });
      });
      renderProjects('all');

      // Contact form submission
      document.getElementById('contact-form').addEventListener('submit', function(e) {
        e.preventDefault();
        const feedback = document.getElementById('contact-feedback');
        feedback.style.display = 'block';
        feedback.textContent = '✓ Thank you! Your project inquiry has been recorded. I will follow up shortly.';
        this.reset();
      });
    })();
  </script>
</body>
</html>`;
}

export function buildSaasWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  plan: WebsiteArchitecturePlan,
  intent: WebsiteIntentAnalysis,
): string {
  const safeTitle = escapeHtml(title);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Developer API &amp; Cloud Platform</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      background: ${v.bg};
      color: ${v.textMain};
      font-family: ${v.bodyFont};
      -webkit-font-smoothing: antialiased;
      line-height: 1.65;
    }
    h1, h2, h3, .brand { font-family: ${v.displayFont}; }
    .mono { font-family: ${v.monoFont}; }
    header {
      position: sticky;
      top: 0;
      z-index: 30;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1.5rem;
      padding: 1rem 2rem;
      background: ${v.surface};
      border-bottom: 1px solid ${v.border};
    }
    .brand {
      font-weight: 800;
      font-size: 1.1rem;
      color: #f8fafc;
      text-decoration: none;
      white-space: nowrap;
      flex-shrink: 0;
      max-width: 65%;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    nav { display: flex; flex-wrap: wrap; gap: 1.25rem; font-size: 0.9rem; }
    nav a { color: ${v.textMuted}; text-decoration: none; font-weight: 500; white-space: nowrap; transition: color 150ms ease; }
    nav a:hover { color: ${v.accent}; }
    .btn-primary {
      background: ${v.accent};
      color: ${v.accentContrast};
      padding: 0.55rem 1.15rem;
      border-radius: 0.5rem;
      font-weight: 600;
      font-size: 0.88rem;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.4rem;
      white-space: nowrap;
      flex-shrink: 0;
    }
    main {
      flex: 1;
      width: 100%;
      max-width: 1100px;
      margin: 0 auto;
      padding: 3rem 1.5rem 5rem;
      display: flex;
      flex-direction: column;
      gap: 4rem;
    }
    main > section { width: 100%; min-width: 0; }
    .hero { text-align: center; width: 100%; max-width: 800px; min-width: 0; margin: 0 auto; }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      background: ${v.surfaceAlt};
      border: 1px solid ${v.border};
      padding: 0.35rem 0.85rem;
      border-radius: 9999px;
      font-size: 0.82rem;
      font-weight: 600;
      color: ${v.accent};
      margin-bottom: 1.25rem;
    }
    h1 { font-size: clamp(1.85rem, 5vw, 3.5rem); font-weight: 800; line-height: 1.12; margin-bottom: 1.25rem; overflow-wrap: break-word; }
    .hero p { font-size: 1.15rem; color: ${v.textMuted}; margin-bottom: 2rem; }
    .hero-actions { display: flex; justify-content: center; gap: 1rem; flex-wrap: wrap; }
    .terminal-box {
      background: #0d111c;
      border: 1px solid #1f2940;
      border-radius: 0.85rem;
      overflow: hidden;
      box-shadow: 0 10px 40px rgba(0,0,0,0.4);
      margin-top: 2rem;
      text-align: left;
      width: 100%;
      max-width: 100%;
      min-width: 0;
    }
    .terminal-header {
      background: #141b2e;
      padding: 0.65rem 1rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid #1f2940;
    }
    .term-tabs { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .term-tab {
      background: transparent;
      border: none;
      color: #94a3b8;
      font-family: ${v.monoFont};
      font-size: 0.8rem;
      padding: 0.2rem 0.5rem;
      border-radius: 0.3rem;
      cursor: pointer;
    }
    .term-tab.active { background: #1e293b; color: #38bdf8; font-weight: bold; }
    pre {
      padding: 1.25rem;
      font-family: ${v.monoFont};
      font-size: 0.85rem;
      color: #e2e8f0;
      overflow-x: auto;
      max-width: 100%;
      line-height: 1.5;
    }
    .calc-panel {
      background: ${v.surface};
      border: 1px solid ${v.border};
      border-radius: 1rem;
      padding: 1.5rem;
      max-width: 100%;
      min-width: 0;
    }
    .slider-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
      gap: 1.5rem 2rem;
      margin-bottom: 2rem;
    }
    .slider-group { min-width: 0; }
    .slider-group label { display: block; font-weight: 600; font-size: 0.9rem; margin-bottom: 0.5rem; }
    .metric-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(145px, 100%), 1fr));
      gap: 1rem;
      padding-top: 1.5rem;
      border-top: 1px solid ${v.border};
    }
    .metric-card {
      background: ${v.surfaceAlt};
      padding: 1rem;
      border-radius: 0.6rem;
      text-align: center;
    }
    .metric-val { font-family: ${v.monoFont}; font-size: 1.6rem; font-weight: bold; color: ${v.accent}; }
    .metric-label { font-size: 0.8rem; color: ${v.textMuted}; margin-top: 0.2rem; }
    .pricing-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
      gap: 1.75rem;
    }
    .pricing-card {
      background: ${v.surface};
      border: 1px solid ${v.border};
      border-radius: 1rem;
      padding: 2rem;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .pricing-card.featured {
      border-color: ${v.accent};
      box-shadow: 0 0 25px rgba(99, 102, 241, 0.2);
    }
    .price-num { font-size: 2.5rem; font-weight: 800; font-family: ${v.monoFont}; }
    .faq-list { display: grid; gap: 1rem; max-width: 800px; margin: 0 auto; width: 100%; }
    details {
      background: ${v.surface};
      border: 1px solid ${v.border};
      border-radius: 0.6rem;
      padding: 1rem 1.25rem;
      cursor: pointer;
    }
    summary { font-weight: 600; }
    details p { margin-top: 0.75rem; color: ${v.textMuted}; font-size: 0.92rem; }
    footer { border-top: 1px solid ${v.border}; padding: 2rem; text-align: center; color: ${v.textMuted}; font-size: 0.85rem; }
    @media (max-width: 780px) {
      header { padding: 0.75rem 1rem; gap: 0.75rem; }
      nav { display: none; }
    }
  </style>
</head>
<body data-vesper-layout="saas_product_landing">
  <header>
    <a href="#hero" class="brand">⚡ ${safeTitle}</a>
    <nav>${navHtml}</nav>
    <a href="#pricing" class="btn-primary">Start Free Tier</a>
  </header>

  <main>
    <section class="hero" id="hero">
      <div class="badge">Next-Gen Developer Platform</div>
      <h1>Sub-Millisecond Cloud APIs &amp; Real-Time Data Pipelines</h1>
      <p>Ship autonomous endpoints, high-concurrency event brokers, and edge databases in seconds with zero provisioning overhead.</p>
      <div class="hero-actions">
        <a href="#pricing" class="btn-primary">Deploy Your First Service</a>
        <a href="#terminal" style="color:${v.textMain};padding:0.55rem 1.25rem;text-decoration:none;font-weight:600;">Explore SDK Docs →</a>
      </div>

      <div class="terminal-box" id="terminal">
        <div class="terminal-header">
          <div class="term-tabs">
            <button type="button" class="term-tab active" data-lang="curl">cURL</button>
            <button type="button" class="term-tab" data-lang="ts">TypeScript</button>
            <button type="button" class="term-tab" data-lang="py">Python</button>
          </div>
          <button type="button" id="copy-btn" style="background:transparent;border:none;color:#94a3b8;font-size:0.8rem;cursor:pointer;">📋 Copy</button>
        </div>
        <pre><code id="code-snippet">curl -X POST https://api.kestrel.cloud/v1/dispatch \\
  -H "Authorization: Bearer $KESTREL_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"task": "realtime_query", "target": "edge_cluster_1"}'</code></pre>
      </div>
    </section>

    <section class="calc-panel" id="simulator">
      <h2 style="font-size:1.6rem;margin-bottom:0.5rem;">Capacity &amp; Latency Simulator</h2>
      <p style="color:${v.textMuted};font-size:0.92rem;margin-bottom:1.5rem;">Estimate throughput, bandwidth, and cost savings based on your monthly request volume.</p>
      <div class="slider-row">
        <div class="slider-group">
          <label>Monthly Requests: <span class="mono" id="req-val">10,000,000</span></label>
          <input type="range" id="req-slider" min="100000" max="50000000" step="500000" value="10000000" style="width:100%;" />
        </div>
        <div class="slider-group">
          <label>Avg Payload Size: <span class="mono" id="payload-val">16 KB</span></label>
          <input type="range" id="payload-slider" min="2" max="64" step="2" value="16" style="width:100%;" />
        </div>
      </div>
      <div class="metric-grid">
        <div class="metric-card"><div class="metric-val" id="res-tps">3,850</div><div class="metric-label">Peak TPS Capacity</div></div>
        <div class="metric-card"><div class="metric-val" id="res-lat">&lt; 4.2 ms</div><div class="metric-label">P99 Edge Latency</div></div>
        <div class="metric-card"><div class="metric-val" id="res-bw">160 GB</div><div class="metric-label">Monthly Egress</div></div>
        <div class="metric-card"><div class="metric-val" id="res-save">$1,480</div><div class="metric-label">Estimated Savings / Mo</div></div>
      </div>
    </section>

    <section id="pricing">
      <h2 style="font-size:1.8rem;text-align:center;margin-bottom:2rem;">Predictable, Transparent Pricing</h2>
      <div class="pricing-grid">
        <article class="pricing-card">
          <div>
            <h3>Starter</h3>
            <div style="margin:1rem 0;"><span class="price-num">$0</span><span style="color:${v.textMuted};"> / mo</span></div>
            <p style="color:${v.textMuted};font-size:0.9rem;margin-bottom:1.25rem;">Ideal for prototyping &amp; personal projects.</p>
            <ul style="display:grid;gap:0.5rem;font-size:0.9rem;color:${v.textMuted};margin-bottom:1.5rem;">
              <li>✓ 1M requests / month</li>
              <li>✓ 5 Global Edge regions</li>
              <li>✓ Community Slack support</li>
            </ul>
          </div>
          <a href="#hero" class="btn-primary" style="justify-content:center;">Get Started Free</a>
        </article>

        <article class="pricing-card featured">
          <div>
            <div style="color:${v.accent};font-size:0.8rem;font-weight:700;text-transform:uppercase;">Most Popular</div>
            <h3>Pro Developer</h3>
            <div style="margin:1rem 0;"><span class="price-num">$49</span><span style="color:${v.textMuted};"> / mo</span></div>
            <p style="color:${v.textMuted};font-size:0.9rem;margin-bottom:1.25rem;">For high-growth apps needing SLA guarantees.</p>
            <ul style="display:grid;gap:0.5rem;font-size:0.9rem;color:${v.textMuted};margin-bottom:1.5rem;">
              <li>✓ 25M requests / month</li>
              <li>✓ 24 Global Edge regions</li>
              <li>✓ 99.99% Availability SLA</li>
              <li>✓ Priority Email &amp; Webhook alerts</li>
            </ul>
          </div>
          <a href="#hero" class="btn-primary" style="justify-content:center;">Start 14-Day Pro Trial</a>
        </article>

        <article class="pricing-card">
          <div>
            <h3>Enterprise</h3>
            <div style="margin:1rem 0;"><span class="price-num">$199</span><span style="color:${v.textMuted};"> / mo</span></div>
            <p style="color:${v.textMuted};font-size:0.9rem;margin-bottom:1.25rem;">Custom high-throughput &amp; VPC deployments.</p>
            <ul style="display:grid;gap:0.5rem;font-size:0.9rem;color:${v.textMuted};margin-bottom:1.5rem;">
              <li>✓ Unlimited requests</li>
              <li>✓ Dedicated VPC peering</li>
              <li>✓ Custom SSO / SAML &amp; audit trails</li>
            </ul>
          </div>
          <a href="#hero" class="btn-primary" style="justify-content:center;background:${v.surfaceAlt};border:1px solid ${v.border};color:${v.textMain};">Contact Sales</a>
        </article>
      </div>
    </section>

    <section id="faq">
      <h2 style="font-size:1.8rem;text-align:center;margin-bottom:2rem;">Frequently Asked Questions</h2>
      <div class="faq-list">
        <details open>
          <summary>How does the edge routing guarantee low latency?</summary>
          <p>Our distributed edge proxies automatically terminate TLS at the nearest point of presence and maintain warm connection pools to the underlying cluster.</p>
        </details>
        <details>
          <summary>Can I run this offline or in self-hosted environments?</summary>
          <p>Yes. The core runtime is packaged as a single standalone binary compatible with local SQLite WAL or distributed PostgreSQL.</p>
        </details>
      </div>
    </section>
  </main>

  <footer>
    ${safeTitle} · Built with Kestrel Universal Web Architecture
  </footer>

  <script>
    (function() {
      const SNIPPETS = {
        curl: 'curl -X POST https://api.kestrel.cloud/v1/dispatch \\\\n  -H "Authorization: Bearer $KESTREL_KEY" \\\\n  -H "Content-Type: application/json" \\\\n  -d \\'{"task": "realtime_query", "target": "edge_cluster_1"}\\'',
        ts: 'import { KestrelClient } from "@kestrel/sdk";\\n\\nconst client = new KestrelClient({ apiKey: process.env.KESTREL_KEY });\\nconst result = await client.dispatch({ task: "realtime_query" });\\nconsole.log(result.metrics);',
        py: 'from kestrel import KestrelClient\\nimport os\\n\\nclient = KestrelClient(api_key=os.environ["KESTREL_KEY"])\\nresponse = client.dispatch(task="realtime_query")\\nprint(response.data)'
      };

      document.querySelectorAll('.term-tab').forEach(tab => {
        tab.addEventListener('click', function() {
          document.querySelectorAll('.term-tab').forEach(t => t.classList.remove('active'));
          tab.classList.add('active');
          const lang = tab.getAttribute('data-lang');
          document.getElementById('code-snippet').textContent = SNIPPETS[lang];
        });
      });

      document.getElementById('copy-btn').addEventListener('click', function() {
        const text = document.getElementById('code-snippet').textContent;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).catch(function(){});
          }
        } catch(e) {}
        this.textContent = '✓ Copied!';
        setTimeout(() => this.textContent = '📋 Copy', 1500);
      });

      // Simulator
      const rSlider = document.getElementById('req-slider');
      const pSlider = document.getElementById('payload-slider');
      function updateSim() {
        const reqs = parseInt(rSlider.value, 10);
        const payload = parseInt(pSlider.value, 10);
        document.getElementById('req-val').textContent = reqs.toLocaleString();
        document.getElementById('payload-val').textContent = payload + ' KB';

        const tps = Math.round(reqs / (30 * 86400) * 10);
        document.getElementById('res-tps').textContent = tps.toLocaleString();
        document.getElementById('res-lat').textContent = '< ' + (2.5 + Math.random() * 2).toFixed(1) + ' ms';
        const bwGb = Math.round((reqs * payload) / (1024 * 1024));
        document.getElementById('res-bw').textContent = bwGb.toLocaleString() + ' GB';
        const savings = Math.round(bwGb * 0.08 + reqs * 0.0001);
        document.getElementById('res-save').textContent = '$' + savings.toLocaleString();
      }
      rSlider.addEventListener('input', updateSim);
      pSlider.addEventListener('input', updateSim);
      updateSim();
    })();
  </script>
</body>
</html>`;
}

export function buildFitnessWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  plan: WebsiteArchitecturePlan,
  intent: WebsiteIntentAnalysis,
): string {
  const safeTitle = escapeHtml(title);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Fitness &amp; Athletic Performance Center</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      background: ${v.bg};
      color: ${v.textMain};
      font-family: ${v.bodyFont};
      -webkit-font-smoothing: antialiased;
      line-height: 1.6;
    }
    h1, h2, h3, .brand { font-family: ${v.displayFont}; }
    .mono { font-family: ${v.monoFont}; }
    header {
      position: sticky;
      top: 0;
      z-index: 30;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1.5rem;
      padding: 1rem 2rem;
      background: ${v.surface};
      border-bottom: 1px solid ${v.border};
    }
    .brand {
      font-weight: 800;
      font-size: 1.15rem;
      color: #f8fafc;
      text-decoration: none;
      white-space: nowrap;
      flex-shrink: 0;
      max-width: 65%;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    nav { display: flex; flex-wrap: wrap; gap: 1.25rem; font-size: 0.9rem; }
    nav a { color: ${v.textMuted}; text-decoration: none; font-weight: 600; white-space: nowrap; transition: color 150ms ease; }
    nav a:hover { color: ${v.accent}; }
    .btn-primary {
      background: ${v.accent};
      color: ${v.accentContrast};
      padding: 0.55rem 1.15rem;
      border-radius: 0.5rem;
      font-weight: 700;
      font-size: 0.88rem;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      white-space: nowrap;
      flex-shrink: 0;
    }
    main {
      flex: 1;
      width: 100%;
      max-width: 1100px;
      margin: 0 auto;
      padding: 3rem 1.5rem 5rem;
      display: flex;
      flex-direction: column;
      gap: 4rem;
    }
    main > section { width: 100%; min-width: 0; }
    .hero {
      display: grid;
      grid-template-columns: 1.2fr 0.8fr;
      gap: 2.5rem;
      align-items: center;
    }
    .hero > * { min-width: 0; }
    h1 { font-size: clamp(2.4rem, 5vw, 3.8rem); font-weight: 900; line-height: 1.05; text-transform: uppercase; margin-bottom: 1rem; }
    .hero p { font-size: 1.1rem; color: ${v.textMuted}; margin-bottom: 1.75rem; }
    .calc-panel {
      background: ${v.surface};
      border: 1px solid ${v.border};
      border-radius: 1rem;
      padding: 1.5rem;
      max-width: 100%;
      min-width: 0;
    }
    .form-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr));
      gap: 1.25rem;
      margin-bottom: 1.5rem;
    }
    .form-group label { display: block; font-size: 0.85rem; font-weight: 600; margin-bottom: 0.4rem; }
    input, select {
      width: 100%;
      background: ${v.surfaceAlt};
      border: 1px solid ${v.border};
      color: ${v.textMain};
      padding: 0.65rem 0.85rem;
      border-radius: 0.5rem;
      font-size: 0.95rem;
    }
    .result-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 1rem;
      padding-top: 1.5rem;
      border-top: 1px solid ${v.border};
    }
    .result-card {
      background: ${v.surfaceAlt};
      padding: 1rem;
      border-radius: 0.5rem;
      text-align: center;
    }
    .result-num { font-size: 1.8rem; font-weight: 800; color: ${v.accent}; font-family: ${v.monoFont}; }
    .schedule-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
      gap: 1.25rem;
    }
    .class-card {
      background: ${v.surface};
      border: 1px solid ${v.border};
      border-radius: 0.75rem;
      padding: 1.25rem;
    }
    .class-time { font-family: ${v.monoFont}; font-size: 0.85rem; color: ${v.accent}; font-weight: bold; margin-bottom: 0.4rem; }
    .class-title { font-size: 1.2rem; font-weight: 800; margin-bottom: 0.3rem; }
    .class-trainer { font-size: 0.85rem; color: ${v.textMuted}; margin-bottom: 1rem; }
    footer { border-top: 1px solid ${v.border}; padding: 2rem; text-align: center; color: ${v.textMuted}; }
    @media (max-width: 780px) {
      header { padding: 0.75rem 1rem; gap: 0.75rem; }
      nav { display: none; }
      .hero { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <header>
    <a href="#hero" class="brand">🏋️ ${safeTitle}</a>
    <nav>${navHtml}</nav>
    <a href="#contact" class="btn-primary">Claim Free Pass</a>
  </header>

  <main>
    <section class="hero" id="hero">
      <div>
        <h1>Forge Elite Strength, Endurance &amp; Mobility</h1>
        <p>State-of-the-art training facilities, periodized coaching programs, and metric-driven conditioning engineered for serious results.</p>
        <a href="#calculator" class="btn-primary">Calculate Your Daily Calorie &amp; BMI Target</a>
      </div>
      <div class="class-card" style="border-color:${v.accent};">
        <h3 style="font-size:1.2rem;margin-bottom:0.75rem;">Today's Featured Session</h3>
        <p style="color:${v.textMuted};font-size:0.9rem;margin-bottom:1rem;">HIIT &amp; Functional Olympic Lifting with Coach Marcus. Limited slots available.</p>
        <div style="font-family:${v.monoFont};font-size:0.9rem;color:${v.accent};font-weight:700;">6:30 PM — 7:45 PM · Turf Zone A</div>
      </div>
    </section>

    <section class="calc-panel" id="calculator">
      <h2 style="font-size:1.8rem;text-transform:uppercase;margin-bottom:0.5rem;">Athletic Nutrition &amp; BMI Calculator</h2>
      <p style="color:${v.textMuted};font-size:0.92rem;margin-bottom:1.5rem;">Input your metrics to compute your target daily maintenance calories and macros.</p>
      <div class="form-grid">
        <div class="form-group"><label>Weight (kg)</label><input type="number" id="fit-weight" value="75" /></div>
        <div class="form-group"><label>Height (cm)</label><input type="number" id="fit-height" value="180" /></div>
        <div class="form-group"><label>Age</label><input type="number" id="fit-age" value="28" /></div>
        <div class="form-group">
          <label>Activity Level</label>
          <select id="fit-act">
            <option value="1.2">Sedentary (desk job)</option>
            <option value="1.55" selected>Moderate (3-5 days/wk)</option>
            <option value="1.75">Heavy Athlete (6+ days/wk)</option>
          </select>
        </div>
      </div>
      <div class="result-grid">
        <div class="result-card"><div class="result-num" id="fit-bmi">23.1</div><div id="fit-bmi-cat" style="font-size:0.8rem;color:${v.textMuted};">BMI Category: Normal</div></div>
        <div class="result-card"><div class="result-num" id="fit-cal">2,680</div><div style="font-size:0.8rem;color:${v.textMuted};">Target Daily Calories</div></div>
        <div class="result-card"><div class="result-num" id="fit-protein">165g</div><div style="font-size:0.8rem;color:${v.textMuted};">Recommended Protein</div></div>
        <div class="result-card"><div class="result-num" id="fit-water">3.2L</div><div style="font-size:0.8rem;color:${v.textMuted};">Daily Water Intake</div></div>
      </div>
    </section>

    <section id="schedule">
      <h2 style="font-size:1.8rem;text-transform:uppercase;margin-bottom:1.5rem;">Weekly Training Schedule</h2>
      <div class="schedule-grid">
        <article class="class-card">
          <div class="class-time">MON &amp; WED · 07:00 AM</div>
          <div class="class-title">Metabolic Conditioning</div>
          <div class="class-trainer">Coach Alex Rivera · Kettlebells &amp; Rower</div>
          <a href="#contact" class="btn-primary" style="font-size:0.8rem;padding:0.35rem 0.75rem;">Reserve Spot</a>
        </article>
        <article class="class-card">
          <div class="class-time">TUE &amp; THU · 06:00 PM</div>
          <div class="class-title">Olympic Weightlifting &amp; Power</div>
          <div class="class-trainer">Coach Marcus Thorne · Barbell Technique</div>
          <a href="#contact" class="btn-primary" style="font-size:0.8rem;padding:0.35rem 0.75rem;">Reserve Spot</a>
        </article>
        <article class="class-card">
          <div class="class-time">SATURDAY · 09:30 AM</div>
          <div class="class-title">Endurance Turf Battle</div>
          <div class="class-trainer">Coach Sarah Chen · Team Sleds &amp; Sprints</div>
          <a href="#contact" class="btn-primary" style="font-size:0.8rem;padding:0.35rem 0.75rem;">Reserve Spot</a>
        </article>
      </div>
    </section>

    <section class="calc-panel" id="contact">
      <h2 style="font-size:1.8rem;text-transform:uppercase;margin-bottom:0.5rem;">Claim Your 7-Day Free Training Pass</h2>
      <p style="color:${v.textMuted};font-size:0.92rem;margin-bottom:1.5rem;">Includes full access to gym floors, locker recovery suites, and one coached session.</p>
      <form id="pass-form" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:1rem;">
        <input type="text" required placeholder="Full Name" />
        <input type="email" required placeholder="Email Address" />
        <input type="tel" placeholder="Mobile Phone" />
        <button type="submit" class="btn-primary" style="justify-content:center;">Activate Pass</button>
      </form>
      <div id="pass-feedback" style="display:none;margin-top:1rem;color:${v.accent};font-weight:700;"></div>
    </section>
  </main>

  <footer>
    ${safeTitle} · Built with Kestrel Universal Web Architecture
  </footer>

  <script>
    (function() {
      const wEl = document.getElementById('fit-weight');
      const hEl = document.getElementById('fit-height');
      const ageEl = document.getElementById('fit-age');
      const aEl = document.getElementById('fit-act');

      function calc() {
        const w = parseFloat(wEl.value) || 75;
        const h = parseFloat(hEl.value) / 100 || 1.8;
        const age = parseFloat(ageEl.value) || 28;
        const act = parseFloat(aEl.value) || 1.55;
        const bmiNum = w / (h * h);
        const bmi = bmiNum.toFixed(1);
        const cat = bmiNum < 18.5 ? 'Underweight' : bmiNum < 25 ? 'Normal' : bmiNum < 30 ? 'Overweight' : 'Obese';
        const bmr = 10 * w + 6.25 * (h * 100) - 5 * age + 5;
        const cals = Math.round(bmr * act);
        const protein = Math.round(w * 2.2);
        const water = (w * 0.035).toFixed(1);

        document.getElementById('fit-bmi').textContent = bmi;
        document.getElementById('fit-bmi-cat').textContent = 'BMI Category: ' + cat;
        document.getElementById('fit-cal').textContent = cals.toLocaleString();
        document.getElementById('fit-protein').textContent = protein + 'g';
        document.getElementById('fit-water').textContent = water + 'L';
      }
      wEl.addEventListener('input', calc);
      hEl.addEventListener('input', calc);
      ageEl.addEventListener('input', calc);
      aEl.addEventListener('change', calc);
      calc();

      document.getElementById('pass-form').addEventListener('submit', function(e) {
        e.preventDefault();
        const fb = document.getElementById('pass-feedback');
        fb.style.display = 'block';
        fb.textContent = '✓ Your 7-Day Free Pass is ready! Check your inbox for your QR scan badge.';
        this.reset();
      });
    })();
  </script>
</body>
</html>`;
}
