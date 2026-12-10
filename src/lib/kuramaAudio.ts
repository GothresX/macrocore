/**
 * Warm procedural anime/Tamagotchi Web Audio sound engine for Kurama.
 * Zero external audio assets, 0ms latency, gentle mobile-friendly volume, 100% offline.
 */

export type KuramaSoundId =
  | 'pet'
  | 'eat'
  | 'sleep'
  | 'startled'
  | 'barbell'
  | 'pushups'
  | 'cool'
  | 'teleport'
  | 'tailchase'
  | 'roll'
  | 'upsidedown'
  | 'dead'
  | 'water'
  | 'celebrate'
  | 'drop'
  | 'lantern'
  | 'yawn'
  | 'peek'
  | 'fetch';

let sharedCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Ctor = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function unlockKuramaAudio(): void {
  getAudioCtx();
}

function playTone(
  ctx: AudioContext,
  opts: {
    type?: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    startOffset?: number;
    duration: number;
    gainPeak?: number;
  }
) {
  const now = ctx.currentTime + (opts.startOffset ?? 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freqStart, now);
  if (opts.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), now + opts.duration);
  }

  const peak = opts.gainPeak ?? 0.14;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.025, opts.duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + opts.duration + 0.02);
}

function playNoiseBurst(
  ctx: AudioContext,
  opts: {
    startOffset?: number;
    duration: number;
    filterFreq: number;
    filterQ?: number;
    gainPeak?: number;
  }
) {
  const now = ctx.currentTime + (opts.startOffset ?? 0);
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * opts.duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(opts.filterFreq, now);
  filter.Q.setValueAtTime(opts.filterQ ?? 1.4, now);

  const gain = ctx.createGain();
  const peak = opts.gainPeak ?? 0.12;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.015, opts.duration * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
  src.stop(now + opts.duration + 0.02);
}

