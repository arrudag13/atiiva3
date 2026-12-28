import type {
  Activity,
  AdaptiveQuestion,
  KnowledgeTrack,
  MapaQuestion,
  MapaQuestionFormat,
  Student,
  StudentLevel,
} from '../types/index.js';
import {
  ATIVA_COMPETENCY_TREE,
  MAPA_COMPETENCY_TREE,
  isMapaEvaluatedTrack,
} from './ativaMatrix.js';
import { generateDynamicQuestion } from './questionGenerator.js';
import { sanitizeInlineSvg } from '../utils/svgSanitizer.js';

export type { MapaQuestion };
export type ModularMapaQuestion = MapaQuestion;

const OPTION_LETTERS = ['a', 'b', 'c', 'd', 'e'];
const COMPETENCY_NODE_BY_CODE = new Map(ATIVA_COMPETENCY_TREE.map((node) => [node.code, node]));

/**
 * Converte uma questão do schema modular JSON (data/mapa_questoes_*.json)
 * para o formato AdaptiveQuestion consumido pelo motor adaptativo e pela UI.
 * Mantém 100% de compatibilidade retroativa (assume format: 'multiple_choice' quando ausente).
 */
export function modularToAdaptiveQuestion(q: ModularMapaQuestion): AdaptiveQuestion {
  const node = COMPETENCY_NODE_BY_CODE.get(q.competencyCode);
  const format: MapaQuestionFormat = q.format || 'multiple_choice';
  const rawOptions = Array.isArray(q.options) ? q.options : [];
  const options = rawOptions.map((text, idx) => ({
    id: OPTION_LETTERS[idx] || String.fromCharCode(97 + idx),
    text,
  }));
  const rawIndex = typeof q.correctIndex === 'number' ? q.correctIndex : 0;
  const safeIndex =
    options.length > 0 && rawIndex >= 0 && rawIndex < options.length ? rawIndex : 0;
  const sanitizedSvg = q.visualSvg ? sanitizeInlineSvg(q.visualSvg) : undefined;

  return {
    id: q.id,
    skill_code: q.competencyCode,
    skill_name: node?.name || q.competencyCode,
    track: (q.track || node?.track || 'Leitura') as KnowledgeTrack,
    level: (q.level || node?.level || 'Desbravador') as StudentLevel,
    statement: q.stem,
    options,
    correct_option_id: options[safeIndex]?.id || 'a',
    explanation: q.explanation,
    format,
    ...(sanitizedSvg ? { visual_svg: sanitizedSvg } : {}),
    ...(q.audioText ? { audio_text: q.audioText } : {}),
    ...(q.audioLang ? { audio_lang: q.audioLang } : {}),
    ...(q.expectedSpeech ? { expected_speech: q.expectedSpeech } : {}),
    ...(q.speechRubric ? { speech_rubric: q.speechRubric } : {}),
  };
}

/**
 * Flag de segurança: ALLOW_PROCEDURAL_FALLBACK=false por padrão em produção.
 * Impede geração de questões metalinguísticas genéricas quando faltam questões fixas.
 */
export function isProceduralFallbackAllowed(): boolean {
  const raw =
    typeof process !== 'undefined' && process.env
      ? process.env.ALLOW_PROCEDURAL_FALLBACK
      : undefined;
  return String(raw || '').trim().toLowerCase() === 'true';
}

function logMapaCoverageAlert(params: {
  reason:
    | 'no_fixed_questions_for_skill'
    | 'insufficient_fixed_questions_for_skill'
    | 'fixed_pool_exhausted_for_skill';
  skillCode: string;
  availableFixedQuestions: number;
  fallbackAction: string;
}): void {
  const node = COMPETENCY_NODE_BY_CODE.get(params.skillCode);
  console.warn(
    JSON.stringify({
      level: 'warn',
      event: 'MAPA_COVERAGE_ALERT',
      reason: params.reason,
      skillCode: params.skillCode,
      track: node?.track || 'Desconhecida',
      studentLevel: node?.level || 'Desbravador',
      availableFixedQuestions: params.availableFixedQuestions,
      recommendedMinimum: 4,
      proceduralFallbackAllowed: false,
      fallbackAction: params.fallbackAction,
      timestamp: new Date().toISOString(),
    })
  );
}

