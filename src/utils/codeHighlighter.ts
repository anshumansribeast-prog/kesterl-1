import Prism from 'prismjs';
import 'prismjs/components/prism-markup.js';
import 'prismjs/components/prism-css.js';
import 'prismjs/components/prism-clike.js';
import 'prismjs/components/prism-javascript.js';
import 'prismjs/themes/prism-okaidia.css';

export interface SplitCodeFiles {
  html: string;
  css: string;
  js: string;
}

/**
  * Parses a single HTML string and extracts CSS and JS blocks into dedicated source files
  * with Prism.js syntax highlighting support.
  */
export function splitArtifactCodeFiles(rawHtml: string): SplitCodeFiles {
  let cssText = '/* No inline CSS styles found */';
  let jsText = '// No inline JavaScript scripts found';
  let cleanHtml = rawHtml;

  const cssMatches: string[] = [];
  cleanHtml = cleanHtml.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_match, body) => {
    const trimmed = body.replace(/^\s*\n|\n\s*$/g, '');
    if (trimmed) cssMatches.push(trimmed);
    return '';
  });
  if (cssMatches.length > 0) {
    cssText = cssMatches.join('\n\n');
  }

  const jsMatches: string[] = [];
  cleanHtml = cleanHtml.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (match, attrs, body) => {
    if (/\bsrc\s*=/i.test(attrs)) {
      return match; // Keep external script references in HTML
    }
    const trimmed = body.replace(/^\s*\n|\n\s*$/g, '');
    if (trimmed) jsMatches.push(trimmed);
    return '';
  });
  if (jsMatches.length > 0) {
    jsText = jsMatches.join('\n\n');
  }

  cleanHtml = cleanHtml.replace(/\n{3,}/g, '\n\n').trim();

  return {
    html: cleanHtml,
    css: cssText,
    js: jsText,
  };
}

export function highlightCode(code: string, language: 'html' | 'css' | 'javascript'): string {
  try {
    const grammar =
      language === 'html'
        ? Prism.languages.html || Prism.languages.markup
        : language === 'css'
          ? Prism.languages.css
          : Prism.languages.javascript;
    if (grammar) {
      return Prism.highlight(code, grammar, language);
    }
  } catch {
    // Fall back to escaped plain text
  }
  return code
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
