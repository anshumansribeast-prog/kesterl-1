export type MusicTrackId =
  | 'ambient'
  | 'corporate'
  | 'lofi'
  | 'cinematic'
  | 'tech'
  | 'synthwave'
  | 'acoustic'
  | 'epic_orchestral'
  | 'deep_zen'
  | 'off';

export interface MusicTrackDefinition {
  id: MusicTrackId;
  name: string;
  mood: string;
  bpm: number;
  description: string;
  padType: OscillatorType;
  leadType: OscillatorType;
  chords: number[][]; // frequencies in Hz
  bass: number[];
  hasBeat: boolean;
  filterHz: number;
}

export const MUSIC_TRACKS: Record<MusicTrackId, MusicTrackDefinition> = {
  ambient: {
    id: 'ambient',
    name: 'Ambient Horizon',
    mood: 'Calm & Spacious',
    bpm: 76,
    description: 'Warm layered synth pads with gentle crystalline chimes',
    padType: 'sine',
    leadType: 'triangle',
    chords: [
      [174.61, 220.0, 261.63, 329.63],
      [146.83, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 392.0],
      [130.81, 196.0, 246.94, 329.63],
    ],
    bass: [87.31, 73.42, 98.0, 65.41],
    hasBeat: false,
    filterHz: 1400,
  },
  corporate: {
    id: 'corporate',
    name: 'Inspiring Pulse',
    mood: 'Bright & Confident',
    bpm: 112,
    description: 'Uplifting keynote progression with crisp plucks & light kick',
    padType: 'triangle',
    leadType: 'sine',
    chords: [
      [261.63, 329.63, 392.0],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [196.0, 246.94, 293.66],
    ],
    bass: [130.81, 110.0, 87.31, 98.0],
    hasBeat: true,
    filterHz: 2400,
  },
  lofi: {
    id: 'lofi',
    name: 'Warm Lo-Fi Study',
    mood: 'Relaxed & Cozy',
    bpm: 84,
    description: 'Dusty mellow Rhodes-style chords with relaxed boom-bap groove',
    padType: 'sine',
    leadType: 'triangle',
    chords: [
      [196.0, 246.94, 293.66, 369.99],
      [164.81, 196.0, 246.94, 293.66],
      [220.0, 261.63, 329.63, 392.0],
      [146.83, 185.0, 220.0, 293.66],
    ],
    bass: [98.0, 82.41, 110.0, 73.42],
    hasBeat: true,
    filterHz: 1150,
  },
  cinematic: {
    id: 'cinematic',
    name: 'Epic Documentary',
    mood: 'Deep & Dramatic',
    bpm: 92,
    description: 'Sweeping minor-key orchestra pad with heartbeat sub-pulse',
    padType: 'sawtooth',
    leadType: 'triangle',
    chords: [
      [146.83, 174.61, 220.0],
      [116.54, 146.83, 174.61],
      [130.81, 164.81, 196.0],
      [110.0, 146.83, 174.61],
    ],
    bass: [73.42, 58.27, 65.41, 55.0],
    hasBeat: true,
    filterHz: 920,
  },
  tech: {
    id: 'tech',
    name: 'Cyber Kinetic',
    mood: 'Energetic & Modern',
    bpm: 124,
    description: 'Driving arpeggiated synthwave pulse ideal for AI & engineering',
    padType: 'sawtooth',
    leadType: 'square',
    chords: [
      [164.81, 196.0, 246.94],
      [130.81, 164.81, 196.0],
      [196.0, 246.94, 293.66],
      [146.83, 185.0, 220.0],
    ],
    bass: [82.41, 65.41, 98.0, 73.42],
    hasBeat: true,
    filterHz: 1850,
  },
  synthwave: {
    id: 'synthwave',
    name: '80s Retro Synthwave',
    mood: 'Nostalgic & Driving',
    bpm: 108,
    description: 'Pumping analog basslines, neon arpeggios, and retro synth brass',
    padType: 'sawtooth',
    leadType: 'sawtooth',
    chords: [
      [130.81, 164.81, 196.0, 246.94], // Cmaj7
      [110.0, 130.81, 164.81, 196.0],  // Am7
      [87.31, 110.0, 130.81, 164.81],  // Fmaj7
      [98.0, 123.47, 146.83, 174.61],  // G7
    ],
    bass: [65.41, 55.0, 43.65, 49.0],
    hasBeat: true,
    filterHz: 2100,
  },
  acoustic: {
    id: 'acoustic',
    name: 'Warm Acoustic Folk',
    mood: 'Organic & Honest',
    bpm: 78,
    description: 'Gentle fingerpicked guitar chord voicings with warm natural decay',
    padType: 'triangle',
    leadType: 'sine',
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
    ],
    bass: [130.81, 98.0, 110.0, 87.31],
    hasBeat: false,
    filterHz: 1350,
  },
  epic_orchestral: {
    id: 'epic_orchestral',
    name: 'Heroic Orchestral',
    mood: 'Majestic & Powerful',
    bpm: 88,
    description: 'Towering cinematic brass, swelling strings, and thunderous sub-bass',
    padType: 'sawtooth',
    leadType: 'triangle',
    chords: [
      [110.0, 130.81, 164.81], // A minor
      [87.31, 110.0, 130.81],  // F major
      [130.81, 164.81, 196.0], // C major
      [98.0, 123.47, 146.83],  // G major
    ],
    bass: [55.0, 43.65, 65.41, 49.0],
    hasBeat: true,
    filterHz: 1100,
  },
  deep_zen: {
    id: 'deep_zen',
    name: '432Hz Deep Zen',
    mood: 'Transcendent & Still',
    bpm: 56,
    description: 'Resonant Tibetan singing bowl overtones and ultra-low meditative hum',
    padType: 'sine',
    leadType: 'sine',
    chords: [
      [216.0, 270.0, 324.0, 432.0], // 432Hz harmonic series
      [180.0, 225.0, 270.0, 360.0],
      [162.0, 216.0, 270.0, 324.0],
      [144.0, 180.0, 216.0, 288.0],
    ],
    bass: [54.0, 45.0, 40.5, 36.0],
    hasBeat: false,
    filterHz: 850,
  },
  off: {
    id: 'off',
    name: 'No Music (Silent)',
    mood: 'Muted',
    bpm: 0,
    description: 'Export clean video track with no background audio',
    padType: 'sine',
    leadType: 'sine',
    chords: [],
    bass: [],
    hasBeat: false,
    filterHz: 1000,
  },
};