// Helper to get all MAPA competency codes ordered by pedagogical progression for the 4 cognitive tracks
export function getOrderedSkillsForTrack(track: KnowledgeTrack): string[] {
  if (!isMapaEvaluatedTrack(track)) {
    return [];
  }
  const nodes = MAPA_COMPETENCY_TREE.filter((node) => node.track === track);
  return nodes.map((n) => n.code);
}

/**
 * Retorna a lista ordenada de códigos canônicos de competências de QUALQUER trilha ATIVA,
 * preservando exatamente as 6 colisões semânticas protegidas (H01/H1, H02/H2, H06/H6, H07/H7, MA07/MA7, D01/D1).
 */
export function getOrderedCompetenciesForTrack(track: KnowledgeTrack): string[] {
  return ATIVA_COMPETENCY_TREE.filter((node) => node.track === track).map((n) => n.code);
}

/**
 * Regra Cumulativa da ZDP por Trilha:
 * Se o estudante domina uma competência no índice `highestIdx` de uma trilha (`orderedSkills`),
 * TODAS as competências anteriores daquela mesma trilha (`0..highestIdx`) são consideradas
 * dominadas (por correspondência exata de código, preservando as 6 colisões protegidas).
 */
export function getCumulativeTrackMastery(
  masteredSkills?: readonly string[] | null,
  track?: KnowledgeTrack
): {
  orderedCodes: string[];
  highestMasteredIndex: number;
  masteredSet: Set<string>;
} {
  if (!track) {
    return {
      orderedCodes: [],
      highestMasteredIndex: -1,
      masteredSet: new Set<string>(),
    };
  }

  const orderedCodes = getOrderedCompetenciesForTrack(track);
  const rawSet = new Set(
    (Array.isArray(masteredSkills) ? masteredSkills : [])
      .map((code) => String(code || '').trim())
      .filter(Boolean)
  );

  let highestMasteredIndex = -1;
  for (let i = 0; i < orderedCodes.length; i++) {
    if (rawSet.has(orderedCodes[i])) {
      highestMasteredIndex = i;
    }
  }

  const masteredSet = new Set<string>();
  if (highestMasteredIndex >= 0) {
    for (let i = 0; i <= highestMasteredIndex; i++) {
      masteredSet.add(orderedCodes[i]);
    }
  }

  return {
    orderedCodes,
    highestMasteredIndex,
    masteredSet,
  };
}

/**
 * Expande o array `mastered_skills` aplicando a regra cumulativa da ZDP
 * (indices 0 até `highestIdx` na trilha alvo ou em todas as trilhas),
 * preservando todas as competências originais e as 6 colisões semânticas protegidas.
 */
export function expandCumulativeMasteredSkills(
  masteredSkills?: readonly string[] | null,
  targetTrack?: KnowledgeTrack
): string[] {
  const initialList = (Array.isArray(masteredSkills) ? masteredSkills : [])
    .map((code) => String(code || '').trim())
    .filter(Boolean);

  const resultSet = new Set<string>(initialList);
  const tracksToExpand: KnowledgeTrack[] = targetTrack
    ? [targetTrack]
    : Array.from(new Set(ATIVA_COMPETENCY_TREE.map((node) => node.track)));

  for (const trk of tracksToExpand) {
    const { masteredSet } = getCumulativeTrackMastery(initialList, trk);
    for (const code of masteredSet) {
      resultSet.add(code);
    }
  }

  return Array.from(resultSet);
}

export const VALID_STUDENT_LEVELS: readonly StudentLevel[] = [
  'Desbravador',
  'Mochileiro',
  'Navegador',
  'Mergulhador',
  'Alpinista',
  'Aviador',
  'Astronauta',
];

export const MAPA_CORE_TRACKS: readonly KnowledgeTrack[] = [
  'Leitura',
  'Matemática',
  'Redação',
  'Inglês',
];

export function isValidStudentLevel(value: unknown): value is StudentLevel {
  return typeof value === 'string' && (VALID_STUDENT_LEVELS as readonly string[]).includes(value);
}

export interface ConsolidatedLevelResult {
  /** Nível geral consolidado para persistir em `student.current_level`. */
  consolidatedLevel: StudentLevel;
  /** true somente quando TODAS as 4 trilhas do MAPA possuem nível avaliado. */
  isCompleteCycle: boolean;
  /** Quantidade de trilhas do MAPA já avaliadas (0 a 4). */
  evaluatedTracksCount: number;
  /** Total de trilhas do ciclo (4). */
  totalTracks: number;
  /** Níveis válidos registrados por trilha. */
  trackLevels: Partial<Record<KnowledgeTrack, StudentLevel>>;
  /** Média arredondada das trilhas avaliadas até o momento (para visualização diagnóstica). */
  partialAverageLevel: StudentLevel | null;
}

