import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Film,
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
  getTotalDurationSec,
  renderAnimationFrame,
  type AnimationAspectRatio,
  type AnimationProject,
  type AnimationScene,
  type AnimationStyleId,
  type AnimationTransitionType,
  type AnimationVisualMotif,
} from '../utils/animationStudio';
import { safeParseJsonResponse } from '../utils/kestrelApi';

interface VideoStudioViewProps {
  authFetch?: (input: string, init?: RequestInit) => Promise<Response>;
}

const EXAMPLE_PROMPTS = [
  'How a CMMS automates factory preventive maintenance and reduces downtime',
  'How black holes warp space, light, and time across the universe',
  'Inside Kestrel multi-agent AI orchestration and RAG memory',
  'अंतरिक्ष में तारों का जन्म और सौरमंडल की कहानी',
];

const MOTIF_OPTIONS: Array<{ id: AnimationVisualMotif; label: string }> = [
  { id: 'orbit', label: 'Orbital Rings' },
  { id: 'grid', label: 'Tech Grid' },
  { id: 'wave', label: 'Signal Wave' },
  { id: 'bars', label: 'Data Bars' },
  { id: 'particles', label: 'Constellation' },
  { id: 'burst', label: 'Radial Burst' },
];

const TRANSITION_OPTIONS: Array<{ id: AnimationTransitionType; label: string }> = [
  { id: 'fade', label: 'Fade' },
  { id: 'slide', label: 'Slide' },
  { id: 'zoom', label: 'Zoom' },
];

function createAmbientAudioStream(durationSec: number): {
  stream: MediaStream;
  cleanup: () => void;
} | null {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    const dest = ctx.createMediaStreamDestination();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.11, ctx.currentTime + 0.6);
    master.gain.setValueAtTime(0.11, ctx.currentTime + Math.max(0.8, durationSec - 0.8));
    master.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    master.connect(dest);

    const freqs = [174.61, 220, 261.63, 329.63];
    const oscs = freqs.map((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, ctx.currentTime);
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.45 : 0.2;
      osc.connect(g);
      g.connect(master);
      osc.start();
      return osc;
    });

    return {
      stream: dest.stream,
      cleanup: () => {
        try {
          oscs.forEach((o) => o.stop());
          void ctx.close();
        } catch {
          // ignore close errors
        }
      },
    };
  } catch {
    return null;
  }
}

