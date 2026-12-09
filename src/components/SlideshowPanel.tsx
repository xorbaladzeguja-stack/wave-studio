import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Film,
  GripVertical,
  ImagePlus,
  Palette,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  KenBurnsDirection,
  Layer,
  SlideItem,
  SlideshowConfig,
  SlideTransition,
} from '../types/visualizer';
import {
  createDefaultSlideshowConfig,
  createSlideFromFile,
  disposeSlideResources,
} from '../utils/slideshowEngine';
import { SliderControl } from './SliderControl';

interface SlideshowPanelProps {
  bgLayer: Layer | undefined;
  duration: number;
  onEnsureBgLayer: () => Layer;
  onUpdateLayer: (id: number, patch: Partial<Layer>) => void;
  onBeforePickFile?: () => void;
  onShowToast: (msg: string) => void;
}

const TRANSITIONS: { key: SlideTransition; label: string }[] = [
  { key: 'crossfade', label: 'Crossfade' },
  { key: 'slide', label: 'Slide' },
  { key: 'zoom', label: 'Zoom' },
  { key: 'glitch', label: 'Glitch' },
  { key: 'blur', label: 'Blur' },
];

const KB_DIRECTIONS: { key: KenBurnsDirection; label: string }[] = [
  { key: 'zoom-in', label: 'Zoom In' },
  { key: 'zoom-out', label: 'Zoom Out' },
  { key: 'pan-left', label: 'Pan ←' },
  { key: 'pan-right', label: 'Pan →' },
  { key: 'pan-up', label: 'Pan ↑' },
  { key: 'pan-down', label: 'Pan ↓' },
];

