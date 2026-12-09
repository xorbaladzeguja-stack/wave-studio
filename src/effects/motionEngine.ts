import type { AudioAnalysis } from '../utils/audioAnalyzer';
import { getSourceFreqRange, sampleFreq, sampleLogSpectrum } from '../utils/audioAnalyzer';
import type { ResolvedEffectParams } from './types';

const MAX_BINS = 160;
const MAX_TD_POINTS = 128;
const MAX_MOTION_STATES = 64;

export interface LayerMotionState {
  bins: Float32Array;
  peaks: Float32Array;
  peakHoldTimers: Float32Array;
  peakVel: Float32Array;
  tdSmooth: Float32Array;
  envelope: number;
  springVal: number;
  springVel: number;
  lastT: number;
  lastUsedSeq: number;
}

const motionStates = new Map<number, LayerMotionState>();
let accessSeq = 0;

function createLayerMotionState(t: number): LayerMotionState {
  return {
    bins: new Float32Array(MAX_BINS),
    peaks: new Float32Array(MAX_BINS),
    peakHoldTimers: new Float32Array(MAX_BINS),
    peakVel: new Float32Array(MAX_BINS),
    tdSmooth: new Float32Array(MAX_TD_POINTS),
    envelope: 0,
    springVal: 0,
    springVel: 0,
    lastT: t,
    lastUsedSeq: ++accessSeq,
  };
}

/**
 * Returns a persistent, pre-allocated motion state per layer ID (LRU-bounded to zero leaks).
 */
export function getLayerMotionState(layerId: number, t: number): LayerMotionState {
  let st = motionStates.get(layerId);
  if (!st) {
    if (motionStates.size >= MAX_MOTION_STATES) {
      let oldestKey: number | null = null;
      let oldestSeq = Infinity;
      for (const [k, v] of motionStates) {
        if (v.lastUsedSeq < oldestSeq) {
          oldestSeq = v.lastUsedSeq;
          oldestKey = k;
        }
      }
      if (oldestKey !== null) motionStates.delete(oldestKey);
    }
    st = createLayerMotionState(t);
    motionStates.set(layerId, st);
  }
  st.lastUsedSeq = ++accessSeq;

  // Reset envelopes cleanly on timeline seek backward or large time jumps
  if (t < st.lastT - 0.15 || t - st.lastT > 1.2) {
    st.bins.fill(0);
    st.peaks.fill(0);
    st.peakHoldTimers.fill(0);
    st.peakVel.fill(0);
    st.tdSmooth.fill(0);
    st.envelope = 0;
    st.springVal = 0;
    st.springVel = 0;
  }
  st.lastT = t;
  return st;
}

// ============================================================================
// Motion Easing & Spring Physics (FPS-Independent via deltaTime)
// ============================================================================

export function easeOutExpo(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c >= 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

export function easeOutCubic(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - c, 3);
}

export function easeInOutSine(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return -(Math.cos(Math.PI * c) - 1) / 2;
}

/**
 * Exponential attack/release scalar follower independent of frame rate.
 */
export function updateEnvelope(
  st: LayerMotionState,
  target: number,
  attack: number,
  release: number,
  dt: number
): number {
  const atkRate = 10 + attack * 52;
  const relRate = 2 + (1 - release) * 16;
  const rate = target > st.envelope ? atkRate : relRate;
  const alpha = 1 - Math.exp(-rate * dt);
  st.envelope += (target - st.envelope) * alpha;
  return st.envelope;
}

/**
 * Sub-stepped 2nd-order damped spring physics for organic beat bounce & recoil.
 */
export function stepSpring(
  st: LayerMotionState,
  target: number,
  kickImpulse: number,
  stiffness: number,
  damping: number,
  dt: number
): number {
  if (kickImpulse > 0.001) {
    st.springVel += kickImpulse;
  }
  const steps = dt > 0.024 ? 2 : 1;
  const subDt = dt / steps;
  for (let s = 0; s < steps; s++) {
    const accel = (target - st.springVal) * stiffness - st.springVel * damping;
    st.springVel += accel * subDt;
    st.springVal += st.springVel * subDt;
  }
  return st.springVal;
}

