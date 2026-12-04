import { tokenize } from '../src/utils/knowledgeEngine.ts';
import { parseRssItems, type ParsedNewsItem } from '../src/utils/rssParser.ts';

async function fetchFeed(
  url: string,
  defaultPublisher: string,
  maxItems = 6,
): Promise<ParsedNewsItem[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'KestrelPersonalAI/1.0 (+news-verification)',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9',
      },
    });
    if (!res.ok) {
      return [];
    }
    const xml = await res.text();
    return parseRssItems(xml, defaultPublisher, maxItems);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveConfirmedNews(
  query: string,
): Promise<ParsedNewsItem[]> {
  const keywords = tokenize(query)
    .filter(
      (t) =>
        ![
          'latest',
          'confirmed',
          'news',
          'today',
          'current',
          'right',
          'now',
          'updates',
          'update',
          'breaking',
          'give',
          'tell',
          'check',
          'verify',
          'developments',
        ].includes(t),
    )
    .slice(0, 6);

  const searchPhrase =
    keywords.length > 0 ? keywords.join(' ') : 'world technology news';
  const googleNewsUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
    searchPhrase,
  )}&hl=en-US&gl=US&ceid=US:en`;

  const wantsTech = /\b(ai|tech|technology|software|science|space|apple|google|microsoft|nvidia|meta|openai)\b/i.test(
    query,
  );

  const feeds = await Promise.all([
    fetchFeed(googleNewsUrl, 'Google News Wire', 6),
    fetchFeed(
      wantsTech
        ? 'https://feeds.bbci.co.uk/news/technology/rss.xml'
        : 'https://feeds.bbci.co.uk/news/world/rss.xml',
      'BBC News',
      4,
    ),
    fetchFeed('https://feeds.npr.org/1001/rss.xml', 'NPR News', 3),
  ]);

  const merged: ParsedNewsItem[] = [];
  const seenLinks = new Set<string>();
  for (const list of feeds) {
    for (const item of list) {
      if (!seenLinks.has(item.link)) {
        seenLinks.add(item.link);
        merged.push(item);
      }
      if (merged.length >= 8) {
        return merged;
      }
    }
  }
  return merged;
}
