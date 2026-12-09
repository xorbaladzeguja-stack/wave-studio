import { captureCanvasToPostBuffer, resolveEffectParams } from './colorUtils';
import type { EffectDefinition } from './types';

/**
 * 8. Chromatic Aberration / RGB Split
 * Post-effect splitting color channels horizontally/radially on beat/kick hits.
 */
export const chromaticSplitEffect: EffectDefinition = {
  type: 'chromaticSplit',
  label: 'ქრომატული RGB გაყოფა',
  shortDesc: 'ბიტზე ფერთა გაყოფა და RGB ეხო',
  category: 'post',
  isPostEffect: true,
  defaultProps: {
    w: 1,
    h: 1,
    color: '#ff2d75',
    color2: '#00f0ff',
    audioSource: 'bass',
    smoothness: 0.35,
    intensity: 1.1,
    op: 0.9,
    blend: 'screen',
  },
  render: (rc) => {
    const { ctx, opacity } = rc;
    const params = resolveEffectParams(rc);
    const power = Math.max(params.kickPulse, params.energy * 0.75);
    if (power <= 0.04) return;

    const snap = captureCanvasToPostBuffer(ctx.canvas);
    if (!snap) return;

    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    const shift = Math.round((2 + power * 18) * params.intensity * (cw / 1280));
    if (shift < 1) return;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(0.42, opacity * (0.14 + power * 0.28));

    // Left-shifted & right-shifted RGB echoes
    ctx.drawImage(snap.canvas, -shift, 0, cw, ch);
    ctx.drawImage(snap.canvas, shift, 0, cw, ch);

    // Subtle vertical cyan-magenta tint accent on strong kick
    if (power > 0.55) {
      ctx.globalAlpha = Math.min(0.2, opacity * (power - 0.5) * 0.35);
      ctx.drawImage(snap.canvas, 0, -shift * 0.5, cw, ch);
    }
    ctx.restore();
  },
};
