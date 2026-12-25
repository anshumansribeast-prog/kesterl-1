import assert from 'node:assert/strict';
import test from 'node:test';
import type { AuthUser } from '../src/types/assistant.ts';
import { executeKestrelChatTurn } from './chatOrchestrator.ts';
import { detectWebsiteIntent } from '../src/utils/knowledgeEngine.ts';
import {
  analyzeWebsiteIntentAndDomain,
  buildRequirementTraceabilitySpec,
  filterDomainIsolatedHistory,
  runUniversalWebsitePipeline,
  validateDomainConsistency,
} from '../src/utils/websiteEngine.ts';

const TEST_USER: AuthUser = {
  id: 'usr-web-test',
  name: 'Elena Vance',
  email: 'elena@example.com',
  role: 'user',
  createdAt: '2026-12-01T00:00:00.000Z',
};

test('TEST 1: Astronomy education website generates domain-native cosmos UI with zero automotive/boilerplate drift', async () => {
  const turn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-astro-1-${Date.now()}`,
    userText: 'Create a professional astronomy education website.',
    deps: {
      generateWebsiteHtml: async () => {
        throw new Error('offline test triggers universal domain pipeline');
      },
    },
  });

  assert.equal(turn.assistantMessage.verificationStatus, 'website_artifact');
  assert.ok(turn.assistantMessage.artifact);
  const html = turn.assistantMessage.artifact.html;

  // Must contain genuine astronomy concepts & celestial inspector
  assert.match(html, /astronomy|astrophysics/i);
  assert.match(html, /planets?|solar system|galaxies|black hole/i);
  assert.match(html, /Interactive Celestial Atlas/i);
  assert.match(html, /Andromeda|Sagittarius A\*/i);

  // Must NOT contain repetitive boilerplate or automotive bleed
  assert.doesNotMatch(html, /Autonomous Engine/i);
  assert.doesNotMatch(html, /Autonomous web architecture/i);
  assert.doesNotMatch(html, /Zero External Bloat/i);
  assert.doesNotMatch(html, /\b(lidar|drivetrain|powertrain|autonomous vehicle)\b/i);
});

test('TEST 2: Autonomous vehicle technology website generates automotive & ADAS content without astronomy leakage', async () => {
  const prompt = 'Create an autonomous vehicle technology website.';
  assert.equal(detectWebsiteIntent(prompt), true);

  const turn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-auto-2-${Date.now()}`,
    userText: prompt,
    deps: {
      generateWebsiteHtml: async () => {
        throw new Error('use universal engine');
      },
    },
  });

  assert.equal(turn.assistantMessage.verificationStatus, 'website_artifact');
  const html = turn.assistantMessage.artifact?.html ?? '';
  assert.match(html, /Autonomous Vehicle/i);
  assert.match(html, /LiDAR|Sensor Fusion|SAE|Drive-by-Wire/i);
  assert.doesNotMatch(html, /Andromeda|Sagittarius A\*|Zero External Bloat/i);
});

test('TEST 3: Healthcare information website builds accessible clinical portal & appointment scheduler', async () => {
  const prompt = 'Create a healthcare information website.';
  assert.equal(detectWebsiteIntent(prompt), true);

  const turn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-health-3-${Date.now()}`,
    userText: prompt,
    deps: {
      generateWebsiteHtml: async () => {
        throw new Error('use universal engine');
      },
    },
  });

  assert.equal(turn.assistantMessage.verificationStatus, 'website_artifact');
  const html = turn.assistantMessage.artifact?.html ?? '';
  assert.match(html, /Patient|Clinical|Cardiology|Pediatrics|Appointment/i);
  assert.match(html, /<form id="appt-form"/);
  assert.doesNotMatch(html, /Autonomous Engine|LiDAR|Supermassive Black Hole/i);
});

test('TEST 4: Online learning platform builds curriculum modules, live progress tracker, and assessment quiz', async () => {
  const prompt = 'Create an online learning platform.';
  assert.equal(detectWebsiteIntent(prompt), true);

  const turn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-edu-4-${Date.now()}`,
    userText: prompt,
    deps: {
      generateWebsiteHtml: async () => {
        throw new Error('use universal engine');
      },
    },
  });

  assert.equal(turn.assistantMessage.verificationStatus, 'website_artifact');
  const html = turn.assistantMessage.artifact?.html ?? '';
  assert.match(html, /Online Learning Platform/i);
  assert.match(html, /Course|Module|Curriculum|Assessment/i);
  assert.match(html, /progress-pct|Mark Complete/i);
  assert.doesNotMatch(html, /Autonomous Engine|LiDAR|Cardiology/i);
});

