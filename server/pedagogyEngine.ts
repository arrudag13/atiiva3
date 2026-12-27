import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import type {
  ClassRoom,
  KnowledgeTrack,
  Student,
  StudentLevel,
} from '../src/types/index.js';
import { LEVEL_ORDER } from '../src/types/index.js';
import {
  type CanonicalCompetency,
  type SanitizedTrackActivity,
  StudentGroupSize,
  detectRequiresPrintableSheet,
  getReconciledSkillCodes,
  normalizeSkillCode,
  normalizeStudentGroupSize,
  parseStructuredActivityObjectives,
  resolveExtendedToCanonical,
  sanitizePresentationText,
} from './dataSanitizer.js';
import { anonymizeForAI, scrubPiiFromText } from './aiPrivacy.js';
import type { DataRepository } from './repositories/DataRepository.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

// =============================================================================
// 0. CLIENTE GEMINI SERVER-SIDE & MODELO PADRÃO
// =============================================================================

const GEMINI_PEDAGOGY_MODEL = 'gemini-2.5-flash';

function getGenAIClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY || '',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// =============================================================================
// 1. TIPAGENS E CONTRATOS JSON DOS 3 MOTORES PEDAGÓGICOS
// =============================================================================

export type ZdpCellStatus = 'MASTERED' | 'ZDP_NEXT' | 'PENDING';

export type SupportedZdpRadarTrack =
  | 'Leitura'
  | 'Escrita'
  | 'Redação'
  | 'Matemática'
  | 'Inglês'
  | 'Habilidades para a Vida'
  | 'Descoberta';

export interface ZdpRadarCompetencyColumn {
  code: string;
  normalizedCode: string;
  name: string;
  description: string;
  track: KnowledgeTrack;
  level: StudentLevel;
  orderIndex: number;
  hasSemanticCollision: boolean;
}

export interface ZdpRadarStudentCell {
  competencyCode: string;
  status: ZdpCellStatus;
}

export interface ZdpRadarStudentRow {
  studentId: string;
  studentName: string;
  avatar?: string;
  currentLevel: StudentLevel;
  masteredCount: number;
  zdpNextSkills: string[];
  cells: Record<string, ZdpCellStatus>;
  orderedCells: ZdpRadarStudentCell[];
}

export interface RankedSuggestedActivity {
  id: string;
  title: string;
  competencies: string[];
  primaryCompetency: string;
  track: KnowledgeTrack;
  recommendedLevel: StudentLevel;
  groupSize: StudentGroupSize;
  durationMinutes: number;
  requiresPrintableSheet: boolean;
  objective: string;
  materials: string;
  matchScore: number;
  matchTier?: 'exact' | 'semantic_reconciled' | 'extended_reconciled';
  reconciledCanonicalCompetencies?: string[];
}

export interface SuggestedProductiveGroup {
  groupId: string;
  groupName: string;
  groupType: 'DUPLA' | 'TRIO';
  studentIds: string[];
  studentNames: string[];
  studentLevels: StudentLevel[];
  targetSkills: string[];
  recommendedLevel: StudentLevel;
  pedagogicalRationale: string;
  topActivities: RankedSuggestedActivity[];
}

export interface ZdpRadarResponse {
  classId: string;
  className: string;
  requestedTrack: string;
  canonicalTrack: KnowledgeTrack;
  generatedAt: string;
  competencies: ZdpRadarCompetencyColumn[];
  students: ZdpRadarStudentRow[];
  summary: {
    totalStudents: number;
    totalCompetencies: number;
    averageMasteryPercent: number;
    priorityZdpSkills: string[];
  };
  suggestedGroups: SuggestedProductiveGroup[];
}

export interface ZdpAdaptRequest {
  activityId: string;
  targetSkills: string[];
  studentLevel: StudentLevel;
  groupSize: StudentGroupSize | string;
  ageRange: string;
  customNotes?: string;
}

export interface ZdpAdaptResponse {
  activityId: string;
  activityName: string;
  track: KnowledgeTrack;
  targetSkills: string[];
  studentLevel: StudentLevel;
  groupSize: StudentGroupSize;
  ageRange: string;
  scaffolding: string;
  challenge: string;
  generatedByAI: boolean;
  generatedAt: string;
}

export type PrintableSectionType =
  | 'reading_text'
  | 'questions'
  | 'cutout_cards'
  | 'word_search'
  | 'writing_lines';

export interface PrintableSheetSection {
  type: PrintableSectionType;
  heading: string;
  instructions?: string;
  content?: string;
  items: string[];
  grid?: string[][];
  lineCount?: number;
}

export interface PrintableTeacherAnswerItem {
  sectionHeading: string;
  expectedAnswer: string;
  mediationTip: string;
}

export interface PrintableSheetDocument {
  activityId: string;
  title: string;
  subtitle: string;
  track: KnowledgeTrack;
  competencies: string[];
  recommendedLevel: StudentLevel;
  estimatedMinutes: number;
  requiresPrintableSheet: boolean;
  studentInstructions: string;
  sections: PrintableSheetSection[];
  teacherAnswerKey: PrintableTeacherAnswerItem[];
  cached: boolean;
  generatedByAI: boolean;
  generatedAt: string;
}

// =============================================================================
// 2. SCHEMAS ZOD DE VALIDAÇÃO DE ENTRADA
// =============================================================================

export const ZdpRadarQuerySchema = z.object({
  track: z
    .enum([
      'Leitura',
      'Escrita',
      'Redação',
      'Matemática',
      'Inglês',
      'Habilidades para a Vida',
      'Descoberta',
    ])
    .optional()
    .default('Leitura'),
});

const NormalizedSkillSchema = z
  .string()
  .trim()
  .min(1, 'Código de competência obrigatório.')
  .transform((val) => normalizeSkillCode(val))
  .refine((val) => val.length > 0, {
    message: 'Código de competência inválido após normalização.',
  });

export const ZdpAdaptRequestSchema = z.object({
  activityId: z.string().trim().min(1, 'O campo activityId é obrigatório.'),
  targetSkills: z
    .array(NormalizedSkillSchema)
    .min(1, 'Informe ao menos uma competência em targetSkills.'),
  studentLevel: z
    .string()
    .trim()
    .min(1, 'O campo studentLevel é obrigatório.')
    .transform((lvl): StudentLevel => normalizeLevelName(lvl)),
  groupSize: z
    .string()
    .trim()
    .min(1, 'O campo groupSize é obrigatório.')
    .transform((gs) => normalizeStudentGroupSize(gs).primary),
  ageRange: z
    .string()
    .trim()
    .min(1, 'O campo ageRange é obrigatório.')
    .max(60, 'O campo ageRange deve ter no máximo 60 caracteres.'),
  customNotes: z.string().optional(),
});

// =============================================================================
// 3. UTILITÁRIOS DE ORDENAÇÃO DE COMPETÊNCIAS E NÍVEIS ZDP
// =============================================================================

