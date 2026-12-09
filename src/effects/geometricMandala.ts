import { resolveEffectColors, resolveEffectParams, TAU } from './colorUtils';
import {
  drawWithMultiPassBloom,
  getLayerMotionState,
  stepSpring,
  updateEnvelope,
} from './motionEngine';
import type { EffectDefinition } from './types';

export const geometricMandalaEffect: EffectDefinition = {
  type: 'geometricMandala',
  label: 'გეომეტრიული მანდალა',
  shortDesc: 'კალეიდოსკოპური საკრალური გეომეტრია სიხშირეებზე სინქრონით',
  category: 'geometry',
  defaultProps: {
    w: 0.88,
    h: 0.88,
    sens: 1.15,
    intensity: 1,
    spin: 0.5,
    glow: 0.9,
    bloomIntensity: 1.0,
    smoothness: 0.65,
    attack: 0.76,
    release: 0.32,
    audioSource: 'full',
    colorMode: 'palette',
    paletteId: 'georgianFolk',
    blend: 'screen',
  },
  render(rc) {
    const { ctx, layer, w, h, t, opacity, resScale, qualityScale, analysis } = rc;
    const p = resolveEffectParams(rc);
    const st = getLayerMotionState(layer.id, t);

    const bassSmooth = updateEnvelope(
      st,
      Math.min(1.4, (analysis.subBass * 0.45 + analysis.bass * 0.65) * p.agc * p.sens),
      p.attack,
      p.release,
      p.dt
    );
    const springKick = stepSpring(st, bassSmooth, analysis.kick ? 1.8 * p.intensity : 0, 145, 14, p.dt);
    const midSmooth = Math.min(1.3, analysis.mid * p.agc * p.sens);
    const trebleSmooth = Math.min(1.4, (analysis.treble * 0.7 + analysis.highMid * 0.45) * p.agc * p.sens);

    const maxR = Math.min(w, h) * 0.44;
    const rings = qualityScale >= 0.7 ? 5 : 3;
    const baseSym = qualityScale >= 0.68 ? 12 : 8;

    const c1 = resolveEffectColors(layer, rc, 0.05);
    const c2 = resolveEffectColors(layer, rc, 0.48);
    const c3 = resolveEffectColors(layer, rc, 0.85);

    const drawGeometry = (bCtx: CanvasRenderingContext2D) => {
      bCtx.lineCap = 'round';
      bCtx.lineJoin = 'round';

      // 1. Bass-driven Sacred Core & Kick Pulse Rings
      const coreR = maxR * (0.16 + bassSmooth * 0.09 + Math.max(0, springKick) * 0.05);
      bCtx.strokeStyle = c1.primary;
      bCtx.lineWidth = Math.max(1.8, 3 * resScale);
      bCtx.beginPath();
      bCtx.arc(0, 0, coreR, 0, TAU);
      bCtx.stroke();

      // 2. Counter-rotating Sacred Polygons & Lotus Petals (Mid-driven morph)
      for (let r = 0; r < rings; r++) {
        const ringFrac = (r + 1) / rings;
        const rad = maxR * (0.24 + ringFrac * 0.68) * (1 + bassSmooth * 0.1 * (1 - ringFrac * 0.4));
        const dir = r % 2 === 0 ? 1 : -1;
        const rot = t * (0.18 + p.speed * 0.35 + midSmooth * 0.25) * dir * (1 + r * 0.15);
        const sym = r % 2 === 0 ? baseSym : Math.max(6, Math.round(baseSym * 0.75));
        const col = r % 3 === 0 ? c1.primary : r % 3 === 1 ? c2.secondary : c3.primary;

        bCtx.strokeStyle = col;
        bCtx.lineWidth = Math.max(1.2, (2.4 - r * 0.25) * resScale);

        // Rotating Star Polygon
        bCtx.beginPath();
        for (let i = 0; i <= sym; i++) {
          const a = rot + (i / sym) * TAU;
          const petalMod =
            i % 2 === 0 ? 1 + midSmooth * 0.16 : 0.76 - bassSmooth * 0.08;
          const px = Math.cos(a) * rad * petalMod;
          const py = Math.sin(a) * rad * petalMod;
          if (i === 0) bCtx.moveTo(px, py);
          else bCtx.lineTo(px, py);
        }
        bCtx.stroke();

        // Organic Lotus Curves between vertices
        bCtx.globalAlpha = 0.78;
        bCtx.beginPath();
        for (let i = 0; i < sym; i++) {
          const a0 = rot + (i / sym) * TAU;
          const aMid = rot + ((i + 0.5) / sym) * TAU;
          const a1 = rot + ((i + 1) / sym) * TAU;
          const tipR = rad * (1.06 + midSmooth * 0.24 + trebleSmooth * 0.12);
          bCtx.moveTo(Math.cos(a0) * rad * 0.78, Math.sin(a0) * rad * 0.78);
          bCtx.quadraticCurveTo(
            Math.cos(aMid) * tipR,
            Math.sin(aMid) * tipR,
            Math.cos(a1) * rad * 0.78,
            Math.sin(a1) * rad * 0.78
          );
        }
        bCtx.stroke();
        bCtx.globalAlpha = 1;
      }

      // 3. Treble Filigree Nodes & Sparkle Spokes
      const spokeN = baseSym;
      const spokeR = maxR * (0.94 + trebleSmooth * 0.14);
      bCtx.strokeStyle = c3.secondary;
      bCtx.lineWidth = Math.max(1, 1.4 * resScale);
      for (let i = 0; i < spokeN; i++) {
        const a = t * p.speed * 0.4 + (i / spokeN) * TAU;
        const inner = coreR * 1.1;
        const outer = spokeR * (0.9 + 0.12 * Math.sin(t * 3 + i * 2));
        bCtx.beginPath();
        bCtx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        bCtx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        bCtx.stroke();

        if (trebleSmooth > 0.16) {
          bCtx.fillStyle = '#ffffff';
          bCtx.beginPath();
          bCtx.arc(
            Math.cos(a) * outer,
            Math.sin(a) * outer,
            (1.6 + trebleSmooth * 2.5) * resScale,
            0,
            TAU
          );
          bCtx.fill();
        }
      }
    };

    drawWithMultiPassBloom(
      ctx,
      w,
      h,
      p.bloomIntensity,
      qualityScale,
      opacity,
      layer.blend || 'screen',
      drawGeometry
    );
  },
};
