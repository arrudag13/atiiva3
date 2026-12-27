import crypto from 'crypto';
import type {
  AdaptiveHistoryItem,
  AdaptiveTestSession,
  ExecutionStep,
  KnowledgeTrack,
  MediaResourceItem,
  StudentLevel,
  User,
} from '../src/types/index.js';
import { ATIVA_COMPETENCY_TREE } from '../src/data/ativaMatrix.js';

const CANONICAL_LEVEL_BY_CODE = new Map<string, StudentLevel>(
  ATIVA_COMPETENCY_TREE.map((node) => [node.code, node.level])
);

export type { ExecutionStep, MediaResourceItem };
export type SanitizedUser = Omit<User, 'temporaryPassword'>;

/**
 * Sanitizador global de Usuário: remove obrigatoriamente `temporaryPassword`,
 * hashes, salts e quaisquer segredos antes de enviar objetos de usuário ou sessão ao frontend.
 */
export function sanitizeUser<T extends Record<string, any> | null | undefined>(
  user: T
): T extends null | undefined ? T : SanitizedUser {
  if (!user || typeof user !== 'object') {
    return user as any;
  }

  const {
    temporaryPassword: _tp,
    password: _pw,
    passwordHash: _ph,
    passwordSalt: _ps,
    salt: _s,
    hash: _h,
    secret: _sec,
    demoFallbackHashes: _dfh,
    ...safeUser
  } = user as Record<string, any>;

  return safeUser as any;
}

export function sanitizeUsers(users: User[]): SanitizedUser[] {
  return (users || []).map((u) => sanitizeUser(u));
}

const TYPOGRAPHIC_DASH_REGEX = /[\u2010\u2011\u2012\u2013\u2014\u2015\u2212\uFE58\uFE63\uFF0D]/g;

/**
 * Normaliza matrículas (`ATV-YYYY-XXXX`):
 * remove espaços nas pontas/internos, converte traços tipográficos (–, —, −, etc.)
 * em hífen ASCII padrão (`-`) e padroniza em MAIÚSCULAS.
 */
export function normalizeRegistrationNumber(value?: string | null): string {
  return String(value || '')
    .replace(TYPOGRAPHIC_DASH_REGEX, '-')
    .replace(/\s+/g, '')
    .toUpperCase();
}

/**
 * Normaliza identificadores de login (e-mail institucional `@atiiva.com` ou matrícula `ATV-YYYY-XXXX`).
 * - E-mails: lowercase sem espaços
 * - Matrículas: UPPERCASE sem espaços e com hífen ASCII padrão (`-`)
 */
export function normalizeLoginIdentifier(raw?: string | null): {
  raw: string;
  normalized: string;
  isEmail: boolean;
  emailLookup: string;
  registrationLookup: string;
} {
  const cleaned = String(raw || '')
    .replace(TYPOGRAPHIC_DASH_REGEX, '-')
    .replace(/\s+/g, '');
  const isEmail = cleaned.includes('@');
  const emailLookup = cleaned.toLowerCase();
  const registrationLookup = cleaned.toUpperCase();
  return {
    raw: String(raw || ''),
    normalized: isEmail ? emailLookup : registrationLookup,
    isEmail,
    emailLookup,
    registrationLookup,
  };
}

const SCRYPT_KEYLEN = 64;
const SCRYPT_PREFIX = 'scrypt$';

/**
 * Gera hash criptográfico de senha com salt aleatório de 16 bytes usando `crypto.scryptSync`.
 * Formato retornado em `encoded`: `scrypt$<saltHex>$<hashHex>`
 */
export function hashPasswordScrypt(
  plainPassword: string,
  saltHex?: string
): { salt: string; hash: string; encoded: string } {
  const normalized = String(plainPassword || '').trim();
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(normalized, salt, SCRYPT_KEYLEN);
  const hash = derivedKey.toString('hex');
  return {
    salt,
    hash,
    encoded: `${SCRYPT_PREFIX}${salt}$${hash}`,
  };
}

/**
 * Verifica senha contra um hash scrypt (`scrypt$<saltHex>$<hashHex>`) usando
 * `crypto.scryptSync` e comparação em tempo constante com `crypto.timingSafeEqual`.
 */
export function verifyPasswordScrypt(
  candidatePassword: string,
  storedEncodedHash?: string | { salt?: string; hash?: string; encoded?: string },
  explicitSalt?: string
): boolean {
  if (!candidatePassword || !storedEncodedHash) return false;
  const cleanCandidate = String(candidatePassword).trim();
  if (!cleanCandidate) return false;

  try {
    let salt = explicitSalt || '';
    let hashHex = '';

    if (typeof storedEncodedHash === 'object') {
      if (storedEncodedHash.encoded && storedEncodedHash.encoded.startsWith(SCRYPT_PREFIX)) {
        const parts = storedEncodedHash.encoded.slice(SCRYPT_PREFIX.length).split('$');
        if (parts.length !== 2) return false;
        salt = parts[0];
        hashHex = parts[1];
      } else {
        salt = storedEncodedHash.salt || explicitSalt || '';
        hashHex = storedEncodedHash.hash || '';
      }
    } else if (storedEncodedHash.startsWith(SCRYPT_PREFIX)) {
      const parts = storedEncodedHash.slice(SCRYPT_PREFIX.length).split('$');
      if (parts.length !== 2) return false;
      salt = parts[0];
      hashHex = parts[1];
    } else {
      hashHex = storedEncodedHash;
    }

    if (!salt || !hashHex) return false;

    const storedBuffer = Buffer.from(hashHex, 'hex');
    if (storedBuffer.length !== SCRYPT_KEYLEN) return false;

    const candidateBuffer = crypto.scryptSync(cleanCandidate, salt, SCRYPT_KEYLEN);
    if (candidateBuffer.length !== storedBuffer.length) return false;

    return crypto.timingSafeEqual(candidateBuffer, storedBuffer);
  } catch {
    return false;
  }
}

export function isScryptEncoded(val?: string): boolean {
  return typeof val === 'string' && val.startsWith(SCRYPT_PREFIX) && val.split('$').length === 3;
}

// =============================================================================
// ENUMS & INTERFACES CANÔNICAS
// =============================================================================

export enum StudentGroupSize {
  INDIVIDUAL = 'INDIVIDUAL',
  DUPLA = 'DUPLA',
  PEQUENOS_GRUPOS = 'PEQUENOS_GRUPOS',
  TURMA = 'TURMA',
}

export interface ActivityMomentItem {
  title: string;
  text: string;
}

export interface ActivityVariations {
  G1?: string;
  G2?: string;
  GA?: string;
  notes?: string[];
}

export interface ParsedActivityObjectives {
  objective: string;
  summary: string;
  preparation: string;
  description: string;
  moments: ActivityMomentItem[];
  execution_steps: ExecutionStep[];
  variations: ActivityVariations;
  rawFallback: string;
}

export interface SemanticCollisionDefinition {
  strippedKey: string;
  codeA: string;
  descriptionA: string;
  codeB: string;
  descriptionB: string;
  reason: string;
  /** Mapeamento explícito de equivalência semântica entre códigos distintos */
  semanticEquivalence?: Record<string, string[]>;
}

export interface CompetencyInconsistencyEntry {
  strippedKey: string;
  type: 'SEMANTIC_COLLISION' | 'LEADING_ZERO_ALIAS' | 'DESCRIPTION_VARIANT';
  codes: Array<{
    code: string;
    canonicalCode: string;
    count: number;
    descriptions: string[];
  }>;
  resolution: string;
}

export interface CanonicalCompetency {
  code: string;
  normalizedCode: string;
  aliases: string[];
  name: string;
  description: string;
  track: KnowledgeTrack;
  level: StudentLevel;
  skil_ids: string[];
  resource_ids: string[];
  hasSemanticCollision: boolean;
  reconciledSemanticAliases: string[];
}

export interface CompetencyCatalogResult {
  catalog: CanonicalCompetency[];
  byCode: Map<string, CanonicalCompetency>;
  rawRowCount: number;
  deduplicatedCount: number;
  inconsistencies: CompetencyInconsistencyEntry[];
}

export interface SanitizedTrackActivity {
  id: string;
  ID: string;
  competencies: string[];
  /** Competências canônicas reconciliadas (exatas + fallback seguro de códigos estendidos) para match ZDP */
  reconciledCanonicalCompetencies: string[];
  rawCompetencies: string[];
  skillIds: string[];
  /** Campos primários preservados para compatibilidade com rotas atuais */
  'Skil ID': string;
  Competência: string;
  'Descrição da competência': string;
  'Nome da Atividade': string;
  'Objetivos da Atividade': string;
  Materiais: string;
  'Duração sugerida': number | string;
  Links: string;
  'Nível': string;
  'Quantidade de alunos': string;
  /** Campos enriquecidos e normalizados */
  groupSize: StudentGroupSize;
  groupSizes: StudentGroupSize[];
  requiresPrintableSheet: boolean;
  parsedObjectives: ParsedActivityObjectives;
  execution_steps: ExecutionStep[];
  mediaResources: MediaResourceItem[];
  track: KnowledgeTrack;
  mergedRowCount: number;
}

export interface SanitizedDescobertaActivity {
  ID: string;
  Trilha: 'Descoberta';
  'Assunto Principal': string;
  'Nome da Atividade': string;
  'Objetivos da Atividade': string;
  Resumo: string;
  Preparação: string;
  'Momento 1 da Atividade': string;
  'Momento 2 da Atividade': string;
  'Momento 3 da Atividade': string;
  'Duração sugerida': number;
  'Quantidade de alunos': string;
  Materiais: string;
  Links?: string;
  /** Competências canônicas de Descoberta (D01, D1, D5, D6, D8, D12, D15, D18, D22) mapeadas em runtime */
  Competência: string;
  competencies: string[];
  reconciledCanonicalCompetencies: string[];
  /** Metadados normalizados opcionais */
  groupSize: StudentGroupSize;
  groupSizes: StudentGroupSize[];
  requiresPrintableSheet: boolean;
  momentos_detalhados: ActivityMomentItem[];
  execution_steps: ExecutionStep[];
  mediaResources: MediaResourceItem[];
  repairedMomento2: boolean;
}

export interface SanitizedAcolhimentoActivity {
  ID: string;
  'Nome da Atividade': string;
  'RECEPÇÃO E CONEXÃO NA PORTA': string;
  'Preparação prévia': string;
  'CHAMADA CRIATIVA': string;
  'ROTEIRO DA ATIVIDADE DE MINDFULNESS': string;
}

// =============================================================================
// 1. CATÁLOGO DE COMPETÊNCIAS & RECONCILIAÇÃO SEMÂNTICA
// =============================================================================

/**
 * Mapa explícito das 6 colisões semânticas detectadas no banco de competências.
 * Estas duplas compartilham o mesmo código caso zeros à esquerda sejam removidos
 * ingenuamente, mas possuem significados pedagógicos DISTINTOS e NÃO devem se
 * sobrescrever silenciosamente.
 */