export function normalizeTrackParameter(rawTrack?: string): {
  requestedLabel: string;
  canonicalTrack: KnowledgeTrack;
} {
  const clean = String(rawTrack || 'Leitura').trim();
  const lower = clean.toLowerCase();

  if (lower === 'escrita' || lower === 'redação' || lower === 'redacao') {
    return { requestedLabel: clean || 'Escrita', canonicalTrack: 'Redação' };
  }
  if (lower === 'matemática' || lower === 'matematica') {
    return { requestedLabel: 'Matemática', canonicalTrack: 'Matemática' };
  }
  if (lower === 'inglês' || lower === 'ingles') {
    return { requestedLabel: 'Inglês', canonicalTrack: 'Inglês' };
  }
  if (lower.includes('habilidade') || lower.includes('vida')) {
    return {
      requestedLabel: 'Habilidades para a Vida',
      canonicalTrack: 'Habilidades para a Vida',
    };
  }
  if (lower.includes('descoberta') || lower.includes('ciencia') || lower.includes('ciência')) {
    return {
      requestedLabel: 'Descoberta',
      canonicalTrack: 'Descoberta',
    };
  }
  return { requestedLabel: 'Leitura', canonicalTrack: 'Leitura' };
}

export function normalizeLevelName(raw?: string, fallbackCode?: string): StudentLevel {
  const clean = String(raw || '').trim();
  const upper = clean.toUpperCase();

  if (upper === 'G1') return 'Mochileiro';
  if (upper === 'G2') return 'Navegador';
  if (upper === 'GA') return 'Alpinista';

  for (const lvl of LEVEL_ORDER) {
    if (lvl.toUpperCase() === upper) return lvl;
  }

  if (fallbackCode) {
    const matchNum = fallbackCode.match(/\d+/);
    if (matchNum) {
      const n = parseInt(matchNum[0], 10);
      if (n <= 10) return 'Desbravador';
      if (n <= 25) return 'Mochileiro';
      if (n <= 45) return 'Navegador';
      if (n <= 70) return 'Mergulhador';
      if (n <= 95) return 'Alpinista';
      if (n <= 120) return 'Aviador';
      return 'Astronauta';
    }
  }

  return 'Desbravador';
}

function extractSkillOrderKey(code: string): { prefix: string; num: number; hasLeadingZero: boolean } {
  const clean = String(code || '').trim().toUpperCase();
  const m = clean.match(/^([A-Z]+)(0*)(\d+)$/);
  if (!m) {
    return { prefix: clean, num: 9999, hasLeadingZero: false };
  }
  return {
    prefix: m[1],
    num: parseInt(m[3], 10),
    hasLeadingZero: m[2].length > 0,
  };
}

export function sortCanonicalCompetencies(list: CanonicalCompetency[]): CanonicalCompetency[] {
  return [...list].sort((a, b) => {
    const ka = extractSkillOrderKey(a.code);
    const kb = extractSkillOrderKey(b.code);
    if (ka.prefix !== kb.prefix) {
      return ka.prefix.localeCompare(kb.prefix);
    }
    if (ka.num !== kb.num) {
      return ka.num - kb.num;
    }
    // Se for o mesmo número (ex: colisão semântica H01 vs H1), coloca o código sem zero primeiro de forma determinística
    if (ka.hasLeadingZero !== kb.hasLeadingZero) {
      return ka.hasLeadingZero ? 1 : -1;
    }
    return a.code.localeCompare(b.code);
  });
}

// =============================================================================
// 4. MOTOR 1: RADAR ZDP E AGRUPAMENTOS PRODUTIVOS DETERMINÍSTICOS
// =============================================================================

export function buildClassZdpRadar(params: {
  classroom: ClassRoom;
  students: Student[];
  requestedTrack?: string;
  competencyCatalog: CanonicalCompetency[];
  trackActivities: Array<SanitizedTrackActivity | Record<string, any>>;
}): ZdpRadarResponse {
  const { requestedLabel, canonicalTrack } = normalizeTrackParameter(params.requestedTrack);

  // 1. Filtra e ordena as competências canônicas da trilha selecionada
  const rawTrackCompetencies = params.competencyCatalog.filter(
    (c) => c.track === canonicalTrack
  );
  const sortedCompetencies = sortCanonicalCompetencies(rawTrackCompetencies);

  const competencies: ZdpRadarCompetencyColumn[] = sortedCompetencies.map((c, idx) => ({
    code: c.code,
    normalizedCode: c.normalizedCode,
    name: c.name,
    description: c.description,
    track: c.track,
    level: normalizeLevelName(c.level, c.code),
    orderIndex: idx + 1,
    hasSemanticCollision: c.hasSemanticCollision,
  }));

  // 2. Constrói a matriz (students x competencies) classificando cada célula como MASTERED, ZDP_NEXT ou PENDING
  const ZDP_NEXT_WINDOW = 3;
  const studentRows: ZdpRadarStudentRow[] = [];
  const zdpFrequency = new Map<string, number>();
  let totalMasteredCells = 0;

  const sortedStudents = [...params.students].sort((a, b) =>
    a.name.localeCompare(b.name, 'pt-BR')
  );

  for (const student of sortedStudents) {
    // Conjunto de competências dominadas pelo estudante usando normalizeSkillCode (preservando as 6 colisões protegidas)
    const masteredSet = new Set<string>();
    for (const rawSkill of student.mastered_skills || []) {
      const norm = normalizeSkillCode(rawSkill);
      if (norm) masteredSet.add(norm);
    }

    const cells: Record<string, ZdpCellStatus> = {};
    const orderedCells: ZdpRadarStudentCell[] = [];
    const zdpNextSkills: string[] = [];
    let masteredCount = 0;

    // Encontra o índice da última competência dominada na trilha para ancorar a ZDP proximal
    let highestMasteredIdx = -1;
    for (let i = 0; i < competencies.length; i++) {
      const comp = competencies[i];
      if (masteredSet.has(comp.code) || masteredSet.has(comp.normalizedCode)) {
        highestMasteredIdx = i;
      }
    }

    // Se o estudante ainda não tem competências registradas nesta trilha, ancora pelo nível ZDP atual
    const studentLvl = normalizeLevelName(student.current_level);
    const firstLevelIdx = competencies.findIndex((c) => c.level === studentLvl);
    const zdpStartIndex =
      highestMasteredIdx >= 0
        ? Math.max(0, highestMasteredIdx - 1)
        : firstLevelIdx >= 0
        ? firstLevelIdx
        : 0;

    // Primeira passagem: marca MASTERED e identifica lacunas prioritárias na ZDP (ZDP_NEXT)
    for (let i = 0; i < competencies.length; i++) {
      const comp = competencies[i];
      const isMastered =
        masteredSet.has(comp.code) || masteredSet.has(comp.normalizedCode);

      if (isMastered) {
        cells[comp.code] = 'MASTERED';
        masteredCount++;
        totalMasteredCells++;
      } else if (i >= zdpStartIndex && zdpNextSkills.length < ZDP_NEXT_WINDOW) {
        cells[comp.code] = 'ZDP_NEXT';
        zdpNextSkills.push(comp.code);
        zdpFrequency.set(comp.code, (zdpFrequency.get(comp.code) || 0) + 1);
      } else {
        cells[comp.code] = 'PENDING';
      }
    }

    // Caso todas as não-dominadas tenham ficado antes do zdpStartIndex (lacunas de base anteriores),
    // promove as primeiras não-dominadas como ZDP_NEXT para garantir mediação ativa
    if (zdpNextSkills.length === 0 && masteredCount < competencies.length) {
      for (const comp of competencies) {
        if (cells[comp.code] === 'PENDING' && zdpNextSkills.length < ZDP_NEXT_WINDOW) {
          cells[comp.code] = 'ZDP_NEXT';
          zdpNextSkills.push(comp.code);
          zdpFrequency.set(comp.code, (zdpFrequency.get(comp.code) || 0) + 1);
        }
      }
    }

    for (const comp of competencies) {
      orderedCells.push({
        competencyCode: comp.code,
        status: cells[comp.code],
      });
    }

    studentRows.push({
      studentId: student.id,
      studentName: student.name,
      avatar: student.avatar,
      currentLevel: studentLvl,
      masteredCount,
      zdpNextSkills,
      cells,
      orderedCells,
    });
  }

  // 3. Gera Agrupamentos Produtivos Determinísticos (Duplas ou Trios heterogêneos na ZDP)
  const suggestedGroups = generateProductiveGroupsDeterministic({
    studentRows,
    competencies,
    canonicalTrack,
    trackActivities: params.trackActivities,
  });

  const totalPossibleCells = studentRows.length * Math.max(1, competencies.length);
  const averageMasteryPercent =
    studentRows.length > 0 && competencies.length > 0
      ? Math.round((totalMasteredCells / totalPossibleCells) * 100)
      : 0;

  const priorityZdpSkills = Array.from(zdpFrequency.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([code]) => code);

  return {
    classId: params.classroom.id,
    className: params.classroom.name,
    requestedTrack: requestedLabel,
    canonicalTrack,
    generatedAt: new Date().toISOString(),
    competencies,
    students: studentRows,
    summary: {
      totalStudents: studentRows.length,
      totalCompetencies: competencies.length,
      averageMasteryPercent,
      priorityZdpSkills,
    },
    suggestedGroups,
  };
}

