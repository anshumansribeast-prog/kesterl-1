import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPromptWithTemplate,
  filterWebsiteTemplates,
  getTemplateCardBadgeSummary,
  getWebsiteTemplateById,
  TEMPLATE_CATEGORY_BADGE_CLASSES,
  WEBSITE_TEMPLATE_CATEGORIES,
  WEBSITE_TEMPLATES,
} from './websiteTemplates.ts';

const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

test('website templates catalog has unique ids, valid palettes, and rich metadata', () => {
  assert.ok(WEBSITE_TEMPLATES.length >= 12, 'expected at least 12 distinct templates');
  const seenIds = new Set<string>();
  const layoutStyles = new Set<string>();

  for (const tmpl of WEBSITE_TEMPLATES) {
    assert.ok(!seenIds.has(tmpl.id), `duplicate template id: ${tmpl.id}`);
    seenIds.add(tmpl.id);
    layoutStyles.add(tmpl.layoutStyle);

    assert.ok(tmpl.name.trim().length > 0);
    assert.ok(tmpl.description.trim().length > 10);
    assert.ok(tmpl.prompt.trim().length > 20);
    assert.ok(tmpl.fontPairing.includes('+'), `expected pairing for ${tmpl.id}`);
    assert.ok(tmpl.sections.length >= 4, `expected at least 4 sections for ${tmpl.id}`);
    assert.ok(tmpl.themeTone === 'light' || tmpl.themeTone === 'dark');

    for (const [key, value] of Object.entries(tmpl.palette)) {
      assert.match(value, HEX_PATTERN, `invalid hex for ${tmpl.id}.palette.${key}: ${value}`);
    }
  }

  assert.ok(layoutStyles.size >= 8, 'expected diverse layout styles across catalog');
  assert.ok(WEBSITE_TEMPLATES.some((t) => t.themeTone === 'light'));
  assert.ok(WEBSITE_TEMPLATES.some((t) => t.themeTone === 'dark'));
  assert.ok(WEBSITE_TEMPLATES.filter((t) => t.featured).length >= 4);
});

test('every declared template category contains at least one template', () => {
  for (const category of WEBSITE_TEMPLATE_CATEGORIES) {
    const matches = WEBSITE_TEMPLATES.filter((t) => t.categoryId === category.id);
    assert.ok(matches.length >= 1, `category ${category.id} should have templates`);
  }
});

test('filterWebsiteTemplates filters by category and search query across metadata', () => {
  assert.equal(
    filterWebsiteTemplates(WEBSITE_TEMPLATES, 'all', '').length,
    WEBSITE_TEMPLATES.length,
  );

  const cmmsOnly = filterWebsiteTemplates(WEBSITE_TEMPLATES, 'software', '');
  assert.ok(cmmsOnly.some((t) => t.id === 'cmms-ops'));
  assert.ok(cmmsOnly.every((t) => t.categoryId === 'software'));

  const fontMatch = filterWebsiteTemplates(WEBSITE_TEMPLATES, 'all', 'fraunces');
  assert.ok(fontMatch.some((t) => t.id === 'artisan-store'));

  const sectionMatch = filterWebsiteTemplates(WEBSITE_TEMPLATES, 'all', 'kanban columns');
  assert.equal(sectionMatch.length, 1);
  assert.equal(sectionMatch[0].id, 'project-kanban');

  const noMatch = filterWebsiteTemplates(WEBSITE_TEMPLATES, 'wellness', 'cryptocurrency');
  assert.equal(noMatch.length, 0);
});

test('getWebsiteTemplateById returns matching template or null', () => {
  assert.equal(getWebsiteTemplateById('cmms-ops')?.name, 'CMMS Maintenance Hub');
  assert.equal(getWebsiteTemplateById('does-not-exist'), null);
  assert.equal(getWebsiteTemplateById(null), null);
  assert.equal(getWebsiteTemplateById(undefined), null);
});

test('buildPromptWithTemplate preserves custom user topic and appends design blueprint', () => {
  const tmpl = getWebsiteTemplateById('artisan-store');
  assert.ok(tmpl);

  const custom = buildPromptWithTemplate(tmpl, 'Build a storefront for Kyoto Matcha Co.');
  assert.ok(custom.startsWith('Build a storefront for Kyoto Matcha Co.'));
  assert.ok(custom.includes(`[Selected template: ${tmpl.name}`));
  assert.ok(custom.includes(tmpl.palette.accent));
  assert.ok(custom.includes(tmpl.fontPairing));
  assert.ok(custom.includes('Slide-Over Cart'));

  const starter = buildPromptWithTemplate(tmpl, '   ');
  assert.ok(starter.startsWith(tmpl.prompt));
  assert.ok(starter.includes(tmpl.styleDirective));
});

test('getTemplateCardBadgeSummary returns category tag styles and responsive preview badge metadata', () => {
  for (const cat of WEBSITE_TEMPLATE_CATEGORIES) {
    assert.ok(TEMPLATE_CATEGORY_BADGE_CLASSES[cat.id], `missing badge class for ${cat.id}`);
  }
  for (const tmpl of WEBSITE_TEMPLATES) {
    const summary = getTemplateCardBadgeSummary(tmpl);
    assert.equal(summary.categoryLabel, tmpl.category);
    assert.ok(summary.categoryBadgeClass.includes('dark:'));
    assert.deepEqual(summary.breakpoints, ['desktop', 'tablet', 'mobile']);
    assert.equal(summary.hasInstantPreview, Boolean(tmpl.hasInstantPreview));
    if (tmpl.id === 'cmms-ops') {
      assert.equal(summary.responsiveLabel, 'Responsive · Live Preview');
    } else {
      assert.equal(summary.responsiveLabel, 'Responsive Preview');
    }
  }
});
