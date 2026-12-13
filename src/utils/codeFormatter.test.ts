import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatCssBlock,
  formatHtmlDocument,
  formatJsBlock,
  formatMarkdownCodeBlocks,
} from './codeFormatter.ts';

test('formatHtmlDocument expands single-line minified HTML, CSS, and script into clean indented lines', () => {
  const minified =
    '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Demo Site</title><style>body{margin:0;color:#fff;} .card{padding:16px;border:1px solid #333;}</style></head><body><header><h1>Hello</h1></header><main><section class="card"><p>Welcome</p></section></main><script>const btn=document.querySelector("button");if(btn){btn.addEventListener("click",()=>{console.log("hi");});}</script></body></html>';

  const formatted = formatHtmlDocument(minified);
  const lines = formatted.split('\n');

  assert.ok(lines.length >= 20, `Expected multi-line HTML, got ${lines.length} lines`);
  assert.equal(lines[0], '<!DOCTYPE html>');
  assert.ok(formatted.includes('  <head>'));
  assert.ok(formatted.includes('      body {'));
  assert.ok(formatted.includes('        margin: 0;'));
  assert.ok(formatted.includes('      const btn=document.querySelector("button");') || formatted.includes('const btn'));
});

test('formatCssBlock indents selectors and properties cleanly while preserving data URLs', () => {
  const formatted = formatCssBlock('body{margin:0;padding:12px;} @media (max-width:600px){.box{display:flex;}}', '  ');
  assert.ok(formatted.includes('  body {\n    margin: 0;\n    padding: 12px;\n  }'));
  assert.ok(formatted.includes('  @media (max-width:600px) {\n    .box {\n      display: flex;\n    }\n  }'));
});

test('formatJsBlock formats minified JS onto clean indented lines without breaking for-loops or strings', () => {
  const minified =
    'function sum(items){let total=0;for(let i=0;i<items.length;i++){total+=items[i];console.log("a;b{c}");}return total;}';
  const formatted = formatJsBlock(minified);
  const lines = formatted.split('\n');

  assert.ok(lines.length >= 6);
  assert.ok(formatted.includes('for(let i=0;i<items.length;i++) {') || formatted.includes('for (let i=0;i<items.length;i++) {'));
  assert.ok(formatted.includes('console.log("a;b{c}");'));
});

test('formatMarkdownCodeBlocks expands single-line html/js/json fences while leaving multi-line blocks intact', () => {
  const md = [
    'Here is a site:',
    '',
    '```html',
    '<!DOCTYPE html><html><head><title>App</title></head><body><main><h1>Hi</h1></main></body></html>',
    '```',
    '',
    'And Python already formatted:',
    '',
    '```python',
    'def greet(name: str) -> str:',
    '    return f"Hello {name}"',
    '```',
  ].join('\n');

  const out = formatMarkdownCodeBlocks(md);
  assert.ok(out.includes('<!DOCTYPE html>\n<html>\n  <head>\n    <title>App</title>'));
  assert.ok(out.includes('def greet(name: str) -> str:\n    return f"Hello {name}"'));

  const singleLineFence = '```html <!DOCTYPE html><html><body><div><p>Inline</p></div></body></html>```';
  const expanded = formatMarkdownCodeBlocks(singleLineFence);
  assert.ok(expanded.includes('```html\n<!DOCTYPE html>\n<html>\n  <body>'));
});
