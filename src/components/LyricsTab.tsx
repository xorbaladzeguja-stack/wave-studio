import React, { useMemo, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Download,
  FileUp,
  Hand,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import type {
  Layer,
  LyricAlign,
  LyricAnimation,
  LyricFontFamily,
  LyricLine,
  LyricsConfig,
} from '../types/visualizer';
import {
  buildLinesFromPlainText,
  createDefaultLyricsConfig,
  exportLrc,
  exportSrt,
  formatLrcTime,
  nextLyricId,
  parseLrc,
  parseSrt,
} from '../utils/lyricsEngine';
import { downloadBlob } from '../utils/storage';
import { ColorPickerField } from './ColorPickerField';
import { SliderControl } from './SliderControl';

interface LyricsTabProps {
  lyricsLayer: Layer | undefined;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  onEnsureLyricsLayer: () => Layer;
  onUpdateLayer: (id: number, patch: Partial<Layer>) => void;
  onSeek: (time: number) => void;
  onTogglePlay: () => void;
  onBeforePickFile?: () => void;
  onShowToast: (msg: string) => void;
}

const ANIMATIONS: { key: LyricAnimation; label: string }[] = [
  { key: 'karaoke', label: 'კარაოკე (სიტყვით)' },
  { key: 'fade', label: 'Fade' },
  { key: 'slide-up', label: 'Slide-Up' },
  { key: 'typewriter', label: 'Typewriter' },
  { key: 'beat-pop', label: 'ბიტზე გაზრდა' },
];

const FONTS: { key: LyricFontFamily; label: string }[] = [
  { key: 'Noto Sans Georgian', label: 'Noto Sans (ქართული)' },
  { key: 'Noto Serif Georgian', label: 'Noto Serif (კლასიკური)' },
  { key: 'Plus Jakarta Sans', label: 'Plus Jakarta (მოდერნი)' },
  { key: 'Sylfaen', label: 'Sylfaen (ტრადიციული)' },
  { key: 'JetBrains Mono', label: 'JetBrains Mono' },
];

export const LyricsTab: React.FC<LyricsTabProps> = ({
  lyricsLayer,
  currentTime,
  duration,
  isPlaying,
  onEnsureLyricsLayer,
  onUpdateLayer,
  onSeek,
  onTogglePlay,
  onBeforePickFile,
  onShowToast,
}) => {
  const [subMode, setSubMode] = useState<'sync' | 'edit' | 'style'>('sync');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [syncCursor, setSyncCursor] = useState(0);

  const cfg: LyricsConfig = useMemo(
    () => lyricsLayer?.lyrics || createDefaultLyricsConfig(),
    [lyricsLayer]
  );

  const lines = cfg.lines;

  const updateConfig = (patch: Partial<LyricsConfig>) => {
    const target = lyricsLayer || onEnsureLyricsLayer();
    const base = target.lyrics || createDefaultLyricsConfig();
    onUpdateLayer(target.id, {
      vis: true,
      lyrics: { ...base, ...patch },
    });
  };

  const updateLines = (nextLines: LyricLine[]) => {
    const sorted = [...nextLines].sort((a, b) => a.startTime - b.startTime);
    updateConfig({ lines: sorted });
  };

  const activeLineIdx = useMemo(
    () => lines.findIndex((l) => currentTime >= l.startTime && currentTime <= l.endTime),
    [lines, currentTime]
  );

  const handleTapToSync = () => {
    const target = lyricsLayer || onEnsureLyricsLayer();
    const base = target.lyrics || createDefaultLyricsConfig();
    const currentLines = [...base.lines];
    if (currentLines.length === 0) {
      onShowToast('ჯერ დაამატე ტექსტის ხაზები');
      return;
    }

    if (!isPlaying) {
      onTogglePlay();
    }

    const idx = Math.min(syncCursor, currentLines.length - 1);
    const stamp = Number(currentTime.toFixed(2));

    // Close previous line cleanly right at this tap timestamp
    if (idx > 0) {
      const prev = currentLines[idx - 1];
      currentLines[idx - 1] = {
        ...prev,
        endTime: Number(Math.max(prev.startTime + 0.25, stamp - 0.04).toFixed(2)),
      };
    }

    const curr = currentLines[idx];
    const nextStart =
      idx < currentLines.length - 1 ? currentLines[idx + 1].startTime : stamp + 4;
    const endCandidate =
      nextStart > stamp + 0.5 ? Math.min(stamp + 5, nextStart - 0.05) : stamp + 4;

    currentLines[idx] = {
      ...curr,
      startTime: stamp,
      endTime: Number(Math.max(stamp + 0.4, endCandidate).toFixed(2)),
    };

    onUpdateLayer(target.id, {
      vis: true,
      lyrics: { ...base, lines: currentLines },
    });

    if (idx < currentLines.length - 1) {
      setSyncCursor(idx + 1);
    } else {
      onShowToast('ყველა ხაზი სინქრონიზებულია!');
    }
  };

  const handleStampEnd = () => {
    const targetIdx = Math.max(0, Math.min(syncCursor - 1, lines.length - 1));
    const line = lines[targetIdx];
    if (!line) return;
    const next = [...lines];
    next[targetIdx] = {
      ...line,
      endTime: Number(Math.max(line.startTime + 0.25, currentTime).toFixed(2)),
    };
    updateLines(next);
    onShowToast(`დასრულება დაფიქსირდა (${formatLrcTime(currentTime)})`);
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      let parsed: LyricLine[] = [];
      if (lower.endsWith('.srt') || text.includes('-->')) {
        parsed = parseSrt(text);
      } else if (lower.endsWith('.lrc') || /\[\d{1,2}:\d{2}/.test(text)) {
        parsed = parseLrc(text);
      } else {
        parsed = buildLinesFromPlainText(text, duration);
      }

      if (parsed.length === 0) {
        onShowToast('ფაილში სტრიქონები ვერ მოიძებნა');
        return;
      }
      updateLines(parsed);
      setSyncCursor(0);
      onShowToast(`ჩაიტვირთა ${parsed.length} ხაზი`);
    } catch {
      onShowToast('ფაილის წაკითხვა ვერ მოხერხდა');
    }
  };

  const handleApplyBulkText = () => {
    const built = buildLinesFromPlainText(bulkText, duration);
    if (built.length === 0) {
      onShowToast('ჩასვი სიმღერის ტექსტი');
      return;
    }
    updateLines(built);
    setSyncCursor(0);
    setPasteOpen(false);
    onShowToast(`დაემატა ${built.length} ხაზი — გადადი სინქრონზე`);
  };

  const nudgeLineTime = (id: string, field: 'startTime' | 'endTime', delta: number) => {
    const next = lines.map((l) => {
      if (l.id !== id) return l;
      if (field === 'startTime') {
        const s = Math.max(0, Number((l.startTime + delta).toFixed(2)));
        return { ...l, startTime: s, endTime: Math.max(s + 0.25, l.endTime) };
      }
      const e = Math.max(l.startTime + 0.25, Number((l.endTime + delta).toFixed(2)));
      return { ...l, endTime: e };
    });
    updateLines(next);
  };

  return (
    <div className="space-y-3">
      {/* Ensure Lyrics Layer CTA if missing */}
      {!lyricsLayer && (
        <div className="rounded-xl bg-[#141422] border border-[#00f0ff]/40 p-3 flex items-center justify-between gap-2">
          <div className="text-xs text-[#d8d4eb]">
            ლირიკის ფენა ჯერ არ არის დამატებული სცენაზე.
          </div>
          <button
            type="button"
            onClick={() => {
              onEnsureLyricsLayer();
              onShowToast('ლირიკის ფენა დაემატა');
            }}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#00f0ff] text-[#08080c] text-xs font-bold shrink-0"
          >
            + ფენის ჩართვა
          </button>
        </div>
      )}

      {/* Sub-navigation: Sync | Text/LRC | Style */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#12121a] border border-[#242336]">
        {[
          { key: 'sync', label: 'სინქრონი' },
          { key: 'edit', label: 'ტექსტი / LRC' },
          { key: 'style', label: 'სტილი / ფონტი' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setSubMode(tab.key as 'sync' | 'edit' | 'style')}
            className={`min-h-[42px] rounded-lg text-xs font-bold transition-colors ${
              subMode === tab.key
                ? 'bg-[#00f0ff] text-[#08080c] shadow-[0_0_12px_rgba(0,240,255,0.35)]'
                : 'text-[#9d99b8] hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* MODE 1: TAP-TO-SYNC */}
      {subMode === 'sync' && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-[#12121c] border border-[#29283e] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#00f0ff] inline-flex items-center gap-1.5">
                <Hand className="w-4 h-4" />
                <span>Tap-to-Sync რეჟიმი</span>
              </span>
              <span className="font-mono-num text-[#8c88a6]">
                ხაზი {lines.length > 0 ? Math.min(syncCursor + 1, lines.length) : 0} / {lines.length} ·{' '}
                {formatLrcTime(currentTime)}
              </span>
            </div>

            {/* Preview of current & next line to tap */}
            <div className="rounded-xl bg-[#0b0b12] border border-[#222136] p-3 space-y-1.5">
              <div className="text-[11px] text-[#8c88a6]">შემდეგი დასასინქრონებელი ხაზი:</div>
              <div className="text-sm sm:text-base font-bold text-white leading-snug">
                {lines[syncCursor]?.text || 'ყველა ხაზი დასრულებულია'}
              </div>
              {lines[syncCursor + 1] && (
                <div className="text-xs text-[#8c88a6] truncate">
                  მერე: {lines[syncCursor + 1].text}
                </div>
              )}
            </div>

            {/* Giant Mobile-Friendly Tap-to-Sync CTA */}
            <button
              type="button"
              onClick={handleTapToSync}
              className="w-full min-h-[56px] rounded-2xl bg-[#ff2d75] hover:bg-[#ff4585] active:scale-[0.98] text-white text-sm sm:text-base font-extrabold shadow-[0_0_20px_rgba(255,45,117,0.4)] transition-all flex items-center justify-center gap-2"
            >
              <Hand className="w-5 h-5" />
              <span>დააჭირე დროის დასანიშნად</span>
            </button>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setSyncCursor((c) => Math.max(0, c - 1))}
                className="min-h-[42px] rounded-xl bg-[#1a1a28] border border-[#2b2a40] text-xs font-semibold text-[#e6e3f5]"
              >
                ← წინა ხაზი
              </button>
              <button
                type="button"
                onClick={handleStampEnd}
                className="min-h-[42px] rounded-xl bg-[#1a1a28] border border-[#2b2a40] text-xs font-semibold text-[#00f0ff]"
              >
                დასრულება
              </button>
              <button
                type="button"
                onClick={() => setSyncCursor(0)}
                className="min-h-[42px] rounded-xl bg-[#1a1a28] border border-[#2b2a40] text-xs font-semibold text-[#e6e3f5] inline-flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>თავიდან</span>
              </button>
            </div>
          </div>

          {/* Quick Live Line List with Jump-to-Seek */}
          <div className="space-y-1.5">
            {lines.map((line, idx) => {
              const isActive = idx === activeLineIdx;
              const isNextSync = idx === syncCursor;
              return (
                <div
                  key={line.id}
                  onClick={() => {
                    setSyncCursor(idx);
                    onSeek(line.startTime);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSyncCursor(idx);
                      onSeek(line.startTime);
                    }
                  }}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#171b2e] border-[#00f0ff]'
                      : isNextSync
                        ? 'bg-[#1f1524] border-[#ff2d75]/70'
                        : 'bg-[#12121a] border-[#222132]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-sm font-semibold text-white truncate">
                      {line.text}
                    </div>
                    <div className="text-[11px] font-mono-num text-[#8c88a6]">
                      {formatLrcTime(line.startTime)} → {formatLrcTime(line.endTime)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => nudgeLineTime(line.id, 'startTime', -0.1)}
                      className="w-9 h-9 rounded-lg bg-[#1c1b29] text-[#d8d4eb] text-xs font-bold"
                      aria-label="დაწყება -0.1წმ"
                    >
                      -0.1
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeLineTime(line.id, 'startTime', 0.1)}
                      className="w-9 h-9 rounded-lg bg-[#1c1b29] text-[#00f0ff] text-xs font-bold"
                      aria-label="დაწყება +0.1წმ"
                    >
                      +0.1
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODE 2: EDIT TEXT & .LRC / .SRT IMPORT-EXPORT */}
      {subMode === 'edit' && (
        <div className="space-y-3">
          {/* Import / Export / Bulk Paste Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => {
                setBulkText(lines.map((l) => l.text).join('\n'));
                setPasteOpen((v) => !v);
              }}
              className="min-h-[44px] px-3 rounded-xl bg-[#00f0ff] text-[#08080c] text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Type className="w-4 h-4" />
              <span>ტექსტის ჩასმა</span>
            </button>

            <div className="relative overflow-hidden min-h-[44px] px-3 rounded-xl bg-[#191928] border border-[#2d2c42] text-xs font-semibold text-[#e6e3f5] inline-flex items-center justify-center gap-1.5">
              <FileUp className="w-4 h-4 text-[#ff2d75]" />
              <span>.LRC / .SRT</span>
              <input
                type="file"
                accept=".lrc,.srt,.txt,text/plain"
                aria-label="LRC ან SRT იმპორტი"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 text-base"
                onClick={(e) => {
                  e.currentTarget.value = '';
                  onBeforePickFile?.();
                }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImportFile(file);
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => {
                downloadBlob(new Blob([exportLrc(lines)], { type: 'text/plain;charset=utf-8' }), 'lyrics.lrc');
                onShowToast('LRC ფაილი გადმოიწერა');
              }}
              className="min-h-[44px] px-3 rounded-xl bg-[#191928] border border-[#2d2c42] text-xs font-semibold text-[#00f0ff] inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>ექსპორტი .LRC</span>
            </button>

            <button
              type="button"
              onClick={() => {
                downloadBlob(new Blob([exportSrt(lines)], { type: 'text/plain;charset=utf-8' }), 'lyrics.srt');
                onShowToast('SRT ფაილი გადმოიწერა');
              }}
              className="min-h-[44px] px-3 rounded-xl bg-[#191928] border border-[#2d2c42] text-xs font-semibold text-[#d8d4eb] inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>ექსპორტი .SRT</span>
            </button>
          </div>

          {pasteOpen && (
            <div className="rounded-xl bg-[#12121a] border border-[#00f0ff]/40 p-3 space-y-2.5">
              <label className="block text-xs font-semibold text-[#d8d4eb]">
                ჩასვი სიმღერის ტექსტი (თითო ხაზი ახალ სტრიქონზე):
              </label>
              <textarea
                rows={6}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder="მაგ:&#10;შენი ხმა მესმის ქარში&#10;მთები იღვიძებს დილით..."
                className="w-full rounded-xl bg-[#0a0a10] border border-[#2b2a40] p-3 text-sm text-white focus:outline-none focus:border-[#00f0ff]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleApplyBulkText}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#00f0ff] text-[#08080c] text-xs font-bold"
                >
                  ხაზებად დაყოფა
                </button>
                <button
                  type="button"
                  onClick={() => setPasteOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#1b1b29] text-xs font-semibold text-[#d8d4eb]"
                >
                  დახურვა
                </button>
              </div>
            </div>
          )}

          {/* Individual Lines Editor */}
          <div className="space-y-2">
            {lines.map((line, idx) => (
              <div
                key={line.id}
                className="rounded-xl bg-[#12121a] border border-[#222132] p-2.5 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSeek(line.startTime)}
                    className="px-2 py-1 rounded-lg bg-[#1a1a29] text-[11px] font-mono-num text-[#00f0ff] shrink-0"
                    title="გადახვევა ამ დროზე"
                  >
                    #{idx + 1} · {formatLrcTime(line.startTime)}
                  </button>
                  <input
                    type="text"
                    value={line.text}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateLines(
                        lines.map((item) => (item.id === line.id ? { ...item, text: val } : item))
                      );
                    }}
                    className="flex-1 min-w-0 min-h-[40px] rounded-lg bg-[#0b0b11] border border-[#2b2a40] px-2.5 text-sm text-white focus:outline-none focus:border-[#00f0ff]"
                  />
                  <button
                    type="button"
                    onClick={() => updateLines(lines.filter((item) => item.id !== line.id))}
                    aria-label="ხაზის წაშლა"
                    className="w-10 h-10 rounded-lg bg-[#211622] text-[#ff5c93] flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8c88a6]">
                  <div className="flex items-center gap-1">
                    <span>დაწყება:</span>
                    <button
                      type="button"
                      onClick={() => nudgeLineTime(line.id, 'startTime', -0.1)}
                      className="w-8 h-8 rounded-md bg-[#1a1a28] text-white flex items-center justify-center"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono-num text-[#f2f0fa] px-1">
                      {formatLrcTime(line.startTime)}
                    </span>
                    <button
                      type="button"
                      onClick={() => nudgeLineTime(line.id, 'startTime', 0.1)}
                      className="w-8 h-8 rounded-md bg-[#1a1a28] text-white flex items-center justify-center"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <span>დასრულება:</span>
                    <button
                      type="button"
                      onClick={() => nudgeLineTime(line.id, 'endTime', -0.1)}
                      className="w-8 h-8 rounded-md bg-[#1a1a28] text-white flex items-center justify-center"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono-num text-[#f2f0fa] px-1">
                      {formatLrcTime(line.endTime)}
                    </span>
                    <button
                      type="button"
                      onClick={() => nudgeLineTime(line.id, 'endTime', 0.1)}
                      className="w-8 h-8 rounded-md bg-[#1a1a28] text-white flex items-center justify-center"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() => {
                const lastEnd = lines.length > 0 ? lines[lines.length - 1].endTime : currentTime;
                const start = Number((lastEnd + 0.2).toFixed(2));
                updateLines([
                  ...lines,
                  {
                    id: nextLyricId(),
                    startTime: start,
                    endTime: Number((start + 3.5).toFixed(2)),
                    text: 'ახალი სტრიქონი',
                  },
                ]);
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#181826] hover:bg-[#222236] border border-[#2d2c42] text-xs font-bold text-[#00f0ff] inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>ახალი ხაზის დამატება</span>
            </button>
          </div>
        </div>
      )}

      {/* MODE 3: ANIMATIONS & TYPOGRAPHY STYLE */}
      {subMode === 'style' && (
        <div className="space-y-3">
          {/* Animation Preset Grid */}
          <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
            <span className="flex items-center gap-1.5 text-[13px] font-medium text-[#d8d4eb] mb-2">
              <Sparkles className="w-4 h-4 text-[#00f0ff]" />
              <span>გამოჩენის ანიმაცია</span>
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {ANIMATIONS.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => updateConfig({ animation: a.key })}
                  className={`min-h-[42px] px-2.5 rounded-xl text-xs font-bold transition-colors ${
                    cfg.animation === a.key
                      ? 'bg-[#ff2d75] text-white shadow-[0_0_12px_rgba(255,45,117,0.35)]'
                      : 'bg-[#1a1a28] text-[#9d99b8] hover:text-white'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          {/* Georgian & Display Fonts */}
          <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
            <label className="block text-[13px] font-medium text-[#d8d4eb] mb-2">
              შრიფტი (ქართული მხარდაჭერით)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {FONTS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => updateConfig({ fontFamily: f.key })}
                  style={{ fontFamily: f.key }}
                  className={`min-h-[42px] px-3 rounded-xl text-xs font-bold text-left transition-colors ${
                    cfg.fontFamily === f.key
                      ? 'bg-[#00f0ff] text-[#08080c]'
                      : 'bg-[#1a1a28] text-[#e6e3f5] hover:bg-[#232336]'
                  }`}
                >
                  {f.label} · აბგდ
                </button>
              ))}
            </div>
          </div>

          {/* Alignment + Context lines toggle */}
          <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3 space-y-3">
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['left', 'მარცხნივ', AlignLeft],
                  ['center', 'ცენტრში', AlignCenter],
                  ['right', 'მარჯვნივ', AlignRight],
                ] as [LyricAlign, string, typeof AlignCenter][]
              ).map(([al, label, Icon]) => (
                <button
                  key={al}
                  type="button"
                  onClick={() => updateConfig({ align: al })}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                    cfg.align === al
                      ? 'bg-[#00f0ff] text-[#08080c]'
                      : 'bg-[#1a1a28] text-[#9d99b8]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <span className="block text-[13px] font-medium text-[#f2f0fa]">
                  წინა და შემდეგი ხაზების გამოჩენა
                </span>
                <span className="block text-[11px] text-[#8c88a6]">
                  აქტიური ხაზი მკაფიოდ ჩანს, მეზობელი ხაზები რბილად ფერმკრთალდება
                </span>
              </div>
              <input
                type="checkbox"
                checked={cfg.showContextLines}
                onChange={(e) => updateConfig({ showContextLines: e.target.checked })}
                className="w-5 h-5 rounded accent-[#00f0ff]"
              />
            </label>
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
            <SliderControl
              label="შრიფტის ზომა"
              value={lyricsLayer?.size ?? 46}
              min={20}
              max={120}
              step={1}
              onChange={(v) => {
                const target = lyricsLayer || onEnsureLyricsLayer();
                onUpdateLayer(target.id, { size: v });
              }}
              formatValue={(v) => `${Math.round(v)} px`}
            />
            <SliderControl
              label="კონტურის სისქე"
              value={cfg.strokeWidth}
              min={0}
              max={12}
              step={0.5}
              onChange={(v) => updateConfig({ strokeWidth: v })}
              formatValue={(v) => `${v.toFixed(1)} px`}
            />
            <SliderControl
              label="ჩრდილი (Shadow)"
              value={cfg.shadowBlur}
              min={0}
              max={36}
              step={1}
              onChange={(v) => updateConfig({ shadowBlur: v })}
              formatValue={(v) => `${Math.round(v)} px`}
            />
            <SliderControl
              label="ნათება (Glow)"
              value={lyricsLayer?.glow ?? 0.65}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) => {
                const target = lyricsLayer || onEnsureLyricsLayer();
                onUpdateLayer(target.id, { glow: v });
              }}
            />
            <SliderControl
              label="ბიტზე პულსაცია"
              value={lyricsLayer?.beatPulse ?? 0.35}
              min={0}
              max={2}
              step={0.05}
              onChange={(v) => {
                const target = lyricsLayer || onEnsureLyricsLayer();
                onUpdateLayer(target.id, { beatPulse: v });
              }}
            />
            <SliderControl
              label="პოზიცია Y"
              value={lyricsLayer?.y ?? 0.72}
              min={0.1}
              max={0.95}
              step={0.01}
              onChange={(v) => {
                const target = lyricsLayer || onEnsureLyricsLayer();
                onUpdateLayer(target.id, { y: v });
              }}
              formatValue={(v) => `${Math.round(v * 100)}%`}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-3">
            <ColorPickerField
              label="ძირითადი ფერი"
              value={lyricsLayer?.color || '#ffffff'}
              onChange={(c) => {
                const target = lyricsLayer || onEnsureLyricsLayer();
                onUpdateLayer(target.id, { color: c });
              }}
            />
            <ColorPickerField
              label="აქტიური / კარაოკე ფერი"
              value={cfg.highlightColor}
              onChange={(c) => updateConfig({ highlightColor: c })}
            />
            <ColorPickerField
              label="კონტურის ფერი"
              value={cfg.strokeColor}
              onChange={(c) => updateConfig({ strokeColor: c })}
            />
          </div>
        </div>
      )}
    </div>
  );
};
