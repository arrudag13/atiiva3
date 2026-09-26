import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  BookOpen,
  Calculator,
  PenTool,
  Compass,
  HeartHandshake,
  Globe,
  ChevronDown,
  ChevronUp,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import type { KnowledgeTrack, Student } from '../types/index.ts';
import { ATIVA_COMPETENCY_TREE, ATIVA_TRACKS } from '../data/ativaMatrix.ts';
import { LevelBadge } from './LevelBadge.tsx';

interface StudentTrackRowProps {
  student: Student;
  activeTracks: KnowledgeTrack[];
  skillsByTrack: Partial<Record<KnowledgeTrack, string[]>>;
  onToggleTrack: (studentId: string, track: KnowledgeTrack) => void;
  onToggleSkill: (studentId: string, track: KnowledgeTrack, skillCode: string) => void;
  onSelectAllSkills: (studentId: string, track: KnowledgeTrack) => void;
  onSelectZdpSkills: (studentId: string, track: KnowledgeTrack) => void;
  onEnableAllTracks: (studentId: string) => void;
  onDisableAllTracks: (studentId: string) => void;
  filterTrack?: KnowledgeTrack | 'all';
  defaultExpanded?: boolean;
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

const getTrackColorClasses = (trackId: KnowledgeTrack, isActive: boolean) => {
  if (!isActive) {
    return {
      border: 'border-slate-200 bg-slate-50/60 opacity-60',
      badge: 'bg-slate-100 text-slate-500 border-slate-200',
      text: 'text-slate-500',
    };
  }

  switch (trackId) {
    case 'Leitura':
      return {
        border: 'border-blue-200 bg-blue-50/20',
        badge: 'bg-blue-100 text-blue-800 border-blue-200',
        text: 'text-blue-700',
      };
    case 'Matemática':
      return {
        border: 'border-emerald-200 bg-emerald-50/20',
        badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        text: 'text-emerald-700',
      };
    case 'Redação':
      return {
        border: 'border-amber-200 bg-amber-50/20',
        badge: 'bg-amber-100 text-amber-800 border-amber-200',
        text: 'text-amber-700',
      };
    case 'Descoberta':
      return {
        border: 'border-teal-200 bg-teal-50/20',
        badge: 'bg-teal-100 text-teal-800 border-teal-200',
        text: 'text-teal-700',
      };
    case 'Habilidades para a Vida':
      return {
        border: 'border-rose-200 bg-rose-50/20',
        badge: 'bg-rose-100 text-rose-800 border-rose-200',
        text: 'text-rose-700',
      };
    case 'Inglês':
      return {
        border: 'border-violet-200 bg-violet-50/20',
        badge: 'bg-violet-100 text-violet-800 border-violet-200',
        text: 'text-violet-700',
      };
    default:
      return {
        border: 'border-blue-200 bg-blue-50/20',
        badge: 'bg-blue-100 text-blue-800 border-blue-200',
        text: 'text-blue-700',
      };
  }
};

export const StudentTrackRow: React.FC<StudentTrackRowProps> = ({
  student,
  activeTracks,
  skillsByTrack,
  onToggleTrack,
  onToggleSkill,
  onSelectAllSkills,
  onSelectZdpSkills,
  onEnableAllTracks,
  onDisableAllTracks,
  filterTrack = 'all',
  defaultExpanded = true,
}) => {
  const [expandedTracks, setExpandedTracks] = useState<Record<string, boolean>>({
    Leitura: defaultExpanded,
    Matemática: defaultExpanded,
    Redação: false,
    Descoberta: false,
    'Habilidades para a Vida': false,
    Inglês: false,
  });

  const toggleTrackAccordion = (track: KnowledgeTrack) => {
    setExpandedTracks((prev) => ({
      ...prev,
      [track]: !prev[track],
    }));
  };

  const displayedTracks =
    filterTrack === 'all'
      ? ATIVA_TRACKS
      : ATIVA_TRACKS.filter((t) => t.id === filterTrack);

  const activeCount = activeTracks.length;
  const isTotallyDisabled = activeCount === 0;

  // Total de competências aprovadas para este estudante
  const totalApprovedSkills = Object.values(skillsByTrack).reduce(
    (acc, curr) => acc + (curr?.length || 0),
    0
  );

  const handleApproveAllZdpSkills = () => {
    activeTracks.forEach((trk) => {
      onSelectZdpSkills(student.id, trk);
    });
  };

  const handleApproveAllSkills = () => {
    activeTracks.forEach((trk) => {
      onSelectAllSkills(student.id, trk);
    });
  };

  return (
    <div
      className={`rounded-3xl border transition p-5 sm:p-6 space-y-4 ${
        isTotallyDisabled
          ? 'bg-slate-50/80 border-slate-200 opacity-60'
          : 'bg-white border-slate-200/90 shadow-xs'
      }`}
    >
      {/* Student Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3.5">
          <img
            src={student.avatar}
            alt={student.name}
            className="w-12 h-12 rounded-2xl object-cover border border-slate-200 shadow-2xs shrink-0"
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-base font-extrabold text-slate-900 font-['Outfit']">
                {student.name}
              </h4>
              <LevelBadge level={student.current_level} size="sm" />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Matrícula: {student.registration_number} • {student.age ? `${student.age} anos` : 'Aluno matriculado'}
            </p>
          </div>
        </div>

        {/* Track counter & Competency Approval controls for this student */}
        <div className="flex items-center gap-2.5 flex-wrap justify-between sm:justify-end">
          <div className="flex items-center gap-1.5">
            <span
              className={`text-xs font-bold px-3 py-1 rounded-xl border flex items-center gap-1.5 ${
                totalApprovedSkills > 0
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-2xs'
                  : 'bg-amber-50 text-amber-800 border-amber-300'
              }`}
            >
              <CheckCircle2 className={`w-3.5 h-3.5 ${totalApprovedSkills > 0 ? 'text-emerald-600' : 'text-amber-600'}`} />
              <span>{totalApprovedSkills} Competências Aprovadas</span>
            </span>

            <span
              className={`text-xs font-bold px-2.5 py-1 rounded-xl border ${
                activeCount > 0
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
            >
              {activeCount} trilhas
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <button
              type="button"
              onClick={handleApproveAllZdpSkills}
              className="px-2.5 py-1 rounded-lg text-emerald-800 bg-emerald-100/70 hover:bg-emerald-200 border border-emerald-300 transition cursor-pointer flex items-center gap-1 font-bold"
              title="Aprovar automaticamente as competências recomendadas na ZDP para este aluno"
            >
              <Sparkles className="w-3 h-3 text-emerald-700" />
              <span>Aprovar ZDP</span>
            </button>
            <button
              type="button"
              onClick={handleApproveAllSkills}
              className="px-2.5 py-1 rounded-lg text-blue-700 hover:bg-blue-50 border border-transparent hover:border-blue-200 transition cursor-pointer"
              title="Aprovar todas as competências das trilhas ativas"
            >
              Aprovar Todas
            </button>
            <span className="text-slate-300">•</span>
            <button
              type="button"
              onClick={() => onDisableAllTracks(student.id)}
              className="px-2.5 py-1 rounded-lg text-slate-600 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition cursor-pointer"
              title="Desmarcar todas as trilhas deste aluno"
            >
              Limpar
            </button>
          </div>
        </div>
      </div>

      {isTotallyDisabled && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Todas as trilhas foram desmarcadas. Este aluno <strong>não será avaliado</strong> neste ciclo do MAPA.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onEnableAllTracks(student.id)}
            className="px-3 py-1 bg-amber-600 text-white rounded-xl font-bold text-xs hover:bg-amber-700 transition cursor-pointer shrink-0"
          >
            Reativar Aluno
          </button>
        </div>
      )}

      {/* Grid of Tracks for this student */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {displayedTracks.map((trk) => {
          const trackId = trk.id;
          const isActive = activeTracks.includes(trackId);
          const Icon = getTrackIcon(trackId);
          const colorStyles = getTrackColorClasses(trackId, isActive);
          const isExpanded = !!expandedTracks[trackId];

          const trackCompetencies = ATIVA_COMPETENCY_TREE.filter(
            (c) => c.track === trackId
          );
          const selectedSkillsForTrack = skillsByTrack[trackId] || [];

          return (
            <div
              key={trackId}
              className={`rounded-2xl border-2 transition p-4 flex flex-col justify-between ${colorStyles.border}`}
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  {/* Clickable Area to Check/Uncheck Track */}
                  <label
                    className="flex items-center gap-2.5 cursor-pointer select-none min-w-0"
                    onClick={(e) => {
                      e.preventDefault();
                      onToggleTrack(student.id, trackId);
                    }}
                  >
                    <div
                      className={`w-5 h-5 rounded-lg flex items-center justify-center transition border ${
                        isActive
                          ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                          : 'bg-white border-slate-300 text-transparent hover:border-slate-400'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          isActive ? 'bg-white/80 shadow-xs' : 'bg-slate-100'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${colorStyles.text}`} />
                      </div>
                      <span className="font-extrabold text-xs text-slate-900 truncate">
                        {trk.name}
                      </span>
                    </div>
                  </label>

                  {/* Status Badge + Accordion toggle */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        isActive
                          ? colorStyles.badge
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {isActive
                        ? `${selectedSkillsForTrack.length} comp.`
                        : 'Desmarcada'}
                    </span>

                    {isActive && (
                      <button
                        type="button"
                        onClick={() => toggleTrackAccordion(trackId)}
                        className="p-1 rounded-lg hover:bg-black/5 text-slate-500 transition cursor-pointer"
                        title={isExpanded ? 'Recolher detalhes' : 'Ver competências'}
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {!isActive ? (
                  <div className="mt-3 p-2.5 rounded-xl bg-slate-100/70 text-slate-500 text-[11px] flex items-center justify-between gap-2">
                    <span>Trilha desmarcada para este aluno neste momento.</span>
                    <button
                      type="button"
                      onClick={() => onToggleTrack(student.id, trackId)}
                      className="text-blue-600 hover:text-blue-700 font-bold text-[11px] underline cursor-pointer"
                    >
                      Ativar
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="text-[11px] text-slate-500 mt-2 line-clamp-1">
                      {trk.description}
                    </p>

                    {/* Competencies List when expanded */}
                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t border-slate-200/70 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                          <span>Competências Avaliadas:</span>
                          <div className="flex items-center gap-2 text-[10px]">
                            <button
                              type="button"
                              onClick={() => onSelectAllSkills(student.id, trackId)}
                              className="text-blue-600 hover:text-blue-800 cursor-pointer"
                            >
                              Todas ({trackCompetencies.length})
                            </button>
                            <span>•</span>
                            <button
                              type="button"
                              onClick={() => onSelectZdpSkills(student.id, trackId)}
                              className="text-indigo-600 hover:text-indigo-800 cursor-pointer"
                            >
                              Sugerir ZDP
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                          {trackCompetencies.map((comp) => {
                            const isSkillChecked = selectedSkillsForTrack.includes(
                              comp.code
                            );
                            const isStudentLevel =
                              comp.level === student.current_level;

                            return (
                              <div
                                key={comp.code}
                                onClick={() =>
                                  onToggleSkill(student.id, trackId, comp.code)
                                }
                                className={`p-2 rounded-xl border text-xs transition cursor-pointer flex items-center justify-between gap-2 ${
                                  isSkillChecked
                                    ? 'bg-white border-blue-300 shadow-2xs'
                                    : 'bg-slate-50/60 border-slate-200 opacity-60 hover:opacity-100'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <div
                                    className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border ${
                                      isSkillChecked
                                        ? 'bg-blue-600 border-blue-600 text-white'
                                        : 'border-slate-300 bg-white'
                                    }`}
                                  >
                                    {isSkillChecked && (
                                      <Check className="w-2.5 h-2.5" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-bold text-[10px] px-1 rounded bg-slate-100 text-slate-700">
                                        {comp.code}
                                      </span>
                                      <span className="font-semibold text-slate-900 truncate">
                                        {comp.name}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isStudentLevel && (
                                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-200">
                                      ZDP
                                    </span>
                                  )}
                                  <LevelBadge level={comp.level} size="sm" />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
