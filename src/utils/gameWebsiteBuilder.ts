import type {
  DomainVisualIdentity,
  WebsiteArchitecturePlan,
  WebsiteIntentAnalysis,
} from './websiteEngine.ts';

export function buildPlayableGameWebsite(
  title: string,
  navHtml: string,
  v: DomainVisualIdentity,
  plan: WebsiteArchitecturePlan,
  intent: WebsiteIntentAnalysis,
): string {
  const rawQ = intent.rawPrompt.toLowerCase();
  let defaultMode = 'space';
  if (/\b(maze|labyrinth|dungeon|escape|fps|first[- ]person|raycast|3d shooter|corridor|wolfenstein|doom)\b/i.test(rawQ)) {
    defaultMode = 'maze3d';
  } else if (/\b(3d|race|racer|racing|car|drive|driving|highway|tunnel|drift|voxel|3d runner)\b/i.test(rawQ) && !/\b(snake|brick|breaker|math)\b/i.test(rawQ)) {
    defaultMode = 'racer3d';
  } else if (/\b(snake|serpent|nibbler)\b/i.test(rawQ)) {
    defaultMode = 'snake';
  } else if (/\b(brick|breaker|breakout|arkanoid|pong|paddle)\b/i.test(rawQ)) {
    defaultMode = 'breaker';
  } else if (/\b(math|algebra|arithmetic|equation)\b/i.test(rawQ)) {
    defaultMode = 'math';
  }

  const initialDesc =
    defaultMode === 'racer3d'
      ? '3D Perspective Racer: steer with A/D or Left/Right, hold W/Up to accelerate, Space for Nitro Boost, dodge oncoming traffic!'
      : defaultMode === 'maze3d'
        ? '3D First-Person Raycast Escape: W/S or Up/Down to walk, A/D or Left/Right to turn, collect glowing orbs and reach the exit portal!'
        : defaultMode === 'snake'
          ? 'Use arrow keys or WASD to steer the cyber snake, eat glowing data nodes, and avoid colliding with walls or yourself.'
          : defaultMode === 'breaker'
            ? 'Move the paddle with arrow keys or A/D to smash all neon bricks with the bouncing energy ball.'
            : defaultMode === 'math'
              ? 'Solve algebra equations before the timer runs out by clicking the correct answer tile.'
              : 'Use arrow keys or WASD to navigate, Spacebar to shoot, and dodge enemy fire.';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — Interactive HTML5 Game</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      background: #05070d;
      color: #f1f5f9;
      font-family: ${v.bodyFont};
      -webkit-font-smoothing: antialiased;
      line-height: 1.6;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 30;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1.5rem;
      padding: 0.85rem 2rem;
      background: #090d16;
      border-bottom: 1px solid #1a2233;
    }
    .brand {
      font-family: ${v.displayFont};
      font-size: 1.05rem;
      font-weight: 700;
      color: #38bdf8;
      text-decoration: none;
      letter-spacing: -0.01em;
      display: flex;
      align-items: center;
      gap: 0.45rem;
      white-space: nowrap;
      flex-shrink: 0;
      max-width: 48%;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    nav { display: flex; flex-wrap: wrap; gap: 1.15rem; font-size: 0.9rem; }
    nav a {
      color: #94a3b8;
      text-decoration: none;
      font-weight: 500;
      white-space: nowrap;
      transition: color 150ms ease;
    }
    nav a:hover { color: #38bdf8; }
    .header-actions { display: flex; align-items: center; gap: 0.55rem; flex-shrink: 0; }
    .btn-sound, .btn-action {
      background: #111827;
      border: 1px solid #283548;
      color: #f1f5f9;
      padding: 0.4rem 0.75rem;
      border-radius: 0.5rem;
      font-size: 0.8rem;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      white-space: nowrap;
      flex-shrink: 0;
      transition: all 150ms ease;
    }
    .btn-sound:hover, .btn-action:hover {
      background: #1e293b;
      border-color: #38bdf8;
      color: #38bdf8;
    }
    .hi-score-pill {
      font-family: ${v.monoFont};
      font-size: 0.78rem;
      background: rgba(56, 189, 248, 0.1);
      border: 1px solid rgba(56, 189, 248, 0.25);
      color: #38bdf8;
      padding: 0.35rem 0.65rem;
      border-radius: 9999px;
      font-weight: 600;
      white-space: nowrap;
      flex-shrink: 0;
    }
    main {
      flex: 1;
      width: 100%;
      max-width: 1000px;
      margin: 0 auto;
      padding: 1.5rem 1rem 3rem;
      display: flex;
      flex-direction: column;
      gap: 2rem;
    }
    .arcade-cabinet {
      background: #0a0e1a;
      border: 1px solid #1e293b;
      border-radius: 1rem;
      overflow: hidden;
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.6), 0 0 30px rgba(56, 189, 248, 0.12);
    }
    .cabinet-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.85rem 1.25rem;
      background: #0f1523;
      border-bottom: 1px solid #1e293b;
    }
    .mode-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
      background: #070a12;
      padding: 0.25rem;
      border-radius: 0.6rem;
      border: 1px solid #1a2233;
      max-width: 100%;
    }
    .mode-tab {
      background: transparent;
      border: none;
      color: #94a3b8;
      padding: 0.4rem 0.75rem;
      border-radius: 0.45rem;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 150ms ease;
    }
    .mode-tab.active {
      background: #0284c7;
      color: #ffffff;
      box-shadow: 0 2px 8px rgba(2, 132, 199, 0.35);
    }
    .hud-bar {
      display: flex;
      align-items: center;
      gap: 1.25rem;
      font-family: ${v.monoFont};
      font-size: 0.9rem;
    }
    .hud-item { display: flex; align-items: center; gap: 0.4rem; }
    .hud-label { color: #64748b; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
    .hud-val { color: #38bdf8; font-weight: 700; }
    .canvas-container {
      position: relative;
      width: 100%;
      background: #020408;
      display: flex;
      align-items: center;
      justify-content: center;
      aspect-ratio: 16 / 9.6;
      max-height: 520px;
      overflow: hidden;
    }
    canvas {
      width: 100%;
      height: 100%;
      display: block;
      cursor: crosshair;
    }
    .overlay-screen {
      position: absolute;
      inset: 0;
      background: rgba(5, 7, 13, 0.88);
      backdrop-filter: blur(4px);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1.25rem;
      padding: 2rem;
      text-align: center;
      z-index: 10;
      transition: opacity 200ms ease;
    }
    .overlay-screen.hidden {
      display: none;
    }
    .overlay-title {
      font-family: ${v.displayFont};
      font-size: 2.2rem;
      font-weight: 800;
      color: #f8fafc;
      letter-spacing: -0.02em;
      text-shadow: 0 0 20px rgba(56, 189, 248, 0.4);
    }
    .overlay-subtitle {
      max-width: 480px;
      color: #94a3b8;
      font-size: 0.95rem;
      line-height: 1.5;
    }
    .btn-start {
      background: linear-gradient(135deg, #0284c7 0%, #06b6d4 100%);
      color: #ffffff;
      font-family: ${v.displayFont};
      border: none;
      padding: 0.85rem 2.25rem;
      border-radius: 0.6rem;
      font-size: 1.05rem;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 4px 15px rgba(2, 132, 199, 0.45);
      transition: transform 150ms ease, box-shadow 150ms ease;
    }
    .btn-start:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 20px rgba(2, 132, 199, 0.6);
    }
    .virtual-controls {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.85rem 1.25rem;
      background: #090d16;
      border-top: 1px solid #1a2233;
      user-select: none;
      touch-action: manipulation;
    }
    .dpad {
      display: grid;
      grid-template-columns: repeat(3, 44px);
      grid-template-rows: repeat(2, 40px);
      gap: 4px;
    }
    .dbtn, .fire-btn {
      background: #151d2c;
      border: 1px solid #283548;
      color: #f1f5f9;
      border-radius: 0.45rem;
      font-size: 0.95rem;
      font-weight: bold;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      touch-action: none;
    }
    .dbtn:active, .fire-btn:active {
      background: #0284c7;
      color: #ffffff;
    }
    .fire-btn {
      width: 110px;
      height: 60px;
      background: #dc2626;
      border-color: #ef4444;
      font-family: ${v.displayFont};
      font-size: 1rem;
      font-weight: 800;
      letter-spacing: 0.05em;
      box-shadow: 0 4px 12px rgba(220, 38, 38, 0.35);
    }
    .fire-btn:active {
      background: #b91c1c;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
      gap: 1.25rem;
    }
    .panel {
      background: #090d16;
      border: 1px solid #1a2233;
      border-radius: 0.75rem;
      padding: 1.25rem;
    }
    .panel h2 {
      font-family: ${v.displayFont};
      font-size: 1.15rem;
      color: #f8fafc;
      margin-bottom: 0.75rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .key-badge {
      display: inline-block;
      background: #1e293b;
      border: 1px solid #334155;
      color: #38bdf8;
      font-family: ${v.monoFont};
      padding: 0.15rem 0.45rem;
      border-radius: 0.3rem;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .keys-list {
      display: grid;
      gap: 0.6rem;
      font-size: 0.88rem;
      color: #94a3b8;
    }
    .keys-list li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.4rem;
    }
    .score-list {
      display: grid;
      gap: 0.5rem;
      font-family: ${v.monoFont};
      font-size: 0.88rem;
    }
    .score-item {
      display: flex;
      justify-content: space-between;
      padding: 0.4rem 0.6rem;
      background: #0f1523;
      border-radius: 0.4rem;
      border-left: 3px solid #0284c7;
    }
    footer {
      text-align: center;
      padding: 2rem 1rem;
      font-size: 0.85rem;
      color: #64748b;
      border-top: 1px solid #1a2233;
      background: #060911;
    }
    @media (max-width: 840px) {
      header { padding: 0.75rem 1rem; gap: 0.75rem; }
      nav { display: none; }
      .cabinet-header { flex-direction: column; align-items: flex-start; }
      .hud-bar { width: 100%; justify-content: space-between; flex-wrap: wrap; gap: 0.75rem; }
    }
    @media (max-width: 480px) {
      header { padding: 0.6rem 0.75rem; gap: 0.4rem; }
      .brand { font-size: 0.9rem; max-width: 38%; }
      .header-actions { gap: 0.35rem; }
      .hi-score-pill { padding: 0.25rem 0.45rem; font-size: 0.72rem; }
      .btn-sound, .btn-action { padding: 0.28rem 0.5rem; font-size: 0.72rem; }
      .fire-btn { width: 88px; height: 52px; font-size: 0.88rem; }
    }
  </style>
</head>
<body>
  <header>
    <a href="#game-cabinet" class="brand">🎮 ${title}</a>
    <nav>${navHtml}</nav>
    <div class="header-actions">
      <div class="hi-score-pill">HIGH: <span id="top-hi-score">0</span></div>
      <button type="button" class="btn-sound" id="btn-sound-toggle" aria-label="Toggle Sound">🔊 Sound</button>
      <button type="button" class="btn-action" id="btn-pause-toggle">⏸ Pause</button>
    </div>
  </header>

  <main>
    <section class="arcade-cabinet" id="game-cabinet">
      <div class="cabinet-header">
        <div class="mode-tabs" role="tablist">
          <button type="button" class="mode-tab ${defaultMode === 'racer3d' ? 'active' : ''}" data-mode="racer3d">🏎 3D Racer</button>
          <button type="button" class="mode-tab ${defaultMode === 'maze3d' ? 'active' : ''}" data-mode="maze3d">🧭 3D Maze</button>
          <button type="button" class="mode-tab ${defaultMode === 'space' ? 'active' : ''}" data-mode="space">🚀 Space</button>
          <button type="button" class="mode-tab ${defaultMode === 'snake' ? 'active' : ''}" data-mode="snake">🐍 Snake</button>
          <button type="button" class="mode-tab ${defaultMode === 'breaker' ? 'active' : ''}" data-mode="breaker">🧱 Breaker</button>
          <button type="button" class="mode-tab ${defaultMode === 'math' ? 'active' : ''}" data-mode="math">⚡ Math</button>
        </div>
        <div class="hud-bar">
          <div class="hud-item"><span class="hud-label">Score</span><span class="hud-val" id="hud-score">0</span></div>
          <div class="hud-item"><span class="hud-label">Multiplier</span><span class="hud-val" id="hud-mult">1x</span></div>
          <div class="hud-item"><span class="hud-label">Lives</span><span class="hud-val" id="hud-lives">♥♥♥</span></div>
          <div class="hud-item"><span class="hud-label">Level</span><span class="hud-val" id="hud-wave">1</span></div>
        </div>
      </div>

      <div class="canvas-container" id="game-viewport">
        <canvas id="game-canvas" width="800" height="480"></canvas>
        <div class="overlay-screen" id="overlay-screen">
          <h1 class="overlay-title" id="overlay-heading">${title}</h1>
          <p class="overlay-subtitle" id="overlay-desc">${initialDesc}</p>
          <button type="button" class="btn-start" id="btn-start-play">${defaultMode === 'racer3d' ? 'START 3D RACE' : defaultMode === 'maze3d' ? 'ENTER 3D MAZE' : 'LAUNCH MISSION'}</button>
        </div>
      </div>

      <div class="virtual-controls" id="touch-controls">
        <div class="dpad">
          <button type="button" class="dbtn" id="ctrl-up" style="grid-column: 2; grid-row: 1;">▲</button>
          <button type="button" class="dbtn" id="ctrl-left" style="grid-column: 1; grid-row: 2;">◀</button>
          <button type="button" class="dbtn" id="ctrl-down" style="grid-column: 2; grid-row: 2;">▼</button>
          <button type="button" class="dbtn" id="ctrl-right" style="grid-column: 3; grid-row: 2;">▶</button>
        </div>
        <button type="button" class="fire-btn" id="ctrl-fire">FIRE 💥</button>
      </div>
    </section>

    <div class="info-grid">
      <section class="panel" id="controls">
        <h2>🕹 Controls Guide</h2>
        <ul class="keys-list">
          <li><span>Move Up / Down / Left / Right</span> <span><span class="key-badge">WASD</span> or <span class="key-badge">▲▼◀▶</span></span></li>
          <li><span>Fire Lasers / Action</span> <span><span class="key-badge">Space</span> or <span class="key-badge">Click</span></span></li>
          <li><span>Pause / Resume</span> <span><span class="key-badge">P</span> or <span class="key-badge">Esc</span></span></li>
          <li><span>Restart Current Mode</span> <span><span class="key-badge">Enter</span></span></li>
          <li><span>Mobile &amp; Touch</span> <span>On-screen D-Pad + Fire button</span></li>
        </ul>
      </section>

      <section class="panel" id="scores">
        <h2>🏆 Session Leaderboard</h2>
        <div class="score-list" id="score-records">
          <div class="score-item"><span>🏎 3D Neon Racer Record</span><strong id="rec-racer3d">0</strong></div>
          <div class="score-item"><span>🧭 3D Maze Escape Record</span><strong id="rec-maze3d">0</strong></div>
          <div class="score-item"><span>🚀 Space Arcade Record</span><strong id="rec-space">0</strong></div>
          <div class="score-item"><span>🐍 Cyber Snake Record</span><strong id="rec-snake">0</strong></div>
          <div class="score-item"><span>🧱 Brick Breaker Record</span><strong id="rec-breaker">0</strong></div>
          <div class="score-item"><span>⚡ Math Blitz Record</span><strong id="rec-math">0</strong></div>
        </div>
      </section>
    </div>
  </main>

  <footer>
    ${title} · Powered by Vesper Interactive 2D &amp; 3D Game Studio
  </footer>

  <script>
    (function() {
      // Audio Synthesizer (Zero external files, pure Web Audio API)
      const AudioSys = {
        ctx: null,
        muted: false,
        init: function() {
          if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (AC) this.ctx = new AC();
          }
          if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
          }
        },
        toggleSound: function() {
          this.muted = !this.muted;
          return this.muted;
        },
        laser: function() {
          if (this.muted || !this.ctx) return;
          try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(880, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(120, this.ctx.currentTime + 0.12);
            gain.gain.setValueAtTime(0.18, this.ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0.01, this.ctx.currentTime + 0.12);
            osc.connect(gain); gain.connect(this.ctx.destination);
            osc.start(); osc.stop(this.ctx.currentTime + 0.12);
          } catch(e) {}
        },
        explosion: function() {
          if (this.muted || !this.ctx) return;
          try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(140, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(30, this.ctx.currentTime + 0.25);
            gain.gain.setValueAtTime(0.28, this.ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0.01, this.ctx.currentTime + 0.25);
            osc.connect(gain); gain.connect(this.ctx.destination);
            osc.start(); osc.stop(this.ctx.currentTime + 0.25);
          } catch(e) {}
        },
        pickup: function() {
          if (this.muted || !this.ctx) return;
          try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(523.25, this.ctx.currentTime);
            osc.frequency.setValueAtTime(659.25, this.ctx.currentTime + 0.08);
            osc.frequency.setValueAtTime(783.99, this.ctx.currentTime + 0.16);
            gain.gain.setValueAtTime(0.18, this.ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0.01, this.ctx.currentTime + 0.24);
            osc.connect(gain); gain.connect(this.ctx.destination);
            osc.start(); osc.stop(this.ctx.currentTime + 0.24);
          } catch(e) {}
        },
        gameOver: function() {
          if (this.muted || !this.ctx) return;
          try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(320, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(80, this.ctx.currentTime + 0.45);
            gain.gain.setValueAtTime(0.25, this.ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0.01, this.ctx.currentTime + 0.45);
            osc.connect(gain); gain.connect(this.ctx.destination);
            osc.start(); osc.stop(this.ctx.currentTime + 0.45);
          } catch(e) {}
        }
      };

      const canvas = document.getElementById('game-canvas');
      const ctx = canvas.getContext('2d');
      const overlay = document.getElementById('overlay-screen');
      const overlayHeading = document.getElementById('overlay-heading');
      const overlayDesc = document.getElementById('overlay-desc');
      const btnStart = document.getElementById('btn-start-play');
      const hudScore = document.getElementById('hud-score');
      const hudMult = document.getElementById('hud-mult');
      const hudLives = document.getElementById('hud-lives');
      const hudWave = document.getElementById('hud-wave');
      const topHiScore = document.getElementById('top-hi-score');

      let currentMode = '${defaultMode}';
      let state = 'menu'; // 'menu', 'playing', 'paused', 'gameover'
      let score = 0;
      let multiplier = 1;
      let lives = 3;
      let wave = 1;
      let animId = null;
      let lastTime = 0;

      // Key Tracking
      const keys = {};
      window.addEventListener('keydown', function(e) {
        keys[e.code] = true;
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
          e.preventDefault();
        }
        if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
        if (e.code === 'Enter' && (state === 'menu' || state === 'gameover')) startGame();
      });
      window.addEventListener('keyup', function(e) {
        keys[e.code] = false;
      });

      // Touch / Virtual button bindings
      function bindTouch(id, code) {
        const el = document.getElementById(id);
        if (!el) return;
        const setKey = function(val) {
          keys[code] = val;
          AudioSys.init();
        };
        el.addEventListener('pointerdown', function(e) { e.preventDefault(); setKey(true); });
        el.addEventListener('pointerup', function(e) { e.preventDefault(); setKey(false); });
        el.addEventListener('pointerleave', function(e) { setKey(false); });
      }
      bindTouch('ctrl-up', 'ArrowUp');
      bindTouch('ctrl-down', 'ArrowDown');
      bindTouch('ctrl-left', 'ArrowLeft');
      bindTouch('ctrl-right', 'ArrowRight');
      bindTouch('ctrl-fire', 'Space');

      // Audio Toggle
      const soundBtn = document.getElementById('btn-sound-toggle');
      soundBtn.addEventListener('click', function() {
        AudioSys.init();
        const isMuted = AudioSys.toggleSound();
        soundBtn.textContent = isMuted ? '🔇 Muted' : '🔊 Sound';
      });

      // Pause button
      document.getElementById('btn-pause-toggle').addEventListener('click', togglePause);

      // Mode Switcher Tabs
      document.querySelectorAll('.mode-tab').forEach(function(tab) {
        tab.addEventListener('click', function() {
          document.querySelectorAll('.mode-tab').forEach(function(t) { t.classList.remove('active'); });
          tab.classList.add('active');
          currentMode = tab.getAttribute('data-mode');
          initMode(currentMode);
        });
      });

      btnStart.addEventListener('click', function() {
        AudioSys.init();
        startGame();
      });

      // Safe Local Storage with memory fallback
      const memStore = {};
      function getHigh(mode) {
        try {
          return parseInt(window.localStorage.getItem('kestrel_hi_' + mode) || '0', 10);
        } catch(e) {
          return memStore['kestrel_hi_' + mode] || 0;
        }
      }
      function saveHigh(mode, val) {
        try {
          if (val > getHigh(mode)) {
            window.localStorage.setItem('kestrel_hi_' + mode, String(val));
          }
        } catch(e) {
          if (val > (memStore['kestrel_hi_' + mode] || 0)) {
            memStore['kestrel_hi_' + mode] = val;
          }
        }
        updateRecordsUI();
      }
      function updateRecordsUI() {
        ['racer3d', 'maze3d', 'space', 'snake', 'breaker', 'math'].forEach(function(m) {
          const el = document.getElementById('rec-' + m);
          if (el) el.textContent = String(getHigh(m));
        });
        topHiScore.textContent = String(getHigh(currentMode));
      }
      updateRecordsUI();

      // ==========================================
      // GAME 1: SPACE ARCADE (Cosmic Defender)
      // ==========================================
      const SpaceGame = {
        player: { x: 400, y: 400, w: 32, h: 32, speed: 6, shootCooldown: 0, invulnerable: 0 },
        bullets: [],
        enemies: [],
        particles: [],
        floatingTexts: [],
        stars: [],
        spawnTimer: 0,
        shake: 0,
        init: function() {
          this.player.x = 400;
          this.player.y = 400;
          this.bullets = [];
          this.enemies = [];
          this.particles = [];
          this.floatingTexts = [];
          this.stars = [];
          for (let i = 0; i < 80; i++) {
            this.stars.push({
              x: Math.random() * canvas.width,
              y: Math.random() * canvas.height,
              size: Math.random() * 2 + 0.5,
              speed: Math.random() * 1.5 + 0.5,
              brightness: Math.random()
            });
          }
        },
        update: function(dt) {
          // Stars
          for (let s of this.stars) {
            s.y += s.speed;
            if (s.y > canvas.height) { s.y = 0; s.x = Math.random() * canvas.width; }
          }
          if (this.shake > 0) this.shake -= 0.8;

          // Player controls
          const p = this.player;
          if (keys['ArrowLeft'] || keys['KeyA']) p.x -= p.speed;
          if (keys['ArrowRight'] || keys['KeyD']) p.x += p.speed;
          if (keys['ArrowUp'] || keys['KeyW']) p.y -= p.speed;
          if (keys['ArrowDown'] || keys['KeyS']) p.y += p.speed;
          p.x = Math.max(16, Math.min(canvas.width - 16, p.x));
          p.y = Math.max(16, Math.min(canvas.height - 16, p.y));

          // Shooting
          if (p.shootCooldown > 0) p.shootCooldown -= dt;
          if ((keys['Space'] || keys['Spacebar']) && p.shootCooldown <= 0) {
            this.bullets.push({ x: p.x - 8, y: p.y - 14, vx: 0, vy: -12 });
            this.bullets.push({ x: p.x + 8, y: p.y - 14, vx: 0, vy: -12 });
            AudioSys.laser();
            p.shootCooldown = 160; // ms
          }

          if (p.invulnerable > 0) p.invulnerable -= dt;

          // Update Bullets
          for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            b.y += b.vy;
            if (b.y < -10) this.bullets.splice(i, 1);
          }

          // Spawn Enemies
          this.spawnTimer += dt;
          const spawnInterval = Math.max(400, 1400 - wave * 120);
          if (this.spawnTimer > spawnInterval) {
            this.spawnTimer = 0;
            const isCruiser = Math.random() < 0.25;
            this.enemies.push({
              x: Math.random() * (canvas.width - 60) + 30,
              y: -30,
              w: isCruiser ? 36 : 24,
              h: isCruiser ? 36 : 24,
              hp: isCruiser ? 3 : 1,
              maxHp: isCruiser ? 3 : 1,
              speed: isCruiser ? 1.5 : (2.2 + wave * 0.3),
              type: isCruiser ? 'cruiser' : 'drone',
              color: isCruiser ? '#c084fc' : '#f87171'
            });
          }

          // Update Enemies
          for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            e.y += e.speed;

            // Check bullet hits
            for (let j = this.bullets.length - 1; j >= 0; j--) {
              const b = this.bullets[j];
              const dist = Math.hypot(b.x - e.x, b.y - e.y);
              if (dist < (e.w / 2 + 6)) {
                this.bullets.splice(j, 1);
                e.hp -= 1;
                this.spawnSparks(b.x, b.y, e.color, 6);
                if (e.hp <= 0) {
                  const pts = (e.type === 'cruiser' ? 250 : 100) * multiplier;
                  score += pts;
                  multiplier = Math.min(5, multiplier + 1);
                  this.floatingTexts.push({ x: e.x, y: e.y, text: '+' + pts, alpha: 1 });
                  this.spawnSparks(e.x, e.y, e.color, 24);
                  AudioSys.explosion();
                  this.enemies.splice(i, 1);
                  if (score >= wave * 1000) {
                    wave += 1;
                    AudioSys.pickup();
                    this.floatingTexts.push({ x: 400, y: 200, text: 'WAVE ' + wave, alpha: 1, scale: 2 });
                  }
                  break;
                }
              }
            }

            // Check collision with player
            if (p.invulnerable <= 0 && Math.hypot(p.x - e.x, p.y - e.y) < (e.w / 2 + 14)) {
              lives -= 1;
              multiplier = 1;
              p.invulnerable = 1500;
              this.shake = 12;
              this.spawnSparks(p.x, p.y, '#38bdf8', 20);
              AudioSys.explosion();
              if (lives <= 0) {
                gameOver();
                return;
              }
            }

            if (e.y > canvas.height + 40) {
              this.enemies.splice(i, 1);
              multiplier = 1;
            }
          }

          // Update Particles
          for (let i = this.particles.length - 1; i >= 0; i--) {
            const pt = this.particles[i];
            pt.x += pt.vx;
            pt.y += pt.vy;
            pt.alpha -= 0.03;
            if (pt.alpha <= 0) this.particles.splice(i, 1);
          }

          // Update Floating Texts
          for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            const ft = this.floatingTexts[i];
            ft.y -= 1;
            ft.alpha -= 0.02;
            if (ft.alpha <= 0) this.floatingTexts.splice(i, 1);
          }
        },
        spawnSparks: function(x, y, color, count) {
          for (let i = 0; i < count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = Math.random() * 5 + 1;
            this.particles.push({
              x: x, y: y,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              color: color,
              alpha: 1,
              size: Math.random() * 3 + 1
            });
          }
        },
        draw: function() {
          ctx.save();
          if (this.shake > 0) {
            ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
          }

          // Background
          ctx.fillStyle = '#05070d';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          // Stars
          for (let s of this.stars) {
            ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.4 + s.brightness * 0.6) + ')';
            ctx.fillRect(s.x, s.y, s.size, s.size);
          }

          // Bullets
          ctx.fillStyle = '#38bdf8';
          ctx.shadowColor = '#0284c7';
          ctx.shadowBlur = 8;
          for (let b of this.bullets) {
            ctx.fillRect(b.x - 2, b.y - 8, 4, 12);
          }
          ctx.shadowBlur = 0;

          // Enemies
          for (let e of this.enemies) {
            ctx.fillStyle = e.color;
            ctx.shadowColor = e.color;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            if (e.type === 'cruiser') {
              ctx.moveTo(e.x, e.y + 18);
              ctx.lineTo(e.x - 18, e.y - 12);
              ctx.lineTo(e.x + 18, e.y - 12);
            } else {
              ctx.arc(e.x, e.y, e.w / 2, 0, Math.PI * 2);
            }
            ctx.closePath();
            ctx.fill();
            ctx.shadowBlur = 0;
          }

          // Player
          const p = this.player;
          if (p.invulnerable <= 0 || Math.floor(Date.now() / 100) % 2 === 0) {
            ctx.fillStyle = '#38bdf8';
            ctx.shadowColor = '#0284c7';
            ctx.shadowBlur = 12;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y - 16);
            ctx.lineTo(p.x - 14, p.y + 14);
            ctx.lineTo(p.x, p.y + 8);
            ctx.lineTo(p.x + 14, p.y + 14);
            ctx.closePath();
            ctx.fill();

            // Engine plume
            ctx.fillStyle = '#f97316';
            ctx.beginPath();
            ctx.moveTo(p.x - 5, p.y + 10);
            ctx.lineTo(p.x, p.y + 18 + Math.random() * 8);
            ctx.lineTo(p.x + 5, p.y + 10);
            ctx.closePath();
            ctx.fill();
            ctx.shadowBlur = 0;
          }

          // Particles
          for (let pt of this.particles) {
            ctx.fillStyle = pt.color;
            ctx.globalAlpha = Math.max(0, pt.alpha);
            ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
          }
          ctx.globalAlpha = 1;

          // Floating texts
          ctx.textAlign = 'center';
          ctx.font = 'bold 16px sans-serif';
          for (let ft of this.floatingTexts) {
            ctx.fillStyle = 'rgba(56, 189, 248, ' + ft.alpha + ')';
            ctx.fillText(ft.text, ft.x, ft.y);
          }

          ctx.restore();
        }
      };

      // ==========================================
      // GAME 2: CYBER SNAKE
      // ==========================================
      const SnakeGame = {
        gridSize: 20,
        cols: 40,
        rows: 24,
        snake: [],
        dir: { x: 1, y: 0 },
        nextDir: { x: 1, y: 0 },
        food: { x: 10, y: 10, golden: false },
        moveTimer: 0,
        init: function() {
          this.snake = [{ x: 10, y: 12 }, { x: 9, y: 12 }, { x: 8, y: 12 }];
          this.dir = { x: 1, y: 0 };
          this.nextDir = { x: 1, y: 0 };
          this.spawnFood();
        },
        spawnFood: function() {
          let fx, fy, collision;
          let tries = 0;
          do {
            fx = Math.floor(Math.random() * this.cols);
            fy = Math.floor(Math.random() * this.rows);
            collision = this.snake.some(function(s) { return s.x === fx && s.y === fy; });
            tries++;
          } while (collision && tries < 50);
          this.food = {
            x: fx,
            y: fy,
            golden: Math.random() < 0.2
          };
        },
        update: function(dt) {
          if ((keys['ArrowUp'] || keys['KeyW']) && this.dir.y === 0) this.nextDir = { x: 0, y: -1 };
          if ((keys['ArrowDown'] || keys['KeyS']) && this.dir.y === 0) this.nextDir = { x: 0, y: 1 };
          if ((keys['ArrowLeft'] || keys['KeyA']) && this.dir.x === 0) this.nextDir = { x: -1, y: 0 };
          if ((keys['ArrowRight'] || keys['KeyD']) && this.dir.x === 0) this.nextDir = { x: 1, y: 0 };

          this.moveTimer += dt;
          const speed = Math.max(70, 130 - Math.floor(score / 50) * 8);
          if (this.moveTimer > speed) {
            this.moveTimer = 0;
            this.dir = this.nextDir;
            const head = { x: this.snake[0].x + this.dir.x, y: this.snake[0].y + this.dir.y };

            // Wall collision
            if (head.x < 0 || head.x >= this.cols || head.y < 0 || head.y >= this.rows) {
              AudioSys.gameOver();
              gameOver();
              return;
            }

            // Self collision
            for (let seg of this.snake) {
              if (seg.x === head.x && seg.y === head.y) {
                AudioSys.gameOver();
                gameOver();
                return;
              }
            }

            this.snake.unshift(head);

            // Food collision
            if (head.x === this.food.x && head.y === this.food.y) {
              const pts = this.food.golden ? 50 : 10;
              score += pts;
              AudioSys.pickup();
              this.spawnFood();
            } else {
              this.snake.pop();
            }
          }
        },
        draw: function() {
          ctx.fillStyle = '#060a14';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          // Grid lines
          ctx.strokeStyle = '#0e1626';
          ctx.lineWidth = 1;
          for (let x = 0; x <= canvas.width; x += this.gridSize) {
            ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
          }
          for (let y = 0; y <= canvas.height; y += this.gridSize) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
          }

          // Food
          ctx.fillStyle = this.food.golden ? '#fbbf24' : '#ef4444';
          ctx.shadowColor = this.food.golden ? '#f59e0b' : '#dc2626';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(this.food.x * this.gridSize + 10, this.food.y * this.gridSize + 10, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;

          // Snake
          for (let i = 0; i < this.snake.length; i++) {
            const seg = this.snake[i];
            ctx.fillStyle = i === 0 ? '#38bdf8' : '#0284c7';
            ctx.fillRect(seg.x * this.gridSize + 2, seg.y * this.gridSize + 2, this.gridSize - 4, this.gridSize - 4);
          }
        }
      };

      // ==========================================
      // GAME 3: NEON BRICK BREAKER
      // ==========================================
      const BreakerGame = {
        paddle: { x: 350, y: 440, w: 100, h: 14, speed: 7 },
        ball: { x: 400, y: 300, vx: 4, vy: -4, r: 7 },
        bricks: [],
        particles: [],
        init: function() {
          this.paddle.x = 350;
          this.ball = { x: 400, y: 300, vx: 4, vy: -4, r: 7 };
          this.bricks = [];
          this.particles = [];
          const colors = ['#f87171', '#fbbf24', '#34d399', '#38bdf8'];
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 9; c++) {
              this.bricks.push({
                x: 40 + c * 80,
                y: 50 + r * 30,
                w: 70,
                h: 20,
                color: colors[r],
                hp: 1,
                pts: (4 - r) * 20
              });
            }
          }
        },
        update: function(dt) {
          const p = this.paddle;
          if (keys['ArrowLeft'] || keys['KeyA']) p.x -= p.speed;
          if (keys['ArrowRight'] || keys['KeyD']) p.x += p.speed;
          p.x = Math.max(10, Math.min(canvas.width - p.w - 10, p.x));

          const b = this.ball;
          b.x += b.vx;
          b.y += b.vy;

          // Wall bounces
          if (b.x < b.r || b.x > canvas.width - b.r) { b.vx = -b.vx; AudioSys.laser(); }
          if (b.y < b.r) { b.vy = -b.vy; AudioSys.laser(); }

          // Paddle bounce
          if (b.y + b.r >= p.y && b.y - b.r <= p.y + p.h && b.x >= p.x && b.x <= p.x + p.w) {
            b.vy = -Math.abs(b.vy);
            const offset = (b.x - (p.x + p.w / 2)) / (p.w / 2);
            b.vx = offset * 6;
            AudioSys.laser();
          }

          // Brick collision
          for (let i = this.bricks.length - 1; i >= 0; i--) {
            const br = this.bricks[i];
            if (b.x >= br.x && b.x <= br.x + br.w && b.y >= br.y && b.y <= br.y + br.h) {
              b.vy = -b.vy;
              score += br.pts;
              AudioSys.pickup();
              for (let p = 0; p < 8; p++) {
                this.particles.push({
                  x: br.x + br.w / 2, y: br.y + br.h / 2,
                  vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6,
                  color: br.color, alpha: 1
                });
              }
              this.bricks.splice(i, 1);
              if (this.bricks.length === 0) {
                this.init();
                wave += 1;
              }
              break;
            }
          }

          // Ball loss
          if (b.y > canvas.height + 20) {
            lives -= 1;
            AudioSys.explosion();
            if (lives <= 0) {
              gameOver();
            } else {
              b.x = 400; b.y = 300; b.vx = 4; b.vy = -4;
            }
          }

          // Particles
          for (let i = this.particles.length - 1; i >= 0; i--) {
            const pt = this.particles[i];
            pt.x += pt.vx; pt.y += pt.vy; pt.alpha -= 0.04;
            if (pt.alpha <= 0) this.particles.splice(i, 1);
          }
        },
        draw: function() {
          ctx.fillStyle = '#070b14';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          // Bricks
          for (let br of this.bricks) {
            ctx.fillStyle = br.color;
            ctx.shadowColor = br.color;
            ctx.shadowBlur = 8;
            ctx.fillRect(br.x, br.y, br.w, br.h);
          }
          ctx.shadowBlur = 0;

          // Paddle
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(this.paddle.x, this.paddle.y, this.paddle.w, this.paddle.h);

          // Ball
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(this.ball.x, this.ball.y, this.ball.r, 0, Math.PI * 2);
          ctx.fill();

          // Particles
          for (let pt of this.particles) {
            ctx.fillStyle = pt.color;
            ctx.globalAlpha = Math.max(0, pt.alpha);
            ctx.fillRect(pt.x, pt.y, 3, 3);
          }
          ctx.globalAlpha = 1;
        }
      };

      // ==========================================
      // GAME 4: MATH BLITZ
      // ==========================================
      const MathGame = {
        question: '3x + 5 = 20',
        answer: 5,
        options: [3, 5, 7, 10],
        timer: 10,
        streak: 0,
        init: function() {
          this.timer = 10;
          this.streak = 0;
          this.genQuestion();
        },
        genQuestion: function() {
          const a = Math.floor(Math.random() * 8) + 2;
          const x = Math.floor(Math.random() * 9) + 1;
          const b = Math.floor(Math.random() * 15) + 1;
          const c = a * x + b;
          this.question = a + 'x + ' + b + ' = ' + c;
          this.answer = x;
          const opts = new Set([x]);
          while (opts.size < 4) {
            opts.add(Math.max(1, x + (Math.floor(Math.random() * 7) - 3)));
          }
          this.options = Array.from(opts).sort(() => Math.random() - 0.5);
          this.timer = 10;
        },
        checkAnswer: function(val) {
          if (val === this.answer) {
            this.streak += 1;
            const pts = 50 * this.streak;
            score += pts;
            AudioSys.pickup();
            this.genQuestion();
          } else {
            this.streak = 0;
            lives -= 1;
            AudioSys.explosion();
            if (lives <= 0) gameOver();
            else this.genQuestion();
          }
        },
        update: function(dt) {
          this.timer -= dt / 1000;
          if (this.timer <= 0) {
            lives -= 1;
            this.streak = 0;
            AudioSys.explosion();
            if (lives <= 0) gameOver();
            else this.genQuestion();
          }
        },
        draw: function() {
          ctx.fillStyle = '#080d1a';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          ctx.textAlign = 'center';
          ctx.fillStyle = '#94a3b8';
          ctx.font = '20px sans-serif';
          ctx.fillText('Solve for x', 400, 100);

          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 44px monospace';
          ctx.fillText(this.question, 400, 170);

          // Timer bar
          const timerPct = Math.max(0, this.timer / 10);
          ctx.fillStyle = timerPct > 0.3 ? '#10b981' : '#ef4444';
          ctx.fillRect(200, 210, 400 * timerPct, 8);

          // Render 4 answer boxes
          for (let i = 0; i < this.options.length; i++) {
            const bx = 220 + (i % 2) * 200;
            const by = 260 + Math.floor(i / 2) * 80;
            ctx.fillStyle = '#131b2e';
            ctx.strokeStyle = '#283548';
            ctx.lineWidth = 2;
            ctx.fillRect(bx, by, 160, 60);
            ctx.strokeRect(bx, by, 160, 60);

            ctx.fillStyle = '#f8fafc';
            ctx.font = 'bold 24px monospace';
            ctx.fillText('x = ' + this.options[i], bx + 80, by + 38);
          }
        }
      };

      // Mouse click on Math boxes
      canvas.addEventListener('click', function(e) {
        if (state !== 'playing') return;
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const mx = (e.clientX - rect.left) * scaleX;
        const my = (e.clientY - rect.top) * scaleY;

        if (currentMode === 'math') {
          for (let i = 0; i < MathGame.options.length; i++) {
            const bx = 220 + (i % 2) * 200;
            const by = 260 + Math.floor(i / 2) * 80;
            if (mx >= bx && mx <= bx + 160 && my >= by && my <= by + 60) {
              MathGame.checkAnswer(MathGame.options[i]);
              break;
            }
          }
        }
      });

      // ==========================================
      // GAME 5: 3D NEON HIGHWAY RACER (Perspective 3D Projection)
      // ==========================================
      const Racer3DGame = {
        zDist: 0,
        playerX: 0,
        speed: 140,
        nitro: 100,
        curvePhase: 0,
        traffic: [],
        rings: [],
        sparks: [],
        spawnT: 0,
        invuln: 0,
        init: function() {
          this.zDist = 0;
          this.playerX = 0;
          this.speed = 145;
          this.nitro = 100;
          this.curvePhase = 0;
          this.traffic = [];
          this.rings = [];
          this.sparks = [];
          this.spawnT = 0;
          this.invuln = 0;
          for (let i = 0; i < 4; i++) {
            this.traffic.push({ lane: [-0.65, 0, 0.65][i % 3], z: 320 + i * 240, color: i % 2 === 0 ? '#f43f5e' : '#f59e0b' });
          }
          for (let j = 0; j < 3; j++) {
            this.rings.push({ lane: [-0.62, 0.62, 0][j % 3], z: 220 + j * 310 });
          }
        },
        project: function(wx, wy, wz, curveOffset) {
          const fov = 340;
          const scale = fov / Math.max(20, wz);
          const cx = canvas.width * 0.5 + curveOffset * (wz * 0.0022) * (wz * 0.11);
          const horizon = canvas.height * 0.42;
          return { x: cx + wx * scale, y: horizon + wy * scale, scale: scale };
        },
        update: function(dt) {
          const s = dt / 16.67;
          if (this.invuln > 0) this.invuln -= s;
          const accel = keys['ArrowUp'] || keys['KeyW'];
          const brake = keys['ArrowDown'] || keys['KeyS'];
          const boost = keys['Space'] && this.nitro > 4;

          if (boost) {
            this.speed = Math.min(340, this.speed + 5.2 * s);
            this.nitro = Math.max(0, this.nitro - 1.4 * s);
          } else {
            this.nitro = Math.min(100, this.nitro + 0.35 * s);
            if (accel) this.speed = Math.min(250, this.speed + 2.4 * s);
            else if (brake) this.speed = Math.max(85, this.speed - 3.6 * s);
            else this.speed += (165 + wave * 10 - this.speed) * 0.04 * s;
          }

          if (keys['ArrowLeft'] || keys['KeyA']) this.playerX -= 0.048 * s;
          if (keys['ArrowRight'] || keys['KeyD']) this.playerX += 0.048 * s;
          this.playerX = Math.max(-0.92, Math.min(0.92, this.playerX));

          const dz = this.speed * 0.08 * s;
          this.zDist += dz;
          this.curvePhase += 0.008 * s * (this.speed / 160);
          score += Math.floor(dz * 0.25);
          wave = 1 + Math.floor(this.zDist / 2600);

          const self = this;
          for (let i = 0; i < this.traffic.length; i++) {
            const c = this.traffic[i];
            c.z -= dz * 0.85;
            if (c.z < 52 && c.z > 20 && Math.abs(c.lane - this.playerX) < 0.36 && this.invuln <= 0) {
              AudioSys.explosion();
              lives -= 1;
              this.invuln = 70;
              this.speed = 95;
              multiplier = 1;
              for (let p = 0; p < 18; p++) {
                this.sparks.push({ x: canvas.width * 0.5 + this.playerX * 140, y: canvas.height * 0.82, vx: (Math.random() - 0.5) * 10, vy: -Math.random() * 8 - 2, life: 28 });
              }
              c.z = 950 + Math.random() * 350;
              c.lane = [-0.65, 0, 0.65][Math.floor(Math.random() * 3)];
              if (lives <= 0) { AudioSys.gameOver(); gameOver(); return; }
            }
            if (c.z < 12) {
              c.z = 980 + Math.random() * 300;
              c.lane = [-0.65, 0, 0.65][Math.floor(Math.random() * 3)];
              c.color = Math.random() > 0.5 ? '#f43f5e' : '#f59e0b';
            }
          }

          for (let j = 0; j < this.rings.length; j++) {
            const r = this.rings[j];
            r.z -= dz;
            if (r.z < 58 && r.z > 20 && Math.abs(r.lane - this.playerX) < 0.42) {
              AudioSys.pickup();
              score += 120 * multiplier;
              multiplier = Math.min(8, multiplier + 1);
              self.nitro = Math.min(100, self.nitro + 22);
              r.z = 920 + Math.random() * 240;
              r.lane = [-0.62, 0, 0.62][Math.floor(Math.random() * 3)];
            } else if (r.z < 10) {
              r.z = 920 + Math.random() * 240;
              r.lane = [-0.62, 0, 0.62][Math.floor(Math.random() * 3)];
            }
          }

          for (let k = this.sparks.length - 1; k >= 0; k--) {
            const sp = this.sparks[k];
            sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.35; sp.life -= s;
            if (sp.life <= 0) this.sparks.splice(k, 1);
          }
        },
        draw: function() {
          const w = canvas.width, h = canvas.height;
          const horizon = h * 0.42;
          const curve = Math.sin(this.curvePhase) * 2.2;

          // Synthwave sky gradient
          const sky = ctx.createLinearGradient(0, 0, 0, horizon);
          sky.addColorStop(0, '#070319');
          sky.addColorStop(0.55, '#1e1040');
          sky.addColorStop(1, '#7c2d72');
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, w, horizon);

          // Glowing retro sun
          const sunX = w * 0.5 - curve * 14, sunY = horizon - 46;
          const sunGrad = ctx.createLinearGradient(0, sunY - 62, 0, sunY + 58);
          sunGrad.addColorStop(0, '#fde047');
          sunGrad.addColorStop(0.55, '#fb7185');
          sunGrad.addColorStop(1, '#c026d3');
          ctx.fillStyle = sunGrad;
          ctx.beginPath(); ctx.arc(sunX, sunY, 58, 0, Math.PI * 2); ctx.fill();

          // Horizon mountains
          ctx.fillStyle = '#110a29';
          ctx.beginPath();
          ctx.moveTo(0, horizon);
          const pts = [0, 90, 175, 280, 390, 485, 595, 700, 800];
          const alts = [0, -34, -18, -46, -16, -52, -26, -40, 0];
          for (let i = 0; i < pts.length; i++) ctx.lineTo(pts[i], horizon + alts[i]);
          ctx.lineTo(w, horizon); ctx.closePath(); ctx.fill();

          // Ground grid base
          ctx.fillStyle = '#09071a';
          ctx.fillRect(0, horizon, w, h - horizon);

          // Perspective road strips
          const slices = 42;
          for (let i = slices; i >= 1; i--) {
            const zNear = 28 + (i - 1) * 24;
            const zFar = 28 + i * 24;
            const p1 = this.project(-140, 110, zNear, curve);
            const p2 = this.project(140, 110, zNear, curve);
            const p3 = this.project(140, 110, zFar, curve);
            const p4 = this.project(-140, 110, zFar, curve);
            const stripe = Math.floor((zNear + this.zDist) / 48) % 2 === 0;

            ctx.fillStyle = stripe ? '#14172b' : '#1b203a';
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y); ctx.closePath(); ctx.fill();

            // Neon shoulder edges
            ctx.strokeStyle = stripe ? '#06b6d4' : '#f43f5e';
            ctx.lineWidth = Math.max(1.2, p1.scale * 2.4);
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p4.x, p4.y); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.stroke();

            // Dashed center lane guides
            if (stripe) {
              const l1 = this.project(-46, 110, zNear, curve), l2 = this.project(-46, 110, zFar, curve);
              const r1 = this.project(46, 110, zNear, curve), r2 = this.project(46, 110, zFar, curve);
              ctx.strokeStyle = 'rgba(226,232,240,0.45)';
              ctx.lineWidth = Math.max(1, p1.scale * 1.4);
              ctx.beginPath(); ctx.moveTo(l1.x, l1.y); ctx.lineTo(l2.x, l2.y); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(r1.x, r1.y); ctx.lineTo(r2.x, r2.y); ctx.stroke();
            }

            // Roadside glowing pylons
            if (i % 5 === 0) {
              const pxL = this.project(-180, 110, zNear, curve);
              const pxR = this.project(180, 110, zNear, curve);
              const ph = Math.max(4, pxL.scale * 62);
              ctx.fillStyle = stripe ? '#38bdf8' : '#e879f9';
              ctx.fillRect(pxL.x - 2, pxL.y - ph, Math.max(2, pxL.scale * 6), ph);
              ctx.fillRect(pxR.x - 2, pxR.y - ph, Math.max(2, pxR.scale * 6), ph);
            }
          }

          // Collectibles (3D Energy Rings)
          for (let j = 0; j < this.rings.length; j++) {
            const r = this.rings[j];
            const rp = this.project(r.lane * 115, 76, r.z, curve);
            const rad = Math.max(4, rp.scale * 24);
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = Math.max(2, rp.scale * 6);
            ctx.beginPath(); ctx.arc(rp.x, rp.y, rad, 0, Math.PI * 2); ctx.stroke();
          }

          // Traffic vehicles (depth-sorted extruded 3D boxes)
          const sorted = this.traffic.slice().sort(function(a, b) { return b.z - a.z; });
          for (let c = 0; c < sorted.length; c++) {
            const car = sorted[c];
            const cp = this.project(car.lane * 115, 108, car.z, curve);
            const cw = Math.max(10, cp.scale * 62);
            const ch = Math.max(6, cp.scale * 34);
            ctx.fillStyle = car.color;
            ctx.fillRect(cp.x - cw / 2, cp.y - ch, cw, ch);
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(cp.x - cw * 0.34, cp.y - ch * 1.38, cw * 0.68, ch * 0.44);
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(cp.x - cw * 0.4, cp.y - ch * 0.45, cw * 0.16, ch * 0.22);
            ctx.fillRect(cp.x + cw * 0.24, cp.y - ch * 0.45, cw * 0.16, ch * 0.22);
          }

          // Player futuristic hover-car
          if (this.invuln <= 0 || Math.floor(this.invuln / 5) % 2 === 0) {
            const px = w * 0.5 + this.playerX * 220;
            const py = h * 0.88;
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.beginPath(); ctx.ellipse(px, py + 16, 46, 12, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#0ea5e9';
            ctx.beginPath();
            ctx.moveTo(px - 44, py + 10);
            ctx.lineTo(px - 32, py - 18);
            ctx.lineTo(px + 32, py - 18);
            ctx.lineTo(px + 44, py + 10);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(px - 22, py - 28, 44, 14);
            // Twin neon thrusters
            const flame = keys['Space'] && this.nitro > 4 ? 18 : 8;
            ctx.fillStyle = keys['Space'] && this.nitro > 4 ? '#fde047' : '#f43f5e';
            ctx.fillRect(px - 26, py + 8, 12, flame);
            ctx.fillRect(px + 14, py + 8, 12, flame);
          }

          // Crash sparks
          for (let k = 0; k < this.sparks.length; k++) {
            const sp = this.sparks[k];
            ctx.fillStyle = '#fde047';
            ctx.fillRect(sp.x, sp.y, 4, 4);
          }

          // Speed & Nitro HUD
          ctx.fillStyle = 'rgba(9,13,22,0.75)';
          ctx.fillRect(16, 14, 180, 44);
          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 18px monospace';
          ctx.fillText(Math.round(this.speed) + ' KM/H', 28, 34);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(28, 42, 150, 8);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(28, 42, 1.5 * this.nitro, 8);
        }
      };

      // ==========================================
      // GAME 6: 3D FIRST-PERSON RAYCAST MAZE ESCAPE
      // ==========================================
      const Maze3DGame = {
        map: [
          [1,1,1,1,1,1,1,1,1,1],
          [1,0,0,0,1,0,0,0,0,1],
          [1,0,1,0,1,0,1,1,0,1],
          [1,0,1,0,0,0,0,1,0,1],
          [1,0,1,1,1,1,0,1,0,1],
          [1,0,0,0,0,1,0,0,0,1],
          [1,1,1,0,1,1,1,1,0,1],
          [1,0,0,0,0,0,0,0,0,1],
          [1,0,1,1,0,1,0,1,2,1],
          [1,1,1,1,1,1,1,1,1,1]
        ],
        px: 1.5, py: 1.5, angle: 0,
        orbs: [],
        init: function() {
          this.px = 1.5;
          this.py = 1.5;
          this.angle = 0.0;
          this.orbs = [
            { x: 3.5, y: 1.5, got: false },
            { x: 5.5, y: 3.5, got: false },
            { x: 7.5, y: 1.5, got: false },
            { x: 2.5, y: 7.5, got: false },
            { x: 6.5, y: 7.5, got: false }
          ];
        },
        isWall: function(x, y) {
          const mx = Math.floor(x), my = Math.floor(y);
          if (my < 0 || my >= this.map.length || mx < 0 || mx >= this.map[0].length) return 1;
          return this.map[my][mx];
        },
        update: function(dt) {
          const s = dt / 16.67;
          const rotSpeed = 0.048 * s;
          const moveSpeed = 0.065 * s;
          if (keys['ArrowLeft'] || keys['KeyA']) this.angle -= rotSpeed;
          if (keys['ArrowRight'] || keys['KeyD']) this.angle += rotSpeed;
          let dir = 0;
          if (keys['ArrowUp'] || keys['KeyW']) dir = 1;
          if (keys['ArrowDown'] || keys['KeyS']) dir = -1;
          if (dir !== 0) {
            const nx = this.px + Math.cos(this.angle) * moveSpeed * dir;
            const ny = this.py + Math.sin(this.angle) * moveSpeed * dir;
            if (this.isWall(nx, this.py) !== 1) this.px = nx;
            if (this.isWall(this.px, ny) !== 1) this.py = ny;
          }

          for (let i = 0; i < this.orbs.length; i++) {
            const o = this.orbs[i];
            if (!o.got && Math.hypot(o.x - this.px, o.y - this.py) < 0.45) {
              o.got = true;
              AudioSys.pickup();
              score += 250;
              multiplier = Math.min(5, multiplier + 1);
            }
          }

          if (this.isWall(this.px, this.py) === 2) {
            AudioSys.pickup();
            score += 1000;
            wave += 1;
            this.init();
          }
        },
        draw: function() {
          const w = canvas.width, h = canvas.height;
          // Ceiling & floor gradients
          const ceil = ctx.createLinearGradient(0, 0, 0, h * 0.5);
          ceil.addColorStop(0, '#090d16');
          ceil.addColorStop(1, '#1e293b');
          ctx.fillStyle = ceil;
          ctx.fillRect(0, 0, w, h * 0.5);

          const floor = ctx.createLinearGradient(0, h * 0.5, 0, h);
          floor.addColorStop(0, '#0f172a');
          floor.addColorStop(1, '#020617');
          ctx.fillStyle = floor;
          ctx.fillRect(0, h * 0.5, w, h * 0.5);

          const fov = Math.PI / 3;
          const rays = 160;
          const sliceW = w / rays;
          const depthBuf = [];

          for (let r = 0; r < rays; r++) {
            const rayAngle = this.angle - fov * 0.5 + (r / rays) * fov;
            const dx = Math.cos(rayAngle), dy = Math.sin(rayAngle);
            let dist = 0, hit = 0, side = 0;
            while (dist < 14 && hit === 0) {
              dist += 0.04;
              const rx = this.px + dx * dist;
              const ry = this.py + dy * dist;
              const cell = this.isWall(rx, ry);
              if (cell > 0) {
                hit = cell;
                const fx = rx - Math.floor(rx), fy = ry - Math.floor(ry);
                side = Math.min(fx, 1 - fx) < Math.min(fy, 1 - fy) ? 0 : 1;
              }
            }
            const corr = Math.max(0.15, dist * Math.cos(rayAngle - this.angle));
            depthBuf[r] = corr;
            const wallH = Math.min(h * 1.4, (h * 0.85) / corr);
            const shade = Math.max(0.18, 1 - corr / 11);
            if (hit === 2) {
              ctx.fillStyle = 'rgba(16, 185, 129, ' + shade.toFixed(2) + ')';
            } else if (side === 0) {
              ctx.fillStyle = 'rgba(56, 189, 248, ' + (shade * 0.92).toFixed(2) + ')';
            } else {
              ctx.fillStyle = 'rgba(14, 116, 144, ' + (shade * 0.72).toFixed(2) + ')';
            }
            ctx.fillRect(r * sliceW, (h - wallH) * 0.5, sliceW + 1, wallH);
          }

          // Render collectible orbs in 3D perspective
          for (let i = 0; i < this.orbs.length; i++) {
            const o = this.orbs[i];
            if (o.got) continue;
            const vx = o.x - this.px, vy = o.y - this.py;
            const dist = Math.hypot(vx, vy);
            let ang = Math.atan2(vy, vx) - this.angle;
            while (ang > Math.PI) ang -= Math.PI * 2;
            while (ang < -Math.PI) ang += Math.PI * 2;
            if (Math.abs(ang) < fov * 0.6 && dist > 0.25) {
              const sx = (0.5 + ang / fov) * w;
              const col = Math.floor((sx / w) * rays);
              if (col >= 0 && col < rays && dist < depthBuf[col]) {
                const rad = Math.min(36, Math.max(5, 110 / dist));
                ctx.fillStyle = '#fde047';
                ctx.beginPath(); ctx.arc(sx, h * 0.5, rad, 0, Math.PI * 2); ctx.fill();
              }
            }
          }

          // Crisp 2D Radar Minimap (top-left)
          const ms = 11, ox = 16, oy = 14;
          ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
          ctx.fillRect(ox - 4, oy - 4, this.map[0].length * ms + 8, this.map.length * ms + 8);
          for (let my = 0; my < this.map.length; my++) {
            for (let mx = 0; mx < this.map[my].length; mx++) {
              const cell = this.map[my][mx];
              if (cell === 1) ctx.fillStyle = '#334155';
              else if (cell === 2) ctx.fillStyle = '#10b981';
              else ctx.fillStyle = '#0f172a';
              ctx.fillRect(ox + mx * ms, oy + my * ms, ms - 1, ms - 1);
            }
          }
          for (let i = 0; i < this.orbs.length; i++) {
            if (!this.orbs[i].got) {
              ctx.fillStyle = '#fde047';
              ctx.fillRect(ox + this.orbs[i].x * ms - 2, oy + this.orbs[i].y * ms - 2, 4, 4);
            }
          }
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath(); ctx.arc(ox + this.px * ms, oy + this.py * ms, 3, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#38bdf8';
          ctx.beginPath(); ctx.moveTo(ox + this.px * ms, oy + this.py * ms);
          ctx.lineTo(ox + (this.px + Math.cos(this.angle) * 1.1) * ms, oy + (this.py + Math.sin(this.angle) * 1.1) * ms);
          ctx.stroke();

          // Objective hint
          const left = this.orbs.filter(function(o) { return !o.got; }).length;
          ctx.fillStyle = 'rgba(2,6,23,0.72)';
          ctx.fillRect(w - 196, 14, 180, 32);
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 13px monospace';
          ctx.fillText('ORBS LEFT: ' + left + ' · EXIT GREEN', w - 186, 34);
        }
      };

      function initMode(mode) {
        score = 0;
        multiplier = 1;
        lives = 3;
        wave = 1;
        if (mode === 'racer3d') Racer3DGame.init();
        else if (mode === 'maze3d') Maze3DGame.init();
        else if (mode === 'space') SpaceGame.init();
        else if (mode === 'snake') SnakeGame.init();
        else if (mode === 'breaker') BreakerGame.init();
        else if (mode === 'math') MathGame.init();
        drawCurrentMode();
        updateHUD();
        updateRecordsUI();
      }

      function drawCurrentMode() {
        if (currentMode === 'racer3d') Racer3DGame.draw();
        else if (currentMode === 'maze3d') Maze3DGame.draw();
        else if (currentMode === 'space') SpaceGame.draw();
        else if (currentMode === 'snake') SnakeGame.draw();
        else if (currentMode === 'breaker') BreakerGame.draw();
        else if (currentMode === 'math') MathGame.draw();
      }

      function startGame() {
        initMode(currentMode);
        state = 'playing';
        overlay.classList.add('hidden');
        lastTime = performance.now();
        if (!animId) loop(lastTime);
      }

      function togglePause() {
        if (state === 'playing') {
          state = 'paused';
          overlayHeading.textContent = 'PAUSED';
          overlayDesc.textContent = 'Press P or Esc to resume your session.';
          btnStart.textContent = 'RESUME';
          overlay.classList.remove('hidden');
        } else if (state === 'paused') {
          state = 'playing';
          overlay.classList.add('hidden');
          lastTime = performance.now();
        }
      }

      function gameOver() {
        state = 'gameover';
        saveHigh(currentMode, score);
        overlayHeading.textContent = 'GAME OVER';
        overlayDesc.textContent = 'Final Score: ' + score + ' · Best: ' + getHigh(currentMode);
        btnStart.textContent = 'PLAY AGAIN';
        overlay.classList.remove('hidden');
      }

      function updateHUD() {
        hudScore.textContent = String(score);
        hudMult.textContent = multiplier + 'x';
        hudLives.textContent = '♥'.repeat(Math.max(0, lives)) || '—';
        hudWave.textContent = String(wave);
      }

      function loop(now) {
        const dt = Math.min(50, now - lastTime);
        lastTime = now;

        if (state === 'playing') {
          if (currentMode === 'racer3d') Racer3DGame.update(dt);
          else if (currentMode === 'maze3d') Maze3DGame.update(dt);
          else if (currentMode === 'space') SpaceGame.update(dt);
          else if (currentMode === 'snake') SnakeGame.update(dt);
          else if (currentMode === 'breaker') BreakerGame.update(dt);
          else if (currentMode === 'math') MathGame.update(dt);
          drawCurrentMode();
          updateHUD();
        } else if (state === 'menu' || state === 'gameover') {
          drawCurrentMode();
        }

        animId = requestAnimationFrame(loop);
      }

      // Initial draw respects the requested 2D or 3D mode immediately
      initMode(currentMode);
    })();
  </script>
</body>
</html>`;
}
