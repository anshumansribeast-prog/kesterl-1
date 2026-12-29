import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildZipArchive,
  computeCrc32,
  createWebsiteProjectZipBytes,
  parseZipArchiveEntries,
  slugifyWebsiteTitle,
  splitHtmlProjectFiles,
} from './websiteZipExporter.ts';

test('slugifyWebsiteTitle creates safe archive filenames', () => {
  assert.equal(slugifyWebsiteTitle('Ember Roast Café!'), 'ember-roast-caf');
  assert.equal(slugifyWebsiteTitle('   '), 'vesper-website');
  assert.equal(slugifyWebsiteTitle('My Healthcare Clinic Portal 2026'), 'my-healthcare-clinic-portal-2026');
});

test('splitHtmlProjectFiles extracts inline style and script blocks into separate files while preserving external/JSON-LD tags', () => {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Pulse Clinic</title>
  <link rel="stylesheet" href="https://example.com/font.css">
  <style>
    body { margin: 0; background: #fff; }
  </style>
  <style>
    .hero { padding: 48px; }
  </style>
  <script type="application/ld+json">{"@type":"MedicalClinic"}</script>
</head>
<body>
  <main class="hero"><h1>Pulse Clinic</h1></main>
  <script src="https://example.com/analytics.js"></script>
  <script>
    const btn = document.querySelector('h1');
    console.log(btn?.textContent);
  </script>
</body>
</html>`;

  const result = splitHtmlProjectFiles(html, 'Pulse Clinic');
  assert.equal(result.slug, 'pulse-clinic');
  assert.equal(result.hasModuleScript, false);

  assert.match(result.stylesCss, /body \{ margin: 0; background: #fff; \}/);
  assert.match(result.stylesCss, /\.hero \{ padding: 48px; \}/);

  assert.match(result.scriptJs, /const btn = document\.querySelector\('h1'\);/);
  assert.doesNotMatch(result.scriptJs, /MedicalClinic/);

  assert.match(result.indexHtml, /<link rel="stylesheet" href="\.\/styles\.css">/);
  assert.match(result.indexHtml, /<script src="\.\/script\.js" defer><\/script>/);
  assert.match(result.indexHtml, /application\/ld\+json/);
  assert.match(result.indexHtml, /analytics\.js/);
  assert.doesNotMatch(result.indexHtml, /<style\b/i);
});

test('splitHtmlProjectFiles wraps bare HTML fragments and handles module scripts', () => {
  const fragment = `<section><h1>Hello</h1></section><script type="module">export const ready = true;</script>`;
  const result = splitHtmlProjectFiles(fragment, 'Fragment Demo');
  assert.match(result.indexHtml, /^<!DOCTYPE html>/);
  assert.match(result.indexHtml, /<script type="module" src="\.\/script\.js"><\/script>/);
  assert.match(result.stylesCss, /Add custom styles/);
  assert.match(result.scriptJs, /export const ready = true;/);
  assert.equal(result.hasModuleScript, true);
});

test('buildZipArchive produces valid PKZIP bytes that roundtrip with verified CRC-32 checksums', () => {
  const known = new TextEncoder().encode('123456789');
  assert.equal(computeCrc32(known), 0xcbf43926);

  const zip = buildZipArchive([
    { name: '../unsafe/index.html', content: '<!DOCTYPE html><h1>Hi — नमस्ते</h1>' },
    { name: 'styles.css', content: 'body { color: #D97757; }' },
    { name: 'script.js', content: 'console.log("ready");' },
  ]);

  const entries = parseZipArchiveEntries(zip);
  assert.equal(entries.length, 3);
  assert.equal(entries[0].name, 'unsafe/index.html');
  assert.match(entries[0].content, /नमस्ते/);
  assert.equal(entries[1].name, 'styles.css');
  assert.equal(entries[2].name, 'script.js');

  // Verify End-of-Central-Directory signature at the tail
  const sig =
    (zip[zip.length - 22] |
      (zip[zip.length - 21] << 8) |
      (zip[zip.length - 20] << 16) |
      (zip[zip.length - 19] << 24)) >>>
    0;
  assert.equal(sig, 0x06054b50);
});

test('createWebsiteProjectZipBytes packages index.html, styles.css, and script.js', () => {
  const { filename, zipBytes } = createWebsiteProjectZipBytes(
    '<!DOCTYPE html><html><head><style>.a{color:red;}</style></head><body><p>Test</p><script>window.ok=1;</script></body></html>',
    'Starter App',
  );
  assert.equal(filename, 'starter-app.zip');
  const entries = parseZipArchiveEntries(zipBytes);
  assert.deepEqual(
    entries.map((e) => e.name),
    ['index.html', 'styles.css', 'script.js', 'sitemap.xml', 'sitemap.json'],
  );
  assert.match(entries[0].content, /styles\.css/);
  assert.match(entries[0].content, /script\.js/);
  assert.match(entries[1].content, /\.a\{color:red;\}/);
  assert.match(entries[2].content, /window\.ok=1;/);
});
