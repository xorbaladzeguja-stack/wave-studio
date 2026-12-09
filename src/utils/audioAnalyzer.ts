import type { AudioSource } from '../types/visualizer';

/**
 * Real-time & offline-safe audio analysis snapshot.
 * Reused in-place every animation frame to prevent GC allocations on mobile.
 */
export interface AudioAnalysis {
  fd: Uint8Array;
  td: Uint8Array;
  sampleRate: number;
  fftSize: number;
  dt: number; // Frame delta in seconds (clamped for FPS-independent motion)

  // Normalized frequency bands (0..1)
  subBass: number; // 20 - 60 Hz
  bass: number; // 60 - 250 Hz
  lowMid: number; // 250 - 500 Hz
  mid: number; // 500 - 2000 Hz
  highMid: number; // 2000 - 6000 Hz
  treble: number; // 6000 - 16000 Hz
  vocal: number; // 300 - 3400 Hz (isolated vocal presence)

  // Dynamics & beat detection
  rms: number;
  peak: number;
  smoothEnergy: number;
  agcMultiplier: number; // Auto-gain normalizer (~0.68..2.4)
  spectralFlux: number;
  kick: boolean;
  beatPulse: number; // 0..1 fast-attack, exponential-release pulse on kick/beat
  bpm: number; // estimated tempo (55..200 BPM, 0 when unknown)
  beatConfidence: number; // 0..1

  // Pitch / melody tracking
  dominantFreq: number;
  melodyEnergy: number;
  melodyHue: number; // 0..360 color wheel angle derived from dominant frequency
}

/**
 * Linear sub-bin interpolation across FFT magnitudes (returns 0..1).
 */
export function sampleFreq(fd: Uint8Array, floatIdx: number): number {
  const len = fd.length;
  if (len === 0) return 0;
  const clamped = Math.max(0, Math.min(len - 1, floatIdx));
  const i0 = Math.floor(clamped);
  const i1 = Math.min(len - 1, i0 + 1);
  const frac = clamped - i0;
  return (fd[i0] * (1 - frac) + fd[i1] * frac) / 255;
}

/**
 * Gentle perceptual A-weighting / spectral-tilt compensation multiplier.
 * Attenuates sub-bass dominance slightly while lifting upper-mids/treble so highs shimmer clearly.
 */
export function aWeightingGain(hz: number): number {
  const f = Math.max(20, Math.min(18000, hz));
  const f2 = f * f;
  // Standard A-weighting shape blended with gentle pink-noise tilt compensation
  const ra =
    (12194 * 12194 * f2 * f2) /
    ((f2 + 20.6 * 20.6) *
      Math.sqrt((f2 + 107.7 * 107.7) * (f2 + 737.9 * 737.9)) *
      (f2 + 12194 * 12194));
  // Normalize cleanly around 1kHz (~0.88) and soften extreme sub roll-off so bass stays punchy
  const aCurve = Math.min(1.45, Math.max(0.45, ra * 1.15));
  const tilt = 0.72 + 0.55 * Math.min(1, Math.log2(f / 40) / 8.5);
  return Math.min(1.65, Math.max(0.58, aCurve * 0.45 + tilt * 0.55));
}

/**
 * Perceptual logarithmic frequency sampler across [minHz, maxHz].
 * Averages smoothly over the octave bandwidth covered by each display bar/ray.
 */
export function sampleLogSpectrum(
  fd: Uint8Array,
  sampleRate: number,
  fftSize: number,
  minHz: number,
  maxHz: number,
  normPos: number,
  applyAWeight = true
): number {
  const len = fd.length;
  if (len === 0) return 0;
  const u = Math.max(0, Math.min(1, normPos));
  const lo = Math.max(18, minHz);
  const hi = Math.max(lo * 1.5, Math.min(sampleRate * 0.46, maxHz));
  const ratio = hi / lo;
  const centerHz = lo * Math.pow(ratio, u);
  const binHz = sampleRate / fftSize;

  // Bandwidth narrows in bins at low Hz and widens smoothly at high Hz (constant-Q)
  const spanHalf = 0.025;
  const hzLow = lo * Math.pow(ratio, Math.max(0, u - spanHalf));
  const hzHigh = lo * Math.pow(ratio, Math.min(1, u + spanHalf));

  const centerIdx = Math.max(0, Math.min(len - 1, centerHz / binHz));
  const b0 = Math.max(0, Math.min(len - 1, Math.floor(hzLow / binHz)));
  const b1 = Math.max(b0, Math.min(len - 1, Math.ceil(hzHigh / binHz)));

  let val: number;
  if (b1 - b0 <= 1) {
    val = sampleFreq(fd, centerIdx);
  } else {
    let sum = 0;
    let peak = 0;
    const count = b1 - b0 + 1;
    for (let i = b0; i <= b1; i++) {
      const m = fd[i] / 255;
      sum += m;
      if (m > peak) peak = m;
    }
    // Blend average with local peak so crisp transients aren't washed out in wide high bands
    val = (sum / count) * 0.62 + peak * 0.38;
  }

  if (applyAWeight) {
    val *= aWeightingGain(centerHz);
  }
  return Math.min(1.4, val);
}

