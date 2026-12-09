import { createDefaultAtmosphereConfig } from '../effects/atmosphere';
import { createDefaultOverlayFilterConfig } from '../effects/overlayFilter';
import { getModularEffect } from '../effects/registry';
import type {
  AspectRatioDef,
  AspectRatioKey,
  GlobalEffects,
  Layer,
  LayerType,
} from '../types/visualizer';
import { createDefaultLyricsConfig } from '../utils/lyricsEngine';
import { createDefaultSlideshowConfig } from '../utils/slideshowEngine';

export const DEFAULT_FX: GlobalEffects = {
  glow: 0.4,
  shake: 0,
  hue: 0,
  vig: 0.35,
  flash: 0.12,
  bassGlow: 0.15,
  saturation: 1,
  contrast: 1,
  temperature: 0,
  lut: 'none',
  bloom: 0,
  trails: 0,
  blur: 0,
  tintOpacity: 0,
  tintColor: '#00f0ff',
  grain: 0,
  scanlines: 0,
  edgePulse: 0.2,
  glitch: 0,
  chromatic: 0,
  lightRays: 0,
  mirror: 0,
  invertBeat: 0,
  waveWarp: 0,
  chromaticOnBeat: false,
  glitchOnBeat: true,
  scanlinesOnBeat: false,
  blurOnBeat: false,
};

export const FX_PRESETS: Record<string, { label: string; fx: Partial<GlobalEffects> }> = {
  clean: {
    label: 'სუფთა',
    fx: { ...DEFAULT_FX },
  },
  neon: {
    label: 'ნეონი',
    fx: {
      ...DEFAULT_FX,
      glow: 0.78,
      flash: 0.22,
      bassGlow: 0.35,
      saturation: 1.25,
      contrast: 1.12,
      edgePulse: 0.55,
      vig: 0.45,
    },
  },
  cinematic: {
    label: 'კინო',
    fx: {
      ...DEFAULT_FX,
      glow: 0.3,
      flash: 0.05,
      bassGlow: 0.1,
      saturation: 0.95,
      contrast: 1.16,
      vig: 0.65,
      grain: 0.18,
      scanlines: 0.12,
      edgePulse: 0.1,
    },
  },
  bass: {
    label: 'ბას-იმპულსი',
    fx: {
      ...DEFAULT_FX,
      glow: 0.65,
      shake: 0.35,
      flash: 0.35,
      bassGlow: 0.5,
      edgePulse: 0.65,
      contrast: 1.1,
    },
  },
  off: {
    label: 'განულება',
    fx: {
      glow: 0,
      shake: 0,
      hue: 0,
      vig: 0,
      flash: 0,
      bassGlow: 0,
      saturation: 1,
      contrast: 1,
      tintOpacity: 0,
      tintColor: '#00f0ff',
      grain: 0,
      bloom: 0,
      trails: 0,
      scanlines: 0,
      edgePulse: 0,
      glitch: 0,
      chromatic: 0,
      lightRays: 0,
      mirror: 0,
      invertBeat: 0,
      waveWarp: 0,
    },
  },
  glitch: {
    label: 'კიბერ-გლიჩი',
    fx: {
      ...DEFAULT_FX,
      glow: 0.72,
      glitch: 0.65,
      chromatic: 0.55,
      edgePulse: 0.5,
      contrast: 1.15,
      scanlines: 0.18,
    },
  },
  synthwave: {
    label: 'რეტრო-სინთი',
    fx: {
      ...DEFAULT_FX,
      glow: 0.68,
      lightRays: 0.45,
      tintOpacity: 0.16,
      tintColor: '#ff2d75',
      saturation: 1.3,
      contrast: 1.14,
      scanlines: 0.22,
      vig: 0.5,
    },
  },
  heartBeat: {
    label: 'პულსაცია',
    fx: {
      ...DEFAULT_FX,
      glow: 0.62,
      bassGlow: 0.4,
      lightRays: 0.35,
      edgePulse: 0.55,
      tintColor: '#ff2d75',
      tintOpacity: 0.08,
      flash: 0.18,
    },
  },
  waveFlow: {
    label: 'ტალღისებრი',
    fx: {
      ...DEFAULT_FX,
      glow: 0.65,
      waveWarp: 0.45,
      bassGlow: 0.25,
      edgePulse: 0.4,
      saturation: 1.18,
    },
  },
  warmFolk: {
    label: 'Warm Folk LUT',
    fx: {
      ...DEFAULT_FX,
      lut: 'warmFolk',
      temperature: 28,
      bloom: 0.28,
      contrast: 1.12,
      saturation: 1.08,
      vig: 0.52,
      grain: 0.14,
    },
  },
  coldNight: {
    label: 'Cold Night LUT',
    fx: {
      ...DEFAULT_FX,
      lut: 'coldNight',
      temperature: -32,
      bloom: 0.3,
      contrast: 1.14,
      saturation: 0.96,
      vig: 0.56,
    },
  },
  retroLut: {
    label: 'Retro LUT',
    fx: {
      ...DEFAULT_FX,
      lut: 'retro',
      bloom: 0.32,
      contrast: 1.14,
      saturation: 1.24,
      scanlines: 0.16,
      chromatic: 0.22,
      chromaticOnBeat: true,
      grain: 0.16,
      vig: 0.46,
    },
  },
};

