/**
 * Vesper Core — Knowledge Time Machine & Knowledge Gap Radar
 *
 * 1. Knowledge Time Machine: compares dated snapshots, verified knowledge records,
 *    curated scientific & technical-specification historical anchors, and dated live
 *    web references to show how understandings or specs evolved over time.
 *    Supports natural-language evolution queries, year-range filtering, origin
 *    filtering, side-by-side period diffs, and contradiction/refinement detection.
 * 2. Knowledge Gap Radar: computes real per-domain coverage, freshness, reliability,
 *    and logged query gap counts across Vesper's 18 canonical knowledge domains.
 */

import type {
  KnowledgeGapLogEntry,
  KnowledgeTimelineSnapshot,
  ProvenanceOriginKind,
  VerifiedFact,
} from '../../src/types/assistant.ts';
import type { VesperCoreModule } from './contracts.ts';

export type TimeMachineCategory = 'scientific' | 'technical_spec' | 'general';
export type TimelineEntrySourceKind = 'snapshot' | 'verified_fact' | 'builtin_reference' | 'live_web';

export interface TimelineEntry {
  id: string;
  effectiveDate: string;
  periodLabel: string;
  summary: string;
  conclusion: string;
  originKind: ProvenanceOriginKind;
  sourceKind: TimelineEntrySourceKind;
  sourceTitle: string;
  sourceUrl?: string;
  confidence: 'high' | 'medium' | 'low';
  era: 'historical' | 'transitional' | 'current';
  specVersion?: string;
}

export interface TimelineEvolutionShift {
  fromDate: string;
  toDate: string;
  fromPeriod: string;
  toPeriod: string;
  description: string;
  kind: 'refinement' | 'contradiction' | 'expansion';
}

export interface TimelinePeriodComparison {
  fromEntryId: string;
  toEntryId: string;
  fromPeriod: string;
  toPeriod: string;
  fromDate: string;
  toDate: string;
  yearsElapsed: number;
  shiftKind: 'contradiction' | 'refinement' | 'expansion';
  whatWasThen: string;
  whatChangedNow: string;
  sourceUpgrade: string;
  summary: string;
}

export interface TimelineCatalogItem {
  id: string;
  topic: string;
  category: Exclude<TimeMachineCategory, 'general'>;
  spanLabel: string;
  description: string;
}

export interface KnowledgeTimeMachineReport {
  topic: string;
  category: TimeMachineCategory;
  appliedFilters: {
    fromYear?: number;
    toYear?: number;
    origin?: string;
    era?: string;
  };
  entries: TimelineEntry[];
  totalUnfilteredEntries: number;
  shifts: TimelineEvolutionShift[];
  comparison: TimelinePeriodComparison | null;
  historicalCount: number;
  transitionalCount: number;
  currentCount: number;
  summary: string;
  generatedAt: string;
}

export interface DetectedTimeMachineQuery {
  matched: boolean;
  topic: string;
  fromYear?: number;
  toYear?: number;
  category: TimeMachineCategory;
}

export interface KnowledgeDomainDef {
  id: string;
  label: string;
  keywords: RegExp;
}

export const VESPER_18_DOMAINS: KnowledgeDomainDef[] = [
  { id: 'general_knowledge', label: 'General Knowledge', keywords: /\b(encyclopedia|general|trivia|fact|world|culture|capital|country)\b/i },
  { id: 'mathematics', label: 'Mathematics', keywords: /\b(math|algebra|calculus|geometry|theorem|matrix|probability|statistics|equation|prime)\b/i },
  { id: 'physics', label: 'Physics', keywords: /\b(physics|quantum|relativity|gravity|gravitational|black holes?|thermodynamics|photons?|energy|mechanics|waves?)\b/i },
  { id: 'chemistry', label: 'Chemistry', keywords: /\b(chemistry|molecule|atom|reaction|acid|base|element|compound|bond|periodic)\b/i },
  { id: 'biology', label: 'Biology', keywords: /\b(biology|cell|dna|rna|gene|protein|evolution|ecology|organism|enzyme|neuron|crispr)\b/i },
  { id: 'computer_science', label: 'Computer Science', keywords: /\b(algorithm|data structure|complexity|compiler|operating system|network|graph|binary|hash|distributed)\b/i },
  { id: 'programming', label: 'Programming', keywords: /\b(code|typescript|javascript|ecmascript|python|rust|go|java|react|node|sql|sqlite|api|debug|software|git|html|css|http|tls)\b/i },
  { id: 'artificial_intelligence', label: 'Artificial Intelligence', keywords: /\b(ai|artificial intelligence|llm|neural|transformer|machine learning|embedding|rag|training|model)\b/i },
  { id: 'engineering', label: 'Engineering', keywords: /\b(engineering|circuit|structural|mechanical|civil|electrical|robotics|control system|cad|thermal)\b/i },
  { id: 'astronomy', label: 'Astronomy', keywords: /\b(astronomy|space|planet|star|galaxy|telescope|orbit|nasa|isro|mars|exoplanet|cosmos)\b/i },
  { id: 'history', label: 'History', keywords: /\b(history|ancient|empire|war|century|treaty|revolution|medieval|civilization|historical)\b/i },
  { id: 'geography', label: 'Geography', keywords: /\b(geography|continent|river|mountain|climate|ocean|region|latitude|longitude|border)\b/i },
  { id: 'economics', label: 'Economics', keywords: /\b(economics|inflation|gdp|currency|market|monetary|fiscal|trade|interest rate|supply|demand)\b/i },
  { id: 'business', label: 'Business', keywords: /\b(business|startup|strategy|revenue|pricing|product|saas|marketing|operations|management)\b/i },
  { id: 'literature', label: 'Literature', keywords: /\b(literature|novel|poetry|author|drama|narrative|shakespeare|book|literary|fiction)\b/i },
  { id: 'languages', label: 'Languages', keywords: /\b(language|hindi|english|hinglish|grammar|translation|syntax|linguistics|vocabulary|script)\b/i },
  { id: 'technology', label: 'Technology', keywords: /\b(technology|semiconductor|cloud|hardware|5g|battery|security|cyber|web|device|chip|quic|ssl)\b/i },
  { id: 'research_methodology', label: 'Research Methodology', keywords: /\b(research|methodology|hypothesis|experiment|citation|peer review|benchmark|dataset|license|validation)\b/i },
];

export type DomainHealthStatus = 'strong' | 'moderate' | 'weak' | 'outdated' | 'missing';

export interface KnowledgeRadarDomainMetric {
  domainId: string;
  label: string;
  factCount: number;
  withSourceCount: number;
  staleCount: number;
  openGapCount: number;
  strengthScore: number; // 0..100
  freshnessScore: number; // 0..100
  provenanceScore: number; // 0..100
  status: DomainHealthStatus;
  recommendedAction: string;
}

