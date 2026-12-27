import type {
  AdaptiveQuestion,
  AdaptiveTestSession,
  KnowledgeTrack,
  Student,
  StudentLevel,
} from '../types/index.js';
import { MAPA_COMPETENCY_TREE, isMapaEvaluatedTrack } from './ativaMatrix.js';
import {
  COMPREHENSIVE_QUESTIONS,
  VALID_STUDENT_LEVELS,
  findQuestionById,
  getFirstSkillForLevel,
  getNextUnaskedQuestion,
  getOrderedSkillsForTrack,
  getQuestionsForSkill,
  getStartingSkillForStudent,
  isValidStudentLevel,
} from './allCompetencyBank.js';

export {
  VALID_STUDENT_LEVELS,
  getFirstSkillForLevel,
  getStartingSkillForStudent,
  isValidStudentLevel,
};

export interface AdaptiveStepOutcome {
  session: AdaptiveTestSession;
  isFinished: boolean;
  nextQuestion?: AdaptiveQuestion;
  determinedZdp?: {
    mastered_skill: string;
    proximal_skill: string;
    new_level: StudentLevel;
    score: number;
    rationale: string;
  };
  transitionNote?: string;
}

/**
 * Starts an adaptive MAPA test session for a student.
 * Restrito exclusivamente às 4 trilhas cognitivas mensuráveis: Leitura, Matemática, Redação e Inglês.
 * - Prioridade 1: Override manual do professor (`startingLevel`).
 * - Prioridade 2: Se o estudante já possui `mastered_skills` na trilha, inicia na competência seguinte.
 * - Prioridade 3: No 1º MAPA, utiliza a idade como critério primário (ou `current_level` se idade ausente).
 */
export function initializeAdaptiveSession(params: {
  sessionId: string;
  assessmentId: string;
  student: Student | null | undefined;
  track: KnowledgeTrack;
  startingLevel?: StudentLevel | null;
}): { session: AdaptiveTestSession; question: AdaptiveQuestion } {
  const track = params.track || 'Leitura';
  if (!isMapaEvaluatedTrack(track)) {
    throw new Error(
      `A trilha "${track}" não participa da prova adaptativa de múltipla escolha do MAPA. Trilhas avaliadas: Leitura, Matemática, Redação e Inglês.`
    );
  }
  const orderedSkills = getOrderedSkillsForTrack(track);
  const startingSkillCode = getStartingSkillForStudent(
    params.student,
    track,
    params.startingLevel
  );

  const initialSkillIndex = Math.max(0, orderedSkills.indexOf(startingSkillCode));
  const activeSkillCode = orderedSkills[initialSkillIndex] || orderedSkills[0];

  const initialQuestion = getNextUnaskedQuestion(activeSkillCode, [], 0);

  const session: AdaptiveTestSession = {
    id: params.sessionId,
    assessment_id: params.assessmentId || `mapa-${Date.now()}`,
    student_id: params.student?.id || 'std-1',
    track,
    current_skill_index: initialSkillIndex,
    tested_skills: [activeSkillCode],
    skill_consecutive_hits: {},
    skill_consecutive_misses: {},
    is_finished: false,
    started_at: new Date().toISOString(),
    history: [],
  };

  return { session, question: initialQuestion };
}

/**
 * Evaluates student answer according to the exact adaptive rules:
 * 1. 1st wrong on competency C -> next question is on SAME competency C.
 * 2. 2nd consecutive wrong on competency C -> regress to previous competency (C - 1).
 *    (If already at baseline C0, finished as starting from zero).
 * 3. 1st correct on competency C -> next question is on SAME competency C.
 * 4. 2nd consecutive correct on competency C -> advance to next competency (C + 1).
 * 5. Stopping criterion: Student has 2 consecutive hits on C AND 2 consecutive misses on C+1!
 */
