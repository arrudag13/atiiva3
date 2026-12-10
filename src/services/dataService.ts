import type {
  Activity,
  KnowledgeTrack,
  LessonPlan,
  LessonPlanCheckinRecord,
  Student,
  StudentLevel,
} from '../types/index.ts';

// =========================================================================
// GERENCIAMENTO CENTRALIZADO DE SESSÃO (BEARER TOKEN)
// =========================================================================

export const SESSION_TOKEN_KEY = 'ativa_token';
export const SESSION_USER_KEY = 'ativa_user';
export const SESSION_USER_ID_KEY = 'ativa_user_id';

export function getSessionToken(): string | null {
  try {
    return localStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setSessionToken(
  token: string,
  user?: { id?: string; [key: string]: any }
): void {
  try {
    if (token) {
      localStorage.setItem(SESSION_TOKEN_KEY, token);
    }
    if (user) {
      localStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
      if (user.id) {
        localStorage.setItem(SESSION_USER_ID_KEY, user.id);
      }
    }
  } catch {}
}

export function clearSessionToken(): void {
  try {
    localStorage.removeItem(SESSION_TOKEN_KEY);
    localStorage.removeItem(SESSION_USER_KEY);
    localStorage.removeItem(SESSION_USER_ID_KEY);
  } catch {}
}

export function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = getSessionToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const token = getSessionToken();
  const headers = new Headers(init.headers || {});
  if (!headers.has('Content-Type') && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(input, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    clearSessionToken();
  }

  return response;
}

// =========================================================================
// INTERFACES DOS ARQUIVOS JSON COMPLETOS (/data/)
// =========================================================================

export interface RawBancoDeRecursosItem {
  ID: string;
  'Skil ID'?: string;
  Skil_ID?: string;
  Competência?: string;
  Competencia?: string;
  'Descrição da competência'?: string;
  Descricao_da_competencia?: string;
  'Nome da Atividade'?: string;
  Nome_da_Atividade?: string;
  'Objetivos da Atividade'?: string;
  Objetivos_da_Atividade?: string;
  Materiais?: string;
  'Duração sugerida'?: number | string;
  Duracao_sugerida?: number | string;
  Links?: string;
  'Nível'?: string;
  Nivel?: string;
  'Quantidade de alunos'?: string;
  Quantidade_de_alunos?: string;
  Momento_alocado?: 1 | 2 | 3 | 4;
  Trilha?: KnowledgeTrack;
  Scaffolding?: string;
  Challenge?: string;
  Mascote?: string;
  created_by_ai?: boolean;
  [key: string]: any;
}

export interface RawBancoDeCompetenciaItem {
  ID: string;
  'Skil ID'?: string;
  Skil_ID?: string;
  Competência?: string;
  Competencia?: string;
  'Descrição da competência'?: string;
  Descricao_da_competencia?: string;
  [key: string]: any;
}

export interface ArticulatedCompetency {
  code: string;
  name: string;
  description?: string;
  track?: KnowledgeTrack;
  role: 'focal' | 'apoio' | 'desafio';
  differentiation_note?: string;
}

export interface ActivityMomentItem {
  title: string;
  text: string;
}

export interface ParsedActivityFields {
  resumo: string;
  preparacao: string;
  objetivo: string;
  descricao: string;
  momentos: ActivityMomentItem[];
}

/**
 * Extrai campos reais (Resumo, Preparação, Objetivo, Descrição com momentos)
 * a partir do banco de atividades, evitando resumos inventados.
 */
export function parseActivityContent(
  rawText?: string,
  rawResumo?: string,
  rawPrep?: string,
  rawObj?: string
): ParsedActivityFields {
  let resumo = (rawResumo || '').trim();
  // Remove string inventada antiga se estiver presente
  if (/Atividade estruturada para o Momento/i.test(resumo)) {
    resumo = '';
  }

  let preparacao = (rawPrep || '').trim();
  let objetivo = (rawObj || '').trim();
  let descricao = '';
  const momentos: ActivityMomentItem[] = [];

  const text = (rawText || '').trim();
  if (text) {
    const sectionRegex = /(?:^|[\n.\s])\s*(OBJETIVOS?|RESUMO|PREPARA[ÇC][ÃA]O(?:\s*\([^)]*\))?|DESCRI[ÇC][ÃA]O(?:\s+DA\s+ATIVIDADE)?)(?:\s*:|\s*(?=\n))/gi;
    let match: RegExpExecArray | null;
    const sections: Array<{ header: string; start: number; headerEnd: number }> = [];

    while ((match = sectionRegex.exec(text)) !== null) {
      sections.push({
        header: match[1].toUpperCase(),
        start: match.index,
        headerEnd: sectionRegex.lastIndex,
      });
    }

    if (sections.length > 0) {
      for (let i = 0; i < sections.length; i++) {
        const curr = sections[i];
        const nextStart = i + 1 < sections.length ? sections[i + 1].start : text.length;
        const sectionContent = text.slice(curr.headerEnd, nextStart).trim();
        const h = curr.header;

        if (/RESUMO/i.test(h)) {
          if (!resumo) resumo = sectionContent;
        } else if (/PREPARA/i.test(h)) {
          if (!preparacao) preparacao = sectionContent;
        } else if (/OBJETIVO/i.test(h)) {
          if (!objetivo) objetivo = sectionContent;
        } else if (/DESCRI/i.test(h)) {
          descricao = sectionContent;
        }
      }
    } else {
      if (!objetivo) objetivo = text;
    }
  }

  const textToParseMoments = descricao || text;
  if (textToParseMoments) {
    const momentRegex = /(?:^|\n|(?<=\.\s+))\s*((?:(?:PRIMEIR[OA]|SEGUND[OA]|TERCEIR[OA]|QUART[OA]|QUINT[OA]|SEXT[OA]|S[EÉ]TIM[OA]|[UÚ]LTIM[OA]|1[ºo°ªa]|2[ºo°ªa]|3[ºo°ªa]|4[ºo°ªa]|5[ºo°ªa])\s+(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)|(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)\s+(?:\d+|[IVXLCDM]+)|Primeir[oa]\s+(?:momento|parte|etapa|fase|passo)|Segund[oa]\s+(?:momento|parte|etapa|fase|passo)|Terceir[oa]\s+(?:momento|parte|etapa|fase|passo)|Quart[oa]\s+(?:momento|parte|etapa|fase|passo)|Quint[oa]\s+(?:momento|parte|etapa|fase|passo)|[UÚ]ltim[oa]\s+(?:momento|parte|etapa|fase|passo))(?:(?:\s*[—\-–]\s*revis[ãa]o\s+(?:de|do)\s+conte[úu]do)?[^\n:]*?(?:\([^)]*min[^)]*\)|[:—\-–]))?)/gi;
    let mMatch: RegExpExecArray | null;
    const mIndices: Array<{ title: string; index: number; end: number }> = [];

    while ((mMatch = momentRegex.exec(textToParseMoments)) !== null) {
      const matchedTitle = mMatch[1].trim();
      const matchIndex = mMatch.index + (mMatch[0].length - mMatch[1].length);

      // Descarta falsos positivos causados por menções narrativas no meio de frases:
      // Ex: "No segundo momento...", "Neste segundo momento...", "Finalizado o segundo momento..."
      const prefix = textToParseMoments.slice(Math.max(0, matchIndex - 30), matchIndex).toLowerCase();
      if (/\b(no|neste|num|do|da|nesse|durante\s+o|após\s+o|finalizado\s+o|ao\s+final\s+do)\s+$/i.test(prefix)) {
        continue;
      }

      // Descarta menções em prosa que não têm formato de cabeçalho e terminam com pontuação narrativa
      const postChar = textToParseMoments.slice(matchIndex + matchedTitle.length, matchIndex + matchedTitle.length + 5);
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
      for (let i = 0; i < mIndices.length; i++) {
        const curr = mIndices[i];
        const nextStart = i + 1 < mIndices.length ? mIndices[i + 1].index : textToParseMoments.length;
        let body = textToParseMoments.slice(curr.end, nextStart).trim();
        body = body.replace(/^[:—\-–\s]+/, '');
        const cleanTitle = curr.title.replace(/[:—\-–\s]+$/, '').trim();
        momentos.push({ title: cleanTitle, text: body });
      }
    } else if (descricao && descricao.length > 20) {
      // Se não há divisão explícita em sub-momentos, mas há uma descrição estruturada,
      // transforma a descrição em momento prático para que o professor veja todo o roteiro da atividade
      momentos.push({
        title: 'Desenvolvimento Prático da Atividade',
        text: descricao,
      });
    }
  }

  return {
    resumo,
    preparacao,
    objetivo,
    descricao: descricao || (momentos.length > 0 ? '' : text),
    momentos,
  };
}