/**
 * Algoritmo determinístico de agrupamentos produtivos (Vygotsky ZDP):
 * - Ordena estudantes pelo progresso na trilha e índice de nível ZDP;
 * - Agrupa em duplas ou trios produtivos heterogêneos na ZDP (estudantes com lacunas ZDP_NEXT
 *   próximas ou complementares, onde um par já domina ou está 1 passo à frente para mediação entre pares);
 * - Seleciona as top 3 atividades ranqueadas do banco saneado para as targetSkills do grupo.
 */
function generateProductiveGroupsDeterministic(params: {
  studentRows: ZdpRadarStudentRow[];
  competencies: ZdpRadarCompetencyColumn[];
  canonicalTrack: KnowledgeTrack;
  trackActivities: Array<SanitizedTrackActivity | Record<string, any>>;
}): SuggestedProductiveGroup[] {
  const { studentRows, competencies, canonicalTrack, trackActivities } = params;
  if (studentRows.length === 0) return [];

  const compOrderMap = new Map<string, number>();
  for (const c of competencies) {
    compOrderMap.set(c.code, c.orderIndex);
  }

  // Ordena estudantes de forma determinística pela posição da primeira lacuna ZDP_NEXT e nível
  const rankedStudents = [...studentRows].sort((a, b) => {
    const firstZdpA = a.zdpNextSkills[0] ? compOrderMap.get(a.zdpNextSkills[0]) ?? 999 : 999;
    const firstZdpB = b.zdpNextSkills[0] ? compOrderMap.get(b.zdpNextSkills[0]) ?? 999 : 999;
    if (firstZdpA !== firstZdpB) return firstZdpA - firstZdpB;
    const lvlA = LEVEL_ORDER.indexOf(a.currentLevel);
    const lvlB = LEVEL_ORDER.indexOf(b.currentLevel);
    if (lvlA !== lvlB) return lvlA - lvlB;
    if (a.masteredCount !== b.masteredCount) return a.masteredCount - b.masteredCount;
    return a.studentId.localeCompare(b.studentId);
  });

  // Particiona determinísticamente em duplas e trios (evitando deixar 1 aluno isolado quando turma >= 2)
  const buckets: ZdpRadarStudentRow[][] = [];
  let idx = 0;
  const n = rankedStudents.length;

  while (idx < n) {
    const remaining = n - idx;
    if (remaining === 3) {
      buckets.push(rankedStudents.slice(idx, idx + 3));
      idx += 3;
    } else if (remaining === 4) {
      buckets.push(rankedStudents.slice(idx, idx + 2));
      buckets.push(rankedStudents.slice(idx + 2, idx + 4));
      idx += 4;
    } else if (remaining >= 2) {
      buckets.push(rankedStudents.slice(idx, idx + 2));
      idx += 2;
    } else {
      buckets.push(rankedStudents.slice(idx, idx + 1));
      idx += 1;
    }
  }

  const groupArchetypes = [
    'Agrupamento ZDP Alfa',
    'Agrupamento ZDP Beta',
    'Agrupamento ZDP Gama',
    'Agrupamento ZDP Delta',
    'Agrupamento ZDP Épsilon',
    'Agrupamento ZDP Zeta',
    'Agrupamento ZDP Eta',
    'Agrupamento ZDP Teta',
  ];

  return buckets.map((members, gIdx) => {
    const isTrio = members.length >= 3;
    const groupType: 'DUPLA' | 'TRIO' = isTrio ? 'TRIO' : 'DUPLA';

    // Coleta competências ZDP_NEXT prioritárias compartilhadas ou adjacentes entre os membros
    const skillCounts = new Map<string, number>();
    for (const m of members) {
      for (const sk of m.zdpNextSkills) {
        skillCounts.set(sk, (skillCounts.get(sk) || 0) + 1);
      }
    }

    const sortedTargetSkills = Array.from(skillCounts.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return (compOrderMap.get(a[0]) ?? 999) - (compOrderMap.get(b[0]) ?? 999);
      })
      .slice(0, 3)
      .map(([sk]) => sk);

    const targetSkills =
      sortedTargetSkills.length > 0
        ? sortedTargetSkills
        : competencies[0]
        ? [competencies[0].code]
        : ['L1'];

    // Determina o nível ZDP recomendado do grupo (mediana superior para puxar a ZDP vygotskiana)
    const memberLevelIndices = members
      .map((m) => Math.max(0, LEVEL_ORDER.indexOf(m.currentLevel)))
      .sort((a, b) => a - b);
    const medianUpperIdx =
      memberLevelIndices[Math.floor(memberLevelIndices.length / 2)] ?? 0;
    const recommendedLevel: StudentLevel = LEVEL_ORDER[medianUpperIdx] || 'Desbravador';

    // Verifica assimetria produtiva (se um integrante já domina uma das targetSkills para mediar o par)
    const peerMediationSkills = targetSkills.filter((sk) =>
      members.some((m) => m.cells[sk] === 'MASTERED') &&
      members.some((m) => m.cells[sk] !== 'MASTERED')
    );

    const baseTitle = groupArchetypes[gIdx] || `Agrupamento ZDP ${gIdx + 1}`;
    const groupName = `${baseTitle} (${isTrio ? 'Trio Produtivo' : 'Dupla Produtiva'} — ${targetSkills.join(', ')})`;

    const pedagogicalRationale =
      peerMediationSkills.length > 0
        ? `Agrupamento heterogêneo na ZDP: há complementaridade direta em ${peerMediationSkills.join(', ')}, permitindo que o par com domínio consolidado atue como mediador proximal dos colegas.`
        : `Agrupamento por proximidade de ZDP: integrantes compartilham o desafio imediato em ${targetSkills.join(', ')} no nível ${recommendedLevel}, favorecendo investigação colaborativa entre pares.`;

    const topActivities = rankTopActivitiesForGroup({
      trackActivities,
      targetSkills,
      recommendedLevel,
      groupSize: isTrio ? StudentGroupSize.PEQUENOS_GRUPOS : StudentGroupSize.DUPLA,
      canonicalTrack,
      limit: 3,
    });

    return {
      groupId: `zdp-group-${gIdx + 1}`,
      groupName,
      groupType,
      studentIds: members.map((m) => m.studentId),
      studentNames: members.map((m) => m.studentName),
      studentLevels: Array.from(new Set(members.map((m) => m.currentLevel))),
      targetSkills,
      recommendedLevel,
      pedagogicalRationale,
      topActivities,
    };
  });
}