export const LAYER_LABELS: Record<LayerType, string> = {
  bg: 'ფონი / ბანერი',
  particles: 'ნაწილაკები',
  particleSpectrum: 'ნაწილაკების სპექტრი',
  circle: 'წრიული სპექტრი',
  heart: 'გულის სპექტრი',
  spectrum: 'აუდიო სპექტრი',
  ribbon: 'ტალღისებრი სპექტრი',
  mountain: 'მთის სპექტრი + პლეერი',
  mountainLines: 'ხაზოვანი სპექტრი + პლეერი',
  equalizer: 'ცენტრალური ეკვალაიზერი',
  logo: 'ცენტრალური ლოგო',
  text: 'წარწერა',
  lyrics: 'ლირიკა (ტექსტი)',
  bars: 'ბარები',
  wave: 'ტალღა',
  image: 'სურათი',
  ringSpectrum: 'წრიული რგოლ-სპექტრი',
  mirroredBars: 'სარკისებრი ბარები',
  particleBurst: 'ბიტ-აფეთქება (Particles)',
  waveformRibbon: 'მელოდიური ლენტი',
  shockwavePulse: 'შოკვეივ რგოლები',
  vocalAura: 'ვოკალური აურა',
  bassShakeZoom: 'ბას-შეიქი + ზუმი',
  chromaticSplit: 'ქრომატული RGB გაყოფა',
  neonTunnel: 'ნეონის გვირაბი',
  liquidBlob: 'თხევადი ფორმა (Blob)',
  glitchScanlines: 'გლიჩი + სკანლაინები',
  ledMatrix: 'LED მატრიცა (EQ Grid)',
  atmosphere: 'ატმოსფერო და ნაწილაკები',
  overlay: 'ფილტრი / Overlay',
  particleStorm: 'ნაწილაკების ქარიშხალი',
  tunnel3D: '3D ტუნელი',
  metaballBlobs: 'სითხისებრი ბლობები (Metaball)',
  auroraWave: 'აურორა (Aurora)',
  geometricMandala: 'გეომეტრიული მანდალა',
  terrainWave3D: '3D ტერენის ტალღა',
};

export const ASPECT_RATIOS: Record<AspectRatioKey, AspectRatioDef> = {
  '16:9': { key: '16:9', label: '16:9', sub: 'YouTube Full HD', w: 1920, h: 1080 },
  '9:16': { key: '9:16', label: '9:16', sub: 'Shorts / TikTok HD', w: 1080, h: 1920 },
  '1:1': { key: '1:1', label: '1:1', sub: 'Square HD', w: 1080, h: 1080 },
};

export const PALETTE = [
  '#00f0ff',
  '#ff2d75',
  '#8b5cf6',
  '#ffd166',
  '#06d6a0',
  '#ffffff',
  '#ff6b35',
  '#00FF00',
  '#0a0a14',
];