export const SKILL_SEMANTIC_COLLISIONS: Record<string, SemanticCollisionDefinition> = {
  H1: {
    strippedKey: 'H1',
    codeA: 'H01',
    descriptionA: 'Reconhece e dá nome às emoções que sente',
    codeB: 'H1',
    descriptionB: 'É capaz de manter a atenção sustentada numa tarefa de sala de aula até finalizá-la.',
    reason:
      'H01 (legado: reconhecimento emocional) diverge de H1 (matriz atual: atenção sustentada). H01 equivale semanticamente a H6.',
    semanticEquivalence: {
      H01: ['H6'],
      H1: ['H06'],
    },
  },
  H2: {
    strippedKey: 'H2',
    codeA: 'H02',
    descriptionA: 'Percebe quais situações despertam certas emoções',
    codeB: 'H2',
    descriptionB: 'É capaz de inibir comportamentos impulsivos, aguardar a vez de falar e seguir combinados.',
    reason:
      'H02 (gatilhos emocionais) diverge de H2 (controle inibitório e combinados). Mantidos distintos.',
  },
  H6: {
    strippedKey: 'H6',
    codeA: 'H06',
    descriptionA: 'Capaz de sustentar sua atenção até terminar uma atividade',
    codeB: 'H6',
    descriptionB: 'Consegue reconhecer e nomear emoções que sente (alegria, medo, raiva, tristeza, ansiedade).',
    reason:
      'H06 (legado: atenção sustentada) diverge de H6 (matriz atual: nomear emoções). H06 equivale semanticamente a H1.',
    semanticEquivalence: {
      H06: ['H1'],
      H6: ['H01'],
    },
  },
  H7: {
    strippedKey: 'H7',
    codeA: 'H07',
    descriptionA: 'Aplica estratégias para controlar o efeito das diferentes emoções em seu comportamento',
    codeB: 'H7',
    descriptionB: 'Consegue reconhecer e nomear as emoções que os colegas e adultos estão demonstrando sentir.',
    reason:
      'H07 (autorregulação emocional) diverge de H7 (empatia / leitura emocional de terceiros). Mantidos distintos.',
  },
  MA7: {
    strippedKey: 'MA7',
    codeA: 'MA07',
    descriptionA: 'Conta, representa e grafa números naturais até 20 na reta numérica.',
    codeB: 'MA7',
    descriptionB: 'Conta, representa e grafa números naturais até 100 na reta numérica.',
    reason:
      'MA07 cobre reta numérica até 20, enquanto MA7 amplia para até 100. Preservados como entradas distintas com reconciliação explícita para busca.',
    semanticEquivalence: {
      MA7: ['MA07'],
      MA07: ['MA7'],
    },
  },
  D1: {
    strippedKey: 'D1',
    codeA: 'D01',
    descriptionA: 'Observa, descreve e classifica elementos da natureza viva e não viva.',
    codeB: 'D1',
    descriptionB: 'Identifica características dos seres vivos e dos elementos do ambiente ao redor.',
    reason:
      'D01 e D1 apresentam descrições pedagógicas distintas na trilha Descoberta; códigos preservados separadamente sem sobrescrita.',
    semanticEquivalence: {
      D1: ['D01'],
      D01: ['D1'],
    },
  },
};

/** Conjunto explícito das 6 duplas de códigos protegidos contra remoção cega de zero à esquerda */
export const PROTECTED_COLLISION_CODES = new Set<string>(
  Object.values(SKILL_SEMANTIC_COLLISIONS).flatMap((c) => [c.codeA, c.codeB])
);

/**
 * Normaliza variações de zero à esquerda (ex.: L001 -> L1, L027 -> L27, MA02 -> MA2,
 * E01 -> E1, IL02 -> IL2) APENAS quando representarem a mesma competência.
 * Para códigos nas 6 colisões semânticas protegidas (H01/H1, H02/H2, H06/H6, H07/H7, MA07/MA7, D01/D1),
 * preserva a grafia canônica exata para não sobrescrever competências distintas silenciosamente.
 */
export function normalizeSkillCode(code: string): string {
  if (!code) return '';
  const clean = String(code).trim().toUpperCase();
  if (!clean) return '';

  if (PROTECTED_COLLISION_CODES.has(clean)) {
    return clean;
  }

  return clean.replace(/^([A-Z]+)0*(\d+)$/, '$1$2');
}

/**
 * Retorna os códigos reconciliados semanticamente para fins de busca e pareamento
 * entre a matriz curricular atual e os bancos legados de atividades, sem sobrescrever
 * competências distintas no catálogo canônico.
 */
export function getReconciledSkillCodes(code: string): string[] {
  const canonical = normalizeSkillCode(code);
  if (!canonical) return [];

  const result = new Set<string>([canonical]);

  for (const collision of Object.values(SKILL_SEMANTIC_COLLISIONS)) {
    if (collision.semanticEquivalence?.[canonical]) {
      for (const eq of collision.semanticEquivalence[canonical]) {
        result.add(eq);
      }
    }
  }

  return Array.from(result);
}

/**
 * Mapa explícito de reconciliação de TODOS os 316 códigos estendidos presentes nos bancos
 * `data/banco_atividades_*.json` para a competência canônica correspondente dentre as 203
 * competências canônicas de `data/banco_de_competencia.json`.
 *
 * REGRAS INVIOLÁVEIS:
 * - Nenhuma das 203 competências canônicas aparece como chave deste mapa.
 * - Nenhuma das 6 colisões semânticas protegidas (H01/H1, H02/H2, H06/H6, H07/H7, MA07/MA7, D01/D1)
 *   é sobrescrita ou fundida.
 * - Usado exclusivamente como equivalência/fallback seguro no motor ZDP e na busca, preservando
 *   prioridade máxima para o match canônico exato.
 */
export const EXTENDED_CODE_TO_CANONICAL: Record<string, string> = {
  // === LEITURA (44 códigos estendidos -> 38 canônicos L1..L144) ===
  L8: 'L7',
  L11: 'L10',
  L12: 'L13',
  L14: 'L13',
  L15: 'L13',
  L16: 'L13',
  L17: 'L13',
  L18: 'L13',
  L19: 'L23',
  L20: 'L23',
  L21: 'L23',
  L22: 'L23',
  L24: 'L23',
  L25: 'L26',
  L28: 'L27',
  L29: 'L27',
  L30: 'L27',
  L31: 'L33',
  L32: 'L33',
  L36: 'L37',
  L44: 'L45',
  L47: 'L49',
  L50: 'L49',
  L51: 'L52',
  L54: 'L52',
  L56: 'L58',
  L59: 'L58',
  L64: 'L62',
  L72: 'L76',
  L79: 'L77',
  L80: 'L77',
  L82: 'L86',
  L85: 'L86',
  L89: 'L91',
  L92: 'L91',
  L95: 'L91',
  L97: 'L101',
  L110: 'L109',
  L114: 'L111',
  L116: 'L111',
  L125: 'L128',
  L126: 'L128',
  L127: 'L128',
  L129: 'L128',

  // === MATEMÁTICA (102 códigos estendidos: MA*, MB*, MC* -> 42 canônicos MA1..MA92, MB13..MB34) ===
  // Nota: MA07 e MA7 são colisão protegida e não são fundidos nem tocados aqui.
  MA8: 'MA9',
  MA12: 'MA11',
  MA13: 'MA11',
  MA14: 'MA15',
  MA21: 'MA20',
  MA24: 'MA23',
  MA27: 'MA26',
  MA28: 'MA26',
  MA29: 'MA30',
  MA31: 'MA30',
  MA33: 'MA34',
  MA35: 'MA34',
  MA36: 'MA34',
  MA38: 'MA41',
  MA39: 'MA41',
  MA45: 'MA44',
  MA46: 'MA44',
  MA47: 'MA44',
  MA48: 'MA44',
  MA49: 'MA53',
  MA50: 'MA53',
  MA51: 'MA53',
  MA54: 'MA53',
  MA55: 'MA53',
  MA56: 'MA53',
  MA57: 'MA53',
  MA58: 'MA62',
  MA59: 'MA62',
  MA60: 'MA62',
  MA61: 'MA62',
  MA63: 'MA62',
  MA64: 'MA65',
  MA67: 'MA66',
  MA68: 'MA66',
  MA69: 'MA71',
  MA70: 'MA71',
  MA73: 'MA74',
  MA76: 'MA75',
  MA77: 'MA75',
  MA78: 'MA75',
  MA79: 'MA81',
  MA80: 'MA81',
  MA83: 'MA82',
  MA84: 'MA82',
  MA85: 'MA82',
  MA86: 'MA82',
  MA87: 'MA82',
  MA88: 'MA92',
  MA89: 'MA92',
  MA91: 'MA92',
  MA93: 'MA92',
  MB2: 'MB13',
  MB3: 'MB13',
  MB4: 'MB13',
  MB5: 'MB13',
  MB6: 'MB13',
  MB8: 'MB13',
  MB9: 'MB13',
  MB10: 'MB13',
  MB11: 'MB13',
  MB12: 'MB13',
  MB14: 'MB13',
  MB15: 'MB17',
  MB18: 'MB17',
  MB19: 'MB17',
  MB20: 'MB21',
  MB23: 'MB22',
  MB25: 'MB24',
  MB26: 'MB24',
  MB27: 'MB29',
  MB28: 'MB29',
  MB31: 'MB29',
  MB32: 'MB34',
  MB35: 'MB34',
  MB36: 'MB34',
  MB37: 'MB34',
  MB38: 'MB34',
  MB39: 'MB34',
  MB40: 'MB34',
  MB41: 'MB34',
  MB42: 'MB34',
  MB43: 'MB34',
  MB44: 'MB34',
  MB45: 'MB34',
  MB46: 'MB34',
  // MC* (Estatística, Tabelas, Gráficos e Probabilidade -> MB13..MB34 por progressão de complexidade)
  MC1: 'MB13',
  MC3: 'MB13',
  MC4: 'MB21',
  MC5: 'MB21',
  MC6: 'MB17',
  MC7: 'MB17',
  MC8: 'MB22',
  MC9: 'MB17',
  MC10: 'MB24',
  MC11: 'MB29',
  MC12: 'MB29',
  MC13: 'MB24',
  MC14: 'MB29',
  MC15: 'MB34',
  MC16: 'MB34',
  MC18: 'MB34',
  MC19: 'MB34',

  // === REDAÇÃO / ESCRITA (48 códigos estendidos -> 24 canônicos E1..E72) ===
  E3: 'E2',
  E4: 'E5',
  E6: 'E5',
  E8: 'E7',
  E9: 'E7',
  E10: 'E7',
  E11: 'E7',
  E12: 'E7',
  E13: 'E18',
  E14: 'E18',
  E15: 'E18',
  E16: 'E18',
  E17: 'E18',
  E20: 'E19',
  E22: 'E21',
  E24: 'E23',
  E25: 'E23',
  E26: 'E23',
  E27: 'E30',
  E28: 'E30',
  E29: 'E30',
  E31: 'E30',
  E32: 'E33',
  E35: 'E34',
  E36: 'E34',
  E37: 'E34',
  E38: 'E40',
  E39: 'E40',
  E41: 'E40',
  E45: 'E44',
  E48: 'E47',
  E49: 'E47',
  E50: 'E47',
  E51: 'E47',
  E52: 'E55',
  E53: 'E55',
  E54: 'E55',
  E56: 'E55',
  E61: 'E60',
  E62: 'E60',
  E63: 'E60',
  E64: 'E60',
  E65: 'E69',
  E66: 'E69',
  E67: 'E69',
  E68: 'E69',
  E70: 'E69',
  E71: 'E72',

  // === INGLÊS (106 códigos estendidos: IL*, IR*, IS*, IW* -> 46 canônicos por sub-eixo) ===
  // Listening (IL)
  IL1: 'IL2',
  IL4: 'IL3',
  IL5: 'IL3',
  IL6: 'IL7',
  IL10: 'IL9',
  IL11: 'IL9',
  IL12: 'IL9',
  IL13: 'IL9',
  IL14: 'IL9',
  IL15: 'IL9',
  IL16: 'IL21',
  IL17: 'IL21',
  IL18: 'IL21',
  IL19: 'IL21',
  IL20: 'IL21',
  IL24: 'IL23',
  // Reading (IR)
  IR2: 'IR1',
  IR3: 'IR1',
  IR4: 'IR1',
  IR5: 'IR7',
  IR6: 'IR7',
  IR8: 'IR7',
  IR9: 'IR10',
  IR11: 'IR10',
  IR12: 'IR10',
  IR13: 'IR10',
  IR14: 'IR10',
  IR15: 'IR10',
  IR16: 'IR21',
  IR17: 'IR21',
  IR18: 'IR21',
  IR19: 'IR21',
  IR20: 'IR21',
  IR22: 'IR21',
  IR23: 'IR24',
  IR25: 'IR24',
  IR26: 'IR24',
  IR27: 'IR24',
  IR28: 'IR24',
  IR29: 'IR33',
  IR30: 'IR33',
  IR31: 'IR33',
  IR32: 'IR33',
  IR34: 'IR33',
  IR35: 'IR36',
  IR39: 'IR38',
  IR40: 'IR38',
  IR41: 'IR38',
  IR42: 'IR44',
  IR43: 'IR44',
  IR46: 'IR45',
  IR47: 'IR48',
  IR49: 'IR48',
  IR50: 'IR48',
  IR51: 'IR48',
  IR52: 'IR48',
  IR53: 'IR48',
  IR54: 'IR48',
  // Speaking (IS)
  IS2: 'IS1',
  IS4: 'IS3',
  IS5: 'IS6',
  IS7: 'IS6',
  IS9: 'IS8',
  IS11: 'IS10',
  IS12: 'IS10',
  IS13: 'IS15',
  IS14: 'IS15',
  IS17: 'IS16',
  IS18: 'IS19',
  IS21: 'IS20',
  // Writing (IW)
  IW5: 'IW4',
  IW6: 'IW4',
  IW7: 'IW4',
  IW8: 'IW10',
  IW9: 'IW10',
  IW11: 'IW10',
  IW12: 'IW10',
  IW13: 'IW14',
  IW16: 'IW15',
  IW19: 'IW18',
  IW20: 'IW18',
  IW21: 'IW23',
  IW22: 'IW23',
  IW24: 'IW23',
  IW27: 'IW26',
  IW28: 'IW26',
  IW29: 'IW30',
  IW31: 'IW30',
  IW32: 'IW30',
  IW33: 'IW35',
  IW34: 'IW35',
  IW37: 'IW36',
  IW38: 'IW36',
  IW39: 'IW36',
  IW40: 'IW36',
  IW41: 'IW36',
  IW42: 'IW36',
  IW43: 'IW36',
  IW44: 'IW50',
  IW45: 'IW50',
  IW46: 'IW50',
  IW47: 'IW50',
  IW48: 'IW50',
  IW49: 'IW50',
  IW51: 'IW50',
  IW52: 'IW50',

  // === HABILIDADES PARA A VIDA (16 códigos estendidos -> mapeamento semântico direto, preservando H01/H1, H02/H2, H06/H6, H07/H7) ===
  H4: 'H41',  // Confia em sua habilidade de ter sucesso -> Perspectiva otimista / autoeficácia
  H9: 'H8',   // Resiste a gratificação instantânea -> Autocontrole / autorregulação
  H12: 'H13', // Percebe como seu comportamento afeta os outros -> Ajusta comportamento com devolutiva
  H25: 'H27', // Reconhece erros e pede desculpas -> Responsabilidade relacional
  H28: 'H27', // Respeita prazos de entrega -> Responsável com sua parte da tarefa
  H29: 'H21', // Oferece críticas de maneira construtiva -> Comunica ideias sem magoar ou ofender
  H32: 'H31', // Mantém equilíbrio em situações de estresse -> Tolerância a frustrações
  H38: 'H36', // Monitora o plano para alcançar metas -> Desenvolve plano para alcançar metas
  H39: 'H37', // Flexibilidade para reorganizar estratégias -> Prioridades e estratégias para metas
  H40: 'H37', // Estima e controla o tempo para tarefas -> Prioridades e estratégias para metas
  H49: 'H48', // Projeta a voz de acordo com o ambiente -> Fala com articulação clara
  H50: 'H48', // Controla intervalos e interjeições durante a fala -> Fala com articulação clara
  H53: 'H52', // Comunica com conexão, empatia e respeito -> Escolhe palavras para objetivo comunicativo
  H54: 'H52', // Compreende impacto de falhas na comunicação -> Escolhe palavras para objetivo comunicativo
  H55: 'H22', // Discrimina situações sociais formais e informais -> Segue regras acordadas do espaço social
  H56: 'H18', // Estrutura da conversa: troca de turnos, escuta ativa -> Mantém escuta ativa
};

