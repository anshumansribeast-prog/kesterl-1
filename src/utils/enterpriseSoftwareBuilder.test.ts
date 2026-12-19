import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectEnterpriseSoftwareType,
  getEnterpriseSoftwareBlueprint,
} from './enterpriseSoftwareBuilder';
import { runUniversalWebsitePipeline } from './websiteEngine';

test('enterpriseSoftwareBuilder: detects CMMS, ERP, CRM, HRMS, Kanban, POS, and HMS prompts', () => {
  assert.equal(detectEnterpriseSoftwareType('Build a CMMS software for factory equipment maintenance'), 'cmms');
  assert.equal(detectEnterpriseSoftwareType('Create an ERP inventory management system'), 'erp');
  assert.equal(detectEnterpriseSoftwareType('Make a CRM sales pipeline software'), 'crm');
  assert.equal(detectEnterpriseSoftwareType('Build an HRMS payroll and leave management portal'), 'hrms');
  assert.equal(detectEnterpriseSoftwareType('Create a Kanban project management software'), 'kanban');
  assert.equal(detectEnterpriseSoftwareType('Build a POS billing software'), 'pos');
  assert.equal(detectEnterpriseSoftwareType('Make a hospital management system HMS'), 'hms');
  assert.equal(detectEnterpriseSoftwareType('Build a coffee shop landing page'), null);
});

test('enterpriseSoftwareBuilder: CMMS blueprint contains Work Orders, Assets, and Spare Parts', () => {
  const bp = getEnterpriseSoftwareBlueprint('cmms');
  assert.equal(bp.type, 'cmms');
  assert.ok(bp.seedRecords.length >= 4);
  assert.ok(bp.secondaryItems.length >= 3);
  assert.ok(bp.tertiaryItems.length >= 3);
  assert.ok(bp.modules.some((m) => m.label.includes('Work Orders')));
  assert.ok(bp.modules.some((m) => m.label.includes('Asset Registry')));
  assert.ok(bp.modules.some((m) => m.label.includes('Spare Parts')));
});

test('websiteEngine pipeline: builds full interactive CMMS software cleanly', () => {
  const result = runUniversalWebsitePipeline({
    prompt: 'Build a CMMS software for factory equipment maintenance with work orders and spare parts',
  });
  assert.equal(result.intent.domainId, 'enterprise_software');
  assert.ok(result.html.includes('<!DOCTYPE html>'));
  assert.ok(result.html.includes('data-kestrel-artifact="cmms-pro"'));
  assert.ok(result.html.includes('Work Orders'));
  assert.ok(result.html.includes('Kanban'));
  assert.ok(result.html.includes('PM Schedules'));
  assert.ok(result.html.includes('Asset Registry'));
  assert.ok(result.html.includes('Spare Parts'));
  assert.ok(result.html.includes('MTTR'));
  assert.ok(result.html.includes('MTBF'));
  assert.ok(result.html.includes('Issue Part'));
  assert.ok(result.html.includes('Report Breakdown'));
  assert.ok(result.html.includes('Export CSV'));
  assert.ok(result.html.includes('localStorage'));
  assert.equal(result.consistencyReport.passed, true);
});

test('websiteEngine pipeline: builds ERP inventory software cleanly', () => {
  const result = runUniversalWebsitePipeline({
    prompt: 'Create an ERP inventory management software with purchase orders and SKU stock',
  });
  assert.equal(result.intent.domainId, 'enterprise_software');
  assert.ok(result.html.includes('Purchase Orders'));
  assert.ok(result.html.includes('SKU Stock'));
  assert.equal(result.consistencyReport.passed, true);
});
