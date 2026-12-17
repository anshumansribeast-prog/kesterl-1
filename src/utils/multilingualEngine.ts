import type {
  DetectedLanguageResult,
  LanguageCode,
  LanguageDefinition,
} from '../types/assistant';

export const SUPPORTED_LANGUAGES: LanguageDefinition[] = [
  { code: 'en', name: 'English', nativeName: 'English', bcp47: 'en-US' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', bcp47: 'hi-IN' },
  {
    code: 'hi-Latn',
    name: 'Hinglish',
    nativeName: 'Hinglish (Roman Hindi)',
    bcp47: 'en-IN',
  },
  { code: 'es', name: 'Spanish', nativeName: 'Español', bcp47: 'es-ES' },
  { code: 'fr', name: 'French', nativeName: 'Français', bcp47: 'fr-FR' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', bcp47: 'de-DE' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', bcp47: 'pt-BR' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', bcp47: 'ar-SA', rtl: true },
  { code: 'zh', name: 'Chinese', nativeName: '中文', bcp47: 'zh-CN' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', bcp47: 'ja-JP' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', bcp47: 'ko-KR' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', bcp47: 'ru-RU' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', bcp47: 'it-IT' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', bcp47: 'bn-IN' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', bcp47: 'ur-PK', rtl: true },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', bcp47: 'ta-IN' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', bcp47: 'te-IN' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', bcp47: 'mr-IN' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', bcp47: 'gu-IN' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', bcp47: 'pa-IN' },
];

const LANG_MAP = new Map<string, LanguageDefinition>(
  SUPPORTED_LANGUAGES.map((l) => [l.code, l]),
);

export function getLanguageDefinition(
  code: LanguageCode | string,
): LanguageDefinition {
  if (code === 'auto') {
    return SUPPORTED_LANGUAGES[0];
  }
  return LANG_MAP.get(code) ?? SUPPORTED_LANGUAGES[0];
}

const HINGLISH_MARKERS = new Set([
  'karo',
  'krna',
  'karna',
  'batao',
  'bataye',
  'btao',
  'mere',
  'mera',
  'meri',
  'hamara',
  'kya',
  'hai',
  'hain',
  'tha',
  'the',
  'thi',
  'aur',
  'lekin',
  'par',
  'kaise',
  'kyu',
  'kyun',
  'kab',
  'kahan',
  'kaun',
  'yeh',
  'ye',
  'woh',
  'wo',
  'iska',
  'uska',
  'sab',
  'samjhao',
  'samjha',
  'banao',
  'banaye',
  'banakar',
  'dikhao',
  'chahiye',
  'Chahiye',
  'sakta',
  'sakte',
  'raha',
  'rahi',
  'rahe',
  'wala',
  'wali',
  'ka',
  'ki',
  'ke',
  'ko',
  'se',
  'mein',
  'me',
  'bhi',
  'abhi',
  'nahi',
  'nahin',
  'mat',
  'acha',
  'accha',
  'theek',
  'thik',
  'shukriya',
  'dhanyawad',
  'namaste',
  'bhai',
  'dost',
  'check karo',
]);

const SPANISH_MARKERS = new Set([
  'hola',
  'gracias',
  'por',
  'para',
  'como',
  'cómo',
  'qué',
  'que',
  'necesito',
  'puedes',
  'quiero',
  'proyecto',
  'base',
  'datos',
  'página',
  'buenos',
  'días',
]);

const FRENCH_MARKERS = new Set([
  'bonjour',
  'salut',
  'merci',
  'pourquoi',
  'comment',
  'avec',
  'sans',
  'pouvez',
  'besoin',
  'projet',
  'créer',
  'site',
  'données',
  'très',
  'bien',
]);

const GERMAN_MARKERS = new Set([
  'hallo',
  'guten',
  'danke',
  'bitte',
  'warum',
  'wie',
  'kannst',
  'projekt',
  'datenbank',
  'erstellen',
  'nicht',
  'und',
  'mit',
  'für',
]);

const PORTUGUESE_MARKERS = new Set([
  'olá',
  'ola',
  'obrigado',
  'obrigada',
  'como',
  'voce',
  'você',
  'preciso',
  'projeto',
  'dados',
  'criar',
  'fazer',
  'para',
  'com',
]);

const ITALIAN_MARKERS = new Set([
  'ciao',
  'grazie',
  'prego',
  'perché',
  'come',
  'progetto',
  'creare',
  'posso',
  'dati',
  'buongiorno',
  'molto',
]);

function countMarkerHits(tokens: string[], markers: Set<string>): number {
  let count = 0;
  for (const token of tokens) {
    if (markers.has(token)) {
      count += 1;
    }
  }
  return count;
}

export function detectLanguageFromText(
  text: string,
  preferredOverride?: LanguageCode,
): DetectedLanguageResult {
  const clean = text.trim();

  if (preferredOverride && preferredOverride !== 'auto') {
    const def = getLanguageDefinition(preferredOverride);
    return {
      code: def.code,
      name: def.name,
      isCodeSwitched: def.code === 'hi-Latn',
      confidence: 1,
      bcp47: def.bcp47,
    };
  }

  if (!clean) {
    return {
      code: 'en',
      name: 'English',
      isCodeSwitched: false,
      confidence: 0.9,
      bcp47: 'en-US',
    };
  }

  // 0. Explicit request to speak or converse in Hindi
  if (
    /\b(talk|speak|reply|chat|converse|switch)\s*(?:to\s*me\s*)?(?:in\s*)?hindi\b/i.test(clean) ||
    /\b(hindi\s*(?:mein|me)\s*(?:baat|bolo|boliye|likho|jawab))\b/i.test(clean) ||
    /\b(hindi\s*please)\b/i.test(clean) ||
    /\b(talk\s*hindi)\b/i.test(clean) ||
    /\b(can\s*you\s*talk\s*in\s*hindi)\b/i.test(clean)
  ) {
    return {
      code: 'hi',
      name: 'Hindi',
      isCodeSwitched: false,
      confidence: 1,
      bcp47: 'hi-IN',
    };
  }

  // 1. Unicode script detection (high certainty)
  if (/[\u0900-\u097F]/.test(clean)) {
    // Devanagari: distinguish Marathi unique characters (ळ) vs Hindi
    if (/\u0933/.test(clean) && /\b(आहे|माझ्या|कसे|करा)\b/.test(clean)) {
      return {
        code: 'mr',
        name: 'Marathi',
        isCodeSwitched: /[a-zA-Z]{3,}/.test(clean),
        confidence: 0.94,
        bcp47: 'mr-IN',
      };
    }
    return {
      code: 'hi',
      name: 'Hindi',
      isCodeSwitched: /[a-zA-Z]{3,}/.test(clean),
      confidence: 0.98,
      bcp47: 'hi-IN',
    };
  }
  if (/[\u0980-\u09FF]/.test(clean)) {
    return { code: 'bn', name: 'Bengali', isCodeSwitched: false, confidence: 0.97, bcp47: 'bn-IN' };
  }
  if (/[\u0B80-\u0BFF]/.test(clean)) {
    return { code: 'ta', name: 'Tamil', isCodeSwitched: false, confidence: 0.97, bcp47: 'ta-IN' };
  }
  if (/[\u0C00-\u0C7F]/.test(clean)) {
    return { code: 'te', name: 'Telugu', isCodeSwitched: false, confidence: 0.97, bcp47: 'te-IN' };
  }
  if (/[\u0A80-\u0AFF]/.test(clean)) {
    return { code: 'gu', name: 'Gujarati', isCodeSwitched: false, confidence: 0.97, bcp47: 'gu-IN' };
  }
  if (/[\u0A00-\u0A7F]/.test(clean)) {
    return { code: 'pa', name: 'Punjabi', isCodeSwitched: false, confidence: 0.97, bcp47: 'pa-IN' };
  }
  if (/[\u0600-\u06FF]/.test(clean)) {
    // Arabic vs Urdu markers
    if (/[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06D2]/.test(clean)) {
      return { code: 'ur', name: 'Urdu', isCodeSwitched: false, confidence: 0.95, bcp47: 'ur-PK' };
    }
    return { code: 'ar', name: 'Arabic', isCodeSwitched: false, confidence: 0.96, bcp47: 'ar-SA' };
  }
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(clean)) {
    return { code: 'ja', name: 'Japanese', isCodeSwitched: false, confidence: 0.97, bcp47: 'ja-JP' };
  }
  if (/[\uAC00-\uD7AF]/.test(clean)) {
    return { code: 'ko', name: 'Korean', isCodeSwitched: false, confidence: 0.97, bcp47: 'ko-KR' };
  }
  if (/[\u4E00-\u9FFF]/.test(clean)) {
    return { code: 'zh', name: 'Chinese', isCodeSwitched: false, confidence: 0.96, bcp47: 'zh-CN' };
  }
  if (/[\u0400-\u04FF]/.test(clean)) {
    return { code: 'ru', name: 'Russian', isCodeSwitched: false, confidence: 0.96, bcp47: 'ru-RU' };
  }

  // 2. Latin-script code-switching & European language detection
  const tokens = clean
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const hinglishHits = countMarkerHits(tokens, HINGLISH_MARKERS);
  if (
    hinglishHits >= 2 ||
    (hinglishHits >= 1 &&
      /\b(karo|batao|mera|mere|meri|samjhao|banao|chahiye|hai kya|kaisa|kaise|shukriya|namaste)\b/i.test(
        clean,
      ))
  ) {
    return {
      code: 'hi-Latn',
      name: 'Hinglish',
      isCodeSwitched: true,
      confidence: Math.min(0.97, 0.72 + hinglishHits * 0.06),
      bcp47: 'en-IN',
    };
  }

  const esHits = countMarkerHits(tokens, SPANISH_MARKERS);
  const frHits = countMarkerHits(tokens, FRENCH_MARKERS);
  const deHits = countMarkerHits(tokens, GERMAN_MARKERS);
  const ptHits = countMarkerHits(tokens, PORTUGUESE_MARKERS);
  const itHits = countMarkerHits(tokens, ITALIAN_MARKERS);

  const candidates: Array<{ code: Exclude<LanguageCode, 'auto'>; hits: number }> = [
    { code: 'es', hits: esHits },
    { code: 'fr', hits: frHits },
    { code: 'de', hits: deHits },
    { code: 'pt', hits: ptHits },
    { code: 'it', hits: itHits },
  ];
  candidates.sort((a, b) => b.hits - a.hits);

  if (candidates[0] && candidates[0].hits >= 2) {
    const def = getLanguageDefinition(candidates[0].code);
    return {
      code: def.code,
      name: def.name,
      isCodeSwitched: false,
      confidence: Math.min(0.95, 0.7 + candidates[0].hits * 0.07),
      bcp47: def.bcp47,
    };
  }

  return {
    code: 'en',
    name: 'English',
    isCodeSwitched: false,
    confidence: 0.94,
    bcp47: 'en-US',
  };
}

export function buildLanguageSystemInstruction(
  detected: DetectedLanguageResult,
): string {
  if (detected.code === 'hi') {
    return 'Respond fluently in natural Hindi (Devanagari script), while keeping technical identifiers, SQL, or source code snippets clean and readable.';
  }
  if (detected.code === 'hi-Latn') {
    return 'Respond fluently in natural, clear Hinglish (Romanized Hindi blended naturally with English technical terminology as the user speaks).';
  }
  if (detected.code !== 'en') {
    return `Respond fluently in ${detected.name} while preserving clear technical accuracy and code readability.`;
  }
  return 'Respond in clear, natural English.';
}

export function localizeHeading(
  detected: DetectedLanguageResult,
  englishText: string,
  hindiText: string,
  hinglishText: string,
): string {
  if (detected.code === 'hi') return hindiText;
  if (detected.code === 'hi-Latn') return hinglishText;
  return englishText;
}
