import { hslToCss, resolveEffectColors, resolveEffectParams, TAU } from './colorUtils';
import {
  drawWithMultiPassBloom,
  easeOutExpo,
  getLayerMotionState,
  stepSpring,
  updateEnvelope,
  updateSpectrumBins,
} from './motionEngine';
import type { EffectDefinition } from './types';

/**
 * 1. Circular Spectrum Ring (Upgraded Broadcast Edition)
 * Spring-driven beat recoil, logarithmic A-weighted spectrum with floating peak-hold dots,
 * counter-rotating vocal inner aura, specular core rim, and multi-pass offscreen additive bloom.
 */
export const circularRingEffect: EffectDefinition = {
  type: 'ringSpectrum',
  label: 'წრიული რგოლ-სპექტრი',
  shortDesc: 'ბასზე ზამბარიანი პულსაცია, პიკ-წერტილები და მრავალშრიანი ბლუმი',
  category: 'spectrum',
  defaultProps: {
    w: 0.64,
    h: 0.64,
    color: '#00f0ff',
    color2: '#ff2d75',
    audioSource: 'bass',
    colorMode: 'auto',
    paletteId: 'neon',
    smoothness: 0.55,
    attack: 0.78,
    release: 0.3,
    intensity: 1.1,
    glow: 0.85,
    bloomIntensity: 0.9,
    hueDrift: 0.25,
    bgContrast: 0.4,
    spin: 0.35,
    mode: 'out',
    blend: 'lighter',
  },
  render: (rc) => {
    const { ctx, layer, w, h, t, resScale, qualityScale, analysis, opacity } = rc;
    const params = resolveEffectParams(rc);
    const st = getLayerMotionState(layer.id, t);

    // Smooth energy envelope + damped spring recoil on kick beats (FPS-independent)
    const env = updateEnvelope(st, params.rawEnergy, params.attack, params.release, params.dt);
    const kickImpulse = analysis.kick ? 1.65 * Math.min(1.6, params.sens * params.intensity) : 0;
    const springVal = stepSpring(st, env * 0.28, kickImpulse, 175, 13.5, params.dt);
    const springScale = Math.max(-0.08, Math.min(0.45, springVal));

    const bassExpand =
      1 + easeOutExpo(Math.min(1, env * 0.42 + params.kickPulse * 0.38)) * 0.14 * params.intensity + springScale * 0.22;
    const minDim = Math.min(w, h);
    const baseR = minDim * 0.265 * bassExpand;
    const maxRayLen = minDim * 0.21 * Math.min(1.45, 0.7 + params.intensity * 0.32);

    const bars = Math.max(48, Math.round(128 * qualityScale));
    const { bins, peaks } = updateSpectrumBins(st, analysis, params, bars, {
      circularMirror: true,
      spatialBlend: 0.22,
      holdSec: 0.15,
      gravity: 1.45,
    });

    const vocalShift = analysis.vocal * 125 * params.intensity;
    const baseColors = resolveEffectColors(layer, rc, vocalShift / 360);
    const ringStroke =
      layer.colorMode === 'auto' && (!layer.paletteId || layer.paletteId === 'custom')
        ? hslToCss(analysis.melodyHue + vocalShift + t * params.hueDrift * 18, 95, 62)
        : baseColors.primary;

    const m = layer.mode || 'out';
    const rotOffset = t * params.speed * 0.55;
    const innerRot = -t * params.speed * 0.38;
    const boxSize = Math.max(12, minDim * 1.28);

    drawWithMultiPassBloom(
      ctx,
      boxSize,
      boxSize,
      params.bloomIntensity,
      qualityScale,
      opacity,
      layer.blend || 'lighter',
      (bCtx) => {
        // 1. Soft radial core ambient depth glow
        const coreGrad = bCtx.createRadialGradient(0, 0, baseR * 0.12, 0, 0, baseR * 1.42);
        coreGrad.addColorStop(0, hslToCss(analysis.melodyHue, 90, 58, 0.12 + params.kickPulse * 0.16));
        coreGrad.addColorStop(0.68, hslToCss(analysis.melodyHue + 40, 88, 52, 0.08 + env * 0.08));
        coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
        bCtx.fillStyle = coreGrad;
        bCtx.beginPath();
        bCtx.arc(0, 0, baseR * 1.42, 0, TAU);
        bCtx.fill();

        // 2. Inner counter-rotating segmented harmonic aura ring (vocal-reactive)
        const segCount = 12;
        const segSpan = TAU / segCount;
        const innerR = baseR * (0.83 + analysis.vocal * 0.05);
        bCtx.strokeStyle = baseColors.secondary;
        bCtx.lineWidth = Math.max(1.5, (1.8 + analysis.vocal * 2.2) * resScale);
        bCtx.lineCap = 'round';
        bCtx.globalAlpha = 0.45 + analysis.vocal * 0.4;
        for (let s = 0; s < segCount; s++) {
          const sa = s * segSpan + innerRot;
          bCtx.beginPath();
          bCtx.arc(0, 0, innerR, sa, sa + segSpan * 0.56);
          bCtx.stroke();
        }

        // 3. Logarithmic A-weighted tapered rays + orbiting peak-hold dots
        bCtx.globalAlpha = 1;
        bCtx.lineCap = 'round';
        const rayWidth = Math.max(1.8, (3.4 * resScale) / Math.max(0.75, qualityScale));
        bCtx.lineWidth = rayWidth;
        const dotRadius = Math.max(1.3, rayWidth * 0.56);

        for (let i = 0; i < bars; i++) {
          const frac = i / bars;
          const shaped = easeOutExpo(Math.min(1, bins[i]));
          const peakShaped = easeOutExpo(Math.min(1, peaks[i]));
          const a = frac * TAU - Math.PI / 2 + rotOffset;
          const cosA = Math.cos(a);
          const sinA = Math.sin(a);

          const len = 4 * resScale + shaped * maxRayLen;
          const peakLen = Math.max(len + 3 * resScale, 4 * resScale + peakShaped * maxRayLen);

          const s0 = m === 'in' ? baseR - len : m === 'mirror' ? baseR - len * 0.38 : baseR;
          const s1 = m === 'in' ? baseR : m === 'mirror' ? baseR + len * 0.68 : baseR + len;

          const c = resolveEffectColors(layer, rc, frac + analysis.vocal * 0.25);

          // Gradient ray tapering softly at tip
          const x0 = cosA * s0;
          const y0 = sinA * s0;
          const x1 = cosA * s1;
          const y1 = sinA * s1;
          const rg = bCtx.createLinearGradient(x0, y0, x1, y1);
          rg.addColorStop(0, ringStroke);
          rg.addColorStop(0.55, c.primary);
          rg.addColorStop(1, c.secondary);

          bCtx.strokeStyle = rg;
          bCtx.beginPath();
          bCtx.moveTo(x0, y0);
          bCtx.lineTo(x1, y1);
          bCtx.stroke();

          // Orbiting peak-hold jewel dot
          if (peaks[i] > 0.04) {
            const pDist =
              m === 'in'
                ? baseR - peakLen - 3 * resScale
                : m === 'mirror'
                  ? baseR + peakLen * 0.68 + 4 * resScale
                  : baseR + peakLen + 4 * resScale;
            bCtx.fillStyle = c.secondary;
            bCtx.globalAlpha = 0.72 + Math.min(0.28, peaks[i] * 0.3);
            bCtx.beginPath();
            bCtx.arc(cosA * pDist, sinA * pDist, dotRadius, 0, TAU);
            bCtx.fill();
            bCtx.globalAlpha = 1;
          }
        }

        // 4. Primary core ring + white-hot specular rim arc
        bCtx.strokeStyle = ringStroke;
        bCtx.lineWidth = Math.max(2, (3.6 + params.kickPulse * 2.6) * resScale);
        bCtx.beginPath();
        bCtx.arc(0, 0, baseR, 0, TAU);
        bCtx.stroke();

        bCtx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
        bCtx.lineWidth = Math.max(1, 1.35 * resScale);
        bCtx.beginPath();
        bCtx.arc(0, 0, baseR - 1.2 * resScale, -Math.PI * 0.78 + rotOffset * 0.5, -Math.PI * 0.12 + rotOffset * 0.5);
        bCtx.stroke();
      }
    );
  },
};
