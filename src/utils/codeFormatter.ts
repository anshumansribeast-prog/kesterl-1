const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
  '!doctype',
]);

const INLINE_TEXT_TAGS = new Set([
  'a',
  'abbr',
  'b',
  'bdi',
  'bdo',
  'button',
  'cite',
  'code',
  'em',
  'figcaption',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'i',
  'kbd',
  'label',
  'li',
  'mark',
  'option',
  'p',
  'q',
  's',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'td',
  'th',
  'time',
  'title',
  'u',
]);

function normalizeLineEndingsAndEscapes(raw: string): string {
  let out = raw.replace(/\r\n?/g, '\n');
  // Unescape double-escaped JSON newlines when model outputs literal "\n" on a single line
  if (!out.includes('\n') && /\\n/.test(out) && /<(?:!doctype|html|head|body|div|style|script)\b/i.test(out)) {
    out = out.replace(/\\n/g, '\n').replace(/\\t/g, '  ');
  }
  return out;
}

export function needsCodeFormatting(code: string, thresholdChars = 110): boolean {
  const trimmed = code.trim();
  if (!trimmed) return false;
  const lines = trimmed.split('\n');
  if (lines.length <= 3 && trimmed.length > thresholdChars) {
    return true;
  }
  if (lines.length === 1 && (trimmed.match(/<\/?[a-zA-Z!]/g)?.length ?? 0) >= 4) {
    return true;
  }
  if (lines.length === 1 && trimmed.includes('{') && trimmed.includes('}') && trimmed.includes(';')) {
    return true;
  }
  return lines.some((line) => line.length > 220 && /[{};><]/.test(line));
}

export function formatCssBlock(rawCss: string, baseIndent = ''): string {
  const css = normalizeLineEndingsAndEscapes(rawCss).trim();
  if (!css) return '';

  const lines: string[] = [];
  let depth = 0;
  let current = '';
  let quote: '"' | "'" | null = null;
  let inComment = false;

  const pushLine = (text: string, indentLevel: number) => {
    const clean = text.trim().replace(/\s+/g, ' ');
    if (!clean) return;
    lines.push(`${baseIndent}${'  '.repeat(Math.max(0, indentLevel))}${clean}`);
  };

  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    const next = css[i + 1];

    if (inComment) {
      current += ch;
      if (ch === '*' && next === '/') {
        current += '/';
        i++;
        inComment = false;
        pushLine(current, depth);
        current = '';
      }
      continue;
    }

    if (quote) {
      current += ch;
      if (ch === '\\' && next) {
        current += next;
        i++;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      pushLine(current, depth);
      current = '/*';
      i++;
      inComment = true;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }

    if (ch === '{') {
      const selector = current.trim().replace(/\s+/g, ' ');
      if (selector) {
        pushLine(`${selector} {`, depth);
      } else {
        pushLine('{', depth);
      }
      depth += 1;
      current = '';
      continue;
    }

    if (ch === '}') {
      if (current.trim()) {
        pushLine(current, depth);
        current = '';
      }
      depth = Math.max(0, depth - 1);
      pushLine('}', depth);
      continue;
    }

    if (ch === ';') {
      const decl = current.trim().replace(/\s+/g, ' ');
      if (decl) {
        // Normalize "color:red" -> "color: red" without breaking data URLs or pseudo-classes
        const colonIdx = decl.indexOf(':');
        const normalizedDecl =
          colonIdx > 0 && !decl.startsWith('http') && !decl.startsWith('@')
            ? `${decl.slice(0, colonIdx).trim()}: ${decl.slice(colonIdx + 1).trim()}`
            : decl;
        pushLine(`${normalizedDecl};`, depth);
      }
      current = '';
      continue;
    }

    current += ch;
  }

  if (current.trim()) {
    pushLine(current, depth);
  }

  return lines.join('\n');
}

