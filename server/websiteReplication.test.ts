import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { AuthUser } from '../src/types/assistant.ts';
import { detectWebsiteIntent } from '../src/utils/knowledgeEngine.ts';
import {
  extractMasterWebsiteBlueprint,
  extractPublicHtmlBlueprint,
  extractReferenceUrlsFromPrompt,
  hasWebsiteBuildOrCopySignal,
} from '../src/utils/websiteReplication.ts';
import { detectFeedProjectDataIntent, detectWebsiteAuditIntent } from '../src/utils/websiteAuditCore.ts';
import { classifyVesperIntent } from './core/intentEngine.ts';
import { executeKestrelChatTurn } from './chatOrchestrator.ts';
import { runKestrelNativeEngine } from './kestrelNativeEngine.ts';
import { createDefaultProjectProfiles } from './websiteAuditor.ts';

const ADMIN_USER: AuthUser = {
  id: 'admin-copy-test-user',
  name: 'Admin Owner',
  email: 'admin@kestrel.local',
  role: 'admin',
  createdAt: '2026-12-01T00:00:00.000Z',
};

const GUEST_NON_ADMIN: AuthUser = {
  id: 'guest-copy-test-user',
  name: 'Guest Explorer',
  email: 'guest@kestrel.local',
  role: 'user',
  isGuest: true,
  createdAt: '2026-12-01T00:00:00.000Z',
};

function assertInlineScriptValid(html: string): void {
  const scriptMatches = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(scriptMatches.length >= 1, 'Expected generated HTML to contain an interactive script tag');
  for (const m of scriptMatches) {
    const js = (m[1] || '').trim();
    if (!js) continue;
    assert.doesNotThrow(() => {
      // Compile-check generated inline script syntax cleanly
      new Function(js);
    });
  }
}

test('hasWebsiteBuildOrCopySignal, detectWebsiteIntent, and detectWebsiteAuditIntent route copy/master prompts without false admin audits', () => {
  const defaults = createDefaultProjectProfiles('admin-1');

  const copyPrompts = [
    'make a copy of my website the cosmos and semicolon',
    "copy websites like 'the cosmos and semicolon'",
    'copy cosmos and semicolon',
    'make same like cosmso.punah.pro and semicolon.punah.pro with dark obsidian theme #090b10 and violet accent #8b5cf6',
    'inspect the cosmos and semicolon layout and make an exact copy with dark colors, add details and specs for Hero, Showcase, and Footer',
    [
      'Make a careful copy of my website layout and inspect the layout carefully for all sections:',
      'Navbar: Overview, Architecture, Showcase, Pricing, FAQ',
      '1. Hero: Exact modular digital studio hero with high contrast CTA',
      '2. Capabilities Grid: Modular blocks, responsive grids, fast shipping',
      '3. Pricing: Transparent transparent tiers for teams',
      '4. FAQ: Instant search answers',
      '5. Footer: Clean brand identity and inquiry form',
    ].join('\n'),
  ];

  for (const prompt of copyPrompts) {
    assert.equal(hasWebsiteBuildOrCopySignal(prompt), true, `Expected build/copy signal for: ${prompt}`);
    assert.equal(detectWebsiteIntent(prompt), true, `Expected detectWebsiteIntent=true for: ${prompt}`);
    assert.equal(classifyVesperIntent(prompt).intent, 'website_build', `Expected classifyVesperIntent=website_build for: ${prompt}`);
    assert.equal(
      detectWebsiteAuditIntent(prompt, defaults).isAudit,
      false,
      `Expected detectWebsiteAuditIntent=false for: ${prompt}`,
    );
    assert.equal(
      detectFeedProjectDataIntent(prompt, defaults).isFeedIntent,
      false,
      `Expected detectFeedProjectDataIntent=false for: ${prompt}`,
    );
  }

  // Pure standalone admin audit prompts MUST stay protected as audit intents
  const auditPrompts = [
    'audit cosmso.punah.pro',
    'Please audit my projects cosmso.punah.pro and semicolon.punah.pro',
    'review semicolon.punah.pro',
  ];
  for (const prompt of auditPrompts) {
    assert.equal(hasWebsiteBuildOrCopySignal(prompt), false, `Expected build/copy signal=false for audit: ${prompt}`);
    assert.equal(detectWebsiteAuditIntent(prompt, defaults).isAudit, true, `Expected audit intent for: ${prompt}`);
    assert.equal(classifyVesperIntent(prompt).intent, 'website_audit', `Expected classifyVesperIntent=website_audit for: ${prompt}`);
    assert.equal(detectWebsiteIntent(prompt), false, `Expected website builder=false for audit: ${prompt}`);
  }
});

