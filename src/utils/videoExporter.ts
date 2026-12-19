import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  getExportDimensions,
  getTotalDurationSec,
  renderAnimationFrame,
  type AnimationProject,
  type AnimationResolution,
} from './animationStudio.ts';
import { startMusicSession } from './videoMusic.ts';

export type ExportFormat = 'mp4' | 'gif' | 'webm';

export interface ExportVideoResult {
  blob: Blob;
  ext: 'mp4' | 'gif' | 'webm';
  mime: string;
  width: number;
  height: number;
  durationSec: number;
  usedFallback?: boolean;
  note?: string;
}

export function triggerBlobDownload(blob: Blob, title: string, ext: string): void {
  const slug = (title || 'kestrel-animation')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug || 'kestrel-animation'}.${ext}`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function exportAnimationGif(
  project: AnimationProject,
  onProgress: (pct: number, timeSec: number) => void,
): Promise<ExportVideoResult> {
  const baseDims = getExportDimensions(project.aspectRatio, '720p');
  const maxWidth = project.aspectRatio === '9:16' ? 360 : project.aspectRatio === '1:1' ? 480 : 640;
  const scale = Math.min(1, maxWidth / baseDims.width);
  const width = Math.round((baseDims.width * scale) / 2) * 2;
  const height = Math.round((baseDims.height * scale) / 2) * 2;
  const fps = 10;
  const totalSec = getTotalDurationSec(project.scenes);
  const totalFrames = Math.max(2, Math.round(totalSec * fps));
  const delayMs = Math.round(1000 / fps);

  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable for GIF export.');

  const gif = GIFEncoder();
  for (let i = 0; i < totalFrames; i++) {
    const t = Math.min(totalSec, i / fps);
    renderAnimationFrame(ctx, project, t, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    const palette = quantize(data, 128);
    const indexed = applyPalette(data, palette);
    gif.writeFrame(indexed, width, height, {
      palette,
      delay: delayMs,
      repeat: i === 0 ? 0 : undefined,
    });
    if (i % 3 === 0 || i === totalFrames - 1) {
      onProgress(Math.round(((i + 1) / totalFrames) * 100), t);
      await new Promise((r) => window.setTimeout(r, 0));
    }
  }
  gif.finish();
  const bytes = gif.bytes();
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: 'image/gif',
  });
  return {
    blob,
    ext: 'gif',
    mime: 'image/gif',
    width,
    height,
    durationSec: totalSec,
  };
}

async function exportMp4ViaWebCodecs(
  project: AnimationProject,
  width: number,
  height: number,
  fps: number,
  onProgress: (pct: number, timeSec: number) => void,
): Promise<ExportVideoResult | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }
  const codec = width >= 1900 || height >= 1900 ? 'avc1.4d002a' : 'avc1.42001f';
  try {
    const support = await VideoEncoder.isConfigSupported({
      codec,
      width,
      height,
      bitrate: width >= 1900 ? 6_500_000 : 4_000_000,
      framerate: fps,
    });
    if (!support.supported) return null;
  } catch {
    return null;
  }

  const totalSec = getTotalDurationSec(project.scenes);
  const totalFrames = Math.max(2, Math.round(totalSec * fps));
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width, height },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure({
    codec,
    width,
    height,
    bitrate: width >= 1900 ? 6_500_000 : 4_000_000,
    framerate: fps,
  });

  const frameDurationUs = Math.round(1_000_000 / fps);
  for (let i = 0; i < totalFrames; i++) {
    if (encodeError) throw encodeError;
    const t = Math.min(totalSec, i / fps);
    renderAnimationFrame(ctx, project, t, width, height);
    const frame = new VideoFrame(off, {
      timestamp: i * frameDurationUs,
      duration: frameDurationUs,
    });
    encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
    frame.close();
    if (i % 5 === 0 || i === totalFrames - 1) {
      onProgress(Math.round(((i + 1) / totalFrames) * 100), t);
      await new Promise((r) => window.setTimeout(r, 0));
    }
  }

  await encoder.flush();
  encoder.close();
  muxer.finalize();
  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  return {
    blob,
    ext: 'mp4',
    mime: 'video/mp4',
    width,
    height,
    durationSec: totalSec,
    note: 'Encoded offline in H.264 MP4 via WebCodecs (silent track). Use WebM or native MP4 for embedded music.',
  };
}

export async function exportAnimationViaRecorder(
  project: AnimationProject,
  targetFormat: 'mp4' | 'webm',
  resolution: AnimationResolution,
  onProgress: (pct: number, timeSec: number) => void,
): Promise<ExportVideoResult> {
  const { width, height } = getExportDimensions(project.aspectRatio, resolution);
  const fps = project.fps || 30;
  const totalSec = getTotalDurationSec(project.scenes);

  // If MP4 requested, prefer native MediaRecorder MP4 (keeps music!) else WebCodecs MP4 else WebM
  const mp4Mimes = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4'];
  const webmMimes = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const supportedMp4 =
    typeof MediaRecorder !== 'undefined'
      ? mp4Mimes.find((m) => MediaRecorder.isTypeSupported(m))
      : undefined;
  const supportedWebm =
    typeof MediaRecorder !== 'undefined'
      ? webmMimes.find((m) => MediaRecorder.isTypeSupported(m))
      : undefined;

  if (targetFormat === 'mp4' && !supportedMp4) {
    const webCodecsResult = await exportMp4ViaWebCodecs(project, width, height, fps, onProgress);
    if (webCodecsResult) return webCodecsResult;
  }

  const chosenMime =
    targetFormat === 'mp4'
      ? supportedMp4 || supportedWebm || 'video/webm'
      : supportedWebm || supportedMp4 || 'video/webm';
  const ext: 'mp4' | 'webm' = chosenMime.includes('mp4') ? 'mp4' : 'webm';
  const usedFallback = targetFormat === 'mp4' && ext !== 'mp4';

  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const ctx = off.getContext('2d');
  if (!ctx || typeof MediaRecorder === 'undefined' || !off.captureStream) {
    throw new Error('Browser does not support canvas video recording.');
  }

  const vStream = off.captureStream(fps);
  const trackId = project.audioEnabled ? project.musicTrackId || 'ambient' : 'off';
  const musicSession = startMusicSession(trackId, {
    volume: project.musicVolume ?? 0.55,
    connectSpeakers: false,
    durationSec: totalSec,
  });

  const stream = new MediaStream([
    ...vStream.getVideoTracks(),
    ...(musicSession ? musicSession.stream.getAudioTracks() : []),
  ]);

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType: chosenMime,
    videoBitsPerSecond: resolution === '1080p' ? 6_500_000 : 4_000_000,
  });
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: chosenMime }));
  });

  renderAnimationFrame(ctx, project, 0, width, height);
  recorder.start(120);

  const startWall = performance.now();
  await new Promise<void>((resolve) => {
    const step = () => {
      const elapsed = (performance.now() - startWall) / 1000;
      const clamped = Math.min(totalSec, elapsed);
      renderAnimationFrame(ctx, project, clamped, width, height);
      onProgress(Math.round((clamped / totalSec) * 100), clamped);
      if (elapsed >= totalSec) {
        resolve();
      } else {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  });

  recorder.stop();
  const blob = await stopped;
  musicSession?.stop();
  vStream.getTracks().forEach((t) => t.stop());

  return {
    blob,
    ext,
    mime: chosenMime,
    width,
    height,
    durationSec: totalSec,
    usedFallback,
    note: usedFallback
      ? 'This browser lacks native MP4 encoding, so an HD WebM video with music was exported instead.'
      : undefined,
  };
}