/**
 * Ranqueia de forma determinística as top N atividades do banco saneado que atendem às
 * competências alvo, nível recomendado e formato de agrupamento (dupla/trio).
 */
export function rankTopActivitiesForGroup(params: {
  trackActivities: Array<SanitizedTrackActivity | Record<string, any>>;
  targetSkills: string[];
  recommendedLevel: StudentLevel;
  groupSize: StudentGroupSize;
  canonicalTrack: KnowledgeTrack;
  limit?: number;
}): RankedSuggestedActivity[] {
  const { trackActivities, targetSkills, recommendedLevel, groupSize, canonicalTrack, limit = 3 } =
    params;

  // Expande targetSkills com equivalências semânticas reconciliadas sem perder os códigos originais
  const exactSkillSet = new Set(targetSkills.map((s) => normalizeSkillCode(s)));
  const reconciledSkillSet = new Set(
    targetSkills.flatMap((s) => getReconciledSkillCodes(s))
  );
  const recLevelIdx = Math.max(0, LEVEL_ORDER.indexOf(recommendedLevel));

  const scored: RankedSuggestedActivity[] = [];

  for (const rawItem of trackActivities) {
    const item = rawItem as Record<string, any>;
    const id = String(item.ID || item.id || '').trim();
    if (!id) continue;

    const rawCode = String(item['Competência'] || item.Competencia || '').trim();
    const normPrimary = normalizeSkillCode(rawCode);
    const itemCompetencies: string[] =
      Array.isArray(item.competencies) && item.competencies.length > 0
        ? item.competencies.map((c: string) => normalizeSkillCode(c))
        : normPrimary
        ? [normPrimary]
        : [];

    const itemReconciledCanonical: string[] =
      Array.isArray(item.reconciledCanonicalCompetencies) &&
      item.reconciledCanonicalCompetencies.length > 0
        ? item.reconciledCanonicalCompetencies
            .map((c: string) => normalizeSkillCode(c))
            .filter(Boolean)
        : Array.from(
            new Set(
              itemCompetencies
                .map((c) => resolveExtendedToCanonical(c))
                .filter((c): c is string => Boolean(c))
            )
          );

    // Pontuação por interseção de competências em 3 camadas:
    // Camada 1: Match canônico exato (prioridade máxima garantida)
    // Camada 2: Equivalência semântica protegida (ex.: H01<->H6, MA7<->MA07, D1<->D01)
    // Camada 3: Reconciliação segura de código estendido (EXTENDED_CODE_TO_CANONICAL)
    let exactMatches = 0;
    let reconciledMatches = 0;
    let extendedMatches = 0;

    for (const c of itemCompetencies) {
      if (exactSkillSet.has(c)) exactMatches++;
      else if (reconciledSkillSet.has(c)) reconciledMatches++;
    }

    if (exactMatches === 0 && reconciledMatches === 0 && itemReconciledCanonical.length > 0) {
      for (const canon of itemReconciledCanonical) {
        if (exactSkillSet.has(canon) || reconciledSkillSet.has(canon)) {
          extendedMatches++;
        }
      }
    }

    if (exactMatches === 0 && reconciledMatches === 0 && extendedMatches === 0) {
      continue;
    }

    const matchTier: 'exact' | 'semantic_reconciled' | 'extended_reconciled' =
      exactMatches > 0
        ? 'exact'
        : reconciledMatches > 0
        ? 'semantic_reconciled'
        : 'extended_reconciled';

    let score =
      matchTier === 'exact'
        ? 140 + Math.min(exactMatches - 1, 3) * 15
        : matchTier === 'semantic_reconciled'
        ? 95 + Math.min(reconciledMatches - 1, 3) * 10
        : 50 + Math.min(extendedMatches - 1, 3) * 8;

    // Pontuação por proximidade de Nível ZDP
    const itemLevel = normalizeLevelName(
      item['Nível'] || item.Nivel || item.required_level,
      normPrimary
    );
    const itemLevelIdx = Math.max(0, LEVEL_ORDER.indexOf(itemLevel));
    const levelDiff = Math.abs(itemLevelIdx - recLevelIdx);
    if (levelDiff === 0) score += 30;
    else if (levelDiff === 1) score += 18;
    else if (levelDiff === 2) score += 6;

    // Pontuação por compatibilidade com tamanho do grupo (DUPLA / PEQUENOS_GRUPOS)
    const itemGroupNorm = item.groupSize
      ? { primary: item.groupSize as StudentGroupSize, all: (item.groupSizes || [item.groupSize]) as StudentGroupSize[] }
      : normalizeStudentGroupSize(item['Quantidade de alunos'] || item.Quantidade_de_alunos);

    if (itemGroupNorm.all.includes(groupSize)) {
      score += 20;
    } else if (
      itemGroupNorm.all.includes(StudentGroupSize.DUPLA) ||
      itemGroupNorm.all.includes(StudentGroupSize.PEQUENOS_GRUPOS)
    ) {
      score += 12;
    }

    const title = sanitizePresentationText(
      String(item['Nome da Atividade'] || item.Nome_da_Atividade || item.title || item.name || id).trim()
    );
    const rawObjectives = String(
      item['Objetivos da Atividade'] || item.Objetivos_da_Atividade || item.objective || ''
    ).trim();
    const parsedObj =
      item.parsedObjectives || parseStructuredActivityObjectives(rawObjectives);
    const materials = sanitizePresentationText(
      String(item.Materiais || 'Fichas didáticas ATIVA e materiais manipuláveis').trim()
    );
    const rawDur = Number(item['Duração sugerida'] ?? item.Duracao_sugerida);
    const durationMinutes = !isNaN(rawDur) && rawDur > 0 ? rawDur : 35;
    const requiresPrintable =
      typeof item.requiresPrintableSheet === 'boolean'
        ? item.requiresPrintableSheet
        : detectRequiresPrintableSheet(title, rawObjectives, materials);

    scored.push({
      id,
      title,
      competencies: itemCompetencies,
      primaryCompetency: itemCompetencies[0] || normPrimary || targetSkills[0],
      track: (item.track as KnowledgeTrack) || canonicalTrack,
      recommendedLevel: itemLevel,
      groupSize: itemGroupNorm.primary,
      durationMinutes,
      requiresPrintableSheet: requiresPrintable,
      objective: parsedObj.objective || parsedObj.summary || rawObjectives.slice(0, 220),
      materials,
      matchScore: score,
      matchTier,
      reconciledCanonicalCompetencies: itemReconciledCanonical,
    });
  }

  scored.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    return a.id.localeCompare(b.id);
  });

  return scored.slice(0, limit);
}

