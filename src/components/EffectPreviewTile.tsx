import React, { useEffect, useMemo, useRef } from 'react';
import { Plus } from 'lucide-react';
import { createLayer, DEFAULT_FX } from '../constants/presets';
import type { VisualizerCatalogItem } from '../constants/visualizerCatalog';
import { getModularEffect, populatePreviewAudioArrays, renderEffectThumbnail } from '../effects/registry';
import type { GlobalEffects, Layer, LayerType } from '../types/visualizer';
import { AudioAnalyzer } from '../utils/audioAnalyzer';
import { renderScene } from '../utils/canvasRenderer';
import { LayerTypeIcon } from './StudioIcons';

interface EffectPreviewTileProps {
  item: VisualizerCatalogItem;
  onAdd: (type: LayerType) => void;
}

const THUMB_FX: GlobalEffects = {
  ...DEFAULT_FX,
  glow: 0.45,
  vig: 0,
  flash: 0,
  bassGlow: 0,
  edgePulse: 0,
};

export const EffectPreviewTile: React.FC<EffectPreviewTileProps> = ({ item, onAdd }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const visibleRef = useRef(true);
  const modularDef = getModularEffect(item.type);

  const classicPreviewState = useMemo(() => {
    if (modularDef) return null;
    const bg = createLayer(-10, 'bg', {
      bgMode: 'solid',
      color: '#070710',
      color2: '#070710',
      dim: 0,
      sens: 0,
    });
    const demoLayer: Layer = createLayer(-20, item.type, {
      x: 0.5,
      y: item.type === 'bars' ? 0.88 : item.type === 'mountain' || item.type === 'mountainLines' ? 0.62 : 0.5,
      w: item.type === 'circle' || item.type === 'heart' ? 0.78 : 0.88,
      h: item.type === 'circle' || item.type === 'heart' ? 0.78 : item.type === 'mountain' || item.type === 'mountainLines' ? 0.52 : 0.66,
      showPlayer: false,
      sens: 1.15,
    });
    return {
      layers: [bg, demoLayer],
      fd: new Uint8Array(256),
      td: new Uint8Array(256),
      analyzer: new AudioAnalyzer(),
    };
  }, [item.type, modularDef]);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        visibleRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastDraw = 0;

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      if (!visibleRef.current) return;
      if (now - lastDraw < 38) return; // ~26fps lightweight live thumbnail
      lastDraw = now;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = 160;
      const cssH = 92;
      const tw = Math.round(cssW * dpr);
      const th = Math.round(cssH * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const t = now * 0.001;
      ctx.save();
      ctx.scale(dpr, dpr);
      if (modularDef) {
        renderEffectThumbnail(ctx, modularDef, cssW, cssH, t);
      } else if (classicPreviewState) {
        populatePreviewAudioArrays(classicPreviewState.fd, classicPreviewState.td, t);
        renderScene(
          ctx,
          cssW,
          cssH,
          t,
          classicPreviewState.layers,
          THUMB_FX,
          classicPreviewState.fd,
          classicPreviewState.td,
          {
            currentTime: t,
            duration: 60,
            isPlaying: true,
            analyzer: classicPreviewState.analyzer,
            qualityScale: 0.75,
          }
        );
      }
      ctx.restore();
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [classicPreviewState, modularDef]);

  return (
    <button
      ref={cardRef}
      type="button"
      onClick={() => onAdd(item.type)}
      className="group relative flex flex-col overflow-hidden rounded-2xl bg-[#11111a] hover:bg-[#191928] border border-[#262538] hover:border-[#00f0ff]/60 text-left transition-all active:scale-[0.97]"
    >
      <div className="relative w-full h-[86px] bg-[#070710] overflow-hidden border-b border-[#1f1e2e]">
        <canvas ref={canvasRef} className="w-full h-full block" />
        <span className="absolute top-1.5 right-1.5 w-8 h-8 rounded-xl bg-[#00f0ff]/95 text-[#08080c] flex items-center justify-center shadow-[0_0_12px_rgba(0,240,255,0.4)] group-hover:scale-105 transition-transform">
          <Plus className="w-4 h-4 stroke-[2.5]" />
        </span>
      </div>
      <div className="p-2.5 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <LayerTypeIcon
            type={item.type}
            className={`w-3.5 h-3.5 shrink-0 ${item.isClassic ? 'text-[#00f0ff]' : 'text-[#ff2d75]'}`}
          />
          <span className="text-[12px] font-bold text-[#f2f0fa] truncate">{item.label}</span>
        </div>
        <div className="text-[10px] text-[#8c88a6] truncate mt-0.5">
          {item.isClassic ? 'კლასიკური' : 'Pro'} · {item.shortDesc}
        </div>
      </div>
    </button>
  );
};
