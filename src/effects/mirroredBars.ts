import { resolveEffectColors, resolveEffectParams } from './colorUtils';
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
 * 2. Mirrored Bars (Upgraded Broadcast Edition)
 * Symmetrical logarithmic A-weighted spectrum bars with edge tapering,
 * gravity-driven floating peak caps, specular center beam, floor reflection, and multi-pass bloom.
 */
export const mirroredBarsEffect: EffectDefinition = {
  type: 'mirroredBars',
  label: 'სარკისებრი ბარები',
  shortDesc: 'ლოგარითმული სიმეტრია, მცურავი პიკ-ქუდები და სარკის ანარეკლი',
  category: 'spectrum',
  defaultProps: {
    y: 0.54,
    w: 0.88,
    h: 0.44,
    color: '#00f0ff',
    color2: '#ff2d75',
    audioSource: 'full',
    colorMode: 'gradient',
    paletteId: 'neon',
    smoothness: 0.6,
    attack: 0.82,
    release: 0.28,
    intensity: 1.05,
    glow: 0.85,
    bloomIntensity: 0.9,
    hueDrift: 0.2,
    bgContrast: 0.4,
    blend: 'lighter',
  },
  render: (rc) => {
    const { ctx, layer, w, h, t, resScale, qualityScale, analysis, opacity } = rc;
    const params = resolveEffectParams(rc);
    const st = getLayerMotionState(layer.id, t);

    const n = Math.max(32, Math.round(78 * qualityScale));
    const env = updateEnvelope(st, params.rawEnergy, params.attack, params.release, params.dt);
    const springBounce = stepSpring(
      st,
      env * 0.08,
      analysis.kick ? 0.65 * Math.min(1.5, params.intensity) : 0,
      210,
      16,
      params.dt
    );

    const { bins, peaks } = updateSpectrumBins(st, analysis, params, n, {
      symmetricFromCenter: true,
      spatialBlend: 0.2,
      holdSec: 0.14,
      gravity: 1.5,
    });

    const step = w / n;
    const gap = Math.max(2 * resScale, step * 0.27);
    const barW = Math.max(2.4 * resScale, step - gap);
    const maxHalf = h * 0.46;
    const bounceGain = 1 + Math.max(-0.08, Math.min(0.28, springBounce));
    const boxW = Math.max(16, w * 1.1);
    const boxH = Math.max(16, h * 1.32);

    const colors0 = resolveEffectColors(layer, rc, 0);
    const colorsMid = resolveEffectColors(layer, rc, 0.45);
    const colorsEnd = resolveEffectColors(layer, rc, 0.9);

    drawWithMultiPassBloom(
      ctx,
      boxW,
      boxH,
      params.bloomIntensity,
      qualityScale,
      opacity,
      layer.blend || 'lighter',
      (bCtx) => {
        // Horizontal color gradient across bars with rich upper/lower luminance depth
        const upperGrad = bCtx.createLinearGradient(-w / 2, -maxHalf, w / 2, 0);
        upperGrad.addColorStop(0, colorsEnd.secondary);
        upperGrad.addColorStop(0.5, colors0.primary);
        upperGrad.addColorStop(1, colorsEnd.secondary);

        const lowerGrad = bCtx.createLinearGradient(-w / 2, 0, w / 2, maxHalf);
        lowerGrad.addColorStop(0, colorsMid.primary);
        lowerGrad.addColorStop(0.5, colors0.secondary);
        lowerGrad.addColorStop(1, colorsEnd.secondary);

        const capH = Math.max(2, 2.4 * resScale);
        const minHalf = Math.max(2.5, 3.2 * resScale);
        const radius = Math.min(barW * 0.5, 5 * resScale);

        for (let i = 0; i < n; i++) {
          const u = i / Math.max(1, n - 1);
          // Smooth edge taper so outer left/right ends blend organically
          const edgeEnv = 0.34 + 0.66 * Math.pow(Math.sin(u * Math.PI), 0.35);
          const shaped = easeOutExpo(Math.min(1, bins[i]));
          const peakShaped = easeOutExpo(Math.min(1, peaks[i]));

          const halfH = Math.max(minHalf, shaped * maxHalf * edgeEnv * bounceGain);
          const peakHalfH = Math.max(
            halfH + 4 * resScale,
            peakShaped * maxHalf * edgeEnv * bounceGain + 3 * resScale
          );
          const x = -w / 2 + i * step + gap * 0.5;

          // Upper active bar
          bCtx.globalAlpha = 0.96;
          bCtx.fillStyle = upperGrad;
          bCtx.beginPath();
          if (bCtx.roundRect) {
            bCtx.roundRect(x, -halfH, barW, halfH, [radius, radius, 1, 1]);
          } else {
            bCtx.rect(x, -halfH, barW, halfH);
          }
          bCtx.fill();

          // Lower mirrored reflection bar (softer depth alpha)
          bCtx.globalAlpha = 0.62;
          bCtx.fillStyle = lowerGrad;
          bCtx.beginPath();
          if (bCtx.roundRect) {
            bCtx.roundRect(x, 1.5 * resScale, barW, halfH * 0.92, [1, 1, radius, radius]);
          } else {
            bCtx.rect(x, 1.5 * resScale, barW, halfH * 0.92);
          }
          bCtx.fill();

          // Floating gravity-controlled peak-hold caps
          if (peaks[i] > 0.03) {
            const capColor = i % 2 === 0 ? colors0.primary : colorsMid.secondary;
            bCtx.globalAlpha = 0.92;
            bCtx.fillStyle = capColor;
            bCtx.beginPath();
            if (bCtx.roundRect) {
              bCtx.roundRect(x, -peakHalfH - capH, barW, capH, capH * 0.5);
            } else {
              bCtx.rect(x, -peakHalfH - capH, barW, capH);
            }
            bCtx.fill();

            // Faint lower peak mirror
            bCtx.globalAlpha = 0.42;
            bCtx.fillRect(x, peakHalfH * 0.92 + 3 * resScale, barW, capH * 0.85);
          }
        }

        // Specular center axis beam with edge fade + kick center flare
        const beamGrad = bCtx.createLinearGradient(-w / 2, 0, w / 2, 0);
        beamGrad.addColorStop(0, 'rgba(255,255,255,0)');
        beamGrad.addColorStop(0.25, colors0.primary);
        beamGrad.addColorStop(0.5, '#ffffff');
        beamGrad.addColorStop(0.75, colors0.secondary);
        beamGrad.addColorStop(1, 'rgba(255,255,255,0)');

        bCtx.globalAlpha = 0.72 + Math.min(0.28, params.kickPulse * 0.25);
        bCtx.fillStyle = beamGrad;
        bCtx.fillRect(-w / 2, -1.2 * resScale, w, 2.4 * resScale);

        if (params.kickPulse > 0.05) {
          const flareW = w * (0.28 + params.kickPulse * 0.18);
          const flareGrad = bCtx.createRadialGradient(0, 0, 1, 0, 0, flareW * 0.5);
          flareGrad.addColorStop(0, `rgba(255,255,255,${Math.min(0.65, params.kickPulse * 0.5)})`);
          flareGrad.addColorStop(1, 'rgba(255,255,255,0)');
          bCtx.globalAlpha = 1;
          bCtx.fillStyle = flareGrad;
          bCtx.fillRect(-flareW * 0.5, -18 * resScale, flareW, 36 * resScale);
        }
      }
    );
  },
};
