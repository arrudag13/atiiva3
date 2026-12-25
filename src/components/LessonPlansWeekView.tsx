import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  Clock,
  Sparkles,
  BookOpen,
  FileSpreadsheet,
  Users,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Trash2,
  Printer,
  ChevronDown,
  ChevronUp,
  Compass,
  ArrowRight,
  Layers,
  HelpCircle,
  TrendingUp,
  Filter,
  Plus,
  Search,
  ArrowUpDown,
  Eye,
  Target,
  HeartHandshake,
  Tag,
  Archive,
  Inbox,
  Play,
} from 'lucide-react';
import type { ClassRoom, KnowledgeTrack, LessonPlan, LessonMomentActivity, User } from '../types/index.ts';
import { api } from '../services/api.ts';
import { exportLessonPlanToGoogleSheets } from '../services/googleSheetsService.ts';
import { ActivityMediaBar } from './ActivityMediaBar.tsx';
import { PrintableLessonPlan } from './PrintableLessonPlan.tsx';
import { PrintableSheetModal } from './PrintableSheetModal.tsx';
import {
  formatDateBR,
  formatFullDateBR,
  getWeekdayName,
  getWeekdayShort,
  getWeekRangeForDate,
  getTodayDateString,
  isDateToday,
  getCurrentMonthNameBR,
  isDateInPastMonth,
  isDateInCurrentMonth,
  getMonthYearNameBR,
} from '../utils/dateUtils.ts';

interface LessonPlansWeekViewProps {
  currentUser: User | null;
  classes: ClassRoom[];
  onNavigateToPlanner?: () => void;
  onStartClassroomMode?: (plan: LessonPlan) => void;
}

