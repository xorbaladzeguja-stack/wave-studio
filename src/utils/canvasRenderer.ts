import { getRelativeLuminance } from '../effects/colorUtils';
import { applyPostFilterPass } from '../effects/overlayFilter';
import { getModularEffect } from '../effects/registry';
import type {
  CanvasHitRegions,
  GlobalEffects,
  Keyframe,
  Layer,
} from '../types/visualizer';
import { AudioAnalyzer, type AudioAnalysis, sampleFreq } from './audioAnalyzer';
import { drawLyricsLayer } from './lyricsEngine';
import { drawSlideshowBackground, resolveSlideshowFrame } from './slideshowEngine';

const TAU = Math.PI * 2;
const KEY_PROPS: Array<keyof Omit<Keyframe, 't'>> = ['x', 'y', 'op', 'rot', 's'];
const defaultAnalyzer = new AudioAnalyzer();

export interface PlaybackOverlayState {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  outHits?: CanvasHitRegions;
  analyzer?: AudioAnalyzer;
  qualityScale?: number;
  sampleRate?: number;
  fftSize?: number;
}

interface HeartPoint {
  x: number;
  y: number;
  nx: number;
  ny: number;
  lenScale: number;
}

const HEART_POINTS: HeartPoint[] = (() => {
  const RAW_N = 720;
  const raw: { x: number; y: number; s: number }[] = [];
  let totalLen = 0;
  for (let i = 0; i <= RAW_N; i++) {
    const u = (i / RAW_N) * TAU;
    const sinU = Math.sin(u);
    const x = (16 * sinU * sinU * sinU) / 17;
    const y =
      (-(13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u)) - 2) /
      17;
    if (i > 0) {
      const prev = raw[i - 1];
      totalLen += Math.hypot(x - prev.x, y - prev.y);
    }
    raw.push({ x, y, s: totalLen });
  }

  const N = 120;
  const resampled: { x: number; y: number }[] = [];
  let cursor = 0;
  for (let i = 0; i < N; i++) {
    const target = (i / N) * totalLen;
    while (cursor < RAW_N - 1 && raw[cursor + 1].s < target) {
      cursor++;
    }
    const a = raw[cursor];
    const b = raw[cursor + 1];
    const span = b.s - a.s || 1;
    const f = Math.max(0, Math.min(1, (target - a.s) / span));
    resampled.push({
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
    });
  }

  // Raw tangent normals
  const rawNormals = resampled.map((pt, i) => {
    const prev = resampled[(i - 1 + N) % N];
    const next = resampled[(i + 1) % N];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    return { nx: ty / len, ny: -tx / len };
  });

  // Smooth normals with radial fallback near concave top cleft and sharp bottom tip
  // so adjacent spectrum rays never cross paths or tangle.
  return resampled.map((pt, i) => {
    let snx = 0;
    let sny = 0;
    for (let k = -3; k <= 3; k++) {
      const idx = (i + k + N) % N;
      const weight = k === 0 ? 4 : 4 - Math.abs(k);
      snx += rawNormals[idx].nx * weight;
      sny += rawNormals[idx].ny * weight;
    }
    const snLen = Math.hypot(snx, sny) || 1;
    snx /= snLen;
    sny /= snLen;

    // Outward radial direction from heart visual center (0, 0.08)
    const rxRaw = pt.x;
    const ryRaw = pt.y - 0.08;
    const rLen = Math.hypot(rxRaw, ryRaw) || 1;
    const rx = rxRaw / rLen;
    const ry = ryRaw / rLen;

    // Detect concave top cleft (y < 0 near x = 0) and sharp bottom tip (y > 0.6)
    const cleftWeight = pt.y < 0 ? Math.exp(-(pt.x * pt.x) / 0.1) : 0;
    const tipWeight = Math.max(0, (pt.y - 0.58) / 0.32);

    // Blend surface normal with outward radial vector; push cleft upward cleanly
    const radialBlend = Math.min(0.92, 0.25 + cleftWeight * 0.68 + tipWeight * 0.55);
    let bx = snx * (1 - radialBlend) + rx * radialBlend;
    let by = sny * (1 - radialBlend) + (ry * (1 - cleftWeight * 0.5) - cleftWeight * 0.5) * radialBlend;
    const bLen = Math.hypot(bx, by) || 1;
    bx /= bLen;
    by /= bLen;

    // Gently taper bar amplitude inside the tight concave cleft & sharp tip
    const lenScale = Math.max(0.32, 1 - cleftWeight * 0.62 - tipWeight * 0.25);

    return {
      x: pt.x,
      y: pt.y,
      nx: bx,
      ny: by,
      lenScale,
    };
  });
})();

const HEART_BAR_STEP = 2;
const HEART_BAR_COUNT = Math.floor(HEART_POINTS.length / HEART_BAR_STEP);
const heartBarBufA = new Float32Array(HEART_BAR_COUNT);
const heartBarBufB = new Float32Array(HEART_BAR_COUNT);

let grainTile: HTMLCanvasElement | null = null;
let scanlineTile: HTMLCanvasElement | null = null;
let warpBuffer: HTMLCanvasElement | null = null;
let trailCanvas: HTMLCanvasElement | null = null;
let fgBufferCanvas: HTMLCanvasElement | null = null;
let lastTrailT = -1;
const postSmoothMap = new WeakMap<AudioAnalyzer, { bass: number; beat: number; lastT: number }>();

export function resetTrailBuffer(): void {
  if (trailCanvas) {
    trailCanvas.width = 1;
    trailCanvas.height = 1;
  }
  lastTrailT = -1;
}
const grainPatterns = new WeakMap<CanvasRenderingContext2D, CanvasPattern | null>();
const scanlinePatterns = new WeakMap<CanvasRenderingContext2D, CanvasPattern | null>();

function getGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (grainPatterns.has(ctx)) return grainPatterns.get(ctx) ?? null;
  if (!grainTile) {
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
        d[i + 3] = 55;
      }
      gctx.putImageData(imgData, 0, 0);
    }
    grainTile = c;
  }
  const pat = ctx.createPattern(grainTile, 'repeat');
  grainPatterns.set(ctx, pat);
  return pat;
}

function getScanlinePattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (scanlinePatterns.has(ctx)) return scanlinePatterns.get(ctx) ?? null;
  if (!scanlineTile) {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 4;
    const sctx = c.getContext('2d');
    if (sctx) {
      sctx.clearRect(0, 0, 4, 4);
      sctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      sctx.fillRect(0, 2, 4, 2);
    }
    scanlineTile = c;
  }
  const pat = ctx.createPattern(scanlineTile, 'repeat');
  scanlinePatterns.set(ctx, pat);
  return pat;
}

