import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Layers2, Palette, Plus, Trash2 } from 'lucide-react';
import { LAYER_LABELS } from '../constants/presets';
import {
  ALL_VISUALIZER_EFFECTS,
  MEDIA_UTILITY_TYPES,
} from '../constants/visualizerCatalog';
import { ATMOSPHERE_TYPES } from '../effects/atmosphere';
import { EFFECT_PALETTE_LIBRARY } from '../effects/colorUtils';
import { LUT_PRESET_OPTIONS } from '../effects/overlayFilter';
import type { EffectCategory } from '../effects/types';
import type { EffectPaletteId, Layer, LayerType } from '../types/visualizer';
import { EffectPreviewTile } from './EffectPreviewTile';
import {
  LayerTypeIcon,
  LogoBadgeIcon,
  NavEffectsIcon,
  NavLayersIcon,
  NavLyricsIcon,
  NavSlidesIcon,
  PresetStackIcon,
} from './StudioIcons';

interface LayersTabProps {
  layers: Layer[];
  selectedId: number | null;
  activePaletteId?: EffectPaletteId;
  onSelectLayer: (id: number) => void;
  onUpdateLayer?: (id: number, patch: Partial<Layer>) => void;
  onApplyGlobalPalette?: (paletteId: Exclude<EffectPaletteId, 'custom'>) => void;
  onToggleVisibility: (id: number) => void;
  onMoveLayer: (id: number, direction: 1 | -1) => void;
  onDeleteLayer: (id: number) => void;
  onAddLayer: (type: LayerType) => void;
  onApplyPreset: (name: string) => void;
  onUploadLogoFile: (file: File) => void;
  onUploadBannerFile: (file: File) => void;
  onBeforePickFile?: () => void;
}

type FilterKey = 'all' | 'classic' | EffectCategory;

const CATEGORY_TABS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: `ყველა (${ALL_VISUALIZER_EFFECTS.length})` },
  { key: 'classic', label: 'კლასიკური (ძველი)' },
  { key: 'spectrum', label: 'სპექტრი' },
  { key: 'particles', label: 'ნაწილაკები' },
  { key: 'geometry', label: 'გეომეტრია' },
  { key: 'post', label: 'ფილტრი / Overlay' },
];

const QUICK_MIX_PRESETS = ['Storm + Aurora', 'Tunnel + Mandala', 'Metaball + Terrain'];
const QUICK_STYLE_PRESETS = ['Georgian Folk', 'Neon', 'Minimal', 'Cinematic', 'Retro'];

const MIX_NON_VISUALIZER_TYPES = new Set<LayerType>([
  'bg',
  'lyrics',
  'logo',
  'text',
  'image',
  'overlay',
]);