export function formatJsBlock(rawJs: string, baseIndent = ''): string {
  const js = normalizeLineEndingsAndEscapes(rawJs).trim();
  if (!js) return '';

  const lines: string[] = [];
  let depth = 0;
  let parenDepth = 0;
  let current = '';
  let quote: '"' | "'" | '`' | null = null;
  let inLineComment = false;
  let inBlockComment = false;
  let inRegex = false;
  let prevNonSpace = '';

  const pushLine = (text: string, indentLevel: number) => {
    const clean = text.trim();
    if (!clean) return;
    lines.push(`${baseIndent}${'  '.repeat(Math.max(0, indentLevel))}${clean}`);
  };

  for (let i = 0; i < js.length; i++) {
    const ch = js[i];
    const next = js[i + 1];

    if (inLineComment) {
      current += ch;
      if (ch === '\n') {
        inLineComment = false;
        pushLine(current, depth);
        current = '';
      }
      continue;
    }

    if (inBlockComment) {
      current += ch;
      if (ch === '*' && next === '/') {
        current += '/';
        i++;
        inBlockComment = false;
        pushLine(current, depth);
        current = '';
      }
      continue;
    }

    if (inRegex) {
      current += ch;
      if (ch === '\\' && next) {
        current += next;
        i++;
      } else if (ch === '/') {
        inRegex = false;
      }
      continue;
    }

    if (quote) {
      current += ch;
      if (ch === '\\' && next) {
        current += next;
        i++;
      } else if (ch === quote) {
        quote = null;
        prevNonSpace = ch;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      if (current.trim()) {
        pushLine(current, depth);
        current = '';
      }
      current = '//';
      i++;
      inLineComment = true;
      continue;
    }

    if (ch === '/' && next === '*') {
      if (current.trim()) {
        pushLine(current, depth);
        current = '';
      }
      current = '/*';
      i++;
      inBlockComment = true;
      continue;
    }

    if (ch === '/' && (!prevNonSpace || '=([,:;!&|?{}\n'.includes(prevNonSpace))) {
      inRegex = true;
      current += ch;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      current += ch;
      continue;
    }

    if (ch === '(') {
      parenDepth += 1;
      current += ch;
      prevNonSpace = ch;
      continue;
    }

    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      current += ch;
      prevNonSpace = ch;
      continue;
    }

    if (ch === '{') {
      // Keep simple single-line object destructuring or empty {} compact when already tiny
      if (next === '}') {
        current += '{}';
        i++;
        prevNonSpace = '}';
        continue;
      }
      const header = current.trim();
      pushLine(header ? `${header} {` : '{', depth);
      depth += 1;
      current = '';
      prevNonSpace = '{';
      continue;
    }

    if (ch === '}') {
      if (current.trim()) {
        pushLine(current, depth);
        current = '';
      }
      depth = Math.max(0, depth - 1);
      // Keep "} else {" / "} catch (...) {" / "} finally {" clean
      const rest = js.slice(i + 1).trimStart();
      if (/^(else\b|catch\b|finally\b|while\b|[,);])/.test(rest)) {
        current = '}';
      } else {
        pushLine('}', depth);
      }
      prevNonSpace = '}';
      continue;
    }

    if (ch === ';' && parenDepth === 0) {
      current += ';';
      pushLine(current, depth);
      current = '';
      prevNonSpace = ';';
      continue;
    }

    if (ch === '\n') {
      if (current.trim()) {
        pushLine(current, depth);
        current = '';
      }
      continue;
    }

    if (/\s/.test(ch)) {
      if (current.length > 0 && !current.endsWith(' ')) {
        current += ' ';
      }
      continue;
    }

    current += ch;
    prevNonSpace = ch;
  }

  if (current.trim()) {
    pushLine(current, depth);
  }

  return lines.join('\n');
}

interface HtmlToken {
  type: 'tag' | 'comment' | 'text' | 'raw_block';
  raw: string;
  tagName?: string;
  isClosing?: boolean;
  isSelfClosing?: boolean;
  rawTagType?: 'style' | 'script' | 'pre' | 'textarea';
  openTag?: string;
  body?: string;
  closeTag?: string;
}

