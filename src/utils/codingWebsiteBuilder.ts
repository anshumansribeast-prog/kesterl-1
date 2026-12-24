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

export function buildCodingEducationWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  plan: WebsiteArchitecturePlan,
  intent: WebsiteIntentAnalysis,
  sharedBaseCss: string,
): string {
  const q = intent.rawPrompt.toLowerCase();
  let defaultLang = 'all';
  if (/\bpython\b/i.test(q)) defaultLang = 'data';
  else if (/\b(html|css|javascript|typescript|react|web dev|frontend)\b/i.test(q)) defaultLang = 'web';
  else if (/\b(c\+\+|cpp|rust|systems?|embedded)\b/i.test(q)) defaultLang = 'systems';
  else if (/\b(java|go|golang|sql|backend|api|database)\b/i.test(q)) defaultLang = 'backend';

  const heroTitle =
    /\bpython\b/i.test(q)
      ? 'Learn Python Fundamentals, Data Workflows & Real-World Code'
      : /\b(javascript|typescript|web dev|frontend)\b/i.test(q)
        ? 'Master Modern Web Coding: HTML, CSS, JavaScript & TypeScript'
        : 'Master Coding Basics, Core Logic & Modern Programming Languages';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — Coding Fundamentals &amp; Languages Guide</title>
  <style>${sharedBaseCss}
    .hero-grid > *, .card-grid > *, .panel { min-width: 0; max-width: 100%; }
    .code-box {
      background: #0b1120;
      color: #e2e8f0;
      border: 1px solid #1e293b;
      border-radius: 0.7rem;
      padding: 1rem 1.15rem;
      font-family: ${v.monoFont};
      font-size: 0.84rem;
      line-height: 1.65;
      overflow-x: auto;
      max-width: 100%;
      white-space: pre;
    }
    .code-out {
      background: #052e16;
      color: #86efac;
      border: 1px solid #14532d;
      border-radius: 0.55rem;
      padding: 0.7rem 0.95rem;
      font-family: ${v.monoFont};
      font-size: 0.82rem;
      margin-top: 0.65rem;
      white-space: pre-wrap;
    }
    .lang-card {
      background: ${v.surface};
      border: 1px solid ${v.border};
      border-radius: 0.8rem;
      padding: 1.1rem;
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
    }
    .lang-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    .badge {
      display: inline-block;
      font-size: 0.72rem;
      font-weight: 700;
      padding: 0.2rem 0.55rem;
      border-radius: 999px;
      background: ${v.accentSoft};
      color: ${v.accent};
      letter-spacing: 0.02em;
    }
    .concept-num {
      font-family: ${v.monoFont};
      font-size: 0.76rem;
      font-weight: 700;
      color: ${v.accent};
      margin-bottom: 0.25rem;
    }
    .quiz-option {
      display: block;
      width: 100%;
      text-align: left;
      padding: 0.7rem 0.9rem;
      border-radius: 0.55rem;
      border: 1px solid ${v.border};
      background: ${v.surfaceAlt};
      color: ${v.textMain};
      cursor: pointer;
      font-size: 0.9rem;
      transition: border-color 150ms ease, background 150ms ease;
    }
    .quiz-option:hover { border-color: ${v.accent}; }
  </style>
</head>
<body>
  <header>
    <a href="#hero" class="brand">${escapeHtml(title)}</a>
    <nav>${navHtml}</nav>
    <a href="#playground" class="btn-primary">${escapeHtml(plan.primaryCtaLabel || 'Try Code Lab')}</a>
  </header>

  <main>
    <section id="hero" class="hero-grid">
      <div class="hero-copy">
        <div class="kicker">Interactive Coding &amp; Computer Science Hub</div>
        <h1>${heroTitle}</h1>
        <p>Understand how software works from first principles—variables, loops, functions, data structures, and algorithms—then compare the top programming languages used in web, AI, mobile, and systems engineering.</p>
        <div class="hero-actions">
          <a href="#basics" class="btn-primary">Learn Coding Basics</a>
          <a href="#languages" class="btn-secondary">Explore Languages</a>
        </div>
      </div>
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.65rem;">
          <strong style="font-size:0.9rem;">Quick Example — Variables, Loop &amp; Output</strong>
          <span class="badge">Python</span>
        </div>
        <div class="code-box">languages = ["Python", "JavaScript", "Rust", "SQL"]

for idx, lang in enumerate(languages, start=1):
    print(f"{idx}. Learning {lang}")</div>
        <p style="margin-top:0.75rem;color:${v.textMuted};font-size:0.86rem;">Every major program combines <strong>data storage</strong> (variables/lists), <strong>decisions</strong> (if/else), <strong>repetition</strong> (loops), and <strong>reusable logic</strong> (functions).</p>
      </div>
    </section>

    <section id="basics">
      <div class="section-head">
        <h2>The 6 Core Basics of Coding</h2>
        <p>Master these universal building blocks once—they apply to almost every programming language.</p>
      </div>
      <div class="card-grid">
        <article class="panel">
          <div class="concept-num">01 · MEMORY</div>
          <h3>Variables &amp; Data Types</h3>
          <p style="margin-top:0.4rem;color:${v.textMuted};font-size:0.9rem;">Store information like numbers (<code>int</code>, <code>float</code>), text (<code>string</code>), true/false flags (<code>boolean</code>), and grouped collections (<code>array</code>, <code>object</code>).</p>
        </article>
        <article class="panel">
          <div class="concept-num">02 · LOGIC</div>
          <h3>Conditionals (if / else)</h3>
          <p style="margin-top:0.4rem;color:${v.textMuted};font-size:0.9rem;">Let programs make decisions based on rules—for example, checking whether a user password matches or a score beats the high record.</p>
        </article>
        <article class="panel">
          <div class="concept-num">03 · AUTOMATION</div>
          <h3>Loops (for / while)</h3>
          <p style="margin-top:0.4rem;color:${v.textMuted};font-size:0.9rem;">Repeat instructions efficiently over thousands of records, game frames, or sensor readings without duplicating code lines.</p>
        </article>
        <article class="panel">
          <div class="concept-num">04 · REUSE</div>
          <h3>Functions &amp; Modules</h3>
          <p style="margin-top:0.4rem;color:${v.textMuted};font-size:0.9rem;">Package logic into clean named blocks that accept inputs (parameters), return outputs, and keep complex apps easy to maintain.</p>
        </article>
        <article class="panel">
          <div class="concept-num">05 · STRUCTURE</div>
          <h3>Data Structures &amp; Algorithms</h3>
          <p style="margin-top:0.4rem;color:${v.textMuted};font-size:0.9rem;">Organize data using Lists, Hash Maps, Stacks, Trees, and Graphs—then solve problems quickly with searching, sorting, and Big-O efficiency.</p>
        </article>
        <article class="panel">
          <div class="concept-num">06 · WORKFLOW</div>
          <h3>Debugging, Testing &amp; Git</h3>
          <p style="margin-top:0.4rem;color:${v.textMuted};font-size:0.9rem;">Inspect errors systematically, write automated unit tests to catch regressions, and track every code change safely using Git branches.</p>
        </article>
      </div>
    </section>

    <section id="languages" class="panel">
      <div class="section-head">
        <h2>Programming Languages &amp; What They Build</h2>
        <p>Filter languages by engineering track to compare syntax, real-world uses, and difficulty.</p>
      </div>
      <div class="tab-row" id="lang-tabs">
        <button type="button" class="tab-btn ${defaultLang === 'all' ? 'active' : ''}" data-cat="all">All Languages</button>
        <button type="button" class="tab-btn ${defaultLang === 'web' ? 'active' : ''}" data-cat="web">Web &amp; Frontend</button>
        <button type="button" class="tab-btn ${defaultLang === 'data' ? 'active' : ''}" data-cat="data">AI &amp; Data</button>
        <button type="button" class="tab-btn ${defaultLang === 'backend' ? 'active' : ''}" data-cat="backend">Backend &amp; DB</button>
        <button type="button" class="tab-btn ${defaultLang === 'systems' ? 'active' : ''}" data-cat="systems">Systems &amp; Games</button>
      </div>
      <div class="card-grid" id="lang-grid"></div>
    </section>

    <section id="playground" class="panel">
      <div class="section-head">
        <h2>Interactive Code Output Simulator</h2>
        <p>Pick a language snippet and run it to inspect the exact output and step-by-step explanation.</p>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:0.65rem;align-items:center;margin-bottom:0.85rem;">
        <select id="lab-select" style="min-width:220px;">
          <option value="python">Python — Greeting &amp; Sum Function</option>
          <option value="javascript">JavaScript — Array Filter &amp; Map</option>
          <option value="sql">SQL — Query Top Learners</option>
          <option value="cpp">C++ — Fast Loop Counter</option>
          <option value="rust">Rust — Safe Match Expression</option>
        </select>
        <button type="button" id="btn-run-snippet" class="btn-primary">Run Snippet</button>
      </div>
      <div id="lab-code" class="code-box"></div>
      <div id="lab-output" class="code-out">Click "Run Snippet" to see execution output and explanation.</div>
      <p id="lab-explain" style="margin-top:0.65rem;color:${v.textMuted};font-size:0.88rem;"></p>
    </section>

    <section id="quiz" class="panel">
      <div class="section-head">
        <h2>Check Your Coding Understanding</h2>
        <p>Test your grasp of core programming fundamentals.</p>
      </div>
      <p style="font-weight:600;margin-bottom:0.75rem;">Which language runs natively in every web browser to add interactivity (clicks, animations, API calls)?</p>
      <div style="display:grid;gap:0.5rem;">
        <button type="button" class="quiz-option" data-correct="false">SQL — Structured Query Language for relational databases</button>
        <button type="button" class="quiz-option" data-correct="true">JavaScript — Built directly into browser engines alongside HTML &amp; CSS</button>
        <button type="button" class="quiz-option" data-correct="false">C++ — Compiled ahead of time to native machine binaries</button>
      </div>
      <div id="quiz-feedback" style="margin-top:0.75rem;font-weight:600;color:${v.accent};font-size:0.9rem;"></div>
    </section>
  </main>

  <footer>${escapeHtml(title)} · Coding Fundamentals, Languages &amp; Interactive Practice Lab</footer>

  <script>
    const LANGUAGES = [
      {
        cat: 'data',
        name: 'Python',
        level: 'Beginner Friendly',
        uses: 'AI & Machine Learning, Data Science, Automation, Backend APIs (FastAPI, Django)',
        snippet: 'def square(n):\\n    return n * n\\nprint(square(7))  # 49'
      },
      {
        cat: 'web',
        name: 'JavaScript / TypeScript',
        level: 'Beginner → Pro',
        uses: 'Interactive Websites, React/Next.js UIs, Node.js Servers, Cross-platform Apps',
        snippet: 'const nums = [2, 4, 6];\\nconsole.log(nums.map(n => n * 2));'
      },
      {
        cat: 'web',
        name: 'HTML & CSS',
        level: 'Essential Start',
        uses: 'Page Structure, Accessibility, Responsive Grids, Typography & Animations',
        snippet: '<button class="cta">Start</button>\\n.cta { padding: 10px 18px; }'
      },
      {
        cat: 'backend',
        name: 'SQL',
        level: 'Beginner Friendly',
        uses: 'Querying & Managing Relational Databases (PostgreSQL, MySQL, SQLite)',
        snippet: 'SELECT name, score FROM learners\\nWHERE score >= 90 ORDER BY score DESC;'
      },
      {
        cat: 'backend',
        name: 'Java',
        level: 'Intermediate',
        uses: 'Enterprise Backends, Android Apps, High-Scale Banking & Microservices',
        snippet: 'System.out.println("Hello, Java!");'
      },
      {
        cat: 'backend',
        name: 'Go (Golang)',
        level: 'Intermediate',
        uses: 'Cloud Infrastructure, Docker/Kubernetes, Fast Concurrent Network APIs',
        snippet: 'fmt.Println("Fast cloud service ready")'
      },
      {
        cat: 'systems',
        name: 'C++',
        level: 'Advanced',
        uses: '3D Game Engines (Unreal), High-Frequency Trading, Robotics & Browsers',
        snippet: '#include <iostream>\\nstd::cout << "60 FPS Engine" << std::endl;'
      },
      {
        cat: 'systems',
        name: 'Rust',
        level: 'Advanced',
        uses: 'Memory-Safe Systems Software, WebAssembly, CLI Tools & Embedded Firmware',
        snippet: 'fn main() {\\n    println!("Zero data races!");\\n}'
      }
    ];

    const LAB_SNIPPETS = {
      python: {
        code: 'def total_score(points):\\n    return sum(points)\\n\\nscores = [18, 25, 32, 25]\\nprint("Total:", total_score(scores))',
        out: 'Total: 100',
        explain: 'Python defines a reusable function with def, sums the list items with sum(), and prints the formatted total.'
      },
      javascript: {
        code: 'const languages = ["Python", "JS", "Rust", "Go"];\\nconst shortNames = languages.filter(l => l.length <= 3);\\nconsole.log(shortNames);',
        out: '["JS", "Go"]',
        explain: 'JavaScript filter() loops over the array and returns a new array containing only items whose length is 3 or less.'
      },
      sql: {
        code: 'SELECT name, track, progress\\nFROM students\\nWHERE progress >= 85\\nORDER BY progress DESC;',
        out: 'Maya   | Python | 96%\\nArjun  | Web    | 91%\\nLiam   | SQL    | 88%',
        explain: 'SQL describes WHAT data you want: pick 3 columns, filter rows where progress >= 85, and sort highest first.'
      },
      cpp: {
        code: 'int sum = 0;\\nfor (int i = 1; i <= 5; i++) {\\n  sum += i;\\n}\\ncout << "Sum = " << sum;',
        out: 'Sum = 15',
        explain: 'C++ compiles directly to machine code for blazing speed; this for-loop accumulates 1 + 2 + 3 + 4 + 5.'
      },
      rust: {
        code: 'let status = 200;\\nmatch status {\\n  200 => println!("OK"),\\n  404 => println!("Not Found"),\\n  _ => println!("Other"),\\n}',
        out: 'OK',
        explain: 'Rust enforces exhaustive match checks at compile time so unexpected cases cannot crash your app at runtime.'
      }
    };

    const langGrid = document.getElementById('lang-grid');
    function renderLanguages(cat) {
      const list = cat === 'all' ? LANGUAGES : LANGUAGES.filter(function(l) { return l.cat === cat; });
      langGrid.innerHTML = list.map(function(l) {
        return '<article class="lang-card">' +
          '<div class="lang-meta"><h3>' + l.name + '</h3><span class="badge">' + l.level + '</span></div>' +
          '<p style="color:${v.textMuted};font-size:0.87rem;"><strong>Best for:</strong> ' + l.uses + '</p>' +
          '<div class="code-box" style="font-size:0.78rem;padding:0.75rem;">' + l.snippet.replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</div>' +
        '</article>';
      }).join('');
    }
    document.querySelectorAll('#lang-tabs .tab-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        document.querySelectorAll('#lang-tabs .tab-btn').forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        renderLanguages(btn.getAttribute('data-cat'));
      });
    });
    renderLanguages('${defaultLang}');

    const labSelect = document.getElementById('lab-select');
    const labCode = document.getElementById('lab-code');
    const labOutput = document.getElementById('lab-output');
    const labExplain = document.getElementById('lab-explain');
    function loadLab() {
      const item = LAB_SNIPPETS[labSelect.value] || LAB_SNIPPETS.python;
      labCode.textContent = item.code;
      labOutput.textContent = 'Ready — click "Run Snippet" to execute.';
      labExplain.textContent = '';
    }
    labSelect.addEventListener('change', loadLab);
    document.getElementById('btn-run-snippet').addEventListener('click', function() {
      const item = LAB_SNIPPETS[labSelect.value] || LAB_SNIPPETS.python;
      labOutput.textContent = '> Output:\\n' + item.out;
      labExplain.textContent = 'How it works: ' + item.explain;
    });
    loadLab();

    document.querySelectorAll('.quiz-option').forEach(function(btn) {
      btn.addEventListener('click', function() {
        const ok = btn.getAttribute('data-correct') === 'true';
        document.getElementById('quiz-feedback').textContent = ok
          ? 'Correct! JavaScript runs natively inside every modern browser alongside HTML and CSS.'
          : 'Not quite — try again! Think about which language runs directly inside Chrome, Firefox, and Safari.';
      });
    });
  </script>
</body>
</html>`;
}