function hexToRgb(hex: string): [number, number, number] {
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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function interpolateProps(layer: Layer, t: number): Omit<Keyframe, 't'> {
  const kf = layer.kf;
  const out: Omit<Keyframe, 't'> = {
    x: layer.x,
    y: layer.y,
    op: layer.op,
    rot: layer.rot,
    s: layer.s,
  };
  if (!kf || !kf.length) return out;
  if (t <= kf[0].t) {
    return { x: kf[0].x, y: kf[0].y, op: kf[0].op, rot: kf[0].rot, s: kf[0].s };
  }
  const last = kf[kf.length - 1];
  if (t >= last.t) {
    return { x: last.x, y: last.y, op: last.op, rot: last.rot, s: last.s };
  }
  for (let i = 0; i < kf.length - 1; i++) {
    const a = kf[i];
    const b = kf[i + 1];
    if (t >= a.t && t < b.t) {
      const f = (t - a.t) / (b.t - a.t);
      for (const prop of KEY_PROPS) {
        out[prop] = a[prop] + (b[prop] - a[prop]) * f;
      }
      break;
    }
  }
  return out;
}

function drawBackgroundLayer(
  ctx: CanvasRenderingContext2D,
  l: Layer,
  W: number,
  H: number,
  t: number,
  bass: number,
  isBeat: boolean,
  isPlaying: boolean,
  op: number,
  baseFilter: string
) {
  const mode = l.bgMode || (l._img?.naturalWidth ? 'image' : 'gradient');

  if (mode === 'slideshow' && l.slideshow && l.slideshow.slides.length > 0) {
    const rendered = drawSlideshowBackground(
      ctx,
      l,
      W,
      H,
      t,
      bass,
      isBeat,
      isPlaying,
      op,
      baseFilter
    );
    if (rendered) return;
  }

  ctx.globalAlpha = op;

  if (mode === 'solid') {
    ctx.fillStyle = l.color;
    ctx.fillRect(-40, -40, W + 80, H + 80);
  } else {
    const angle = ((l.gradAngle ?? 135) * Math.PI) / 180;
    const cx = W / 2;
    const cy = H / 2;
    const len = Math.hypot(W, H) / 2;
    const g = ctx.createLinearGradient(
      cx - Math.cos(angle) * len,
      cy - Math.sin(angle) * len,
      cx + Math.cos(angle) * len,
      cy + Math.sin(angle) * len
    );
    g.addColorStop(0, l.color);
    g.addColorStop(1, l.color2);
    ctx.fillStyle = g;
    ctx.fillRect(-40, -40, W + 80, H + 80);
  }

  if (mode === 'image' && l._img && l._img.complete && l._img.naturalWidth > 0) {
    const im = l._img;
    const baseCover = Math.max(W / im.naturalWidth, H / im.naturalHeight);
    const shakePad = (l.shake || 0) > 0 ? Math.min(0.08, (l.shake || 0) * 0.03) : 0;
    const overscan = 1 + shakePad + bass * 0.06 * (l.zoom ?? 0) * l.sens;
    const f = baseCover * overscan;
    const sk = (l.shake || 0) * bass * 30;
    const dx = (W - im.naturalWidth * f) / 2 + (Math.random() - 0.5) * sk;
    const dy = (H - im.naturalHeight * f) / 2 + (Math.random() - 0.5) * sk;

    if (l.blur > 0) {
      ctx.filter = baseFilter && baseFilter !== 'none' ? `${baseFilter} blur(${l.blur}px)` : `blur(${l.blur}px)`;
    }
    ctx.drawImage(im, dx, dy, im.naturalWidth * f, im.naturalHeight * f);
    ctx.filter = baseFilter;
  } else if (mode !== 'image' && l.shake > 0) {
    ctx.fillStyle = `rgba(255,255,255,${bass * 0.04 * l.shake})`;
    ctx.fillRect(-40, -40, W + 80, H + 80);
  }

  if (l.dim > 0) {
    ctx.fillStyle = `rgba(0,0,0,${l.dim})`;
    ctx.fillRect(-40, -40, W + 80, H + 80);
  }

  if (bass > 0.01 && l.sens > 0) {
    ctx.fillStyle = `rgba(255,255,255,${bass * 0.055 * l.sens})`;
    ctx.fillRect(-40, -40, W + 80, H + 80);
  }
}

function drawLayer(
  ctx: CanvasRenderingContext2D,
  l: Layer,
  t: number,
  bass: number,
  W: number,
  H: number,
  fd: Uint8Array,
  td: Uint8Array,
  fx: GlobalEffects,
  baseFilter: string,
  analysis: AudioAnalysis,
  qualityScale: number,
  bgLuminance: number,
  playback?: PlaybackOverlayState
) {
  const p = interpolateProps(l, t);
  const w = l.w * W;
  const h = l.h * H;
  const resScale = Math.min(W, H) / 720;

  const modularDef = getModularEffect(l.type);
  if (modularDef?.isPostEffect) {
    ctx.save();
    modularDef.render({
      ctx,
      layer: l,
      W,
      H,
      w: w * p.s,
      h: h * p.s,
      t,
      opacity: p.op,
      resScale,
      qualityScale,
      bgLuminance,
      analysis,
      fx,
    });
    ctx.restore();
    return;
  }

  ctx.save();

  if (l.type === 'bg') {
    drawBackgroundLayer(
      ctx,
      l,
      W,
      H,
      t,
      bass,
      analysis.kick,
      Boolean(playback?.isPlaying),
      p.op,
      baseFilter
    );
    ctx.restore();
    return;
  }

  ctx.translate(p.x * W, p.y * H);
  ctx.rotate((p.rot * Math.PI) / 180);
  ctx.scale(p.s, p.s);
  ctx.globalAlpha = p.op;
  ctx.globalCompositeOperation = l.blend || 'source-over';

  if (modularDef) {
    modularDef.render({
      ctx,
      layer: l,
      W,
      H,
      w,
      h,
      t,
      opacity: p.op,
      resScale,
      qualityScale,
      bgLuminance,
      analysis,
      fx,
    });
    ctx.restore();
    return;
  }

  if (
    fx.glow > 0 &&
    l.type !== 'text' &&
    l.type !== 'lyrics' &&
    l.type !== 'logo' &&
    l.type !== 'mountain' &&
    l.type !== 'mountainLines' &&
    l.type !== 'particleSpectrum'
  ) {
    ctx.shadowColor = l.color;
    ctx.shadowBlur = fx.glow * 40 * resScale;
  }

  if (l.type === 'bars') {
    const n = 64;
    const bw = w / n;
    const g = ctx.createLinearGradient(0, h / 2, 0, -h / 2);
    g.addColorStop(0, l.color);
    g.addColorStop(1, l.color2);
    ctx.fillStyle = g;
    for (let i = 0; i < n; i++) {
      const idx = Math.pow(i / n, 1.55) * fd.length * 0.65;
      const v = Math.min(1, sampleFreq(fd, idx) * l.sens);
      const bh = Math.max(5 * resScale, v * h);
      const pad = Math.max(1.5, bw * 0.14);
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(-w / 2 + i * bw + pad, h / 2 - bh, Math.max(2, bw - pad * 2), bh, 4 * resScale);
      } else {
        ctx.rect(-w / 2 + i * bw + pad, h / 2 - bh, Math.max(2, bw - pad * 2), bh);
      }
      ctx.fill();
    }
  } else if (l.type === 'equalizer') {
    // Symmetrical vertical equalizer bars expanding upward & downward from center line
    const n = 84;
    const step = w / n;
    const barW = Math.max(2, step * 0.56);
    const maxHalfH = h * 0.5;
    const g = ctx.createLinearGradient(0, -maxHalfH, 0, maxHalfH);
    g.addColorStop(0, l.color2 || l.color);
    g.addColorStop(0.5, l.color);
    g.addColorStop(1, l.color2 || l.color);
    ctx.fillStyle = g;

    for (let i = 0; i < n; i++) {
      const norm = i / (n - 1);
      const idx = Math.pow(norm, 1.35) * fd.length * 0.48;
      const v = Math.min(1, sampleFreq(fd, idx) * l.sens);
      const halfH = Math.max(2 * resScale, v * maxHalfH);
      const bx = -w / 2 + i * step + (step - barW) / 2;
      const radius = Math.min(barW / 2, 3 * resScale);

      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(bx, -halfH, barW, halfH * 2, radius);
      } else {
        ctx.rect(bx, -halfH, barW, halfH * 2);
      }
      ctx.fill();
    }
    ctx.fillRect(-w / 2, -resScale, w, 2 * resScale);
  } else if (l.type === 'mountain' || l.type === 'mountainLines') {
    const leftX = -w / 2;
    const rightX = w / 2;
    const isLines = l.type === 'mountainLines';
    const sampleCount = isLines ? 96 : 240;
    const rawHeights = new Float32Array(sampleCount);

    for (let i = 0; i < sampleCount; i++) {
      const u = i / (sampleCount - 1);
      const leftEnv = smoothstep(0.08, 0.19, u);
      const rightEnv = 1 - smoothstep(0.75, 0.91, u);
      const windowEnv = leftEnv * rightEnv;

      if (windowEnv <= 0.001) {
        rawHeights[i] = 0;
        continue;
      }

      const fNorm = Math.max(0, Math.min(1, (u - 0.09) / 0.8));
      const binFloat = 2 + Math.pow(fNorm, 1.45) * (fd.length * 0.42);

      const val = sampleFreq(fd, binFloat);
      const prevBin = sampleFreq(fd, binFloat - 1.5);
      const nextBin = sampleFreq(fd, binFloat + 1.5);
      const ridge = val * 0.66 + prevBin * 0.17 + nextBin * 0.17;

      // Peak higher on left-center (bass & low-mid), taper lower toward right (highs)
      const leftCenterBias = 1.18 - 0.56 * Math.pow(fNorm, 0.85);
      const shapeFactor = Math.min(1.25, Math.pow(ridge * l.sens, 1.08) * leftCenterBias);
      rawHeights[i] = shapeFactor * h * windowEnv;
    }

    const heights = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      const prev = rawHeights[Math.max(0, i - 1)];
      const cur = rawHeights[i];
      const next = rawHeights[Math.min(sampleCount - 1, i + 1)];
      heights[i] = isLines
        ? prev * 0.14 + cur * 0.72 + next * 0.14
        : prev * 0.22 + cur * 0.56 + next * 0.22;
    }

    const mainColor = l.color || '#ffffff';

    if (isLines) {
      // Crisp vertical spectrum lines rising upward from the baseline in the exact mountain silhouette
      const step = w / (sampleCount - 1);
      const lineW = Math.max(2 * resScale, Math.min(5.5 * resScale, step * 0.48));
      ctx.strokeStyle = mainColor;
      ctx.lineWidth = lineW;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < sampleCount; i++) {
        const lineH = heights[i];
        if (lineH > 1.5 * resScale) {
          const lx = leftX + i * step;
          ctx.moveTo(lx, 0);
          ctx.lineTo(lx, -lineH);
        }
      }
      ctx.stroke();
    } else {
      ctx.fillStyle = mainColor;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(leftX, 0);
      for (let i = 0; i < sampleCount; i++) {
        const u = i / (sampleCount - 1);
        ctx.lineTo(leftX + u * w, -heights[i]);
      }
      ctx.lineTo(rightX, 0);
      ctx.closePath();
      ctx.fill();
    }

    // Flat thin horizontal baseline extending cleanly across left & right ends
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = Math.max(2, 2.5 * resScale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(leftX, 0);
    ctx.lineTo(rightX, 0);
    ctx.stroke();

    // Minimalist Player UI beneath the baseline
    if (l.showPlayer !== false) {
      const scaleFactor = Math.min(W, H) / 720;
      const barY = 26 * scaleFactor;
      const barW = w * 0.64;
      const barX = -barW / 2;
      const curT = playback?.currentTime ?? t;
      const dur = playback?.duration ?? 0;
      const progress = dur > 0 ? Math.max(0, Math.min(1, curT / dur)) : 0;
      const dotX = barX + barW * progress;

      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = Math.max(2, 2 * scaleFactor);
      ctx.beginPath();
      ctx.moveTo(barX, barY);
      ctx.lineTo(barX + barW, barY);
      ctx.stroke();

      if (progress > 0.001) {
        ctx.strokeStyle = mainColor;
        ctx.beginPath();
        ctx.moveTo(barX, barY);
        ctx.lineTo(dotX, barY);
        ctx.stroke();
      }

      ctx.fillStyle = mainColor;
      ctx.beginPath();
      ctx.arc(dotX, barY, 5.5 * scaleFactor, 0, TAU);
      ctx.fill();

      const controlsY = barY + 34 * scaleFactor;
      const spacing = 52 * scaleFactor;
      const circleR = 16 * scaleFactor;

      // Center circle outline + Play/Pause icon
      ctx.strokeStyle = mainColor;
      ctx.lineWidth = Math.max(1.8, 2 * scaleFactor);
      ctx.beginPath();
      ctx.arc(0, controlsY, circleR, 0, TAU);
      ctx.stroke();

      ctx.fillStyle = mainColor;
      if (playback?.isPlaying) {
        const bw = 3 * scaleFactor;
        const bh = 11 * scaleFactor;
        const gap = 3.5 * scaleFactor;
        ctx.fillRect(-gap / 2 - bw, controlsY - bh / 2, bw, bh);
        ctx.fillRect(gap / 2, controlsY - bh / 2, bw, bh);
      } else {
        const triH = 11 * scaleFactor;
        const triW = 9.5 * scaleFactor;
        const ox = 1.4 * scaleFactor;
        ctx.beginPath();
        ctx.moveTo(-triW / 2 + ox, controlsY - triH / 2);
        ctx.lineTo(triW / 2 + ox, controlsY);
        ctx.lineTo(-triW / 2 + ox, controlsY + triH / 2);
        ctx.closePath();
        ctx.fill();
      }

      // Rewind <<
      const arrowW = 7.5 * scaleFactor;
      const arrowH = 10 * scaleFactor;
      const rewX = -spacing;
      ctx.beginPath();
      ctx.moveTo(rewX, controlsY - arrowH / 2);
      ctx.lineTo(rewX - arrowW, controlsY);
      ctx.lineTo(rewX, controlsY + arrowH / 2);
      ctx.closePath();
      ctx.moveTo(rewX + arrowW + 1.2 * scaleFactor, controlsY - arrowH / 2);
      ctx.lineTo(rewX + 1.2 * scaleFactor, controlsY);
      ctx.lineTo(rewX + arrowW + 1.2 * scaleFactor, controlsY + arrowH / 2);
      ctx.closePath();
      ctx.fill();

      // Fast-Forward >>
      const fwdX = spacing;
      ctx.beginPath();
      ctx.moveTo(fwdX - arrowW - 1.2 * scaleFactor, controlsY - arrowH / 2);
      ctx.lineTo(fwdX - 1.2 * scaleFactor, controlsY);
      ctx.lineTo(fwdX - arrowW - 1.2 * scaleFactor, controlsY + arrowH / 2);
      ctx.closePath();
      ctx.moveTo(fwdX, controlsY - arrowH / 2);
      ctx.lineTo(fwdX + arrowW, controlsY);
      ctx.lineTo(fwdX, controlsY + arrowH / 2);
      ctx.closePath();
      ctx.fill();

      // Record hit regions in world canvas coordinates when unrotated
      if (playback?.outHits && Math.abs(p.rot) < 1) {
        const worldX = (lx: number) => p.x * W + lx * p.s;
        const worldY = (ly: number) => p.y * H + ly * p.s;
        playback.outHits.progressBar = {
          x: worldX(barX),
          y: worldY(barY - 16 * scaleFactor),
          w: barW * p.s,
          h: 32 * scaleFactor * p.s,
        };
        playback.outHits.playBtn = {
          cx: worldX(0),
          cy: worldY(controlsY),
          r: (circleR + 8 * scaleFactor) * p.s,
        };
        playback.outHits.rewindBtn = {
          cx: worldX(rewX),
          cy: worldY(controlsY),
          r: 20 * scaleFactor * p.s,
        };
        playback.outHits.forwardBtn = {
          cx: worldX(fwdX),
          cy: worldY(controlsY),
          r: 20 * scaleFactor * p.s,
        };
      }
    }
  } else if (l.type === 'wave') {
    const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, l.color);
    g.addColorStop(1, l.color2);
    ctx.strokeStyle = g;
    ctx.lineWidth = 5 * resScale;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let j = 0; j <= 512; j++) {
      const sampleIdx = Math.min(td.length - 1, Math.floor((j / 512) * (td.length - 1)));
      const sample = td[sampleIdx];
      const y = ((sample - 128) / 128) * (h / 2) * l.sens;
      const x = -w / 2 + (j / 512) * w;
      if (j === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (l.type === 'circle') {
    const r = (Math.min(w, h) / 2) * 0.6;
    const n = 108;
    ctx.lineWidth = 4.6 * resScale;
    ctx.lineCap = 'round';
    ctx.strokeStyle = l.color;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const idx = Math.pow(i / n, 1.5) * fd.length * 0.6;
      const v = Math.min(1, sampleFreq(fd, idx) * l.sens);
      const a = (i / n) * TAU - Math.PI / 2 + t * (l.spin || 0);
      const L = 6 * resScale + v * r * 0.82;
      const m = l.mode || 'out';
      const s0 = m === 'in' ? r - L : r;
      const s1 = m === 'in' ? r : r + L;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      ctx.moveTo(cosA * s0, sinA * s0);
      ctx.lineTo(cosA * s1, sinA * s1);
      if (m === 'mirror') {
        ctx.moveTo(cosA * r, sinA * r);
        ctx.lineTo(cosA * (r - L), sinA * (r - L));
      }
    }
    ctx.stroke();
    ctx.strokeStyle = l.color2;
    ctx.lineWidth = 4 * resScale;
    ctx.beginPath();
    ctx.arc(0, 0, r * (1 - 0.06 + bass * 0.1 * l.sens), 0, TAU);
    ctx.stroke();
  } else if (l.type === 'heart') {
    const sens = Math.min(2.4, Math.max(0.2, l.sens));
    const pulse = Math.min(0.14, bass * 0.09 * sens);
    const r = (Math.min(w, h) / 2) * 0.56 * (1 + pulse);
    const n = HEART_POINTS.length;
    const phase = t * (l.spin || 0) * 0.18;
    const m = l.mode || 'out';

    // Symmetric seamless frequency sampling: bass drives both heart lobes equally,
    // mids wrap smoothly down the sides, highs shimmer cleanly at the cleft and tip.
    for (let b = 0; b < HEART_BAR_COUNT; b++) {
      const u = (((b / HEART_BAR_COUNT) - phase) % 1 + 1) % 1;
      const freqT = 1 - Math.abs(Math.sin(u * TAU));
      const idx = Math.pow(freqT, 1.5) * fd.length * 0.52;
      const raw = sampleFreq(fd, idx) * sens;
      heartBarBufA[b] = Math.tanh(raw * 1.15);
    }

    // Two-pass circular spatial smoothing so rays form an organic wave without jaggies
    for (let b = 0; b < HEART_BAR_COUNT; b++) {
      const prev = heartBarBufA[(b - 1 + HEART_BAR_COUNT) % HEART_BAR_COUNT];
      const next = heartBarBufA[(b + 1) % HEART_BAR_COUNT];
      heartBarBufB[b] = prev * 0.22 + heartBarBufA[b] * 0.56 + next * 0.22;
    }
    for (let b = 0; b < HEART_BAR_COUNT; b++) {
      const prev = heartBarBufB[(b - 1 + HEART_BAR_COUNT) % HEART_BAR_COUNT];
      const next = heartBarBufB[(b + 1) % HEART_BAR_COUNT];
      heartBarBufA[b] = prev * 0.2 + heartBarBufB[b] * 0.6 + next * 0.2;
    }

    ctx.lineWidth = Math.max(2, 3.2 * resScale);
    ctx.lineCap = 'round';
    ctx.strokeStyle = l.color;
    ctx.beginPath();
    for (let b = 0; b < HEART_BAR_COUNT; b++) {
      const pt = HEART_POINTS[b * HEART_BAR_STEP];
      const v = heartBarBufA[b];
      const L = (3 * resScale + v * r * 0.36) * pt.lenScale;
      const inL = Math.min(L * 0.72, r * 0.22 * pt.lenScale);
      const px = pt.x * r;
      const py = pt.y * r;

      if (m === 'in') {
        ctx.moveTo(px - pt.nx * inL, py - pt.ny * inL);
        ctx.lineTo(px, py);
      } else {
        ctx.moveTo(px, py);
        ctx.lineTo(px + pt.nx * L, py + pt.ny * L);
        if (m === 'mirror') {
          ctx.moveTo(px, py);
          ctx.lineTo(px - pt.nx * inL, py - pt.ny * inL);
        }
      }
    }
    ctx.stroke();

    // Crisp smooth heart outline anchored directly at ray bases so silhouette never blurs or breaks
    ctx.strokeStyle = l.color2;
    ctx.lineWidth = 3.6 * resScale;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const pt = HEART_POINTS[i];
      if (i === 0) ctx.moveTo(pt.x * r, pt.y * r);
      else ctx.lineTo(pt.x * r, pt.y * r);
    }
    ctx.closePath();
    ctx.stroke();
  } else if (l.type === 'spectrum') {
    const n = 72;
    const bw = w / n;
    const gap = Math.max(2 * resScale, bw * 0.24);
    const barW = Math.max(2 * resScale, bw - gap);
    const m = l.mode || 'mirror';
    const [r1, g1, b1] = hexToRgb(l.color || '#00f0ff');
    const [r2, g2, b2] = hexToRgb(l.color2 || '#ff2d75');

    const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    grad.addColorStop(0, l.color2);
    grad.addColorStop(0.5, l.color);
    grad.addColorStop(1, l.color2);

    const baseAlpha = ctx.globalAlpha;
    for (let i = 0; i < n; i++) {
      let norm = i / (n - 1);
      if (m === 'in') {
        norm = Math.abs(i - (n - 1) / 2) / ((n - 1) / 2);
      }
      const idx = Math.pow(norm, 1.4) * fd.length * 0.62;
      const v = Math.min(1, sampleFreq(fd, idx) * l.sens);
      const bh = Math.max(4 * resScale, v * h);
      const x = -w / 2 + i * bw + gap / 2;

      ctx.fillStyle = grad;
      if (m === 'out') {
        const yTop = h / 2 - bh;
        ctx.globalAlpha = baseAlpha;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, yTop, barW, bh, 3 * resScale);
        else ctx.rect(x, yTop, barW, bh);
        ctx.fill();

        ctx.fillStyle = `rgb(${r2},${g2},${b2})`;
        ctx.fillRect(x, yTop - 6 * resScale, barW, 3 * resScale);
      } else {
        const halfH = Math.max(3 * resScale, bh * 0.5);
        ctx.globalAlpha = baseAlpha;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, -halfH, barW, halfH, 3 * resScale);
        else ctx.rect(x, -halfH, barW, halfH);
        ctx.fill();

        ctx.globalAlpha = baseAlpha * 0.68;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, 1, barW, halfH, 3 * resScale);
        else ctx.rect(x, 1, barW, halfH);
        ctx.fill();

        ctx.globalAlpha = baseAlpha;
        ctx.fillStyle = `rgb(${r1},${g1},${b1})`;
        ctx.fillRect(x, -halfH - 5 * resScale, barW, 2.5 * resScale);
      }
    }
    ctx.globalAlpha = baseAlpha;
  } else if (l.type === 'ribbon') {
    const pts = 68;
    const speed = 1.6 + (l.spin || 0) * 3.5;
    const m = l.mode || 'mirror';
    const [r1, g1, b1] = hexToRgb(l.color || '#00f0ff');
    const [r2, g2, b2] = hexToRgb(l.color2 || '#8b5cf6');
    const layersCount = m === 'in' ? 3 : m === 'mirror' ? 2 : 1;

    const baseAlpha = ctx.globalAlpha;
    for (let pass = 0; pass < layersCount; pass++) {
      const sign = m === 'mirror' && pass === 1 ? -1 : 1;
      const phaseShift = pass * 1.15;
      const coords: { x: number; y: number }[] = [];

      for (let i = 0; i <= pts; i++) {
        const u = i / pts;
        const x = -w / 2 + u * w;
        const envelope = Math.sin(u * Math.PI);
        const idx = Math.pow(u, 1.35) * fd.length * 0.55;
        const energy = Math.min(1, sampleFreq(fd, idx) * l.sens);
        const harmonic =
          Math.sin(u * Math.PI * (3.5 + pass * 0.8) - t * speed + phaseShift) * 0.45 +
          Math.cos(u * Math.PI * 6 - t * speed * 0.7) * 0.25;
        const amp = (0.14 + energy * 0.86) * (h * 0.46) * envelope;
        const y = sign * ((harmonic * 0.55 - 0.35) * amp - energy * h * 0.14 * envelope);
        coords.push({ x, y });
      }

      ctx.beginPath();
      ctx.moveTo(coords[0].x, 0);
      ctx.lineTo(coords[0].x, coords[0].y);
      for (let i = 0; i < coords.length - 1; i++) {
        const xc = (coords[i].x + coords[i + 1].x) / 2;
        const yc = (coords[i].y + coords[i + 1].y) / 2;
        ctx.quadraticCurveTo(coords[i].x, coords[i].y, xc, yc);
      }
      const last = coords[coords.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.lineTo(last.x, 0);
      ctx.closePath();

      const fillGrad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      fillGrad.addColorStop(0, `rgba(${r1},${g1},${b1},${0.28 * baseAlpha})`);
      fillGrad.addColorStop(1, `rgba(${r2},${g2},${b2},${0.22 * baseAlpha})`);
      ctx.fillStyle = fillGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(coords[0].x, coords[0].y);
      for (let i = 0; i < coords.length - 1; i++) {
        const xc = (coords[i].x + coords[i + 1].x) / 2;
        const yc = (coords[i].y + coords[i + 1].y) / 2;
        ctx.quadraticCurveTo(coords[i].x, coords[i].y, xc, yc);
      }
      ctx.lineTo(last.x, last.y);
      ctx.strokeStyle = pass % 2 === 0 ? l.color : l.color2;
      ctx.lineWidth = (pass === 0 ? 4 : 2.5) * resScale;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  } else if (l.type === 'particles') {
    const ps = l._p || (l._p = []);
    const n = Math.floor(bass * 6 * l.sens);
    for (let i = 0; i < n && ps.length < 400; i++) {
      const a = Math.random() * TAU;
      const v = 2 + Math.random() * 5 * (bass + 0.3);
      ps.push({
        x: (Math.random() - 0.5) * w * 0.2,
        y: (Math.random() - 0.5) * h * 0.2,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 1,
        r: 2 + Math.random() * 5,
      });
    }
    for (let i = ps.length - 1; i >= 0; i--) {
      const q = ps[i];
      q.x += q.vx;
      q.y += q.vy;
      q.life -= 0.012;
      if (q.life <= 0) {
        ps.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = p.op * q.life;
      ctx.fillStyle = i % 2 ? l.color : l.color2;
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.r, 0, TAU);
      ctx.fill();
    }
  } else if (l.type === 'particleSpectrum') {
    const ps = l._p || (l._p = []);
    const TARGET = 260;
    const mode = l.mode || 'mirror';
    const speedFactor = 0.35 + Math.abs(l.spin ?? 0.45) * 1.4;
    const speedDir = (l.spin ?? 0.45) < 0 ? -1 : 1;
    const [r1, g1, b1] = hexToRgb(l.color || '#00f0ff');
    const [r2, g2, b2] = hexToRgb(l.color2 || '#ff2d75');

    // Immediately populate across the entire screen so frame 1 is rich & edge-to-edge
    while (ps.length < TARGET) {
      const angle = Math.random() * TAU;
      ps.push({
        x: Math.random() - 0.5,
        y: Math.random() - 0.5,
        vx: Math.cos(angle) * (0.0005 + Math.random() * 0.0014),
        vy: Math.sin(angle) * (0.0005 + Math.random() * 0.0014),
        life: Math.random(),
        r: 1.5 + Math.random() * 3.8,
      });
    }

    const baseOp = p.op;
    const glowBoost = 1 + (fx.glow ?? 0.4) * 0.85;

    for (let i = 0; i < ps.length; i++) {
      const q = ps[i];
      const u = Math.max(0, Math.min(1, q.x + 0.5));
      const freqPos =
        mode === 'out'
          ? Math.min(1, Math.hypot(q.x, q.y) / 0.72)
          : u;
      const binFloat = 1 + Math.pow(freqPos, 1.35) * (fd.length * 0.58);
      const bandEnergy = Math.min(1.2, sampleFreq(fd, binFloat) * l.sens);
      const energy = Math.min(1.25, bandEnergy * 0.78 + bass * 0.35 * l.sens);

      const stepBoost = (1 + energy * 3.4) * speedFactor * speedDir;

      if (mode === 'out') {
        // Full-screen radial galaxy burst from center to edges
        let dx = q.x;
        let dy = q.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        dx /= dist;
        dy /= dist;
        const radialStep = (0.0014 + q.life * 0.0022) * stepBoost;
        q.x += dx * radialStep;
        q.y += dy * radialStep;
        if (Math.abs(q.x) > 0.54 || Math.abs(q.y) > 0.54) {
          const a = Math.random() * TAU;
          const r0 = 0.01 + Math.random() * 0.09;
          q.x = Math.cos(a) * r0;
          q.y = Math.sin(a) * r0;
        }
      } else if (mode === 'in') {
        // Full-screen ascending luminous embers driven by each column's frequency energy
        q.y -= (0.001 + q.life * 0.0018) * stepBoost;
        q.x += Math.sin(t * 1.4 + q.life * TAU) * 0.0005 * speedFactor;
        if (q.y < -0.54) {
          q.y = 0.54;
          q.x = Math.random() - 0.5;
        } else if (q.y > 0.54) {
          q.y = -0.54;
          q.x = Math.random() - 0.5;
        }
        if (q.x > 0.54) q.x = -0.54;
        if (q.x < -0.54) q.x = 0.54;
      } else {
        // Full-screen drifting spectrum field
        const swirl = Math.sin(t * 0.9 + q.life * 12.0) * 0.00045;
        q.x += (q.vx + swirl) * stepBoost;
        q.y += (q.vy - energy * 0.0012 * speedDir) * stepBoost;
        if (q.x > 0.54) q.x = -0.54;
        if (q.x < -0.54) q.x = 0.54;
        if (q.y > 0.54) q.y = -0.54;
        if (q.y < -0.54) q.y = 0.54;
      }

      const px = q.x * w;
      const py = q.y * h;
      const rad = q.r * resScale * (0.75 + energy * 1.35);
      const isAlt = i % 2 === 1;
      const cr = isAlt ? r2 : r1;
      const cg = isAlt ? g2 : g1;
      const cb = isAlt ? b2 : b1;

      // Soft outer bokeh halo
      ctx.globalAlpha = Math.min(1, baseOp * (0.1 + energy * 0.24));
      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.beginPath();
      ctx.arc(px, py, rad * (2.2 + energy * 0.9) * glowBoost, 0, TAU);
      ctx.fill();

      // Subtle motion trail in radial/stream modes or peak hits
      if ((mode === 'out' || energy > 0.4) && rad > 1.2) {
        const tailLen = (mode === 'out' ? 14 : 7) * resScale * (0.4 + energy);
        const tx =
          mode === 'out'
            ? -q.x / (Math.hypot(q.x, q.y) || 1)
            : mode === 'in'
              ? 0
              : -q.vx * 400;
        const ty = mode === 'out' ? -q.y / (Math.hypot(q.x, q.y) || 1) : mode === 'in' ? 1 : -q.vy * 400;
        ctx.globalAlpha = Math.min(1, baseOp * (0.16 + energy * 0.35));
        ctx.strokeStyle = `rgb(${cr},${cg},${cb})`;
        ctx.lineWidth = Math.max(1, rad * 0.85);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + tx * tailLen, py + ty * tailLen);
        ctx.stroke();
      }

      // Luminous particle core
      ctx.globalAlpha = Math.min(1, baseOp * (0.35 + energy * 0.65));
      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, TAU);
      ctx.fill();

      // Crisp white-hot center on energetic peaks
      if (energy > 0.38) {
        ctx.globalAlpha = Math.min(1, baseOp * Math.min(0.95, (energy - 0.35) * 1.35));
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, rad * 0.45, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = baseOp;
  } else if (l.type === 'text') {
    const baseScale = Math.min(W, H) / 720;
    const pulse = 1 + bass * 0.14 * (l.beatPulse ?? 0.4) * l.sens;
    const fontSize = Math.max(12, l.size * baseScale * pulse);
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const glowStrength = (l.glow ?? 0.65) * 34 + fx.glow * 16;
    ctx.shadowColor = l.color2 || l.color;
    ctx.shadowBlur = glowStrength;

    const lines = (l.text || '').split('\n');
    const lineHeight = fontSize * 1.15;
    const startY = -((lines.length - 1) * lineHeight) / 2;

    lines.forEach((line, idx) => {
      const ly = startY + idx * lineHeight;
      if ((l.glow ?? 0.65) > 0.05) {
        ctx.lineWidth = Math.max(2, fontSize * 0.06);
        ctx.strokeStyle = l.color2;
        ctx.lineJoin = 'round';
        ctx.strokeText(line, 0, ly);
      }
      ctx.fillStyle = l.color;
      ctx.fillText(line, 0, ly);
    });
  } else if (l.type === 'lyrics') {
    drawLyricsLayer(ctx, l, t, bass, w, h, W, H, fx, p.op);
  } else if (l.type === 'logo') {
    const R = (Math.min(w, h) / 2) * (1 + bass * 0.16 * (l.beatZoom ?? 0.9) * l.sens);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.clip();
    ctx.rotate(t * (l.spin || 0));

    if (l._img && l._img.complete && l._img.naturalWidth > 0) {
      const im = l._img;
      const f = (2 * R) / Math.min(im.naturalWidth, im.naturalHeight);
      ctx.drawImage(im, (-im.naturalWidth * f) / 2, (-im.naturalHeight * f) / 2, im.naturalWidth * f, im.naturalHeight * f);
    } else {
      const grad = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
      grad.addColorStop(0, '#1d1d30');
      grad.addColorStop(1, l.color || '#0d0d16');
      ctx.fillStyle = grad;
      ctx.fillRect(-R, -R, 2 * R, 2 * R);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.65, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = l.color2 || '#00f0ff';
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.14, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    const ringWidth = l.ring ?? 5;
    if (ringWidth > 0) {
      ctx.lineWidth = ringWidth;
      ctx.strokeStyle = l.color2;
      ctx.shadowColor = l.color2;
      ctx.shadowBlur = ringWidth * 4 + fx.glow * 20;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.stroke();
    }
  } else if (l.type === 'image' && l._img && l._img.complete && l._img.naturalWidth > 0) {
    const im = l._img;
    const f = Math.min(w / im.naturalWidth, h / im.naturalHeight) * (1 + bass * 0.08 * l.sens);
    ctx.drawImage(
      im,
      (-im.naturalWidth * f) / 2,
      (-im.naturalHeight * f) / 2,
      im.naturalWidth * f,
      im.naturalHeight * f
    );
  }

  ctx.restore();
}

export function renderScene(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  layers: Layer[],
  fx: GlobalEffects,
  fd: Uint8Array,
  td: Uint8Array,
  playback?: PlaybackOverlayState
): number {
  const analyzer = playback?.analyzer || defaultAnalyzer;
  const analysis = analyzer.update(
    fd,
    td,
    t,
    playback?.sampleRate || 48000,
    playback?.fftSize || 2048
  );
  const qualityScale = playback?.qualityScale ?? 1;

  let bass = 0;
  for (let i = 0; i < 6; i++) bass += fd[i];
  bass = Math.max(bass / 1530, analysis.bass * 0.85);

  if (playback?.outHits) {
    playback.outHits.progressBar = null;
    playback.outHits.rewindBtn = null;
    playback.outHits.playBtn = null;
    playback.outHits.forwardBtn = null;
  }

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  const sh = fx.shake * bass * bass * 40;
  ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);

  const filterParts: string[] = [];
  if (fx.hue > 0) filterParts.push(`hue-rotate(${(t * fx.hue * 20) % 360}deg)`);
  const sat = fx.saturation ?? 1;
  if (Math.abs(sat - 1) > 0.01) filterParts.push(`saturate(${sat})`);
  const con = fx.contrast ?? 1;
  if (Math.abs(con - 1) > 0.01) filterParts.push(`contrast(${con})`);
  const baseFilter = filterParts.length > 0 ? filterParts.join(' ') : 'none';
  ctx.filter = baseFilter;

  // Check if active slideshow wants auto-color extraction synced to visualizer effects
  let autoPalette: [string, string, string] | null = null;
  const bgSlideLayer = layers.find(
    (l) =>
      l.vis !== false &&
      l.type === 'bg' &&
      l.bgMode === 'slideshow' &&
      l.slideshow?.autoColorSync &&
      l.slideshow.slides.length > 0
  );
  if (bgSlideLayer?.slideshow) {
    const resolved = resolveSlideshowFrame(
      bgSlideLayer.id,
      bgSlideLayer.slideshow,
      t,
      analysis.kick,
      Boolean(playback?.isPlaying)
    );
    if (resolved) {
      autoPalette = resolved.palette;
    }
  }

  const effectiveFx: GlobalEffects = autoPalette
    ? { ...fx, tintColor: autoPalette[0] }
    : fx;

  const bgLayer = layers.find((l) => l.vis !== false && l.type === 'bg');
  let bgLuminance = 0.06;
  if (bgLayer) {
    const baseLum =
      bgLayer.bgMode === 'solid'
        ? getRelativeLuminance(bgLayer.color)
        : (getRelativeLuminance(bgLayer.color) + getRelativeLuminance(bgLayer.color2)) * 0.5;
    bgLuminance = Math.max(0, Math.min(1, baseLum * (1 - (bgLayer.dim || 0) * 0.75)));
  }

  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  const trails = W > 240 ? Math.max(0, Math.min(0.95, effectiveFx.trails ?? 0)) : 0;

  // Smooth global post-processing envelopes so bloom/trails/chromatic stay fluid without jitter
  let postEnv = postSmoothMap.get(analyzer);
  if (!postEnv) {
    postEnv = { bass: bass, beat: analysis.beatPulse, lastT: t };
    postSmoothMap.set(analyzer, postEnv);
  }
  const envDt = Math.max(0.002, Math.min(0.06, analysis.dt || 1 / 60));
  if (t < postEnv.lastT - 0.15 || t - postEnv.lastT > 1.2) {
    postEnv.bass = bass;
    postEnv.beat = analysis.beatPulse;
  } else {
    const bRate = bass > postEnv.bass ? 28 : 9.5;
    postEnv.bass += (bass - postEnv.bass) * (1 - Math.exp(-bRate * envDt));
    const beatTarget = analysis.kick ? 1 : analysis.beatPulse;
    const pRate = beatTarget > postEnv.beat ? 42 : 10;
    postEnv.beat += (beatTarget - postEnv.beat) * (1 - Math.exp(-pRate * envDt));
  }
  postEnv.lastT = t;
  const smoothBass = postEnv.bass;

  const prepareDrawTarget = (layer: Layer): Layer => {
    if (!autoPalette || layer.type === 'bg' || layer.type === 'image') return layer;
    if (layer.type === 'lyrics') {
      return layer.lyrics
        ? {
            ...layer,
            color2: autoPalette[0],
            lyrics: { ...layer.lyrics, highlightColor: autoPalette[0] },
          }
        : layer;
    }
    if (layer.type === 'logo' || layer.type === 'text') {
      return { ...layer, color2: autoPalette[0] };
    }
    return { ...layer, color: autoPalette[0], color2: autoPalette[1] };
  };

  if (trails > 0.01 && cw > 16 && ch > 16) {
    if (!trailCanvas) trailCanvas = document.createElement('canvas');
    if (!fgBufferCanvas) fgBufferCanvas = document.createElement('canvas');
    if (trailCanvas.width !== cw || trailCanvas.height !== ch) {
      trailCanvas.width = cw;
      trailCanvas.height = ch;
    }
    if (fgBufferCanvas.width !== cw || fgBufferCanvas.height !== ch) {
      fgBufferCanvas.width = cw;
      fgBufferCanvas.height = ch;
    }

    const tCtx = trailCanvas.getContext('2d');
    const fCtx = fgBufferCanvas.getContext('2d');

    if (tCtx && fCtx) {
      if (t < lastTrailT - 0.15 || t - lastTrailT > 1.2) {
        tCtx.clearRect(0, 0, cw, ch);
      }
      lastTrailT = t;

      // 1. Render background layers directly onto main canvas
      for (const layer of layers) {
        if (layer.vis !== false && layer.type === 'bg') {
          drawLayer(
            ctx,
            prepareDrawTarget(layer),
            t,
            smoothBass,
            W,
            H,
            fd,
            td,
            effectiveFx,
            baseFilter,
            analysis,
            qualityScale,
            bgLuminance,
            playback
          );
        }
      }

      // 2. Fade & composite persisted foreground motion trails onto main canvas
      const decay = Math.max(0.06, 1 - trails * 0.9);
      tCtx.save();
      tCtx.setTransform(1, 0, 0, 1, 0, 0);
      tCtx.globalCompositeOperation = 'destination-out';
      tCtx.fillStyle = `rgba(0,0,0,${decay.toFixed(3)})`;
      tCtx.fillRect(0, 0, cw, ch);
      tCtx.restore();

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(0.92, 0.42 + trails * 0.54);
      ctx.drawImage(trailCanvas, 0, 0);
      ctx.restore();

      // 3. Render non-post foreground layers once into fgBufferCanvas matching current transform
      fCtx.setTransform(1, 0, 0, 1, 0, 0);
      fCtx.clearRect(0, 0, cw, ch);
      fCtx.setTransform(ctx.getTransform());
      fCtx.filter = baseFilter;
      fCtx.imageSmoothingEnabled = true;
      fCtx.imageSmoothingQuality = 'high';

      for (const layer of layers) {
        if (layer.vis === false || layer.type === 'bg') continue;
        const mod = getModularEffect(layer.type);
        if (mod?.isPostEffect) continue;
        drawLayer(
          fCtx,
          prepareDrawTarget(layer),
          t,
          smoothBass,
          W,
          H,
          fd,
          td,
          effectiveFx,
          baseFilter,
          analysis,
          qualityScale,
          bgLuminance,
          playback
        );
      }

      // Stamp foreground crisply onto main canvas & feed trail accumulation buffer
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(fgBufferCanvas, 0, 0);
      ctx.restore();

      tCtx.save();
      tCtx.setTransform(1, 0, 0, 1, 0, 0);
      tCtx.globalCompositeOperation = 'lighter';
      tCtx.globalAlpha = Math.min(0.85, 0.32 + trails * 0.55);
      tCtx.drawImage(fgBufferCanvas, 0, 0);
      tCtx.restore();

      // 4. Run post-effect layers (overlay, chromaticSplit, glitchScanlines, bassShakeZoom)
      for (const layer of layers) {
        if (layer.vis === false || layer.type === 'bg') continue;
        const mod = getModularEffect(layer.type);
        if (!mod?.isPostEffect) continue;
        drawLayer(
          ctx,
          prepareDrawTarget(layer),
          t,
          smoothBass,
          W,
          H,
          fd,
          td,
          effectiveFx,
          baseFilter,
          analysis,
          qualityScale,
          bgLuminance,
          playback
        );
      }
    }
  } else {
    if (trailCanvas && trailCanvas.width > 1) {
      trailCanvas.width = 1;
      trailCanvas.height = 1;
      lastTrailT = -1;
    }
    for (const layer of layers) {
      if (layer.vis !== false) {
        drawLayer(
          ctx,
          prepareDrawTarget(layer),
          t,
          smoothBass,
          W,
          H,
          fd,
          td,
          effectiveFx,
          baseFilter,
          analysis,
          qualityScale,
          bgLuminance,
          playback
        );
      }
    }
  }

  ctx.filter = 'none';
  ctx.restore();

  const lightRays = effectiveFx.lightRays ?? 0;
  if (lightRays > 0.005) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const rayCount = 10;
    const maxR = Math.hypot(W, H) * 0.65;
    const [r, g, b] = hexToRgb(effectiveFx.tintColor || '#00f0ff');
    const rayAlpha = Math.min(0.4, lightRays * (0.14 + bass * 0.34));
    ctx.translate(W / 2, H / 2);
    ctx.rotate(t * 0.28);
    for (let i = 0; i < rayCount; i++) {
      const a0 = (i / rayCount) * TAU;
      const spread = 0.12 + lightRays * 0.12;
      const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, maxR);
      grad.addColorStop(0, `rgba(${r},${g},${b},${rayAlpha})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a0 - spread) * maxR, Math.sin(a0 - spread) * maxR);
      ctx.lineTo(Math.cos(a0 + spread) * maxR, Math.sin(a0 + spread) * maxR);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  const bassGlow = fx.bassGlow ?? 0;
  if (bassGlow > 0 && bass > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.6);
    const alpha = Math.min(0.45, bass * bassGlow * 0.38);
    bgGrad.addColorStop(0, `rgba(255,255,255,${alpha})`);
    bgGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  const tintOpacity = effectiveFx.tintOpacity ?? 0;
  if (tintOpacity > 0.005) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.7, tintOpacity * 0.65);
    ctx.fillStyle = effectiveFx.tintColor || '#00f0ff';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  const cwPost = ctx.canvas.width;
  const chPost = ctx.canvas.height;

  const waveWarp = fx.waveWarp ?? 0;
  if (waveWarp > 0.01 && cwPost > 16 && chPost > 16) {
    if (!warpBuffer) warpBuffer = document.createElement('canvas');
    if (warpBuffer.width !== cwPost || warpBuffer.height !== chPost) {
      warpBuffer.width = cwPost;
      warpBuffer.height = chPost;
    }
    const wctx = warpBuffer.getContext('2d');
    if (wctx) {
      wctx.clearRect(0, 0, cwPost, chPost);
      wctx.drawImage(ctx.canvas, 0, 0);
      const strips = 44;
      const sh2 = chPost / strips;
      const dh = H / strips;
      const amp = waveWarp * (6 + smoothBass * 22);
      const pad = Math.ceil(amp);
      ctx.save();
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < strips; i++) {
        const u = i / strips;
        const dx = Math.sin(u * Math.PI * 5 + t * 5.5) * amp;
        const sy = Math.floor(u * chPost);
        const sliceH = i === strips - 1 ? chPost - sy : Math.ceil(sh2);
        ctx.drawImage(
          warpBuffer,
          0,
          sy,
          cwPost,
          Math.max(1, sliceH),
          dx - pad,
          u * H,
          W + pad * 2,
          dh + 0.5
        );
      }
      ctx.restore();
    }
  } else if (warpBuffer && warpBuffer.width > 1) {
    warpBuffer.width = 1;
    warpBuffer.height = 1;
  }

  const lut = effectiveFx.lut ?? 'none';
  const temperature = effectiveFx.temperature ?? 0;
  const bloom = effectiveFx.bloom ?? 0;
  const globalBlur = effectiveFx.blur ?? 0;
  const blurOnBeat = effectiveFx.blurOnBeat ?? false;
  const chromaticOnBeat = effectiveFx.chromaticOnBeat ?? false;
  const glitchOnBeat = effectiveFx.glitchOnBeat ?? false;
  const scanlinesOnBeat = effectiveFx.scanlinesOnBeat ?? false;

  const beatGate = Math.max(postEnv.beat, analysis.kick ? 1 : 0);
  const strongBeatGate = analysis.kick || beatGate > 0.48 ? beatGate : 0;
  const effectiveChromatic = chromaticOnBeat ? (fx.chromatic ?? 0) * beatGate : (fx.chromatic ?? 0);
  const effectiveGlitch = glitchOnBeat
    ? (fx.glitch ?? 0) * strongBeatGate
    : (fx.glitch ?? 0);
  const effectiveScanlines = scanlinesOnBeat
    ? (fx.scanlines ?? 0) * (0.15 + beatGate * 0.85)
    : (fx.scanlines ?? 0);

  if (lut !== 'none' || Math.abs(temperature) > 1 || bloom > 0.01 || globalBlur > 0.01) {
    applyPostFilterPass(
      ctx,
      W,
      H,
      {
        lut,
        temperature,
        contrast: 1,
        saturation: 1,
        bloom,
        vignette: 0,
        grain: 0,
        chromatic: 0,
        blur: globalBlur,
        glitch: 0,
        scanlines: 0,
        chromaticOnBeat: false,
        glitchOnBeat: false,
        scanlinesOnBeat: false,
        blurOnBeat,
        tintColor: effectiveFx.tintColor || '#00f0ff',
      },
      1,
      smoothBass,
      beatGate,
      analysis.kick,
      qualityScale
    );
  }

  const mirror = fx.mirror ?? 0;
  if (mirror > 0.01 && cwPost > 4 && chPost > 4) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, mirror);
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(ctx.canvas, 0, 0, cwPost / 2, chPost, 0, 0, W / 2, H);
    ctx.restore();
  }

  if (effectiveChromatic > 0.01 && cwPost > 4 && chPost > 4) {
    const offset =
      (chromaticOnBeat ? 0.35 + beatGate * 1.45 : 0.25 + smoothBass * 1.45) *
      effectiveChromatic *
      (W * 0.016);
    if (offset > 0.5) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(0.38, (0.1 + smoothBass * 0.34) * effectiveChromatic);
      ctx.drawImage(ctx.canvas, 0, 0, cwPost, chPost, -offset, 0, W, H);
      ctx.drawImage(ctx.canvas, 0, 0, cwPost, chPost, offset, 0, W, H);
      ctx.restore();
    }
  }

  if (effectiveGlitch > 0.01 && cwPost > 8 && chPost > 8) {
    const intensity = effectiveGlitch * Math.max(0.22, glitchOnBeat ? strongBeatGate : smoothBass);
    if (glitchOnBeat ? strongBeatGate > 0.42 : (smoothBass > 0.22 || Math.random() < effectiveGlitch * 0.28)) {
      const slices = Math.max(2, Math.floor(2 + intensity * 6));
      ctx.save();
      for (let i = 0; i < slices; i++) {
        const syRatio = Math.random();
        const shRatio = 0.015 + Math.random() * 0.055;
        const sy = Math.floor(syRatio * chPost);
        const sHeight = Math.max(2, Math.floor(shRatio * chPost));
        const dy = syRatio * H;
        const dh = shRatio * H;
        const dx = (Math.random() - 0.5) * W * 0.09 * intensity;
        ctx.drawImage(ctx.canvas, 0, sy, cwPost, Math.min(sHeight, chPost - sy), dx, dy, W, dh);
        if (Math.random() < 0.45) {
          ctx.fillStyle =
            i % 2 === 0
              ? `rgba(0,240,255,${0.2 * intensity})`
              : `rgba(255,45,117,${0.2 * intensity})`;
          ctx.fillRect(0, dy, W, Math.max(2, dh * 0.25));
        }
      }
      ctx.restore();
    }
  }

  const edgePulse = effectiveFx.edgePulse ?? 0;
  if (edgePulse > 0 && bass > 0.01) {
    const [r, g, b] = hexToRgb(effectiveFx.tintColor || '#00f0ff');
    const edgeGrad = ctx.createRadialGradient(
      W / 2,
      H / 2,
      Math.min(W, H) * 0.3,
      W / 2,
      H / 2,
      Math.max(W, H) * 0.72
    );
    edgeGrad.addColorStop(0, `rgba(${r},${g},${b},0)`);
    edgeGrad.addColorStop(1, `rgba(${r},${g},${b},${Math.min(0.65, bass * edgePulse * 0.55)})`);
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, W, H);
  }

  if (fx.vig > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${fx.vig})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  const grain = fx.grain ?? 0;
  if (grain > 0.005) {
    const pat = getGrainPattern(ctx);
    if (pat) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.6, grain * 0.6);
      const ox = Math.floor(Math.random() * 128);
      const oy = Math.floor(Math.random() * 128);
      ctx.translate(-ox, -oy);
      ctx.fillStyle = pat;
      ctx.fillRect(ox, oy, W, H);
      ctx.restore();
    }
  }

  if (effectiveScanlines > 0.005) {
    const pat = getScanlinePattern(ctx);
    if (pat) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.75, effectiveScanlines * 0.75);
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  const invertBeat = fx.invertBeat ?? 0;
  if (invertBeat > 0.01 && bass > 0.68) {
    ctx.save();
    ctx.globalCompositeOperation = 'difference';
    ctx.globalAlpha = Math.min(0.95, invertBeat * Math.min(1, (bass - 0.68) * 3.2));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (fx.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${fx.flash * Math.max(0, bass - 0.7) * 1.6})`;
    ctx.fillRect(0, 0, W, H);
  }

  return bass;
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, seconds || 0);
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

export function loadResizedImageDataUrl(file: File, maxDim: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
        const targetH = Math.max(1, Math.round(img.naturalHeight * scale));
        const off = document.createElement('canvas');
        off.width = targetW;
        off.height = targetH;
        const ctx = off.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const isTransparent = file.type === 'image/png' || file.type === 'image/webp';
        const dataUrl = off.toDataURL(isTransparent ? 'image/png' : 'image/jpeg', 0.95);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Image load failed'));
    };
    img.src = objectUrl;
  });
}