/**
 * Calcula o nível geral consolidado do estudante considerando TODAS as 4 trilhas do MAPA
 * (Desbravador=0 .. Astronauta=6):
 * - Enquanto houver trilhas pendentes (< 4 avaliadas): NÃO promove `current_level` a partir
 *   de 1 trilha isolada; mantém o nível consolidado anterior (`fallbackCurrentLevel`).
 * - Quando TODAS as 4 trilhas estiverem concluídas: calcula e consolida pela média dos índices
 *   das 4 trilhas (`Math.round(soma / 4)`).
 */
export function calculateConsolidatedStudentLevel(
  rawTrackLevels?: Partial<Record<KnowledgeTrack, StudentLevel>> | null,
  fallbackCurrentLevel?: StudentLevel | null
): ConsolidatedLevelResult {
  const safeFallback: StudentLevel = isValidStudentLevel(fallbackCurrentLevel)
    ? fallbackCurrentLevel
    : 'Desbravador';

  const cleanTrackLevels: Partial<Record<KnowledgeTrack, StudentLevel>> = {};
  const evaluatedIndices: number[] = [];

  for (const track of MAPA_CORE_TRACKS) {
    const lvl = rawTrackLevels?.[track];
    if (isValidStudentLevel(lvl)) {
      cleanTrackLevels[track] = lvl;
      evaluatedIndices.push(VALID_STUDENT_LEVELS.indexOf(lvl));
    }
  }

  const evaluatedTracksCount = evaluatedIndices.length;
  const totalTracks = MAPA_CORE_TRACKS.length;
  const isCompleteCycle = evaluatedTracksCount === totalTracks;

  let partialAverageLevel: StudentLevel | null = null;
  if (evaluatedTracksCount > 0) {
    const avgIdx = Math.round(
      evaluatedIndices.reduce((acc, idx) => acc + idx, 0) / evaluatedTracksCount
    );
    const clampedIdx = Math.max(0, Math.min(VALID_STUDENT_LEVELS.length - 1, avgIdx));
    partialAverageLevel = VALID_STUDENT_LEVELS[clampedIdx];
  }

  const consolidatedLevel: StudentLevel =
    isCompleteCycle && partialAverageLevel ? partialAverageLevel : safeFallback;

  return {
    consolidatedLevel,
    isCompleteCycle,
    evaluatedTracksCount,
    totalTracks,
    trackLevels: cleanTrackLevels,
    partialAverageLevel,
  };
}

/**
 * Verifica se uma avaliação MAPA já foi concluída por um estudante específico.
 */
export function isAssessmentCompletedForStudent(
  assessment?: {
    status?: string;
    completed_student_ids?: string[];
    student_statuses?: Record<string, string>;
  } | null,
  studentId?: string | null
): boolean {
  if (!assessment) return false;
  if (assessment.status === 'Aplicado' || assessment.status === 'completed') {
    return true;
  }
  if (!studentId) return false;
  if (
    Array.isArray(assessment.completed_student_ids) &&
    assessment.completed_student_ids.includes(studentId)
  ) {
    return true;
  }
  if (assessment.student_statuses?.[studentId] === 'completed') {
    return true;
  }
  return false;
}

export function getFirstSkillForLevel(
  track: KnowledgeTrack,
  level: StudentLevel
): string | undefined {
  const node = MAPA_COMPETENCY_TREE.find(
    (item) => item.track === track && item.level === level
  );
  return node?.code;
}

export function parseBirthDateToIso(input?: string | null): string | null {
  const raw = String(input || '').trim();
  if (!raw) return null;

  let year: number;
  let month: number;
  let day: number;

  const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const brMatch = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (brMatch) {
    day = Number(brMatch[1]);
    month = Number(brMatch[2]);
    year = Number(brMatch[3]);
  } else {
    return null;
  }

  if (year < 1920 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function calculateAgeFromBirthDate(
  birthDate?: string | null,
  referenceDate: Date = new Date()
): number | null {
  const iso = parseBirthDateToIso(birthDate);
  if (!iso) return null;

  const [y, m, d] = iso.split('-').map(Number);
  let age = referenceDate.getFullYear() - y;
  const monthDiff = referenceDate.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getDate() < d)) {
    age -= 1;
  }

  if (!Number.isFinite(age) || age < 1 || age > 100) {
    return null;
  }
  return age;
}

