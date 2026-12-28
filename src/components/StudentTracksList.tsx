import React, { useState } from 'react';
import {
  BookOpen,
  Calculator,
  PenTool,
  Compass,
  HeartHandshake,
  Globe,
  CheckCircle2,
  Clock,
  Circle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { KnowledgeTrack, Student } from '../types/index.ts';
import { ATIVA_COMPETENCY_TREE, ATIVA_TRACKS } from '../data/ativaMatrix.ts';
import { getCumulativeTrackMastery } from '../data/allCompetencyBank.ts';

interface StudentTracksListProps {
  student: Student;
}

const getTrackIcon = (trackId: KnowledgeTrack) => {
  switch (trackId) {
    case 'Leitura':
      return BookOpen;
    case 'Matemática':
      return Calculator;
    case 'Redação':
      return PenTool;
    case 'Descoberta':
      return Compass;
    case 'Habilidades para a Vida':
      return HeartHandshake;
    case 'Inglês':
      return Globe;
    default:
      return BookOpen;
  }
};

export const StudentTracksList: React.FC<StudentTracksListProps> = ({ student }) => {
  const [expandedTracks, setExpandedTracks] = useState<Record<string, boolean>>({
    Leitura: true,
    Matemática: true,
  });

  const toggleTrack = (trackId: string) => {
    setExpandedTracks((prev) => ({ ...prev, [trackId]: !prev[trackId] }));
  };

  const masteredSkills = student.mastered_skills || [];

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs space-y-6">
      <div>
        <h3 className="font-extrabold text-base text-slate-900 font-['Outfit']">
          Visualização de Trilhas e Competências
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Acompanhamento cumulativo da ZDP por trilha: competências anteriores à mais alta dominada são consolidadas como Dominada
        </p>
      </div>

      <div className="space-y-4">
        {ATIVA_TRACKS.map((trk) => {
          const Icon = getTrackIcon(trk.id);
          const competencies = ATIVA_COMPETENCY_TREE.filter((c) => c.track === trk.id);

          // Regra Cumulativa da ZDP: índices 0..highestMasteredIndex na trilha são Dominada
          // (correspondência exata de código preservando as 6 colisões protegidas, ex.: MA07 vs MA7)
          const { highestMasteredIndex, masteredSet } = getCumulativeTrackMastery(
            masteredSkills,
            trk.id
          );

          const masteredCount = competencies.filter((c) =>
            masteredSet.has(c.code)
          ).length;

          const progressPercent =
            competencies.length > 0
              ? Math.round((masteredCount / competencies.length) * 100)
              : 0;

          const trackReferenceLevel = student.track_levels?.[trk.id] || student.current_level;
          const isExpanded = !!expandedTracks[trk.id];

          return (
            <div
              key={trk.id}
              className="rounded-2xl border border-slate-200 overflow-hidden transition hover:border-slate-300"
            >
              {/* Track Header with Progress Bar */}
              <div
                onClick={() => toggleTrack(trk.id)}
                className="p-4 bg-slate-50/70 hover:bg-slate-50 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 select-none"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-blue-600 shadow-2xs">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900">{trk.name}</h4>
                    <p className="text-[11px] text-slate-500">
                      {masteredCount} de {competencies.length} competências dominadas
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 sm:w-1/2">
                  <div className="flex-1 space-y-1">
                    <div className="flex justify-between text-[11px] font-bold text-slate-600">
                      <span>Progresso na Trilha</span>
                      <span className="text-blue-700 font-extrabold">{progressPercent}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all duration-500"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                  >
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Skills List with 3 Statuses */}
              {isExpanded && (
                <div className="p-4 bg-white border-t border-slate-100 divide-y divide-slate-100">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                    {competencies.map((comp, idx) => {
                      const isMastered = masteredSet.has(comp.code);
                      const isNextProximal =
                        highestMasteredIndex >= 0
                          ? idx === highestMasteredIndex + 1
                          : comp.level === trackReferenceLevel;

                      // Status determination: Dominada vs Em Desenvolvimento (ZDP) vs A Desenvolver
                      let statusType: 'dominada' | 'desenvolvimento' | 'a_desenvolver' =
                        'a_desenvolver';
                      if (isMastered) {
                        statusType = 'dominada';
                      } else if (isNextProximal) {
                        statusType = 'desenvolvimento';
                      }

                      return (
                        <div
                          key={comp.code}
                          className="p-3 rounded-xl border border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {statusType === 'dominada' && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            )}
                            {statusType === 'desenvolvimento' && (
                              <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                            )}
                            {statusType === 'a_desenvolver' && (
                              <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                            )}

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-[10px] px-1 rounded bg-white text-slate-700 border border-slate-200">
                                  {comp.code}
                                </span>
                                <span className="font-bold text-xs text-slate-900 truncate">
                                  {comp.name}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 truncate">
                                {comp.description}
                              </p>
                            </div>
                          </div>

                          <div className="shrink-0 flex items-center gap-1.5">
                            {statusType === 'dominada' && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                Dominada
                              </span>
                            )}
                            {statusType === 'desenvolvimento' && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                Em ZDP
                              </span>
                            )}
                            {statusType === 'a_desenvolver' && (
                              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                                A Desenvolver
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
