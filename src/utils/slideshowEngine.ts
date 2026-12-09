import type {
  KenBurnsDirection,
  Layer,
  SlideItem,
  SlideshowConfig,
  SlideTransition,
} from '../types/visualizer';

let slideUid = 1;
export function nextSlideId(): string {
  slideUid += 1;
  return `slide_${Date.now().toString(36)}_${slideUid}`;
}

export function createDefaultSlideshowConfig(): SlideshowConfig {
  return {
    slides: [],
    switchMode: 'time',
    intervalSec: 5,
    beatsPerSwitch: 4,
    autoColorSync: true,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)].map((c) => c.toString(16).padStart(2, '0')).join('')
  );
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 240,
      parseInt(clean.slice(4, 6), 16) || 255,
    ];
  }
  return [0, 240, 255];
}

export function lerpHexColor(a: string, b: string, t: number): string {
  const f = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = hexToRgbTuple(a);
  const [r2, g2, b2] = hexToRgbTuple(b);
  return rgbToHex(r1 + (r2 - r1) * f, g1 + (g2 - g1) * f, b1 + (b2 - b1) * f);
}

/**
 * Extracts 3 vibrant dominant palette colors from a loaded image or video frame.
 */
export function extractDominantColors(
  source: HTMLImageElement | HTMLVideoElement
): [string, string, string] {
  try {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const ctx = c.getContext('2d');
    if (!ctx) return ['#00f0ff', '#ff2d75', '#ffd166'];
    ctx.drawImage(source, 0, 0, 24, 24);
    const data = ctx.getImageData(0, 0, 24, 24).data;

    interface Bucket {
      r: number;
      g: number;
      b: number;
      score: number;
      count: number;
    }
    const buckets = new Map<string, Bucket>();

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const lum = (maxC + minC) / 2;
      const sat = maxC === minC ? 0 : (maxC - minC) / (maxC + minC);

      // Quantize to 6 levels per channel to find distinct dominant hues
      const key = `${Math.floor(r / 48)}_${Math.floor(g / 48)}_${Math.floor(b / 48)}`;
      // Boost vibrant mid-tone pixels over pure black/white
      const weight = 0.25 + sat * 2.5 + (lum > 30 && lum < 230 ? 0.8 : 0.1);
      const prev = buckets.get(key);
      if (prev) {
        prev.r += r;
        prev.g += g;
        prev.b += b;
        prev.score += weight;
        prev.count += 1;
      } else {
        buckets.set(key, { r, g, b, score: weight, count: 1 });
      }
    }

    const sorted = [...buckets.values()]
      .map((b) => ({
        r: b.r / b.count,
        g: b.g / b.count,
        b: b.b / b.count,
        score: b.score,
      }))
      .sort((a, b) => b.score - a.score);

    const picked: { r: number; g: number; b: number }[] = [];
    for (const cand of sorted) {
      const isDistinct = picked.every(
        (p) => Math.hypot(p.r - cand.r, p.g - cand.g, p.b - cand.b) > 55
      );
      if (isDistinct) picked.push(cand);
      if (picked.length >= 3) break;
    }

    while (picked.length < 3) {
      const fallback = sorted[picked.length] || picked[0] || { r: 0, g: 240, b: 255 };
      picked.push({
        r: Math.min(255, fallback.r + picked.length * 36),
        g: Math.max(40, fallback.g - picked.length * 20),
        b: Math.min(255, fallback.b + 40),
      });
    }

    // Ensure colors have usable brightness for neon/glow visualizers
    const brighten = (c: { r: number; g: number; b: number }) => {
      const lum = (c.r + c.g + c.b) / 3;
      if (lum < 55) {
        const boost = 55 - lum;
        return rgbToHex(c.r + boost * 1.1, c.g + boost * 0.9, c.b + boost * 1.2);
      }
      return rgbToHex(c.r, c.g, c.b);
    };

    return [brighten(picked[0]), brighten(picked[1]), brighten(picked[2])];
  } catch {
    return ['#00f0ff', '#ff2d75', '#ffd166'];
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function resizeImageFileToDataUrl(file: File, maxDim = 1920): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(2, Math.round(img.naturalWidth * scale));
        const h = Math.max(2, Math.round(img.naturalHeight * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) {
          resolve(objectUrl);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(c.toDataURL(mime, 0.9));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Image decode error'));
    };
    img.src = objectUrl;
  });
}

/**
 * Creates a preloaded, size-optimized SlideItem from an uploaded image, GIF, or video file.
 */