/**
 * Calcula a idade efetiva do aluno usando `birth_date` (prioridade) com fallback para `age` legado.
 */
export function getEffectiveStudentAge(
  student?: Pick<Student, 'birth_date' | 'age'> | null,
  referenceDate: Date = new Date()
): number | null {
  const computedAge = calculateAgeFromBirthDate(student?.birth_date, referenceDate);
  if (computedAge !== null) return computedAge;

  if (typeof student?.age === 'number' && Number.isFinite(student.age) && student.age > 0) {
    return Math.round(student.age);
  }
  return null;
}

/**
 * Mapeamento canônico de idade para o nível esperado na Matriz ATIVA (1º MAPA):
 * <= 8: Desbravador | 9: Mochileiro | 10: Navegador | 11: Mergulhador
 * 12: Alpinista | 13: Aviador | >= 14: Astronauta
 */
export function getExpectedLevelByAge(age?: number | null): StudentLevel {
  if (typeof age !== 'number' || !Number.isFinite(age) || age <= 8) {
    return 'Desbravador';
  }
  if (age === 9) return 'Mochileiro';
  if (age === 10) return 'Navegador';
  if (age === 11) return 'Mergulhador';
  if (age === 12) return 'Alpinista';
  if (age === 13) return 'Aviador';
  return 'Astronauta';
}

export interface StudentMapaLevelSuggestion {
  level: StudentLevel;
  isFirstMapa: boolean;
  effectiveAge: number | null;
  expectedAgeLevel: StudentLevel;
}

/**
 * Determina o nível sugerido (ZDP) para o aluno na criação do MAPA:
 * - 1º MAPA (sem `mastered_skills`): usa o nível esperado pela idade (`getExpectedLevelByAge`).
 * - MAPA 2+ (com `mastered_skills`): mantém a sugestão baseada no histórico real/ZDP do aluno.
 */
export function getSuggestedMapaLevelForStudent(
  student: Student | null | undefined,
  track?: KnowledgeTrack,
  referenceDate: Date = new Date()
): StudentMapaLevelSuggestion {
  const effectiveAge = getEffectiveStudentAge(student, referenceDate);
  const expectedAgeLevel = getExpectedLevelByAge(effectiveAge);
  const mastered = Array.isArray(student?.mastered_skills) ? student.mastered_skills : [];
  const isFirstMapa = mastered.length === 0;

  if (isFirstMapa) {
    const level: StudentLevel =
      effectiveAge !== null
        ? expectedAgeLevel
        : isValidStudentLevel(student?.current_level)
        ? student.current_level
        : 'Desbravador';

    return {
      level,
      isFirstMapa: true,
      effectiveAge,
      expectedAgeLevel: level,
    };
  }

  // Aluno já possui diagnóstico prévio (mastered_skills): preservar sugestão baseada no histórico real/ZDP
  if (track) {
    const orderedSkills = getOrderedSkillsForTrack(track);
    const hasTrackMastery = mastered.some((code) => orderedSkills.includes(code));
    if (hasTrackMastery) {
      const nextSkillCode = getStartingSkillForStudent(student, track);
      const nextNode = COMPETENCY_NODE_BY_CODE.get(nextSkillCode);
      if (nextNode && isValidStudentLevel(nextNode.level)) {
        return {
          level: nextNode.level,
          isFirstMapa: false,
          effectiveAge,
          expectedAgeLevel,
        };
      }
    }
  }

  const historyLevel: StudentLevel = isValidStudentLevel(student?.current_level)
    ? student.current_level
    : expectedAgeLevel;

  return {
    level: historyLevel,
    isFirstMapa: false,
    effectiveAge,
    expectedAgeLevel,
  };
}

/**
 * Retorna os códigos de competência sugeridos para uma trilha do MAPA,
 * respeitando override manual de nível do professor (1 clique no Passo 2),
 * ou o nível sugerido por idade (1º MAPA) / histórico ZDP (MAPA 2+).
 */
