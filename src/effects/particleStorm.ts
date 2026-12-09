import { resolveEffectColors, resolveEffectParams, TAU } from './colorUtils';
import { getLayerMotionState, stepSpring, updateEnvelope } from './motionEngine';
import type { EffectDefinition } from './types';

interface StormPool {
  angle: Float32Array;
  radius: Float32Array;
  z: Float32Array;
  speed: Float32Array;
  size: Float32Array;
  band: Uint8Array; // 0=bass, 1=mid, 2=treble
  prevX: Float32Array;
  prevY: Float32Array;
  initialized: boolean;
}

const MAX_STORM_PARTICLES = 320;
const stormPools = new Map<number, StormPool>();

function getStormPool(layerId: number): StormPool {
  let pool = stormPools.get(layerId);
  if (!pool) {
    pool = {
      angle: new Float32Array(MAX_STORM_PARTICLES),
      radius: new Float32Array(MAX_STORM_PARTICLES),
      z: new Float32Array(MAX_STORM_PARTICLES),
      speed: new Float32Array(MAX_STORM_PARTICLES),
      size: new Float32Array(MAX_STORM_PARTICLES),
      band: new Uint8Array(MAX_STORM_PARTICLES),
      prevX: new Float32Array(MAX_STORM_PARTICLES),
      prevY: new Float32Array(MAX_STORM_PARTICLES),
      initialized: false,
    };
    for (let i = 0; i < MAX_STORM_PARTICLES; i++) {
      pool.angle[i] = (i * 2.39996) % TAU;
      pool.radius[i] = 0.08 + ((i * 0.6180339) % 0.92);
      pool.z[i] = 0.15 + ((i * 0.371) % 0.85);
      pool.speed[i] = 0.45 + ((i * 0.73) % 0.85);
      pool.size[i] = 1.1 + ((i * 0.41) % 2.4);
      pool.band[i] = i % 3;
    }
    stormPools.set(layerId, pool);
  }
  return pool;
}

