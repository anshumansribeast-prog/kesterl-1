import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCmmsSoftwareHtml,
  computeNextPmDueDate,
  createCmmsSeedData,
} from './cmmsTemplateBuilder.ts';
import { buildEnterpriseSoftwareHtml } from './enterpriseSoftwareBuilder.ts';

test('computeNextPmDueDate advances all frequencies accurately with month-end clamping', () => {
  assert.equal(computeNextPmDueDate('2026-12-29', 'Daily'), '2026-12-30');
  assert.equal(computeNextPmDueDate('2026-12-29', 'Weekly'), '2027-01-05');
  assert.equal(computeNextPmDueDate('2026-12-29', 'Bi-Weekly'), '2027-01-12');
  assert.equal(computeNextPmDueDate('2027-01-31', 'Monthly'), '2027-02-28');
  assert.equal(computeNextPmDueDate('2028-01-31', 'Monthly'), '2028-02-29');
  assert.equal(computeNextPmDueDate('2026-11-30', 'Quarterly'), '2027-02-28');
  assert.equal(computeNextPmDueDate('2024-02-29', 'Annual'), '2025-02-28');
});

test('createCmmsSeedData maintains strict cross-module relational integrity', () => {
  const seed = createCmmsSeedData('2026-12-29');
  const assetIds = new Set(seed.assets.map((a) => a.id));
  const partIds = new Set(seed.parts.map((p) => p.id));
  const techNames = new Set(seed.technicians.map((t) => t.name));

  assert.ok(seed.assets.length >= 5);
  assert.ok(seed.pmSchedules.length >= 4);
  assert.ok(seed.workOrders.length >= 4);

  for (const pm of seed.pmSchedules) {
    assert.ok(assetIds.has(pm.assetId), `PM ${pm.id} references unknown asset ${pm.assetId}`);
    assert.ok(techNames.has(pm.assignee), `PM ${pm.id} references unknown tech ${pm.assignee}`);
    assert.ok(pm.checklist.length >= 2, `PM ${pm.id} should include checklist steps`);
  }

  for (const wo of seed.workOrders) {
    assert.ok(assetIds.has(wo.assetId), `WO ${wo.id} references unknown asset ${wo.assetId}`);
    assert.ok(techNames.has(wo.assignee), `WO ${wo.id} references unknown tech ${wo.assignee}`);
    for (const issued of wo.issuedParts) {
      assert.ok(partIds.has(issued.partId), `WO ${wo.id} issued unknown part ${issued.partId}`);
    }
  }
});

test('buildCmmsSoftwareHtml generates valid self-contained CMMS HTML with zero JS syntax errors', () => {
  const html = buildCmmsSoftwareHtml({ title: 'Apex Plant CMMS', themeMode: 'light' });

  assert.match(html, /^<!DOCTYPE html>/i);
  assert.ok(html.includes('Apex Plant CMMS'));
  assert.ok(html.includes('_kmem_shim'), 'should include sandbox-safe localStorage shim');
  assert.ok(html.includes('Equipment Tracking'));
  assert.ok(html.includes('Preventive Maintenance'));
  assert.ok(html.includes('Due Timeline'));
  assert.ok(html.includes('Dispatch WO'));
  assert.ok(html.includes('Issue Spare Part from Storeroom'));
  assert.ok(html.includes('Runtime Meter Reading'));
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/i.test(html), 'must not contain external CDN/script/image URLs');

  // Verify every inline <script> block parses with zero syntax errors
  const scriptMatches = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(scriptMatches.length >= 2);
  for (const match of scriptMatches) {
    const code = match[1].trim();
    if (!code) continue;
    assert.doesNotThrow(() => new Function(code), 'inline script must compile cleanly');
  }
});

test('buildEnterpriseSoftwareHtml delegates CMMS prompts to the specialized CMMS builder', () => {
  const html = buildEnterpriseSoftwareHtml({
    prompt: 'Implement a specialized CMMS software with equipment tracking, PM scheduling, and work orders',
    title: 'FactoryOps CMMS',
    themeMode: 'light',
  });
  assert.ok(html.includes('FactoryOps CMMS'));
  assert.ok(html.includes('vesper_cmms_suite_v2'));
  assert.ok(html.includes('Industrial CMMS Suite'));
});
