import React from 'react';
import { LEVEL_METADATA } from '../types/index.ts';
import type { StudentLevel } from '../types/index.ts';

interface LevelBadgeProps {
  level: StudentLevel;
  size?: 'sm' | 'md' | 'lg';
  showGrade?: boolean;
}

export const LevelBadge: React.FC<LevelBadgeProps> = ({
  level,
  size = 'md',
  showGrade = false,
}) => {
  const meta = LEVEL_METADATA[level] || LEVEL_METADATA.Desbravador;

  const sizeClasses = {
    sm: 'text-[11px] px-2 py-0.5 font-medium',
    md: 'text-xs px-2.5 py-1 font-semibold',
    lg: 'text-sm px-3.5 py-1.5 font-bold',
  };

  const dotSizes = {
    sm: 'w-1.5 h-1.5',
    md: 'w-2 h-2',
    lg: 'w-2.5 h-2.5',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border shadow-2xs transition-colors ${meta.bgBadge} ${sizeClasses[size]}`}
      title={`${level} - ${meta.description}`}
    >
      <span
        className={`rounded-full ${dotSizes[size]}`}
        style={{ backgroundColor: meta.colorHex }}
      />
      <span>{level}</span>
      {showGrade && (
        <span className="text-[10px] opacity-75 font-normal ml-0.5">
          ({meta.grade})
        </span>
      )}
    </span>
  );
};