export interface KnowledgeGapRadarReport {
  overallScore: number;
  strongDomains: number;
  weakOrMissingDomains: number;
  outdatedDomains: number;
  totalFacts: number;
  totalOpenGaps: number;
  domains: KnowledgeRadarDomainMetric[];
  topGaps: KnowledgeGapLogEntry[];
  capturedAt: string;
}

export function classifyDomainId(text: string): string {
  const sample = text.trim();
  if (!sample) return 'general_knowledge';
  for (const domain of VESPER_18_DOMAINS) {
    if (domain.id === 'general_knowledge') continue;
    if (domain.keywords.test(sample)) {
      return domain.id;
    }
  }
  return 'general_knowledge';
}

function tokenizeWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3),
  );
}

function truncateAtWord(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const boundary = lastSpace > Math.floor(maxLen * 0.5) ? sliced.slice(0, lastSpace) : sliced;
  return `${boundary.replace(/[,;:\-–—\s]+$/, '')}…`;
}

const NEGATION_RE = /\b(not|no longer|disproved|refuted|invalidated|obsolete|deprecated|removed|replaced|vulnerable|broken|retired|incorrect|false|superseded)\b/i;
const REVERSAL_RE = /\b(however|instead|revised|superseded|overturned|contrary|corrected|eliminated|mandated|replaced)\b/i;

function classifyPairShift(prev: Pick<TimelineEntry, 'summary' | 'conclusion' | 'periodLabel'>, curr: Pick<TimelineEntry, 'summary' | 'conclusion' | 'periodLabel'>): {
  kind: TimelineEvolutionShift['kind'];
  description: string;
  identical: boolean;
} {
  const prevText = `${prev.summary} ${prev.conclusion}`;
  const currText = `${curr.summary} ${curr.conclusion}`;

  const prevNeg = NEGATION_RE.test(prevText);
  const currNeg = NEGATION_RE.test(currText);
  const prevWords = tokenizeWords(prevText);
  const currWords = tokenizeWords(currText);
  let overlap = 0;
  for (const w of currWords) {
    if (prevWords.has(w)) overlap += 1;
  }
  const union = prevWords.size + currWords.size - overlap;
  const jaccard = union > 0 ? overlap / union : 0;

  if (prevNeg !== currNeg || REVERSAL_RE.test(currText)) {
    return {
      kind: 'contradiction',
      description: `Later evidence in ${curr.periodLabel} revised, replaced, or contradicted the earlier view from ${prev.periodLabel}.`,
      identical: false,
    };
  }
  if (jaccard >= 0.72) {
    return {
      kind: 'refinement',
      description: `Substantively aligned between ${prev.periodLabel} and ${curr.periodLabel}.`,
      identical: true,
    };
  }
  if (jaccard >= 0.22) {
    return {
      kind: 'refinement',
      description: `Understanding or specification refined between ${prev.periodLabel} and ${curr.periodLabel} while retaining core concepts.`,
      identical: false,
    };
  }
  return {
    kind: 'expansion',
    description: `Updated from "${prev.periodLabel}" with new discoveries, capabilities, or specification changes.`,
    identical: false,
  };
}

export function detectTimelineShifts(entries: TimelineEntry[]): TimelineEvolutionShift[] {
  const shifts: TimelineEvolutionShift[] = [];
  for (let i = 1; i < entries.length; i += 1) {
    const prev = entries[i - 1];
    const curr = entries[i];
    const pair = classifyPairShift(prev, curr);
    if (pair.identical) continue;
    shifts.push({
      fromDate: prev.effectiveDate,
      toDate: curr.effectiveDate,
      fromPeriod: prev.periodLabel,
      toPeriod: curr.periodLabel,
      description: pair.description,
      kind: pair.kind,
    });
  }
  return shifts.slice(0, 14);
}

export function compareTimelineEntries(
  earlier: TimelineEntry,
  later: TimelineEntry,
): TimelinePeriodComparison {
  const from = earlier.effectiveDate <= later.effectiveDate ? earlier : later;
  const to = earlier.effectiveDate <= later.effectiveDate ? later : earlier;
  const fromMs = Date.parse(from.effectiveDate);
  const toMs = Date.parse(to.effectiveDate);
  const yearsElapsed =
    Number.isFinite(fromMs) && Number.isFinite(toMs)
      ? Math.max(0, Number(((toMs - fromMs) / (365.25 * 24 * 60 * 60 * 1000)).toFixed(1)))
      : 0;
  const pair = classifyPairShift(from, to);
  const sourceUpgrade = `${from.sourceTitle} (${from.effectiveDate.slice(0, 4)}) → ${to.sourceTitle} (${to.effectiveDate.slice(0, 4)})`;

  return {
    fromEntryId: from.id,
    toEntryId: to.id,
    fromPeriod: from.periodLabel,
    toPeriod: to.periodLabel,
    fromDate: from.effectiveDate,
    toDate: to.effectiveDate,
    yearsElapsed,
    shiftKind: pair.kind,
    whatWasThen: from.conclusion || from.summary,
    whatChangedNow: to.conclusion || to.summary,
    sourceUpgrade,
    summary: `Across ${yearsElapsed} year(s) (${from.effectiveDate.slice(0, 4)} → ${to.effectiveDate.slice(0, 4)}), classified as "${pair.kind}": ${pair.description}`,
  };
}

interface BuiltinTimelinePreset {
  id: string;
  pattern: RegExp;
  canonicalTopic: string;
  category: Exclude<TimeMachineCategory, 'general'>;
  spanLabel: string;
  description: string;
  entries: Omit<TimelineEntry, 'id' | 'sourceKind'>[];
}

