export type LayerType =
  | 'bg'
  | 'particles'
  | 'particleSpectrum'
  | 'circle'
  | 'heart'
  | 'spectrum'
  | 'ribbon'
  | 'mountain'
  | 'mountainLines'
  | 'equalizer'
  | 'logo'
  | 'text'
  | 'lyrics'
  | 'bars'
  | 'wave'
  | 'image'
  // 12 Modular Avee-Style Audio-Reactive Effects
  | 'ringSpectrum'
  | 'mirroredBars'
  | 'particleBurst'
  | 'waveformRibbon'
  | 'shockwavePulse'
  | 'vocalAura'
  | 'bassShakeZoom'
  | 'chromaticSplit'
  | 'neonTunnel'
  | 'liquidBlob'
  | 'glitchScanlines'
  | 'ledMatrix'
  // Point 1 & Point 2 Modular Layers
  | 'atmosphere'
  | 'overlay'
  // 6 Premium Audio-Reactive Studio Effects
  | 'particleStorm'
  | 'tunnel3D'
  | 'metaballBlobs'
  | 'auroraWave'
  | 'geometricMandala'
  | 'terrainWave3D';

export type BgMode = 'solid' | 'gradient' | 'image' | 'slideshow';
export type CircleMode = 'out' | 'in' | 'mirror';
export type BlendMode = 'source-over' | 'lighter' | 'screen';
export type AspectRatioKey = '16:9' | '9:16' | '1:1';
export type ExportFps = 30 | 60;
export type TabKey = 'L' | 'B' | 'I' | 'E' | 'P';
export type AudioSource = 'bass' | 'vocal' | 'melody' | 'full';
export type ColorMode = 'solid' | 'gradient' | 'palette' | 'auto';
export type EffectPaletteId = 'custom' | 'neon' | 'sunset' | 'georgianFolk' | 'ice' | 'fire' | 'aurora';
export type EffectPresetStyle = 'soft' | 'punchy' | 'cinematic' | 'aggressive';
export type PreviewQuality = 'auto' | 'low' | 'medium' | 'high';

export type AtmosphereType =
  | 'sparks'
  | 'fog'
  | 'leaves'
  | 'dust'
  | 'snow'
  | 'rain'
  | 'godRays'
  | 'bubbles';

export interface AtmosphereConfig {
  type: AtmosphereType;
  count: number; // 10..260
  speed: number; // 0.1..3
  size: number; // 0.3..3
  windAngle: number; // -180..180 deg
  windForce: number; // 0..2
  depth: number; // 0..1 parallax depth spread
  burstOnBeat: boolean;
}

export type LutPreset = 'none' | 'warmFolk' | 'coldNight' | 'retro';

export interface OverlayFilterConfig {
  lut: LutPreset;
  temperature: number; // -100..100
  contrast: number; // 0.5..1.8
  saturation: number; // 0..2
  bloom: number; // 0..1
  vignette: number; // 0..1
  grain: number; // 0..1
  chromatic: number; // 0..1
  blur: number; // 0..1
  glitch: number; // 0..1
  scanlines: number; // 0..1
  chromaticOnBeat: boolean;
  glitchOnBeat: boolean;
  scanlinesOnBeat: boolean;
  blurOnBeat: boolean;
}

export interface AudioToolsConfig {
  trimStart: number; // seconds
  trimEnd: number; // 0 means full duration
  fadeIn: number; // seconds (0..10)
  fadeOut: number; // seconds (0..10)
  normalizeLufs: boolean;
  targetLufs: number; // e.g. -14
}

export type LyricAnimation = 'fade' | 'typewriter' | 'slide-up' | 'karaoke' | 'beat-pop';
export type LyricAlign = 'left' | 'center' | 'right';
export type LyricFontFamily =
  | 'Noto Sans Georgian'
  | 'Noto Serif Georgian'
  | 'Plus Jakarta Sans'
  | 'Sylfaen'
  | 'JetBrains Mono';

export interface LyricWord {
  text: string;
  startTime: number;
  endTime: number;
}

export interface LyricLine {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
  words?: LyricWord[];
}

