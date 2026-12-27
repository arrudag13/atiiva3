import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Compass,
  Zap,
  CheckCircle2,
  XCircle,
  Award,
  TrendingUp,
  HelpCircle,
  X,
  RefreshCw,
  AlertCircle,
  Clock,
  Sparkles,
  Lock,
  Volume2,
  Square,
  Mic,
  MicOff,
  Loader2,
  UserCheck,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  AdaptiveQuestion,
  AdaptiveTestSession,
  KnowledgeTrack,
  MAPAAssessment,
  MapaQuestionFormat,
  SpeechEvaluationResult,
  Student,
  StudentLevel,
} from '../types/index.ts';
import { LevelBadge } from './LevelBadge.tsx';
import { api } from '../services/api.ts';
import {
  VALID_STUDENT_LEVELS,
  calculateConsolidatedStudentLevel,
  getNextUnaskedQuestion,
  getOrderedSkillsForTrack,
  getStartingSkillForStudent,
} from '../data/allCompetencyBank.ts';
import { MAPA_COMPETENCY_TREE } from '../data/ativaMatrix.ts';
import { sanitizeInlineSvg } from '../utils/svgSanitizer.ts';

export interface PendingTrackQueueItem {
  assessmentId: string;
  track: KnowledgeTrack;
  title?: string;
}

interface AdaptiveQuizModalProps {
  student: Student;
  assessmentId?: string;
  track?: KnowledgeTrack;
  nextPendingTrack?: PendingTrackQueueItem | null;
  remainingTracksCount?: number;
  onAdvanceToNextTrack?: () => void;
  onClose: () => void;
  onTestFinished: (
    updatedStudent: Student,
    result: any,
    updatedAssessment?: MAPAAssessment
  ) => void;
}

const MAX_SPEECH_RECORD_SECONDS = 15;
let activeAdaptiveQuizMounts = 0;

function pickPreferredRecordingMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/webm';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg',
    'audio/mp4',
  ];
  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return 'audio/webm';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler gravação de áudio em memória.'));
    reader.readAsDataURL(blob);
  });
}

