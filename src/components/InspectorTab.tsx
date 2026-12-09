import React from 'react';
import { AudioLines, CircleDot, Film, ImagePlus, KeyRound, Layers as LayersIcon, Palette, Plus, SlidersHorizontal, Sparkles, Trash2, Type, Wind } from 'lucide-react';
import { LAYER_LABELS } from '../constants/presets';
import {
  ALL_VISUALIZER_EFFECTS,
  CLASSIC_VISUALIZER_CATALOG,
  isVisualizerEffectType,
} from '../constants/visualizerCatalog';
import { ATMOSPHERE_TYPES, createDefaultAtmosphereConfig } from '../effects/atmosphere';
import { EFFECT_PALETTE_LIBRARY } from '../effects/colorUtils';
import { getCalibratedEffectPresetPatch, GLOBAL_EFFECT_STYLE_PRESETS } from '../effects/effectPresets';
import { createDefaultOverlayFilterConfig, LUT_PRESET_OPTIONS } from '../effects/overlayFilter';
import { getModularEffect, MODULAR_EFFECTS } from '../effects/registry';
import type { AudioSource, BlendMode, CircleMode, ColorMode, EffectPaletteId, Layer, LayerType } from '../types/visualizer';
import { formatTime, interpolateProps } from '../utils/canvasRenderer';
import { BackgroundTab } from './BackgroundTab';
import { ColorPickerField } from './ColorPickerField';
import { SliderControl } from './SliderControl';

interface InspectorTabProps {
  layer: Layer | undefined;
  currentTime: number;
  duration?: number;
  onUpdateLayer: (id: number, patch: Partial<Layer>) => void;
  onChangeLayerType: (id: number, newType: LayerType) => void;
  onSetTransformProp: (
    id: number,
    prop: 'x' | 'y' | 'op' | 'rot' | 's',
    value: number
  ) => void;
  onUploadLayerImageFile: (layerId: number, file: File) => void;
  onUploadBannerFile: (file: File) => void;
  onBeforePickFile?: () => void;
  onAddKeyframe: (id: number) => void;
  onClearKeyframes: (id: number) => void;
  onAddTextLayer: () => void;
  onEnsureBgLayer: () => Layer;
  onOpenLyricsTab?: () => void;
  onShowToast?: (msg: string) => void;
}

const AUDIO_SOURCE_OPTIONS: { key: AudioSource; label: string }[] = [
  { key: 'bass', label: 'ბასი' },
  { key: 'vocal', label: 'ვოკალი' },
  { key: 'melody', label: 'მელოდია' },
  { key: 'full', label: 'მთლიანი' },
];

const COLOR_MODE_OPTIONS: { key: ColorMode; label: string }[] = [
  { key: 'solid', label: 'ერთი ფერი' },
  { key: 'gradient', label: 'გრადიენტი' },
  { key: 'palette', label: 'პალიტრა' },
  { key: 'auto', label: 'ავტო (ტონით)' },
];