export function playKuramaSound(id: KuramaSoundId, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;

  switch (id) {
    case 'pet':
      // Cute fox yip-chirp + sparkling warm chime
      playTone(ctx, { type: 'triangle', freqStart: 620, freqEnd: 940, duration: 0.11, gainPeak: 0.13 });
      playTone(ctx, { type: 'sine', freqStart: 880, startOffset: 0.08, duration: 0.16, gainPeak: 0.11 });
      playTone(ctx, { type: 'sine', freqStart: 1318.5, startOffset: 0.15, duration: 0.24, gainPeak: 0.09 });
      break;

    case 'eat':
      // 3 crisp playful cartoon munches + happy rising chime
      for (let i = 0; i < 3; i++) {
        playNoiseBurst(ctx, { startOffset: i * 0.16, duration: 0.065, filterFreq: 1350 + i * 160, filterQ: 2.2, gainPeak: 0.1 });
        playTone(ctx, { type: 'triangle', freqStart: 420 + i * 50, freqEnd: 290, startOffset: i * 0.16, duration: 0.06, gainPeak: 0.07 });
      }
      playTone(ctx, { type: 'sine', freqStart: 784, startOffset: 0.5, duration: 0.13, gainPeak: 0.1 });
      playTone(ctx, { type: 'sine', freqStart: 1046.5, startOffset: 0.6, duration: 0.22, gainPeak: 0.11 });
      break;

    case 'water':
      // Refreshing water droplet bloop!
      playTone(ctx, { type: 'sine', freqStart: 520, freqEnd: 1240, duration: 0.13, gainPeak: 0.13 });
      playTone(ctx, { type: 'sine', freqStart: 980, freqEnd: 1480, startOffset: 0.09, duration: 0.11, gainPeak: 0.08 });
      break;

    case 'sleep':
      // Cozy gentle music-box lullaby descent
      playTone(ctx, { type: 'sine', freqStart: 659.25, duration: 0.24, gainPeak: 0.09 });
      playTone(ctx, { type: 'sine', freqStart: 523.25, startOffset: 0.18, duration: 0.28, gainPeak: 0.08 });
      playTone(ctx, { type: 'sine', freqStart: 392.0, startOffset: 0.38, duration: 0.42, gainPeak: 0.07 });
      break;

    case 'startled':
      // Comical elastic anime surprise chirp!
      playTone(ctx, { type: 'triangle', freqStart: 440, freqEnd: 1280, duration: 0.16, gainPeak: 0.15 });
      playTone(ctx, { type: 'sine', freqStart: 1020, freqEnd: 880, startOffset: 0.15, duration: 0.12, gainPeak: 0.09 });
      break;

    case 'barbell':
      // Straining wobble -> cartoon falling whistle -> plush BONK + dizzy chimes!
      playTone(ctx, { type: 'triangle', freqStart: 220, freqEnd: 245, duration: 0.35, gainPeak: 0.08 });
      playTone(ctx, { type: 'sine', freqStart: 1180, freqEnd: 280, startOffset: 0.72, duration: 0.36, gainPeak: 0.1 });
      playTone(ctx, { type: 'sine', freqStart: 150, freqEnd: 46, startOffset: 1.08, duration: 0.22, gainPeak: 0.2 });
      playNoiseBurst(ctx, { startOffset: 1.08, duration: 0.09, filterFreq: 420, filterQ: 1.0, gainPeak: 0.13 });
      playTone(ctx, { type: 'sine', freqStart: 1318.5, startOffset: 1.32, duration: 0.14, gainPeak: 0.08 });
      playTone(ctx, { type: 'sine', freqStart: 1567.9, startOffset: 1.46, duration: 0.14, gainPeak: 0.08 });
      playTone(ctx, { type: 'sine', freqStart: 1479.9, startOffset: 1.6, duration: 0.22, gainPeak: 0.07 });
      break;

    case 'pushups':
      // Energetic anime training pulses + power-up chord
      for (let i = 0; i < 3; i++) {
        playTone(ctx, { type: 'triangle', freqStart: 330 + i * 70, freqEnd: 520 + i * 90, startOffset: i * 0.22, duration: 0.12, gainPeak: 0.1 });
      }
      playTone(ctx, { type: 'sine', freqStart: 523.25, startOffset: 0.68, duration: 0.26, gainPeak: 0.09 });
      playTone(ctx, { type: 'sine', freqStart: 659.25, startOffset: 0.73, duration: 0.26, gainPeak: 0.09 });
      playTone(ctx, { type: 'sine', freqStart: 783.99, startOffset: 0.78, duration: 0.34, gainPeak: 0.1 });
      break;

    case 'cool':
      // Anime sunglasses SHING! metallic sparkle
      playTone(ctx, { type: 'triangle', freqStart: 987.77, freqEnd: 1046.5, duration: 0.14, gainPeak: 0.11 });
      playTone(ctx, { type: 'sine', freqStart: 1479.98, startOffset: 0.08, duration: 0.22, gainPeak: 0.11 });
      playTone(ctx, { type: 'sine', freqStart: 1975.53, startOffset: 0.15, duration: 0.38, gainPeak: 0.09 });
      break;

    case 'teleport':
      // Iconic Naruto ninja POOF! smoke burst + mystical eastern chakra chime
      playNoiseBurst(ctx, { duration: 0.16, filterFreq: 900, filterQ: 0.9, gainPeak: 0.16 });
      playTone(ctx, { type: 'sine', freqStart: 180, freqEnd: 70, duration: 0.14, gainPeak: 0.14 });
      playTone(ctx, { type: 'sine', freqStart: 659.25, startOffset: 0.34, duration: 0.18, gainPeak: 0.1 });
      playTone(ctx, { type: 'sine', freqStart: 987.77, startOffset: 0.42, duration: 0.22, gainPeak: 0.1 });
      playTone(ctx, { type: 'sine', freqStart: 1318.5, startOffset: 0.5, duration: 0.3, gainPeak: 0.09 });
      break;

    case 'tailchase': {
      // Bubbly playful pentatonic swirl
      const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 880, 1046.5];
      notes.forEach((n, idx) => {
        playTone(ctx, { type: 'triangle', freqStart: n, startOffset: idx * 0.075, duration: 0.12, gainPeak: 0.09 });
      });
      break;
    }

    case 'roll': {
      const notes = [440, 587.33, 659.25, 587.33, 440];
      notes.forEach((n, idx) => {
        playTone(ctx, { type: 'sine', freqStart: n, freqEnd: n * 1.12, startOffset: idx * 0.11, duration: 0.12, gainPeak: 0.09 });
      });
      break;
    }

    case 'upsidedown':
      // Cheeky playful tiptoe pizzicato
      playTone(ctx, { type: 'triangle', freqStart: 698.46, duration: 0.1, gainPeak: 0.11 });
      playTone(ctx, { type: 'triangle', freqStart: 1046.5, startOffset: 0.11, duration: 0.18, gainPeak: 0.11 });
      break;

    case 'dead':
      // Classic comedic anime faint slide-whistle + tiny flop
      playTone(ctx, { type: 'sine', freqStart: 880, freqEnd: 260, duration: 0.48, gainPeak: 0.12 });
      playTone(ctx, { type: 'sine', freqStart: 130, freqEnd: 55, startOffset: 0.46, duration: 0.16, gainPeak: 0.14 });
      break;

    case 'celebrate':
      // Joyful 4-note anime fanfare (Hybrid Coach workout / Protein 100%)
      playTone(ctx, { type: 'triangle', freqStart: 523.25, duration: 0.14, gainPeak: 0.11 });
      playTone(ctx, { type: 'triangle', freqStart: 659.25, startOffset: 0.11, duration: 0.14, gainPeak: 0.11 });
      playTone(ctx, { type: 'triangle', freqStart: 783.99, startOffset: 0.22, duration: 0.16, gainPeak: 0.12 });
      playTone(ctx, { type: 'sine', freqStart: 1046.5, startOffset: 0.34, duration: 0.45, gainPeak: 0.13 });
      playTone(ctx, { type: 'sine', freqStart: 1318.5, startOffset: 0.38, duration: 0.42, gainPeak: 0.08 });
      break;

    case 'drop':
      // Soft pillowy boop on landing
      playTone(ctx, { type: 'sine', freqStart: 280, freqEnd: 420, duration: 0.09, gainPeak: 0.1 });
      break;

    case 'lantern':
      // Resonant warm Japanese shrine bell chime
      playTone(ctx, { type: 'sine', freqStart: 1046.5, duration: 0.55, gainPeak: 0.11 });
      playTone(ctx, { type: 'triangle', freqStart: 1567.98, startOffset: 0.02, duration: 0.42, gainPeak: 0.06 });
      playTone(ctx, { type: 'sine', freqStart: 2093.0, startOffset: 0.04, duration: 0.3, gainPeak: 0.04 });
      break;

    case 'yawn':
      // Cute soft sleepy stretch-yawn slide
      playTone(ctx, { type: 'sine', freqStart: 420, freqEnd: 680, duration: 0.24, gainPeak: 0.08 });
      playTone(ctx, { type: 'sine', freqStart: 680, freqEnd: 340, startOffset: 0.23, duration: 0.36, gainPeak: 0.07 });
      break;

    case 'peek':
      // Cheeky sneaky hide-and-seek pop
      playTone(ctx, { type: 'triangle', freqStart: 587.33, freqEnd: 880, duration: 0.09, gainPeak: 0.11 });
      playTone(ctx, { type: 'sine', freqStart: 1174.66, startOffset: 0.08, duration: 0.12, gainPeak: 0.08 });
      break;

    case 'fetch':
      // Bouncing chakra orb throw + playful catch chime
      playTone(ctx, { type: 'sine', freqStart: 380, freqEnd: 740, duration: 0.11, gainPeak: 0.1 });
      playTone(ctx, { type: 'sine', freqStart: 520, freqEnd: 920, startOffset: 0.28, duration: 0.1, gainPeak: 0.09 });
      playTone(ctx, { type: 'triangle', freqStart: 880, startOffset: 0.62, duration: 0.14, gainPeak: 0.1 });
      playTone(ctx, { type: 'sine', freqStart: 1318.5, startOffset: 0.72, duration: 0.24, gainPeak: 0.1 });
      break;
  }
}
