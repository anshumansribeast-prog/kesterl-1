import type {
  IndianVoicePersonaId,
  IndianVoiceProfileId,
  LanguageCode,
} from '../types/assistant';

export interface SpeechSynthesisProfile {
  id: IndianVoiceProfileId;
  label: string;
  shortLabel: string;
  subtitle: string;
  baseRate: number;
  basePitch: number;
  clausePauseMs: number;
  sentencePauseMs: number;
  defaultPrimaryLocale: 'hi-IN' | 'en-IN';
  englishLocale: 'en-IN';
  preferDevanagariNormalization: boolean;
  ttsStyleDirective: string;
}

export interface SpeechPersonaDefinition {
  id: IndianVoicePersonaId;
  label: string;
  toneHint: string;
  pitchOffset: number;
  rateMultiplier: number;
}

export interface VoiceCandidate {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

export interface TunedSpeechSegment {
  text: string;
  lang: 'hi-IN' | 'en-IN' | string;
  rate: number;
  pitch: number;
  pauseAfterMs: number;
  intonation: 'statement' | 'question' | 'exclamation' | 'clause';
}

export interface IndianSpeechOptions {
  profileId?: IndianVoiceProfileId;
  personaId?: IndianVoicePersonaId;
  preferredLanguage?: LanguageCode;
  hintedBcp47?: string;
  rateOverride?: number;
  pitchOverride?: number;
  lexiconEnabled?: boolean;
  bilingualSegmentSwitch?: boolean;
  fastCadence?: boolean;
  ttsTimeoutMs?: number;
}

export const DEFAULT_VOICE_PROFILE_ID: IndianVoiceProfileId =
  'indian-bilingual-warm';
export const DEFAULT_VOICE_PERSONA_ID: IndianVoicePersonaId = 'Kore';

export const INDIAN_VOICE_PROFILES: Record<
  IndianVoiceProfileId,
  SpeechSynthesisProfile
> = {
  'indian-bilingual-warm': {
    id: 'indian-bilingual-warm',
    label: 'Natural Indian Bilingual (Hi + En-IN)',
    shortLabel: 'Indian Bilingual',
    subtitle:
      'Authentic Hindi & Indian English rhythm, warm pitch contour, zero US drawl',
    baseRate: 0.96,
    basePitch: 1.02,
    clausePauseMs: 95,
    sentencePauseMs: 185,
    defaultPrimaryLocale: 'hi-IN',
    englishLocale: 'en-IN',
    preferDevanagariNormalization: true,
    ttsStyleDirective:
      'Warm, fluent native Indian bilingual speaker alternating effortlessly between natural Hindi (hi-IN) and Indian English (en-IN) with authentic Indian intonation, crisp dental/retroflex Hindi consonants, and zero American accent.',
  },
  'hindi-native-fluent': {
    id: 'hindi-native-fluent',
    label: 'Fluent Hindi (हिन्दी संवाद)',
    shortLabel: 'Fluent Hindi',
    subtitle:
      'Natural North Indian Hindustani prosody with Hinglish-to-Devanagari clarity',
    baseRate: 0.94,
    basePitch: 1.04,
    clausePauseMs: 110,
    sentencePauseMs: 205,
    defaultPrimaryLocale: 'hi-IN',
    englishLocale: 'en-IN',
    preferDevanagariNormalization: true,
    ttsStyleDirective:
      'Native Hindi speaker speaking warm, fluent everyday conversational Hindi and Indian English technical terms with authentic Indian pitch modulation and natural sentence cadence.',
  },
  'indian-english-crisp': {
    id: 'indian-english-crisp',
    label: 'Indian English Crisp (en-IN)',
    shortLabel: 'Indian English',
    subtitle:
      'Syllable-timed Indian English cadence with natural pronunciation of Indian names',
    baseRate: 0.98,
    basePitch: 1.0,
    clausePauseMs: 85,
    sentencePauseMs: 165,
    defaultPrimaryLocale: 'en-IN',
    englishLocale: 'en-IN',
    preferDevanagariNormalization: false,
    ttsStyleDirective:
      'Clear, articulate native Indian English speaker (en-IN) with crisp Indian syllable-timed rhythm and natural pronunciation of Hindi words—strictly Indian English, never American or British mimicry.',
  },
  'calm-storyteller': {
    id: 'calm-storyteller',
    label: 'Calm Expressive Indian',
    shortLabel: 'Calm Expressive',
    subtitle:
      'Measured, reassuring pacing for tutoring, explanations, and long replies',
    baseRate: 0.89,
    basePitch: 0.97,
    clausePauseMs: 125,
    sentencePauseMs: 235,
    defaultPrimaryLocale: 'hi-IN',
    englishLocale: 'en-IN',
    preferDevanagariNormalization: true,
    ttsStyleDirective:
      'Calm, patient, expressive Indian mentor speaking gently in fluent Hindi and Indian English with soothing pauses and clear articulation.',
  },
};

export const INDIAN_VOICE_PROFILE_LIST: SpeechSynthesisProfile[] = Object.values(
  INDIAN_VOICE_PROFILES,
);

export const INDIAN_VOICE_PERSONAS: Record<
  IndianVoicePersonaId,
  SpeechPersonaDefinition
> = {
  Kore: {
    id: 'Kore',
    label: 'Kore · Warm Conversational',
    toneHint: 'Warm, approachable, natural everyday Indian tone',
    pitchOffset: 0.02,
    rateMultiplier: 1.0,
  },
  Zephyr: {
    id: 'Zephyr',
    label: 'Zephyr · Clear Bilingual',
    toneHint: 'Crisp, balanced bilingual articulation',
    pitchOffset: 0.0,
    rateMultiplier: 1.01,
  },
  Puck: {
    id: 'Puck',
    label: 'Puck · Lively & Friendly',
    toneHint: 'Upbeat, energetic conversational cadence',
    pitchOffset: 0.05,
    rateMultiplier: 1.04,
  },
  Charon: {
    id: 'Charon',
    label: 'Charon · Deep & Calm',
    toneHint: 'Grounded, resonant, steady explanatory voice',
    pitchOffset: -0.07,
    rateMultiplier: 0.95,
  },
  Fenrir: {
    id: 'Fenrir',
    label: 'Fenrir · Bold & Crisp',
    toneHint: 'Confident, clear, assertive delivery',
    pitchOffset: -0.04,
    rateMultiplier: 0.98,
  },
};

export const INDIAN_VOICE_PERSONA_LIST: SpeechPersonaDefinition[] = Object.values(
  INDIAN_VOICE_PERSONAS,
);

export function getSpeechProfile(
  profileId?: IndianVoiceProfileId | string,
): SpeechSynthesisProfile {
  if (profileId && profileId in INDIAN_VOICE_PROFILES) {
    return INDIAN_VOICE_PROFILES[profileId as IndianVoiceProfileId];
  }
  return INDIAN_VOICE_PROFILES[DEFAULT_VOICE_PROFILE_ID];
}

export function getSpeechPersona(
  personaId?: IndianVoicePersonaId | string,
): SpeechPersonaDefinition {
  if (personaId && personaId in INDIAN_VOICE_PERSONAS) {
    return INDIAN_VOICE_PERSONAS[personaId as IndianVoicePersonaId];
  }
  return INDIAN_VOICE_PERSONAS[DEFAULT_VOICE_PERSONA_ID];
}

/**
 * Hinglish / Roman Hindi -> Devanagari phonetic map so TTS engines speak native
 * Indian Hindi vowels & dental/aspirated consonants instead of American phonetic guesses.
 */
export const HINGLISH_TO_DEVANAGARI_LEXICON: ReadonlyArray<
  readonly [RegExp, string]
> = [
  [/\bkya haal hai\b/gi, 'क्या हाल है'],
  [/\btheek hai\b/gi, 'ठीक है'],
  [/\bthik hai\b/gi, 'ठीक है'],
  [/\bkaise ho\b/gi, 'कैसे हो'],
  [/\bkaise hain\b/gi, 'कैसे हैं'],
  [/\bbahut badhiya\b/gi, 'बहुत बढ़िया'],
  [/\bbahut accha\b/gi, 'बहुत अच्छा'],
  [/\bbahut acha\b/gi, 'बहुत अच्छा'],
  [/\bphir milenge\b/gi, 'फिर मिलेंगे'],
  [/\bshubh ratri\b/gi, 'शुभ रात्रि'],
  [/\bsuprabhat\b/gi, 'सुप्रभात'],
  [/\bnamaste\b/gi, 'नमस्ते'],
  [/\bnamaskar\b/gi, 'नमस्कार'],
  [/\bpranam\b/gi, 'प्रणाम'],
  [/\bshukriya\b/gi, 'शुक्रिया'],
  [/\bdhanyavaad\b/gi, 'धन्यवाद'],
  [/\bdhanyawad\b/gi, 'धन्यवाद'],
  [/\bbilkul\b/gi, 'बिल्कुल'],
  [/\bzaroor\b/gi, 'ज़रूर'],
  [/\bsamjhao\b/gi, 'समझाओ'],
  [/\bsamjha\b/gi, 'समझा'],
  [/\bbatao\b/gi, 'बताओ'],
  [/\bbataiye\b/gi, 'बताइए'],
  [/\bbanao\b/gi, 'बनाओ'],
  [/\bbanaiye\b/gi, 'बनाइए'],
  [/\bchahiye\b/gi, 'चाहिए'],
  [/\baccha\b/gi, 'अच्छा'],
  [/\bacha\b/gi, 'अच्छा'],
  [/\bhumein\b/gi, 'हमें'],
  [/\bhumara\b/gi, 'हमारा'],
  [/\baapka\b/gi, 'आपका'],
  [/\baapki\b/gi, 'आपकी'],
  [/\baapko\b/gi, 'आपको'],
  [/\baapse\b/gi, 'आपसे'],
  [/\bmera\b/gi, 'मेरा'],
  [/\bmeri\b/gi, 'मेरी'],
  [/\bmere\b/gi, 'मेरे'],
  [/\bmujhe\b/gi, 'मुझे'],
  [/\bmaine\b/gi, 'मैंने'],
  [/\bmein\b/gi, 'में'],
  [/\bhai\b/gi, 'है'],
  [/\bhain\b/gi, 'हैं'],
  [/\bhoon\b/gi, 'हूँ'],
  [/\bhaan\b/gi, 'हाँ'],
  [/\bnahin\b/gi, 'नहीं'],
  [/\bnahi\b/gi, 'नहीं'],
  [/\bkyunki\b/gi, 'क्योंकि'],
  [/\blekin\b/gi, 'लेकिन'],
  [/\baur\b/gi, 'और'],
  [/\bmatlab\b/gi, 'मतलब'],
  [/\bturant\b/gi, 'तुरंत'],
  [/\bkaro\b/gi, 'करो'],
  [/\bkarenge\b/gi, 'करेंगे'],
  [/\bsakta\b/gi, 'सकता'],
  [/\bsakte\b/gi, 'सकते'],
  [/\bdost\b/gi, 'दोस्त'],
  [/\bbhai\b/gi, 'भाई'],
  [/\byaar\b/gi, 'यार'],
  [/\bchalo\b/gi, 'चलो'],
  [/\bswagat\b/gi, 'स्वागत'],
  [/\balvida\b/gi, 'अलविदा'],
];

/**
 * Technical / Indian English pronunciation clarifications so acronyms, brands,
 * and Indian symbols articulate cleanly without awkward US guesses.
 */
export const INDIAN_TECH_PRONUNCIATION_LEXICON: ReadonlyArray<
  readonly [RegExp, string]
> = [
  [/\bKestrel\b/g, 'Kes-trel'],
  [/\bPostgreSQL\b/gi, 'Post-gres Q L'],
  [/\bMySQL\b/gi, 'My S Q L'],
  [/\bSQLite\b/gi, 'S Q Lite'],
  [/\bSQL\b/g, 'S Q L'],
  [/\bAPIs\b/g, 'A P I s'],
  [/\bAPI\b/g, 'A P I'],
  [/\bJSON\b/g, 'J-son'],
  [/\bOAuth\b/gi, 'O-Auth'],
  [/\bJWT\b/g, 'J W T'],
  [/\bUI\/UX\b/gi, 'U I U X'],
  [/\bUI\b/g, 'U I'],
  [/\bUX\b/g, 'U X'],
  [/\bHTML5\b/gi, 'H T M L 5'],
  [/\bHTML\b/g, 'H T M L'],
  [/\bCSS\b/g, 'C S S'],
  [/\bTSX\b/g, 'T S X'],
  [/\bJSX\b/g, 'J S X'],
  [/\bHTTPS\b/g, 'H T T P S'],
  [/\bHTTP\b/g, 'H T T P'],
  [/\bPWA\b/g, 'P W A'],
  [/\bRAG\b/g, 'R A G'],
  [/\bCLI\b/g, 'C L I'],
  [/\bGitHub\b/gi, 'Git Hub'],
  [/\blocalhost\b/gi, 'local host'],
  [/\be\.g\./gi, 'for example'],
  [/\bi\.e\./gi, 'that is'],
  [/\bvs\.?\b/gi, 'versus'],
];

const DEVANAGARI_CHAR_RE = /[\u0900-\u097F]/;

function hasHindiOrHinglishSignal(text: string): boolean {
  if (DEVANAGARI_CHAR_RE.test(text)) return true;
  let hits = 0;
  for (const [pattern] of HINGLISH_TO_DEVANAGARI_LEXICON) {
    if (pattern.test(text)) {
      hits += 1;
      if (hits >= 2) return true;
    }
  }
  return hits === 1 && /\b(namaste|namaskar|shukriya|dhanyawad|bhai|yaar|dost)\b/i.test(text);
}

/**
 * Cleans markdown/code noise and applies Indian English & Hinglish pronunciation
 * lexicons for fluent speech playback.
 */
export function normalizeTextForIndianSpeech(
  rawText: string,
  options: {
    lexiconEnabled?: boolean;
    preferDevanagariHinglish?: boolean;
    maxChars?: number;
  } = {},
): string {
  const {
    lexiconEnabled = true,
    preferDevanagariHinglish = true,
    maxChars = 1600,
  } = options;

  const isHindiContext = DEVANAGARI_CHAR_RE.test(rawText);

  let text = rawText
    // Replace code fences with natural spoken note
    .replace(
      /```[\s\S]*?```/g,
      isHindiContext
        ? ' कोड नीचे दिया गया है। '
        : ' Code snippet provided below. ',
    )
    // Convert markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    // Remove bare URLs so voices never spell out https slash slash...
    .replace(/https?:\/\/\S+/gi, isHindiContext ? 'वेब लिंक' : 'web link')
    // Strip markdown symbols and table dividers
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`~>|]/g, ' ')
    .replace(/^\s*[-+•]\s+/gm, ', ')
    // Currency & percent
    .replace(/₹\s*(\d[\d,.]*)/g, isHindiContext ? '$1 रुपये' : '$1 rupees')
    .replace(/Rs\.?\s*(\d[\d,.]*)/gi, '$1 rupees')
    .replace(/(\d)\s*%/g, isHindiContext ? '$1 प्रतिशत' : '$1 percent')
    .replace(/\s+&\s+/g, isHindiContext ? ' और ' : ' and ');

  if (lexiconEnabled) {
    // Only apply Hinglish -> Devanagari when text shows Hindi/Hinglish intent
    if (preferDevanagariHinglish && hasHindiOrHinglishSignal(text)) {
      for (const [pattern, replacement] of HINGLISH_TO_DEVANAGARI_LEXICON) {
        text = text.replace(pattern, replacement);
      }
      // Also render Kestrel in Devanagari inside Hindi sentences for native flow
      text = text.replace(/\bKestrel\b/g, 'केस्टरल');
    } else {
      for (const [pattern, replacement] of INDIAN_TECH_PRONUNCIATION_LEXICON) {
        text = text.replace(pattern, replacement);
      }
    }
  }

  return text
    .replace(/\n{2,}/g, '। ')
    .replace(/\n/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[,.\s]+/, '')
    .trim()
    .slice(0, maxChars);
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number(val.toFixed(3))));
}

/**
 * Resolves a BCP-47 speech locale tuned strictly for Indian languages/accents.
 * Remaps `en-US` -> `en-IN` so US accents are never selected when Indian voice
 * profiles are active.
 */
export function resolveIndianBcp47(
  hintedBcp47?: string,
  preferredLanguage?: LanguageCode,
  text?: string,
): string {
  if (text && DEVANAGARI_CHAR_RE.test(text)) {
    return 'hi-IN';
  }
  if (preferredLanguage === 'hi') return 'hi-IN';
  if (preferredLanguage === 'hi-Latn') return 'en-IN';
  if (preferredLanguage && preferredLanguage !== 'auto' && preferredLanguage !== 'en') {
    if (hintedBcp47 && !hintedBcp47.toLowerCase().startsWith('en-us')) {
      return hintedBcp47;
    }
  }
  if (hintedBcp47 && hintedBcp47.toLowerCase() === 'hi-in') {
    return 'hi-IN';
  }
  return 'en-IN';
}

/**
 * Splits normalized text along natural sentences, clauses, and Devanagari/Latin
 * script boundaries, computing dynamic Indian cadence (rate, pitch, pauses).
 */
export function segmentBilingualSpeech(
  normalizedText: string,
  options: IndianSpeechOptions = {},
): TunedSpeechSegment[] {
  const profile = getSpeechProfile(options.profileId);
  const persona = getSpeechPersona(options.personaId);
  const baseRate = clamp(
    (options.rateOverride ?? profile.baseRate) * persona.rateMultiplier,
    0.7,
    1.35,
  );
  const basePitch = clamp(
    (options.pitchOverride ?? profile.basePitch) + persona.pitchOffset,
    0.75,
    1.35,
  );
  const bilingualSwitch = options.bilingualSegmentSwitch !== false;

  if (!normalizedText.trim()) return [];

  // Split into sentence chunks while keeping terminal punctuation attached
  const rawSentences =
    normalizedText
      .match(/[^।.!?]+[।.!?]*\s*/g)
      ?.map((s) => s.trim())
      .filter(Boolean) ?? [normalizedText.trim()];

  const segments: TunedSpeechSegment[] = [];

  for (const sentence of rawSentences) {
    const isQuestion = /\?$/.test(sentence);
    const isExclamation = /!$/.test(sentence);

    // Split sentence by internal clause separators (, ; : —)
    const clauses =
      sentence
        .match(/[^,;:—]+[,;:—]*\s*/g)
        ?.map((c) => c.trim())
        .filter(Boolean) ?? [sentence];

    for (let cIdx = 0; cIdx < clauses.length; cIdx++) {
      const clause = clauses[cIdx];
      const isLastClause = cIdx === clauses.length - 1;

      const intonation: TunedSpeechSegment['intonation'] = !isLastClause
        ? 'clause'
        : isQuestion
          ? 'question'
          : isExclamation
            ? 'exclamation'
            : 'statement';

      // Indian prosody modulation: slight rising cadence on questions, gentle fall on endings
      let pitchMod = basePitch;
      let rateMod = baseRate;
      if (intonation === 'question') {
        pitchMod = clamp(basePitch + 0.05, 0.75, 1.35);
        rateMod = clamp(baseRate * 0.96, 0.7, 1.35);
      } else if (intonation === 'exclamation') {
        pitchMod = clamp(basePitch + 0.03, 0.75, 1.35);
        rateMod = clamp(baseRate * 1.01, 0.7, 1.35);
      } else if (intonation === 'clause') {
        pitchMod = clamp(basePitch + 0.01, 0.75, 1.35);
      } else {
        pitchMod = clamp(basePitch - 0.015, 0.75, 1.35);
      }

      const endPause = isLastClause
        ? profile.sentencePauseMs
        : profile.clausePauseMs;

      if (!bilingualSwitch) {
        const segLang = DEVANAGARI_CHAR_RE.test(clause)
          ? 'hi-IN'
          : resolveIndianBcp47(
              options.hintedBcp47,
              options.preferredLanguage,
              clause,
            );
        segments.push({
          text: clause,
          lang: segLang,
          rate: rateMod,
          pitch: pitchMod,
          pauseAfterMs: endPause,
          intonation,
        });
        continue;
      }

      // Split Devanagari runs vs Latin runs cleanly so mixed Hindi-English
      // replies speak Devanagari in hi-IN and English words in en-IN.
      const scriptRuns = splitDevanagariAndLatinRuns(clause);
      for (let rIdx = 0; rIdx < scriptRuns.length; rIdx++) {
        const run = scriptRuns[rIdx];
        const isLastRun = rIdx === scriptRuns.length - 1;
        const lang =
          run.script === 'devanagari'
            ? 'hi-IN'
            : resolveIndianBcp47(
                profile.englishLocale,
                options.preferredLanguage === 'hi' ? 'en' : options.preferredLanguage,
                run.text,
              );

        segments.push({
          text: run.text,
          lang,
          rate: rateMod,
          pitch: pitchMod,
          pauseAfterMs: isLastRun ? endPause : 20,
          intonation,
        });
      }
    }
  }

  return segments;
}

function splitDevanagariAndLatinRuns(
  clause: string,
): Array<{ script: 'devanagari' | 'latin'; text: string }> {
  // Match tokens (word + trailing punctuation/whitespace)
  const tokens = clause.match(/\S+\s*/g);
  if (!tokens || tokens.length === 0) {
    return [
      {
        script: DEVANAGARI_CHAR_RE.test(clause) ? 'devanagari' : 'latin',
        text: clause,
      },
    ];
  }

  const runs: Array<{ script: 'devanagari' | 'latin'; text: string }> = [];
  let currentScript: 'devanagari' | 'latin' = DEVANAGARI_CHAR_RE.test(tokens[0])
    ? 'devanagari'
    : 'latin';
  let buffer = tokens[0];

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    const hasDev = DEVANAGARI_CHAR_RE.test(tok);
    const hasLat = /[a-zA-Z]/.test(tok);
    const tokScript: 'devanagari' | 'latin' = hasDev
      ? 'devanagari'
      : hasLat
        ? 'latin'
        : currentScript; // numbers/punctuation stay with active run

    if (tokScript === currentScript) {
      buffer += tok;
    } else {
      runs.push({ script: currentScript, text: buffer.trim() });
      currentScript = tokScript;
      buffer = tok;
    }
  }
  if (buffer.trim()) {
    runs.push({ script: currentScript, text: buffer.trim() });
  }
  return runs.filter((r) => r.text.length > 0);
}

const KNOWN_INDIAN_VOICE_NAMES = [
  'google हिन्दी',
  'google hindi',
  'google english (india)',
  'swara',
  'madhur',
  'neerja',
  'prabhat',
  'heera',
  'ravi',
  'kalpana',
  'hemant',
  'lekha',
  'rishi',
  'veena',
  'sangeeta',
  'kiyara',
  'isha',
  'aditi',
  'raveena',
  'aarti',
  'arjun',
  'kavya',
  'india',
];

const KNOWN_AMERICAN_VOICE_NAMES = [
  'google us english',
  'samantha',
  'alex',
  'fred',
  'victoria',
  'microsoft david',
  'microsoft zira',
  'microsoft mark',
  'microsoft aria',
  'microsoft guy',
  'microsoft jenny',
  'matthew',
  'joanna',
];

/**
 * Scores a SpeechSynthesisVoice candidate for authentic Indian speech delivery.
 * Strongly prefers `hi-IN` and `en-IN` and penalizes `en-US` American voices.
 */
export function scoreVoiceForIndianLocale(
  voice: VoiceCandidate,
  targetLang: string,
): number {
  const vLang = (voice.lang || '').replace(/_/g, '-').toLowerCase();
  const vName = (voice.name || '').toLowerCase();
  const target = targetLang.replace(/_/g, '-').toLowerCase();

  let score = 0;

  // 1. Exact locale matching
  if (target.startsWith('hi')) {
    if (vLang === 'hi-in' || vLang === 'hi') score += 140;
    else if (vLang === 'en-in') score += 75;
    else if (vLang.endsWith('-in')) score += 60;
    else if (vLang.startsWith('en-gb') || vLang.startsWith('en-sg')) score += 15;
  } else if (target === 'en-in') {
    if (vLang === 'en-in') score += 140;
    else if (vLang === 'hi-in' || vLang === 'hi') score += 65;
    else if (vLang.endsWith('-in')) score += 55;
    else if (
      vLang.startsWith('en-gb') ||
      vLang.startsWith('en-ie') ||
      vLang.startsWith('en-sg')
    ) {
      score += 25;
    }
  } else {
    if (vLang === target) score += 120;
    else if (vLang.startsWith(target.split('-')[0])) score += 70;
  }

  // 2. Bonus for named Indian voices & high-quality Natural/Neural engines
  if (KNOWN_INDIAN_VOICE_NAMES.some((n) => vName.includes(n))) {
    score += 45;
  }
  if (vName.includes('natural') || vName.includes('neural') || vName.includes('online')) {
    score += 20;
  }
  if (vName.includes('google')) {
    score += 10;
  }

  // 3. Explicit penalty for American accent voices so they are NEVER preferred
  //    over Indian or non-US voices
  if (vLang === 'en-us' || KNOWN_AMERICAN_VOICE_NAMES.some((n) => vName.includes(n))) {
    score -= 120;
  }

  return score;
}

export function selectBestIndianVoice<T extends VoiceCandidate>(
  voices: readonly T[],
  targetLang: string,
): T | null {
  if (!voices || voices.length === 0) return null;
  let best: T | null = null;
  let bestScore = -Infinity;

  for (const voice of voices) {
    const score = scoreVoiceForIndianLocale(voice, targetLang);
    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }
  return best;
}

// --- Active Playback Controller for Browser (Neural TTS + Indian Web Speech fallback) ---

let activePlaybackAbort: AbortController | null = null;
let activeAudioElement: HTMLAudioElement | null = null;
let activePauseTimer: ReturnType<typeof setTimeout> | null = null;

export function stopIndianSpeechPlayback(): void {
  if (activePlaybackAbort) {
    activePlaybackAbort.abort();
    activePlaybackAbort = null;
  }
  if (activePauseTimer) {
    clearTimeout(activePauseTimer);
    activePauseTimer = null;
  }
  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.src = '';
    } catch {
      // ignore cleanup error
    }
    activeAudioElement = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export interface SpeechPlaybackOutcome {
  engineUsed: 'gemini-neural-indian' | 'indian-web-speech' | 'cancelled';
  voiceName?: string;
  localeUsed?: string;
  segmentsSpoken: number;
}

/**
 * Speaks text using Kestrel's tuned Indian Bilingual pipeline:
 * 1) Tries server-side Gemini Neural Indian TTS (/api/voice/synthesize) if authFetch is provided
 * 2) Falls back seamlessly to multi-segment Indian Web Speech API with en-IN/hi-IN voice selection,
 *    pronunciation lexicons, and cadence/pitch modulation.
 */
// Pre-warm Web Speech voice registry once on module load in browser environments
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  try {
    window.speechSynthesis.getVoices();
  } catch {
    // ignore browser voice enumeration restriction
  }
}

export async function speakWithIndianVoicePipeline(input: {
  text: string;
  options?: IndianSpeechOptions;
  authFetch?: (url: string, init?: RequestInit) => Promise<Response>;
  preferNeuralTts?: boolean;
  onStart?: (meta: {
    engine: 'gemini-neural-indian' | 'indian-web-speech';
    voiceName?: string;
    locale?: string;
  }) => void;
  onEnd?: () => void;
  onError?: () => void;
}): Promise<SpeechPlaybackOutcome> {
  stopIndianSpeechPlayback();
  const controller = new AbortController();
  activePlaybackAbort = controller;

  const opts = input.options ?? {};
  const profile = getSpeechProfile(opts.profileId);
  const normalized = normalizeTextForIndianSpeech(input.text, {
    lexiconEnabled: opts.lexiconEnabled !== false,
    preferDevanagariHinglish: profile.preferDevanagariNormalization,
  });

  if (!normalized) {
    input.onEnd?.();
    return { engineUsed: 'cancelled', segmentsSpoken: 0 };
  }

  // 1. Optional Neural Gemini Indian TTS (strictly latency-capped so speech NEVER stalls 4s)
  if (input.preferNeuralTts === true && input.authFetch && typeof Audio !== 'undefined') {
    const ttsTimeoutMs = Math.max(700, Math.min(3500, opts.ttsTimeoutMs ?? 1450));
    const fetchController = new AbortController();
    const onStopRequested = () => fetchController.abort();
    controller.signal.addEventListener('abort', onStopRequested, { once: true });
    const ttsAbortTimer = setTimeout(() => {
      fetchController.abort();
    }, ttsTimeoutMs);

    try {
      const res = await input.authFetch('/api/voice/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: fetchController.signal,
        body: JSON.stringify({
          text: normalized.slice(0, 480),
          profileId: profile.id,
          personaId: opts.personaId ?? DEFAULT_VOICE_PERSONA_ID,
          preferredLanguage: opts.preferredLanguage ?? 'auto',
          hintedBcp47: opts.hintedBcp47,
          timeoutMs: ttsTimeoutMs,
        }),
      });
      clearTimeout(ttsAbortTimer);
      controller.signal.removeEventListener('abort', onStopRequested);

      if (!controller.signal.aborted && !fetchController.signal.aborted && res.ok) {
        const data = (await res.json()) as {
          available?: boolean;
          audioBase64?: string;
          mimeType?: string;
          locale?: string;
          modelUsed?: string;
        };
        if (data.available && data.audioBase64) {
          const mime = data.mimeType || 'audio/wav';
          const audio = new Audio(`data:${mime};base64,${data.audioBase64}`);
          const rate = clamp(
            opts.rateOverride ?? profile.baseRate,
            0.75,
            1.35,
          );
          audio.playbackRate = clamp(rate / 0.96, 0.85, 1.25);
          activeAudioElement = audio;

          input.onStart?.({
            engine: 'gemini-neural-indian',
            voiceName: `${opts.personaId ?? DEFAULT_VOICE_PERSONA_ID} (${data.modelUsed || 'Gemini Neural Indian'})`,
            locale: data.locale || profile.defaultPrimaryLocale,
          });

          const finished = await new Promise<boolean>((resolve) => {
            audio.onended = () => resolve(true);
            audio.onerror = () => resolve(false);
            controller.signal.addEventListener('abort', () => resolve(false), {
              once: true,
            });
            audio.play().catch(() => resolve(false));
          });

          activeAudioElement = null;
          if (controller.signal.aborted) {
            return { engineUsed: 'cancelled', segmentsSpoken: 0 };
          }
          if (finished) {
            input.onEnd?.();
            return {
              engineUsed: 'gemini-neural-indian',
              voiceName: opts.personaId ?? DEFAULT_VOICE_PERSONA_ID,
              localeUsed: data.locale,
              segmentsSpoken: 1,
            };
          }
        }
      }
    } catch {
      clearTimeout(ttsAbortTimer);
      controller.signal.removeEventListener('abort', onStopRequested);
      // Timeout or network issue -> fall through immediately to instant Indian Web Speech
    }
  }

  const playbackController = activePlaybackAbort ?? controller;
  if (playbackController.signal.aborted) {
    return { engineUsed: 'cancelled', segmentsSpoken: 0 };
  }

  // 2. Instant Tuned Multi-Segment Indian Web Speech API
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    input.onEnd?.();
    return { engineUsed: 'cancelled', segmentsSpoken: 0 };
  }

  const rawSegments = segmentBilingualSpeech(normalized, opts);
  const segments = opts.fastCadence
    ? rawSegments.map((s) => ({
        ...s,
        pauseAfterMs: Math.min(s.pauseAfterMs, 55),
      }))
    : rawSegments;
  if (segments.length === 0) {
    input.onEnd?.();
    return { engineUsed: 'cancelled', segmentsSpoken: 0 };
  }

  // Wait briefly if browser voices aren't loaded yet
  let voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) {
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      const timer = setTimeout(done, 120);
      window.speechSynthesis.addEventListener?.(
        'voiceschanged',
        () => {
          clearTimeout(timer);
          done();
        },
        { once: true },
      );
    });
    voices = window.speechSynthesis.getVoices();
  }

  if (playbackController.signal.aborted) {
    return { engineUsed: 'cancelled', segmentsSpoken: 0 };
  }

  const firstVoice = selectBestIndianVoice(voices, segments[0].lang);
  input.onStart?.({
    engine: 'indian-web-speech',
    voiceName: firstVoice
      ? `${firstVoice.name} (${firstVoice.lang})`
      : `${segments[0].lang} System Voice`,
    locale: segments[0].lang,
  });

  let spokenCount = 0;

  for (const segment of segments) {
    if (playbackController.signal.aborted) {
      return { engineUsed: 'cancelled', segmentsSpoken: spokenCount };
    }

    const chosenVoice = selectBestIndianVoice(voices, segment.lang);

    const ok = await new Promise<boolean>((resolve) => {
      try {
        const utterance = new SpeechSynthesisUtterance(segment.text);
        utterance.lang = chosenVoice?.lang || segment.lang;
        if (chosenVoice) {
          utterance.voice = chosenVoice;
        }
        utterance.rate = segment.rate;
        utterance.pitch = segment.pitch;

        let settled = false;
        const finish = (result: boolean) => {
          if (settled) return;
          settled = true;
          resolve(result);
        };

        // Safety watchdog in case headless browsers don't fire onend
        const watchdogMs = Math.max(2500, segment.text.length * 110);
        const watchdog = setTimeout(() => finish(true), watchdogMs);

        utterance.onend = () => {
          clearTimeout(watchdog);
          finish(true);
        };
        utterance.onerror = () => {
          clearTimeout(watchdog);
          finish(false);
        };

        playbackController.signal.addEventListener(
          'abort',
          () => {
            clearTimeout(watchdog);
            finish(false);
          },
          { once: true },
        );

        window.speechSynthesis.speak(utterance);
      } catch {
        resolve(false);
      }
    });

    if (!ok && playbackController.signal.aborted) {
      return { engineUsed: 'cancelled', segmentsSpoken: spokenCount };
    }

    spokenCount += 1;

    if (segment.pauseAfterMs > 0 && !playbackController.signal.aborted) {
      await new Promise<void>((resolve) => {
        activePauseTimer = setTimeout(() => {
          activePauseTimer = null;
          resolve();
        }, segment.pauseAfterMs);
      });
    }
  }

  if (!playbackController.signal.aborted) {
    input.onEnd?.();
  }

  return {
    engineUsed: 'indian-web-speech',
    voiceName: firstVoice?.name,
    localeUsed: segments[0].lang,
    segmentsSpoken: spokenCount,
  };
}