export function inferMusicTrackFromPrompt(prompt: string): MusicTrackId {
  const q = (prompt || '').toLowerCase();
  if (/\b(synthwave|retro|80s|arcade|neon|outrun|cyberpunk|grid|future)\b/i.test(q)) {
    return 'synthwave';
  }
  if (/\b(acoustic|nature|guitar|folk|earth|forest|animals|organic|garden|wildlife)\b/i.test(q)) {
    return 'acoustic';
  }
  if (/\b(epic|orchestral|orchestra|symphony|heroic|battle|trailer|action)\b/i.test(q)) {
    return 'epic_orchestral';
  }
  if (/\b(space|galaxy|universe|black hole|cosmos|stars|cinematic|noir|drama)\b|(अंतरिक्ष|कहानी)/i.test(q)) {
    return 'cinematic';
  }
  if (/\b(meditation|zen|calm|peace|sleep|breathe|yoga|healing|soul|spirit|mindfulness)\b|(योग|ध्यान|शांति)/i.test(q)) {
    return 'deep_zen';
  }
  if (/\b(ai|neural|cyber|code|coding|programming|algorithm|robot|chip|quantum|tech)\b|(एआई|कोड|टेक्नोलॉजी)/i.test(q)) {
    return 'tech';
  }
  if (/\b(cmms|maintenance|factory|business|startup|finance|saas|enterprise|strategy|marketing|report|analytics|kpi)\b/i.test(q)) {
    return 'corporate';
  }
  if (/\b(cooking|recipe|coffee|music|study|relax|food)\b|(खाना)/i.test(q)) {
    return 'lofi';
  }
  return 'ambient';
}

export interface MusicSession {
  stream: MediaStream;
  setVolume: (volume: number) => void;
  stop: () => void;
}

