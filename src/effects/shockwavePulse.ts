import { resolveEffectColors, resolveEffectParams, TAU } from './colorUtils';
import type { EffectDefinition } from './types';

interface ShockwaveRing {
  active: boolean;
  radius: number;
  life: number;
  thickness: number;
  hueFrac: number;
}

const MAX_RINGS = 16;
const ringPools = new Map<number, ShockwaveRing[]>();

function getRingPool(layerId: number): ShockwaveRing[] {
  let pool = ringPools.get(layerId);
  if (!pool) {
    pool = Array.from({ length: MAX_RINGS }, () => ({
      active: false,
      radius: 0,
      life: 0,
      thickness: 4,
      hueFrac: 0,
    }));
    ringPools.set(layerId, pool);
  }
  return pool;
}

/**
 * 5. Shockwave Pulse
 * Expands crisp luminous rings outward whenever a kick/beat hits.
 * Pre-allocated ring pool prevents GC pressure.
 */
export const shockwavePulseEffect: EffectDefinition = {
  type: 'shockwavePulse',
  label: 'შოკვეივ რგოლები',
  shortDesc: 'კიკზე გაფართოებადი ტალღოვანი რგოლები',
  category: 'geometry',
  defaultProps: {
    w: 0.9,
    h: 0.9,
    color: '#00f0ff',
    color2: '#ff2d75',
    audioSource: 'bass',
    colorMode: 'gradient',
    smoothness: 0.45,
    intensity: 1.15,
    glow: 0.9,
    spin: 0.65,
    blend: 'lighter',
  },
  render: (rc) => {
    const { ctx, layer, w, h, t, resScale, analysis, opacity } = rc;
    const params = resolveEffectParams(rc);
    const pool = getRingPool(layer.id);
    const maxR = Math.hypot(w, h) * 0.52;

    if (analysis.kick || (params.kickPulse > 0.72 && Math.random() < 0.16)) {
      for (let i = 0; i < MAX_RINGS; i++) {
        if (!pool[i].active) {
          pool[i].active = true;
          pool[i].radius = 0.04;
          pool[i].life = 1;
          pool[i].thickness = 3.5 + params.kickPulse * 6.5;
          pool[i].hueFrac = (t * 0.25) % 1;
          break;
        }
      }
    }

    ctx.save();
    const speed = (0.011 + Math.abs(params.speed) * 0.016) * (0.7 + params.energy * 0.6);

    for (let i = 0; i < MAX_RINGS; i++) {
      const ring = pool[i];
      if (!ring.active) continue;

      ring.radius += speed;
      ring.life = Math.max(0, 1 - ring.radius);
      if (ring.radius >= 1 || ring.life <= 0.01) {
        ring.active = false;
        continue;
      }

      const rPx = ring.radius * maxR;
      const colors = resolveEffectColors(layer, rc, ring.hueFrac);
      ctx.strokeStyle = i % 2 === 0 ? colors.primary : colors.secondary;
      ctx.lineWidth = Math.max(1.5, ring.thickness * ring.life * resScale);
      ctx.globalAlpha = opacity * ring.life;
      if (params.glow > 0.05) {
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = params.glow * 26 * resScale;
      }

      ctx.beginPath();
      ctx.arc(0, 0, rPx, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  },
};
