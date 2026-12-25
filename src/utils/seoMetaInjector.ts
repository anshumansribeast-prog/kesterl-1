export interface SeoMetaTags {
  title: string;
  description: string;
  ogImage: string;
  author: string;
  twitterCard: 'summary' | 'summary_large_image';
}

function escapeHtmlAttr(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function sanitizeImageUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function extractSeoMetaTags(html: string): SeoMetaTags {
  let title = 'Vesper Web Artifact';
  let description = 'Custom website built with Vesper';
  let ogImage = '';
  let author = '';
  let twitterCard: 'summary' | 'summary_large_image' = 'summary_large_image';

  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  if (titleMatch && titleMatch[1]) {
    title = decodeHtmlEntities(titleMatch[1].trim());
  }

  const descMatch =
    html.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i) ||
    html.match(/<meta\s+content=["']([^"']*)["']\s+name=["']description["']/i);
  if (descMatch && descMatch[1] !== undefined) {
    description = decodeHtmlEntities(descMatch[1].trim());
  }

  const ogImageMatch =
    html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']*)["']/i) ||
    html.match(/<meta\s+content=["']([^"']*)["']\s+property=["']og:image["']/i);
  if (ogImageMatch && ogImageMatch[1]) {
    ogImage = sanitizeImageUrl(decodeHtmlEntities(ogImageMatch[1].trim()));
  }

  const authorMatch = html.match(/<meta\s+name=["']author["']\s+content=["']([^"']*)["']/i);
  if (authorMatch && authorMatch[1]) {
    author = decodeHtmlEntities(authorMatch[1].trim());
  }

  const cardMatch = html.match(/<meta\s+name=["']twitter:card["']\s+content=["']([^"']*)["']/i);
  if (cardMatch?.[1] === 'summary') {
    twitterCard = 'summary';
  }

  return { title, description, ogImage, author, twitterCard };
}

export function injectSeoMetaTags(html: string, tags: SeoMetaTags): string {
  let updated = html;
  const safeTitle = escapeHtmlAttr(tags.title.trim().slice(0, 160));
  const safeDescription = escapeHtmlAttr(tags.description.trim().slice(0, 320));
  const safeAuthor = escapeHtmlAttr(tags.author.trim().slice(0, 120));
  const safeOgImage = escapeHtmlAttr(sanitizeImageUrl(tags.ogImage));
  const safeCard = tags.twitterCard === 'summary' ? 'summary' : 'summary_large_image';

  if (/<title>[\s\S]*?<\/title>/i.test(updated)) {
    updated = updated.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  } else if (/<head>/i.test(updated)) {
    updated = updated.replace(/<head>/i, `<head>\n  <title>${safeTitle}</title>`);
  }

  const upsertMetaTag = (propertyOrNameAttr: string, attrName: 'property' | 'name', val: string) => {
    const regex = new RegExp(`<meta\\s+${attrName}=["']${propertyOrNameAttr}["'][^>]*>`, 'i');
    if (!val) {
      updated = updated.replace(regex, '');
      return;
    }
    const newTag = `<meta ${attrName}="${propertyOrNameAttr}" content="${val}" />`;
    if (regex.test(updated)) {
      updated = updated.replace(regex, newTag);
    } else if (/<head>/i.test(updated)) {
      updated = updated.replace(/<head>/i, `<head>\n  ${newTag}`);
    }
  };

  upsertMetaTag('description', 'name', safeDescription);
  upsertMetaTag('author', 'name', safeAuthor);
  upsertMetaTag('og:title', 'property', safeTitle);
  upsertMetaTag('og:description', 'property', safeDescription);
  upsertMetaTag('og:image', 'property', safeOgImage);
  upsertMetaTag('og:type', 'property', 'website');
  upsertMetaTag('twitter:card', 'name', safeCard);
  upsertMetaTag('twitter:title', 'name', safeTitle);
  upsertMetaTag('twitter:description', 'name', safeDescription);
  upsertMetaTag('twitter:image', 'name', safeOgImage);

  return updated;
}
