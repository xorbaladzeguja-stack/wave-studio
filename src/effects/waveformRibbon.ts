import { sampleFreq } from '../utils/audioAnalyzer';
import { createEffectGradient, hexToRgbTuple, resolveEffectColors, resolveEffectParams } from './colorUtils';
import {
  drawWithMultiPassBloom,
  easeOutExpo,
  getLayerMotionState,
  stepSpring,
  traceSmoothCurve,
  updateEnvelope,
  updateTimeDomainSmooth,
} from './motionEngine';
import type { EffectDefinition } from './types';

// Reusable pre-allocated spline coordinate buffers (zero per-frame allocations)
const MAX_RIBBON_PTS = 128;
const ribbonXs = new Float32Array(MAX_RIBBON_PTS);
const ribbonYs = new Float32Array(MAX_RIBBON_PTS);

/**
 * 4. Waveform Ribbon (Upgraded Broadcast Edition)
 * Smooth quadratic Catmull-Rom splines driven by isolated melody pitch, damped spring surge,
 * translucent atmospheric area-fill depth, edge vignette tapering, and multi-pass additive bloom.
 */
export const waveformRibbonEffect: EffectDefinition = {
  type: 'waveformRibbon',
  label: 'მელოდიური ლენტი',
  shortDesc: 'გლუვი სპლაინ-ლენტი, სიღრმის შრეები და ბლუმ-ნათება',
  category: 'spectrum',
  defaultProps: {
    y: 0.52,
    w: 0.94,
    h: 0.42,
    color: '#00f0ff',
    color2: '#8b5cf6',
    audioSource: 'melody',
    colorMode: 'auto',
    paletteId: 'neon',
    smoothness: 0.72,
    attack: 0.68,
    release: 0.42,
    intensity: 1.05,
    glow: 0.85,
    bloomIntensity: 0.95,
    hueDrift: 0.3,
    bgContrast: 0.4,
    spin: 0.65,
    blend: 'lighter',
  },
  render: (rc) => {
    const { ctx, layer, w, h, t, resScale, qualityScale, analysis, opacity } = rc;
    const params = resolveEffectParams(rc);
    const st = getLayerMotionState(layer.id, t);

    const pts = Math.max(42, Math.min(MAX_RIBBON_PTS, Math.round(86 * qualityScale)));
    const env = updateEnvelope(st, params.rawEnergy, params.attack, params.release, params.dt);
    const springAmp = stepSpring(
      st,
      env * 0.45,
      analysis.kick ? 1.15 * Math.min(1.5, params.intensity) : 0,
      155,
      13.2,
      params.dt
    );

    const tdSmooth = updateTimeDomainSmooth(st, analysis, pts, params.smoothness, params.dt);
    const freqFactor = 2.0 + Math.min(3.8, analysis.dominantFreq / 440);
    const speed = (1.35 + Math.abs(params.speed) * 2.8) * (params.speed < 0 ? -1 : 1);

    const boxW = Math.max(16, w * 1.08);
    const boxH = Math.max(16, h * 1.34);
    const colors = resolveEffectColors(layer, rc, 0.25);
    const [r1, g1, b1] = hexToRgbTuple(layer.color || '#00f0ff');
    const [r2, g2, b2] = hexToRgbTuple(layer.color2 || '#8b5cf6');

    const dynamicAmp = Math.min(
      1.35,
      0.26 + easeOutExpo(Math.min(1, env * 0.72 + params.energy * 0.45)) * 0.85 + Math.max(0, springAmp) * 0.22
    );

    drawWithMultiPassBloom(
      ctx,
      boxW,
      boxH,
      params.bloomIntensity,
      qualityScale,
      opacity,
      layer.blend || 'lighter',
      (bCtx) => {
        const ribbonGrad = createEffectGradient(rc, -w / 2, 0, w / 2, 0);

        // Render back-to-front (strand 2 -> 1 -> 0 primary foreground)
        for (let strand = 2; strand >= 0; strand--) {
          const phase = strand * 1.05;
          const speedMult = strand === 0 ? 1 : strand === 1 ? 0.82 : 0.65;
          const strandScale = strand === 0 ? 1 : strand === 1 ? 0.78 : 0.58;

          for (let i = 0; i < pts; i++) {
            const u = i / (pts - 1);
            const x = -w * 0.5 + u * w;
            // Smooth edge taper dissolving cleanly into baseline at both ends
            const edgeTaper = Math.pow(Math.sin(u * Math.PI), 1.15);
            const tdWave = tdSmooth[i];
            const spec = sampleFreq(analysis.fd, u * analysis.fd.length * 0.34);

            const carrier =
              Math.sin(u * Math.PI * freqFactor - t * speed * speedMult + phase) * (0.48 + spec * 0.52) +
              Math.cos(u * Math.PI * (freqFactor * 1.65) + t * speed * 0.42 + phase) * 0.22;

            const y = (carrier * 0.66 + tdWave * 0.34) * (h * 0.42) * edgeTaper * dynamicAmp * strandScale;
            ribbonXs[i] = x;
            ribbonYs[i] = y;
          }

          // Translucent filled depth ribbon behind strands 0 and 1
          if (strand <= 1) {
            const fillGrad = bCtx.createLinearGradient(-w * 0.5, -h * 0.45, w * 0.5, h * 0.45);
            fillGrad.addColorStop(0, `rgba(${r1},${g1},${b1},0)`);
            fillGrad.addColorStop(0.25, `rgba(${r1},${g1},${b1},${strand === 0 ? 0.16 : 0.08})`);
            fillGrad.addColorStop(0.75, `rgba(${r2},${g2},${b2},${strand === 0 ? 0.14 : 0.07})`);
            fillGrad.addColorStop(1, `rgba(${r2},${g2},${b2},0)`);

            bCtx.globalAlpha = 1;
            bCtx.fillStyle = fillGrad;
            bCtx.beginPath();
            bCtx.moveTo(ribbonXs[0], 0);
            traceSmoothCurve(bCtx, ribbonXs, ribbonYs, pts, false);
            bCtx.lineTo(ribbonXs[pts - 1], 0);
            bCtx.closePath();
            bCtx.fill();
          }

          // Smooth curved stroke strand
          bCtx.beginPath();
          traceSmoothCurve(bCtx, ribbonXs, ribbonYs, pts, true);
          bCtx.strokeStyle = strand === 2 ? colors.secondary : ribbonGrad;
          bCtx.globalAlpha = strand === 0 ? 1 : strand === 1 ? 0.52 : 0.28;
          bCtx.lineWidth = Math.max(1.4, (strand === 0 ? 3.8 : strand === 1 ? 2.2 : 1.5) * resScale);
          bCtx.lineCap = 'round';
          bCtx.lineJoin = 'round';
          bCtx.stroke();

          // White-hot specular core highlight along primary ribbon crest
          if (strand === 0) {
            bCtx.beginPath();
            traceSmoothCurve(bCtx, ribbonXs, ribbonYs, pts, true);
            bCtx.strokeStyle = 'rgba(255,255,255,0.68)';
            bCtx.globalAlpha = Math.min(0.85, 0.32 + env * 0.5);
            bCtx.lineWidth = Math.max(1, 1.35 * resScale);
            bCtx.stroke();
          }
        }
      }
    );
  },
};