export function getSuggestedSkillsForTrack(
  student: Student | null | undefined,
  track: KnowledgeTrack,
  overrideLevel?: StudentLevel | null,
  referenceDate: Date = new Date()
): {
  targetLevel: StudentLevel;
  skillCodes: string[];
  isFirstMapa: boolean;
  effectiveAge: number | null;
} {
  const suggestion = getSuggestedMapaLevelForStudent(student, track, referenceDate);
  const targetLevel: StudentLevel = isValidStudentLevel(overrideLevel)
    ? overrideLevel
    : suggestion.level;

  const trackComps = MAPA_COMPETENCY_TREE.filter((c) => c.track === track);
  const levelComps = trackComps.filter((c) => c.level === targetLevel);

  const skillCodes =
    levelComps.length > 0
      ? levelComps.map((c) => c.code)
      : trackComps.slice(0, Math.min(2, trackComps.length)).map((c) => c.code);

  return {
    targetLevel,
    skillCodes,
    isFirstMapa: suggestion.isFirstMapa,
    effectiveAge: suggestion.effectiveAge,
  };
}

// Determines starting competency for a student based on:
// 1. Optional manual startingLevel override chosen by the educator
// 2. Previous results / mastered skills in this track (MAPA 2+ resumption)
// 3. Student's age (calculated automatically from birth_date, with fallback to legacy age) as primary criterion for first MAPA
export function getStartingSkillForStudent(
  student: Student | null | undefined,
  track: KnowledgeTrack,
  startingLevel?: StudentLevel | null
): string {
  const orderedSkills = getOrderedSkillsForTrack(track);
  if (!orderedSkills.length) return 'L1';

  // Prioridade 1: Override manual do professor -> primeira competência daquele nível na trilha
  if (isValidStudentLevel(startingLevel)) {
    const firstSkillOfLevel = getFirstSkillForLevel(track, startingLevel);
    if (firstSkillOfLevel) {
      return firstSkillOfLevel;
    }
  }

  // Prioridade 2: Reaplicação (MAPA 2+) -> retoma na competência posterior à última dominada na trilha
  if (student && student.mastered_skills && student.mastered_skills.length > 0) {
    let highestIdx = -1;
    for (const code of student.mastered_skills) {
      const idx = orderedSkills.indexOf(code);
      if (idx > highestIdx) {
        highestIdx = idx;
      }
    }
    if (highestIdx >= 0) {
      if (highestIdx < orderedSkills.length - 1) {
        return orderedSkills[highestIdx + 1];
      }
      return orderedSkills[highestIdx];
    }
  }

  // Prioridade 3: 1º MAPA do aluno na trilha
  // Calcula idade automaticamente via birth_date, mantendo fallback para age em registros legados.
  // Usa current_level apenas quando ambos estiverem ausentes/inválidos.
  const computedAge = calculateAgeFromBirthDate(student?.birth_date);
  const legacyAge =
    typeof student?.age === 'number' && Number.isFinite(student.age) && student.age > 0
      ? student.age
      : null;
  const effectiveAge = computedAge ?? legacyAge;

  if (effectiveAge === null) {
    const fallbackLevel = student?.current_level;
    if (isValidStudentLevel(fallbackLevel)) {
      const levelSkill = getFirstSkillForLevel(track, fallbackLevel);
      if (levelSkill) return levelSkill;
    }
    return orderedSkills[0];
  }

  const age: number = effectiveAge;

  if (track === 'Leitura') {
    if (age <= 7) return 'L2';
    if (age === 8) return 'L13';
    if (age === 9) return 'L38';
    if (age === 10) return 'L52';
    if (age === 11) return 'L66';
    if (age === 12) return 'L86';
    if (age === 13) return 'L105';
    return 'L144';
  }

  if (track === 'Matemática') {
    if (age <= 7) return 'MA2';
    if (age === 8) return 'MA9';
    if (age === 9) return 'MA15';
    if (age === 10) return 'MA34';
    if (age === 11) return 'MA44';
    if (age === 12) return 'MA53';
    if (age === 13) return 'MA71';
    return 'MA92';
  }

  if (track === 'Redação') {
    if (age <= 8) return 'E1';
    if (age === 9) return 'E23';
    if (age === 10) return 'E34';
    if (age <= 12) return 'E55';
    return 'E72';
  }

  if (track === 'Inglês') {
    if (age <= 8) return 'IL2';
    if (age === 9) return 'IL3';
    if (age === 10) return 'IR10';
    if (age === 11) return 'IR21';
    if (age === 12) return 'IR33';
    if (age === 13) return 'IR36';
    return 'IR44';
  }

  return orderedSkills[0];
}