// =============================================================================
// 5. MOTOR 2: ADAPTAÇÃO ZDP PARA O MOMENTO 3 (POST /api/ai/zdp-adapt)
// =============================================================================

export async function generateZdpAdaptationForMoment3(params: {
  input: z.infer<typeof ZdpAdaptRequestSchema>;
  activityRecord?: Record<string, any> | null;
  knownStudentNames?: string[];
}): Promise<ZdpAdaptResponse> {
  const { input, activityRecord, knownStudentNames = [] } = params;

  const rawTitle = String(
    activityRecord?.['Nome da Atividade'] ||
      activityRecord?.Nome_da_Atividade ||
      activityRecord?.title ||
      activityRecord?.name ||
      `Atividade ${input.activityId}`
  ).trim();

  const rawObjective = String(
    activityRecord?.['Objetivos da Atividade'] ||
      activityRecord?.Objetivos_da_Atividade ||
      activityRecord?.description ||
      ''
  ).trim();

  const rawMaterials = String(
    activityRecord?.Materiais || 'Materiais manipuláveis e fichas didáticas ATIVA'
  ).trim();

  // Passa obrigatoriamente por anonymizeForAI e scrubPiiFromText (LGPD Art. 14)
  const anonymized = anonymizeForAI({
    competencyCodes: input.targetSkills,
    zdpLevels: [input.studentLevel],
    studentCount:
      input.groupSize === StudentGroupSize.INDIVIDUAL
        ? 1
        : input.groupSize === StudentGroupSize.DUPLA
        ? 2
        : input.groupSize === StudentGroupSize.PEQUENOS_GRUPOS
        ? 3
        : 20,
    prompt: `${rawTitle}. ${rawObjective}. ${input.customNotes || ''}`,
    knownStudentNames,
  });

  const safeAgeRange = scrubPiiFromText(input.ageRange, knownStudentNames) || anonymized.approximateAgeRange;
  const safeActivityName = scrubPiiFromText(sanitizePresentationText(rawTitle), knownStudentNames);
  const safeActivityContext = scrubPiiFromText(
    sanitizePresentationText(rawObjective).slice(0, 1200),
    knownStudentNames
  );
  const safeMaterials = scrubPiiFromText(sanitizePresentationText(rawMaterials), knownStudentNames);

  const parsedObj =
    activityRecord?.parsedObjectives || parseStructuredActivityObjectives(rawObjective);

  const fallbackScaffolding =
    parsedObj?.variations?.G1 ||
    `Mediação Concreta (Scaffolding — Nível ${input.studentLevel}, ${safeAgeRange}): Inicie com modelagem passo a passo utilizando ${safeMaterials.toLowerCase()}. Divida a tarefa das competências ${anonymized.competencyCodes.join(', ')} em microetapas visuais, forneça cartões de pistas ou perguntas orientadoras e designe na ${input.groupSize === StudentGroupSize.DUPLA ? 'dupla' : 'equipe'} um par mediador para verbalizar o raciocínio antes do registro final.`;

  const fallbackChallenge =
    parsedObj?.variations?.GA ||
    parsedObj?.variations?.G2 ||
    `Expansão Cognitiva (Desafio ZDP — Nível ${input.studentLevel}, ${safeAgeRange}): Para os estudantes ou agrupamentos que concluírem a etapa central com autonomia, proponha a criação de um novo problema-desafio ou variação autoral aplicando ${anonymized.competencyCodes.join(', ')} em um contexto inédito, explicando para outra ${input.groupSize === StudentGroupSize.DUPLA ? 'dupla' : 'equipe'} a estratégia utilizada.`;

  let scaffolding = fallbackScaffolding;
  let challenge = fallbackChallenge;
  let generatedByAI = false;

  if (process.env.GEMINI_API_KEY) {
    try {
      const ai = getGenAIClient();
      const prompt = `Você é um Especialista em Educação e Zona de Desenvolvimento Proximal (ZDP de Lev Vygotsky) da plataforma ATIVA.
Elabore adaptações pedagógicas práticas para o Momento 3 (Laboratório Prático) em sala de aula, estritamente anonimizadas (LGPD Art. 14).

CONTEXTO PEDAGÓGICO ANONIMIZADO:
- Contexto ZDP: ${anonymized.pedagogicalPromptContext}
- Faixa Etária Informada: ${safeAgeRange}
- Formato do Agrupamento: ${input.groupSize}
- ID da Atividade: ${input.activityId}
- Título da Atividade: ${safeActivityName}
- Materiais Previstos: ${safeMaterials}
- Roteiro / Objetivos da Atividade: ${safeActivityContext || 'Atividade prática focada nas competências alvo.'}

Retorne um JSON contendo:
1. "scaffolding": Apoio concreto e andaime pedagógico passo a passo para estudantes que precisam de mediação extra do professor ou do colega par (linguagem clara, acolhedora e imediatamente aplicável em sala).
2. "challenge": Desafio de expansão cognitiva e metacognitiva para estudantes/grupos que concluem mais rápido (aprofundamento autoral conectado à mesma atividade).`;

      const response = await ai.models.generateContent({
        model: GEMINI_PEDAGOGY_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              scaffolding: {
                type: Type.STRING,
                description:
                  'Apoio concreto (andaime ZDP) em português claro e aplicável em sala para estudantes que precisam de mediação extra.',
              },
              challenge: {
                type: Type.STRING,
                description:
                  'Desafio de expansão em português claro para estudantes que concluem mais rápido.',
              },
            },
            required: ['scaffolding', 'challenge'],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      if (rawJson) {
        const parsed = JSON.parse(rawJson);
        if (typeof parsed.scaffolding === 'string' && parsed.scaffolding.trim().length > 15) {
          scaffolding = scrubPiiFromText(parsed.scaffolding.trim(), knownStudentNames);
        }
        if (typeof parsed.challenge === 'string' && parsed.challenge.trim().length > 15) {
          challenge = scrubPiiFromText(parsed.challenge.trim(), knownStudentNames);
        }
        generatedByAI = true;
      }
    } catch (err) {
      console.warn('[ZDP-Adapt] Fallback estruturado acionado após erro na chamada Gemini:', err);
    }
  }

  return {
    activityId: input.activityId,
    activityName: safeActivityName,
    track: anonymized.track,
    targetSkills: anonymized.competencyCodes,
    studentLevel: input.studentLevel,
    groupSize: input.groupSize,
    ageRange: safeAgeRange,
    scaffolding,
    challenge,
    generatedByAI,
    generatedAt: new Date().toISOString(),
  };
}

// =============================================================================
// 6. MOTOR 3: FOLHA IMPRIMÍVEL A4 COM CACHE (.cache/printable-sheets.json)
// =============================================================================

function getPrintableCachePaths(): { dir: string; file: string } {
  const dir = process.env.VERCEL === '1' ? '/tmp' : path.join(PROJECT_ROOT, '.cache');
  return {
    dir,
    file: path.join(dir, 'printable-sheets.json'),
  };
}

const memoryPrintableCache = new Map<string, PrintableSheetDocument>();
let isDiskCacheLoaded = false;

function loadPrintableCacheFromDisk(): void {
  if (isDiskCacheLoaded) return;
  isDiskCacheLoaded = true;
  try {
    const { file } = getPrintableCachePaths();
    if (fs.existsSync(file)) {
      const raw = fs.readFileSync(file, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        for (const [actId, doc] of Object.entries(parsed)) {
          if (doc && typeof doc === 'object') {
            memoryPrintableCache.set(actId, doc as PrintableSheetDocument);
          }
        }
      }
    }
  } catch (err) {
    console.warn('[PrintableCache] Falha ao ler cache de folhas imprimíveis, usando fallback em memória:', err);
  }
}

function savePrintableCacheToDisk(): void {
  let tmpPath: string | null = null;
  try {
    const { dir, file } = getPrintableCachePaths();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const serialized: Record<string, PrintableSheetDocument> = {};
    for (const [k, v] of memoryPrintableCache.entries()) {
      serialized[k] = v;
    }
    tmpPath = path.join(dir, `.printable-sheets.${process.pid}.${Date.now()}.tmp`);
    fs.writeFileSync(tmpPath, JSON.stringify(serialized, null, 2), 'utf-8');
    fs.renameSync(tmpPath, file);
    tmpPath = null;
  } catch (err) {
    console.warn('[PrintableCache] Não foi possível persistir em disco, mantendo em memória:', err);
    if (tmpPath && fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup failure
      }
    }
  }
}

