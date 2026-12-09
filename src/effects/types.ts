import type {
  AudioSource,
  ColorMode,
  EffectPresetStyle,
  GlobalEffects,
  Layer,
  LayerType,
} from '../types/visualizer';
import type { AudioAnalysis } from '../utils/audioAnalyzer';

export type EffectCategory = 'spectrum' | 'particles' | 'geometry' | 'post';

export interface EffectRenderContext {
  ctx: CanvasRenderingContext2D;
  layer: Layer;
  W: number;
  H: number;
  w: number;
  h: number;
  t: number;
  opacity: number;
  resScale: number;
  qualityScale: number; // 0.55..1.0 adaptive mobile FPS scaler
  bgLuminance?: number; // 0..1 background perceived brightness for adaptive contrast
  analysis: AudioAnalysis;
  fx: GlobalEffects;
}

export interface EffectDefinition {
  type: LayerType;
  label: string;
  shortDesc: string;
  category: EffectCategory;
  isPostEffect?: boolean;
  defaultProps: Partial<Layer>;
  presets?: Partial<Record<EffectPresetStyle, Partial<Layer>>>;
  render: (rc: EffectRenderContext) => void;
}

export interface ResolvedEffectParams {
  sens: number;
  smoothness: number;
  attack: number;
  release: number;
  intensity: number;
  speed: number;
  glow: number;
  bloomIntensity: number;
  hueDrift: number;
  bgContrast: number;
  audioSource: AudioSource;
  colorMode: ColorMode;
  energy: number;
  rawEnergy: number;
  kickPulse: number;
  agc: number;
  dt: number;
}
