import { hexToRgbTuple, resolveEffectColors, resolveEffectParams, TAU } from './colorUtils';
import type { EffectDefinition } from './types';

/**
 * 6. Vocal Aura
 * Soft multi-layered volumetric halo reacting specifically to vocal presence (300Hz-3.4kHz).
 */
export const vocalAuraEffect: EffectDefinition = {
  type: 'vocalAura',
  label: 'ვოკალური აურა',
  shortDesc: 'ვოკალზე რეაგირებადი რბილი გამოსხივება',
  category: 'geometry',
  defaultProps: {
    w: 0.78,
    h: 0.78,
    color: '#ff2d75',
    color2: '#00f0ff',
    audioSource: 'vocal',
    colorMode: 'gradient',
    smoothness: 0.75,
    intensity: 1.2,
    glow: 1,
    spin: 0.4,
    blend: 'screen',
  },
  render: (rc) => {
    const { ctx, layer, w, h, t, analysis, opacity } = rc;
    const params = resolveEffectParams(rc);
    const vocalLevel = Math.min(1.4, (analysis.vocal * 0.7 + params.energy * 0.45));
    const maxR = (Math.min(w, h) / 2) * (0.58 + vocalLevel * 0.34);

    const colors = resolveEffectColors(layer, rc, t * 0.15);
    const [r1, g1, b1] = hexToRgbTuple(colors.primary);
    const [r2, g2, b2] = hexToRgbTuple(colors.secondary);

    ctx.save();
    const orbit = Math.sin(t * (0.8 + params.speed)) * maxR * 0.08;
    const gOuter = ctx.createRadialGradient(orbit, -orbit * 0.5, maxR * 0.06, 0, 0, maxR);
    const peakAlpha = Math.min(0.85, opacity * (0.14 + vocalLevel * 0.56));
    gOuter.addColorStop(0, `rgba(${r1},${g1},${b1},${peakAlpha})`);
    gOuter.addColorStop(0.45, `rgba(${r2},${g2},${b2},${peakAlpha * 0.55})`);
    gOuter.addColorStop(1, `rgba(${r2},${g2},${b2},0)`);

    ctx.fillStyle = gOuter;
    ctx.beginPath();
    ctx.arc(0, 0, maxR, 0, TAU);
    ctx.fill();

    // Inner breathing vocal core
    const innerR = maxR * (0.42 + analysis.vocal * 0.18);
    const gInner = ctx.createRadialGradient(0, 0, 0, 0, 0, innerR);
    gInner.addColorStop(0, `rgba(255,255,255,${Math.min(0.6, peakAlpha * 0.65)})`);
    gInner.addColorStop(0.5, `rgba(${r1},${g1},${b1},${peakAlpha * 0.5})`);
    gInner.addColorStop(1, `rgba(${r1},${g1},${b1},0)`);
    ctx.fillStyle = gInner;
    ctx.beginPath();
    ctx.arc(0, 0, innerR, 0, TAU);
    ctx.fill();
    ctx.restore();
  },
};