export function getCachedPrintableSheet(activityId: string): PrintableSheetDocument | null {
  loadPrintableCacheFromDisk();
  const cleanId = String(activityId || '').trim();
  const hit = memoryPrintableCache.get(cleanId);
  if (!hit) return null;
  return {
    ...hit,
    cached: true,
  };
}

function setCachedPrintableSheet(activityId: string, doc: PrintableSheetDocument): void {
  loadPrintableCacheFromDisk();
  const cleanId = String(activityId || '').trim();
  memoryPrintableCache.set(cleanId, { ...doc, cached: false });
  savePrintableCacheToDisk();
}

function buildFallbackPrintableSheet(params: {
  activityId: string;
  title: string;
  track: KnowledgeTrack;
  competencies: string[];
  recommendedLevel: StudentLevel;
  estimatedMinutes: number;
  requiresPrintableSheet: boolean;
  objectiveText: string;
  materialsText: string;
}): PrintableSheetDocument {
  const {
    activityId,
    title,
    track,
    competencies,
    recommendedLevel,
    estimatedMinutes,
    requiresPrintableSheet,
    objectiveText,
    materialsText,
  } = params;

  const isWordSearch = /ca[çc]a[\s-]?palavras?/i.test(`${title} ${objectiveText} ${materialsText}`);
  const hasCutout = /cartelas?|cart[õo]es|recort|fichas?|bingo|domin[óo]|baralho/i.test(
    `${title} ${objectiveText} ${materialsText}`
  );

  const sections: PrintableSheetSection[] = [
    {
      type: 'reading_text',
      heading: '1. Contextualização e Ponto de Partida',
      instructions: 'Leia atentamente o texto-base e observe os elementos destacados com sua dupla ou grupo.',
      content:
        objectiveText.length > 40
          ? objectiveText
          : `Nesta missão da trilha de ${track}, vamos investigar na prática as competências ${competencies.join(', ')}. Observe as pistas, converse com seus colegas e registre suas descobertas nos espaços abaixo.`,
      items: [
        `Foco da Investigação: Competências ${competencies.join(', ')} (${track})`,
        `Materiais de Apoio: ${materialsText}`,
      ],
    },
  ];

  if (hasCutout) {
    sections.push({
      type: 'cutout_cards',
      heading: '2. Cartelas e Cartões Recortáveis de Mediação',
      instructions: 'Recorte nas linhas tracejadas e organize os cartões sobre a mesa conforme a dinâmica orientada pelo(a) professor(a).',
      items: [
        `[CARTÃO 1 - PISTA INICIAL] Conceito-chave de ${competencies[0] || track}: identifique um exemplo prático.`,
        `[CARTÃO 2 - DESAFIO EM PAR] Explique para sua dupla como resolver ou classificar este caso.`,
        `[CARTÃO 3 - CONEXÃO] Compare dois elementos da atividade e aponte semelhanças e diferenças.`,
        `[CARTÃO 4 - VERIFICAÇÃO] Confira com o grupo se todos chegaram à mesma conclusão fundamentada.`,
        `[CARTÃO 5 - EXPANSÃO ZDP] Crie um novo exemplo autoral seguindo a mesma regra.`,
        `[CARTÃO 6 - SÍNTESE] Resuma a descoberta principal da equipe em uma frase clara.`,
      ],
    });
  }

  if (isWordSearch) {
    sections.push({
      type: 'word_search',
      heading: hasCutout ? '3. Caça-Palavras Temático' : '2. Caça-Palavras Temático',
      instructions: 'Encontre no quadro abaixo os conceitos-chave trabalhados na atividade (horizontal e vertical).',
      items: ['LEITURA', 'SABER', 'TEXTO', 'IDEIA', 'GRUPO', 'ATIVA'],
      grid: [
        ['L', 'E', 'I', 'T', 'U', 'R', 'A', 'P'],
        ['M', 'S', 'A', 'B', 'E', 'R', 'T', 'E'],
        ['T', 'E', 'X', 'T', 'O', 'L', 'I', 'S'],
        ['C', 'I', 'D', 'E', 'I', 'A', 'V', 'Q'],
        ['G', 'R', 'U', 'P', 'O', 'N', 'A', 'U'],
      ],
    });
  }

  sections.push({
    type: 'questions',
    heading: `${sections.length + 1}. Questões de Investigação e Aplicação`,
    instructions: 'Discuta com seu grupo e responda com clareza:',
    items: [
      `1) A partir do que foi observado na atividade "${title}", qual é a ideia ou regra principal ligada a ${competencies.join(', ')}?`,
      `2) Escolha um dos cartões ou situações apresentadas e justifique como você e sua dupla chegaram à resposta.`,
      `3) Desafio ZDP: Elabore uma situação ou pergunta inédita sobre o tema para outra dupla responder.`,
    ],
  });

  sections.push({
    type: 'writing_lines',
    heading: `${sections.length + 1}. Registro Autoral para o Portfólio`,
    instructions: 'Utilize as linhas abaixo para redigir sua conclusão final e autoavaliação da aula.',
    items: [
      'O que eu já sabia antes da atividade e o que aprendi hoje com meu grupo:',
      'Minha principal evidência de aprendizagem para o Portfólio:',
    ],
    lineCount: 6,
  });

  return {
    activityId,
    title: `Folha de Atividade A4 — ${title}`,
    subtitle: `Trilha ${track} • Competências: ${competencies.join(', ')} • Nível ZDP: ${recommendedLevel}`,
    track,
    competencies,
    recommendedLevel,
    estimatedMinutes,
    requiresPrintableSheet,
    studentInstructions:
      'Preencha seu nome e turma no cabeçalho da folha. Leia cada seção com atenção, realize as etapas práticas com sua dupla ou grupo e registre suas respostas completas.',
    sections,
    teacherAnswerKey: [
      {
        sectionHeading: '1. Contextualização e Cartões Recortáveis',
        expectedAnswer: `O estudante deve mobilizar os conceitos da(s) competência(s) ${competencies.join(', ')}, relacionando corretamente os cartões/exemplos ao objetivo central da atividade.`,
        mediationTip:
          'Circule entre as duplas pedindo que o estudante com maior domínio verbalize a pista sem entregar a resposta pronta ao colega.',
      },
      {
        sectionHeading: 'Questões de Investigação e Registro Autoral',
        expectedAnswer:
          'Respostas coerentes com o texto-base/experimento prático, apresentando justificativa própria e exemplo autoral válido no Desafio ZDP.',
        mediationTip:
          'Utilize o registro final da seção de linhas para compor a evidência formativa do estudante no Portfólio ATIVA.',
      },
    ],
    cached: false,
    generatedByAI: false,
    generatedAt: new Date().toISOString(),
  };
}

