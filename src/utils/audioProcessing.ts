import type { AudioToolsConfig } from '../types/visualizer';

export const DEFAULT_AUDIO_TOOLS: AudioToolsConfig = {
  trimStart: 0,
  trimEnd: 0,
  fadeIn: 0,
  fadeOut: 0,
  normalizeLufs: true,
  targetLufs: -14,
};

/**
 * Resolves effective [start, end] playback/export bounds in seconds.
 */
export function resolveTrimBounds(
  totalDuration: number,
  config?: Partial<AudioToolsConfig>
): { start: number; end: number; trimmedDuration: number } {
  const safeTotal = Math.max(0, totalDuration || 0);
  const start = Math.max(0, Math.min(safeTotal, config?.trimStart ?? 0));
  const rawEnd = config?.trimEnd ?? 0;
  const end =
    rawEnd > start + 0.1 && (safeTotal <= 0 || rawEnd <= safeTotal)
      ? rawEnd
      : safeTotal > start
        ? safeTotal
        : Math.max(start, rawEnd);
  return {
    start,
    end,
    trimmedDuration: Math.max(0, end - start),
  };
}

/**
 * Computes real-time gain multiplier (0..1) for smooth Fade In / Fade Out envelopes.
 */
export function computeLiveFadeGain(
  currentTime: number,
  trimStart: number,
  trimEnd: number,
  fadeIn: number,
  fadeOut: number
): number {
  let gain = 1;
  const localT = currentTime - trimStart;
  if (fadeIn > 0.02 && localT >= 0 && localT < fadeIn) {
    const u = Math.max(0, Math.min(1, localT / fadeIn));
    gain = Math.min(gain, Math.sin(u * Math.PI * 0.5));
  }
  if (fadeOut > 0.02 && trimEnd > trimStart) {
    const remaining = trimEnd - currentTime;
    if (remaining >= 0 && remaining < fadeOut) {
      const u = Math.max(0, Math.min(1, remaining / fadeOut));
      gain = Math.min(gain, Math.sin(u * Math.PI * 0.5));
    } else if (remaining < 0) {
      gain = 0;
    }
  }
  return Math.max(0, Math.min(1, gain));
}

/**
 * Measures integrated loudness (LUFS) using ITU-R BS.1770-4 K-weighting filters (at 48 kHz)
 * with 400ms gated blocks (absolute -70 LUFS & relative -10 LU threshold).
 */
