import React, { useEffect, useRef, useState } from 'react';
import { Square } from 'lucide-react';
import { PRESETS } from '../constants/presets';
import type { ExportFps } from '../types/visualizer';
import {
  CleanViewIcon,
  ExportVideoIcon,
  PresetStackIcon,
  WaveBrandIcon,
} from './StudioIcons';

interface TopBarProps {
  isExporting: boolean;
  exportProgress: number | null;
  exportFps: ExportFps;
  onApplyPreset: (name: string) => void;
  onExportVideo: () => void;
  onStopExport: () => void;
  onExportPng: () => void;
  onToggleHideUI: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  isExporting,
  exportProgress,
  exportFps,
  onApplyPreset,
  onExportVideo,
  onStopExport,
  onExportPng,
  onToggleHideUI,
}) => {
  const [openMenu, setOpenMenu] = useState<'presets' | 'export' | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  return (
    <header
      ref={barRef}
      className="relative z-30 flex items-center justify-between gap-2 px-3 py-1.5 bg-[#0a0a0e]/95 backdrop-blur-md border-b border-[#1f1e2e] shrink-0"
    >
      <div className="flex items-center gap-2 min-w-0">
        <WaveBrandIcon className="w-6 h-6 text-[#00f0ff] shrink-0" />
        <span className="text-[13px] sm:text-sm font-extrabold tracking-[0.08em] text-[#f2f0fa] whitespace-nowrap shrink-0">
          WAVE STUDIO
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleHideUI}
          title="სუფთა ჩაწერის რეჟიმი (H)"
          aria-label="ინტერფეისის დამალვა"
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-[#151520] hover:bg-[#1e1e2e] border border-[#28263b] text-xs font-medium text-[#b8b4d1] whitespace-nowrap shrink-0 active:scale-[0.97] transition-all"
        >
          <CleanViewIcon className="w-4 h-4 text-[#8c88a6] shrink-0" />
          <span className="hidden sm:inline">დამალვა</span>
        </button>

        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'presets' ? null : 'presets'))}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-[#151520] hover:bg-[#1e1e2e] border border-[#28263b] text-xs font-semibold text-[#e6e3f5] whitespace-nowrap shrink-0 active:scale-[0.97] transition-all"
          aria-label="პრესეტები"
        >
          <PresetStackIcon className="w-4 h-4 text-[#00f0ff] shrink-0" />
          <span>პრესეტები</span>
        </button>

        {isExporting ? (
          <button
            type="button"
            onClick={onStopExport}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-[#ff2d75] text-white text-xs font-bold whitespace-nowrap shrink-0 active:scale-[0.97] transition-transform"
          >
            <Square className="w-3.5 h-3.5 fill-current shrink-0" />
            <span className="font-mono-num">
              {exportProgress !== null ? `${exportProgress}% · გაუქმება` : 'შეჩერება'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'export' ? null : 'export'))}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-[#ff2d75] hover:bg-[#ff4585] text-white text-xs font-bold whitespace-nowrap shrink-0 shadow-[0_0_12px_rgba(255,45,117,0.35)] active:scale-[0.97] transition-all"
            aria-label="ექსპორტი"
          >
            <ExportVideoIcon className="w-4 h-4 shrink-0" />
            <span>ექსპორტი</span>
          </button>
        )}
      </div>

      {openMenu === 'presets' && (
        <div className="absolute right-2.5 top-full mt-1.5 w-52 rounded-2xl bg-[#14141e]/95 backdrop-blur-md border border-[#29283d] p-1.5 shadow-2xl z-40 max-h-[65dvh] overflow-y-auto avee-scroll">
          {Object.keys(PRESETS).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                onApplyPreset(key);
                setOpenMenu(null);
              }}
              className="w-full min-h-[44px] text-left px-3 py-2 rounded-xl text-xs font-medium text-[#e6e3f5] hover:bg-[#1f1f2e] hover:text-[#00f0ff] transition-colors flex items-center justify-between"
            >
              <span>{key}</span>
            </button>
          ))}
        </div>
      )}

      {openMenu === 'export' && (
        <div className="absolute right-2.5 top-full mt-1.5 w-56 rounded-2xl bg-[#14141e]/95 backdrop-blur-md border border-[#29283d] p-2 shadow-2xl z-40 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => {
              onExportVideo();
              setOpenMenu(null);
            }}
            className="w-full min-h-[44px] text-left px-3 py-2 rounded-xl text-xs font-bold bg-[#ff2d75] text-white hover:bg-[#ff4585] transition-colors flex items-center gap-2"
          >
            <ExportVideoIcon className="w-4 h-4 shrink-0" />
            <span>ვიდეოს ექსპორტი (MP4 · {exportFps}fps)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onExportPng();
              setOpenMenu(null);
            }}
            className="w-full min-h-[44px] text-left px-3 py-2 rounded-xl text-xs font-medium text-[#e6e3f5] hover:bg-[#1f1f2e] transition-colors"
          >
            კადრის შენახვა (PNG)
          </button>
        </div>
      )}
    </header>
  );
};