// Helper function to deterministically vary options across A, B, C, D
export function varyOptionsForQuestion(q: AdaptiveQuestion): AdaptiveQuestion {
  if (!Array.isArray(q.options) || q.options.length < 2) {
    return q;
  }
  const correctOpt = q.options.find((o) => o.id === q.correct_option_id) || q.options[0];
  const otherOpts = q.options.filter((o) => o.id !== q.correct_option_id);

  let hash = 0;
  for (let i = 0; i < q.id.length; i++) {
    hash = (hash * 31 + q.id.charCodeAt(i)) & 0x7fffffff;
  }
  const totalOptions = q.options.length;
  const targetPos = hash % totalOptions;

  const newOptionsList: { text: string; isCorrect: boolean }[] = [];
  let otherIdx = 0;
  for (let i = 0; i < totalOptions; i++) {
    if (i === targetPos) {
      newOptionsList.push({ text: correctOpt.text, isCorrect: true });
    } else {
      newOptionsList.push({ text: otherOpts[otherIdx]?.text || '', isCorrect: false });
      otherIdx++;
    }
  }

  const newOptions = newOptionsList.map((item, idx) => ({
    id: OPTION_LETTERS[idx] || String.fromCharCode(97 + idx),
    text: item.text,
  }));

  return {
    ...q,
    options: newOptions,
    correct_option_id: OPTION_LETTERS[targetPos] || 'a',
  };
}

// =============================================================================
// REPOSITÓRIO EM MEMÓRIA DAS QUESTÕES FIXAS MODULARES (data/mapa_questoes_*.json)
// =============================================================================

export const COMPREHENSIVE_QUESTIONS: AdaptiveQuestion[] = [];
const MODULAR_BY_SKILL = new Map<string, AdaptiveQuestion[]>();
const MODULAR_BY_ID = new Map<string, AdaptiveQuestion>();
const DYNAMIC_QUESTION_CACHE = new Map<string, AdaptiveQuestion>();

function isModularQuestion(item: ModularMapaQuestion | AdaptiveQuestion): item is ModularMapaQuestion {
  return 'competencyCode' in item && 'stem' in item;
}

/**
 * Registra as questões fixas carregadas dos 6 arquivos JSON modulares (`data/mapa_questoes_*.json`).
 * Atualiza o cache em memória de forma idempotente (0 leituras no Firestore).
 */
export function registerModularQuestionBank(
  questions: Array<ModularMapaQuestion | AdaptiveQuestion>
): void {
  COMPREHENSIVE_QUESTIONS.length = 0;
  MODULAR_BY_SKILL.clear();
  MODULAR_BY_ID.clear();

  for (const raw of questions) {
    const q = isModularQuestion(raw) ? modularToAdaptiveQuestion(raw) : raw;
    if (!q.id || MODULAR_BY_ID.has(q.id)) continue;

    COMPREHENSIVE_QUESTIONS.push(q);
    MODULAR_BY_ID.set(q.id, q);

    const list = MODULAR_BY_SKILL.get(q.skill_code) || [];
    list.push(q);
    MODULAR_BY_SKILL.set(q.skill_code, list);
  }
}

export function getFixedQuestionsForSkill(skillCode: string): AdaptiveQuestion[] {
  return [...(MODULAR_BY_SKILL.get(skillCode) || [])];
}

/**
 * Retorna questões para uma competência específica a partir dos bancos modulares.
 * Com ALLOW_PROCEDURAL_FALLBACK=false (padrão), prioriza estritamente questões fixas
 * e registra alerta estruturado de cobertura quando há menos de 4 questões fixas.
 */
export function getQuestionsForSkill(skillCode: string): AdaptiveQuestion[] {
  const fixedList = getFixedQuestionsForSkill(skillCode);
  const allowProcedural = isProceduralFallbackAllowed();

  if (fixedList.length < 4) {
    if (allowProcedural) {
      const combined = [...fixedList];
      for (let i = combined.length; i < 6; i++) {
        combined.push(generateDynamicQuestion(skillCode, i + 1));
      }
      return combined;
    }

    logMapaCoverageAlert({
      reason:
        fixedList.length === 0
          ? 'no_fixed_questions_for_skill'
          : 'insufficient_fixed_questions_for_skill',
      skillCode,
      availableFixedQuestions: fixedList.length,
      fallbackAction:
        fixedList.length > 0
          ? 'serving_available_fixed_questions_only'
          : 'deferred_to_nearest_fixed_question_in_track',
    });
  }

  return fixedList;
}

/**
 * Localiza a questão fixa mais próxima na mesma trilha (por proximidade na árvore de 203 competências)
 * quando uma competência ainda não possui questões fixas e ALLOW_PROCEDURAL_FALLBACK=false.
 */