test('extractPublicHtmlBlueprint and extractMasterWebsiteBlueprint preserve brand, nav, palette, and sections', () => {
  const sampleHtml = `<!DOCTYPE html>
  <html lang="en">
    <head>
      <title>The Cosmos — Spatial Digital Studio</title>
      <meta name="description" content="Modular editorial web architecture and interactive workflows." />
      <meta name="theme-color" content="#8b5cf6" />
      <style>
        body { background: #090b10; color: #f8fafc; }
        .card { background: #111522; border-color: #8b5cf6; }
      </style>
    </head>
    <body>
      <nav>
        <a href="#overview">Overview</a>
        <a href="#work">Showcase</a>
        <a href="#contact">Contact</a>
      </nav>
      <h1>Designing High-Contrast Digital Worlds</h1>
      <h2>Capabilities Grid</h2>
      <h2>Selected Projects</h2>
      <p>We craft bespoke interactive interfaces, motion systems, and modular architecture for ambitious teams.</p>
      <a class="cta-btn" href="#contact">Start Project</a>
    </body>
  </html>`;

  const ref = extractPublicHtmlBlueprint(sampleHtml, 'https://cosmso.punah.pro/');
  assert.equal(ref.title, 'The Cosmos — Spatial Digital Studio');
  assert.deepEqual(ref.navLabels, ['Overview', 'Showcase', 'Contact']);
  assert.ok(ref.headings.includes('Capabilities Grid'));
  assert.equal(ref.looksDark, true);
  assert.ok(ref.hexPalette.includes('#090b10'));
  assert.ok(ref.hexPalette.includes('#8b5cf6'));

  const urls = extractReferenceUrlsFromPrompt(
    'Make a copy of cosmos.punah.pro and semicolon.punah.pro carefully.',
  );
  assert.ok(urls.includes('https://cosmso.punah.pro/'));
  assert.ok(urls.includes('https://semicolon.punah.pro/'));

  const bp = extractMasterWebsiteBlueprint(
    'Make a copy of my website The Cosmos and Semicolon (cosmso.punah.pro and semicolon.punah.pro) in dark obsidian #090b10 with accent #8b5cf6, Navbar (Overview, Architecture, Showcase, Contact), Hero section, Capabilities Grid, Portfolio Showcase, and Contact Footer.',
    [ref],
  );
  assert.equal(bp.brandTitle, 'The Cosmos & Semicolon');
  assert.equal(bp.themeMode, 'dark');
  assert.equal(bp.bgHex, '#090b10');
  assert.equal(bp.accentHex, '#8b5cf6');
  assert.deepEqual(bp.navLabels, ['Overview', 'Architecture', 'Showcase', 'Contact']);
  assert.ok(bp.sections.some((s) => /Capabilities Grid/i.test(s.heading)));
  assert.ok(bp.sections.some((s) => /Portfolio Showcase/i.test(s.heading)));
});

