import { mixHexColors, resolveEffectColors, resolveEffectParams } from './colorUtils';
import {
  drawWithMultiPassBloom,
  getLayerMotionState,
  stepSpring,
  updateEnvelope,
  updateSpectrumBins,
} from './motionEngine';
import type { EffectDefinition } from './types';

export const terrainWave3DEffect: EffectDefinition = {
  type: 'terrainWave3D',
  label: '3D ტერენის ტალღა',
  shortDesc: '3D პერსპექტიული მთის ბადე ბასის, მიდის და ტრებლის ტალღებით',
  category: 'spectrum',
  defaultProps: {
    w: 1,
    h: 0.94,
    sens: 1.2,
    intensity: 1.05,
    spin: 0.65,
    glow: 0.9,
    bloomIntensity: 0.9,
    smoothness: 0.62,
    attack: 0.78,
    release: 0.32,
    audioSource: 'full',
    colorMode: 'palette',
    paletteId: 'sunset',
    blend: 'screen',
  },
  render(rc) {
    const { ctx, layer, w, h, t, opacity, resScale, qualityScale, analysis } = rc;
    const p = resolveEffectParams(rc);
    const st = getLayerMotionState(layer.id, t);

    const bassSmooth = updateEnvelope(
      st,
      Math.min(1.4, (analysis.subBass * 0.5 + analysis.bass * 0.65) * p.agc * p.sens),
      p.attack,
      p.release,
      p.dt
    );
    const springBeat = stepSpring(st, bassSmooth, analysis.kick ? 1.8 * p.intensity : 0, 140, 14, p.dt);
    const midSmooth = Math.min(1.3, analysis.mid * p.agc * p.sens);
    const trebleSmooth = Math.min(1.4, (analysis.treble * 0.7 + analysis.highMid * 0.45) * p.agc * p.sens);

    const cols = Math.max(18, Math.round(32 * qualityScale));
    const rows = Math.max(10, Math.round(18 * qualityScale));
    const { bins } = updateSpectrumBins(st, analysis, p, cols, {
      symmetricFromCenter: true,
      spatialBlend: 0.35,
    });

    const cNear = resolveEffectColors(layer, rc, 0.08);
    const cFar = resolveEffectColors(layer, rc, 0.62);
    const cSun = resolveEffectColors(layer, rc, 0.9);

    const drawTerrain = (bCtx: CanvasRenderingContext2D) => {
      const horizonY = -h * 0.16;
      const groundBottomY = h * 0.48;
      const fov = h * 0.92;
      const camLift = h * (0.28 + bassSmooth * 0.04);
      const scrollZ = (t * (1.2 + p.speed * 2.2)) % 1;

      // Retro horizon sun pulsing softly on Kick
      const sunR = Math.min(w, h) * (0.14 + bassSmooth * 0.03 + Math.max(0, springBeat) * 0.025);
      const sunGrad = bCtx.createLinearGradient(0, horizonY - sunR, 0, horizonY + sunR * 0.4);
      sunGrad.addColorStop(0, cSun.primary);
      sunGrad.addColorStop(0.65, cNear.secondary);
      sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
      bCtx.save();
      bCtx.globalAlpha = 0.55 + bassSmooth * 0.3;
      bCtx.fillStyle = sunGrad;
      bCtx.beginPath();
      bCtx.arc(0, horizonY - sunR * 0.25, sunR, Math.PI, 0);
      bCtx.closePath();
      bCtx.fill();
      bCtx.restore();

      // Store projected grid rows back-to-front (painter's algorithm)
      const projX: number[][] = [];
      const projY: number[][] = [];

      for (let r = 0; r <= rows; r++) {
        const zNorm = (rows - r + scrollZ) / rows; // 1 = far horizon, ~0 = foreground
        const zDepth = 0.22 + zNorm * 2.85;
        const persp = fov / (fov + zDepth * h * 0.55);
        const yBase = horizonY + (groundBottomY - horizonY) * (1 - zNorm * 0.88);
        const rowX: number[] = [];
        const rowY: number[] = [];

        for (let c = 0; c < cols; c++) {
          const xNorm = (c / (cols - 1)) * 2 - 1; // -1..1
          const xSpread = xNorm * w * (0.48 + (1 - zNorm) * 0.42);
          const centerValley = Math.pow(Math.abs(xNorm), 1.35);
          const spec = bins[c] || 0;

          // Foreground reacts strongly to Bass, mid-depth to Mid, crest shimmer to Treble
          const bassRidge = (1 - zNorm) * bassSmooth * 0.55;
          const midWave =
            Math.sin(xNorm * 5.5 + zNorm * 7 - t * 2.4) * (0.18 + midSmooth * 0.45);
          const trebleSpark = zNorm * trebleSmooth * 0.35 * Math.abs(Math.cos(xNorm * 11 + t * 3.1));

          const elev =
            (spec * (0.45 + centerValley * 0.9) + bassRidge + Math.max(0, midWave) + trebleSpark) *
            h *
            0.22 *
            persp *
            p.intensity;

          rowX.push(xSpread);
          rowY.push(Math.min(h * 0.49, yBase - elev + (camLift * 0.08 * zNorm - camLift * 0.04)));
        }
        projX.push(rowX);
        projY.push(rowY);
      }

      // Draw translucent mountain faces + luminous wireframe ridges
      bCtx.lineJoin = 'round';
      bCtx.lineCap = 'round';
      for (let r = 0; r <= rows; r++) {
        const zNorm = (rows - r) / rows;
        const rx = projX[r];
        const ry = projY[r];
        const col = mixHexColors(cNear.primary, cFar.secondary, zNorm);

        // Occlude terrain behind ridge cleanly with dark gradient fill
        bCtx.fillStyle = 'rgba(6, 6, 14, 0.72)';
        bCtx.beginPath();
        bCtx.moveTo(rx[0], h * 0.5);
        for (let c = 0; c < cols; c++) {
          bCtx.lineTo(rx[c], ry[c]);
        }
        bCtx.lineTo(rx[cols - 1], h * 0.5);
        bCtx.closePath();
        bCtx.fill();

        // Glowing ridge line
        bCtx.strokeStyle = col;
        bCtx.lineWidth = Math.max(1, (2.2 - zNorm * 1.1) * resScale);
        bCtx.globalAlpha = 0.25 + (1 - zNorm) * 0.75;
        bCtx.beginPath();
        for (let c = 0; c < cols; c++) {
          if (c === 0) bCtx.moveTo(rx[c], ry[c]);
          else bCtx.lineTo(rx[c], ry[c]);
        }
        bCtx.stroke();

        // Longitudinal grid ribs connecting to next row
        if (r < rows) {
          const nx = projX[r + 1];
          const ny = projY[r + 1];
          bCtx.lineWidth = Math.max(0.8, (1.4 - zNorm * 0.65) * resScale);
          bCtx.globalAlpha = 0.16 + (1 - zNorm) * 0.48;
          bCtx.beginPath();
          for (let c = 0; c < cols; c += 2) {
            bCtx.moveTo(rx[c], ry[c]);
            bCtx.lineTo(nx[c], ny[c]);
          }
          bCtx.stroke();
        }
      }
      bCtx.globalAlpha = 1;
    };

    drawWithMultiPassBloom(
      ctx,
      w,
      h,
      p.bloomIntensity,
      qualityScale,
      opacity,
      layer.blend || 'screen',
      drawTerrain
    );
  },
};
