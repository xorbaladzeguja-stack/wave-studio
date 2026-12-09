import { resolveEffectColors, resolveEffectParams, TAU } from './colorUtils';
import { getLayerMotionState, stepSpring, updateEnvelope } from './motionEngine';
import type { EffectDefinition } from './types';
import { sharedWebGLEngine } from './webglShaderEngine';

export const metaballBlobsEffect: EffectDefinition = {
  type: 'metaballBlobs',
  label: 'სითხისებრი ბლობები (Metaball)',
  shortDesc: 'ორგანული WebGL სითხისებრი ფორმები სიხშირული შერწყმით',
  category: 'geometry',
  defaultProps: {
    w: 0.96,
    h: 0.96,
    sens: 1.15,
    intensity: 1,
    spin: 0.6,
    glow: 0.88,
    bloomIntensity: 0.9,
    smoothness: 0.68,
    attack: 0.72,
    release: 0.34,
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
      Math.min(1.4, (analysis.subBass * 0.5 + analysis.bass * 0.65) * p.agc * p.sens),
      p.attack,
      p.release,
      p.dt
    );
    const springBeat = stepSpring(st, p.kickPulse, analysis.kick ? 1.9 * p.intensity : 0, 125, 13, p.dt);
    const midSmooth = Math.min(1.3, analysis.mid * p.agc * p.sens);
    const trebleSmooth = Math.min(1.3, (analysis.treble * 0.7 + analysis.highMid * 0.4) * p.agc * p.sens);

    const c1 = resolveEffectColors(layer, rc, 0.15);
    const c2 = resolveEffectColors(layer, rc, 0.55);
    const c3 = resolveEffectColors(layer, rc, 0.85);

    ctx.save();
    ctx.globalAlpha = opacity;

    const renderedGL = sharedWebGLEngine.renderToContext(
      ctx,
      'metaballBlobs',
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
      // Smooth Canvas2D layered metaball fallback
      const blobs = Math.max(4, Math.round(7 * qualityScale));
      const baseR = Math.min(w, h) * (0.14 + bassSmooth * 0.08);
      for (let i = 0; i < blobs; i++) {
        const ang = t * (0.6 + i * 0.14) + i * (TAU / blobs);
        const dist = i === 0 ? 0 : baseR * (1.05 + 0.55 * Math.sin(t * 0.9 + i) + midSmooth * 0.5);
        const bx = Math.cos(ang) * dist;
        const by = Math.sin(ang * 1.15) * dist;
        const br = baseR * (i === 0 ? 1.3 : 0.65 + trebleSmooth * 0.25);
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, br * 1.4);
        g.addColorStop(0, i % 2 === 0 ? c1.primary : c2.secondary);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, br * 1.4, 0, TAU);
        ctx.fill();
      }
    }

    ctx.restore();
  },
};