/** Índice reverso: para cada competência canônica, quais códigos estendidos reconciliam para ela */
export const CANONICAL_TO_EXTENDED_CODES: Record<string, string[]> = (() => {
  const reverse: Record<string, string[]> = {};
  for (const [extCode, canonicalCode] of Object.entries(EXTENDED_CODE_TO_CANONICAL)) {
    if (!reverse[canonicalCode]) {
      reverse[canonicalCode] = [];
    }
    reverse[canonicalCode].push(extCode);
  }
  return reverse;
})();

/**
 * Resolve um código estendido para sua competência canônica correspondente dentre as 203 canônicas.
 * Nunca sobrescreve nem funde nenhuma das 6 colisões protegidas (H01/H1, H02/H2, H06/H6, H07/H7, MA07/MA7, D01/D1).
 * Retorna `null` se o código já for canônico ou protegido.
 */
export function resolveExtendedToCanonical(code: string): string | null {
  const normalized = normalizeSkillCode(code);
  if (!normalized || PROTECTED_COLLISION_CODES.has(normalized)) {
    return null;
  }
  return EXTENDED_CODE_TO_CANONICAL[normalized] || null;
}

/**
 * Retorna a lista de códigos estendidos que reconciliam para uma competência canônica (ou suas equivalências protegidas).
 */
export function getExtendedCodesForCanonical(code: string): string[] {
  const reconciled = getReconciledSkillCodes(code);
  const out = new Set<string>();
  for (const c of reconciled) {
    const mapped = CANONICAL_TO_EXTENDED_CODES[c];
    if (mapped) {
      for (const ext of mapped) out.add(ext);
    }
  }
  return Array.from(out);
}

/**
 * Mapeamento em runtime dos 11 valores de "Assunto Principal" do banco da Trilha Descoberta
 * (220 atividades) para as 9 competências canônicas de Descoberta (D01, D1, D5, D6, D8, D12, D15, D18, D22).
 * Preserva D01 e D1 como códigos distintos sem colisão silenciosa.
 */
export const DESCOBERTA_SUBJECT_TO_CANONICAL: Record<string, string[]> = {
  'ciencia da natureza': ['D01', 'D1', 'D6'],
  'ciencias humanas': ['D12', 'D1'],
  'cidadania e direitos': ['D15', 'D22'],
  'arte e cultura': ['D5', 'D01'],
  saude: ['D1', 'D12'],
  esporte: ['D5', 'D12'],
  'bem estar': ['D1', 'D8'],
  sustentabilidade: ['D8', 'D15'],
  'astronomia e astronautica': ['D8', 'D6'],
  tecnologia: ['D18', 'D22'],
  empreendedorismo: ['D22', 'D15'],
};

/**
 * Mapeia o campo "Assunto Principal" de uma atividade da Trilha Descoberta para as
 * competências canônicas correspondentes em runtime (D01, D1, D5, D6, D8, D12, D15, D18, D22).
 */
export function mapDescobertaSubjectToCanonicalCompetencies(subject?: string): string[] {
  const normalized = String(subject || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) {
    return ['D01', 'D1'];
  }

  if (DESCOBERTA_SUBJECT_TO_CANONICAL[normalized]) {
    return [...DESCOBERTA_SUBJECT_TO_CANONICAL[normalized]];
  }

  for (const [key, codes] of Object.entries(DESCOBERTA_SUBJECT_TO_CANONICAL)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return [...codes];
    }
  }

  return ['D01', 'D1'];
}

export function deduceTrackFromSkillCode(code: string, explicitTrack?: string): KnowledgeTrack {
  if (explicitTrack) {
    if (/vida|habilidade/i.test(explicitTrack)) return 'Habilidades para a Vida';
    if (/matem/i.test(explicitTrack)) return 'Matemática';
    if (/leitura/i.test(explicitTrack)) return 'Leitura';
    if (/reda|escrita/i.test(explicitTrack)) return 'Redação';
    if (/ingl/i.test(explicitTrack)) return 'Inglês';
    if (/desc/i.test(explicitTrack)) return 'Descoberta';
  }
  const clean = String(code || '').trim().toUpperCase();
  if (clean.startsWith('H')) return 'Habilidades para a Vida';
  if (clean.startsWith('L')) return 'Leitura';
  if (clean.startsWith('MA') || clean.startsWith('MB') || clean.startsWith('MC')) return 'Matemática';
  if (clean.startsWith('E')) return 'Redação';
  if (clean.startsWith('I')) return 'Inglês';
  if (clean.startsWith('D')) return 'Descoberta';
  return 'Habilidades para a Vida';
}