export const SlideshowPanel: React.FC<SlideshowPanelProps> = ({
  bgLayer,
  duration,
  onEnsureBgLayer,
  onUpdateLayer,
  onBeforePickFile,
  onShowToast,
}) => {
  const [selectedSlideId, setSelectedSlideId] = useState<string | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);

  const cfg: SlideshowConfig = bgLayer?.slideshow || createDefaultSlideshowConfig();
  const slides = cfg.slides;

  const updateSlideshow = (patch: Partial<SlideshowConfig>) => {
    const target = bgLayer || onEnsureBgLayer();
    const base = target.slideshow || createDefaultSlideshowConfig();
    onUpdateLayer(target.id, {
      vis: true,
      bgMode: 'slideshow',
      slideshow: { ...base, ...patch },
    });
  };

  const handleUploadSlides = async (files: FileList) => {
    if (!files || files.length === 0) return;
    setIsLoadingFiles(true);
    try {
      const target = bgLayer || onEnsureBgLayer();
      const base = target.slideshow || createDefaultSlideshowConfig();
      const created: SlideItem[] = [];
      for (let i = 0; i < files.length; i++) {
        const slide = await createSlideFromFile(files[i], base.slides.length + i);
        created.push(slide);
      }
      const merged = [...base.slides, ...created];
      onUpdateLayer(target.id, {
        vis: true,
        bgMode: 'slideshow',
        slideshow: { ...base, slides: merged },
      });
      if (created[0]) setSelectedSlideId(created[0].id);
      onShowToast(`დაემატა ${created.length} სლაიდი`);
    } catch {
      onShowToast('მედიის ჩატვირთვა ვერ მოხერხდა');
    } finally {
      setIsLoadingFiles(false);
    }
  };

  const updateSlide = (id: string, patch: Partial<SlideItem>) => {
    updateSlideshow({
      slides: slides.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const moveSlide = (from: number, to: number) => {
    if (to < 0 || to >= slides.length || from === to) return;
    const next = [...slides];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    updateSlideshow({ slides: next });
  };

  const removeSlide = (id: string) => {
    const target = slides.find((s) => s.id === id);
    if (target) disposeSlideResources(target);
    const next = slides.filter((s) => s.id !== id);
    updateSlideshow({ slides: next });
    if (selectedSlideId === id) {
      setSelectedSlideId(next[0]?.id ?? null);
    }
  };

  const handleAutoDistribute = () => {
    if (slides.length === 0) return;
    const total = duration > 2 ? duration : slides.length * 5;
    const perSlide = Number(Math.max(1, total / slides.length).toFixed(1));
    updateSlideshow({
      switchMode: 'time',
      intervalSec: perSlide,
      slides: slides.map((s) => ({ ...s, duration: perSlide })),
    });
    onShowToast(`თითო სლაიდზე განაწილდა ${perSlide} წმ`);
  };

  const activeSlide = slides.find((s) => s.id === selectedSlideId) || slides[0];

  return (
    <div className="space-y-3">
      {/* Multi-file Upload + Auto Distribute */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="relative overflow-hidden min-h-[48px] px-4 py-2 rounded-xl bg-[#ff2d75] hover:bg-[#ff4585] text-white text-xs font-bold shadow-[0_0_14px_rgba(255,45,117,0.35)] inline-flex items-center justify-center gap-2">
          <ImagePlus className="w-4 h-4 shrink-0" />
          <span>{isLoadingFiles ? 'იტვირთება...' : '+ სურათები / GIF / ვიდეო'}</span>
          <input
            type="file"
            multiple
            accept="image/*,video/*,.gif"
            aria-label="სლაიდების ატვირთვა"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 text-base"
            onClick={(e) => {
              e.currentTarget.value = '';
              onBeforePickFile?.();
            }}
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                handleUploadSlides(e.target.files);
              }
            }}
          />
        </div>

        <button
          type="button"
          disabled={slides.length === 0}
          onClick={handleAutoDistribute}
          className="min-h-[48px] px-3 py-2 rounded-xl bg-[#191928] hover:bg-[#242438] border border-[#2d2c42] text-xs font-semibold text-[#00f0ff] disabled:opacity-45 inline-flex items-center justify-center gap-1.5"
        >
          <Clock className="w-4 h-4 shrink-0" />
          <span>სიმღერაზე განაწილება</span>
        </button>
      </div>

      {/* Global Slideshow Controls: Time vs Beat Switch + Auto Color Sync */}
      <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3 space-y-3">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => updateSlideshow({ switchMode: 'time' })}
            className={`min-h-[42px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
              cfg.switchMode === 'time'
                ? 'bg-[#00f0ff] text-[#08080c]'
                : 'bg-[#1a1a28] text-[#9d99b8]'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>დროით გადართვა</span>
          </button>
          <button
            type="button"
            onClick={() => updateSlideshow({ switchMode: 'beat' })}
            className={`min-h-[42px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
              cfg.switchMode === 'beat'
                ? 'bg-[#ff2d75] text-white'
                : 'bg-[#1a1a28] text-[#9d99b8]'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>ბიტზე გადართვა</span>
          </button>
        </div>

        {cfg.switchMode === 'beat' && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#d8d4eb]">გადართვა ყოველ:</span>
            <div className="flex gap-1.5">
              {[1, 2, 4, 8].map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => updateSlideshow({ beatsPerSwitch: b })}
                  className={`min-w-[42px] min-h-[38px] px-2.5 rounded-lg text-xs font-bold font-mono-num ${
                    cfg.beatsPerSwitch === b
                      ? 'bg-[#ff2d75] text-white'
                      : 'bg-[#1a1a28] text-[#9d99b8]'
                  }`}
                >
                  {b}ბ
                </button>
              ))}
            </div>
          </div>
        )}

        <label className="flex items-center justify-between gap-3 cursor-pointer pt-1">
          <div className="flex items-start gap-2">
            <Palette className="w-4 h-4 text-[#00f0ff] mt-0.5 shrink-0" />
            <div>
              <span className="block text-xs font-semibold text-[#f2f0fa]">
                ფერების ავტო-სინქრონი სურათიდან
              </span>
              <span className="block text-[11px] text-[#8c88a6]">
                დომინანტი ფერები ავტომატურად გადაეცემა ვიზუალიზერს
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={cfg.autoColorSync}
            onChange={(e) => updateSlideshow({ autoColorSync: e.target.checked })}
            className="w-5 h-5 rounded accent-[#00f0ff] shrink-0"
          />
        </label>
      </div>

      {/* Slides List (Drag & Drop + Touch Up/Down Reordering) */}
      {slides.length === 0 ? (
        <div className="rounded-xl bg-[#12121a] border border-[#222132] p-5 text-center text-xs text-[#8c88a6]">
          ატვირთე რამდენიმე სურათი, GIF ან ვიდეო ფონის სლაიდშოუს შესაქმნელად.
        </div>
      ) : (
        <div className="space-y-1.5">
          {slides.map((slide, idx) => {
            const selected = activeSlide?.id === slide.id;
            return (
              <div
                key={slide.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null) moveSlide(dragIdx, idx);
                  setDragIdx(null);
                }}
                onClick={() => setSelectedSlideId(slide.id)}
                className={`flex items-center justify-between gap-2 p-2 rounded-xl border transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#171726] border-[#00f0ff]'
                    : 'bg-[#12121a] border-[#222132]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <GripVertical className="w-4 h-4 text-[#6d6988] shrink-0 hidden sm:block" />

                  <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#0a0a10] border border-[#2b2a3e] shrink-0 flex items-center justify-center">
                    {slide.mediaType === 'video' ? (
                      <Film className="w-5 h-5 text-[#ff2d75]" />
                    ) : (
                      <img
                        src={slide.src}
                        alt={slide.name}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#f2f0fa] truncate">
                      {idx + 1}. {slide.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-mono-num text-[#8c88a6] mt-0.5">
                      <span>{slide.duration}წმ</span>
                      <span>·</span>
                      <span>{slide.transition}</span>
                      <span className="inline-flex items-center gap-0.5 ml-1">
                        {slide.dominantColors.map((c, ci) => (
                          <span
                            key={`${slide.id}-c-${ci}`}
                            className="w-2.5 h-2.5 rounded-full inline-block border border-white/20"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => moveSlide(idx, idx - 1)}
                    aria-label="ზემოთ"
                    className="w-9 h-10 rounded-lg bg-[#1a1a28] text-[#d8d4eb] flex items-center justify-center"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSlide(idx, idx + 1)}
                    aria-label="ქვემოთ"
                    className="w-9 h-10 rounded-lg bg-[#1a1a28] text-[#d8d4eb] flex items-center justify-center"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSlide(slide.id)}
                    aria-label="სლაიდის წაშლა"
                    className="w-9 h-10 rounded-lg bg-[#221620] text-[#ff5c93] flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Active Slide Detailed Inspector */}
      {activeSlide && (
        <div className="rounded-xl bg-[#12121a] border border-[#252438] p-3 space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-[#00f0ff]">
            <span className="truncate">სლაიდი: {activeSlide.name}</span>
            <span className="font-mono-num text-[#8c88a6] uppercase">{activeSlide.mediaType}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
            <SliderControl
              label="ხანგრძლივობა"
              value={activeSlide.duration}
              min={1}
              max={30}
              step={0.5}
              onChange={(v) => updateSlide(activeSlide.id, { duration: v })}
              formatValue={(v) => `${v.toFixed(1)} წმ`}
            />
            <SliderControl
              label="გადასვლის დრო"
              value={activeSlide.transitionDuration}
              min={0.2}
              max={2.5}
              step={0.1}
              onChange={(v) => updateSlide(activeSlide.id, { transitionDuration: v })}
              formatValue={(v) => `${v.toFixed(1)} წმ`}
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[#d8d4eb] mb-1.5">გადასვლის ეფექტი</span>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {TRANSITIONS.map((tr) => (
                <button
                  key={tr.key}
                  type="button"
                  onClick={() => updateSlide(activeSlide.id, { transition: tr.key })}
                  className={`min-h-[40px] rounded-lg text-xs font-bold ${
                    activeSlide.transition === tr.key
                      ? 'bg-[#00f0ff] text-[#08080c]'
                      : 'bg-[#1a1a28] text-[#9d99b8]'
                  }`}
                >
                  {tr.label}
                </button>
              ))}
            </div>
          </div>

          {/* Ken Burns Motion Controls */}
          <div className="pt-1 space-y-2.5 border-t border-[#1e1d2e]">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs font-semibold text-[#f2f0fa] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#ff2d75]" />
                <span>Ken Burns მოძრაობა (Zoom / Pan)</span>
              </span>
              <input
                type="checkbox"
                checked={activeSlide.kenBurns}
                onChange={(e) => updateSlide(activeSlide.id, { kenBurns: e.target.checked })}
                className="w-5 h-5 rounded accent-[#ff2d75]"
              />
            </label>

            {activeSlide.kenBurns && (
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  {KB_DIRECTIONS.map((dir) => (
                    <button
                      key={dir.key}
                      type="button"
                      onClick={() => updateSlide(activeSlide.id, { kenBurnsDirection: dir.key })}
                      className={`min-h-[38px] rounded-lg text-[11px] font-semibold ${
                        activeSlide.kenBurnsDirection === dir.key
                          ? 'bg-[#ff2d75] text-white'
                          : 'bg-[#1a1a28] text-[#9d99b8]'
                      }`}
                    >
                      {dir.label}
                    </button>
                  ))}
                </div>
                <SliderControl
                  label="Ken Burns სიჩქარე"
                  value={activeSlide.kenBurnsSpeed}
                  min={0.2}
                  max={2.5}
                  step={0.1}
                  onChange={(v) => updateSlide(activeSlide.id, { kenBurnsSpeed: v })}
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
