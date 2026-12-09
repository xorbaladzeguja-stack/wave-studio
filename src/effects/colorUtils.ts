import type { ColorMode, EffectPaletteId, Layer } from '../types/visualizer';
import { getSourceEnergy } from '../utils/audioAnalyzer';
import type { EffectRenderContext, ResolvedEffectParams } from './types';

export const EFFECT_PALETTE = [
  '#00f0ff',
  '#ff2d75',
  '#8b5cf6',
  '#ffd166',
  '#06d6a0',
  '#38bdf8',
  '#f43f5e',
];

export const EFFECT_PALETTE_LIBRARY: Record<
  Exclude<EffectPaletteId, 'custom'>,
  { label: string; colors: string[] }
> = {
  neon: {
    label: 'Neon',
    colors: ['#00f0ff', '#ff2d75', '#8b5cf6', '#38bdf8'],
  },
  sunset: {
    label: 'Sunset',
    colors: ['#ff6b35', '#ff2d75', '#ffd166', '#9b2226'],
  },
  georgianFolk: {
    label: 'ქართული (Folk)',
    colors: ['#ffd166', '#d4a359', '#9e2a2b', '#e07a5f'],
  },
  ice: {
    label: 'Ice',
    colors: ['#e0f2fe', '#38bdf8', '#0284c7', '#a5f3fc'],
  },
  fire: {
    label: 'Fire',
    colors: ['#fff3b0', '#ffb703', '#fb5607', '#d00000'],
  },
  aurora: {
    label: 'Aurora',
    colors: ['#00f5d4', '#00bbf9', '#9b5de5', '#f15bb5'],
  },
};

const TAU = Math.PI * 2;

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 240,
      parseInt(clean[2] + clean[2], 16) || 255,
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 240,
      parseInt(clean.slice(4, 6), 16) || 255,
    ];
  }
  return [0, 240, 255];
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgbTuple(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return [h, s * 100, l * 100];
}

export function hslToCss(h: number, s = 92, l = 58, alpha = 1): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, Math.round(s)));
  const lig = Math.max(4, Math.min(96, Math.round(l)));
  return alpha >= 1
    ? `hsl(${Math.round(hue)}, ${sat}%, ${lig}%)`
    : `hsla(${Math.round(hue)}, ${sat}%, ${lig}%, ${alpha.toFixed(3)})`;
}

/**
 * Mixes two hex colors smoothly in sRGB space and returns an hsl/rgba CSS color.
 */
export function mixHexColors(hexA: string, hexB: string, t: number, alpha = 1): string {
  const f = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = hexToRgbTuple(hexA);
  const [r2, g2, b2] = hexToRgbTuple(hexB);
  const r = Math.round(r1 + (r2 - r1) * f);
  const g = Math.round(g1 + (g2 - g1) * f);
  const b = Math.round(b1 + (b2 - b1) * f);
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
}

/**
 * Applies temporal hue drift & background-aware contrast boost to a hex color.
 */