test('TEST 5: E-commerce platform builds filterable product catalog, working shopping cart, and checkout flow', async () => {
  const prompt = 'Create an e-commerce platform.';
  assert.equal(detectWebsiteIntent(prompt), true);

  const turn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-ecom-5-${Date.now()}`,
    userText: prompt,
    deps: {
      generateWebsiteHtml: async () => {
        throw new Error('use universal engine');
      },
    },
  });

  assert.equal(turn.assistantMessage.verificationStatus, 'website_artifact');
  const html = turn.assistantMessage.artifact?.html ?? '';
  assert.match(html, /Product Catalog/i);
  assert.match(html, /Shopping Cart &amp; Order Checkout|Shopping Cart & Order Checkout/i);
  assert.match(html, /Add to Cart/);
  assert.match(html, /cart-subtotal|checkout-form/);
  assert.doesNotMatch(html, /Autonomous Engine|Autonomous web architecture/i);
});

test('Website routing keeps astronomy output on-domain when native fallback bypasses external generation', async () => {
  let capturedContext = 'unset';
  const convId = `conv-shared-session-${Date.now()}`;

  // Turn 1: Autonomous vehicle website
  await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: convId,
    userText: 'Create an autonomous vehicle technology website.',
    deps: {
      generateWebsiteHtml: async () => {
        throw new Error('use universal engine');
      },
    },
  });

  // Turn 2: Switch in SAME conversation to Astronomy — must isolate history and reject polluted candidate HTML
  const turn2 = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: convId,
    userText: 'Create a professional astronomy learning website.',
    deps: {
      generateWebsiteHtml: async ({ recentContext }) => {
        capturedContext = recentContext || '';
        // Simulate a buggy model returning automotive/boilerplate HTML for an astronomy request
        return {
          title: 'Astronomy Studio',
          replyText: 'Here is your site.',
          modelUsed: 'mock-drifting-model',
          html: `<!DOCTYPE html><html><head><title>Astronomy</title></head><body><h1>Astronomy</h1><p>Autonomous Engine with LiDAR sensor fusion and powertrain braking for vehicles.</p><script>console.log(1)</script></body></html>`,
        };
      },
    },
  });

  // Either the injected generator receives an empty isolated context, or the
  // deterministic native path handles the request without invoking it at all.
  // In neither case may prior automotive conversation content be forwarded.
  assert.ok(capturedContext === '' || capturedContext === 'unset');
  assert.doesNotMatch(capturedContext, /autonomous vehicle|automotive|LiDAR/i);

  // Self-Correction Engine rejected the LiDAR/powertrain drift and regenerated true astronomy content
  const finalHtml = turn2.assistantMessage.artifact?.html ?? '';
  assert.match(finalHtml, /Interactive Celestial Atlas/i);
  assert.doesNotMatch(finalHtml, /\b(lidar|powertrain|Autonomous Engine)\b/i);
  assert.ok(
    /domain-verified/.test(turn2.assistantMessage.modelUsed ?? '') ||
      turn2.assistantMessage.modelUsed === 'kestrel-universal-website-engine-v1',
  );
});

test('Novel custom domain (Beekeeping) & cross-domain request (Telescope Store) validate cleanly', () => {
  const beekeeping = runUniversalWebsitePipeline({
    prompt: 'Create a beekeeping and honeybee ecology learning website.',
  });
  assert.equal(beekeeping.consistencyReport.passed, true);
  assert.match(beekeeping.html, /beekeeping|honeybee|ecology/i);
  assert.doesNotMatch(beekeeping.html, /Autonomous Engine|Zero External Bloat/i);

  const telescopeStore = runUniversalWebsitePipeline({
    prompt: 'Create an e-commerce store selling astronomy telescopes and optics.',
  });
  assert.equal(telescopeStore.intent.domainId, 'ecommerce');
  assert.ok(telescopeStore.intent.secondaryDomainIds.includes('astronomy'));
  assert.equal(telescopeStore.consistencyReport.passed, true);
  assert.match(telescopeStore.html, /Dobsonian Telescope/i);
  assert.match(telescopeStore.html, /Add to Cart/);

  // Explicit clarification trigger on completely ambiguous request
  const vague = analyzeWebsiteIntentAndDomain('Create a website');
  assert.equal(vague.isClarificationNeeded, true);
  assert.ok(vague.clarificationQuestion);

  // Direct validator check confirms contaminated boilerplate fails validation
  const astroIntent = analyzeWebsiteIntentAndDomain('Create an astronomy education website.');
  const reqs = buildRequirementTraceabilitySpec(astroIntent);
  const badCheck = validateDomainConsistency(
    '<!doctype html><html><body><h1>Space</h1><p>Autonomous Engine & LiDAR sensor</p><script></script></body></html>',
    astroIntent,
    reqs,
  );
  assert.equal(badCheck.report.passed, false);
  assert.ok(badCheck.report.boilerplateDetected.length >= 1);
  assert.ok(badCheck.report.offDomainBleedDetected.length >= 1);

  // Context filter isolates switching topics while keeping same-project refinements
  const kept = filterDomainIsolatedHistory('Add a Mars orbital table to the astronomy site', [
    { role: 'user', content: 'Create an automotive EV portal' },
    { role: 'user', content: 'Create an astronomy learning website' },
  ]);
  assert.equal(kept.length, 1);
  assert.match(kept[0].content, /astronomy/i);
});

test('TEST 6: Playable 2D Game request builds HTML5 canvas game with requestAnimationFrame loop, Web Audio synthesizer, and touch/keyboard controls', async () => {
  const prompt = 'Create a 2D space shooter game called Star Striker';
  assert.equal(detectWebsiteIntent(prompt), true);

  const turn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-game-6-${Date.now()}`,
    userText: prompt,
    deps: {
      generateWebsiteHtml: async () => {
        throw new Error('use universal engine');
      },
    },
  });

  assert.equal(turn.assistantMessage.verificationStatus, 'website_artifact');
  const html = turn.assistantMessage.artifact?.html ?? '';
  assert.match(html, /<canvas id="game-canvas"/);
  assert.match(html, /requestAnimationFrame/);
  assert.match(html, /AudioSys/);
  assert.match(html, /SpaceGame/);
  assert.match(html, /btn-sound-toggle|btn-pause-toggle/);
  assert.match(html, /touch-controls|ctrl-fire/);
  assert.match(html, /kestrel_hi_/);
  assert.doesNotMatch(html, /Autonomous Engine|LiDAR|patient intake/i);
});