function tokenizeHtml(html: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  let i = 0;

  while (i < html.length) {
    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4);
      const endIdx = end === -1 ? html.length : end + 3;
      tokens.push({ type: 'comment', raw: html.slice(i, endIdx) });
      i = endIdx;
      continue;
    }

    if (html[i] === '<') {
      // Find closing '>' outside quoted attribute strings
      let j = i + 1;
      let attrQuote: '"' | "'" | null = null;
      while (j < html.length) {
        const c = html[j];
        if (attrQuote) {
          if (c === attrQuote) attrQuote = null;
        } else {
          if (c === '"' || c === "'") attrQuote = c;
          else if (c === '>') break;
        }
        j++;
      }

      const tagEnd = j < html.length ? j + 1 : html.length;
      const rawTag = html.slice(i, tagEnd);
      const nameMatch = rawTag.match(/^<\s*(\/?)\s*([!a-zA-Z0-9:-]+)/);

      if (!nameMatch) {
        tokens.push({ type: 'text', raw: rawTag });
        i = tagEnd;
        continue;
      }

      const isClosing = nameMatch[1] === '/';
      const tagName = nameMatch[2].toLowerCase();
      const isSelfClosing =
        !isClosing && (rawTag.endsWith('/>') || VOID_HTML_TAGS.has(tagName));

      if (
        !isClosing &&
        !isSelfClosing &&
        (tagName === 'style' ||
          tagName === 'script' ||
          tagName === 'pre' ||
          tagName === 'textarea')
      ) {
        const closeRe = new RegExp(`</\\s*${tagName}\\s*>`, 'i');
        const rest = html.slice(tagEnd);
        const closeMatch = closeRe.exec(rest);
        if (closeMatch) {
          const body = rest.slice(0, closeMatch.index);
          const closeTag = closeMatch[0];
          tokens.push({
            type: 'raw_block',
            raw: rawTag + body + closeTag,
            tagName,
            rawTagType: tagName,
            openTag: rawTag,
            body,
            closeTag,
          });
          i = tagEnd + closeMatch.index + closeTag.length;
          continue;
        }
      }

      tokens.push({
        type: 'tag',
        raw: rawTag,
        tagName,
        isClosing,
        isSelfClosing,
      });
      i = tagEnd;
      continue;
    }

    const nextLt = html.indexOf('<', i);
    const endIdx = nextLt === -1 ? html.length : nextLt;
    tokens.push({ type: 'text', raw: html.slice(i, endIdx) });
    i = endIdx;
  }

  return tokens;
}