/**
 * Updates logarithmic A-weighted frequency bins with temporal attack/release smoothing,
 * spatial anti-jitter blending, and gravity-driven peak-hold indicators. Zero allocations.
 */
export function updateSpectrumBins(
  st: LayerMotionState,
  analysis: AudioAnalysis,
  params: ResolvedEffectParams,
  count: number,
  options?: {
    symmetricFromCenter?: boolean;
    circularMirror?: boolean;
    spatialBlend?: number;
    holdSec?: number;
    gravity?: number;
  }
): { bins: Float32Array; peaks: Float32Array; count: number } {
  const n = Math.max(8, Math.min(MAX_BINS, count));
  const [minHz, maxHz] = getSourceFreqRange(params.audioSource);
  const { fd, sampleRate, fftSize } = analysis;
  const { dt, attack, release, smoothness, sens, intensity, agc } = params;
  const symmetric = options?.symmetricFromCenter ?? false;
  const circularMirror = options?.circularMirror ?? false;
  const holdSec = options?.holdSec ?? 0.14;
  const gravity = options?.gravity ?? 1.55;

  const atkAlpha = 1 - Math.exp(-(12 + attack * 58) * dt);
  const relAlpha = 1 - Math.exp(-(2.4 + (1 - release) * 18) * dt);
  const gain = agc * sens * (0.58 + intensity * 0.48);

  // Sample & temporal envelope smooth per bin
  for (let i = 0; i < n; i++) {
    const normPos = circularMirror
      ? 1 - Math.abs((i / n) * 2 - 1)
      : symmetric
        ? Math.abs(i - (n - 1) / 2) / Math.max(1, (n - 1) / 2)
        : i / Math.max(1, n - 1);

    const logVal = sampleLogSpectrum(fd, sampleRate, fftSize, minHz, maxHz, normPos, true);
    // Soft-knee saturation prevents flat clipping on hot bass drops while boosting quiet dynamics
    const target = Math.tanh(logVal * gain * 1.12);

    const prev = st.bins[i];
    const alpha = target > prev ? atkAlpha : relAlpha;
    st.bins[i] = prev + (target - prev) * alpha;
  }

  // Anti-jitter 3-tap spatial smoothing controlled gently by smoothness slider
  const spMix = (options?.spatialBlend ?? 0.18) * (0.4 + smoothness * 0.6);
  if (spMix > 0.01 && n >= 4) {
    let prevVal = st.bins[0];
    for (let i = 1; i < n - 1; i++) {
      const cur = st.bins[i];
      const next = st.bins[i + 1];
      const avg = (prevVal + next) * 0.5;
      prevVal = cur;
      st.bins[i] = cur * (1 - spMix) + avg * spMix;
    }
  }

  // Peak-hold with pause + smooth gravity falloff
  for (let i = 0; i < n; i++) {
    const val = st.bins[i];
    if (val >= st.peaks[i]) {
      st.peaks[i] = val;
      st.peakHoldTimers[i] = holdSec;
      st.peakVel[i] = 0;
    } else if (st.peakHoldTimers[i] > 0) {
      st.peakHoldTimers[i] = Math.max(0, st.peakHoldTimers[i] - dt);
    } else {
      st.peakVel[i] += gravity * dt;
      st.peaks[i] = Math.max(val, st.peaks[i] - st.peakVel[i] * dt);
    }
  }

  return { bins: st.bins, peaks: st.peaks, count: n };
}

/**
 * Smooths time-domain waveform points across frames so ribbon/wave curves never shimmer with high-freq jitter.
 */
export function updateTimeDomainSmooth(
  st: LayerMotionState,
  analysis: AudioAnalysis,
  count: number,
  smoothness: number,
  dt: number
): Float32Array {
  const n = Math.max(8, Math.min(MAX_TD_POINTS, count));
  const { td, fd } = analysis;
  const tdLen = td.length || 1;
  const alpha = 1 - Math.exp(-(14 + (1 - smoothness) * 34) * dt);

  for (let i = 0; i < n; i++) {
    const u = i / Math.max(1, n - 1);
    const tdIdx = Math.min(tdLen - 1, Math.floor(u * (tdLen - 1)));
    const tdVal = ((td[tdIdx] ?? 128) - 128) / 128;
    const specVal = sampleFreq(fd, u * fd.length * 0.28);
    const target = tdVal * 0.65 + (specVal - 0.2) * 0.35;
    st.tdSmooth[i] += (target - st.tdSmooth[i]) * alpha;
  }
  return st.tdSmooth;
}