const BUILTIN_HISTORICAL_EVOLUTION: BuiltinTimelinePreset[] = [
  // ---- SCIENTIFIC UNDERSTANDINGS ----
  {
    id: 'black-holes',
    pattern: /\bblack\s*holes?\b/i,
    canonicalTopic: 'Black Holes',
    category: 'scientific',
    spanLabel: '1916 – 2022',
    description: 'From Schwarzschild mathematical singularity to Hawking radiation, LIGO mergers, and EHT direct imaging.',
    entries: [
      {
        effectiveDate: '1916-01-13',
        periodLabel: '1916 (Theoretical Prediction)',
        summary: 'Karl Schwarzschild derived the first exact solution to Einstein’s field equations predicting an event horizon boundary.',
        conclusion: 'Treated initially as a mathematical curiosity rather than a real physical object.',
        originKind: 'historical_record',
        sourceTitle: 'Schwarzschild solution (General Relativity)',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '1974-03-01',
        periodLabel: '1967–1974 (Astrophysical Reality & Hawking Radiation)',
        summary: 'Cygnus X-1 provided strong observational evidence for stellar black holes; Stephen Hawking showed quantum effects near event horizons emit thermal radiation.',
        conclusion: 'Revised classical view: black holes are real astrophysical remnants and are not strictly eternal or completely black.',
        originKind: 'historical_record',
        sourceTitle: 'Hawking (1974), Nature — Black hole explosions?',
        confidence: 'high',
        era: 'transitional',
      },
      {
        effectiveDate: '2015-09-14',
        periodLabel: '2015 (Gravitational Wave Detection)',
        summary: 'LIGO directly observed gravitational waves (GW150914) produced by two merging stellar-mass black holes 1.3 billion light-years away.',
        conclusion: 'Confirmed dynamic binary black hole mergers experimentally via spacetime ripples.',
        originKind: 'verified_information',
        sourceTitle: 'LIGO Scientific Collaboration (PRL 2016)',
        sourceUrl: 'https://www.ligo.caltech.edu/news/ligo20160211',
        confidence: 'high',
        era: 'transitional',
      },
      {
        effectiveDate: '2022-05-12',
        periodLabel: '2019–2022 (Event Horizon Imaging)',
        summary: 'Event Horizon Telescope captured horizon-scale images of supermassive black holes M87* (2019) and Sagittarius A* (2022) at the Milky Way center.',
        conclusion: 'Black hole shadows and accretion geometry are directly observed with global interferometry.',
        originKind: 'verified_information',
        sourceTitle: 'Event Horizon Telescope Collaboration',
        sourceUrl: 'https://eventhorizontelescope.org/',
        confidence: 'high',
        era: 'current',
      },
    ],
  },
  {
    id: 'quantum-mechanics',
    pattern: /\bquantum(?:\s+mechanics|\s+theory|\s+physics|\s+computing)?\b/i,
    canonicalTopic: 'Quantum Mechanics',
    category: 'scientific',
    spanLabel: '1900 – 2025',
    description: 'Evolution from Planck quanta and Copenhagen formalism to Bell tests and fault-tolerant logical qubits.',
    entries: [
      {
        effectiveDate: '1900-12-14',
        periodLabel: '1900 (Energy Quantization)',
        summary: 'Max Planck proposed that blackbody radiation is emitted in discrete energy packets (quanta), departing from continuous classical physics.',
        conclusion: 'Replaced continuous classical emission with quantized energy exchange (E = hf).',
        originKind: 'historical_record',
        sourceTitle: 'Planck (1900) — German Physical Society',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '1927-10-24',
        periodLabel: '1925–1927 (Wave/Matrix Mechanics & Uncertainty)',
        summary: 'Heisenberg, Schrödinger, and Born formulated modern quantum mechanics; the Solvay Conference crystallized probabilistic wavefunctions and the uncertainty principle.',
        conclusion: 'Overturned strict classical determinism in favor of probabilistic amplitudes and complementarity.',
        originKind: 'historical_record',
        sourceTitle: 'Fifth Solvay International Conference (1927)',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '1964-11-04',
        periodLabel: '1964–1982 (Bell’s Theorem & Entanglement Tests)',
        summary: 'John Bell derived measurable inequalities distinguishing quantum mechanics from local hidden variables; Alain Aspect’s 1982 experiments violated Bell’s bounds.',
        conclusion: 'Refuted local hidden-variable models; quantum entanglement became experimentally verified.',
        originKind: 'historical_record',
        sourceTitle: 'Bell (1964) & Aspect et al. (1982)',
        confidence: 'high',
        era: 'transitional',
      },
      {
        effectiveDate: '2024-12-09',
        periodLabel: '2019–Present (Error-Corrected Quantum Processors)',
        summary: 'Focus shifted from raw physical qubit count to surface-code quantum error correction demonstrating below-threshold logical error scaling.',
        conclusion: 'Quantum engineering now targets fault-tolerant logical qubits rather than noisy intermediate-scale demos alone.',
        originKind: 'verified_information',
        sourceTitle: 'Contemporary Quantum Error Correction Benchmarks (Nature 2024)',
        confidence: 'high',
        era: 'current',
      },
    ],
  },
  {
    id: 'crispr',
    pattern: /\b(crispr|cas9|gene\s*editing|prime\s*editing)\b/i,
    canonicalTopic: 'CRISPR & Gene Editing',
    category: 'scientific',
    spanLabel: '2012 – 2026',
    description: 'Progression from programmable Cas9 DNA cutting to base/prime editing and first approved human therapies.',
    entries: [
      {
        effectiveDate: '2012-06-28',
        periodLabel: '2012 (Programmable CRISPR-Cas9)',
        summary: 'Doudna and Charpentier demonstrated RNA-guided Cas9 could be programmed to cut specific DNA sequences in vitro.',
        conclusion: 'Established CRISPR-Cas9 as a low-cost, programmable molecular scissors platform.',
        originKind: 'historical_record',
        sourceTitle: 'Jinek et al., Science (2012)',
        sourceUrl: 'https://www.science.org/doi/10.1126/science.1225829',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '2019-10-21',
        periodLabel: '2016–2019 (Base & Prime Editing)',
        summary: 'Base editing and prime editing enabled single-nucleotide conversions and precise insertions without inducing double-strand DNA breaks.',
        conclusion: 'Superseded double-strand break editing for many point-mutation tasks by lowering unintended indels.',
        originKind: 'historical_record',
        sourceTitle: 'Anzalone et al., Nature (2019)',
        confidence: 'high',
        era: 'transitional',
      },
      {
        effectiveDate: '2023-12-08',
        periodLabel: '2023 (First Regulatory Approvals)',
        summary: 'UK MHRA and US FDA approved exagamglogene autotemcel (Casgevy), the first CRISPR-based therapy for sickle cell disease and beta-thalassemia.',
        conclusion: 'Moved CRISPR from laboratory research tool to regulated ex-vivo clinical medicine.',
        originKind: 'verified_information',
        sourceTitle: 'FDA Approval Announcement (Dec 2023)',
        sourceUrl: 'https://www.fda.gov/',
        confidence: 'high',
        era: 'current',
      },
    ],
  },
  {
    id: 'climate-science',
    pattern: /\b(climate\s*(?:science|change)|global\s+warming|greenhouse\s+(?:effect|gas))\b/i,
    canonicalTopic: 'Climate Science',
    category: 'scientific',
    spanLabel: '1896 – 2023',
    description: 'From Arrhenius CO2 sensitivity estimates to the Keeling Curve and IPCC AR6 attribution assessments.',
    entries: [
      {
        effectiveDate: '1896-04-01',
        periodLabel: '1896 (Arrhenius CO2 Estimate)',
        summary: 'Svante Arrhenius calculated how doubling atmospheric carbon dioxide would alter surface radiative equilibrium and global temperatures.',
        conclusion: 'Introduced quantitative greenhouse sensitivity as a physical hypothesis.',
        originKind: 'historical_record',
        sourceTitle: 'Arrhenius (1896), Philosophical Magazine',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '1958-03-29',
        periodLabel: '1958 (Continuous Mauna Loa Record)',
        summary: 'Charles David Keeling began high-precision continuous atmospheric CO2 monitoring at Mauna Loa Observatory.',
        conclusion: 'Replaced sparse estimates with an unbroken empirical record demonstrating rising global CO2.',
        originKind: 'historical_record',
        sourceTitle: 'Scripps Institution of Oceanography — Keeling Curve',
        sourceUrl: 'https://keelingcurve.ucsd.edu/',
        confidence: 'high',
        era: 'transitional',
      },
      {
        effectiveDate: '2023-03-20',
        periodLabel: '2021–2023 (IPCC AR6 Attribution)',
        summary: 'IPCC Sixth Assessment Report synthesized paleoclimate, satellite, and coupled climate-model evidence quantifying anthropogenic warming attribution.',
        conclusion: 'Moved from theoretical sensitivity to high-confidence observational attribution and regional risk projections.',
        originKind: 'verified_information',
        sourceTitle: 'IPCC Sixth Assessment Synthesis Report (2023)',
        sourceUrl: 'https://www.ipcc.ch/report/ar6/syr/',
        confidence: 'high',
        era: 'current',
      },
    ],
  },
  // ---- TECHNICAL SPECIFICATIONS ----
  {
    id: 'tls-https',
    pattern: /\b(tls|ssl|https\s+(?:spec|protocol|encryption))\b/i,
    canonicalTopic: 'TLS / HTTPS',
    category: 'technical_spec',
    spanLabel: '1996 – 2025',
    description: 'Security protocol evolution from SSL 3.0 and TLS 1.0 to TLS 1.3 (RFC 8446) and post-quantum hybrid key exchange.',
    entries: [
      {
        effectiveDate: '1996-11-18',
        periodLabel: '1996 (SSL 3.0)',
        specVersion: 'SSL 3.0',
        summary: 'Netscape published SSL 3.0 supporting RC4, DES, and MD5/SHA-1MAC handshakes over TCP.',
        conclusion: 'Later deprecated and replaced due to POODLE padding-oracle and weak-cipher vulnerabilities.',
        originKind: 'historical_record',
        sourceTitle: 'RFC 6101 (Historical SSL 3.0)',
        sourceUrl: 'https://datatracker.ietf.org/doc/html/rfc6101',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '1999-01-01',
        periodLabel: '1999 (TLS 1.0 — RFC 2246)',
        specVersion: 'TLS 1.0',
        summary: 'IETF standardized TLS 1.0 based on SSL 3.0 with HMAC-based pseudorandom functions.',
        conclusion: 'Formalized open internet transport security; formally deprecated by RFC 8996 in 2021.',
        originKind: 'historical_record',
        sourceTitle: 'RFC 2246 / RFC 8996 Deprecation',
        sourceUrl: 'https://datatracker.ietf.org/doc/html/rfc2246',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '2008-08-01',
        periodLabel: '2008 (TLS 1.2 — RFC 5246)',
        specVersion: 'TLS 1.2',
        summary: 'Introduced SHA-256 cipher suites and authenticated encryption (AEAD such as AES-GCM), replacing MD5/SHA-1 defaults.',
        conclusion: 'Became the long-lived baseline for HTTPS, though legacy RSA key exchange lacked forward secrecy unless ECDHE was configured.',
        originKind: 'historical_record',
        sourceTitle: 'RFC 5246 — TLS Protocol Version 1.2',
        sourceUrl: 'https://datatracker.ietf.org/doc/html/rfc5246',
        confidence: 'high',
        era: 'transitional',
      },
      {
        effectiveDate: '2018-08-10',
        periodLabel: '2018 (TLS 1.3 — RFC 8446)',
        specVersion: 'TLS 1.3',
        summary: 'Removed static RSA key transport, RC4, CBC, SHA-1, and compression; mandated ephemeral forward secrecy and reduced full handshake latency to 1-RTT (with optional 0-RTT).',
        conclusion: 'Deprecated legacy ciphers and cut connection latency while enforcing AEAD + forward secrecy by design.',
        originKind: 'verified_information',
        sourceTitle: 'RFC 8446 — The TLS Protocol Version 1.3',
        sourceUrl: 'https://datatracker.ietf.org/doc/html/rfc8446',
        confidence: 'high',
        era: 'current',
      },
      {
        effectiveDate: '2024-08-13',
        periodLabel: '2024–Present (Post-Quantum Hybrid Key Exchange)',
        specVersion: 'TLS 1.3 + ML-KEM',
        summary: 'NIST finalized FIPS 203 (ML-KEM), and browsers/CDNs rolled out hybrid X25519MLKEM768 key agreement inside TLS 1.3 handshakes.',
        conclusion: 'Extends TLS 1.3 against harvest-now, decrypt-later quantum attacks without abandoning classical ECDHE guarantees.',
        originKind: 'verified_information',
        sourceTitle: 'NIST FIPS 203 (ML-KEM) & IETF Hybrid TLS Drafts',
        sourceUrl: 'https://csrc.nist.gov/pubs/fips/203/final',
        confidence: 'high',
        era: 'current',
      },
    ],
  },
  {
    id: 'http-protocol',
    pattern: /\bhttp(?:\/[123]|s?\s+protocol|\s+spec)?\b/i,
    canonicalTopic: 'HTTP Protocol',
    category: 'technical_spec',
    spanLabel: '1996 – 2022',
    description: 'From text-based HTTP/1.0 connections to multiplexed HTTP/2 framing and QUIC-based HTTP/3.',
    entries: [
      {
        effectiveDate: '1996-05-01',
        periodLabel: '1996 (HTTP/1.0 — RFC 1945)',
        specVersion: 'HTTP/1.0',
        summary: 'Formalized request/response headers, status codes, and MIME types, typically opening a new TCP connection per resource.',
        conclusion: 'Enabled early web media growth but incurred high handshake overhead on multi-asset pages.',
        originKind: 'historical_record',
        sourceTitle: 'RFC 1945 — HTTP/1.0',
        sourceUrl: 'https://datatracker.ietf.org/doc/html/rfc1945',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '1999-06-01',
        periodLabel: '1999 (HTTP/1.1 — RFC 2616)',
        specVersion: 'HTTP/1.1',
        summary: 'Added persistent keep-alive connections, chunked transfer encoding, Host headers, and improved caching controls.',
        conclusion: 'Standardized virtual hosting and connection reuse, though HTTP head-of-line blocking remained.',
        originKind: 'historical_record',
        sourceTitle: 'RFC 2616 / RFC 9112 — HTTP/1.1',
        sourceUrl: 'https://datatracker.ietf.org/doc/html/rfc9112',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '2015-05-14',
        periodLabel: '2015 (HTTP/2 — RFC 7540)',
        specVersion: 'HTTP/2',
        summary: 'Replaced plain-text wire framing with binary multiplexed streams, HPACK header compression, and stream prioritization over a single TCP connection.',
        conclusion: 'Replaced HTTP/1.1 text framing with multiplexed binary streams; TCP-level packet loss could still stall all streams.',
        originKind: 'historical_record',
        sourceTitle: 'RFC 7540 / RFC 9113 — HTTP/2',
        sourceUrl: 'https://datatracker.ietf.org/doc/html/rfc9113',
        confidence: 'high',
        era: 'transitional',
      },
      {
        effectiveDate: '2022-06-06',
        periodLabel: '2022 (HTTP/3 — RFC 9114)',
        specVersion: 'HTTP/3',
        summary: 'Moved HTTP semantics onto QUIC over UDP with built-in TLS 1.3 encryption, independent stream recovery, and connection migration.',
        conclusion: 'Eliminated TCP head-of-line blocking and improved resilience on lossy mobile networks.',
        originKind: 'verified_information',
        sourceTitle: 'RFC 9114 — HTTP/3',
        sourceUrl: 'https://datatracker.ietf.org/doc/html/rfc9114',
        confidence: 'high',
        era: 'current',
      },
    ],
  },
  {
    id: 'llms',
    pattern: /\b(large language models?|llms?|transformers?|gpt)\b/i,
    canonicalTopic: 'Large Language Models',
    category: 'technical_spec',
    spanLabel: '2017 – Present',
    description: 'Shift from raw Transformer scaling to instruction tuning, retrieval grounding, and explicit verification.',
    entries: [
      {
        effectiveDate: '2017-06-12',
        periodLabel: '2017 (Transformer Architecture)',
        specVersion: 'Transformer',
        summary: 'Self-attention replaced recurrent sequence processing in neural sequence modeling.',
        conclusion: 'Enabled parallel training at scale for language understanding and translation.',
        originKind: 'historical_record',
        sourceTitle: 'Attention Is All You Need (arXiv:1706.03762)',
        sourceUrl: 'https://arxiv.org/abs/1706.03762',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '2020-05-28',
        periodLabel: '2020–2022 (In-Context Learning & RLHF)',
        specVersion: 'GPT-3 / InstructGPT',
        summary: 'Scaling autoregressive models unlocked few-shot prompting; instruction tuning and RLHF improved human alignment.',
        conclusion: 'General-purpose conversational assistants became viable across coding, writing, and Q&A.',
        originKind: 'historical_record',
        sourceTitle: 'Foundation Model Scaling & Alignment Era',
        confidence: 'high',
        era: 'transitional',
      },
      {
        effectiveDate: '2025-01-01',
        periodLabel: '2024–Present (Retrieval, Verification & Local Tooling)',
        specVersion: 'RAG + Tooling',
        summary: 'Focus shifted beyond raw model size toward grounding, citation provenance, structured tool execution, and explicit verification.',
        conclusion: 'Reliable AI systems pair retrieval/verification pipelines with clear uncertainty reporting instead of relying solely on parametric memory.',
        originKind: 'verified_information',
        sourceTitle: 'Current Production AI Architecture Patterns',
        confidence: 'high',
        era: 'current',
      },
    ],
  },
  {
    id: 'sqlite',
    pattern: /\bsqlite\b/i,
    canonicalTopic: 'SQLite',
    category: 'technical_spec',
    spanLabel: '2000 – 2025',
    description: 'Evolution from embedded gdbm replacement to WAL concurrency, JSONB, and STRICT typed schemas.',
    entries: [
      {
        effectiveDate: '2000-08-17',
        periodLabel: '2000 (SQLite 1.0)',
        specVersion: '1.0',
        summary: 'D. Richard Hipp released SQLite 1.0 as an embedded SQL engine backed by gdbm files.',
        conclusion: 'Demonstrated zero-configuration in-process SQL without a standalone database daemon.',
        originKind: 'historical_record',
        sourceTitle: 'SQLite Release History',
        sourceUrl: 'https://www.sqlite.org/chronology.html',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '2004-06-18',
        periodLabel: '2004 (SQLite 3.0 File Format)',
        specVersion: '3.0',
        summary: 'Introduced manifest typing, UTF-8/UTF-16 support, BLOBs, and a cross-platform single-file B-tree format that remains backward-compatible.',
        conclusion: 'Replaced v2 storage format with the durable single-file standard used across billions of devices.',
        originKind: 'historical_record',
        sourceTitle: 'SQLite Version 3 Documentation',
        sourceUrl: 'https://www.sqlite.org/version3.html',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '2010-07-21',
        periodLabel: '2010 (Write-Ahead Logging — WAL)',
        specVersion: '3.7.0',
        summary: 'Added WAL journal mode allowing concurrent readers and one writer without blocking read transactions.',
        conclusion: 'Revised earlier rollback-journal locking limits, unlocking production web-server read concurrency.',
        originKind: 'historical_record',
        sourceTitle: 'SQLite WAL Specification',
        sourceUrl: 'https://www.sqlite.org/wal.html',
        confidence: 'high',
        era: 'transitional',
      },
      {
        effectiveDate: '2024-01-15',
        periodLabel: '2021–2024 (STRICT Tables & JSONB)',
        specVersion: '3.37–3.45',
        summary: 'Added opt-in STRICT table type enforcement (2021) and binary JSONB storage/functions (2024) for faster document queries.',
        conclusion: 'Closed the ergonomics gap with server RDBMSs while retaining embedded zero-network speed.',
        originKind: 'verified_information',
        sourceTitle: 'SQLite Release Notes (3.37 & 3.45)',
        sourceUrl: 'https://www.sqlite.org/stricttables.html',
        confidence: 'high',
        era: 'current',
      },
    ],
  },
  {
    id: 'ecmascript',
    pattern: /\b(ecmascript|javascript\s+(?:spec|evolution|history)|es2015|es6)\b/i,
    canonicalTopic: 'ECMAScript / JavaScript',
    category: 'technical_spec',
    spanLabel: '1999 – 2025',
    description: 'Annual standardization evolution from ES3 callbacks to ES2015 modules and modern async/immutable APIs.',
    entries: [
      {
        effectiveDate: '1999-12-01',
        periodLabel: '1999 (ES3)',
        specVersion: 'ES3',
        summary: 'Added regular expressions, try/catch exception handling, and tighter string handling to early browser scripting.',
        conclusion: 'Stabilized core JS syntax for nearly a decade until ES5.',
        originKind: 'historical_record',
        sourceTitle: 'ECMA-262 3rd Edition',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '2009-12-03',
        periodLabel: '2009 (ES5)',
        specVersion: 'ES5',
        summary: 'Introduced strict mode, JSON.parse/stringify, Object.defineProperty, and functional array methods (map/filter/reduce).',
        conclusion: 'Replaced ad-hoc polyfills with standardized runtime safety and JSON support.',
        originKind: 'historical_record',
        sourceTitle: 'ECMA-262 5th Edition',
        confidence: 'high',
        era: 'historical',
      },
      {
        effectiveDate: '2015-06-17',
        periodLabel: '2015 (ES2015 / ES6)',
        specVersion: 'ES2015',
        summary: 'Shipped native modules, Promises, classes, let/const, arrow functions, destructuring, and iterators; switched TC39 to yearly releases.',
        conclusion: 'Modernized JS from a loose scripting dialect into a modular application language.',
        originKind: 'historical_record',
        sourceTitle: 'TC39 — ECMA-262 6th Edition',
        sourceUrl: 'https://tc39.es/ecma262/',
        confidence: 'high',
        era: 'transitional',
      },
      {
        effectiveDate: '2023-06-27',
        periodLabel: '2020–2024 (Immutable Arrays & Modern Async)',
        specVersion: 'ES2023–ES2024',
        summary: 'Added optional chaining, nullish coalescing, top-level await, non-mutating array helpers (toSorted, toReversed), and Promise.withResolvers.',
        conclusion: 'Prioritized safer immutable defaults and ergonomic asynchronous code across browsers and Node.js.',
        originKind: 'verified_information',
        sourceTitle: 'TC39 Finished Proposals',
        sourceUrl: 'https://github.com/tc39/proposals/blob/main/finished-proposals.md',
        confidence: 'high',
        era: 'current',
      },
    ],
  },
];