export async function createSlideFromFile(
  file: File,
  indexHint = 0
): Promise<SlideItem> {
  const directions: KenBurnsDirection[] = [
    'zoom-in',
    'pan-right',
    'zoom-out',
    'pan-left',
    'pan-up',
    'pan-down',
  ];
  const transitions: SlideTransition[] = ['crossfade', 'zoom', 'slide', 'blur', 'glitch'];
  const cleanName = file.name.replace(/\.[^.]+$/, '') || 'სლაიდი';
  const dir = directions[indexHint % directions.length];
  const trans = transitions[indexHint % transitions.length];

  if (file.type.startsWith('video/')) {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.loop = true;
    video.preload = 'auto';
    video.src = url;

    const meta = await new Promise<{ duration: number; colors: [string, string, string] }>((resolve) => {
      let settled = false;
      const done = (dur: number, cols: [string, string, string]) => {
        if (settled) return;
        settled = true;
        resolve({ duration: dur, colors: cols });
      };
      video.onloadeddata = () => {
        const dur = Number.isFinite(video.duration) && video.duration > 0.5 ? Math.min(30, video.duration) : 6;
        const cols = extractDominantColors(video);
        done(dur, cols);
      };
      video.onerror = () => done(6, ['#00f0ff', '#ff2d75', '#ffd166']);
      window.setTimeout(() => done(6, ['#00f0ff', '#ff2d75', '#ffd166']), 3500);
    });

    return {
      id: nextSlideId(),
      name: cleanName,
      mediaType: 'video',
      src: url,
      duration: Number(meta.duration.toFixed(1)),
      transition: trans,
      transitionDuration: 0.9,
      kenBurns: false,
      kenBurnsDirection: dir,
      kenBurnsSpeed: 0.7,
      dominantColors: meta.colors,
      _video: video,
      _mediaBlob: file,
    };
  }

  const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name);
  const src =
    isGif && file.size <= 8 * 1024 * 1024
      ? await readFileAsDataUrl(file)
      : await resizeImageFileToDataUrl(file, 1920);

  const img = new Image();
  const colors = await new Promise<[string, string, string]>((resolve) => {
    img.onload = () => resolve(extractDominantColors(img));
    img.onerror = () => resolve(['#00f0ff', '#ff2d75', '#ffd166']);
    img.src = src;
  });

  return {
    id: nextSlideId(),
    name: cleanName,
    mediaType: isGif ? 'gif' : 'image',
    src,
    duration: 5,
    transition: trans,
    transitionDuration: 1,
    kenBurns: true,
    kenBurnsDirection: dir,
    kenBurnsSpeed: 0.85,
    dominantColors: colors,
    _img: img,
  };
}

/**
 * Releases ObjectURLs and video decoder buffers cleanly to avoid mobile memory leaks.
 */
export function disposeSlideResources(slide: SlideItem): void {
  if (slide.src && slide.src.startsWith('blob:')) {
    URL.revokeObjectURL(slide.src);
  }
  if (slide._video) {
    try {
      slide._video.pause();
      slide._video.removeAttribute('src');
      slide._video.load();
    } catch {
      // Ignore cleanup error
    }
  }
}

export function hydrateSlideMedia(slide: SlideItem): SlideItem {
  if (slide.mediaType === 'video') {
    if (!slide._video && (slide._mediaBlob || slide.src)) {
      const src = slide._mediaBlob ? URL.createObjectURL(slide._mediaBlob) : slide.src;
      if (!src || src.startsWith('blob:') && !slide._mediaBlob) {
        return slide;
      }
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.loop = true;
      video.preload = 'auto';
      video.src = src;
      return { ...slide, src, _video: video };
    }
    return slide;
  }

  if (!slide._img && slide.src) {
    const img = new Image();
    img.src = slide.src;
    return { ...slide, _img: img };
  }
  return slide;
}

interface BeatRuntimeState {
  activeIdx: number;
  prevIdx: number;
  beatCount: number;
  lastBeatTime: number;
  transitionStart: number;
  lastTime: number;
}

const beatRuntimeByLayer = new Map<number, BeatRuntimeState>();

export interface ResolvedSlideshowFrame {
  currIdx: number;
  prevIdx: number;
  currSlide: SlideItem;
  prevSlide: SlideItem;
  currElapsed: number;
  prevElapsed: number;
  transProgress: number; // 0..1 (1 = fully settled on currSlide)
  isTransitioning: boolean;
  palette: [string, string, string];
}