function normalizeDescriptionForCompare(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function computeTokenSimilarity(a: string, b: string): number {
  const tokensA = new Set(normalizeDescriptionForCompare(a).split(' ').filter((w) => w.length > 2));
  const tokensB = new Set(normalizeDescriptionForCompare(b).split(' ').filter((w) => w.length > 2));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  return intersection / Math.min(tokensA.size, tokensB.size);
}

/**
 * Deduplica `banco_de_competencia.json` preservando catálogo canônico único,
 * detecta colisões semânticas e variações de zero à esquerda, e emite relatório no console.
 */
export function sanitizeCompetencyCatalog(
  rawRecords: any[],
  options: { logReport?: boolean } = {}
): CompetencyCatalogResult {
  const { logReport = true } = options;

  // 1. Agrupamento bruto por código exato e por chave sem zeros à esquerda (para auditoria)
  const exactGroups = new Map<
    string,
    {
      rawCode: string;
      count: number;
      descriptions: Map<string, number>;
      skilIds: Set<string>;
      resourceIds: Set<string>;
    }
  >();

  for (const row of rawRecords || []) {
    const rawCode = String(row['Competência'] || row.Competencia || '').trim().toUpperCase();
    if (!rawCode) continue;
    const desc = sanitizePresentationText(
      String(row['Descrição da competência'] || row.Descricao_da_competencia || '').trim()
    );
    const skilId = String(row['Skil ID'] || row.Skil_ID || '').trim();
    const resId = String(row.ID || '').trim();

    let grp = exactGroups.get(rawCode);
    if (!grp) {
      grp = {
        rawCode,
        count: 0,
        descriptions: new Map(),
        skilIds: new Set(),
        resourceIds: new Set(),
      };
      exactGroups.set(rawCode, grp);
    }
    grp.count++;
    if (desc) grp.descriptions.set(desc, (grp.descriptions.get(desc) || 0) + 1);
    if (skilId) grp.skilIds.add(skilId);
    if (resId) grp.resourceIds.add(resId);
  }

  // 2. Audita grupos que colidiriam ao remover zeros à esquerda
  const strippedBuckets = new Map<string, string[]>();
  for (const rawCode of exactGroups.keys()) {
    const stripped = rawCode.replace(/^([A-Z]+)0*(\d+)$/, '$1$2');
    const arr = strippedBuckets.get(stripped) || [];
    arr.push(rawCode);
    strippedBuckets.set(stripped, arr);
  }

  const inconsistencies: CompetencyInconsistencyEntry[] = [];
  const dynamicallyProtected = new Set<string>(PROTECTED_COLLISION_CODES);

  for (const [strippedKey, rawCodes] of strippedBuckets.entries()) {
    if (rawCodes.length <= 1) continue;

    const knownCollision = SKILL_SEMANTIC_COLLISIONS[strippedKey];
    const codeSummaries = rawCodes.sort().map((rc) => {
      const grp = exactGroups.get(rc)!;
      const descs = Array.from(grp.descriptions.keys());
      return {
        code: rc,
        canonicalCode: normalizeSkillCode(rc),
        count: grp.count,
        descriptions: descs,
      };
    });

    if (knownCollision) {
      inconsistencies.push({
        strippedKey,
        type: 'SEMANTIC_COLLISION',
        codes: codeSummaries,
        resolution: knownCollision.reason,
      });
    } else {
      // Verifica dinamicamente se descrições são equivalentes ou divergentes
      const descA = codeSummaries[0]?.descriptions[0] || '';
      const descB = codeSummaries[1]?.descriptions[0] || '';
      const sim = computeTokenSimilarity(descA, descB);

      if (sim < 0.45 && descA && descB) {
        // Colisão semântica não mapeada previamente -> protege dinamicamente contra sobrescrita!
        for (const rc of rawCodes) dynamicallyProtected.add(rc);
        inconsistencies.push({
          strippedKey,
          type: 'SEMANTIC_COLLISION',
          codes: codeSummaries.map((cs) => ({ ...cs, canonicalCode: cs.code })),
          resolution: `Colisão semântica detectada automaticamente (similaridade=${sim.toFixed(2)}). Códigos preservados separadamente sem sobrescrita.`,
        });
      } else {
        inconsistencies.push({
          strippedKey,
          type: 'LEADING_ZERO_ALIAS',
          codes: codeSummaries,
          resolution: `Mesma competência normalizada para código canônico "${strippedKey}" (aliases preservados: ${rawCodes.join(', ')}).`,
        });
      }
    }
  }

  // 3. Constrói catálogo canônico deduplicado
  const byCode = new Map<string, CanonicalCompetency>();

  for (const [rawCode, grp] of exactGroups.entries()) {
    const canonicalCode = dynamicallyProtected.has(rawCode) ? rawCode : normalizeSkillCode(rawCode);
    const sortedDescs = Array.from(grp.descriptions.entries()).sort(
      (a, b) => b[1] - a[1] || b[0].length - a[0].length
    );
    const bestDesc = sortedDescs[0]?.[0] || '';
    const strippedKey = rawCode.replace(/^([A-Z]+)0*(\d+)$/, '$1$2');
    const isCollision = dynamicallyProtected.has(rawCode) || Boolean(SKILL_SEMANTIC_COLLISIONS[strippedKey]);
    const reconciledAliases = getReconciledSkillCodes(canonicalCode).filter((c) => c !== canonicalCode);

    const existing = byCode.get(canonicalCode);
    if (!existing) {
      const track = deduceTrackFromSkillCode(canonicalCode);
      byCode.set(canonicalCode, {
        code: canonicalCode,
        normalizedCode: canonicalCode,
        aliases: rawCode !== canonicalCode ? [rawCode] : [],
        name: `${canonicalCode} - ${bestDesc ? (bestDesc.length > 60 ? `${bestDesc.slice(0, 57)}...` : bestDesc) : canonicalCode}`,
        description: bestDesc,
        track,
        level: CANONICAL_LEVEL_BY_CODE.get(canonicalCode) || 'Desbravador',
        skil_ids: Array.from(grp.skilIds),
        resource_ids: Array.from(grp.resourceIds),
        hasSemanticCollision: isCollision,
        reconciledSemanticAliases: reconciledAliases,
      });
    } else {
      if (rawCode !== canonicalCode && !existing.aliases.includes(rawCode)) {
        existing.aliases.push(rawCode);
      }
      // Se a nova descrição for mais completa e da mesma competência, mantém a mais rica
      if (bestDesc.length > existing.description.length) {
        existing.description = bestDesc;
        existing.name = `${canonicalCode} - ${bestDesc.length > 60 ? `${bestDesc.slice(0, 57)}...` : bestDesc}`;
      }
      for (const s of grp.skilIds) {
        if (!existing.skil_ids.includes(s)) existing.skil_ids.push(s);
      }
      for (const r of grp.resourceIds) {
        if (!existing.resource_ids.includes(r)) existing.resource_ids.push(r);
      }
    }
  }

  const catalog = Array.from(byCode.values());

  if (logReport && inconsistencies.length > 0) {
    const collisions = inconsistencies.filter((i) => i.type === 'SEMANTIC_COLLISION');
    const aliases = inconsistencies.filter((i) => i.type === 'LEADING_ZERO_ALIAS');
    console.warn(
      `\n[DataSanitizer][Competências] Relatório de Auditoria: ${rawRecords.length} linhas -> ${catalog.length} competências canônicas únicas.`
    );
    console.warn(
      `[DataSanitizer][Competências] Colisões semânticas preservadas (${collisions.length}):`
    );
    for (const c of collisions) {
      const summary = c.codes
        .map((x) => `${x.code}="${(x.descriptions[0] || '').slice(0, 55)}"`)
        .join('  ≠  ');
      console.warn(`  • [${c.strippedKey}] ${summary} => ${c.resolution}`);
    }
    if (aliases.length > 0) {
      console.info(
        `[DataSanitizer][Competências] Aliases de zero à esquerda unificados (${aliases.length}): ${aliases
          .map((a) => `${a.codes.map((x) => x.code).join(' <-> ')} => ${a.strippedKey}`)
          .join('; ')}`
      );
    }
  }

  return {
    catalog,
    byCode,
    rawRowCount: rawRecords.length,
    deduplicatedCount: catalog.length,
    inconsistencies,
  };
}

// =============================================================================
// 2. HIGIENIZAÇÃO DE TERMOS LEGADOS & FLAGS DE MATERIAL IMPRESSO
// =============================================================================

/**
 * Higieniza termos legados na camada de apresentação preservando o sentido pedagógico:
 * - "Alicerce" -> "ATIVA" (ajustando artigos/preposições: "do Alicerce" -> "da ATIVA", etc.)
 * - "Polo" -> "Escola/Sala" (evitando expressões geográficas/científicas como "polo norte/sul/magnético")
 * - "Líder" -> "Professor(a)" somente quando se referir ao docente (preservando papéis de alunos/grupos
 *   como "líder da equipe", "líder do grupo", "um líder em cada equipe", "líder indígena", etc.)
 */
export function sanitizePresentationText(input?: string): string {
  if (!input || typeof input !== 'string') return '';
  let text = input;

  // 1. "Alicerce" -> "ATIVA"
  text = text
    .replace(/\b([Dd])o\s+Alicerce\b/g, '$1a ATIVA')
    .replace(/\b([Nn])o\s+Alicerce\b/g, '$1a ATIVA')
    .replace(/\b([Pp])elo\s+Alicerce\b/g, '$1ela ATIVA')
    .replace(/\b([Aa])o\s+Alicerce\b/g, (_, a) => (a === 'A' ? 'À ATIVA' : 'à ATIVA'))
    .replace(/\b([Oo])\s+Alicerce\b/g, (_, o) => (o === 'O' ? 'A ATIVA' : 'a ATIVA'))
    .replace(/\bAlicerce\b/gi, 'ATIVA');

  // 2. "Polo" -> "Escola/Sala" (preservando termos geográficos/científicos/esportivos)
  const nonSchoolPoloLookahead =
    '(?!\\s+(?:norte|sul|magn[eé]tic[oa]s?|aqu[aá]tic[oa]|positiv[oa]|negativ[oa]|econ[oô]mic[oa]|industrial|tecnol[oó]gic[oa]|cultural|tur[ií]stic[oa]))';

  text = text
    .replace(new RegExp(`\\b([Nn])o\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, 'g'), '$1a Escola/Sala')
    .replace(new RegExp(`\\b([Dd])o\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, 'g'), '$1a Escola/Sala')
    .replace(new RegExp(`\\b([Pp])elo\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, 'g'), '$1ela Escola/Sala')
    .replace(
      new RegExp(`\\b([Aa])o\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, 'g'),
      (_, a) => (a === 'A' ? 'À Escola/Sala' : 'à Escola/Sala')
    )
    .replace(
      new RegExp(`\\b([Oo])\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, 'g'),
      (_, o) => (o === 'O' ? 'A Escola/Sala' : 'a Escola/Sala')
    )
    .replace(
      new RegExp(`\\b([Ss])eu\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, 'g'),
      (_, s) => (s === 'S' ? 'Sua Escola/Sala' : 'sua Escola/Sala')
    )
    .replace(
      new RegExp(`\\b([Pp])r[óo]prio\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, 'g'),
      (_, p) => (p === 'P' ? 'Própria Escola/Sala' : 'própria Escola/Sala')
    )
    .replace(new RegExp(`\\b[Pp]olo\\b${nonSchoolPoloLookahead}`, 'g'), 'Escola/Sala');

  // 3. "Líder" -> "Professor(a)" somente quando se referir ao docente.
  // Protege temporariamente contextos onde "líder" refere-se a aluno/grupo/figura histórica/política.
  const protectedTokens: string[] = [];
  const protect = (match: string) => {
    const token = `__LIDER_KEEP_${protectedTokens.length}__`;
    protectedTokens.push(match);
    return token;
  };

  // Contextos de aluno/equipe/tema que NÃO devem ser convertidos para Professor(a)
  const nonTeacherLiderPatterns: RegExp[] = [
    /\b(?:um|uma|o|a|como|ser|ser[aá]|escolh\w+|eleg\w+|design\w+|nome\w+|defin\w+|haver\s+um)\s+l[ií]der\s+(?:da|do|de|em|por|para)\s+(?:cada\s+)?(?:equipe|grupo|dupla|time|turma|trio|jogo|brincadeira|rodada|expedi[çc][ãa]o|miss[ãa]o|projeto)\b/gi,
    /\bl[ií]der(?:es)?\s+(?:da|do|de|em|por)\s+(?:cada\s+)?(?:equipe|grupo|dupla|time|turma|trio|jogo|brincadeira|rodada|comunidade|tribo|aldeia|movimento|na[çc][ãa]o|pa[ií]s|equipes|grupos)\b/gi,
    /\bl[ií]der(?:es)?\s+(?:ind[ií]genas?|comunit[aá]ri[oa]s?|mundiais?|pol[ií]tic[oa]s?|hist[oó]ric[oa]s?|religios[oa]s?|estudiant(?:is|il)|juveni(?:s|l)|esportiv[oa]s?|ambientais?)\b/gi,
    /\b(?:papel|fun[çc][ãa]o|posto|cargo|figura)\s+de\s+l[ií]der\b/gi,
    /\b(?:cada\s+(?:grupo|equipe|dupla|time)\s+(?:ter[aá]|deve\s+ter|escolh\w+|eleg\w+|indica\w*|define|nomeia)\s+(?:um|uma|seu|sua)\s+)l[ií]der\b/gi,
  ];

  for (const rx of nonTeacherLiderPatterns) {
    text = text.replace(rx, protect);
  }

  // Substituições para referências ao docente
  text = text
    .replace(/\balunos\s+e\s+l[ií]deres\b/gi, (m) =>
      m[0] === 'A' ? 'Alunos e Professores(as)' : 'alunos e professores(as)'
    )
    .replace(/\b([Oo])\(a\)\s+[Ll][ií]der\b/g, (_, o) =>
      o === 'O' ? 'O(A) Professor(a)' : 'o(a) Professor(a)'
    )
    .replace(/\b([Pp])elo\s+[Ll][ií]der\b/g, (_, p) =>
      p === 'P' ? 'Pelo(a) Professor(a)' : 'pelo(a) Professor(a)'
    )
    .replace(/\b([Aa])o\s+[Ll][ií]der\b/g, (_, a) =>
      a === 'A' ? 'Ao(À) Professor(a)' : 'ao(à) Professor(a)'
    )
    .replace(/\b([Dd])o\s+[Ll][ií]der\b/g, (_, d) =>
      d === 'D' ? 'Do(a) Professor(a)' : 'do(a) Professor(a)'
    )
    .replace(/\b([Cc])om\s+o\s+[Ll][ií]der\b/g, (_, c) =>
      c === 'C' ? 'Com o(a) Professor(a)' : 'com o(a) Professor(a)'
    )
    .replace(/\b([Oo])\s+[Ll][ií]der\b/g, (_, o) =>
      o === 'O' ? 'O(A) Professor(a)' : 'o(a) Professor(a)'
    )
    .replace(/,\s*[Ll][ií]der([!?.])/g, ', Professor(a)$1')
    .replace(/\bL[ií]der(?=\s*[:!?,]|\s+(?:dever[aá]|pode|irá|ira|vai|fala|explica|orienta|auxilia|medeia|conduz|apresenta|distribui|verifica|corrige|observa|pergunta|pede))/g, 'Professor(a)');

  // Restaura menções protegidas de líder de equipe/aluno/histórico
  text = text.replace(/__LIDER_KEEP_(\d+)__/g, (_, idx) => protectedTokens[Number(idx)] ?? '');

  return text;
}

/**
 * Detecta se a atividade exige material impresso/ficha com base nos marcadores obrigatórios:
 * "PDF", "imprima", "anexo", "cartela" ou "caça-palavras".
 */
export function detectRequiresPrintableSheet(...texts: Array<string | undefined | null>): boolean {
  const combined = texts.filter(Boolean).join(' ');
  if (!combined) return false;
  return /\b(?:pdf|imprima|anexos?|cartelas?|ca[çc]a[\s-]?palavras?)\b/i.test(combined);
}

/**
 * Normaliza o campo `"Quantidade de alunos"` para a enumeração limpa:
 * `INDIVIDUAL`, `DUPLA`, `PEQUENOS_GRUPOS`, `TURMA`.
 */
export function normalizeStudentGroupSize(raw?: string): {
  primary: StudentGroupSize;
  all: StudentGroupSize[];
} {
  const cleaned = String(raw || '').trim();
  if (!cleaned) {
    return { primary: StudentGroupSize.PEQUENOS_GRUPOS, all: [StudentGroupSize.PEQUENOS_GRUPOS] };
  }

  const parts = cleaned
    .split(/[;,/]/)
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);

  const found: StudentGroupSize[] = [];
  const pushUnique = (val: StudentGroupSize) => {
    if (!found.includes(val)) found.push(val);
  };

  for (const part of parts) {
    if (part === '1' || /\bindividual\b/.test(part)) {
      pushUnique(StudentGroupSize.INDIVIDUAL);
    } else if (part === '2' || /\bduplas?\b|\bpares?\b/.test(part)) {
      pushUnique(StudentGroupSize.DUPLA);
    } else if (/3\s*ou\s*mais|pequenos?\s*grupos?|trios?|equipes?|grupos?/.test(part)) {
      pushUnique(StudentGroupSize.PEQUENOS_GRUPOS);
    } else if (/turma|coletiv|roda|sala/.test(part)) {
      pushUnique(StudentGroupSize.TURMA);
    }
  }

  if (found.length === 0) {
    pushUnique(StudentGroupSize.PEQUENOS_GRUPOS);
  }

  // Ordem de prioridade determinística para o valor principal quando há múltiplos formatos
  const priorityOrder: StudentGroupSize[] = [
    StudentGroupSize.PEQUENOS_GRUPOS,
    StudentGroupSize.DUPLA,
    StudentGroupSize.INDIVIDUAL,
    StudentGroupSize.TURMA,
  ];
  const primary =
    found.length === 1
      ? found[0]
      : priorityOrder.find((p) => found.includes(p)) || found[0];

  return { primary, all: found };
}

// =============================================================================
// 3. PARSING ESTRUTURADO DO CAMPO "OBJETIVOS DA ATIVIDADE" & EXTRAÇÃO DE MÍDIA
// =============================================================================

/**
 * Valida se uma string contém uma URL externa real utilizável (YouTube, Google Drive, HTTP/HTTPS),
 * descartando placeholders como "-", "N/A", "nenhum", etc.
 */
export function isValidExternalLink(link: any): boolean {
  if (!link || typeof link !== 'string') return false;
  const clean = link.trim();
  if (!clean || clean === '-' || clean.toLowerCase() === 'n/a' || clean.toLowerCase() === 'nenhum') {
    return false;
  }
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(clean) || /^www\.[^\s/$.?#].[^\s]*$/i.test(clean);
}

/**
 * Extrai o ID de vídeo do YouTube de URLs no formato watch?v=, youtu.be/, embed/ ou shorts/.
 */
export function extractYoutubeVideoId(url: string): string | undefined {
  if (!url) return undefined;
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i
  );
  return match ? match[1] : undefined;
}

/**
 * Extrai todas as URLs válidas presentes tanto no campo `Links` quanto dentro do texto
 * de `Objetivos da Atividade` e `Materiais`, classificando em YouTube, Google Drive ou Link externo.
 */
export function extractMediaResources(
  ...sources: Array<string | undefined | null | { text?: string; labelHint?: string }>
): MediaResourceItem[] {
  const seenUrls = new Set<string>();
  const resources: MediaResourceItem[] = [];
  const urlRegex = /(https?:\/\/[^\s<>"')\]};,]+|www\.[^\s<>"')\]};,]+)/gi;

  for (const source of sources) {
    const rawText =
      typeof source === 'string'
        ? source
        : source && typeof source === 'object'
        ? String(source.text || '')
        : '';
    const labelHint =
      source && typeof source === 'object' && source.labelHint ? source.labelHint : undefined;

    if (!rawText || !rawText.trim()) continue;

    let match: RegExpExecArray | null;
    while ((match = urlRegex.exec(rawText)) !== null) {
      let candidate = match[1].trim().replace(/[.,;:!?)]+$/, '');
      if (/^www\./i.test(candidate)) {
        candidate = `https://${candidate}`;
      }
      if (!isValidExternalLink(candidate)) continue;

      const normalizedKey = candidate.toLowerCase();
      if (seenUrls.has(normalizedKey)) continue;
      seenUrls.add(normalizedKey);

      const youtubeId = extractYoutubeVideoId(candidate);
      if (youtubeId) {
        resources.push({
          type: 'youtube',
          url: candidate,
          youtubeId,
          label: labelHint || 'Vídeo de Apoio (YouTube)',
        });
      } else if (/(?:drive\.google\.com|docs\.google\.com)/i.test(candidate)) {
        resources.push({
          type: 'drive',
          url: candidate,
          label: labelHint || 'Material / Folha no Google Drive',
        });
      } else {
        resources.push({
          type: 'link',
          url: candidate,
          label: labelHint || 'Recurso Pedagógico Externo',
        });
      }
    }
  }

  return resources;
}