/**
 * Selects normalized energy for a given audio source target.
 */
export function getSourceEnergy(analysis: AudioAnalysis, source: AudioSource = 'full'): number {
  switch (source) {
    case 'bass':
      return Math.min(1.5, analysis.subBass * 0.55 + analysis.bass * 0.65);
    case 'vocal':
      return analysis.vocal;
    case 'melody':
      return Math.min(1.5, analysis.mid * 0.55 + analysis.melodyEnergy * 0.6);
    case 'full':
    default:
      return analysis.smoothEnergy;
  }
}

/**
 * Maps an AudioSource to perceptual frequency range [minHz, maxHz] for log spectrum rendering.
 */
export function getSourceFreqRange(source: AudioSource = 'full'): [number, number] {
  switch (source) {
    case 'bass':
      return [24, 300];
    case 'vocal':
      return [240, 4200];
    case 'melody':
      return [95, 4800];
    case 'full':
    default:
      return [28, 14500];
  }
}

/**
 * Maps an AudioSource to the primary FFT bin range [startFrac, endFrac] for legacy consumers.
 */
export function getSourceBinRange(source: AudioSource = 'full'): [number, number] {
  switch (source) {
    case 'bass':
      return [0.002, 0.08];
    case 'vocal':
      return [0.015, 0.24];
    case 'melody':
      return [0.01, 0.35];
    case 'full':
    default:
      return [0.002, 0.58];
  }
}

/**
 * Stateful, allocation-free AudioAnalyzer computing multi-band energy,
 * vocal isolation, spectral-flux kick detection + cooldown + BPM estimation,
 * slow Auto-Gain Control (AGC), attack/release envelopes, and dominant melody pitch tracking.
 */
export class AudioAnalyzer {
  private prevSpectrum = new Float32Array(128);
  private fluxHistory = new Float32Array(24);
  private fluxCursor = 0;

  // Allocation-free IOI BPM tracker (ring buffer of last 16 beat onset times)
  private onsetTimes = new Float64Array(16);
  private onsetCount = 0;
  private onsetCursor = 0;
  private lastOnsetTime = -1;
  private lastKickTime = -1;
  private bpmHist = new Float32Array(146); // BPM 55..200 indexed as (bpm - 55)
  private smoothedBpm = 0;
  private beatConfidence = 0;

  private envSub = 0;
  private envBass = 0;
  private envLowMid = 0;
  private envMid = 0;
  private envHighMid = 0;
  private envTreble = 0;
  private envVocal = 0;
  private envEnergy = 0;
  private agcEnv = 0.45;
  private beatPulse = 0;
  private smoothedHue = 190;
  private lastTime = -1;

  readonly state: AudioAnalysis = {
    fd: new Uint8Array(0),
    td: new Uint8Array(0),
    sampleRate: 48000,
    fftSize: 2048,
    dt: 1 / 60,
    subBass: 0,
    bass: 0,
    lowMid: 0,
    mid: 0,
    highMid: 0,
    treble: 0,
    vocal: 0,
    rms: 0,
    peak: 0,
    smoothEnergy: 0,
    agcMultiplier: 1,
    spectralFlux: 0,
    kick: false,
    beatPulse: 0,
    bpm: 0,
    beatConfidence: 0,
    dominantFreq: 220,
    melodyEnergy: 0,
    melodyHue: 190,
  };