export const TIME_MACHINE_CATALOG: TimelineCatalogItem[] = BUILTIN_HISTORICAL_EVOLUTION.map((p) => ({
  id: p.id,
  topic: p.canonicalTopic,
  category: p.category,
  spanLabel: p.spanLabel,
  description: p.description,
}));

const EVOLUTION_QUERY_PATTERNS: RegExp[] = [
  /(?:show\s+me\s+)?how\s+(?:(?:has|have|did)\s+)?(?:our\s+understanding\s+of\s+)?(.+?)\s+(?:(?:has|have|had)\s+)?(?:evolved|changed|progressed|developed)(?:\s+over\s+time|\s+across\s+.*|\s+from\s+.*)?[?.!]*$/i,
  /(?:evolution|timeline|history)\s+of\s+(.+?)(?:\s+over\s+time|\s+from\s+.*)?[?.!]*$/i,
  /compare\s+(?:historical|past|earlier|old)\s+(?:vs\.?|versus|and|to)\s+(?:current|modern|latest)\s+(?:understanding|views?|specs?|specifications?)?\s*(?:of|on|for)\s+(.+?)[?.!]*$/i,
  /how\s+(?:has|have)\s+(.+?)\s+spec(?:ification)?s?\s+(?:evolved|changed)[?.!]*$/i,
];

