import React, { useState } from 'react';
import { Download, FileUp, FolderOpen, Image as ImageIcon, Save, ShieldCheck, Trash2, Video } from 'lucide-react';
import { ASPECT_RATIOS, PRESETS } from '../constants/presets';
import type { AspectRatioKey, ExportFps } from '../types/visualizer';

interface ProjectTabProps {
  savedNames: string[];
  aspectRatio: AspectRatioKey;
  onChangeAspectRatio: (ar: AspectRatioKey) => void;
  exportFps: ExportFps;
  onChangeExportFps: (fps: ExportFps) => void;
  normalizeLufs: boolean;
  isExporting: boolean;
  exportProgress: number | null;
  lastExport: { url: string; filename: string } | null;
  onApplyPreset: (name: string) => void;
  onSaveProject: (name: string) => void;
  onLoadProject: (name: string) => void;
  onDeleteProject: (name: string) => void;
  onExportPng: () => void;
  onExportJsonFile: () => void;
  onImportJsonFile: (file: File) => void;
  onExportVideo: () => void;
  onStopExport: () => void;
  onBeforePickFile?: () => void;
}

export const ProjectTab: React.FC<ProjectTabProps> = ({
  savedNames,
  aspectRatio,
  onChangeAspectRatio,
  exportFps,
  onChangeExportFps,
  normalizeLufs,
  isExporting,
  exportProgress,
  lastExport,
  onApplyPreset,
  onSaveProject,
  onLoadProject,
  onDeleteProject,
  onExportPng,
  onExportJsonFile,
  onImportJsonFile,
  onExportVideo,
  onStopExport,
  onBeforePickFile,
}) => {
  const [projectName, setProjectName] = useState('ჩემი ვიზუალიზაცია');

  return (
    <div className="space-y-4">
      {/* Export Actions */}
      <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-[#f2f0fa]">ვიდეოსა და სურათის ექსპორტი</h3>
          <div className="flex items-center gap-2">
            {normalizeLufs && (
              <span className="px-2 py-0.5 rounded-md bg-[#18262b] border border-[#00f0ff]/30 text-[10px] font-mono-num font-bold text-[#00f0ff]">
                -14 LUFS
              </span>
            )}
            {isExporting && exportProgress !== null && (
              <span className="font-mono-num text-xs font-bold text-[#00f0ff]">
                {exportProgress}%
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(['16:9', '9:16', '1:1'] as AspectRatioKey[]).map((key) => {
            const def = ASPECT_RATIOS[key];
            const active = aspectRatio === key;
            return (
              <button
                key={key}
                type="button"
                disabled={isExporting}
                onClick={() => onChangeAspectRatio(key)}
                className={`min-h-[42px] px-2 py-1.5 rounded-xl border text-center transition-colors ${
                  active
                    ? 'bg-[#00f0ff] text-[#08080c] border-[#00f0ff] font-bold'
                    : 'bg-[#191928] text-[#d8d4eb] border-[#2b2a40]'
                }`}
              >
                <span className="block text-xs font-mono-num font-bold">{key}</span>
                <span className="block text-[10px] opacity-80 font-mono-num">
                  {def.w}×{def.h}
                </span>
              </button>
            );
          })}
        </div>

        {/* 30 FPS / 60 FPS Selector */}
        <div className="grid grid-cols-2 gap-1.5">
          {([30, 60] as ExportFps[]).map((fps) => (
            <button
              key={fps}
              type="button"
              disabled={isExporting}
              onClick={() => onChangeExportFps(fps)}
              className={`min-h-[42px] px-3 rounded-xl border text-xs font-mono-num font-bold transition-colors ${
                exportFps === fps
                  ? 'bg-[#ff2d75] text-white border-[#ff2d75] shadow-[0_0_10px_rgba(255,45,117,0.3)]'
                  : 'bg-[#191928] text-[#d8d4eb] border-[#2b2a40]'
              }`}
            >
              MP4 · {fps} FPS
            </button>
          ))}
        </div>

        {isExporting && (
          <div className="space-y-1.5">
            {exportProgress !== null && (
              <div className="h-2.5 w-full rounded-full bg-[#1b1b29] overflow-hidden border border-[#2b2a40]">
                <div
                  className="h-full bg-[#00f0ff] transition-all duration-150"
                  style={{ width: `${exportProgress}%` }}
                />
              </div>
            )}
            <div className="flex items-center gap-1.5 text-[11px] text-[#00f0ff]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Wake Lock ჩართულია — ტელეფონის ეკრანი არ ჩაქრება რენდერის დროს</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {isExporting ? (
            <button
              type="button"
              onClick={onStopExport}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#ff2d75] text-white text-xs font-bold"
            >
              <Video className="w-4 h-4" />
              <span>
                {exportProgress !== null
                  ? `რენდერის გაუქმება (${exportProgress}%)`
                  : 'ჩაწერის შეჩერება'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onExportVideo}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#ff2d75] hover:bg-[#ff4585] text-white text-xs font-bold shadow-[0_0_14px_rgba(255,45,117,0.35)]"
            >
              <Video className="w-4 h-4" />
              <span>ვიდეოს ექსპორტი (MP4 · {exportFps}fps)</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExportPng}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#1b1b29] hover:bg-[#242436] border border-[#2e2d44] text-xs font-semibold text-[#00f0ff]"
          >
            <ImageIcon className="w-4 h-4" />
            <span>PNG კადრის შენახვა</span>
          </button>
        </div>

        {lastExport && (
          <a
            href={lastExport.url}
            download={lastExport.filename}
            className="flex items-center justify-center gap-2 min-h-[40px] px-3 py-2 rounded-xl bg-[#00f0ff]/15 border border-[#00f0ff]/50 text-xs font-bold text-[#00f0ff]"
          >
            <Download className="w-4 h-4" />
            <span>გადმოწერა: {lastExport.filename}</span>
          </a>
        )}

        <p className="text-[11px] text-[#8c88a6] leading-relaxed">
          ვიდეო იქმნება პირდაპირ MP4 (H.264/AAC) ფაილად არჩეული 16:9 / 9:16 და {exportFps} FPS პარამეტრებით (WebCodecs მხარდაჭერის არქონისას გამოიყენება WebM).
        </p>
      </div>

      {/* Presets */}
      <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
        <h3 className="text-xs font-bold text-[#f2f0fa] mb-2">მზა პრესეტები</h3>
        <div className="flex flex-wrap gap-2">
          {Object.keys(PRESETS).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onApplyPreset(key)}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#191928] hover:bg-[#222236] border border-[#2b2a40] text-xs font-semibold text-[#d8d4eb] hover:text-[#00f0ff] transition-colors"
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      {/* Save / Load in Browser */}
      <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3 space-y-3">
        <h3 className="text-xs font-bold text-[#f2f0fa]">პროექტის შენახვა ბრაუზერში</h3>
        <div className="flex gap-2">
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="პროექტის სახელი"
            className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-[#0b0b11] border border-[#2b2a40] px-3 text-base sm:text-sm text-white focus:outline-none focus:border-[#00f0ff]"
          />
          <button
            type="button"
            onClick={() => onSaveProject(projectName.trim() || 'უსახელო')}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00f0ff] text-[#08080c] text-xs font-bold shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>შენახვა</span>
          </button>
        </div>

        <div className="space-y-1.5">
          {savedNames.length === 0 ? (
            <p className="text-xs text-[#8c88a6]">შენახული პროექტები ჯერ არ არის.</p>
          ) : (
            savedNames.map((name) => (
              <div
                key={name}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#171724] border border-[#262538]"
              >
                <span className="text-xs font-medium text-[#f2f0fa] truncate">{name}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onLoadProject(name)}
                    className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#232236] hover:bg-[#2e2d48] text-xs font-semibold text-[#00f0ff]"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>გახსნა</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteProject(name)}
                    aria-label={`${name} წაშლა`}
                    className="w-8 h-8 rounded-md bg-[#261a24] text-[#ff5c93] flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* JSON File Import/Export */}
      <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
        <h3 className="text-xs font-bold text-[#f2f0fa] mb-2">JSON პროექტის ფაილი</h3>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onExportJsonFile}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#191928] border border-[#2b2a40] text-xs font-semibold text-[#d8d4eb]"
          >
            <Download className="w-4 h-4 text-[#00f0ff]" />
            <span>ფაილად შენახვა</span>
          </button>

          <div className="relative overflow-hidden flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#191928] border border-[#2b2a40] text-xs font-semibold text-[#d8d4eb]">
            <FileUp className="w-4 h-4 text-[#ff2d75] shrink-0" />
            <span>ფაილის გახსნა</span>
            <input
              type="file"
              accept=".json,application/json"
              aria-label="JSON ფაილის გახსნა"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 text-base"
              onClick={(e) => {
                e.currentTarget.value = '';
                onBeforePickFile?.();
              }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJsonFile(file);
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
