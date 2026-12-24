import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  Film,
  ImagePlay,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ANIMATION_THEMES,
  ASPECT_RATIO_DIMENSIONS,
  buildDeterministicStoryboard,
  buildSceneNarration,
  getExportDimensions,
  getTotalDurationSec,
  inferMotifFromDirection,
  renderAnimationFrame,
  resolveFramePosition,
  type AnimationAspectRatio,
  type AnimationProject,
  type AnimationResolution,
  type AnimationScene,
  type AnimationSceneLayout,
  type AnimationStyleId,
  type AnimationTransitionType,
  type AnimationVisualMotif,
} from '../utils/animationStudio';
import {
  exportAnimationGif,
  exportAnimationViaRecorder,
  triggerBlobDownload,
  type ExportFormat,
} from '../utils/videoExporter';
import {
  MUSIC_TRACKS,
  startMusicSession,
  type MusicSession,
  type MusicTrackId,
} from '../utils/videoMusic';
import { safeParseJsonResponse } from '../utils/kestrelApi';

interface VideoStudioViewProps {
  authFetch?: (input: string, init?: RequestInit) => Promise<Response>;
}

const EXAMPLE_PROMPTS = [
  'How 3D games render depth, lighting, and physics at 60 FPS',
  'How black holes warp space, light, and time across the universe',
  'How coding works: variables, loops, functions, and top languages',
  'How compound growth and the Rule of 72 build long-term wealth',
  'How human DNA, sleep, and exercise drive cellular health',
  'अंतरिक्ष में तारों का जन्म और सौरमंडल की कहानी',
];

const MOTIF_OPTIONS: Array<{ id: AnimationVisualMotif; label: string }> = [
  { id: 'orbit', label: 'Orbital Rings' },
  { id: 'grid', label: 'Mechanical Gears' },
  { id: 'wave', label: 'Signal Waves' },
  { id: 'bars', label: 'Animated Bars' },
  { id: 'particles', label: 'Neural Network' },
  { id: 'burst', label: 'Radial Burst' },
  { id: 'helix', label: 'DNA Helix' },
];

const LAYOUT_OPTIONS: Array<{ id: AnimationSceneLayout; label: string }> = [
  { id: 'hero_split', label: 'Hero Split' },
  { id: 'stat_spotlight', label: 'Stat Spotlight' },
  { id: 'fact_cards', label: '4 Fact Cards' },
  { id: 'timeline_steps', label: 'Timeline Steps' },
  { id: 'quote_focus', label: 'Quote / Takeaway' },
];

const TRANSITION_OPTIONS: Array<{ id: AnimationTransitionType; label: string }> = [
  { id: 'fade', label: 'Fade' },
  { id: 'slide', label: 'Slide' },
  { id: 'zoom', label: 'Zoom' },
];

interface ExportArtifact {
  url: string;
  ext: 'mp4' | 'gif' | 'webm';
  sizeMb: string;
  width: number;
  height: number;
  durationSec: number;
  blob: Blob;
  note?: string;
}