export function measureIntegratedLufs(
  ch0: Float32Array,
  ch1: Float32Array,
  sampleRate = 48000
): number {
  const n = Math.min(ch0.length, ch1.length);
  if (n < 64) return -70;

  // Stage 1: ITU-R BS.1770-4 High-Shelf Pre-Filter (48kHz reference)
  const a1_1 = -1.69065929318241;
  const a1_2 = 0.73248077421585;
  const b1_0 = 1.53512485958697;
  const b1_1 = -2.69169618940638;
  const b1_2 = 1.19839281085285;

  // Stage 2: RLB High-Pass Weighting Filter
  const a2_1 = -1.99004745483398;
  const a2_2 = 0.99007225036621;
  const b2_0 = 1.0;
  const b2_1 = -2.0;
  const b2_2 = 1.0;

  const blockSamples = Math.max(256, Math.round(sampleRate * 0.4));
  const hopSamples = Math.max(64, Math.round(sampleRate * 0.1));
  const numBlocks = Math.max(1, Math.floor((n - blockSamples) / hopSamples) + 1);
  const blockPowers = new Float64Array(numBlocks);

  // Run K-weighting per channel and accumulate mean-square into 100ms sub-hops
  const numSubBlocks = Math.max(1, Math.ceil(n / hopSamples));
  const subPow = new Float64Array(numSubBlocks);

  for (let ch = 0; ch < 2; ch++) {
    const src = ch === 0 ? ch0 : ch1;
    let x1_1 = 0;
    let x1_2 = 0;
    let y1_1 = 0;
    let y1_2 = 0;
    let x2_1 = 0;
    let x2_2 = 0;
    let y2_1 = 0;
    let y2_2 = 0;

    for (let i = 0; i < n; i++) {
      const x = src[i];
      const y1 = b1_0 * x + b1_1 * x1_1 + b1_2 * x1_2 - a1_1 * y1_1 - a1_2 * y1_2;
      x1_2 = x1_1;
      x1_1 = x;
      y1_2 = y1_1;
      y1_1 = y1;

      const y2 = b2_0 * y1 + b2_1 * x2_1 + b2_2 * x2_2 - a2_1 * y2_1 - a2_2 * y2_2;
      x2_2 = x2_1;
      x2_1 = y1;
      y2_2 = y2_1;
      y2_1 = y2;

      const sb = Math.floor(i / hopSamples);
      if (sb < numSubBlocks) {
        subPow[sb] += y2 * y2;
      }
    }
  }

  const subPerBlock = Math.max(1, Math.round(blockSamples / hopSamples));
  const absGateLinear = Math.pow(10, (-70 + 0.691) / 10);
  let absSum = 0;
  let absCount = 0;

  for (let b = 0; b < numBlocks; b++) {
    let sumSq = 0;
    let samplesInBlock = 0;
    for (let s = 0; s < subPerBlock; s++) {
      const idx = b + s;
      if (idx < numSubBlocks) {
        sumSq += subPow[idx];
        samplesInBlock += Math.min(hopSamples, n - idx * hopSamples);
      }
    }
    const z = samplesInBlock > 0 ? sumSq / samplesInBlock : 0;
    blockPowers[b] = z;
    if (z > absGateLinear) {
      absSum += z;
      absCount++;
    }
  }

  if (absCount === 0) return -70;
  const ungatedLufs = -0.691 + 10 * Math.log10(absSum / absCount);
  const relGateLinear = Math.pow(10, (ungatedLufs - 10 + 0.691) / 10);

  let relSum = 0;
  let relCount = 0;
  for (let b = 0; b < numBlocks; b++) {
    if (blockPowers[b] > relGateLinear) {
      relSum += blockPowers[b];
      relCount++;
    }
  }

  if (relCount === 0) return ungatedLufs;
  return -0.691 + 10 * Math.log10(relSum / relCount);
}

export interface ProcessedExportAudio {
  ch0: Float32Array;
  ch1: Float32Array;
  duration: number;
  numFrames: number;
  trimStartOffset: number;
  measuredLufs: number;
  appliedGainDb: number;
}

/**
 * Slices AudioBuffer to [trimStart, trimEnd], applies cosine Fade In/Out,
 * normalizes loudness to target LUFS (-14 LUFS default), and applies soft-knee
 * -1.0 dBTP limiting to avoid clipping.
 */
