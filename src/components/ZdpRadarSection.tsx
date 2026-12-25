import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  Layers,
  Loader2,
  AlertCircle,
  Sparkles,
  Target,
  Users,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import type {
  ClassRoom,
  KnowledgeTrack,
  User,
  ZdpPlannerPrefill,
} from '../types/index.ts';
import {
  getClassZdpRadar,
  type RankedSuggestedActivity,
  type SupportedZdpRadarTrack,
  type ZdpCellStatus,
  type ZdpRadarResponse,
} from '../services/dataService.ts';
import { PrintableSheetModal } from './PrintableSheetModal.tsx';
import { ActivityMediaBar } from './ActivityMediaBar.tsx';

interface ZdpRadarSectionProps {
  classes: ClassRoom[];
  initialClassId?: string;
  currentUser?: User | null;
  onGeneratePlanFromGroup: (prefill: ZdpPlannerPrefill) => void;
}

const RADAR_TRACK_OPTIONS: Array<{ id: SupportedZdpRadarTrack; label: string }> = [
  { id: 'Leitura', label: 'Leitura' },
  { id: 'Escrita', label: 'Escrita' },
  { id: 'Matemática', label: 'Matemática' },
  { id: 'Inglês', label: 'Inglês' },
  { id: 'Habilidades para a Vida', label: 'Habilidades para a Vida' },
];

const STATUS_META: Record<
  ZdpCellStatus,
  {
    label: string;
    shortCode: string;
    cellClasses: string;
    legendClasses: string;
  }
> = {
  MASTERED: {
    label: 'Dominada',
    shortCode: 'D',
    cellClasses: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    legendClasses: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  },
  ZDP_NEXT: {
    label: 'Próximo Passo ZDP',
    shortCode: 'ZDP',
    cellClasses: 'bg-amber-50 text-amber-900 border-amber-400 ring-1 ring-amber-300/70',
    legendClasses: 'bg-amber-50 text-amber-950 border-amber-400',
  },
  PENDING: {
    label: 'Pendente',
    shortCode: '—',
    cellClasses: 'bg-slate-50 text-slate-500 border-slate-200',
    legendClasses: 'bg-slate-50 text-slate-700 border-slate-200',
  },
};

