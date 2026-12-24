import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASPECT_RATIO_DIMENSIONS,
  buildDeterministicSvgArtwork,
  normalizeAspectRatio,
  sanitizeSvgArtwork,
} from './imageGenerator';

test('normalizeAspectRatio preserves valid ratios and falls back to 1:1', () => {
  assert.equal(normalizeAspectRatio('16:9'), '16:9');
  assert.equal(normalizeAspectRatio('9:16'), '9:16');
  assert.equal(normalizeAspectRatio('4:3'), '4:3');
  assert.equal(normalizeAspectRatio('3:4'), '3:4');
  assert.equal(normalizeAspectRatio('99:1'), '1:1');
  assert.equal(normalizeAspectRatio(undefined), '1:1');
});

test('sanitizeSvgArtwork strips scripts, event handlers, foreignObject, and external javascript URIs', () => {
  const dirty = `
    <?xml version="1.0"?>
    <svg viewBox="0 0 100 100">
      <script>alert(1)</script>
      <foreignObject><div>xss</div></foreignObject>
      <rect width="100" height="100" onclick="fetch('https://evil.test')" fill="#D97757" />
      <a href="javascript:alert(2)"><circle cx="50" cy="50" r="20" onload="evil()" /></a>
    </svg>
  `;
  const clean = sanitizeSvgArtwork(dirty, 1024, 1024);

  assert.equal(/<script/i.test(clean), false);
  assert.equal(/<foreignObject/i.test(clean), false);
  assert.equal(/onclick=/i.test(clean), false);
  assert.equal(/onload=/i.test(clean), false);
  assert.equal(/javascript:/i.test(clean), false);
  assert.equal(clean.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"'), true);
});

test('buildDeterministicSvgArtwork renders valid aspect-matched editorial SVG compositions', () => {
  const ratios = ['1:1', '16:9', '9:16', '4:3', '3:4'] as const;
  for (const ratio of ratios) {
    const dims = ASPECT_RATIO_DIMENSIONS[ratio];
    const art = buildDeterministicSvgArtwork('/imagine terracotta mountain dusk', ratio);
    assert.equal(art.title.toLowerCase().includes('terracotta mountain dusk'), true);
    assert.equal(art.svgMarkup.includes(`viewBox="0 0 ${dims.width} ${dims.height}"`), true);
    assert.equal(art.svgMarkup.includes(`width="${dims.width}" height="${dims.height}"`), true);
    assert.equal(art.svgMarkup.includes('fill="#1E181A"'), true);
    assert.equal(/<text\b/i.test(art.svgMarkup), false);
    assert.equal(art.palette.length >= 4, true);
  }
});