/**
 * Converte marcadores brutos de etapas da atividade ("PRIMEIRO MOMENTO", "1º MOMENTO", "SEGUNDO MOMENTO", etc.)
 * na terminologia padronizada "Etapa 1", "Etapa 2", "Etapa 3", evitando confusão com os 4 Macro-Momentos da Aula.
 */
export function normalizeStepTitleToEtapa(
  rawHeader: string,
  stepNumber: number
): { title: string; durationMinutes?: number } {
  const clean = String(rawHeader || '')
    .replace(/[:—\-–\s]+$/, '')
    .trim();

  let durationMinutes: number | undefined;
  const durMatch = clean.match(/\((\d+)\s*min(?:utos?)?\)/i);
  if (durMatch) {
    const parsed = parseInt(durMatch[1], 10);
    if (!isNaN(parsed) && parsed > 0) {
      durationMinutes = parsed;
    }
  }

  // Remove o prefixo legado (ex.: "PRIMEIRO MOMENTO", "1º MOMENTO", "2ª ETAPA", "MOMENTO 1")
  const remainder = clean
    .replace(
      /^(?:(?:PRIMEIR[OA]|SEGUND[OA]|TERCEIR[OA]|QUART[OA]|QUINT[OA]|SEXT[OA]|S[EÉ]TIM[OA]|[UÚ]LTIM[OA]|\d+[ºo°ªa]?)\s+(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)|(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)\s+(?:\d+|[IVXLCDM]+))/i,
      ''
    )
    .replace(/\(\d+\s*min(?:utos?)?\)/gi, '')
    .replace(/^[:—\-–\s]+/, '')
    .trim();

  const baseTitle = remainder ? `Etapa ${stepNumber} — ${remainder}` : `Etapa ${stepNumber}`;
  return {
    title: baseTitle,
    durationMinutes,
  };
}

