import type { AtmosphereConfig, AtmosphereType } from '../types/visualizer';
import { hexToRgbTuple, resolveEffectColors, resolveEffectParams, TAU } from './colorUtils';
import type { EffectDefinition } from './types';

export const ATMOSPHERE_TYPES: { key: AtmosphereType; label: string }[] = [
  { key: 'sparks', label: 'ნაპერწკლები' },
  { key: 'fog', label: 'ნისლი' },
  { key: 'leaves', label: 'ფოთლები' },
  { key: 'dust', label: 'მტვერი' },
  { key: 'snow', label: 'თოვლი' },
  { key: 'rain', label: 'წვიმა' },
  { key: 'godRays', label: 'სინათლის სხივები' },
  { key: 'bubbles', label: 'ბუშტები' },
];

export function createDefaultAtmosphereConfig(
  overrides: Partial<AtmosphereConfig> = {}
): AtmosphereConfig {
  return {
    type: 'sparks',
    count: 110,
    speed: 1,
    size: 1,
    windAngle: -15,
    windForce: 0.45,
    depth: 0.75,
    burstOnBeat: true,
    ...overrides,
  };
}

interface AtmSlot {
  x: number; // -0.56..0.56
  y: number; // -0.56..0.56
  vx: number;
  vy: number;
  size: number; // base size 0.4..1.6
  phase: number;
  rot: number;
  rotSpeed: number;
  plane: 0 | 1 | 2; // 3 parallax depth planes
  life: number;
  alt: number; // 0..1 color blend selector
}

const MAX_POOL = 280;
const pools = new Map<number, { slots: AtmSlot[]; lastT: number; burstEnv: number }>();

function getPool(layerId: number): { slots: AtmSlot[]; lastT: number; burstEnv: number } {
  let pool = pools.get(layerId);
  if (!pool) {
    const slots: AtmSlot[] = new Array(MAX_POOL);
    for (let i = 0; i < MAX_POOL; i++) {
      slots[i] = {
        x: Math.random() * 1.12 - 0.56,
        y: Math.random() * 1.12 - 0.56,
        vx: (Math.random() - 0.5) * 0.04,
        vy: (Math.random() - 0.5) * 0.04,
        size: 0.45 + Math.random() * 1.15,
        phase: Math.random() * TAU,
        rot: Math.random() * TAU,
        rotSpeed: (Math.random() - 0.5) * 2.4,
        plane: (i % 3) as 0 | 1 | 2,
        life: Math.random(),
        alt: Math.random(),
      };
    }
    pool = { slots, lastT: -1, burstEnv: 0 };
    pools.set(layerId, pool);
  }
  return pool;
}

const PLANE_DEPTH_FACTORS = [0.42, 0.78, 1.24];

function wrapCoord(v: number, pad = 0.56): number {
  if (v > pad) return -pad;
  if (v < -pad) return pad;
  return v;
}

/**
 * Point 1: Modular Atmosphere & Particles Effect
 * 8 atmospheric generators with pre-allocated object pooling, 3-plane parallax,
 * wind physics, FPS adaptive scaling, and bass/vocal/beat audio reactivity.
 */