export const particleStormEffect: EffectDefinition = {
  type: 'particleStorm',
  label: 'ნაწილაკების ქარიშხალი',
  shortDesc: 'მორევისებრი 3D ქარიშხალი ბას-იმპულსზე და მაღალი სიხშირის ნაპერწკლებით',
  category: 'particles',
  defaultProps: {
    w: 0.96,
    h: 0.96,
    sens: 1.15,
    intensity: 1,
    spin: 0.75,
    glow: 0.85,
    bloomIntensity: 0.95,
    smoothness: 0.62,
    attack: 0.78,
    release: 0.3,
    audioSource: 'full',
    colorMode: 'palette',
    paletteId: 'neon',
    blend: 'screen',
  },
  render(rc) {
    const { ctx, layer, w, h, t, opacity, resScale, qualityScale, analysis } = rc;
    const p = resolveEffectParams(rc);
    const st = getLayerMotionState(layer.id, t);
    const pool = getStormPool(layer.id);

    const bassSmooth = updateEnvelope(
      st,
      Math.min(1.4, (analysis.subBass * 0.5 + analysis.bass * 0.65) * p.agc * p.sens),
      p.attack,
      p.release,
      p.dt
    );
    const springKick = stepSpring(st, bassSmooth, analysis.kick ? 2.4 * p.intensity : 0, 140, 14, p.dt);
    const midEnergy = Math.min(1.3, analysis.mid * p.agc * p.sens);
    const trebleEnergy = Math.min(1.4, (analysis.treble * 0.7 + analysis.highMid * 0.45) * p.agc * p.sens);

    const count = Math.max(
      64,
      Math.min(MAX_STORM_PARTICLES, Math.round(MAX_STORM_PARTICLES * (0.35 + qualityScale * 0.65)))
    );
    const maxR = Math.hypot(w, h) * 0.52;

    const cBass = resolveEffectColors(layer, rc, 0.05);
    const cMid = resolveEffectColors(layer, rc, 0.42);
    const cTreble = resolveEffectColors(layer, rc, 0.82);

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.lineCap = 'round';

    // Core vortex glow reacting to Bass + Kick
    const coreR = Math.min(w, h) * (0.14 + bassSmooth * 0.1 + Math.max(0, springKick) * 0.06);
    const coreGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, coreR * 1.9);
    coreGrad.addColorStop(0, cBass.primary);
    coreGrad.addColorStop(0.5, cMid.secondary);
    coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = opacity * Math.min(0.42, 0.14 + bassSmooth * 0.25);
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 1.9, 0, TAU);
    ctx.fill();

    // Update & render vortex particles
    const dt = p.dt;
    const baseSpin = (0.45 + p.speed * 1.35 + midEnergy * 1.65) * dt;
    const radialOut = (0.04 + bassSmooth * 0.24 + (analysis.kick ? 0.35 : 0)) * dt * p.intensity;

    for (let i = 0; i < count; i++) {
      const bandType = pool.band[i];
      const bandBoost =
        bandType === 0 ? bassSmooth : bandType === 1 ? midEnergy : trebleEnergy;

      const swirlDir = i % 5 === 0 ? -0.55 : 1;
      pool.angle[i] =
        (pool.angle[i] + swirlDir * baseSpin * pool.speed[i] * (0.7 + (1 - pool.radius[i]) * 0.9)) %
        TAU;
      pool.radius[i] += radialOut * (0.5 + pool.z[i] * 0.9) * (bandType === 0 ? 1.35 : 0.85);
      if (pool.radius[i] > 1.04) {
        pool.radius[i] = 0.06 + (i % 13) * 0.008;
        pool.prevX[i] = Math.cos(pool.angle[i]) * pool.radius[i] * maxR;
        pool.prevY[i] = Math.sin(pool.angle[i]) * pool.radius[i] * maxR;
      }

      const wobble =
        Math.sin(t * 2.4 + i * 0.45) * (0.04 + midEnergy * 0.08) * pool.radius[i];
      const rPx = (pool.radius[i] + wobble) * maxR;
      const x = Math.cos(pool.angle[i]) * rPx;
      const y = Math.sin(pool.angle[i]) * rPx * (0.76 + 0.24 * Math.sin(t * 0.4 + midEnergy));

      if (!pool.initialized) {
        pool.prevX[i] = x;
        pool.prevY[i] = y;
      }

      const col =
        bandType === 0 ? cBass.primary : bandType === 1 ? cMid.primary : cTreble.secondary;
      const depthFade = 0.32 + pool.z[i] * 0.68;
      const dotR = Math.max(
        0.9,
        pool.size[i] * resScale * (0.65 + bandBoost * 1.15) * (0.5 + pool.z[i] * 0.65)
      );

      // Velocity streak trail
      const dx = x - pool.prevX[i];
      const dy = y - pool.prevY[i];
      const trailScale = 2.2 + bassSmooth * 2.4 + trebleEnergy * 1.8;
      ctx.globalAlpha = opacity * depthFade * Math.min(0.82, 0.26 + bandBoost * 0.58);
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(1, dotR * 0.85);
      ctx.beginPath();
      ctx.moveTo(x - dx * trailScale, y - dy * trailScale);
      ctx.lineTo(x, y);
      ctx.stroke();

      // Particle head
      ctx.globalAlpha = opacity * depthFade * Math.min(0.95, 0.45 + bandBoost * 0.55);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x, y, dotR, 0, TAU);
      ctx.fill();

      // Treble stardust core glint
      if (bandType === 2 && trebleEnergy > 0.25) {
        ctx.globalAlpha = opacity * Math.min(0.95, trebleEnergy * 0.9);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, dotR * 0.45, 0, TAU);
        ctx.fill();
      }

      pool.prevX[i] = x;
      pool.prevY[i] = y;
    }

    pool.initialized = true;
    ctx.restore();
  },
};