export function adjustHexColor(
  hex: string,
  hueDriftDeg: number,
  bgContrast: number,
  bgLuminance: number,
  alpha = 1
): string {
  if (Math.abs(hueDriftDeg) < 0.5 && bgContrast <= 0.01 && alpha >= 1) {
    return hex;
  }
  const [r, g, b] = hexToRgbTuple(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  let nextL = l;
  let nextS = s;

  if (bgContrast > 0.01) {
    if (bgLuminance < 0.35) {
      // Dark/moody background: lift deep colors cleanly so they shine against dark backdrops
      const minL = 46 + bgContrast * 18;
      if (nextL < minL) nextL = nextL + (minL - nextL) * bgContrast;
      nextS = Math.min(100, nextS + bgContrast * 10);
    } else {
      // Bright background (e.g. bright chroma green or snow slide): enrich saturation & contrast
      nextL = nextL > 72 ? nextL - (nextL - 54) * bgContrast * 0.65 : nextL;
      nextS = Math.min(100, nextS + bgContrast * 14);
    }
  }

  return hslToCss(h + hueDriftDeg, nextS, nextL, alpha);
}

/**
 * Resolves standard slider/audio parameters cleanly from a Layer + AudioAnalysis,
 * incorporating Auto-Gain (AGC), configurable attack/release, bloom, and deltaTime.
 */
export function resolveEffectParams(rc: EffectRenderContext): ResolvedEffectParams {
  const { layer, analysis } = rc;
  const sens = layer.sens ?? 1;
  const smoothness = Math.max(0, Math.min(0.95, layer.smoothness ?? 0.55));
  const attack = Math.max(0.1, Math.min(1, layer.attack ?? 0.72));
  const release = Math.max(0.05, Math.min(0.95, layer.release ?? 0.28));
  const intensity = layer.intensity ?? 1;
  const speed = layer.spin ?? 0.5;
  const glow = Math.max(0, (layer.glow ?? 0.65) + (rc.fx.glow ?? 0) * 0.45);
  const bloomIntensity = Math.max(0, (layer.bloomIntensity ?? layer.glow ?? 0.75) + (rc.fx.glow ?? 0) * 0.35);
  const hueDrift = Math.max(0, layer.hueDrift ?? 0);
  const bgContrast = Math.max(0, Math.min(1, layer.bgContrast ?? 0.35));
  const audioSource = layer.audioSource || 'full';
  const colorMode = layer.colorMode || 'gradient';
  const agc = 0.35 + 0.65 * (analysis.agcMultiplier || 1);
  const dt = analysis.dt || 1 / 60;

  const rawSource = getSourceEnergy(analysis, audioSource);
  // Blend between punchy raw source & smooth envelope based on smoothness slider
  const blended = rawSource * (1 - smoothness * 0.52) + analysis.smoothEnergy * (smoothness * 0.52);
  const energy = Math.min(1.65, blended * agc * sens * (0.58 + intensity * 0.5));
  const kickPulse = Math.min(1.55, analysis.beatPulse * Math.min(1.5, agc) * sens * intensity);

  return {
    sens,
    smoothness,
    attack,
    release,
    intensity,
    speed,
    glow,
    bloomIntensity,
    hueDrift,
    bgContrast,
    audioSource,
    colorMode,
    energy,
    rawEnergy: rawSource * agc,
    kickPulse,
    agc,
    dt,
  };
}

/**
 * Resolves primary & secondary colors respecting solid / gradient / curated palette / auto modes,
 * plus slow temporal hue drift and contrast adaptation against background luminance.
 */
export function resolveEffectColors(
  layer: Layer,
  rc: EffectRenderContext,
  indexFrac = 0
): { primary: string; secondary: string } {
  const mode: ColorMode = layer.colorMode || 'gradient';
  const paletteId = layer.paletteId || 'custom';
  const { t, analysis } = rc;
  const hueDriftDeg = (layer.hueDrift ?? 0) * t * 18;
  const bgContrast = Math.max(0, Math.min(1, layer.bgContrast ?? 0.35));
  const bgLum = rc.bgLuminance ?? 0.06;

  if (mode === 'solid') {
    const c = adjustHexColor(layer.color || '#00f0ff', hueDriftDeg, bgContrast, bgLum);
    return { primary: c, secondary: c };
  }

  if (mode === 'palette') {
    const palColors =
      paletteId !== 'custom' && EFFECT_PALETTE_LIBRARY[paletteId]
        ? EFFECT_PALETTE_LIBRARY[paletteId].colors
        : EFFECT_PALETTE;
    const len = palColors.length;
    const idxFloat = ((indexFrac * len + t * 0.38) % len + len) % len;
    const i0 = Math.floor(idxFloat);
    const i1 = (i0 + 1) % len;
    return {
      primary: adjustHexColor(palColors[i0], hueDriftDeg, bgContrast, bgLum),
      secondary: adjustHexColor(palColors[i1], hueDriftDeg, bgContrast, bgLum),
    };
  }

  if (mode === 'auto') {
    // Dominant melody pitch shifts base hue; vocal energy shifts secondary harmonic hue
    const pal =
      paletteId !== 'custom' && EFFECT_PALETTE_LIBRARY[paletteId]
        ? EFFECT_PALETTE_LIBRARY[paletteId].colors
        : null;
    if (pal) {
      const shift = (analysis.melodyHue / 360 + indexFrac + analysis.vocal * 0.25 + t * (layer.hueDrift ?? 0) * 0.08) % 1;
      const pos = ((shift * pal.length) % pal.length + pal.length) % pal.length;
      const i0 = Math.floor(pos);
      const i1 = (i0 + 1) % pal.length;
      const pMix = mixHexColors(pal[i0], pal[i1], pos - i0);
      const sMix = pal[(i0 + 2) % pal.length];
      return {
        primary: pMix,
        secondary: adjustHexColor(sMix, hueDriftDeg * 0.4, bgContrast, bgLum),
      };
    }

    const baseHue = (analysis.melodyHue + hueDriftDeg + indexFrac * 90 + analysis.vocal * 40) % 360;
    const secHue = (baseHue + 65 + analysis.treble * 55) % 360;
    const lBoost = bgLum < 0.35 ? 60 + bgContrast * 6 : 54;
    return {
      primary: hslToCss(baseHue, 96, lBoost),
      secondary: hslToCss(secHue, 96, Math.max(48, lBoost - 3)),
    };
  }

  const c1 =
    paletteId !== 'custom' && EFFECT_PALETTE_LIBRARY[paletteId]
      ? EFFECT_PALETTE_LIBRARY[paletteId].colors[0]
      : layer.color || '#00f0ff';
  const c2 =
    paletteId !== 'custom' && EFFECT_PALETTE_LIBRARY[paletteId]
      ? EFFECT_PALETTE_LIBRARY[paletteId].colors[1]
      : layer.color2 || '#ff2d75';

  return {
    primary: adjustHexColor(c1, hueDriftDeg, bgContrast, bgLum),
    secondary: adjustHexColor(c2, hueDriftDeg, bgContrast, bgLum),
  };
}

/**
 * Creates a directional CanvasGradient respecting ColorMode, curated palettes & hue drift.
 */
export function createEffectGradient(
  rc: EffectRenderContext,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): CanvasGradient {
  const { ctx, layer } = rc;
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  const c0 = resolveEffectColors(layer, rc, 0);
  const c1 = resolveEffectColors(layer, rc, 0.35);
  const c2 = resolveEffectColors(layer, rc, 0.7);
  g.addColorStop(0, c0.primary);
  if (layer.colorMode === 'palette' || layer.colorMode === 'auto' || (layer.paletteId && layer.paletteId !== 'custom')) {
    g.addColorStop(0.5, c1.primary);
    g.addColorStop(1, c2.secondary);
  } else {
    g.addColorStop(1, c0.secondary);
  }
  return g;
}

/**
 * Shared reusable offscreen buffer canvas for zero-allocation post-effects
 * (Bass Shake+Zoom, Chromatic Split, Glitch/Scanlines).
 */
let sharedPostCanvas: HTMLCanvasElement | null = null;
let sharedPostCtx: CanvasRenderingContext2D | null = null;

export function captureCanvasToPostBuffer(
  sourceCanvas: HTMLCanvasElement
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const cw = sourceCanvas.width;
  const ch = sourceCanvas.height;
  if (cw < 4 || ch < 4) return null;

  if (!sharedPostCanvas) {
    sharedPostCanvas = document.createElement('canvas');
    sharedPostCtx = sharedPostCanvas.getContext('2d');
  }
  if (!sharedPostCtx) return null;

  if (sharedPostCanvas.width !== cw || sharedPostCanvas.height !== ch) {
    sharedPostCanvas.width = cw;
    sharedPostCanvas.height = ch;
  }

  sharedPostCtx.clearRect(0, 0, cw, ch);
  sharedPostCtx.drawImage(sourceCanvas, 0, 0);
  return { canvas: sharedPostCanvas, ctx: sharedPostCtx };
}

export { TAU };