export const atmosphereEffect: EffectDefinition = {
  type: 'atmosphere',
  label: 'ატმოსფერო და ნაწილაკები',
  shortDesc: 'ნაპერწკლები, ნისლი, ფოთლები, თოვლი, წვიმა, სხივები, ბუშტები',
  category: 'particles',
  defaultProps: {
    w: 1,
    h: 1,
    color: '#ffd166',
    color2: '#ff6b35',
    audioSource: 'full',
    colorMode: 'gradient',
    smoothness: 0.45,
    intensity: 1,
    blend: 'lighter',
    atmosphere: createDefaultAtmosphereConfig(),
  },
  render: (rc) => {
    const { ctx, layer, w, h, t, opacity, resScale, qualityScale, analysis } = rc;
    const cfg = layer.atmosphere || createDefaultAtmosphereConfig();
    const params = resolveEffectParams(rc);
    const pool = getPool(layer.id);

    const dt =
      pool.lastT >= 0 && t >= pool.lastT && t - pool.lastT < 0.25
        ? Math.max(0.004, t - pool.lastT)
        : 1 / 60;
    pool.lastT = t;

    const bass = analysis.bass * params.sens;
    const vocal = analysis.vocal * params.sens;
    const beatImpulse = cfg.burstOnBeat && analysis.kick ? 1 : 0;
    pool.burstEnv = Math.max(beatImpulse, pool.burstEnv * Math.exp(-dt * 6.5));

    // Adaptive density: base count * bass boost, scaled automatically if FPS drops
    const bassCountFactor = 1 + Math.min(0.65, bass * 0.48) + pool.burstEnv * 0.35;
    const rawTarget = Math.round(cfg.count * bassCountFactor * qualityScale);
    const activeCount = Math.max(6, Math.min(MAX_POOL, rawTarget));

    const windRad = ((cfg.windAngle ?? 0) * Math.PI) / 180;
    const windX = Math.cos(windRad) * (cfg.windForce ?? 0.4);
    const windY = Math.sin(windRad) * (cfg.windForce ?? 0.4);
    const depthSpread = cfg.depth ?? 0.75;
    const speedMul =
      (cfg.speed ?? 1) * (1 + Math.min(1.4, bass * 0.85) + pool.burstEnv * 0.55) * params.intensity;
    const sizeMul = (cfg.size ?? 1) * resScale;
    const vocalGlow = 1 + Math.min(0.85, vocal * 0.65);

    const colors = resolveEffectColors(layer, rc, 0.25);
    const [r1, g1, b1] = hexToRgbTuple(colors.primary);
    const [r2, g2, b2] = hexToRgbTuple(colors.secondary);

    // Special atmospheric full-field volumetric God Rays mode
    if (cfg.type === 'godRays') {
      const rayCount = Math.max(4, Math.min(16, Math.round((cfg.count / 240) * 14 * qualityScale)));
      const maxR = Math.hypot(w, h) * 0.78;
      const originX = windX * w * 0.28;
      const originY = -h * 0.52 + windY * h * 0.14;
      const swayBase = Math.sin(t * 0.35 * (cfg.speed || 1)) * 0.14;
      const rayAlpha = Math.min(
        0.55,
        opacity * (0.12 + vocal * 0.22 + bass * 0.16 + pool.burstEnv * 0.14) * vocalGlow
      );

      for (let i = 0; i < rayCount; i++) {
        const u = (i + 0.5) / rayCount;
        const depthFactor = 1 - depthSpread * 0.3 + (i % 3) * 0.22 * depthSpread;
        const angle =
          Math.PI * 0.5 +
          (u - 0.5) * 1.35 +
          Math.sin(t * 0.55 * (cfg.speed || 1) + i * 1.3) * 0.08 +
          swayBase +
          windX * 0.25;
        const spread = (0.045 + (cfg.size || 1) * 0.04) * depthFactor;
        const useAlt = i % 2 === 1;
        const cr = useAlt ? r2 : r1;
        const cg = useAlt ? g2 : g1;
        const cb = useAlt ? b2 : b1;

        const grad = ctx.createRadialGradient(originX, originY, 10, originX, originY, maxR);
        grad.addColorStop(0, `rgba(${cr},${cg},${cb},${rayAlpha * depthFactor})`);
        grad.addColorStop(0.55, `rgba(${cr},${cg},${cb},${rayAlpha * 0.42 * depthFactor})`);
        grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(originX + Math.cos(angle - spread) * maxR, originY + Math.sin(angle - spread) * maxR);
        ctx.lineTo(originX + Math.cos(angle + spread) * maxR, originY + Math.sin(angle + spread) * maxR);
        ctx.closePath();
        ctx.fill();
      }
      return;
    }

    // Standard particle & atmospheric pool loop
    for (let i = 0; i < activeCount; i++) {
      const q = pool.slots[i];
      const planeRaw = PLANE_DEPTH_FACTORS[q.plane];
      const depthScale = 1 + (planeRaw - 0.78) * depthSpread;
      const stepDt = dt * speedMul * depthScale;

      if (cfg.type === 'sparks') {
        // Rising embers with curl sway + radial kick impulse
        const curl = Math.sin(t * 3.6 + q.phase) * 0.14;
        q.x += (windX * 0.18 + curl + q.vx * 0.8 + (pool.burstEnv > 0.5 ? q.x * 0.45 : 0)) * stepDt;
        q.y += (-0.28 - Math.abs(q.vy) * 1.4 + windY * 0.1) * stepDt;
        q.life -= dt * 0.32 * (cfg.speed || 1);
        if (q.y < -0.56 || q.life <= 0) {
          q.y = 0.52 + Math.random() * 0.06;
          q.x = (Math.random() - 0.5) * 1.04;
          q.life = 0.55 + Math.random() * 0.45;
        }
      } else if (cfg.type === 'fog') {
        // Slow drifting mist clouds horizontally + gentle vertical swell
        q.x += (windX * 0.09 + 0.035 + q.vx * 0.25) * stepDt;
        q.y += (windY * 0.04 + Math.sin(t * 0.4 + q.phase) * 0.015) * stepDt;
        q.x = wrapCoord(q.x, 0.72);
        q.y = wrapCoord(q.y, 0.65);
      } else if (cfg.type === 'leaves') {
        // Falling fluttering leaves tumbling in wind gusts
        const flutter = Math.sin(t * 2.5 + q.phase) * 0.22;
        q.x += (windX * 0.28 + flutter + q.vx * 0.35) * stepDt;
        q.y += (0.14 + Math.abs(q.vy) * 0.6 + windY * 0.08) * stepDt;
        q.rot += q.rotSpeed * stepDt * (1 + Math.abs(windX));
        q.x = wrapCoord(q.x);
        q.y = wrapCoord(q.y);
      } else if (cfg.type === 'dust') {
        // Gentle weightless suspended dust motes
        q.x += (windX * 0.06 + Math.sin(t * 0.8 + q.phase) * 0.035) * stepDt;
        q.y += (windY * 0.05 + Math.cos(t * 0.65 + q.phase * 1.3) * 0.03) * stepDt;
        q.x = wrapCoord(q.x);
        q.y = wrapCoord(q.y);
      } else if (cfg.type === 'snow') {
        // Soft snowflakes drifting downward with sinusoidal sway
        q.x += (windX * 0.16 + Math.sin(t * 1.7 + q.phase) * 0.065) * stepDt;
        q.y += (0.16 + q.size * 0.06 + windY * 0.06) * stepDt;
        q.x = wrapCoord(q.x);
        q.y = wrapCoord(q.y);
      } else if (cfg.type === 'rain') {
        // Crisp high-velocity rain streaks tilted along wind vector
        const rx = windX * 0.42;
        const ry = 0.88 + q.size * 0.25 + windY * 0.18;
        q.x += rx * stepDt;
        q.y += ry * stepDt;
        if (q.y > 0.56) {
          q.y = -0.56;
          q.x = (Math.random() - 0.5) * 1.12;
        }
        q.x = wrapCoord(q.x);
      } else {
        // 'bubbles' — buoyant rising spheres wobbling gently
        q.x += (windX * 0.1 + Math.sin(t * 2.1 + q.phase) * 0.055) * stepDt;
        q.y += (-0.16 - q.size * 0.045 + windY * 0.05) * stepDt;
        if (q.y < -0.56) {
          q.y = 0.56;
          q.x = (Math.random() - 0.5) * 1.06;
        }
        q.x = wrapCoord(q.x);
      }

      const px = q.x * w;
      const py = q.y * h;
      const cr = q.alt > 0.5 ? r2 : r1;
      const cg = q.alt > 0.5 ? g2 : g1;
      const cb = q.alt > 0.5 ? b2 : b1;
      const depthAlpha = Math.max(0.22, Math.min(1, 0.52 + (q.plane - 1) * 0.25 * depthSpread));
      const baseAlpha = Math.min(1, opacity * depthAlpha * Math.min(1.25, 0.72 + vocal * 0.55));
      const rad = q.size * sizeMul * depthScale;

      if (cfg.type === 'sparks') {
        const sparkR = Math.max(1.2, rad * (2.6 + pool.burstEnv * 1.5));
        const flicker = 0.72 + 0.28 * Math.sin(t * 14 + q.phase);
        ctx.globalAlpha = Math.min(1, baseAlpha * q.life * flicker);
        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctx.beginPath();
        ctx.arc(px, py, sparkR * 2.2, 0, TAU);
        ctx.fill();

        // Spark streak tail
        ctx.strokeStyle = `rgb(${cr},${cg},${cb})`;
        ctx.lineWidth = Math.max(1, sparkR * 0.9);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - windX * sparkR * 2.2, py + sparkR * 3.8);
        ctx.stroke();

        ctx.globalAlpha = Math.min(1, baseAlpha * q.life);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, sparkR * 0.55, 0, TAU);
        ctx.fill();
      } else if (cfg.type === 'fog') {
        const fogR = Math.max(24, rad * 105 * (1 + bass * 0.22));
        // Only draw limited subset of giant mist puffs for rich mobile performance
        if (i > Math.min(48, Math.round(activeCount * 0.35))) continue;
        ctx.globalAlpha = Math.min(0.42, baseAlpha * 0.26);
        const fg = ctx.createRadialGradient(px, py, fogR * 0.08, px, py, fogR);
        fg.addColorStop(0, `rgba(${cr},${cg},${cb},0.85)`);
        fg.addColorStop(0.55, `rgba(${cr},${cg},${cb},0.32)`);
        fg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(px, py, fogR, 0, TAU);
        ctx.fill();
      } else if (cfg.type === 'leaves') {
        const lw = Math.max(4, rad * 8.5);
        const lh = lw * 0.48;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(q.rot + Math.sin(t * 2 + q.phase) * 0.35);
        ctx.scale(1, Math.cos(t * 2.4 + q.phase) * 0.5 + 0.65);
        ctx.globalAlpha = Math.min(0.95, baseAlpha * 0.88);
        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctx.beginPath();
        ctx.moveTo(-lw, 0);
        ctx.quadraticCurveTo(0, -lh, lw, 0);
        ctx.quadraticCurveTo(0, lh, -lw, 0);
        ctx.fill();
        ctx.restore();
      } else if (cfg.type === 'dust') {
        const dustR = Math.max(1.2, rad * (2.4 + vocal * 1.1));
        const shimmer = 0.5 + 0.5 * Math.sin(t * 2.2 + q.phase);
        ctx.globalAlpha = Math.min(0.85, baseAlpha * (0.25 + shimmer * 0.55));
        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctx.beginPath();
        ctx.arc(px, py, dustR, 0, TAU);
        ctx.fill();
      } else if (cfg.type === 'snow') {
        const snowR = Math.max(1.4, rad * 3.1);
        ctx.globalAlpha = Math.min(0.95, baseAlpha * 0.78);
        ctx.fillStyle = `rgba(${Math.round(cr * 0.35 + 165)},${Math.round(cg * 0.35 + 165)},${Math.round(cb * 0.35 + 165)},0.95)`;
        ctx.beginPath();
        ctx.arc(px, py, snowR, 0, TAU);
        ctx.fill();
      } else if (cfg.type === 'rain') {
        const streakLen = Math.max(12, rad * 22 * (1 + bass * 0.45));
        const tiltX = windX * 0.42;
        const tiltY = 1;
        const mag = Math.hypot(tiltX, tiltY) || 1;
        ctx.globalAlpha = Math.min(0.88, baseAlpha * 0.68);
        ctx.strokeStyle = `rgb(${cr},${cg},${cb})`;
        ctx.lineWidth = Math.max(1, rad * 1.25);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - (tiltX / mag) * streakLen, py - (tiltY / mag) * streakLen);
        ctx.stroke();

        // Subtle ground splash ring near bottom
        if (q.y > 0.45) {
          ctx.globalAlpha = Math.min(0.45, baseAlpha * 0.45);
          ctx.beginPath();
          ctx.ellipse(px, py, rad * 4.5, rad * 1.6, 0, 0, TAU);
          ctx.stroke();
        }
      } else {
        // 'bubbles'
        const bubR = Math.max(4, rad * (8 + bass * 2.5));
        ctx.globalAlpha = Math.min(0.85, baseAlpha * 0.65);
        ctx.strokeStyle = `rgb(${cr},${cg},${cb})`;
        ctx.lineWidth = Math.max(1.2, rad * 1.15);
        ctx.beginPath();
        ctx.arc(px, py, bubR, 0, TAU);
        ctx.stroke();

        ctx.globalAlpha = Math.min(0.2, baseAlpha * 0.22);
        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctx.fill();

        // Crisp specular highlight
        ctx.globalAlpha = Math.min(0.85, baseAlpha * 0.78);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px - bubR * 0.34, py - bubR * 0.34, Math.max(1.2, bubR * 0.18), 0, TAU);
        ctx.fill();
      }
    }
  },
};