export interface BancoDeRecursosAtividadeItem {
  id: string;
  ID: string;
  Skil_ID: string;
  skill_code: string;
  competency_code: string;
  Competencia: string;
  competency_name: string;
  Descricao_da_competencia: string;
  Nome_da_Atividade: string;
  'Nome da Atividade'?: string;
  name: string;
  title: string;
  activity_name: string;
  Objetivos_da_Atividade: string;
  'Objetivos da Atividade'?: string;
  detailed_description: string;
  description: string;
  Materiais: string;
  materials: string[];
  Duracao_sugerida: number;
  suggested_duration_minutes: number;
  duration_minutes: number;
  Links: string;
  links?: string;
  Resumo?: string;
  resumo?: string;
  Preparação?: string;
  preparacao?: string;
  'Preparação prévia'?: string;
  Objetivo?: string;
  objetivo?: string;
  'Descrição da Atividade'?: string;
  descricao_atividade?: string;
  momentos_detalhados?: ActivityMomentItem[];
  'RECEPÇÃO E CONEXÃO NA PORTA'?: string;
  'CHAMADA CRIATIVA'?: string;
  'ROTEIRO DA ATIVIDADE DE MINDFULNESS'?: string;
  m1?: string;
  m2?: string;
  m3?: string;
  'Momento 1 da Atividade'?: string;
  momento_1_atividade?: string;
  'Momento 2 da Atividade'?: string;
  momento_2_atividade?: string;
  'Momento 3 da Atividade'?: string;
  momento_3_atividade?: string;
  Nivel: StudentLevel;
  required_level: StudentLevel;
  Quantidade_de_alunos: string;
  target_group_size: string;
  Momento_alocado: 1 | 2 | 3 | 4;
  Trilha: KnowledgeTrack;
  track: KnowledgeTrack;
  Scaffolding?: string;
  scaffolding?: string;
  Challenge?: string;
  challenge?: string;
  registro_portfolio?: string;
  Registro_no_Portfolio?: string;
  Mascote?: string;
  created_by_ai?: boolean;
  'Assunto Principal'?: string;
  assunto_principal?: string;
  requiresPrintableSheet?: boolean;
  articulated_skills: string[];
  articulated_competencies: ArticulatedCompetency[];
}

export interface CompetencyDictionaryItem {
  code: string;
  normalizedCode: string;
  name: string;
  description: string;
  track: KnowledgeTrack;
  level: StudentLevel;
  skil_ids: string[];
  resource_ids: string[];
}

export interface ActivitySearchCriteria {
  track?: KnowledgeTrack | 'Linguagens';
  skillCodes?: string[];
  skilIds?: string[];
  studentLevels?: StudentLevel[];
  moment?: 1 | 2 | 3 | 4;
  maxDuration?: number;
  searchQuery?: string;
  subject?: string;
  theme?: string;
  moment3_activity?: any;
  page?: number;
  limit?: number;
}

export interface PaginatedActivityResult {
  items: BancoDeRecursosAtividadeItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
  criteria: ActivitySearchCriteria;
}

// =========================================================================
// NORMALIZADORES E MAPAS DE TAXONOMIA
// =========================================================================

/**
 * Normaliza código de competência retirando zeros à esquerda (ex: L001 -> L1, MA02 -> MA2)
 */
export function normalizeSkillCode(code: string): string {
  if (!code) return '';
  const trimmed = code.trim().toUpperCase();
  return trimmed.replace(/^([A-Za-z]+)0*(\d+)$/, '$1$2');
}

/**
 * Mapeia prefixos e códigos para a Trilha correspondente
 */
export function deduceTrackFromCode(code: string, explicitTrack?: string): KnowledgeTrack {
  if (explicitTrack) {
    if (explicitTrack.includes('Vida') || explicitTrack.includes('Habilidades')) return 'Habilidades para a Vida';
    if (explicitTrack.includes('Matem')) return 'Matemática';
    if (explicitTrack.includes('Leitura')) return 'Leitura';
    if (explicitTrack.includes('Reda')) return 'Redação';
    if (explicitTrack.includes('Ingl')) return 'Inglês';
    if (explicitTrack.includes('Desc')) return 'Descoberta';
  }
  const clean = code.trim().toUpperCase();
  if (clean.startsWith('H')) return 'Habilidades para a Vida';
  if (clean.startsWith('L')) return 'Leitura';
  if (clean.startsWith('MA') || clean.startsWith('MB') || clean.startsWith('MC')) return 'Matemática';
  if (clean.startsWith('E')) return 'Redação';
  if (clean.startsWith('I')) return 'Inglês';
  if (clean.startsWith('D')) return 'Descoberta';
  return 'Habilidades para a Vida';
}

/**
 * Mapeia siglas da planilha (ex: G1, G2, GA) e texto para os Níveis oficiais da plataforma:
 * Desbravador, Mochileiro, Navegador, Mergulhador, Alpinista, Aviador, Astronauta
 */
export function normalizeStudentLevel(rawLevel?: string, description?: string, code?: string): StudentLevel {
  const upperRaw = (rawLevel || '').trim().toUpperCase();
  const upperDesc = (description || '').toUpperCase();

  // 1. Mapeamento explícito de siglas da planilha solicitado pelo usuário
  if (upperRaw === 'G1') return 'Mochileiro';
  if (upperRaw === 'G2') return 'Navegador';
  if (upperRaw === 'GA') return 'Alpinista';

  // 2. Se já for um dos níveis oficiais
  const officialLevels: StudentLevel[] = [
    'Desbravador',
    'Mochileiro',
    'Navegador',
    'Mergulhador',
    'Alpinista',
    'Aviador',
    'Astronauta',
  ];
  for (const lvl of officialLevels) {
    if (upperRaw === lvl.toUpperCase()) return lvl;
  }

  // 3. Busca por menções nos objetivos e na descrição da competência
  if (upperDesc.includes('ASTRONAUTA')) return 'Astronauta';
  if (upperDesc.includes('AVIADOR')) return 'Aviador';
  if (upperDesc.includes('ALPINISTA')) return 'Alpinista';
  if (upperDesc.includes('MERGULHADOR')) return 'Mergulhador';
  if (upperDesc.includes('NAVEGADOR')) return 'Navegador';
  if (upperDesc.includes('MOCHILEIRO')) return 'Mochileiro';
  if (upperDesc.includes('DESBRAVADOR')) return 'Desbravador';

  // 4. Progressão pedagógica baseada no número ordinal da competência
  const matchNum = (code || '').match(/\d+/);
  if (matchNum) {
    const num = parseInt(matchNum[0], 10);
    if (num <= 10) return 'Desbravador';
    if (num <= 25) return 'Mochileiro';
    if (num <= 45) return 'Navegador';
    if (num <= 70) return 'Mergulhador';
    if (num <= 95) return 'Alpinista';
    if (num <= 120) return 'Aviador';
    return 'Astronauta';
  }

  return 'Desbravador';
}

/**
 * Valida se um link existe legitimamente e possui formato URL válido (http/https),
 * rejeitando valores nulos, vazios, marcadores de placeholder ou links fictícios.
 */
export function isValidExternalLink(link: any): boolean {
  if (!link || typeof link !== 'string') return false;
  const trimmed = link.trim();
  if (
    !trimmed ||
    trimmed.toLowerCase() === 'null' ||
    trimmed.toLowerCase() === 'undefined' ||
    trimmed.toLowerCase() === 'n/a' ||
    trimmed.toLowerCase() === 'sem link' ||
    trimmed.toLowerCase() === 'nenhum' ||
    trimmed.toLowerCase() === '-' ||
    trimmed === '#' ||
    trimmed.toLowerCase().includes('ativa.educacao.gov.br') ||
    trimmed.toLowerCase().includes('localhost') ||
    trimmed.toLowerCase().includes('example.com')
  ) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return /^https?:\/\/[^\s]+$/i.test(trimmed);
  }
}

/**
 * Normaliza um item bruto do JSON de 12.002 registros para o formato estruturado do ATIVA
 */
