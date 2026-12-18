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

interface WikiSearchItem {
  title?: string;
  snippet?: string;
}

export async function fetchWikipediaAndGoogleEvidence(query: string): Promise<{
  contextText: string;
  sources: { title: string; uri: string }[];
}> {
  const cleanQuery = query
    .replace(/[^\w\s&+/.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  if (!cleanQuery) {
    return { contextText: '', sources: [] };
  }

  const sources: { title: string; uri: string }[] = [];
  const seenUris = new Set<string>();
  const notes: string[] = [];

  const addSource = (title: string, uri: string) => {
    try {
      const parsed = new URL(uri);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
      const cleanUri = parsed.toString();
      if (seenUris.has(cleanUri)) return;
      seenUris.add(cleanUri);
      sources.push({ title: title.trim().slice(0, 140) || parsed.hostname, uri: cleanUri });
    } catch {
      // Ignore malformed URI
    }
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  const wantsNewsOrCurrentEvents =
    /\b(news|latest|today|headline|headlines|current|breaking|update|updates|2025|2026|president|election|summit|match|score|market|stock|price)\b/i.test(
      query,
    );
  const queryKeywords = tokenize(query).filter(
    (t) =>
      t.length >= 4 &&
      !['kestrel', 'summon', 'design', 'build', 'create', 'write', 'explain', 'schema'].includes(
        t,
      ),
  );

  try {
    const [wikiRes, rawNewsItems] = await Promise.all([
      fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          cleanQuery,
        )}&format=json&srlimit=3`,
        {
          signal: controller.signal,
          headers: { 'User-Agent': 'KestrelPersonalAI/1.0 (+research-verification)' },
        },
      ).catch(() => null),
      wantsNewsOrCurrentEvents
        ? fetchLiveConfirmedNews(cleanQuery).catch(() => [] as ParsedNewsItem[])
        : Promise.resolve([] as ParsedNewsItem[]),
    ]);

    const newsItems = rawNewsItems.filter((item) => {
      if (wantsNewsOrCurrentEvents && queryKeywords.length === 0) return true;
      const hay = `${item.title} ${item.snippet}`.toLowerCase();
      return queryKeywords.some((k) => hay.includes(k));
    });

    if (wikiRes && wikiRes.ok) {
      const wikiJson = (await wikiRes.json().catch(() => null)) as {
        query?: { search?: WikiSearchItem[] };
      } | null;
      let hits = wikiJson?.query?.search ?? [];

      // Fallback: if multi-clause curriculum title returned 0 results, query the primary sub-phrase
      if (hits.length === 0) {
        const shortPhrase = cleanQuery
          .split(/[,:;()]|\band\b|\bvs\b/i)[0]
          ?.trim()
          .split(/\s+/)
          .slice(0, 4)
          .join(' ');
        if (shortPhrase && shortPhrase.length >= 3 && shortPhrase.toLowerCase() !== cleanQuery.toLowerCase()) {
          const fallbackWikiRes = await fetch(
            `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
              shortPhrase,
            )}&format=json&srlimit=3`,
            {
              signal: controller.signal,
              headers: { 'User-Agent': 'KestrelPersonalAI/1.0 (+research-verification)' },
            },
          ).catch(() => null);
          if (fallbackWikiRes && fallbackWikiRes.ok) {
            const fallbackJson = (await fallbackWikiRes.json().catch(() => null)) as {
              query?: { search?: WikiSearchItem[] };
            } | null;
            hits = fallbackJson?.query?.search ?? [];
          }
        }
      }

      const topTitles = hits
        .map((h) => h.title?.trim())
        .filter((t): t is string => Boolean(t))
        .slice(0, 2);

      const summaries = await Promise.all(
        topTitles.map(async (title) => {
          try {
            const sumRes = await fetch(
              `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
                title.replace(/ /g, '_'),
              )}`,
              {
                signal: controller.signal,
                headers: { 'User-Agent': 'KestrelPersonalAI/1.0 (+research-verification)' },
              },
            );
            if (!sumRes.ok) return null;
            return (await sumRes.json()) as {
              title?: string;
              extract?: string;
              content_urls?: { desktop?: { page?: string } };
            };
          } catch {
            return null;
          }
        }),
      );

      for (const s of summaries) {
        if (!s?.extract) continue;
        const pageUrl =
          s.content_urls?.desktop?.page ||
          `https://en.wikipedia.org/wiki/${encodeURIComponent((s.title || '').replace(/ /g, '_'))}`;
        addSource(`Wikipedia — ${s.title || cleanQuery}`, pageUrl);
        notes.push(`Wikipedia (${s.title || cleanQuery}): ${s.extract.slice(0, 1800)}`);
      }
    }

    for (const item of newsItems.slice(0, 3)) {
      addSource(`${item.publisher}: ${item.title}`, item.link);
      notes.push(`Google News (${item.publisher}, ${item.pubDate}): ${item.title} — ${item.snippet}`);
    }
  } finally {
    clearTimeout(timer);
  }

  return {
    contextText: notes.join('\n\n'),
    sources: sources.slice(0, 8),
  };
}