export function extractYearRange(text: string): { fromYear?: number; toYear?: number } {
  const fromToMatch = text.match(/\bfrom\s+(19\d{2}|20\d{2})\s+(?:to|through|until|-|–)\s+(19\d{2}|20\d{2})\b/i);
  if (fromToMatch) {
    const a = Number(fromToMatch[1]);
    const b = Number(fromToMatch[2]);
    return { fromYear: Math.min(a, b), toYear: Math.max(a, b) };
  }
  const dashMatch = text.match(/\b(19\d{2}|20\d{2})\s*(?:-|–|to)\s*(19\d{2}|20\d{2})\b/i);
  if (dashMatch) {
    const a = Number(dashMatch[1]);
    const b = Number(dashMatch[2]);
    return { fromYear: Math.min(a, b), toYear: Math.max(a, b) };
  }
  const sinceMatch = text.match(/\bsince\s+(19\d{2}|20\d{2})\b/i);
  if (sinceMatch) {
    return { fromYear: Number(sinceMatch[1]) };
  }
  return {};
}

export function extractEffectiveDateFromText(text: string, fallbackIso: string): string {
  const isoMatch = text.match(/\b((?:19|20)\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) return isoMatch[0];
  const ymMatch = text.match(/\b((?:19|20)\d{2})-(0[1-9]|1[0-2])\b/);
  if (ymMatch) return `${ymMatch[1]}-${ymMatch[2]}-01`;
  const yearMatch = text.match(/\b((?:19|20)\d{2})\b/);
  if (yearMatch) {
    const year = Number(yearMatch[1]);
    if (year >= 1900 && year <= new Date().getUTCFullYear() + 1) {
      return `${year}-01-01`;
    }
  }
  return fallbackIso.slice(0, 10);
}

export function inferTimeMachineCategory(topic: string): TimeMachineCategory {
  for (const preset of BUILTIN_HISTORICAL_EVOLUTION) {
    if (preset.pattern.test(topic)) return preset.category;
  }
  if (/\b(rfc|spec|specification|protocol|api|http|tls|ssl|sql|sqlite|postgres|ecmascript|javascript|typescript|oauth|llm|transformer|version|standard)\b/i.test(topic)) {
    return 'technical_spec';
  }
  if (/\b(physics|black hole|quantum|relativity|crispr|dna|gene|climate|astronomy|chemistry|biology|medicine|vaccine|atom|gravity)\b/i.test(topic)) {
    return 'scientific';
  }
  return 'general';
}

export function detectTimeMachineQuery(rawText: string): DetectedTimeMachineQuery {
  const text = rawText.trim();
  if (!text || text.length < 6) {
    return { matched: false, topic: '', category: 'general' };
  }
  // Never steal website/video/image build requests
  if (/\b(build|create|generate|make)\s+(?:a|an|me)?\s*(?:website|webpage|web app|app|video|poster|logo|image|game)\b/i.test(text)) {
    return { matched: false, topic: '', category: 'general' };
  }

  const { fromYear, toYear } = extractYearRange(text);
  for (const re of EVOLUTION_QUERY_PATTERNS) {
    const m = text.match(re);
    if (m && m[1]) {
      const cleanedTopic = m[1]
        .replace(/\b(?:from\s+(?:19|20)\d{2}.*|since\s+(?:19|20)\d{2}.*|over\s+time|across\s+sources?|in\s+history)\b/gi, '')
        .replace(/^(?:the|our|an?|about)\s+/i, '')
        .replace(/[?.!,;:]+$/g, '')
        .trim();
      if (cleanedTopic.length >= 2) {
        return {
          matched: true,
          topic: cleanedTopic.slice(0, 100),
          fromYear,
          toYear,
          category: inferTimeMachineCategory(cleanedTopic),
        };
      }
    }
  }
  return { matched: false, topic: '', category: 'general' };
}

export function buildKnowledgeTimeMachineReport(input: {
  topic: string;
  snapshots: KnowledgeTimelineSnapshot[];
  facts: VerifiedFact[];
  externalDatedItems?: Array<{
    title: string;
    snippet: string;
    uri: string;
    publishedAt?: string;
    fetchedAt: string;
  }>;
  fromYear?: number;
  toYear?: number;
  originFilter?: string;
  eraFilter?: string;
}): KnowledgeTimeMachineReport {
  const parsed = detectTimeMachineQuery(input.topic);
  const topic = (parsed.matched ? parsed.topic : input.topic).trim() || 'Knowledge Evolution';
  const fromYear = input.fromYear ?? parsed.fromYear;
  const toYear = input.toYear ?? parsed.toYear;
  const originFilter = input.originFilter && input.originFilter !== 'all' ? input.originFilter : undefined;
  const eraFilter = input.eraFilter && input.eraFilter !== 'all' ? input.eraFilter : undefined;

  const topicTokens = Array.from(tokenizeWords(topic));
  const rawEntries: TimelineEntry[] = [];
  const category = inferTimeMachineCategory(topic);

  // 1. User-persisted snapshots (authoritative historical + current timeline entries)
  for (const snap of input.snapshots) {
    rawEntries.push({
      id: snap.id,
      effectiveDate: snap.effectiveDate,
      periodLabel: snap.periodLabel,
      summary: snap.summary,
      conclusion: snap.conclusion,
      originKind: snap.originKind,
      sourceKind: 'snapshot',
      sourceTitle: snap.sourceTitle,
      sourceUrl: snap.sourceUrl,
      confidence: snap.confidence,
      era: snap.isCurrent ? 'current' : 'historical',
    });
  }

  // 2. Relevant verified facts with verifiedAt timestamps (whole-word matching prevents e.g. "holes" matching "cholesterol")
  const tokenMatchers = topicTokens.map((tok) => {
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/s$/, '');
    return new RegExp(`\\b${escaped}s?\\b`, 'i');
  });
  for (const fact of input.facts) {
    const hay = `${fact.topic} ${fact.summary}`;
    const matched =
      tokenMatchers.length === 0 ||
      tokenMatchers.every((re) => re.test(hay));
    if (!matched) continue;
    const dateStr = (fact.verifiedAt || fact.updatedAt || new Date().toISOString()).slice(0, 10);
    rawEntries.push({
      id: `fact_${fact.id}`,
      effectiveDate: dateStr,
      periodLabel: `Verified Record (${dateStr})`,
      summary: truncateAtWord(fact.summary, 320),
      conclusion: truncateAtWord(fact.summary, 180),
      originKind: 'verified_information',
      sourceKind: 'verified_fact',
      sourceTitle: fact.sourceTitles[0] || 'Vesper Verified Knowledge Base',
      sourceUrl: fact.sourceUrls[0] || undefined,
      confidence: fact.confidence >= 0.75 ? 'high' : fact.confidence >= 0.45 ? 'medium' : 'low',
      era: 'current',
    });
  }

  // 3. Built-in documented historical anchors for scientific & technical specifications
  const hasHistoricalSnapshot = rawEntries.some((e) => e.sourceKind === 'snapshot' && e.era === 'historical');
  if (!hasHistoricalSnapshot) {
    for (const preset of BUILTIN_HISTORICAL_EVOLUTION) {
      if (preset.pattern.test(topic)) {
        preset.entries.forEach((entry, idx) => {
          rawEntries.push({
            id: `hist_${preset.id}_${idx}`,
            sourceKind: 'builtin_reference',
            ...entry,
          });
        });
        break;
      }
    }
  }

  // 4. Optional dated live web findings (extract actual year from snippet/title when publishedAt absent)
  for (let i = 0; i < (input.externalDatedItems?.length ?? 0); i += 1) {
    const item = input.externalDatedItems![i];
    const dateStr = item.publishedAt
      ? item.publishedAt.slice(0, 10)
      : extractEffectiveDateFromText(`${item.title} ${item.snippet}`, item.fetchedAt);
    rawEntries.push({
      id: `web_${i}_${dateStr}`,
      effectiveDate: dateStr,
      periodLabel: `Dated Web Source (${dateStr.slice(0, 4)})`,
      summary: truncateAtWord(item.snippet, 280),
      conclusion: item.title,
      originKind: 'external_website',
      sourceKind: 'live_web',
      sourceTitle: item.title,
      sourceUrl: item.uri,
      confidence: 'medium',
      era: 'current',
    });
  }

  // Sort chronologically (oldest -> newest)
  rawEntries.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

  // Normalize eras consistently across the full sorted timeline
  if (rawEntries.length >= 2) {
    const newestIdx = rawEntries.length - 1;
    const newestMs = Date.parse(rawEntries[newestIdx].effectiveDate) || Date.now();
    for (let i = 0; i < rawEntries.length; i += 1) {
      const ms = Date.parse(rawEntries[i].effectiveDate);
      if (i === newestIdx) {
        rawEntries[i].era = 'current';
      } else if (rawEntries[i].sourceKind === 'builtin_reference') {
        // Preserve curated historical vs transitional vs current classification
        continue;
      } else if (Number.isFinite(ms) && newestMs - ms > 365 * 24 * 60 * 60 * 1000) {
        rawEntries[i].era = 'historical';
      } else if (rawEntries[i].era === 'current' && i < newestIdx - 1) {
        rawEntries[i].era = 'transitional';
      }
    }
  }

  const totalUnfilteredEntries = rawEntries.length;
  const filtered = rawEntries.filter((entry) => {
    const year = Number(entry.effectiveDate.slice(0, 4));
    if (fromYear && Number.isFinite(year) && year < fromYear) return false;
    if (toYear && Number.isFinite(year) && year > toYear) return false;
    if (originFilter && entry.originKind !== originFilter) return false;
    if (eraFilter && entry.era !== eraFilter) return false;
    return true;
  });

  const bounded = filtered.slice(-30);
  const shifts = detectTimelineShifts(bounded);
  const historicalCount = bounded.filter((e) => e.era === 'historical').length;
  const transitionalCount = bounded.filter((e) => e.era === 'transitional').length;
  const currentCount = bounded.filter((e) => e.era === 'current').length;

  const comparison =
    bounded.length >= 2
      ? compareTimelineEntries(bounded[0], bounded[bounded.length - 1])
      : null;

  const filterNote =
    fromYear || toYear || originFilter || eraFilter
      ? ` (filtered from ${totalUnfilteredEntries} total)`
      : '';

  const summary =
    bounded.length === 0
      ? totalUnfilteredEntries > 0
        ? `No records matched your active filters for "${topic}". Adjust the year range or origin filter to inspect all ${totalUnfilteredEntries} entry(s).`
        : `No dated timeline entries found for "${topic}" yet. Enable "Include live web" or record a dated snapshot below to start tracking evolution over time.`
      : `Tracked ${bounded.length} dated source(s)${filterNote} for "${topic}" (${historicalCount} historical, ${transitionalCount} transitional, ${currentCount} current) with ${shifts.length} detected shift(s).`;

  return {
    topic,
    category,
    appliedFilters: {
      ...(fromYear ? { fromYear } : {}),
      ...(toYear ? { toYear } : {}),
      ...(originFilter ? { origin: originFilter } : {}),
      ...(eraFilter ? { era: eraFilter } : {}),
    },
    entries: bounded,
    totalUnfilteredEntries,
    shifts,
    comparison,
    historicalCount,
    transitionalCount,
    currentCount,
    summary,
    generatedAt: new Date().toISOString(),
  };
}

