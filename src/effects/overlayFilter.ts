import type { LutPreset, OverlayFilterConfig } from '../types/visualizer';
import { captureCanvasToPostBuffer, hexToRgbTuple, resolveEffectParams } from './colorUtils';
import type { EffectDefinition } from './types';

export const LUT_PRESET_OPTIONS: { key: LutPreset; label: string }[] = [
  { key: 'none', label: 'ორიგინალი' },
  { key: 'warmFolk', label: 'Warm Folk' },
  { key: 'coldNight', label: 'Cold Night' },
  { key: 'retro', label: 'Retro' },
];

export function createDefaultOverlayFilterConfig(
  overrides: Partial<OverlayFilterConfig> = {}
): OverlayFilterConfig {
  return {
    lut: 'none',
    temperature: 0,
    contrast: 1,
    saturation: 1,
    bloom: 0.22,
    vignette: 0.35,
    grain: 0.12,
    chromatic: 0,
    blur: 0,
    glitch: 0,
    scanlines: 0,
    chromaticOnBeat: true,
    glitchOnBeat: true,
    scanlinesOnBeat: false,
    blurOnBeat: false,
    ...overrides,
  };
}

let overlayGrainTile: HTMLCanvasElement | null = null;
const overlayGrainPatterns = new WeakMap<CanvasRenderingContext2D, CanvasPattern | null>();

function getOverlayGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (overlayGrainPatterns.has(ctx)) return overlayGrainPatterns.get(ctx) ?? null;
  if (!overlayGrainTile) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const gctx = c.getContext('2d');
    if (gctx) {
      const imgData = gctx.createImageData(128, 128);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = Math.floor(Math.random() * 255);
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 52;
      }
      gctx.putImageData(imgData, 0, 0);
    }
    overlayGrainTile = c;
  }
  const pat = ctx.createPattern(overlayGrainTile, 'repeat');
  overlayGrainPatterns.set(ctx, pat);
  return pat;
}

export interface SharedPostFilterOptions {
  lut: LutPreset;
  temperature: number;
  contrast: number;
  saturation: number;
  bloom: number;
  vignette: number;
  grain: number;
  chromatic: number;
  blur: number;
  glitch: number;
  scanlines: number;
  chromaticOnBeat: boolean;
  glitchOnBeat: boolean;
  scanlinesOnBeat: boolean;
  blurOnBeat: boolean;
  tintColor?: string;
}

/**
 * Applies full post-processing stack directly onto current canvas pixels
 * (used by both the stackable 'overlay' Layer Type and Global Effects LUT/Filters).
 */
