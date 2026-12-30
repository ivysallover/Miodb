'use client';

import React from 'react';
import { rail, tool } from '../../../../components/escritorio/ui';

export type ForecastTimeRange = '3M' | '6M' | '1Y' | 'ALL';

interface ForecastTimeRangeFilterProps {
  value: ForecastTimeRange;
  onChange: (range: ForecastTimeRange) => void;
  isDark?: boolean;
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
  isDark = false,
}) => {
  return (
    <div className={`flex items-center gap-1 ${rail(isDark)}`} role="group" aria-label="Qué parte de la historia mostrar">
      {RANGES.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          aria-pressed={value === key}
          className={`${tool(isDark, value === key)} whitespace-nowrap !px-3`}
        >
          {label}
        </button>
      ))}
    </div>
  );
};