export function formatHtmlDocument(rawHtml: string): string {
  const normalized = normalizeLineEndingsAndEscapes(rawHtml).trim();
  if (!normalized) return '';

  const tokens = tokenizeHtml(normalized);
  const out: string[] = [];
  let depth = 0;

  const indentStr = (lvl: number) => '  '.repeat(Math.max(0, lvl));

  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];

    if (tok.type === 'comment') {
      out.push(`${indentStr(depth)}${tok.raw.trim()}`);
      continue;
    }

    if (tok.type === 'text') {
      const clean = tok.raw.replace(/\s+/g, ' ').trim();
      if (clean) {
        out.push(`${indentStr(depth)}${clean}`);
      }
      continue;
    }

    if (tok.type === 'raw_block') {
      const pad = indentStr(depth);
      const innerPad = indentStr(depth + 1);
      const openClean = (tok.openTag || `<${tok.tagName}>`).trim();
      const closeClean = (tok.closeTag || `</${tok.tagName}>`).trim();
      const bodyRaw = tok.body || '';

      if (tok.rawTagType === 'pre' || tok.rawTagType === 'textarea') {
        out.push(`${pad}${openClean}${bodyRaw}${closeClean}`);
        continue;
      }

      if (!bodyRaw.trim()) {
        out.push(`${pad}${openClean}${closeClean}`);
        continue;
      }

      if (tok.rawTagType === 'style') {
        const formattedCss = formatCssBlock(bodyRaw, innerPad);
        out.push(`${pad}${openClean}`);
        if (formattedCss) out.push(formattedCss);
        out.push(`${pad}${closeClean}`);
        continue;
      }

      if (tok.rawTagType === 'script') {
        const isJsonScript = /type=["']application\/(?:ld\+)?json["']/i.test(openClean);
        const reindentOriginal = (src: string): string => {
          const rawLines = src.replace(/\r\n?/g, '\n').split('\n');
          while (rawLines.length > 0 && !rawLines[0].trim()) rawLines.shift();
          while (rawLines.length > 0 && !rawLines[rawLines.length - 1].trim()) rawLines.pop();
          const minIndent = rawLines.reduce((min, l) => {
            if (!l.trim()) return min;
            const m = l.match(/^(\s*)/);
            return Math.min(min, m ? m[1].length : 0);
          }, Infinity);
          return rawLines
            .map((l) =>
              l.trim()
                ? `${innerPad}${l.slice(Number.isFinite(minIndent) ? minIndent : 0)}`
                : '',
            )
            .join('\n');
        };
        let formattedScript = '';
        if (isJsonScript) {
          try {
            formattedScript = JSON.stringify(JSON.parse(bodyRaw.trim()), null, 2)
              .split('\n')
              .map((l) => `${innerPad}${l}`)
              .join('\n');
          } catch {
            formattedScript = formatJsBlock(bodyRaw, innerPad);
          }
        } else if (needsCodeFormatting(bodyRaw, 60)) {
          const candidateJs = formatJsBlock(bodyRaw, innerPad);
          const isModule = /\b(import|export)\s+/m.test(bodyRaw);
          const hasBalancedJsSyntax = (source: string): boolean => {
            const stack: string[] = [];
            let quote: '"' | "'" | '`' | null = null;
            let inLineComment = false;
            let inBlockComment = false;
            for (let i = 0; i < source.length; i++) {
              const ch = source[i];
              const next = source[i + 1];
              if (inLineComment) {
                if (ch === '\n') inLineComment = false;
                continue;
              }
              if (inBlockComment) {
                if (ch === '*' && next === '/') {
                  inBlockComment = false;
                  i++;
                }
                continue;
              }
              if (quote) {
                if (ch === '\\') {
                  i++;
                  continue;
                }
                if (quote === '`' && ch === '$' && next === '{') {
                  stack.push('}');
                  quote = null;
                  i++;
                  continue;
                }
                if (ch === quote) {
                  quote = null;
                }
                continue;
              }
              if (ch === '/' && next === '/') {
                inLineComment = true;
                i++;
                continue;
              }
              if (ch === '/' && next === '*') {
                inBlockComment = true;
                i++;
                continue;
              }
              if (ch === '"' || ch === "'" || ch === '`') {
                quote = ch;
                continue;
              }
              if (ch === '(') stack.push(')');
              else if (ch === '[') stack.push(']');
              else if (ch === '{') stack.push('}');
              else if (ch === ')' || ch === ']' || ch === '}') {
                if (stack.length === 0 || stack.pop() !== ch) return false;
              }
            }
            return !quote && !inBlockComment && stack.length === 0;
          };
          const rawOk = isModule || hasBalancedJsSyntax(bodyRaw);
          const candidateOk = isModule || hasBalancedJsSyntax(candidateJs);
          formattedScript = !candidateOk && rawOk ? reindentOriginal(bodyRaw) : candidateJs;
        } else {
          formattedScript = reindentOriginal(bodyRaw);
        }
        out.push(`${pad}${openClean}`);
        if (formattedScript) out.push(formattedScript);
        out.push(`${pad}${closeClean}`);
        continue;
      }
    }

    if (tok.type === 'tag') {
      const tagName = tok.tagName || '';
      if (tok.isClosing) {
        depth = Math.max(0, depth - 1);
        out.push(`${indentStr(depth)}${tok.raw.trim()}`);
        continue;
      }

      if (tok.isSelfClosing) {
        out.push(`${indentStr(depth)}${tok.raw.trim()}`);
        continue;
      }

      // Collapse tiny inline text tags like <h1>Title</h1> or <a href="#">About</a> onto one clean indented line
      const next1 = tokens[idx + 1];
      const next2 = tokens[idx + 2];
      if (
        INLINE_TEXT_TAGS.has(tagName) &&
        next1?.type === 'text' &&
        next2?.type === 'tag' &&
        next2.isClosing &&
        next2.tagName === tagName
      ) {
        const inlineText = next1.raw.replace(/\s+/g, ' ').trim();
        if (inlineText.length <= 120) {
          out.push(
            `${indentStr(depth)}${tok.raw.trim()}${inlineText}${next2.raw.trim()}`,
          );
          idx += 2;
          continue;
        }
      }

      // Also collapse empty paired tags like <div class="icon"></div> onto one line
      if (
        next1?.type === 'tag' &&
        next1.isClosing &&
        next1.tagName === tagName
      ) {
        out.push(`${indentStr(depth)}${tok.raw.trim()}${next1.raw.trim()}`);
        idx += 1;
        continue;
      }

      out.push(`${indentStr(depth)}${tok.raw.trim()}`);
      depth += 1;
    }
  }

  return out.join('\n').trim();
}

