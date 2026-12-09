import { getSourceBinRange, sampleFreq } from '../utils/audioAnalyzer';
import { resolveEffectColors, resolveEffectParams } from './colorUtils';
import type { EffectDefinition } from './types';

/**
 * 12. Equalizer Grid / LED Matrix
 * Retro-modern segmented pixel LED matrix equalizer reacting across frequency columns.
 */
export const ledMatrixEffect: EffectDefinition = {
  type: 'ledMatrix',
  label: 'LED მატრიცა (EQ Grid)',
  shortDesc: 'პიქსელური LED ეკვალაიზერის ბადე',
  category: 'spectrum',
  defaultProps: {
    y: 0.55,
    w: 0.88,
    h: 0.46,
    color: '#06d6a0',
    color2: '#ff2d75',
    audioSource: 'full',
    colorMode: 'gradient',
    smoothness: 0.5,
    intensity: 1.1,
    glow: 0.75,
    blend: 'lighter',
  },
  render: (rc) => {
    const { ctx, layer, w, h, resScale, qualityScale, analysis, opacity } = rc;
    const params = resolveEffectParams(rc);
    const [bStart, bEnd] = getSourceBinRange(params.audioSource);

    const cols = Math.max(18, Math.round(32 * qualityScale));
    const rows = Math.max(10, Math.round(14 * qualityScale));
    const cellW = w / cols;
    const cellH = h / rows;
    const gapX = Math.max(2 * resScale, cellW * 0.18);
    const gapY = Math.max(2 * resScale, cellH * 0.22);
    const ledW = Math.max(2, cellW - gapX);
    const ledH = Math.max(2, cellH - gapY);
    const radius = Math.min(ledW, ledH, 4 * resScale) * 0.35;

    ctx.save();
    for (let c = 0; c < cols; c++) {
      const frac = c / (cols - 1);
      const idx = (bStart + Math.pow(frac, 1.35) * (bEnd - bStart)) * analysis.fd.length;
      const v = Math.min(1, sampleFreq(analysis.fd, idx) * params.sens * params.intensity);
      const litRows = Math.round(v * rows);
      const x = -w / 2 + c * cellW + gapX / 2;

      for (let r = 0; r < rows; r++) {
        const y = h / 2 - (r + 1) * cellH + gapY / 2;
        const isLit = r < litRows;
        const rowFrac = r / (rows - 1);
        const colSet = resolveEffectColors(layer, rc, rowFrac);

        if (isLit) {
          ctx.globalAlpha = opacity;
          ctx.fillStyle = rowFrac > 0.68 ? colSet.secondary : colSet.primary;
          if (params.glow > 0.2 && r === litRows - 1) {
            ctx.shadowColor = ctx.fillStyle;
            ctx.shadowBlur = params.glow * 14 * resScale;
          } else {
            ctx.shadowBlur = 0;
          }
        } else {
          ctx.shadowBlur = 0;
          ctx.globalAlpha = opacity * 0.08;
          ctx.fillStyle = colSet.primary;
        }

        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, y, ledW, ledH, radius);
        } else {
          ctx.rect(x, y, ledW, ledH);
        }
        ctx.fill();
      }
    }
    ctx.restore();
  },
};
