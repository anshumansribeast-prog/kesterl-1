import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANIMATION_THEMES,
  buildAnimatedVideoPlayerHtml,
  buildDeterministicStoryboard,
  detectAnimatedVideoIntent,
  easeInOutQuad,
  easeOutCubic,
  getExportDimensions,
  getTotalDurationSec,
  inferStyleFromPrompt,
  resolveFramePosition,
} from './animationStudio';
import { MUSIC_TRACKS, inferMusicTrackFromPrompt } from './videoMusic';

test('animationStudio: infers visual theme style from English and Hindi prompts', () => {
  assert.equal(inferStyleFromPrompt('How black holes warp space and time'), 'cosmic');
  assert.equal(inferStyleFromPrompt('CMMS factory maintenance software walkthrough'), 'blueprint');
  assert.equal(inferStyleFromPrompt('AI neural network code pulse'), 'cyber');
  assert.equal(inferStyleFromPrompt('Solar horizon fitness launch story'), 'horizon');
  assert.equal(inferStyleFromPrompt('DNA genetics and human health'), 'oceanic');
  assert.equal(inferStyleFromPrompt('Finance wealth and investment strategy'), 'royal');
  assert.equal(inferStyleFromPrompt(' अंतरिक्ष और ग्रहों की कहानी'), 'cosmic');
  assert.equal(inferStyleFromPrompt('History of printing press'), 'royal');
  assert.equal(inferStyleFromPrompt('Cyberpunk noir synthwave neon laser'), 'cyberpunk_neon');
  assert.equal(inferStyleFromPrompt('35mm gold cinema movie trailer'), 'cinema_gold');
  assert.equal(inferStyleFromPrompt('BBC earth wildlife documentary ecosystem'), 'documentary_slate');
  assert.equal(inferStyleFromPrompt('Quantum entanglement and particle superposition'), 'quantum_matrix');
  assert.equal(Object.keys(ANIMATION_THEMES).length, 12);
});

test('animationStudio: exposes 720p and 1080p export dimensions across aspect ratios', () => {
  assert.deepEqual(getExportDimensions('16:9', '720p'), { width: 1280, height: 720 });
  assert.deepEqual(getExportDimensions('16:9', '1080p'), { width: 1920, height: 1080 });
  assert.deepEqual(getExportDimensions('9:16', '720p'), { width: 720, height: 1280 });
  assert.deepEqual(getExportDimensions('9:16', '1080p'), { width: 1080, height: 1920 });
  assert.deepEqual(getExportDimensions('1:1', '720p'), { width: 960, height: 960 });
  assert.deepEqual(getExportDimensions('1:1', '1080p'), { width: 1080, height: 1080 });
  assert.deepEqual(getExportDimensions('21:9', '720p'), { width: 1680, height: 720 });
  assert.deepEqual(getExportDimensions('21:9', '1080p'), { width: 2560, height: 1080 });
  assert.deepEqual(getExportDimensions('4:5', '720p'), { width: 768, height: 960 });
  assert.deepEqual(getExportDimensions('4:5', '1080p'), { width: 1080, height: 1350 });
});

test('animationStudio: infers diverse music tracks and exposes 10 tracks', () => {
  assert.equal(Object.keys(MUSIC_TRACKS).length, 10);
  assert.equal(inferMusicTrackFromPrompt('Black holes in deep space'), 'cinematic');
  assert.equal(inferMusicTrackFromPrompt('CMMS factory maintenance platform'), 'corporate');
  assert.equal(inferMusicTrackFromPrompt('AI neural networks and coding'), 'tech');
  assert.equal(inferMusicTrackFromPrompt('Synthwave neon retro 80s'), 'synthwave');
  assert.equal(inferMusicTrackFromPrompt('Acoustic fingerpicked guitar story'), 'acoustic');
  assert.equal(inferMusicTrackFromPrompt('Epic orchestral symphonic movie score'), 'epic_orchestral');
  assert.equal(inferMusicTrackFromPrompt('Deep zen meditation singing bowl'), 'deep_zen');
});

