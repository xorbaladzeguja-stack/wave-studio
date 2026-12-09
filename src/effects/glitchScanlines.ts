import { captureCanvasToPostBuffer, resolveEffectColors, resolveEffectParams } from './colorUtils';
import type { EffectDefinition } from './types';

/**
 * 11. Glitch / Scanlines
 * Post-effect triggering horizontal slice glitches and CRT scanlines on strong beats/kicks.
 */
export const glitchScanlinesEffect: EffectDefinition = {
  type: 'glitchScanlines',
  label: 'გლიჩი + სკანლაინები',
  shortDesc: 'ძლიერ ბიტზე ციფრული გლიჩი და ხაზები',
  category: 'post',
  isPostEffect: true,
  defaultProps: {
    w: 1,
    h: 1,
    color: '#00f0ff',
    color2: '#ff2d75',
    audioSource: 'bass',
    smoothness: 0.3,
    intensity: 1.1,
    op: 0.9,
    blend: 'source-over',
  },
  render: (rc) => {
    const { ctx, layer, analysis, opacity } = rc;
    const params = resolveEffectParams(rc);
    const snap = captureCanvasToPostBuffer(ctx.canvas);
    if (!snap) return;

    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    const burst = Math.max(params.kickPulse, analysis.kick ? 1 : 0);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Slice displacements on beat hits
    if (burst > 0.32 || params.energy > 0.55) {
      const slices = Math.max(3, Math.floor(3 + burst * 8 * params.intensity));
      const maxShift = (14 + burst * 44) * params.intensity * (cw / 1280);
      const colors = resolveEffectColors(layer, rc, 0.5);

      for (let i = 0; i < slices; i++) {
        const sy = Math.floor(Math.random() * ch * 0.9);
        const sh = Math.max(4, Math.floor((6 + Math.random() * 28) * (ch / 720)));
        const dx = (Math.random() - 0.5) * 2 * maxShift;
        ctx.globalAlpha = opacity;
        ctx.drawImage(snap.canvas, 0, sy, cw, Math.min(sh, ch - sy), dx, sy, cw, Math.min(sh, ch - sy));

        if (i % 3 === 0) {
          ctx.globalAlpha = opacity * 0.24;
          ctx.fillStyle = i % 2 === 0 ? colors.primary : colors.secondary;
          ctx.fillRect(0, sy, cw, Math.max(2, sh * 0.3));
        }
      }
    }

    // Subtle crisp CRT horizontal scanlines
    ctx.globalAlpha = Math.min(0.45, opacity * (0.14 + burst * 0.2));
    ctx.fillStyle = '#000000';
    const step = Math.max(4, Math.round(6 * (ch / 720)));
    for (let y = 0; y < ch; y += step) {
      ctx.fillRect(0, y, cw, Math.max(1, Math.floor(step * 0.35)));
    }
    ctx.restore();
  },
};
