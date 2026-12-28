import type { ReactNode } from 'react';
import Prism from 'prismjs';
import 'prismjs/components/prism-markup';
import 'prismjs/components/prism-css';
import 'prismjs/components/prism-clike';
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-jsx';
import 'prismjs/components/prism-tsx';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-sql';
import 'prismjs/components/prism-bash';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-go';
import 'prismjs/components/prism-rust';
import 'prismjs/components/prism-yaml';
import 'prismjs/components/prism-markdown';

const LANG_ALIASES: Record<string, string> = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'typescript',
  mts: 'typescript',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  html: 'markup',
  xml: 'markup',
  svg: 'markup',
  md: 'markdown',
  'c++': 'cpp',
  cc: 'cpp',
  rs: 'rust',
  golang: 'go',
  postgres: 'sql',
  postgresql: 'sql',
  mysql: 'sql',
  sqlite: 'sql',
  plaintext: 'text',
  txt: 'text',
};

const TOKEN_CLASS_MAP: Record<string, string> = {
  comment: 'vtok-comment',
  prolog: 'vtok-prolog',
  doctype: 'vtok-doctype',
  cdata: 'vtok-cdata',
  punctuation: 'vtok-punctuation',
  keyword: 'vtok-keyword',
  operator: 'vtok-operator',
  tag: 'vtok-tag',
  string: 'vtok-string',
  'template-string': 'vtok-string',
  char: 'vtok-char',
  'attr-value': 'vtok-attr-value',
  function: 'vtok-function',
  'class-name': 'vtok-class-name',
  number: 'vtok-number',
  boolean: 'vtok-boolean',
  constant: 'vtok-constant',
  property: 'vtok-property',
  'attr-name': 'vtok-attr-name',
  variable: 'vtok-variable',
  builtin: 'vtok-builtin',
  regex: 'vtok-regex',
  selector: 'vtok-function',
  symbol: 'vtok-constant',
  entity: 'vtok-operator',
};

function resolveGrammar(rawLang?: string): { name: string; grammar: Prism.Grammar | null } {
  const normalized = (rawLang || '').trim().toLowerCase();
  const mapped = LANG_ALIASES[normalized] || normalized;
  if (!mapped || mapped === 'text') {
    return { name: mapped || 'text', grammar: null };
  }
  const grammar = Prism.languages[mapped];
  return { name: mapped, grammar: grammar || null };
}

function renderPrismToken(token: string | Prism.Token, key: string): ReactNode {
  if (typeof token === 'string') {
    return token;
  }
  const mappedClass = TOKEN_CLASS_MAP[token.type] || '';
  const content = Array.isArray(token.content)
    ? token.content.map((child, idx) => renderPrismToken(child, `${key}-${idx}`))
    : typeof token.content === 'string'
      ? token.content
      : renderPrismToken(token.content, `${key}-0`);

  if (!mappedClass) {
    return <span key={key}>{content}</span>;
  }
  return (
    <span key={key} className={mappedClass}>
      {content}
    </span>
  );
}

/**
 * XSS-safe React syntax highlighter using Prism.tokenize().
 * Never uses dangerouslySetInnerHTML.
 */
export function highlightCodeTokens(code: string, lang?: string): ReactNode {
  const { grammar } = resolveGrammar(lang);
  if (!grammar) {
    return code;
  }
  try {
    const tokens = Prism.tokenize(code, grammar);
    return tokens.map((token, idx) => renderPrismToken(token, `t-${idx}`));
  } catch {
    return code;
  }
}

export function normalizeCodeLanguageLabel(lang?: string): string {
  const raw = (lang || '').trim().toLowerCase();
  if (!raw) return 'code';
  return LANG_ALIASES[raw] || raw;
}