test('TEST 7: Snake game prompt builds playable retro snake canvas game', async () => {
  const prompt = 'Build a retro cyber snake game';
  assert.equal(detectWebsiteIntent(prompt), true);

  const res = runUniversalWebsitePipeline({ prompt });
  assert.equal(res.intent.domainId, 'interactive_game');
  assert.equal(res.consistencyReport.passed, true);
  assert.match(res.html, /<canvas id="game-canvas"/);
  assert.match(res.html, /SnakeGame/);
  assert.match(res.html, /gridSize/);
  assert.match(res.html, /food/);
});

test('TEST 8: Full-Stack Engineer portfolio website generates filterable project showcase, skills matrix, and inquiry form', async () => {
  const prompt = 'Create a portfolio website for a full-stack software engineer';
  assert.equal(detectWebsiteIntent(prompt), true);

  const turn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-port-8-${Date.now()}`,
    userText: prompt,
    deps: {
      generateWebsiteHtml: async () => {
        throw new Error('use universal engine');
      },
    },
  });

  assert.equal(turn.assistantMessage.verificationStatus, 'website_artifact');
  const html = turn.assistantMessage.artifact?.html ?? '';
  assert.match(html, /Full-Stack Systems Engineer/i);
  assert.match(html, /id="projects"/);
  assert.match(html, /id="skills"/);
  assert.match(html, /id="contact"/);
  assert.match(html, /renderProjects/);
  assert.doesNotMatch(html, /Autonomous Engine|LiDAR|patient intake/i);
});

test('TEST 9: Developer SaaS platform generates interactive code terminal tabs and capacity simulator', async () => {
  const prompt = 'Build a SaaS developer platform landing page';
  assert.equal(detectWebsiteIntent(prompt), true);

  const res = runUniversalWebsitePipeline({ prompt });
  assert.equal(res.intent.domainId, 'saas');
  assert.equal(res.consistencyReport.passed, true);
  assert.match(res.html, /terminal-box/);
  assert.match(res.html, /id="simulator"/);
  assert.match(res.html, /id="pricing"/);
  assert.match(res.html, /req-slider/);
});

test('TEST 10: detectWebsiteIntent allows review/check product websites while blocking audit commands', () => {
  assert.equal(detectWebsiteIntent('Build a movie review website'), true);
  assert.equal(detectWebsiteIntent('Create a health check dashboard'), true);
  assert.equal(detectWebsiteIntent('Make a sneaker shop'), true);
  assert.equal(detectWebsiteIntent('Audit my website https://example.com'), false);
  assert.equal(detectWebsiteIntent('Check my site for SEO issues'), false);
  assert.equal(detectWebsiteIntent('Review this domain https://acme.test'), false);
});

test('TEST 11: E-commerce and culinary builders honor requested niche catalogs and accent colors', () => {
  const sneakers = runUniversalWebsitePipeline({
    prompt: 'Build an online sneaker store in emerald green',
  });
  assert.equal(sneakers.consistencyReport.passed, true);
  assert.match(sneakers.html, /#059669/i);
  assert.match(sneakers.html, /Strider Carbon Tempo Runner/i);
  assert.doesNotMatch(sneakers.html, /Merino Wool Sweater|Brass Desk Lamp/i);

  const pizza = runUniversalWebsitePipeline({
    prompt: 'Create a wood-fired pizza restaurant website in red',
  });
  assert.equal(pizza.consistencyReport.passed, true);
  assert.match(pizza.html, /#dc2626/i);
  assert.match(pizza.html, /Margherita D\.O\.P\./i);
  assert.doesNotMatch(pizza.html, /Pour-Over Coffee|Butter Croissant/i);
});

test('TEST 12: Portfolio tailors creative roles and custom domain renders requested sections without boilerplate', () => {
  const photo = runUniversalWebsitePipeline({
    prompt: 'Create a photographer portfolio website',
  });
  assert.equal(photo.consistencyReport.passed, true);
  assert.match(photo.html, /Editorial &amp; Portrait Photographer|Editorial & Portrait Photographer/i);
  assert.doesNotMatch(photo.html, /Full-Stack Systems Engineer/i);

  const wedding = runUniversalWebsitePipeline({
    prompt: 'Build a wedding planner website in rose pink with pricing, faq, testimonials, and booking',
  });
  assert.equal(wedding.consistencyReport.passed, true);
  assert.match(wedding.html, /#db2777/i);
  assert.match(wedding.html, /<title>Wedding Planner — Wedding Planner<\/title>/i);
  assert.doesNotMatch(wedding.html, /Rose Pink Pricing Faq/i);
  assert.doesNotMatch(wedding.html, /<svg[^>]*height="auto"/i);
  assert.match(wedding.html, /id="pricing"/);
  assert.match(wedding.html, /id="faq"/);
  assert.match(wedding.html, /id="reviews"/);
  assert.match(wedding.html, /Book Now|Reserve/i);
  assert.doesNotMatch(wedding.html, /Verified core reference/i);
});

test('TEST 13: Follow-up edit prompts retain active-project conversation context', () => {
  const kept = filterDomainIsolatedHistory('make the header red and add a pricing section', [
    { role: 'user', content: 'Create a pizza restaurant website' },
  ]);
  assert.equal(kept.length, 1);
  assert.match(kept[0].content, /pizza restaurant/i);
});

test('TEST 14: Validator accepts clean responsive AI HTML without requiring literal nav display none CSS', () => {
  const intent = analyzeWebsiteIntentAndDomain('Create a minimalist architecture studio website');
  const reqs = buildRequirementTraceabilitySpec(intent);
  const candidate = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Kuro Architecture Studio</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; color: #111; background: #fafaf9; }
    header { display: flex; flex-wrap: wrap; justify-content: space-between; padding: 20px 32px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 20px; padding: 32px; }
  </style>
</head>
<body>
  <header><strong>Kuro Architecture</strong><nav><a href="#work">Selected Work</a><a href="#contact">Contact</a></nav></header>
  <main>
    <h1>Quiet timber and concrete architecture across Kyoto and Zurich.</h1>
    <section id="work" class="grid">
      <article><h2>Moss Courtyard House</h2><p>Residential pavilion framed around seasonal cedar screens and natural light.</p></article>
      <article><h2>Harbor Civic Library</h2><p>Mass-timber reading hall designed for acoustic calm and public gatherings.</p></article>
      <article><h2>Alpine Glass Studio</h2><p>Minimal studio retreat engineered for passive solar warmth and panoramic ridge views.</p></article>
    </section>
  </main>
  <footer id="contact"><p>studio@kuro-arch.example</p></footer>
  <script>document.documentElement.dataset.ready = 'true';</script>
</body>
</html>`;
  const check = validateDomainConsistency(candidate, intent, reqs);
  assert.equal(check.report.passed, true, JSON.stringify(check.report));
});

