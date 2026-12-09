import React from 'react';

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
  formatValue?: (val: number) => string;
}

export const SliderControl: React.FC<SliderControlProps> = ({
  label,
  value,
  min,
  max,
  step,
  onChange,
  formatValue,
}) => {
  const displayValue = formatValue
    ? formatValue(value)
    : step >= 1
      ? Math.round(value).toString()
      : value.toFixed(2);

  return (
    <div className="mb-3 rounded-xl bg-[#12121a] border border-[#222132] px-3 py-2.5">
      <div className="flex items-center justify-between gap-3 mb-1">
        <span className="text-[13px] font-medium text-[#d8d4eb] leading-tight">{label}</span>
        <span className="font-mono-num text-xs font-semibold text-[#00f0ff] shrink-0">
          {displayValue}
        </span>
      </div>
      <input
        type="range"
        className="avee-range w-full block"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
};
