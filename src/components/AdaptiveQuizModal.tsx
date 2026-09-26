import React, { useState, useEffect, useRef } from 'react';
import {
  Compass,
  Zap,
  CheckCircle2,
  XCircle,
  Award,
  ArrowRight,
  TrendingUp,
  HelpCircle,
  X,
  RefreshCw,
  AlertCircle,
  Play,
  Clock,
  Sparkles,
  Lock,
} from 'lucide-react';
import type { AdaptiveQuestion, AdaptiveTestSession, Student, StudentLevel, KnowledgeTrack } from '../types/index.ts';
import { LevelBadge } from './LevelBadge.tsx';
import { api } from '../services/api.ts';
import { getNextUnaskedQuestion, getOrderedSkillsForTrack } from '../data/allCompetencyBank.ts';

interface AdaptiveQuizModalProps {
  student: Student;
  assessmentId?: string;
  track?: KnowledgeTrack;
  onClose: () => void;
  onTestFinished: (updatedStudent: Student, result: any) => void;
}

export const AdaptiveQuizModal: React.FC<AdaptiveQuizModalProps> = ({
  student,
  assessmentId,
  track = 'Leitura',
  onClose,
  onTestFinished,
}) => {
  const [session, setSession] = useState<AdaptiveTestSession | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<AdaptiveQuestion | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    isCorrect: boolean;
    explanation: string;
    correctOptionId: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Result state
  const [isCompleted, setIsCompleted] = useState(false);
  const [transitionNote, setTransitionNote] = useState<string | null>(null);
  const [finalZdp, setFinalZdp] = useState<{
    mastered_skill: string;
    proximal_skill: string;
    new_level: StudentLevel;
    score: number;
    rationale: string;
  } | null>(null);
  const [updatedStudent, setUpdatedStudent] = useState<Student | null>(null);

  // Auto-advance refs
  const advanceTimerRef = useRef<any>(null);
  const nextPendingQuestionRef = useRef<AdaptiveQuestion | null>(null);
  const pendingOutcomeRef = useRef<any>(null);

  // STABLE SESSION ID - Never re-generates during this modal's lifecycle
  const initialAssessmentIdRef = useRef<string>(
    assessmentId || `mapa-adapt-${student.id}-${Date.now()}`
  );
  const stableAssessmentId = initialAssessmentIdRef.current;
  const isInitializedRef = useRef(false);

  // Clean timer on unmount
  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) {
        clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
    };
  }, []);

  // Immediate progression to next question or diagnosis
  const handleNextQuestionImmediate = () => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }

    const pendingOutcome = pendingOutcomeRef.current;
    if (pendingOutcome?.isFinished) {
      setIsCompleted(true);
      if (pendingOutcome.determinedZdp) setFinalZdp(pendingOutcome.determinedZdp);
      if (pendingOutcome.updatedStudent) {
        setUpdatedStudent(pendingOutcome.updatedStudent);
        onTestFinished(pendingOutcome.updatedStudent, pendingOutcome.determinedZdp);
      }
      setIsSubmitting(false);
      return;
    }

    // Reset selection and feedback, and load the new question
    setSelectedOptionId(null);
    setFeedback(null);
    if (nextPendingQuestionRef.current) {
      setCurrentQuestion(nextPendingQuestionRef.current);
    }
    setIsSubmitting(false);
  };

  // Start adaptive session on mount - GUARANTEED to execute ONCE only
  useEffect(() => {
    if (isInitializedRef.current) return;
    isInitializedRef.current = true;

    api
      .startAdaptiveSession({
        assessment_id: stableAssessmentId,
        student_id: student.id,
        track,
      })
      .then((data) => {
        setSession(data.session);
        setCurrentQuestion(data.question);
      })
      .catch((err) => {
        console.error(err);
        setErrorMessage(err.message || 'Erro ao iniciar o MAPA adaptativo.');
      });
  }, [student.id, track, stableAssessmentId]);

  // AUTOMATIC ANSWER HANDLER: Triggered immediately when the user clicks an option
  const handleAnswerOption = async (optId: string) => {
    if (!session || !currentQuestion || isSubmitting || feedback) return;

    setSelectedOptionId(optId);
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const isCorrect = currentQuestion.correct_option_id === optId;
      setFeedback({
        isCorrect,
        explanation: currentQuestion.explanation,
        correctOptionId: currentQuestion.correct_option_id,
      });

      const outcome = await api.answerAdaptiveQuestion({
        session_id: session.id,
        question_id: currentQuestion.id,
        selected_option_id: optId,
        student_id: student.id,
        track,
      });

      if (outcome.transitionNote) {
        setTransitionNote(outcome.transitionNote);
      }

      setSession(outcome.session);

      // Guarantee an unasked, pedagogically aligned next question
      const answeredIds = outcome.session
        ? outcome.session.history.map((h) => h.question_id)
        : [...(session?.history.map((h) => h.question_id) || []), currentQuestion.id];
      
      const ordered = getOrderedSkillsForTrack(track);
      const currentIdx = outcome.session?.current_skill_index ?? 0;
      const targetSkill = ordered[currentIdx] || currentQuestion.skill_code;

      const safeNextQ =
        outcome.nextQuestion ||
        getNextUnaskedQuestion(targetSkill, answeredIds, answeredIds.length);

      nextPendingQuestionRef.current = safeNextQ;
      pendingOutcomeRef.current = outcome;

      // Auto-advance automatically after 1.2 seconds
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = setTimeout(() => {
        handleNextQuestionImmediate();
      }, 1250);
    } catch (err: any) {
      console.error('Error submitting adaptive answer:', err);
      setErrorMessage(err.message || 'Erro ao submeter resposta.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-7 space-y-5 shadow-2xl border border-slate-100 max-h-[92vh] flex flex-col justify-between overflow-y-auto">
        {/* Top Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm">
              <Compass className="w-5 h-5 animate-spin-slow" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-base text-slate-900 font-['Outfit']">
                  MAPA Adaptativo • Trilha de {track}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  Algoritmo ZDP
                </span>
                {session && session.history && session.history.length > 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Continuando de onde parou (Questão {session.history.length + 1})
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Estudante: <strong>{student.name}</strong> • Nível Base:{' '}
                <span className="font-semibold text-blue-700">{student.current_level}</span>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-2 rounded-xl hover:bg-slate-100 transition cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* System / Error Banner */}
        {errorMessage && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-bold">Atenção</p>
              <p className="mt-0.5">{errorMessage}</p>
            </div>
            <button
              onClick={() => {
                setErrorMessage(null);
                setIsSubmitting(false);
              }}
              className="px-2.5 py-1 bg-amber-200 hover:bg-amber-300 text-amber-900 rounded-lg font-bold text-[11px] transition cursor-pointer"
            >
              Recarregar
            </button>
          </div>
        )}

        {/* BODY: COMPLETED STATE (DIAGNOSIS) */}
        {isCompleted && finalZdp ? (
          <div className="space-y-6 py-2 animate-in fade-in zoom-in-95 duration-300">
            {/* Success Banner */}
            <div className="p-6 rounded-3xl bg-gradient-to-br from-emerald-500/10 via-teal-500/10 to-blue-500/10 border border-emerald-500/30 text-center space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/30">
                <Award className="w-8 h-8" />
              </div>
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full">
                  Critério de Parada Vygotskiano Atingido
                </span>
                <h3 className="text-2xl font-extrabold text-slate-900 mt-2 font-['Outfit']">
                  Zona de Desenvolvimento Proximal Mapeada
                </h3>
                <p className="text-xs text-slate-600 max-w-md mx-auto mt-1 leading-relaxed">
                  O algoritmo adaptativo encerrou o teste após mapear a autonomia com 2 acertos consecutivos em ({finalZdp.mastered_skill}) e o desafio imediato da ZDP com 2 erros consecutivos em ({finalZdp.proximal_skill}).
                </p>
              </div>
            </div>

            {/* Diagnostic Details Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Nível Atualizado de Forma 100% Automatizada
                </span>
                <div className="flex items-center gap-3">
                  <LevelBadge level={finalZdp.new_level} size="lg" />
                </div>
                <p className="text-[11px] text-slate-500">
                  Sem necessidade de edição manual. O sistema atualizou a proficiência global na base.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Fronteira da Aprendizagem
                </span>
                <div className="space-y-1">
                  <p className="text-xs font-bold text-emerald-700">
                    ✓ Domina com autonomia: <strong>{finalZdp.mastered_skill}</strong>
                  </p>
                  <p className="text-xs font-bold text-blue-700">
                    🎯 Desafio Imediato (ZDP): <strong>{finalZdp.proximal_skill}</strong>
                  </p>
                </div>
                <p className="text-[11px] text-slate-500">
                  Ponto de apoio para o planejamento da próxima aula.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-900 leading-relaxed">
              <strong>Parecer da Matriz ATIVA:</strong> {finalZdp.rationale}
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                onClick={() => {
                  if (updatedStudent) {
                    onTestFinished(updatedStudent, finalZdp);
                  }
                  onClose();
                }}
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition cursor-pointer"
              >
                Concluir e Salvar no Portfólio
              </button>
            </div>
          </div>
        ) : currentQuestion ? (
          <div className="space-y-4">
            {/* Live Progress Indicator */}
            <div className="space-y-2 bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-black font-mono shadow-2xs">
                    {currentQuestion.skill_code}
                  </span>
                  <span className="text-slate-800 font-bold text-sm">
                    {currentQuestion.skill_name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-blue-700 font-bold text-xs bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>Nível: {currentQuestion.level}</span>
                </div>
              </div>

              {/* Streak Counters for current competency */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/60 text-[11px]">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 font-medium">Acertos consecutivos:</span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold">
                      {session?.skill_consecutive_hits[currentQuestion.skill_code] || 0} / 2
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 font-medium">Erros consecutivos:</span>
                    <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-bold">
                      {session?.skill_consecutive_misses[currentQuestion.skill_code] || 0} / 2
                    </span>
                  </div>
                </div>
                <span className="text-[10px] text-slate-400 font-semibold bg-white px-2 py-0.5 rounded-md border border-slate-200/60">
                  Questão {session ? session.history.length + 1 : 1}
                </span>
              </div>

              {transitionNote && (
                <div className="text-[11px] font-bold text-indigo-700 bg-indigo-50/80 px-3 py-1.5 rounded-xl border border-indigo-100 flex items-center gap-1.5 animate-in fade-in duration-200">
                  <Zap className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>{transitionNote}</span>
                </div>
              )}
            </div>

            {/* Question Statement */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/70 border border-slate-200/80">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Enunciado do Desafio
              </span>
              <p className="text-sm sm:text-base font-bold text-slate-900 leading-relaxed">
                {currentQuestion.statement}
              </p>
            </div>

            {/* Instruction Cue */}
            {!feedback && (
              <div className="text-[11px] text-slate-500 font-medium flex items-center gap-1.5 px-1">
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                <span>Clique em uma alternativa para responder. O sistema avança automaticamente.</span>
              </div>
            )}

            {/* Options List - Clicking directly answers and evaluates */}
            <div className="space-y-2.5">
              {currentQuestion.options.map((opt) => {
                const isSelected = selectedOptionId === opt.id;
                let optionStyle =
                  'bg-white border-slate-200 hover:border-blue-400 hover:bg-blue-50/30 text-slate-800';

                if (feedback) {
                  if (opt.id === feedback.correctOptionId) {
                    optionStyle = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold ring-2 ring-emerald-400/30';
                  } else if (isSelected && !feedback.isCorrect) {
                    optionStyle = 'bg-rose-50 border-rose-400 text-rose-950 font-bold ring-2 ring-rose-400/30';
                  } else {
                    optionStyle = 'bg-slate-50/60 border-slate-200 text-slate-400 opacity-60';
                  }
                } else if (isSelected) {
                  optionStyle = 'bg-blue-50 border-blue-600 text-blue-900 font-bold ring-2 ring-blue-500/20';
                }

                return (
                  <button
                    key={opt.id}
                    onClick={() => handleAnswerOption(opt.id)}
                    disabled={isSubmitting || !!feedback}
                    className={`w-full p-3.5 sm:p-4 rounded-2xl border text-left text-xs sm:text-sm transition flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default ${optionStyle}`}
                  >
                    <div className="flex items-center gap-3">
                      <span className={`w-7 h-7 rounded-xl font-bold flex items-center justify-center uppercase text-xs transition ${
                        feedback && opt.id === feedback.correctOptionId
                          ? 'bg-emerald-600 text-white'
                          : feedback && isSelected && !feedback.isCorrect
                          ? 'bg-rose-600 text-white'
                          : isSelected
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}>
                        {opt.id}
                      </span>
                      <span className="leading-snug">{opt.text}</span>
                    </div>

                    {feedback && opt.id === feedback.correctOptionId && (
                      <div className="flex items-center gap-1 text-emerald-600 font-bold text-xs shrink-0">
                        <CheckCircle2 className="w-5 h-5" />
                        <span className="hidden sm:inline">Correta</span>
                      </div>
                    )}
                    {feedback && isSelected && !feedback.isCorrect && (
                      <div className="flex items-center gap-1 text-rose-500 font-bold text-xs shrink-0">
                        <XCircle className="w-5 h-5" />
                        <span className="hidden sm:inline">Incorreta</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Live Feedback & Auto-Advance Banner */}
            {feedback && (
              <div
                className={`p-4 rounded-2xl border text-xs leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200 ${
                  feedback.isCorrect
                    ? 'bg-emerald-50/95 border-emerald-300 text-emerald-950'
                    : 'bg-amber-50/95 border-amber-300 text-amber-950'
                }`}
              >
                <div className="flex items-start gap-3">
                  {feedback.isCorrect ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <HelpCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-extrabold text-sm mb-0.5">
                      {feedback.isCorrect ? 'Resposta Correta!' : 'Ajustando fronteira na ZDP...'}
                    </p>
                    <p className="text-[11px] opacity-90">{feedback.explanation}</p>
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 mt-1.5">
                      <Clock className="w-3 h-3 animate-spin" />
                      <span>
                        {pendingOutcomeRef.current?.isFinished
                          ? 'Mapeamento concluído! Carregando diagnóstico da ZDP...'
                          : 'Avançando automaticamente para a próxima questão...'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : errorMessage ? (
          <div className="p-8 text-center text-xs space-y-3 max-w-md mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6 text-amber-700" />
            </div>
            <p className="font-bold text-slate-800 text-sm">Avaliação Não Disponível</p>
            <p className="text-xs text-slate-500 leading-relaxed">{errorMessage}</p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-xs shadow-xs transition cursor-pointer"
              >
                Voltar à Página Principal
              </button>
            </div>
          </div>
        ) : (
          <div className="p-12 text-center text-xs text-slate-400 space-y-3">
            <RefreshCw className="w-7 h-7 animate-spin mx-auto text-blue-600" />
            <p className="font-semibold text-slate-600 text-sm">Carregando banco de questões adaptativas...</p>
            <p className="text-[11px] text-slate-400">Configurando competência inicial conforme idade e nível do estudante.</p>
          </div>
        )}
      </div>
    </div>
  );
};