test('animationStudio: builds multi-scene storyboard with valid durations, layouts and knowledge brief', () => {
  const project = buildDeterministicStoryboard('Build a CMMS equipment maintenance platform', {
    aspectRatio: '21:9',
    resolution: '1080p',
    sceneCount: 4,
  });
  assert.equal(project.scenes.length, 4);
  assert.equal(project.styleId, 'blueprint');
  assert.equal(project.aspectRatio, '21:9');
  assert.equal(project.resolution, '1080p');
  assert.ok(ANIMATION_THEMES[project.styleId]);
  assert.ok(project.summary && project.summary.length > 20);
  assert.ok(project.keyTakeaways && project.keyTakeaways.length >= 2);
  assert.ok(project.topicDossier);
  assert.ok(project.topicDossier.corePrinciples.length >= 3);
  assert.ok(project.topicDossier.verifiedMetrics.length >= 3);
  assert.ok(project.topicDossier.actionableInsights.length >= 3);
  assert.ok(getTotalDurationSec(project.scenes) >= 12);
  const layouts = new Set(project.scenes.map((s) => s.layout));
  assert.ok(layouts.size >= 3, 'Expected diverse scene layouts');
  for (const scene of project.scenes) {
    assert.ok(scene.title.length > 0);
    assert.ok(scene.subtitle.length > 0);
    assert.ok(scene.durationSec >= 1);
  }
});

test('animationStudio: supports Hindi Devanagari storyboard generation', () => {
  const project = buildDeterministicStoryboard('अंतरिक्ष में ब्लैक होल कैसे बनता है');
  assert.ok(project.scenes.length >= 3);
  assert.equal(project.styleId, 'cosmic');
  assert.ok(/[\u0900-\u097F]/.test(project.scenes[0].title));
});

test('animationStudio: resolves timeline frame positions accurately across scenes', () => {
  const project = buildDeterministicStoryboard('Test video', { sceneCount: 3 });
  const d0 = project.scenes[0].durationSec;
  const total = getTotalDurationSec(project.scenes);

  const startPos = resolveFramePosition(project.scenes, 0);
  assert.equal(startPos.sceneIndex, 0);
  assert.equal(startPos.localProgress, 0);

  const midPos = resolveFramePosition(project.scenes, d0 + 0.5);
  assert.equal(midPos.sceneIndex, 1);
  assert.ok(midPos.localProgress > 0 && midPos.localProgress < 1);

  const endPos = resolveFramePosition(project.scenes, total + 10);
  assert.equal(endPos.sceneIndex, 2);
  assert.equal(endPos.globalProgress, 1);
});

test('animationStudio: easing functions remain clamped between 0 and 1', () => {
  assert.equal(easeOutCubic(-1), 0);
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(easeOutCubic(2), 1);
  assert.equal(easeInOutQuad(0), 0);
  assert.equal(easeInOutQuad(0.5), 0.5);
  assert.equal(easeInOutQuad(1), 1);
});

test('animationStudio: detects English and Hindi animated video chat requests', () => {
  assert.equal(detectAnimatedVideoIntent('Make an animated video about black holes'), true);
  assert.equal(detectAnimatedVideoIntent('Create a motion graphic explainer for CMMS'), true);
  assert.equal(detectAnimatedVideoIntent('अंतरिक्ष पर एक एनिमेटेड वीडियो बनाओ'), true);
  assert.equal(detectAnimatedVideoIntent('Build a CMMS software for my factory'), false);
  // Website Builder prompts mentioning video/short/reel/intro/promo/animation must stay webpages
  assert.equal(detectAnimatedVideoIntent('Create a video streaming website'), false);
  assert.equal(detectAnimatedVideoIntent('Build a video editing agency landing page'), false);
  assert.equal(detectAnimatedVideoIntent('Make a clothing store website with a short description'), false);
  assert.equal(detectAnimatedVideoIntent('Create a creator portfolio website with reel showcase'), false);
  assert.equal(detectAnimatedVideoIntent('Build a SaaS homepage with an intro section and smooth animation'), false);
  assert.equal(detectAnimatedVideoIntent('Build a video editing app'), false);
  assert.equal(detectAnimatedVideoIntent('Create a video gallery page'), false);
  assert.equal(detectAnimatedVideoIntent('Make a reel downloader tool'), false);
});

test('animationStudio: builds self-contained auto-playing HTML5 video player with valid script', () => {
  const project = buildDeterministicStoryboard('How black holes warp spacetime', { sceneCount: 5 });
  const html = buildAnimatedVideoPlayerHtml(project);
  assert.ok(html.includes('data-kestrel-artifact="video"'));
  assert.ok(html.includes('Export MP4 / WebM'));
  assert.ok(html.includes('LIVE LOOP'));
  assert.ok(html.includes('requestAnimationFrame'));
  assert.ok(html.includes('Topic Brief'));
  assert.ok(html.includes('music-select'));
  assert.ok(html.includes('theme-select'));
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(match, 'Missing inline <script> in video player HTML');
  assert.doesNotThrow(() => new Function(match[1]), 'Inline video player <script> has syntax error');
});
