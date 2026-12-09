import type { EffectPresetStyle, Layer, LayerType } from '../types/visualizer';

export interface EffectStylePresetDef {
  key: EffectPresetStyle;
  label: string;
  desc: string;
  patch: Partial<Layer>;
}

export const GLOBAL_EFFECT_STYLE_PRESETS: EffectStylePresetDef[] = [
  {
    key: 'soft',
    label: 'Soft',
    desc: 'რბილი დინება და ხავერდოვანი დაცემა',
    patch: {
      sens: 0.9,
      smoothness: 0.78,
      attack: 0.42,
      release: 0.74,
      intensity: 0.84,
      glow: 0.6,
      bloomIntensity: 0.65,
      hueDrift: 0.15,
    },
  },
  {
    key: 'punchy',
    label: 'Punchy',
    desc: 'სწრაფი ბიტ-რეაქცია და მკვეთრი იმპულსი',
    patch: {
      sens: 1.25,
      smoothness: 0.42,
      attack: 0.92,
      release: 0.26,
      intensity: 1.22,
      glow: 0.85,
      bloomIntensity: 0.9,
      hueDrift: 0.35,
    },
  },
  {
    key: 'cinematic',
    label: 'Cinematic',
    desc: 'კინემატოგრაფიული ბალანსი და ღრმა ბლუმი',
    patch: {
      sens: 1.05,
      smoothness: 0.7,
      attack: 0.64,
      release: 0.62,
      intensity: 1.08,
      glow: 0.95,
      bloomIntensity: 1.1,
      hueDrift: 0.45,
      bgContrast: 0.45,
    },
  },
  {
    key: 'aggressive',
    label: 'Aggressive',
    desc: 'მაქსიმალური დრაივი EDM / Trap ბიტებისთვის',
    patch: {
      sens: 1.55,
      smoothness: 0.26,
      attack: 1.0,
      release: 0.16,
      intensity: 1.48,
      glow: 1.15,
      bloomIntensity: 1.25,
      hueDrift: 0.8,
      bgContrast: 0.55,
    },
  },
];

const PER_EFFECT_PRESETS: Partial<Record<LayerType, Partial<Record<EffectPresetStyle, Partial<Layer>>>>> = {
  ringSpectrum: {
    soft: { spin: 0.2, audioSource: 'vocal', mode: 'out' },
    punchy: { spin: 0.45, audioSource: 'bass', mode: 'out' },
    cinematic: { spin: 0.3, audioSource: 'full', mode: 'mirror' },
    aggressive: { spin: 0.95, audioSource: 'bass', mode: 'mirror' },
  },
  mirroredBars: {
    soft: { audioSource: 'melody', smoothness: 0.82 },
    punchy: { audioSource: 'full', attack: 0.95, release: 0.24 },
    cinematic: { audioSource: 'full', bloomIntensity: 1.15 },
    aggressive: { audioSource: 'bass', sens: 1.6, intensity: 1.5 },
  },
  waveformRibbon: {
    soft: { spin: 0.4, audioSource: 'vocal', smoothness: 0.84 },
    punchy: { spin: 0.85, audioSource: 'melody', attack: 0.88 },
    cinematic: { spin: 0.6, audioSource: 'melody', bloomIntensity: 1.18 },
    aggressive: { spin: 1.35, audioSource: 'full', intensity: 1.5 },
  },
};

export function getCalibratedEffectPresetPatch(
  type: LayerType,
  style: EffectPresetStyle
): Partial<Layer> {
  const base = GLOBAL_EFFECT_STYLE_PRESETS.find((p) => p.key === style)?.patch || {};
  const specific = PER_EFFECT_PRESETS[type]?.[style] || {};
  return {
    ...base,
    ...specific,
    effectPreset: style,
  };
}