test('non-admin runKestrelNativeEngine and executeKestrelChatTurn copy The Cosmos & Semicolon without admin restriction error', async () => {
  const prevDir = process.env.VESPER_DATA_DIR;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vesper-copy-test-'));
  process.env.VESPER_DATA_DIR = tempDir;

  try {
    const prompt =
      'Make a copy of my website The Cosmos and Semicolon (cosmso.punah.pro and semicolon.punah.pro) very carefully in a dark obsidian layout bg #090b10 and violet accent #8b5cf6, Navbar (Overview, Architecture, Showcase, Contact), Hero section, Capabilities Grid, Portfolio Showcase, and Contact Footer.';

    const nativeRes = runKestrelNativeEngine({
      ownerId: GUEST_NON_ADMIN.id,
      isAdmin: false,
      userName: GUEST_NON_ADMIN.name,
      userText: prompt,
      history: [],
      verifiedFacts: [],
      projectProfiles: [],
    });

    assert.doesNotMatch(nativeRes.replyText, /restricted to the Admin workspace/i);
    assert.equal(nativeRes.verificationStatus, 'website_artifact');
    assert.ok(nativeRes.artifact);
    assert.match(nativeRes.artifact!.html, /The Cosmos &amp; Semicolon|The Cosmos & Semicolon/i);
    assert.match(nativeRes.artifact!.html, /#090b10/i);
    assert.match(nativeRes.artifact!.html, /#8b5cf6/i);
    assert.match(nativeRes.artifact!.html, /Capabilities Grid/i);
    assert.match(nativeRes.artifact!.html, /Portfolio Showcase/i);
    assertInlineScriptValid(nativeRes.artifact!.html);

    const turnRes = await executeKestrelChatTurn({
      authUser: GUEST_NON_ADMIN,
      conversationId: `conv-copy-cosmos-${Date.now()}`,
      userText: prompt,
      deps: {
        hasGeminiKey: () => false,
        inspectPublicWebsite: async () => null,
      },
    });

    assert.doesNotMatch(turnRes.assistantMessage.content, /restricted to the Admin workspace/i);
    assert.equal(turnRes.assistantMessage.verificationStatus, 'website_artifact');
    assert.ok(turnRes.assistantMessage.artifact);
    assert.match(turnRes.assistantMessage.artifact!.title, /The Cosmos/i);
    assert.match(turnRes.assistantMessage.artifact!.html, /#8b5cf6/i);
    assertInlineScriptValid(turnRes.assistantMessage.artifact!.html);

    // Natural prompt without explicit .punah.pro URLs infers public reference URLs and builds cleanly
    const inspectedUrls: string[] = [];
    const naturalConvId = `conv-copy-natural-${Date.now()}`;
    const naturalTurn = await executeKestrelChatTurn({
      authUser: GUEST_NON_ADMIN,
      conversationId: naturalConvId,
      userText: "copy websites like 'the cosmos and semicolon'",
      deps: {
        hasGeminiKey: () => false,
        inspectPublicWebsite: async (url) => {
          inspectedUrls.push(url);
          return {
            url,
            title: url.includes('semicolon') ? 'Semicolon' : 'The Cosmos',
            navLabels: ['Overview', 'Tracks', 'Practice'],
            headings: ['Learn. Code. Build.', 'Cosmic Showcase'],
            leadCopy: 'Curated learning and digital design architecture.',
            ctaLabels: ['Explore'],
            hexPalette: ['#090b10', '#8b5cf6'],
            looksDark: true,
          };
        },
      },
    });

    assert.ok(inspectedUrls.includes('https://cosmso.punah.pro/'));
    assert.ok(inspectedUrls.includes('https://semicolon.punah.pro/'));
    assert.doesNotMatch(naturalTurn.assistantMessage.content, /restricted to the Admin workspace/i);
    assert.equal(naturalTurn.assistantMessage.verificationStatus, 'website_artifact');
    assert.ok(naturalTurn.assistantMessage.artifact);
    assert.match(naturalTurn.assistantMessage.artifact!.html, /Learn\. Code\. Build\.|Cosmic Showcase/i);
    assertInlineScriptValid(naturalTurn.assistantMessage.artifact!.html);

    // Follow-up edit mentioning cosmso.punah.pro inside same chat must refine instead of blocking
    const followUpTurn = await executeKestrelChatTurn({
      authUser: GUEST_NON_ADMIN,
      conversationId: naturalConvId,
      userText: 'update the hero button color to match cosmso.punah.pro darker obsidian theme',
      deps: {
        hasGeminiKey: () => false,
        inspectPublicWebsite: async () => null,
      },
    });
    assert.doesNotMatch(followUpTurn.assistantMessage.content, /restricted to the Admin workspace/i);
    assert.equal(followUpTurn.assistantMessage.verificationStatus, 'website_artifact');

    // Admin copy master prompt containing "add details/notes" builds website artifact instead of feed confirmation
    const adminMasterTurn = await executeKestrelChatTurn({
      authUser: ADMIN_USER,
      conversationId: `conv-admin-copy-${Date.now()}`,
      userText:
        'Make a copy of my website the cosmos and semicolon and add details, specs, and notes for Hero, Showcase, Pricing, and Footer.',
      deps: {
        hasGeminiKey: () => false,
        inspectPublicWebsite: async () => null,
      },
    });
    assert.equal(adminMasterTurn.assistantMessage.verificationStatus, 'website_artifact');
    assert.ok(adminMasterTurn.assistantMessage.artifact);
    assert.match(adminMasterTurn.assistantMessage.artifact!.title, /The Cosmos & Semicolon/i);

    // Pure admin audit request MUST still be blocked for non-admin
    const blockedAuditTurn = await executeKestrelChatTurn({
      authUser: GUEST_NON_ADMIN,
      conversationId: `conv-blocked-audit-${Date.now()}`,
      userText: 'audit cosmso.punah.pro',
      deps: {
        hasGeminiKey: () => false,
      },
    });
    assert.match(blockedAuditTurn.assistantMessage.content, /restricted to the Admin workspace/i);
    assert.equal(blockedAuditTurn.assistantMessage.artifact, undefined);
  } finally {
    if (prevDir === undefined) {
      delete process.env.VESPER_DATA_DIR;
    } else {
      process.env.VESPER_DATA_DIR = prevDir;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