export function parseStructuredActivityObjectives(
  rawText?: string,
  extra?: { resumo?: string; preparacao?: string; objetivo?: string }
): ParsedActivityObjectives {
  const sanitizedRaw = sanitizePresentationText(String(rawText || '').trim());
  let summary = sanitizePresentationText(String(extra?.resumo || '').trim());
  if (/Atividade estruturada para o Momento/i.test(summary)) {
    summary = '';
  }
  let preparation = sanitizePresentationText(String(extra?.preparacao || '').trim());
  let objective = sanitizePresentationText(String(extra?.objetivo || '').trim());
  let description = '';
  const moments: ActivityMomentItem[] = [];
  const execution_steps: ExecutionStep[] = [];
  const variations: ActivityVariations = {};
  const variationNotes: string[] = [];

  if (sanitizedRaw) {
    // 1. Extração de variações G1 / G2 / GA (antes ou dentro do bloco de descrição)
    const variationRegex =
      /(?:^|\n|\.\s+)\s*((?:Varia[çc][ãa]o|Adapta[çc][ãa]o|Sugest[ãa]o\s+para|Para\s+(?:turmas?\s+d[eo]|alunos?\s+d[eo]|[oa])\s*)\s*(?:G1|G2|GA)(?:\s*[/e,&-]\s*(?:G1|G2|GA))*\s*[:—\-–]?\s*[^\n]+(?:\n(?!(?:OBJETIVOS?|RESUMO|PREPARA[ÇC][ÃA]O|DESCRI[ÇC][ÃA]O|Varia[çc][ãa]o|Adapta[çc][ãa]o|\d+[ºo°ªa]\s+MOMENTO|MOMENTO\s+\d+|PRIMEIR[OA]|SEGUND[OA]|TERCEIR[OA]|QUART[OA]|QUINT[OA]))[^\n]+)*)/gi;

    let vMatch: RegExpExecArray | null;
    while ((vMatch = variationRegex.exec(sanitizedRaw)) !== null) {
      const fullBlock = vMatch[1].trim();
      if (!fullBlock) continue;
      variationNotes.push(fullBlock);
      const headerSlice = fullBlock.slice(0, 45).toUpperCase();
      if (/\bG1\b/.test(headerSlice)) {
        variations.G1 = variations.G1 ? `${variations.G1}\n${fullBlock}` : fullBlock;
      }
      if (/\bG2\b/.test(headerSlice)) {
        variations.G2 = variations.G2 ? `${variations.G2}\n${fullBlock}` : fullBlock;
      }
      if (/\bGA\b/.test(headerSlice)) {
        variations.GA = variations.GA ? `${variations.GA}\n${fullBlock}` : fullBlock;
      }
    }

    // Fallback para menções inline "Adaptação: para alunos do G1/G2/GA..."
    if (variationNotes.length === 0 && /\b(G1|G2|GA)\b/.test(sanitizedRaw)) {
      const inlineRegex = /(?:^|\n|\.\s+)([^.\n]*(?:Varia[çc][ãa]o|Adapta[çc][ãa]o|Para\s+(?:o|a|alunos?\s+d[eo]|turmas?\s+d[eo]))[^.\n]*\b(G1|G2|GA)\b[^.\n]*\.?)/gi;
      let iv: RegExpExecArray | null;
      while ((iv = inlineRegex.exec(sanitizedRaw)) !== null) {
        const sentence = iv[1].trim();
        const groupTag = iv[2].toUpperCase() as 'G1' | 'G2' | 'GA';
        variationNotes.push(sentence);
        variations[groupTag] = variations[groupTag] ? `${variations[groupTag]}\n${sentence}` : sentence;
      }
    }

    if (variationNotes.length > 0) {
      variations.notes = Array.from(new Set(variationNotes));
    }

    // 2. Extração de seções estruturais: OBJETIVO, RESUMO, PREPARAÇÃO, DESCRIÇÃO (com duração opcional entre parênteses)
    const sectionRegex =
      /(?:^|[\n.\s])\s*(OBJETIVOS?|RESUMO|PREPARA[ÇC][ÃA]O(?:\s+PR[ÉE]VIA)?(?:\s*\([^)]*\))?|DESCRI[ÇC][ÃA]O(?:\s+DA\s+ATIVIDADE)?(?:\s*\([^)]*\))?)(?:\s*:|\s*(?=\n))/gi;
    let sMatch: RegExpExecArray | null;
    const sections: Array<{ header: string; start: number; headerEnd: number }> = [];

    while ((sMatch = sectionRegex.exec(sanitizedRaw)) !== null) {
      sections.push({
        header: sMatch[1].toUpperCase(),
        start: sMatch.index,
        headerEnd: sectionRegex.lastIndex,
      });
    }

    if (sections.length > 0) {
      for (let i = 0; i < sections.length; i++) {
        const curr = sections[i];
        const nextStart = i + 1 < sections.length ? sections[i + 1].start : sanitizedRaw.length;
        const sectionContent = sanitizedRaw.slice(curr.headerEnd, nextStart).trim();
        const h = curr.header;

        if (/RESUMO/i.test(h)) {
          if (!summary) summary = sectionContent;
        } else if (/PREPARA/i.test(h)) {
          if (!preparation) preparation = sectionContent;
        } else if (/OBJETIVO/i.test(h)) {
          if (!objective) objective = sectionContent;
        } else if (/DESCRI/i.test(h)) {
          if (sectionContent) {
            description = description ? `${description}\n\n${sectionContent}` : sectionContent;
          }
        }
      }
    } else {
      if (!objective) objective = sanitizedRaw;
    }

    // 3. Extração de etapas internas da atividade (convertendo "PRIMEIRO MOMENTO / SEGUNDO MOMENTO" em "Etapa 1 / Etapa 2")
    const textForMoments = description || sanitizedRaw;
    const momentRegex =
      /(?:^|\n|(?<=\.\s+))\s*((?:(?:PRIMEIR[OA]|SEGUND[OA]|TERCEIR[OA]|QUART[OA]|QUINT[OA]|SEXT[OA]|S[EÉ]TIM[OA]|[UÚ]LTIM[OA]|1[ºo°ªa]|2[ºo°ªa]|3[ºo°ªa]|4[ºo°ªa]|5[ºo°ªa])\s+(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)|(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)\s+(?:\d+|[IVXLCDM]+)|Primeir[oa]\s+(?:momento|parte|etapa|fase|passo)|Segund[oa]\s+(?:momento|parte|etapa|fase|passo)|Terceir[oa]\s+(?:momento|parte|etapa|fase|passo)|Quart[oa]\s+(?:momento|parte|etapa|fase|passo)|Quint[oa]\s+(?:momento|parte|etapa|fase|passo)|[UÚ]ltim[oa]\s+(?:momento|parte|etapa|fase|passo))(?:(?:\s*[—\-–]\s*revis[ãa]o\s+(?:de|do)\s+conte[úu]do)?[^\n:]*?(?:\([^)]*min[^)]*\)|[:—\-–]))?)/gi;

    let mMatch: RegExpExecArray | null;
    const mIndices: Array<{ title: string; index: number; end: number }> = [];

    while ((mMatch = momentRegex.exec(textForMoments)) !== null) {
      const matchedTitle = mMatch[1].trim();
      const matchIndex = mMatch.index + (mMatch[0].length - mMatch[1].length);

      const prefix = textForMoments.slice(Math.max(0, matchIndex - 30), matchIndex).toLowerCase();
      if (/\b(no|neste|num|do|da|nesse|durante\s+o|ap[oó]s\s+o|finalizado\s+o|ao\s+final\s+do)\s+$/i.test(prefix)) {
        continue;
      }

      const postChar = textForMoments.slice(matchIndex + matchedTitle.length, matchIndex + matchedTitle.length + 5);
      if (!/[:—\-–]|\([^)]*min/i.test(matchedTitle) && /^[,.]/.test(postChar.trim())) {
        continue;
      }

      mIndices.push({
        title: matchedTitle,
        index: matchIndex,
        end: matchIndex + matchedTitle.length,
      });
    }

    if (mIndices.length > 0) {
      // Se havia texto introdutório antes da Etapa 1 dentro de description/sanitizedRaw, preserva como resumo limpo
      const introBeforeFirstStep = textForMoments.slice(0, mIndices[0].index).trim();
      if (introBeforeFirstStep && !summary && introBeforeFirstStep.length >= 15) {
        summary = introBeforeFirstStep.replace(/^(?:DESCRI[ÇC][ÃA]O(?:\s+DA\s+ATIVIDADE)?\s*:\s*)/i, '').trim();
      }

      for (let i = 0; i < mIndices.length; i++) {
        const curr = mIndices[i];
        const nextStart = i + 1 < mIndices.length ? mIndices[i + 1].index : textForMoments.length;
        let body = textForMoments.slice(curr.end, nextStart).trim();
        body = body.replace(/^[:—\-–\s]+/, '');
        const stepNumber = i + 1;
        const normalizedStep = normalizeStepTitleToEtapa(curr.title, stepNumber);
        execution_steps.push({
          stepNumber,
          title: normalizedStep.title,
          durationMinutes: normalizedStep.durationMinutes,
          instruction: body,
        });
        moments.push({
          title: normalizedStep.title,
          text: body,
        });
      }
    } else {
      // 3b. Detecta listas numeradas explícitas ("1) ...", "2) ..." ou "1. ...", "2. ...") no corpo da descrição
      const numberedRegex = /(?:^|\n)\s*(\d{1,2})\s*[)\.\-–]\s+([^\n]+(?:\n(?!\s*\d{1,2}\s*[)\.\-–]\s+)[^\n]+)*)/g;
      const numberedHits: Array<{ num: number; text: string }> = [];
      let nMatch: RegExpExecArray | null;
      while ((nMatch = numberedRegex.exec(textForMoments)) !== null) {
        const itemText = nMatch[2].trim();
        if (itemText.length >= 10) {
          numberedHits.push({ num: parseInt(nMatch[1], 10), text: itemText });
        }
      }

      if (numberedHits.length >= 2) {
        numberedHits.forEach((hit, idx) => {
          const stepNumber = idx + 1;
          const title =
            stepNumber === 1
              ? 'Etapa 1 — Mediação e Contextualização'
              : stepNumber === numberedHits.length
              ? `Etapa ${stepNumber} — Síntese e Sistematização`
              : `Etapa ${stepNumber} — Execução Prática`;
          execution_steps.push({
            stepNumber,
            title,
            instruction: hit.text,
          });
          moments.push({ title, text: hit.text });
        });
      }
    }
  }

  // 4. Fallback estruturado garantido: nenhuma atividade pode permanecer com execution_steps vazio
  if (execution_steps.length === 0) {
    const cleanBodySource = (description || sanitizedRaw || summary || objective || '')
      .replace(/^(?:OBJETIVOS?|RESUMO|PREPARA[ÇC][ÃA]O(?:\s+PR[ÉE]VIA)?(?:\s*\([^)]*\))?|DESCRI[ÇC][ÃA]O(?:\s+DA\s+ATIVIDADE)?(?:\s*\([^)]*\))?)\s*:\s*/gim, '')
      .trim();

    const paragraphs = cleanBodySource
      .split(/\n{2,}/)
      .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
      .filter((p) => p.length >= 12);

    const step1Text =
      preparation && preparation.length >= 12
        ? `${preparation}${objective ? ` Apresente o objetivo da aula: ${objective}` : ''}`
        : paragraphs.length >= 2
        ? paragraphs[0]
        : objective && objective.length >= 12
        ? `Contextualize a atividade com a turma a partir do objetivo: ${objective}`
        : 'Apresente o desafio disparador da atividade, levante conhecimentos prévios e organize a turma para a prática colaborativa.';

    const step2Text =
      paragraphs.length >= 2
        ? paragraphs.slice(1).join('\n\n')
        : cleanBodySource && cleanBodySource.length >= 12 && cleanBodySource !== step1Text
        ? cleanBodySource
        : 'Conduza a execução prática da atividade em duplas ou pequenos grupos com mediação ativa na Zona de Desenvolvimento Proximal e finalize com breve síntese coletiva.';

    const fallbackSteps: ExecutionStep[] = [
      {
        stepNumber: 1,
        title: 'Etapa 1 — Mediação e Contextualização',
        instruction: step1Text,
      },
      {
        stepNumber: 2,
        title: 'Etapa 2 — Execução Prática',
        instruction: step2Text,
      },
    ];

    for (const st of fallbackSteps) {
      execution_steps.push(st);
      moments.push({ title: st.title, text: st.instruction });
    }
  }

  // Garante que `objective` e `description` contenham APENAS o resumo/objetivo limpo,
  // nunca repetindo o bloco inteiro com as etapas concatenadas.
  let cleanObjective = objective || summary || sanitizedRaw;
  if (execution_steps.length > 0 && cleanObjective === sanitizedRaw) {
    const firstStepMarker = sanitizedRaw.search(
      /(?:PRIMEIR[OA]|1[ºo°ªa]|MOMENTO\s+1|ETAPA\s+1)\s+(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)/i
    );
    if (firstStepMarker > 10) {
      cleanObjective = sanitizedRaw.slice(0, firstStepMarker).trim();
    } else if (summary) {
      cleanObjective = summary;
    } else {
      cleanObjective = execution_steps[0].instruction.split(/\.\s+/)[0] + '.';
    }
  }

  const cleanDescription = summary || cleanObjective;

  return {
    objective: cleanObjective,
    summary: summary || cleanObjective,
    preparation,
    description: cleanDescription,
    moments,
    execution_steps,
    variations,
    rawFallback: sanitizedRaw,
  };
}

// =============================================================================
// 4. SANEAMENTO DO BANCO DA TRILHA DESCOBERTA (CORREÇÃO DO ESPELHAMENTO M2)
// =============================================================================

interface DescobertaSwapPairConfig {
  label: string;
  startA: number; // número 1-based do ID (ex.: 21 para DESC-021)
  endA: number;   // ex.: 30 para DESC-030
  startB: number; // ex.: 31 para DESC-031
  endB: number;   // ex.: 40 para DESC-040
  /** Padrão que indica que o Bloco A ainda contém o Momento 2 trocado do Bloco B */
  invertedMarkerInA: RegExp;
  /** Padrão que indica que o Bloco B ainda contém o Momento 2 trocado do Bloco A */
  invertedMarkerInB: RegExp;
}

export const DESCOBERTA_SWAPPED_PAIRS: DescobertaSwapPairConfig[] = [
  {
    label: 'Ciências Humanas: Cápsula do Tempo (021..030) <-> Cartografia (031..040)',
    startA: 21,
    endA: 30,
    startB: 31,
    endB: 40,
    invertedMarkerInA: /^Constru[çc][ãa]o do Mapa/i,
    invertedMarkerInB: /^Oficina do Artefato/i,
  },
  {
    label: 'Cidadania e Direitos: Assembleia Cidadã (041..050) <-> Produção de Manifesto (051..060)',
    startA: 41,
    endA: 50,
    startB: 51,
    endB: 60,
    invertedMarkerInA: /^Oficina de Engajamento/i,
    invertedMarkerInB: /^Debate e Formula[çc][ãa]o/i,
  },
  {
    label: 'Arte e Cultura: Releitura Viva (061..070) <-> Oficina de Ritmos (071..080)',
    startA: 61,
    endA: 70,
    startB: 71,
    endB: 80,
    invertedMarkerInA: /^Luthieria de Sucata/i,
    invertedMarkerInB: /^Ateli[êe] de Releitura/i,
  },
  {
    label: 'Saúde: Investigadores da Nutrição (081..090) <-> Campanha de Conscientização (091..100)',
    startA: 81,
    endA: 90,
    startB: 91,
    endB: 100,
    invertedMarkerInA: /^Ag[êe]ncia de Sa[úu]de/i,
    invertedMarkerInB: /^Leitura de R[óo]tulos/i,
  },
  {
    label: 'Esporte: Invenção Esportiva (101..110) <-> Olimpíadas Adaptadas (111..120)',
    startA: 101,
    endA: 110,
    startB: 111,
    endB: 120,
    invertedMarkerInA: /^Competi[çc][ãa]o Saud[áa]vel/i,
    invertedMarkerInB: /^Laborat[óo]rio de Regras/i,
  },
  {
    label: 'Bem-estar: Diário de Bordo das Emoções (121..130) <-> Práticas Corporais (131..140)',
    startA: 121,
    endA: 130,
    startB: 131,
    endB: 140,
    invertedMarkerInA: /^Sess[ãa]o Guiada/i,
    invertedMarkerInB: /^Mapeamento Pessoal/i,
  },
  {
    label: 'Sustentabilidade: Upcycling (141..150) <-> Horta Escolar (151..160)',
    startA: 141,
    endA: 150,
    startB: 151,
    endB: 160,
    invertedMarkerInA: /^M[ãa]os na Terra/i,
    invertedMarkerInB: /^Ateli[êe] Sustent[áa]vel/i,
  },
  {
    label: 'Astronomia: Engenharia Espacial Maker (161..170) <-> Simulações Cósmicas (171..180)',
    startA: 161,
    endA: 170,
    startB: 171,
    endB: 180,
    invertedMarkerInA: /^Laborat[óo]rio de Simula[çc][ãa]o/i,
    invertedMarkerInB: /^Constru[çc][ãa]o do Prot[óo]tipo/i,
  },
  {
    label: 'Tecnologia: Pensamento Computacional (181..190) <-> Cultura Maker (191..200)',
    startA: 181,
    endA: 190,
    startB: 191,
    endB: 200,
    invertedMarkerInA: /^Montagem e Itera[çc][ãa]o/i,
    invertedMarkerInB: /^Codificando a Solu[çc][ãa]o/i,
  },
  {
    label: 'Empreendedorismo: Design Thinking (201..210) <-> Startups de Impacto (211..220)',
    startA: 201,
    endA: 210,
    startB: 211,
    endB: 220,
    invertedMarkerInA: /^Plano de Neg[óo]cios Express/i,
    invertedMarkerInB: /^Brainstorming de Ideias/i,
  },
];

