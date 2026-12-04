import assert from 'node:assert/strict';
import test from 'node:test';
import { detectWebsiteIntent } from '../src/utils/knowledgeEngine.ts';
import { runKestrelNativeEngine } from './kestrelNativeEngine.ts';
import {
  analyzeHtmlForAudit,
  createDefaultProjectProfiles,
  detectFeedProjectDataIntent,
  detectWebsiteAuditIntent,
  formatWebsiteAuditMarkdown,
  isRestrictedIpAddress,
  validatePublicAuditUrl,
} from './websiteAuditor.ts';

test('validatePublicAuditUrl & isRestrictedIpAddress block private/loopback/metadata targets and normalize public domains', () => {
  const blockedUrls = [
    'http://localhost:3000',
    'http://127.0.0.1:8080',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/admin',
    'http://192.168.1.1',
    'http://100.64.0.1',
    'http://[::1]:3000',
    'ftp://cosmso.punah.pro',
    'https://user:pass@cosmso.punah.pro',
  ];

  for (const url of blockedUrls) {
    const check = validatePublicAuditUrl(url);
    assert.equal(check.valid, false, `Expected ${url} to be blocked`);
  }

  assert.equal(isRestrictedIpAddress('127.0.0.1'), true);
  assert.equal(isRestrictedIpAddress('169.254.169.254'), true);
  assert.equal(isRestrictedIpAddress('172.16.0.5'), true);
  assert.equal(isRestrictedIpAddress('192.168.10.2'), true);
  assert.equal(isRestrictedIpAddress('100.64.0.1'), true);
  assert.equal(isRestrictedIpAddress('::1'), true);
  assert.equal(isRestrictedIpAddress('::ffff:127.0.0.1'), true);
  assert.equal(isRestrictedIpAddress('93.184.216.34'), false);

  const cosmso = validatePublicAuditUrl('cosmso.punah.pro');
  assert.equal(cosmso.valid, true);
  assert.equal(cosmso.normalizedUrl, 'https://cosmso.punah.pro/');
  assert.equal(cosmso.hostname, 'cosmso.punah.pro');

  const semicolon = validatePublicAuditUrl('semicolon.punah.pro');
  assert.equal(semicolon.valid, true);
  assert.equal(semicolon.normalizedUrl, 'https://semicolon.punah.pro/');
  assert.equal(semicolon.hostname, 'semicolon.punah.pro');
});

test('analyzeHtmlForAudit extracts DOM/security signals, evaluates fedData keywords, and orders recommendations by owner choices', () => {
  const [cosmso] = createDefaultProjectProfiles('admin-1');
  cosmso.recommendationChoices = ['security', 'seo'];
  cosmso.customGuidance = 'Prioritize conversion funnel clarity above the fold';
  cosmso.fedData =
    'Dark productivity workspace with automated invoicing, realtime analytics dashboard, and instant PDF exports.';

  const html = `<!DOCTYPE html>
  <html lang="en">
    <head>
      <title>Cosmso</title>
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body>
      <h1>Cosmso Studio</h1>
      <h2>Workflow Tools</h2>
      <p>Automated invoicing and fast templates.</p>
      <img src="/hero.png">
      <a href="/pricing">Pricing</a>
    </body>
  </html>`;

  const report = analyzeHtmlForAudit({
    url: cosmso.url,
    finalUrl: 'https://cosmso.punah.pro/',
    httpStatus: 200,
    latencyMs: 140,
    html,
    headers: {
      // Missing HSTS, CSP, X-Frame-Options, X-Content-Type-Options
    },
    profile: cosmso,
  });

  assert.equal(report.reachable, true);
  assert.equal(report.title, 'Cosmso');
  assert.equal(report.h1Count, 1);
  assert.equal(report.h2Count, 1);
  assert.equal(report.imageCount, 1);
  assert.equal(report.imagesMissingAlt, 1);
  assert.equal(report.hasViewport, true);
  assert.equal(report.hasCanonical, false);
  assert.equal(report.fedDataUsed, true);

  // Custom guidance first, then 'security' recommendations BEFORE 'seo' recommendations
  assert.match(report.recommendations[0], /^\[Your Custom Choice\]/);
  const firstSecurityIdx = report.recommendations.findIndex((r) =>
    r.startsWith('[Security]'),
  );
  const firstSeoIdx = report.recommendations.findIndex((r) =>
    r.startsWith('[SEO]'),
  );
  assert.ok(firstSecurityIdx > 0);
  assert.ok(firstSeoIdx > firstSecurityIdx);

  const fedCheck = report.checks.find((c) => c.category === 'content');
  assert.ok(fedCheck, 'Expected content check for fed project brief');
  assert.match(fedCheck.detail, /Matched \d+\/\d+ key concepts/i);
});