export function formatMarkdownCodeBlocks(markdown: string): string {
  if (!markdown || !markdown.includes('```')) {
    return markdown;
  }

  return markdown.replace(
    /```([a-zA-Z0-9_-]*)[ \t]*(?:\n([\s\S]*?)|([^\n]+))```/g,
    (fullMatch, langRaw: string, multilineBody?: string, singlelineBody?: string) => {
      const lang = (langRaw || '').trim().toLowerCase();
      const body = multilineBody ?? singlelineBody ?? '';
      const trimmedBody = body.trim();
      if (!trimmedBody) return fullMatch;

      let formattedBody = trimmedBody;

      if (
        lang === 'html' ||
        lang === 'htm' ||
        lang === 'xml' ||
        lang === 'svg' ||
        (!lang && /<(?:!doctype|html|head|body|section|main|div|style)\b/i.test(trimmedBody))
      ) {
        if (needsCodeFormatting(trimmedBody, 80)) {
          formattedBody = formatHtmlDocument(trimmedBody);
        }
      } else if (lang === 'css' || lang === 'scss') {
        if (needsCodeFormatting(trimmedBody, 70) && trimmedBody.includes('{')) {
          formattedBody = formatCssBlock(trimmedBody, '');
        }
      } else if (lang === 'json') {
        if (needsCodeFormatting(trimmedBody, 60)) {
          try {
            formattedBody = JSON.stringify(JSON.parse(trimmedBody), null, 2);
          } catch {
            // Keep original invalid JSON unchanged
          }
        }
      } else if (
        lang === 'js' ||
        lang === 'javascript' ||
        lang === 'ts' ||
        lang === 'typescript' ||
        lang === 'jsx' ||
        lang === 'tsx' ||
        lang === 'c' ||
        lang === 'cpp' ||
        lang === 'java' ||
        lang === 'csharp' ||
        lang === 'cs' ||
        lang === 'go' ||
        lang === 'rust' ||
        lang === 'php'
      ) {
        if (needsCodeFormatting(trimmedBody, 90) && (trimmedBody.includes(';') || trimmedBody.includes('{'))) {
          formattedBody = formatJsBlock(trimmedBody, '');
        }
      }

      const fenceLang = lang || '';
      return `\`\`\`${fenceLang}\n${formattedBody}\n\`\`\``;
    },
  );
}
