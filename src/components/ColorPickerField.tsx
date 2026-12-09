import React from 'react';
import { PALETTE } from '../constants/presets';

interface ColorPickerFieldProps {
  label: string;
  value: string;
  onChange: (color: string) => void;
  swatches?: string[];
}

export const ColorPickerField: React.FC<ColorPickerFieldProps> = ({
  label,
  value,
  onChange,
  swatches = PALETTE,
}) => {
  return (
    <div className="mb-3 rounded-xl bg-[#12121a] border border-[#222132] p-3">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-[13px] font-medium text-[#d8d4eb]">{label}</span>
        <div className="flex items-center gap-2">
          <span className="font-mono-num text-xs uppercase text-[#8c88a6]">{value}</span>
          <label className="relative flex items-center justify-center w-9 h-9 rounded-lg border border-[#323048] overflow-hidden cursor-pointer shrink-0">
            <span
              className="absolute inset-0"
              style={{ backgroundColor: value }}
              aria-hidden="true"
            />
            <input
              type="color"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              aria-label={label}
              className="opacity-0 w-full h-full cursor-pointer"
            />
          </label>
        </div>
      </div>

      {swatches.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {swatches.map((hex) => {
            const active = value.toLowerCase() === hex.toLowerCase();
            return (
              <button
                key={hex}
                type="button"
                onClick={() => onChange(hex)}
                aria-label={`${label}: ${hex}`}
                className={`w-7 h-7 rounded-full border-2 transition-transform active:scale-95 ${
                  active
                    ? 'border-[#00f0ff] scale-110 shadow-[0_0_8px_rgba(0,240,255,0.55)]'
                    : 'border-[#2c2a3e]'
                }`}
                style={{ backgroundColor: hex }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
