import assert from 'node:assert/strict';
import test from 'node:test';
import { runUniversalWebsitePipeline } from '../src/utils/websiteEngine.ts';

interface QualityEvalCase {
  name: string;
  prompt: string;
  expectedDomainId: string;
  requiredSelectorsOrTokens: RegExp[];
  requireMediaQuery?: boolean;
  isGame?: boolean;
}

const EVAL_CASES: QualityEvalCase[] = [
  {
    name: '2D Space Shooter Arcade Game',
    prompt: 'Make a 2D space shooter arcade game called Star Vanguard',
    expectedDomainId: 'interactive_game',
    requiredSelectorsOrTokens: [
      /<canvas\b/i,
      /requestAnimationFrame/,
      /AudioSys/,
      /btn-sound-toggle/,
      /btn-pause-toggle/,
      /touch-controls/,
      /try\s*\{[\s\S]*localStorage/,
    ],
    requireMediaQuery: true,
    isGame: true,
  },
  {
    name: 'Cyber Snake Mini-Game',
    prompt: 'Build a cyber snake arcade game',
    expectedDomainId: 'interactive_game',
    requiredSelectorsOrTokens: [
      /<canvas\b/i,
      /SnakeGame/,
      /gridSize/,
      /spawnFood/,
      /requestAnimationFrame/,
    ],
    requireMediaQuery: true,
    isGame: true,
  },
  {
    name: 'Neon Brick Breaker Mini-Game',
    prompt: 'Create a brick breaker breakout game',
    expectedDomainId: 'interactive_game',
    requiredSelectorsOrTokens: [
      /<canvas\b/i,
      /BreakerGame/,
      /bricks/,
      /paddle/,
      /requestAnimationFrame/,
    ],
    requireMediaQuery: true,
    isGame: true,
  },
  {
    name: 'Math Algebra Blitz Game',
    prompt: 'Build an interactive algebra math quiz game',
    expectedDomainId: 'math_game',
    requiredSelectorsOrTokens: [
      /<canvas\b/i,
      /MathGame/,
      /genQuestion/,
      /checkAnswer/,
    ],
    requireMediaQuery: true,
    isGame: true,
  },
  {
    name: 'Developer Portfolio Website',
    prompt: 'Build a modern developer portfolio website for a full-stack AI engineer',
    expectedDomainId: 'portfolio',
    requiredSelectorsOrTokens: [
      /id="projects"/,
      /id="skills"/,
      /id="contact-form"/,
      /renderProjects/,
      /white-space:\s*nowrap/,
    ],
    requireMediaQuery: true,
  },
  {
    name: 'Developer SaaS Platform',
    prompt: 'Create a SaaS developer API platform landing page called Kestrel Cloud',
    expectedDomainId: 'saas',
    requiredSelectorsOrTokens: [
      /id="terminal"/,
      /id="simulator"/,
      /id="pricing"/,
      /req-slider/,
      /updateSim/,
      /white-space:\s*nowrap/,
    ],
    requireMediaQuery: true,
  },
  {
    name: 'Fitness & Gym Center',
    prompt: 'Create a fitness gym website called Apex Athletics with workout schedule',
    expectedDomainId: 'fitness',
    requiredSelectorsOrTokens: [
      /id="calculator"/,
      /id="fit-bmi-cat"/,
      /id="fit-water"/,
      /id="pass-form"/,
      /white-space:\s*nowrap/,
    ],
    requireMediaQuery: true,
  },
  {
    name: 'E-Commerce Storefront',
    prompt: 'Build an e-commerce store selling handmade ceramic mugs and tea sets',
    expectedDomainId: 'ecommerce',
    requiredSelectorsOrTokens: [
      /Add to Cart/,
      /cart-subtotal|checkout-form/,
      /white-space:\s*nowrap/,
    ],
    requireMediaQuery: true,
  },
  {
    name: 'Astronomy Learning Portal',
    prompt: 'Create an interactive astronomy education website',
    expectedDomainId: 'astronomy',
    requiredSelectorsOrTokens: [
      /Interactive Celestial Atlas/i,
      /assessment/i,
      /white-space:\s*nowrap/,
    ],
    requireMediaQuery: true,
  },
];

function extractInlineScripts(html: string): string[] {
  const scripts: string[] = [];
  const regex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    if (match[1].trim()) {
      scripts.push(match[1]);
    }
  }
  return scripts;
}

