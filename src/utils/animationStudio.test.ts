import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANIMATION_THEMES,
  buildAnimatedVideoPlayerHtml,
  buildDeterministicStoryboard,
  detectAnimatedVideoIntent,
  easeInOutQuad,
  easeOutCubic,
  getTotalDurationSec,
  inferStyleFromPrompt,
  resolveFramePosition,
} from './animationStudio';

test('animationStudio: infers visual theme style from English and Hindi prompts', () => {
  assert.equal(inferStyleFromPrompt('How black holes warp space and time'), 'cosmic');
  assert.equal(inferStyleFromPrompt('CMMS factory maintenance software walkthrough'), 'blueprint');
  assert.equal(inferStyleFromPrompt('AI neural network code pulse'), 'cyber');
  assert.equal(inferStyleFromPrompt('Solar horizon fitness launch story'), 'horizon');
  assert.equal(inferStyleFromPrompt('अंतरिक्ष और ग्रहों की कहानी'), 'cosmic');
  assert.equal(inferStyleFromPrompt('History of printing press'), 'editorial');
});

test('animationStudio: builds multi-scene storyboard with valid durations and motifs', () => {
  const project = buildDeterministicStoryboard('Build a CMMS equipment maintenance platform', {
    aspectRatio: '16:9',
    sceneCount: 4,
  });
  assert.equal(project.scenes.length, 4);
  assert.equal(project.styleId, 'blueprint');
  assert.ok(ANIMATION_THEMES[project.styleId]);
  assert.ok(getTotalDurationSec(project.scenes) >= 12);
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
});

test('animationStudio: builds self-contained auto-playing HTML5 video player', () => {
  const project = buildDeterministicStoryboard('How CMMS reduces downtime');
  const html = buildAnimatedVideoPlayerHtml(project);
  assert.ok(html.includes('data-kestrel-artifact="video"'));
  assert.ok(html.includes('Export .webm'));
  assert.ok(html.includes('LIVE LOOP'));
  assert.ok(html.includes('requestAnimationFrame'));
});

