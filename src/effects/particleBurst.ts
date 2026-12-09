import { resolveEffectColors, resolveEffectParams, TAU } from './colorUtils';
import type { EffectDefinition } from './types';

interface BurstParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  hueSeed: number;
}

const POOL_SIZE = 280;
const pools = new Map<number, BurstParticle[]>();

function getPool(layerId: number): BurstParticle[] {
  let pool = pools.get(layerId);
  if (!pool) {
    pool = Array.from({ length: POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 3,
      hueSeed: Math.random(),
    }));
    pools.set(layerId, pool);
  }
  return pool;
}

/**
 * 3. Particle Burst
 * Spawns radial bursts on beat/kick hits while vocal energy boosts particle velocity & luminance.
 * Uses a pre-allocated fixed-size object pool (zero GC per frame).
 */
export const particleBurstEffect: EffectDefinition = {
  type: 'particleBurst',
  label: 'ბიტ-აფეთქება (Particles)',
  shortDesc: 'ბიტზე აფეთქება და ვოკალზე აჩქარება',
  category: 'particles',
  defaultProps: {
    w: 1,
    h: 1,
    color: '#00f0ff',
    color2: '#ff2d75',
    audioSource: 'bass',
    colorMode: 'palette',
    smoothness: 0.4,
    intensity: 1.15,
    glow: 0.75,
    spin: 0.7,
    blend: 'lighter',
  },
  render: (rc) => {
    const { ctx, layer, w, h, resScale, qualityScale, analysis, opacity } = rc;
    const params = resolveEffectParams(rc);
    const pool = getPool(layer.id);

    const maxActive = Math.round(POOL_SIZE * qualityScale);
    const vocalBoost = 1 + analysis.vocal * 2.3 * params.intensity;
    const speedMult = (0.55 + Math.abs(params.speed) * 1.1) * vocalBoost;

    // Spawn on kick or high energy bursts
    const spawnTarget = analysis.kick
      ? Math.round((12 + params.kickPulse * 18) * qualityScale)
      : Math.floor(params.energy * 3 * qualityScale);

    let spawned = 0;
    for (let i = 0; i < maxActive && spawned < spawnTarget; i++) {
      const p = pool[i];
      if (!p.active) {
        const angle = Math.random() * TAU;
        const vel = (1.6 + Math.random() * 5.2) * (0.7 + params.energy * 0.9);
        p.active = true;
        p.x = (Math.random() - 0.5) * 0.04;
        p.y = (Math.random() - 0.5) * 0.04;
        p.vx = Math.cos(angle) * vel * 0.0022;
        p.vy = Math.sin(angle) * vel * 0.0022;
        p.life = 1;
        p.maxLife = 0.75 + Math.random() * 0.65;
        p.size = 2 + Math.random() * 4.2;
        p.hueSeed = Math.random();
        spawned++;
      }
    }

    ctx.save();
    for (let i = 0; i < maxActive; i++) {
      const p = pool[i];
      if (!p.active) continue;

      p.x += p.vx * speedMult;
      p.y += p.vy * speedMult;
      p.life -= 0.015 / p.maxLife;

      if (p.life <= 0 || Math.abs(p.x) > 0.6 || Math.abs(p.y) > 0.6) {
        p.active = false;
        continue;
      }

      const px = p.x * w;
      const py = p.y * h;
      const r = p.size * resScale * (0.6 + p.life * 0.75);
      const colors = resolveEffectColors(layer, rc, p.hueSeed);
      const col = i % 2 === 0 ? colors.primary : colors.secondary;

      if (params.glow > 0.05) {
        ctx.globalAlpha = opacity * p.life * 0.28;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(px, py, r * (2.1 + params.glow * 0.9), 0, TAU);
        ctx.fill();
      }

      // Motion streak
      ctx.globalAlpha = opacity * p.life * 0.55;
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(1, r * 0.75);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - p.vx * w * speedMult * 2.5, py - p.vy * h * speedMult * 2.5);
      ctx.stroke();

      // Core dot
      ctx.globalAlpha = opacity * p.life;
      ctx.fillStyle = p.life > 0.7 ? '#ffffff' : col;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  },
};