export const ZdpRadarSection: React.FC<ZdpRadarSectionProps> = ({
  classes,
  initialClassId,
  currentUser,
  onGeneratePlanFromGroup,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>(
    initialClassId || classes[0]?.id || 'class-1'
  );
  const [selectedTrack, setSelectedTrack] = useState<SupportedZdpRadarTrack>('Leitura');
  const [subView, setSubView] = useState<'all' | 'matrix' | 'groups'>('all');
  const [radar, setRadar] = useState<ZdpRadarResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  // Printable Sheet Modal state
  const [printableModalTarget, setPrintableModalTarget] = useState<{
    activityId: string;
    activityTitle: string;
    track: KnowledgeTrack;
    activityData: RankedSuggestedActivity;
  } | null>(null);

  const role = (currentUser?.role || '').toUpperCase();
  const isStudent = role === 'ALUNO' || role === 'STUDENT';

  useEffect(() => {
    if (initialClassId && classes.some((c) => c.id === initialClassId)) {
      setSelectedClassId(initialClassId);
    }
  }, [initialClassId, classes]);

  useEffect(() => {
    if (isStudent || !selectedClassId) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    getClassZdpRadar(selectedClassId, selectedTrack)
      .then((data) => {
        if (!cancelled) {
          setRadar(data);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err?.message || 'Não foi possível carregar o Radar ZDP da turma.');
          setRadar(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedClassId, selectedTrack, reloadNonce, isStudent]);

  if (isStudent) return null;

  const renderStatusIcon = (status: ZdpCellStatus) => {
    if (status === 'MASTERED') {
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />;
    }
    if (status === 'ZDP_NEXT') {
      return <Target className="w-3.5 h-3.5 text-amber-700 shrink-0" />;
    }
    return <Circle className="w-3 h-3 text-slate-400 shrink-0" />;
  };

  return (
    <div className="space-y-6">
      {/* Control Header: Class Selector + Track Selector */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 font-['Outfit']">
              Radar ZDP & Agrupamentos Produtivos
            </h3>
            <p className="text-xs text-slate-500 max-w-2xl">
              Mapeamento em tempo real da Zona de Desenvolvimento Proximal da turma com sugestão determinística de duplas e trios para mediação entre pares.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <label className="text-xs font-bold text-slate-700 shrink-0" htmlFor="zdp-class-select">
              Turma:
            </label>
            <select
              id="zdp-class-select"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="text-xs font-bold px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer min-h-[40px]"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.grade_level})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer min-h-[40px] disabled:opacity-50"
              title="Atualizar leitura do Radar ZDP"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
          </div>
        </div>

        {/* Track Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Trilhas do Radar ZDP">
            {RADAR_TRACK_OPTIONS.map((trk) => {
              const active = selectedTrack === trk.id;
              return (
                <button
                  key={trk.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedTrack(trk.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer border min-h-[40px] ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {trk.label}
                </button>
              );
            })}
          </div>

          {/* Sub-section Switcher */}
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            {[
              { id: 'all', label: 'Matriz + Grupos' },
              { id: 'matrix', label: 'Matriz ZDP' },
              {
                id: 'groups',
                label: `Agrupamentos Produtivos ZDP${radar ? ` (${radar.suggestedGroups.length})` : ''}`,
              },
            ].map((tab) => {
              const active = subView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubView(tab.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Loading / Error States */}
      {loading && (
        <div className="bg-white rounded-3xl p-10 border border-slate-200 text-center space-y-3">
          <Loader2 className="w-7 h-7 text-blue-600 animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-700">
            Calculando matriz ZDP e agrupamentos produtivos da turma...
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="bg-white rounded-3xl p-8 border border-rose-200 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
          <p className="text-sm font-bold text-slate-900">Falha ao carregar Radar ZDP</p>
          <p className="text-xs text-rose-700 max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {!loading && !error && radar && (
        <>
          {/* Compact Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Estudantes na Turma
              </span>
              <strong className="text-2xl font-black text-slate-900 tabular-nums block font-['Outfit']">
                {radar.summary.totalStudents}
              </strong>
              <span className="text-[11px] text-slate-500 block truncate">
                {radar.className}
              </span>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Competências da Trilha
              </span>
              <strong className="text-2xl font-black text-slate-900 tabular-nums block font-['Outfit']">
                {radar.summary.totalCompetencies}
              </strong>
              <span className="text-[11px] text-slate-500 block truncate">
                Trilha {radar.requestedTrack}
              </span>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Domínio Médio
              </span>
              <strong className="text-2xl font-black text-emerald-700 tabular-nums block font-['Outfit']">
                {radar.summary.averageMasteryPercent}%
              </strong>
              <span className="text-[11px] text-slate-500 block">
                Consolidado pela turma
              </span>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Prioridades ZDP
              </span>
              <strong className="text-sm font-black text-amber-900 block leading-snug pt-1">
                {radar.summary.priorityZdpSkills.length > 0
                  ? radar.summary.priorityZdpSkills.slice(0, 5).join(' · ')
                  : 'Turma consolidada'}
              </strong>
              <span className="text-[11px] text-slate-500 block">
                Próximos alvos de mediação
              </span>
            </div>
          </div>

          {/* Matrix: Students x Competencies */}
          {(subView === 'all' || subView === 'matrix') && (
            <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 font-['Outfit']">
                    Matriz ZDP: Estudantes × Competências ({radar.requestedTrack})
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Deslize horizontalmente para inspecionar todas as competências canônicas em sequência de desenvolvimento.
                  </p>
                </div>

                {/* Clear Dual-Coded Legend */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  {(['MASTERED', 'ZDP_NEXT', 'PENDING'] as ZdpCellStatus[]).map((statusKey) => {
                    const meta = STATUS_META[statusKey];
                    return (
                      <div
                        key={statusKey}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${meta.legendClasses}`}
                      >
                        {renderStatusIcon(statusKey)}
                        <span>{meta.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {radar.students.length === 0 ? (
                <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                  Nenhum estudante encontrado nesta turma.
                </div>
              ) : (
                <div className="overflow-x-auto scroll-smooth rounded-2xl border border-slate-200">
                  <table className="w-full border-collapse text-left min-w-[640px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="sticky left-0 z-20 bg-slate-50 px-4 py-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-700 border-r border-slate-200 min-w-[200px]">
                          Estudante & Nível
                        </th>
                        {radar.competencies.map((col) => (
                          <th
                            key={col.code}
                            title={`${col.code} — ${col.name} (${col.level}): ${col.description}`}
                            className="px-2.5 py-2.5 text-center border-r border-slate-200 last:border-r-0 min-w-[74px]"
                          >
                            <div className="text-xs font-black text-slate-900 tabular-nums">
                              {col.code}
                            </div>
                            <div className="text-[10px] font-medium text-slate-500 truncate max-w-[72px] mx-auto">
                              {col.level}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {radar.students.map((row) => (
                        <tr key={row.studentId} className="hover:bg-slate-50/70 transition-colors">
                          <td className="sticky left-0 z-10 bg-white px-4 py-3 border-r border-slate-200 align-middle">
                            <div className="flex items-center gap-2.5 min-w-0">
                              {row.avatar ? (
                                <img
                                  src={row.avatar}
                                  alt={row.studentName}
                                  className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                                  {row.studentName.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 truncate max-w-[140px]">
                                  {row.studentName}
                                </p>
                                <p className="text-[11px] text-slate-500 tabular-nums">
                                  {row.currentLevel} · {row.masteredCount}/{radar.competencies.length}
                                </p>
                              </div>
                            </div>
                          </td>

                          {row.orderedCells.map((cell) => {
                            const meta = STATUS_META[cell.status];
                            const colMeta = radar.competencies.find(
                              (c) => c.code === cell.competencyCode
                            );
                            return (
                              <td
                                key={`${row.studentId}-${cell.competencyCode}`}
                                className="p-1.5 border-r border-slate-100 last:border-r-0 text-center align-middle"
                              >
                                <div
                                  title={`${row.studentName} · ${cell.competencyCode}${colMeta ? ` (${colMeta.name})` : ''}: ${meta.label}`}
                                  className={`mx-auto px-2 py-1.5 rounded-lg border inline-flex items-center justify-center gap-1 min-w-[54px] text-[10px] font-extrabold tabular-nums ${meta.cellClasses}`}
                                >
                                  {renderStatusIcon(cell.status)}
                                  <span>{meta.shortCode}</span>
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Productive ZDP Groups Section */}
          {(subView === 'all' || subView === 'groups') && (
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-extrabold text-slate-900 font-['Outfit'] flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-600" />
                    <span>Agrupamentos Produtivos ZDP ({radar.suggestedGroups.length})</span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    Duplas e trios heterogêneos organizados por proximidade na ZDP, já pareados com atividades ranqueadas e geração de plano em 1 clique.
                  </p>
                </div>
              </div>

              {radar.suggestedGroups.length === 0 ? (
                <div className="bg-white rounded-3xl p-8 border border-slate-200 text-center text-xs text-slate-500">
                  Nenhum agrupamento produtivo sugerido para os critérios atuais desta turma.
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                  {radar.suggestedGroups.map((group) => {
                    const topActivity = group.topActivities[0];
                    return (
                      <article
                        key={group.groupId}
                        className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 sm:p-6 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-4">
                          {/* Group Header */}
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                <span>{group.groupType}</span>
                                <span aria-hidden="true">·</span>
                                <span className="text-blue-700">Nível {group.recommendedLevel}</span>
                              </div>
                              <h5 className="text-base font-black text-slate-900 font-['Outfit']">
                                {group.groupName}
                              </h5>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                onGeneratePlanFromGroup({
                                  prefillId: `${group.groupId}-${Date.now()}`,
                                  classId: radar.classId,
                                  studentIds: group.studentIds,
                                  studentNames: group.studentNames,
                                  track: radar.canonicalTrack,
                                  requestedTrack: radar.requestedTrack,
                                  targetSkills: group.targetSkills,
                                  recommendedLevel: group.recommendedLevel,
                                  groupName: group.groupName,
                                  groupType: group.groupType,
                                  pedagogicalRationale: group.pedagogicalRationale,
                                  initialMoment3Activity: topActivity
                                    ? {
                                        id: topActivity.id,
                                        title: topActivity.title,
                                        competencies: topActivity.competencies,
                                        primaryCompetency: topActivity.primaryCompetency,
                                        track: topActivity.track,
                                        recommendedLevel: topActivity.recommendedLevel,
                                        groupSize: topActivity.groupSize,
                                        durationMinutes: topActivity.durationMinutes,
                                        requiresPrintableSheet: topActivity.requiresPrintableSheet,
                                        objective: topActivity.objective,
                                        materials: topActivity.materials,
                                      }
                                    : undefined,
                                })
                              }
                              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold transition cursor-pointer shadow-xs min-h-[42px] shrink-0"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                              <span>Gerar Plano para este Grupo</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Members & Target Skills */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                                Estudantes do Grupo
                              </span>
                              <p className="font-bold text-slate-900 leading-snug">
                                {group.studentNames.join(', ')}
                              </p>
                              <span className="text-[11px] text-slate-500 block">
                                Níveis: {group.studentLevels.join(' · ')}
                              </span>
                            </div>

                            <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/80 space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900 block">
                                Competências-Alvo ZDP
                              </span>
                              <p className="font-black text-amber-950 tabular-nums">
                                {group.targetSkills.join(', ')}
                              </p>
                              <span className="text-[11px] text-amber-800 block">
                                Priorizadas para mediação imediata
                              </span>
                            </div>
                          </div>

                          {/* Pedagogical Rationale */}
                          <div className="text-xs text-slate-700 leading-relaxed bg-slate-50/60 rounded-xl p-3 border border-slate-100">
                            <strong className="text-slate-900">Mediação entre pares: </strong>
                            {group.pedagogicalRationale}
                          </div>

                          {/* Top Ranked Activities */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-extrabold uppercase tracking-wider text-slate-700 text-[11px] flex items-center gap-1.5">
                                <Layers className="w-3.5 h-3.5 text-indigo-600" />
                                <span>Top Atividades Recomendadas ({group.topActivities.length})</span>
                              </span>
                            </div>

                            {group.topActivities.length === 0 ? (
                              <p className="text-xs text-slate-500 italic">
                                Nenhuma atividade pré-ranqueada — o planejador usará as competências-alvo deste grupo.
                              </p>
                            ) : (
                              <div className="space-y-2">
                                {group.topActivities.map((act, aIdx) => (
                                  <div
                                    key={`${group.groupId}-${act.id}-${aIdx}`}
                                    className="p-3 rounded-xl border border-slate-200 bg-white space-y-2"
                                  >
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0 space-y-0.5">
                                          <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-[10px] font-black text-indigo-700 tabular-nums">
                                              #{aIdx + 1} · {act.primaryCompetency}
                                            </span>
                                            <span className="text-[11px] text-slate-500 inline-flex items-center gap-1 tabular-nums">
                                              <Clock className="w-3 h-3" />
                                              {act.durationMinutes} min
                                            </span>
                                            {typeof act.matchScore === 'number' && (
                                              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded tabular-nums">
                                                Aderência {act.matchScore}%
                                              </span>
                                            )}
                                          </div>
                                          <h6 className="text-xs font-bold text-slate-900 leading-snug">
                                            {act.title}
                                          </h6>
                                        </div>
                                      </div>

                                      {act.objective && (
                                        <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                                          {act.objective}
                                        </p>
                                      )}

                                      <ActivityMediaBar
                                        mediaResources={act.mediaResources}
                                        links={act.links}
                                        extraTexts={[act.objective, act.materials]}
                                        requiresPrintableSheet={Boolean(act.requiresPrintableSheet)}
                                        isStudent={isStudent}
                                        compact
                                        contextTitle={act.title}
                                        onOpenPrintableSheet={() =>
                                          setPrintableModalTarget({
                                            activityId: act.id,
                                            activityTitle: act.title,
                                            track: act.track,
                                            activityData: act,
                                          })
                                        }
                                      />
                                    </div>
                                  ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Printable A4 Modal for Recommended Activities */}
      {printableModalTarget && !isStudent && (
        <PrintableSheetModal
          isOpen={true}
          activityId={printableModalTarget.activityId}
          activityTitle={printableModalTarget.activityTitle}
          track={printableModalTarget.track}
          initialActivityData={{
            id: printableModalTarget.activityData.id,
            title: printableModalTarget.activityData.title,
            name: printableModalTarget.activityData.title,
            Competencia: printableModalTarget.activityData.primaryCompetency,
            track: printableModalTarget.activityData.track,
            Nivel: printableModalTarget.activityData.recommendedLevel,
            Duracao_sugerida: printableModalTarget.activityData.durationMinutes,
            Objetivos_da_Atividade: printableModalTarget.activityData.objective,
            Materiais: printableModalTarget.activityData.materials,
            requiresPrintableSheet: printableModalTarget.activityData.requiresPrintableSheet,
          }}
          currentUser={currentUser}
          onClose={() => setPrintableModalTarget(null)}
        />
      )}
    </div>
  );
};