function extractDescobertaIdNumber(id: string): number {
  const m = String(id || '').match(/DESC-0*(\d+)/i);
  return m ? parseInt(m[1], 10) : -1;
}

export function extractDescobertaSubtheme(activityName: string): string {
  const afterColon = activityName.includes(':')
    ? activityName.split(':').slice(1).join(':').trim()
    : activityName.trim();
  return afterColon.replace(/^(?:Mapeando|Jogando com|Transformando|Resolvendo)\s+/i, '').trim();
}

function replaceAllLiteral(text: string, search: string, replacement: string): string {
  if (!search || search === replacement) return text;
  return text.split(search).join(replacement);
}

function splitDedicatedMoment(rawText: string, fallbackTitle: string): ActivityMomentItem {
  const clean = sanitizePresentationText(String(rawText || '').trim());
  const match = clean.match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
  return {
    title: match ? match[1].trim() : fallbackTitle,
    text: match ? match[2].trim() : clean,
  };
}

/**
 * Normaliza contrações obrigatórias e caixa de artigos após preposições em textos
 * resultantes da interpolação de subtemas na trilha Descoberta, preservando nomes
 * próprios, siglas (ECA, PET, PCDs, MPB) e letras iniciais após pontuação/aspas.
 */
export function fixPortugueseContractions(text: string): string {
  if (!text || typeof text !== 'string') return '';

  return text
    // Contrações obrigatórias: de / em / a + O / A / Os / As
    .replace(/\bde O\b/g, 'do')
    .replace(/\bde A\b/g, 'da')
    .replace(/\bde Os\b/g, 'dos')
    .replace(/\bde As\b/g, 'das')
    .replace(/\bem O\b/g, 'no')
    .replace(/\bem A\b/g, 'na')
    .replace(/\bem Os\b/g, 'nos')
    .replace(/\bem As\b/g, 'nas')
    .replace(/\ba O\b/g, 'ao')
    .replace(/\ba Os\b/g, 'aos')
    .replace(/\ba A\b/g, 'à')
    .replace(/\ba As\b/g, 'às')
    // Artigos após preposições sem contração obrigatória (ajusta apenas a caixa do artigo)
    .replace(
      /\b(sobre|com|para|entre|contra|por|via|de|em|a) (O|A|Os|As|Um|Uma)\b/g,
      (_, prep: string, article: string) => `${prep} ${article.toLowerCase()}`
    );
}

/**
 * Saneia o banco da Trilha Descoberta:
 * - Preserva a natureza interdisciplinar (sem exigir competências nem níveis obrigatórios).
 * - Corrige de forma idempotente o espelhamento incorreto de "Momento 2 da Atividade"
 *   nos 10 pares de blocos temáticos (DESC-021..220), substituindo corretamente o subtema.
 * - Normaliza contrações obrigatórias e artigos após preposições nos campos textuais.
 */
export function sanitizeDescobertaBank(rawItems: any[]): {
  items: SanitizedDescobertaActivity[];
  repairedCount: number;
} {
  // Indexa cópia rasa por número de ID (DESC-001 -> 1)
  const clones = (rawItems || []).map((item) => ({ ...item }));
  const byNum = new Map<number, any>();
  for (const item of clones) {
    const num = extractDescobertaIdNumber(item.ID || item.id);
    if (num > 0) byNum.set(num, item);
  }

  const repairedIds = new Set<string>();

  for (const pair of DESCOBERTA_SWAPPED_PAIRS) {
    const count = pair.endA - pair.startA + 1;
    for (let offset = 0; offset < count; offset++) {
      const itemA = byNum.get(pair.startA + offset);
      const itemB = byNum.get(pair.startB + offset);
      if (!itemA || !itemB) continue;

      const m2A = String(itemA['Momento 2 da Atividade'] || '').trim();
      const m2B = String(itemB['Momento 2 da Atividade'] || '').trim();

      // Idempotência: só executa a correção se o par ainda estiver efetivamente invertido
      if (pair.invertedMarkerInA.test(m2A) && pair.invertedMarkerInB.test(m2B)) {
        const subA = extractDescobertaSubtheme(String(itemA['Nome da Atividade'] || ''));
        const subB = extractDescobertaSubtheme(String(itemB['Nome da Atividade'] || ''));

        // A recebe o template de B com o subtema de A; B recebe o template de A com o subtema de B
        const restoredM2ForA = replaceAllLiteral(m2B, subB, subA);
        const restoredM2ForB = replaceAllLiteral(m2A, subA, subB);

        itemA['Momento 2 da Atividade'] = restoredM2ForA;
        itemB['Momento 2 da Atividade'] = restoredM2ForB;
        repairedIds.add(String(itemA.ID));
        repairedIds.add(String(itemB.ID));
      }
    }
  }

  const items: SanitizedDescobertaActivity[] = clones.map((item) => {
    const id = String(item.ID || item.id || '').trim();
    const nome = sanitizePresentationText(String(item['Nome da Atividade'] || item.Nome_da_Atividade || '').trim());
    const obj = fixPortugueseContractions(
      sanitizePresentationText(String(item['Objetivos da Atividade'] || item.Objetivos_da_Atividade || '').trim())
    );
    const resumo = fixPortugueseContractions(
      sanitizePresentationText(String(item.Resumo || item.resumo || '').trim())
    );
    const prep = fixPortugueseContractions(
      sanitizePresentationText(String(item['Preparação'] || item.Preparacao || item.preparacao || '').trim())
    );
    const m1 = fixPortugueseContractions(
      sanitizePresentationText(String(item['Momento 1 da Atividade'] || item.momento_1_atividade || '').trim())
    );
    const m2 = fixPortugueseContractions(
      sanitizePresentationText(String(item['Momento 2 da Atividade'] || item.momento_2_atividade || '').trim())
    );
    const m3 = fixPortugueseContractions(
      sanitizePresentationText(String(item['Momento 3 da Atividade'] || item.momento_3_atividade || '').trim())
    );
    const materiais = fixPortugueseContractions(
      sanitizePresentationText(String(item.Materiais || '').trim())
    );
    const rawQty = String(item['Quantidade de alunos'] || item.Quantidade_de_alunos || 'Pequenos grupos').trim();
    const groupNorm = normalizeStudentGroupSize(rawQty);
    const rawDur = Number(item['Duração sugerida'] ?? item.Duracao_sugerida);
    const duration = !isNaN(rawDur) && rawDur > 0 ? rawDur : 50;

    const momentos: ActivityMomentItem[] = [];
    const execution_steps: ExecutionStep[] = [];
    if (m1) {
      const split1 = splitDedicatedMoment(m1, 'Etapa 1 — Contextualização e Problematização');
      const norm1 = normalizeStepTitleToEtapa(split1.title, 1);
      momentos.push({ title: norm1.title, text: split1.text });
      execution_steps.push({
        stepNumber: 1,
        title: norm1.title,
        durationMinutes: norm1.durationMinutes,
        instruction: split1.text,
      });
    }
    if (m2) {
      const split2 = splitDedicatedMoment(m2, 'Etapa 2 — Investigação Prática e Colaborativa');
      const norm2 = normalizeStepTitleToEtapa(split2.title, 2);
      momentos.push({ title: norm2.title, text: split2.text });
      execution_steps.push({
        stepNumber: 2,
        title: norm2.title,
        durationMinutes: norm2.durationMinutes,
        instruction: split2.text,
      });
    }
    if (m3) {
      const split3 = splitDedicatedMoment(m3, 'Etapa 3 — Síntese e Compartilhamento');
      const norm3 = normalizeStepTitleToEtapa(split3.title, 3);
      momentos.push({ title: norm3.title, text: split3.text });
      execution_steps.push({
        stepNumber: 3,
        title: norm3.title,
        durationMinutes: norm3.durationMinutes,
        instruction: split3.text,
      });
    }

    if (execution_steps.length === 0) {
      const fallbackSteps: ExecutionStep[] = [
        {
          stepNumber: 1,
          title: 'Etapa 1 — Mediação e Contextualização',
          instruction:
            prep || obj || resumo || 'Apresente o tema investigativo de Descoberta e levante hipóteses iniciais com a turma.',
        },
        {
          stepNumber: 2,
          title: 'Etapa 2 — Execução Prática',
          instruction:
            resumo || obj || 'Conduza a investigação colaborativa em pequenos grupos e sistematize as conclusões coletivas.',
        },
      ];
      for (const st of fallbackSteps) {
        execution_steps.push(st);
        momentos.push({ title: st.title, text: st.instruction });
      }
    }

    const rawLinks = String(item.Links || item.links || '').trim();
    const mediaResources = extractMediaResources(
      { text: rawLinks, labelHint: 'Link da Atividade' },
      { text: obj },
      { text: resumo },
      { text: materiais }
    );

    const assuntoPrincipal = String(
      item['Assunto Principal'] || item.assunto_principal || 'Ciência e Descoberta'
    ).trim();
    const mappedDescobertaCompetencies = mapDescobertaSubjectToCanonicalCompetencies(assuntoPrincipal);

    return {
      ID: id,
      Trilha: 'Descoberta',
      'Assunto Principal': assuntoPrincipal,
      'Nome da Atividade': nome,
      'Objetivos da Atividade': obj,
      Resumo: resumo,
      Preparação: prep,
      'Momento 1 da Atividade': m1,
      'Momento 2 da Atividade': m2,
      'Momento 3 da Atividade': m3,
      'Duração sugerida': duration,
      'Quantidade de alunos': rawQty,
      Materiais: materiais,
      Links: rawLinks,
      Competência: mappedDescobertaCompetencies[0] || 'D01',
      competencies: mappedDescobertaCompetencies,
      reconciledCanonicalCompetencies: mappedDescobertaCompetencies,
      groupSize: groupNorm.primary,
      groupSizes: groupNorm.all,
      requiresPrintableSheet: detectRequiresPrintableSheet(nome, obj, resumo, prep, m1, m2, m3, materiais),
      momentos_detalhados: momentos,
      execution_steps,
      mediaResources,
      repairedMomento2: repairedIds.has(id),
    };
  });

  return {
    items,
    repairedCount: repairedIds.size,
  };
}

// =============================================================================
// 5. SANEAMENTO DOS BANCOS DE ATIVIDADES (LEITURA, ESCRITA, MAT, INGLÊS, HAB)
// =============================================================================

/**
 * Agrupa linhas duplicadas que compartilham o mesmo `ID` em um único objeto
 * com `competencies: string[]` (normalizados), parsing estruturado de objetivos,
 * enumeração de quantidade de alunos, flag `requiresPrintableSheet` e higienização
 * de termos legados na camada de apresentação.
 */