/**
 * Draws a smooth Catmull-Rom / quadratic spline across coordinate buffers without array allocations.
 */
export function traceSmoothCurve(
  ctx: CanvasRenderingContext2D,
  xs: Float32Array,
  ys: Float32Array,
  count: number,
  moveToFirst = true
): void {
  if (count < 2) return;
  if (moveToFirst) {
    ctx.moveTo(xs[0], ys[0]);
  } else {
    ctx.lineTo(xs[0], ys[0]);
  }
  for (let i = 0; i < count - 1; i++) {
    const xc = (xs[i] + xs[i + 1]) * 0.5;
    const yc = (ys[i] + ys[i + 1]) * 0.5;
    ctx.quadraticCurveTo(xs[i], ys[i], xc, yc);
  }
  ctx.lineTo(xs[count - 1], ys[count - 1]);
}

// ============================================================================
// Reusable Multi-Pass Offscreen Additive Bloom Engine (60 FPS Mobile Safe)
// ============================================================================

let sharpCanvas: HTMLCanvasElement | null = null;
let sharpCtx: CanvasRenderingContext2D | null = null;
let bloomTinyCanvas: HTMLCanvasElement | null = null;
let bloomTinyCtx: CanvasRenderingContext2D | null = null;
let filterSupportChecked = false;
let hasCanvasFilter = false;

function checkCanvasFilterSupport(ctx: CanvasRenderingContext2D): boolean {
  if (!filterSupportChecked) {
    filterSupportChecked = true;
    hasCanvasFilter = typeof ctx.filter === 'string';
  }
  return hasCanvasFilter;
}

function ensureOffscreenPair(
  reqW: number,
  reqH: number,
  bloomScale: number
): {
  sCanvas: HTMLCanvasElement;
  sCtx: CanvasRenderingContext2D;
  bCanvas: HTMLCanvasElement;
  bCtx: CanvasRenderingContext2D;
} | null {
  const sw = Math.max(4, Math.min(2048, Math.round(reqW)));
  const sh = Math.max(4, Math.min(2048, Math.round(reqH)));
  const bw = Math.max(4, Math.round(sw * bloomScale));
  const bh = Math.max(4, Math.round(sh * bloomScale));

  if (!sharpCanvas) {
    sharpCanvas = document.createElement('canvas');
    sharpCtx = sharpCanvas.getContext('2d');
  }
  if (!bloomTinyCanvas) {
    bloomTinyCanvas = document.createElement('canvas');
    bloomTinyCtx = bloomTinyCanvas.getContext('2d');
  }
  if (!sharpCtx || !bloomTinyCtx) return null;

  if (sharpCanvas.width !== sw || sharpCanvas.height !== sh) {
    sharpCanvas.width = sw;
    sharpCanvas.height = sh;
  }
  if (bloomTinyCanvas.width !== bw || bloomTinyCanvas.height !== bh) {
    bloomTinyCanvas.width = bw;
    bloomTinyCanvas.height = bh;
  }

  return { sCanvas: sharpCanvas, sCtx: sharpCtx, bCanvas: bloomTinyCanvas, bCtx: bloomTinyCtx };
}

/**
 * Renders crisp local-origin artwork into an offscreen buffer matching destination DPI,
 * performs multi-pass downsampled Gaussian additive bloom ('lighter'), and composites the
 * razor-sharp foreground on top — zero per-frame canvas allocations and zero sluggish shadowBlur.
 */