export function resolveSlideshowFrame(
  layerId: number,
  config: SlideshowConfig,
  t: number,
  isBeat: boolean,
  isPlaying: boolean
): ResolvedSlideshowFrame | null {
  const slides = config.slides;
  if (!slides || slides.length === 0) return null;

  if (slides.length === 1) {
    return {
      currIdx: 0,
      prevIdx: 0,
      currSlide: slides[0],
      prevSlide: slides[0],
      currElapsed: t,
      prevElapsed: t,
      transProgress: 1,
      isTransitioning: false,
      palette: slides[0].dominantColors || ['#00f0ff', '#ff2d75', '#ffd166'],
    };
  }

  if (config.switchMode === 'beat') {
    let st = beatRuntimeByLayer.get(layerId);
    if (!st || Math.abs(t - st.lastTime) > 0.45) {
      const approxStep = Math.max(1.5, config.intervalSec || 4);
      const detIdx = Math.floor(Math.max(0, t) / approxStep) % slides.length;
      st = {
        activeIdx: detIdx,
        prevIdx: (detIdx - 1 + slides.length) % slides.length,
        beatCount: 0,
        lastBeatTime: t - 0.5,
        transitionStart: t - 10,
        lastTime: t,
      };
      beatRuntimeByLayer.set(layerId, st);
    }

    st.activeIdx = st.activeIdx % slides.length;
    st.prevIdx = st.prevIdx % slides.length;
    st.lastTime = t;

    if (isPlaying && isBeat && t - st.lastBeatTime > 0.26) {
      st.lastBeatTime = t;
      st.beatCount += 1;
      const targetBeats = Math.max(1, config.beatsPerSwitch || 4);
      if (st.beatCount >= targetBeats) {
        st.beatCount = 0;
        st.prevIdx = st.activeIdx;
        st.activeIdx = (st.activeIdx + 1) % slides.length;
        st.transitionStart = t;
      }
    }

    const curr = slides[st.activeIdx];
    const prev = slides[st.prevIdx];
    const transDur = Math.max(0.15, Math.min(curr.duration * 0.7, curr.transitionDuration || 0.7));
    const transElapsed = Math.max(0, t - st.transitionStart);
    const transProgress = Math.min(1, transElapsed / transDur);
    const isTransitioning = transProgress < 1 && st.prevIdx !== st.activeIdx;

    const palette: [string, string, string] = isTransitioning
      ? [
          lerpHexColor(prev.dominantColors[0], curr.dominantColors[0], transProgress),
          lerpHexColor(prev.dominantColors[1], curr.dominantColors[1], transProgress),
          lerpHexColor(prev.dominantColors[2], curr.dominantColors[2], transProgress),
        ]
      : curr.dominantColors;

    return {
      currIdx: st.activeIdx,
      prevIdx: st.prevIdx,
      currSlide: curr,
      prevSlide: prev,
      currElapsed: Math.max(0, t - st.transitionStart),
      prevElapsed: Math.max(0, t),
      transProgress,
      isTransitioning,
      palette,
    };
  }

  // Deterministic 'time' mode
  const totalDur = slides.reduce((sum, s) => sum + Math.max(0.5, s.duration || 4), 0);
  const loopT = totalDur > 0 ? ((t % totalDur) + totalDur) % totalDur : 0;

  let acc = 0;
  let currIdx = 0;
  let slideStart = 0;
  for (let i = 0; i < slides.length; i++) {
    const dur = Math.max(0.5, slides[i].duration || 4);
    if (loopT < acc + dur || i === slides.length - 1) {
      currIdx = i;
      slideStart = acc;
      break;
    }
    acc += dur;
  }

  const prevIdx = (currIdx - 1 + slides.length) % slides.length;
  const curr = slides[currIdx];
  const prev = slides[prevIdx];
  const currElapsed = Math.max(0, loopT - slideStart);
  const transDur = Math.max(0.15, Math.min(curr.duration * 0.65, curr.transitionDuration || 0.9));
  const canTransition = t >= Math.max(0.5, slides[0].duration) || currIdx > 0;
  const transProgress = canTransition ? Math.min(1, currElapsed / transDur) : 1;
  const isTransitioning = transProgress < 1;

  const palette: [string, string, string] = isTransitioning
    ? [
        lerpHexColor(prev.dominantColors[0], curr.dominantColors[0], transProgress),
        lerpHexColor(prev.dominantColors[1], curr.dominantColors[1], transProgress),
        lerpHexColor(prev.dominantColors[2], curr.dominantColors[2], transProgress),
      ]
    : curr.dominantColors;

  return {
    currIdx,
    prevIdx,
    currSlide: curr,
    prevSlide: prev,
    currElapsed,
    prevElapsed: (prev.duration || 4) + currElapsed,
    transProgress,
    isTransitioning,
    palette,
  };
}