test('detectWebsiteAuditIntent and detectWebsiteIntent route project audits without triggering HTML builder', () => {
  const defaults = createDefaultProjectProfiles('admin-1');

  const prompts = [
    'audit my websites',
    'Please audit my projects cosmso.punah.pro and semicolon.punah.pro',
    'audit cosmso',
    'review semicolon.punah.pro',
  ];

  for (const prompt of prompts) {
    const auditIntent = detectWebsiteAuditIntent(prompt, defaults);
    assert.equal(auditIntent.isAudit, true, `Expected audit intent for: ${prompt}`);
    assert.ok(auditIntent.targetProjects.length >= 1);
    assert.equal(
      detectWebsiteIntent(prompt),
      false,
      `Expected website builder NOT to trigger for: ${prompt}`,
    );
  }

  // Build prompts should still trigger website builder and not project audit
  assert.equal(detectWebsiteIntent('Create a portfolio website for me'), true);
  assert.equal(detectWebsiteAuditIntent('Create a portfolio website for me', defaults).isAudit, false);
});

test('detectFeedProjectDataIntent parses target site, fed payload, and focus choices', () => {
  const defaults = createDefaultProjectProfiles('admin-1');

  const parsed = detectFeedProjectDataIntent(
    'feed data for cosmso.punah.pro with focus security, seo: Add 2FA login flow and clearer landing copy',
    defaults,
  );

  assert.equal(parsed.isFeedIntent, true);
  assert.equal(parsed.targetProjects.length, 1);
  assert.equal(parsed.targetProjects[0].domain, 'cosmso.punah.pro');
  assert.equal(parsed.fedData, 'Add 2FA login flow and clearer landing copy');
  assert.deepEqual(parsed.recommendationChoices.sort(), ['security', 'seo']);
  assert.equal(
    detectWebsiteIntent('feed data for cosmso.punah.pro: test'),
    false,
  );
});

test('runKestrelNativeEngine handles admin audits (reachable + offline), fed confirmations, and blocks non-admins', () => {
  const defaults = createDefaultProjectProfiles('admin-1');
  defaults[0].fedData = 'AI study companion with interactive flashcards.';
  defaults[0].recommendationChoices = ['seo', 'accessibility'];

  const offlineReport = analyzeHtmlForAudit({
    url: defaults[0].url,
    finalUrl: defaults[0].url,
    httpStatus: 200,
    latencyMs: 95,
    html: '<html><head><title>Cosmso Study Companion</title></head><body><h1>Cosmso</h1><p>Interactive flashcards for fast study.</p></body></html>',
    headers: { 'strict-transport-security': 'max-age=31536000' },
    profile: defaults[0],
  });

  const md = formatWebsiteAuditMarkdown([
    { profile: defaults[0], report: offlineReport },
  ]);
  assert.match(md, /Cosmso \(cosmso\.punah\.pro\)/);
  assert.match(md, /Your Fed Project Data Applied/);

  const adminAuditRes = runKestrelNativeEngine({
    ownerId: 'admin-1',
    isAdmin: true,
    userName: 'Anshuman',
    userText: 'audit my websites',
    history: [],
    verifiedFacts: [],
    projectProfiles: defaults,
    preFetchedAudits: [{ profile: defaults[0], report: offlineReport }],
  });
  assert.equal(adminAuditRes.verificationStatus, 'verified_database');
  assert.match(adminAuditRes.replyText, /cosmso\.punah\.pro/);
  assert.match(adminAuditRes.replyText, /SEO, ACCESSIBILITY/);

  const fedConfirmRes = runKestrelNativeEngine({
    ownerId: 'admin-1',
    isAdmin: true,
    userName: 'Anshuman',
    userText: 'feed data for semicolon.punah.pro: Focus on developer tools landing page',
    history: [],
    verifiedFacts: [],
    projectProfiles: defaults,
    fedProjectConfirmations: [defaults[1]],
  });
  assert.equal(fedConfirmRes.verificationStatus, 'verified_database');
  assert.match(fedConfirmRes.replyText, /semicolon\.punah\.pro/);

  const nonAdminAuditRes = runKestrelNativeEngine({
    ownerId: 'user-regular',
    isAdmin: false,
    userName: 'Visitor',
    userText: 'audit cosmso.punah.pro',
    history: [],
    verifiedFacts: [],
    projectProfiles: [],
  });
  assert.match(nonAdminAuditRes.replyText, /restricted to the Admin workspace/i);
});
