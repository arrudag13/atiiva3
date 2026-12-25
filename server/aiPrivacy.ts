import type { KnowledgeTrack, Student, StudentLevel } from '../src/types/index.js';
import { LEVEL_ORDER } from '../src/types/index.js';
import { deduceTrackFromSkillCode, normalizeSkillCode } from './dataSanitizer.js';

export interface AnonymizeForAIInput {
  /** Lista de estudantes (objetos parciais ou completos); PII será integralmente descartado */
  students?: Array<Partial<Student> & Record<string, any>>;
  /** Códigos de competência alvo (N+1 / ZDP_NEXT) */
  skillCodes?: string | string[];
  competencyCodes?: string | string[];
  targetSkills?: string | string[];
  /** Lista ordenada de competências canônicas da trilha para cálculo automático de ZDP N+1 */
  trackOrderedSkills?: string[];
  /** Níveis ZDP informados diretamente */
  zdpLevels?: string | string[];
  fallbackLevels?: string | string[];
  /** Trilha do conhecimento */
  track?: KnowledgeTrack | string;
  /** Quantidade explícita de estudantes */
  studentCount?: number;
  /** Prompt livre ou instruções adicionais do professor (será higienizado contra vazamento de PII) */
  prompt?: string;
  customPrompt?: string;
  /** Nomes completos conhecidos no banco para redação preventiva em texto livre */
  knownStudentNames?: string[];
}

export interface AnonymizedAIPayload {
  /** Apenas códigos canônicos de competência (respeitando as 6 colisões semânticas) */
  competencyCodes: string[];
  /** Competências imediatamente subsequentes na ZDP (N+1) calculadas para o grupo selecionado */
  zdpNextSkills: string[];
  /** Competências já dominadas de forma agregada pelo grupo (sem vínculo individual/PII) */
  masteredSkillsAggregated: string[];
  /** Apenas níveis ZDP oficiais (Desbravador..Astronauta) */
  zdpLevels: StudentLevel[];
  /** Distribuição anônima de níveis ZDP dos alunos selecionados (ex.: { Desbravador: 2, Mochileiro: 1 }) */
  levelDistribution: Record<string, number>;
  /** Faixa etária aproximada (sem jamais expor data de nascimento exata) */
  approximateAgeRange: string;
  ageRangeLabel: string;
  /** Trilha de conhecimento */
  track: KnowledgeTrack;
  /** Quantidade agregada de alunos */
  studentCount: number;
  /** Instruções do professor com remoção automática de nomes completos, matrículas, e-mails e datas de nascimento */
  sanitizedPrompt: string;
  sanitizedCustomPrompt: string;
  /** Resumo pedagógico estritamente anonimizado (LGPD Art. 14) pronto para envio ao Gemini */
  pedagogicalPromptContext: string;
}

const VALID_ZDP_LEVELS = new Set<StudentLevel>(LEVEL_ORDER);

function normalizeZdpLevel(raw?: string): StudentLevel {
  const clean = String(raw || '').trim();
  if (!clean) return 'Desbravador';
  const upper = clean.toUpperCase();
  if (upper === 'G1') return 'Mochileiro';
  if (upper === 'G2') return 'Navegador';
  if (upper === 'GA') return 'Alpinista';

  for (const lvl of LEVEL_ORDER) {
    if (lvl.toUpperCase() === upper) return lvl;
  }
  return 'Desbravador';
}

function computeApproximateAgeRange(ages: number[], zdpLevels: StudentLevel[]): string {
  const validAges = ages.filter((a) => Number.isFinite(a) && a >= 4 && a <= 18);
  if (validAges.length > 0) {
    const minAge = Math.min(...validAges);
    const maxAge = Math.max(...validAges);
    const low = Math.max(6, minAge - 1);
    const high = Math.min(16, Math.max(maxAge + 1, low + 2));
    return `${low} a ${high} anos`;
  }

  const primaryLevel = zdpLevels[0] || 'Desbravador';
  switch (primaryLevel) {
    case 'Desbravador':
      return '6 a 8 anos';
    case 'Mochileiro':
      return '8 a 9 anos';
    case 'Navegador':
      return '9 a 10 anos';
    case 'Mergulhador':
      return '10 a 11 anos';
    case 'Alpinista':
      return '11 a 12 anos';
    case 'Aviador':
      return '12 a 13 anos';
    case 'Astronauta':
      return '13 a 15 anos';
    default:
      return '7 a 10 anos';
  }
}

/**
 * Remove nomes completos, matrículas, e-mails e datas de nascimento de qualquer texto livre
 * antes de enviá-lo a provedores externos de IA (conformidade com LGPD Art. 14).
 */
