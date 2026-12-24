import type { GreetingCategory, GreetingQuote } from '../types/assistant.ts';

export const DEFAULT_GREETING_QUOTES: GreetingQuote[] = [
  {
    id: 'greet-hi-warm-1',
    category: 'greeting',
    triggers: [
      'hi',
      'hello',
      'hey',
      'yo',
      'hiya',
      'heya',
      'sup',
      'greetings',
      'namaste',
      'namaskar',
      'pranam',
      'नमस्ते',
      'नमस्कार',
      'प्रणाम',
      'हेलो',
      'हाय',
    ],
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
      'kaise ho',
      'kaise hain',
      'kaise ho aap',
      'kya haal hai',
      'sab theek',
      'आप कैसे हैं',
      'कैसे हो',
      'कैसे हैं आप',
      'क्या हाल है',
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
    triggers: ['good morning', 'morning', 'gm', 'suprabhat', 'सुप्रभात', 'शुभ प्रभात'],
    quoteText: 'A calm, focused start sets the tone for the whole day.',
    replyTemplate:
      'Good morning, {name}! "{quote}" What is first on your mind today?',
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-afternoon-1',
    category: 'afternoon',
    triggers: ['good afternoon', 'afternoon', 'शुभ दोपहर'],
    quoteText: 'Keep your momentum steady—small wins add up quickly.',
    replyTemplate:
      'Good afternoon, {name}! "{quote}" What are we working on next?',
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-evening-1',
    category: 'evening',
    triggers: ['good evening', 'evening', 'शुभ संध्या'],
    quoteText: 'Even a quiet hour in the evening can unlock your clearest ideas.',
    replyTemplate:
      'Good evening, {name}! "{quote}" How can I help you wrap up or explore tonight?',
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-night-1',
    category: 'night',
    triggers: ['good night', 'goodnight', 'gn', 'shubh ratri', 'शुभ रात्रि'],
    quoteText: 'Rest well and let tomorrow meet you with a clear mind.',
    replyTemplate:
      'Good night, {name}! "{quote}" Let me know if you need one last note saved before heading off.',
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-thanks-1',
    category: 'thanks',
    triggers: [
      'thanks',
      'thank you',
      'thx',
      'ty',
      'appreciate it',
      'tysm',
      'shukriya',
      'dhanyawad',
      'dhanyavaad',
      'bahut shukriya',
      'शुक्रिया',
      'धन्यवाद',
      'बहुत धन्यवाद',
    ],
    quoteText: 'Happy to help anytime—great teamwork makes tough tasks lighter.',
    replyTemplate:
      "You're very welcome, {name}! \"{quote}\" Let me know what else we should look at next.",
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'greet-farewell-1',
    category: 'farewell',
    triggers: [
      'bye',
      'goodbye',
      'see you',
      'see ya',
      'cya',
      'later',
      'talk later',
      'alvida',
      'phir milenge',
      'अलविदा',
      'फिर मिलेंगे',
    ],
    quoteText: 'Take care—your workspace and memory notes will be waiting right here.',
    replyTemplate:
      'See you soon, {name}! "{quote}" Have a wonderful rest of your day.',
    visibility: 'public_greeting',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

const GENERIC_ACCOUNT_NAMES = new Set([
  'guest',
  'guest user',
  'free',
  'free chat',
  'free guest',
  'free chat guest',
  'free user',
  'friend',
  'user',
  'kestrel user',
  'vesper user',
  'administrator',
  'admin',
  'anonymous',
  'there',
]);

export function sanitizeAccountDisplayName(raw?: string | null): string | null {
  const clean = (raw || '').trim().replace(/\s+/g, ' ');
  if (!clean || clean.length < 2) return null;
  const lower = clean.toLowerCase();
  if (GENERIC_ACCOUNT_NAMES.has(lower)) return null;
  if (/^(free\s+chat|guest\b)/i.test(lower)) return null;
  return clean.slice(0, 60);
}

export function normalizeGreetingPhrase(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[।!?.~,"']+$/g, '')
    .replace(/^[,.\s]+|[,.\s]+$/g, '')
    .replace(/\b(vesper|kestrel|there|bro|dude|mate|pal|man|buddy|ai|ji)\b/gi, '')
    .replace(/(?:वेस्पर|केस्टरल)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface CasualGreetingMatch {
  category: GreetingCategory;
  language: 'es' | 'fr' | 'hi' | 'hi_in' | 'en';
  matchedQuote: GreetingQuote;
}

export function matchCasualGreeting(
  rawText: string,
  availableQuotes: GreetingQuote[],
  rotationSeed = 0,
): CasualGreetingMatch | null {
  const normalized = normalizeGreetingPhrase(rawText);
  if (!normalized || normalized.length > 56) {
    return null;
  }

  const rawLower = rawText.trim().toLowerCase().replace(/[।!?.~]+$/g, '').trim();
  const hasDevanagari = /[\u0900-\u097F]/.test(rawText);
  const pool = availableQuotes.length > 0 ? availableQuotes : DEFAULT_GREETING_QUOTES;

  const pickByCategory = (category: GreetingCategory): GreetingQuote => {
    const matches = pool.filter((q) => q.category === category);
    if (matches.length > 0) {
      return matches[Math.abs(rotationSeed) % matches.length];
    }
    return (
      DEFAULT_GREETING_QUOTES.find((q) => q.category === category) ||
      DEFAULT_GREETING_QUOTES[0]
    );
  };

  // Devanagari Hindi greetings ("नमस्ते", "नमस्ते, आप कैसे हैं?", "धन्यवाद", etc.)
  // Strictly anchored so real Hindi questions (e.g., "कंप्यूटर कैसे चलता है?") are never hijacked.
  if (hasDevanagari) {
    const devLead = '(?:(?:नमस्ते|नमस्कार|प्रणाम|हेलो|हाय|हे|अरे|जी)[,\\s]+)?';
    const devTail = '(?:[,\\s]+(?:भाई|दोस्त|यार|सर|मैम|जी|मित्र|केस्टरल))?';
    if (
      new RegExp(
        `^${devLead}(?:आप\\s+|तुम\\s+|सब\\s+)?(?:कैसे हो|कैसे हैं|कैसी हो|कैसी हैं|क्या हाल(?:\\s+है|\\s+हैं|\\s+चाल(?:\\s+है)?)?|सब ठीक(?:\\s+है)?|सब बढ़िया(?:\\s+है)?|कैसा चल रहा है|कैसे चल रहा है)${devTail}$`,
      ).test(normalized)
    ) {
      return {
        category: 'how_are_you',
        language: 'hi',
        matchedQuote: pickByCategory('how_are_you'),
      };
    }
    if (new RegExp(`^${devLead}(?:सुप्रभात|शुभ प्रभात|गुड मॉर्निंग)${devTail}$`).test(normalized)) {
      return { category: 'morning', language: 'hi', matchedQuote: pickByCategory('morning') };
    }
    if (new RegExp(`^${devLead}(?:शुभ दोपहर|गुड आफ्टरनून)${devTail}$`).test(normalized)) {
      return { category: 'afternoon', language: 'hi', matchedQuote: pickByCategory('afternoon') };
    }
    if (new RegExp(`^${devLead}(?:शुभ संध्या|गुड ईवनिंग)${devTail}$`).test(normalized)) {
      return { category: 'evening', language: 'hi', matchedQuote: pickByCategory('evening') };
    }
    if (new RegExp(`^${devLead}(?:शुभ रात्रि|गुड नाइट)${devTail}$`).test(normalized)) {
      return { category: 'night', language: 'hi', matchedQuote: pickByCategory('night') };
    }
    if (
      new RegExp(
        `^(?:आपका\\s+|बहुत\\s+|बड़ा\\s+)?(?:शुक्रिया|धन्यवाद|थैंक्यू|थैंक्स)${devTail}$`,
      ).test(normalized)
    ) {
      return { category: 'thanks', language: 'hi', matchedQuote: pickByCategory('thanks') };
    }
    if (new RegExp(`^(?:अच्छा[,\\s]+)?(?:अलविदा|फिर मिलेंगे|बाय|बाय बाय|चलते हैं)${devTail}$`).test(normalized)) {
      return { category: 'farewell', language: 'hi', matchedQuote: pickByCategory('farewell') };
    }
    if (/^(?:नमस्ते|नमस्कार|प्रणाम|हेलो|हाय|हे)(?:\s+(?:नमस्ते|केस्टरल|दोस्त|भाई|सर|जी))?$/.test(normalized)) {
      return { category: 'greeting', language: 'hi', matchedQuote: pickByCategory('greeting') };
    }
  }

  // Roman Hinglish greetings
  if (
    /^(?:namaste|namaskar|pranam|hello|hi)?\s*(?:kaise ho|kaise hain|kaise ho aap|aap kaise hain|kya haal hai|sab theek|sab badhiya)$/.test(
      normalized,
    )
  ) {
    return { category: 'how_are_you', language: 'hi_in', matchedQuote: pickByCategory('how_are_you') };
  }
  if (/^(namaste|namaskar|pranam)\b/.test(normalized)) {
    return { category: 'greeting', language: 'hi_in', matchedQuote: pickByCategory('greeting') };
  }
  if (/^(suprabhat)\b/.test(normalized)) {
    return { category: 'morning', language: 'hi_in', matchedQuote: pickByCategory('morning') };
  }
  if (/^(shubh ratri)\b/.test(normalized)) {
    return { category: 'night', language: 'hi_in', matchedQuote: pickByCategory('night') };
  }
  if (/^(bahut\s+)?(shukriya|dhanyawad|dhanyavaad)\b/.test(normalized)) {
    return { category: 'thanks', language: 'hi_in', matchedQuote: pickByCategory('thanks') };
  }
  if (/^(alvida|phir milenge)\b/.test(normalized)) {
    return { category: 'farewell', language: 'hi_in', matchedQuote: pickByCategory('farewell') };
  }

  // Spanish / French quick greetings
  if (/^(hola|buenos dias|buenas tardes|buenas noches|como estas)\b/.test(rawLower)) {
    const howAreYouEs = /como estas/.test(rawLower);
    return {
      category: howAreYouEs ? 'how_are_you' : 'greeting',
      language: 'es',
      matchedQuote: pickByCategory(howAreYouEs ? 'how_are_you' : 'greeting'),
    };
  }
  if (/^(bonjour|salut|ca va|comment vas-tu|bonsoir)\b/.test(rawLower)) {
    const howAreYouFr = /ca va|comment vas/.test(rawLower);
    return {
      category: howAreYouFr ? 'how_are_you' : 'greeting',
      language: 'fr',
      matchedQuote: pickByCategory(howAreYouFr ? 'how_are_you' : 'greeting'),
    };
  }

  // Combined English greetings such as "hi how are you" or "hello good morning"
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

  let targetCategory: GreetingCategory | null = null;
  if (isCombinedHowAreYou) targetCategory = 'how_are_you';
  else if (isCombinedMorning) targetCategory = 'morning';
  else if (isCombinedAfternoon) targetCategory = 'afternoon';
  else if (isCombinedEvening) targetCategory = 'evening';
  else if (isCombinedNight) targetCategory = 'night';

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
      language: hasDevanagari ? 'hi' : 'en',
      matchedQuote: chosen,
    };
  }

  if (targetCategory) {
    return {
      category: targetCategory,
      language: hasDevanagari ? 'hi' : 'en',
      matchedQuote: pickByCategory(targetCategory),
    };
  }

  return null;
}

export function renderCasualGreetingReply(input: {
  match: CasualGreetingMatch;
  userName?: string | null;
  preferredLanguage?: string;
}): string {
  const { match, userName, preferredLanguage } = input;
  const cleanName = sanitizeAccountDisplayName(userName);
  const firstName = cleanName ? cleanName.split(/\s+/)[0] : '';

  const effectiveLang =
    match.language === 'en' && preferredLanguage === 'hi'
      ? 'hi'
      : match.language === 'en' && preferredLanguage === 'hi-Latn'
        ? 'hi_in'
        : match.language;

  if (effectiveLang === 'es') {
    if (match.category === 'how_are_you') {
      return firstName
        ? `¡Todo muy bien, ${firstName}, gracias por preguntar! "${match.matchedQuote.quoteText}" ¿Cómo estás tú hoy y en qué te ayudo?`
        : `¡Todo muy bien, gracias por preguntar! "${match.matchedQuote.quoteText}" ¿Cómo estás hoy y en qué trabajamos?`;
    }
    return firstName
      ? `¡Hola, ${firstName}! Qué gusto saludarte. ¿En qué estamos trabajando hoy?`
      : '¡Hola! Qué gusto saludarte. ¿En qué estamos trabajando hoy?';
  }

  if (effectiveLang === 'fr') {
    if (match.category === 'how_are_you') {
      return firstName
        ? `Je vais très bien, ${firstName}, merci de demander ! "${match.matchedQuote.quoteText}" Et toi, comment vas-tu aujourd'hui ?`
        : `Je vais très bien, merci de demander ! "${match.matchedQuote.quoteText}" Comment vas-tu aujourd'hui ?`;
    }
    return firstName
      ? `Bonjour ${firstName} ! Ravi de te retrouver. Sur quoi travaillons-nous aujourd'hui ?`
      : 'Bonjour ! Ravi de te retrouver. Sur quoi travaillons-nous aujourd’hui ?';
  }

  if (effectiveLang === 'hi') {
    const namePart = firstName ? `, ${firstName}` : '';
    switch (match.category) {
      case 'how_are_you':
        return `मैं बिल्कुल ठीक हूँ${namePart} — पूछने के लिए धन्यवाद! आप कैसे हैं, और आज मैं आपकी किस काम, कोडिंग या सवाल में मदद कर सकता हूँ?`;
      case 'morning':
        return `सुप्रभात${namePart}! आशा है आपका दिन शानदार हो। बताइए, आज हम किस विषय पर काम या चर्चा करें?`;
      case 'afternoon':
        return `शुभ दोपहर${namePart}! बताइए, अभी मैं आपकी क्या मदद कर सकता हूँ?`;
      case 'evening':
        return `शुभ संध्या${namePart}! आज शाम आप क्या बनाना, सीखना या जानना चाहते हैं?`;
      case 'night':
        return `शुभ रात्रि${namePart}! आराम कीजिए — अगर कोई आखिरी सवाल या नोट सहेजना हो तो बताइए।`;
      case 'thanks':
        return `आपका बहुत-बहुत स्वागत है${namePart}! जब भी मदद की ज़रूरत हो, बेझिझक पूछिए।`;
      case 'farewell':
        return `फिर मिलेंगे${namePart}! आपका दिन शुभ रहे — आपकी बातचीत और मेमोरी यहाँ सुरक्षित रहेगी।`;
      default:
        return `नमस्ते${namePart}! आपसे बात करके बहुत अच्छा लगा। बताइए, आज मैं आपकी क्या सहायता कर सकता हूँ?`;
    }
  }

  if (effectiveLang === 'hi_in') {
    const namePart = firstName ? `, ${firstName}` : '';
    switch (match.category) {
      case 'how_are_you':
        return `Main bilkul theek hoon${namePart} — poochhne ke liye shukriya! Aap kaise hain aur aaj hum kis kaam ya topic par shuru karein?`;
      case 'morning':
        return `Suprabhat${namePart}! Aapka din accha guzre. Bataiye aaj kya banana ya samajhna hai?`;
      case 'night':
        return `Shubh ratri${namePart}! Apna khayal rakhein, kal phir yahin milenge.`;
      case 'thanks':
        return `Aapka bahut swagat hai${namePart}! Kabhi bhi kisi help ki zaroorat ho toh zaroor bataiye.`;
      case 'farewell':
        return `Phir milenge${namePart}! Aapki chats aur memory notes yahin safe rahenge.`;
      default:
        return `Namaste${namePart}! Aapse connect hokar accha laga. Bataiye aaj main aapki kya madad kar sakta hoon?`;
    }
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

  return template
    .replace(/,\s*\{name\}/g, '')
    .replace(/\{name\}[,\s—-]*/g, '')
    .replace(/\{quote\}/g, quote)
    .replace(/\s+!/g, '!')
    .replace(/\s+/g, ' ')
    .trim();
}