export function formatTimeMachineMarkdown(report: KnowledgeTimeMachineReport): string {
  if (report.entries.length === 0) {
    return `### Knowledge Time Machine — ${report.topic}\n\n${report.summary}\n\nTip: Open [Interactive Knowledge Time Machine](#/time-machine) to explore curated timelines or save dated snapshots.`;
  }

  const lines: string[] = [
    `### Knowledge Time Machine — ${report.topic}`,
    report.summary,
    '',
  ];

  for (const entry of report.entries) {
    const versionTag = entry.specVersion ? ` \`${entry.specVersion}\`` : '';
    const src = entry.sourceUrl ? `[${entry.sourceTitle}](${entry.sourceUrl})` : entry.sourceTitle;
    lines.push(
      `- **${entry.periodLabel}**${versionTag} · *${entry.era.toUpperCase()}* (${entry.effectiveDate}, ${entry.originKind.replace(/_/g, ' ')})`,
      `  ${entry.summary}`,
      `  *Takeaway:* ${entry.conclusion} — *Source:* ${src}`,
    );
  }

  if (report.comparison) {
    lines.push(
      '',
      '#### Earliest vs. Latest Comparison',
      `- **Span:** ${report.comparison.fromDate} → ${report.comparison.toDate} (${report.comparison.yearsElapsed} yrs) · **Shift:** \`${report.comparison.shiftKind}\``,
      `- **Then (${report.comparison.fromPeriod}):** ${report.comparison.whatWasThen}`,
      `- **Now (${report.comparison.toPeriod}):** ${report.comparison.whatChangedNow}`,
    );
  }

  if (report.shifts.length > 0) {
    lines.push('', '#### Key Evolution Shifts');
    for (const s of report.shifts.slice(0, 6)) {
      lines.push(`- **${s.kind.toUpperCase()}** (${s.fromPeriod} → ${s.toPeriod}): ${s.description}`);
    }
  }

  lines.push('', '*Distinguishes documented historical records from current verified understanding. Open [Interactive Knowledge Time Machine](#/time-machine) for year/origin filters, side-by-side comparisons, and custom snapshots.*');
  return lines.join('\n');
}

