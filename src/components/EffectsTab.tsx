import React from 'react';
import { Film, Palette, Sparkles, Wand2, Zap } from 'lucide-react';
import { DEFAULT_FX, FX_PRESETS } from '../constants/presets';
import { EFFECT_PALETTE_LIBRARY } from '../effects/colorUtils';
import { LUT_PRESET_OPTIONS } from '../effects/overlayFilter';
import type { EffectPaletteId, GlobalEffects } from '../types/visualizer';
import { ColorPickerField } from './ColorPickerField';
import { SliderControl } from './SliderControl';

interface EffectsTabProps {
  fx: GlobalEffects;
  activePaletteId?: EffectPaletteId;
  onApplyGlobalPalette?: (paletteId: Exclude<EffectPaletteId, 'custom'>) => void;
  onChangeFx: <K extends keyof GlobalEffects>(key: K, value: NonNullable<GlobalEffects[K]>) => void;
  onApplyPresetFx: (preset: Partial<GlobalEffects>) => void;
}

export const EffectsTab: React.FC<EffectsTabProps> = ({
  fx,
  activePaletteId,
  onApplyGlobalPalette,
  onChangeFx,
  onApplyPresetFx,
}) => {
  const merged = { ...DEFAULT_FX, ...fx };

  const isPresetActive = (presetFx: Partial<GlobalEffects>) =>
    Object.entries(presetFx).every(([k, v]) => {
      const cur = merged[k as keyof GlobalEffects];
      if (typeof v === 'number' && typeof cur === 'number') {
        return Math.abs(v - cur) < 0.015;
      }
      return v === cur;
    });

  return (
    <div className="space-y-4 pb-2">
      {/* Global Post-Processing Hero Section */}
      <section className="rounded-2xl bg-[#12121b] border border-[#28273e] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f2f0fa]">
            <Wand2 className="w-4 h-4 text-[#00f0ff]" />
            <span>გლობალური პოსტ-პროცესინგი</span>
          </span>
          <span className="text-[11px] text-[#8c88a6]">Bloom · Trails · RGB · Glitch</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
          <SliderControl
            label="ბლუმი / ნათება (Bloom)"
            value={merged.bloom ?? 0}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChangeFx('bloom', v)}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />
          <SliderControl
            label="მოძრაობის კვალი (Trails)"
            value={merged.trails ?? 0}
            min={0}
            max={0.95}
            step={0.01}
            onChange={(v) => onChangeFx('trails', v)}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />

          <div className="flex items-center gap-2">
            <div className="flex-1">
              <SliderControl
                label="RGB გაორება (Chromatic)"
                value={merged.chromatic ?? 0}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => onChangeFx('chromatic', v)}
                formatValue={(v) => `${Math.round(v * 100)}%`}
              />
            </div>
            <button
              type="button"
              onClick={() => onChangeFx('chromaticOnBeat', !(merged.chromaticOnBeat ?? false))}
              className={`min-h-[44px] px-2.5 rounded-xl text-[11px] font-bold shrink-0 border transition-colors ${
                merged.chromaticOnBeat
                  ? 'bg-[#ff2d75] text-white border-[#ff2d75]'
                  : 'bg-[#181824] text-[#8c88a6] border-[#28273b]'
              }`}
            >
              ბიტზე
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1">
              <SliderControl
                label="გლიჩი ძლიერ ბიტზე (Glitch)"
                value={merged.glitch ?? 0}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => onChangeFx('glitch', v)}
                formatValue={(v) => `${Math.round(v * 100)}%`}
              />
            </div>
            <button
              type="button"
              onClick={() => onChangeFx('glitchOnBeat', !(merged.glitchOnBeat ?? true))}
              className={`min-h-[44px] px-2.5 rounded-xl text-[11px] font-bold shrink-0 border transition-colors ${
                merged.glitchOnBeat ?? true
                  ? 'bg-[#ff2d75] text-white border-[#ff2d75]'
                  : 'bg-[#181824] text-[#8c88a6] border-[#28273b]'
              }`}
            >
              ძლიერ ბიტზე
            </button>
          </div>

          <SliderControl
            label="ნეონის ნათება (Glow)"
            value={merged.glow}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChangeFx('glow', v)}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />
          <SliderControl
            label="ბასის ბზინვარება (Bass Glow)"
            value={merged.bassGlow ?? 0}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChangeFx('bassGlow', v)}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />
        </div>
      </section>

      {/* 1-Tap 6-Color Global Palette Switcher */}
      {onApplyGlobalPalette && (
        <section className="rounded-2xl bg-[#12121b] border border-[#28273e] p-3">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f2f0fa]">
              <Palette className="w-4 h-4 text-[#ff2d75]" />
              <span>6 ფერთა პალიტრა (1 შეხებით)</span>
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {(Object.keys(EFFECT_PALETTE_LIBRARY) as Exclude<EffectPaletteId, 'custom'>[]).map(
              (palKey) => {
                const pal = EFFECT_PALETTE_LIBRARY[palKey];
                const active = activePaletteId === palKey;
                return (
                  <button
                    key={palKey}
                    type="button"
                    onClick={() => onApplyGlobalPalette(palKey)}
                    className={`min-h-[48px] px-2.5 py-1.5 rounded-xl flex items-center gap-2 border text-xs font-bold transition-colors active:scale-[0.98] ${
                      active
                        ? 'bg-[#1e1d32] border-[#00f0ff] text-white shadow-[0_0_12px_rgba(0,240,255,0.2)]'
                        : 'bg-[#171622] border-[#262538] text-[#c7c3de] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center -space-x-1 shrink-0">
                      {pal.colors.slice(0, 4).map((c) => (
                        <span
                          key={c}
                          className="w-3 h-3 rounded-full ring-1 ring-[#0a0a0e]"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </span>
                    <span className="truncate">{pal.label}</span>
                  </button>
                );
              }
            )}
          </div>
        </section>
      )}

      {/* Quick Effect Presets */}
      <div className="rounded-xl bg-[#12121a] border border-[#222132] p-3">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-semibold text-[#8c88a6]">სწრაფი ეფექტ-პრესეტები</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {Object.entries(FX_PRESETS).map(([key, item]) => {
            const active = isPresetActive(item.fx);
            return (
              <button
                key={key}
                type="button"
                onClick={() => onApplyPresetFx(item.fx)}
                className={`min-h-[44px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate border ${
                  active
                    ? 'bg-[#00f0ff] text-[#08080c] border-[#00f0ff] shadow-[0_0_12px_rgba(0,240,255,0.35)]'
                    : 'bg-[#181824] text-[#d8d4eb] border-[#28273b] hover:border-[#3c3a57] hover:bg-[#1f1f2f]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 1: Dynamic Motion & Beat Filters */}
      <section>
        <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-[#8c88a6]">
          <Zap className="w-3.5 h-3.5 text-[#ff2d75]" />
          <span>სხივები, სიმეტრია და ბიტ-პულსი</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
          <SliderControl
            label="მბრუნავი სხივები (Light Rays)"
            value={merged.lightRays ?? 0}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChangeFx('lightRays', v)}
          />
          <SliderControl
            label="სარკისებრი სიმეტრია (Mirror)"
            value={merged.mirror ?? 0}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChangeFx('mirror', v)}
          />
          <SliderControl
            label="ტალღისებრი რხევა (Wave Ripple)"
            value={merged.waveWarp ?? 0}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChangeFx('waveWarp', v)}
          />
          <SliderControl
            label="ნეგატივი ბასზე (Invert Beat)"
            value={merged.invertBeat ?? 0}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChangeFx('invertBeat', v)}
          />
          <SliderControl
            label="აფეთქება ბასზე (Beat Flash)"
            value={merged.flash}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChangeFx('flash', v)}
          />
          <SliderControl
            label="კიდეების ნეონ-პულსი (Edge Pulse)"
            value={merged.edgePulse ?? 0}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChangeFx('edgePulse', v)}
          />
        </div>
      </section>

      {/* Section 2: Color Grading & LUT Presets */}
      <section>
        <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-[#8c88a6]">
          <Sparkles className="w-3.5 h-3.5 text-[#00f0ff]" />
          <span>LUT ფერები, ტემპერატურა და კონტრასტი</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mb-3">
          {LUT_PRESET_OPTIONS.map((lutOpt) => (
            <button
              key={lutOpt.key}
              type="button"
              onClick={() => onChangeFx('lut', lutOpt.key)}
              className={`min-h-[44px] rounded-xl text-xs font-bold border transition-colors ${
                (merged.lut ?? 'none') === lutOpt.key
                  ? 'bg-[#00f0ff] text-[#08080c] border-[#00f0ff]'
                  : 'bg-[#181824] text-[#d8d4eb] border-[#28273b]'
              }`}
            >
              {lutOpt.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
          <SliderControl
            label="ფერის ტემპერატურა (Temp)"
            value={merged.temperature ?? 0}
            min={-100}
            max={100}
            step={2}
            onChange={(v) => onChangeFx('temperature', v)}
            formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}`}
          />
          <SliderControl
            label="ფერების სიმკვეთრე (Saturation)"
            value={merged.saturation ?? 1}
            min={0}
            max={2}
            step={0.02}
            onChange={(v) => onChangeFx('saturation', v)}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />
          <SliderControl
            label="კონტრასტი (Contrast)"
            value={merged.contrast ?? 1}
            min={0.5}
            max={1.8}
            step={0.02}
            onChange={(v) => onChangeFx('contrast', v)}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />
          <SliderControl
            label="ფერის ციკლი (Hue Rotate)"
            value={merged.hue}
            min={0}
            max={5}
            step={0.05}
            onChange={(v) => onChangeFx('hue', v)}
          />
          <SliderControl
            label="ფილტრის ინტენსივობა (Tint)"
            value={merged.tintOpacity ?? 0}
            min={0}
            max={0.8}
            step={0.01}
            onChange={(v) => onChangeFx('tintOpacity', v)}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />
        </div>
        <ColorPickerField
          label="ფილტრის, სხივებისა და პულსის ფერი"
          value={merged.tintColor || '#00f0ff'}
          onChange={(c) => onChangeFx('tintColor', c)}
        />
      </section>

      {/* Section 3: Camera & Texture */}
      <section>
        <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-[#8c88a6]">
          <Film className="w-3.5 h-3.5 text-[#00f0ff]" />
          <span>კამერა და კინო-ტექსტურა</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
          <SliderControl
            label="ვინიეტა (Vignette)"
            value={merged.vig}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChangeFx('vig', v)}
          />
          <SliderControl
            label="კამერის ბიძგი ბასზე (Shake)"
            value={merged.shake}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChangeFx('shake', v)}
          />
          <SliderControl
            label="კინო-ხმაური (Film Grain)"
            value={merged.grain ?? 0}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChangeFx('grain', v)}
          />
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <SliderControl
                label="სკანლაინები (Scanlines)"
                value={merged.scanlines ?? 0}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => onChangeFx('scanlines', v)}
              />
            </div>
            <button
              type="button"
              onClick={() => onChangeFx('scanlinesOnBeat', !(merged.scanlinesOnBeat ?? false))}
              className={`min-h-[44px] px-2.5 rounded-xl text-[11px] font-bold shrink-0 border ${
                merged.scanlinesOnBeat
                  ? 'bg-[#ff2d75] text-white border-[#ff2d75]'
                  : 'bg-[#181824] text-[#8c88a6] border-[#28273b]'
              }`}
            >
              ბიტზე
            </button>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <SliderControl
                label="ბლარი (Blur)"
                value={merged.blur ?? 0}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => onChangeFx('blur', v)}
              />
            </div>
            <button
              type="button"
              onClick={() => onChangeFx('blurOnBeat', !(merged.blurOnBeat ?? false))}
              className={`min-h-[44px] px-2.5 rounded-xl text-[11px] font-bold shrink-0 border ${
                merged.blurOnBeat
                  ? 'bg-[#ff2d75] text-white border-[#ff2d75]'
                  : 'bg-[#181824] text-[#8c88a6] border-[#28273b]'
              }`}
            >
              ბიტზე
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
