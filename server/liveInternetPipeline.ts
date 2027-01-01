import { parseRssItems } from '../src/utils/rssParser.ts';

export type LiveSearchProviderId =
  | 'open_meteo_weather'
  | 'exchange_rate_fx'
  | 'frankfurter_fx'
  | 'coingecko_crypto'
  | 'coinbase_crypto'
  | 'bing_web'
  | 'bing_news'
  | 'hacker_news'
  | 'bbc_rss'
  | 'npr_rss';

export interface LiveSearchResultItem {
  title: string;
  uri: string;
  snippet: string;
  publisher: string;
  provider: LiveSearchProviderId;
  publishedAt?: string;
  fetchedAt: string;
  relevanceScore: number;
}

export interface LiveDirectAnswer {
  kind: 'weather' | 'currency_fx' | 'crypto_price';
  headline: string;
  summary: string;
  details: string[];
  sourceTitle: string;
  sourceUri: string;
  fetchedAt: string;
}

export interface LiveInternetSearchResponse {
  query: string;
  fetchedAt: string;
  isTimeSensitive: boolean;
  directAnswer?: LiveDirectAnswer;
  results: LiveSearchResultItem[];
  providersQueried: LiveSearchProviderId[];
  providersSucceeded: LiveSearchProviderId[];
  fromCache: boolean;
}

const WEATHER_CODE_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Foggy',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Slight snow',
  73: 'Moderate snow',
  75: 'Heavy snow',
  80: 'Light rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with light hail',
  99: 'Thunderstorm with heavy hail',
};

