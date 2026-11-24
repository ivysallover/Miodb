'use client';

import React from 'react';

export type ForecastTimeRange = '3M' | '6M' | '1Y' | 'ALL';

interface ForecastTimeRangeFilterProps {
  value: ForecastTimeRange;
  onChange: (range: ForecastTimeRange) => void;
}

const RANGES: { key: ForecastTimeRange; label: string }[] = [
  { key: '3M', label: '3 meses' },
  { key: '6M', label: '6 meses' },
  { key: '1Y', label: '1 año' },
  { key: 'ALL', label: 'Todo' },
];

export const ForecastTimeRangeFilter: React.FC<ForecastTimeRangeFilterProps> = ({
  value,
  onChange,
}) => {
  return (
    <div className="flex items-center gap-1 rounded-mio bg-[rgb(var(--pal-well))] p-1.5 dark:bg-white/[0.06]" role="group" aria-label="Qué parte de la historia mostrar">
      {RANGES.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          aria-pressed={value === key}
          className={`min-h-[40px] rounded-mio-sm px-3.5 text-sm font-bold transition-colors duration-150 active:scale-[0.97] cursor-pointer ${
            value === key
              ? 'bg-pal-violet text-white'
              : 'text-zinc-700 hover:bg-white dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
};
