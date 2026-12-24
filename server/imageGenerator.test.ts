import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASPECT_RATIO_DIMENSIONS,
  buildDeterministicSvgArtwork,
  normalizeAspectRatio,
  sanitizeSvgArtwork,
} from './imageGenerator';
import { analyzePromptForArt } from '../src/utils/vectorArtComposer';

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
  assert.equal(
    clean.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"'),
    true,
  );
});

test('buildDeterministicSvgArtwork renders valid aspect-matched editorial SVG compositions', () => {
  const ratios = ['1:1', '16:9', '9:16', '4:3', '3:4'] as const;
  for (const ratio of ratios) {
    const dims = ASPECT_RATIO_DIMENSIONS[ratio];
    const art = buildDeterministicSvgArtwork('/imagine terracotta mountain dusk', ratio);
    assert.equal(art.title.toLowerCase().includes('terracotta mountain dusk'), true);
    assert.equal(art.svgMarkup.includes(`viewBox="0 0 ${dims.width} ${dims.height}"`), true);
    assert.equal(art.svgMarkup.includes(`width="${dims.width}" height="${dims.height}"`), true);
    assert.equal(/<text\b/i.test(art.svgMarkup), false);
    assert.equal(art.palette.length >= 4, true);
  }
});

test('analyzePromptForArt detects distinct scenes, colors, weather, and time of day', () => {
  const carSpec = analyzePromptForArt('/imagine a red sports car driving through rainy Tokyo at night');
  assert.equal(carSpec.scene, 'vehicle');
  assert.equal(carSpec.primaryColor, '#C83E37');
  assert.equal(carSpec.weather, 'rain');
  assert.equal(carSpec.timeOfDay, 'night');

  const obsSpec = analyzePromptForArt('/imagine minimalist desert observatory under crescent moon');
  assert.equal(obsSpec.scene, 'observatory');
  assert.equal(obsSpec.timeOfDay, 'night');

  const flowerSpec = analyzePromptForArt('/imagine pink lotus flower');
  assert.equal(flowerSpec.scene, 'flower');
  assert.equal(flowerSpec.primaryColor, '#DB6A8C');

  const catSpec = analyzePromptForArt('/imagine black cat sitting under moonlight');
  assert.equal(catSpec.scene, 'cat');
  assert.equal(catSpec.timeOfDay, 'night');

  const coffeeSpec = analyzePromptForArt('/imagine steaming coffee mug');
  assert.equal(coffeeSpec.scene, 'coffee');

  const absSpec = analyzePromptForArt('/imagine colorful geometric abstract poster');
  assert.equal(absSpec.scene, 'abstract');
});

test('buildDeterministicSvgArtwork generates genuinely distinct, safe artwork for different prompts', () => {
  const prompts = [
    '/imagine a red sports car driving through rainy Tokyo at night',
    '/imagine minimalist desert observatory under crescent moon',
    '/imagine pink lotus flower',
    '/imagine black cat sitting under moonlight',
    '/imagine steaming coffee mug',
    '/imagine colorful geometric abstract poster',
    '/imagine calm sapphire geometric abstract wave',
  ];

  const outputs = prompts.map((p) => buildDeterministicSvgArtwork(p, '16:9'));
  const uniqueSvgs = new Set(outputs.map((o) => o.svgMarkup));
  const uniqueDescs = new Set(outputs.map((o) => o.description));

  assert.equal(uniqueSvgs.size, prompts.length);
  assert.equal(uniqueDescs.size >= 6, true);

  for (const art of outputs) {
    assert.equal(/<text\b/i.test(art.svgMarkup), false);
    assert.equal(/<script\b/i.test(art.svgMarkup), false);
    assert.equal(/\son[a-z]+\s*=/i.test(art.svgMarkup), false);
    assert.equal(art.palette.length >= 4, true);
  }

  // Red sports car includes crimson accent and rain streaks
  assert.equal(outputs[0].svgMarkup.includes('#C83E37'), true);
  assert.equal(/<line\b/i.test(outputs[0].svgMarkup), true);

  // Pink lotus flower includes rose/pink tone and layered ellipse petals
  assert.equal(outputs[2].svgMarkup.includes('#DB6A8C'), true);
  assert.equal(/<ellipse\b/i.test(outputs[2].svgMarkup), true);

  // Black cat includes dark obsidian tone
  assert.equal(outputs[3].svgMarkup.toLowerCase().includes('#1b1a1f'), true);
});