export function processAdaptiveAnswer(
  session: AdaptiveTestSession,
  questionId: string,
  selectedOptionId: string,
  student?: Student | null,
  overrideIsCorrect?: boolean,
  meta?: {
    evaluationMode?: 'option' | 'speech_ai' | 'presencial';
    speechScore?: number;
    speechFeedback?: string;
  }
): AdaptiveStepOutcome {
  const track = session.track || 'Leitura';
  if (!isMapaEvaluatedTrack(track)) {
    throw new Error(
      `A trilha "${track}" não participa da prova adaptativa de múltipla escolha do MAPA. Trilhas avaliadas: Leitura, Matemática, Redação e Inglês.`
    );
  }
  const orderedSkills = getOrderedSkillsForTrack(track);

  // Find question in bank using comprehensive search
  const question =
    findQuestionById(questionId) ||
    COMPREHENSIVE_QUESTIONS.find((q) => q.id === questionId) ||
    getQuestionsForSkill(orderedSkills[session.current_skill_index] || 'L1')[0];

  const currentSkillCode = question?.skill_code || orderedSkills[session.current_skill_index] || 'L1';
  const isCorrect =
    typeof overrideIsCorrect === 'boolean'
      ? overrideIsCorrect
      : question
      ? question.correct_option_id === selectedOptionId ||
        question.options.find((o) => o.id === selectedOptionId)?.text ===
          question.options.find((o) => o.id === question.correct_option_id)?.text
      : false;

  const selectedOption = question?.options.find((o) => o.id === selectedOptionId);
  const correctOption = question?.options.find((o) => o.id === question.correct_option_id);
  const inferredEvaluationMode: 'option' | 'speech_ai' | 'presencial' =
    meta?.evaluationMode ||
    (selectedOptionId.startsWith('__speech_')
      ? 'speech_ai'
      : selectedOptionId.startsWith('__presencial_')
      ? 'presencial'
      : 'option');

  const selectedOptionText =
    selectedOption?.text ||
    (inferredEvaluationMode === 'speech_ai'
      ? isCorrect
        ? 'Leitura/fala avaliada como dominada pela IA'
        : 'Leitura/fala avaliada em desenvolvimento pela IA'
      : inferredEvaluationMode === 'presencial'
      ? isCorrect
        ? 'Avaliação presencial: Domina'
        : 'Avaliação presencial: Em desenvolvimento'
      : undefined);

  const correctOptionText =
    correctOption?.text ||
    question?.expected_speech ||
    undefined;

  // Record in history with rich pedagogical metadata
  session.history.push({
    question_id: questionId,
    skill_code: currentSkillCode,
    is_correct: isCorrect,
    timestamp: new Date().toISOString(),
    selected_option_id: selectedOptionId,
    selected_option_text: selectedOptionText,
    correct_option_id: question?.correct_option_id,
    correct_option_text: correctOptionText,
    statement: question?.statement,
    skill_name: question?.skill_name,
    level: question?.level,
    format: question?.format || 'multiple_choice',
    explanation: question?.explanation,
    evaluation_mode: inferredEvaluationMode,
    ...(typeof meta?.speechScore === 'number' ? { speech_score: meta.speechScore } : {}),
    ...(meta?.speechFeedback ? { speech_feedback: meta.speechFeedback } : {}),
  });

  // Update consecutive hit/miss streaks for currentSkillCode
  if (isCorrect) {
    session.skill_consecutive_hits[currentSkillCode] =
      (session.skill_consecutive_hits[currentSkillCode] || 0) + 1;
    session.skill_consecutive_misses[currentSkillCode] = 0;
  } else {
    session.skill_consecutive_misses[currentSkillCode] =
      (session.skill_consecutive_misses[currentSkillCode] || 0) + 1;
    session.skill_consecutive_hits[currentSkillCode] = 0;
  }

  const currentHits = session.skill_consecutive_hits[currentSkillCode] || 0;
  const currentMisses = session.skill_consecutive_misses[currentSkillCode] || 0;

  const currentIdx = Math.max(0, orderedSkills.indexOf(currentSkillCode));
  let transitionNote = '';

  // CHECK STOPPING CRITERION:
  // "O resultado do MAPA se dá quando um aluno acerta duas questões consecutivas de uma mesma competência
  // e erra duas questões consecutivas de uma competência imediatamente posterior."
  for (let i = 0; i < orderedSkills.length - 1; i++) {
    const k = orderedSkills[i];
    const kNext = orderedSkills[i + 1];

    const hitsK = session.skill_consecutive_hits[k] || 0;
    const missesKNext = session.skill_consecutive_misses[kNext] || 0;

    if (hitsK >= 2 && missesKNext >= 2) {
      session.is_finished = true;
      session.finished_at = new Date().toISOString();
      const nodeMastered = MAPA_COMPETENCY_TREE.find((n) => n.code === k);
      const nodeProximal = MAPA_COMPETENCY_TREE.find((n) => n.code === kNext);

      const determinedZdp = {
        mastered_skill: k,
        proximal_skill: kNext,
        new_level: (nodeMastered?.level || student?.current_level || 'Desbravador') as StudentLevel,
        score: 86,
        rationale: `Critério diagnóstico atingido: o estudante dominou a competência ${k} (${nodeMastered?.name || ''}) com 2 acertos consecutivos e encontrou a fronteira da ZDP na competência posterior ${kNext} (${nodeProximal?.name || ''}) com 2 erros consecutivos. A competência a ser trabalhada em sala é ${kNext}.`,
      };

      session.detected_zdp = determinedZdp;
      return { session, isFinished: true, determinedZdp, transitionNote: 'MAPA concluído com fronteira de ZDP identificada!' };
    }
  }

  // Check if student is at absolute zero (failed 2 consecutively at baseline index 0)
  if (currentIdx === 0 && currentMisses >= 2) {
    session.is_finished = true;
    session.finished_at = new Date().toISOString();
    const baseCode = orderedSkills[0];
    const baseNode = MAPA_COMPETENCY_TREE.find((n) => n.code === baseCode);

    const determinedZdp = {
      mastered_skill: 'Partindo do Absoluto Zero',
      proximal_skill: baseCode,
      new_level: 'Desbravador' as StudentLevel,
      score: 60,
      rationale: `Diagnóstico de entrada: o estudante está partindo do absoluto zero na Trilha de ${track}. A primeira competência essencial a ser trabalhada em sala com instrução assistida é ${baseCode} (${baseNode?.name || ''}).`,
    };

    session.detected_zdp = determinedZdp;
    return {
      session,
      isFinished: true,
      determinedZdp,
      transitionNote: 'Diagnóstico inicial concluído: partindo do nível base.',
    };
  }

  // Check if student reached top of track and mastered last competency
  if (currentIdx === orderedSkills.length - 1 && currentHits >= 2) {
    session.is_finished = true;
    session.finished_at = new Date().toISOString();
    const topCode = orderedSkills[orderedSkills.length - 1];
    const topNode = MAPA_COMPETENCY_TREE.find((n) => n.code === topCode);

    const determinedZdp = {
      mastered_skill: topCode,
      proximal_skill: 'Trilha Consolidada (Pleno Domínio)',
      new_level: (topNode?.level || 'Astronauta') as StudentLevel,
      score: 100,
      rationale: `Excelente desempenho: o estudante dominou com louvor todas as competências avaliadas da Trilha de ${track}, culminando em ${topCode} (${topNode?.name || ''}).`,
    };

    session.detected_zdp = determinedZdp;
    return {
      session,
      isFinished: true,
      determinedZdp,
      transitionNote: 'Parabéns! Trilha dominada em nível máximo.',
    };
  }

  // STATE MACHINE FOR NEXT QUESTION:
  let nextSkillCode = currentSkillCode;
  let nextSkillIndex = currentIdx;

  if (isCorrect) {
    if (currentHits === 1) {
      // 1st hit -> stay on same competency to confirm mastery!
      nextSkillCode = currentSkillCode;
      nextSkillIndex = currentIdx;
      transitionNote = `Acerto registrado! Confirmando domínio na mesma competência (${currentSkillCode}).`;
    } else if (currentHits >= 2) {
      // 2 consecutive hits -> competency mastered! Advance to posterior competency
      if (currentIdx < orderedSkills.length - 1) {
        nextSkillIndex = currentIdx + 1;
        nextSkillCode = orderedSkills[nextSkillIndex];
        transitionNote = `Domínio confirmado em ${currentSkillCode}! Avançando para competência posterior (${nextSkillCode}).`;
      }
    }
  } else {
    if (currentMisses === 1) {
      // 1st miss -> stay on same competency
      nextSkillCode = currentSkillCode;
      nextSkillIndex = currentIdx;
      transitionNote = `Questão incorreta. Apresentando nova oportunidade na mesma competência (${currentSkillCode}).`;
    } else if (currentMisses >= 2) {
      // 2 consecutive misses -> regress to previous competency
      if (currentIdx > 0) {
        nextSkillIndex = currentIdx - 1;
        nextSkillCode = orderedSkills[nextSkillIndex];
        transitionNote = `2 erros consecutivos em ${currentSkillCode}. Retornando para competência anterior (${nextSkillCode}) para identificar base.`;
      }
    }
  }

  // If transitioning to a different competency, initialize consecutive streaks cleanly
  if (nextSkillCode !== currentSkillCode) {
    if (session.skill_consecutive_hits[nextSkillCode] === undefined) {
      session.skill_consecutive_hits[nextSkillCode] = 0;
    }
    if (session.skill_consecutive_misses[nextSkillCode] === undefined) {
      session.skill_consecutive_misses[nextSkillCode] = 0;
    }
  }

  // Update session current skill index and tested list
  session.current_skill_index = nextSkillIndex;
  if (!session.tested_skills.includes(nextSkillCode)) {
    session.tested_skills.push(nextSkillCode);
  }

  // Select next candidate question for nextSkillCode not yet answered
  const answeredQuestionIds = session.history.map((h) => h.question_id);
  const nextQuestion = getNextUnaskedQuestion(
    nextSkillCode,
    answeredQuestionIds,
    session.history.length
  );

  return {
    session,
    isFinished: false,
    nextQuestion,
    transitionNote,
  };
}