export const DARK_NEON_GRADIENTS: [string, string, string][] = [
  ['#090910', '#1a0b3d', 'Cyber Violet'],
  ['#050a14', '#083358', 'Deep Cyan'],
  ['#140414', '#4d0833', 'Neon Magenta'],
  ['#061412', '#064e3b', 'Emerald Night'],
  ['#0f0b08', '#42160c', 'Ember Dark'],
  ['#09090e', '#1e1b2e', 'Obsidian'],
];

export function createLayer(id: number, type: LayerType, overrides: Partial<Layer> = {}): Layer {
  const defaults: Layer = {
    id,
    type,
    vis: true,
    kf: [],
    x: 0.5,
    y: 0.5,
    w: 0.8,
    h: 0.4,
    rot: 0,
    op: 1,
    s: 1,
    sens: 1,
    color: '#00f0ff',
    color2: '#ff2d75',
    blend: 'source-over',
    text: 'SONG TITLE',
    size: 56,
    glow: 0.65,
    beatPulse: 0.45,
    mode: 'out',
    spin: 0.25,
    ring: 5,
    beatZoom: 0.9,
    showPlayer: true,
    audioSource: 'full',
    colorMode: 'gradient',
    smoothness: 0.55,
    intensity: 1,
    attack: 0.72,
    release: 0.28,
    paletteId: 'custom',
    hueDrift: 0,
    bgContrast: 0.35,
    bloomIntensity: 0.8,
    bgMode: 'gradient',
    gradAngle: 135,
    blur: 0,
    dim: 0.2,
    shake: 0,
    zoom: 0,
  };

  const typeSpecific: Partial<Layer> = {};
  if (type === 'bg') {
    Object.assign(typeSpecific, {
      bgMode: 'gradient',
      color: '#090912',
      color2: '#1a0b3d',
      blur: 0,
      dim: 0.2,
      shake: 0,
      zoom: 0,
      slideshow: createDefaultSlideshowConfig(),
    });
  } else if (type === 'particles') {
    Object.assign(typeSpecific, {
      w: 0.9,
      h: 0.9,
      color: '#ffd166',
      color2: '#ff2d75',
      blend: 'lighter',
    });
  } else if (type === 'particleSpectrum') {
    Object.assign(typeSpecific, {
      x: 0.5,
      y: 0.5,
      w: 1,
      h: 1,
      color: '#00f0ff',
      color2: '#ff2d75',
      mode: 'mirror',
      spin: 0.45,
      blend: 'lighter',
    });
  } else if (type === 'circle') {
    Object.assign(typeSpecific, {
      w: 0.62,
      h: 0.62,
      color: '#00f0ff',
      color2: '#ff2d75',
      mode: 'out',
      blend: 'lighter',
    });
  } else if (type === 'heart') {
    Object.assign(typeSpecific, {
      w: 0.64,
      h: 0.64,
      color: '#ff2d75',
      color2: '#00f0ff',
      mode: 'out',
      spin: 0.35,
      blend: 'lighter',
    });
  } else if (type === 'spectrum') {
    Object.assign(typeSpecific, {
      y: 0.55,
      w: 0.92,
      h: 0.48,
      color: '#00f0ff',
      color2: '#ff2d75',
      mode: 'mirror',
      spin: 0.3,
      blend: 'lighter',
    });
  } else if (type === 'ribbon') {
    Object.assign(typeSpecific, {
      y: 0.56,
      w: 0.96,
      h: 0.44,
      color: '#00f0ff',
      color2: '#8b5cf6',
      mode: 'mirror',
      spin: 0.45,
      blend: 'lighter',
    });
  } else if (type === 'mountain' || type === 'mountainLines') {
    Object.assign(typeSpecific, {
      y: 0.58,
      w: 0.84,
      h: 0.42,
      color: '#ffffff',
      color2: '#ffffff',
      showPlayer: true,
      blend: 'source-over',
    });
  } else if (type === 'equalizer') {
    Object.assign(typeSpecific, {
      y: 0.54,
      w: 0.82,
      h: 0.38,
      color: '#ffffff',
      color2: '#00f0ff',
      blend: 'source-over',
    });
  } else if (type === 'logo') {
    Object.assign(typeSpecific, {
      w: 0.28,
      h: 0.28,
      color: '#12121f',
      color2: '#00f0ff',
      ring: 5,
      spin: 0.2,
      beatZoom: 0.9,
    });
  } else if (type === 'text') {
    Object.assign(typeSpecific, {
      y: 0.85,
      text: 'WAVE STUDIO',
      size: 54,
      color: '#ffffff',
      color2: '#00f0ff',
      glow: 0.7,
      beatPulse: 0.4,
    });
  } else if (type === 'lyrics') {
    Object.assign(typeSpecific, {
      x: 0.5,
      y: 0.72,
      w: 0.88,
      h: 0.36,
      size: 46,
      color: '#ffffff',
      color2: '#00f0ff',
      glow: 0.65,
      beatPulse: 0.35,
      lyrics: createDefaultLyricsConfig(),
    });
  } else if (type === 'bars') {
    Object.assign(typeSpecific, {
      y: 0.76,
      h: 0.38,
      w: 0.92,
      color: '#ff2d75',
      color2: '#00f0ff',
    });
  } else if (type === 'wave') {
    Object.assign(typeSpecific, {
      y: 0.45,
      h: 0.28,
      w: 0.88,
      color: '#00f0ff',
      color2: '#ff2d75',
    });
  } else {
    const modular = getModularEffect(type);
    if (modular) {
      Object.assign(typeSpecific, modular.defaultProps);
    }
    if (type === 'atmosphere') {
      typeSpecific.atmosphere = createDefaultAtmosphereConfig();
    } else if (type === 'overlay') {
      typeSpecific.overlay = createDefaultOverlayFilterConfig();
    }
  }

  return {
    ...defaults,
    ...typeSpecific,
    ...overrides,
    ...(type === 'atmosphere'
      ? {
          atmosphere: createDefaultAtmosphereConfig({
            ...(typeSpecific.atmosphere || {}),
            ...(overrides.atmosphere || {}),
          }),
        }
      : {}),
    ...(type === 'overlay'
      ? {
          overlay: createDefaultOverlayFilterConfig({
            ...(typeSpecific.overlay || {}),
            ...(overrides.overlay || {}),
          }),
        }
      : {}),
  };
}