  private bandAverage(fd: Uint8Array, hzStart: number, hzEnd: number, binHz: number): number {
    const maxBin = fd.length - 1;
    if (maxBin <= 0) return 0;
    const b0 = Math.max(0, Math.min(maxBin, Math.floor(hzStart / binHz)));
    const b1 = Math.max(b0, Math.min(maxBin, Math.ceil(hzEnd / binHz)));
    let sum = 0;
    for (let i = b0; i <= b1; i++) {
      sum += fd[i];
    }
    return sum / ((b1 - b0 + 1) * 255);
  }

  private envelopeFollow(current: number, target: number, attack: number, release: number): number {
    const coeff = target > current ? attack : release;
    return current + (target - current) * coeff;
  }

  private recordOnsetAndEstimateBpm(t: number): void {
    // Refractory period 0.24s (~250 BPM ceiling) prevents double-trigger bursts
    if (this.lastOnsetTime >= 0 && t - this.lastOnsetTime < 0.24) return;
    this.lastOnsetTime = t;

    this.onsetTimes[this.onsetCursor] = t;
    this.onsetCursor = (this.onsetCursor + 1) % this.onsetTimes.length;
    if (this.onsetCount < this.onsetTimes.length) {
      this.onsetCount += 1;
    }

    if (this.onsetCount < 4) return;

    this.bpmHist.fill(0);
    const n = this.onsetCount;
    for (let i = 0; i < n; i++) {
      const ti = this.onsetTimes[i];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dt = ti - this.onsetTimes[j];
        if (dt <= 0.26 || dt > 2.4) continue;
        let rawBpm = 60 / dt;
        // Octave fold into natural dance/music range [72..164 BPM]
        while (rawBpm < 72) rawBpm *= 2;
        while (rawBpm > 164) rawBpm *= 0.5;
        const center = Math.round(rawBpm);
        for (let off = -2; off <= 2; off++) {
          const b = center + off;
          if (b >= 55 && b <= 200) {
            const w = off === 0 ? 1 : Math.abs(off) === 1 ? 0.65 : 0.28;
            this.bpmHist[b - 55] += w;
          }
        }
      }
    }

    let bestScore = 0;
    let totalScore = 0;
    let bestBpm = 0;
    for (let k = 0; k < this.bpmHist.length; k++) {
      const v = this.bpmHist[k];
      totalScore += v;
      if (v > bestScore) {
        bestScore = v;
        bestBpm = k + 55;
      }
    }

