export interface ParsedNewsItem {
  title: string;
  link: string;
  pubDate: string;
  publisher: string;
  snippet: string;
}

export function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractTagValue(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(regex);
  return match && match[1] ? decodeXmlEntities(match[1]) : '';
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function parseRssItems(
  xmlText: string,
  defaultPublisher = 'News Wire',
  maxItems = 8,
): ParsedNewsItem[] {
  const itemMatches = xmlText.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const items: ParsedNewsItem[] = [];
  const seenLinks = new Set<string>();

  for (const itemXml of itemMatches) {
    const rawTitle = extractTagValue(itemXml, 'title');
    const link = extractTagValue(itemXml, 'link');
    if (!rawTitle || !link || !isSafeHttpUrl(link) || seenLinks.has(link)) {
      continue;
    }
    seenLinks.add(link);

    const sourceTag = extractTagValue(itemXml, 'source');
    const pubDateRaw = extractTagValue(itemXml, 'pubDate');
    const description = extractTagValue(itemXml, 'description');

    let publisher = sourceTag || defaultPublisher;
    let cleanTitle = rawTitle;
    // Google News titles often end with " - Publisher Name"
    const suffixIdx = rawTitle.lastIndexOf(' - ');
    if (suffixIdx > 12) {
      const candidatePublisher = rawTitle.slice(suffixIdx + 3).trim();
      if (candidatePublisher.length >= 2 && candidatePublisher.length <= 50) {
        publisher = sourceTag || candidatePublisher;
        cleanTitle = rawTitle.slice(0, suffixIdx).trim();
      }
    }

    let isoDate = new Date().toISOString();
    if (pubDateRaw) {
      const parsedTime = Date.parse(pubDateRaw);
      if (!Number.isNaN(parsedTime)) {
        isoDate = new Date(parsedTime).toISOString();
      }
    }

    items.push({
      title: cleanTitle.slice(0, 220),
      link,
      pubDate: isoDate,
      publisher: publisher.slice(0, 80),
      snippet: description.slice(0, 360),
    });

    if (items.length >= maxItems) {
      break;
    }
  }

  return items;
}