function findNearestFixedQuestionInTrack(
  skillCode: string,
  answeredQuestionIds: string[],
  variantSeed: number
): AdaptiveQuestion | undefined {
  const targetNode = COMPETENCY_NODE_BY_CODE.get(skillCode);
  const track = targetNode?.track || 'Leitura';
  const orderedTrackSkills = getOrderedSkillsForTrack(track);
  const targetIdx = Math.max(0, orderedTrackSkills.indexOf(skillCode));

  // Ordena competências da mesma trilha por distância ao targetIdx
  const skillsByDistance = orderedTrackSkills
    .map((code, idx) => ({ code, dist: Math.abs(idx - targetIdx) }))
    .sort((a, b) => a.dist - b.dist || a.code.localeCompare(b.code));

  let fallbackFixed: AdaptiveQuestion | undefined;

  for (const entry of skillsByDistance) {
    const fixedPool = MODULAR_BY_SKILL.get(entry.code);
    if (!fixedPool || fixedPool.length === 0) continue;

    if (!fallbackFixed) {
      fallbackFixed = fixedPool[variantSeed % fixedPool.length];
    }

    const unasked = fixedPool.find(
      (q) =>
        !answeredQuestionIds.includes(q.id) &&
        !answeredQuestionIds.includes(`${q.id}::for-${skillCode}`)
    );
    if (unasked) {
      return {
        ...unasked,
        id: `${unasked.id}::for-${skillCode}`,
        skill_code: skillCode,
        skill_name: targetNode?.name || unasked.skill_name,
      };
    }
  }

  if (fallbackFixed) {
    return {
      ...fallbackFixed,
      id: `${fallbackFixed.id}::for-${skillCode}-${variantSeed}`,
      skill_code: skillCode,
      skill_name: targetNode?.name || fallbackFixed.skill_name,
    };
  }

  return COMPREHENSIVE_QUESTIONS[0];
}

/**
 * Seleciona a próxima questão ainda não respondida para a competência.
 * - Com ALLOW_PROCEDURAL_FALLBACK=false (padrão), NUNCA gera perguntas metalinguísticas genéricas:
 *   prioriza questões fixas não respondidas da competência, emite alerta estruturado de cobertura
 *   quando insuficientes e recorre apenas a questões fixas curadas da mesma trilha.
 */
export function getNextUnaskedQuestion(
  skillCode: string,
  answeredQuestionIds: string[],
  variantSeed: number = 0
): AdaptiveQuestion {
  const candidates = getQuestionsForSkill(skillCode);

  const unasked = candidates.find((q) => !answeredQuestionIds.includes(q.id));
  if (unasked) {
    DYNAMIC_QUESTION_CACHE.set(unasked.id, unasked);
    return unasked;
  }

  if (isProceduralFallbackAllowed()) {
    const freshIndex = answeredQuestionIds.length + variantSeed + 10;
    const generated = generateDynamicQuestion(skillCode, freshIndex);
    DYNAMIC_QUESTION_CACHE.set(generated.id, generated);
    return generated;
  }

  // ALLOW_PROCEDURAL_FALLBACK=false: prioriza questões fixas existentes sem gerar perguntas metalinguísticas
  if (candidates.length > 0) {
    logMapaCoverageAlert({
      reason: 'fixed_pool_exhausted_for_skill',
      skillCode,
      availableFixedQuestions: candidates.length,
      fallbackAction: 'rotating_fixed_questions_for_skill',
    });
    const lastAnsweredId = answeredQuestionIds[answeredQuestionIds.length - 1];
    const nonRepeating = candidates.find((q) => q.id !== lastAnsweredId);
    const chosen = nonRepeating || candidates[variantSeed % candidates.length];
    DYNAMIC_QUESTION_CACHE.set(chosen.id, chosen);
    return chosen;
  }

  // Competência sem questões fixas ainda -> usa questão fixa mais próxima na mesma trilha
  const nearestFixed = findNearestFixedQuestionInTrack(
    skillCode,
    answeredQuestionIds,
    variantSeed
  );
  if (nearestFixed) {
    DYNAMIC_QUESTION_CACHE.set(nearestFixed.id, nearestFixed);
    return nearestFixed;
  }

  // Último recurso absoluto apenas se o banco modular inteiro estiver vazio (ex.: teste isolado sem loader)
  const emergency = generateDynamicQuestion(skillCode, variantSeed + 1);
  DYNAMIC_QUESTION_CACHE.set(emergency.id, emergency);
  return emergency;
}

