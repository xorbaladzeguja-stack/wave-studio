import type { GlobalEffects, Layer, LayerType } from '../types/visualizer';
import type { AudioAnalysis } from '../utils/audioAnalyzer';
import { auroraWaveEffect } from './auroraWave';
import { atmosphereEffect } from './atmosphere';
import { bassShakeZoomEffect } from './bassShakeZoom';
import { chromaticSplitEffect } from './chromaticSplit';
import { circularRingEffect } from './circularRing';
import { geometricMandalaEffect } from './geometricMandala';
import { glitchScanlinesEffect } from './glitchScanlines';
import { ledMatrixEffect } from './ledMatrix';
import { liquidBlobEffect } from './liquidBlob';
import { metaballBlobsEffect } from './metaballBlobs';
import { mirroredBarsEffect } from './mirroredBars';
import { neonTunnelEffect } from './neonTunnel';
import { overlayFilterEffect } from './overlayFilter';
import { particleBurstEffect } from './particleBurst';
import { particleStormEffect } from './particleStorm';
import { shockwavePulseEffect } from './shockwavePulse';
import { terrainWave3DEffect } from './terrainWave3D';
import { tunnel3DEffect } from './tunnel3D';
import type { EffectDefinition } from './types';
import { vocalAuraEffect } from './vocalAura';
import { waveformRibbonEffect } from './waveformRibbon';

export const MODULAR_EFFECTS: EffectDefinition[] = [
  particleStormEffect,
  tunnel3DEffect,
  metaballBlobsEffect,
  auroraWaveEffect,
  geometricMandalaEffect,
  terrainWave3DEffect,
  atmosphereEffect,
  overlayFilterEffect,
  circularRingEffect,
  mirroredBarsEffect,
  particleBurstEffect,
  waveformRibbonEffect,
  shockwavePulseEffect,
  vocalAuraEffect,
  bassShakeZoomEffect,
  chromaticSplitEffect,
  neonTunnelEffect,
  liquidBlobEffect,
  glitchScanlinesEffect,
  ledMatrixEffect,
];

const REGISTRY_MAP = new Map<LayerType, EffectDefinition>(
  MODULAR_EFFECTS.map((def) => [def.type, def])
);

export function getModularEffect(type: LayerType): EffectDefinition | undefined {
  return REGISTRY_MAP.get(type);
}

export function isModularEffect(type: LayerType): boolean {
  return REGISTRY_MAP.has(type);
}

const PREVIEW_FD = new Uint8Array(256);
const PREVIEW_TD = new Uint8Array(256);
const PREVIEW_FX: GlobalEffects = {
  glow: 0.5,
  shake: 0,
  hue: 0,
  vig: 0,
  flash: 0,
};

const PREVIEW_ANALYSIS: AudioAnalysis = {
  fd: PREVIEW_FD,
  td: PREVIEW_TD,
  sampleRate: 48000,
  fftSize: 2048,
  dt: 0.038,
  subBass: 0.65,
  bass: 0.72,
  lowMid: 0.55,
  mid: 0.58,
  highMid: 0.45,
  treble: 0.35,
  vocal: 0.64,
  rms: 0.45,
  peak: 0.78,
  smoothEnergy: 0.62,
  agcMultiplier: 1,
  spectralFlux: 0.4,
  kick: false,
  beatPulse: 0.65,
  bpm: 124,
  beatConfidence: 0.9,
  dominantFreq: 320,
  melodyEnergy: 0.65,
  melodyHue: 195,
};

export function populatePreviewAudioArrays(
  fd: Uint8Array,
  td: Uint8Array,
  t: number
): void {
  for (let i = 0; i < fd.length; i++) {
    const u = i / fd.length;
    const wave = 0.5 + 0.42 * Math.sin(u * 14 - t * 3.4) * Math.cos(u * 6 + t * 2.1);
    fd[i] = Math.max(20, Math.min(255, Math.round(wave * (1 - u * 0.45) * 230)));
  }
  for (let i = 0; i < td.length; i++) {
    const u = i / td.length;
    td[i] = Math.round(128 + 68 * Math.sin(u * Math.PI * 4 - t * 5));
  }
}

/**
 * Renders a live animated mini-preview of any modular effect onto a small thumbnail canvas.
 */
export function renderEffectThumbnail(
  ctx: CanvasRenderingContext2D,
  def: EffectDefinition,
  W: number,
  H: number,
  t: number
): void {
  // Synthesize lively demo spectrum for the thumbnail animation
  populatePreviewAudioArrays(PREVIEW_FD, PREVIEW_TD, t);
  const beatCycle = (t * 2) % 1;
  PREVIEW_ANALYSIS.kick = beatCycle < 0.08;
  PREVIEW_ANALYSIS.beatPulse = Math.max(0.15, 1 - beatCycle * 1.15);
  PREVIEW_ANALYSIS.bass = 0.45 + 0.35 * Math.sin(t * 4);
  PREVIEW_ANALYSIS.vocal = 0.4 + 0.35 * Math.cos(t * 2.5);
  PREVIEW_ANALYSIS.melodyHue = (t * 48) % 360;

  ctx.save();
  ctx.fillStyle = '#070710';
  ctx.fillRect(0, 0, W, H);

  // Post-effects operate on existing canvas pixels, so draw a crisp sample motif first
  if (def.isPostEffect) {
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, Math.min(W, H) * 0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ff2d75';
    for (let i = 0; i < 9; i++) {
      const bh = (0.25 + 0.55 * Math.abs(Math.sin(t * 3 + i * 0.6))) * H * 0.5;
      ctx.fillRect(W * 0.2 + i * (W * 0.068), H / 2 - bh / 2, W * 0.04, bh);
    }
  }

  const fakeLayer: Layer = {
    id: -100 - MODULAR_EFFECTS.indexOf(def),
    type: def.type,
    vis: true,
    kf: [],
    x: 0.5,
    y: 0.5,
    w: 0.9,
    h: 0.84,
    rot: 0,
    op: 1,
    s: 1,
    sens: 1.05,
    color: '#00f0ff',
    color2: '#ff2d75',
    blend: 'source-over',
    text: '',
    size: 24,
    glow: 0.75,
    beatPulse: 0.5,
    mode: 'out',
    spin: 0.7,
    ring: 4,
    beatZoom: 0.9,
    bgMode: 'solid',
    gradAngle: 135,
    blur: 0,
    dim: 0,
    shake: 0,
    zoom: 0,
    ...def.defaultProps,
  };

  if (!def.isPostEffect) {
    ctx.translate(W / 2, H / 2);
    ctx.globalCompositeOperation = fakeLayer.blend || 'source-over';
  }

  def.render({
    ctx,
    layer: fakeLayer,
    W,
    H,
    w: W * fakeLayer.w,
    h: H * fakeLayer.h,
    t,
    opacity: 1,
    resScale: Math.min(W, H) / 140,
    qualityScale: 0.8,
    analysis: PREVIEW_ANALYSIS,
    fx: PREVIEW_FX,
  });

  ctx.restore();
}
