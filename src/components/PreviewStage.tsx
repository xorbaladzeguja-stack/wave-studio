import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { ASPECT_RATIOS } from '../constants/presets';
import type { AspectRatioKey, CanvasHitRegions, PreviewQuality } from '../types/visualizer';
import { StudioPauseIcon, StudioPlayIcon } from './StudioIcons';

interface PreviewStageProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  aspectRatio: AspectRatioKey;
  onChangeAspectRatio: (ar: AspectRatioKey) => void;
  previewQuality: PreviewQuality;
  onChangePreviewQuality: (q: PreviewQuality) => void;
  canDragSelected: boolean;
  isExporting: boolean;
  exportProgress: number | null;
  isPlaying: boolean;
  hideUI: boolean;
  hitRegionsRef: React.RefObject<CanvasHitRegions>;
  onSeekRatio: (ratio: number) => void;
  onSeekBy: (delta: number) => void;
  onTogglePlay: () => void;
  onCanvasDrag: (nx: number, ny: number) => void;
  onCanvasDragEnd: () => void;
}

export const PreviewStage: React.FC<PreviewStageProps> = ({
  canvasRef,
  aspectRatio,
  onChangeAspectRatio,
  previewQuality,
  onChangePreviewQuality,
  canDragSelected,
  isExporting,
  exportProgress,
  isPlaying,
  hideUI,
  hitRegionsRef,
  onSeekRatio,
  onSeekBy,
  onTogglePlay,
  onCanvasDrag,
  onCanvasDragEnd,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const draggingLayerRef = useRef(false);
  const scrubbingBarRef = useRef(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const ratioDef = ASPECT_RATIOS[aspectRatio];

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const toggleFullscreen = async () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      try {
        if (stageRef.current?.requestFullscreen) {
          await stageRef.current.requestFullscreen();
        }
      } catch {
        // Fallback to in-app fullscreen overlay
      }
    } else {
      setIsFullscreen(false);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    }
  };

  const toLogical = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return { lx: 0, ly: 0, nx: 0.5, ny: 0.5 };
    const r = c.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    return { lx: nx * ratioDef.w, ly: ny * ratioDef.h, nx, ny };
  };

  const inCircle = (px: number, py: number, c: { cx: number; cy: number; r: number } | null) =>
    Boolean(c && Math.hypot(px - c.cx, py - c.cy) <= c.r);

  const inProgressBar = (
    px: number,
    py: number,
    r: { x: number; y: number; w: number; h: number } | null
  ) => Boolean(r && px >= r.x - 14 && px <= r.x + r.w + 14 && py >= r.y && py <= r.y + r.h);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { lx, ly, nx, ny } = toLogical(e);
    const hits = hitRegionsRef.current;

    if (hits) {
      if (inProgressBar(lx, ly, hits.progressBar)) {
        scrubbingBarRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        const bar = hits.progressBar!;
        onSeekRatio(Math.max(0, Math.min(1, (lx - bar.x) / bar.w)));
        return;
      }
      if (inCircle(lx, ly, hits.playBtn)) {
        onTogglePlay();
        return;
      }
      if (inCircle(lx, ly, hits.rewindBtn)) {
        onSeekBy(-5);
        return;
      }
      if (inCircle(lx, ly, hits.forwardBtn)) {
        onSeekBy(5);
        return;
      }
    }

    if (!canDragSelected) return;
    draggingLayerRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onCanvasDrag(nx, ny);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (scrubbingBarRef.current) {
      const { lx } = toLogical(e);
      const bar = hitRegionsRef.current?.progressBar;
      if (bar) {
        onSeekRatio(Math.max(0, Math.min(1, (lx - bar.x) / bar.w)));
      }
      return;
    }
    if (!draggingLayerRef.current) return;
    const { nx, ny } = toLogical(e);
    onCanvasDrag(nx, ny);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (scrubbingBarRef.current) {
      scrubbingBarRef.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }
    if (draggingLayerRef.current) {
      draggingLayerRef.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onCanvasDragEnd();
    }
  };

  const canvasBoxStyle: React.CSSProperties =
    isFullscreen || hideUI
      ? {
          aspectRatio: `${ratioDef.w} / ${ratioDef.h}`,
          maxHeight: '100dvh',
          maxWidth: '100vw',
        }
      : {
          aspectRatio: `${ratioDef.w} / ${ratioDef.h}`,
          maxWidth: '100%',
        };

  return (
    <section
      ref={stageRef}
      aria-label="ვიზუალიზაციის ფანჯარა"
      className={
        isFullscreen || hideUI
          ? 'fixed inset-0 z-50 bg-[#040407] flex items-center justify-center p-2'
          : 'shrink-0 lg:flex-1 lg:min-h-0 bg-[#050508] border-b border-[#1f1e2e] px-2.5 pt-2 pb-2 flex flex-col items-center justify-center gap-2'
      }
    >
      {/* Compact Single-Row Aspect Ratio & Preview Quality Bar */}
      {!isFullscreen && !hideUI && (
        <div className="w-full max-w-2xl flex items-center justify-between gap-1.5">
          <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-[#12121a] border border-[#232234]">
            {(['16:9', '9:16', '1:1'] as AspectRatioKey[]).map((key) => {
              const active = aspectRatio === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChangeAspectRatio(key)}
                  className={`min-h-[36px] min-w-[42px] px-2.5 rounded-lg text-[11px] font-bold font-mono-num transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#00f0ff] text-[#08080c] shadow-[0_0_10px_rgba(0,240,255,0.4)]'
                      : 'text-[#8c88a6] hover:text-[#f2f0fa]'
                  }`}
                >
                  {key}
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-[#12121a] border border-[#232234]">
            {(
              [
                ['auto', 'Auto'],
                ['low', 'Low'],
                ['medium', 'Med'],
                ['high', 'High'],
              ] as [PreviewQuality, string][]
            ).map(([q, label]) => {
              const active = previewQuality === q;
              return (
                <button
                  key={q}
                  type="button"
                  onClick={() => onChangePreviewQuality(q)}
                  title={
                    q === 'auto'
                      ? 'ავტო-ხარისხი (FPS < 45-ზე ავტომატურად ამცირებს დატვირთვას)'
                      : 'პრევიუს ხარისხი (ექსპორტი ყოველთვის Full HD)'
                  }
                  className={`min-h-[36px] min-w-[36px] px-2 rounded-lg text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#ff2d75] text-white shadow-[0_0_8px_rgba(255,45,117,0.4)]'
                      : 'text-[#8c88a6] hover:text-[#f2f0fa]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <span className="hidden sm:inline text-[11px] text-[#8c88a6] font-mono-num truncate">
            {ratioDef.w}×{ratioDef.h}
          </span>
        </div>
      )}

      {/* Responsive Preview Canvas Box */}
      <div
        className={`relative flex items-center justify-center ${
          isFullscreen || hideUI ? 'w-full h-full' : 'w-full lg:flex-1 lg:min-h-0'
        }`}
      >
        <div
          className={`relative overflow-hidden rounded-2xl border border-[#252438] bg-black shadow-[0_0_24px_rgba(0,0,0,0.8)] flex items-center justify-center ${
            isFullscreen || hideUI
              ? ''
              : aspectRatio === '9:16'
                ? 'max-h-[29dvh] lg:max-h-[calc(100dvh-185px)]'
                : aspectRatio === '1:1'
                  ? 'max-h-[27dvh] lg:max-h-[calc(100dvh-185px)]'
                  : 'max-h-[25dvh] lg:max-h-[calc(100dvh-185px)]'
          }`}
          style={canvasBoxStyle}
        >
          <canvas
            ref={canvasRef}
            width={ratioDef.w}
            height={ratioDef.h}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-full block touch-none select-none cursor-crosshair"
          />

          {/* Fullscreen Toggle Button (40x40 touch hitbox) */}
          {!hideUI && (
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'სრული ეკრანიდან გამოსვლა' : 'სრულ ეკრანზე გაშლა'}
              title={isFullscreen ? 'გამოსვლა (Esc)' : 'სრული ეკრანი'}
              className="absolute top-2 right-2 z-10 w-10 h-10 rounded-xl bg-black/65 hover:bg-black/85 border border-white/15 text-[#f2f0fa] hover:text-[#00f0ff] flex items-center justify-center backdrop-blur-sm active:scale-95 transition-all"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          )}

          {/* Floating Play/Pause inside Fullscreen */}
          {isFullscreen && !hideUI && (
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'პაუზა' : 'დაკვრა'}
              className="absolute bottom-5 left-5 z-10 w-12 h-12 rounded-full bg-[#ff2d75] hover:bg-[#ff4585] text-white flex items-center justify-center shadow-[0_0_18px_rgba(255,45,117,0.55)] active:scale-95 transition-transform"
            >
              {isPlaying ? (
                <StudioPauseIcon className="w-5 h-5" />
              ) : (
                <StudioPlayIcon className="w-5 h-5 ml-0.5" />
              )}
            </button>
          )}

          {isExporting && (
            <div className="absolute bottom-2 inset-x-2 pointer-events-none">
              <div className="h-1.5 w-full rounded-full bg-black/70 overflow-hidden border border-white/10">
                <div
                  className="h-full bg-[#ff2d75] transition-all duration-150"
                  style={{ width: `${exportProgress ?? 100}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