export function scrubPiiFromText(text?: string, namesToRedact: string[] = []): string {
  if (!text || typeof text !== 'string') return '';
  let scrubbed = text;

  // 1. Remove e-mails
  scrubbed = scrubbed.replace(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    '[EMAIL_PROTEGIDO_LGPD]'
  );

  // 2. Remove matrículas no padrão ATV-YYYY-XXXX, EXT-YYYY-XXXX ou YYYY-XXX
  scrubbed = scrubbed.replace(
    /\b(?:ATV-\d{4}-\d{3,6}|EXT-\d{4}-\d{3,6}|\d{4}-\d{3,5})\b/gi,
    '[MATRICULA_PROTEGIDA_LGPD]'
  );

  // 3. Remove datas de nascimento (ISO YYYY-MM-DD ou DD/MM/YYYY)
  scrubbed = scrubbed.replace(
    /\b(?:\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})\b/g,
    '[DATA_PROTEGIDA_LGPD]'
  );

  // 4. Remove nomes completos de estudantes conhecidos
  const sortedNames = Array.from(
    new Set(
      namesToRedact
        .map((n) => String(n || '').trim())
        .filter((n) => n.length >= 3)
    )
  ).sort((a, b) => b.length - a.length);

  for (const fullName of sortedNames) {
    const escaped = fullName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    scrubbed = scrubbed.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), 'estudante');
  }

  return scrubbed.trim();
}

/**
 * Helper obrigatório de privacidade para IA (LGPD Art. 14 — Proteção de Dados de Crianças e Adolescentes).
 * Remove obrigatoriamente nome completo, matrícula, e-mail e data de nascimento de estudantes
 * antes de qualquer chamada ao Gemini, retendo EXCLUSIVAMENTE:
 * - Códigos de competência normalizados (dominadas agregadas + próximo passo N+1 ZDP)
 * - Distribuição anônima de Nível ZDP (Desbravador..Astronauta)
 * - Faixa etária aproximada
 * - Trilha do conhecimento
 * - Quantidade de alunos
 */