const CRYPTO_ALIASES: Record<string, { id: string; symbol: string; name: string }> = {
  bitcoin: { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin' },
  btc: { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin' },
  ethereum: { id: 'ethereum', symbol: 'ETH', name: 'Ethereum' },
  eth: { id: 'ethereum', symbol: 'ETH', name: 'Ethereum' },
  solana: { id: 'solana', symbol: 'SOL', name: 'Solana' },
  sol: { id: 'solana', symbol: 'SOL', name: 'Solana' },
  dogecoin: { id: 'dogecoin', symbol: 'DOGE', name: 'Dogecoin' },
  doge: { id: 'dogecoin', symbol: 'DOGE', name: 'Dogecoin' },
  xrp: { id: 'ripple', symbol: 'XRP', name: 'XRP' },
  ripple: { id: 'ripple', symbol: 'XRP', name: 'XRP' },
  cardano: { id: 'cardano', symbol: 'ADA', name: 'Cardano' },
  ada: { id: 'cardano', symbol: 'ADA', name: 'Cardano' },
  bnb: { id: 'binancecoin', symbol: 'BNB', name: 'BNB' },
  litecoin: { id: 'litecoin', symbol: 'LTC', name: 'Litecoin' },
  ltc: { id: 'litecoin', symbol: 'LTC', name: 'Litecoin' },
};

const SUPPORTED_FX_CODES = new Set([
  'USD', 'EUR', 'GBP', 'INR', 'JPY', 'CNY', 'CAD', 'AUD', 'CHF', 'SGD',
  'AED', 'SAR', 'KRW', 'BRL', 'MXN', 'RUB', 'ZAR', 'TRY', 'HKD', 'NZD',
  'SEK', 'NOK', 'DKK', 'PLN', 'THB', 'IDR', 'PHP', 'MYR', 'VND', 'PKR',
]);

const CURRENCY_WORD_TO_CODE: Record<string, string> = {
  dollar: 'USD', dollars: 'USD', usd: 'USD',
  rupee: 'INR', rupees: 'INR', inr: 'INR',
  euro: 'EUR', euros: 'EUR', eur: 'EUR',
  pound: 'GBP', pounds: 'GBP', gbp: 'GBP',
  yen: 'JPY', jpy: 'JPY',
  dirham: 'AED', dirhams: 'AED', aed: 'AED',
  yuan: 'CNY', rmb: 'CNY', cny: 'CNY',
  cad: 'CAD', aud: 'AUD', sgd: 'SGD', chf: 'CHF',
};

const LIVE_TIME_SENSITIVE_PATTERN =
  /\b(today|now|current|currently|live|latest|recent|breaking|news|price|cost|worth|rate|exchange|weather|forecast|temperature|temp|score|match|winner|won|standings|election|stock|crypto|bitcoin|btc|eth|ethereum|sol|solana|release|version|update|updates|2025|2026|2027|this\s+(?:week|month|year)|right\s+now)\b/i;

const SEARCH_NOISE_WORDS = new Set([
  'the', 'and', 'for', 'with', 'about', 'from', 'that', 'this', 'what', 'which',
  'who', 'when', 'where', 'why', 'how', 'does', 'are', 'was', 'were', 'tell',
  'give', 'show', 'find', 'search', 'check', 'latest', 'current', 'today', 'now',
  'right', 'currently', 'please', 'can', 'you', 'explain', 'define', 'briefly', 'shortly', 'into',
]);

const CJK_SCRIPT_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;

function buildCleanWebQuery(rawQuery: string): string {
  const cleaned = rawQuery
    .replace(/\b(?:what(?:'s|\s+is|\s+are)|tell\s+me|can\s+you|right\s+now|currently|please)\b/gi, ' ')
    .replace(/[?!]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 2 ? cleaned : rawQuery.trim();
}

function stripHtmlAndEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractRealDestinationUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.hostname.includes('bing.com') && parsed.pathname.includes('apiclick.aspx')) {
      const innerUrl = parsed.searchParams.get('url');
      if (innerUrl) {
        const innerParsed = new URL(innerUrl);
        if (innerParsed.protocol === 'http:' || innerParsed.protocol === 'https:') {
          return innerParsed.toString();
        }
      }
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

const LIVE_FX_PAIR_PATTERN =
  /\b(usd|eur|gbp|inr|jpy|cny|cad|aud|chf|sgd|aed|sar|krw|brl|mxn|rub|zar|try|hkd|nzd|pkr|dollars?|rupees?|euros?|pounds?|yen|dirhams?|yuan|rmb)\b(?:\s+(?:to|in|into|=|vs\.?)\s+|\s*\/\s*)\b(usd|eur|gbp|inr|jpy|cny|cad|aud|chf|sgd|aed|sar|krw|brl|mxn|rub|zar|try|hkd|nzd|pkr|dollars?|rupees?|euros?|pounds?|yen|dirhams?|yuan|rmb)\b/i;

export function isTimeSensitiveLiveQuery(query: string): boolean {
  return LIVE_TIME_SENSITIVE_PATTERN.test(query) || LIVE_FX_PAIR_PATTERN.test(query);
}

export function extractSearchFocusTokens(query: string): string[] {
  return Array.from(
    new Set(
      query
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}\s/+#.-]/gu, ' ')
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && !SEARCH_NOISE_WORDS.has(t)),
    ),
  );
}

function scoreLiveResult(item: {
  title: string;
  snippet: string;
  publishedAt?: string;
  provider: LiveSearchProviderId;
}, focusTokens: string[], isTimeSensitive: boolean): number {
  const titleLower = item.title.toLowerCase();
  const hay = `${titleLower} ${item.snippet.toLowerCase()}`;

  let tokenHits = 0;
  let titleHits = 0;
  for (const tok of focusTokens) {
    if (titleLower.includes(tok)) {
      titleHits += 1;
      tokenHits += 1;
    } else if (hay.includes(tok)) {
      tokenHits += 1;
    }
  }

  let score = titleHits * 4 + tokenHits * 2;
  if (focusTokens.length > 0 && tokenHits === 0) {
    score -= 4;
  }

  // Provider trust weighting
  if (item.provider === 'bing_web') score += 3;
  if (item.provider === 'bing_news') score += isTimeSensitive ? 4 : 2;
  if (item.provider === 'hacker_news') score += 2;

  // Freshness boost if published within the last 7 days
  if (item.publishedAt) {
    const pubMs = Date.parse(item.publishedAt);
    if (Number.isFinite(pubMs)) {
      const ageDays = (Date.now() - pubMs) / (1000 * 60 * 60 * 24);
      if (ageDays <= 1) score += 4;
      else if (ageDays <= 7) score += 2;
      else if (ageDays <= 30) score += 1;
    }
  }

  return score;
}

const CIRCUIT_FAILURE_THRESHOLD = 2;
const CIRCUIT_COOLDOWN_MS = 90_000;

interface ProviderHealthState {
  consecutiveFailures: number;
  openUntil: number;
  totalOk: number;
  totalFail: number;
  lastErrorAt?: string;
}

const providerHealthMap = new Map<LiveSearchProviderId, ProviderHealthState>();

function getOrCreateHealth(id: LiveSearchProviderId): ProviderHealthState {
  let state = providerHealthMap.get(id);
  if (!state) {
    state = { consecutiveFailures: 0, openUntil: 0, totalOk: 0, totalFail: 0 };
    providerHealthMap.set(id, state);
  }
  return state;
}

function isProviderCircuitOpen(id: LiveSearchProviderId): boolean {
  const state = providerHealthMap.get(id);
  if (!state) return false;
  if (state.openUntil > Date.now()) return true;
  if (state.openUntil !== 0 && state.openUntil <= Date.now()) {
    state.openUntil = 0;
    state.consecutiveFailures = 0;
  }
  return false;
}

function recordProviderOk(id: LiveSearchProviderId): void {
  const state = getOrCreateHealth(id);
  state.consecutiveFailures = 0;
  state.openUntil = 0;
  state.totalOk += 1;
}

function recordProviderFail(id: LiveSearchProviderId): void {
  const state = getOrCreateHealth(id);
  state.consecutiveFailures += 1;
  state.totalFail += 1;
  state.lastErrorAt = new Date().toISOString();
  if (state.consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
    state.openUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
  }
}

export function resetLiveProviderHealth(): void {
  providerHealthMap.clear();
}

export function getLiveProviderHealthSnapshot(): Array<{
  provider: LiveSearchProviderId;
  circuitOpen: boolean;
  openUntil: string | null;
  consecutiveFailures: number;
  totalOk: number;
  totalFail: number;
  lastErrorAt: string | null;
}> {
  const all: LiveSearchProviderId[] = [
    'open_meteo_weather',
    'exchange_rate_fx',
    'frankfurter_fx',
    'coingecko_crypto',
    'coinbase_crypto',
    'bing_web',
    'bing_news',
    'hacker_news',
    'bbc_rss',
    'npr_rss',
  ];
  return all.map((provider) => {
    const s = providerHealthMap.get(provider);
    const circuitOpen = Boolean(s && s.openUntil > Date.now());
    return {
      provider,
      circuitOpen,
      openUntil: circuitOpen && s ? new Date(s.openUntil).toISOString() : null,
      consecutiveFailures: s?.consecutiveFailures ?? 0,
      totalOk: s?.totalOk ?? 0,
      totalFail: s?.totalFail ?? 0,
      lastErrorAt: s?.lastErrorAt ?? null,
    };
  });
}

async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
  headers?: Record<string, string>,
  providerId?: LiveSearchProviderId,
): Promise<Response | null> {
  if (providerId && isProviderCircuitOpen(providerId)) {
    return null;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'VesperLiveSearch/2.1 (+https://vesper.local)',
        'Accept-Language': 'en-US,en;q=0.9',
        ...headers,
      },
    });
    if (res.ok) {
      if (providerId) recordProviderOk(providerId);
      return res;
    }
    if (providerId) recordProviderFail(providerId);
    return null;
  } catch {
    if (providerId) recordProviderFail(providerId);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveWeatherAnswer(query: string): Promise<LiveDirectAnswer | null> {
  const weatherIntent = /\b(weather|forecast|temperature|temp|raining|humidity|climate\s+today)\b/i.test(query);
  if (!weatherIntent) return null;

  const cityMatch = query.match(
    /(?:weather|forecast|temperature|temp)(?:\s+right\s+now|\s+today|\s+now)?\s+(?:in|at|for|of)\s+([a-zA-Z\s.,'-]{2,45}?)(?:\s+(?:today|now|right\s+now|please|this\s+week)\b|[?.!]|$)/i,
  ) || query.match(
    /(?:in|at|for)\s+([a-zA-Z\s.,'-]{2,40}?)\s+(?:weather|forecast|temperature|temp)\b/i,
  ) || query.match(
    /^\s*(?:current\s+|live\s+|today(?:'s)?\s+)?(?:weather|forecast|temperature|temp)\s+([a-zA-Z\s'-]{2,32}?)(?:\s+(?:today|now|right\s+now|please)\b|[?.!]|$)/i,
  );

  const city = cityMatch?.[1]?.replace(/\b(the|city|right|now|today|current|live|like)\b/gi, '').trim();
  if (!city || city.length < 2) return null;

  const geoRes = await fetchWithTimeout(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
    1500,
    undefined,
    'open_meteo_weather',
  );
  if (!geoRes) return null;
  const geo = (await geoRes.json().catch(() => null)) as {
    results?: Array<{
      name?: string;
      country?: string;
      admin1?: string;
      latitude?: number;
      longitude?: number;
      timezone?: string;
    }>;
  } | null;

  const place = geo?.results?.[0];
  if (!place || typeof place.latitude !== 'number' || typeof place.longitude !== 'number') {
    return null;
  }

  const wxRes = await fetchWithTimeout(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=${encodeURIComponent(place.timezone || 'auto')}&forecast_days=1`,
    1500,
    undefined,
    'open_meteo_weather',
  );
  if (!wxRes) return null;
  const wx = (await wxRes.json().catch(() => null)) as {
    current?: {
      temperature_2m?: number;
      apparent_temperature?: number;
      relative_humidity_2m?: number;
      wind_speed_10m?: number;
      weather_code?: number;
      time?: string;
    };
    daily?: {
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
    };
  } | null;
  if (!wx?.current || typeof wx.current.temperature_2m !== 'number') return null;

  const fetchedAt = new Date().toISOString();
  const label = [place.name, place.admin1, place.country].filter(Boolean).join(', ');
  const cond = WEATHER_CODE_LABELS[wx.current.weather_code ?? -1] ?? 'Current conditions';
  const tempC = wx.current.temperature_2m;
  const tempF = Math.round((tempC * 9) / 5 + 32);
  const feelsC = wx.current.apparent_temperature;
  const maxC = wx.daily?.temperature_2m_max?.[0];
  const minC = wx.daily?.temperature_2m_min?.[0];

  const details: string[] = [
    `**Condition:** ${cond}`,
    `**Temperature:** ${tempC}°C (${tempF}°F)${typeof feelsC === 'number' ? ` · Feels like ${feelsC}°C` : ''}`,
  ];
  if (typeof wx.current.relative_humidity_2m === 'number') {
    details.push(`**Humidity:** ${wx.current.relative_humidity_2m}%`);
  }
  if (typeof wx.current.wind_speed_10m === 'number') {
    details.push(`**Wind:** ${wx.current.wind_speed_10m} km/h`);
  }
  if (typeof minC === 'number' && typeof maxC === 'number') {
    details.push(`**Today's Range:** ${minC}°C – ${maxC}°C`);
  }

  return {
    kind: 'weather',
    headline: `Live Weather — ${label}`,
    summary: `Currently **${tempC}°C (${tempF}°F)** with **${cond.toLowerCase()}** in ${label}${wx.current.time ? ` (observation: ${wx.current.time.replace('T', ' ')})` : ''}.`,
    details,
    sourceTitle: `Open-Meteo Live Weather — ${place.name}`,
    sourceUri: `https://open-meteo.com/`,
    fetchedAt,
  };
}

export async function fetchLiveCryptoAnswer(query: string): Promise<LiveDirectAnswer | null> {
  const lower = query.toLowerCase();
  const wantsPrice = /\b(price|value|worth|cost|rate|trading|market|much|usd|inr|eur|gbp|today|now|live|current)\b/i.test(query);
  if (!wantsPrice) return null;

  let matchedCrypto: { id: string; symbol: string; name: string } | null = null;
  for (const [alias, meta] of Object.entries(CRYPTO_ALIASES)) {
    if (new RegExp(`\\b${alias}\\b`, 'i').test(lower)) {
      matchedCrypto = meta;
      break;
    }
  }
  if (!matchedCrypto) return null;

  const fmt = (n: number, sym: string) =>
    `${sym}${n.toLocaleString('en-US', { maximumFractionDigits: n >= 10 ? 2 : 4 })}`;

  const vsCurrencies = ['usd', 'inr', 'eur', 'gbp'];
  const cryptoTarget = matchedCrypto;

  const fetchCoinGecko = async (): Promise<LiveDirectAnswer | null> => {
    const res = await fetchWithTimeout(
      `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(
        cryptoTarget.id,
      )}&vs_currencies=${vsCurrencies.join(',')}&include_24hr_change=true`,
      1700,
      undefined,
      'coingecko_crypto',
    );
    if (!res) return null;
    const json = (await res.json().catch(() => null)) as Record<
      string,
      {
        usd?: number;
        inr?: number;
        eur?: number;
        gbp?: number;
        usd_24h_change?: number;
      }
    > | null;
    const entry = json?.[cryptoTarget.id];
    if (!entry || typeof entry.usd !== 'number') return null;
    const fetchedAt = new Date().toISOString();
    const chg =
      typeof entry.usd_24h_change === 'number'
        ? `${entry.usd_24h_change >= 0 ? '+' : ''}${entry.usd_24h_change.toFixed(2)}% (24h)`
        : '';
    const details = [
      `**USD:** ${fmt(entry.usd, '$')}${chg ? ` (${chg})` : ''}`,
      ...(typeof entry.inr === 'number' ? [`**INR:** ${fmt(entry.inr, '₹')}`] : []),
      ...(typeof entry.eur === 'number' ? [`**EUR:** ${fmt(entry.eur, '€')}`] : []),
      ...(typeof entry.gbp === 'number' ? [`**GBP:** ${fmt(entry.gbp, '£')}`] : []),
    ];
    return {
      kind: 'crypto_price',
      headline: `Live ${cryptoTarget.name} (${cryptoTarget.symbol}) Price`,
      summary: `**${cryptoTarget.name} (${cryptoTarget.symbol})** is currently trading at **${fmt(entry.usd, '$')} USD**${chg ? ` (${chg})` : ''} as of ${fetchedAt.slice(0, 16).replace('T', ' ')} UTC.`,
      details,
      sourceTitle: `CoinGecko Live Price — ${cryptoTarget.name} (${cryptoTarget.symbol})`,
      sourceUri: `https://www.coingecko.com/en/coins/${cryptoTarget.id}`,
      fetchedAt,
    };
  };

  const fetchCoinbase = async (): Promise<LiveDirectAnswer | null> => {
    const cbRes = await fetchWithTimeout(
      `https://api.coinbase.com/v2/prices/${encodeURIComponent(cryptoTarget.symbol)}-USD/spot`,
      1700,
      undefined,
      'coinbase_crypto',
    );
    if (!cbRes) return null;
    const cbJson = (await cbRes.json().catch(() => null)) as {
      data?: { amount?: string; currency?: string };
    } | null;
    const usdPrice = cbJson?.data?.amount ? Number(cbJson.data.amount) : NaN;
    if (!Number.isFinite(usdPrice) || usdPrice <= 0) return null;
    const fetchedAt = new Date().toISOString();
    return {
      kind: 'crypto_price',
      headline: `Live ${cryptoTarget.name} (${cryptoTarget.symbol}) Price`,
      summary: `**${cryptoTarget.name} (${cryptoTarget.symbol})** is currently trading at **${fmt(usdPrice, '$')} USD** as of ${fetchedAt.slice(0, 16).replace('T', ' ')} UTC.`,
      details: [`**USD Spot:** ${fmt(usdPrice, '$')} (via Coinbase spot feed)`],
      sourceTitle: `Coinbase Live Spot — ${cryptoTarget.name} (${cryptoTarget.symbol})`,
      sourceUri: `https://www.coinbase.com/price/${cryptoTarget.id}`,
      fetchedAt,
    };
  };

  const [cgAns, cbAns] = await Promise.all([
    fetchCoinGecko().catch(() => null),
    fetchCoinbase().catch(() => null),
  ]);
  return cgAns || cbAns;
}

export async function fetchLiveCurrencyAnswer(query: string): Promise<LiveDirectAnswer | null> {
  // Match "100 USD to INR", "USD to INR", "dollar to rupee", "1 EUR in USD", or "USD/INR rate"
  const pairMatch = query.match(
    /(?:(\d+(?:,\d{3})*(?:\.\d+)?)\s*)?\b([A-Za-z]{3}|dollars?|rupees?|euros?|pounds?|yen|dirhams?|yuan|rmb)\b(?:\s+(?:to|in|into|=|vs\.?)\s+|\s*\/\s*)\b([A-Za-z]{3}|dollars?|rupees?|euros?|pounds?|yen|dirhams?|yuan|rmb)\b/i,
  );
  if (!pairMatch) return null;

  const normalizeCode = (raw: string): string | null => {
    const up = raw.toUpperCase();
    if (SUPPORTED_FX_CODES.has(up)) return up;
    return CURRENCY_WORD_TO_CODE[raw.toLowerCase()] ?? null;
  };

  const amountRaw = pairMatch[1] ? Number(pairMatch[1].replace(/,/g, '')) : 1;
  const amount = Number.isFinite(amountRaw) && amountRaw > 0 ? amountRaw : 1;
  const from = normalizeCode(pairMatch[2]);
  const to = normalizeCode(pairMatch[3]);
  if (!from || !to || from === to) return null;

  const fmtVal = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 4 : 2 });

  const fetchExchangeRateApi = async (): Promise<LiveDirectAnswer | null> => {
    const res = await fetchWithTimeout(
      `https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`,
      1700,
      undefined,
      'exchange_rate_fx',
    );
    if (!res) return null;
    const data = (await res.json().catch(() => null)) as {
      result?: string;
      time_last_update_utc?: string;
      rates?: Record<string, number>;
    } | null;
    const rate = data?.rates?.[to];
    if (data?.result !== 'success' || typeof rate !== 'number') return null;
    const converted = amount * rate;
    const fetchedAt = new Date().toISOString();
    return {
      kind: 'currency_fx',
      headline: `Live Exchange Rate — ${from} to ${to}`,
      summary: `**${fmtVal(amount)} ${from} = ${fmtVal(converted)} ${to}** (1 ${from} = ${rate.toFixed(4)} ${to}).`,
      details: [
        `**Unit Rate:** 1 ${from} = ${rate.toFixed(4)} ${to}`,
        `**Inverse Rate:** 1 ${to} = ${(1 / rate).toFixed(4)} ${from}`,
        ...(data.time_last_update_utc ? [`**Last Feed Update:** ${data.time_last_update_utc}`] : []),
      ],
      sourceTitle: `ExchangeRate-API Live FX (${from}/${to})`,
      sourceUri: 'https://www.exchangerate-api.com/',
      fetchedAt,
    };
  };

  const fetchFrankfurter = async (): Promise<LiveDirectAnswer | null> => {
    const fkRes = await fetchWithTimeout(
      `https://api.frankfurter.app/latest?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      1700,
      undefined,
      'frankfurter_fx',
    );
    if (!fkRes) return null;
    const fkData = (await fkRes.json().catch(() => null)) as {
      date?: string;
      rates?: Record<string, number>;
    } | null;
    const fkRate = fkData?.rates?.[to];
    if (typeof fkRate !== 'number' || !Number.isFinite(fkRate)) return null;
    const converted = amount * fkRate;
    const fetchedAt = new Date().toISOString();
    return {
      kind: 'currency_fx',
      headline: `Live Exchange Rate — ${from} to ${to}`,
      summary: `**${fmtVal(amount)} ${from} = ${fmtVal(converted)} ${to}** (1 ${from} = ${fkRate.toFixed(4)} ${to}).`,
      details: [
        `**Unit Rate:** 1 ${from} = ${fkRate.toFixed(4)} ${to}`,
        `**Inverse Rate:** 1 ${to} = ${(1 / fkRate).toFixed(4)} ${from}`,
        ...(fkData?.date ? [`**ECB Reference Date:** ${fkData.date}`] : []),
      ],
      sourceTitle: `Frankfurter Live FX Backup (${from}/${to})`,
      sourceUri: 'https://www.frankfurter.app/',
      fetchedAt,
    };
  };

  const [erAns, fkAns] = await Promise.all([
    fetchExchangeRateApi().catch(() => null),
    fetchFrankfurter().catch(() => null),
  ]);
  return erAns || fkAns;
}

export async function fetchBingWebSearchRss(
  searchQuery: string,
  options?: { isHindi?: boolean; maxItems?: number },
): Promise<LiveSearchResultItem[]> {
  const clean = searchQuery.trim();
  if (clean.length < 2) return [];
  const cc = options?.isHindi ? 'IN' : 'US';
  const setlang = options?.isHindi ? 'en-IN' : 'en-US';
  const url = `https://www.bing.com/search?q=${encodeURIComponent(clean)}&format=rss&setlang=${setlang}&cc=${cc}`;
  const res = await fetchWithTimeout(
    url,
    1800,
    { Accept: 'application/rss+xml, application/xml, text/xml;q=0.9' },
    'bing_web',
  );
  if (!res) return [];
  const xml = await res.text().catch(() => '');
  if (!xml) return [];

  const fetchedAt = new Date().toISOString();
  const items = parseRssItems(xml, 'Web Search', options?.maxItems ?? 6);
  const out: LiveSearchResultItem[] = [];
  for (const item of items) {
    const dest = extractRealDestinationUrl(item.link);
    if (!dest) continue;
    let publisher = 'Web';
    try {
      publisher = new URL(dest).hostname.replace(/^www\./, '');
    } catch {
      publisher = 'Web';
    }
    const snippet = stripHtmlAndEntities(item.snippet || item.title);
    if (snippet.length < 18) continue;
    out.push({
      title: stripHtmlAndEntities(item.title),
      uri: dest,
      snippet: snippet.slice(0, 600),
      publisher,
      provider: 'bing_web',
      publishedAt: item.pubDate || undefined,
      fetchedAt,
      relevanceScore: 0,
    });
  }
  return out;
}

export async function fetchBingNewsSearchRss(
  searchQuery: string,
  options?: { isHindi?: boolean; isIndiaRegional?: boolean; maxItems?: number },
): Promise<LiveSearchResultItem[]> {
  const clean = searchQuery.trim();
  if (clean.length < 2) return [];
  const cc = options?.isHindi || options?.isIndiaRegional ? 'IN' : 'US';
  const setlang = options?.isIndiaRegional ? 'en-IN' : 'en-US';
  const url = `https://www.bing.com/news/search?q=${encodeURIComponent(clean)}&format=rss&setlang=${setlang}&cc=${cc}`;
  const res = await fetchWithTimeout(
    url,
    1800,
    { Accept: 'application/rss+xml, application/xml, text/xml;q=0.9' },
    'bing_news',
  );
  if (!res) return [];
  const xml = await res.text().catch(() => '');
  if (!xml) return [];

  const fetchedAt = new Date().toISOString();
  const rawItems = parseRssItems(xml, 'Live News', options?.maxItems ?? 5);
  const out: LiveSearchResultItem[] = [];
  for (const item of rawItems) {
    const dest = extractRealDestinationUrl(item.link);
    if (!dest) continue;
    let publisher = item.publisher || 'Live News';
    try {
      const host = new URL(dest).hostname.replace(/^www\./, '');
      if (publisher === 'Live News' || /bing\.com/i.test(publisher)) {
        publisher = host;
      }
    } catch {
      // Keep fallback publisher
    }
    const snippet = stripHtmlAndEntities(item.snippet || item.title);
    out.push({
      title: stripHtmlAndEntities(item.title),
      uri: dest,
      snippet: snippet.slice(0, 560),
      publisher,
      provider: 'bing_news',
      publishedAt: item.pubDate || undefined,
      fetchedAt,
      relevanceScore: 0,
    });
  }
  return out;
}

export async function fetchHackerNewsLive(
  searchQuery: string,
  maxItems = 3,
): Promise<LiveSearchResultItem[]> {
  const clean = searchQuery.trim();
  if (clean.length < 2) return [];
  const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(clean)}&tags=story&hitsPerPage=${maxItems}`;
  const res = await fetchWithTimeout(url, 1600, undefined, 'hacker_news');
  if (!res) return [];
  const data = (await res.json().catch(() => null)) as {
    hits?: Array<{
      objectID?: string;
      title?: string;
      url?: string;
      points?: number;
      num_comments?: number;
      created_at?: string;
    }>;
  } | null;

  const fetchedAt = new Date().toISOString();
  return (data?.hits ?? [])
    .filter((h) => Boolean(h.title))
    .slice(0, maxItems)
    .map((h) => {
      const dest =
        (h.url && extractRealDestinationUrl(h.url)) ||
        `https://news.ycombinator.com/item?id=${encodeURIComponent(h.objectID || '')}`;
      return {
        title: stripHtmlAndDecode(h.title!),
        uri: dest,
        snippet: `Hacker News live story (${h.points ?? 0} points, ${h.num_comments ?? 0} comments${h.created_at ? `, posted ${h.created_at.slice(0, 10)}` : ''}): ${stripHtmlAndDecode(h.title!)}.`,
        publisher: 'Hacker News',
        provider: 'hacker_news' as const,
        publishedAt: h.created_at || undefined,
        fetchedAt,
        relevanceScore: 0,
      };
    });
}

function stripHtmlAndDecode(raw: string): string {
  return stripHtmlAndEntities(raw);
}

const GENERAL_CACHE_TTL_MS = 300_000;
const GENERAL_CACHE_MAX = 120;
const livePipelineCache = new Map<
  string,
  { expiresAt: number; payload: LiveInternetSearchResponse }
>();

export function clearLiveInternetCache(): void {
  livePipelineCache.clear();
}

export async function runLiveInternetSearchPipeline(
  query: string,
  options?: {
    isHindi?: boolean;
    isIndiaRegional?: boolean;
    isTechOrCoding?: boolean;
    maxResults?: number;
    bypassCache?: boolean;
  },
): Promise<LiveInternetSearchResponse> {
  const cleanQuery = query.trim().slice(0, 220);
  const fetchedAt = new Date().toISOString();
  const isTimeSensitive = isTimeSensitiveLiveQuery(cleanQuery);

  if (!cleanQuery) {
    return {
      query: cleanQuery,
      fetchedAt,
      isTimeSensitive: false,
      results: [],
      providersQueried: [],
      providersSucceeded: [],
      fromCache: false,
    };
  }

  const cacheKey = `${options?.isHindi ? 'hi' : 'en'}:${cleanQuery.toLowerCase()}`;
  if (!isTimeSensitive && !options?.bypassCache) {
    const hit = livePipelineCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return { ...hit.payload, fromCache: true };
    }
  }

  const focusTokens = extractSearchFocusTokens(cleanQuery);
  const providersQueried: LiveSearchProviderId[] = [
    'bing_web',
    'bing_news',
  ];
  const wantsTechHn =
    Boolean(options?.isTechOrCoding) ||
    /\b(ai|llm|react|node|python|javascript|typescript|rust|go|sql|postgres|sqlite|api|cloud|docker|linux|github|openai|apple|google|microsoft|nvidia|spacex|tech|software|programming|browser|security|tls|http|cve)\b/i.test(cleanQuery);
  if (wantsTechHn) providersQueried.push('hacker_news');

  const wantsWeather = /\b(weather|forecast|temperature|temp|raining|humidity)\b/i.test(cleanQuery);
  const wantsCrypto = /\b(bitcoin|btc|ethereum|eth|solana|sol|dogecoin|doge|xrp|ripple|cardano|ada|bnb|litecoin|ltc)\b/i.test(cleanQuery);
  const wantsFx = /\b(to|in|into|vs\.?|=)\b|\//i.test(cleanQuery);

  if (wantsWeather) providersQueried.push('open_meteo_weather');
  if (wantsCrypto) providersQueried.push('coingecko_crypto');
  if (wantsFx) providersQueried.push('exchange_rate_fx');

  const cleanWebQuery = buildCleanWebQuery(cleanQuery);
  const queryHasCjk = CJK_SCRIPT_RE.test(cleanQuery);

  const withBudget = <T,>(promise: Promise<T>, budgetMs: number, fallback: T): Promise<T> =>
    Promise.race([
      promise.catch(() => fallback),
      new Promise<T>((resolve) => setTimeout(() => resolve(fallback), budgetMs)),
    ]);

  const [
    weatherAns,
    cryptoAns,
    fxAns,
    bingWebItems,
    bingNewsItems,
    hnItems,
  ] = await Promise.all([
    wantsWeather ? withBudget(fetchLiveWeatherAnswer(cleanQuery), 2200, null) : Promise.resolve(null),
    wantsCrypto ? withBudget(fetchLiveCryptoAnswer(cleanQuery), 2000, null) : Promise.resolve(null),
    wantsFx ? withBudget(fetchLiveCurrencyAnswer(cleanQuery), 2000, null) : Promise.resolve(null),
    withBudget(fetchBingWebSearchRss(cleanWebQuery, { isHindi: options?.isHindi, maxItems: 6 }), 1950, []),
    isTimeSensitive
      ? withBudget(
          fetchBingNewsSearchRss(cleanWebQuery, {
            isHindi: options?.isHindi,
            isIndiaRegional: options?.isIndiaRegional,
            maxItems: 6,
          }),
          1950,
          [],
        )
      : Promise.resolve([]),
    wantsTechHn ? withBudget(fetchHackerNewsLive(cleanWebQuery, 3), 1750, []) : Promise.resolve([]),
  ]);

  const backupRssItems: LiveSearchResultItem[] = [];
  if (isTimeSensitive && bingNewsItems.length === 0) {
    const isTechNews = /\b(ai|tech|software|chip|nvidia|apple|google|microsoft|openai|spacex|rocket|cyber)\b/i.test(cleanWebQuery);
    const bbcUrl = isTechNews
      ? 'https://feeds.bbci.co.uk/news/technology/rss.xml'
      : 'https://feeds.bbci.co.uk/news/world/rss.xml';
    const [bbcRes, nprRes] = await Promise.all([
      fetchWithTimeout(bbcUrl, 1600, { Accept: 'application/rss+xml, text/xml' }, 'bbc_rss'),
      fetchWithTimeout('https://feeds.npr.org/1001/rss.xml', 1600, { Accept: 'application/rss+xml, text/xml' }, 'npr_rss'),
    ]);
    const parseFallbackFeed = async (
      resp: Response | null,
      provider: 'bbc_rss' | 'npr_rss',
      publisher: string,
    ): Promise<LiveSearchResultItem[]> => {
      if (!resp) return [];
      const xml = await resp.text().catch(() => '');
      if (!xml) return [];
      const mapped: Array<LiveSearchResultItem | null> = parseRssItems(xml, publisher, 4).map((it) => {
        const dest = extractRealDestinationUrl(it.link);
        if (!dest) return null;
        return {
          title: stripHtmlAndEntities(it.title),
          uri: dest,
          snippet: stripHtmlAndEntities(it.snippet || it.title).slice(0, 480),
          publisher,
          provider,
          publishedAt: it.pubDate || undefined,
          fetchedAt,
          relevanceScore: 0,
        };
      });
      return mapped.filter((x): x is LiveSearchResultItem => x !== null);
    };
    const [bbcList, nprList] = await Promise.all([
      parseFallbackFeed(bbcRes, 'bbc_rss', 'BBC News'),
      parseFallbackFeed(nprRes, 'npr_rss', 'NPR News'),
    ]);
    backupRssItems.push(...bbcList, ...nprList);
  }

  const directAnswer = weatherAns || cryptoAns || fxAns || undefined;
  const providersSucceeded: LiveSearchProviderId[] = [];
  if (weatherAns) providersSucceeded.push('open_meteo_weather');
  if (cryptoAns) {
    providersSucceeded.push(
      /Coinbase/i.test(cryptoAns.sourceTitle) ? 'coinbase_crypto' : 'coingecko_crypto',
    );
  }
  if (fxAns) {
    providersSucceeded.push(
      /Frankfurter/i.test(fxAns.sourceTitle) ? 'frankfurter_fx' : 'exchange_rate_fx',
    );
  }
  if (bingWebItems.length > 0) providersSucceeded.push('bing_web');
  if (bingNewsItems.length > 0) providersSucceeded.push('bing_news');
  if (hnItems.length > 0) providersSucceeded.push('hacker_news');
  if (backupRssItems.some((i) => i.provider === 'bbc_rss')) providersSucceeded.push('bbc_rss');
  if (backupRssItems.some((i) => i.provider === 'npr_rss')) providersSucceeded.push('npr_rss');

  // Deduplicate by normalized URL and enforce strict relevance + script hygiene (never leak off-topic noise)
  const seenUris = new Set<string>();
  const merged: LiveSearchResultItem[] = [];
  for (const item of [...bingWebItems, ...bingNewsItems, ...hnItems, ...backupRssItems]) {
    const key = item.uri.replace(/\/+$/, '').toLowerCase();
    if (seenUris.has(key)) continue;
    seenUris.add(key);

    // Filter out CJK shopping/localized pages on Latin/Hindi queries (container sits in asia-northeast1)
    if (!queryHasCjk && (CJK_SCRIPT_RE.test(item.title) || /\.co\.jp\b/i.test(item.publisher))) {
      continue;
    }

    const hay = `${item.title} ${item.snippet}`.toLowerCase();
    const hits = focusTokens.filter((tok) => hay.includes(tok)).length;
    if (focusTokens.length >= 2) {
      const minHits = item.provider === 'bing_web' ? Math.min(2, focusTokens.length) : 1;
      if (hits < minHits) continue;
    } else if (focusTokens.length === 1 && hits < 1) {
      continue;
    }

    const relevanceScore = scoreLiveResult(item, focusTokens, isTimeSensitive);
    merged.push({ ...item, relevanceScore });
  }

  merged.sort((a, b) => b.relevanceScore - a.relevanceScore);
  const finalResults = merged.slice(0, options?.maxResults ?? 8);

  const payload: LiveInternetSearchResponse = {
    query: cleanQuery,
    fetchedAt,
    isTimeSensitive,
    ...(directAnswer ? { directAnswer } : {}),
    results: finalResults,
    providersQueried,
    providersSucceeded,
    fromCache: false,
  };

  if (!isTimeSensitive && (finalResults.length > 0 || directAnswer)) {
    if (livePipelineCache.size >= GENERAL_CACHE_MAX) {
      const oldest = livePipelineCache.keys().next().value;
      if (oldest) livePipelineCache.delete(oldest);
    }
    livePipelineCache.set(cacheKey, {
      expiresAt: Date.now() + GENERAL_CACHE_TTL_MS,
      payload,
    });
  }

  return payload;
}
