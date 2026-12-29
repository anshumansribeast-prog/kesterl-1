export function getDeveloperPortalHtml(): string {
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Vesper AI — Enterprise Developer API Gateway (v1)</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090B12;
      --card: #111522;
      --card-border: #1F273D;
      --accent: #8B5CF6;
      --accent-glow: rgba(139, 92, 246, 0.25);
      --cyan: #22D3EE;
      --emerald: #10B981;
      --rose: #F43F5E;
      --amber: #F59E0B;
      --text: #F1F5F9;
      --text-muted: #8E9AB0;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      line-height: 1.5;
      padding-bottom: 60px;
    }
    code, pre, .font-mono {
      font-family: 'JetBrains Mono', monospace;
    }
    header {
      background: rgba(17, 21, 34, 0.85);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--card-border);
      position: sticky;
      top: 0;
      z-index: 50;
      padding: 14px 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .brand-wrap {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-logo {
      width: 32px;
      height: 32px;
      background: linear-gradient(135deg, #7C3AED, #22D3EE);
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 16px;
      color: #fff;
      box-shadow: 0 0 16px var(--accent-glow);
    }
    .brand-title {
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }
    .brand-badge {
      font-size: 11px;
      background: rgba(139, 92, 246, 0.15);
      border: 1px solid rgba(139, 92, 246, 0.35);
      color: #C4B5FD;
      padding: 2px 8px;
      border-radius: 9999px;
      font-weight: 600;
    }
    .nav-actions {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
      transition: all 0.15s ease;
      border: 1px solid transparent;
    }
    .btn-primary {
      background: var(--accent);
      color: #fff;
    }
    .btn-primary:hover {
      background: #7C3AED;
      box-shadow: 0 0 14px var(--accent-glow);
    }
    .btn-outline {
      background: rgba(255, 255, 255, 0.04);
      border-color: var(--card-border);
      color: var(--text);
    }
    .btn-outline:hover {
      background: rgba(255, 255, 255, 0.08);
      border-color: #334155;
    }
    .container {
      max-width: 1240px;
      margin: 0 auto;
      padding: 28px 24px;
    }
    .hero-banner {
      background: linear-gradient(135deg, rgba(30, 27, 75, 0.5), rgba(15, 23, 42, 0.8));
      border: 1px solid var(--card-border);
      border-radius: 16px;
      padding: 28px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 20px;
    }
    .hero-h1 {
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.02em;
      margin-bottom: 6px;
    }
    .hero-desc {
      color: var(--text-muted);
      font-size: 14px;
      max-width: 650px;
    }
    .status-pills {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }
    .status-pill {
      display: flex;
      align-items: center;
      gap: 8px;
      background: rgba(17, 21, 34, 0.9);
      border: 1px solid var(--card-border);
      padding: 6px 12px;
      border-radius: 8px;
      font-size: 12px;
    }
    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--emerald);
      box-shadow: 0 0 8px rgba(16, 185, 129, 0.6);
    }
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
    }
    @media (max-width: 900px) {
      .grid-2 { grid-template-columns: 1fr; }
    }
    .card {
      background: var(--card);
      border: 1px solid var(--card-border);
      border-radius: 14px;
      overflow: hidden;
    }
    .card-header {
      padding: 16px 20px;
      border-bottom: 1px solid var(--card-border);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .card-title {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }
    .card-body {
      padding: 20px;
    }
    .endpoint-item {
      padding: 12px 14px;
      border: 1px solid var(--card-border);
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.02);
      margin-bottom: 12px;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .endpoint-item:hover, .endpoint-item.active {
      border-color: var(--accent);
      background: rgba(139, 92, 246, 0.06);
    }
    .endpoint-meta {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 13px;
    }
    .method-badge {
      font-size: 11px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 5px;
    }
    .method-get { background: rgba(34, 211, 238, 0.15); color: var(--cyan); border: 1px solid rgba(34, 211, 238, 0.3); }
    .method-post { background: rgba(16, 185, 129, 0.15); color: var(--emerald); border: 1px solid rgba(16, 185, 129, 0.3); }
    .endpoint-path {
      font-family: 'JetBrains Mono', monospace;
      font-weight: 600;
    }
    .endpoint-desc {
      font-size: 12px;
      color: var(--text-muted);
      margin-top: 4px;
    }
    .form-group {
      margin-bottom: 14px;
    }
    .form-label {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: var(--text-muted);
      margin-bottom: 6px;
    }
    .form-input, .form-textarea, .form-select {
      width: 100%;
      background: #090B12;
      border: 1px solid var(--card-border);
      border-radius: 8px;
      padding: 9px 12px;
      color: var(--text);
      font-size: 13px;
      outline: none;
      transition: border 0.15s ease;
    }
    .form-input:focus, .form-textarea:focus, .form-select:focus {
      border-color: var(--accent);
    }
    .form-textarea {
      font-family: 'JetBrains Mono', monospace;
      min-height: 130px;
      resize: vertical;
    }
    .response-pane {
      background: #06080F;
      border: 1px solid var(--card-border);
      border-radius: 10px;
      padding: 16px;
      margin-top: 14px;
      max-height: 380px;
      overflow-y: auto;
    }
    .response-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
      font-size: 12px;
    }
    .badge-status {
      padding: 2px 8px;
      border-radius: 5px;
      font-weight: 700;
      font-family: 'JetBrains Mono', monospace;
    }
    .status-200 { background: rgba(16, 185, 129, 0.2); color: var(--emerald); }
    .status-err { background: rgba(244, 63, 94, 0.2); color: var(--rose); }
    .tabs-bar {
      display: flex;
      gap: 6px;
      border-bottom: 1px solid var(--card-border);
      padding: 0 16px;
    }
    .tab-btn {
      padding: 10px 14px;
      font-size: 13px;
      font-weight: 600;
      color: var(--text-muted);
      background: none;
      border: none;
      border-bottom: 2px solid transparent;
      cursor: pointer;
    }
    .tab-btn.active {
      color: #fff;
      border-bottom-color: var(--accent);
    }
  </style>
