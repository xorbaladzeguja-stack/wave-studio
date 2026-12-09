import React from 'react';
import { Activity, AudioWaveform, RotateCcw, Scissors, SlidersHorizontal, Volume2 } from 'lucide-react';
import type { AudioToolsConfig } from '../types/visualizer';
import { DEFAULT_AUDIO_TOOLS, resolveTrimBounds } from '../utils/audioProcessing';
import { formatTime } from '../utils/canvasRenderer';
import { SliderControl } from './SliderControl';

interface AudioToolsTabProps {
  hasAudio: boolean;
  trackName: string;
  currentTime: number;
  duration: number;
  bpm: number;
  beatConfidence: number;
  isKickActive: boolean;
  waveformPeaks: number[];
  audioTools: AudioToolsConfig;
  onChangeAudioTools: (patch: Partial<AudioToolsConfig>) => void;
  onSeek: (t: number) => void;
}

export const AudioToolsTab: React.FC<AudioToolsTabProps> = ({
  hasAudio,
  trackName,
  currentTime,
  duration,
  bpm,
  beatConfidence,
  isKickActive,
  waveformPeaks,
  audioTools,
  onChangeAudioTools,
  onSeek,
}) => {
  const safeDur = Math.max(0, duration || 0);
  const { start, end, trimmedDuration } = resolveTrimBounds(safeDur, audioTools);
  const startPct = safeDur > 0 ? (start / safeDur) * 100 : 0;
  const endPct = safeDur > 0 ? (end / safeDur) * 100 : 100;
  const playPct = safeDur > 0 ? Math.min(100, Math.max(0, (currentTime / safeDur) * 100)) : 0;

  const handleWaveformClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (safeDur <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * safeDur);
  };

  const setStartToCurrent = () => {
    if (safeDur <= 0) return;
    const clamped = Math.max(0, Math.min(currentTime, (end || safeDur) - 0.5));
    onChangeAudioTools({ trimStart: Number(clamped.toFixed(2)) });
  };

  const setEndToCurrent = () => {
    if (safeDur <= 0) return;
    const clamped = Math.max(start + 0.5, Math.min(safeDur, currentTime));
    onChangeAudioTools({ trimEnd: Number(clamped.toFixed(2)) });
  };

  return (
    <div className="space-y-3.5">
      {/* Live BPM & Spectral Flux Beat Monitor */}
      <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#f2f0fa]">
            <Activity className="w-4 h-4 text-[#ff2d75] shrink-0" />
            <span>ბიტის დეტექტორი & BPM</span>
          </div>
          <p className="text-[11px] text-[#8c88a6] mt-0.5 truncate">
            {hasAudio ? trackName : 'ჩართე მუსიკა ტემპის გამოსათვლელად'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div
            aria-label="ბიტის ინდიკატორი"
            className={`w-3.5 h-3.5 rounded-full transition-transform duration-75 ${
              isKickActive
                ? 'bg-[#ff2d75] scale-125 shadow-[0_0_12px_#ff2d75]'
                : 'bg-[#2b2a3e] scale-100'
            }`}
          />
          <div className="px-3 py-1.5 rounded-xl bg-[#191928] border border-[#2b2a40] text-right">
            <div className="font-mono-num text-sm font-extrabold text-[#00f0ff] leading-none">
              {bpm > 0 ? `${bpm} BPM` : '-- BPM'}
            </div>
            <div className="text-[10px] font-mono-num text-[#8c88a6] mt-0.5">
              სიზუსტე {Math.round(beatConfidence * 100)}%
            </div>
          </div>
        </div>
      </div>

      {/* Audio Trimmer & Waveform */}
      <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-[#f2f0fa]">
            <Scissors className="w-4 h-4 text-[#00f0ff]" />
            <span>აუდიოს მოჭრა (Trim)</span>
          </span>
          <div className="flex items-center gap-2">
            <span className="font-mono-num text-[11px] text-[#00f0ff]">
              {formatTime(start)} → {formatTime(end)} ({formatTime(trimmedDuration)})
            </span>
            <button
              type="button"
              onClick={() => onChangeAudioTools({ trimStart: 0, trimEnd: 0 })}
              title="მოჭრის განულება"
              className="min-h-[34px] px-2 rounded-lg bg-[#1a1a28] hover:bg-[#242438] text-[#c7c3de] inline-flex items-center gap-1 text-[11px] font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>განულება</span>
            </button>
          </div>
        </div>

        {/* Visual Waveform with Active Trim Overlay */}
        <div
          onClick={handleWaveformClick}
          role="slider"
          aria-label="ტრეკის ტალღა"
          aria-valuemin={0}
          aria-valuemax={safeDur}
          aria-valuenow={currentTime}
          tabIndex={0}
          className="relative h-16 rounded-xl bg-[#0a0a11] border border-[#252438] overflow-hidden cursor-pointer flex items-center px-1 gap-[2px]"
        >
          {waveformPeaks.length > 0 ? (
            waveformPeaks.map((pk, idx) => {
              const barPct = ((idx + 0.5) / waveformPeaks.length) * 100;
              const insideTrim = barPct >= startPct && barPct <= endPct;
              return (
                <div
                  key={idx}
                  className="flex-1 rounded-full transition-colors"
                  style={{
                    height: `${Math.max(10, Math.round(pk * 88))}%`,
                    backgroundColor: insideTrim
                      ? barPct <= playPct
                        ? '#ff2d75'
                        : '#00f0ff'
                      : '#28273b',
                  }}
                />
              );
            })
          ) : (
            <div className="w-full flex items-center justify-center gap-1.5 text-[11px] text-[#6d6988]">
              <AudioWaveform className="w-4 h-4" />
              <span>ტალღა გამოჩნდება აუდიოს ჩატვირთვის შემდეგ</span>
            </div>
          )}

          {/* Dimmed Left & Right Trimmed Regions */}
          {startPct > 0.5 && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 bg-black/55 border-r-2 border-[#00f0ff]"
              style={{ width: `${startPct}%` }}
            />
          )}
          {endPct < 99.5 && (
            <div
              className="pointer-events-none absolute inset-y-0 right-0 bg-black/55 border-l-2 border-[#ff2d75]"
              style={{ width: `${100 - endPct}%` }}
            />
          )}

          {/* Playhead */}
          {safeDur > 0 && (
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_#fff]"
              style={{ left: `${playPct}%` }}
            />
          )}
        </div>

        {/* Quick Set Trim Points to Current Playhead */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!hasAudio || safeDur <= 0}
            onClick={setStartToCurrent}
            className="min-h-[44px] px-3 rounded-xl bg-[#181826] hover:bg-[#222236] border border-[#00f0ff]/40 text-xs font-bold text-[#00f0ff] disabled:opacity-45"
          >
            დასაწყისი = {formatTime(currentTime)}
          </button>
          <button
            type="button"
            disabled={!hasAudio || safeDur <= 0}
            onClick={setEndToCurrent}
            className="min-h-[44px] px-3 rounded-xl bg-[#181826] hover:bg-[#222236] border border-[#ff2d75]/40 text-xs font-bold text-[#ff2d75] disabled:opacity-45"
          >
            დასასრული = {formatTime(currentTime)}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
          <SliderControl
            label="დასაწყისი (Trim Start)"
            value={start}
            min={0}
            max={Math.max(0.5, safeDur - 0.5)}
            step={0.1}
            onChange={(v) =>
              onChangeAudioTools({
                trimStart: Number(Math.min(v, (end || safeDur) - 0.5).toFixed(2)),
              })
            }
            formatValue={(v) => formatTime(v)}
          />
          <SliderControl
            label="დასასრული (Trim End)"
            value={end || safeDur}
            min={Math.min(safeDur, start + 0.5)}
            max={Math.max(1, safeDur)}
            step={0.1}
            onChange={(v) =>
              onChangeAudioTools({
                trimEnd: v >= safeDur - 0.15 ? 0 : Number(Math.max(start + 0.5, v).toFixed(2)),
              })
            }
            formatValue={(v) => formatTime(v)}
          />
        </div>
      </div>

      {/* Fade In / Fade Out */}
      <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#f2f0fa]">
          <SlidersHorizontal className="w-4 h-4 text-[#00f0ff]" />
          <span>ხმის გადასვლა (Fade In / Out)</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
          <SliderControl
            label="შემოსვლა (Fade In)"
            value={audioTools.fadeIn}
            min={0}
            max={10}
            step={0.1}
            onChange={(v) => onChangeAudioTools({ fadeIn: v })}
            formatValue={(v) => `${v.toFixed(1)} წმ`}
          />
          <SliderControl
            label="გასვლა (Fade Out)"
            value={audioTools.fadeOut}
            min={0}
            max={10}
            step={0.1}
            onChange={(v) => onChangeAudioTools({ fadeOut: v })}
            formatValue={(v) => `${v.toFixed(1)} წმ`}
          />
        </div>
      </div>

      {/* Loudness Normalization (-14 LUFS) */}
      <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
        <label className="flex items-center justify-between gap-3 cursor-pointer select-none min-h-[48px]">
          <div className="min-w-0">
            <span className="flex items-center gap-1.5 text-[13px] font-bold text-[#f2f0fa]">
              <Volume2 className="w-4 h-4 text-[#00f0ff] shrink-0" />
              <span>ხმის ნორმალიზაცია (-14 LUFS)</span>
            </span>
            <span className="block text-[11px] text-[#8c88a6] mt-0.5 leading-snug">
              ექსპორტისას ასწორებს ხმის დონეს YouTube სტანდარტზე (-14 LUFS) კლიპინგის გარეშე
            </span>
          </div>
          <input
            type="checkbox"
            checked={audioTools.normalizeLufs}
            onChange={(e) =>
              onChangeAudioTools({
                normalizeLufs: e.target.checked,
                targetLufs: DEFAULT_AUDIO_TOOLS.targetLufs,
              })
            }
            className="w-6 h-6 rounded accent-[#00f0ff] cursor-pointer shrink-0"
          />
        </label>
      </div>
    </div>
  );
};