function extractInlineStyles(html: string): string {
  const styles: string[] = [];
  const regex = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    styles.push(match[1]);
  }
  return styles.join('\n');
}

for (const tc of EVAL_CASES) {
  test(`Quality Evaluation [${tc.name}]: HTML structure, CSS styling, JS syntax & interactive widgets`, () => {
    const result = runUniversalWebsitePipeline({ prompt: tc.prompt });

    assert.equal(
      result.intent.domainId,
      tc.expectedDomainId,
      `Expected domainId ${tc.expectedDomainId} for "${tc.prompt}", got ${result.intent.domainId}`,
    );
    assert.equal(
      result.consistencyReport.passed,
      true,
      `Consistency report failed: ${JSON.stringify(result.consistencyReport)}`,
    );

    const html = result.html;
    // 1. Valid HTML5 document structure & responsive viewport
    assert.match(html, /^<!DOCTYPE html>/i, 'Missing <!DOCTYPE html>');
    assert.match(html, /<meta\s+name="viewport"/i, 'Missing viewport meta tag');
    assert.match(html, /<header[\s>]/i, 'Missing <header>');
    assert.match(html, /<main[\s>]/i, 'Missing <main>');
    assert.match(html, /<footer[\s>]/i, 'Missing <footer>');

    // 2. Self-contained: zero fragile external placeholder images or broken CDN stylesheets
    assert.doesNotMatch(html, /(images\.unsplash\.com|picsum\.photos|via\.placeholder\.com|cdn\.tailwindcss\.com)/i);

    // 3. CSS Styling checks
    const css = extractInlineStyles(html);
    assert.ok(css.length > 300, 'Expected substantial embedded CSS styling');
    assert.match(css, /box-sizing:\s*border-box/, 'Missing CSS reset box-sizing: border-box');
    if (tc.requireMediaQuery) {
      assert.match(css, /@media\s*\(max-width:/i, 'Missing responsive @media breakpoint');
      assert.match(css, /nav\s*\{\s*display:\s*none/i, 'Mobile breakpoint should collapse secondary nav links');
    }

    // 4. JavaScript syntax compilation check (catches syntax/escaping bugs in generated scripts)
    const scripts = extractInlineScripts(html);
    assert.ok(scripts.length >= 1, 'Expected at least one embedded <script> for interactivity');
    for (const [idx, scriptBody] of scripts.entries()) {
      assert.doesNotThrow(
        () => new Function(scriptBody),
        `Inline script #${idx + 1} failed JS syntax parse in ${tc.name}`,
      );
      assert.match(scriptBody, /addEventListener\(/, 'Interactive script must attach DOM event listeners');
    }

    // 5. Required feature & layout tokens
    for (const token of tc.requiredSelectorsOrTokens) {
      assert.match(html, token, `Missing expected feature/style token ${token} in ${tc.name}`);
    }

    if (tc.isGame) {
      assert.match(html, /addEventListener\(['"]keydown['"]/, 'Game must wire keyboard input listener');
    }
  });
}

test('Quality Evaluation [Self-Correction]: Broken external candidate with JS syntax error, empty SVG viewBox, or missing responsive CSS auto-regenerates clean game build', () => {
  const brokenLlmGameHtml = `<!DOCTYPE html>
<html>
<head><title>Cyber Snake Game</title><style>body{color:#fff}</style></head>
<body>
  <header><h1>Cyber Viper</h1><nav><a href="#game">Cabinet</a></nav></header>
  <svg viewBox=""><path d="M0 0"/></svg>
  <canvas id="game-canvas" width="400" height="400"></canvas>
  <p>Score 0 Lives 3 Controls Game Wave 1</p>
  <script>
    const my game = true;
    requestAnimationFrame(() => {});
  </script>
</body>
</html>`;

  const corrected = runUniversalWebsitePipeline({
    prompt: 'Build a playable Cyber Snake neon viper arcade mini-game',
    externalCandidateHtml: brokenLlmGameHtml,
    externalCandidateTitle: 'Cyber Snake Neon Viper',
  });

  assert.equal(corrected.regenerationCount >= 1, true);
  assert.equal(corrected.consistencyReport.passed, true);
  assert.doesNotMatch(corrected.html, /viewBox\s*=\s*["']\s*["']/i);
  assert.match(corrected.html, /SnakeGame/);
  assert.match(corrected.html, /AudioSys/);
  for (const scriptBody of extractInlineScripts(corrected.html)) {
    assert.doesNotThrow(() => new Function(scriptBody));
  }
});