export async function generateOrGetPrintableSheetA4(params: {
  activityId: string;
  forceRegenerate?: boolean;
  activityRecord?: Record<string, any> | null;
  knownStudentNames?: string[];
}): Promise<PrintableSheetDocument> {
  const cleanId = String(params.activityId || '').trim();

  if (!params.forceRegenerate) {
    const cachedDoc = getCachedPrintableSheet(cleanId);
    if (cachedDoc) {
      return cachedDoc;
    }
  }

  const record = params.activityRecord || {};
  const rawTitle = sanitizePresentationText(
    String(
      record['Nome da Atividade'] ||
        record.Nome_da_Atividade ||
        record.title ||
        record.name ||
        `Atividade ${cleanId}`
    ).trim()
  );

  const rawCode = String(record['Competência'] || record.Competencia || record.skill_code || 'L1').trim();
  const normPrimary = normalizeSkillCode(rawCode) || 'L1';
  const competencies: string[] =
    Array.isArray(record.competencies) && record.competencies.length > 0
      ? record.competencies.map((c: string) => normalizeSkillCode(c))
      : [normPrimary];

  const anonymized = anonymizeForAI({
    competencyCodes: competencies,
    track: record.track || record.Trilha,
    zdpLevels: [record['Nível'] || record.Nivel || record.required_level || 'Mochileiro'],
    prompt: `${rawTitle}. ${record['Objetivos da Atividade'] || record.Objetivos_da_Atividade || ''}`,
    knownStudentNames: params.knownStudentNames || [],
  });

  const track = anonymized.track;
  const recommendedLevel = anonymized.zdpLevels[0] || 'Mochileiro';
  const rawDur = Number(record['Duração sugerida'] ?? record.Duracao_sugerida);
  const estimatedMinutes = !isNaN(rawDur) && rawDur > 0 ? rawDur : 35;

  const rawObjective = sanitizePresentationText(
    String(
      record['Objetivos da Atividade'] ||
        record.Objetivos_da_Atividade ||
        record.description ||
        record.Resumo ||
        ''
    ).trim()
  );
  const rawMaterials = sanitizePresentationText(
    String(record.Materiais || 'Folha impressa A4, lápis, borracha e tesoura sem ponta').trim()
  );

  const requiresPrintableSheet =
    typeof record.requiresPrintableSheet === 'boolean'
      ? record.requiresPrintableSheet
      : detectRequiresPrintableSheet(rawTitle, rawObjective, rawMaterials);

  const fallbackDoc = buildFallbackPrintableSheet({
    activityId: cleanId,
    title: rawTitle,
    track,
    competencies: anonymized.competencyCodes,
    recommendedLevel,
    estimatedMinutes,
    requiresPrintableSheet,
    objectiveText: scrubPiiFromText(rawObjective, params.knownStudentNames),
    materialsText: scrubPiiFromText(rawMaterials, params.knownStudentNames),
  });

  if (!process.env.GEMINI_API_KEY) {
    setCachedPrintableSheet(cleanId, fallbackDoc);
    return fallbackDoc;
  }

  try {
    const ai = getGenAIClient();
    const safeObjective = scrubPiiFromText(rawObjective.slice(0, 1600), params.knownStudentNames);
    const safeMaterials = scrubPiiFromText(rawMaterials, params.knownStudentNames);

    const prompt = `Você é um designer instrucional e especialista em materiais didáticos estruturados (BNCC e ZDP de Lev Vygotsky) da plataforma ATIVA.
Gere o conteúdo COMPLETO de uma Folha de Atividade Imprimível em formato A4 pronta para uso imediato pelo aluno em sala, acompanhada do Gabarito e Orientações do Professor em página separada.

DADOS DA ATIVIDADE DO BANCO SANEADO:
- ID da Atividade: ${cleanId}
- Nome da Atividade: ${rawTitle}
- Trilha do Conhecimento: ${track}
- Competências Alvo: ${anonymized.competencyCodes.join(', ')}
- Nível ZDP: ${recommendedLevel} (${anonymized.ageRangeLabel})
- Tempo Estimado: ${estimatedMinutes} minutos
- Materiais Previstos: ${safeMaterials}
- Roteiro e Objetivos: ${safeObjective}

REGRAS OBRIGATÓRIAS:
1. O material deve ser 100% completo e pronto para impressão A4 (NUNCA use placeholders como "[insira texto aqui]" ou "etc."). Escreva textos de leitura reais, perguntas completas, cartões recortáveis reais ou caça-palavras completos pertinentes à atividade.
2. Inclua entre 3 e 5 seções em "sections", usando os tipos adequados à atividade dentre:
   - "reading_text" (texto-base completo ou situação-problema contextualizada)
   - "questions" (questões estruturadas de compreensão, aplicação e reflexão ZDP)
   - "cutout_cards" (cartelas, fichas ou cartões recortáveis completos quando a atividade envolver cartões/anexos/jogos)
   - "word_search" (lista de palavras-chave e grade de letras quando aplicável)
   - "writing_lines" (proposta de produção autoral/síntese com número de linhas para escrita)
3. Preencha "teacherAnswerKey" com respostas esperadas detalhadas e dicas de mediação ZDP para o professor.`;

    const response = await ai.models.generateContent({
      model: GEMINI_PEDAGOGY_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            track: { type: Type.STRING },
            estimatedMinutes: { type: Type.INTEGER },
            studentInstructions: { type: Type.STRING },
            sections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: {
                    type: Type.STRING,
                    description:
                      'One of: reading_text, questions, cutout_cards, word_search, writing_lines',
                  },
                  heading: { type: Type.STRING },
                  instructions: { type: Type.STRING },
                  content: { type: Type.STRING },
                  items: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  lineCount: { type: Type.INTEGER },
                },
                required: ['type', 'heading', 'items'],
              },
            },
            teacherAnswerKey: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sectionHeading: { type: Type.STRING },
                  expectedAnswer: { type: Type.STRING },
                  mediationTip: { type: Type.STRING },
                },
                required: ['sectionHeading', 'expectedAnswer', 'mediationTip'],
              },
            },
          },
          required: [
            'title',
            'subtitle',
            'track',
            'estimatedMinutes',
            'studentInstructions',
            'sections',
            'teacherAnswerKey',
          ],
        },
      },
    });

    const rawJson = (response.text ?? '').trim();
    if (rawJson) {
      const parsed = JSON.parse(rawJson);
      const validTypes = new Set<PrintableSectionType>([
        'reading_text',
        'questions',
        'cutout_cards',
        'word_search',
        'writing_lines',
      ]);

      const normalizedSections: PrintableSheetSection[] = Array.isArray(parsed.sections)
        ? parsed.sections
            .filter((s: any) => s && typeof s.heading === 'string')
            .map((s: any) => {
              const secType: PrintableSectionType = validTypes.has(s.type)
                ? s.type
                : 'questions';
              return {
                type: secType,
                heading: String(s.heading).trim(),
                instructions: s.instructions ? String(s.instructions).trim() : undefined,
                content: s.content ? String(s.content).trim() : undefined,
                items: Array.isArray(s.items)
                  ? s.items.map((it: any) => String(it).trim()).filter(Boolean)
                  : [],
                lineCount:
                  typeof s.lineCount === 'number' && s.lineCount > 0
                    ? Math.min(20, s.lineCount)
                    : secType === 'writing_lines'
                    ? 6
                    : undefined,
              };
            })
        : fallbackDoc.sections;

      const normalizedAnswerKey: PrintableTeacherAnswerItem[] = Array.isArray(
        parsed.teacherAnswerKey
      )
        ? parsed.teacherAnswerKey
            .filter((k: any) => k && k.expectedAnswer)
            .map((k: any) => ({
              sectionHeading: String(k.sectionHeading || 'Seção da Atividade').trim(),
              expectedAnswer: String(k.expectedAnswer).trim(),
              mediationTip: String(
                k.mediationTip || 'Mediar por perguntas abertas na ZDP.'
              ).trim(),
            }))
        : fallbackDoc.teacherAnswerKey;

      const doc: PrintableSheetDocument = {
        activityId: cleanId,
        title: String(parsed.title || fallbackDoc.title).trim(),
        subtitle: String(parsed.subtitle || fallbackDoc.subtitle).trim(),
        track,
        competencies: anonymized.competencyCodes,
        recommendedLevel,
        estimatedMinutes:
          typeof parsed.estimatedMinutes === 'number' && parsed.estimatedMinutes > 0
            ? parsed.estimatedMinutes
            : estimatedMinutes,
        requiresPrintableSheet,
        studentInstructions: String(
          parsed.studentInstructions || fallbackDoc.studentInstructions
        ).trim(),
        sections: normalizedSections.length > 0 ? normalizedSections : fallbackDoc.sections,
        teacherAnswerKey:
          normalizedAnswerKey.length > 0 ? normalizedAnswerKey : fallbackDoc.teacherAnswerKey,
        cached: false,
        generatedByAI: true,
        generatedAt: new Date().toISOString(),
      };

      setCachedPrintableSheet(cleanId, doc);
      return doc;
    }
  } catch (err) {
    console.warn('[PrintableSheet] Fallback acionado após falha na geração Gemini:', err);
  }

  setCachedPrintableSheet(cleanId, fallbackDoc);
  return fallbackDoc;
}

