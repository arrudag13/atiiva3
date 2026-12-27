import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
  Volume2,
  Mic,
  Eye,
  FileText,
  Compass,
  Clock,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import type {
  AdaptiveHistoryItem,
  AdaptiveTestSession,
  KnowledgeTrack,
  MapaQuestionFormat,
  Student,
} from '../types/index.ts';
import { api } from '../services/api.ts';
import { findQuestionById } from '../data/allCompetencyBank.ts';
import { MAPA_COMPETENCY_TREE } from '../data/ativaMatrix.ts';
import { sanitizeInlineSvg } from '../utils/svgSanitizer.ts';

interface StudentMapaHistoryPanelProps {
  student: Student;
  isStudentView?: boolean;
  refreshKey?: number;
  onStartMapa?: (track?: KnowledgeTrack) => void;
}

const TRACK_FILTERS: Array<'Todas' | KnowledgeTrack> = [
  'Todas',
  'Leitura',
  'Matemática',
  'Redação',
  'Inglês',
];

const FORMAT_META: Record<
  MapaQuestionFormat,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  multiple_choice: { label: 'Texto', icon: FileText },
  visual_svg: { label: 'Visual', icon: Eye },
  audio_listen: { label: 'Escuta', icon: Volume2 },
  speech_record: { label: 'Fala', icon: Mic },
};

