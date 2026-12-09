import { resolveEffectColors, resolveEffectParams } from './colorUtils';
import { getLayerMotionState, stepSpring, updateEnvelope } from './motionEngine';
import type { EffectDefinition } from './types';
import { sharedWebGLEngine } from './webglShaderEngine';

export const auroraWaveEffect: EffectDefinition = {
  type: 'auroraWave',
  label: 'აურორა (Aurora)',
  shortDesc: 'ჩრდილოეთის ნათების სხივები ბასზე მოზღვავებული ტალღებით',
  category: 'spectrum',
  defaultProps: {
    w: 1,
    h: 1,
    sens: 1.1,
    intensity: 1,
    spin: 0.55,
    glow: 0.85,
    bloomIntensity: 0.8,
    smoothness: 0.72,
    attack: 0.65,
    release: 0.42,
    audioSource: 'full',
    colorMode: 'palette',
    paletteId: 'aurora',
    blend: 'screen',
  },
  render(rc) {
    const { ctx, layer, w, h, t, opacity, qualityScale, analysis } = rc;
    const p = resolveEffectParams(rc);
    const st = getLayerMotionState(layer.id, t);

    const bassSmooth = updateEnvelope(
      st,
      Math.min(1.4, (analysis.subBass * 0.45 + analysis.bass * 0.65) * p.agc * p.sens),
      p.attack,
      p.release,
      p.dt
    );
    const springBeat = stepSpring(st, p.kickPulse, analysis.kick ? 1.5 * p.intensity : 0, 110, 12, p.dt);
    const midSmooth = Math.min(1.3, (analysis.mid * 0.65 + analysis.vocal * 0.45) * p.agc * p.sens);
    const trebleSmooth = Math.min(1.4, (analysis.treble * 0.75 + analysis.highMid * 0.4) * p.agc * p.sens);

    const c1 = resolveEffectColors(layer, rc, 0.08);
    const c2 = resolveEffectColors(layer, rc, 0.48);
    const c3 = resolveEffectColors(layer, rc, 0.84);

    ctx.save();
    ctx.globalAlpha = opacity;

    const renderedGL = sharedWebGLEngine.renderToContext(
      ctx,
      'auroraWave',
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
      // Smooth Canvas2D curtain fallback
      const ribbons = 3;
      const steps = Math.max(20, Math.round(42 * qualityScale));
      for (let r = 0; r < ribbons; r++) {
        const yBase = (-0.25 + r * 0.16) * h;
        const grad = ctx.createLinearGradient(0, yBase - h * 0.25, 0, yBase + h * 0.15);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.6, r === 0 ? c1.primary : r === 1 ? c2.secondary : c3.primary);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.globalAlpha = opacity * (0.34 + bassSmooth * 0.35);
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = (u - 0.5) * w;
          const y =
            yBase +
            Math.sin(u * 6 + t * (0.8 + r * 0.3) + midSmooth * 2) * h * (0.06 + bassSmooth * 0.07);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.lineTo(w * 0.5, yBase - h * 0.28);
        ctx.lineTo(-w * 0.5, yBase - h * 0.28);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  },
};