export const AdaptiveQuizModal: React.FC<AdaptiveQuizModalProps> = ({
  student,
  assessmentId,
  track = 'Leitura',
  nextPendingTrack = null,
  remainingTracksCount = 0,
  onAdvanceToNextTrack,
  onClose,
  onTestFinished,
}) => {
  const [session, setSession] = useState<AdaptiveTestSession | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<AdaptiveQuestion | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAnswerCommitted, setIsAnswerCommitted] = useState(false);
  const [isNextFinalStep, setIsNextFinalStep] = useState(false);
  const [feedback, setFeedback] = useState<{
    isCorrect: boolean;
    explanation: string;
    correctOptionId: string;
    speechScore?: number;
    evaluationMode?: 'option' | 'speech_ai' | 'presencial';
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Pre-start state (only shown when no unfinished session exists to resume)
  const [awaitingStart, setAwaitingStart] = useState(false);
  const [isStartingSession, setIsStartingSession] = useState(false);
  const [selectedStartingLevel, setSelectedStartingLevel] = useState<'' | StudentLevel>('');

  // Multimodal audio_listen state (Web Speech API)
  const [audioSpeed, setAudioSpeed] = useState<0.85 | 1.0>(1.0);
  const [isSpeakingAudio, setIsSpeakingAudio] = useState(false);
  const [audioSupportWarning, setAudioSupportWarning] = useState<string | null>(null);

  // Multimodal speech_record state (MediaRecorder + Gemini 2.5 Flash)
  const [isRecordingSpeech, setIsRecordingSpeech] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isEvaluatingSpeech, setIsEvaluatingSpeech] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  // Classroom fallback ("Sem microfone / Avaliar presencialmente")
  const [showPresencialFallback, setShowPresencialFallback] = useState(false);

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
  const [showSessionReview, setShowSessionReview] = useState(false);

  // Isolamento da barra inferior mobile: oculta a navegação fixa enquanto o MAPA estiver aberto em qualquer tela
  useEffect(() => {
    activeAdaptiveQuizMounts += 1;
    document.body.dataset.adaptiveQuizOpen = 'true';
    window.dispatchEvent(
      new CustomEvent('ativa:adaptive-quiz-visibility', { detail: { open: true } })
    );
    return () => {
      activeAdaptiveQuizMounts = Math.max(0, activeAdaptiveQuizMounts - 1);
      const stillOpen = activeAdaptiveQuizMounts > 0;
      if (!stillOpen) {
        delete document.body.dataset.adaptiveQuizOpen;
      }
      window.dispatchEvent(
        new CustomEvent('ativa:adaptive-quiz-visibility', { detail: { open: stillOpen } })
      );
    };
  }, []);

  // Refs for pending next question & media cleanup (SEM auto-avanço por timer)
  const nextPendingQuestionRef = useRef<AdaptiveQuestion | null>(null);
  const pendingOutcomeRef = useRef<any>(null);
  const hasNotifiedFinishRef = useRef<boolean>(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const holdStartTimeRef = useRef<number>(0);
  const skipRecordingEvaluationRef = useRef<boolean>(false);

  // STABLE SESSION ID - Never re-generates during this modal's lifecycle
  const initialAssessmentIdRef = useRef<string>(
    assessmentId || `mapa-adapt-${student.id}-${Date.now()}`
  );
  const stableAssessmentId = initialAssessmentIdRef.current;
  const isInitializedRef = useRef(false);

  const activeFormat: MapaQuestionFormat = currentQuestion?.format || 'multiple_choice';

  const sanitizedVisualSvg = useMemo(() => {
    if (activeFormat !== 'visual_svg' || !currentQuestion?.visual_svg) return '';
    return sanitizeInlineSvg(currentQuestion.visual_svg);
  }, [activeFormat, currentQuestion?.visual_svg]);

  // Cancel browser TTS speech cleanly
  const stopAudioPlayback = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    setIsSpeakingAudio(false);
  };

  // Release microphone tracks & recording timer cleanly
  const cleanupRecordingHardware = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    setIsRecordingSpeech(false);
    setRecordingSeconds(0);
  };

  // Abort active recording without triggering AI call (e.g. unmount / close / fallback)
  const abortRecordingWithoutEvaluation = () => {
    skipRecordingEvaluationRef.current = true;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {}
    }
    cleanupRecordingHardware();
  };

  // Clean audio hardware on unmount
  useEffect(() => {
    return () => {
      stopAudioPlayback();
      abortRecordingWithoutEvaluation();
    };
  }, []);

  // Reset multimodal UI states whenever the active question changes
  useEffect(() => {
    stopAudioPlayback();
    abortRecordingWithoutEvaluation();
    setAudioSupportWarning(null);
    setSpeechNotice(null);
    setShowPresencialFallback(false);
    setIsEvaluatingSpeech(false);
  }, [currentQuestion?.id]);

  // Explicit user-triggered progression to next question or track conclusion
  const handleAdvanceAfterFeedback = () => {
    if (!isAnswerCommitted || isSubmitting) return;
    stopAudioPlayback();
    abortRecordingWithoutEvaluation();

    const pendingOutcome = pendingOutcomeRef.current;
    if (pendingOutcome?.isFinished) {
      setIsCompleted(true);
      if (pendingOutcome.determinedZdp) setFinalZdp(pendingOutcome.determinedZdp);
      if (pendingOutcome.updatedStudent) {
        setUpdatedStudent(pendingOutcome.updatedStudent);
        if (!hasNotifiedFinishRef.current) {
          hasNotifiedFinishRef.current = true;
          onTestFinished(
            pendingOutcome.updatedStudent,
            pendingOutcome.determinedZdp,
            pendingOutcome.updatedAssessment
          );
        }
      }
      setIsSubmitting(false);
      setIsAnswerCommitted(false);
      setIsNextFinalStep(false);
      return;
    }

    // Reset selection and feedback, and load the new question
    setSelectedOptionId(null);
    setFeedback(null);
    setIsAnswerCommitted(false);
    setIsNextFinalStep(false);
    setShowPresencialFallback(false);
    setSpeechNotice(null);
    if (nextPendingQuestionRef.current) {
      setCurrentQuestion(nextPendingQuestionRef.current);
    }
    setIsSubmitting(false);
  };

  const previewStartingSkill = useMemo(() => {
    const code = getStartingSkillForStudent(
      student,
      track,
      selectedStartingLevel || undefined
    );
    const node = MAPA_COMPETENCY_TREE.find((n) => n.code === code);
    return {
      code,
      name: node?.name || '',
      level: (node?.level || selectedStartingLevel || student.current_level || 'Desbravador') as StudentLevel,
    };
  }, [student, track, selectedStartingLevel]);

  const handleStartSession = async (overrideLevel?: '' | StudentLevel) => {
    const levelToUse = overrideLevel !== undefined ? overrideLevel : selectedStartingLevel;
    setIsStartingSession(true);
    setErrorMessage(null);
    try {
      const data = await api.startAdaptiveSession({
        assessment_id: stableAssessmentId,
        student_id: student.id,
        track,
        ...(levelToUse ? { starting_level: levelToUse } : {}),
      });
      setSession(data.session);
      setCurrentQuestion(data.question);
      setAwaitingStart(false);
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || 'Erro ao iniciar o MAPA adaptativo.');
    } finally {
      setIsStartingSession(false);
    }
  };

  // Check for unfinished session on mount - GUARANTEED to execute ONCE only
  useEffect(() => {
    if (isInitializedRef.current) return;
    isInitializedRef.current = true;

    api
      .checkAdaptiveSession({
        assessment_id: stableAssessmentId,
        student_id: student.id,
        track,
      })
      .then((check) => {
        if (check.resumed && check.session && check.question) {
          setSession(check.session);
          setCurrentQuestion(check.question);
          setAwaitingStart(false);
          return;
        }
        if (check.can_override_level === false) {
          void handleStartSession('');
          return;
        }
        setAwaitingStart(true);
      })
      .catch((err) => {
        console.error(err);
        setErrorMessage(err.message || 'Erro ao iniciar o MAPA adaptativo.');
      });
  }, [student.id, track, stableAssessmentId]);

  // Shared helper to commit an adaptive step outcome (SEM auto-avanço — aluno clica em Avançar/Concluir Trilha)
  const commitAdaptiveAnswer = async (params: {
    selectedOptionId: string;
    isCorrect: boolean;
    explanation: string;
    overrideIsCorrect?: boolean;
    speechScore?: number;
    evaluationMode: 'option' | 'speech_ai' | 'presencial';
  }) => {
    if (!session || !currentQuestion) return;

    setIsAnswerCommitted(false);
    setIsNextFinalStep(false);

    const outcome = await api.answerAdaptiveQuestion({
      session_id: session.id,
      question_id: currentQuestion.id,
      selected_option_id: params.selectedOptionId,
      student_id: student.id,
      track,
      evaluation_mode: params.evaluationMode,
      ...(typeof params.speechScore === 'number' ? { speech_score: params.speechScore } : {}),
      ...(params.evaluationMode === 'speech_ai' && params.explanation
        ? { speech_feedback: params.explanation }
        : {}),
      ...(typeof params.overrideIsCorrect === 'boolean'
        ? { override_is_correct: params.overrideIsCorrect }
        : {}),
    });

    if (outcome.transitionNote) {
      setTransitionNote(outcome.transitionNote);
    }

    setSession(outcome.session);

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

    setFeedback({
      isCorrect: params.isCorrect,
      explanation: params.explanation,
      correctOptionId: currentQuestion.correct_option_id,
      speechScore: params.speechScore,
      evaluationMode: params.evaluationMode,
    });
    setIsNextFinalStep(Boolean(outcome.isFinished));
    setIsAnswerCommitted(true);
    setIsSubmitting(false);

    // Se a trilha encerrou nesta resposta, sincroniza imediatamente aluno + status concluído no estado do App
    if (outcome.isFinished && outcome.updatedStudent && !hasNotifiedFinishRef.current) {
      hasNotifiedFinishRef.current = true;
      setUpdatedStudent(outcome.updatedStudent);
      onTestFinished(
        outcome.updatedStudent,
        outcome.determinedZdp,
        outcome.updatedAssessment
      );
    }
  };

  // PASSO 1 (Seleção): aluno seleciona/troca a alternativa livremente antes de confirmar
  const handleSelectOption = (optId: string) => {
    if (!session || !currentQuestion || isSubmitting || feedback) return;
    setSelectedOptionId(optId);
    setErrorMessage(null);
  };

  // PASSO 2 (Confirmação explícita "Responder"): envia ao backend e exibe feedback visual
  const handleConfirmSelectedOption = async () => {
    if (!session || !currentQuestion || !selectedOptionId || isSubmitting || feedback) return;

    stopAudioPlayback();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const isCorrect = currentQuestion.correct_option_id === selectedOptionId;
      await commitAdaptiveAnswer({
        selectedOptionId,
        isCorrect,
        explanation: currentQuestion.explanation,
        evaluationMode: 'option',
      });
    } catch (err: any) {
      console.error('Error submitting adaptive answer:', err);
      setErrorMessage(err.message || 'Erro ao submeter resposta.');
      setIsSubmitting(false);
    }
  };

  // CLASSROOM FALLBACK HANDLER: Teacher marks Domina / Em desenvolvimento live
  const handlePresencialEvaluation = async (mastered: boolean) => {
    if (!session || !currentQuestion || isSubmitting || feedback || isEvaluatingSpeech) return;

    stopAudioPlayback();
    abortRecordingWithoutEvaluation();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await commitAdaptiveAnswer({
        selectedOptionId: mastered ? '__presencial_mastered__' : '__presencial_developing__',
        isCorrect: mastered,
        overrideIsCorrect: mastered,
        explanation: mastered
          ? 'Avaliação presencial registrada: estudante demonstrou domínio nesta competência.'
          : 'Avaliação presencial registrada: competência marcada em desenvolvimento para ajuste da ZDP.',
        evaluationMode: 'presencial',
      });
    } catch (err: any) {
      console.error('Error submitting live classroom evaluation:', err);
      setErrorMessage(err.message || 'Erro ao registrar avaliação presencial.');
      setIsSubmitting(false);
    }
  };

  // WEB SPEECH API HANDLER FOR audio_listen
  const handleToggleAudioListen = (speedOverride?: 0.85 | 1.0) => {
    if (!currentQuestion) return;
    const textToSpeak = currentQuestion.audio_text || currentQuestion.statement;
    if (!textToSpeak) return;

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setAudioSupportWarning(
        'Leitura por voz não suportada neste navegador. Utilize "Sem microfone / Avaliar presencialmente".'
      );
      return;
    }

    if (isSpeakingAudio && speedOverride === undefined) {
      stopAudioPlayback();
      return;
    }

    stopAudioPlayback();
    setAudioSupportWarning(null);

    const rate = speedOverride ?? audioSpeed;
    const targetLang = currentQuestion.audio_lang || (track === 'Inglês' ? 'en-US' : 'pt-BR');
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = targetLang;
    utterance.rate = rate;
    utterance.pitch = 1.0;

    // Prefer a matching language voice (neural/natural when available)
    try {
      const voices = window.speechSynthesis.getVoices();
      const langPrefix = targetLang.toLowerCase().split('-')[0];
      const exactVoices = voices.filter((v) => v.lang.toLowerCase() === targetLang.toLowerCase());
      const prefixVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
      const pool = exactVoices.length > 0 ? exactVoices : prefixVoices;
      const preferred =
        pool.find((v) => /natural|neural|google|microsoft|luciana|samantha/i.test(v.name)) ||
        pool[0];
      if (preferred) {
        utterance.voice = preferred;
      }
    } catch {}

    utterance.onstart = () => setIsSpeakingAudio(true);
    utterance.onend = () => setIsSpeakingAudio(false);
    utterance.onerror = () => setIsSpeakingAudio(false);

    setIsSpeakingAudio(true);
    window.speechSynthesis.speak(utterance);
  };

  // MEDIARECORDER HANDLERS FOR speech_record (Ephemeral RAM -> Gemini 2.5 Flash)
  const submitRecordedSpeechBlob = async (blob: Blob, mimeType: string) => {
    if (!session || !currentQuestion) return;

    if (blob.size < 256) {
      setSpeechNotice(
        'Áudio muito curto. Segure ou toque no microfone e leia em voz alta com clareza.'
      );
      return;
    }

    setIsEvaluatingSpeech(true);
    setIsSubmitting(true);
    setSpeechNotice(null);
    setErrorMessage(null);

    let base64Audio: string | null = null;
    try {
      base64Audio = await blobToBase64(blob);

      const evaluation: SpeechEvaluationResult = await api.evaluateSpeech({
        audioBase64: base64Audio,
        mimeType,
        expectedSpeech: currentQuestion.expected_speech || currentQuestion.statement,
        speechRubric: currentQuestion.speech_rubric,
        competencyCode: currentQuestion.skill_code,
        track,
      });

      // Release base64 immediately in client RAM as well (LGPD Art. 14)
      base64Audio = null;

      await commitAdaptiveAnswer({
        selectedOptionId: evaluation.mastered ? '__speech_mastered__' : '__speech_developing__',
        isCorrect: evaluation.mastered,
        overrideIsCorrect: evaluation.mastered,
        explanation: evaluation.feedback,
        speechScore: evaluation.score,
        evaluationMode: 'speech_ai',
      });
    } catch (err: any) {
      console.error('Speech evaluation error:', err);
      setSpeechNotice(
        err?.message ||
          'Não foi possível avaliar o áudio agora. Tente novamente ou use "Sem microfone / Avaliar presencialmente".'
      );
      setIsSubmitting(false);
    } finally {
      base64Audio = null;
      setIsEvaluatingSpeech(false);
    }
  };

  const stopSpeechRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        cleanupRecordingHardware();
      }
    } else {
      cleanupRecordingHardware();
    }
  };

  const startSpeechRecording = async () => {
    if (isRecordingSpeech || isEvaluatingSpeech || isSubmitting || feedback) return;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setSpeechNotice(
        'Microfone não disponível neste dispositivo/navegador. Use "Sem microfone / Avaliar presencialmente" abaixo.'
      );
      setShowPresencialFallback(true);
      return;
    }

    stopAudioPlayback();
    setSpeechNotice(null);
    setErrorMessage(null);
    skipRecordingEvaluationRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const chosenMimeType = pickPreferredRecordingMimeType();
      const recorder = new MediaRecorder(
        stream,
        MediaRecorder.isTypeSupported(chosenMimeType) ? { mimeType: chosenMimeType } : undefined
      );
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const shouldSkip = skipRecordingEvaluationRef.current;
        const effectiveMime = recorder.mimeType || chosenMimeType || 'audio/webm';
        const recordedBlob =
          audioChunksRef.current.length > 0
            ? new Blob(audioChunksRef.current, { type: effectiveMime })
            : null;

        cleanupRecordingHardware();

        if (!shouldSkip && recordedBlob) {
          void submitRecordedSpeechBlob(recordedBlob, effectiveMime);
        }
      };

      recorder.start();
      setIsRecordingSpeech(true);
      setRecordingSeconds(0);
      holdStartTimeRef.current = Date.now();

      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_SPEECH_RECORD_SECONDS) {
            stopSpeechRecording();
            return MAX_SPEECH_RECORD_SECONDS;
          }
          return next;
        });
      }, 1000);
    } catch (err: any) {
      cleanupRecordingHardware();
      setSpeechNotice(
        'Permissão de microfone recusada ou dispositivo sem microfone. Utilize a opção "Sem microfone / Avaliar presencialmente".'
      );
      setShowPresencialFallback(true);
    }
  };

  // Supports both tap-to-toggle AND press-and-hold (> 450ms) cleanly
  const handleMicPointerDown = () => {
    if (isEvaluatingSpeech || isSubmitting || feedback) return;
    if (isRecordingSpeech) {
      stopSpeechRecording();
      return;
    }
    void startSpeechRecording();
  };

  const handleMicPointerUp = () => {
    if (!isRecordingSpeech) return;
    const heldMs = Date.now() - holdStartTimeRef.current;
    if (heldMs >= 450) {
      stopSpeechRecording();
    }
  };

  const formatBadgeLabel: Record<MapaQuestionFormat, string> = {
    multiple_choice: 'Texto',
    visual_svg: 'Visual Interativo',
    audio_listen: 'Escuta Ativa',
    speech_record: 'Leitura e Fala',
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-7 space-y-5 shadow-2xl border border-slate-100 max-h-[92vh] flex flex-col justify-between overflow-y-auto">
        {/* Top Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Compass className="w-5 h-5" />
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
            onClick={() => {
              stopAudioPlayback();
              abortRecordingWithoutEvaluation();
              onClose();
            }}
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
              Fechar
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
            {(() => {
              const effectiveStudent = updatedStudent || student;
              const consolidated = calculateConsolidatedStudentLevel(
                effectiveStudent.track_levels,
                effectiveStudent.current_level
              );
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Nível Obtido em {track}
                    </span>
                    <div className="flex items-center gap-3">
                      <LevelBadge level={finalZdp.new_level} size="lg" />
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {consolidated.isCompleteCycle
                        ? `Ciclo completo (4/4 trilhas)! Seu nível geral consolidado foi atualizado para ${consolidated.consolidatedLevel}.`
                        : `Diagnóstico em andamento (${consolidated.evaluatedTracksCount}/4 trilhas). Seu nível geral será consolidado ao finalizar todas as 4 trilhas do ciclo.`}
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Fronteira da Aprendizagem
                    </span>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-emerald-700">
                        Domina com autonomia: <strong>{finalZdp.mastered_skill}</strong>
                      </p>
                      <p className="text-xs font-bold text-blue-700">
                        Desafio Imediato (ZDP): <strong>{finalZdp.proximal_skill}</strong>
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Ponto de apoio para o planejamento da próxima aula.
                    </p>
                  </div>
                </div>
              );
            })()}

            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-900 leading-relaxed">
              <strong>Parecer da Matriz ATIVA:</strong> {finalZdp.rationale}
            </div>

            {/* Expandable Session Answer Review */}
            {session && session.history.length > 0 && (
              <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
                <button
                  type="button"
                  onClick={() => setShowSessionReview((prev) => !prev)}
                  aria-expanded={showSessionReview}
                  className="w-full px-4 py-3.5 min-h-[44px] flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-800 tabular-nums">
                    Revisar respostas desta sessão ({session.history.filter((h) => h.is_correct).length}/
                    {session.history.length} acertos)
                  </div>
                  {showSessionReview ? (
                    <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                </button>

                {showSessionReview && (
                  <ol className="divide-y divide-slate-100 border-t border-slate-100 max-h-64 overflow-y-auto">
                    {session.history.map((item, idx) => (
                      <li key={`${item.question_id}-${idx}`} className="p-3.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-slate-700 tabular-nums">
                            Q{idx + 1} · {item.skill_code}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              item.is_correct ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {item.is_correct ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                            <span>{item.is_correct ? 'Acertou' : 'Em desenvolvimento'}</span>
                          </span>
                        </div>
                        {item.statement && (
                          <p className="text-slate-800 font-medium leading-snug">{item.statement}</p>
                        )}
                        {item.selected_option_text && (
                          <p className="text-slate-600">
                            <span className="font-semibold text-slate-700">Resposta: </span>
                            {item.selected_option_text}
                          </p>
                        )}
                        {!item.is_correct && item.correct_option_text && (
                          <p className="text-slate-600">
                            <span className="font-semibold text-slate-700">Esperado: </span>
                            {item.correct_option_text}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
              {nextPendingTrack && onAdvanceToNextTrack ? (
                <>
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full sm:w-auto px-5 py-3 min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition cursor-pointer whitespace-nowrap"
                  >
                    Voltar ao Painel
                  </button>
                  <button
                    type="button"
                    onClick={onAdvanceToNextTrack}
                    className="w-full sm:w-auto px-6 py-3 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <span>
                      Ir para próxima trilha ({nextPendingTrack.track})
                      {remainingTracksCount > 1 ? ` · ${remainingTracksCount} restantes` : ''}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-6 py-3 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm transition cursor-pointer whitespace-nowrap"
                >
                  Concluir e Salvar no Portfólio
                </button>
              )}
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
                <div className="flex items-center gap-1.5">
                  {activeFormat !== 'multiple_choice' && (
                    <span className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                      {formatBadgeLabel[activeFormat]}
                    </span>
                  )}
                  <div className="flex items-center gap-1.5 text-blue-700 font-bold text-xs bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Nível: {currentQuestion.level}</span>
                  </div>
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

            {/* MULTIMODAL 1: visual_svg — Sanitized Inline SVG Visual Card */}
            {activeFormat === 'visual_svg' && sanitizedVisualSvg && (
              <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs flex flex-col items-center justify-center">
                <div
                  className="w-full flex items-center justify-center [&>svg]:max-w-full [&>svg]:max-h-56 [&>svg]:h-auto [&>svg]:w-auto"
                  aria-label="Ilustração vetorial da questão"
                  dangerouslySetInnerHTML={{ __html: sanitizedVisualSvg }}
                />
              </div>
            )}

            {/* MULTIMODAL 2: audio_listen — Modern Web Speech API Player */}
            {activeFormat === 'audio_listen' && (
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-blue-50/80 via-indigo-50/50 to-white border border-blue-200/80 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleAudioListen()}
                    disabled={!!feedback}
                    className={`flex items-center justify-center gap-3 px-5 py-3.5 rounded-2xl font-bold text-sm shadow-sm transition cursor-pointer disabled:opacity-60 ${
                      isSpeakingAudio
                        ? 'bg-indigo-700 hover:bg-indigo-800 text-white ring-4 ring-indigo-200'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    {isSpeakingAudio ? (
                      <>
                        <Square className="w-4 h-4 fill-current" />
                        <span>Parar Áudio</span>
                        <span className="flex items-end gap-0.5 h-4 ml-1" aria-hidden="true">
                          <span className="w-1 h-2 bg-white/90 rounded-full animate-bounce" />
                          <span className="w-1 h-4 bg-white rounded-full animate-pulse" />
                          <span className="w-1 h-3 bg-white/90 rounded-full animate-bounce" />
                        </span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-5 h-5" />
                        <span>Ouvir Áudio</span>
                      </>
                    )}
                  </button>

                  {/* Speed Control: Normal (1.0x) / Lento (0.85x) */}
                  <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 self-start sm:self-auto">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2">
                      Velocidade
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAudioSpeed(1.0);
                        if (isSpeakingAudio) handleToggleAudioListen(1.0);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        audioSpeed === 1.0
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Normal (1.0x)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAudioSpeed(0.85);
                        if (isSpeakingAudio) handleToggleAudioListen(0.85);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        audioSpeed === 0.85
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Lento (0.85x)
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500">
                  Idioma da narração:{' '}
                  <strong className="text-slate-700">
                    {(currentQuestion.audio_lang || (track === 'Inglês' ? 'en-US' : 'pt-BR')) === 'en-US'
                      ? 'Inglês (en-US)'
                      : 'Português (pt-BR)'}
                  </strong>
                  . Você pode ouvir quantas vezes precisar antes de responder.
                </p>

                {audioSupportWarning && (
                  <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    {audioSupportWarning}
                  </p>
                )}
              </div>
            )}

            {/* MULTIMODAL 3: speech_record — Tactile Microphone + Gemini 2.5 Flash Ephemeral Evaluation */}
            {activeFormat === 'speech_record' && (
              <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-50 via-blue-50/40 to-white border border-slate-200 space-y-4">
                {currentQuestion.expected_speech && (
                  <div className="p-4 rounded-2xl bg-white border border-blue-100 shadow-2xs text-center space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">
                      Leia ou fale em voz alta
                    </span>
                    <p className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug font-['Outfit']">
                      “{currentQuestion.expected_speech}”
                    </p>
                    {currentQuestion.speech_rubric && (
                      <p className="text-[11px] text-slate-500 pt-1">
                        Critério observado: {currentQuestion.speech_rubric}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-col items-center justify-center gap-3 py-1">
                  <button
                    type="button"
                    onPointerDown={handleMicPointerDown}
                    onPointerUp={handleMicPointerUp}
                    onPointerCancel={handleMicPointerUp}
                    disabled={isEvaluatingSpeech || isSubmitting || !!feedback}
                    className={`w-full sm:w-auto min-w-[260px] px-6 py-4 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-3 shadow-md transition select-none touch-none cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                      isRecordingSpeech
                        ? 'bg-rose-600 hover:bg-rose-700 text-white ring-4 ring-rose-200 animate-pulse'
                        : isEvaluatingSpeech
                        ? 'bg-indigo-600 text-white'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    {isEvaluatingSpeech ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Analisando fala com IA...</span>
                      </>
                    ) : isRecordingSpeech ? (
                      <>
                        <Square className="w-4 h-4 fill-current" />
                        <span>
                          Gravando ({String(recordingSeconds).padStart(2, '0')}s /{' '}
                          {MAX_SPEECH_RECORD_SECONDS}s) — Toque para enviar
                        </span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-5 h-5" />
                        <span>Segurar / Tocar para Falar</span>
                      </>
                    )}
                  </button>

                  <p className="text-[11px] text-slate-500 text-center max-w-md">
                    Processamento efêmero em memória (LGPD): o áudio nunca é salvo no servidor nem no banco de dados.
                  </p>
                </div>

                {speechNotice && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                    <MicOff className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{speechNotice}</span>
                  </div>
                )}
              </div>
            )}

            {/* Instruction Cue for option-based questions */}
            {!feedback && activeFormat !== 'speech_record' && currentQuestion.options.length > 0 && (
              <div className="text-[11px] text-slate-500 font-medium flex items-center gap-1.5 px-1">
                <Sparkles className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>
                  1) Selecione uma alternativa (você pode trocar antes de confirmar) e 2) clique em <strong>Responder</strong>.
                </span>
              </div>
            )}

            {/* Options List - Rendered for multiple_choice, visual_svg, audio_listen */}
            {activeFormat !== 'speech_record' && currentQuestion.options.length > 0 && (
              <div className="space-y-2.5">
                {currentQuestion.options.map((opt) => {
                  const isSelected = selectedOptionId === opt.id;
                  let optionStyle =
                    'bg-white border-slate-200 hover:border-blue-400 hover:bg-blue-50/30 text-slate-800';

                  if (feedback) {
                    if (opt.id === feedback.correctOptionId) {
                      optionStyle =
                        'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold ring-2 ring-emerald-400/30';
                    } else if (isSelected && !feedback.isCorrect) {
                      optionStyle =
                        'bg-rose-50 border-rose-400 text-rose-950 font-bold ring-2 ring-rose-400/30';
                    } else {
                      optionStyle = 'bg-slate-50/60 border-slate-200 text-slate-400 opacity-60';
                    }
                  } else if (isSelected) {
                    optionStyle =
                      'bg-blue-50 border-blue-600 text-blue-950 font-bold ring-2 ring-blue-500/25';
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectOption(opt.id)}
                      disabled={isSubmitting || !!feedback}
                      aria-pressed={isSelected}
                      className={`w-full p-3.5 sm:p-4 min-h-[52px] rounded-2xl border text-left text-xs sm:text-sm transition flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default ${optionStyle}`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-7 h-7 rounded-xl font-bold flex items-center justify-center uppercase text-xs transition shrink-0 ${
                            feedback && opt.id === feedback.correctOptionId
                              ? 'bg-emerald-600 text-white'
                              : feedback && isSelected && !feedback.isCorrect
                              ? 'bg-rose-600 text-white'
                              : isSelected
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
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

                {/* PASSO 2: Botão explícito "Responder" (habilitado apenas quando uma alternativa está selecionada) */}
                {!feedback && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleConfirmSelectedOption()}
                      disabled={!selectedOptionId || isSubmitting}
                      className="w-full sm:w-auto px-6 py-3 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-xs sm:text-sm shadow-sm transition cursor-pointer disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Enviando resposta...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Responder</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* MANDATORY CLASSROOM FALLBACK for audio_listen & speech_record */}
            {!feedback && (activeFormat === 'audio_listen' || activeFormat === 'speech_record') && (
              <div className="pt-1 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setShowPresencialFallback((prev) => !prev)}
                    disabled={isSubmitting || isEvaluatingSpeech}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1.5 underline decoration-dotted underline-offset-4 transition cursor-pointer disabled:opacity-50"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Sem microfone / Avaliar presencialmente</span>
                  </button>
                </div>

                {showPresencialFallback && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 animate-in fade-in duration-150">
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      <strong>Observação presencial do educador:</strong> ouça o estudante ao vivo e registre diretamente o resultado no motor adaptativo da ZDP.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handlePresencialEvaluation(true)}
                        disabled={isSubmitting || isEvaluatingSpeech}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Domina</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePresencialEvaluation(false)}
                        disabled={isSubmitting || isEvaluatingSpeech}
                        className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition cursor-pointer disabled:opacity-50"
                      >
                        <HelpCircle className="w-4 h-4" />
                        <span>Em desenvolvimento</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PASSO 3: Feedback pedagógico + botão explícito "Avançar" ou "Concluir Trilha" (SEM auto-avanço) */}
            {feedback && (
              <div
                className={`p-4 rounded-2xl border text-xs leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in slide-in-from-bottom-2 duration-200 ${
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
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                      <p className="font-extrabold text-sm">
                        {feedback.evaluationMode === 'speech_ai'
                          ? feedback.isCorrect
                            ? 'Domínio na Fala / Leitura!'
                            : 'Fala em Desenvolvimento'
                          : feedback.evaluationMode === 'presencial'
                          ? feedback.isCorrect
                            ? 'Presencial: Domina'
                            : 'Presencial: Em desenvolvimento'
                          : feedback.isCorrect
                          ? 'Acertou!'
                          : 'Não foi desta vez — veja a explicação'}
                      </p>
                      {typeof feedback.speechScore === 'number' && (
                        <span className="text-[11px] font-bold text-slate-700 tabular-nums">
                          · Nota oral: {feedback.speechScore}/100
                        </span>
                      )}
                    </div>
                    <p className="text-xs opacity-95 leading-relaxed">{feedback.explanation}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAdvanceAfterFeedback}
                  disabled={!isAnswerCommitted || isSubmitting}
                  className="w-full sm:w-auto shrink-0 px-5 py-3 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold text-xs shadow-sm inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                >
                  <span>{isNextFinalStep ? 'Concluir Trilha' : 'Avançar'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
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
        ) : awaitingStart ? (
          <div className="space-y-5 py-2 animate-in fade-in duration-200">
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Pronto para iniciar o MAPA de {track}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Estudante: <strong>{student.name}</strong>
                    {typeof student.age === 'number' && student.age > 0 ? ` • ${student.age} anos` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100">
                  <span className="font-mono">{previewStartingSkill.code}</span>
                  <span>•</span>
                  <span>{previewStartingSkill.level}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200/70 space-y-1.5">
                <label
                  htmlFor="mapa-starting-level"
                  className="block text-xs font-bold text-slate-700"
                >
                  Nível inicial
                </label>
                <select
                  id="mapa-starting-level"
                  value={selectedStartingLevel}
                  onChange={(e) => setSelectedStartingLevel(e.target.value as '' | StudentLevel)}
                  disabled={isStartingSession}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition"
                >
                  <option value="">Automático (por histórico/idade)</option>
                  {VALID_STUDENT_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {selectedStartingLevel
                    ? `Ajuste manual ativo: inicia na primeira competência de ${selectedStartingLevel} (${previewStartingSkill.code}).`
                    : `No modo automático, o ponto de partida usa o histórico na trilha ou a idade do estudante (${previewStartingSkill.code} — ${previewStartingSkill.level}). Ajuste acima apenas em casos de defasagem ou avanço escolar.`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={isStartingSession}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleStartSession()}
                disabled={isStartingSession}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                {isStartingSession ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Iniciando...</span>
                  </>
                ) : (
                  <>
                    <span>Iniciar MAPA</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-12 text-center text-xs text-slate-400 space-y-3">
            <RefreshCw className="w-7 h-7 animate-spin mx-auto text-blue-600" />
            <p className="font-semibold text-slate-600 text-sm">
              Carregando banco de questões adaptativas...
            </p>
            <p className="text-[11px] text-slate-400">
              Configurando competência inicial conforme idade e nível do estudante.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