export interface PresetConfig {
  name: string;
  fx?: Partial<GlobalEffects>;
  build: (nextId: () => number) => Layer[];
}

export const PRESETS: Record<string, PresetConfig> = {
  'NCS Circle': {
    name: 'NCS Circle',
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'gradient',
        color: '#07070d',
        color2: '#1a0b3d',
        blur: 0,
        dim: 0.2,
        shake: 0,
        zoom: 0,
      }),
      createLayer(nextId(), 'particles', {
        color: '#ffd166',
        color2: '#ff2d75',
        w: 0.9,
        h: 0.9,
        blend: 'lighter',
      }),
      createLayer(nextId(), 'circle', {
        h: 0.62,
        w: 0.62,
        color: '#00f0ff',
        color2: '#ff2d75',
        mode: 'out',
        blend: 'lighter',
      }),
      createLayer(nextId(), 'logo', {
        h: 0.29,
        w: 0.29,
        color: '#11111d',
        color2: '#00f0ff',
        ring: 5,
        beatZoom: 0.95,
      }),
      createLayer(nextId(), 'text', {
        y: 0.86,
        text: 'SONG TITLE',
        size: 48,
        color: '#ffffff',
        color2: '#00f0ff',
        glow: 0.65,
        beatPulse: 0.35,
      }),
    ],
  },
  'Mountain Chroma': {
    name: 'Mountain Chroma',
    fx: { ...FX_PRESETS.off.fx, bassGlow: 0.25 },
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'solid',
        color: '#00FF00',
        color2: '#00FF00',
        dim: 0,
        sens: 0,
        shake: 0,
        zoom: 0,
      }),
      createLayer(nextId(), 'mountain', {
        y: 0.56,
        w: 0.82,
        h: 0.42,
        color: '#ffffff',
        color2: '#ffffff',
        showPlayer: true,
      }),
    ],
  },
  'Lines Chroma': {
    name: 'Lines Chroma',
    fx: { ...FX_PRESETS.off.fx, bassGlow: 0.25 },
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'solid',
        color: '#00FF00',
        color2: '#00FF00',
        dim: 0,
        sens: 0,
        shake: 0,
        zoom: 0,
      }),
      createLayer(nextId(), 'mountainLines', {
        y: 0.56,
        w: 0.82,
        h: 0.42,
        color: '#ffffff',
        color2: '#ffffff',
        showPlayer: true,
      }),
    ],
  },
  'Neon Heart': {
    name: 'Neon Heart',
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'gradient',
        color: '#140414',
        color2: '#4d0833',
        blur: 0,
        dim: 0.2,
        shake: 0,
        zoom: 0,
      }),
      createLayer(nextId(), 'particles', {
        color: '#ff2d75',
        color2: '#ffd166',
        w: 0.9,
        h: 0.9,
        blend: 'lighter',
      }),
      createLayer(nextId(), 'heart', {
        h: 0.66,
        w: 0.66,
        color: '#ff2d75',
        color2: '#00f0ff',
        mode: 'out',
        spin: 0.35,
        blend: 'lighter',
      }),
      createLayer(nextId(), 'logo', {
        h: 0.24,
        w: 0.24,
        y: 0.49,
        color: '#140818',
        color2: '#ff2d75',
        ring: 4,
        beatZoom: 0.9,
      }),
      createLayer(nextId(), 'text', {
        y: 0.88,
        text: 'HEARTBEAT',
        size: 46,
        color: '#ffffff',
        color2: '#ff2d75',
        glow: 0.75,
        beatPulse: 0.4,
      }),
    ],
  },
  'Spectrum Wave': {
    name: 'Spectrum Wave',
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'gradient',
        color: '#050a14',
        color2: '#083358',
        blur: 0,
        dim: 0.15,
        shake: 0,
        zoom: 0,
      }),
      createLayer(nextId(), 'ribbon', {
        y: 0.55,
        w: 0.98,
        h: 0.46,
        color: '#00f0ff',
        color2: '#8b5cf6',
        mode: 'in',
        spin: 0.55,
        blend: 'lighter',
      }),
      createLayer(nextId(), 'spectrum', {
        y: 0.56,
        w: 0.9,
        h: 0.45,
        color: '#00f0ff',
        color2: '#ff2d75',
        mode: 'mirror',
        blend: 'lighter',
      }),
      createLayer(nextId(), 'text', {
        y: 0.16,
        text: 'AUDIO SPECTRUM',
        size: 46,
        color: '#ffffff',
        color2: '#00f0ff',
        glow: 0.75,
        beatPulse: 0.35,
      }),
    ],
  },
  'Particle Spectrum': {
    name: 'Particle Spectrum',
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'gradient',
        color: '#05060f',
        color2: '#160b2e',
        blur: 0,
        dim: 0.2,
        shake: 0,
        zoom: 0,
      }),
      createLayer(nextId(), 'particleSpectrum', {
        x: 0.5,
        y: 0.5,
        w: 1,
        h: 1,
        color: '#00f0ff',
        color2: '#ff2d75',
        mode: 'mirror',
        spin: 0.45,
        sens: 1.2,
        blend: 'lighter',
      }),
      createLayer(nextId(), 'text', {
        y: 0.5,
        text: 'PARTICLE SPECTRUM',
        size: 52,
        color: '#ffffff',
        color2: '#00f0ff',
        glow: 0.8,
        beatPulse: 0.45,
      }),
    ],
  },
  'Neon Pulse': {
    name: 'Neon Pulse',
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'gradient',
        color: '#060c18',
        color2: '#3a0ca3',
        dim: 0.2,
      }),
      createLayer(nextId(), 'bars', {
        y: 0.76,
        h: 0.42,
        w: 0.92,
        color: '#ff2d75',
        color2: '#00f0ff',
      }),
      createLayer(nextId(), 'wave', {
        y: 0.3,
        h: 0.24,
        w: 0.84,
        color: '#ffd166',
        color2: '#ff2d75',
      }),
      createLayer(nextId(), 'text', {
        y: 0.16,
        text: 'NEON PULSE',
        size: 52,
        color: '#ffffff',
        color2: '#ff2d75',
        glow: 0.8,
        beatPulse: 0.5,
      }),
    ],
  },
  Minimal: {
    name: 'Minimal',
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'solid',
        color: '#0a0a0e',
        color2: '#141422',
        dim: 0,
      }),
      createLayer(nextId(), 'wave', {
        y: 0.5,
        h: 0.32,
        w: 0.9,
        color: '#ffffff',
        color2: '#00f0ff',
      }),
      createLayer(nextId(), 'text', {
        y: 0.82,
        text: 'MINIMAL SESSION',
        size: 38,
        color: '#e5e7eb',
        color2: '#00f0ff',
        glow: 0.35,
        beatPulse: 0.2,
      }),
    ],
  },
  Neon: {
    name: 'Neon',
    fx: { ...FX_PRESETS.neon.fx },
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'gradient',
        color: '#060512',
        color2: '#1b0636',
        dim: 0.2,
      }),
      createLayer(nextId(), 'neonTunnel', { spin: 0.85, colorMode: 'auto' }),
      createLayer(nextId(), 'vocalAura', { op: 0.72 }),
      createLayer(nextId(), 'ringSpectrum', { audioSource: 'bass', colorMode: 'auto' }),
      createLayer(nextId(), 'particleBurst', { op: 0.85 }),
      createLayer(nextId(), 'chromaticSplit', { intensity: 0.8 }),
      createLayer(nextId(), 'text', {
        y: 0.87,
        text: 'NEON NIGHT',
        size: 46,
        color: '#ffffff',
        color2: '#00f0ff',
        glow: 0.85,
      }),
    ],
  },
  Cinematic: {
    name: 'Cinematic',
    fx: { ...FX_PRESETS.cinematic.fx },
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'gradient',
        color: '#080b12',
        color2: '#1d1626',
        dim: 0.25,
      }),
      createLayer(nextId(), 'vocalAura', { color: '#ff2d75', color2: '#ffd166', op: 0.65 }),
      createLayer(nextId(), 'shockwavePulse', { color: '#ffd166', color2: '#ff2d75' }),
      createLayer(nextId(), 'waveformRibbon', {
        y: 0.54,
        color: '#ffd166',
        color2: '#00f0ff',
        colorMode: 'gradient',
      }),
      createLayer(nextId(), 'bassShakeZoom', { intensity: 0.75 }),
      createLayer(nextId(), 'text', {
        y: 0.86,
        text: 'CINEMATIC',
        size: 44,
        color: '#f8fafc',
        color2: '#ffd166',
        glow: 0.5,
      }),
    ],
  },
  Retro: {
    name: 'Retro',
    fx: { ...FX_PRESETS.synthwave.fx },
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'gradient',
        color: '#120318',
        color2: '#3b0764',
        dim: 0.2,
      }),
      createLayer(nextId(), 'neonTunnel', { color: '#ff2d75', color2: '#ffd166', colorMode: 'gradient' }),
      createLayer(nextId(), 'ledMatrix', { y: 0.58, color: '#00f0ff', color2: '#ff2d75' }),
      createLayer(nextId(), 'glitchScanlines', { intensity: 0.85 }),
      createLayer(nextId(), 'text', {
        y: 0.16,
        text: 'RETRO WAVE',
        size: 48,
        color: '#ffffff',
        color2: '#ff2d75',
        glow: 0.85,
      }),
    ],
  },
  'Georgian Folk': {
    name: 'Georgian Folk',
    fx: {
      ...DEFAULT_FX,
      glow: 0.45,
      vig: 0.58,
      bassGlow: 0.22,
      saturation: 1.08,
      contrast: 1.12,
      tintColor: '#d4a359',
      tintOpacity: 0.06,
      grain: 0.12,
    },
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'gradient',
        color: '#1b0b0e',
        color2: '#3d1e12',
        gradAngle: 155,
        dim: 0.22,
      }),
      createLayer(nextId(), 'particles', {
        color: '#ffd166',
        color2: '#d4a359',
        w: 0.92,
        h: 0.92,
        op: 0.7,
        blend: 'lighter',
      }),
      createLayer(nextId(), 'vocalAura', {
        color: '#d4a359',
        color2: '#9e2a2b',
        audioSource: 'vocal',
        op: 0.68,
      }),
      createLayer(nextId(), 'waveformRibbon', {
        y: 0.48,
        color: '#ffd166',
        color2: '#e07a5f',
        audioSource: 'melody',
        colorMode: 'palette',
        paletteId: 'georgianFolk',
        effectPreset: 'cinematic',
      }),
      createLayer(nextId(), 'lyrics', {
        y: 0.76,
        w: 0.86,
        size: 46,
        color: '#fff6e0',
        color2: '#ffd166',
        glow: 0.55,
        lyrics: {
          ...createDefaultLyricsConfig(),
          fontFamily: 'Noto Serif Georgian',
          animation: 'karaoke',
          highlightColor: '#ffd166',
          strokeColor: '#1a0a0c',
          strokeWidth: 3.5,
        },
      }),
    ],
  },
  'Storm + Aurora': {
    name: 'Storm + Aurora',
    fx: {
      ...DEFAULT_FX,
      glow: 0.72,
      bloom: 0.35,
      trails: 0.42,
      chromatic: 0.18,
      chromaticOnBeat: true,
      vig: 0.4,
    },
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'gradient',
        color: '#040812',
        color2: '#0b1e2e',
        gradAngle: 165,
        dim: 0.25,
      }),
      createLayer(nextId(), 'auroraWave', {
        paletteId: 'aurora',
        colorMode: 'palette',
        color: '#00f5d4',
        color2: '#9b5de5',
        blend: 'screen',
        op: 0.88,
      }),
      createLayer(nextId(), 'particleStorm', {
        paletteId: 'aurora',
        colorMode: 'palette',
        color: '#00bbf9',
        color2: '#f15bb5',
        blend: 'lighter',
        op: 0.92,
      }),
    ],
  },
  'Tunnel + Mandala': {
    name: 'Tunnel + Mandala',
    fx: {
      ...DEFAULT_FX,
      glow: 0.78,
      bloom: 0.4,
      trails: 0.35,
      glitch: 0.28,
      glitchOnBeat: true,
      vig: 0.45,
    },
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'solid',
        color: '#05050d',
      }),
      createLayer(nextId(), 'tunnel3D', {
        paletteId: 'neon',
        colorMode: 'palette',
        color: '#00f0ff',
        color2: '#ff2d75',
        blend: 'screen',
        op: 0.85,
      }),
      createLayer(nextId(), 'geometricMandala', {
        paletteId: 'neon',
        colorMode: 'palette',
        color: '#00f0ff',
        color2: '#8b5cf6',
        blend: 'lighter',
        op: 0.95,
      }),
    ],
  },
  'Metaball + Terrain': {
    name: 'Metaball + Terrain',
    fx: {
      ...DEFAULT_FX,
      glow: 0.75,
      bloom: 0.38,
      trails: 0.3,
      chromatic: 0.22,
      chromaticOnBeat: true,
      tintColor: '#ff6b35',
      vig: 0.42,
    },
    build: (nextId) => [
      createLayer(nextId(), 'bg', {
        bgMode: 'gradient',
        color: '#110618',
        color2: '#240b2c',
        gradAngle: 150,
        dim: 0.2,
      }),
      createLayer(nextId(), 'metaballBlobs', {
        paletteId: 'sunset',
        colorMode: 'palette',
        color: '#ff6b35',
        color2: '#ff2d75',
        blend: 'screen',
        op: 0.82,
      }),
      createLayer(nextId(), 'terrainWave3D', {
        paletteId: 'sunset',
        colorMode: 'palette',
        color: '#ffd166',
        color2: '#ff2d75',
        blend: 'screen',
        op: 0.96,
      }),
    ],
  },
};
