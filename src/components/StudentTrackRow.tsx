import React, { useMemo, useState } from 'react';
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
  SlidersHorizontal,
} from 'lucide-react';
import type { KnowledgeTrack, Student, StudentLevel } from '../types/index.ts';
import { MAPA_COMPETENCY_TREE, MAPA_TRACKS } from '../data/ativaMatrix.ts';
import {
  VALID_STUDENT_LEVELS,
  getSuggestedMapaLevelForStudent,
  getSuggestedSkillsForTrack,
} from '../data/allCompetencyBank.ts';
import { LevelBadge } from './LevelBadge.tsx';

interface StudentTrackRowProps {
  student: Student;
  activeTracks: KnowledgeTrack[];
  skillsByTrack: Partial<Record<KnowledgeTrack, string[]>>;
  selectedLevelOverride?: StudentLevel;
  onChangeSuggestedLevel: (studentId: string, level: StudentLevel) => void;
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
  selectedLevelOverride,
  onChangeSuggestedLevel,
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
    Inglês: false,
  });
  const [avatarError, setAvatarError] = useState(false);

  const suggestion = useMemo(() => getSuggestedMapaLevelForStudent(student), [student]);
  const activeLevel: StudentLevel = selectedLevelOverride || suggestion.level;
  const isManualOverride = Boolean(
    selectedLevelOverride && selectedLevelOverride !== suggestion.level
  );

  const toggleTrackAccordion = (track: KnowledgeTrack) => {
    setExpandedTracks((prev) => ({
      ...prev,
      [track]: !prev[track],
    }));
  };

  const displayedTracks =
    filterTrack === 'all'
      ? MAPA_TRACKS
      : MAPA_TRACKS.filter((t) => t.id === filterTrack);

  const activeCount = activeTracks.length;
  const isTotallyDisabled = activeCount === 0;

  // Total de competências aprovadas para este estudante (apenas trilhas ativas)
  const totalApprovedSkills = activeTracks.reduce(
    (acc, trk) => acc + (skillsByTrack[trk]?.length || 0),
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

  const initials = (student.name || 'AL')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`rounded-3xl border transition p-5 sm:p-6 space-y-4 ${
        isTotallyDisabled
          ? 'bg-slate-50/80 border-slate-200 opacity-60'
          : 'bg-white border-slate-200/90 shadow-xs'
      }`}
    >
      {/* Student Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="flex items-start gap-3.5 min-w-0">
          {student.avatar && !avatarError ? (
            <img
              src={student.avatar}
              alt={student.name}
              referrerPolicy="no-referrer"
              onError={() => setAvatarError(true)}
              className="w-12 h-12 rounded-2xl object-cover border border-slate-200 shadow-2xs shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 font-extrabold text-sm flex items-center justify-center border border-blue-200 shrink-0">
              {initials}
            </div>
          )}

          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-base font-extrabold text-slate-900 font-['Outfit']">
                {student.name}
              </h4>
              {suggestion.isFirstMapa ? (
                <span className="text-xs font-bold text-indigo-700 bg-indigo-50/90 border border-indigo-200 px-2.5 py-0.5 rounded-lg">
                  1º MAPA • Sugestão: {activeLevel}
                  {suggestion.effectiveAge !== null ? ` (${suggestion.effectiveAge} anos)` : ''}
                </span>
              ) : (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <LevelBadge level={student.current_level} size="sm" />
                  {isManualOverride && (
                    <span className="text-[11px] font-bold text-indigo-700">
                      · Aplicando nível {activeLevel}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500">
              <span className="font-mono tabular-nums">Matrícula: {student.registration_number}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {suggestion.effectiveAge !== null
                  ? `${suggestion.effectiveAge} anos`
                  : 'Idade não informada'}
              </span>
              {suggestion.isFirstMapa && isManualOverride && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 font-semibold">
                    Ajustado manualmente (base idade: {suggestion.level})
                  </span>
                </>
              )}
              {!suggestion.isFirstMapa && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {student.mastered_skills.length} comp. dominadas no histórico
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Track counter & Competency Approval controls for this student */}
        <div className="flex items-center gap-2.5 flex-wrap justify-between lg:justify-end shrink-0">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 tabular-nums">
            <span
              className={`inline-flex items-center gap-1.5 ${
                totalApprovedSkills > 0 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              <CheckCircle2
                className={`w-3.5 h-3.5 ${
                  totalApprovedSkills > 0 ? 'text-emerald-600' : 'text-amber-600'
                }`}
              />
              <span>{totalApprovedSkills} comp. aprovadas</span>
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-600">{activeCount} trilhas</span>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <button
              type="button"
              onClick={handleApproveAllZdpSkills}
              className="px-2.5 py-1.5 rounded-lg text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition cursor-pointer flex items-center gap-1 font-bold whitespace-nowrap shrink-0"
              title="Reaplicar as competências recomendadas na ZDP para as trilhas ativas"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
              <span>Aprovar ZDP</span>
            </button>
            <button
              type="button"
              onClick={handleApproveAllSkills}
              className="px-2.5 py-1.5 rounded-lg text-blue-700 hover:bg-blue-50 border border-transparent hover:border-blue-200 transition cursor-pointer whitespace-nowrap shrink-0"
              title="Aprovar todas as competências das trilhas ativas"
            >
              Aprovar Todas
            </button>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => onDisableAllTracks(student.id)}
              className="px-2.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition cursor-pointer whitespace-nowrap shrink-0"
              title="Desmarcar todas as trilhas deste aluno"
            >
              Limpar
            </button>
          </div>
        </div>
      </div>

      {/* Seletor rápido de nível com 1 clique */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50/90 border border-slate-200/80 rounded-2xl px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs text-slate-700 font-bold shrink-0">
          <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span>Ajuste rápido de nível (1 clique):</span>
        </div>
        <div
          className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0"
          role="group"
          aria-label={`Selecionar nível para ${student.name}`}
        >
          {VALID_STUDENT_LEVELS.map((lvl) => {
            const isSelected = activeLevel === lvl;
            const isBaseSuggestion = suggestion.level === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => onChangeSuggestedLevel(student.id, lvl)}
                title={
                  isBaseSuggestion
                    ? `${lvl} (sugestão automática ${
                        suggestion.isFirstMapa ? 'pela idade' : 'pelo histórico ZDP'
                      })`
                    : `Trocar competências deste aluno para o nível ${lvl}`
                }
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 border ${
                  isSelected
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : isBaseSuggestion
                    ? 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {lvl}
                {isBaseSuggestion && !isSelected ? ' *' : ''}
              </button>
            );
          })}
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
            className="px-3 py-1.5 bg-amber-600 text-white rounded-xl font-bold text-xs hover:bg-amber-700 transition cursor-pointer shrink-0 whitespace-nowrap"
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

          const trackCompetencies = MAPA_COMPETENCY_TREE.filter(
            (c) => c.track === trackId
          );
          const selectedSkillsForTrack = skillsByTrack[trackId] || [];
          const trackTargetLevel = getSuggestedSkillsForTrack(
            student,
            trackId,
            selectedLevelOverride
          ).targetLevel;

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

                  {/* Count + Accordion toggle */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[11px] font-bold tabular-nums ${
                        isActive ? colorStyles.text : 'text-slate-400'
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
                        className="p-1.5 rounded-lg hover:bg-black/5 text-slate-500 transition cursor-pointer"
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
                      className="text-blue-600 hover:text-blue-700 font-bold text-[11px] underline cursor-pointer shrink-0"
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
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 gap-2">
                          <span>Competências Avaliadas:</span>
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => onSelectAllSkills(student.id, trackId)}
                              className="text-blue-600 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                            >
                              Todas ({trackCompetencies.length})
                            </button>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <button
                              type="button"
                              onClick={() => onSelectZdpSkills(student.id, trackId)}
                              className="text-indigo-600 hover:text-indigo-800 cursor-pointer whitespace-nowrap"
                            >
                              Sugerir ZDP ({trackTargetLevel})
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                          {trackCompetencies.map((comp) => {
                            const isSkillChecked = selectedSkillsForTrack.includes(
                              comp.code
                            );
                            const isZdpLevel = comp.level === trackTargetLevel;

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
                                      <span className="font-bold text-[10px] font-mono px-1 rounded bg-slate-100 text-slate-700 shrink-0">
                                        {comp.code}
                                      </span>
                                      <span className="font-semibold text-slate-900 truncate">
                                        {comp.name}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isZdpLevel && (
                                    <span className="text-[10px] font-bold text-indigo-700">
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
