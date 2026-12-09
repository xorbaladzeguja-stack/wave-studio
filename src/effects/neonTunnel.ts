import { resolveEffectColors, resolveEffectParams, TAU } from './colorUtils';
import type { EffectDefinition } from './types';

interface TunnelLine {
  angle: number;
  z: number; // 0.04 (far center) .. 1.0 (camera edge)
  hueFrac: number;
}

const LINE_COUNT = 56;
const tunnelPools = new Map<number, TunnelLine[]>();

function getTunnelPool(layerId: number): TunnelLine[] {
  let pool = tunnelPools.get(layerId);
  if (!pool) {
    pool = Array.from({ length: LINE_COUNT }, (_, i) => ({
      angle: (i / LINE_COUNT) * TAU + (Math.random() - 0.5) * 0.08,
      z: 0.05 + ((i * 0.6180339) % 0.95),
      hueFrac: i / LINE_COUNT,
    }));
    tunnelPools.set(layerId, pool);
  }
  return pool;
}

/**
 * 9. Neon Lines Tunnel
 * 3D perspective warp-speed neon rays flying toward the viewer at audio-driven velocity.
 */
export const neonTunnelEffect: EffectDefinition = {
  type: 'neonTunnel',
  label: 'ნეონის გვირაბი',
  shortDesc: 'სიღრმეში მოძრავი ხაზები ენერგიის სიჩქარით',
  category: 'geometry',
  defaultProps: {
    w: 1,
    h: 1,
    color: '#00f0ff',
    color2: '#ff2d75',
    audioSource: 'full',
    colorMode: 'auto',
    smoothness: 0.5,
    intensity: 1.1,
    glow: 0.8,
    spin: 0.75,
    blend: 'lighter',
  },
  render: (rc) => {
    const { ctx, layer, w, h, t, resScale, qualityScale, opacity } = rc;
    const params = resolveEffectParams(rc);
    const pool = getTunnelPool(layer.id);
    const activeCount = Math.max(24, Math.round(LINE_COUNT * qualityScale));
    const maxR = Math.hypot(w, h) * 0.62;
    const speed = (0.006 + Math.abs(params.speed) * 0.014) * (0.65 + params.energy * 2.1);

    ctx.save();
    ctx.rotate(t * params.speed * 0.12);
    ctx.lineCap = 'round';

    for (let i = 0; i < activeCount; i++) {
      const ray = pool[i];
      ray.z += speed * (0.65 + (i % 5) * 0.14);
      if (ray.z > 1.05) {
        ray.z = 0.03 + Math.random() * 0.05;
      }

      const z0 = Math.max(0.02, ray.z - (0.08 + params.energy * 0.14));
      const r0 = Math.pow(z0, 2.0) * maxR;
      const r1 = Math.pow(ray.z, 2.0) * maxR;

      const cosA = Math.cos(ray.angle);
      const sinA = Math.sin(ray.angle);

      const colors = resolveEffectColors(layer, rc, ray.hueFrac);
      ctx.strokeStyle = i % 2 === 0 ? colors.primary : colors.secondary;
      ctx.globalAlpha = opacity * Math.min(1, ray.z * 1.15);
      ctx.lineWidth = Math.max(1.2, (1.2 + ray.z * 3.8 * (0.7 + params.energy * 0.5)) * resScale);

      if (params.glow > 0.1 && i % 3 === 0) {
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = params.glow * 16 * resScale;
      } else {
        ctx.shadowBlur = 0;
      }

      ctx.beginPath();
      ctx.moveTo(cosA * r0, sinA * r0);
      ctx.lineTo(cosA * r1, sinA * r1);
      ctx.stroke();
    }
    ctx.restore();
  },
};