export function sanitizeTrackActivityBank(
  rawItems: any[],
  trackHint?: string
): {
  items: SanitizedTrackActivity[];
  rawRowCount: number;
  deduplicatedCount: number;
  mergedDuplicatesCount: number;
  printableCount: number;
} {
  const grouped = new Map<string, SanitizedTrackActivity>();
  let mergedDuplicatesCount = 0;

  for (const raw of rawItems || []) {
    const id = String(raw.ID || raw.id || '').trim();
    if (!id) continue;

    const rawCompCode = String(raw['Competência'] || raw.Competencia || '').trim().toUpperCase();
    const normCompCode = normalizeSkillCode(rawCompCode);
    const skilId = String(raw['Skil ID'] || raw.Skil_ID || '').trim();

    const existing = grouped.get(id);
    if (existing) {
      mergedDuplicatesCount++;
      existing.mergedRowCount++;
      if (normCompCode && !existing.competencies.includes(normCompCode)) {
        existing.competencies.push(normCompCode);
      }
      if (normCompCode) {
        const reconciledTarget = resolveExtendedToCanonical(normCompCode) || normCompCode;
        if (!existing.reconciledCanonicalCompetencies.includes(reconciledTarget)) {
          existing.reconciledCanonicalCompetencies.push(reconciledTarget);
        }
      }
      if (rawCompCode && !existing.rawCompetencies.includes(rawCompCode)) {
        existing.rawCompetencies.push(rawCompCode);
      }
      if (skilId && !existing.skillIds.includes(skilId)) {
        existing.skillIds.push(skilId);
      }
      continue;
    }

    const track = deduceTrackFromSkillCode(normCompCode || rawCompCode, raw.Trilha || trackHint);
    const nome = sanitizePresentationText(String(raw['Nome da Atividade'] || raw.Nome_da_Atividade || '').trim());
    const descComp = sanitizePresentationText(
      String(raw['Descrição da competência'] || raw.Descricao_da_competencia || '').trim()
    );
    const rawObjectives = String(raw['Objetivos da Atividade'] || raw.Objetivos_da_Atividade || '').trim();
    const sanitizedObjectives = sanitizePresentationText(rawObjectives);
    const materiais = sanitizePresentationText(String(raw.Materiais || '').trim());
    const rawQty = String(raw['Quantidade de alunos'] || raw.Quantidade_de_alunos || '').trim();
    const groupNorm = normalizeStudentGroupSize(rawQty);

    const parsedObjectives = parseStructuredActivityObjectives(sanitizedObjectives, {
      resumo: raw.Resumo || raw.resumo,
      preparacao: raw['Preparação prévia'] || raw['Preparação'] || raw.preparacao,
      objetivo: raw.Objetivo || raw.objetivo,
    });

    const rawLinks = String(raw.Links || raw.links || '').trim();
    const mediaResources = extractMediaResources(
      { text: rawLinks, labelHint: 'Link da Atividade' },
      { text: sanitizedObjectives },
      { text: materiais }
    );

    const requiresPrintableSheet = detectRequiresPrintableSheet(nome, sanitizedObjectives, materiais);
    const initialReconciled = normCompCode
      ? [resolveExtendedToCanonical(normCompCode) || normCompCode]
      : [];

    grouped.set(id, {
      id,
      ID: id,
      competencies: normCompCode ? [normCompCode] : [],
      reconciledCanonicalCompetencies: initialReconciled,
      rawCompetencies: rawCompCode ? [rawCompCode] : [],
      skillIds: skilId ? [skilId] : [],
      'Skil ID': skilId || id,
      Competência: normCompCode || rawCompCode,
      'Descrição da competência': descComp,
      'Nome da Atividade': nome,
      'Objetivos da Atividade': sanitizedObjectives,
      Materiais: materiais,
      'Duração sugerida': raw['Duração sugerida'] ?? raw.Duracao_sugerida ?? '',
      Links: rawLinks,
      'Nível': String(raw['Nível'] || raw.Nivel || '').trim(),
      'Quantidade de alunos': rawQty,
      groupSize: groupNorm.primary,
      groupSizes: groupNorm.all,
      requiresPrintableSheet,
      parsedObjectives,
      execution_steps: parsedObjectives.execution_steps,
      mediaResources,
      track,
      mergedRowCount: 1,
    });
  }

  const items = Array.from(grouped.values());
  const printableCount = items.filter((i) => i.requiresPrintableSheet).length;

  return {
    items,
    rawRowCount: (rawItems || []).length,
    deduplicatedCount: items.length,
    mergedDuplicatesCount,
    printableCount,
  };
}

// =============================================================================
// 6. SANEAMENTO DO BANCO DE ACOLHIMENTO (MOMENTO 1 INTACTO)
// =============================================================================

/**
 * Preserva intacta a estrutura exclusiva do Momento 1 sem injetar campos desnecessários.
 */
export function sanitizeAcolhimentoBank(rawItems: any[]): SanitizedAcolhimentoActivity[] {
  return (rawItems || []).map((item, idx) => ({
    ID: String(item.ID || `ACOLHIMENTO-${String(idx + 1).padStart(3, '0')}`).trim(),
    'Nome da Atividade': sanitizePresentationText(String(item['Nome da Atividade'] || '').trim()),
    'RECEPÇÃO E CONEXÃO NA PORTA': sanitizePresentationText(
      String(item['RECEPÇÃO E CONEXÃO NA PORTA'] || '').trim()
    ),
    'Preparação prévia': sanitizePresentationText(String(item['Preparação prévia'] || '').trim()),
    'CHAMADA CRIATIVA': sanitizePresentationText(String(item['CHAMADA CRIATIVA'] || '').trim()),
    'ROTEIRO DA ATIVIDADE DE MINDFULNESS': sanitizePresentationText(
      String(item['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] || '').trim()
    ),
  }));
}

// =============================================================================
// 7. LGPD ART. 14 — PROTEÇÃO CONTRA PERSISTÊNCIA DE ÁUDIO NO HISTÓRICO DO MAPA
// =============================================================================

export const FORBIDDEN_AUDIO_KEYS = new Set<string>([
  'audiobase64',
  'audio_base64',
  'audioblob',
  'audio_blob',
  'audiourl',
  'audio_url',
  'audiodata',
  'audio_data',
  'recordingurl',
  'recording_url',
  'recordingbase64',
  'recording_base64',
  'recordingblob',
  'recording_blob',
  'voiceblob',
  'voice_blob',
  'voicebase64',
  'voice_base64',
  'voiceurl',
  'voice_url',
  'rawaudio',
  'raw_audio',
]);

function isForbiddenAudioKey(key: string): boolean {
  return FORBIDDEN_AUDIO_KEYS.has(String(key || '').trim().toLowerCase());
}

/**
 * Verifica recursivamente se um payload contém qualquer campo proibido de áudio/voz.
 */
export function containsForbiddenAudioFields(input: unknown, depth = 0): boolean {
  if (!input || typeof input !== 'object' || depth > 8) return false;
  if (Array.isArray(input)) {
    return input.some((item) => containsForbiddenAudioFields(item, depth + 1));
  }
  const obj = input as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (isForbiddenAudioKey(key) && obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      return true;
    }
    if (obj[key] && typeof obj[key] === 'object') {
      if (containsForbiddenAudioFields(obj[key], depth + 1)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Limpa em RAM (in-place) quaisquer campos de áudio recebidos indevidamente em payloads.
 */
export function wipeForbiddenAudioFieldsInPlace(input: unknown, depth = 0): void {
  if (!input || typeof input !== 'object' || depth > 8) return;
  if (Array.isArray(input)) {
    for (const item of input) {
      wipeForbiddenAudioFieldsInPlace(item, depth + 1);
    }
    return;
  }
  const obj = input as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (isForbiddenAudioKey(key)) {
      obj[key] = '';
      delete obj[key];
    } else if (obj[key] && typeof obj[key] === 'object') {
      wipeForbiddenAudioFieldsInPlace(obj[key], depth + 1);
    }
  }
}

/**
 * Allowlist estrita para cada item de histórico do MAPA (LGPD Art. 14).
 * Garante que apenas dados pedagógicos textuais/numéricos trafeguem ou sejam salvos —
 * nunca blobs, URLs ou Base64 de voz infantil.
 */
export function sanitizeAdaptiveHistoryItem(raw: Partial<AdaptiveHistoryItem> | null | undefined): AdaptiveHistoryItem {
  const item = (raw || {}) as Partial<AdaptiveHistoryItem>;
  const safeMode =
    item.evaluation_mode === 'option' ||
    item.evaluation_mode === 'speech_ai' ||
    item.evaluation_mode === 'presencial'
      ? item.evaluation_mode
      : undefined;
  const safeFormat =
    item.format === 'multiple_choice' ||
    item.format === 'visual_svg' ||
    item.format === 'audio_listen' ||
    item.format === 'speech_record'
      ? item.format
      : undefined;

  const clean: AdaptiveHistoryItem = {
    question_id: String(item.question_id || '').trim(),
    skill_code: String(item.skill_code || '').trim(),
    is_correct: Boolean(item.is_correct),
    timestamp: typeof item.timestamp === 'string' ? item.timestamp : new Date().toISOString(),
  };

  if (typeof item.selected_option_id === 'string') clean.selected_option_id = item.selected_option_id;
  if (typeof item.selected_option_text === 'string') clean.selected_option_text = item.selected_option_text;
  if (typeof item.correct_option_id === 'string') clean.correct_option_id = item.correct_option_id;
  if (typeof item.correct_option_text === 'string') clean.correct_option_text = item.correct_option_text;
  if (typeof item.statement === 'string') clean.statement = item.statement;
  if (typeof item.skill_name === 'string') clean.skill_name = item.skill_name;
  if (typeof item.level === 'string') clean.level = item.level as StudentLevel;
  if (safeFormat) clean.format = safeFormat;
  if (typeof item.explanation === 'string') clean.explanation = item.explanation;
  if (typeof item.visual_svg === 'string') clean.visual_svg = item.visual_svg;
  if (safeMode) clean.evaluation_mode = safeMode;
  if (typeof item.speech_score === 'number' && Number.isFinite(item.speech_score)) {
    clean.speech_score = Math.max(0, Math.min(100, Math.round(item.speech_score)));
  }
  if (typeof item.speech_feedback === 'string' && item.speech_feedback.trim().length > 0) {
    clean.speech_feedback = item.speech_feedback.trim().slice(0, 600);
  }

  return clean;
}

/**
 * Allowlist estrita para objetos `AdaptiveTestSession` (persistência e resposta HTTP).
 * Descarta automaticamente qualquer propriedade extra (como `audioBase64`, `audioBlob`, `audioUrl`).
 */
export function sanitizeAdaptiveSession(session: AdaptiveTestSession): AdaptiveTestSession {
  const safeHits: Record<string, number> = {};
  if (session.skill_consecutive_hits && typeof session.skill_consecutive_hits === 'object') {
    for (const [k, v] of Object.entries(session.skill_consecutive_hits)) {
      if (typeof v === 'number' && Number.isFinite(v)) safeHits[k] = v;
    }
  }

  const safeMisses: Record<string, number> = {};
  if (session.skill_consecutive_misses && typeof session.skill_consecutive_misses === 'object') {
    for (const [k, v] of Object.entries(session.skill_consecutive_misses)) {
      if (typeof v === 'number' && Number.isFinite(v)) safeMisses[k] = v;
    }
  }

  const clean: AdaptiveTestSession = {
    id: String(session.id || '').trim(),
    assessment_id: String(session.assessment_id || '').trim(),
    student_id: String(session.student_id || '').trim(),
    track: session.track,
    current_skill_index:
      typeof session.current_skill_index === 'number' && Number.isFinite(session.current_skill_index)
        ? session.current_skill_index
        : 0,
    tested_skills: Array.isArray(session.tested_skills)
      ? session.tested_skills.map((s) => String(s))
      : [],
    skill_consecutive_hits: safeHits,
    skill_consecutive_misses: safeMisses,
    is_finished: Boolean(session.is_finished),
    history: Array.isArray(session.history)
      ? session.history.map((h) => sanitizeAdaptiveHistoryItem(h))
      : [],
  };

  if (typeof session.started_at === 'string') clean.started_at = session.started_at;
  if (typeof session.finished_at === 'string') clean.finished_at = session.finished_at;

  if (session.detected_zdp && typeof session.detected_zdp === 'object') {
    clean.detected_zdp = {
      mastered_skill: String(session.detected_zdp.mastered_skill || ''),
      proximal_skill: String(session.detected_zdp.proximal_skill || ''),
      new_level: session.detected_zdp.new_level,
      score:
        typeof session.detected_zdp.score === 'number' && Number.isFinite(session.detected_zdp.score)
          ? session.detected_zdp.score
          : 0,
      rationale: String(session.detected_zdp.rationale || ''),
    };
  }

  return clean;
}