    if (bestScore > 1.5 && bestBpm >= 55) {
      this.beatConfidence = Math.min(1, bestScore / Math.max(1, totalScore * 0.28));
      if (this.smoothedBpm <= 0) {
        this.smoothedBpm = bestBpm;
      } else {
        this.smoothedBpm = this.smoothedBpm * 0.78 + bestBpm * 0.22;
      }
    }
  }

  update(
    fd: Uint8Array,
    td: Uint8Array,
    t: number,
    sampleRate = 48000,
    fftSize = 2048
  ): AudioAnalysis {
    const s = this.state;
    s.fd = fd;
    s.td = td;
    s.sampleRate = sampleRate;
    s.fftSize = fftSize;

    // Reset if seeking backward or jumping significantly
    if (this.lastTime >= 0 && (t < this.lastTime - 0.15 || t - this.lastTime > 1.0)) {
      this.prevSpectrum.fill(0);
      this.fluxHistory.fill(0);
      this.beatPulse = 0;
      this.onsetCount = 0;
      this.onsetCursor = 0;
      this.lastOnsetTime = -1;
      this.lastKickTime = -1;
      this.agcEnv = 0.45;
      this.beatConfidence *= 0.5;
    }
    const dt = this.lastTime >= 0 ? Math.max(0.002, Math.min(0.06, t - this.lastTime)) : 1 / 60;
    this.lastTime = t;
    s.dt = dt;

    const binHz = sampleRate / fftSize;

    // Multi-band averages
    const rawSub = this.bandAverage(fd, 20, 60, binHz);
    const rawBass = this.bandAverage(fd, 60, 250, binHz);
    const rawLowMid = this.bandAverage(fd, 250, 500, binHz);
    const rawMid = this.bandAverage(fd, 500, 2000, binHz);
    const rawHighMid = this.bandAverage(fd, 2000, 6000, binHz);
    const rawTreble = this.bandAverage(fd, 6000, 16000, binHz);
    const rawVocal = this.bandAverage(fd, 300, 3400, binHz);

    // FPS-independent exponential attack/release envelopes
    const atk = 1 - Math.exp(-dt * 38);
    const rel = 1 - Math.exp(-dt * 10.5);
    this.envSub = this.envelopeFollow(this.envSub, rawSub, atk, rel);
    this.envBass = this.envelopeFollow(this.envBass, rawBass, atk, rel);
    this.envLowMid = this.envelopeFollow(this.envLowMid, rawLowMid, atk, rel);
    this.envMid = this.envelopeFollow(this.envMid, rawMid, atk, rel);
    this.envHighMid = this.envelopeFollow(this.envHighMid, rawHighMid, atk, rel);
    this.envTreble = this.envelopeFollow(this.envTreble, rawTreble, atk, rel);
    this.envVocal = this.envelopeFollow(this.envVocal, rawVocal, atk, rel);

    s.subBass = this.envSub;
    s.bass = this.envBass;
    s.lowMid = this.envLowMid;
    s.mid = this.envMid;
    s.highMid = this.envHighMid;
    s.treble = this.envTreble;
    s.vocal = this.envVocal;

    // Time-domain RMS & Peak
    let sumSq = 0;
    let maxPeak = 0;
    const tdLen = td.length || 1;
    const step = tdLen > 512 ? 2 : 1;
    let count = 0;
    for (let i = 0; i < tdLen; i += step) {
      const n = (td[i] - 128) / 128;
      const absN = Math.abs(n);
      if (absN > maxPeak) maxPeak = absN;
      sumSq += n * n;
      count++;
    }
    s.rms = Math.sqrt(sumSq / Math.max(1, count));
    s.peak = maxPeak;

    const rawEnergy = Math.min(
      1,
      rawSub * 0.24 + rawBass * 0.28 + rawLowMid * 0.16 + rawMid * 0.16 + rawHighMid * 0.1 + rawTreble * 0.06
    );
    this.envEnergy = this.envelopeFollow(
      this.envEnergy,
      rawEnergy,
      1 - Math.exp(-dt * 32),
      1 - Math.exp(-dt * 9)
    );
    s.smoothEnergy = this.envEnergy;

    // Slow Auto-Gain Control (AGC) follower normalizing quiet vs mastered loud tracks
    const agcSample = Math.max(rawEnergy, s.rms * 0.85);
    if (agcSample > 0.02) {
      const agcRate = agcSample > this.agcEnv ? 1 - Math.exp(-dt * 1.8) : 1 - Math.exp(-dt * 0.45);
      this.agcEnv += (agcSample - this.agcEnv) * agcRate;
    }
    s.agcMultiplier = Math.max(0.68, Math.min(2.4, 0.44 / Math.max(0.16, this.agcEnv)));

    // Spectral flux over low/punch bins (0..127) for tight kick & beat detection
    const fluxBins = Math.min(128, fd.length);
    let flux = 0;
    for (let i = 0; i < fluxBins; i++) {
      const mag = fd[i] / 255;
      const diff = mag - this.prevSpectrum[i];
      if (diff > 0) {
        const weight = i < 16 ? 1.55 : 0.85;
        flux += diff * weight;
      }
      this.prevSpectrum[i] = mag;
    }
    flux /= Math.max(1, fluxBins * 0.12);
    s.spectralFlux = Math.min(2, flux);

    // Dynamic rolling flux threshold + refractory cooldown gate (140ms) preventing false double kicks
    let avgFlux = 0;
    for (let i = 0; i < this.fluxHistory.length; i++) {
      avgFlux += this.fluxHistory[i];
    }
    avgFlux /= this.fluxHistory.length;
    this.fluxHistory[this.fluxCursor] = flux;
    this.fluxCursor = (this.fluxCursor + 1) % this.fluxHistory.length;

    const rawKick = flux > Math.max(0.14, avgFlux * 1.48) && rawBass + rawSub > 0.22;
    const canKick = this.lastKickTime < 0 || t - this.lastKickTime >= 0.14 || t < this.lastKickTime;
    const kick = rawKick && canKick;
    s.kick = kick;
    if (kick) {
      this.lastKickTime = t;
      this.beatPulse = Math.min(1, Math.max(this.beatPulse, 0.72 + Math.min(0.28, flux * 0.35)));
      if (t > 0) {
        this.recordOnsetAndEstimateBpm(t);
      }
    } else {
      this.beatPulse *= Math.exp(-dt * 8.5);
    }
    s.beatPulse = this.beatPulse;
    s.bpm = this.smoothedBpm > 0 ? Math.round(this.smoothedBpm) : 0;
    s.beatConfidence = this.beatConfidence;

    // Dominant melody frequency (110Hz - 2400Hz) for pitch-driven hue & motion
    const melB0 = Math.max(1, Math.floor(110 / binHz));
    const melB1 = Math.min(fd.length - 1, Math.ceil(2400 / binHz));
    let bestBin = melB0;
    let bestVal = 0;
    for (let i = melB0; i <= melB1; i++) {
      if (fd[i] > bestVal) {
        bestVal = fd[i];
        bestBin = i;
      }
    }
    const domFreq = bestBin * binHz;
    s.dominantFreq = domFreq;
    s.melodyEnergy = bestVal / 255;

    if (bestVal > 28) {
      // Map pitch class (log2 octave fraction) cleanly to 0..360 hue
      const octavePos = ((Math.log2(Math.max(55, domFreq) / 110) % 1) + 1) % 1;
      const targetHue = (octavePos * 360 + rawVocal * 45) % 360;
      const dh = ((targetHue - this.smoothedHue + 540) % 360) - 180;
      this.smoothedHue = (this.smoothedHue + dh * Math.min(1, dt * 4.5) + 360) % 360;
    }
    s.melodyHue = this.smoothedHue;

    return s;
  }
}