export function drawWithMultiPassBloom(
  targetCtx: CanvasRenderingContext2D,
  boxWidth: number,
  boxHeight: number,
  bloomStrength: number,
  qualityScale: number,
  baseOpacity: number,
  blendMode: GlobalCompositeOperation,
  drawCrisp: (bCtx: CanvasRenderingContext2D) => void
): void {
  if (boxWidth < 2 || boxHeight < 2 || baseOpacity <= 0.004) return;

  // Match destination canvas pixel scale so foreground stays Retina-crisp at 1080p & preview
  const mat = targetCtx.getTransform();
  const destScale = Math.max(0.35, Math.min(1.5, Math.hypot(mat.a, mat.b) || 1));
  const bufW = boxWidth * destScale;
  const bufH = boxHeight * destScale;

  // Skip offscreen overhead if bloom is effectively zero and buffers aren't needed
  if (bloomStrength <= 0.03 || qualityScale < 0.5) {
    targetCtx.save();
    targetCtx.globalAlpha = baseOpacity;
    targetCtx.globalCompositeOperation = blendMode;
    drawCrisp(targetCtx);
    targetCtx.restore();
    return;
  }

  const downScale = qualityScale >= 0.8 ? 0.34 : 0.25;
  const pair = ensureOffscreenPair(bufW, bufH, downScale);
  if (!pair) {
    targetCtx.save();
    targetCtx.globalAlpha = baseOpacity;
    targetCtx.globalCompositeOperation = blendMode;
    drawCrisp(targetCtx);
    targetCtx.restore();
    return;
  }

  const { sCanvas, sCtx, bCanvas, bCtx } = pair;
  const actualScaleX = sCanvas.width / boxWidth;
  const actualScaleY = sCanvas.height / boxHeight;

  // 1. Render crisp geometry around (0, 0) center of offscreen buffer
  sCtx.setTransform(1, 0, 0, 1, 0, 0);
  sCtx.clearRect(0, 0, sCanvas.width, sCanvas.height);
  sCtx.save();
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = 'high';
  sCtx.translate(sCanvas.width * 0.5, sCanvas.height * 0.5);
  sCtx.scale(actualScaleX, actualScaleY);
  drawCrisp(sCtx);
  sCtx.restore();

  const clampedBloom = Math.min(1.6, bloomStrength);
  const canFilter = checkCanvasFilterSupport(bCtx);

  targetCtx.save();
  const hw = boxWidth * 0.5;
  const hh = boxHeight * 0.5;

  // 2. Pass 1: Tight vibrant inner neon halo (additive 'lighter')
  bCtx.setTransform(1, 0, 0, 1, 0, 0);
  bCtx.clearRect(0, 0, bCanvas.width, bCanvas.height);
  if (canFilter) {
    const r1 = Math.max(2, Math.round(4.5 * downScale * destScale * 1.4));
    bCtx.filter = `blur(${r1}px)`;
  }
  bCtx.drawImage(sCanvas, 0, 0, bCanvas.width, bCanvas.height);
  if (canFilter) bCtx.filter = 'none';

  targetCtx.globalCompositeOperation = 'lighter';
  targetCtx.globalAlpha = Math.min(0.85, baseOpacity * clampedBloom * 0.58);
  targetCtx.drawImage(bCanvas, -hw, -hh, boxWidth, boxHeight);

  // 3. Pass 2: Wide atmospheric bloom (skipped in Low preview mode for extra mobile headroom)
  if (qualityScale >= 0.64 && clampedBloom > 0.14) {
    bCtx.clearRect(0, 0, bCanvas.width, bCanvas.height);
    if (canFilter) {
      const r2 = Math.max(4, Math.round(13 * downScale * destScale * 1.35));
      bCtx.filter = `blur(${r2}px)`;
    }
    bCtx.drawImage(sCanvas, 0, 0, bCanvas.width, bCanvas.height);
    if (canFilter) bCtx.filter = 'none';

    targetCtx.globalAlpha = Math.min(0.55, baseOpacity * clampedBloom * 0.34);
    targetCtx.drawImage(bCanvas, -hw, -hh, boxWidth, boxHeight);
  }

  // 4. Pass 3: Crisp full-resolution vector foreground
  targetCtx.globalCompositeOperation = blendMode;
  targetCtx.globalAlpha = baseOpacity;
  targetCtx.drawImage(sCanvas, -hw, -hh, boxWidth, boxHeight);
  targetCtx.restore();
}