export function normalizeActivityItem(
  raw: RawBancoDeRecursosItem,
  dictionaryMap?: Map<string, CompetencyDictionaryItem>
): BancoDeRecursosAtividadeItem {
  const skilId = String(raw['Skil ID'] || raw.Skil_ID || raw.ID || '').trim();
  const compCode = String(raw['Competência'] || raw.Competencia || '').trim();
  const desc = String(raw['Descrição da competência'] || raw.Descricao_da_competencia || '').trim();
  const track = deduceTrackFromCode(compCode, raw.Trilha);
  const level = normalizeStudentLevel(raw['Nível'] || raw.Nivel, desc, compCode);

  // Nome da Atividade: Se não houver nome específico no JSON, gera um título pedagógico contextual
  let actName = String(raw['Nome da Atividade'] || raw.Nome_da_Atividade || raw.name || raw.title || '').trim();
  if (!actName) {
    const cleanDesc = desc.replace(/^[\w\s]+:\s*/, '');
    const shortDesc = cleanDesc.length > 55 ? cleanDesc.slice(0, 52) + '...' : cleanDesc;
    if (track === 'Habilidades para a Vida') {
      actName = `Roda & Vivência: ${shortDesc || compCode}`;
    } else if (track === 'Matemática') {
      actName = `Laboratório Matemático: ${shortDesc || compCode}`;
    } else if (track === 'Redação') {
      actName = `Oficina Autoral de Escrita: ${shortDesc || compCode}`;
    } else if (track === 'Inglês') {
      actName = `Immersion Activity: ${shortDesc || compCode}`;
    } else {
      actName = `Laboratório Prático: ${shortDesc || compCode}`;
    }
  }

  // Extração inteligente de campos a partir do texto do banco de atividades
  const rawDescText = String(
    raw['Objetivos da Atividade'] ||
    raw.Objetivos_da_Atividade ||
    raw.detailed_description ||
    ''
  ).trim();

  const parsed = parseActivityContent(
    rawDescText,
    raw.Resumo || raw.resumo,
    raw['Preparação'] || raw.Preparacao || raw.preparacao || raw['Preparação prévia'],
    raw.Objetivo || raw.objetivo
  );

  const realResumo = parsed.resumo;
  const realPrep =
    parsed.preparacao ||
    raw['Preparação'] ||
    raw.Preparacao ||
    raw.preparacao ||
    raw['Preparação prévia'] ||
    '';
  const realObj =
    parsed.objetivo ||
    (raw.Objetivos_da_Atividade && !parsed.descricao
      ? raw.Objetivos_da_Atividade
      : desc
      ? `Compreender e aplicar: ${desc}`
      : 'Desenvolver a habilidade proposta.');
  const m1Raw = raw['Momento 1 da Atividade'] || raw.momento_1_atividade || raw['RECEPÇÃO E CONEXÃO NA PORTA'] || raw.m1;
  const m2Raw = raw['Momento 2 da Atividade'] || raw.momento_2_atividade || raw['CHAMADA CRIATIVA'] || raw.m2;
  const m3Raw = raw['Momento 3 da Atividade'] || raw.momento_3_atividade || raw['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] || raw.m3;

  const dedicatedMoments: ActivityMomentItem[] = [];
  if (m1Raw) {
    const match = String(m1Raw).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
    dedicatedMoments.push({
      title: match ? match[1].trim() : (raw['RECEPÇÃO E CONEXÃO NA PORTA'] ? 'Recepção e Conexão na Porta' : '1º Momento da Atividade'),
      text: match ? match[2].trim() : String(m1Raw).trim(),
    });
  }
  if (m2Raw) {
    const match = String(m2Raw).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
    dedicatedMoments.push({
      title: match ? match[1].trim() : (raw['CHAMADA CRIATIVA'] ? 'Chamada Criativa' : '2º Momento da Atividade'),
      text: match ? match[2].trim() : String(m2Raw).trim(),
    });
  }
  if (m3Raw) {
    const match = String(m3Raw).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
    dedicatedMoments.push({
      title: match ? match[1].trim() : (raw['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] ? 'Roteiro da Atividade de Mindfulness' : '3º Momento da Atividade'),
      text: match ? match[2].trim() : String(m3Raw).trim(),
    });
  }

  const realMomentos: ActivityMomentItem[] =
    dedicatedMoments.length > 0
      ? dedicatedMoments
      : parsed.momentos;

  const realDesc =
    parsed.descricao ||
    (realMomentos.length > 0
      ? realMomentos.map((m) => `${m.title}: ${m.text}`).join('\n\n')
      : rawDescText);

  const m1Parsed =
    m1Raw ||
    (realMomentos[0] ? `${realMomentos[0].title}: ${realMomentos[0].text}` : '');
  const m2Parsed =
    m2Raw ||
    (realMomentos[1] ? `${realMomentos[1].title}: ${realMomentos[1].text}` : '');
  const m3Parsed =
    m3Raw ||
    (realMomentos[2] ? `${realMomentos[2].title}: ${realMomentos[2].text}` : '');

  // Duração sugerida (coluna Duração sugerida do JSON como valor inicial)
  const rawDuration = raw['Duração sugerida'] ?? raw.Duracao_sugerida;
  const parsedDuration = Number(rawDuration);
  const suggestedDuration = !isNaN(parsedDuration) && parsedDuration > 0
    ? parsedDuration
    : (raw.Momento_alocado === 1 ? 10 : raw.Momento_alocado === 2 ? 15 : raw.Momento_alocado === 4 ? 15 : 35);

  // Materiais
  let materialsStr = String(raw.Materiais || raw.materials || '').trim();
  if (!materialsStr) {
    materialsStr = 'Fichas didáticas ATIVA, Materiais manipuláveis concretos, Caderno de Registro / Portfólio';
  }
  const materialsList = materialsStr.split(',').map((s) => s.trim()).filter(Boolean);

  // Quantidade de alunos
  const groupSize = String(raw['Quantidade de alunos'] || raw.Quantidade_de_alunos || raw.target_group_size || 'Pequenos grupos e duplas produtivas').trim();

  // Mascote da Trilha
  const mascot = raw.Mascote || (track === 'Habilidades para a Vida' ? 'Garu' : track === 'Matemática' ? 'Cléo' : 'Guima');

  // Competências articuladas (focal, apoio, desafio)
  const normCode = normalizeSkillCode(compCode);
  const articulated: ArticulatedCompetency[] = [
    {
      code: compCode,
      name: desc ? `${compCode} - ${desc.slice(0, 45)}...` : compCode,
      description: desc,
      track: track as KnowledgeTrack,
      role: 'focal',
      differentiation_note: 'Foco central da intervenção pedagógica direta',
    },
  ];

  if (dictionaryMap) {
    const dictEntry = dictionaryMap.get(normCode) || dictionaryMap.get(compCode);
    if (dictEntry) {
      // Procura competências de apoio e desafio da mesma trilha
      const trackComps = Array.from(dictionaryMap.values()).filter((c) => c.track === track);
      const idx = trackComps.findIndex((c) => c.normalizedCode === normCode || c.code === compCode);
      if (idx > 0) {
        const apoio = trackComps[idx - 1];
        articulated.push({
          code: apoio.code,
          name: apoio.name,
          description: apoio.description,
          track: apoio.track,
          role: 'apoio',
          differentiation_note: 'Diferenciação para nivelamento, suporte e ZDP proximal',
        });
      }
      if (idx >= 0 && idx < trackComps.length - 1) {
        const desafio = trackComps[idx + 1];
        articulated.push({
          code: desafio.code,
          name: desafio.name,
          description: desafio.description,
          track: desafio.track,
          role: 'desafio',
          differentiation_note: 'Diferenciação para aprofundamento e extensão cognitiva',
        });
      }
    }
  }

  return {
    id: raw.ID,
    ID: raw.ID,
    Skil_ID: skilId,
    skill_code: skilId,
    competency_code: compCode,
    Competencia: compCode,
    competency_name: compCode,
    Descricao_da_competencia: desc,
    Nome_da_Atividade: actName,
    name: actName,
    title: actName,
    activity_name: actName,
    Objetivo: realObj,
    objetivo: realObj,
    Objetivos_da_Atividade: realObj,
    detailed_description: realDesc || realObj,
    description: realDesc || realObj,
    Resumo: realResumo,
    resumo: realResumo,
    Preparação: realPrep,
    preparacao: realPrep,
    'Preparação prévia': realPrep,
    'Descrição da Atividade': realDesc,
    descricao_atividade: realDesc,
    momentos_detalhados: realMomentos,
    'Momento 1 da Atividade': m1Parsed || (raw.Momento_alocado === 1 ? '' : `Contextualização & Problematização com a mascote ${mascot}.`),
    momento_1_atividade: m1Parsed || (raw.Momento_alocado === 1 ? '' : `Contextualização & Problematização com a mascote ${mascot}.`),
    'Momento 2 da Atividade': m2Parsed || (raw.Momento_alocado === 1 ? '' : `Investigação Prática Colaborativa em pequenos grupos para ${compCode}.`),
    momento_2_atividade: m2Parsed || (raw.Momento_alocado === 1 ? '' : `Investigação Prática Colaborativa em pequenos grupos para ${compCode}.`),
    'Momento 3 da Atividade': m3Parsed || (raw.Momento_alocado === 1 ? '' : `Síntese Coletiva e Registro no Portfólio do Estudante.`),
    momento_3_atividade: m3Parsed || (raw.Momento_alocado === 1 ? '' : `Síntese Coletiva e Registro no Portfólio do Estudante.`),
    Materiais: materialsStr,
    materials: materialsList,
    Duracao_sugerida: suggestedDuration,
    suggested_duration_minutes: suggestedDuration,
    duration_minutes: suggestedDuration,
    Links: isValidExternalLink(raw.Links || raw.links || raw.Link || raw.link) ? String(raw.Links || raw.links || raw.Link || raw.link).trim() : '',
    links: isValidExternalLink(raw.Links || raw.links || raw.Link || raw.link) ? String(raw.Links || raw.links || raw.Link || raw.link).trim() : '',
    Nivel: level,
    required_level: level,
    Quantidade_de_alunos: groupSize,
    target_group_size: groupSize,
    Momento_alocado: (raw.Momento_alocado || 3) as 1 | 2 | 3 | 4,
    Trilha: track,
    track,
    Scaffolding: raw.Scaffolding || `Oferecer apoio visual e tutoria entre pares para ${compCode}.`,
    scaffolding: raw.Scaffolding || `Oferecer apoio visual e tutoria entre pares para ${compCode}.`,
    Challenge: raw.Challenge || `Desafio de ampliação autônoma e novo contexto para ${compCode}.`,
    challenge: raw.Challenge || `Desafio de ampliação autônoma e novo contexto para ${compCode}.`,
    Mascote: mascot,
    created_by_ai: !!raw.created_by_ai,
    'Assunto Principal': raw['Assunto Principal'] || raw.Assunto_Principal || raw.assunto_principal,
    assunto_principal: raw['Assunto Principal'] || raw.Assunto_Principal || raw.assunto_principal,
    requiresPrintableSheet:
      typeof (raw as any).requiresPrintableSheet === 'boolean'
        ? (raw as any).requiresPrintableSheet
        : /\b(?:pdf|imprima|anexos?|cartelas?|ca[çc]a[\s-]?palavras?)\b/i.test(
            [actName, rawDescText, realObj, materialsStr].filter(Boolean).join(' ')
          ),
    articulated_skills: articulated.map((c) => c.code),
    articulated_competencies: articulated,
  };
}

// =========================================================================
// SERVIÇO DE CARREGAMENTO ASSÍNCRONO E FILTRAGEM EM MEMÓRIA (DataService)
// =========================================================================

class DataService {
  private rawActivitiesCache: RawBancoDeRecursosItem[] | null = null;
  private rawCompetenciesCache: RawBancoDeCompetenciaItem[] | null = null;
  private normalizedActivitiesCache: BancoDeRecursosAtividadeItem[] | null = null;
  private competencyDictionaryMap: Map<string, CompetencyDictionaryItem> = new Map();
  private trackCaches: Map<string, BancoDeRecursosAtividadeItem[]> = new Map();
  private trackLoadingPromises: Map<string, Promise<BancoDeRecursosAtividadeItem[]>> = new Map();
  private acolhimentoCache: BancoDeRecursosAtividadeItem[] | null = null;
  private isInitializing = false;
  private initPromise: Promise<void> | null = null;

  /**
   * Gatilho do Momento 1 (Acolhimento):
   * Carrega exclusivamente o arquivo banco_atividades_acolhimento_momento1.json
   */
  async loadAcolhimentoActivities(): Promise<BancoDeRecursosAtividadeItem[]> {
    if (this.acolhimentoCache && this.acolhimentoCache.length > 0) {
      return this.acolhimentoCache;
    }

    const candidateUrls = [
      '/data/banco_atividades_acolhimento_momento1.json',
      'data/banco_atividades_acolhimento_momento1.json',
      '/banco_atividades_acolhimento_momento1.json',
      '/public/data/banco_atividades_acolhimento_momento1.json',
      '/data/banco_atividades_acolhimento_momento1-1.json',
      '/public/data/banco_atividades_acolhimento_momento1-1.json',
    ];

    let rawList: any[] = [];
    for (const url of candidateUrls) {
      try {
        const res = await fetch(url);
        if (res.ok) {
          rawList = await res.json();
          break;
        }
      } catch {}
    }

    const normalized: BancoDeRecursosAtividadeItem[] = rawList.map((item: any, idx) => {
      const id = item.ID || `ACOLHIMENTO-${String(idx + 1).padStart(3, '0')}`;
      const nome =
        item['Nome da Atividade'] || item.nome || item.Nome || item.name || `Acolhimento ${idx + 1}`;
      const recepcao =
        item['RECEPÇÃO E CONEXÃO NA PORTA'] ||
        item.m1 ||
        item['Momento 1 da Atividade'] ||
        '';
      const prep =
        item['Preparação prévia'] ||
        item.Preparação ||
        item.preparacao ||
        '';
      const chamada =
        item['CHAMADA CRIATIVA'] ||
        item.m2 ||
        item['Momento 2 da Atividade'] ||
        '';
      const mindfulness =
        item['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] ||
        item.m3 ||
        item['Momento 3 da Atividade'] ||
        '';
      const mats = prep.match(/Materiais:\s*([^.]*)/i)?.[1]?.trim() || prep || 'Nenhum';

      return {
        id,
        ID: id,
        Skil_ID: id,
        skill_code: id,
        competency_code: 'ACOLHIMENTO',
        Competencia: 'ACOLHIMENTO',
        competency_name: 'Acolhimento & Mindfulness',
        Descricao_da_competencia:
          'Desenvolvimento socioemocional, acolhida humanizada, prontidão e presença consciente.',
        Nome_da_Atividade: nome,
        name: nome,
        title: nome,
        activity_name: nome,
        Objetivos_da_Atividade: '',
        detailed_description: '',
        description: '',
        Resumo: '',
        resumo: '',
        Preparação: prep,
        preparacao: prep,
        'Preparação prévia': prep,
        'RECEPÇÃO E CONEXÃO NA PORTA': recepcao,
        'Momento 1 da Atividade': recepcao,
        momento_1_atividade: recepcao,
        'CHAMADA CRIATIVA': chamada,
        'Momento 2 da Atividade': chamada,
        momento_2_atividade: chamada,
        'ROTEIRO DA ATIVIDADE DE MINDFULNESS': mindfulness,
        'Momento 3 da Atividade': mindfulness,
        momento_3_atividade: mindfulness,
        Materiais: mats,
        materials: [mats],
        Duracao_sugerida: 15,
        suggested_duration_minutes: 15,
        duration_minutes: 15,
        Links: '',
        Nivel: 'Desbravador' as StudentLevel,
        required_level: 'Desbravador' as StudentLevel,
        Quantidade_de_alunos: 'Turma inteira',
        target_group_size: 'Turma inteira',
        Momento_alocado: 1 as const,
        Trilha: 'Habilidades para a Vida' as KnowledgeTrack,
        track: 'Habilidades para a Vida' as KnowledgeTrack,
        Mascote: 'Garu',
        created_by_ai: false,
        'Assunto Principal': 'Acolhimento Socioemocional & Mindfulness',
        assunto_principal: 'Acolhimento Socioemocional & Mindfulness',
        articulated_skills: ['ACOLHIMENTO'],
        articulated_competencies: [
          {
            code: 'ACOLHIMENTO',
            name: 'Acolhimento & Mindfulness',
            role: 'focal' as const,
            differentiation_note: 'Rito de acolhida e transição atenta para o ambiente de aprendizagem',
          },
        ],
      };
    });

    this.acolhimentoCache = normalized;
    console.log(`[DataService Lazy] Acolhimento Momento 1 carregado: ${normalized.length} rituais.`);
    return normalized;
  }

  /**
   * Carrega o dicionário de competências de banco_de_competencia.json sob demanda
   */
  async loadCompetencyDictionary(): Promise<Map<string, CompetencyDictionaryItem>> {
    if (this.competencyDictionaryMap.size > 0) {
      return this.competencyDictionaryMap;
    }

    let compData: RawBancoDeCompetenciaItem[] = [];
    const compPaths = [
      '/data/banco_de_competencia.json',
      'data/banco_de_competencia.json',
      '/data/banco_de_competência.json',
    ];

    for (const p of compPaths) {
      try {
        const res = await fetch(p);
        if (res.ok) {
          compData = await res.json();
          break;
        }
      } catch {}
    }

    this.rawCompetenciesCache = compData;
    this.buildCompetencyDictionary(compData);
    return this.competencyDictionaryMap;
  }

  /**
   * REQUISITO 1: Lazy Loading de Acordo com a Trilha
   * O sistema não carrega todos os arquivos na memória de uma vez.
   * A leitura do JSON é executada dinamicamente, condicionada à Trilha requisitada.
   * Roteamento bifurcado para Linguagens (Leitura + Escrita).
   */
  async loadTrackActivities(track?: KnowledgeTrack | string): Promise<BancoDeRecursosAtividadeItem[]> {
    const cleanTrack = String(track || 'Matemática').trim();

    if (this.trackCaches.has(cleanTrack)) {
      return this.trackCaches.get(cleanTrack)!;
    }

    if (this.trackLoadingPromises.has(cleanTrack)) {
      return this.trackLoadingPromises.get(cleanTrack)!;
    }

    const loadPromise = (async () => {
      await this.loadCompetencyDictionary();

      // Roteamento bifurcado especial para Linguagens -> Leitura + Escrita
      if (
        cleanTrack === 'Linguagens' ||
        cleanTrack === 'Língua Portuguesa' ||
        cleanTrack === 'Português'
      ) {
        const [leituraItems, escritaItems] = await Promise.all([
          this.loadTrackActivities('Leitura'),
          this.loadTrackActivities('Redação'),
        ]);
        const combined = [...leituraItems, ...escritaItems];
        this.trackCaches.set('Linguagens', combined);
        console.log(
          `[DataService Lazy] Roteamento bifurcado de Linguagens: ${leituraItems.length} Leitura + ${escritaItems.length} Escrita = ${combined.length} total.`
        );
        return combined;
      }

      const fileMap: Record<string, string> = {
        'Matemática': 'banco_atividades_matematica.json',
        'Habilidades para a Vida': 'banco_atividades_habilidades.json',
        'Leitura': 'banco_atividades_leitura.json',
        'Redação': 'banco_atividades_escrita.json',
        'Escrita': 'banco_atividades_escrita.json',
        'Inglês': 'banco_atividades_ingles.json',
        'Descoberta': 'banco_atividades_descoberta.json',
      };

      const filename = fileMap[cleanTrack] || 'banco_atividades_matematica.json';
      let rawList: RawBancoDeRecursosItem[] = [];

      const candidateUrls = [
        `/data/${filename}`,
        `data/${filename}`,
        `/${filename}`,
        `/public/data/${filename}`,
      ];

      for (const url of candidateUrls) {
        try {
          const res = await fetch(url);
          if (res.ok) {
            rawList = await res.json();
            break;
          }
        } catch {}
      }

      const normalized = rawList.map((item) =>
        normalizeActivityItem(item, this.competencyDictionaryMap)
      );

      this.trackCaches.set(cleanTrack, normalized);
      console.log(
        `[DataService Lazy] Trilha "${cleanTrack}" carregada sob demanda: ${normalized.length} itens de ${filename}.`
      );
      return normalized;
    })();

    this.trackLoadingPromises.set(cleanTrack, loadPromise);
    const result = await loadPromise;
    this.trackLoadingPromises.delete(cleanTrack);
    return result;
  }

  /**
   * Carrega os arquivos JSON de forma assíncrona da pasta /data/ com tratamento de fallback
   */
  async loadDataFiles(): Promise<void> {
    if (this.normalizedActivitiesCache && this.rawActivitiesCache) {
      return;
    }
    if (this.isInitializing && this.initPromise) {
      return this.initPromise;
    }

    this.isInitializing = true;
    this.initPromise = (async () => {
      try {
        await this.loadCompetencyDictionary();

        // Tenta carregar o banco de atividades
        let actData: RawBancoDeRecursosItem[] = [];
        const actPaths = [
          '/data/banco_de_atividades.json',
          'data/banco_de_atividades.json',
          '/data/banco_recursos_competencia_12k.json',
          'data/banco_recursos_competencia_12k.json',
        ];

        for (const p of actPaths) {
          try {
            const res = await fetch(p);
            if (res.ok) {
              actData = await res.json();
              break;
            }
          } catch {}
        }

        this.rawActivitiesCache = actData;

        // Constrói cache normalizado
        this.normalizedActivitiesCache = actData.map((item) =>
          normalizeActivityItem(item, this.competencyDictionaryMap)
        );
      } catch (err) {
        console.error('❌ Erro no carregamento assíncrono dos arquivos de dados:', err);
      } finally {
        this.isInitializing = false;
      }
    })();

    return this.initPromise;
  }

  /**
   * Constrói o dicionário relacional de competências a partir do JSON banco_de_competencia.json
   */
  private buildCompetencyDictionary(rawItems: RawBancoDeCompetenciaItem[]) {
    this.competencyDictionaryMap.clear();

    for (const item of rawItems) {
      const code = String(item['Competência'] || item.Competencia || '').trim();
      if (!code) continue;
      const normCode = normalizeSkillCode(code);
      const desc = String(item['Descrição da competência'] || item.Descricao_da_competencia || '').trim();
      const skilId = String(item['Skil ID'] || item.Skil_ID || '').trim();
      const resId = String(item.ID || '').trim();
      const track = deduceTrackFromCode(code);
      const level = normalizeStudentLevel(undefined, desc, code);

      let existing = this.competencyDictionaryMap.get(normCode);
      if (!existing) {
        existing = {
          code,
          normalizedCode: normCode,
          name: `${code} - ${desc ? desc.slice(0, 50) + '...' : code}`,
          description: desc,
          track,
          level,
          skil_ids: [],
          resource_ids: [],
        };
        this.competencyDictionaryMap.set(normCode, existing);
      }
      if (skilId && !existing.skil_ids.includes(skilId)) {
        existing.skil_ids.push(skilId);
      }
      if (resId && !existing.resource_ids.includes(resId)) {
        existing.resource_ids.push(resId);
      }
    }
  }

  /**
   * Consulta síncrona rápida no dicionário de competências em memória
   */
  getCompetencySync(codeOrSkilId?: string): CompetencyDictionaryItem | undefined {
    if (!codeOrSkilId) return undefined;
    const clean = codeOrSkilId.trim();
    const norm = normalizeSkillCode(clean);
    return (
      this.competencyDictionaryMap.get(norm) ||
      this.competencyDictionaryMap.get(clean) ||
      this.competencyDictionaryMap.get(clean.toUpperCase()) ||
      Array.from(this.competencyDictionaryMap.values()).find(
        (c) =>
          c.code.toUpperCase() === clean.toUpperCase() ||
          c.normalizedCode.toUpperCase() === norm.toUpperCase() ||
          c.skil_ids.includes(clean)
      )
    );
  }

  /**
   * Retorna todas as competências mapeadas para uma Trilha específica
   */
  async getCompetenciesByTrack(track: KnowledgeTrack): Promise<CompetencyDictionaryItem[]> {
    await this.loadDataFiles();
    return Array.from(this.competencyDictionaryMap.values()).filter((c) => c.track === track);
  }

  /**
   * Retorna os Skil IDs e Códigos de competência exatos associados a um aluno na Trilha selecionada
   */
  async getStudentTargetCompetencies(
    student: Student,
    track: KnowledgeTrack
  ): Promise<{ competency: CompetencyDictionaryItem; skilIds: string[] } | null> {
    await this.loadDataFiles();
    const trackComps = Array.from(this.competencyDictionaryMap.values()).filter((c) => c.track === track);
    if (trackComps.length === 0) return null;

    // 1. Verifica competências já dominadas pelo aluno nesta trilha
    const masteredNorm = (student.mastered_skills || []).map(normalizeSkillCode);

    // Encontra a primeira competência da sequência que o aluno ainda NÃO dominou
    let target = trackComps.find((c) => !masteredNorm.includes(c.normalizedCode));

    // Se já dominou todas ou nenhuma, posiciona pelo nível de aprendizagem do aluno
    if (!target) {
      const studentLvl = student.current_level || 'Desbravador';
      target = trackComps.find((c) => c.level === studentLvl) || trackComps[0];
    }

    return {
      competency: target,
      skilIds: target.skil_ids,
    };
  }

  /**
   * FUNÇÃO PRINCIPAL: searchActivities(criteria)
   * Realiza a busca assíncrona com filtro em memória e paginação estrita para nunca travar o navegador.
   * Ordem estrita de interseção:
   * A. Trilha selecionada
   * B. Alunos selecionados -> Skil ID / Competência exatos associados no banco_de_competencia.json
   * C. Filtro no banco_recursos_competencia_12k.json por Skil ID / Competência e Nível de aprendizagem
   */
  async searchActivities(criteria: ActivitySearchCriteria): Promise<PaginatedActivityResult> {
    // 1. Tenta consulta via API /api/activities/search do backend Express
    try {
      const params = new URLSearchParams();
      if (criteria.track) params.set('track', criteria.track);
      if (criteria.skillCodes && criteria.skillCodes.length > 0) {
        params.set('skill_codes', criteria.skillCodes.join(','));
      }
      if (criteria.skilIds && criteria.skilIds.length > 0) {
        params.set('skil_ids', criteria.skilIds.join(','));
      }
      if (criteria.studentLevels && criteria.studentLevels.length > 0) {
        params.set('student_levels', criteria.studentLevels.join(','));
      }
      if (criteria.subject || criteria.theme) {
        params.set('subject', criteria.subject || criteria.theme || '');
      }
      if (criteria.moment) params.set('moment', String(criteria.moment));
      if (criteria.maxDuration) params.set('max_duration', String(criteria.maxDuration));
      if (criteria.searchQuery) params.set('query', criteria.searchQuery);
      params.set('page', String(criteria.page || 1));
      params.set('limit', String(criteria.limit || 12));

      const apiRes = await fetch(`/api/activities/search?${params.toString()}`);
      if (apiRes.ok) {
        const data = await apiRes.json();
        if (data && Array.isArray(data.items)) {
          return {
            items: data.items,
            total: data.total ?? data.items.length,
            page: data.page ?? (criteria.page || 1),
            limit: data.limit ?? (criteria.limit || 12),
            totalPages: data.totalPages ?? Math.ceil((data.total || data.items.length) / (criteria.limit || 12)),
            hasMore: data.hasMore ?? false,
            criteria,
          };
        }
      }
    } catch {
      // Fallback para filtro direto em memória se a API falhar
    }

    // 2. Filtro em memória direto sobre os arquivos carregados
    // GATILHO DO MOMENTO 1 (ACOLHIMENTO)
    if (criteria.moment === 1) {
      const acolhimento = await this.loadAcolhimentoActivities();
      let list = acolhimento;
      if (criteria.searchQuery) {
        const norm = (s?: string) =>
          (s || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim();
        const qWords = norm(criteria.searchQuery).split(/\s+/).filter(Boolean);
        list = acolhimento.filter((a) => {
          const nameNorm = norm(a.Nome_da_Atividade || a.name || '');
          if (qWords.length > 0 && qWords.every((w) => nameNorm.includes(w))) return true;
          const otherNorm = norm(
            (a['RECEPÇÃO E CONEXÃO NA PORTA'] || '') + ' ' +
            (a['CHAMADA CRIATIVA'] || '') + ' ' +
            (a['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] || '') ||
            (a['Preparação prévia'] || '')
          );
          return qWords.length > 0 && qWords.every((w) => otherNorm.includes(w));
        });
      }
      const page = Math.max(1, criteria.page || 1);
      const limit = Math.max(1, criteria.limit || 10);
      const total = list.length;
      const totalPages = Math.ceil(total / limit) || 1;
      const startIndex = (page - 1) * limit;
      return {
        items: list.slice(startIndex, startIndex + limit),
        total,
        page,
        limit,
        totalPages,
        hasMore: page < totalPages,
        criteria,
      };
    }

    // GATILHO DE DESCOBERTA (FILTRO POR ASSUNTO PRINCIPAL)
    if (criteria.track === 'Descoberta') {
      const descoberta = await this.loadTrackActivities('Descoberta');
      let list = descoberta;
      const targetSubject = (criteria.subject || criteria.theme || '').trim();

      if (targetSubject && targetSubject.toLowerCase() !== 'todos' && targetSubject.toLowerCase() !== 'all') {
        const normSubject = targetSubject.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        list = list.filter((act) => {
          const actAssunto = String(act['Assunto Principal'] || act.assunto_principal || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
          return actAssunto.includes(normSubject) || normSubject.includes(actAssunto);
        });
      }

      if (criteria.searchQuery) {
        const norm = (s?: string) =>
          (s || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim();
        const qWords = norm(criteria.searchQuery).split(/\s+/).filter(Boolean);
        list = list.filter((act) => {
          const nameNorm = norm(act.Nome_da_Atividade || act.name || '');
          if (qWords.length > 0 && qWords.every((w) => nameNorm.includes(w))) return true;
          const otherNorm = norm(
            (act.Objetivos_da_Atividade || '') + ' ' +
            (act['Assunto Principal'] || '') + ' ' +
            (act.Resumo || '')
          );
          return qWords.length > 0 && qWords.every((w) => otherNorm.includes(w));
        });
      }

      const page = Math.max(1, criteria.page || 1);
      const limit = Math.max(1, criteria.limit || 10);
      const total = list.length;
      const totalPages = Math.ceil(total / limit) || 1;
      const startIndex = (page - 1) * limit;
      return {
        items: list.slice(startIndex, startIndex + limit),
        total,
        page,
        limit,
        totalPages,
        hasMore: page < totalPages,
        criteria,
      };
    }

    // Requisito 1: Lazy Loading por trilha (apenas o JSON da trilha ativa em memória)
    const allActivities = criteria.track
      ? await this.loadTrackActivities(criteria.track)
      : (await this.loadDataFiles(), this.normalizedActivitiesCache || []);

    const page = Math.max(1, criteria.page || 1);
    const limit = Math.max(1, criteria.limit || 12);

    const normSkillCodes = (criteria.skillCodes || []).map(normalizeSkillCode);
    const targetSkilIds = criteria.skilIds || [];
    const targetLevels = criteria.studentLevels || [];

    // EXECUÇÃO DA LÓGICA DE INTERSEÇÃO (MATCH PERFEITO)
    const filtered = allActivities.filter((act) => {
      // A. Verifique a Trilha selecionada
      if (criteria.track && act.track !== criteria.track) {
        // Exceção amigável para roteamento de Linguagens
        if (criteria.track === 'Linguagens') {
          if (act.track !== 'Leitura' && act.track !== 'Redação' && act.track !== 'Linguagens') {
            return false;
          }
        } else {
          return false;
        }
      }

      // REQUISITO 2 & 3: Aplicados quando NÃO houver busca textual livre específica por nome (searchQuery)
      // Quando o usuário pesquisa por palavras do nome, a busca deve ter prioridade máxima para encontrar a atividade na trilha
      if (!criteria.searchQuery) {
        // REQUISITO 2: Correspondência Exata (Perfect Match) de Competências ou Skil ID
        if (normSkillCodes.length > 0 || targetSkilIds.length > 0) {
          const actNormCode = normalizeSkillCode(act.competency_code || act.Competencia);
          const matchCode = normSkillCodes.includes(actNormCode);
          const matchSkilId = targetSkilIds.includes(act.Skil_ID) || targetSkilIds.includes(act.ID);

          if (!matchCode && !matchSkilId) {
            return false; // Descarte rigoroso de atividades sem match exato
          }
        }

        // REQUISITO 3: Nível dos alunos (ignora rótulo estático G1/G2 e prioriza nível de aprendizagem)
        if (targetLevels.length > 0) {
          if (!targetLevels.includes(act.required_level) && !targetLevels.includes(act.Nivel)) {
            // Permite proximidade de nível para ZDP proximal (+-1)
            const levelOrder: StudentLevel[] = [
              'Desbravador',
              'Mochileiro',
              'Navegador',
              'Mergulhador',
              'Alpinista',
              'Aviador',
              'Astronauta',
            ];
            const actIdx = levelOrder.indexOf(act.required_level);
            const hasCloseLevel = targetLevels.some((tl) => {
              let cleanLvl = tl;
              if (String(tl).toUpperCase() === 'G1') cleanLvl = 'Mochileiro';
              if (String(tl).toUpperCase() === 'G2') cleanLvl = 'Navegador';
              if (String(tl).toUpperCase() === 'GA') cleanLvl = 'Alpinista';
              const tIdx = levelOrder.indexOf(cleanLvl);
              return Math.abs(actIdx - tIdx) <= 1;
            });
            if (!hasCloseLevel) return false;
          }
        }
      }

      // Restrição de Tempo Máximo (<= 90 min)
      if (criteria.maxDuration && act.Duracao_sugerida > criteria.maxDuration) {
        return false;
      }

      // Busca textual livre por palavras dos nomes das atividades
      if (criteria.searchQuery) {
        const norm = (s?: string) =>
          (s || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim();
        const qWords = norm(criteria.searchQuery).split(/\s+/).filter(Boolean);
        const nameNorm = norm(act.Nome_da_Atividade || act.name || '');
        const matchesName = qWords.length > 0 && qWords.every((w) => nameNorm.includes(w));
        if (!matchesName) {
          const otherNorm = norm(
            (act.Objetivos_da_Atividade || '') + ' ' +
            (act.Competencia || '') + ' ' +
            (act.Descricao_da_competencia || '') + ' ' +
            (act.Resumo || '')
          );
          if (!qWords.every((w) => otherNorm.includes(w))) {
            return false;
          }
        }
      }

      return true;
    });

    const total = filtered.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const startIndex = (page - 1) * limit;
    const paginatedItems = filtered.slice(startIndex, startIndex + limit);

    return {
      items: paginatedItems,
      total,
      page,
      limit,
      totalPages,
      hasMore: page < totalPages,
      criteria,
    };
  }

  /**
   * TAREFA 4: Gera uma atividade inédita usando IA com rigorosa preservação do schema JSON original
   */
  async generateAiActivity(params: {
    moment: 1 | 2 | 3 | 4;
    track: KnowledgeTrack;
    skill_code: string;
    student_levels?: StudentLevel[];
    remaining_time: number;
    custom_prompt?: string;
    moment3_activity?: any;
  }): Promise<BancoDeRecursosAtividadeItem> {
    try {
      const res = await authFetch('/api/activities/generate-ai', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      if (res.ok) {
        const data = await res.json();
        return normalizeActivityItem(data, this.competencyDictionaryMap);
      }
    } catch {}

    const isMomento4 = params.moment === 4;
    const m3Name = params.moment3_activity?.name || params.moment3_activity?.activity_name || params.moment3_activity?.Nome_da_Atividade || 'Oficina Prática Investigativa';
    const m3Comp = params.moment3_activity?.competency_name || params.moment3_activity?.Competencia || params.skill_code;

    // Fallback estruturado que garante exatamente o mesmo schema do banco
    const momentTitles: Record<number, string> = {
      1: 'Ritual de Conexão e Acolhimento Criativo',
      2: 'Círculo de Diálogo e Habilidades para a Vida',
      3: `Laboratório Prático ZDP: Investigação de ${params.skill_code}`,
      4: `Roda de Síntese & Registro no Portfólio: Revisando "${m3Name}"`,
    };

    const targetDuration = Math.min(params.remaining_time || 25, params.moment === 3 ? 35 : 15);
    let mascot = 'Garu';
    if (params.track === 'Matemática') mascot = 'Cléo';
    else if (params.track === 'Leitura') mascot = 'Guima';
    else if (params.track === 'Redação') mascot = 'Ayla';
    else if (params.track === 'Linguagens') mascot = 'Guima & Ayla';
    else if (params.track === 'Inglês') mascot = 'Leo';
    else if (params.track === 'Descoberta') mascot = 'Milo';

    const actName = momentTitles[params.moment] || 'Oficina ZDP Inédita';
    const actDesc = isMomento4
      ? `Atividade de revisão e sistematização pedagógica focada no que foi investigado em "${m3Name}". Os estudantes analisam seus percursos, fixam conceitos por meio de dinâmicas ativas em pares e o professor registra as evidências no Portfólio do Aluno.`
      : `Proposta gerada para atender a janela de tempo de ${targetDuration} minutos. Momentos: 1) Contextualização lúdica; 2) Desafio prático mediado em pequenos grupos; 3) Conexão final com o portfólio.`;

    const mockGenerated: RawBancoDeRecursosItem = {
      ID: `ACT-AI-${Date.now()}`,
      'Skil ID': isMomento4 ? (params.moment3_activity?.skill_code || 'REV-M3') : params.skill_code,
      Skil_ID: isMomento4 ? (params.moment3_activity?.skill_code || 'REV-M3') : params.skill_code,
      Competência: isMomento4 ? (params.moment3_activity?.skill_code || 'SISTEMATIZACAO') : params.skill_code,
      Competencia: isMomento4 ? (params.moment3_activity?.skill_code || 'SISTEMATIZACAO') : params.skill_code,
      'Descrição da competência': isMomento4 ? `Revisão, sistematização e consolidação das aprendizagens de "${m3Name}".` : `Desenvolvimento e aplicação prática da habilidade ${params.skill_code}.`,
      Descricao_da_competencia: isMomento4 ? `Revisão, sistematização e consolidação das aprendizagens de "${m3Name}".` : `Desenvolvimento e aplicação prática da habilidade ${params.skill_code}.`,
      'Nome da Atividade': `${actName} (Criada por IA)`,
      Nome_da_Atividade: `${actName} (Criada por IA)`,
      name: `${actName} (Criada por IA)`,
      title: `${actName} (Criada por IA)`,
      'Objetivos da Atividade': isMomento4 ? `Revisar e consolidar os conceitos trabalhados em "${m3Name}", promover memorização ativa entre pares e arquivar a produção no Portfólio do Aluno.` : actDesc,
      Objetivos_da_Atividade: isMomento4 ? `Revisar e consolidar os conceitos trabalhados em "${m3Name}", promover memorização ativa entre pares e arquivar a produção no Portfólio do Aluno.` : actDesc,
      Resumo: isMomento4
        ? `Revisão e sistematização da atividade "${m3Name}". O professor conduz roda de conversa e dinâmica em pares para fixação, registrando as aprendizagens no Portfólio do Aluno.`
        : `Atividade estruturada sob medida para o Momento ${params.moment} da aula ATIVA com foco na competência ${params.skill_code}.`,
      resumo: isMomento4
        ? `Revisão e sistematização da atividade "${m3Name}". O professor conduz roda de conversa e dinâmica em pares para fixação, registrando as aprendizagens no Portfólio do Aluno.`
        : `Atividade estruturada sob medida para o Momento ${params.moment} da aula ATIVA com foco na competência ${params.skill_code}.`,
      Preparação: isMomento4
        ? `Organizar as pastas e fichas do Portfólio do Aluno de cada estudante, disponibilizar post-its ou folhas de registro e preparar na lousa a pergunta disparadora sobre "${m3Name}".`
        : 'Organizar a sala em ilhas colaborativas ZDP, projetar pergunta disparadora e disponibilizar materiais manipuláveis.',
      preparacao: isMomento4
        ? `Organizar as pastas e fichas do Portfólio do Aluno de cada estudante, disponibilizar post-its ou folhas de registro e preparar na lousa a pergunta disparadora sobre "${m3Name}".`
        : 'Organizar a sala em ilhas colaborativas ZDP, projetar a pergunta disparadora e disponibilizar materiais manipuláveis.',
      'Descrição da Atividade': actDesc,
      descricao_atividade: actDesc,
      'Momento 1 da Atividade': isMomento4
        ? `Primeiro momento - Retomada Ativa (3-5 min): O professor reúne a turma e abre uma roda de conversa reflexiva relembrando a atividade "${m3Name}". Os alunos compartilham oralmente as estratégias e descobertas feitas no Laboratório.`
        : `Contextualização & Problematização (5-10 min): A mascote ${mascot} apresenta o desafio disparador conectando ${params.skill_code} ao cotidiano.`,
      momento_1_atividade: isMomento4
        ? `Primeiro momento - Retomada Ativa (3-5 min): O professor reúne a turma e abre uma roda de conversa reflexiva relembrando a atividade "${m3Name}". Os alunos compartilham oralmente as estratégias e descobertas feitas no Laboratório.`
        : `Contextualização & Problematização (5-10 min): A mascote ${mascot} apresenta o desafio disparador conectando ${params.skill_code} ao cotidiano.`,
      'Momento 2 da Atividade': isMomento4
        ? `Segundo momento - Dinâmica de Fixação e Memorização (6-8 min): Em duplas, os estudantes realizam a dinâmica "Escrever para o outro responder" ou elaboram um miniquiz com perguntas desafiadoras sobre os pontos-chave de "${m3Name}". O professor circula mediando os diálogos.`
        : `Investigação Prática Colaborativa (15-20 min): Alunos exploram o desafio prático em pequenos grupos com tutoria mediada e manipulação concreta.`,
      momento_2_atividade: isMomento4
        ? `Segundo momento - Dinâmica de Fixação e Memorização (6-8 min): Em duplas, os estudantes realizam a dinâmica "Escrever para o outro responder" ou elaboram um miniquiz com perguntas desafiadoras sobre os pontos-chave de "${m3Name}". O professor circula mediando os diálogos.`
        : `Investigação Prática Colaborativa (15-20 min): Alunos exploram o desafio prático em pequenos grupos com tutoria mediada e manipulação concreta.`,
      'Momento 3 da Atividade': isMomento4
        ? `Terceiro momento - Sistematização & Registro no Portfólio (4-6 min): Cada aluno elabora seu registro autoral (mapa conceitual ou síntese de aprendizado). O professor valida as produções de cada aluno trabalhadas em sala e registra a evidência formal no Portfólio do Aluno.`
        : `Síntese & Autoavaliação (5-10 min): Cada equipe registra sua evidência de aprendizagem no caderno de portfólio.`,
      momento_3_atividade: isMomento4
        ? `Terceiro momento - Sistematização & Registro no Portfólio (4-6 min): Cada aluno elabora seu registro autoral (mapa conceitual ou síntese de aprendizado). O professor valida as produções de cada aluno trabalhadas em sala e registra a evidência formal no Portfólio do Aluno.`
        : `Síntese & Autoavaliação (5-10 min): Cada equipe registra sua evidência de aprendizagem no caderno de portfólio.`,
      Materiais: isMomento4
        ? 'Caderno de Portfólio do Aluno, fichas de registro de aprendizagem, post-its, canetas/lápis coloridos, lousa da sala'
        : 'Cartões didáticos ilustrados ATIVA, Fichas de registro do aluno, Materiais manipuláveis',
      materials: isMomento4
        ? ['Caderno de Portfólio do Aluno', 'Fichas de registro de aprendizagem', 'Post-its', 'Canetas/lápis coloridos', 'Lousa da sala']
        : ['Cartões didáticos ilustrados ATIVA', 'Fichas de registro do aluno', 'Materiais manipuláveis'],
      Links: '',
      links: '',
      'Duração sugerida': targetDuration,
      Duracao_sugerida: targetDuration,
      duration_minutes: targetDuration,
      'Nível': (params.student_levels && params.student_levels[0]) || 'Desbravador',
      Nivel: (params.student_levels && params.student_levels[0]) || 'Desbravador',
      required_level: (params.student_levels && params.student_levels[0]) || 'Desbravador',
      'Quantidade de alunos': isMomento4 ? 'Turma inteira com partilha em duplas e registro individual no portfólio' : 'Pequenos grupos e duplas produtivas',
      Quantidade_de_alunos: isMomento4 ? 'Turma inteira com partilha em duplas e registro individual no portfólio' : 'Pequenos grupos e duplas produtivas',
      target_group_size: isMomento4 ? 'Turma inteira com partilha em duplas e registro individual no portfólio' : 'Pequenos grupos e duplas produtivas',
      Momento_alocado: params.moment,
      Trilha: params.track,
      track: params.track,
      Scaffolding: isMomento4
        ? `Apoio com pistas visuais e perguntas mediadoras para estudantes que tiveram dificuldade durante a atividade "${m3Name}".`
        : `Oferecer apoio visual e tutoria mediada entre pares para ${params.skill_code}.`,
      scaffolding: isMomento4
        ? `Apoio com pistas visuais e perguntas mediadoras para estudantes que tiveram dificuldade durante a atividade "${m3Name}".`
        : `Oferecer apoio visual e tutoria mediada entre pares para ${params.skill_code}.`,
      Challenge: isMomento4
        ? `Desafio aos alunos para formularem uma pergunta conceitual inédita ou criarem uma analogia prática sobre o tema investigado em "${m3Name}".`
        : `Desafio de ampliação autônoma e novo contexto para ${params.skill_code}.`,
      challenge: isMomento4
        ? `Desafio aos alunos para formularem uma pergunta conceitual inédita ou criarem uma analogia prática sobre o tema investigado em "${m3Name}".`
        : `Desafio de ampliação autônoma e novo contexto para ${params.skill_code}.`,
      Mascote: mascot,
      created_by_ai: true,
      articulated_skills: [params.skill_code],
    };

    return normalizeActivityItem(mockGenerated, this.competencyDictionaryMap);
  }

  /**
   * 1. Endpoint de Radar ZDP e Agrupamentos Produtivos (GET /api/classes/:classId/zdp-radar)
   * Usa obrigatoriamente authFetch para enviar Authorization: Bearer <token>.
   */
  async getClassZdpRadar(
    classId: string,
    track:
      | 'Leitura'
      | 'Escrita'
      | 'Redação'
      | 'Matemática'
      | 'Inglês'
      | 'Habilidades para a Vida'
      | KnowledgeTrack = 'Leitura'
  ): Promise<ZdpRadarResponse> {
    const cleanClassId = encodeURIComponent(String(classId || '').trim());
    const params = new URLSearchParams({ track: String(track || 'Leitura') });
    const res = await authFetch(`/api/classes/${cleanClassId}/zdp-radar?${params.toString()}`, {
      method: 'GET',
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        errData.error || `Falha ao carregar Radar ZDP da turma (HTTP ${res.status}).`
      );
    }

    return (await res.json()) as ZdpRadarResponse;
  }

  /**
   * 2. Endpoint de Adaptação ZDP para o Momento 3 (POST /api/ai/zdp-adapt)
   * Usa obrigatoriamente authFetch para enviar Authorization: Bearer <token>.
   */
  async adaptActivityZdpMoment3(payload: ZdpAdaptRequestPayload): Promise<ZdpAdaptResponse> {
    const res = await authFetch('/api/ai/zdp-adapt', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        errData.error || `Falha ao gerar adaptação ZDP do Momento 3 (HTTP ${res.status}).`
      );
    }

    return (await res.json()) as ZdpAdaptResponse;
  }

  /**
   * 3. Endpoint de Folha Imprimível A4 com Cache (POST /api/activities/:activityId/printable-sheet)
   * Usa obrigatoriamente authFetch para enviar Authorization: Bearer <token>.
   */
  async generatePrintableSheetA4(
    activityId: string,
    options?: {
      forceRegenerate?: boolean;
      track?: KnowledgeTrack | string;
      activity?: Partial<BancoDeRecursosAtividadeItem> | Record<string, any>;
    }
  ): Promise<PrintableSheetDocument> {
    const cleanActivityId = encodeURIComponent(String(activityId || '').trim());
    const query = options?.forceRegenerate ? '?forceRegenerate=true' : '';
    const res = await authFetch(`/api/activities/${cleanActivityId}/printable-sheet${query}`, {
      method: 'POST',
      body: JSON.stringify({
        forceRegenerate: Boolean(options?.forceRegenerate),
        track: options?.track,
        activity: options?.activity,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        errData.error || `Falha ao gerar Folha Imprimível A4 (HTTP ${res.status}).`
      );
    }

    return (await res.json()) as PrintableSheetDocument;
  }

  /**
   * 4. Endpoint de Check-in Formativo de Aula (POST /api/lesson-plans/:planId/checkin)
   * Usa obrigatoriamente authFetch para enviar Authorization: Bearer <token>.
   */
  async submitLessonCheckin(
    planId: string,
    payload: LessonCheckinPayload
  ): Promise<LessonCheckinResponse> {
    const cleanPlanId = encodeURIComponent(String(planId || '').trim());
    const res = await authFetch(`/api/lesson-plans/${cleanPlanId}/checkin`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        errData.error || `Falha ao registrar check-in formativo da aula (HTTP ${res.status}).`
      );
    }

    return (await res.json()) as LessonCheckinResponse;
  }
}

// =========================================================================
// TIPAGENS TYPESCRIPT E FUNÇÕES CLIENTE DOS 3 MOTORES PEDAGÓGICOS ZDP / A4
// =========================================================================

export type ZdpCellStatus = 'MASTERED' | 'ZDP_NEXT' | 'PENDING';

export type SupportedZdpRadarTrack =
  | 'Leitura'
  | 'Escrita'
  | 'Redação'
  | 'Matemática'
  | 'Inglês'
  | 'Habilidades para a Vida';

export type NormalizedGroupSizeEnum =
  | 'INDIVIDUAL'
  | 'DUPLA'
  | 'PEQUENOS_GRUPOS'
  | 'TURMA';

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
  groupSize: NormalizedGroupSizeEnum;
  durationMinutes: number;
  requiresPrintableSheet: boolean;
  objective: string;
  materials: string;
  matchScore: number;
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

export interface ZdpAdaptRequestPayload {
  activityId: string;
  targetSkills: string[];
  studentLevel: StudentLevel | string;
  groupSize: NormalizedGroupSizeEnum | string;
  ageRange: string;
  customNotes?: string;
}

export interface ZdpAdaptResponse {
  activityId: string;
  activityName: string;
  track: KnowledgeTrack;
  targetSkills: string[];
  studentLevel: StudentLevel;
  groupSize: NormalizedGroupSizeEnum;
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

export interface LessonCheckinPayload {
  presentStudentIds: string[];
  masteredByStudent: Record<string, string[]>;
  teacherObservation?: string;
  completedAt?: string;
}

export interface LessonCheckinStudentUpdate {
  studentId: string;
  studentName: string;
  newlyMasteredSkills: string[];
  masteredSkills: string[];
}

export interface LessonCheckinResponse {
  message: string;
  checkin: LessonPlanCheckinRecord;
  lessonPlan: LessonPlan;
  updatedStudents: LessonCheckinStudentUpdate[];
  auditLogId: string;
}

export const dataService = new DataService();

export async function getClassZdpRadar(
  classId: string,
  track: SupportedZdpRadarTrack | KnowledgeTrack = 'Leitura'
): Promise<ZdpRadarResponse> {
  return dataService.getClassZdpRadar(classId, track);
}

export async function adaptActivityZdpMoment3(
  payload: ZdpAdaptRequestPayload
): Promise<ZdpAdaptResponse> {
  return dataService.adaptActivityZdpMoment3(payload);
}

export async function generatePrintableSheetA4(
  activityId: string,
  options?: {
    forceRegenerate?: boolean;
    track?: KnowledgeTrack | string;
    activity?: Partial<BancoDeRecursosAtividadeItem> | Record<string, any>;
  }
): Promise<PrintableSheetDocument> {
  return dataService.generatePrintableSheetA4(activityId, options);
}

export async function submitLessonCheckin(
  planId: string,
  payload: LessonCheckinPayload
): Promise<LessonCheckinResponse> {
  return dataService.submitLessonCheckin(planId, payload);
}