/**
 * Adaptive frame-rate monitor used to smoothly scale particle/bar density
 * and shader resolution on mobile devices whenever FPS drops below 45.
 */
export class AdaptivePerformanceMonitor {
  private avgFrameMs = 16.67;
  private lastTick = 0;
  qualityScale = 1;
  currentFps = 60;

  tick(nowMs: number): number {
    if (this.lastTick > 0) {
      const dt = nowMs - this.lastTick;
      if (dt > 2 && dt < 220) {
        this.avgFrameMs = this.avgFrameMs * 0.88 + dt * 0.12;
        this.currentFps = Math.round(1000 / Math.max(8, this.avgFrameMs));
        // 45 FPS threshold = 22.22 ms per frame
        if (this.avgFrameMs > 22.22) {
          const severity = Math.min(1, (this.avgFrameMs - 22.22) / 14);
          this.qualityScale = Math.max(0.45, this.qualityScale - (0.03 + severity * 0.045));
        } else if (this.avgFrameMs < 19.2) {
          this.qualityScale = Math.min(1, this.qualityScale + 0.015);
        }
      }
    }
    this.lastTick = nowMs;
    return this.qualityScale;
  }

  reset(): void {
    this.avgFrameMs = 16.67;
    this.lastTick = 0;
    this.qualityScale = 1;
    this.currentFps = 60;
  }
}

/**
 * Generates a gentle, organic ambient spectrum for live idle animation when no audio is loaded.
 */
export function populateIdleAudioArrays(fd: Uint8Array, td: Uint8Array, t: number): void {
  const breath = 0.5 + 0.5 * Math.sin(t * 1.15);
  const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 2.1), 3);
  const fLen = fd.length || 1;
  for (let i = 0; i < fLen; i++) {
    const u = i / fLen;
    const low = Math.exp(-u * 14) * (42 + 64 * breath + 28 * pulse);
    const mid = Math.exp(-Math.pow((u - 0.12) * 9, 2)) * (38 + 36 * Math.sin(t * 1.7 + u * 18));
    const shimmer =
      Math.exp(-u * 3.5) * (18 + 20 * Math.sin(u * 26 - t * 2.4) * Math.cos(u * 11 + t * 1.3));
    fd[i] = Math.max(6, Math.min(195, Math.round(low + mid + shimmer)));
  }

  const tLen = td.length || 1;
  for (let i = 0; i < tLen; i++) {
    const u = i / tLen;
    const w1 = Math.sin(u * Math.PI * 4 - t * 2.4) * (16 + 14 * breath);
    const w2 = Math.sin(u * Math.PI * 10 + t * 3.1) * 7;
    td[i] = Math.max(16, Math.min(240, Math.round(128 + w1 + w2)));
  }
}
