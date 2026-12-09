import { resolveEffectColors, resolveEffectParams, TAU } from './colorUtils';
import { getLayerMotionState, stepSpring, updateEnvelope } from './motionEngine';
import type { EffectDefinition } from './types';
import { sharedWebGLEngine } from './webglShaderEngine';

export const tunnel3DEffect: EffectDefinition = {
  type: 'tunnel3D',
  label: '3D ტუნელი',
  shortDesc: 'GPU WebGL ჰიპერ-გვირაბი ბასის აჩქარებით და ტრებლ-სხივებით',
  category: 'geometry',
  defaultProps: {
    w: 1,
    h: 1,
    sens: 1.15,
    intensity: 1,
    spin: 0.7,
    glow: 0.9,
    bloomIntensity: 0.85,
    smoothness: 0.6,
    attack: 0.75,
    release: 0.3,
    audioSource: 'full',
    colorMode: 'palette',
    paletteId: 'neon',
    blend: 'screen',
  },
  render(rc) {
    const { ctx, layer, w, h, t, opacity, qualityScale, analysis } = rc;
    const p = resolveEffectParams(rc);
    const st = getLayerMotionState(layer.id, t);

    const bassSmooth = updateEnvelope(
      st,
      Math.min(1.4, (analysis.subBass * 0.55 + analysis.bass * 0.6) * p.agc * p.sens),
      p.attack,
      p.release,
      p.dt
    );
    const springBeat = stepSpring(st, p.kickPulse, analysis.kick ? 1.8 * p.intensity : 0, 150, 15, p.dt);
    const midSmooth = Math.min(1.3, analysis.mid * p.agc * p.sens);
    const trebleSmooth = Math.min(1.3, analysis.treble * p.agc * p.sens);

    const c1 = resolveEffectColors(layer, rc, 0.1);
    const c2 = resolveEffectColors(layer, rc, 0.55);
    const c3 = resolveEffectColors(layer, rc, 0.88);

    ctx.save();
    ctx.globalAlpha = opacity;

    const renderedGL = sharedWebGLEngine.renderToContext(
      ctx,
      'tunnel3D',
      -w * 0.5,
      -h * 0.5,
      w,
      h,
      qualityScale,
      {
        t,
        bass: Math.max(0, bassSmooth),
        mid: midSmooth,
        treble: trebleSmooth,
        beat: Math.max(0, springBeat),
        speed: p.speed,
        intensity: p.intensity,
        primaryHex: c1.primary,
        secondaryHex: c2.secondary,
        tertiaryHex: c3.primary,
      }
    );

    if (!renderedGL) {
      // Crisp Canvas2D fallback if WebGL is unavailable
      const rings = Math.max(8, Math.round(16 * qualityScale));
      const maxR = Math.hypot(w, h) * 0.55;
      const flow = (t * (0.9 + p.speed * 1.4)) % 1;
      for (let i = 0; i < rings; i++) {
        const u = ((i / rings + flow) % 1 + 1) % 1;
        const r = Math.pow(u, 2.1) * maxR * (1 + bassSmooth * 0.15);
        const rot = t * (0.35 + midSmooth * 0.6) + u * 2.4;
        ctx.strokeStyle = i % 2 === 0 ? c1.primary : c2.secondary;
        ctx.globalAlpha = opacity * Math.sin(u * Math.PI) * (0.5 + bassSmooth * 0.45);
        ctx.lineWidth = Math.max(1.2, (1.5 + u * 4) * (1 + trebleSmooth * 0.5));
        ctx.beginPath();
        for (let v = 0; v <= 8; v++) {
          const a = rot + (v / 8) * TAU;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (v === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }

    ctx.restore();
  },
};