export function buildKnowledgeGapRadar(input: {
  facts: VerifiedFact[];
  gapLogs: KnowledgeGapLogEntry[];
  staleDaysThreshold?: number;
  nowMs?: number;
}): KnowledgeGapRadarReport {
  const nowMs = input.nowMs ?? Date.now();
  const staleMs = (input.staleDaysThreshold ?? 180) * 24 * 60 * 60 * 1000;

  const openGaps = input.gapLogs.filter((g) => !g.resolved);
  const factsByDomain = new Map<string, VerifiedFact[]>();
  const gapsByDomain = new Map<string, KnowledgeGapLogEntry[]>();

  for (const def of VESPER_18_DOMAINS) {
    factsByDomain.set(def.id, []);
    gapsByDomain.set(def.id, []);
  }

  for (const fact of input.facts) {
    const domainId = classifyDomainId(`${fact.category ?? ''} ${fact.topic} ${fact.summary}`);
    factsByDomain.get(domainId)?.push(fact);
  }

  for (const gap of openGaps) {
    const targetDomain = factsByDomain.has(gap.domainId) ? gap.domainId : classifyDomainId(gap.topic);
    gapsByDomain.get(targetDomain)?.push(gap);
  }

  const domains: KnowledgeRadarDomainMetric[] = VESPER_18_DOMAINS.map((def) => {
    const dFacts = factsByDomain.get(def.id) ?? [];
    const dGaps = gapsByDomain.get(def.id) ?? [];
    const withSourceCount = dFacts.filter((f) => f.sourceUrls.length > 0 || f.sourceTitles.length > 0).length;
    const staleCount = dFacts.filter((f) => {
      const ts = Date.parse(f.verifiedAt || f.updatedAt || '');
      return Number.isFinite(ts) && nowMs - ts > staleMs;
    }).length;

    const coverageRaw = Math.min(100, dFacts.length * 14);
    const provenanceScore = dFacts.length > 0 ? Math.round((withSourceCount / dFacts.length) * 100) : 0;
    const freshnessScore = dFacts.length > 0 ? Math.round(((dFacts.length - staleCount) / dFacts.length) * 100) : 0;
    const gapPenalty = Math.min(40, dGaps.length * 12);
    const strengthScore = Math.max(
      0,
      Math.min(100, Math.round(coverageRaw * 0.55 + provenanceScore * 0.25 + freshnessScore * 0.2 - gapPenalty)),
    );

    let status: DomainHealthStatus = 'missing';
    let recommendedAction = 'Ingest an approved open-source dataset or upload reference documents.';

    if (dFacts.length === 0) {
      status = 'missing';
      recommendedAction = 'Add verified baseline facts or licensed documents for this domain.';
    } else if (freshnessScore < 45 && dFacts.length >= 2) {
      status = 'outdated';
      recommendedAction = 'Re-verify older entries against current primary sources.';
    } else if (strengthScore >= 70 && dGaps.length === 0) {
      status = 'strong';
      recommendedAction = 'Maintain periodic freshness audits and contradiction checks.';
    } else if (strengthScore >= 40) {
      status = 'moderate';
      recommendedAction = dGaps.length > 0
        ? `Resolve ${dGaps.length} logged query gap(s) with cited references.`
        : 'Expand depth with additional primary-source records.';
    } else {
      status = 'weak';
      recommendedAction = 'Prioritize targeted dataset ingestion and citation verification.';
    }

    return {
      domainId: def.id,
      label: def.label,
      factCount: dFacts.length,
      withSourceCount,
      staleCount,
      openGapCount: dGaps.length,
      strengthScore,
      freshnessScore,
      provenanceScore,
      status,
      recommendedAction,
    };
  });

  const overallScore =
    domains.length > 0
      ? Math.round(domains.reduce((sum, d) => sum + d.strengthScore, 0) / domains.length)
      : 0;
  const strongDomains = domains.filter((d) => d.status === 'strong').length;
  const weakOrMissingDomains = domains.filter((d) => d.status === 'weak' || d.status === 'missing').length;
  const outdatedDomains = domains.filter((d) => d.status === 'outdated').length;

  return {
    overallScore,
    strongDomains,
    weakOrMissingDomains,
    outdatedDomains,
    totalFacts: input.facts.length,
    totalOpenGaps: openGaps.length,
    domains,
    topGaps: [...openGaps].sort((a, b) => b.occurrences - a.occurrences).slice(0, 12),
    capturedAt: new Date().toISOString(),
  };
}

export const knowledgeTimeMachineModule: VesperCoreModule = {
  id: 'vesper-knowledge-time-machine',
  name: 'Vesper Knowledge Time Machine & Gap Radar',
  version: '2.0.0',
  category: 'knowledge',
  capabilities: [
    'dated_evolution_timeline',
    'historical_vs_current_separation',
    'side_by_side_period_comparison',
    'scientific_and_spec_catalog',
    'contradiction_and_shift_detection',
    '18_domain_gap_radar',
  ],
  getHealth: () => ({
    ok: true,
    status: 'healthy',
    detail: `${TIME_MACHINE_CATALOG.length} curated scientific & spec timelines, year/origin filters, side-by-side diffs, and 18-domain Gap Radar active.`,
    checkedAt: new Date().toISOString(),
  }),
};
