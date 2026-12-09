import React from 'react';
import type { Keyframe } from '../types/visualizer';
import { formatTime } from '../utils/canvasRenderer';
import {
  AudioDiscFolderIcon,
  DemoPulseIcon,
  NavAudioIcon,
  StudioPauseIcon,
  StudioPlayIcon,
} from './StudioIcons';

interface MusicPlayerProps {
  isPlaying: boolean;
  hasAudio: boolean;
  trackName: string;
  currentTime: number;
  duration: number;
  bpm?: number;
  keyframes: Keyframe[];
  isGeneratingDemo: boolean;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onSelectAudioFile: (file: File) => void;
  onLoadDemoBeat: () => void;
  onBeforePickFile?: () => void;
}

export const MusicPlayer: React.FC<MusicPlayerProps> = ({
  isPlaying,
  hasAudio,
  trackName,
  currentTime,
  duration,
  bpm = 0,
  keyframes,
  isGeneratingDemo,
  onTogglePlay,
  onSeek,
  onSelectAudioFile,
  onLoadDemoBeat,
  onBeforePickFile,
}) => {
  return (
    <section
      aria-label="მუსიკის პლეერი"
      className="shrink-0 bg-[#101018] border-b border-[#222132] px-2.5 py-2 flex items-center gap-2"
    >
      {/* Native file picker overlaid directly inside button for 100% reliable mobile upload */}
      <div className="relative overflow-hidden inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-[#1b1b29] hover:bg-[#242436] border border-[#2d2c42] text-xs font-semibold text-[#00f0ff] whitespace-nowrap shrink-0 active:scale-95 transition-transform">
        <AudioDiscFolderIcon className="w-5 h-5 shrink-0" />
        <span className="hidden sm:inline">მუსიკა</span>
        <input
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
          aria-label="მუსიკის არჩევა"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 text-base"
          onClick={(e) => {
            e.currentTarget.value = '';
            onBeforePickFile?.();
          }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onSelectAudioFile(file);
          }}
        />
      </div>

      {/* Quick Demo Beat button */}
      <button
        type="button"
        disabled={isGeneratingDemo}
        onClick={onLoadDemoBeat}
        title="ჩაშენებული დემო ბიტი"
        aria-label="დემო ბიტის ჩართვა"
        className="inline-flex items-center justify-center gap-1 min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-[#181826] hover:bg-[#222236] border border-[#2d2c42] text-[11px] font-semibold text-[#e6e3f5] whitespace-nowrap shrink-0 active:scale-95 transition-transform disabled:opacity-50"
      >
        <DemoPulseIcon className="w-4 h-4 text-[#ff2d75] shrink-0" />
        <span className="hidden sm:inline">{isGeneratingDemo ? '...' : 'დემო'}</span>
      </button>

      {/* Play / Pause Button */}
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={isPlaying ? 'პაუზა' : 'დაკვრა'}
        className="w-11 h-11 rounded-full bg-[#ff2d75] hover:bg-[#ff4585] text-white flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(255,45,117,0.45)] active:scale-95 transition-transform"
      >
        {isPlaying ? (
          <StudioPauseIcon className="w-4 h-4" />
        ) : (
          <StudioPlayIcon className="w-4 h-4 ml-0.5" />
        )}
      </button>

      {/* Seekbar & Track Info */}
      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <div className="flex items-center justify-between gap-2 text-[11px] leading-none mb-1">
          <span className="flex items-center gap-1.5 text-[#d8d4eb] font-medium truncate">
            <NavAudioIcon className="w-3.5 h-3.5 text-[#00f0ff] shrink-0" active={isPlaying} />
            <span className="truncate">{hasAudio ? trackName : 'აირჩიე მუსიკა ან დემო'}</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {bpm > 0 && (
              <span className="font-mono-num text-[10px] font-bold text-[#00f0ff]">
                {bpm} BPM
              </span>
            )}
            <span className="font-mono-num text-[#8c88a6]">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>
        </div>

        <div className="relative h-5 flex items-center">
          <input
            type="range"
            aria-label="სიმღერის დროის სლაიდერი"
            className="avee-range avee-seek w-full"
            min={0}
            max={duration || 1}
            step={0.05}
            value={Math.min(currentTime, duration || 1)}
            disabled={!hasAudio || duration <= 0}
            onChange={(e) => onSeek(parseFloat(e.target.value))}
          />
          {duration > 0 &&
            keyframes.map((kf, idx) => (
              <span
                key={`${kf.t}-${idx}`}
                className="pointer-events-none absolute top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#ffd166] shadow-[0_0_5px_#ffd166]"
                style={{ left: `${Math.min(100, Math.max(0, (kf.t / duration) * 100))}%` }}
              />
            ))}
        </div>
      </div>
    </section>
  );
};