function getSlideDrawSource(slide: SlideItem): HTMLImageElement | HTMLVideoElement | null {
  if (slide.mediaType === 'video') {
    if (slide._video && slide._video.readyState >= 2 && slide._video.videoWidth > 0) {
      return slide._video;
    }
    return null;
  }
  if (slide._img && slide._img.complete && slide._img.naturalWidth > 0) {
    return slide._img;
  }
  return null;
}

function drawSingleSlideMedia(
  ctx: CanvasRenderingContext2D,
  slide: SlideItem,
  W: number,
  H: number,
  elapsedInSlide: number,
  bass: number,
  layer: Layer,
  baseFilter: string,
  extraBlurPx = 0,
  extraScale = 1,
  offsetX = 0
): void {
  const src = getSlideDrawSource(slide);
  if (!src) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, slide.dominantColors?.[0] || '#090912');
    g.addColorStop(1, slide.dominantColors?.[1] || '#1a0b3d');
    ctx.fillStyle = g;
    ctx.fillRect(-40, -40, W + 80, H + 80);
    return;
  }

  const nw = src instanceof HTMLVideoElement ? src.videoWidth : src.naturalWidth;
  const nh = src instanceof HTMLVideoElement ? src.videoHeight : src.naturalHeight;
  if (!nw || !nh) return;

  const baseCover = Math.max(W / nw, H / nh);
  const dur = Math.max(1, slide.duration || 5);
  const progress = Math.min(1, elapsedInSlide / dur);

  let kbScale = 1.04;
  let kbPanX = 0;
  let kbPanY = 0;
  if (slide.kenBurns) {
    const spd = slide.kenBurnsSpeed ?? 0.85;
    const p = Math.min(1, progress * (0.7 + spd * 0.45));
    const travel = 0.08 * spd;
    switch (slide.kenBurnsDirection) {
      case 'zoom-out':
        kbScale = 1.06 + travel * (1 - p);
        break;
      case 'pan-left':
        kbScale = 1.12;
        kbPanX = (0.5 - p) * travel * W;
        break;
      case 'pan-right':
        kbScale = 1.12;
        kbPanX = (p - 0.5) * travel * W;
        break;
      case 'pan-up':
        kbScale = 1.12;
        kbPanY = (0.5 - p) * travel * H;
        break;
      case 'pan-down':
        kbScale = 1.12;
        kbPanY = (p - 0.5) * travel * H;
        break;
      case 'zoom-in':
      default:
        kbScale = 1.02 + p * (0.1 + travel * 0.7);
        break;
    }
  }

  const shakePad = (layer.shake || 0) > 0 ? Math.min(0.08, (layer.shake || 0) * 0.03) : 0;
  const bassZoom = 1 + bass * 0.055 * (layer.zoom ?? 0) * layer.sens;
  const f = baseCover * (kbScale + shakePad) * bassZoom * extraScale;
  const sk = (layer.shake || 0) * bass * 26;
  const drawW = nw * f;
  const drawH = nh * f;
  const dx = (W - drawW) / 2 + kbPanX + offsetX + (Math.random() - 0.5) * sk;
  const dy = (H - drawH) / 2 + kbPanY + (Math.random() - 0.5) * sk;

  const totalBlur = (layer.blur || 0) + extraBlurPx;
  if (totalBlur > 0.2) {
    ctx.filter =
      baseFilter && baseFilter !== 'none'
        ? `${baseFilter} blur(${totalBlur.toFixed(1)}px)`
        : `blur(${totalBlur.toFixed(1)}px)`;
  }

  ctx.drawImage(src, dx, dy, drawW, drawH);
  ctx.filter = baseFilter;
}

/**
 * Renders the background slideshow with transitions (crossfade, slide, zoom, glitch, blur) + Ken Burns.
 */
