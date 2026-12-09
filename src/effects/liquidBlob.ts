import { getSourceBinRange, sampleFreq } from '../utils/audioAnalyzer';
import { hexToRgbTuple, resolveEffectColors, resolveEffectParams, TAU } from './colorUtils';
import type { EffectDefinition } from './types';

/**
 * 10. Liquid Blob
 * Organic closed Catmull/quadratic curve morphing smoothly with frequency bands & melody.
 */
export const liquidBlobEffect: EffectDefinition = {
  type: 'liquidBlob',
  label: 'თხევადი ფორმა (Blob)',
  shortDesc: 'სიხშირეებით დეფორმირებული ორგანული ფორმა',
  category: 'geometry',
  defaultProps: {
    w: 0.65,
    h: 0.65,
    color: '#00f0ff',
    color2: '#8b5cf6',
    audioSource: 'melody',
    colorMode: 'gradient',
    smoothness: 0.72,
    intensity: 1.1,
    glow: 0.85,
    spin: 0.55,
    blend: 'lighter',
  },
  render: (rc) => {
    const { ctx, layer, w, h, t, resScale, qualityScale, analysis, opacity } = rc;
    const params = resolveEffectParams(rc);
    const [bStart, bEnd] = getSourceBinRange(params.audioSource);
    const pts = Math.max(24, Math.round(44 * qualityScale));
    const baseR = (Math.min(w, h) / 2) * (0.5 + params.energy * 0.14);

    const coordsX = new Float32Array(pts);
    const coordsY = new Float32Array(pts);

    for (let i = 0; i < pts; i++) {
      const u = i / pts;
      const a = u * TAU + t * params.speed * 0.25;
      // Symmetric mirror over spectrum for seamless closed organic contour
      const sym = 1 - Math.abs(u * 2 - 1);
      const binIdx = (bStart + Math.pow(sym, 1.35) * (bEnd - bStart)) * analysis.fd.length;
      const freqAmp = sampleFreq(analysis.fd, binIdx) * params.sens;

      const organicWave =
        Math.sin(a * 3 + t * 2.1 * (0.4 + Math.abs(params.speed))) * 0.12 +
        Math.cos(a * 5 - t * 1.6) * 0.08;
      const r = baseR * (0.88 + organicWave + freqAmp * 0.42 * params.intensity);

      coordsX[i] = Math.cos(a) * r;
      coordsY[i] = Math.sin(a) * r;
    }

    const colors = resolveEffectColors(layer, rc, 0.25);
    const [r1, g1, b1] = hexToRgbTuple(colors.primary);
    const [r2, g2, b2] = hexToRgbTuple(colors.secondary);

    ctx.save();
    ctx.beginPath();
    const startX = (coordsX[pts - 1] + coordsX[0]) / 2;
    const startY = (coordsY[pts - 1] + coordsY[0]) / 2;
    ctx.moveTo(startX, startY);
    for (let i = 0; i < pts; i++) {
      const next = (i + 1) % pts;
      const xc = (coordsX[i] + coordsX[next]) / 2;
      const yc = (coordsY[i] + coordsY[next]) / 2;
      ctx.quadraticCurveTo(coordsX[i], coordsY[i], xc, yc);
    }
    ctx.closePath();

    const grad = ctx.createRadialGradient(0, 0, baseR * 0.1, 0, 0, baseR * 1.4);
    grad.addColorStop(0, `rgba(${r1},${g1},${b1},${Math.min(0.85, opacity * 0.52)})`);
    grad.addColorStop(1, `rgba(${r2},${g2},${b2},${Math.min(0.7, opacity * 0.28)})`);
    ctx.fillStyle = grad;
    ctx.fill();

    if (params.glow > 0.05) {
      ctx.shadowColor = colors.primary;
      ctx.shadowBlur = params.glow * 30 * resScale;
    }
    ctx.strokeStyle = colors.primary;
    ctx.globalAlpha = opacity;
    ctx.lineWidth = (3.2 + params.kickPulse * 2) * resScale;
    ctx.stroke();
    ctx.restore();
  },
};
