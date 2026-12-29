import dns from 'node:dns/promises';
import net from 'node:net';
import type {
  ProjectWebsiteProfile,
  WebsiteAuditReport,
} from '../src/types/assistant.ts';
import {
  analyzeHtmlForAudit,
  AUDIT_FOCUS_OPTIONS,
  buildOfflineAuditReport,
  createDefaultProjectProfiles,
  detectFeedProjectDataIntent,
  detectWebsiteAuditIntent,
  extractFedKeywords,
  extractFocusChoicesFromText,
  formatWebsiteAuditMarkdown,
  normalizeDomainAlias,
} from '../src/utils/websiteAuditCore.ts';
import {
  extractPublicHtmlBlueprint,
  type PublicSiteBlueprint,
} from '../src/utils/websiteReplication.ts';

export {
  analyzeHtmlForAudit,
  AUDIT_FOCUS_OPTIONS,
  buildOfflineAuditReport,
  createDefaultProjectProfiles,
  detectFeedProjectDataIntent,
  detectWebsiteAuditIntent,
  extractFedKeywords,
  extractFocusChoicesFromText,
  formatWebsiteAuditMarkdown,
  normalizeDomainAlias,
};

export function isRestrictedIpAddress(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').toLowerCase();
  if (!clean) return true;

  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(clean)) {
    if (
      clean === '::1' ||
      clean === '::' ||
      clean.startsWith('fe80:') ||
      clean.startsWith('fc') ||
      clean.startsWith('fd')
    ) {
      return true;
    }
    if (clean.startsWith('::ffff:')) {
      const mappedV4 = clean.slice('::ffff:'.length);
      return isRestrictedIpAddress(mappedV4);
    }
    return false;
  }

  return false;
}

export function validatePublicAuditUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  hostname?: string;
  error?: string;
} {
  let candidate = rawUrl.trim();
  if (!candidate) {
    return { valid: false, error: 'Project URL is required.' };
  }
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { valid: false, error: 'Enter a valid HTTP or HTTPS project URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only HTTP or HTTPS URLs are allowed for website audits.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Embedded credentials in URLs are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    isRestrictedIpAddress(host)
  ) {
    return {
      valid: false,
      error: 'Private, loopback, and internal network addresses cannot be audited.',
    };
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    hostname: host,
  };
}

export async function assertPublicDnsResolution(hostname: string): Promise<void> {
  if (net.isIP(hostname)) {
    if (isRestrictedIpAddress(hostname)) {
      throw new Error('Blocked private or reserved IP address.');
    }
    return;
  }
  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error(`No DNS records found for ${hostname}.`);
  }
  for (const rec of records) {
    if (isRestrictedIpAddress(rec.address)) {
      throw new Error(`DNS resolved ${hostname} to a restricted IP address.`);
    }
  }
}

async function fetchBoundedHtml(initialUrl: string): Promise<{
  finalUrl: string;
  httpStatus: number;
  latencyMs: number;
  html: string;
  headers: Record<string, string>;
}> {
  let currentUrl = initialUrl;
  const startedAt = Date.now();
  const maxRedirects = 3;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validated = validatePublicAuditUrl(currentUrl);
    if (!validated.valid || !validated.normalizedUrl || !validated.hostname) {
      throw new Error(validated.error || 'Invalid audit URL.');
    }
    await assertPublicDnsResolution(validated.hostname);

    const res = await fetch(validated.normalizedUrl, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': 'Kestrel-Website-Auditor/1.0',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error(`HTTP ${res.status} redirect with missing Location header.`);
      }
      currentUrl = new URL(location, validated.normalizedUrl).toString();
      continue;
    }

    const headers: Record<string, string> = {};
    res.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });

    const reader = res.body?.getReader();
    const maxBytes = 512 * 1024;
    let html = '';
    if (reader) {
      const decoder = new TextDecoder();
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          received += value.byteLength;
          html += decoder.decode(value, { stream: true });
          if (received >= maxBytes) {
            await reader.cancel().catch(() => {});
            break;
          }
        }
      }
      html += decoder.decode();
    } else {
      html = (await res.text()).slice(0, maxBytes);
    }

    return {
      finalUrl: validated.normalizedUrl,
      httpStatus: res.status,
      latencyMs: Date.now() - startedAt,
      html,
      headers,
    };
  }

  throw new Error('Too many redirects while auditing website.');
}

export async function runLiveWebsiteAudit(
  profile: ProjectWebsiteProfile,
): Promise<WebsiteAuditReport> {
  const startedAt = Date.now();
  const validated = validatePublicAuditUrl(profile.url || profile.domain);
  if (!validated.valid || !validated.normalizedUrl) {
    return buildOfflineAuditReport(
      profile,
      validated.error || 'Invalid URL.',
      Date.now() - startedAt,
    );
  }

  try {
    const fetched = await fetchBoundedHtml(validated.normalizedUrl);
    return analyzeHtmlForAudit({
      url: validated.normalizedUrl,
      finalUrl: fetched.finalUrl,
      httpStatus: fetched.httpStatus,
      latencyMs: fetched.latencyMs,
      html: fetched.html,
      headers: fetched.headers,
      profile,
    });
  } catch (err) {
    const rawMsg =
      err instanceof Error ? err.message : 'Unable to reach website.';
    const friendly =
      /abort|timeout/i.test(rawMsg)
        ? 'Timed out after 8 seconds waiting for host response.'
        : rawMsg;
    return buildOfflineAuditReport(profile, friendly, Date.now() - startedAt);
  }
}

export async function inspectPublicWebsiteForBlueprint(
  rawUrl: string,
): Promise<PublicSiteBlueprint | null> {
  const validated = validatePublicAuditUrl(rawUrl);
  if (!validated.valid || !validated.normalizedUrl) {
    return null;
  }
  try {
    const fetched = await fetchBoundedHtml(validated.normalizedUrl);
    if (fetched.httpStatus >= 400 || !fetched.html || fetched.html.length < 40) {
      return null;
    }
    return extractPublicHtmlBlueprint(fetched.html, fetched.finalUrl);
  } catch {
    return null;
  }
}