export function VideoStudioView({ authFetch }: VideoStudioViewProps) {
  const [prompt, setPrompt] = useState(EXAMPLE_PROMPTS[0]);
  const [customDirection, setCustomDirection] = useState('');
  const [project, setProject] = useState<AnimationProject>(() =>
    buildDeterministicStoryboard(EXAMPLE_PROMPTS[0], {
      styleId: 'blueprint',
      aspectRatio: '16:9',
      resolution: '720p',
      musicTrackId: 'corporate',
      sceneCount: 4,
      showSubtitles: true,
    }),
  );
  const [selectedSceneId, setSelectedSceneId] = useState<string>('scene-1');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [musicPreviewActive, setMusicPreviewActive] = useState(false);
  const [voiceExplainActive, setVoiceExplainActive] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0.4);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportedArtifact, setExportedArtifact] = useState<ExportArtifact | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playRafRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number | null>(null);
  const lastUiSyncRef = useRef<number>(0);
  const timeRef = useRef<number>(currentTimeSec);
  const musicSessionRef = useRef<MusicSession | null>(null);
  const lastSpokenSceneRef = useRef<string | null>(null);
  const projectRef = useRef<AnimationProject>(project);
  projectRef.current = project;

  const resolution: AnimationResolution = project.resolution || '720p';
  const musicTrackId: MusicTrackId = project.musicTrackId || 'ambient';
  const musicVolume = project.musicVolume ?? 0.55;

  const totalDurationSec = useMemo(
    () => getTotalDurationSec(project.scenes),
    [project.scenes],
  );
  const stageDims = ASPECT_RATIO_DIMENSIONS[project.aspectRatio];
  const exportDims = getExportDimensions(project.aspectRatio, resolution);
  const selectedScene =
    project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];

  const stopPreviewMusic = useCallback(() => {
    if (musicSessionRef.current) {
      musicSessionRef.current.stop();
      musicSessionRef.current = null;
    }
    setMusicPreviewActive(false);
  }, []);

  const togglePreviewMusic = useCallback(() => {
    if (musicSessionRef.current) {
      stopPreviewMusic();
      return;
    }
    if (musicTrackId === 'off') {
      setErrorNotice('Select a music track first to preview audio.');
      return;
    }
    setErrorNotice(null);
    const sess = startMusicSession(musicTrackId, {
      volume: musicVolume,
      connectSpeakers: true,
    });
    if (sess) {
      musicSessionRef.current = sess;
      setMusicPreviewActive(true);
    } else {
      setErrorNotice('Audio playback requires user interaction or Web Audio support.');
    }
  }, [musicTrackId, musicVolume, stopPreviewMusic]);

  useEffect(() => {
    if (musicSessionRef.current) {
      musicSessionRef.current.setVolume(musicVolume);
    }
  }, [musicVolume]);

  useEffect(() => {
    // Restart music live if track changes while previewing
    if (musicPreviewActive) {
      stopPreviewMusic();
      if (musicTrackId !== 'off') {
        const sess = startMusicSession(musicTrackId, {
          volume: musicVolume,
          connectSpeakers: true,
        });
        if (sess) {
          musicSessionRef.current = sess;
          setMusicPreviewActive(true);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [musicTrackId]);

  const stopVoiceNarration = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    lastSpokenSceneRef.current = null;
  }, []);

  const speakSceneText = useCallback((scene: AnimationScene, title: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const isHindi = /[\u0900-\u097F]/.test(scene.title + scene.subtitle + (scene.narration || ''));
    const text = buildSceneNarration(scene, title, isHindi);
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = isHindi ? 'hi-IN' : 'en-US';
    utter.rate = 0.98;
    window.speechSynthesis.speak(utter);
  }, []);

  const toggleVoiceExplain = useCallback(() => {
    if (voiceExplainActive) {
      stopVoiceNarration();
      setVoiceExplainActive(false);
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setErrorNotice('Voice narration requires browser Speech Synthesis support.');
      return;
    }
    setErrorNotice(null);
    setVoiceExplainActive(true);
    const active = projectRef.current;
    const pos = resolveFramePosition(active.scenes, timeRef.current);
    lastSpokenSceneRef.current = pos.scene.id;
    speakSceneText(pos.scene, active.title);
    if (!isPlaying) setIsPlaying(true);
  }, [voiceExplainActive, stopVoiceNarration, speakSceneText, isPlaying]);

  useEffect(() => {
    if (!voiceExplainActive || !isPlaying || exportingFormat) {
      if (!isPlaying || exportingFormat) {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      }
      return;
    }
    const pos = resolveFramePosition(project.scenes, currentTimeSec);
    if (lastSpokenSceneRef.current !== pos.scene.id) {
      lastSpokenSceneRef.current = pos.scene.id;
      speakSceneText(pos.scene, project.title);
    }
  }, [voiceExplainActive, isPlaying, exportingFormat, currentTimeSec, project, speakSceneText]);

  useEffect(() => {
    return () => {
      musicSessionRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const drawAtTime = useCallback((t: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const active = projectRef.current;
    const d = ASPECT_RATIO_DIMENSIONS[active.aspectRatio];
    if (canvas.width !== d.width || canvas.height !== d.height) {
      canvas.width = d.width;
      canvas.height = d.height;
    }
    renderAnimationFrame(ctx, active, t, d.width, d.height);
  }, []);

  useEffect(() => {
    if (!isPlaying) timeRef.current = currentTimeSec;
    drawAtTime(timeRef.current);
  }, [currentTimeSec, project, isPlaying, drawAtTime]);

  useEffect(() => {
    if (!isPlaying || exportingFormat) {
      if (playRafRef.current) cancelAnimationFrame(playRafRef.current);
      playRafRef.current = null;
      lastFrameTsRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastFrameTsRef.current === null) lastFrameTsRef.current = now;
      const elapsedMs = now - lastFrameTsRef.current;
      if (elapsedMs >= 32) {
        const dt = Math.min(0.1, elapsedMs / 1000);
        lastFrameTsRef.current = now;
        const total = getTotalDurationSec(projectRef.current.scenes);
        let next = timeRef.current + dt;
        if (next >= total) next = 0;
        timeRef.current = next;
        drawAtTime(next);
        if (now - lastUiSyncRef.current >= 200) {
          lastUiSyncRef.current = now;
          setCurrentTimeSec(next);
        }
      }
      playRafRef.current = requestAnimationFrame(tick);
    };

    playRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (playRafRef.current) cancelAnimationFrame(playRafRef.current);
      playRafRef.current = null;
      lastFrameTsRef.current = null;
    };
  }, [isPlaying, exportingFormat, drawAtTime]);

  useEffect(() => {
    return () => {
      if (exportedArtifact?.url) URL.revokeObjectURL(exportedArtifact.url);
    };
  }, [exportedArtifact]);

  const handleGenerateStoryboard = async (overridePrompt?: string) => {
    const clean = (overridePrompt ?? prompt).trim();
    if (!clean) {
      setErrorNotice('Enter any topic or script prompt to generate an animated video.');
      return;
    }
    setErrorNotice(null);
    setStatusNotice(null);
    setIsGenerating(true);
    setIsPlaying(false);

    try {
      if (authFetch) {
        const res = await authFetch('/api/studio/storyboard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: clean,
            aspectRatio: project.aspectRatio,
            resolution,
          }),
        });
        if (res.ok) {
          const data = await safeParseJsonResponse<{
            project?: AnimationProject;
            mode?: string;
          }>(res);
          if (data.project?.scenes?.length) {
            const preferredMotif = customDirection.trim() ? inferMotifFromDirection(customDirection) : null;
            const isHindi = /[\u0900-\u097F]/.test(clean);
            const enrichedScenes = data.project.scenes.map((sc, idx) => {
              const withMotif: AnimationScene = {
                ...sc,
                motif: preferredMotif && idx % 2 === 0 ? preferredMotif : sc.motif,
              };
              return {
                ...withMotif,
                narration: buildSceneNarration(withMotif, data.project!.title, isHindi),
              };
            });
            setProject({
              ...data.project,
              scenes: enrichedScenes,
              customAnimationDirection: customDirection.trim() || undefined,
              showSubtitles: project.showSubtitles ?? true,
              resolution,
              musicVolume,
            });
            setSelectedSceneId(enrichedScenes[0].id);
            lastSpokenSceneRef.current = null;
            timeRef.current = 0.25;
            setCurrentTimeSec(0.25);
            setIsPlaying(true);
            setStatusNotice(
              `Generated ${enrichedScenes.length} narrated scenes (${data.mode === 'ai' ? 'AI-directed' : 'Vesper Story Director'}) with ${MUSIC_TRACKS[data.project.musicTrackId || 'ambient'].name} music & live captions.`,
            );
            return;
          }
        }
      }
      const next = buildDeterministicStoryboard(clean, {
        aspectRatio: project.aspectRatio,
        resolution,
        sceneCount: 4,
        customAnimationDirection: customDirection,
        showSubtitles: project.showSubtitles ?? true,
      });
      setProject({ ...next, musicVolume });
      setSelectedSceneId(next.scenes[0].id);
      lastSpokenSceneRef.current = null;
      timeRef.current = 0.25;
      setCurrentTimeSec(0.25);
      setIsPlaying(true);
      setStatusNotice(
        `Generated ${next.scenes.length} narrated scenes (${next.category}) with ${ANIMATION_THEMES[next.styleId].name} theme, captions & ${MUSIC_TRACKS[next.musicTrackId || 'ambient'].name} music.`,
      );
    } catch {
      const next = buildDeterministicStoryboard(clean, {
        aspectRatio: project.aspectRatio,
        resolution,
        sceneCount: 4,
        customAnimationDirection: customDirection,
        showSubtitles: project.showSubtitles ?? true,
      });
      setProject({ ...next, musicVolume });
      setSelectedSceneId(next.scenes[0].id);
      lastSpokenSceneRef.current = null;
      timeRef.current = 0.25;
      setCurrentTimeSec(0.25);
      setIsPlaying(true);
      setStatusNotice(`Generated ${next.scenes.length} multi-layout narrated scenes.`);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleExport = async (format: ExportFormat) => {
    setErrorNotice(null);
    setStatusNotice(null);
    stopPreviewMusic();
    setIsPlaying(false);
    setExportingFormat(format);
    setExportProgress(0);

    try {
      const res =
        format === 'gif'
          ? await exportAnimationGif(project, (pct, t) => {
              setExportProgress(pct);
              timeRef.current = t;
              setCurrentTimeSec(t);
            })
          : await exportAnimationViaRecorder(project, format, resolution, (pct, t) => {
              setExportProgress(pct);
              timeRef.current = t;
              setCurrentTimeSec(t);
            });

      if (exportedArtifact?.url) URL.revokeObjectURL(exportedArtifact.url);
      const url = URL.createObjectURL(res.blob);
      const sizeMb = (res.blob.size / (1024 * 1024)).toFixed(2);
      setExportedArtifact({
        url,
        ext: res.ext,
        sizeMb,
        width: res.width,
        height: res.height,
        durationSec: res.durationSec,
        blob: res.blob,
        note: res.note,
      });
      // Instant download!
      triggerBlobDownload(res.blob, project.title, res.ext);
      setExportProgress(100);
      setStatusNotice(
        `Downloaded ${res.ext.toUpperCase()} (${sizeMb} MB · ${res.width}×${res.height} · ${res.durationSec.toFixed(1)}s).${res.note ? ` ${res.note}` : ''}`,
      );
    } catch (err) {
      setErrorNotice(
        err instanceof Error
          ? err.message
          : `Unable to export ${format.toUpperCase()} in this browser.`,
      );
    } finally {
      setExportingFormat(null);
    }
  };

  const handleUpdateScene = (sceneId: string, patch: Partial<AnimationScene>) => {
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
    }));
  };

  const handleAddScene = () => {
    const newId = `scene-${Date.now().toString(36)}`;
    const layouts: AnimationSceneLayout[] = ['fact_cards', 'stat_spotlight', 'timeline_steps', 'quote_focus', 'hero_split'];
    const newScene: AnimationScene = {
      id: newId,
      kicker: `Chapter ${String(project.scenes.length + 1).padStart(2, '0')}`,
      title: 'New Key Insight',
      subtitle: 'Add rich factual context for this animated chapter.',
      durationSec: 4,
      motif: 'helix',
      layout: layouts[project.scenes.length % layouts.length],
      transition: 'slide',
      statValue: '99%',
      statLabel: 'Key benchmark metric',
      bulletFacts: ['First core fact', 'Second supporting insight', 'Third practical step', 'Fourth outcome'],
    };
    setProject((prev) => ({ ...prev, scenes: [...prev.scenes, newScene] }));
    setSelectedSceneId(newId);
  };

  const handleDeleteScene = (sceneId: string) => {
    if (project.scenes.length <= 1) return;
    setProject((prev) => {
      const remaining = prev.scenes.filter((s) => s.id !== sceneId);
      if (selectedSceneId === sceneId && remaining[0]) {
        setSelectedSceneId(remaining[0].id);
      }
      return { ...prev, scenes: remaining };
    });
  };

  const handleDownloadDossierMd = () => {
    const d = project.topicDossier;
    if (!d) return;
    const lines = [
      `# Topic Research Dossier: ${d.topic}`,
      `**Category:** ${d.category}`,
      `**Generated:** ${new Date().toLocaleDateString()}`,
      '',
      '## Executive Overview',
      d.overview,
      '',
      '## Historical Context',
      d.historicalContext,
      '',
      '## Core Theoretical & Technical Principles',
      ...d.corePrinciples.flatMap((p, i) => [
        `### ${i + 1}. ${p.title}`,
        p.explanation,
        `> **Actionable Takeaway:** ${p.takeaway}`,
        '',
      ]),
      '## Verified Numerical Metrics & Benchmarks',
      '| Metric | Value | Baseline / Benchmark |',
      '| :--- | :--- | :--- |',
      ...d.verifiedMetrics.map((m) => `| ${m.label} | **${m.value}** | ${m.benchmark} |`),
      '',
      '## Actionable Insights & Best Practices',
      ...d.actionableInsights.map((a, i) => `${i + 1}. ${a}`),
      '',
      '## Authoritative References & Standards',
      ...d.recommendedReferences.map((r) => `- **${r.name}** (${r.source}) — ${r.relevance}`),
      '',
      '---',
      '*Generated by Vesper Video Studio*',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    triggerBlobDownload(
      blob,
      `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-dossier`,
      'md' as unknown as 'mp4',
    );
  };

  const handleDownloadNarrationScript = () => {
    const isHindi = /[\u0900-\u097F]/.test(project.prompt + project.title);
    let cursor = 0;
    const lines = [
      `VESPER VIDEO STUDIO — EXPLANATION & NARRATION SCRIPT`,
      `Title: ${project.title}`,
      ...(project.customAnimationDirection
        ? [`Animation Direction: ${project.customAnimationDirection}`]
        : []),
      `Duration: ${totalDurationSec.toFixed(1)}s`,
      '',
    ];
    project.scenes.forEach((sc, idx) => {
      const end = cursor + Math.max(1, Number(sc.durationSec) || 1);
      lines.push(`[Scene ${idx + 1} · ${cursor.toFixed(1)}s – ${end.toFixed(1)}s] ${sc.title}`);
      lines.push(`Visual Motif: ${sc.motif} | Layout: ${sc.layout || 'hero_split'}`);
      lines.push(`Voice Explanation: ${buildSceneNarration(sc, project.title, isHindi)}`);
      lines.push('');
      cursor = end;
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(
      blob,
      `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-script`,
      'txt' as unknown as 'mp4',
    );
  };

  const activeTrack = MUSIC_TRACKS[musicTrackId] || MUSIC_TRACKS.ambient;
  const activeTheme = ANIMATION_THEMES[project.styleId] || ANIMATION_THEMES.cosmic;

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[#FAF9F5] dark:bg-[#1A1917]">
      <div className="mx-auto w-full max-w-7xl space-y-5 p-4 sm:p-6">
        {/* Header + Instant Export Buttons */}
        <div className="flex flex-col gap-3 border-b border-zinc-200 pb-4 lg:flex-row lg:items-end lg:justify-between dark:border-zinc-800">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#D97757]">
              Multi-Style Motion Studio · HD MP4, GIF &amp; WebM
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Animated Video Generator
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Generate rich, multi-layout explainer videos on any topic with built-in background music and instant MP4, GIF, or WebM downloads.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!!exportingFormat}
              onClick={() => void handleExport('mp4')}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#D97757] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#C66242] disabled:opacity-50"
            >
              <Film className="h-3.5 w-3.5" />
              <span>
                {exportingFormat === 'mp4' ? `MP4 ${exportProgress}%` : `Export HD MP4`}
              </span>
            </button>

            <button
              type="button"
              disabled={!!exportingFormat}
              onClick={() => void handleExport('gif')}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <ImagePlay className="h-3.5 w-3.5" />
              <span>
                {exportingFormat === 'gif' ? `GIF ${exportProgress}%` : 'Export GIF'}
              </span>
            </button>

            <button
              type="button"
              disabled={!!exportingFormat}
              onClick={() => void handleExport('webm')}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {exportingFormat === 'webm' ? `WebM ${exportProgress}%` : 'WebM'}
              </span>
            </button>
          </div>
        </div>

        {/* Prompt Bar */}
        <section className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <label
            htmlFor="video-prompt"
            className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200"
          >
            Enter any topic (English or Hindi) — science, coding, history, finance, health, 3D games &amp; more
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="video-prompt"
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isGenerating) void handleGenerateStoryboard();
              }}
              placeholder="e.g. How solar panels convert sunlight into electricity"
              className="flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#D97757] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="button"
              disabled={isGenerating || !!exportingFormat}
              onClick={() => void handleGenerateStoryboard()}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              <Sparkles className="h-4 w-4" />
              <span>{isGenerating ? 'Directing…' : 'Generate Video'}</span>
            </button>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="video-animation-direction"
              className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
            >
              What should happen in the animation? (optional custom visual direction)
            </label>
            <input
              id="video-animation-direction"
              type="text"
              value={customDirection}
              onChange={(e) => setCustomDirection(e.target.value)}
              placeholder="e.g. Glowing planets orbiting a star with golden rings, or neural data particles flowing fast"
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#D97757] focus:outline-none dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-medium">Topics:</span>
            {EXAMPLE_PROMPTS.map((ex, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setPrompt(ex);
                  void handleGenerateStoryboard(ex);
                }}
                className="text-left underline decoration-zinc-300 underline-offset-2 hover:text-[#D97757] dark:decoration-zinc-700"
              >
                {ex.slice(0, 26)}…
              </button>
            ))}
          </div>

          {statusNotice && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {statusNotice}
            </p>
          )}
          {errorNotice && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">
              {errorNotice}
            </p>
          )}
        </section>

        {/* Main Studio Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 8 cols: Live Canvas Stage + Playback + Music + Theme Gallery */}
          <div className="space-y-4 lg:col-span-8">
            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 p-3 dark:border-zinc-800">
              <div className="flex items-center justify-center">
                <canvas
                  ref={canvasRef}
                  width={stageDims.width}
                  height={stageDims.height}
                  data-testid="video-studio-canvas"
                  className={`max-h-[450px] w-auto max-w-full rounded-lg shadow-lg ${
                    project.aspectRatio === '9:16'
                      ? 'aspect-[9/16]'
                      : project.aspectRatio === '4:5'
                        ? 'aspect-[4/5]'
                        : project.aspectRatio === '1:1'
                          ? 'aspect-square'
                          : project.aspectRatio === '21:9'
                            ? 'aspect-[21/9]'
                            : 'aspect-video'
                  }`}
                />
              </div>
            </div>

            {/* Playback, Timeline & Music Controls */}
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!!exportingFormat}
                    onClick={() => {
                      if (currentTimeSec >= totalDurationSec - 0.05) setCurrentTimeSec(0);
                      setIsPlaying((p) => !p);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97757] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C66242] disabled:opacity-50"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{isPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!!exportingFormat}
                    onClick={() => {
                      setIsPlaying(true);
                      timeRef.current = 0;
                      setCurrentTimeSec(0);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restart</span>
                  </button>
                  <button
                    type="button"
                    disabled={!!exportingFormat}
                    onClick={togglePreviewMusic}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      musicPreviewActive
                        ? 'border-[#D97757] bg-[#D97757]/12 text-[#C66242] dark:text-[#E59275]'
                        : 'border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {musicPreviewActive ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                    <span>{musicPreviewActive ? 'Music Playing' : 'Preview Music'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!!exportingFormat}
                    onClick={toggleVoiceExplain}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      voiceExplainActive
                        ? 'border-[#D97757] bg-[#D97757]/12 text-[#C66242] dark:text-[#E59275]'
                        : 'border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Music className="h-3.5 w-3.5" />
                    <span>{voiceExplainActive ? 'Voice On' : 'Voice Explain'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setProject((prev) => ({
                        ...prev,
                        showSubtitles: prev.showSubtitles === false ? true : false,
                      }))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      project.showSubtitles !== false
                        ? 'border-[#D97757]/60 bg-[#D97757]/10 text-[#C66242] dark:text-[#E59275]'
                        : 'border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <span>{project.showSubtitles !== false ? 'Captions On' : 'Captions Off'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadNarrationScript}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Script (.txt)</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                  {isPlaying && (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                      LIVE
                    </span>
                  )}
                  <span>
                    {currentTimeSec.toFixed(1)}s / {totalDurationSec.toFixed(1)}s · {exportDims.width}×{exportDims.height}
                  </span>
                </div>
              </div>

              <input
                type="range"
                aria-label="Timeline scrubber"
                min={0}
                max={totalDurationSec}
                step={0.05}
                value={currentTimeSec}
                disabled={!!exportingFormat}
                onChange={(e) => {
                  setIsPlaying(false);
                  setCurrentTimeSec(Number(e.target.value));
                }}
                className="w-full accent-[#D97757]"
              />

              {/* Clickable Scene Timeline Strip */}
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {project.scenes.map((sc, idx) => {
                  const startSec = project.scenes
                    .slice(0, idx)
                    .reduce((sum, item) => sum + Math.max(1, Number(item.durationSec) || 1), 0);
                  const endSec = startSec + Math.max(1, Number(sc.durationSec) || 1);
                  const isActiveAtTime = currentTimeSec >= startSec && currentTimeSec < endSec;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => {
                        setSelectedSceneId(sc.id);
                        timeRef.current = startSec + 0.35;
                        setCurrentTimeSec(startSec + 0.35);
                        setIsPlaying(true);
                      }}
                      className={`min-w-[115px] flex-1 rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                        isActiveAtTime
                          ? 'border-[#D97757] bg-[#D97757]/12 text-zinc-900 dark:text-zinc-100'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400'
                      }`}
                    >
                      <div className="font-mono text-[10px] opacity-75">
                        {String(idx + 1).padStart(2, '0')} · {sc.layout || 'hero'} · {sc.durationSec.toFixed(1)}s
                      </div>
                      <div className="truncate text-[11px] font-medium">{sc.title}</div>
                    </button>
                  );
                })}
              </div>

              {/* Format, Resolution & Music Grid */}
              <div className="grid grid-cols-1 gap-4 border-t border-zinc-200 pt-3 md:grid-cols-3 dark:border-zinc-800">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Format / Aspect Ratio
                  </div>
                  <div className="flex flex-wrap gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
                    {(['16:9', '9:16', '1:1', '21:9', '4:5'] as AnimationAspectRatio[]).map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => setProject((prev) => ({ ...prev, aspectRatio: ratio }))}
                        className={`flex-1 min-w-[50px] rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                          project.aspectRatio === ratio
                            ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-900 dark:text-zinc-50'
                            : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                        }`}
                      >
                        {ratio}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Export Resolution
                  </div>
                  <div className="flex gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
                    {(['720p', '1080p'] as AnimationResolution[]).map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => setProject((prev) => ({ ...prev, resolution: res }))}
                        className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                          resolution === res
                            ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-900 dark:text-zinc-50'
                            : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                        }`}
                      >
                        {res === '1080p' ? '1080p FHD' : '720p HD'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="music-track-select" className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    <Music className="h-3.5 w-3.5" />
                    <span>Background Music</span>
                  </label>
                  <select
                    id="music-track-select"
                    value={musicTrackId}
                    onChange={(e) => {
                      const nextId = e.target.value as MusicTrackId;
                      setProject((prev) => ({
                        ...prev,
                        musicTrackId: nextId,
                        audioEnabled: nextId !== 'off',
                      }));
                    }}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    {Object.values(MUSIC_TRACKS).map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.name} {tr.bpm ? `(${tr.bpm} BPM)` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {musicTrackId !== 'off' && (
                <div className="flex items-center justify-between gap-3 rounded-lg bg-zinc-50 px-3 py-2 text-xs dark:bg-zinc-950">
                  <span className="text-zinc-600 dark:text-zinc-400">
                    <strong className="text-zinc-900 dark:text-zinc-100">{activeTrack.name}</strong> · {activeTrack.description}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[11px] text-zinc-500">Vol</span>
                    <input
                      type="range"
                      aria-label="Music volume"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={musicVolume}
                      onChange={(e) =>
                        setProject((prev) => ({ ...prev, musicVolume: Number(e.target.value) }))
                      }
                      className="w-20 accent-[#D97757]"
                    />
                  </div>
                </div>
              )}

              {/* Visual Theme Swatch Selector (8 Styles) */}
              <div className="space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-600 dark:text-zinc-400">
                    Visual Style ({Object.keys(ANIMATION_THEMES).length} themes)
                  </span>
                  <span className="text-zinc-500 dark:text-zinc-400">{activeTheme.description}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {Object.values(ANIMATION_THEMES).map((t) => {
                    const active = project.styleId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setProject((prev) => ({ ...prev, styleId: t.id }))}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'border-[#D97757] bg-[#D97757]/12 font-semibold text-zinc-900 dark:text-zinc-100'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300'
                        }`}
                      >
                        <span
                          className="h-4 w-4 shrink-0 rounded-md border border-black/15"
                          style={{ background: `linear-gradient(135deg, ${t.bgStart} 0%, ${t.primary} 60%, ${t.accent} 100%)` }}
                        />
                        <span className="truncate">{t.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Exported File Result */}
            {exportedArtifact && (
              <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-50/70 p-4 dark:border-emerald-500/30 dark:bg-emerald-950/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                    Export Ready · .{exportedArtifact.ext.toUpperCase()} ({exportedArtifact.sizeMb} MB · {exportedArtifact.width}×{exportedArtifact.height})
                  </span>
                  <button
                    type="button"
                    onClick={() => triggerBlobDownload(exportedArtifact.blob, project.title, exportedArtifact.ext)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Save .{exportedArtifact.ext} Again</span>
                  </button>
                </div>
                {exportedArtifact.ext === 'gif' ? (
                  <img
                    src={exportedArtifact.url}
                    alt={project.title}
                    className="max-h-64 w-auto rounded-lg border border-black/10"
                  />
                ) : (
                  <video
                    src={exportedArtifact.url}
                    controls
                    className="max-h-64 w-full rounded-lg bg-black"
                  />
                )}
              </div>
            )}

            {/* Deep Topic Knowledge Dossier & Verified Brief */}
            <section className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-3 dark:border-zinc-800">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#D97757]">
                      {project.topicDossier?.category || project.category || 'Topic Research Dossier'}
                    </span>
                    <span className="rounded-sm bg-[#D97757]/12 px-1.5 py-0.5 text-[10px] font-medium text-[#C66242] dark:text-[#E59275]">
                      VERIFIED FACT BASE
                    </span>
                  </div>
                  <h2 className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50">
                    {project.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  {project.topicDossier && (
                    <button
                      type="button"
                      onClick={handleDownloadDossierMd}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#D97757]" />
                      <span>Download Dossier (.md)</span>
                    </button>
                  )}
                  <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {project.scenes.length} scenes · {totalDurationSec.toFixed(1)}s
                  </span>
                </div>
              </div>

              {/* Overview & Historical Context */}
              <div className="space-y-2 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                <p>
                  <strong>Executive Overview: </strong>
                  {project.topicDossier?.overview || project.summary}
                </p>
                {project.topicDossier?.historicalContext && (
                  <p className="border-l-2 border-[#D97757] pl-2.5 text-zinc-600 dark:text-zinc-400">
                    <strong>Historical Origins: </strong>
                    {project.topicDossier.historicalContext}
                  </p>
                )}
              </div>

              {/* Verified Quantitative Metrics & Industry Benchmarks */}
              {project.topicDossier?.verifiedMetrics && project.topicDossier.verifiedMetrics.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Verified Numerical Metrics &amp; Benchmarks
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {project.topicDossier.verifiedMetrics.map((metric, mi) => (
                      <div
                        key={mi}
                        className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950"
                      >
                        <div className="font-mono text-base font-bold text-[#D97757]">
                          {metric.value}
                        </div>
                        <div className="truncate text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
                          {metric.label}
                        </div>
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                          {metric.benchmark}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Core Principles Cards */}
              {project.topicDossier?.corePrinciples && project.topicDossier.corePrinciples.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Core Theoretical &amp; Engineering Principles
                  </div>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                    {project.topicDossier.corePrinciples.map((prin, pi) => (
                      <div
                        key={pi}
                        className="flex flex-col justify-between rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#D97757]">
                            <span>0{pi + 1}</span>
                            <span>·</span>
                            <span className="truncate">{prin.title}</span>
                          </div>
                          <p className="text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                            {prin.explanation}
                          </p>
                        </div>
                        <div className="mt-2 rounded border border-[#D97757]/25 bg-[#D97757]/10 px-2 py-1 text-[10.5px] font-medium text-[#C66242] dark:text-[#E59275]">
                          Takeaway: {prin.takeaway}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Actionable Insights */}
              {project.topicDossier?.actionableInsights && project.topicDossier.actionableInsights.length > 0 && (
                <div className="space-y-1.5 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Actionable Insights &amp; Best Practices
                  </div>
                  <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs text-zinc-600 dark:text-zinc-400">
                    {project.topicDossier.actionableInsights.map((insight, ii) => (
                      <li key={ii} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{insight}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* References & Standards */}
              {project.topicDossier?.recommendedReferences && project.topicDossier.recommendedReferences.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <span className="flex items-center gap-1 font-semibold text-zinc-700 dark:text-zinc-300">
                    <BookOpen className="h-3 w-3 text-[#D97757]" />
                    References:
                  </span>
                  {project.topicDossier.recommendedReferences.map((ref, ri) => (
                    <span
                      key={ri}
                      className="rounded border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300"
                    >
                      <strong>{ref.name}</strong> ({ref.source})
                    </span>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right 4 cols: Storyboard Scene List & Detailed Editor */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                  Storyboard Scenes ({project.scenes.length})
                </h2>
                <button
                  type="button"
                  onClick={handleAddScene}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Scene</span>
                </button>
              </div>

              <div className="space-y-2">
                {project.scenes.map((scene, idx) => {
                  const active = scene.id === selectedScene?.id;
                  return (
                    <div
                      key={scene.id}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors ${
                        active
                          ? 'border-teal-600 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/40'
                          : 'border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSceneId(scene.id);
                          const startOffset = project.scenes
                            .slice(0, idx)
                            .reduce((a, b) => a + b.durationSec, 0);
                          timeRef.current = startOffset + 0.8;
                          setCurrentTimeSec(startOffset + 0.8);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="font-mono text-[10.5px] text-zinc-500 dark:text-zinc-400">
                          {String(idx + 1).padStart(2, '0')} · {scene.layout || 'hero_split'} · {scene.durationSec.toFixed(1)}s
                        </div>
                        <div className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {scene.title}
                        </div>
                      </button>
                      {project.scenes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteScene(scene.id)}
                          aria-label={`Delete scene ${scene.title}`}
                          className="ml-2 rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-red-600 dark:hover:bg-zinc-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {selectedScene && (
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                  Edit Selected Scene
                </h3>

                <div className="space-y-1">
                  <label htmlFor="scene-layout" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Scene Layout Format
                  </label>
                  <select
                    id="scene-layout"
                    value={selectedScene.layout || 'hero_split'}
                    onChange={(e) =>
                      handleUpdateScene(selectedScene.id, {
                        layout: e.target.value as AnimationSceneLayout,
                      })
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    {LAYOUT_OPTIONS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="scene-kicker" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Kicker
                  </label>
                  <input
                    id="scene-kicker"
                    type="text"
                    value={selectedScene.kicker}
                    onChange={(e) => handleUpdateScene(selectedScene.id, { kicker: e.target.value })}
                    className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="scene-title" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Title
                  </label>
                  <input
                    id="scene-title"
                    type="text"
                    value={selectedScene.title}
                    onChange={(e) => handleUpdateScene(selectedScene.id, { title: e.target.value })}
                    className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="scene-subtitle" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Caption / Knowledge Line
                  </label>
                  <textarea
                    id="scene-subtitle"
                    rows={2}
                    value={selectedScene.subtitle}
                    onChange={(e) => handleUpdateScene(selectedScene.id, { subtitle: e.target.value })}
                    className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="scene-narration" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Spoken Explanation &amp; Video Subtitle
                  </label>
                  <textarea
                    id="scene-narration"
                    rows={3}
                    value={selectedScene.narration || ''}
                    onChange={(e) => handleUpdateScene(selectedScene.id, { narration: e.target.value })}
                    placeholder="What Vesper explains aloud and displays on-screen during this scene..."
                    className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>

                {(selectedScene.layout === 'stat_spotlight' || selectedScene.layout === 'quote_focus') && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label htmlFor="scene-stat" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        Stat Metric
                      </label>
                      <input
                        id="scene-stat"
                        type="text"
                        value={selectedScene.statValue || ''}
                        onChange={(e) => handleUpdateScene(selectedScene.id, { statValue: e.target.value })}
                        placeholder="e.g. -35%"
                        className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="scene-stat-label" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        Stat Label
                      </label>
                      <input
                        id="scene-stat-label"
                        type="text"
                        value={selectedScene.statLabel || ''}
                        onChange={(e) => handleUpdateScene(selectedScene.id, { statLabel: e.target.value })}
                        placeholder="Metric context"
                        className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                      />
                    </div>
                  </div>
                )}

                {(selectedScene.layout === 'fact_cards' || selectedScene.layout === 'timeline_steps') && (
                  <div className="space-y-1">
                    <label htmlFor="scene-facts" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      Key Facts / Steps (one per line, up to 4)
                    </label>
                    <textarea
                      id="scene-facts"
                      rows={4}
                      value={(selectedScene.bulletFacts || []).join('\n')}
                      onChange={(e) =>
                        handleUpdateScene(selectedScene.id, {
                          bulletFacts: e.target.value.split('\n').slice(0, 4),
                        })
                      }
                      className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="scene-motif" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      Motion Motif
                    </label>
                    <select
                      id="scene-motif"
                      value={selectedScene.motif}
                      onChange={(e) =>
                        handleUpdateScene(selectedScene.id, {
                          motif: e.target.value as AnimationVisualMotif,
                        })
                      }
                      className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    >
                      {MOTIF_OPTIONS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="scene-transition" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      Transition
                    </label>
                    <select
                      id="scene-transition"
                      value={selectedScene.transition}
                      onChange={(e) =>
                        handleUpdateScene(selectedScene.id, {
                          transition: e.target.value as AnimationTransitionType,
                        })
                      }
                      className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    >
                      {TRANSITION_OPTIONS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="scene-duration" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Duration: {selectedScene.durationSec.toFixed(1)}s
                  </label>
                  <input
                    id="scene-duration"
                    type="range"
                    min={2}
                    max={8}
                    step={0.5}
                    value={selectedScene.durationSec}
                    onChange={(e) =>
                      handleUpdateScene(selectedScene.id, {
                        durationSec: Number(e.target.value),
                      })
                    }
                    className="w-full accent-teal-700"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
