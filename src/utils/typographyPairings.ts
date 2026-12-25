export interface FontPairingPreset {
  id: string;
  label: string;
  category: 'Modern' | 'Editorial' | 'Technical' | 'Warm' | 'Bold';
  headingFont: string;
  bodyFont: string;
  googleFontsHref: string;
  headingFallback: string;
  bodyFallback: string;
}

export const GOOGLE_FONT_PAIRINGS: FontPairingPreset[] = [
  {
    id: 'default',
    label: 'Default (Theme Native)',
    category: 'Modern',
    headingFont: '',
    bodyFont: '',
    googleFontsHref: '',
    headingFallback: 'system-ui, -apple-system, sans-serif',
    bodyFallback: 'system-ui, -apple-system, sans-serif',
  },
  {
    id: 'jakarta-inter',
    label: 'Plus Jakarta Sans + Inter',
    category: 'Modern',
    headingFont: 'Plus Jakarta Sans',
    bodyFont: 'Inter',
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap',
    headingFallback: 'system-ui, sans-serif',
    bodyFallback: 'system-ui, sans-serif',
  },
  {
    id: 'space-dm',
    label: 'Space Grotesk + DM Sans',
    category: 'Modern',
    headingFont: 'Space Grotesk',
    bodyFont: 'DM Sans',
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap',
    headingFallback: 'system-ui, sans-serif',
    bodyFallback: 'system-ui, sans-serif',
  },
  {
    id: 'playfair-source',
    label: 'Playfair Display + Source Sans 3',
    category: 'Editorial',
    headingFont: 'Playfair Display',
    bodyFont: 'Source Sans 3',
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700;800&family=Source+Sans+3:wght@400;500;600;700&display=swap',
    headingFallback: 'Georgia, serif',
    bodyFallback: 'system-ui, sans-serif',
  },
  {
    id: 'fraunces-outfit',
    label: 'Fraunces + Outfit',
    category: 'Warm',
    headingFont: 'Fraunces',
    bodyFont: 'Outfit',
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Fraunces:wght@500;600;700&family=Outfit:wght@400;500;600&display=swap',
    headingFallback: 'Georgia, serif',
    bodyFallback: 'system-ui, sans-serif',
  },
  {
    id: 'merriweather-lato',
    label: 'Merriweather + Lato',
    category: 'Editorial',
    headingFont: 'Merriweather',
    bodyFont: 'Lato',
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Lato:wght@400;700&family=Merriweather:wght@700;900&display=swap',
    headingFallback: 'Georgia, serif',
    bodyFallback: 'system-ui, sans-serif',
  },
  {
    id: 'syne-inter',
    label: 'Syne + Inter',
    category: 'Bold',
    headingFont: 'Syne',
    bodyFont: 'Inter',
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Syne:wght@600;700;800&display=swap',
    headingFallback: 'system-ui, sans-serif',
    bodyFallback: 'system-ui, sans-serif',
  },
  {
    id: 'jetbrains-inter',
    label: 'JetBrains Mono + Inter',
    category: 'Technical',
    headingFont: 'JetBrains Mono',
    bodyFont: 'Inter',
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap',
    headingFallback: 'ui-monospace, monospace',
    bodyFallback: 'system-ui, sans-serif',
  },
];

export function getFontPairingById(id: string): FontPairingPreset {
  return GOOGLE_FONT_PAIRINGS.find((p) => p.id === id) ?? GOOGLE_FONT_PAIRINGS[0];
}

export function detectActiveFontPairingId(html: string): string {
  const markerMatch = html.match(/data-vesper-fonts-id=["']([a-z0-9-]+)["']/i);
  if (markerMatch?.[1]) {
    const matched = GOOGLE_FONT_PAIRINGS.find((p) => p.id === markerMatch[1]);
    if (matched) return matched.id;
  }
  return 'default';
}

function escapeCssFontName(name: string): string {
  return name.replace(/[^A-Za-z0-9 -]/g, '').trim();
}

/**
 * Safely injects or replaces a Google Fonts heading + body typography pairing
 * inside a generated website HTML document without stacking duplicate tags.
 */
export function applyGoogleFontPairing(html: string, pairingId: string): string {
  const pairing = getFontPairingById(pairingId);

  // Strip any previously injected Vesper font link / style tags
  let cleaned = html
    .replace(/\s*<link[^>]*data-vesper-fonts[^>]*>\s*/gi, '\n')
    .replace(/\s*<style[^>]*data-vesper-fonts[^>]*>[\s\S]*?<\/style>\s*/gi, '\n');

  if (pairing.id === 'default' || !pairing.googleFontsHref) {
    return cleaned;
  }

  const safeHeading = escapeCssFontName(pairing.headingFont);
  const safeBody = escapeCssFontName(pairing.bodyFont);

  const fontTags = [
    `  <link rel="preconnect" href="https://fonts.googleapis.com" data-vesper-fonts="preconnect" />`,
    `  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin data-vesper-fonts="gstatic" />`,
    `  <link href="${pairing.googleFontsHref}" rel="stylesheet" data-vesper-fonts="stylesheet" data-vesper-fonts-id="${pairing.id}" />`,
    `  <style data-vesper-fonts="override" data-vesper-fonts-id="${pairing.id}">`,
    `    body, p, li, a, input, textarea, select, button { font-family: '${safeBody}', ${pairing.bodyFallback}; }`,
    `    h1, h2, h3, h4, h5, h6, .brand, .display-font { font-family: '${safeHeading}', ${pairing.headingFallback}; }`,
    `  </style>`,
  ].join('\n');

  if (/<\/head>/i.test(cleaned)) {
    cleaned = cleaned.replace(/<\/head>/i, `${fontTags}\n</head>`);
  } else if (/<head>/i.test(cleaned)) {
    cleaned = cleaned.replace(/<head>/i, `<head>\n${fontTags}`);
  } else {
    cleaned = `${fontTags}\n${cleaned}`;
  }

  return cleaned;
}
