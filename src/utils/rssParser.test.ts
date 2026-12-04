import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseRssItems } from './rssParser.ts';

describe('rssParser', () => {
  it('parses RSS items, decodes CDATA and HTML entities, and extracts publishers cleanly', () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0">
        <channel>
          <item>
            <title><![CDATA[Open Standards &amp; AI Safety Accord Signed - Reuters]]></title>
            <link>https://www.reuters.com/technology/ai-safety-accord</link>
            <pubDate>Wed, 02 Dec 2026 08:30:00 GMT</pubDate>
            <source url="https://www.reuters.com">Reuters</source>
            <description><![CDATA[<p>Regulators finalized safety reporting requirements.</p>]]></description>
          </item>
          <item>
            <title>Unsafe Link Item</title>
            <link>javascript:alert(1)</link>
          </item>
        </channel>
      </rss>`;

    const items = parseRssItems(sampleXml, 'Wire', 5);
    assert.equal(items.length, 1);
    assert.equal(items[0].title, 'Open Standards & AI Safety Accord Signed');
    assert.equal(items[0].publisher, 'Reuters');
    assert.equal(items[0].link, 'https://www.reuters.com/technology/ai-safety-accord');
    assert.equal(items[0].pubDate, '2026-12-02T08:30:00.000Z');
    assert.equal(items[0].snippet, 'Regulators finalized safety reporting requirements.');
  });
});