function formatDateTimeBR(iso?: string): string {
  if (!iso) return 'Data não registrada';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Data não registrada';
  return parsed.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function enrichItemLocally(item: AdaptiveHistoryItem): AdaptiveHistoryItem {
  if (item.statement && item.explanation && item.correct_option_text) {
    return item;
  }
  const question = findQuestionById(item.question_id);
  const treeNode = MAPA_COMPETENCY_TREE.find((n) => n.code === item.skill_code);
  const correctOpt = question?.options.find((o) => o.id === question.correct_option_id);
  const selectedOpt = item.selected_option_id
    ? question?.options.find((o) => o.id === item.selected_option_id)
    : undefined;

  return {
    ...item,
    statement: item.statement || question?.statement,
    skill_name: item.skill_name || question?.skill_name || treeNode?.name,
    level: item.level || question?.level || treeNode?.level,
    format: item.format || question?.format || 'multiple_choice',
    explanation: item.explanation || question?.explanation,
    visual_svg: item.visual_svg || question?.visual_svg,
    correct_option_id: item.correct_option_id || question?.correct_option_id,
    correct_option_text:
      item.correct_option_text || correctOpt?.text || question?.expected_speech,
    selected_option_text: item.selected_option_text || selectedOpt?.text,
  };
}

export const StudentMapaHistoryPanel: React.FC<StudentMapaHistoryPanelProps> = ({
  student,
  isStudentView = false,
  refreshKey = 0,
  onStartMapa,
}) => {
  const [sessions, setSessions] = useState<AdaptiveTestSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [trackFilter, setTrackFilter] = useState<'Todas' | KnowledgeTrack>('Todas');
  const [resultFilter, setResultFilter] = useState<'all' | 'correct' | 'wrong'>('all');
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);

  const prevRefreshKeyRef = useRef(refreshKey);

  const loadHistory = async (forceRefresh = false) => {
    setIsLoading(true);
    try {
      const fetched = await api.getStudentMapaHistory(student.id, { forceRefresh });
      const enriched = fetched.map((s) => ({
        ...s,
        history: (s.history || []).map(enrichItemLocally),
      }));
      setSessions(enriched);
      setExpandedSessionId((prev) => {
        if (prev && enriched.some((s) => s.id === prev)) return prev;
        return enriched[0]?.id || null;
      });
    } catch {
      setSessions([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const refreshTriggered = prevRefreshKeyRef.current !== refreshKey;
    prevRefreshKeyRef.current = refreshKey;
    void loadHistory(refreshTriggered);
  }, [student.id, refreshKey]);

  const filteredSessions = useMemo(() => {
    if (trackFilter === 'Todas') return sessions;
    return sessions.filter((s) => s.track === trackFilter);
  }, [sessions, trackFilter]);

  const summaryStats = useMemo(() => {
    const totalSessions = filteredSessions.length;
    const allItems = filteredSessions.flatMap((s) => s.history || []);
    const totalQuestions = allItems.length;
    const totalCorrect = allItems.filter((item) => item.is_correct).length;
    const accuracyPct =
      totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
    const latestSession = filteredSessions[0];
    return {
      totalSessions,
      totalQuestions,
      totalCorrect,
      accuracyPct,
      latestDate: latestSession
        ? formatDateTimeBR(
            latestSession.finished_at ||
              latestSession.history[latestSession.history.length - 1]?.timestamp ||
              latestSession.started_at
          )
        : 'Sem registros',
    };
  }, [filteredSessions]);

  return (
    <section
      aria-label="Histórico detalhado de respostas do MAPA"
      className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden"
    >
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 font-['Outfit']">
            {isStudentView
              ? 'Minhas Respostas no MAPA'
              : 'Histórico Detalhado de Respostas do MAPA'}
          </h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            {isStudentView
              ? 'Revise cada questão respondida, veja onde acertou e entenda as explicações para avançar na sua trilha.'
              : 'Audite questão a questão o percurso adaptativo do estudante, incluindo escolhas, fala avaliada e fronteira ZDP.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadHistory(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition cursor-pointer whitespace-nowrap"
            title="Atualizar histórico do MAPA"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
          {!isStudentView && onStartMapa && (
            <button
              type="button"
              onClick={() =>
                onStartMapa(trackFilter !== 'Todas' ? trackFilter : undefined)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Aplicar MAPA</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="px-5 sm:px-6 py-3.5 bg-slate-50/70 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0 -mx-1 px-1"
          role="tablist"
          aria-label="Filtrar por trilha"
        >
          {TRACK_FILTERS.map((tr) => {
            const active = trackFilter === tr;
            return (
              <button
                key={tr}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTrackFilter(tr)}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                {tr}
              </button>
            );
          })}
        </div>

        <div className="inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 self-start sm:self-auto">
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'correct', label: 'Acertos' },
              { id: 'wrong', label: 'Erros' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setResultFilter(opt.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                resultFilter === opt.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary Row */}
      {!isLoading && filteredSessions.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 border-b border-slate-100 bg-white">
          <div className="p-4">
            <p className="text-xs text-slate-500">Sessões registradas</p>
            <p className="text-xl font-bold text-slate-900 font-['Outfit'] tabular-nums mt-0.5">
              {summaryStats.totalSessions}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500">Questões respondidas</p>
            <p className="text-xl font-bold text-slate-900 font-['Outfit'] tabular-nums mt-0.5">
              {summaryStats.totalQuestions}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500">Taxa de acerto</p>
            <p className="text-xl font-bold text-emerald-700 font-['Outfit'] tabular-nums mt-0.5">
              {summaryStats.accuracyPct}%
              <span className="text-xs font-normal text-slate-400 ml-1.5">
                ({summaryStats.totalCorrect}/{summaryStats.totalQuestions})
              </span>
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500">Última aplicação</p>
            <p className="text-xs font-semibold text-slate-800 tabular-nums mt-1.5 truncate">
              {summaryStats.latestDate}
            </p>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="p-5 sm:p-6">
        {isLoading ? (
          <div className="space-y-3" aria-busy="true">
            {[1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="h-20 rounded-xl bg-slate-100 animate-pulse"
              />
            ))}
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <Compass className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h4 className="text-sm font-bold text-slate-900">
                {trackFilter === 'Todas'
                  ? 'Nenhuma sessão do MAPA registrada ainda'
                  : `Nenhuma sessão registrada na trilha de ${trackFilter}`}
              </h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                {isStudentView
                  ? 'Assim que você responder a um MAPA liberado pelo professor, cada questão e explicação ficará disponível aqui para consulta.'
                  : 'Quando este estudante realizar um diagnóstico adaptativo, o passo a passo de acertos, erros e fronteira ZDP aparecerá aqui.'}
              </p>
            </div>
            {!isStudentView && onStartMapa && (
              <button
                type="button"
                onClick={() =>
                  onStartMapa(trackFilter !== 'Todas' ? trackFilter : undefined)
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Iniciar MAPA agora</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredSessions.map((session) => {
              const isExpanded = expandedSessionId === session.id;
              const totalCount = session.history.length;
              const hitsCount = session.history.filter((h) => h.is_correct).length;
              const pct = totalCount > 0 ? Math.round((hitsCount / totalCount) * 100) : 0;
              const sessionDate = formatDateTimeBR(
                session.finished_at ||
                  session.history[session.history.length - 1]?.timestamp ||
                  session.started_at
              );

              const visibleItems = session.history
                .map((item, idx) => ({ item, order: idx + 1 }))
                .filter(({ item }) => {
                  if (resultFilter === 'correct') return item.is_correct;
                  if (resultFilter === 'wrong') return !item.is_correct;
                  return true;
                });

              return (
                <div
                  key={session.id}
                  className="rounded-2xl border border-slate-200/90 overflow-hidden bg-white"
                >
                  {/* Session Accordion Header */}
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSessionId(isExpanded ? null : session.id)
                    }
                    aria-expanded={isExpanded}
                    className="w-full p-4 sm:p-5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition cursor-pointer"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-bold text-slate-900 font-['Outfit']">
                          MAPA de {session.track}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            session.is_finished ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {session.is_finished ? 'Concluído' : 'Em andamento'}
                        </span>
                        {session.detected_zdp?.new_level && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-xs font-medium text-blue-700">
                              Nível {session.detected_zdp.new_level}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {sessionDate}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {hitsCount}/{totalCount} acertos ({pct}%)
                        </span>
                        {session.detected_zdp && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-700 font-medium">
                              Domina {session.detected_zdp.mastered_skill} / ZDP{' '}
                              {session.detected_zdp.proximal_skill}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                      {/* Compact visual sequence of hits/misses */}
                      <div
                        className="hidden md:flex items-center gap-1"
                        aria-label={`Sequência de ${totalCount} questões`}
                      >
                        {session.history.slice(0, 14).map((h, i) => (
                          <span
                            key={`${session.id}-dot-${i}`}
                            title={`Questão ${i + 1} (${h.skill_code}): ${
                              h.is_correct ? 'Acertou' : 'Em desenvolvimento'
                            }`}
                            className={`w-2.5 h-2.5 rounded-xs ${
                              h.is_correct ? 'bg-emerald-500' : 'bg-rose-400'
                            }`}
                          />
                        ))}
                        {session.history.length > 14 && (
                          <span className="text-[11px] text-slate-400 tabular-nums ml-0.5">
                            +{session.history.length - 14}
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                        <span>{isExpanded ? 'Ocultar' : 'Ver questões'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </div>
                  </button>

                  {/* Expanded Question-by-Question Breakdown */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/40">
                      {session.detected_zdp?.rationale && (
                        <div className="px-4 sm:px-5 py-3.5 bg-blue-50/60 border-b border-blue-100 text-xs text-slate-700 leading-relaxed">
                          <span className="font-semibold text-blue-900">
                            Síntese diagnóstica:{' '}
                          </span>
                          {session.detected_zdp.rationale}
                        </div>
                      )}

                      {visibleItems.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          Nenhuma questão desta sessão corresponde ao filtro selecionado.
                        </div>
                      ) : (
                        <ol className="divide-y divide-slate-200/70">
                          {visibleItems.map(({ item, order }) => {
                            const fmt = item.format || 'multiple_choice';
                            const FormatIcon = FORMAT_META[fmt]?.icon || FileText;
                            const safeSvg =
                              fmt === 'visual_svg' && item.visual_svg
                                ? sanitizeInlineSvg(item.visual_svg)
                                : '';

                            return (
                              <li
                                key={`${session.id}-${item.question_id}-${order}`}
                                className="p-4 sm:p-5 space-y-3 bg-white"
                              >
                                {/* Question Header Metadata (Zero-pill clean text) */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                                      Q{order}
                                    </span>
                                    <span className="text-slate-300" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="font-mono font-semibold text-blue-700">
                                      {item.skill_code}
                                    </span>
                                    {item.skill_name && (
                                      <span className="text-slate-600 font-medium">
                                        {item.skill_name}
                                      </span>
                                    )}
                                    <span className="text-slate-300" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-slate-500">
                                      <FormatIcon className="w-3.5 h-3.5" />
                                      <span>{FORMAT_META[fmt]?.label || 'Texto'}</span>
                                    </span>
                                    {item.level && (
                                      <>
                                        <span className="text-slate-300" aria-hidden="true">
                                          ·
                                        </span>
                                        <span className="text-slate-500">{item.level}</span>
                                      </>
                                    )}
                                  </div>

                                  {/* Dual-coded status (icon + text) */}
                                  <div
                                    className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${
                                      item.is_correct ? 'text-emerald-700' : 'text-rose-700'
                                    }`}
                                  >
                                    {item.is_correct ? (
                                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                                    ) : (
                                      <XCircle className="w-4 h-4 shrink-0" />
                                    )}
                                    <span>
                                      {item.is_correct ? 'Acertou' : 'Em desenvolvimento'}
                                    </span>
                                    {typeof item.speech_score === 'number' && (
                                      <span className="font-mono tabular-nums text-slate-500 ml-1">
                                        ({item.speech_score}/100)
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Enunciado */}
                                {item.statement && (
                                  <p className="text-sm text-slate-800 font-medium leading-relaxed">
                                    {item.statement}
                                  </p>
                                )}

                                {/* Visual SVG Thumbnail when applicable */}
                                {safeSvg && (
                                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-center">
                                    <div
                                      className="max-w-full flex items-center justify-center [&>svg]:max-w-full [&>svg]:max-h-36 [&>svg]:h-auto [&>svg]:w-auto"
                                      aria-label="Ilustração da questão"
                                      dangerouslySetInnerHTML={{ __html: safeSvg }}
                                    />
                                  </div>
                                )}

                                {/* Answer Comparison Grid */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                  <div
                                    className={`p-3 rounded-xl border ${
                                      item.is_correct
                                        ? 'bg-emerald-50/60 border-emerald-200/80'
                                        : 'bg-rose-50/60 border-rose-200/80'
                                    }`}
                                  >
                                    <p className="font-semibold text-slate-600 mb-1">
                                      {item.evaluation_mode === 'speech_ai'
                                        ? 'Avaliação de fala (IA)'
                                        : item.evaluation_mode === 'presencial'
                                        ? 'Avaliação presencial'
                                        : isStudentView
                                        ? 'Sua resposta'
                                        : 'Resposta do estudante'}
                                    </p>
                                    <p className="text-slate-900 font-medium leading-snug">
                                      {item.selected_option_text ||
                                        (item.is_correct
                                          ? 'Resposta correta registrada'
                                          : 'Resposta incorreta registrada')}
                                    </p>
                                    {item.speech_feedback && (
                                      <p className="text-slate-600 mt-1.5 leading-relaxed">
                                        {item.speech_feedback}
                                      </p>
                                    )}
                                  </div>

                                  {item.correct_option_text && (
                                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                                      <p className="font-semibold text-slate-600 mb-1">
                                        {fmt === 'speech_record'
                                          ? 'Fala / leitura esperada'
                                          : 'Gabarito esperado'}
                                      </p>
                                      <p className="text-slate-900 font-medium leading-snug">
                                        {item.correct_option_text}
                                      </p>
                                    </div>
                                  )}
                                </div>

                                {/* Explanation */}
                                {item.explanation && (
                                  <p className="text-xs text-slate-600 leading-relaxed pt-1">
                                    <span className="font-semibold text-slate-800">
                                      Explicação pedagógica:{' '}
                                    </span>
                                    {item.explanation}
                                  </p>
                                )}
                              </li>
                            );
                          })}
                        </ol>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