// =============================================================================
// 7. ORQUESTRADORES ACOPLADOS EXCLUSIVAMENTE AO DataRepository (REPOSITORY PATTERN)
// =============================================================================

export interface PedagogyAuditActor {
  userId: string;
  role: string;
  email?: string;
  schoolId: string;
  ipAddress?: string;
}

export function buildClassZdpRadarFromRepository(
  repository: DataRepository,
  params: {
    classId: string;
    requestedTrack?: string;
    competencyCatalog: CanonicalCompetency[];
    trackActivities: Array<SanitizedTrackActivity | Record<string, any>>;
    actor?: PedagogyAuditActor;
  }
): ZdpRadarResponse | null {
  const classroom = repository.findClassById(params.classId);
  if (!classroom) return null;

  const classStudents = repository.getStudentsByClassId(classroom.id);
  const radar = buildClassZdpRadar({
    classroom,
    students: classStudents,
    requestedTrack: params.requestedTrack,
    competencyCatalog: params.competencyCatalog,
    trackActivities: params.trackActivities,
  });

  if (params.actor) {
    repository.appendAuditLog({
      actor_user_id: params.actor.userId,
      actor_role: params.actor.role,
      actor_email: params.actor.email,
      school_id: classroom.school_id || params.actor.schoolId,
      action: 'ZDP_RADAR_ACCESSED',
      resource_type: 'class',
      resource_id: classroom.id,
      ip_address: params.actor.ipAddress,
      metadata: {
        track: radar.canonicalTrack,
        studentCount: radar.summary.totalStudents,
        groupCount: radar.suggestedGroups.length,
      },
    });
  }

  return radar;
}

export async function generateZdpAdaptationWithRepository(
  repository: DataRepository,
  params: {
    input: z.infer<typeof ZdpAdaptRequestSchema>;
    activityRecord?: Record<string, any> | null;
    actor?: PedagogyAuditActor;
  }
): Promise<ZdpAdaptResponse> {
  const knownStudentNames = repository.getStudents().map((s) => s.name);
  const adaptation = await generateZdpAdaptationForMoment3({
    input: params.input,
    activityRecord: params.activityRecord,
    knownStudentNames,
  });

  if (params.actor) {
    repository.appendAuditLog({
      actor_user_id: params.actor.userId,
      actor_role: params.actor.role,
      actor_email: params.actor.email,
      school_id: params.actor.schoolId,
      action: 'AI_ZDP_ADAPTATION_GENERATED',
      resource_type: 'activity',
      resource_id: adaptation.activityId,
      ip_address: params.actor.ipAddress,
      metadata: {
        track: adaptation.track,
        targetSkills: adaptation.targetSkills,
        generatedByAI: adaptation.generatedByAI,
      },
    });
  }

  return adaptation;
}

export async function generatePrintableSheetWithRepository(
  repository: DataRepository,
  params: {
    activityId: string;
    forceRegenerate?: boolean;
    activityRecord?: Record<string, any> | null;
    actor?: PedagogyAuditActor;
  }
): Promise<PrintableSheetDocument> {
  const knownStudentNames = repository.getStudents().map((s) => s.name);
  const sheet = await generateOrGetPrintableSheetA4({
    activityId: params.activityId,
    forceRegenerate: params.forceRegenerate,
    activityRecord: params.activityRecord,
    knownStudentNames,
  });

  if (params.actor) {
    repository.appendAuditLog({
      actor_user_id: params.actor.userId,
      actor_role: params.actor.role,
      actor_email: params.actor.email,
      school_id: params.actor.schoolId,
      action: params.forceRegenerate
        ? 'PRINTABLE_SHEET_A4_REGENERATED'
        : 'PRINTABLE_SHEET_A4_EXPORTED',
      resource_type: 'activity',
      resource_id: sheet.activityId,
      ip_address: params.actor.ipAddress,
      metadata: {
        track: sheet.track,
        cached: sheet.cached,
        generatedByAI: sheet.generatedByAI,
      },
    });
  }

  return sheet;
}