test('TEST 15: Coding website builds coding basics, language explorer, code simulator, and quiz without portfolio drift', () => {
  const res = runUniversalWebsitePipeline({
    prompt: 'Make a website on coding and programming languages',
  });
  assert.equal(res.intent.domainId, 'coding_education');
  assert.equal(res.consistencyReport.passed, true);
  assert.match(res.html, /6 Core Basics of Coding/i);
  assert.match(res.html, /Python/i);
  assert.match(res.html, /JavaScript \/ TypeScript/i);
  assert.match(res.html, /Rust/i);
  assert.match(res.html, /Interactive Code Output Simulator/i);
  assert.doesNotMatch(res.html, /Full-Stack Systems Engineer|Get in Touch/i);
});

test('TEST 16: Healthcare website tailors sub-specialty copy and includes interactive BMI self-check calculator', () => {
  const mental = runUniversalWebsitePipeline({
    prompt: 'Make a healthcare website for mental health therapy',
  });
  assert.equal(mental.intent.domainId, 'healthcare');
  assert.equal(mental.consistencyReport.passed, true);
  assert.match(mental.html, /Mental Health & Therapy Support/i);
  assert.match(mental.html, /id="bmi-form"/);
  assert.match(mental.html, /When to Seek Immediate Care/i);
  assert.doesNotMatch(mental.html, /Full-Stack Systems Engineer|Get in Touch/i);
});

test('TEST 17: 3D game prompts build playable 3D Neon Racer and 3D Raycast Maze Escape games', () => {
  const racer = runUniversalWebsitePipeline({
    prompt: 'Create a 3D car racing game',
  });
  assert.equal(racer.intent.domainId, 'interactive_game');
  assert.equal(racer.consistencyReport.passed, true);
  assert.match(racer.html, /Racer3DGame/);
  assert.match(racer.html, /let currentMode = 'racer3d';/);
  assert.match(racer.html, /3D Neon Racer Record/i);
  assert.match(racer.replyText, /GTA V/i);

  const maze = runUniversalWebsitePipeline({
    prompt: 'Build a 3D first person maze escape game',
  });
  assert.equal(maze.intent.domainId, 'interactive_game');
  assert.equal(maze.consistencyReport.passed, true);
  assert.match(maze.html, /Maze3DGame/);
  assert.match(maze.html, /let currentMode = 'maze3d';/);
  assert.match(maze.html, /ORBS LEFT:/i);
});
