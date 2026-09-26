import React from 'react';
import { TrendingUp, Award, Compass, Sparkles } from 'lucide-react';
import { LEVEL_METADATA, LEVEL_ORDER } from '../types/index.ts';
import type { Student, StudentLevel } from '../types/index.ts';

interface StudentEvolutionChartProps {
  student: Student;
}

export const StudentEvolutionChart: React.FC<StudentEvolutionChartProps> = ({ student }) => {
  const currentLevelIndex = LEVEL_ORDER.indexOf(student.current_level);
  const nextLevel =
    currentLevelIndex < LEVEL_ORDER.length - 1
      ? LEVEL_ORDER[currentLevelIndex + 1]
      : null;

  // History timeline points (mock / calculated)
  const timelinePoints = [
    {
      date: 'Fev/2026',
      event: 'Diagnóstico de Entrada',
      level: 'Desbravador' as StudentLevel,
      score: 65,
    },
    {
      date: 'Mai/2026',
      event: 'MAPA Adaptativo 1',
      level: (currentLevelIndex >= 1 ? 'Mochileiro' : 'Desbravador') as StudentLevel,
      score: 78,
    },
    {
      date: 'Ago/2026',
      event: 'MAPA Adaptativo 2',
      level: student.current_level,
      score: student.last_assessment_score || 85,
    },
  ];

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
            <h3 className="font-extrabold text-base text-slate-900 font-['Outfit']">
              Gráfico de Evolução de Aprendizagem
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Linha do tempo com marcadores de níveis atingidos e fronteira da Zona de Desenvolvimento Proximal (ZDP)
          </p>
        </div>

        {/* Current ZDP Banner */}
        <div className="flex items-center gap-2 bg-gradient-to-r from-amber-50 to-blue-50 px-3.5 py-1.5 rounded-2xl border border-amber-200/80">
          <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
          <div className="text-xs font-bold text-slate-800">
            ZDP Atual:{' '}
            <span className="text-blue-700 font-extrabold">{student.current_level}</span>
            {nextLevel && (
              <span className="text-amber-700 font-semibold ml-1">
                → Rumo a {nextLevel}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Visual Chart: 7 Levels on Y-Axis vs Time on X-Axis */}
      <div className="relative pt-6 pb-2">
        <div className="grid grid-cols-7 gap-2 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-4">
          {LEVEL_ORDER.map((lvl, idx) => {
            const isReached = idx <= currentLevelIndex;
            const isCurrent = lvl === student.current_level;
            const isNextZdp = nextLevel === lvl;

            return (
              <div
                key={lvl}
                className={`p-2 rounded-xl transition border flex flex-col items-center justify-between gap-1.5 ${
                  isCurrent
                    ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20'
                    : isNextZdp
                    ? 'bg-amber-50 text-amber-900 border-amber-300 font-extrabold ring-2 ring-amber-400/40'
                    : isReached
                    ? 'bg-slate-100 text-slate-800 border-slate-200'
                    : 'bg-slate-50 text-slate-400 border-slate-100 opacity-60'
                }`}
              >
                <span className="text-[9px] opacity-75">Nível {idx + 1}</span>
                <span className="font-extrabold text-[11px] truncate w-full">{lvl}</span>
                {isCurrent && (
                  <span className="text-[9px] bg-white text-blue-800 font-black px-1.5 rounded-full">
                    Atual
                  </span>
                )}
                {isNextZdp && (
                  <span className="text-[9px] bg-amber-200 text-amber-900 font-black px-1.5 rounded-full">
                    Alvo ZDP
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Evolution Milestones */}
        <div className="relative border-t-2 border-dashed border-slate-200 pt-6 mt-2">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            {timelinePoints.map((pt, index) => {
              const meta = LEVEL_METADATA[pt.level];
              return (
                <div
                  key={index}
                  className="flex-1 w-full bg-slate-50 p-4 rounded-2xl border border-slate-200/80 flex items-center gap-3 relative"
                >
                  <div
                    className="w-10 h-10 rounded-2xl text-white flex items-center justify-center font-black text-sm shrink-0 shadow-sm"
                    style={{ backgroundColor: meta?.colorHex || '#2563EB' }}
                  >
                    {pt.score}%
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-xs text-slate-900">
                        {pt.event}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {pt.date}
                      </span>
                    </div>
                    <p className="text-xs text-blue-700 font-bold mt-0.5">
                      Nível consolidado: {pt.level}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
