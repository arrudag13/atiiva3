import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  School,
  ClipboardCheck,
  TrendingUp,
  Target,
  Sparkles,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Calendar,
  Compass,
  Award,
  ShieldCheck,
  BarChart3,
  Flame,
  Zap,
  Filter,
  Lock,
  CalendarDays,
  Clock,
  AlertTriangle,
  UserCheck,
  Check,
  X,
} from 'lucide-react';
import type {
  Activity,
  ClassRoom,
  KnowledgeTrack,
  MAPAAssessment,
  Student,
  User,
  UserRole,
} from '../types/index.ts';
import {
  LEVEL_ORDER,
  LEVEL_METADATA,
} from '../types/index.ts';
import { LevelBadge } from './LevelBadge.tsx';
import { ODSBadge } from './ODSBadge.tsx';
import { ClassAttendanceCard } from './ClassAttendanceCard.tsx';
import { StudentActivityModal } from './StudentActivityModal.tsx';
import { StudentMapaHistoryPanel } from './StudentMapaHistoryPanel.tsx';
import {
  ALL_COMPETENCY_ACTIVITIES,
  MAPA_CORE_TRACKS,
  calculateConsolidatedStudentLevel,
  getActivityForSkill,
  isAssessmentCompletedForStudent,
} from '../data/allCompetencyBank.ts';
import { api } from '../services/api.ts';
import {
  getTodayDateString,
  formatDateBR,
  isDateToday,
  isDateFuture,
  isDatePast,
  getDaysDiff,
} from '../utils/dateUtils.ts';

