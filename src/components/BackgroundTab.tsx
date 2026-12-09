import React from 'react';
import { ImagePlus, Palette, Sparkles, Trash2 } from 'lucide-react';
import { DARK_NEON_GRADIENTS } from '../constants/presets';
import type { BgMode, Layer } from '../types/visualizer';
import { ColorPickerField } from './ColorPickerField';
import { SliderControl } from './SliderControl';
import { SlideshowPanel } from './SlideshowPanel';

interface BackgroundTabProps {
  bgLayer: Layer | undefined;
  duration?: number;
  onEnsureBgLayer: () => Layer;
  onUpdateLayer: (id: number, patch: Partial<Layer>) => void;
  onUploadBannerFile: (file: File) => void;
  onBeforePickFile?: () => void;
  onShowToast?: (msg: string) => void;
}

export const BackgroundTab: React.FC<BackgroundTabProps> = ({
  bgLayer,
  duration = 0,
  onEnsureBgLayer,
  onUpdateLayer,
  onUploadBannerFile,
  onBeforePickFile,
  onShowToast = () => {},
}) => {
  const ensureAndPatch = (patch: Partial<Layer>) => {
    const target = bgLayer || onEnsureBgLayer();
    onUpdateLayer(target.id, patch);
  };

  const mode: BgMode = bgLayer?.bgMode || 'gradient';
  const color = bgLayer?.color || '#090912';
  const color2 = bgLayer?.color2 || '#1a0b3d';
  const gradAngle = bgLayer?.gradAngle ?? 135;
  const blur = bgLayer?.blur ?? 0;
  const dim = bgLayer?.dim ?? 0.25;
  const shake = bgLayer?.shake ?? 0;
  const zoom = bgLayer?.zoom ?? 0;
  const op = bgLayer?.op ?? 1;
  const sens = bgLayer?.sens ?? 1;
  const hasImage = Boolean(bgLayer?.src);

  const modes: { key: BgMode; label: string }[] = [
    { key: 'solid', label: 'ერთიანი ფერი' },
    { key: 'gradient', label: 'გრადიენტი' },
    { key: 'image', label: 'ბანერი' },
    { key: 'slideshow', label: 'სლაიდშოუ' },
  ];

  return (
    <div className="space-y-3">
      {/* 4-Mode Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-[#12121a] border border-[#242336]">
        {modes.map((m) => {
          const active = mode === m.key;
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => ensureAndPatch({ bgMode: m.key, vis: true })}
              className={`min-h-[42px] px-1.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap truncate ${
                active
                  ? 'bg-[#00f0ff] text-[#08080c] shadow-[0_0_12px_rgba(0,240,255,0.4)]'
                  : 'text-[#9d99b8] hover:text-white hover:bg-[#1a1a28]'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Mode 1: Solid Color + Quick Chroma Key Green / Dark Mode buttons */}
      {mode === 'solid' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                ensureAndPatch({ bgMode: 'solid', color: '#00FF00', dim: 0, sens: 0 })
              }
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                color.toLowerCase() === '#00ff00'
                  ? 'bg-[#00FF00] text-[#08080c] border-[#00FF00]'
                  : 'bg-[#12121a] text-[#d8d4eb] border-[#262538] hover:border-[#00FF00]/60'
              }`}
            >
              Chroma Key (#00FF00)
            </button>
            <button
              type="button"
              onClick={() =>
                ensureAndPatch({ bgMode: 'solid', color: '#0A0A0A', dim: 0 })
              }
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                color.toLowerCase() === '#0a0a0a'
                  ? 'bg-[#1c1c28] text-[#00f0ff] border-[#00f0ff]'
                  : 'bg-[#12121a] text-[#d8d4eb] border-[#262538] hover:border-[#3c3a57]'
              }`}
            >
              Dark Mode (#0A0A0A)
            </button>
          </div>
          <ColorPickerField
            label="ფონის ფერი"
            value={color}
            onChange={(c) => ensureAndPatch({ bgMode: 'solid', color: c })}
          />
        </div>
      )}

      {/* Mode 2: Gradient */}
      {mode === 'gradient' && (
        <div className="space-y-3">
          <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[13px] font-medium text-[#d8d4eb] inline-flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-[#00f0ff]" />
                <span>მუქი / ნეონის პრესეტები</span>
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {DARK_NEON_GRADIENTS.map(([c1, c2, label]) => {
                const isCurrent =
                  color.toLowerCase() === c1.toLowerCase() &&
                  color2.toLowerCase() === c2.toLowerCase();
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() =>
                      ensureAndPatch({ bgMode: 'gradient', color: c1, color2: c2 })
                    }
                    className={`h-11 rounded-lg border-2 transition-transform active:scale-95 ${
                      isCurrent
                        ? 'border-[#00f0ff] shadow-[0_0_10px_rgba(0,240,255,0.45)]'
                        : 'border-[#2c2a3e]'
                    }`}
                    style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
                    title={label}
                    aria-label={label}
                  />
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
            <ColorPickerField
              label="გრადიენტის ფერი 1"
              value={color}
              onChange={(c) => ensureAndPatch({ bgMode: 'gradient', color: c })}
            />
            <ColorPickerField
              label="გრადიენტის ფერი 2"
              value={color2}
              onChange={(c) => ensureAndPatch({ bgMode: 'gradient', color2: c })}
            />
          </div>

          <SliderControl
            label="გრადიენტის კუთხე"
            value={gradAngle}
            min={0}
            max={360}
            step={5}
            onChange={(v) => ensureAndPatch({ gradAngle: v })}
            formatValue={(v) => `${Math.round(v)}°`}
          />
        </div>
      )}

      {/* Mode 3: Banner Image */}
      {mode === 'image' && (
        <div className="space-y-3">
          <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative overflow-hidden flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#ff2d75] hover:bg-[#ff4585] text-white text-xs font-bold shadow-[0_0_14px_rgba(255,45,117,0.35)] active:scale-[0.98] transition-all">
                <ImagePlus className="w-4 h-4 shrink-0" />
                <span>{hasImage ? 'ბანერის შეცვლა' : 'ბანერის ატვირთვა'}</span>
                <input
                  type="file"
                  accept="image/*"
                  aria-label="ბანერის ატვირთვა"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 text-base"
                  onClick={(e) => {
                    e.currentTarget.value = '';
                    onBeforePickFile?.();
                  }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadBannerFile(file);
                  }}
                />
              </div>

              {hasImage && bgLayer && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateLayer(bgLayer.id, { src: undefined, _img: null })
                  }
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1d1c2b] hover:bg-[#2a283d] border border-[#323048] text-xs font-semibold text-[#e6e3f5]"
                >
                  <Trash2 className="w-4 h-4 text-[#ff2d75]" />
                  <span>წაშლა</span>
                </button>
              )}
            </div>

            {hasImage && bgLayer?.src && (
              <div className="mt-3 relative h-20 rounded-lg overflow-hidden border border-[#2b2a3f]">
                <img
                  src={bgLayer.src}
                  alt="ბანერის პრევიუ"
                  className="w-full h-full object-cover"
                  style={{ filter: blur > 0 ? `blur(${Math.min(10, blur / 2)}px)` : undefined }}
                />
                <div
                  className="absolute inset-0 bg-black"
                  style={{ opacity: dim }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mode 4: Background Slideshow */}
      {mode === 'slideshow' && (
        <SlideshowPanel
          bgLayer={bgLayer}
          duration={duration}
          onEnsureBgLayer={onEnsureBgLayer}
          onUpdateLayer={onUpdateLayer}
          onBeforePickFile={onBeforePickFile}
          onShowToast={onShowToast}
        />
      )}

      {(mode === 'image' || mode === 'slideshow') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
          <SliderControl
            label="დაბინდვა (Blur)"
            value={blur}
            min={0}
            max={30}
            step={1}
            onChange={(v) => ensureAndPatch({ blur: v })}
            formatValue={(v) => `${Math.round(v)} px`}
          />
          <SliderControl
            label="ჩაბნელება (Dim)"
            value={dim}
            min={0}
            max={0.9}
            step={0.01}
            onChange={(v) => ensureAndPatch({ dim: v })}
          />
          <SliderControl
            label="ბასზე ეკრანის რხევა (Beat Shake)"
            value={shake}
            min={0}
            max={3}
            step={0.05}
            onChange={(v) => ensureAndPatch({ shake: v })}
          />
          <SliderControl
            label="ბასზე ზუმი (Beat Zoom)"
            value={zoom}
            min={0}
            max={3}
            step={0.05}
            onChange={(v) => ensureAndPatch({ zoom: v })}
          />
        </div>
      )}

      {/* Shared Background Controls */}
      <div className="pt-1">
        <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-[#8c88a6]">
          <Sparkles className="w-3.5 h-3.5 text-[#00f0ff]" />
          <span>ფონის საერთო პარამეტრები</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
          {mode !== 'image' && (
            <SliderControl
              label="ჩაბნელება (Dim)"
              value={dim}
              min={0}
              max={0.9}
              step={0.01}
              onChange={(v) => ensureAndPatch({ dim: v })}
            />
          )}
          <SliderControl
            label="გამჭვირვალობა"
            value={op}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => ensureAndPatch({ op: v })}
          />
          <SliderControl
            label="ბასზე რეაქცია"
            value={sens}
            min={0}
            max={3}
            step={0.05}
            onChange={(v) => ensureAndPatch({ sens: v })}
          />
        </div>
      </div>
    </div>
  );
};