/**
 * Localiza uma questão pelo ID no cache de sessão ou no banco modular carregado.
 */
export function findQuestionById(questionId: string): AdaptiveQuestion | undefined {
  if (DYNAMIC_QUESTION_CACHE.has(questionId)) {
    return DYNAMIC_QUESTION_CACHE.get(questionId);
  }

  if (MODULAR_BY_ID.has(questionId)) {
    return MODULAR_BY_ID.get(questionId);
  }

  // Suporta IDs com sufixo ::for-<skillCode> gerados em fallback de questão fixa próxima
  if (questionId.includes('::for-')) {
    const [baseId, suffix] = questionId.split('::for-');
    const baseQuestion = MODULAR_BY_ID.get(baseId);
    if (baseQuestion) {
      const targetSkill = suffix.split('-')[0] || baseQuestion.skill_code;
      const targetNode = COMPETENCY_NODE_BY_CODE.get(targetSkill);
      return {
        ...baseQuestion,
        id: questionId,
        skill_code: targetSkill,
        skill_name: targetNode?.name || baseQuestion.skill_name,
      };
    }
  }

  return COMPREHENSIVE_QUESTIONS.find((q) => q.id === questionId);
}

// Full pedagogical activities for ALL 203 competencies in the ATIVA Matrix
export const ALL_COMPETENCY_ACTIVITIES: Activity[] = ATIVA_COMPETENCY_TREE.map((node) => {
  const mascotMap: Record<KnowledgeTrack, string> = {
    Leitura: 'Guima',
    Matemática: 'Cléo',
    Redação: 'Édgar',
    Inglês: 'Sydney',
    Descoberta: 'Ada',
    'Habilidades para a Vida': 'Garu',
    Linguagens: 'Guima & Ayla',
  };

  const mascot = mascotMap[node.track] || 'Guima';

  return {
    id: `act-${node.code.toLowerCase()}`,
    skill_code: node.code,
    target_skill_code: node.code,
    skill_name: node.name,
    activity_name: `Oficina de ${node.name}`,
    title: `Oficina de ${node.name} (${node.code})`,
    description: node.description,
    track: node.track,
    required_level: node.level,
    duration_minutes: 45,
    age_group: node.grade_level || 'Ensino Fundamental',
    suggested_group_size: 'Grupos heterogêneos de 3 a 4 alunos',
    character_mascot: mascot,
    materials: [
      'Cartões pedagógicos ilustrados ATIVA',
      'Material manipulável concreto (fichas, tampinhas ou blocos)',
      'Caderno de registro de descobertas do estudante',
      'Painel coletivo de sistematização da turma',
    ],
    full_guide: {
      preparation: `Organizar a sala em ilhas colaborativas. Dispor sobre as mesas os materiais específicos para a competência ${node.code} (${node.name}), garantindo que cada equipe tenha recursos concretos para investigação e manipulação.`,
      first_moment: `Acolhimento e ativação de conhecimentos prévios: O educador apresenta a pergunta disparadora ligada ao eixo ${node.cognitiveAxis}. Utiliza a mascote ${mascot} para engajar os estudantes e contextualizar o objetivo: "${node.objective}".`,
      second_moment: `Investigação colaborativa em duplas ou trios: Os alunos realizam a dinâmica prática orientada, formulando hipóteses e testando soluções práticas para consolidar a competência ${node.code}. O professor circula oferecendo mediação ajustada à Zona de Desenvolvimento Proximal.`,
      review: `Sistematização e celebração da conquista: Roda de partilha onde as equipes compartilham suas conclusões. O educador conecta as descobertas aos conceitos científicos e registra a evolução na árvore da Matriz ATIVA.`,
    },
    differentiation: {
      support: `Oferecer pistas visuais, modelos táteis e redução do número de estímulos concorrentes, permitindo tempo estendido e mediação passo a passo com o educador.`,
      challenge: `Estimular o aluno a formular novas perguntas investigativas, atuar como monitor de um colega ou propor uma aplicação autoral do conhecimento para a comunidade.`,
    },
  };
});

// Helper to look up an activity by skill code
export function getActivityForSkill(skillCode: string): Activity {
  const found = ALL_COMPETENCY_ACTIVITIES.find((a) => a.skill_code === skillCode);
  if (found) return found;
  return ALL_COMPETENCY_ACTIVITIES[0];
}
