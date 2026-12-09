import React, { useMemo, useState } from 'react';
import { Image as ImageIcon, Minus, Pause, Play, Plus, Type, ZoomIn } from 'lucide-react';
import type { Layer, LyricLine, SlideItem } from '../types/visualizer';
import { formatLrcTime } from '../utils/lyricsEngine';

interface TimelineTabProps {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  bgLayer: Layer | undefined;
  lyricsLayer: Layer | undefined;
  onSeek: (t: number) => void;
  onTogglePlay: () => void;
  onUpdateLayer: (id: number, patch: Partial<Layer>) => void;
  onOpenLyricsTab: () => void;
  onOpenBackgroundTab: () => void;
}

export const TimelineTab: React.FC<TimelineTabProps> = ({
  currentTime,
  duration,
  isPlaying,
  bgLayer,
  lyricsLayer,
  onSeek,
  onTogglePlay,
  onUpdateLayer,
  onOpenLyricsTab,
  onOpenBackgroundTab,
}) => {
  const [zoom, setZoom] = useState(1);
  const [selectedLyricId, setSelectedLyricId] = useState<string | null>(null);
  const [selectedSlideId, setSelectedSlideId] = useState<string | null>(null);

  const lyricsLines = lyricsLayer?.lyrics?.lines || [];
  const slides = bgLayer?.slideshow?.slides || [];

  const totalSpan = useMemo(() => {
    const maxLyric = lyricsLines.reduce((m, l) => Math.max(m, l.endTime), 0);
    const totalSlides = slides.reduce((s, item) => s + item.duration, 0);
    return Math.max(15, duration || 0, maxLyric, totalSlides);
  }, [duration, lyricsLines, slides]);

  const timelineWidthPx = Math.round(totalSpan * 24 * zoom);

  // Compute sequential slide blocks across timeline
  const slideBlocks = useMemo(() => {
    const blocks: { slide: SlideItem; start: number; end: number }[] = [];
    if (slides.length === 0) return blocks;
    let cursor = 0;
    let safety = 0;
    while (cursor < totalSpan && safety < 200) {
      const s = slides[safety % slides.length];
      const dur = Math.max(0.5, s.duration || 4);
      blocks.push({ slide: s, start: cursor, end: Math.min(totalSpan, cursor + dur) });
      cursor += dur;
      safety += 1;
    }
    return blocks;
  }, [slides, totalSpan]);

  const selectedLyric: LyricLine | undefined =
    lyricsLines.find((l) => l.id === selectedLyricId) ||
    lyricsLines.find((l) => currentTime >= l.startTime && currentTime <= l.endTime);

  const selectedSlide = slides.find((s) => s.id === selectedSlideId) || slides[0];

  const nudgeLyric = (field: 'startTime' | 'endTime', delta: number) => {
    if (!lyricsLayer?.lyrics || !selectedLyric) return;
    const nextLines = lyricsLayer.lyrics.lines.map((l) => {
      if (l.id !== selectedLyric.id) return l;
      if (field === 'startTime') {
        const s = Math.max(0, Number((l.startTime + delta).toFixed(2)));
        return { ...l, startTime: s, endTime: Math.max(s + 0.25, l.endTime) };
      }
      return {
        ...l,
        endTime: Math.max(l.startTime + 0.25, Number((l.endTime + delta).toFixed(2))),
      };
    });
    nextLines.sort((a, b) => a.startTime - b.startTime);
    onUpdateLayer(lyricsLayer.id, {
      lyrics: { ...lyricsLayer.lyrics, lines: nextLines },
    });
  };

  const nudgeSlideDuration = (delta: number) => {
    if (!bgLayer?.slideshow || !selectedSlide) return;
    onUpdateLayer(bgLayer.id, {
      slideshow: {
        ...bgLayer.slideshow,
        slides: bgLayer.slideshow.slides.map((s) =>
          s.id === selectedSlide.id
            ? { ...s, duration: Number(Math.max(1, Math.min(30, s.duration + delta)).toFixed(1)) }
            : s
        ),
      },
    });
  };

  const handleRulerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * totalSpan);
  };

  return (
    <div className="space-y-3">
      {/* Transport + Zoom Bar */}
      <div className="rounded-xl bg-[#12121a] border border-[#222132] p-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            className="w-10 h-10 rounded-full bg-[#ff2d75] text-white flex items-center justify-center shrink-0"
            aria-label={isPlaying ? 'პაუზა' : 'დაკვრა'}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>
          <span className="font-mono-num text-xs font-bold text-[#00f0ff]">
            {formatLrcTime(currentTime)} / {formatLrcTime(totalSpan)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <ZoomIn className="w-3.5 h-3.5 text-[#8c88a6] mr-1" />
          {[1, 2, 3].map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setZoom(z)}
              className={`min-w-[36px] min-h-[34px] rounded-lg text-xs font-bold font-mono-num ${
                zoom === z ? 'bg-[#00f0ff] text-[#08080c]' : 'bg-[#1a1a28] text-[#9d99b8]'
              }`}
            >
              {z}x
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Multi-Track Timeline Canvas */}
      <div className="rounded-xl bg-[#0e0e16] border border-[#232234] overflow-x-auto avee-scroll">
        <div
          className="relative p-2 space-y-2"
          style={{ width: `${Math.max(340, timelineWidthPx)}px` }}
        >
          {/* Ruler (Click to Seek) */}
          <div
            onClick={handleRulerClick}
            className="relative h-6 rounded-md bg-[#161624] border border-[#262538] cursor-pointer"
          >
            {Array.from({ length: Math.ceil(totalSpan / 5) + 1 }).map((_, idx) => {
              const sec = idx * 5;
              const leftPct = (sec / totalSpan) * 100;
              return (
                <span
                  key={sec}
                  className="absolute top-1 text-[10px] font-mono-num text-[#8c88a6] -translate-x-1/2 pointer-events-none"
                  style={{ left: `${leftPct}%` }}
                >
                  {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}
                </span>
              );
            })}
          </div>

          {/* Track 1: Slides Blocks */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#8c88a6] mb-1">
              <span className="inline-flex items-center gap-1">
                <ImageIcon className="w-3.5 h-3.5 text-[#ff2d75]" />
                <span>სლაიდები</span>
              </span>
              {slides.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenBackgroundTab}
                  className="text-[#00f0ff] underline"
                >
                  სურათების დამატება
                </button>
              )}
            </div>
            <div className="relative h-12 rounded-lg bg-[#141420] border border-[#242336] overflow-hidden">
              {slideBlocks.map((blk, i) => {
                const left = (blk.start / totalSpan) * 100;
                const width = ((blk.end - blk.start) / totalSpan) * 100;
                const isSel = selectedSlide?.id === blk.slide.id;
                return (
                  <button
                    key={`${blk.slide.id}_${i}`}
                    type="button"
                    onClick={() => {
                      setSelectedSlideId(blk.slide.id);
                      onSeek(blk.start);
                    }}
                    className={`absolute top-1 bottom-1 rounded-md px-1.5 text-left overflow-hidden border transition-colors ${
                      isSel ? 'border-white' : 'border-white/20'
                    }`}
                    style={{
                      left: `${left}%`,
                      width: `${Math.max(1.5, width)}%`,
                      background: `linear-gradient(135deg, ${blk.slide.dominantColors[0]}55, ${blk.slide.dominantColors[1]}77)`,
                    }}
                  >
                    <span className="block text-[10px] font-bold text-white truncate">
                      {blk.slide.name}
                    </span>
                    <span className="block text-[9px] font-mono-num text-white/80">
                      {blk.slide.duration}წმ
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Track 2: Lyrics Blocks */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#8c88a6] mb-1">
              <span className="inline-flex items-center gap-1">
                <Type className="w-3.5 h-3.5 text-[#00f0ff]" />
                <span>ლირიკის ბლოკები</span>
              </span>
              {lyricsLines.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenLyricsTab}
                  className="text-[#00f0ff] underline"
                >
                  ტექსტის დამატება
                </button>
              )}
            </div>
            <div className="relative h-12 rounded-lg bg-[#141420] border border-[#242336] overflow-hidden">
              {lyricsLines.map((line) => {
                const left = (line.startTime / totalSpan) * 100;
                const width = ((line.endTime - line.startTime) / totalSpan) * 100;
                const isSel = selectedLyric?.id === line.id;
                return (
                  <button
                    key={line.id}
                    type="button"
                    onClick={() => {
                      setSelectedLyricId(line.id);
                      onSeek(line.startTime);
                    }}
                    className={`absolute top-1 bottom-1 rounded-md px-1.5 text-left overflow-hidden border transition-colors ${
                      isSel
                        ? 'bg-[#00f0ff]/35 border-[#00f0ff] text-white'
                        : 'bg-[#1f293d] border-[#00f0ff]/40 text-[#e6e3f5]'
                    }`}
                    style={{
                      left: `${left}%`,
                      width: `${Math.max(1.8, width)}%`,
                    }}
                  >
                    <span className="block text-[10px] font-bold truncate">{line.text}</span>
                    <span className="block text-[9px] font-mono-num text-[#00f0ff]">
                      {formatLrcTime(line.startTime)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Playhead Needle across all tracks */}
          <div
            className="pointer-events-none absolute top-2 bottom-2 w-0.5 bg-[#ff2d75] shadow-[0_0_8px_#ff2d75]"
            style={{ left: `${Math.min(100, Math.max(0, (currentTime / totalSpan) * 100))}%` }}
          />
        </div>
      </div>

      {/* Quick Fine-Tune Controls for Selected Lyric / Slide */}
      {selectedLyric && (
        <div className="rounded-xl bg-[#12121a] border border-[#252438] p-3 space-y-2">
          <div className="text-xs font-bold text-[#00f0ff] truncate">
            არჩეული ტექსტი: {selectedLyric.text}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-[#8c88a6]">დაწყება:</span>
              <button
                type="button"
                onClick={() => nudgeLyric('startTime', -0.1)}
                className="w-9 h-9 rounded-lg bg-[#1a1a28] text-white flex items-center justify-center"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono-num text-white">{formatLrcTime(selectedLyric.startTime)}</span>
              <button
                type="button"
                onClick={() => nudgeLyric('startTime', 0.1)}
                className="w-9 h-9 rounded-lg bg-[#1a1a28] text-white flex items-center justify-center"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[#8c88a6]">დასრულება:</span>
              <button
                type="button"
                onClick={() => nudgeLyric('endTime', -0.1)}
                className="w-9 h-9 rounded-lg bg-[#1a1a28] text-white flex items-center justify-center"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono-num text-white">{formatLrcTime(selectedLyric.endTime)}</span>
              <button
                type="button"
                onClick={() => nudgeLyric('endTime', 0.1)}
                className="w-9 h-9 rounded-lg bg-[#1a1a28] text-white flex items-center justify-center"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedSlide && (
        <div className="rounded-xl bg-[#12121a] border border-[#252438] p-3 flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-[#ff2d75] truncate">
            სლაიდი: {selectedSlide.name}
          </div>
          <div className="flex items-center gap-1.5 text-xs shrink-0">
            <button
              type="button"
              onClick={() => nudgeSlideDuration(-0.5)}
              className="w-9 h-9 rounded-lg bg-[#1a1a28] text-white flex items-center justify-center"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono-num text-white px-1">{selectedSlide.duration}წმ</span>
            <button
              type="button"
              onClick={() => nudgeSlideDuration(0.5)}
              className="w-9 h-9 rounded-lg bg-[#1a1a28] text-white flex items-center justify-center"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