interface DashboardOverviewProps {
  currentUser: User;
  classes: ClassRoom[];
  students: Student[];
  assessments: MAPAAssessment[];
  selectedClassId?: string;
  onSelectClass?: (classId: string) => void;
  onNavigateToClasses: () => void;
  onNavigateToMapa: () => void;
  onNavigateToStudents: () => void;
  onNavigateToPlanner: () => void;
  onNavigateToMethodology: () => void;
  mapaHistoryRefreshKey?: number;
  onStartStudentQuiz?: (studentId: string, track?: KnowledgeTrack, assessmentId?: string) => void;
  onStartFullMapaCycle?: (studentId: string, pendingAssessments: MAPAAssessment[]) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  currentUser,
  classes,
  students,
  assessments,
  selectedClassId,
  onSelectClass,
  onNavigateToClasses,
  onNavigateToMapa,
  onNavigateToStudents,
  onNavigateToPlanner,
  onNavigateToMethodology,
  mapaHistoryRefreshKey = 0,
  onStartStudentQuiz,
  onStartFullMapaCycle,
}) => {
  const role: UserRole = currentUser.role || 'PROFESSOR';
  const mapaHistorySectionRef = useRef<HTMLDivElement | null>(null);

  // Class Filter state (supports 'all' or specific class ID)
  const [currentClassFilter, setCurrentClassFilter] = useState<string>(
    selectedClassId || 'all'
  );

  // Programmed activities state and modal
  const [activeActivityModal, setActiveActivityModal] = useState<Activity | null>(null);
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [programmedActivities, setProgrammedActivities] = useState<Activity[]>(ALL_COMPETENCY_ACTIVITIES);

  useEffect(() => {
    api
      .getActivities()
      .then((acts) => {
        if (acts && acts.length > 0) {
          setProgrammedActivities(acts);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (selectedClassId && selectedClassId !== currentClassFilter) {
      setCurrentClassFilter(selectedClassId);
    }
  }, [selectedClassId]);

  const handleClassFilterChange = (classId: string) => {
    setCurrentClassFilter(classId);
    if (classId !== 'all' && onSelectClass) {
      onSelectClass(classId);
    }
  };

  const activeFilteredClass = classes.find((c) => c.id === currentClassFilter);

  const displayedStudents =
    currentClassFilter === 'all'
      ? students
      : students.filter((s) => s.class_id === currentClassFilter);

  const displayedAssessments =
    currentClassFilter === 'all'
      ? assessments
      : assessments.filter((a) => a.class_id === currentClassFilter);

  const appliedAssessmentsCount = displayedAssessments.filter(
    (a) => a.status === 'Aplicado'
  ).length;
  const scheduledAssessmentsCount = displayedAssessments.filter(
    (a) => a.status === 'Agendado'
  ).length;

  const levelCounts = LEVEL_ORDER.reduce((acc, level) => {
    acc[level] = displayedStudents.filter((s) => s.current_level === level).length;
    return acc;
  }, {} as Record<string, number>);

  const allMasteredCodes = displayedStudents.flatMap((s) => s.mastered_skills || []);
  const uniqueMasteredSkills = Array.from(new Set(allMasteredCodes)).length;

  const currentStudent =
    role === 'ALUNO'
      ? students.find((s) => s.id === currentUser.studentId) || students[0]
      : null;

  const todayStr = getTodayDateString();

  // All assessments targeted at this student
  const studentAssessments = currentStudent
    ? assessments.filter((a) => {
        if ((a.status as string) === 'Cancelado') return false;
        const matchesClass = a.class_id === currentStudent.class_id;
        const isTargeted =
          a.target_type === 'class'
            ? matchesClass
            : matchesClass && a.target_ids && a.target_ids.includes(currentStudent.id);
        return isTargeted;
      })
    : [];

  const isDoneForStudent = (assessment: MAPAAssessment): boolean =>
    isAssessmentCompletedForStudent(assessment, currentStudent?.id);

  // 1. Available TODAY and NOT YET completed by this student (ordenadas pelas 4 trilhas canônicas)
  const todayPendingAssessments = studentAssessments
    .filter((a) => a.scheduled_date === todayStr && !isDoneForStudent(a))
    .sort((a, b) => {
      const idxA = MAPA_CORE_TRACKS.indexOf(a.track);
      const idxB = MAPA_CORE_TRACKS.indexOf(b.track);
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    });

  const todayAvailableAssessment = todayPendingAssessments[0] || null;

  // 2. Scheduled for FUTURE (Locked until date)
  const futureScheduledAssessments = studentAssessments.filter(
    (a) => a.scheduled_date && a.scheduled_date > todayStr && !isDoneForStudent(a)
  );

  // 3. Past expired assessments (Date passed and not completed)
  const expiredAssessments = studentAssessments.filter(
    (a) => a.scheduled_date && a.scheduled_date < todayStr && !isDoneForStudent(a)
  );

  // 4. Completed assessments for this student
  const completedAssessments = studentAssessments.filter((a) => isDoneForStudent(a));

  const isStudentCycleCompleted =
    todayPendingAssessments.length === 0 &&
    futureScheduledAssessments.length === 0 &&
    completedAssessments.length > 0;

  const studentConsolidatedLevel = currentStudent
    ? calculateConsolidatedStudentLevel(currentStudent.track_levels, currentStudent.current_level)
    : null;

  // Modal notice for locked assessments
  const [lockedNoticeAssessment, setLockedNoticeAssessment] = useState<MAPAAssessment | null>(null);

  const handleLaunchFullCycle = () => {
    if (!currentStudent || todayPendingAssessments.length === 0) return;
    if (onStartFullMapaCycle) {
      onStartFullMapaCycle(currentStudent.id, todayPendingAssessments);
    } else if (onStartStudentQuiz && todayAvailableAssessment) {
      onStartStudentQuiz(
        currentStudent.id,
        todayAvailableAssessment.track,
        todayAvailableAssessment.id
      );
    }
  };

  const handleScrollToResults = () => {
    mapaHistorySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Check if student already started and has an in-progress session to resume
  const hasInProgressSession = (() => {
    if (!currentStudent || !todayAvailableAssessment) return false;
    try {
      const activeId = localStorage.getItem(
        `ativa_adaptive_active_${currentStudent.id}_${todayAvailableAssessment.track}`
      );
      if (activeId) {
        const raw = localStorage.getItem(`ativa_adaptive_session_${activeId}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          return !parsed.is_finished && parsed.history && parsed.history.length > 0;
        }
      }
    } catch {}
    return false;
  })();

  return (
    <div className="space-y-6">
      {/* Top Welcome Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white p-6 sm:p-8 relative overflow-hidden shadow-lg border border-blue-800/40">
        <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-blue-200/90">
              <span className="font-semibold">Plataforma ATIVA</span>
              <span className="text-blue-400/60" aria-hidden="true">·</span>
              <span>{currentUser.role}</span>
              <span className="text-blue-400/60 hidden sm:inline" aria-hidden="true">·</span>
              <div className="hidden sm:inline-flex">
                <ODSBadge compact />
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-['Outfit'] text-balance">
              {role === 'ALUNO'
                ? `Olá, ${currentUser.name.split(' ')[0]}!`
                : `Olá, ${currentUser.name}!`}
            </h1>

            <p className="text-sm text-slate-300 leading-relaxed">
              {role === 'DIRETOR' && (
                <>
                  Visão macroestratégica da <strong>{currentUser.schoolName || 'Escola ATIVA'}</strong>.
                  Acompanhe taxas de avanço nos níveis de desenvolvimento, proficiências e permanência escolar para o ODS 4.
                </>
              )}
              {role === 'COORDENADOR' && (
                <>
                  Articulação pedagógica das turmas da <strong>{currentUser.schoolName || 'Escola ATIVA'}</strong>.
                  Supervisione a aplicação do MAPA adaptativo e a instrução diferenciada no planejamento docente.
                </>
              )}
              {role === 'PROFESSOR' && (
                <>
                  Gerencie a frequência diária das suas turmas, crie e agende o MAPA adaptativo com competências aprovadas e planeje intervenções na Zona de Desenvolvimento Proximal (ZDP).
                </>
              )}
              {role === 'ALUNO' && (
                <>
                  Aqui é o seu espaço de descobertas! Acompanhe seu nível na matriz ATIVA, conquiste novas competências e realize os MAPAs liberados pelo professor na data determinada.
                </>
              )}
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap md:flex-col gap-2 shrink-0">
            {role === 'ALUNO' && currentStudent ? (
              todayPendingAssessments.length > 0 ? (
                <div className="flex flex-col items-start md:items-end gap-1.5">
                  <button
                    type="button"
                    onClick={handleLaunchFullCycle}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-sm shadow-lg transition cursor-pointer whitespace-nowrap"
                  >
                    <Zap className="w-5 h-5 fill-slate-950 shrink-0" />
                    <span>
                      Responder MAPA Completo ({todayPendingAssessments.length}{' '}
                      {todayPendingAssessments.length === 1
                        ? 'trilha pendente'
                        : 'trilhas pendentes'}
                      )
                    </span>
                  </button>
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>
                      Liberado hoje ({formatDateBR(todayStr)}) ·{' '}
                      {todayPendingAssessments.map((a) => a.track).join(', ')}
                    </span>
                  </div>
                </div>
              ) : isStudentCycleCompleted ? (
                <div className="flex flex-col items-start md:items-end gap-2">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300">
                    <Award className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      Ciclo do MAPA Concluído ({completedAssessments.length}{' '}
                      {completedAssessments.length === 1 ? 'trilha' : 'trilhas'})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleScrollToResults}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/40 font-bold text-xs transition cursor-pointer whitespace-nowrap"
                  >
                    <BarChart3 className="w-4 h-4 shrink-0" />
                    <span>Ver Resultados</span>
                  </button>
                </div>
              ) : futureScheduledAssessments.length > 0 ? (
                <div className="flex flex-col items-start md:items-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLockedNoticeAssessment(futureScheduledAssessments[0])}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-800/90 text-amber-300 border border-amber-500/40 font-bold text-xs shadow-md transition cursor-pointer hover:bg-slate-750"
                  >
                    <Lock className="w-4 h-4 text-amber-400" />
                    <span>Agendado para {formatDateBR(futureScheduledAssessments[0].scheduled_date)}</span>
                  </button>
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-300 font-medium">
                    <Clock className="w-3 h-3 text-amber-400" />
                    <span>Disponível exclusivamente nesta data</span>
                  </div>
                </div>
              ) : expiredAssessments.length > 0 ? (
                <div className="p-3 rounded-2xl bg-slate-800/90 border border-rose-500/40 text-left max-w-xs shadow-sm">
                  <div className="flex items-center gap-1.5 text-rose-400 font-bold text-xs">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>Prazo Expirado ({formatDateBR(expiredAssessments[0].scheduled_date)})</span>
                  </div>
                  <p className="text-[10px] text-slate-300 mt-0.5 leading-snug">
                    Fale com seu professor para reagendar nova data de aplicação.
                  </p>
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-slate-800/90 border border-slate-700/80 text-left max-w-xs shadow-sm">
                  <div className="flex items-center gap-2 text-amber-400 font-bold text-xs">
                    <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Nenhum MAPA Agendado</span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                    O teste é liberado automaticamente quando seu professor criar o MAPA para você.
                  </p>
                </div>
              )
            ) : (
              <>
                <button
                  type="button"
                  onClick={onNavigateToMapa}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-sm transition cursor-pointer whitespace-nowrap"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  <span>Criar Novo MAPA</span>
                </button>

                <button
                  type="button"
                  onClick={onNavigateToPlanner}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs shadow-sm transition cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Planejar Aula</span>
                </button>

                <button
                  type="button"
                  onClick={onNavigateToClasses}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-xs transition cursor-pointer whitespace-nowrap"
                >
                  <Calendar className="w-4 h-4 text-blue-400" />
                  <span>Frequência & Chamada</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Class Filter Bar */}
      {role !== 'ALUNO' && (
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <School className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Minhas Turmas
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  {classes.length} {classes.length === 1 ? 'turma cadastrada' : 'turmas cadastradas'}
                </span>
              </div>
              <p className="text-xs text-slate-700 font-medium mt-0.5">
                {activeFilteredClass
                  ? `${activeFilteredClass.name} • ${activeFilteredClass.shift} (${displayedStudents.length} alunos)`
                  : `Todas as Minhas Turmas (${displayedStudents.length} alunos ao todo)`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="dashboard-class-filter"
              className="text-xs font-bold text-slate-600 flex items-center gap-1.5 shrink-0"
            >
              <Filter className="w-3.5 h-3.5 text-blue-600" />
              <span>Filtrar por Turma:</span>
            </label>
            <select
              id="dashboard-class-filter"
              value={currentClassFilter}
              onChange={(e) => handleClassFilterChange(e.target.value)}
              className="text-xs font-bold px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer text-slate-800"
            >
              <option value="all">Todas as Minhas Turmas</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} ({cls.shift})
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* VIEW: ALUNO GAMIFICADO */}
      {role === 'ALUNO' && currentStudent && (
        <div className="space-y-6">
          {/* 1. SEÇÃO DE MAPA DISPONÍVEL HOJE (CICLO COMPLETO) OU PARABÉNS QUANDO CONCLUÍDO */}
          {todayPendingAssessments.length > 0 && todayAvailableAssessment ? (
            <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 rounded-3xl p-6 text-white shadow-md border border-blue-800/60 flex flex-col md:flex-row md:items-center justify-between gap-5 relative overflow-hidden">
              <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
              <div className="space-y-2 max-w-xl relative z-10">
                <div className="flex items-center gap-2 flex-wrap text-xs text-emerald-300 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Liberado Hoje ({formatDateBR(todayStr)})</span>
                  {hasInProgressSession && (
                    <>
                      <span className="text-slate-500" aria-hidden="true">·</span>
                      <span className="text-amber-300">Em andamento (retome de onde parou)</span>
                    </>
                  )}
                  <span className="text-slate-500" aria-hidden="true">·</span>
                  <span className="text-slate-300">Aprovado pelo Professor</span>
                </div>
                <h3 className="text-xl font-bold font-['Outfit'] text-white">
                  {todayPendingAssessments.length > 1
                    ? 'Ciclo de Avaliações MAPA Disponível Hoje'
                    : todayAvailableAssessment.title}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {todayPendingAssessments.length > 1 ? (
                    <>
                      Trilhas pendentes neste ciclo:{' '}
                      <strong className="text-white">
                        {todayPendingAssessments.map((a) => a.track).join(' · ')}
                      </strong>
                      . Você pode responder todas em sequência ou escolher por trilha abaixo.
                    </>
                  ) : (
                    <>
                      Trilha: <strong className="text-white">{todayAvailableAssessment.track}</strong> ·{' '}
                      {todayAvailableAssessment.skill_codes.length} competências aprovadas
                    </>
                  )}
                </p>
                {todayAvailableAssessment.notes && (
                  <p className="text-[11px] text-amber-200/90 italic bg-white/5 p-2.5 rounded-xl border border-white/10">
                    Orientações: {todayAvailableAssessment.notes}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleLaunchFullCycle}
                className="shrink-0 px-6 py-3.5 min-h-[48px] rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-sm shadow-lg transition cursor-pointer flex items-center justify-center gap-2 relative z-10 whitespace-nowrap"
              >
                <Zap className="w-5 h-5 fill-slate-950 shrink-0" />
                <span>
                  Responder MAPA Completo ({todayPendingAssessments.length}{' '}
                  {todayPendingAssessments.length === 1 ? 'trilha pendente' : 'trilhas pendentes'})
                </span>
              </button>
            </div>
          ) : isStudentCycleCompleted ? (
            /* 1b. CARD DE PARABÉNS: TODAS AS TRILHAS DO CICLO FORAM FINALIZADAS */
            <div className="bg-emerald-50/90 rounded-3xl p-6 border border-emerald-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="flex items-start gap-4 max-w-xl">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Award className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold text-emerald-700">
                    Ciclo concluído · {completedAssessments.length}{' '}
                    {completedAssessments.length === 1 ? 'trilha finalizada' : 'trilhas finalizadas'}
                  </p>
                  <h3 className="text-lg font-extrabold text-slate-900 font-['Outfit']">
                    Parabéns! Você finalizou todas as trilhas liberadas do seu MAPA
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Suas respostas e níveis por trilha já foram registrados no seu portfólio. Confira o detalhamento no histórico abaixo.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleScrollToResults}
                className="shrink-0 px-5 py-3 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>Ver Resultado</span>
              </button>
            </div>
          ) : futureScheduledAssessments.length > 0 ? (
            /* 2. MAPA AGENDADO PARA DATA DETERMINADA (BLOQUEADO) */
            <div className="bg-white rounded-3xl p-6 border-2 border-amber-200 shadow-sm space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-xl">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="font-bold text-amber-800 inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber-700" />
                      <span>Agendado para {formatDateBR(futureScheduledAssessments[0].scheduled_date)}</span>
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-slate-500">Disponível exclusivamente nesta data</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 font-['Outfit']">
                    {futureScheduledAssessments[0].title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Seu professor configurou este MAPA com competências aprovadas para você. O acesso será liberado automaticamente <strong>apenas no dia {formatDateBR(futureScheduledAssessments[0].scheduled_date)}</strong>.
                  </p>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>Trilha: <strong className="text-slate-800">{futureScheduledAssessments[0].track}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span>{futureScheduledAssessments[0].skill_codes.length} competências aprovadas</span>
                  </div>
                </div>

                <div className="shrink-0 flex flex-col items-end gap-2">
                  <button
                    type="button"
                    onClick={() => setLockedNoticeAssessment(futureScheduledAssessments[0])}
                    className="px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs flex items-center gap-2 border border-slate-300 transition cursor-pointer whitespace-nowrap"
                  >
                    <Lock className="w-4 h-4 text-amber-600" />
                    <span>Liberado apenas em {formatDateBR(futureScheduledAssessments[0].scheduled_date)}</span>
                  </button>
                  <span className="text-[11px] text-slate-400 font-medium">
                    Clique para ver detalhes do agendamento
                  </span>
                </div>
              </div>
            </div>
          ) : (
            /* 3. NENHUM MAPA LIBERADO */
            <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="space-y-1.5 max-w-xl">
                <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Aguardando Agendamento Docente</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 font-['Outfit']">
                  Nenhum teste MAPA liberado para o seu perfil no momento
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  O MAPA estará disponível para você assim que o professor criar a avaliação, aprovar as competências e estipular a data determinada de aplicação.
                </p>
              </div>
              <div className="shrink-0 px-5 py-3 rounded-2xl bg-slate-100 text-slate-400 font-bold text-xs flex items-center gap-2 border border-slate-200 cursor-not-allowed whitespace-nowrap">
                <Lock className="w-4 h-4 text-slate-400" />
                <span>Aguardando Liberação</span>
              </div>
            </div>
          )}

          {/* LISTA COMPLETA DE MAPAS AGENDADOS PARA O ALUNO (POR TRILHA) */}
          {studentAssessments.length > 0 && (
            <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Histórico & Calendário de MAPAs ({studentAssessments.length})</span>
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {completedAssessments.length} de {studentAssessments.length} concluído(s)
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {studentAssessments.map((ass) => {
                  const isDone = isDoneForStudent(ass);
                  const isToday = !isDone && ass.scheduled_date === todayStr;
                  const isFuture = !isDone && Boolean(ass.scheduled_date && ass.scheduled_date > todayStr);
                  const isExpired = !isDone && Boolean(ass.scheduled_date && ass.scheduled_date < todayStr);
                  const obtainedTrackLevel = currentStudent.track_levels?.[ass.track];

                  return (
                    <div
                      key={ass.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900">{ass.title}</span>
                          {isDone && (
                            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Concluído</span>
                            </span>
                          )}
                          {isToday && (
                            <span className="text-[11px] font-bold text-blue-700">
                              · Disponível Hoje
                            </span>
                          )}
                          {isFuture && (
                            <span className="text-[11px] font-semibold text-amber-800">
                              · Agendado para {formatDateBR(ass.scheduled_date)}
                            </span>
                          )}
                          {isExpired && (
                            <span className="text-[11px] font-semibold text-rose-700">
                              · Prazo expirado ({formatDateBR(ass.scheduled_date)})
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Trilha: <strong>{ass.track}</strong> · {ass.skill_codes.length} competências aprovadas
                          {isDone && obtainedTrackLevel ? (
                            <>
                              {' '}· Nível obtido: <strong className="text-slate-700">{obtainedTrackLevel}</strong>
                            </>
                          ) : null}
                        </p>
                      </div>

                      <div className="shrink-0">
                        {isDone ? (
                          <button
                            type="button"
                            onClick={handleScrollToResults}
                            className="px-3.5 py-2 min-h-[38px] bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl font-semibold text-xs transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <BarChart3 className="w-3.5 h-3.5 text-blue-600" />
                            <span>Ver Resultado</span>
                          </button>
                        ) : isToday ? (
                          <button
                            type="button"
                            onClick={() =>
                              onStartStudentQuiz &&
                              onStartStudentQuiz(currentStudent.id, ass.track, ass.id)
                            }
                            className="px-3.5 py-2 min-h-[38px] bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-xs transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            <span>Realizar Hoje</span>
                          </button>
                        ) : isFuture ? (
                          <button
                            type="button"
                            onClick={() => setLockedNoticeAssessment(ass)}
                            className="px-3.5 py-2 min-h-[38px] bg-slate-100 text-slate-500 hover:bg-slate-200 rounded-xl font-semibold text-xs transition cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <Lock className="w-3.5 h-3.5 text-amber-600" />
                            <span>{formatDateBR(ass.scheduled_date)}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">
                            Expirado
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Level Card (Consolidado pelas 4 trilhas) */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">
                  Meu Nível Atual
                </span>
                <Flame className="w-5 h-5 text-amber-500" />
              </div>

              {studentConsolidatedLevel &&
              studentConsolidatedLevel.evaluatedTracksCount > 0 &&
              !studentConsolidatedLevel.isCompleteCycle ? (
                <>
                  <div className="my-3.5 space-y-3">
                    <div>
                      <p className="text-sm font-extrabold text-indigo-800 font-['Outfit'] tabular-nums">
                        Diagnóstico em andamento ({studentConsolidatedLevel.evaluatedTracksCount}/4 trilhas)
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        O nível geral será consolidado ao finalizar todas as 4 trilhas do ciclo.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {MAPA_CORE_TRACKS.map((trk) => {
                        const trackLvl = studentConsolidatedLevel.trackLevels[trk];
                        return (
                          <div
                            key={trk}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px]"
                          >
                            <span className="text-slate-500 block leading-tight">{trk}</span>
                            <span
                              className={`font-bold block truncate ${
                                trackLvl ? 'text-slate-900' : 'text-slate-400'
                              }`}
                            >
                              {trackLvl || 'Pendente'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-semibold text-slate-600 mb-1.5 tabular-nums">
                      <span>Progresso do diagnóstico</span>
                      <span>
                        {Math.round(
                          (studentConsolidatedLevel.evaluatedTracksCount /
                            studentConsolidatedLevel.totalTracks) *
                            100
                        )}
                        %
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full transition-all"
                        style={{
                          width: `${Math.round(
                            (studentConsolidatedLevel.evaluatedTracksCount /
                              studentConsolidatedLevel.totalTracks) *
                              100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="my-4 space-y-2.5">
                    <LevelBadge level={currentStudent.current_level} size="lg" />
                    <p className="text-xs text-slate-500">
                      {LEVEL_METADATA[currentStudent.current_level]?.description}
                    </p>
                    {studentConsolidatedLevel?.isCompleteCycle && (
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        {MAPA_CORE_TRACKS.map((trk) => (
                          <div
                            key={trk}
                            className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200/70 text-[11px]"
                          >
                            <span className="text-slate-500">{trk}: </span>
                            <span className="font-bold text-slate-800">
                              {studentConsolidatedLevel.trackLevels[trk]}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {(() => {
                    const currentIdx = Math.max(0, LEVEL_ORDER.indexOf(currentStudent.current_level));
                    const nextLevel = LEVEL_ORDER[currentIdx + 1];
                    const masteredCount = currentStudent.mastered_skills?.length || 0;
                    const progressPct = nextLevel
                      ? Math.min(95, Math.max(15, Math.round(((masteredCount % 6) / 6) * 100) || 25))
                      : 100;
                    return (
                      <div>
                        <div className="flex justify-between text-xs font-semibold text-slate-600 mb-1.5 tabular-nums">
                          <span>
                            {nextLevel ? `Próximo nível: ${nextLevel}` : 'Nível máximo atingido'}
                          </span>
                          <span>{progressPct}%</span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-600 rounded-full transition-all"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>

            {/* Score & Mastered */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Competências Dominadas
                </span>
                <Award className="w-5 h-5 text-blue-600" />
              </div>
              <div className="my-3">
                <span className="text-4xl font-extrabold text-slate-900 font-['Outfit']">
                  {currentStudent.mastered_skills?.length || 0}
                </span>
                <p className="text-xs text-emerald-600 font-semibold mt-1 flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>Conquistas registradas na matriz</span>
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100 text-xs text-slate-600">
                Última avaliação realizada com sucesso
              </div>
            </div>

            {/* Next Mission */}
            {(() => {
              const studentMissionActivity =
                programmedActivities.find(
                  (a) =>
                    a.class_id === currentStudent.class_id ||
                    a.assigned_student_ids?.includes(currentStudent.id)
                ) ||
                programmedActivities.find((a) => a.required_level === currentStudent.current_level) ||
                programmedActivities[0] ||
                ALL_COMPETENCY_ACTIVITIES[0];

              return (
                <div className="bg-gradient-to-br from-indigo-50 to-blue-50 rounded-3xl p-6 border border-indigo-100 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                      Missão da Semana
                    </span>
                    <Sparkles className="w-5 h-5 text-amber-500" />
                  </div>
                  <div className="my-2">
                    <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800">
                        {studentMissionActivity.skill_code}
                      </span>
                      <span className="text-[10px] font-bold text-slate-500">
                        Trilha de {studentMissionActivity.track}
                      </span>
                    </div>
                    <h4 className="font-bold text-sm text-slate-900 line-clamp-1">
                      {studentMissionActivity.activity_name || studentMissionActivity.title}
                    </h4>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                      {studentMissionActivity.description}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setActiveActivityModal(studentMissionActivity);
                      setIsActivityModalOpen(true);
                    }}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Ver atividade</span>
                  </button>
                </div>
              );
            })()}
          </div>

          {/* HISTÓRICO DETALHADO DE RESPOSTAS DO ALUNO NO MAPA */}
          <div ref={mapaHistorySectionRef}>
            <StudentMapaHistoryPanel
              student={currentStudent}
              isStudentView
              refreshKey={mapaHistoryRefreshKey}
            />
          </div>
        </div>
      )}

      {/* VIEW: PROFESSOR, COORDENADOR & DIRETOR */}
      {role !== 'ALUNO' && (
        <>
          {/* 4 Stat Cards (2x2 on mobile, 4-col on desktop) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 truncate">
                  Estudantes
                </p>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-['Outfit'] tabular-nums">
                  {displayedStudents.length}
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {currentClassFilter === 'all'
                    ? `${classes.length} turmas ativas`
                    : activeFilteredClass?.name || 'Turma selecionada'}
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 truncate">
                  MAPAs Aplicados
                </p>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-['Outfit'] tabular-nums">
                  {appliedAssessmentsCount}
                </h3>
                <p className="text-[11px] text-emerald-600 font-medium truncate tabular-nums">
                  {scheduledAssessmentsCount} agendados
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <TrendingUp className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 truncate">
                  Evolução Média
                </p>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-['Outfit'] tabular-nums">
                  +28.4%
                </h3>
                <p className="text-[11px] text-indigo-600 font-medium truncate">
                  Salto ZDP no ciclo
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 truncate">
                  Competências
                </p>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-['Outfit'] tabular-nums">
                  {uniqueMasteredSkills}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Na árvore da Matriz ATIVA
                </p>
              </div>
            </div>
          </div>

          {/* CARD DE FREQUÊNCIA DA TURMA */}
          <ClassAttendanceCard
            selectedClassId={currentClassFilter}
            classes={classes}
            students={students}
            onNavigateToClasses={onNavigateToClasses}
            onNavigateToPlanner={onNavigateToPlanner}
          />

          {/* Level Distribution & ODS 4 Card */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Level Distribution Bar Chart */}
            <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-slate-200/90 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    Distribuição dos Níveis na Matriz ATIVA
                  </h3>
                  <p className="text-xs text-slate-500">
                    Mapeamento diagnóstico {activeFilteredClass ? `da ${activeFilteredClass.name}` : 'das turmas'} nos 7 níveis Vygotskianos
                  </p>
                </div>
                <button
                  onClick={onNavigateToClasses}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                >
                  <span>Ver turmas</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-3">
                {LEVEL_ORDER.map((level) => {
                  const count = levelCounts[level] || 0;
                  const percent =
                    displayedStudents.length > 0
                      ? Math.round((count / displayedStudents.length) * 100)
                      : 0;
                  const meta = LEVEL_METADATA[level];

                  return (
                    <div key={level} className="flex items-center gap-3">
                      <div className="w-28 shrink-0">
                        <span className="text-xs font-semibold text-slate-700 block truncate">
                          {level}
                        </span>
                        <span className="text-[10px] text-slate-400 block truncate">
                          {meta?.gradeRange}
                        </span>
                      </div>

                      <div className="flex-1 h-3.5 bg-slate-100 rounded-full overflow-hidden relative">
                        <div
                          className="h-full bg-blue-600 rounded-full transition-all duration-500"
                          style={{ width: `${percent}%` }}
                        />
                      </div>

                      <div className="w-16 text-right shrink-0">
                        <span className="text-xs font-bold text-slate-900">{count}</span>
                        <span className="text-[10px] text-slate-400 ml-1">({percent}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ODS 4 Social Impact */}
            <div className="bg-gradient-to-br from-slate-900 to-indigo-950 text-white rounded-3xl p-6 shadow-md border border-slate-800 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <ODSBadge compact />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-full border border-amber-400/20">
                    Impacto Social
                  </span>
                </div>

                <h3 className="font-extrabold text-lg text-white font-['Outfit'] mb-2">
                  ODS 4: Educação de Qualidade
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  A metodologia ATIVA assegura a equidade através do diagnóstico contínuo com o MAPA, 
                  garantindo que cada criança receba mediação ajustada à sua Zona de Desenvolvimento Proximal.
                </p>

                <div className="mt-4 pt-4 border-t border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Redução ativa de defasagens escolares</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Instrução diferenciada em pequenos grupos</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Acompanhamento formativo por portfólio autêntico</span>
                  </div>
                </div>
              </div>

              <div className="mt-6">
                <button
                  onClick={onNavigateToMethodology}
                  className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Guia Metodológico ATIVA</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}
      {/* Student Activity Modal */}
      {activeActivityModal && (
        <StudentActivityModal
          activity={activeActivityModal}
          student={currentStudent}
          isOpen={isActivityModalOpen}
          onClose={() => setIsActivityModalOpen(false)}
        />
      )}

      {/* Modal de Detalhes do MAPA Agendado e Bloqueado */}
      {lockedNoticeAssessment && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLockedNoticeAssessment(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-5 animate-in fade-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 font-['Outfit']">
                    MAPA Agendado para Data Determinada
                  </h3>
                  <span className="text-[11px] font-bold text-amber-800">
                    Acesso exclusivo no dia estipulado pelo professor
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLockedNoticeAssessment(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 text-amber-950 space-y-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800 block">
                  Data Determinada de Realização:
                </span>
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-5 h-5 text-amber-700" />
                  <span className="text-lg font-black text-slate-900 font-['Outfit']">
                    {formatDateBR(lockedNoticeAssessment.scheduled_date)}
                  </span>
                </div>
                <p className="text-xs text-amber-900/90 leading-relaxed mt-1">
                  Seu professor liberou esta avaliação especificamente para esta data. Antes disso, o sistema bloqueia o início para garantir a sincronicidade e o alinhamento pedagógico.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex justify-between items-center text-slate-600">
                  <span className="font-bold">Avaliação:</span>
                  <span className="font-semibold text-slate-900">{lockedNoticeAssessment.title}</span>
                </div>
                <div className="flex justify-between items-center text-slate-600">
                  <span className="font-bold">Trilha do Conhecimento:</span>
                  <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    {lockedNoticeAssessment.track}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200">
                  <span className="font-bold text-slate-700 block mb-1.5">
                    Competências Aprovadas pelo Professor ({lockedNoticeAssessment.skill_codes.length}):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {lockedNoticeAssessment.skill_codes.map((code) => (
                      <span
                        key={code}
                        className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[11px] flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>{code}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {lockedNoticeAssessment.notes && (
                  <div className="pt-2 border-t border-slate-200 text-slate-600">
                    <span className="font-bold text-slate-700 block mb-0.5">Orientações do Professor:</span>
                    <p className="italic text-slate-600 bg-white p-2 rounded-xl border border-slate-200 text-[11px]">
                      {lockedNoticeAssessment.notes}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setLockedNoticeAssessment(null)}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
