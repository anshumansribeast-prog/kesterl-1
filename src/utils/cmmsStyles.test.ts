import assert from 'node:assert/strict';
import test from 'node:test';
import { CMMS_STYLES, inferCmmsStyleId, listCmmsStyles } from './cmmsStyles';

test('cmmsStyles: exposes 6 distinct light and dark visual themes', () => {
  const styles = listCmmsStyles();
  assert.equal(styles.length, 6);
  const darkCount = styles.filter((s) => s.mode === 'dark').length;
  const lightCount = styles.filter((s) => s.mode === 'light').length;
  assert.ok(darkCount >= 2, 'Expected at least 2 dark CMMS themes');
  assert.ok(lightCount >= 3, 'Expected at least 3 light CMMS themes');
  for (const s of styles) {
    assert.ok(s.bg && s.surface && s.text && s.accent);
    assert.ok(CMMS_STYLES[s.id]);
  }
});

test('cmmsStyles: infers style from prompt keywords and industry template defaults', () => {
  assert.equal(inferCmmsStyleId('Build a dark control room CMMS'), 'slate_industrial');
  assert.equal(inferCmmsStyleId('Blueprint cobalt CMMS for data center'), 'blueprint_cobalt');
  assert.equal(inferCmmsStyleId('Safety amber heavy plant CMMS'), 'safety_amber');
  assert.equal(inferCmmsStyleId('Green energy emerald facilities CMMS'), 'emerald_ops');
  assert.equal(inferCmmsStyleId('Minimalist monochrome executive CMMS'), 'executive_mono');
  assert.equal(inferCmmsStyleId('Standard CMMS', 'fleet'), 'safety_amber');
  assert.equal(inferCmmsStyleId('Standard CMMS', 'datacenter'), 'blueprint_cobalt');
  assert.equal(inferCmmsStyleId('Standard CMMS', 'facilities'), 'emerald_ops');
  assert.equal(inferCmmsStyleId('Standard CMMS', 'manufacturing', 'light'), 'clinical_teal');
});