export const InspectorTab: React.FC<InspectorTabProps> = ({
  layer,
  currentTime,
  duration = 0,
  onUpdateLayer,
  onChangeLayerType,
  onSetTransformProp,
  onUploadLayerImageFile,
  onUploadBannerFile,
  onBeforePickFile,
  onAddKeyframe,
  onClearKeyframes,
  onAddTextLayer,
  onEnsureBgLayer,
  onOpenLyricsTab,
  onShowToast,
}) => {
  if (!layer) {
    return (
      <div className="rounded-xl bg-[#12121a] border border-[#222132] p-6 text-center text-xs text-[#8c88a6]">
        აირჩიე ფენა „ფენები“ ტაბიდან პარამეტრების შესაცვლელად.
      </div>
    );
  }

  if (layer.type === 'bg') {
    return (
      <BackgroundTab
        bgLayer={layer}
        duration={duration}
        onEnsureBgLayer={onEnsureBgLayer}
        onUpdateLayer={onUpdateLayer}
        onUploadBannerFile={onUploadBannerFile}
        onBeforePickFile={onBeforePickFile}
        onShowToast={onShowToast}
      />
    );
  }

  const interp = interpolateProps(layer, currentTime);
  const modularDef = getModularEffect(layer.type);
  const isModular = Boolean(modularDef);
  const isVisualizer = isVisualizerEffectType(layer.type);

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1f1e2e]">
        <div>
          <h3 className="text-sm font-bold text-[#f2f0fa]">{LAYER_LABELS[layer.type]}</h3>
          {modularDef && (
            <p className="text-[11px] text-[#8c88a6] mt-0.5">{modularDef.shortDesc}</p>
          )}
        </div>
        {layer.type === 'text' && (
          <button
            type="button"
            onClick={onAddTextLayer}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#00f0ff] text-[#08080c] text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ახალი წარწერა</span>
          </button>
        )}
        {layer.type === 'lyrics' && onOpenLyricsTab && (
          <button
            type="button"
            onClick={onOpenLyricsTab}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#00f0ff] text-[#08080c] text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Type className="w-3.5 h-3.5" />
            <span>სინქრონი / ტექსტი</span>
          </button>
        )}
      </div>

      {/* Unified Visualizer Type Selector (Old Classic + New Pro Effects) */}
      {isVisualizer && (
        <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3 space-y-2">
          <label
            htmlFor="visualizer-type-select"
            className="flex items-center justify-between gap-2 text-[13px] font-medium text-[#d8d4eb]"
          >
            <span className="inline-flex items-center gap-1.5">
              <LayersIcon className="w-4 h-4 text-[#00f0ff]" />
              <span>ვიზუალიზერი — ეფექტის ტიპი ({ALL_VISUALIZER_EFFECTS.length})</span>
            </span>
          </label>
          <select
            id="visualizer-type-select"
            value={layer.type}
            onChange={(e) => onChangeLayerType(layer.id, e.target.value as LayerType)}
            className="w-full min-h-[44px] rounded-xl bg-[#0b0b11] border border-[#2b2a40] px-3 py-2 text-sm font-semibold text-white focus:outline-none focus:border-[#00f0ff]"
          >
            <optgroup label="კლასიკური (ძველი) ვიზუალიზერები">
              {CLASSIC_VISUALIZER_CATALOG.map((item) => (
                <option key={item.type} value={item.type}>
                  {item.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="ახალი Pro აუდიო-ეფექტები">
              {MODULAR_EFFECTS.map((ef) => (
                <option key={ef.type} value={ef.type}>
                  {ef.label}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
      )}

      {/* Modular Audio-Reactive Controls */}
      {isModular && (
        <div className="space-y-3">
          {/* 4 Calibrated Effect Style Presets */}
          {layer.type !== 'overlay' && layer.type !== 'atmosphere' && (
            <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
              <span className="flex items-center gap-1.5 text-[13px] font-medium text-[#d8d4eb] mb-2">
                <SlidersHorizontal className="w-4 h-4 text-[#00f0ff]" />
                <span>კალიბრირებული პრესეტი</span>
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {GLOBAL_EFFECT_STYLE_PRESETS.map((preset) => {
                  const active = layer.effectPreset === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      title={preset.desc}
                      onClick={() => {
                        const patch = getCalibratedEffectPresetPatch(layer.type, preset.key);
                        onUpdateLayer(layer.id, patch);
                        onShowToast?.(`პრესეტი: ${preset.label}`);
                      }}
                      className={`min-h-[44px] px-2 rounded-xl text-xs font-bold transition-colors ${
                        active
                          ? 'bg-[#00f0ff] text-[#08080c] shadow-[0_0_12px_rgba(0,240,255,0.35)]'
                          : 'bg-[#1a1a28] text-[#9d99b8] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Audio Source */}
          <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
            <span className="flex items-center gap-1.5 text-[13px] font-medium text-[#d8d4eb] mb-2">
              <AudioLines className="w-4 h-4 text-[#00f0ff]" />
              <span>აუდიო წყარო</span>
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {AUDIO_SOURCE_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onUpdateLayer(layer.id, { audioSource: opt.key })}
                  className={`min-h-[44px] rounded-xl text-xs font-bold transition-colors ${
                    (layer.audioSource || 'full') === opt.key
                      ? 'bg-[#00f0ff] text-[#08080c] shadow-[0_0_12px_rgba(0,240,255,0.35)]'
                      : 'bg-[#1a1a28] text-[#9d99b8] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Color Mode + Curated Palettes */}
          {layer.type !== 'bassShakeZoom' && layer.type !== 'overlay' && (
            <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3 space-y-2.5">
              <span className="flex items-center gap-1.5 text-[13px] font-medium text-[#d8d4eb]">
                <Palette className="w-4 h-4 text-[#ff2d75]" />
                <span>ფერის რეჟიმი და პალიტრები</span>
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {COLOR_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => onUpdateLayer(layer.id, { colorMode: opt.key })}
                    className={`min-h-[44px] rounded-xl text-xs font-bold transition-colors ${
                      (layer.colorMode || 'gradient') === opt.key
                        ? 'bg-[#ff2d75] text-white shadow-[0_0_12px_rgba(255,45,117,0.35)]'
                        : 'bg-[#1a1a28] text-[#9d99b8] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Curated Color Palette Presets */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                {(Object.keys(EFFECT_PALETTE_LIBRARY) as Exclude<EffectPaletteId, 'custom'>[]).map(
                  (palKey) => {
                    const pal = EFFECT_PALETTE_LIBRARY[palKey];
                    const active = layer.paletteId === palKey;
                    return (
                      <button
                        key={palKey}
                        type="button"
                        onClick={() =>
                          onUpdateLayer(layer.id, {
                            paletteId: palKey,
                            colorMode: layer.colorMode === 'auto' ? 'auto' : 'palette',
                            color: pal.colors[0],
                            color2: pal.colors[1],
                          })
                        }
                        className={`min-h-[44px] px-2 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 border text-[10px] font-bold transition-colors ${
                          active
                            ? 'bg-[#1f1d32] border-[#00f0ff] text-white'
                            : 'bg-[#171622] border-[#262538] text-[#9d99b8] hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-0.5">
                          {pal.colors.slice(0, 4).map((c) => (
                            <span
                              key={c}
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </span>
                        <span className="truncate w-full text-center">{pal.label}</span>
                      </button>
                    );
                  }
                )}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateLayer(layer.id, {
                      paletteId: 'custom',
                      colorMode: layer.colorMode === 'palette' ? 'gradient' : layer.colorMode,
                    })
                  }
                  className={`col-span-2 sm:col-span-2 min-h-[44px] px-2 rounded-xl border text-[10px] font-bold transition-colors ${
                    !layer.paletteId || layer.paletteId === 'custom'
                      ? 'bg-[#1f1d32] border-[#ff2d75] text-white'
                      : 'bg-[#171622] border-[#262538] text-[#9d99b8] hover:text-white'
                  }`}
                >
                  Custom
                </button>
              </div>
            </div>
          )}

          {/* Core & Envelope Sliders */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
            <SliderControl
              label="მგრძნობელობა (Sensitivity)"
              value={layer.sens}
              min={0}
              max={3}
              step={0.05}
              onChange={(v) => onUpdateLayer(layer.id, { sens: v })}
            />
            {layer.type !== 'overlay' && (
              <SliderControl
                label="სიგლუვე (Smoothness)"
                value={layer.smoothness ?? 0.55}
                min={0}
                max={0.95}
                step={0.01}
                onChange={(v) => onUpdateLayer(layer.id, { smoothness: v })}
                formatValue={(v) => `${Math.round(v * 100)}%`}
              />
            )}
            {layer.type !== 'overlay' && layer.type !== 'atmosphere' && (
              <>
                <SliderControl
                  label="შეტევა / იმპულსი (Attack)"
                  value={layer.attack ?? 0.72}
                  min={0.1}
                  max={1}
                  step={0.02}
                  onChange={(v) => onUpdateLayer(layer.id, { attack: v })}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                />
                <SliderControl
                  label="დაცემა / შენელება (Release)"
                  value={layer.release ?? 0.28}
                  min={0.05}
                  max={0.95}
                  step={0.02}
                  onChange={(v) => onUpdateLayer(layer.id, { release: v })}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                />
              </>
            )}
            <SliderControl
              label="ინტენსივობა (Intensity)"
              value={layer.intensity ?? 1}
              min={0.1}
              max={2.2}
              step={0.05}
              onChange={(v) => onUpdateLayer(layer.id, { intensity: v })}
            />
            {layer.type !== 'overlay' && (
              <SliderControl
                label="სიჩქარე (Speed)"
                value={layer.spin ?? 0.5}
                min={-2}
                max={2.5}
                step={0.05}
                onChange={(v) => onUpdateLayer(layer.id, { spin: v })}
              />
            )}
            {!modularDef?.isPostEffect && (
              <>
                <SliderControl
                  label="ბლუმი / მრავალშრიანი ნათება (Bloom)"
                  value={layer.bloomIntensity ?? layer.glow ?? 0.8}
                  min={0}
                  max={1.5}
                  step={0.05}
                  onChange={(v) => onUpdateLayer(layer.id, { bloomIntensity: v, glow: v })}
                />
                <SliderControl
                  label="ფერის ნელი დინება (Hue Drift)"
                  value={layer.hueDrift ?? 0}
                  min={0}
                  max={2}
                  step={0.05}
                  onChange={(v) => onUpdateLayer(layer.id, { hueDrift: v })}
                />
                <SliderControl
                  label="კონტრასტი ფონთან (BG Contrast)"
                  value={layer.bgContrast ?? 0.35}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(v) => onUpdateLayer(layer.id, { bgContrast: v })}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* Point 1: Atmosphere & Particles Controls */}
      {layer.type === 'atmosphere' && (() => {
        const atm = layer.atmosphere || createDefaultAtmosphereConfig();
        const patchAtm = (patch: Partial<typeof atm>) =>
          onUpdateLayer(layer.id, { atmosphere: { ...atm, ...patch } });
        return (
          <div className="space-y-3">
            <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
              <span className="flex items-center gap-1.5 text-[13px] font-medium text-[#d8d4eb] mb-2">
                <Sparkles className="w-4 h-4 text-[#00f0ff]" />
                <span>ატმოსფეროს ტიპი</span>
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {ATMOSPHERE_TYPES.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => patchAtm({ type: item.key })}
                    className={`min-h-[44px] px-2 rounded-xl text-xs font-bold transition-colors ${
                      atm.type === item.key
                        ? 'bg-[#00f0ff] text-[#08080c] shadow-[0_0_12px_rgba(0,240,255,0.35)]'
                        : 'bg-[#1a1a28] text-[#9d99b8] hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
              <SliderControl
                label="რაოდენობა (Count)"
                value={atm.count}
                min={10}
                max={260}
                step={2}
                onChange={(v) => patchAtm({ count: v })}
                formatValue={(v) => `${Math.round(v)}`}
              />
              <SliderControl
                label="სიჩქარე (Speed)"
                value={atm.speed}
                min={0.1}
                max={3}
                step={0.05}
                onChange={(v) => patchAtm({ speed: v })}
              />
              <SliderControl
                label="ზომა (Size)"
                value={atm.size}
                min={0.3}
                max={3}
                step={0.05}
                onChange={(v) => patchAtm({ size: v })}
              />
              <SliderControl
                label="სიღრმე / პარალაქსი (Depth)"
                value={atm.depth}
                min={0}
                max={1}
                step={0.02}
                onChange={(v) => patchAtm({ depth: v })}
                formatValue={(v) => `${Math.round(v * 100)}%`}
              />
              <SliderControl
                label="ქარის მიმართულება (Wind Angle)"
                value={atm.windAngle}
                min={-180}
                max={180}
                step={5}
                onChange={(v) => patchAtm({ windAngle: v })}
                formatValue={(v) => `${Math.round(v)}°`}
              />
              <SliderControl
                label="ქარის ძალა (Wind Force)"
                value={atm.windForce}
                min={0}
                max={2}
                step={0.05}
                onChange={(v) => patchAtm({ windForce: v })}
              />
            </div>

            <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer select-none min-h-[44px]">
                <span className="flex items-center gap-1.5 text-[13px] font-medium text-[#f2f0fa]">
                  <Wind className="w-4 h-4 text-[#ff2d75]" />
                  <span>ბიტზე აფეთქება (Beat Burst)</span>
                </span>
                <input
                  type="checkbox"
                  checked={atm.burstOnBeat}
                  onChange={(e) => patchAtm({ burstOnBeat: e.target.checked })}
                  className="w-5 h-5 rounded accent-[#ff2d75] cursor-pointer"
                />
              </label>
            </div>
          </div>
        );
      })()}

      {/* Point 2: Stackable Overlay Filter Layer Controls */}
      {layer.type === 'overlay' && (() => {
        const ov = layer.overlay || createDefaultOverlayFilterConfig();
        const patchOv = (patch: Partial<typeof ov>) =>
          onUpdateLayer(layer.id, { overlay: { ...ov, ...patch } });
        return (
          <div className="space-y-3">
            <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
              <span className="flex items-center gap-1.5 text-[13px] font-medium text-[#d8d4eb] mb-2">
                <Film className="w-4 h-4 text-[#00f0ff]" />
                <span>LUT ფერის პრესეტი</span>
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {LUT_PRESET_OPTIONS.map((lutOpt) => (
                  <button
                    key={lutOpt.key}
                    type="button"
                    onClick={() => patchOv({ lut: lutOpt.key })}
                    className={`min-h-[44px] rounded-xl text-xs font-bold transition-colors ${
                      ov.lut === lutOpt.key
                        ? 'bg-[#00f0ff] text-[#08080c] shadow-[0_0_12px_rgba(0,240,255,0.35)]'
                        : 'bg-[#1a1a28] text-[#9d99b8] hover:text-white'
                    }`}
                  >
                    {lutOpt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
              <SliderControl
                label="ტემპერატურა (Warm / Cool)"
                value={ov.temperature}
                min={-100}
                max={100}
                step={2}
                onChange={(v) => patchOv({ temperature: v })}
                formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}`}
              />
              <SliderControl
                label="კონტრასტი (Contrast)"
                value={ov.contrast}
                min={0.5}
                max={1.8}
                step={0.02}
                onChange={(v) => patchOv({ contrast: v })}
                formatValue={(v) => `${Math.round(v * 100)}%`}
              />
              <SliderControl
                label="გაჯერება (Saturation)"
                value={ov.saturation}
                min={0}
                max={2}
                step={0.02}
                onChange={(v) => patchOv({ saturation: v })}
                formatValue={(v) => `${Math.round(v * 100)}%`}
              />
              <SliderControl
                label="ბლუმი / ნათება (Bloom)"
                value={ov.bloom}
                min={0}
                max={1}
                step={0.02}
                onChange={(v) => patchOv({ bloom: v })}
              />
              <SliderControl
                label="ვინიეტა (Vignette)"
                value={ov.vignette}
                min={0}
                max={1}
                step={0.02}
                onChange={(v) => patchOv({ vignette: v })}
              />
              <SliderControl
                label="ფილმის ხმაური (Film Grain)"
                value={ov.grain}
                min={0}
                max={1}
                step={0.02}
                onChange={(v) => patchOv({ grain: v })}
              />
            </div>

            {/* Beat-triggered filter controls */}
            <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3 space-y-2.5">
              <span className="block text-xs font-bold text-[#ff2d75]">
                ბიტზე რეაგირებადი ფილტრები
              </span>

              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <SliderControl
                      label="ქრომატული აბერაცია (Chromatic)"
                      value={ov.chromatic}
                      min={0}
                      max={1}
                      step={0.02}
                      onChange={(v) => patchOv({ chromatic: v })}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => patchOv({ chromaticOnBeat: !ov.chromaticOnBeat })}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-bold shrink-0 border ${
                      ov.chromaticOnBeat
                        ? 'bg-[#ff2d75] text-white border-[#ff2d75]'
                        : 'bg-[#1a1a28] text-[#9d99b8] border-[#2d2c42]'
                    }`}
                  >
                    ბიტზე
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <SliderControl
                      label="გლიჩი (Glitch)"
                      value={ov.glitch}
                      min={0}
                      max={1}
                      step={0.02}
                      onChange={(v) => patchOv({ glitch: v })}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => patchOv({ glitchOnBeat: !ov.glitchOnBeat })}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-bold shrink-0 border ${
                      ov.glitchOnBeat
                        ? 'bg-[#ff2d75] text-white border-[#ff2d75]'
                        : 'bg-[#1a1a28] text-[#9d99b8] border-[#2d2c42]'
                    }`}
                  >
                    ბიტზე
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <SliderControl
                      label="ბლარი (Blur)"
                      value={ov.blur}
                      min={0}
                      max={1}
                      step={0.02}
                      onChange={(v) => patchOv({ blur: v })}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => patchOv({ blurOnBeat: !ov.blurOnBeat })}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-bold shrink-0 border ${
                      ov.blurOnBeat
                        ? 'bg-[#ff2d75] text-white border-[#ff2d75]'
                        : 'bg-[#1a1a28] text-[#9d99b8] border-[#2d2c42]'
                    }`}
                  >
                    ბიტზე
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <SliderControl
                      label="სკანლაინები (Scanlines)"
                      value={ov.scanlines}
                      min={0}
                      max={1}
                      step={0.02}
                      onChange={(v) => patchOv({ scanlines: v })}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => patchOv({ scanlinesOnBeat: !ov.scanlinesOnBeat })}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-bold shrink-0 border ${
                      ov.scanlinesOnBeat
                        ? 'bg-[#ff2d75] text-white border-[#ff2d75]'
                        : 'bg-[#1a1a28] text-[#9d99b8] border-[#2d2c42]'
                    }`}
                  >
                    ბიტზე
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Mountain / Mountain Lines Player Toggle */}
      {(layer.type === 'mountain' || layer.type === 'mountainLines') && (
        <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
            <div>
              <span className="block text-[13px] font-medium text-[#f2f0fa]">
                მინიმალისტური პლეერი ეკრანზე
              </span>
              <span className="block text-[11px] text-[#8c88a6]">
                პროგრესის ხაზი, წერტილი და მართვის ღილაკები ტალღის ქვემოთ
              </span>
            </div>
            <input
              type="checkbox"
              checked={layer.showPlayer !== false}
              onChange={(e) => onUpdateLayer(layer.id, { showPlayer: e.target.checked })}
              className="w-5 h-5 rounded accent-[#00f0ff] cursor-pointer shrink-0"
            />
          </label>
        </div>
      )}

      {/* Circular Logo Controls */}
      {layer.type === 'logo' && (
        <div className="space-y-3">
          <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3 flex flex-wrap items-center gap-2">
            <div className="relative overflow-hidden flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#ff2d75] hover:bg-[#ff4585] text-white text-xs font-bold shadow-[0_0_14px_rgba(255,45,117,0.35)]">
              <CircleDot className="w-4 h-4 shrink-0" />
              <span>{layer.src ? 'ლოგოს შეცვლა' : 'ლოგოს ატვირთვა'}</span>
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
                  if (file) onUploadLayerImageFile(layer.id, file);
                }}
              />
            </div>

            {layer.src && (
              <button
                type="button"
                onClick={() => onUpdateLayer(layer.id, { src: undefined, _img: null })}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b1b29] border border-[#2f2e45] text-xs font-semibold text-[#e6e3f5]"
              >
                <Trash2 className="w-4 h-4 text-[#ff2d75]" />
                <span>წაშლა</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
            <SliderControl
              label="ლოგოს ზომა (Scale)"
              value={interp.s}
              min={0.2}
              max={3}
              step={0.01}
              onChange={(v) => onSetTransformProp(layer.id, 's', v)}
            />
            <SliderControl
              label="ბასზე პულსაცია (Beat Zoom)"
              value={layer.beatZoom ?? 0.9}
              min={0}
              max={2.5}
              step={0.05}
              onChange={(v) => onUpdateLayer(layer.id, { beatZoom: v })}
            />
            <SliderControl
              label="ჩარჩოს სისქე"
              value={layer.ring ?? 5}
              min={0}
              max={28}
              step={1}
              onChange={(v) => onUpdateLayer(layer.id, { ring: v })}
              formatValue={(v) => `${Math.round(v)} px`}
            />
            <SliderControl
              label="ნელი ტრიალი"
              value={layer.spin || 0}
              min={-2}
              max={2}
              step={0.05}
              onChange={(v) => onUpdateLayer(layer.id, { spin: v })}
            />
          </div>

          <ColorPickerField
            label="ჩარჩოს ფერი"
            value={layer.color2}
            onChange={(c) => onUpdateLayer(layer.id, { color2: c })}
          />
        </div>
      )}

      {/* Text / Captions Controls */}
      {layer.type === 'text' && (
        <div className="space-y-3">
          <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
            <label className="block text-[13px] font-medium text-[#d8d4eb] mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5 text-[#00f0ff]" />
                <span>წარწერის ტექსტი</span>
              </span>
            </label>
            <input
              type="text"
              value={layer.text}
              onChange={(e) => onUpdateLayer(layer.id, { text: e.target.value })}
              placeholder="სიმღერის სახელი / არტისტი..."
              className="w-full min-h-[44px] rounded-xl bg-[#0b0b11] border border-[#2b2a40] px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-[#00f0ff]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
            <SliderControl
              label="ტექსტის ზომა (Font Size)"
              value={layer.size}
              min={16}
              max={180}
              step={1}
              onChange={(v) => onUpdateLayer(layer.id, { size: v })}
              formatValue={(v) => `${Math.round(v)} px`}
            />
            <SliderControl
              label="ნეონის ნათება (Glow)"
              value={layer.glow ?? 0.65}
              min={0}
              max={1}
              step={0.02}
              onChange={(v) => onUpdateLayer(layer.id, { glow: v })}
            />
            <SliderControl
              label="პულსაცია ბასზე"
              value={layer.beatPulse ?? 0.4}
              min={0}
              max={2}
              step={0.05}
              onChange={(v) => onUpdateLayer(layer.id, { beatPulse: v })}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
            <ColorPickerField
              label="ტექსტის ფერი"
              value={layer.color}
              onChange={(c) => onUpdateLayer(layer.id, { color: c })}
            />
            <ColorPickerField
              label="ნათების / კონტურის ფერი"
              value={layer.color2}
              onChange={(c) => onUpdateLayer(layer.id, { color2: c })}
            />
          </div>
        </div>
      )}

      {/* Image Layer Upload */}
      {layer.type === 'image' && (
        <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
          <div className="relative overflow-hidden w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#00f0ff] text-[#08080c] text-xs font-bold">
            <ImagePlus className="w-4 h-4 shrink-0" />
            <span>სურათის არჩევა გალერეიდან</span>
            <input
              type="file"
              accept="image/*"
              aria-label="სურათის არჩევა გალერეიდან"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 text-base"
              onClick={(e) => {
                e.currentTarget.value = '';
                onBeforePickFile?.();
              }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadLayerImageFile(layer.id, file);
              }}
            />
          </div>
        </div>
      )}

      {/* Direction / Mode Controls for Ring, Circle, Heart, Spectrum, Ribbon, ParticleSpectrum */}
      {(layer.type === 'circle' ||
        layer.type === 'ringSpectrum' ||
        layer.type === 'heart' ||
        layer.type === 'spectrum' ||
        layer.type === 'ribbon' ||
        layer.type === 'particleSpectrum') && (
        <div className="space-y-3">
          <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
            <span className="block text-[13px] font-medium text-[#d8d4eb] mb-2">
              {layer.type === 'ribbon'
                ? 'ტალღის სტილი'
                : layer.type === 'particleSpectrum'
                  ? 'გაშლის რეჟიმი'
                  : 'სპექტრის მიმართულება'}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                (layer.type === 'spectrum'
                  ? [
                      ['mirror', 'სარკისებრი'],
                      ['out', 'ზემოთ'],
                      ['in', 'ცენტრიდან'],
                    ]
                  : layer.type === 'ribbon'
                    ? [
                        ['out', 'ერთი ტალღა'],
                        ['mirror', 'ორმაგი'],
                        ['in', 'სამმაგი'],
                      ]
                    : layer.type === 'particleSpectrum'
                      ? [
                          ['mirror', 'სრული ველი'],
                          ['out', 'გაშლა'],
                          ['in', 'დინება'],
                        ]
                      : [
                          ['out', 'გარე'],
                          ['in', 'შიდა'],
                          ['mirror', 'სარკისებრი'],
                        ]) as [CircleMode, string][]
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdateLayer(layer.id, { mode: m })}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold transition-colors ${
                    (layer.mode ||
                      (layer.type === 'spectrum' ||
                      layer.type === 'ribbon' ||
                      layer.type === 'particleSpectrum'
                        ? 'mirror'
                        : 'out')) === m
                      ? 'bg-[#00f0ff] text-[#08080c]'
                      : 'bg-[#1a1a28] text-[#9d99b8] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {!isModular && layer.type !== 'spectrum' && (
            <SliderControl
              label={
                layer.type === 'heart'
                  ? 'სპექტრის მოძრაობა წრეზე'
                  : layer.type === 'ribbon'
                    ? 'ტალღის სიჩქარე'
                    : layer.type === 'particleSpectrum'
                      ? 'ნაწილაკების სიჩქარე'
                      : 'სპექტრის ტრიალი'
              }
              value={layer.spin || 0}
              min={-2}
              max={2}
              step={0.05}
              onChange={(v) => onUpdateLayer(layer.id, { spin: v })}
            />
          )}
        </div>
      )}

      {/* Position & Transform Sliders */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
        {!modularDef?.isPostEffect && (
          <>
            <SliderControl
              label="პოზიცია X"
              value={interp.x}
              min={0}
              max={1}
              step={0.01}
              onChange={(v) => onSetTransformProp(layer.id, 'x', v)}
              formatValue={(v) => `${Math.round(v * 100)}%`}
            />
            <SliderControl
              label="პოზიცია Y"
              value={interp.y}
              min={0}
              max={1}
              step={0.01}
              onChange={(v) => onSetTransformProp(layer.id, 'y', v)}
              formatValue={(v) => `${Math.round(v * 100)}%`}
            />
            {layer.type !== 'logo' && (
              <SliderControl
                label="ზომა (Size)"
                value={interp.s}
                min={0.2}
                max={3}
                step={0.01}
                onChange={(v) => onSetTransformProp(layer.id, 's', v)}
              />
            )}
            <SliderControl
              label="ბრუნვა (Rotation)"
              value={interp.rot}
              min={-180}
              max={180}
              step={1}
              onChange={(v) => onSetTransformProp(layer.id, 'rot', v)}
              formatValue={(v) => `${Math.round(v)}°`}
            />
            {layer.type !== 'text' && (
              <>
                <SliderControl
                  label="სიგანე"
                  value={layer.w}
                  min={0.1}
                  max={1}
                  step={0.01}
                  onChange={(v) => onUpdateLayer(layer.id, { w: v })}
                />
                <SliderControl
                  label="სიმაღლე"
                  value={layer.h}
                  min={0.05}
                  max={1}
                  step={0.01}
                  onChange={(v) => onUpdateLayer(layer.id, { h: v })}
                />
              </>
            )}
          </>
        )}
        <SliderControl
          label="გამჭვირვალობა (Opacity)"
          value={interp.op}
          min={0}
          max={1}
          step={0.01}
          onChange={(v) => onSetTransformProp(layer.id, 'op', v)}
          formatValue={(v) => `${Math.round(v * 100)}%`}
        />
        {!isModular && (
          <SliderControl
            label="ბასზე რეაქცია (Sensitivity)"
            value={layer.sens}
            min={0}
            max={3}
            step={0.05}
            onChange={(v) => onUpdateLayer(layer.id, { sens: v })}
          />
        )}
      </div>

      {/* Blend Mode */}
      {!modularDef?.isPostEffect && (
        <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
          <span className="block text-[13px] font-medium text-[#d8d4eb] mb-2">
            შერევის რეჟიმი (Blend Mode)
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['source-over', 'Normal'],
                ['lighter', 'Lighter'],
                ['screen', 'Screen'],
              ] as [BlendMode, string][]
            ).map(([bm, label]) => (
              <button
                key={bm}
                type="button"
                onClick={() => onUpdateLayer(layer.id, { blend: bm })}
                className={`min-h-[42px] rounded-xl text-xs font-semibold transition-colors ${
                  (layer.blend || 'source-over') === bm
                    ? 'bg-[#ff2d75] text-white'
                    : 'bg-[#1a1a28] text-[#9d99b8] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Colors */}
      {layer.type !== 'text' &&
        layer.type !== 'logo' &&
        layer.type !== 'image' &&
        layer.type !== 'bassShakeZoom' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
            <ColorPickerField
              label="ფერი 1"
              value={layer.color}
              onChange={(c) => onUpdateLayer(layer.id, { color: c })}
            />
            {layer.type !== 'mountain' &&
              layer.type !== 'mountainLines' &&
              layer.type !== 'overlay' &&
              (layer.colorMode || 'gradient') !== 'solid' && (
                <ColorPickerField
                  label="ფერი 2"
                  value={layer.color2}
                  onChange={(c) => onUpdateLayer(layer.id, { color2: c })}
                />
              )}
          </div>
        )}

      {/* Keyframes */}
      <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-[#d8d4eb] inline-flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-[#00f0ff]" />
            <span>ქიფრეიმები ({layer.kf.length})</span>
          </span>
        </div>
        <div className="flex flex-wrap gap-2 mb-2">
          <button
            type="button"
            onClick={() => onAddKeyframe(layer.id)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#00f0ff] text-[#08080c] text-xs font-bold"
          >
            + კადრი {formatTime(currentTime)}
          </button>
          <button
            type="button"
            onClick={() => onClearKeyframes(layer.id)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#1c1b29] border border-[#2c2a3f] text-xs font-medium text-[#d8d4eb]"
          >
            გასუფთავება
          </button>
        </div>
        <p className="text-[11px] text-[#8c88a6] leading-relaxed">
          კადრის დამატების შემდეგ X, Y, ზომის, ბრუნვის და გამჭვირვალობის ცვლილება ამ წამზე ინახება და ანიმაცია ავტომატურად იქმნება.
        </p>
      </div>
    </div>
  );
};
