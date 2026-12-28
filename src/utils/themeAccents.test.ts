import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VESPER_ACCENTS,
  deriveAccentTokens,
  getContrastRatio,
  hexToRgb,
  mixHex,
  normalizeHexColor,
} from './themeAccents';

test('normalizeHexColor validates 3-digit and 6-digit hex strings', () => {
  assert.equal(normalizeHexColor('#8b5cf6'), '#8B5CF6');
  assert.equal(normalizeHexColor('22d3ee'), '#22D3EE');
  assert.equal(normalizeHexColor('#0af'), '#00AAFF');
  assert.equal(normalizeHexColor('fff'), '#FFFFFF');
  assert.equal(normalizeHexColor('  #a1b2c3  '), '#A1B2C3');
  assert.equal(normalizeHexColor('#12345'), null);
  assert.equal(normalizeHexColor('#ZZZZZZ'), null);
  assert.equal(normalizeHexColor(''), null);
});

test('hexToRgb converts normalized hex values accurately', () => {
  assert.deepEqual(hexToRgb('#8B5CF6'), { r: 139, g: 92, b: 246 });
  assert.deepEqual(hexToRgb('#22D3EE'), { r: 34, g: 211, b: 238 });
  assert.equal(hexToRgb('invalid'), null);
});

test('mixHex interpolates cleanly between colors', () => {
  assert.equal(mixHex('#000000', '#FFFFFF', 0), '#000000');
  assert.equal(mixHex('#000000', '#FFFFFF', 1), '#FFFFFF');
  assert.equal(mixHex('#000000', '#FFFFFF', 0.5), '#808080');
});

test('getContrastRatio computes expected WCAG contrast ratios', () => {
  assert.equal(getContrastRatio('#FFFFFF', '#000000'), 21);
  assert.equal(getContrastRatio('#8B5CF6', '#8B5CF6'), 1);
  const violetOnObsidian = getContrastRatio('#8B5CF6', '#090B12');
  assert.ok(violetOnObsidian > 4.5);
  const cyanOnObsidian = getContrastRatio('#22D3EE', '#090B12');
  assert.ok(cyanOnObsidian > 10);
});

test('deriveAccentTokens preserves Vesper defaults and derives custom tints', () => {
  const defaults = deriveAccentTokens(DEFAULT_VESPER_ACCENTS);
  assert.equal(defaults.primary, '#8B5CF6');
  assert.equal(defaults.secondary, '#22D3EE');
  assert.equal(defaults.highlight, '#B9A2FF');
  assert.equal(defaults.deep, '#6D28D9');
  assert.equal(defaults.primaryRgb, '139, 92, 246');
  assert.equal(defaults.secondaryRgb, '34, 211, 238');

  const custom = deriveAccentTokens({ primary: '#10b981', secondary: '#f472b6' });
  assert.equal(custom.primary, '#10B981');
  assert.equal(custom.secondary, '#F472B6');
  assert.notEqual(custom.highlight, '#B9A2FF');
  assert.notEqual(custom.deep, '#6D28D9');
});