export function drawSlideshowBackground(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  W: number,
  H: number,
  t: number,
  bass: number,
  isBeat: boolean,
  isPlaying: boolean,
  op: number,
  baseFilter: string
): ResolvedSlideshowFrame | null {
  const cfg = layer.slideshow;
  if (!cfg || cfg.slides.length === 0) return null;

  const resolved = resolveSlideshowFrame(layer.id, cfg, t, isBeat, isPlaying);
  if (!resolved) return null;

  ctx.save();
  ctx.globalAlpha = op;

  const { currSlide, prevSlide, currElapsed, prevElapsed, transProgress, isTransitioning } = resolved;
  const ease = transProgress * transProgress * (3 - 2 * transProgress);

  if (!isTransitioning) {
    drawSingleSlideMedia(ctx, currSlide, W, H, currElapsed, bass, layer, baseFilter);
  } else {
    const tr = currSlide.transition || 'crossfade';
    if (tr === 'slide') {
      drawSingleSlideMedia(ctx, prevSlide, W, H, prevElapsed, bass, layer, baseFilter, 0, 1, -W * ease);
      drawSingleSlideMedia(ctx, currSlide, W, H, currElapsed, bass, layer, baseFilter, 0, 1, W * (1 - ease));
    } else if (tr === 'zoom') {
      drawSingleSlideMedia(ctx, prevSlide, W, H, prevElapsed, bass, layer, baseFilter, ease * 4, 1 + ease * 0.25);
      ctx.globalAlpha = op * ease;
      drawSingleSlideMedia(ctx, currSlide, W, H, currElapsed, bass, layer, baseFilter, (1 - ease) * 3, 1.18 - ease * 0.18);
    } else if (tr === 'blur') {
      const blurPeak = Math.sin(ease * Math.PI) * 18;
      ctx.globalAlpha = op * (1 - ease);
      drawSingleSlideMedia(ctx, prevSlide, W, H, prevElapsed, bass, layer, baseFilter, blurPeak);
      ctx.globalAlpha = op * ease;
      drawSingleSlideMedia(ctx, currSlide, W, H, currElapsed, bass, layer, baseFilter, blurPeak);
    } else if (tr === 'glitch') {
      ctx.globalAlpha = op * (1 - ease);
      const jitterPrev = (Math.random() - 0.5) * W * 0.05 * (1 - ease);
      drawSingleSlideMedia(ctx, prevSlide, W, H, prevElapsed, bass, layer, baseFilter, 0, 1, jitterPrev);
      ctx.globalAlpha = op * ease;
      const jitterCurr = (Math.random() - 0.5) * W * 0.06 * (1 - ease);
      drawSingleSlideMedia(ctx, currSlide, W, H, currElapsed, bass, layer, baseFilter, 0, 1, jitterCurr);
      // Horizontal glitch slices during peak transition
      if (ease > 0.15 && ease < 0.85) {
        const slices = 5;
        ctx.fillStyle = currSlide.dominantColors[0] || '#00f0ff';
        for (let s = 0; s < slices; s++) {
          ctx.globalAlpha = op * 0.28 * Math.sin(ease * Math.PI);
          ctx.fillRect(0, Math.random() * H, W, 3 + Math.random() * 14);
        }
      }
    } else {
      // crossfade
      drawSingleSlideMedia(ctx, prevSlide, W, H, prevElapsed, bass, layer, baseFilter);
      ctx.globalAlpha = op * ease;
      drawSingleSlideMedia(ctx, currSlide, W, H, currElapsed, bass, layer, baseFilter);
    }
  }

  ctx.restore();

  if (layer.dim > 0) {
    ctx.fillStyle = `rgba(0,0,0,${layer.dim})`;
    ctx.fillRect(-40, -40, W + 80, H + 80);
  }
  if (bass > 0.01 && layer.sens > 0) {
    ctx.fillStyle = `rgba(255,255,255,${bass * 0.05 * layer.sens})`;
    ctx.fillRect(-40, -40, W + 80, H + 80);
  }

  return resolved;
}

/**
 * Synchronizes any video slides during live playback or deterministic offline frame export.
 */
export async function syncSlideshowVideos(
  layers: Layer[],
  t: number,
  isPlaying: boolean,
  awaitSeek = false
): Promise<void> {
  const seekPromises: Promise<void>[] = [];
  for (const l of layers) {
    if (l.type !== 'bg' || l.bgMode !== 'slideshow' || !l.slideshow) continue;
    for (const s of l.slideshow.slides) {
      if (s.mediaType !== 'video' || !s._video) continue;
      const v = s._video;
      if (v.readyState < 1) continue;

      if (awaitSeek) {
        if (!v.paused) v.pause();
        const vDur = Number.isFinite(v.duration) && v.duration > 0.1 ? v.duration : 6;
        const targetT = ((t % vDur) + vDur) % vDur;
        if (Math.abs(v.currentTime - targetT) > 0.03) {
          seekPromises.push(
            new Promise<void>((resolve) => {
              const onSeeked = () => {
                v.removeEventListener('seeked', onSeeked);
                resolve();
              };
              v.addEventListener('seeked', onSeeked);
              v.currentTime = targetT;
              window.setTimeout(() => {
                v.removeEventListener('seeked', onSeeked);
                resolve();
              }, 120);
            })
          );
        }
      } else if (isPlaying) {
        if (v.paused) {
          v.play().catch(() => {});
        }
      } else {
        if (!v.paused) v.pause();
      }
    }
  }
  if (seekPromises.length > 0) {
    await Promise.all(seekPromises);
  }
}