export interface LyricsConfig {
  lines: LyricLine[];
  animation: LyricAnimation;
  fontFamily: LyricFontFamily;
  align: LyricAlign;
  strokeColor: string;
  strokeWidth: number;
  shadowBlur: number;
  showContextLines: boolean;
  contextOpacity: number;
  highlightColor: string;
}

export type SlideTransition = 'crossfade' | 'slide' | 'zoom' | 'glitch' | 'blur';
export type KenBurnsDirection =
  | 'zoom-in'
  | 'zoom-out'
  | 'pan-left'
  | 'pan-right'
  | 'pan-up'
  | 'pan-down';
export type SlideshowSwitchMode = 'time' | 'beat';

export interface SlideItem {
  id: string;
  name: string;
  mediaType: 'image' | 'gif' | 'video';
  src: string;
  duration: number;
  transition: SlideTransition;
  transitionDuration: number;
  kenBurns: boolean;
  kenBurnsDirection: KenBurnsDirection;
  kenBurnsSpeed: number;
  dominantColors: [string, string, string];
  _img?: HTMLImageElement | null;
  _video?: HTMLVideoElement | null;
  _mediaBlob?: Blob | null;
}

export interface SlideshowConfig {
  slides: SlideItem[];
  switchMode: SlideshowSwitchMode;
  intervalSec: number;
  beatsPerSwitch: number;
  autoColorSync: boolean;
}

export interface Keyframe {
  t: number;
  x: number;
  y: number;
  op: number;
  rot: number;
  s: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  r: number;
}

export interface Layer {
  id: number;
  type: LayerType;
  vis: boolean;
  kf: Keyframe[];
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  op: number;
  s: number;
  sens: number;
  color: string;
  color2: string;
  blend: BlendMode;

  // Text / Captions / Lyrics
  text: string;
  size: number;
  glow: number;
  beatPulse: number;
  lyrics?: LyricsConfig;

  // Circle, Heart, Spectrum, Ribbon, Mountain & Logo
  mode: CircleMode;
  spin: number;
  ring: number;
  beatZoom: number;
  showPlayer?: boolean;

  // Modular Audio-Reactive Effect Params
  audioSource?: AudioSource;
  colorMode?: ColorMode;
  smoothness?: number;
  intensity?: number;
  attack?: number; // 0.1..1
  release?: number; // 0.05..0.95
  paletteId?: EffectPaletteId;
  hueDrift?: number; // 0..2
  bgContrast?: number; // 0..1
  bloomIntensity?: number; // 0..1.5
  effectPreset?: EffectPresetStyle;

  // Point 1 & Point 2 Configs
  atmosphere?: AtmosphereConfig;
  overlay?: OverlayFilterConfig;

  // Background & Slideshow
  bgMode: BgMode;
  gradAngle: number;
  blur: number;
  dim: number;
  shake: number;
  zoom: number;
  slideshow?: SlideshowConfig;

  // Media & Pools
  src?: string;
  _img?: HTMLImageElement | null;
  _p?: Particle[];
}

export interface GlobalEffects {
  glow: number;
  shake: number;
  hue: number;
  vig: number;
  flash: number;
  bassGlow?: number;
  saturation?: number;
  contrast?: number;
  temperature?: number;
  lut?: LutPreset;
  bloom?: number;
  trails?: number;
  blur?: number;
  tintOpacity?: number;
  tintColor?: string;
  grain?: number;
  scanlines?: number;
  edgePulse?: number;
  glitch?: number;
  chromatic?: number;
  lightRays?: number;
  mirror?: number;
  invertBeat?: number;
  waveWarp?: number;
  chromaticOnBeat?: boolean;
  glitchOnBeat?: boolean;
  scanlinesOnBeat?: boolean;
  blurOnBeat?: boolean;
}

export interface SerializedProject {
  layers: Omit<Layer, '_img' | '_p'>[];
  fx: GlobalEffects;
  uid: number;
  audio?: Blob | null;
}

export interface AspectRatioDef {
  key: AspectRatioKey;
  label: string;
  sub: string;
  w: number;
  h: number;
}

export interface CircleHit {
  cx: number;
  cy: number;
  r: number;
}

export interface RectHit {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CanvasHitRegions {
  progressBar: RectHit | null;
  rewindBtn: CircleHit | null;
  playBtn: CircleHit | null;
  forwardBtn: CircleHit | null;
}
