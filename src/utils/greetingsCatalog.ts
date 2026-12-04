import type { GreetingCategory, GreetingQuote } from '../types/assistant.ts';

export const DEFAULT_GREETING_QUOTES: GreetingQuote[] = [
  {
    id: 'greet-hi-warm-1',
    category: 'greeting',
    triggers: ['hi', 'hello', 'hey', 'yo', 'hiya', 'heya', 'sup', 'greetings'],
    quoteText: 'Every good conversation starts with a simple hello.',
    replyTemplate:
      'Hey {name}! Good to hear from you. "{quote}" What are we working on today?',
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-hi-warm-2',
    category: 'greeting',
    triggers: ['hi', 'hello', 'hey', 'hiya', 'heya', 'greetings'],
    quoteText: 'A fresh moment is the best place to build something new.',
    replyTemplate:
      'Hello {name}! Great to see you here. "{quote}" How can I help you today?',
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-how-are-you-1',
    category: 'how_are_you',
    triggers: [
      'how are you',
      'how are u',
      'how r u',
      'how are you doing',
      'how you doing',
      "how's it going",
      'hows it going',
      'how is it going',
      'how have you been',
      "what's up",
      'whats up',
      'wassup',
    ],
    quoteText: 'Clarity comes faster when we think things through together.',
    replyTemplate:
      "I'm doing great, {name}—thanks for asking! \"{quote}\" How are you doing today, and what would you like to tackle?",
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-how-are-you-2',
    category: 'how_are_you',
    triggers: [
      'how are you',
      'how are u',
      'how r u',
      'how are you doing',
      "how's it going",
      "how's your day",
      'how is your day',
      "what's up",
      'whats up',
    ],
    quoteText: 'Progress is built one calm, steady step at a time.',
    replyTemplate:
      'Doing wonderfully, {name}! "{quote}" How is your day going so far—anything I can help you build or sort out?',
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-how-are-you-3',
    category: 'how_are_you',
    triggers: [
      'how are you',
      'how are you doing',
      'how do you do',
      "how's everything",
      'how is everything',
    ],
    quoteText: 'Small sparks of curiosity often turn into our favorite projects.',
    replyTemplate:
      "I'm energized and ready whenever you are, {name}! \"{quote}\" How are things going on your end?",
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-morning-1',
    category: 'morning',
    triggers: ['good morning', 'morning', 'gm'],
    quoteText: 'A calm, focused start sets the tone for the whole day.',
    replyTemplate:
      'Good morning, {name}! "{quote}" What is first on your mind today?',
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-afternoon-1',
    category: 'afternoon',
    triggers: ['good afternoon', 'afternoon'],
    quoteText: 'Keep your momentum steady—small wins add up quickly.',
    replyTemplate:
      'Good afternoon, {name}! "{quote}" What are we working on next?',
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-evening-1',
    category: 'evening',
    triggers: ['good evening', 'evening'],
    quoteText: 'Even a quiet hour in the evening can unlock your clearest ideas.',
    replyTemplate:
      'Good evening, {name}! "{quote}" How can I help you wrap up or explore tonight?',
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-night-1',
    category: 'night',
    triggers: ['good night', 'goodnight', 'gn'],
    quoteText: 'Rest well and let tomorrow meet you with a clear mind.',
    replyTemplate:
      'Good night, {name}! "{quote}" Let me know if you need one last note saved before heading off.',
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-thanks-1',
    category: 'thanks',
    triggers: ['thanks', 'thank you', 'thx', 'ty', 'appreciate it', 'tysm'],
    quoteText: 'Happy to help anytime—great teamwork makes tough tasks lighter.',
    replyTemplate:
      "You're very welcome, {name}! \"{quote}\" Let me know what else we should look at next.",
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-farewell-1',
    category: 'farewell',
    triggers: ['bye', 'goodbye', 'see you', 'see ya', 'cya', 'later', 'talk later'],
    quoteText: 'Take care—your workspace and memory notes will be waiting right here.',
    replyTemplate:
      'See you soon, {name}! "{quote}" Have a wonderful rest of your day.',
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

const GENERIC_ACCOUNT_NAMES = new Set([
  'guest',
  'friend',
  'user',
  'kestrel user',
  'administrator',
  'admin',
  'anonymous',
  'there',
]);

export function sanitizeAccountDisplayName(raw?: string | null): string | null {
  const clean = (raw || '').trim().replace(/\s+/g, ' ');
  if (!clean || clean.length < 2) return null;
  if (GENERIC_ACCOUNT_NAMES.has(clean.toLowerCase())) return null;
  return clean.slice(0, 60);
}

export function normalizeGreetingPhrase(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[!?.~,"']+$/g, '')
    .replace(/^[,.\s]+|[,.\s]+$/g, '')
    .replace(/\b(kestrel|there|bro|dude|mate|pal|man|buddy|ai)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface CasualGreetingMatch {
  category: GreetingCategory;
  language: 'es' | 'fr' | 'hi_in' | 'en';
  matchedQuote: GreetingQuote;
}

export function matchCasualGreeting(
  rawText: string,
  availableQuotes: GreetingQuote[],
  rotationSeed = 0,
): CasualGreetingMatch | null {
  const normalized = normalizeGreetingPhrase(rawText);
  if (!normalized || normalized.length > 52) {
    return null;
  }

  const rawLower = rawText.trim().toLowerCase().replace(/[!?.~]+$/g, '').trim();

  // Quick multilingual detection
  if (/^(hola|buenos dias|buenas tardes|buenas noches|como estas)\b/.test(rawLower)) {
    const howAreYouEs = /como estas/.test(rawLower);
    const quotePool = availableQuotes.filter(
      (q) => q.category === (howAreYouEs ? 'how_are_you' : 'greeting'),
    );
    const chosen = quotePool[0] || DEFAULT_GREETING_QUOTES[0];
    return {
      category: howAreYouEs ? 'how_are_you' : 'greeting',
      language: 'es',
      matchedQuote: chosen,
    };
  }
  if (/^(bonjour|salut|ca va|comment vas-tu|bonsoir)\b/.test(rawLower)) {
    const howAreYouFr = /ca va|comment vas/.test(rawLower);
    const quotePool = availableQuotes.filter(
      (q) => q.category === (howAreYouFr ? 'how_are_you' : 'greeting'),
    );
    const chosen = quotePool[0] || DEFAULT_GREETING_QUOTES[0];
    return {
      category: howAreYouFr ? 'how_are_you' : 'greeting',
      language: 'fr',
      matchedQuote: chosen,
    };
  }
  if (/^(namaste|namaskar)\b/.test(rawLower)) {
    const quotePool = availableQuotes.filter((q) => q.category === 'greeting');
    const chosen = quotePool[0] || DEFAULT_GREETING_QUOTES[0];
    return {
      category: 'greeting',
      language: 'hi_in',
      matchedQuote: chosen,
    };
  }

  // Combined greetings such as "hi how are you" or "hello good morning"
  const isCombinedHowAreYou =
    /^(?:hi|hello|hey|yo|hiya|heya)?\s*(?:how are you|how are u|how r u|how are you doing|how you doing|how's it going|hows it going|how is it going|how have you been|how's your day|how is your day|what's up|whats up|wassup)$/.test(
      normalized,
    );
  const isCombinedMorning = /^(?:hi|hello|hey)?\s*(?:good morning|morning|gm)$/.test(
    normalized,
  );
  const isCombinedAfternoon = /^(?:hi|hello|hey)?\s*(?:good afternoon|afternoon)$/.test(
    normalized,
  );
  const isCombinedEvening = /^(?:hi|hello|hey)?\s*(?:good evening|evening)$/.test(
    normalized,
  );
  const isCombinedNight = /^(?:ok|okay)?\s*(?:good night|goodnight|gn)$/.test(
    normalized,
  );

  const pool = availableQuotes.length > 0 ? availableQuotes : DEFAULT_GREETING_QUOTES;

  let targetCategory: GreetingCategory | null = null;
  if (isCombinedHowAreYou) targetCategory = 'how_are_you';
  else if (isCombinedMorning) targetCategory = 'morning';
  else if (isCombinedAfternoon) targetCategory = 'afternoon';
  else if (isCombinedEvening) targetCategory = 'evening';
  else if (isCombinedNight) targetCategory = 'night';

  // Exact trigger match against any stored / custom quote (prioritizes custom quotes when matched)
  const triggerMatches = pool.filter((entry) =>
    entry.triggers.some((t) => {
      const cleanTrigger = t.trim().toLowerCase();
      return cleanTrigger === normalized || cleanTrigger === rawLower;
    }),
  );

  if (triggerMatches.length > 0) {
    const sorted = [...triggerMatches].sort((a, b) => {
      const aCustom = a.createdByUid ? 1 : 0;
      const bCustom = b.createdByUid ? 1 : 0;
      return bCustom - aCustom;
    });
    const chosen = sorted[Math.abs(rotationSeed) % sorted.length];
    return {
      category: chosen.category,
      language: 'en',
      matchedQuote: chosen,
    };
  }

  if (targetCategory) {
    const categoryPool = pool.filter((q) => q.category === targetCategory);
    const fallbackPool = DEFAULT_GREETING_QUOTES.filter(
      (q) => q.category === targetCategory,
    );
    const candidates = categoryPool.length > 0 ? categoryPool : fallbackPool;
    const sorted = [...candidates].sort((a, b) => {
      const aCustom = a.createdByUid ? 1 : 0;
      const bCustom = b.createdByUid ? 1 : 0;
      return bCustom - aCustom;
    });
    const chosen = sorted[Math.abs(rotationSeed) % sorted.length];
    return {
      category: targetCategory,
      language: 'en',
      matchedQuote: chosen,
    };
  }

  return null;
}

export function renderCasualGreetingReply(input: {
  match: CasualGreetingMatch;
  userName?: string | null;
}): string {
  const { match, userName } = input;
  const cleanName = sanitizeAccountDisplayName(userName);
  const firstName = cleanName ? cleanName.split(/\s+/)[0] : '';

  if (match.language === 'es') {
    if (match.category === 'how_are_you') {
      return firstName
        ? `¡Todo muy bien, ${firstName}, gracias por preguntar! "${match.matchedQuote.quoteText}" ¿Cómo estás tú hoy y en qué te ayudo?`
        : `¡Todo muy bien, gracias por preguntar! "${match.matchedQuote.quoteText}" ¿Cómo estás hoy y en qué trabajamos?`;
    }
    return firstName
      ? `¡Hola, ${firstName}! Qué gusto saludarte. ¿En qué estamos trabajando hoy?`
      : '¡Hola! Qué gusto saludarte. ¿En qué estamos trabajando hoy?';
  }

  if (match.language === 'fr') {
    if (match.category === 'how_are_you') {
      return firstName
        ? `Je vais très bien, ${firstName}, merci de demander ! "${match.matchedQuote.quoteText}" Et toi, comment vas-tu aujourd'hui ?`
        : `Je vais très bien, merci de demander ! "${match.matchedQuote.quoteText}" Comment vas-tu aujourd'hui ?`;
    }
    return firstName
      ? `Bonjour ${firstName} ! Ravi de te retrouver. Sur quoi travaillons-nous aujourd'hui ?`
      : 'Bonjour ! Ravi de te retrouver. Sur quoi travaillons-nous aujourd’hui ?';
  }

  if (match.language === 'hi_in') {
    return firstName
      ? `Namaste, ${firstName}! Great to connect with you. "${match.matchedQuote.quoteText}" What are we working on today?`
      : `Namaste! Great to connect with you. "${match.matchedQuote.quoteText}" What are we working on today?`;
  }

  const template = match.matchedQuote.replyTemplate;
  const quote = match.matchedQuote.quoteText;

  if (firstName) {
    return template
      .replace(/\{name\}/g, firstName)
      .replace(/\{quote\}/g, quote)
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Cleanly strip {name} punctuation when the user's name is not known yet
  return template
    .replace(/,\s*\{name\}/g, '')
    .replace(/\{name\}[,\s—-]*/g, '')
    .replace(/\{quote\}/g, quote)
    .replace(/\s+!/g, '!')
    .replace(/\s+/g, ' ')
    .trim();
}