export function anonymizeForAI(input: AnonymizeForAIInput): AnonymizedAIPayload {
  const students = Array.isArray(input.students) ? input.students : [];

  // Coleta nomes dos objetos de estudantes apenas para redigir eventual menção no prompt livre,
  // descartando imediatamente nome, matrícula, e-mail e data de nascimento.
  const piiNamesToScrub: string[] = [...(input.knownStudentNames || [])];
  const extractedAges: number[] = [];
  const extractedLevels = new Set<StudentLevel>();
  const levelDistribution: Record<string, number> = {};
  const extractedSkills = new Set<string>();
  const perStudentMasteredSets: Array<Set<string>> = [];

  const currentYear = new Date().getFullYear();

  for (const std of students) {
    if (!std || typeof std !== 'object') continue;

    if (typeof std.name === 'string' && std.name.trim()) {
      piiNamesToScrub.push(std.name.trim());
    }

    if (std.current_level) {
      const normLvl = normalizeZdpLevel(std.current_level);
      extractedLevels.add(normLvl);
      levelDistribution[normLvl] = (levelDistribution[normLvl] || 0) + 1;
    }

    if (typeof std.age === 'number' && Number.isFinite(std.age)) {
      extractedAges.push(std.age);
    } else if (typeof std.birth_date === 'string') {
      // Converte apenas o ano para cálculo agregado de faixa etária aproximada e descarta a data de nascimento
      const yearMatch = std.birth_date.match(/^(\d{4})/);
      if (yearMatch) {
        const approxAge = currentYear - parseInt(yearMatch[1], 10);
        if (approxAge >= 4 && approxAge <= 18) {
          extractedAges.push(approxAge);
        }
      }
    }

    const stdSet = new Set<string>();
    if (Array.isArray(std.mastered_skills)) {
      for (const sk of std.mastered_skills) {
        const norm = normalizeSkillCode(sk);
        if (norm) {
          extractedSkills.add(norm);
          stdSet.add(norm);
        }
      }
    }
    perStudentMasteredSets.push(stdSet);
  }

  // Processa códigos de competência alvo explícitos (targetSkills / skillCodes / competencyCodes)
  const rawSkillInput = input.targetSkills ?? input.skillCodes ?? input.competencyCodes;
  const rawSkills = Array.isArray(rawSkillInput)
    ? rawSkillInput
    : typeof rawSkillInput === 'string'
    ? rawSkillInput.split(',').map((s) => s.trim())
    : [];

  const competencyCodes: string[] = [];
  for (const sk of rawSkills) {
    const norm = normalizeSkillCode(sk);
    if (norm && !competencyCodes.includes(norm)) {
      competencyCodes.push(norm);
    }
  }

  // Calcula as competências N+1 (ZDP_NEXT) imediatamente subsequentes às já dominadas pelos alunos selecionados
  const zdpNextSet = new Set<string>(competencyCodes);
  if (Array.isArray(input.trackOrderedSkills) && input.trackOrderedSkills.length > 0) {
    const orderedNorm = input.trackOrderedSkills.map((c) => normalizeSkillCode(c)).filter(Boolean);
    if (perStudentMasteredSets.length > 0) {
      for (const stdMastered of perStudentMasteredSets) {
        // Encontra a primeira competência ainda não dominada após a última dominada na trilha, ou a primeira não dominada
        let highestMasteredIdx = -1;
        for (let idx = 0; idx < orderedNorm.length; idx++) {
          if (stdMastered.has(orderedNorm[idx])) {
            highestMasteredIdx = idx;
          }
        }
        const nextIdx = highestMasteredIdx + 1 < orderedNorm.length ? highestMasteredIdx + 1 : 0;
        let candidateNext = orderedNorm[nextIdx];
        if (stdMastered.has(candidateNext)) {
          const firstUnmastered = orderedNorm.find((code) => !stdMastered.has(code));
          if (firstUnmastered) candidateNext = firstUnmastered;
        }
        if (candidateNext) {
          zdpNextSet.add(candidateNext);
        }
      }
    } else if (zdpNextSet.size === 0 && orderedNorm[0]) {
      zdpNextSet.add(orderedNorm[0]);
    }
  }

  if (competencyCodes.length === 0 && zdpNextSet.size > 0) {
    competencyCodes.push(...Array.from(zdpNextSet).slice(0, 4));
  }
  if (competencyCodes.length === 0 && extractedSkills.size > 0) {
    competencyCodes.push(...Array.from(extractedSkills).slice(0, 3));
  }
  if (competencyCodes.length === 0) {
    competencyCodes.push('H1');
  }

  const zdpNextSkills = zdpNextSet.size > 0 ? Array.from(zdpNextSet) : [...competencyCodes];
  const masteredSkillsAggregated = Array.from(extractedSkills);

  // Processa níveis ZDP explícitos
  const rawLevelInput = input.zdpLevels ?? input.fallbackLevels;
  const rawLevels = Array.isArray(rawLevelInput)
    ? rawLevelInput
    : typeof rawLevelInput === 'string'
    ? rawLevelInput.split(',').map((s) => s.trim())
    : [];

  for (const lvl of rawLevels) {
    if (lvl) {
      const normLvl = normalizeZdpLevel(lvl);
      if (VALID_ZDP_LEVELS.has(normLvl)) {
        extractedLevels.add(normLvl);
        if (students.length === 0) {
          levelDistribution[normLvl] = (levelDistribution[normLvl] || 0) + 1;
        }
      }
    }
  }

  const zdpLevels: StudentLevel[] =
    extractedLevels.size > 0 ? Array.from(extractedLevels) : ['Mochileiro'];

  if (Object.keys(levelDistribution).length === 0) {
    for (const lvl of zdpLevels) {
      levelDistribution[lvl] = 1;
    }
  }

  const track: KnowledgeTrack = deduceTrackFromSkillCode(
    competencyCodes[0],
    typeof input.track === 'string' ? input.track : undefined
  );

  const studentCount =
    typeof input.studentCount === 'number' && input.studentCount > 0
      ? input.studentCount
      : students.length > 0
      ? students.length
      : 1;

  const approximateAgeRange = computeApproximateAgeRange(extractedAges, zdpLevels);
  const sanitizedPrompt = scrubPiiFromText(input.prompt ?? input.customPrompt, piiNamesToScrub);

  const distSummary = Object.entries(levelDistribution)
    .map(([lvl, count]) => `${lvl}: ${count}`)
    .join(', ');

  const pedagogicalPromptContext = [
    `Trilha: ${track}`,
    `Competências Alvo ZDP (N+1): ${zdpNextSkills.join(', ')}`,
    `Competências Já Dominadas pelo Grupo (Base Real): ${
      masteredSkillsAggregated.length > 0 ? masteredSkillsAggregated.slice(0, 12).join(', ') : 'Em sondagem inicial'
    }`,
    `Níveis ZDP: ${zdpLevels.join(', ')} (Distribuição: ${distSummary})`,
    `Faixa Etária Aproximada: ${approximateAgeRange}`,
    `Quantidade de Alunos Selecionados: ${studentCount}`,
  ].join(' | ');

  return {
    competencyCodes,
    zdpNextSkills,
    masteredSkillsAggregated,
    zdpLevels,
    levelDistribution,
    approximateAgeRange,
    ageRangeLabel: approximateAgeRange,
    track,
    studentCount,
    sanitizedPrompt,
    sanitizedCustomPrompt: sanitizedPrompt,
    pedagogicalPromptContext,
  };
}
