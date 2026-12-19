import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectCmmsTemplateId,
  generateCmmsFullStackScaffold,
  listCmmsTemplates,
} from './cmmsTemplates';
import { runUniversalWebsitePipeline } from './websiteEngine';

test('cmmsTemplates: lists all 5 specialized industry templates', () => {
  const list = listCmmsTemplates();
  assert.equal(list.length, 5);
  const ids = list.map((t) => t.id);
  assert.deepEqual(ids, [
    'manufacturing',
    'healthcare',
    'facilities',
    'fleet',
    'datacenter',
  ]);
});

test('cmmsTemplates: detects the correct industry template from user prompt', () => {
  assert.equal(
    detectCmmsTemplateId('Build a hospital CMMS for MRI scanners and ICU ventilators'),
    'healthcare',
  );
  assert.equal(
    detectCmmsTemplateId('Create a fleet maintenance CMMS for trucks and forklifts'),
    'fleet',
  );
  assert.equal(
    detectCmmsTemplateId('Build a data center CMMS for UPS banks and diesel generators'),
    'datacenter',
  );
  assert.equal(
    detectCmmsTemplateId('Make a commercial building facilities CMMS for elevators and HVAC'),
    'facilities',
  );
  assert.equal(
    detectCmmsTemplateId('Build a CMMS software for CNC factory maintenance'),
    'manufacturing',
  );
});

test('cmmsTemplates: full-stack scaffold outputs SQL tables, TS types, and REST API spec', () => {
  const scaffold = generateCmmsFullStackScaffold('healthcare', 'Metro Biomed CMMS');
  for (const tbl of [
    'CREATE TABLE sites',
    'CREATE TABLE assets',
    'CREATE TABLE pm_schedules',
    'CREATE TABLE work_orders',
    'CREATE TABLE spare_parts',
    'CREATE TABLE part_issuances',
    'CREATE TABLE meter_readings',
    'CREATE TABLE audit_log',
  ]) {
    assert.ok(scaffold.sqlSchema.includes(tbl), `Missing SQL table: ${tbl}`);
  }
  assert.ok(scaffold.sqlSchema.includes('site_id'), 'Missing site_id FK column');
  assert.ok(scaffold.tsTypes.includes('export interface CmmsAsset'));
  assert.ok(scaffold.tsTypes.includes('export interface CmmsPmSchedule'));
  assert.ok(scaffold.tsTypes.includes('export interface CmmsWorkOrder'));
  const endpoints = (scaffold.apiSpec as { endpoints: Array<{ path: string }> }).endpoints;
  assert.ok(endpoints.length >= 6);
  assert.ok(endpoints.some((e) => e.path.includes('/meters')));
  assert.ok(endpoints.some((e) => e.path.includes('/generate-wo')));
});

test('websiteEngine: scaffolds distinct valid CMMS HTML apps for healthcare, fleet, datacenter & facilities', () => {
  const cases = [
    {
      prompt: 'Build a hospital biomedical CMMS for MRI and ventilator maintenance',
      expectedId: 'healthcare',
      expectedAsset: 'MED-MRI-01',
      expectedLabel: 'Hospital & Biomedical CMMS',
    },
    {
      prompt: 'Build a fleet logistics CMMS for trucks, forklifts and odometer PM schedules',
      expectedId: 'fleet',
      expectedAsset: 'FLT-TRK-14',
      expectedLabel: 'Fleet & Logistics CMMS',
    },
    {
      prompt: 'Build a data center CMMS for UPS, CRAC cooling and standby generators',
      expectedId: 'datacenter',
      expectedAsset: 'DC-UPS-01A',
      expectedLabel: 'Data Center Infrastructure CMMS',
    },
    {
      prompt: 'Build a commercial facilities CMMS for elevators and rooftop HVAC',
      expectedId: 'facilities',
      expectedAsset: 'FAC-ELV-01',
      expectedLabel: 'Commercial Facilities CMMS',
    },
  ];

  for (const c of cases) {
    const res = runUniversalWebsitePipeline({ prompt: c.prompt });
    assert.equal(res.intent.domainId, 'enterprise_software');
    assert.equal(res.consistencyReport.passed, true, `Consistency failed for ${c.expectedId}: ${JSON.stringify(res.consistencyReport.brokenStructureIssues)}`);
    assert.ok(res.html.includes(`data-cmms-template="${c.expectedId}"`), `Missing template attr for ${c.expectedId}`);
    assert.ok(res.html.includes(c.expectedAsset), `Missing asset seed ${c.expectedAsset}`);
    assert.ok(res.replyText.includes(c.expectedLabel), `Reply missing template label ${c.expectedLabel}`);
    assert.ok(res.html.includes('draggable="true"'), 'Missing Kanban drag-and-drop');
    assert.ok(res.html.includes('14-Day Calendar'), 'Missing 14-day PM calendar');
    assert.ok(res.html.includes('QR Asset Tag'), 'Missing QR asset tag drawer');
    assert.ok(res.html.includes('cmms-schema.sql'), 'Missing SQL scaffold download');
    assert.ok(res.html.includes('cmms-types.ts'), 'Missing TypeScript scaffold download');
    assert.ok(res.html.includes('cmms-api-spec.json'), 'Missing API spec scaffold download');
    assert.ok(res.html.includes('global-site-select'), 'Missing global site selector');
    assert.ok(res.html.includes('Load 100 Sites Network'), 'Missing 100-site loader button');
    assert.ok(res.html.includes('Import &amp; Update CMMS Data'), 'Missing CSV/JSON data import modal');
    assert.ok(res.html.includes('parseCsv'), 'Missing CSV parser');
    assert.ok(res.html.includes('Edit Asset Details'), 'Missing inline asset editor');
    assert.ok(res.html.includes('Edit Work Order'), 'Missing inline work order editor');
    assert.ok(res.html.includes('data-cmms-style='), 'Missing data-cmms-style attribute');
    assert.ok(res.html.includes('cmms-style-select'), 'Missing live CMMS style switcher');
    assert.ok(res.html.includes('assets-dropzone'), 'Missing Assets drag-and-drop dropzone');
    assert.ok(res.html.includes('parts-dropzone'), 'Missing Inventory/Parts drag-and-drop dropzone');
    assert.ok(res.html.includes('parseXlsxWorkbook'), 'Missing offline Excel .xlsx parser');
    assert.ok(res.html.includes('autoMapColumns'), 'Missing smart column auto-mapper');
    assert.ok(res.html.includes('Live Row Validation'), 'Missing live row validation step');
    assert.ok(res.html.includes('Download Error Report CSV'), 'Missing error report CSV export');

    // Verify inline script parses cleanly with zero syntax errors
    const match = res.html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(match, `Missing inline <script> for ${c.expectedId}`);
    assert.doesNotThrow(() => new Function(match[1]), `Inline script syntax error for ${c.expectedId}`);
  }
});