export const LessonPlansWeekView: React.FC<LessonPlansWeekViewProps> = ({
  currentUser,
  classes,
  onNavigateToPlanner,
  onStartClassroomMode,
}) => {
  const [plans, setPlans] = useState<LessonPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'current_month' | 'archived'>('current_month');
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [selectedTrack, setSelectedTrack] = useState<string>('all');
  const [selectedWeek, setSelectedWeek] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);

  // Google Sheets Export States
  const [exportingPlanId, setExportingPlanId] = useState<string | null>(null);
  const [exportSuccessMsg, setExportSuccessMsg] = useState<{ planId: string; url: string } | null>(null);
  const [exportErrorMsg, setExportErrorMsg] = useState<string | null>(null);

  // Modal Detail & Print
  const [activeModalPlan, setActiveModalPlan] = useState<LessonPlan | null>(null);
  const [printModalPlan, setPrintModalPlan] = useState<LessonPlan | null>(null);
  const [printableSheetTarget, setPrintableSheetTarget] = useState<{
    activityId: string;
    activityTitle: string;
    track: KnowledgeTrack;
    initialData?: Record<string, any>;
  } | null>(null);

  const isStudent = (currentUser?.role || '').toUpperCase() === 'ALUNO' || (currentUser?.role || '').toUpperCase() === 'STUDENT';

  const openSheetForMoment = (plan: LessonPlan, momentDetail?: LessonMomentActivity | null) => {
    if (!momentDetail || isStudent) return;
    setPrintableSheetTarget({
      activityId: momentDetail.activity_id || momentDetail.skill_code || plan.target_skills?.[0] || plan.id,
      activityTitle: momentDetail.activity_name || plan.title,
      track: (momentDetail.track || plan.primary_track) as KnowledgeTrack,
      initialData: {
        ID: momentDetail.activity_id || momentDetail.skill_code || plan.id,
        'Nome da Atividade': momentDetail.activity_name || plan.title,
        'Objetivos da Atividade': momentDetail.description || '',
        Materiais: Array.isArray(momentDetail.materials)
          ? momentDetail.materials.join(', ')
          : momentDetail.materials || '',
        'Duração sugerida': momentDetail.duration_minutes || 35,
        track: momentDetail.track || plan.primary_track,
        Competencia: momentDetail.skill_code || plan.target_skills?.[0] || '',
        requiresPrintableSheet: true,
      },
    });
  };

  useEffect(() => {
    loadPlans();
  }, [selectedClassId, selectedTrack]);

  const loadPlans = async () => {
    setLoading(true);
    try {
      const classFilter = selectedClassId === 'all' ? undefined : selectedClassId;
      const trackFilter = selectedTrack === 'all' ? undefined : selectedTrack;
      const data = await api.getLessonPlans(classFilter, trackFilter);
      setPlans(data);
    } catch (err) {
      console.error('Erro ao carregar planos de aulas:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePlan = async (e: React.MouseEvent, planId: string) => {
    e.stopPropagation();
    if (!window.confirm('Deseja realmente excluir este plano de aula da semana?')) return;
    try {
      await api.deleteLessonPlan(planId);
      setPlans((prev) => prev.filter((p) => p.id !== planId));
      if (activeModalPlan?.id === planId) setActiveModalPlan(null);
    } catch (err: any) {
      alert(err.message || 'Erro ao excluir plano de aula.');
    }
  };

  const handleExportToSheets = async (e: React.MouseEvent, plan: LessonPlan) => {
    e.stopPropagation();
    setExportErrorMsg(null);
    setExportSuccessMsg(null);
    setExportingPlanId(plan.id);

    try {
      const result = await exportLessonPlanToGoogleSheets(
        plan,
        undefined,
        currentUser?.email
      );

      const updatedPlan: LessonPlan = {
        ...plan,
        google_sheets_url: result.spreadsheetUrl,
        google_sheets_synced: true,
      };
      await api.saveLessonPlan(updatedPlan);

      setPlans((prev) => prev.map((p) => (p.id === plan.id ? updatedPlan : p)));
      if (activeModalPlan?.id === plan.id) {
        setActiveModalPlan(updatedPlan);
      }
      setExportSuccessMsg({ planId: plan.id, url: result.spreadsheetUrl });
    } catch (err: any) {
      console.error('Erro na exportação para o Google Sheets:', err);
      setExportErrorMsg(err.message || 'Falha ao sincronizar com o Google Sheets.');
    } finally {
      setExportingPlanId(null);
    }
  };

  // Separação dos planos: Mês Atual (ativos) vs Meses Anteriores (arquivados automaticamente)
  const { currentMonthPlans, archivedPlans } = useMemo(() => {
    const current: LessonPlan[] = [];
    const archived: LessonPlan[] = [];

    plans.forEach((p) => {
      // Se a data é de mês anterior (ou explicitamente arquivado), vai para o arquivo automático
      if (isDateInPastMonth(p.date) || p.archived) {
        archived.push({
          ...p,
          archived: true,
          archive_status: 'auto_archived',
        });
      } else {
        current.push({
          ...p,
          archived: false,
          archive_status: 'active',
        });
      }
    });

    return { currentMonthPlans: current, archivedPlans: archived };
  }, [plans]);

  // Base de planos conforme a aba ativa (padrão: sempre o mês atual)
  const basePlans = useMemo(() => {
    return viewMode === 'current_month' ? currentMonthPlans : archivedPlans;
  }, [viewMode, currentMonthPlans, archivedPlans]);

  // Extrai as semanas disponíveis a partir dos planos da aba ativa
  const availableWeeks = useMemo(() => {
    const set = new Set<string>();
    basePlans.forEach((p) => {
      if (p.week_range) set.add(p.week_range);
      else if (p.date) set.add(getWeekRangeForDate(p.date));
    });
    return Array.from(set).sort();
  }, [basePlans]);

  // Lista ordenada e filtrada de planos de aula da semana
  const orderedPlans = useMemo(() => {
    let list = [...basePlans];

    // Filtro por Semana
    if (selectedWeek === 'current') {
      const currentWeekStr = getWeekRangeForDate(getTodayDateString());
      list = list.filter((p) => (p.week_range || getWeekRangeForDate(p.date)) === currentWeekStr);
    } else if (selectedWeek !== 'all') {
      list = list.filter((p) => (p.week_range || getWeekRangeForDate(p.date)) === selectedWeek);
    }

    // Filtro por Data Específica
    if (dateFilter) {
      list = list.filter((p) => p.date === dateFilter);
    }

    // Ordenação estrita por data (ordem cronológica da semana)
    list.sort((a, b) => {
      const dateA = a.date || '';
      const dateB = b.date || '';
      const comp = dateA.localeCompare(dateB);
      return sortOrder === 'asc' ? comp : -comp;
    });

    return list;
  }, [basePlans, selectedWeek, dateFilter, sortOrder]);

  return (
    <div className="space-y-6">
      {/* Header Banner com Mês Atual & Metodologia ATIVA */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-slate-900 font-['Outfit']">
              Planos de Aulas da Semana (Metodologia ATIVA)
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 font-bold border border-blue-200 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              <span>Mês Atual: {getCurrentMonthNameBR()}</span>
            </span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              <span>Máx. 90 min (01:30h)</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-3xl">
            Cronograma pedagógico referente ao <strong>mês atual ({getCurrentMonthNameBR()})</strong>. Planos de aula de meses anteriores são arquivados automaticamente para manter o planejamento mensal limpo e objetivo.
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2 shrink-0 self-start md:self-auto w-full sm:w-auto">
          {!isStudent && onNavigateToPlanner && (
            <button
              onClick={onNavigateToPlanner}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition cursor-pointer w-full sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Planejar Aula no Planejador ZDP</span>
            </button>
          )}

          {/* Botão "Planos Arquivados" diretamente abaixo do botão Planejar Aula */}
          <button
            type="button"
            onClick={() => {
              setViewMode((prev) => (prev === 'current_month' ? 'archived' : 'current_month'));
              setSelectedWeek('all');
              setDateFilter('');
            }}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer w-full sm:w-auto shadow-2xs ${
              viewMode === 'archived'
                ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200/80'
                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
            title={viewMode === 'archived' ? 'Retornar aos planos do mês atual' : 'Visualizar planos arquivados de meses anteriores'}
          >
            <Archive className="w-4 h-4 text-amber-600" />
            <span>
              {viewMode === 'archived'
                ? '← Voltar ao Mês Atual'
                : `Planos Arquivados (${archivedPlans.length})`}
            </span>
          </button>
        </div>
      </div>

      {/* Toast Notification Google Sheets */}
      {exportSuccessMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl text-xs text-emerald-900 font-bold flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>Plano de Aula exportado com sucesso para o Google Sheets!</span>
          </div>
          <a
            href={exportSuccessMsg.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition"
          >
            <span>Abrir Planilha no Google Sheets</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {exportErrorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-300 rounded-2xl text-xs text-rose-900 font-bold flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{exportErrorMsg}</span>
          </div>
          <button
            onClick={() => setExportErrorMsg(null)}
            className="text-xs text-rose-700 underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Banner Informativo quando na visualização de Arquivo Automático */}
      {viewMode === 'archived' && (
        <div className="p-4 bg-amber-50/90 border border-amber-200 rounded-2xl text-xs text-amber-950 flex items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <Archive className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <p className="font-bold text-amber-900">
                Arquivo Automático de Meses Anteriores
              </p>
              <p className="text-[11px] text-amber-800">
                Planos de aula anteriores ao mês vigente ({getCurrentMonthNameBR()}) são preservados e arquivados aqui automaticamente.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setViewMode('current_month');
              setSelectedWeek('all');
              setDateFilter('');
            }}
            className="text-xs font-bold text-amber-900 underline hover:text-amber-700 cursor-pointer shrink-0"
          >
            Voltar ao Mês Atual
          </button>
        </div>
      )}

      {/* Filter & Order Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-black uppercase text-slate-800 tracking-wider">
              {viewMode === 'current_month' ? 'Filtros da Semana (Mês Atual):' : 'Filtros do Arquivo Histórico:'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white text-slate-700 font-bold text-xs transition cursor-pointer shadow-2xs"
              title="Alternar ordem de exibição"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-blue-600" />
              <span>
                {sortOrder === 'asc'
                  ? 'Ordem Cronológica (Seg ➔ Dom)'
                  : 'Mais Recentes Primeiro'}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-1">
          {/* 1. Filtro de Semana */}
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
              Semana Letiva
            </label>
            <select
              value={selectedWeek}
              onChange={(e) => setSelectedWeek(e.target.value)}
              className="w-full text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="all">📅 Todas as Semanas</option>
              <option value="current">📍 Semana Atual (Esta Semana)</option>
              {availableWeeks.map((week) => (
                <option key={week} value={week}>
                  {week}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Filtro de Turma */}
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
              Turma
            </label>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="all">Todas as Turmas</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* 3. Filtro de Trilha */}
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
              Trilha Principal
            </label>
            <select
              value={selectedTrack}
              onChange={(e) => setSelectedTrack(e.target.value)}
              className="w-full text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="all">Todas as Trilhas</option>
              <option value="Leitura">Leitura & Alfabetização</option>
              <option value="Matemática">Matemática</option>
              <option value="Redação">Redação & Escrita</option>
              <option value="Descoberta">Descoberta (Ciências)</option>
              <option value="Habilidades para a Vida">Habilidades para a Vida</option>
              <option value="Inglês">Língua Inglesa</option>
            </select>
          </div>

          {/* 4. Filtro por Data Específica */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">
                Data Específica
              </label>
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="text-[10px] text-blue-600 hover:underline font-bold cursor-pointer"
                >
                  Limpar
                </button>
              )}
            </div>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            />
          </div>
        </div>

        {/* Resumo da listagem ordenada */}
        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100 flex-wrap gap-2">
          <span>
            Mostrando <strong>{orderedPlans.length}</strong> plano(s) de aula {viewMode === 'current_month' ? `do mês atual (${getCurrentMonthNameBR()})` : 'do arquivo histórico'} por ordem{' '}
            <strong>{sortOrder === 'asc' ? 'cronológica da semana' : 'decrescente'}</strong>.
          </span>
          <span className="text-blue-600 font-semibold">
            Dica: Clique no plano de aula para visualizar a ficha pedagógica detalhada completa.
          </span>
        </div>
      </div>

      {/* Plans List */}
      {loading ? (
        <div className="bg-white p-12 rounded-3xl border border-slate-200 text-center text-slate-400 text-xs">
          Carregando planos de aulas...
        </div>
      ) : orderedPlans.length === 0 ? (
        <div className="bg-white p-12 rounded-3xl border border-slate-200 text-center space-y-3">
          {viewMode === 'current_month' ? (
            <Calendar className="w-10 h-10 text-slate-300 mx-auto" />
          ) : (
            <Archive className="w-10 h-10 text-amber-300 mx-auto" />
          )}
          <p className="text-sm font-bold text-slate-700">
            {viewMode === 'current_month'
              ? `Nenhum plano de aula encontrado para o mês atual (${getCurrentMonthNameBR()}).`
              : 'Nenhum plano de aula arquivado de meses anteriores com os filtros selecionados.'}
          </p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {viewMode === 'current_month'
              ? 'Acesse o Planejador ZDP para selecionar a data desejada deste mês e estruturar os 4 momentos da aula.'
              : 'Os planos de aula de meses anteriores são arquivados automaticamente quando o mês correspondente se encerra.'}
          </p>
          {viewMode === 'current_month' && !isStudent && onNavigateToPlanner && (
            <button
              onClick={onNavigateToPlanner}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              <span>Abrir Planejador ZDP</span>
            </button>
          )}
          {viewMode === 'archived' && (
            <button
              onClick={() => {
                setViewMode('current_month');
                setSelectedWeek('all');
                setDateFilter('');
              }}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              <span>Ver Planos do Mês Atual ({getCurrentMonthNameBR()})</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {orderedPlans.map((plan, index) => {
            const isExpanded = expandedPlanId === plan.id;
            const isWithinLimit = plan.total_duration_minutes <= 90;
            const weekday = plan.date ? getWeekdayName(plan.date) : '';
            const isToday = plan.date ? isDateToday(plan.date) : false;

            return (
              <div
                key={plan.id}
                onClick={() => setActiveModalPlan(plan)}
                className={`bg-white rounded-3xl border transition duration-200 shadow-xs overflow-hidden cursor-pointer hover:border-blue-400 hover:shadow-md ${
                  isToday ? 'border-blue-300 ring-2 ring-blue-100' : 'border-slate-200/90'
                }`}
              >
                {/* Plan Card Header - Disposição compacta horizontal até o final do card */}
                <div className={`p-3 sm:px-4 sm:py-3 ${isExpanded ? 'border-b border-slate-100' : ''}`}>
                  <div className="flex items-center justify-between gap-3 flex-wrap lg:flex-nowrap">
                    {/* Componentes um ao lado do outro até o final do card (sem barra de rolagem) */}
                    <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap min-w-0 flex-1">
                      {/* Ordem cronológica da semana */}
                      <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-slate-900 text-white shrink-0 shadow-2xs">
                        #{index + 1}
                      </span>

                      {/* Dia da Semana & Data */}
                      {plan.date && (
                        <span
                          className={`font-bold text-xs px-2.5 py-0.5 rounded-md shrink-0 inline-flex items-center gap-1.5 border ${
                            isToday
                              ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                              : 'bg-blue-50 text-blue-900 border-blue-200'
                          }`}
                        >
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {weekday ? `${weekday}, ` : ''}
                            {formatDateBR(plan.date)}
                            {isToday ? ' (Hoje)' : ''}
                          </span>
                        </span>
                      )}

                      {/* Badge de Arquivado Automaticamente (Meses Anteriores) */}
                      {(plan.archived || isDateInPastMonth(plan.date)) && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 text-[11px] shrink-0 font-semibold inline-flex items-center gap-1 shadow-2xs">
                          <Archive className="w-3 h-3 text-amber-600 shrink-0" />
                          <span>Arquivado ({getMonthYearNameBR(plan.date)})</span>
                        </span>
                      )}

                      {/* Título Principal do Plano */}
                      <h3 className="text-xs sm:text-sm font-bold text-slate-900 font-['Outfit'] hover:text-blue-700 transition truncate shrink-0 max-w-xs">
                        {plan.title}
                      </h3>

                      {/* Laboratório Prático (nome da trilha) */}
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200/80 text-[11px] shrink-0 font-medium">
                        Laboratório prático: <strong className="text-blue-900">{plan.primary_track}</strong>
                      </span>

                      {/* Duração */}
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 inline-flex items-center gap-1 border ${
                          isWithinLimit
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}
                      >
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{plan.total_duration_minutes} min (01:30h)</span>
                      </span>

                      {/* Total de Alunos Selecionados */}
                      <span className="px-2 py-0.5 rounded-md bg-slate-50 text-slate-700 border border-slate-200 text-[11px] shrink-0 font-medium inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>Total de alunos selecionados: <strong>{plan.target_student_names?.length || 0} alunos</strong></span>
                      </span>

                      {/* Competências Trabalhadas */}
                      {plan.target_skills && plan.target_skills.length > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200/80 text-[11px] shrink-0 font-medium">
                          Competências: <strong className="text-indigo-900">{plan.target_skills.join(', ')}</strong>
                        </span>
                      )}
                    </div>

                    {/* Ações Compactas Alinhadas à Direita */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1.5 shrink-0 ml-auto lg:ml-0"
                    >
                      {/* Gatilho Principal: Modo Sala de Aula */}
                      {!isStudent && onStartClassroomMode && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onStartClassroomMode(plan);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition cursor-pointer shadow-xs whitespace-nowrap"
                          title="Abrir este plano em tela cheia no Modo Sala de Aula com cronômetro e check-in ZDP"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Iniciar Aula</span>
                        </button>
                      )}

                      {/* Botão de Destaque: Ver Plano Detalhado */}
                      <button
                        type="button"
                        onClick={() => setActiveModalPlan(plan)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer shadow-xs whitespace-nowrap"
                        title="Ver o plano detalhado completo criado pelo professor"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Ver Plano Detalhado</span>
                      </button>

                      {/* Botão Imprimir Multi-Página */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPrintModalPlan(plan);
                        }}
                        className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 bg-white transition cursor-pointer"
                        title="Imprimir / Salvar PDF completo dos 4 Momentos"
                        aria-label="Imprimir Plano de Aula"
                      >
                        <Printer className="w-4 h-4" />
                      </button>

                      {/* Botão Excluir Plano de Aula */}
                      {!isStudent && (
                        <button
                          type="button"
                          onClick={(e) => handleDeletePlan(e, plan.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition cursor-pointer"
                          title="Excluir Plano de Aula"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}

                      {/* Toggle Expand Inline */}
                      <button
                        type="button"
                        onClick={() => setExpandedPlanId(isExpanded ? null : plan.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer border border-slate-200"
                        title={isExpanded ? 'Recolher pré-visualização' : 'Expandir 4 momentos da aula'}
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Expanded 4 Moments Breakdown Inline */}
                {isExpanded && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="p-5 sm:p-6 bg-slate-50/50 space-y-4 border-t border-slate-100"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase text-slate-700 tracking-wider flex items-center gap-2">
                        <Compass className="w-4 h-4 text-blue-600" />
                        <span>Estrutura dos 4 Momentos da Aula (Tempo Total: {plan.total_duration_minutes} min)</span>
                      </span>
                      {plan.google_sheets_url && (
                        <a
                          href={plan.google_sheets_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-bold text-emerald-700 hover:underline inline-flex items-center gap-1"
                        >
                          <span>Ver no Google Sheets</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Momento 1 */}
                      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-slate-900 flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-slate-900 text-white flex items-center justify-center text-xs font-black shadow-2xs">
                              1
                            </span>
                            <span>{plan.moments?.moment1?.moment_name || 'Momento 1: Preparação do Ambiente e Acolhimento'}</span>
                          </span>
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
                            {plan.moments?.moment1?.duration_minutes} min
                          </span>
                        </div>

                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Atividade:</span>
                          <h4 className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5">
                            {plan.moments?.moment1?.activity_name}
                          </h4>
                        </div>

                        <div className="space-y-1 bg-slate-50/70 p-3 rounded-xl border border-slate-200/70">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
                            Descrição Completa da Atividade:
                          </span>
                          <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                            {plan.moments?.moment1?.description}
                          </p>
                        </div>

                        {/* Materiais Momento 1 */}
                        {plan.moments?.moment1?.materials && (
                          <div className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                            <strong className="text-slate-900">📦 Materiais Necessários: </strong>
                            <span>
                              {Array.isArray(plan.moments.moment1.materials)
                                ? plan.moments.moment1.materials.join(', ')
                                : String(plan.moments.moment1.materials)}
                            </span>
                          </div>
                        )}

                        {/* Passo a Passo Momento 1 */}
                        {plan.moments?.moment1?.step_by_step && plan.moments.moment1.step_by_step.length > 0 && (
                          <div className="pt-2 border-t border-slate-100 space-y-1.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-700 block">
                              Passo a Passo / Mediação Docente Completa:
                            </span>
                            <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700">
                              {plan.moments.moment1.step_by_step.map((step, idx) => (
                                <li key={idx} className="leading-relaxed pl-1">{step}</li>
                              ))}
                            </ol>
                          </div>
                        )}

                        <ActivityMediaBar
                          mediaResources={plan.moments?.moment1?.media_resources}
                          links={plan.moments?.moment1?.links}
                          extraTexts={[
                            plan.moments?.moment1?.description,
                            Array.isArray(plan.moments?.moment1?.materials)
                              ? plan.moments.moment1.materials.join(', ')
                              : String(plan.moments?.moment1?.materials || ''),
                          ]}
                          isStudent={isStudent}
                          compact
                          contextTitle={plan.moments?.moment1?.activity_name || plan.title}
                        />
                      </div>

                      {/* Momento 2 */}
                      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-blue-200 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-blue-950 flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-black shadow-2xs">
                              2
                            </span>
                            <span>{plan.moments?.moment2?.moment_name || 'Momento 2: Acolhimento e Engajamento (Life Skills)'}</span>
                          </span>
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-850 border border-blue-200">
                            {plan.moments?.moment2?.duration_minutes} min
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">Atividade:</span>
                            <h4 className="text-xs sm:text-sm font-bold text-blue-950 mt-0.5">
                              {plan.moments?.moment2?.activity_name}
                            </h4>
                          </div>
                          {plan.moments?.moment2?.skill_code && (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs">
                              Foco: {plan.moments.moment2.skill_code}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1 bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-800 block">
                            Descrição Completa da Atividade:
                          </span>
                          <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                            {plan.moments?.moment2?.description}
                          </p>
                        </div>

                        {/* Materiais Momento 2 */}
                        {plan.moments?.moment2?.materials && (
                          <div className="text-xs text-slate-700 bg-blue-50/40 p-2.5 rounded-xl border border-blue-100">
                            <strong className="text-blue-950">📦 Materiais Necessários: </strong>
                            <span>
                              {Array.isArray(plan.moments.moment2.materials)
                                ? plan.moments.moment2.materials.join(', ')
                                : String(plan.moments.moment2.materials)}
                            </span>
                          </div>
                        )}

                        {/* Passo a Passo Momento 2 */}
                        {plan.moments?.moment2?.step_by_step && plan.moments.moment2.step_by_step.length > 0 && (
                          <div className="pt-2 border-t border-blue-100 space-y-1.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-800 block">
                              Passo a Passo / Mediação Docente Completa:
                            </span>
                            <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700">
                              {plan.moments.moment2.step_by_step.map((step, idx) => (
                                <li key={idx} className="leading-relaxed pl-1">{step}</li>
                              ))}
                            </ol>
                          </div>
                        )}

                        <ActivityMediaBar
                          mediaResources={plan.moments?.moment2?.media_resources}
                          links={plan.moments?.moment2?.links}
                          extraTexts={[
                            plan.moments?.moment2?.description,
                            Array.isArray(plan.moments?.moment2?.materials)
                              ? plan.moments.moment2.materials.join(', ')
                              : String(plan.moments?.moment2?.materials || ''),
                          ]}
                          requiresPrintableSheet={Boolean(plan.moments?.moment2?.requires_printable_sheet)}
                          isStudent={isStudent}
                          compact
                          contextTitle={plan.moments?.moment2?.activity_name || plan.title}
                          onOpenPrintableSheet={() =>
                            openSheetForMoment(plan, plan.moments?.moment2)
                          }
                        />
                      </div>

                      {/* Momento 3 */}
                      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-indigo-200 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-indigo-950 flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-xs font-black shadow-2xs">
                              3
                            </span>
                            <span>{plan.moments?.moment3?.moment_name || 'Momento 3: Laboratório Prático & Concreto (ZDP)'}</span>
                          </span>
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-900 border border-indigo-200">
                            {plan.moments?.moment3?.duration_minutes} min • ZDP Focal
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 block">Atividade:</span>
                            <h4 className="text-xs sm:text-sm font-bold text-indigo-950 mt-0.5">
                              {plan.moments?.moment3?.activity_name}
                            </h4>
                          </div>
                          {plan.moments?.moment3?.skill_code && (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-md bg-indigo-100 text-indigo-900 border border-indigo-200 shadow-2xs">
                              Competência: {plan.moments.moment3.skill_code}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1 bg-indigo-50/50 p-3 rounded-xl border border-indigo-100">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-800 block">
                            Descrição Completa da Atividade:
                          </span>
                          <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                            {plan.moments?.moment3?.description}
                          </p>
                        </div>

                        {/* Diferenciação Vygotskiana: Scaffolding e Desafio */}
                        {(plan.moments?.moment3?.scaffolding || plan.moments?.moment3?.challenge) && (
                          <div className="pt-2 border-t border-indigo-100 space-y-2 text-xs">
                            {plan.moments?.moment3?.scaffolding && (
                              <div className="text-amber-950 bg-amber-50/90 p-3 rounded-xl border border-amber-200 leading-relaxed">
                                <strong className="font-bold text-amber-900 block text-[11px] uppercase tracking-wider mb-0.5">
                                  🛡️ Apoio na ZDP Proximal (Scaffolding):
                                </strong>
                                <span>{plan.moments.moment3.scaffolding}</span>
                              </div>
                            )}
                            {plan.moments?.moment3?.challenge && (
                              <div className="text-blue-950 bg-blue-50/90 p-3 rounded-xl border border-blue-200 leading-relaxed">
                                <strong className="font-bold text-blue-900 block text-[11px] uppercase tracking-wider mb-0.5">
                                  🚀 Desafio e Extensão Cognitiva:
                                </strong>
                                <span>{plan.moments.moment3.challenge}</span>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Materiais Momento 3 */}
                        {plan.moments?.moment3?.materials && (
                          <div className="text-xs text-slate-700 bg-indigo-50/40 p-2.5 rounded-xl border border-indigo-100">
                            <strong className="text-indigo-950">📦 Materiais Necessários: </strong>
                            <span>
                              {Array.isArray(plan.moments.moment3.materials)
                                ? plan.moments.moment3.materials.join(', ')
                                : String(plan.moments.moment3.materials)}
                            </span>
                          </div>
                        )}

                        {/* Passo a Passo Momento 3 */}
                        {plan.moments?.moment3?.step_by_step && plan.moments.moment3.step_by_step.length > 0 && (
                          <div className="pt-2 border-t border-indigo-100 space-y-1.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-800 block">
                              Passo a Passo / Mediação Docente Completa:
                            </span>
                            <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700">
                              {plan.moments.moment3.step_by_step.map((step, idx) => (
                                <li key={idx} className="leading-relaxed pl-1">{step}</li>
                              ))}
                            </ol>
                          </div>
                        )}

                        <ActivityMediaBar
                          mediaResources={plan.moments?.moment3?.media_resources}
                          links={plan.moments?.moment3?.links}
                          extraTexts={[
                            plan.moments?.moment3?.description,
                            Array.isArray(plan.moments?.moment3?.materials)
                              ? plan.moments.moment3.materials.join(', ')
                              : String(plan.moments?.moment3?.materials || ''),
                          ]}
                          requiresPrintableSheet={Boolean(plan.moments?.moment3?.requires_printable_sheet)}
                          isStudent={isStudent}
                          compact
                          contextTitle={plan.moments?.moment3?.activity_name || plan.title}
                          onOpenPrintableSheet={() =>
                            openSheetForMoment(plan, plan.moments?.moment3)
                          }
                        />
                      </div>

                      {/* Momento 4 */}
                      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-emerald-200 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-emerald-950 flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center text-xs font-black shadow-2xs">
                              4
                            </span>
                            <span>{plan.moments?.moment4?.moment_name || 'Momento 4: Revisão, Sistematização e Registro'}</span>
                          </span>
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200">
                            {plan.moments?.moment4?.duration_minutes} min
                          </span>
                        </div>

                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 block">Atividade:</span>
                          <h4 className="text-xs sm:text-sm font-bold text-emerald-950 mt-0.5">
                            {plan.moments?.moment4?.activity_name}
                          </h4>
                        </div>

                        <div className="space-y-1 bg-emerald-50/50 p-3 rounded-xl border border-emerald-100">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
                            Descrição Completa da Atividade:
                          </span>
                          <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                            {plan.moments?.moment4?.description}
                          </p>
                        </div>

                        {/* Materiais Momento 4 */}
                        {plan.moments?.moment4?.materials && (
                          <div className="text-xs text-slate-700 bg-emerald-50/40 p-2.5 rounded-xl border border-emerald-100">
                            <strong className="text-emerald-950">📦 Materiais Necessários: </strong>
                            <span>
                              {Array.isArray(plan.moments.moment4.materials)
                                ? plan.moments.moment4.materials.join(', ')
                                : String(plan.moments.moment4.materials)}
                            </span>
                          </div>
                        )}

                        {/* Passo a Passo Momento 4 */}
                        {plan.moments?.moment4?.step_by_step && plan.moments.moment4.step_by_step.length > 0 && (
                          <div className="pt-2 border-t border-emerald-100 space-y-1.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
                              Passo a Passo / Mediação Docente Completa:
                            </span>
                            <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700">
                              {plan.moments.moment4.step_by_step.map((step, idx) => (
                                <li key={idx} className="leading-relaxed pl-1">{step}</li>
                              ))}
                            </ol>
                          </div>
                        )}

                        <ActivityMediaBar
                          mediaResources={plan.moments?.moment4?.media_resources}
                          links={plan.moments?.moment4?.links}
                          extraTexts={[
                            plan.moments?.moment4?.description,
                            Array.isArray(plan.moments?.moment4?.materials)
                              ? plan.moments.moment4.materials.join(', ')
                              : String(plan.moments?.moment4?.materials || ''),
                          ]}
                          requiresPrintableSheet={Boolean(plan.moments?.moment4?.requires_printable_sheet)}
                          isStudent={isStudent}
                          compact
                          contextTitle={plan.moments?.moment4?.activity_name || plan.title}
                          onOpenPrintableSheet={() =>
                            openSheetForMoment(plan, plan.moments?.moment4)
                          }
                        />
                      </div>
                    </div>

                    {plan.general_notes && (
                      <div className="p-3 bg-white rounded-xl border border-slate-200 text-xs text-slate-600">
                        <strong className="text-slate-800 block text-[11px] mb-0.5">Observações Gerais:</strong>
                        {plan.general_notes}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL FICHA COMPLETA DO PLANO DETALHADO (ABERTA AO CLICAR EM QUALQUER PLANO) */}
      {/* ========================================================================= */}
      {activeModalPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-3xl max-h-[92vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50/70">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 bg-blue-100 px-2.5 py-0.5 rounded-full">
                    Plano de Aula Detalhado da Semana
                  </span>
                  {activeModalPlan.date && (
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-blue-600" />
                      <span>{formatFullDateBR(activeModalPlan.date)}</span>
                    </span>
                  )}
                  {(activeModalPlan.archived || isDateInPastMonth(activeModalPlan.date)) && (
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 bg-amber-100 border border-amber-300 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                      <Archive className="w-3 h-3 text-amber-600" />
                      <span>Arquivado Automaticamente ({getMonthYearNameBR(activeModalPlan.date)})</span>
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-slate-900 font-['Outfit']">
                  {activeModalPlan.title}
                </h3>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPrintModalPlan(activeModalPlan)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer shadow-2xs"
                  title="Imprimir ficha completa de aula em múltiplas páginas A4"
                >
                  <Printer className="w-4 h-4 text-slate-500" />
                  <span className="hidden sm:inline">Imprimir / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModalPlan(null)}
                  className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer"
                  title="Fechar"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-700">
              {/* Meta Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-blue-50/40 p-4 rounded-2xl border border-blue-200/80">
                <div>
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Turma</span>
                  <span className="font-bold text-slate-900">{activeModalPlan.class_name}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Duração Total</span>
                  <span className="font-bold text-emerald-700">
                    {activeModalPlan.total_duration_minutes} min (Máx. 90 min)
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Laboratório Prático</span>
                  <span className="font-bold text-blue-700">{activeModalPlan.primary_track}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Semana Letiva</span>
                  <span className="font-bold text-slate-900">
                    {activeModalPlan.week_range || getWeekRangeForDate(activeModalPlan.date)}
                  </span>
                </div>
              </div>

              {/* Informações de Alunos e Competências Foco */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Alunos Foco */}
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center gap-1.5 text-slate-900 font-bold text-xs">
                    <Users className="w-4 h-4 text-blue-600" />
                    <span>Total de Alunos Selecionados ({activeModalPlan.target_student_names?.length || 0})</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeModalPlan.target_student_names && activeModalPlan.target_student_names.length > 0 ? (
                      activeModalPlan.target_student_names.map((name, i) => (
                        <span
                          key={i}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-medium text-slate-800 text-[11px]"
                        >
                          {name}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-400 text-xs">Turma completa</span>
                    )}
                  </div>
                </div>

                {/* Competências Alvo */}
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center gap-1.5 text-slate-900 font-bold text-xs">
                    <Target className="w-4 h-4 text-indigo-600" />
                    <span>Competências Trabalhadas</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeModalPlan.target_skills && activeModalPlan.target_skills.length > 0 ? (
                      activeModalPlan.target_skills.map((skill, i) => (
                        <span
                          key={i}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 font-bold text-indigo-800 text-[11px]"
                        >
                          {skill}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-400 text-xs">H1 (Habilidades para a Vida)</span>
                    )}
                  </div>
                </div>
              </div>

              {/* 4 Moments Detailed Breakdown */}
              <div className="space-y-4">
                <h4 className="font-black text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Compass className="w-4 h-4 text-blue-600" />
                  <span>Desenvolvimento dos 4 Momentos da Metodologia ATIVA</span>
                </h4>

                <div className="space-y-3">
                  {/* Momento 1 */}
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-slate-900 text-xs flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-800 flex items-center justify-center text-xs">
                          1
                        </span>
                        <span>
                          {activeModalPlan.moments?.moment1?.moment_name || 'Momento 1: Preparação do Ambiente e Materiais'}
                        </span>
                      </span>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-800">
                        {activeModalPlan.moments?.moment1?.duration_minutes} min
                      </span>
                    </div>
                    <div className="font-bold text-slate-900 text-xs">
                      {activeModalPlan.moments?.moment1?.activity_name}
                    </div>
                    <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                      {activeModalPlan.moments?.moment1?.description}
                    </p>
                    {activeModalPlan.moments?.moment1?.materials && (
                      <div className="text-[11px] text-slate-600 bg-white p-2 rounded-xl border border-slate-200">
                        <strong>📦 Materiais: </strong>
                        {Array.isArray(activeModalPlan.moments.moment1.materials)
                          ? activeModalPlan.moments.moment1.materials.join(', ')
                          : String(activeModalPlan.moments.moment1.materials)}
                      </div>
                    )}
                    {/* Passo a Passo Momento 1 */}
                    {activeModalPlan.moments?.moment1?.step_by_step && activeModalPlan.moments.moment1.step_by_step.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 space-y-1">
                        <span className="text-[10px] font-bold uppercase text-slate-600 block">
                          Passo a Passo / Mediação:
                        </span>
                        <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700">
                          {activeModalPlan.moments.moment1.step_by_step.map((step, idx) => (
                            <li key={idx} className="leading-relaxed">{step}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                    <ActivityMediaBar
                      mediaResources={activeModalPlan.moments?.moment1?.media_resources}
                      links={activeModalPlan.moments?.moment1?.links}
                      extraTexts={[
                        activeModalPlan.moments?.moment1?.description,
                        Array.isArray(activeModalPlan.moments?.moment1?.materials)
                          ? activeModalPlan.moments.moment1.materials.join(', ')
                          : String(activeModalPlan.moments?.moment1?.materials || ''),
                      ]}
                      isStudent={isStudent}
                      compact
                      contextTitle={activeModalPlan.moments?.moment1?.activity_name || activeModalPlan.title}
                    />
                  </div>

                  {/* Momento 2 */}
                  <div className="p-4 bg-blue-50/50 rounded-2xl border border-blue-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-blue-950 text-xs flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs">
                          2
                        </span>
                        <span>
                          {activeModalPlan.moments?.moment2?.moment_name || 'Momento 2: Acolhimento e Engajamento (Life Skills)'}
                        </span>
                      </span>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-200 text-blue-900">
                        {activeModalPlan.moments?.moment2?.duration_minutes} min
                      </span>
                    </div>
                    <div className="font-bold text-blue-950 text-xs">
                      {activeModalPlan.moments?.moment2?.activity_name}
                      {activeModalPlan.moments?.moment2?.skill_code && (
                        <span className="ml-2 font-normal text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200 text-[10px]">
                          Foco: {activeModalPlan.moments.moment2.skill_code}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                      {activeModalPlan.moments?.moment2?.description}
                    </p>
                    {activeModalPlan.moments?.moment2?.materials && (
                      <div className="text-[11px] text-slate-600 bg-white p-2 rounded-xl border border-slate-200">
                        <strong>📦 Materiais: </strong>
                        {Array.isArray(activeModalPlan.moments.moment2.materials)
                          ? activeModalPlan.moments.moment2.materials.join(', ')
                          : String(activeModalPlan.moments.moment2.materials)}
                      </div>
                    )}
                    {/* Passo a Passo Momento 2 */}
                    {activeModalPlan.moments?.moment2?.step_by_step && activeModalPlan.moments.moment2.step_by_step.length > 0 && (
                      <div className="pt-2 border-t border-blue-200 space-y-1">
                        <span className="text-[10px] font-bold uppercase text-blue-800 block">
                          Passo a Passo / Mediação:
                        </span>
                        <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700">
                          {activeModalPlan.moments.moment2.step_by_step.map((step, idx) => (
                            <li key={idx} className="leading-relaxed">{step}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                    <ActivityMediaBar
                      mediaResources={activeModalPlan.moments?.moment2?.media_resources}
                      links={activeModalPlan.moments?.moment2?.links}
                      extraTexts={[
                        activeModalPlan.moments?.moment2?.description,
                        Array.isArray(activeModalPlan.moments?.moment2?.materials)
                          ? activeModalPlan.moments.moment2.materials.join(', ')
                          : String(activeModalPlan.moments?.moment2?.materials || ''),
                      ]}
                      requiresPrintableSheet={Boolean(activeModalPlan.moments?.moment2?.requires_printable_sheet)}
                      isStudent={isStudent}
                      compact
                      contextTitle={activeModalPlan.moments?.moment2?.activity_name || activeModalPlan.title}
                      onOpenPrintableSheet={() =>
                        openSheetForMoment(activeModalPlan, activeModalPlan.moments?.moment2)
                      }
                    />
                  </div>

                  {/* Momento 3 */}
                  <div className="p-4 bg-indigo-50/50 rounded-2xl border border-indigo-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-indigo-950 text-xs flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs">
                          3
                        </span>
                        <span>
                          {activeModalPlan.moments?.moment3?.moment_name || 'Momento 3: Laboratório Prático & Concreto'}
                        </span>
                      </span>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-200 text-indigo-900">
                        {activeModalPlan.moments?.moment3?.duration_minutes} min • ZDP Focal
                      </span>
                    </div>
                    <div className="font-bold text-indigo-950 text-xs">
                      {activeModalPlan.moments?.moment3?.activity_name}
                      {activeModalPlan.moments?.moment3?.skill_code && (
                        <span className="ml-2 font-normal text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-md text-[10px]">
                          Competência: {activeModalPlan.moments.moment3.skill_code}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                      {activeModalPlan.moments?.moment3?.description}
                    </p>

                    {/* Scaffolding e Desafio */}
                    {(activeModalPlan.moments?.moment3?.scaffolding || activeModalPlan.moments?.moment3?.challenge) && (
                      <div className="pt-2 border-t border-indigo-100 space-y-1.5 text-[11px]">
                        {activeModalPlan.moments?.moment3?.scaffolding && (
                          <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200/80 text-amber-900">
                            <strong>Apoio (ZDP Proximal): </strong>
                            {activeModalPlan.moments.moment3.scaffolding}
                          </div>
                        )}
                        {activeModalPlan.moments?.moment3?.challenge && (
                          <div className="p-2.5 bg-blue-50 rounded-xl border border-blue-200/80 text-blue-900">
                            <strong>Desafio (Extensão Cognitiva): </strong>
                            {activeModalPlan.moments.moment3.challenge}
                          </div>
                        )}
                      </div>
                    )}

                    {activeModalPlan.moments?.moment3?.materials && (
                      <div className="text-[11px] text-slate-600 bg-white p-2 rounded-xl border border-slate-200">
                        <strong>📦 Materiais: </strong>
                        {Array.isArray(activeModalPlan.moments.moment3.materials)
                          ? activeModalPlan.moments.moment3.materials.join(', ')
                          : String(activeModalPlan.moments.moment3.materials)}
                      </div>
                    )}
                    {/* Passo a Passo Momento 3 */}
                    {activeModalPlan.moments?.moment3?.step_by_step && activeModalPlan.moments.moment3.step_by_step.length > 0 && (
                      <div className="pt-2 border-t border-indigo-200 space-y-1">
                        <span className="text-[10px] font-bold uppercase text-indigo-800 block">
                          Passo a Passo / Mediação:
                        </span>
                        <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700">
                          {activeModalPlan.moments.moment3.step_by_step.map((step, idx) => (
                            <li key={idx} className="leading-relaxed">{step}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                    <ActivityMediaBar
                      mediaResources={activeModalPlan.moments?.moment3?.media_resources}
                      links={activeModalPlan.moments?.moment3?.links}
                      extraTexts={[
                        activeModalPlan.moments?.moment3?.description,
                        Array.isArray(activeModalPlan.moments?.moment3?.materials)
                          ? activeModalPlan.moments.moment3.materials.join(', ')
                          : String(activeModalPlan.moments?.moment3?.materials || ''),
                      ]}
                      requiresPrintableSheet={Boolean(activeModalPlan.moments?.moment3?.requires_printable_sheet)}
                      isStudent={isStudent}
                      compact
                      contextTitle={activeModalPlan.moments?.moment3?.activity_name || activeModalPlan.title}
                      onOpenPrintableSheet={() =>
                        openSheetForMoment(activeModalPlan, activeModalPlan.moments?.moment3)
                      }
                    />
                  </div>

                  {/* Momento 4 */}
                  <div className="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-emerald-950 text-xs flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs">
                          4
                        </span>
                        <span>
                          {activeModalPlan.moments?.moment4?.moment_name || 'Momento 4: Revisão e Sistematização Coletiva'}
                        </span>
                      </span>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-200 text-emerald-900">
                        {activeModalPlan.moments?.moment4?.duration_minutes} min
                      </span>
                    </div>
                    <div className="font-bold text-emerald-950 text-xs">
                      {activeModalPlan.moments?.moment4?.activity_name}
                    </div>
                    <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                      {activeModalPlan.moments?.moment4?.description}
                    </p>
                    {activeModalPlan.moments?.moment4?.materials && (
                      <div className="text-[11px] text-slate-600 bg-white p-2 rounded-xl border border-slate-200">
                        <strong>📦 Materiais: </strong>
                        {Array.isArray(activeModalPlan.moments.moment4.materials)
                          ? activeModalPlan.moments.moment4.materials.join(', ')
                          : String(activeModalPlan.moments.moment4.materials)}
                      </div>
                    )}
                    {/* Passo a Passo Momento 4 */}
                    {activeModalPlan.moments?.moment4?.step_by_step && activeModalPlan.moments.moment4.step_by_step.length > 0 && (
                      <div className="pt-2 border-t border-emerald-200 space-y-1">
                        <span className="text-[10px] font-bold uppercase text-emerald-800 block">
                          Passo a Passo / Mediação:
                        </span>
                        <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700">
                          {activeModalPlan.moments.moment4.step_by_step.map((step, idx) => (
                            <li key={idx} className="leading-relaxed">{step}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                    <ActivityMediaBar
                      mediaResources={activeModalPlan.moments?.moment4?.media_resources}
                      links={activeModalPlan.moments?.moment4?.links}
                      extraTexts={[
                        activeModalPlan.moments?.moment4?.description,
                        Array.isArray(activeModalPlan.moments?.moment4?.materials)
                          ? activeModalPlan.moments.moment4.materials.join(', ')
                          : String(activeModalPlan.moments?.moment4?.materials || ''),
                      ]}
                      requiresPrintableSheet={Boolean(activeModalPlan.moments?.moment4?.requires_printable_sheet)}
                      isStudent={isStudent}
                      compact
                      contextTitle={activeModalPlan.moments?.moment4?.activity_name || activeModalPlan.title}
                      onOpenPrintableSheet={() =>
                        openSheetForMoment(activeModalPlan, activeModalPlan.moments?.moment4)
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Observações Gerais */}
              {activeModalPlan.general_notes && (
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700">
                  <strong className="text-slate-900 block text-[11px] mb-1">Observações Gerais do Educador:</strong>
                  <p className="leading-relaxed">{activeModalPlan.general_notes}</p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => handleExportToSheets(e, activeModalPlan)}
                  disabled={exportingPlanId === activeModalPlan.id}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition cursor-pointer shadow-xs disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>
                    {exportingPlanId === activeModalPlan.id ? 'Exportando...' : 'Exportar para Google Sheets'}
                  </span>
                </button>

                {activeModalPlan.google_sheets_url && (
                  <a
                    href={activeModalPlan.google_sheets_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-50 transition"
                  >
                    <span>Abrir Planilha</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isStudent && onStartClassroomMode && (
                  <button
                    type="button"
                    onClick={() => {
                      const planToRun = activeModalPlan;
                      setActiveModalPlan(null);
                      onStartClassroomMode(planToRun);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl transition cursor-pointer shadow-xs whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Iniciar Aula</span>
                  </button>
                )}
                {!isStudent && onNavigateToPlanner && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModalPlan(null);
                      onNavigateToPlanner();
                    }}
                    className="px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-xl border border-blue-200 transition cursor-pointer"
                  >
                    Editar / Novo no Planejador
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveModalPlan(null)}
                  className="px-5 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl hover:bg-slate-800 transition cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Portal de Impressão Multi-Página do Plano de Aula */}
      <PrintableLessonPlan
        isOpen={Boolean(printModalPlan)}
        onClose={() => setPrintModalPlan(null)}
        plan={
          printModalPlan
            ? {
                title: printModalPlan.title,
                date: printModalPlan.date,
                class_name: printModalPlan.class_name,
                teacher_name: printModalPlan.teacher_name,
                total_duration_minutes: printModalPlan.total_duration_minutes,
                primary_track: printModalPlan.primary_track,
                target_skills: printModalPlan.target_skills,
                target_student_names: printModalPlan.target_student_names,
                general_notes: printModalPlan.general_notes,
                moments: printModalPlan.moments,
              }
            : null
        }
      />

      {/* Folha Imprimível A4 para Atividades dos Momentos */}
      {printableSheetTarget && !isStudent && (
        <PrintableSheetModal
          isOpen={true}
          onClose={() => setPrintableSheetTarget(null)}
          activityId={printableSheetTarget.activityId}
          activityTitle={printableSheetTarget.activityTitle}
          track={printableSheetTarget.track}
          initialActivityData={printableSheetTarget.initialData}
          currentUser={currentUser}
        />
      )}
    </div>
  );
};