export function VideoStudioView({ authFetch }: VideoStudioViewProps) {
  const [prompt, setPrompt] = useState(EXAMPLE_PROMPTS[0]);
  const [project, setProject] = useState<AnimationProject>(() =>
    buildDeterministicStoryboard(EXAMPLE_PROMPTS[0], {
      styleId: 'blueprint',
      aspectRatio: '16:9',
      sceneCount: 4,
    }),
  );
  const [selectedSceneId, setSelectedSceneId] = useState<string>('scene-1');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTimeSec, setCurrentTimeSec] = useState(0.4);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playRafRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number | null>(null);
  const lastUiSyncRef = useRef<number>(0);
  const timeRef = useRef<number>(currentTimeSec);
  const projectRef = useRef<AnimationProject>(project);
  projectRef.current = project;

  const totalDurationSec = useMemo(
    () => getTotalDurationSec(project.scenes),
    [project.scenes],
  );
  const dims = ASPECT_RATIO_DIMENSIONS[project.aspectRatio];
  const selectedScene =
    project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];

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
    if (!isPlaying) {
      timeRef.current = currentTimeSec;
    }
    drawAtTime(timeRef.current);
  }, [currentTimeSec, project, isPlaying, drawAtTime]);

  useEffect(() => {
    if (!isPlaying || isExporting) {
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
        if (next >= total) {
          next = 0;
        }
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
  }, [isPlaying, isExporting, drawAtTime]);

  useEffect(() => {
    return () => {
      if (exportedVideoUrl) URL.revokeObjectURL(exportedVideoUrl);
    };
  }, [exportedVideoUrl]);

  const handleGenerateStoryboard = async () => {
    const clean = prompt.trim();
    if (!clean) {
      setErrorNotice('Enter a topic or script prompt to generate an animated storyboard.');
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
            styleId: project.styleId,
            aspectRatio: project.aspectRatio,
          }),
        });
        if (res.ok) {
          const data = await safeParseJsonResponse<{
            project?: AnimationProject;
            mode?: string;
          }>(res);
          if (data.project?.scenes?.length) {
            setProject({
              ...data.project,
              audioEnabled: project.audioEnabled,
            });
            setSelectedSceneId(data.project.scenes[0].id);
            timeRef.current = 0.2;
            setCurrentTimeSec(0.2);
            setIsPlaying(true);
            setStatusNotice(
              data.mode === 'ai'
                ? `Generated ${data.project.scenes.length} AI-directed animated scenes — playing live now.`
                : `Generated ${data.project.scenes.length} animated scenes — playing live now.`,
            );
            return;
          }
        }
      }
      const fallback = buildDeterministicStoryboard(clean, {
        styleId: project.styleId,
        aspectRatio: project.aspectRatio,
        sceneCount: 4,
      });
      setProject({ ...fallback, audioEnabled: project.audioEnabled });
      setSelectedSceneId(fallback.scenes[0].id);
      timeRef.current = 0.2;
      setCurrentTimeSec(0.2);
      setIsPlaying(true);
      setStatusNotice(`Generated ${fallback.scenes.length} animated scenes — playing live now.`);
    } catch {
      const fallback = buildDeterministicStoryboard(clean, {
        styleId: project.styleId,
        aspectRatio: project.aspectRatio,
        sceneCount: 4,
      });
      setProject({ ...fallback, audioEnabled: project.audioEnabled });
      setSelectedSceneId(fallback.scenes[0].id);
      timeRef.current = 0.2;
      setCurrentTimeSec(0.2);
      setIsPlaying(true);
      setStatusNotice(`Generated ${fallback.scenes.length} animated scenes — playing live now.`);
    } finally {
      setIsGenerating(false);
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
    const newScene: AnimationScene = {
      id: newId,
      kicker: `Chapter ${String(project.scenes.length + 1).padStart(2, '0')}`,
      title: 'New Key Insight',
      subtitle: 'Describe what happens next in your animated video.',
      durationSec: 3.5,
      motif: 'particles',
      transition: 'slide',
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

  const handleExportVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      setErrorNotice('Your browser does not support direct WebM canvas recording. Try Chrome, Edge, or Firefox.');
      return;
    }

    setErrorNotice(null);
    setStatusNotice(null);
    setIsPlaying(false);
    setIsExporting(true);
    setExportProgress(0);

    const total = getTotalDurationSec(project.scenes);
    const fps = project.fps || 30;
    const canvasStream = canvas.captureStream(fps);
    const audioBundle = project.audioEnabled ? createAmbientAudioStream(total) : null;
    const combinedTracks = [
      ...canvasStream.getVideoTracks(),
      ...(audioBundle ? audioBundle.stream.getAudioTracks() : []),
    ];
    const stream = new MediaStream(combinedTracks);

    const preferredMime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      .find((m) => MediaRecorder.isTypeSupported(m));

    const chunks: BlobPart[] = [];
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(
        stream,
        preferredMime ? { mimeType: preferredMime, videoBitsPerSecond: 3_000_000 } : undefined,
      );
    } catch {
      audioBundle?.cleanup();
      setIsExporting(false);
      setErrorNotice('Unable to initialize WebM video encoder in this browser.');
      return;
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: preferredMime || 'video/webm' }));
    });

    drawAtTime(0);
    recorder.start(120);

    const startWall = performance.now();
    await new Promise<void>((resolve) => {
      const renderStep = () => {
        const elapsed = (performance.now() - startWall) / 1000;
        const clamped = Math.min(total, elapsed);
        drawAtTime(clamped);
        setCurrentTimeSec(clamped);
        setExportProgress(Math.round((clamped / total) * 100));
        if (elapsed >= total) {
          resolve();
        } else {
          requestAnimationFrame(renderStep);
        }
      };
      requestAnimationFrame(renderStep);
    });

    recorder.stop();
    const blob = await donePromise;
    audioBundle?.cleanup();
    canvasStream.getTracks().forEach((t) => t.stop());

    if (exportedVideoUrl) URL.revokeObjectURL(exportedVideoUrl);
    const url = URL.createObjectURL(blob);
    setExportedVideoUrl(url);
    setExportProgress(100);
    setIsExporting(false);
    setStatusNotice(
      `Video rendered (${(blob.size / (1024 * 1024)).toFixed(2)} MB WebM, ${total.toFixed(1)}s). Click Download Video below to save it.`,
    );
  };

  const handleDownloadExport = () => {
    if (!exportedVideoUrl) return;
    const a = document.createElement('a');
    const slug = project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    a.href = exportedVideoUrl;
    a.download = `${slug || 'kestrel-animation'}.webm`;
    a.click();
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-zinc-50 dark:bg-zinc-950">
      <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-zinc-800">
          <div className="space-y-1">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              Motion Graphics &amp; WebM Export
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Animated Video Generator
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Turn any English or Hindi prompt into a multi-scene animated video, customize timing &amp; visuals, and export HD WebM directly in your browser.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
            <button
              type="button"
              disabled={isExporting}
              onClick={() =>
                setProject((prev) => ({ ...prev, audioEnabled: !prev.audioEnabled }))
              }
              aria-label={project.audioEnabled ? 'Mute ambient audio' : 'Enable ambient audio'}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {project.audioEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>{project.audioEnabled ? 'Ambient Audio On' : 'Audio Muted'}</span>
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={handleExportVideo}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
            >
              <Film className="h-3.5 w-3.5" />
              <span>{isExporting ? `Rendering ${exportProgress}%` : 'Export WebM Video'}</span>
            </button>
          </div>
        </div>

        {/* Prompt Bar */}
        <section className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <label
            htmlFor="video-prompt"
            className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200"
          >
            Describe the animated video you want to create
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
              placeholder="e.g. Explain how preventive maintenance in CMMS reduces downtime"
              className="flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="button"
              disabled={isGenerating || isExporting}
              onClick={() => void handleGenerateStoryboard()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" />
              <span>{isGenerating ? 'Directing…' : 'Generate Storyboard'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span>Try:</span>
            {EXAMPLE_PROMPTS.map((ex, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPrompt(ex)}
                className="text-left underline decoration-zinc-300 underline-offset-2 hover:text-teal-700 dark:decoration-zinc-700 dark:hover:text-teal-400"
              >
                {ex.slice(0, 34)}…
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
          {/* Left 8 cols: Live Canvas Stage & Playback */}
          <div className="space-y-4 lg:col-span-8">
            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 p-3 dark:border-zinc-800">
              <div className="flex items-center justify-center">
                <canvas
                  ref={canvasRef}
                  width={dims.width}
                  height={dims.height}
                  data-testid="video-studio-canvas"
                  className={`max-h-[460px] w-auto max-w-full rounded-lg shadow-lg ${
                    project.aspectRatio === '9:16'
                      ? 'aspect-[9/16]'
                      : project.aspectRatio === '1:1'
                        ? 'aspect-square'
                        : 'aspect-video'
                  }`}
                />
              </div>
            </div>

            {/* Playback & Scrubber Controls */}
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => {
                      if (currentTimeSec >= totalDurationSec - 0.05) {
                        setCurrentTimeSec(0);
                      }
                      setIsPlaying((p) => !p);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{isPlaying ? 'Pause' : 'Play Preview'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => {
                      setIsPlaying(false);
                      setCurrentTimeSec(0);
                    }}
                    aria-label="Restart preview"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restart</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 font-mono text-xs text-zinc-600 tabular-nums dark:text-zinc-400">
                  {isPlaying && (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      LIVE
                    </span>
                  )}
                  <span>
                    {currentTimeSec.toFixed(1)}s / {totalDurationSec.toFixed(1)}s · {dims.width}×{dims.height} · {project.fps}fps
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
                disabled={isExporting}
                onChange={(e) => {
                  setIsPlaying(false);
                  setCurrentTimeSec(Number(e.target.value));
                }}
                className="w-full accent-teal-700"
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
                        timeRef.current = startSec + 0.25;
                        setCurrentTimeSec(startSec + 0.25);
                        setIsPlaying(true);
                      }}
                      className={`flex-1 min-w-[110px] rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                        isActiveAtTime
                          ? 'border-teal-600 bg-teal-50/70 text-teal-900 dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-200'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400'
                      }`}
                    >
                      <div className="font-mono text-[10px] opacity-75">
                        {String(idx + 1).padStart(2, '0')} · {sc.durationSec.toFixed(1)}s
                      </div>
                      <div className="truncate text-[11px] font-medium">{sc.title}</div>
                    </button>
                  );
                })}
              </div>

              {/* Aspect ratio + Style controls */}
              <div className="grid grid-cols-1 gap-4 border-t border-zinc-200 pt-3 sm:grid-cols-2 dark:border-zinc-800">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Aspect Ratio
                  </div>
                  <div className="flex gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
                    {(['16:9', '9:16', '1:1'] as AnimationAspectRatio[]).map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => setProject((prev) => ({ ...prev, aspectRatio: ratio }))}
                        className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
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
                  <label
                    htmlFor="style-preset"
                    className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                  >
                    Visual Theme
                  </label>
                  <select
                    id="style-preset"
                    value={project.styleId}
                    onChange={(e) =>
                      setProject((prev) => ({
                        ...prev,
                        styleId: e.target.value as AnimationStyleId,
                      }))
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    {Object.values(ANIMATION_THEMES).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} — {t.description}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Exported Video Result */}
            {exportedVideoUrl && (
              <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-50/70 p-4 dark:border-emerald-500/30 dark:bg-emerald-950/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                    Rendered WebM Video Ready
                  </span>
                  <button
                    type="button"
                    onClick={handleDownloadExport}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download .webm</span>
                  </button>
                </div>
                <video
                  src={exportedVideoUrl}
                  controls
                  className="max-h-64 w-full rounded-lg bg-black"
                />
              </div>
            )}
          </div>

          {/* Right 4 cols: Storyboard Scene Timeline & Editor */}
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
                          setCurrentTimeSec(startOffset + 0.8);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          {String(idx + 1).padStart(2, '0')} · {scene.durationSec.toFixed(1)}s · {scene.motif}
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
                    Caption / Narration
                  </label>
                  <textarea
                    id="scene-subtitle"
                    rows={3}
                    value={selectedScene.subtitle}
                    onChange={(e) => handleUpdateScene(selectedScene.id, { subtitle: e.target.value })}
                    className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>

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
