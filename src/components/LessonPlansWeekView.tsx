import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import type { ClassRoom, LessonPlan, User } from '../types/index.ts';
import { api } from '../services/api.ts';
import { exportLessonPlanToGoogleSheets } from '../services/googleSheetsService.ts';
import { getCachedGoogleAccessToken } from '../services/firebaseAuth.ts';

interface LessonPlansWeekViewProps {
  currentUser: User | null;
  classes: ClassRoom[];
  onNavigateToPlanner?: () => void;
}

export const LessonPlansWeekView: React.FC<LessonPlansWeekViewProps> = ({
  currentUser,
  classes,
  onNavigateToPlanner,
}) => {
  const [plans, setPlans] = useState<LessonPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [selectedTrack, setSelectedTrack] = useState<string>('all');
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);

  // Google Sheets Export States
  const [exportingPlanId, setExportingPlanId] = useState<string | null>(null);
  const [exportSuccessMsg, setExportSuccessMsg] = useState<{ planId: string; url: string } | null>(null);
  const [exportErrorMsg, setExportErrorMsg] = useState<string | null>(null);

  // Modal Detail & Print
  const [activeModalPlan, setActiveModalPlan] = useState<LessonPlan | null>(null);

  const isStudent = (currentUser?.role || '').toUpperCase() === 'ALUNO' || (currentUser?.role || '').toUpperCase() === 'STUDENT';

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
      if (data.length > 0 && !expandedPlanId) {
        setExpandedPlanId(data[0].id);
      }
    } catch (err) {
      console.error('Erro ao carregar planos de aulas:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePlan = async (planId: string) => {
    if (!window.confirm('Deseja realmente excluir este plano de aula da semana?')) return;
    try {
      await api.deleteLessonPlan(planId);
      setPlans((prev) => prev.filter((p) => p.id !== planId));
      if (activeModalPlan?.id === planId) setActiveModalPlan(null);
    } catch (err: any) {
      alert(err.message || 'Erro ao excluir plano de aula.');
    }
  };

  const handleExportToSheets = async (plan: LessonPlan) => {
    setExportErrorMsg(null);
    setExportSuccessMsg(null);
    setExportingPlanId(plan.id);

    try {
      const token = getCachedGoogleAccessToken();
      if (!token) {
        throw new Error(
          'Para exportar diretamente para sua planilha no Google Drive, é necessário estar conectado com sua Conta Google autêntica.'
        );
      }

      const result = await exportLessonPlanToGoogleSheets(plan, token);

      // Atualiza o plano com a URL do Google Sheets
      const updatedPlan: LessonPlan = {
        ...plan,
        google_sheets_url: result.spreadsheetUrl,
        google_sheets_synced: true,
      };
      await api.saveLessonPlan(updatedPlan);

      setPlans((prev) => prev.map((p) => (p.id === plan.id ? updatedPlan : p)));
      setExportSuccessMsg({ planId: plan.id, url: result.spreadsheetUrl });
    } catch (err: any) {
      console.error('Erro na exportação para o Google Sheets:', err);
      setExportErrorMsg(err.message || 'Falha ao sincronizar com o Google Sheets.');
    } finally {
      setExportingPlanId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-slate-900 font-['Outfit']">
              Planos de Aulas da Semana (Metodologia ATIVA)
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              <span>Tempo Máximo: 01:30h (90 min)</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-3xl">
            Acompanhe o cronograma pedagógico estruturado nos 4 Momentos da Metodologia ATIVA (Preparação, Acolhimento, Laboratório e Revisão), com ancoragem na ZDP, diferenciação pedagógica e exportação para o Google Sheets.
          </p>
        </div>

        {!isStudent && onNavigateToPlanner && (
          <button
            onClick={onNavigateToPlanner}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition cursor-pointer shrink-0 self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Criar Novo Plano no Planejador ZDP</span>
          </button>
        )}
      </div>

      {/* Toast Notification */}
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

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <span className="text-xs font-bold text-slate-700">Filtrar por:</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="all">Todas as Turmas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={selectedTrack}
            onChange={(e) => setSelectedTrack(e.target.value)}
            className="text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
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
      </div>

      {/* Plans List */}
      {loading ? (
        <div className="bg-white p-12 rounded-3xl border border-slate-200 text-center text-slate-400 text-xs">
          Carregando planos de aulas da semana...
        </div>
      ) : plans.length === 0 ? (
        <div className="bg-white p-12 rounded-3xl border border-slate-200 text-center space-y-3">
          <Calendar className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">Nenhum plano de aula encontrado com os filtros selecionados.</p>
          <p className="text-xs text-slate-400">
            Acesse o Planejador ZDP para estruturar novos planos nos 4 momentos da aula.
          </p>
          {!isStudent && onNavigateToPlanner && (
            <button
              onClick={onNavigateToPlanner}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              <span>Abrir Planejador ZDP</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {plans.map((plan) => {
            const isExpanded = expandedPlanId === plan.id;
            const isWithinLimit = plan.total_duration_minutes <= 90;

            return (
              <div
                key={plan.id}
                className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden transition"
              >
                {/* Plan Card Header */}
                <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800">
                        {plan.class_name}
                      </span>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {plan.week_range || `Aula em ${plan.date}`}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                          isWithinLimit
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-100 text-rose-800 border border-rose-200'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>
                          {plan.total_duration_minutes} min / 90 min (01:30h){' '}
                          {isWithinLimit ? '• Válido' : '• Excedido'}
                        </span>
                      </span>

                      {plan.google_sheets_url && (
                        <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                          <FileSpreadsheet className="w-3 h-3 text-emerald-600" />
                          <span>Google Sheets Conectado</span>
                        </span>
                      )}
                    </div>

                    <h3 className="text-lg font-bold text-slate-900 font-['Outfit']">
                      {plan.title}
                    </h3>

                    <div className="flex items-center gap-4 text-xs text-slate-500 flex-wrap">
                      <span>Docente: <strong className="text-slate-700">{plan.teacher_name || 'Educador ATIVA'}</strong></span>
                      <span>Trilha: <strong className="text-blue-600">{plan.primary_track}</strong></span>
                      <span>Competências: <strong className="text-indigo-600">{plan.target_skills.join(', ')}</strong></span>
                      <span>Alunos Foco: <strong className="text-slate-700">{plan.target_student_names.length} alunos</strong></span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {/* Google Sheets Export Button */}
                    <button
                      onClick={() => handleExportToSheets(plan)}
                      disabled={exportingPlanId === plan.id}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-200 transition cursor-pointer disabled:opacity-50"
                      title="Sincronizar este plano com o Google Sheets"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                      <span>{exportingPlanId === plan.id ? 'Exportando...' : 'Exportar Google Sheets'}</span>
                    </button>

                    {/* View Details / Modal */}
                    <button
                      onClick={() => setActiveModalPlan(plan)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                      title="Ver ficha completa de aula para impressão"
                    >
                      <Printer className="w-4 h-4 text-slate-500" />
                      <span>Visualizar Ficha</span>
                    </button>

                    {/* Delete Plan (if not student) */}
                    {!isStudent && (
                      <button
                        onClick={() => handleDeletePlan(plan.id)}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                        title="Excluir Plano de Aula"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}

                    {/* Toggle Expand */}
                    <button
                      onClick={() => setExpandedPlanId(isExpanded ? null : plan.id)}
                      className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 transition cursor-pointer"
                      title={isExpanded ? 'Recolher detalhes' : 'Expandir 4 momentos da aula'}
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Expanded 4 Moments Breakdown */}
                {isExpanded && (
                  <div className="p-5 sm:p-6 bg-slate-50/50 space-y-4">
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
                      <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-slate-900 flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-[10px]">
                              1
                            </span>
                            <span>{plan.moments.moment1.moment_name || 'Momento 1: Preparação'}</span>
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {plan.moments.moment1.duration_minutes} min
                          </span>
                        </div>
                        <h4 className="text-xs font-bold text-slate-800">
                          {plan.moments.moment1.activity_name}
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {plan.moments.moment1.description}
                        </p>
                      </div>

                      {/* Momento 2 */}
                      <div className="bg-white p-4 rounded-2xl border border-blue-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-blue-900 flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px]">
                              2
                            </span>
                            <span>{plan.moments.moment2.moment_name || 'Momento 2: Acolhimento e Engajamento'}</span>
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                            {plan.moments.moment2.duration_minutes} min
                          </span>
                        </div>
                        <h4 className="text-xs font-bold text-blue-950">
                          {plan.moments.moment2.activity_name}
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {plan.moments.moment2.description}
                        </p>
                        {plan.moments.moment2.track === 'Habilidades para a Vida' && (
                          <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                            Foco: Habilidades para a Vida (Life Skills)
                          </span>
                        )}
                      </div>

                      {/* Momento 3 */}
                      <div className="bg-white p-4 rounded-2xl border border-indigo-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-indigo-900 flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">
                              3
                            </span>
                            <span>{plan.moments.moment3.moment_name || 'Momento 3: Laboratório Prático & Concreto'}</span>
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                            {plan.moments.moment3.duration_minutes} min • ZDP
                          </span>
                        </div>
                        <h4 className="text-xs font-bold text-indigo-950">
                          {plan.moments.moment3.activity_name}
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {plan.moments.moment3.description}
                        </p>

                        {(plan.moments.moment3.scaffolding || plan.moments.moment3.challenge) && (
                          <div className="pt-2 border-t border-slate-100 space-y-1.5 text-[11px]">
                            {plan.moments.moment3.scaffolding && (
                              <div className="text-amber-800 bg-amber-50/70 p-2 rounded-lg">
                                <strong>Apoio (Scaffolding):</strong> {plan.moments.moment3.scaffolding}
                              </div>
                            )}
                            {plan.moments.moment3.challenge && (
                              <div className="text-blue-800 bg-blue-50/70 p-2 rounded-lg">
                                <strong>Desafio Ampliado:</strong> {plan.moments.moment3.challenge}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Momento 4 */}
                      <div className="bg-white p-4 rounded-2xl border border-emerald-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-emerald-900 flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px]">
                              4
                            </span>
                            <span>{plan.moments.moment4.moment_name || 'Momento 4: Revisão e Sistematização'}</span>
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            {plan.moments.moment4.duration_minutes} min
                          </span>
                        </div>
                        <h4 className="text-xs font-bold text-emerald-950">
                          {plan.moments.moment4.activity_name}
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {plan.moments.moment4.description}
                        </p>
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

      {/* Modal Ficha Completa de Aula (Para Impressão e Consulta) */}
      {activeModalPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-3xl max-h-[90vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                  Ficha do Plano de Aula Semanal
                </span>
                <h3 className="text-lg font-bold text-slate-900 font-['Outfit']">
                  {activeModalPlan.title}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir</span>
                </button>
                <button
                  onClick={() => setActiveModalPlan(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 transition cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-700">
              {/* Meta Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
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
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Trilha Principal</span>
                  <span className="font-bold text-blue-700">{activeModalPlan.primary_track}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Data da Aula</span>
                  <span className="font-bold text-slate-900">{activeModalPlan.date}</span>
                </div>
              </div>

              {/* 4 Moments Details */}
              <div className="space-y-4">
                <h4 className="font-extrabold text-sm text-slate-900 uppercase tracking-wider">
                  Desenvolvimento dos 4 Momentos da Metodologia ATIVA
                </h4>

                <div className="space-y-3">
                  <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="font-extrabold text-slate-900 block text-xs mb-1">
                      1. Preparação ({activeModalPlan.moments.moment1.duration_minutes} min): {activeModalPlan.moments.moment1.activity_name}
                    </span>
                    <p className="text-slate-600">{activeModalPlan.moments.moment1.description}</p>
                  </div>

                  <div className="p-3.5 bg-blue-50/50 rounded-xl border border-blue-200">
                    <span className="font-extrabold text-blue-900 block text-xs mb-1">
                      2. Acolhimento e Engajamento ({activeModalPlan.moments.moment2.duration_minutes} min): {activeModalPlan.moments.moment2.activity_name}
                    </span>
                    <p className="text-slate-700">{activeModalPlan.moments.moment2.description}</p>
                  </div>

                  <div className="p-3.5 bg-indigo-50/50 rounded-xl border border-indigo-200 space-y-2">
                    <span className="font-extrabold text-indigo-900 block text-xs">
                      3. Laboratório Prático & Concreto ({activeModalPlan.moments.moment3.duration_minutes} min): {activeModalPlan.moments.moment3.activity_name}
                    </span>
                    <p className="text-slate-700">{activeModalPlan.moments.moment3.description}</p>
                    {activeModalPlan.moments.moment3.scaffolding && (
                      <p className="text-amber-800 bg-amber-50 p-2 rounded-lg">
                        <strong>Apoio (Scaffolding):</strong> {activeModalPlan.moments.moment3.scaffolding}
                      </p>
                    )}
                    {activeModalPlan.moments.moment3.challenge && (
                      <p className="text-blue-800 bg-blue-50 p-2 rounded-lg">
                        <strong>Desafio Ampliado:</strong> {activeModalPlan.moments.moment3.challenge}
                      </p>
                    )}
                  </div>

                  <div className="p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-200">
                    <span className="font-extrabold text-emerald-900 block text-xs mb-1">
                      4. Revisão e Sistematização ({activeModalPlan.moments.moment4.duration_minutes} min): {activeModalPlan.moments.moment4.activity_name}
                    </span>
                    <p className="text-slate-700">{activeModalPlan.moments.moment4.description}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setActiveModalPlan(null)}
                className="px-5 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl hover:bg-slate-800 transition cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