export function applyPostFilterPass(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  opts: SharedPostFilterOptions,
  opacity: number,
  bass: number,
  beatPulse: number,
  isKick: boolean,
  intensity = 1
): void {
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  if (cw < 4 || ch < 4 || opacity <= 0.005) return;

  const beatGate = isKick ? 1 : beatPulse;

  // Effective values respecting "ბიტზე ჩართვა" (on-beat trigger toggles)
  const effBlur = opts.blurOnBeat ? opts.blur * beatGate : opts.blur;
  const effChromatic = opts.chromaticOnBeat ? opts.chromatic * beatGate : opts.chromatic;
  const effGlitch = opts.glitchOnBeat ? (beatGate > 0.35 ? opts.glitch * beatGate : 0) : opts.glitch;
  const effScanlines = opts.scanlinesOnBeat ? opts.scanlines * (0.15 + beatGate * 0.85) : opts.scanlines;

  // 1. Color Correction + LUT Base Filter (Saturation, Contrast, Blur)
  let lutSat = opts.saturation;
  let lutCon = opts.contrast;
  let lutSepia = 0;
  let lutHue = 0;

  if (opts.lut === 'warmFolk') {
    lutSepia = 0.24;
    lutSat *= 1.12;
    lutCon *= 1.08;
  } else if (opts.lut === 'coldNight') {
    lutSat *= 0.92;
    lutCon *= 1.14;
    lutHue = -12;
  } else if (opts.lut === 'retro') {
    lutSepia = 0.18;
    lutSat *= 1.24;
    lutCon *= 1.12;
    lutHue = 8;
  }

  const filterParts: string[] = [];
  if (Math.abs(lutSat - 1) > 0.015) filterParts.push(`saturate(${lutSat.toFixed(2)})`);
  if (Math.abs(lutCon - 1) > 0.015) filterParts.push(`contrast(${lutCon.toFixed(2)})`);
  if (lutSepia > 0.01) filterParts.push(`sepia(${lutSepia.toFixed(2)})`);
  if (Math.abs(lutHue) > 0.5) filterParts.push(`hue-rotate(${lutHue}deg)`);
  if (effBlur > 0.01) {
    const px = Math.min(18, effBlur * 14 * intensity * (W / 1280));
    if (px >= 0.4) filterParts.push(`blur(${px.toFixed(1)}px)`);
  }

  const needsBufferSnap =
    filterParts.length > 0 || effChromatic > 0.01 || effGlitch > 0.01 || opts.bloom > 0.01;
  const snap = needsBufferSnap ? captureCanvasToPostBuffer(ctx.canvas) : null;

  if (snap && filterParts.length > 0) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = opacity;
    ctx.filter = filterParts.join(' ');
    ctx.drawImage(snap.canvas, 0, 0, cw, ch);
    ctx.filter = 'none';
    ctx.restore();
  }

  // 2. LUT Color Grading Overlay & Color Temperature (Warm / Cool)
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  if (opts.lut === 'warmFolk') {
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = Math.min(0.45, 0.34 * opacity);
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, '#ffd08a');
    g.addColorStop(1, '#5c1f1a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
  } else if (opts.lut === 'coldNight') {
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = Math.min(0.5, 0.38 * opacity);
    const g = ctx.createLinearGradient(0, 0, cw, ch);
    g.addColorStop(0, '#0a2540');
    g.addColorStop(1, '#1ecbe1');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
  } else if (opts.lut === 'retro') {
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(0.32, 0.2 * opacity);
    const g = ctx.createLinearGradient(0, 0, cw, ch);
    g.addColorStop(0, '#4c1d95');
    g.addColorStop(0.5, '#db2777');
    g.addColorStop(1, '#0891b2');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
  }

  if (Math.abs(opts.temperature) > 1) {
    const tempRatio = Math.min(1, Math.abs(opts.temperature) / 100);
    ctx.globalCompositeOperation = opts.temperature > 0 ? 'soft-light' : 'color';
    ctx.globalAlpha = tempRatio * 0.28 * opacity;
    ctx.fillStyle = opts.temperature > 0 ? '#ff9e44' : '#38bdf8';
    ctx.fillRect(0, 0, cw, ch);
  }

  // 3. Soft Bloom / Highlight Glow
  if (snap && opts.bloom > 0.01) {
    const bloomPower = Math.min(1, opts.bloom * (0.75 + bass * 0.45) * intensity);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(0.55, bloomPower * 0.42 * opacity);
    ctx.filter = `blur(${Math.max(4, Math.round(14 * (cw / 1280)))}px) brightness(1.18)`;
    ctx.drawImage(snap.canvas, 0, 0, cw, ch);
    ctx.filter = 'none';
  }

  // 4. Chromatic Aberration (steady or beat-triggered)
  if (snap && effChromatic > 0.01) {
    const shift = Math.round((2 + effChromatic * 16) * intensity * (cw / 1280));
    if (shift >= 1) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.36, (0.1 + effChromatic * 0.26) * opacity);
      ctx.drawImage(snap.canvas, -shift, 0, cw, ch);
      ctx.drawImage(snap.canvas, shift, 0, cw, ch);
    }
  }

  // 5. Glitch Slice Displacement (steady or beat-triggered)
  if (snap && effGlitch > 0.01) {
    const slices = Math.max(2, Math.floor(2 + effGlitch * 8 * intensity));
    const maxShift = (10 + effGlitch * 42) * intensity * (cw / 1280);
    const [tr, tg, tb] = hexToRgbTuple(opts.tintColor || '#00f0ff');
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < slices; i++) {
      const sy = Math.floor(Math.random() * ch * 0.92);
      const sh = Math.max(4, Math.floor((6 + Math.random() * 28) * (ch / 720)));
      const dx = (Math.random() - 0.5) * 2 * maxShift;
      ctx.globalAlpha = opacity;
      ctx.drawImage(snap.canvas, 0, sy, cw, Math.min(sh, ch - sy), dx, sy, cw, Math.min(sh, ch - sy));
      if (i % 2 === 0) {
        ctx.globalAlpha = 0.2 * opacity;
        ctx.fillStyle = i % 4 === 0 ? `rgb(${tr},${tg},${tb})` : '#ff2d75';
        ctx.fillRect(0, sy, cw, Math.max(2, sh * 0.28));
      }
    }
  }

  // 6. Scanlines
  if (effScanlines > 0.008) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = Math.min(0.55, effScanlines * 0.55 * opacity);
    ctx.fillStyle = '#000000';
    const step = Math.max(4, Math.round(5 * (ch / 720)));
    for (let y = 0; y < ch; y += step) {
      ctx.fillRect(0, y, cw, Math.max(1, Math.floor(step * 0.35)));
    }
  }

  // 7. Vignette
  if (opts.vignette > 0.008) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = opacity;
    const g = ctx.createRadialGradient(cw / 2, ch / 2, ch * 0.34, cw / 2, ch / 2, ch * 0.94);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${Math.min(0.95, opts.vignette)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
  }

  // 8. Film Grain
  if (opts.grain > 0.008) {
    const pat = getOverlayGrainPattern(ctx);
    if (pat) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(0.55, opts.grain * 0.55 * opacity);
      const ox = Math.floor(Math.random() * 128);
      const oy = Math.floor(Math.random() * 128);
      ctx.translate(-ox, -oy);
      ctx.fillStyle = pat;
      ctx.fillRect(ox, oy, cw, ch);
    }
  }

  ctx.restore();
}

/**
 * Point 2: Stackable "Overlay" Filter Layer
 * Can be placed at any z-order in the Layer Stack (re-orderable up/down)
 * to apply Film Grain, Vignette, Bloom, Color Correction, LUTs, and Beat-Triggered FX.
 */
export const overlayFilterEffect: EffectDefinition = {
  type: 'overlay',
  label: 'ფილტრი / Overlay',
  shortDesc: 'LUT, ფერის კორექცია, Grain, Vignette, Bloom და ბიტ-გლიჩი',
  category: 'post',
  isPostEffect: true,
  defaultProps: {
    w: 1,
    h: 1,
    op: 1,
    color: '#00f0ff',
    color2: '#ff2d75',
    audioSource: 'bass',
    smoothness: 0.4,
    intensity: 1,
    blend: 'source-over',
    overlay: createDefaultOverlayFilterConfig(),
  },
  render: (rc) => {
    const { ctx, layer, W, H, opacity, analysis } = rc;
    const cfg = layer.overlay || createDefaultOverlayFilterConfig();
    const params = resolveEffectParams(rc);

    applyPostFilterPass(
      ctx,
      W,
      H,
      {
        ...cfg,
        tintColor: layer.color || '#00f0ff',
      },
      opacity,
      analysis.bass * params.sens,
      params.kickPulse,
      analysis.kick,
      params.intensity
    );
  },
};
