import { captureCanvasToPostBuffer, resolveEffectParams } from './colorUtils';
import type { EffectDefinition } from './types';

/**
 * 7. Bass Shake + Zoom
 * Post-effect applying punchy camera zoom and micro-shake driven by bass/kick energy.
 */
export const bassShakeZoomEffect: EffectDefinition = {
  type: 'bassShakeZoom',
  label: 'ბას-შეიქი + ზუმი',
  shortDesc: 'კამერის დინამიური ვიბრაცია და ზუმი ბასზე',
  category: 'post',
  isPostEffect: true,
  defaultProps: {
    w: 1,
    h: 1,
    audioSource: 'bass',
    smoothness: 0.45,
    intensity: 1,
    spin: 1,
    op: 1,
    blend: 'source-over',
  },
  render: (rc) => {
    const { ctx, W, H, t, analysis } = rc;
    const params = resolveEffectParams(rc);
    const pulse = Math.min(1.5, analysis.bass * 0.65 + params.kickPulse * 0.55);
    if (pulse <= 0.02) return;

    const snap = captureCanvasToPostBuffer(ctx.canvas);
    if (!snap) return;

    const zoom = 1 + pulse * 0.085 * params.intensity;
    const shakeMag = pulse * pulse * 18 * params.intensity * rc.resScale;
    const dx = Math.sin(t * 47.3) * shakeMag;
    const dy = Math.cos(t * 53.7) * shakeMag;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    ctx.translate(cw / 2 + (dx / W) * cw, ch / 2 + (dy / H) * ch);
    ctx.scale(zoom, zoom);
    ctx.drawImage(snap.canvas, -cw / 2, -ch / 2, cw, ch);
    ctx.restore();
  },
};
