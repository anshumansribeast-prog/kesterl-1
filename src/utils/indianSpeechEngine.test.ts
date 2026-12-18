import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSpeechPersona,
  getSpeechProfile,
  normalizeTextForIndianSpeech,
  resolveIndianBcp47,
  scoreVoiceForIndianLocale,
  segmentBilingualSpeech,
  selectBestIndianVoice,
  type VoiceCandidate,
} from './indianSpeechEngine';

test('selectBestIndianVoice strictly prefers hi-IN and en-IN over US voices', () => {
  const mixedVoices: VoiceCandidate[] = [
    { name: 'Samantha', lang: 'en-US', default: true },
    { name: 'Google US English', lang: 'en-US' },
    { name: 'Microsoft David - English (United States)', lang: 'en-US' },
    { name: 'Microsoft Neerja Online (Natural) - English (India)', lang: 'en-IN' },
    { name: 'Google हिन्दी', lang: 'hi-IN' },
    { name: 'Daniel', lang: 'en-GB' },
  ];

  const pickedHindi = selectBestIndianVoice(mixedVoices, 'hi-IN');
  assert.equal(pickedHindi?.lang, 'hi-IN');
  assert.equal(pickedHindi?.name, 'Google हिन्दी');

  const pickedIndianEnglish = selectBestIndianVoice(mixedVoices, 'en-IN');
  assert.equal(pickedIndianEnglish?.lang, 'en-IN');
  assert.match(pickedIndianEnglish?.name || '', /Neerja/i);
});

test('selectBestIndianVoice falls back to non-US or Indian voices before en-US when exact locale is absent', () => {
  const noEnInVoices: VoiceCandidate[] = [
    { name: 'Google US English', lang: 'en-US' },
    { name: 'Microsoft Swara - Hindi (India)', lang: 'hi-IN' },
  ];

  const picked = selectBestIndianVoice(noEnInVoices, 'en-IN');
  assert.equal(picked?.lang, 'hi-IN');
  assert.ok(
    scoreVoiceForIndianLocale(noEnInVoices[1], 'en-IN') >
      scoreVoiceForIndianLocale(noEnInVoices[0], 'en-IN'),
  );
});

test('resolveIndianBcp47 remaps en-US hints to en-IN and honors Devanagari', () => {
  assert.equal(resolveIndianBcp47('en-US', 'auto', 'Hello friend'), 'en-IN');
  assert.equal(resolveIndianBcp47('en-US', 'auto', 'नमस्ते दोस्त'), 'hi-IN');
  assert.equal(resolveIndianBcp47(undefined, 'hi', 'Hello'), 'hi-IN');
  assert.equal(resolveIndianBcp47(undefined, 'hi-Latn', 'Kaise ho'), 'en-IN');
});

test('normalizeTextForIndianSpeech strips markdown and applies Hinglish & Indian tech lexicons', () => {
  const hindiHinglish = normalizeTextForIndianSpeech(
    'Namaste dost! Kestrel par aapka swagat hai. Shukriya, API ready hai.',
    { lexiconEnabled: true, preferDevanagariHinglish: true },
  );
  assert.match(hindiHinglish, /नमस्ते/);
  assert.match(hindiHinglish, /दोस्त/);
  assert.match(hindiHinglish, /केस्टरल/);
  assert.match(hindiHinglish, /शुक्रिया/);

  const englishTech = normalizeTextForIndianSpeech(
    '**Kestrel** uses `PostgreSQL` & JSON APIs (`₹500`, 95%). Check https://example.com',
    { lexiconEnabled: true, preferDevanagariHinglish: false },
  );
  assert.doesNotMatch(englishTech, /\*\*|https:\/\//);
  assert.match(englishTech, /Kes-trel/);
  assert.match(englishTech, /Post-gres Q L/);
  assert.match(englishTech, /500 rupees/);
  assert.match(englishTech, /95 percent/);
});

test('segmentBilingualSpeech splits Hindi/English runs and applies Indian pitch & cadence modulation', () => {
  const segments = segmentBilingualSpeech(
    'नमस्ते राहुल! आज हम React सीखेंगे, क्या आप तैयार हैं?',
    {
      profileId: 'indian-bilingual-warm',
      personaId: 'Kore',
      bilingualSegmentSwitch: true,
    },
  );

  assert.ok(segments.length >= 4);
  const hasHindiSeg = segments.some((s) => s.lang === 'hi-IN' && /नमस्ते/.test(s.text));
  const hasEnInSeg = segments.some((s) => s.lang === 'en-IN' && /React/.test(s.text));
  assert.equal(hasHindiSeg, true);
  assert.equal(hasEnInSeg, true);

  const questionSeg = segments.find((s) => s.intonation === 'question');
  const statementSeg = segments.find((s) => s.intonation === 'exclamation');
  assert.ok(questionSeg, 'should identify question intonation segment');
  assert.ok(statementSeg, 'should identify statement/exclamation segment');
  assert.ok(
    questionSeg!.pitch > statementSeg!.pitch,
    'question rising Indian cadence should have higher pitch than statement',
  );
  assert.ok(
    questionSeg!.rate < statementSeg!.rate,
    'question should slightly ease speaking rate for clarity',
  );
});

test('getSpeechProfile and getSpeechPersona return distinct calibrated defaults', () => {
  const hindiProfile = getSpeechProfile('hindi-native-fluent');
  const calmProfile = getSpeechProfile('calm-storyteller');
  assert.ok(calmProfile.baseRate < hindiProfile.baseRate);
  assert.ok(calmProfile.sentencePauseMs > hindiProfile.sentencePauseMs);

  const charon = getSpeechPersona('Charon');
  const puck = getSpeechPersona('Puck');
  assert.ok(charon.pitchOffset < puck.pitchOffset);
});

test('speakWithIndianVoicePipeline skips neural TTS fetch when preferNeuralTts is false (instant mode)', async () => {
  const { speakWithIndianVoicePipeline } = await import('./indianSpeechEngine');
  let fetchCalled = false;
  const outcome = await speakWithIndianVoicePipeline({
    text: 'Computer science is the study of algorithms and computation.',
    preferNeuralTts: false,
    options: { fastCadence: true },
    authFetch: async () => {
      fetchCalled = true;
      return new Response(JSON.stringify({ available: false }));
    },
  });
  assert.equal(fetchCalled, false);
  assert.equal(outcome.segmentsSpoken, 0); // Node env has no window.speechSynthesis
});