export const LayersTab: React.FC<LayersTabProps> = ({
  layers,
  selectedId,
  activePaletteId,
  onSelectLayer,
  onUpdateLayer,
  onApplyGlobalPalette,
  onToggleVisibility,
  onMoveLayer,
  onDeleteLayer,
  onAddLayer,
  onApplyPreset,
  onUploadLogoFile,
  onUploadBannerFile,
  onBeforePickFile,
}) => {
  const [effectFilter, setEffectFilter] = useState<FilterKey>('all');
  const reversed = [...layers].reverse();
  const activeVisualLayers = reversed.filter(
    (l) => l.vis !== false && !MIX_NON_VISUALIZER_TYPES.has(l.type)
  );

  const filteredEffects =
    effectFilter === 'all'
      ? ALL_VISUALIZER_EFFECTS
      : effectFilter === 'classic'
        ? ALL_VISUALIZER_EFFECTS.filter((ef) => ef.isClassic)
        : ALL_VISUALIZER_EFFECTS.filter((ef) => ef.category === effectFilter);

  return (
    <div className="space-y-4 pb-2">
      {/* Quick Mobile Thumb Actions */}
      <div className="grid grid-cols-3 gap-2">
        <div className="relative overflow-hidden min-h-[52px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-2 rounded-2xl bg-[#ff2d75] hover:bg-[#ff4585] text-white text-[11px] sm:text-xs font-bold shadow-[0_0_14px_rgba(255,45,117,0.3)] active:scale-[0.97] transition-all">
          <LogoBadgeIcon className="w-4 h-4 shrink-0" />
          <span className="truncate">ლოგო</span>
          <input
            type="file"
            accept="image/*"
            aria-label="ლოგოს ატვირთვა"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 text-base"
            onClick={(e) => {
              e.currentTarget.value = '';
              onBeforePickFile?.();
            }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadLogoFile(file);
            }}
          />
        </div>

        <button
          type="button"
          onClick={() => onAddLayer('lyrics')}
          className="min-h-[52px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-2 rounded-2xl bg-[#00f0ff] hover:bg-[#3df4ff] text-[#08080c] text-[11px] sm:text-xs font-bold shadow-[0_0_14px_rgba(0,240,255,0.28)] active:scale-[0.97] transition-all"
        >
          <NavLyricsIcon className="w-4 h-4 shrink-0" />
          <span className="truncate">+ ლირიკა</span>
        </button>

        <div className="relative overflow-hidden min-h-[52px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-2 rounded-2xl bg-[#181826] hover:bg-[#222236] border border-[#2d2c42] text-[#e6e3f5] text-[11px] sm:text-xs font-semibold active:scale-[0.97] transition-all">
          <NavSlidesIcon className="w-4 h-4 text-[#00f0ff] shrink-0" />
          <span className="truncate">ფონი</span>
          <input
            type="file"
            accept="image/*"
            aria-label="ფონის ბანერის ატვირთვა"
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
      </div>

      {/* 1-Tap 6-Color Palette Bar */}
      {onApplyGlobalPalette && (
        <div className="rounded-2xl bg-[#12121a] border border-[#222132] p-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-[#8c88a6] inline-flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-[#ff2d75]" />
              <span>ფერთა პალიტრა · 1 შეხებით</span>
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {(Object.keys(EFFECT_PALETTE_LIBRARY) as Exclude<EffectPaletteId, 'custom'>[]).map(
              (palKey) => {
                const pal = EFFECT_PALETTE_LIBRARY[palKey];
                const active = activePaletteId === palKey;
                return (
                  <button
                    key={palKey}
                    type="button"
                    onClick={() => onApplyGlobalPalette(palKey)}
                    className={`min-h-[44px] px-1.5 py-1 rounded-xl flex flex-col items-center justify-center gap-1 border text-[10px] font-bold transition-colors active:scale-95 ${
                      active
                        ? 'bg-[#1f1d32] border-[#00f0ff] text-white shadow-[0_0_10px_rgba(0,240,255,0.2)]'
                        : 'bg-[#171622] border-[#262538] text-[#9d99b8] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-0.5">
                      {pal.colors.slice(0, 4).map((c) => (
                        <span
                          key={c}
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </span>
                    <span className="truncate w-full text-center">{pal.label}</span>
                  </button>
                );
              }
            )}
          </div>
        </div>
      )}

      {/* Multi-Effect Mixer (2-3 Simultaneous Effects + Blend Mode) */}
      <div className="rounded-2xl bg-[#12121a] border border-[#222132] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#8c88a6] inline-flex items-center gap-1.5">
            <Layers2 className="w-3.5 h-3.5 text-[#00f0ff]" />
            <span>2–3 ეფექტის შერევა (Mixer)</span>
          </span>
          <span className="text-[11px] font-mono-num text-[#00f0ff]">
            აქტიური: {activeVisualLayers.length}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {QUICK_MIX_PRESETS.map((mixName) => (
            <button
              key={mixName}
              type="button"
              onClick={() => onApplyPreset(mixName)}
              className="min-h-[44px] px-2 rounded-xl bg-[#191928] hover:bg-[#242438] border border-[#2e2d45] hover:border-[#00f0ff]/60 text-[11px] font-bold text-[#f2f0fa] active:scale-[0.97] transition-all truncate"
            >
              {mixName}
            </button>
          ))}
        </div>

        {onUpdateLayer && activeVisualLayers.length > 0 && (
          <div className="space-y-1.5 pt-0.5">
            {activeVisualLayers.slice(0, 3).map((layer) => {
              const curBlend = layer.blend || 'source-over';
              return (
                <div
                  key={layer.id}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-[#161622] border border-[#252436]"
                >
                  <button
                    type="button"
                    onClick={() => onSelectLayer(layer.id)}
                    className="min-w-0 flex-1 text-left text-[11px] font-semibold text-[#e6e3f5] truncate"
                  >
                    {LAYER_LABELS[layer.type]}
                  </button>
                  <div className="inline-flex items-center gap-1 shrink-0">
                    {(
                      [
                        ['source-over', 'ნორმ.'],
                        ['screen', 'Screen'],
                        ['lighter', 'Add'],
                      ] as const
                    ).map(([bKey, bLabel]) => (
                      <button
                        key={bKey}
                        type="button"
                        onClick={() => onUpdateLayer(layer.id, { blend: bKey })}
                        className={`min-h-[32px] px-2 rounded-lg text-[10px] font-bold transition-colors ${
                          curBlend === bKey
                            ? 'bg-[#00f0ff] text-[#08080c]'
                            : 'bg-[#1e1e2e] text-[#9d99b8] hover:text-white'
                        }`}
                      >
                        {bLabel}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Layer Stack */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-[#8c88a6] inline-flex items-center gap-1.5">
            <NavLayersIcon className="w-4 h-4 text-[#00f0ff]" active />
            <span>ფენების რიგითობა</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-[#d8d4eb]">{layers.length}</span>
          </span>
        </div>

        {reversed.length === 0 ? (
          <div className="rounded-2xl bg-[#12121a] border border-[#222132] p-5 text-center text-xs text-[#8c88a6]">
            ფენები ცარიელია — დაამატე ეფექტი ქვემოდან.
          </div>
        ) : (
          <div className="space-y-2">
            {reversed.map((layer) => {
              const isSelected = layer.id === selectedId;
              const isHidden = layer.vis === false;
              const subtitle =
                layer.type === 'atmosphere'
                  ? `${ATMOSPHERE_TYPES.find((a) => a.key === (layer.atmosphere?.type || 'sparks'))?.label || 'ნაპერწკლები'} · ${layer.atmosphere?.count ?? 110}`
                  : layer.type === 'overlay'
                    ? `LUT: ${LUT_PRESET_OPTIONS.find((l) => l.key === (layer.overlay?.lut || 'none'))?.label || 'ორიგინალი'}`
                    : layer.type === 'lyrics'
                      ? `${layer.lyrics?.lines.length || 0} სტრიქონი · ${layer.lyrics?.animation || 'karaoke'}`
                      : layer.type === 'text'
                        ? layer.text || 'ტექსტი'
                        : layer.type === 'bg'
                          ? layer.bgMode === 'solid'
                            ? 'ერთიანი ფერი'
                            : layer.bgMode === 'slideshow'
                              ? `სლაიდშოუ (${layer.slideshow?.slides.length || 0})`
                              : layer.bgMode === 'image'
                                ? layer.src
                                  ? 'ბანერის სურათი'
                                  : 'სურათი არ არის'
                                : 'გრადიენტი'
                          : layer.type === 'logo'
                            ? layer.src
                              ? 'ატვირთული ლოგო'
                              : 'წრიული ნიშანი'
                            : null;

              return (
                <div
                  key={layer.id}
                  onClick={() => onSelectLayer(layer.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectLayer(layer.id);
                    }
                  }}
                  className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-2.5 py-2 rounded-2xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#171726] border-[#ff2d75] shadow-[0_0_14px_rgba(255,45,117,0.16)]'
                      : 'bg-[#12121a] border-[#222132] hover:border-[#323048]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1 basis-[180px]">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        isHidden
                          ? 'bg-[#181722] border-[#252436] text-[#5e5a75]'
                          : isSelected
                            ? 'bg-[#ff2d75]/15 border-[#ff2d75]/40 text-[#ff2d75]'
                            : 'bg-[#1a1a2a] border-[#2a293f] text-[#00f0ff]'
                      }`}
                    >
                      <LayerTypeIcon type={layer.type} className="w-5 h-5" />
                    </div>

                    <div className={`min-w-0 flex-1 ${isHidden ? 'opacity-45' : ''}`}>
                      <div className="text-[13px] font-semibold text-[#f2f0fa] truncate">
                        {LAYER_LABELS[layer.type]}
                      </div>
                      <div className="text-[11px] text-[#8c88a6] truncate flex items-center gap-1.5">
                        {subtitle && <span className="truncate">{subtitle}</span>}
                        {subtitle && layer.kf.length > 0 && <span aria-hidden="true">·</span>}
                        {layer.kf.length > 0 && (
                          <span className="font-mono-num text-[#00f0ff] shrink-0">
                            {layer.kf.length} kf
                          </span>
                        )}
                        {!subtitle && layer.kf.length === 0 && (
                          <span>{isSelected ? 'არჩეულია' : 'დააჭირე პარამეტრისთვის'}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 ml-auto">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleVisibility(layer.id);
                      }}
                      aria-label={isHidden ? 'ფენის გამოჩენა' : 'ფენის დამალვა'}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center border active:scale-95 transition-all ${
                        isHidden
                          ? 'bg-[#191824] border-[#262538] text-[#6d6988]'
                          : 'bg-[#191928] border-[#2b2a42] text-[#00f0ff]'
                      }`}
                    >
                      {isHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveLayer(layer.id, 1);
                      }}
                      aria-label="ზემოთ აწევა"
                      className="w-10 h-10 rounded-xl bg-[#191826] hover:bg-[#242338] border border-[#2a283d] text-[#c7c3de] flex items-center justify-center active:scale-95 transition-transform"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveLayer(layer.id, -1);
                      }}
                      aria-label="ქვემოთ ჩამოწევა"
                      className="w-10 h-10 rounded-xl bg-[#191826] hover:bg-[#242338] border border-[#2a283d] text-[#c7c3de] flex items-center justify-center active:scale-95 transition-transform"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteLayer(layer.id);
                      }}
                      aria-label="ფენის წაშლა"
                      className="w-10 h-10 rounded-xl bg-[#21151f] hover:bg-[#331b2b] border border-[#3d2233] text-[#ff5c93] flex items-center justify-center active:scale-95 transition-transform"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Avee Style Presets */}
      <div className="rounded-2xl bg-[#12121a] border border-[#222132] p-3">
        <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-[#8c88a6]">
          <PresetStackIcon className="w-4 h-4 text-[#00f0ff]" />
          <span>სწრაფი სტილის პრესეტები</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {QUICK_STYLE_PRESETS.map((presetName) => (
            <button
              key={presetName}
              type="button"
              onClick={() => onApplyPreset(presetName)}
              className="min-h-[44px] px-2.5 rounded-xl bg-[#191928] hover:bg-[#242438] border border-[#2d2c42] hover:border-[#00f0ff]/60 text-xs font-bold text-[#f2f0fa] active:scale-[0.97] transition-all truncate"
            >
              {presetName}
            </button>
          ))}
        </div>
      </div>

      {/* Unified Visualizer Effects Gallery (Classic + Modular Pro) with Live Previews */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-[#8c88a6] inline-flex items-center gap-1.5">
            <NavEffectsIcon className="w-4 h-4 text-[#ff2d75]" active />
            <span>ვიზუალიზერი და ეფექტები · Live Preview</span>
          </span>
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 mb-2">
          {CATEGORY_TABS.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setEffectFilter(cat.key)}
              className={`min-h-[40px] px-3 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                effectFilter === cat.key
                  ? 'bg-[#00f0ff] text-[#08080c]'
                  : 'bg-[#161622] text-[#9d99b8] border border-[#252436] hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {filteredEffects.map((item) => (
            <EffectPreviewTile key={item.type} item={item} onAdd={onAddLayer} />
          ))}
        </div>
      </div>

      {/* Media & Text Utility Layers */}
      <div>
        <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-[#8c88a6]">
          <Plus className="w-3.5 h-3.5 text-[#00f0ff]" />
          <span>მედია და ტექსტური ფენები</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {MEDIA_UTILITY_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onAddLayer(type)}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-[#141420] hover:bg-[#1e1e2e] border border-[#262538] text-xs font-medium text-[#d8d4eb] whitespace-nowrap truncate active:scale-[0.97] transition-all"
            >
              <LayerTypeIcon type={type} className="w-4 h-4 text-[#00f0ff] shrink-0" />
              <span className="truncate">{LAYER_LABELS[type]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