export function processAudioForExport(
  buffer: AudioBuffer,
  config?: AudioToolsConfig
): ProcessedExportAudio {
  const sampleRate = buffer.sampleRate;
  const { start, end } = resolveTrimBounds(buffer.duration, config);
  const startIdx = Math.max(0, Math.min(buffer.length - 1, Math.floor(start * sampleRate)));
  const endIdx = Math.max(startIdx + 1, Math.min(buffer.length, Math.floor(end * sampleRate)));
  const numFrames = endIdx - startIdx;

  const src0 = buffer.getChannelData(0);
  const src1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : src0;

  const ch0 = new Float32Array(numFrames);
  const ch1 = new Float32Array(numFrames);
  ch0.set(src0.subarray(startIdx, endIdx));
  ch1.set(src1.subarray(startIdx, endIdx));

  // Smooth equal-power Fade In & Fade Out
  const fadeInSamples = Math.min(numFrames, Math.max(0, Math.round((config?.fadeIn ?? 0) * sampleRate)));
  const fadeOutSamples = Math.min(numFrames, Math.max(0, Math.round((config?.fadeOut ?? 0) * sampleRate)));

  if (fadeInSamples > 1) {
    for (let i = 0; i < fadeInSamples; i++) {
      const g = Math.sin((i / fadeInSamples) * Math.PI * 0.5);
      ch0[i] *= g;
      ch1[i] *= g;
    }
  }
  if (fadeOutSamples > 1) {
    const outStart = numFrames - fadeOutSamples;
    for (let i = 0; i < fadeOutSamples; i++) {
      const g = Math.sin((1 - i / fadeOutSamples) * Math.PI * 0.5);
      ch0[outStart + i] *= g;
      ch1[outStart + i] *= g;
    }
  }

  let measuredLufs = measureIntegratedLufs(ch0, ch1, sampleRate);
  let appliedGainDb = 0;

  if (config?.normalizeLufs !== false && measuredLufs > -60) {
    const targetLufs = config?.targetLufs ?? -14;
    // Clamp gain boost to +16 dB so ultra-quiet beds don't amplify floor noise
    appliedGainDb = Math.max(-24, Math.min(16, targetLufs - measuredLufs));
    const gainLin = Math.pow(10, appliedGainDb / 20);
    const kneeThreshold = 0.84; // soft knee before -1.0 dBTP ceiling (0.891)
    const ceiling = 0.89125;

    for (let i = 0; i < numFrames; i++) {
      const l = ch0[i] * gainLin;
      const r = ch1[i] * gainLin;
      ch0[i] = softLimitSample(l, kneeThreshold, ceiling);
      ch1[i] = softLimitSample(r, kneeThreshold, ceiling);
    }
    measuredLufs = targetLufs;
  }

  return {
    ch0,
    ch1,
    duration: numFrames / sampleRate,
    numFrames,
    trimStartOffset: startIdx / sampleRate,
    measuredLufs,
    appliedGainDb,
  };
}

function softLimitSample(x: number, threshold: number, ceiling: number): number {
  const ax = Math.abs(x);
  if (ax <= threshold) return x;
  const sign = x < 0 ? -1 : 1;
  const excess = ax - threshold;
  const headroom = Math.max(0.001, ceiling - threshold);
  return sign * (threshold + headroom * Math.tanh(excess / headroom));
}

/**
 * Extracts lightweight normalized waveform peaks [0..1] for rendering the Audio Trimmer bar.
 */
export async function extractAudioPeaks(
  blob: Blob,
  bars = 96
): Promise<{ peaks: number[]; duration: number }> {
  const raw = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(raw);
    const ch0 = decoded.getChannelData(0);
    const ch1 = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : ch0;
    const step = Math.max(1, Math.floor(ch0.length / bars));
    const stride = Math.max(1, Math.floor(step / 32));
    const peaks: number[] = [];

    for (let b = 0; b < bars; b++) {
      const start = b * step;
      const end = Math.min(ch0.length, start + step);
      let maxVal = 0;
      for (let i = start; i < end; i += stride) {
        const v = Math.max(Math.abs(ch0[i]), Math.abs(ch1[i]));
        if (v > maxVal) maxVal = v;
      }
      peaks.push(Math.min(1, maxVal));
    }
    return { peaks, duration: decoded.duration };
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Screen Wake Lock controller preventing Android/iOS sleep during video rendering.
 */
export interface WakeLockHandle {
  release: () => Promise<void>;
}

export async function acquireWakeLock(): Promise<WakeLockHandle> {
  let sentinel: WakeLockSentinel | null = null;
  let released = false;

  const requestLock = async () => {
    if (released) return;
    const nav = navigator as Navigator & { wakeLock?: WakeLock };
    if (!nav.wakeLock) return;
    try {
      sentinel = await nav.wakeLock.request('screen');
    } catch {
      sentinel = null;
    }
  };

  const onVisibility = () => {
    if (!released && document.visibilityState === 'visible') {
      void requestLock();
    }
  };

  await requestLock();
  document.addEventListener('visibilitychange', onVisibility);

  return {
    release: async () => {
      released = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinel) {
        try {
          await sentinel.release();
        } catch {
          // Ignore release errors
        }
        sentinel = null;
      }
    },
  };
}