</head>
<body>
  <header>
    <div class="brand-wrap">
      <div class="brand-logo">V</div>
      <div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="brand-title">VESPER AI</span>
          <span class="brand-badge">Developer API v1</span>
        </div>
      </div>
    </div>
    <div class="nav-actions">
      <a href="/#/backend" class="btn btn-outline">← In-App Backend Console</a>
      <a href="/api/v1/openapi.json" target="_blank" class="btn btn-outline">OpenAPI 3.0.3 Spec</a>
      <a href="/api/v1/health" target="_blank" class="btn btn-primary">Live Health Status</a>
    </div>
  </header>

  <div class="container">
    <div class="hero-banner">
      <div>
        <h1 class="hero-h1">Vesper Enterprise Developer Gateway</h1>
        <p class="hero-desc">Production-grade AI backend with multi-model routing, SSE streaming, RAG knowledge retrieval, tiered caching, and OpenAI-compatible developer APIs.</p>
      </div>
      <div class="status-pills">
        <div class="status-pill">
          <div class="status-dot" id="health-dot"></div>
          <span id="health-status">Checking services...</span>
        </div>
        <div class="status-pill">
          <span style="color:var(--text-muted)">Cache Engine:</span>
          <span id="cache-engine" style="font-weight:600; color:var(--cyan)">Memory (TTL+LRU)</span>
        </div>
        <div class="status-pill">
          <span style="color:var(--text-muted)">Queue Status:</span>
          <span id="queue-status" style="font-weight:600; color:var(--emerald)">Active (Priority)</span>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <!-- Left Column: Endpoints Index -->
      <div class="card">
        <div class="card-header">
          <span class="card-title">REST & SSE Endpoints</span>
          <span style="font-size:12px; color:var(--text-muted)">Click to load into Playground</span>
        </div>
        <div class="card-body">
          <div class="endpoint-item active" data-key="chat" onclick="loadEndpoint('chat', this)">
            <div class="endpoint-meta">
              <span class="method-badge method-post">POST</span>
              <span class="endpoint-path">/api/v1/chat/completions</span>
            </div>
            <div class="endpoint-desc">OpenAI-compatible chat completion with multi-provider fallback & SSE streaming.</div>
          </div>

          <div class="endpoint-item" data-key="models" onclick="loadEndpoint('models', this)">
            <div class="endpoint-meta">
              <span class="method-badge method-get">GET</span>
              <span class="endpoint-path">/api/v1/models</span>
            </div>
            <div class="endpoint-desc">List supported AI models (Gemini, Claude, GPT, Groq, Ollama) and capability matrices.</div>
          </div>

          <div class="endpoint-item" data-key="embeddings" onclick="loadEndpoint('embeddings', this)">
            <div class="endpoint-meta">
              <span class="method-badge method-post">POST</span>
              <span class="endpoint-path">/api/v1/embeddings</span>
            </div>
            <div class="endpoint-desc">Generate vector embeddings (gemini-embedding-2) for semantic search & retrieval.</div>
          </div>

          <div class="endpoint-item" data-key="files" onclick="loadEndpoint('files', this)">
            <div class="endpoint-meta">
              <span class="method-badge method-post">POST</span>
              <span class="endpoint-path">/api/v1/files</span>
            </div>
            <div class="endpoint-desc">Document ingestion pipeline with text extraction, semantic chunking & embeddings.</div>
          </div>

          <div class="endpoint-item" data-key="health" onclick="loadEndpoint('health', this)">
            <div class="endpoint-meta">
              <span class="method-badge method-get">GET</span>
              <span class="endpoint-path">/api/v1/health</span>
            </div>
            <div class="endpoint-desc">Deep service health diagnostics for PostgreSQL, SQLite, Cache, Queue, and AI models.</div>
          </div>

          <div class="endpoint-item" data-key="usage" onclick="loadEndpoint('usage', this)">
            <div class="endpoint-meta">
              <span class="method-badge method-get">GET</span>
              <span class="endpoint-path">/api/v1/usage</span>
            </div>
            <div class="endpoint-desc">Fetch token consumption breakdown, 5-hour quota window reset timers, and costs.</div>
          </div>

          <div class="endpoint-item" data-key="conversations" onclick="loadEndpoint('conversations', this)">
            <div class="endpoint-meta">
              <span class="method-badge method-get">GET</span>
              <span class="endpoint-path">/api/v1/conversations</span>
            </div>
            <div class="endpoint-desc">List user conversations, message counts, and conversation continuity state.</div>
          </div>

          <div class="endpoint-item" data-key="account" onclick="loadEndpoint('account', this)">
            <div class="endpoint-meta">
              <span class="method-badge method-get">GET</span>
              <span class="endpoint-path">/api/v1/account</span>
            </div>
            <div class="endpoint-desc">Inspect the authenticated user account profile, role, and active subscription plan.</div>
          </div>
        </div>
      </div>

      <!-- Right Column: Interactive Playground -->
      <div class="card">
        <div class="card-header">
          <span class="card-title" id="playground-title">API Playground</span>
          <button class="btn btn-primary" id="btn-run" onclick="executeApiCall()">Execute Call ▶</button>
        </div>
        <div class="card-body">
          <div class="form-group">
            <label class="form-label">Authorization Token (Bearer API Key or Session)</label>
            <input type="text" id="api-token" class="form-input" placeholder="Pass Bearer token or leave blank if signed in with cookie" />
          </div>

          <div class="form-group">
            <div style="display:flex; gap:10px;">
              <div style="width:110px;">
                <label class="form-label">Method</label>
                <input type="text" id="api-method" class="form-input" readonly value="POST" />
              </div>
              <div style="flex:1;">
                <label class="form-label">Endpoint URL</label>
                <input type="text" id="api-url" class="form-input" readonly value="/api/v1/chat/completions" />
              </div>
            </div>
          </div>

          <div class="form-group" id="body-group">
            <label class="form-label">JSON Request Body</label>
            <textarea id="api-body" class="form-textarea"></textarea>
          </div>

          <div class="response-pane">
            <div class="response-header">
              <div style="display:flex; align-items:center; gap:8px;">
                <span style="font-weight:600; color:var(--text-muted)">Response</span>
                <span id="resp-status" class="badge-status status-200" style="display:none">200 OK</span>
              </div>
              <span id="resp-time" style="color:var(--text-muted); font-size:11px">Ready</span>
            </div>
            <pre id="resp-body" style="font-size:12px; color:#A7F3D0; overflow-x:auto;">Click 'Execute Call' to run request...</pre>
          </div>
        </div>
      </div>
    </div>
  </div>

  <script>
    const ENDPOINTS = {
      chat: {
        method: 'POST',
        path: '/api/v1/chat/completions',
        title: 'POST /api/v1/chat/completions (OpenAI Compatible)',
        body: JSON.stringify({
          model: 'gemini-2.5-flash',
          messages: [
            { role: 'system', content: 'You are Vesper, an enterprise-grade AI system.' },
            { role: 'user', content: 'Explain the difference between synchronous execution and background queues in 2 bullet points.' }
          ],
          temperature: 0.7,
          max_tokens: 500,
          stream: false
        }, null, 2)
      },
      models: {
        method: 'GET',
        path: '/api/v1/models',
        title: 'GET /api/v1/models (Capability Matrix)',
        body: ''
      },
      embeddings: {
        method: 'POST',
        path: '/api/v1/embeddings',
        title: 'POST /api/v1/embeddings',
        body: JSON.stringify({
          input: 'Vector representations for enterprise RAG and semantic retrieval'
        }, null, 2)
      },
      files: {
        method: 'POST',
        path: '/api/v1/files',
        title: 'POST /api/v1/files (Document Ingestion)',
        body: JSON.stringify({
          filename: 'infrastructure-architecture.md',
          title: 'Infrastructure Architecture',
          content: '# Architecture Overview\\nVesper employs a distributed architecture with pgvector and Redis caching.'
        }, null, 2)
      },
      health: {
        method: 'GET',
        path: '/api/v1/health',
        title: 'GET /api/v1/health',
        body: ''
      },
      usage: {
        method: 'GET',
        path: '/api/v1/usage',
        title: 'GET /api/v1/usage',
        body: ''
      },
      conversations: {
        method: 'GET',
        path: '/api/v1/conversations',
        title: 'GET /api/v1/conversations',
        body: ''
      },
      account: {
        method: 'GET',
        path: '/api/v1/account',
        title: 'GET /api/v1/account',
        body: ''
      }
    };

    let currentEndpoint = 'chat';

    function loadEndpoint(key, triggerEl) {
      currentEndpoint = key;
      const def = ENDPOINTS[key];
      document.querySelectorAll('.endpoint-item').forEach(el => el.classList.remove('active'));
      const activeEl = triggerEl || (typeof event !== 'undefined' && event && event.currentTarget) || document.querySelector('[data-key="' + key + '"]');
      if (activeEl && activeEl.classList) {
        activeEl.classList.add('active');
      }

      document.getElementById('playground-title').textContent = def.title;
      document.getElementById('api-method').value = def.method;
      document.getElementById('api-url').value = def.path;
      document.getElementById('api-body').value = def.body;
      document.getElementById('body-group').style.display = def.method === 'GET' ? 'none' : 'block';
    }

    async function executeApiCall() {
      const def = ENDPOINTS[currentEndpoint];
      const method = def.method;
      const url = def.path;
      const token = document.getElementById('api-token').value.trim();
      const statusBadge = document.getElementById('resp-status');
      const timeBadge = document.getElementById('resp-time');
      const respPre = document.getElementById('resp-body');
      const runBtn = document.getElementById('btn-run');

      runBtn.disabled = true;
      runBtn.textContent = 'Executing...';
      timeBadge.textContent = 'Waiting for response...';
      statusBadge.style.display = 'none';

      const headers = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = token.startsWith('Bearer ') ? token : 'Bearer ' + token;
      }

      const options = { method, headers };
      if (method !== 'GET') {
        options.body = document.getElementById('api-body').value;
      }

      const t0 = performance.now();
      try {
        const res = await fetch(url, options);
        const t1 = performance.now();
        const latency = Math.round(t1 - t0);
        timeBadge.textContent = latency + ' ms';
        statusBadge.textContent = res.status + ' ' + res.statusText;
        statusBadge.className = 'badge-status ' + (res.ok ? 'status-200' : 'status-err');
        statusBadge.style.display = 'inline-block';

        const rawText = await res.text();
        try {
          const json = JSON.parse(rawText);
          respPre.textContent = JSON.stringify(json, null, 2);
        } catch {
          respPre.textContent = rawText || '(empty response)';
        }
        respPre.style.color = res.ok ? '#A7F3D0' : '#FECDD3';
      } catch (err) {
        statusBadge.textContent = 'Error';
        statusBadge.className = 'badge-status status-err';
        statusBadge.style.display = 'inline-block';
        respPre.textContent = String(err.message || err);
        respPre.style.color = '#FECDD3';
      } finally {
        runBtn.disabled = false;
        runBtn.textContent = 'Execute Call ▶';
      }
    }

    // Auto-fetch health on load
    async function checkHealth() {
      try {
        const res = await fetch('/api/v1/health');
        const data = await res.json();
        const healthy = res.ok && data.status === 'healthy';
        document.getElementById('health-status').textContent = healthy ? 'All Systems Operational' : 'Degraded';
        document.getElementById('health-dot').style.background = healthy ? '#10B981' : '#F59E0B';
        if (data.services && data.services.cache) {
          document.getElementById('cache-engine').textContent = data.services.cache.engine + ' (' + (data.services.cache.hit_rate_pct || 0) + '% hit)';
        }
        if (data.services && data.services.background_queue) {
          const q = data.services.background_queue;
          document.getElementById('queue-status').textContent = 'Active (' + (q.pending_jobs || 0) + ' pending · ' + (q.completed_jobs || 0) + ' done)';
        }
      } catch (e) {
        document.getElementById('health-status').textContent = 'Offline';
        document.getElementById('health-dot').style.background = '#F43F5E';
      }
    }

    // Initialize
    loadEndpoint('chat');
    checkHealth();
  </script>
</body>
</html>`;
}