export function startMusicSession(
  trackId: MusicTrackId,
  options?: {
    volume?: number;
    connectSpeakers?: boolean;
    durationSec?: number;
  },
): MusicSession | null {
  if (trackId === 'off' || typeof window === 'undefined') return null;
  const track = MUSIC_TRACKS[trackId] || MUSIC_TRACKS.ambient;
  if (!track.chords.length || track.bpm <= 0) return null;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const dest = ctx.createMediaStreamDestination();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = track.filterHz;
    filter.Q.value = 0.8;

    const master = ctx.createGain();
    const targetVol = Math.max(0.01, Math.min(0.6, (options?.volume ?? 0.55) * 0.28));
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(targetVol, ctx.currentTime + 0.45);

    if (options?.durationSec && options.durationSec > 2) {
      const end = ctx.currentTime + options.durationSec;
      master.gain.setValueAtTime(targetVol, Math.max(ctx.currentTime + 0.6, end - 0.9));
      master.gain.exponentialRampToValueAtTime(0.001, end);
    }

    filter.connect(master);
    master.connect(dest);
    if (options?.connectSpeakers !== false) {
      master.connect(ctx.destination);
    }

    const beatMs = Math.round((60 / track.bpm) * 1000);
    const barBeats = 4;
    let step = 0;

    const triggerKick = (t: number) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.14);
      g.gain.setValueAtTime(trackId === 'cinematic' ? 0.55 : 0.34, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.24);
    };

    const triggerTick = (t: number) => {
      const bufSize = Math.floor(ctx.sampleRate * 0.035);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(trackId === 'tech' ? 0.1 : 0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      src.connect(hp);
      hp.connect(g);
      g.connect(master);
      src.start(t);
    };

    const triggerChord = (chord: number[], bassFreq: number, t: number, barSec: number) => {
      chord.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = track.padType;
        osc.frequency.setValueAtTime(f, t);
        const peak = track.padType === 'sawtooth' ? 0.08 : 0.14;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(peak / (1 + idx * 0.15), t + 0.18);
        g.gain.exponentialRampToValueAtTime(0.001, t + barSec * 0.98);
        osc.connect(g);
        g.connect(filter);
        osc.start(t);
        osc.stop(t + barSec);
      });

      const bOsc = ctx.createOscillator();
      const bGain = ctx.createGain();
      bOsc.type = 'sine';
      bOsc.frequency.setValueAtTime(bassFreq, t);
      bGain.gain.setValueAtTime(0.001, t);
      bGain.gain.linearRampToValueAtTime(0.26, t + 0.06);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + barSec * 0.85);
      bOsc.connect(bGain);
      bGain.connect(master);
      bOsc.start(t);
      bOsc.stop(t + barSec * 0.9);
    };

    const triggerArp = (freq: number, t: number) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = track.leadType;
      osc.frequency.setValueAtTime(freq, t);
      const peak = track.leadType === 'square' ? 0.045 : 0.095;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + (beatMs / 1000) * 0.85);
      osc.connect(g);
      g.connect(filter);
      osc.start(t);
      osc.stop(t + (beatMs / 1000) * 0.92);
    };

    const tick = () => {
      if (ctx.state === 'closed') return;
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const barIdx = Math.floor(step / barBeats) % track.chords.length;
      const beatInBar = step % barBeats;
      const chord = track.chords[barIdx];
      const barSec = (beatMs / 1000) * barBeats;

      if (beatInBar === 0) {
        triggerChord(chord, track.bass[barIdx] || 82.41, now, barSec);
      }

      const arpNote = chord[beatInBar % chord.length] * (trackId === 'tech' && beatInBar === 3 ? 2 : 1);
      if (trackId !== 'ambient' || beatInBar % 2 === 0) {
        triggerArp(arpNote * (trackId === 'ambient' ? 2 : 1), now);
      }

      if (track.hasBeat) {
        if (beatInBar === 0 || (trackId !== 'cinematic' && beatInBar === 2)) {
          triggerKick(now);
        }
        if (beatInBar === 1 || beatInBar === 3 || trackId === 'tech') {
          triggerTick(now);
        }
      }
      step++;
    };

    tick();
    const timer = window.setInterval(tick, beatMs);

    return {
      stream: dest.stream,
      setVolume: (v: number) => {
        try {
          const nextVol = Math.max(0.001, Math.min(0.6, v * 0.28));
          master.gain.setTargetAtTime(nextVol, ctx.currentTime, 0.08);
        } catch {
          // ignore
        }
      },
      stop: () => {
        window.clearInterval(timer);
        try {
          void ctx.close();
        } catch {
          // ignore
        }
      },
    };
  } catch {
    return null;
  }
}
