import React from 'react';
import { BookOpen } from 'lucide-react';

export const ODSBadge: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  if (compact) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold text-white bg-[#C5192D] shadow-xs">
        <BookOpen className="w-3.5 h-3.5" />
        <span>ODS 4</span>
      </span>
    );
  }

  return (
    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-[#C5192D] to-[#9c1323] shadow-xs">
      <div className="p-1 bg-white/20 rounded-lg">
        <BookOpen className="w-3.5 h-3.5" />
      </div>
      <div>
        <span className="font-extrabold tracking-wide uppercase text-[11px] block leading-tight">
          ODS 4 • ONU
        </span>
        <span className="text-[10px] text-white/90 font-medium">Educação de Qualidade</span>
      </div>
    </div>
  );
};
