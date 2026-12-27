import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import type { MapaQuestion, MapaQuestionFormat, StudentLevel } from '../src/types/index.js';
import {
  MAPA_COMPETENCY_TREE,
  MAPA_EVALUATED_TRACK_IDS,
  type MapaEvaluatedTrack,
} from '../src/data/ativaMatrix.js';
import { ALL_COMPETENCY_ACTIVITIES } from '../src/data/allCompetencyBank.js';
import {
  MAPA_TRACK_FILES,
  resolveMapaQuestionFormat,
  validateMapaQuestionSchema,
} from '../server/mapaQuestionLoader.js';
import { isSafeInlineSvg, sanitizeInlineSvg } from '../src/utils/svgSanitizer.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const REPORTS_DIR = path.join(ROOT_DIR, 'reports');
const CACHE_PATH = path.join(REPORTS_DIR, '.audit-pedagogico-cache.json');
const REPORT_JSON_PATH = path.join(REPORTS_DIR, 'auditoria-pedagogica.json');
const REPORT_MD_PATH = path.join(REPORTS_DIR, 'auditoria-pedagogica.md');

const DEFAULT_GEMINI_MODEL = process.env.AUDIT_GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const BATCH_SIZE = 10;
const INTER_BATCH_DELAY_MS = 1200;
const MAX_RETRIES = 4;
const MEDIA_RECORDER_MAX_SECONDS = 15;

export type AuditStatus = 'APROVADA' | 'ALERTA' | 'CRITICA';
export type CriterionStatus = 'OK' | 'ALERTA' | 'CRITICA';
export type OptionalCriterionStatus = CriterionStatus | 'N/A';

interface DeterministicFinding {
  code: string;
  severity: 'ALERTA' | 'CRITICA';
  message: string;
  suggestion: string;
}

interface Layer1Result {
  status: AuditStatus;
  findings: DeterministicFinding[];
  metrics: {
    svgViewBox?: string | null;
    svgMinFontSize?: number | null;
    ttsEstimatedSeconds?: number | null;
    ttsWordCount?: number | null;
    antiGuessRatio?: number | null;
  };
}

interface Layer2Result {
  id: string;
  status: AuditStatus;
  criterios: {
    gabarito_unico: CriterionStatus;
    qualidade_distratores: CriterionStatus;
    alinhamento_competencia_idade: CriterionStatus;
    coerencia_visual_svg: OptionalCriterionStatus;
    viabilidade_audio_fala: OptionalCriterionStatus;
  };
  motivo: string;
  sugestao_correcao: string;
}

interface AuditedQuestionRecord {
  id: string;
  track: MapaEvaluatedTrack;
  competencyCode: string;
  competencyName: string;
  competencyDescription: string;
  bnccCode: string;
  level: StudentLevel;
  gradeLevel: string;
  format: MapaQuestionFormat;
  finalStatus: AuditStatus;
  layer1: Layer1Result;
  layer2: Layer2Result | null;
  combinedReason: string;
  combinedSuggestion: string;
}

interface CacheFile {
  model: string;
  schemaVersion: number;
  entries: Record<string, { hash: string; updatedAt: string; result: Layer2Result }>;
}

interface CliOptions {
  track: MapaEvaluatedTrack | null;
  onlySvg: boolean;
  limit: number | null;
  noCache: boolean;
  skipAi: boolean;
  model: string;
}

interface LoadedQuestion {
  track: MapaEvaluatedTrack;
  sourceFile: string;
  question: MapaQuestion;
  format: MapaQuestionFormat;
  hash: string;
  competency: {
    code: string;
    name: string;
    description: string;
    objective: string;
    level: StudentLevel;
    gradeLevel: string;
    cognitiveAxis: string;
    bnccCode: string;
  } | null;
}

const TRACK_ALIASES: Record<string, MapaEvaluatedTrack> = {
  leitura: 'Leitura',
  matematica: 'Matemática',
  escrita: 'Redação',
  redacao: 'Redação',
  ingles: 'Inglês',
};

const FORMAT_ORDER: readonly MapaQuestionFormat[] = [
  'multiple_choice',
  'visual_svg',
  'audio_listen',
  'speech_record',
];

const FORMAT_LABELS: Record<MapaQuestionFormat, string> = {
  multiple_choice: 'multiple_choice (Texto)',
  visual_svg: 'visual_svg (SVG Inline)',
  audio_listen: 'audio_listen (Áudio TTS)',
  speech_record: 'speech_record (Fala/IA)',
};

function stripAccents(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function parseCliArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    track: null,
    onlySvg: false,
    limit: null,
    noCache: false,
    skipAi: false,
    model: DEFAULT_GEMINI_MODEL,
  };

  for (const arg of argv) {
    if (arg.startsWith('--track=')) {
      const raw = stripAccents(arg.slice('--track='.length));
      const matched = TRACK_ALIASES[raw];
      if (!matched) {
        throw new Error(
          `Valor inválido para --track="${arg.slice('--track='.length)}". Use: leitura, matematica, escrita ou ingles.`
        );
      }
      opts.track = matched;
    } else if (arg === '--only-svg') {
      opts.onlySvg = true;
    } else if (arg.startsWith('--limit=')) {
      const n = Number.parseInt(arg.slice('--limit='.length), 10);
      if (!Number.isFinite(n) || n <= 0) {
        throw new Error(`Valor inválido para --limit="${arg.slice('--limit='.length)}". Informe um inteiro positivo.`);
      }
      opts.limit = n;
    } else if (arg.startsWith('--model=')) {
      const m = arg.slice('--model='.length).trim();
      if (!m) {
        throw new Error('Valor inválido para --model=. Informe o identificador do modelo Gemini.');
      }
      opts.model = m;
    } else if (arg === '--no-cache') {
      opts.noCache = true;
    } else if (arg === '--skip-ai') {
      opts.skipAi = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log(`
Uso: npm run audit:pedagogico -- [opções]

Opções:
  --track=leitura|matematica|escrita|ingles   Filtra uma trilha específica
  --only-svg                                  Audita apenas as questões visual_svg
  --limit=N                                   Limita a execução às primeiras N questões
  --model=<id>                                Modelo Gemini para a Camada 2 (padrão: ${DEFAULT_GEMINI_MODEL})
  --no-cache                                  Ignora o cache incremental da Camada 2
  --skip-ai                                   Executa apenas a Camada 1 determinística (sem Gemini)
`);
      process.exit(0);
    } else {
      throw new Error(`Argumento desconhecido: "${arg}". Use --help para ver as opções.`);
    }
  }

  return opts;
}

/**
 * Constrói índice oficial de competências preservando 100% a identidade exata de cada código
 * (ex.: MA07 !== MA7; sem remoção de zeros à esquerda).
 */
function buildOfficialCompetencyIndex(): Map<
  string,
  {
    code: string;
    track: MapaEvaluatedTrack;
    name: string;
    description: string;
    objective: string;
    level: StudentLevel;
    gradeLevel: string;
    cognitiveAxis: string;
    bnccCode: string;
  }
> {
  const activityByCode = new Map<string, { description: string; ageGroup: string }>();
  for (const act of ALL_COMPETENCY_ACTIVITIES) {
    if (act.skill_code && !activityByCode.has(act.skill_code)) {
      activityByCode.set(act.skill_code, {
        description: act.description || '',
        ageGroup: act.age_group || '',
      });
    }
  }

  const index = new Map<
    string,
    {
      code: string;
      track: MapaEvaluatedTrack;
      name: string;
      description: string;
      objective: string;
      level: StudentLevel;
      gradeLevel: string;
      cognitiveAxis: string;
      bnccCode: string;
    }
  >();

  for (const node of MAPA_COMPETENCY_TREE) {
    const activityMeta = activityByCode.get(node.code);
    // Chave exata: protege MA07 vs MA7
    index.set(node.code, {
      code: node.code,
      track: node.track as MapaEvaluatedTrack,
      name: node.name,
      description: activityMeta?.description || node.description,
      objective: node.objective || node.description,
      level: node.level,
      gradeLevel: node.grade_level || activityMeta?.ageGroup || '',
      cognitiveAxis: node.cognitiveAxis || '',
      bnccCode: node.cognitiveAxis ? `BNCC/ZDP • ${node.cognitiveAxis}` : 'BNCC/ZDP',
    });
  }

  // Verificação de segurança da colisão MA07 vs MA7
  const ma07 = index.get('MA07');
  const ma7 = index.get('MA7');
  if (!ma07 || !ma7 || ma07.description === ma7.description) {
    throw new Error('Falha de integridade: colisão protegida MA07 vs MA7 não está distinta no catálogo oficial.');
  }

  return index;
}

function loadQuestionsReadOnly(
  opts: CliOptions,
  compIndex: ReturnType<typeof buildOfficialCompetencyIndex>
): LoadedQuestion[] {
  const tracksToLoad: MapaEvaluatedTrack[] = opts.track
    ? [opts.track]
    : [...MAPA_EVALUATED_TRACK_IDS];

  const loaded: LoadedQuestion[] = [];

  for (const track of tracksToLoad) {
    const fileName = MAPA_TRACK_FILES[track];
    const filePath = path.join(ROOT_DIR, 'data', fileName);
    const rawContent = fs.readFileSync(filePath, 'utf-8');
    const parsed: unknown = JSON.parse(rawContent);
    if (!Array.isArray(parsed)) {
      throw new Error(`Formato inesperado em ${filePath}: esperado um array JSON.`);
    }

    for (const item of parsed as MapaQuestion[]) {
      const format = resolveMapaQuestionFormat(item);
      if (opts.onlySvg && format !== 'visual_svg') {
        continue;
      }

      const comp = compIndex.get(item.competencyCode) ?? null;
      const hash = crypto
        .createHash('sha256')
        .update(JSON.stringify(item))
        .digest('hex')
        .slice(0, 16);

      loaded.push({
        track,
        sourceFile: `data/${fileName}`,
        question: item,
        format,
        hash,
        competency: comp
          ? {
              code: comp.code,
              name: comp.name,
              description: comp.description,
              objective: comp.objective,
              level: comp.level,
              gradeLevel: comp.gradeLevel,
              cognitiveAxis: comp.cognitiveAxis,
              bnccCode: comp.bnccCode,
            }
          : null,
      });
    }
  }

  return opts.limit ? loaded.slice(0, opts.limit) : loaded;
}

// =============================================================================
// CAMADA 1 — AUDITORIA DETERMINÍSTICA LOCAL (CUSTO ZERO)
// =============================================================================

function countVectorTags(svg: string): Record<string, number> {
  const tags = ['svg', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'g'];
  const counts: Record<string, number> = {};
  for (const tag of tags) {
    const matches = svg.match(new RegExp(`<\\s*${tag}\\b`, 'gi'));
    counts[tag] = matches ? matches.length : 0;
  }
  return counts;
}

function parseSvgNumericAttr(svgOpenTag: string, attrName: 'width' | 'height'): number | null {
  const match = svgOpenTag.match(
    new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]+)"|'([^']+)'|([^\\s>]+))`, 'i')
  );
  if (!match) return null;
  const raw = (match[1] ?? match[2] ?? match[3] ?? '').trim();
  if (raw.endsWith('%')) return null;
  const numMatch = raw.match(/^([0-9]+(?:\.[0-9]+)?)(?:px)?$/i);
  if (!numMatch) return null;
  return Number.parseFloat(numMatch[1]);
}

function extractMinFontSize(svg: string): number | null {
  let minSize: number | null = null;
  const attrMatches = svg.matchAll(/\bfont-size\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi);
  for (const m of attrMatches) {
    const val = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    const num = Number.parseFloat(val);
    if (Number.isFinite(num) && (minSize === null || num < minSize)) {
      minSize = num;
    }
  }
  const styleMatches = svg.matchAll(/font-size\s*:\s*([0-9]+(?:\.[0-9]+)?)\s*(?:px|pt|em|rem)?/gi);
  for (const m of styleMatches) {
    const num = Number.parseFloat(m[1]);
    if (Number.isFinite(num) && (minSize === null || num < minSize)) {
      minSize = num;
    }
  }
  return minSize;
}

function detectTtsProblematicPatterns(text: string, expectedLang: 'pt-BR' | 'en-US'): string[] {
  const issues: string[] = [];

  if (/[\/\\|_\[\]{}<>*#~^]/.test(text)) {
    const found = Array.from(new Set(text.match(/[\/\\|_\[\]{}<>*#~^]/g) || [])).join(' ');
    issues.push(`símbolos inadequados para TTS (${found})`);
  }

  // Abreviações obscuras ou que costumam soar quebradas em sintetizadores
  const ptAbbrev = /\b(?:ex\.|obs\.|pág\.|págs\.|fig\.|etc\.|nº|n°|km\/h|m\/s|a\.C\.|d\.C\.|av\.|tel\.)/i;
  const enAbbrev = /\b(?:e\.g\.|i\.e\.|etc\.|vs\.|approx\.|dept\.|govt\.|km\/h|mph)\b/i;
  const abbrevMatches = text.match(expectedLang === 'en-US' ? enAbbrev : ptAbbrev);
  if (abbrevMatches) {
    issues.push(`abreviação potencialmente lida mal pelo TTS ("${abbrevMatches[0]}")`);
  }

  // Lacunas sublinhadas ou reticências longas no meio do texto falado
  if (/\.{4,}|_{2,}/.test(text)) {
    issues.push('sequência repetida de pontos ou sublinhados no texto TTS');
  }

  return issues;
}

function estimateSpeechDurationSeconds(text: string, level: StudentLevel): {
  wordCount: number;
  estimatedSeconds: number;
} {
  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  const wordCount = words.length;

  // Taxa de fala escolar conservadora (palavras por segundo) considerando pausa de leitura/pensamento
  const wordsPerSecondByLevel: Record<StudentLevel, number> = {
    Desbravador: 1.5,
    Mochileiro: 1.8,
    Navegador: 2.0,
    Mergulhador: 2.2,
    Alpinista: 2.4,
    Aviador: 2.6,
    Astronauta: 2.6,
  };
  const wps = wordsPerSecondByLevel[level] ?? 2.0;
  // Soma ~1.2s de margem inicial/final de acionamento do microfone
  const estimatedSeconds = Number((wordCount / wps + 1.2).toFixed(1));
  return { wordCount, estimatedSeconds };
}

function runLayer1Deterministic(item: LoadedQuestion): Layer1Result {
  const { question: q, format, track, competency } = item;
  const findings: DeterministicFinding[] = [];
  const metrics: Layer1Result['metrics'] = {};

  // 1. Validação estrutural básica + existência da competência na trilha
  const schemaCheck = validateMapaQuestionSchema(q);
  if (!schemaCheck.valid) {
    findings.push({
      code: 'SCHEMA_INVALIDO',
      severity: 'CRITICA',
      message: `Falha na validação de schema (${schemaCheck.reason || 'erro desconhecido'}).`,
      suggestion: 'Corrigir os campos obrigatórios do JSON conforme o schema multimodal do MAPA.',
    });
  }

  if (!competency) {
    findings.push({
      code: 'COMPETENCIA_INEXISTENTE',
      severity: 'CRITICA',
      message: `Código de competência "${q.competencyCode}" não encontrado no catálogo oficial do MAPA.`,
      suggestion: 'Vincular a questão a um código canônico válido em MAPA_COMPETENCY_TREE.',
    });
  }

  // 2. Auditoria específica de visual_svg
  if (format === 'visual_svg') {
    const rawSvg = typeof q.visualSvg === 'string' ? q.visualSvg.trim() : '';
    const svgOpenTagMatch = rawSvg.match(/<svg\b[^>]*>/i);
    const svgOpenTag = svgOpenTagMatch ? svgOpenTagMatch[0] : '';

    const viewBoxMatch = svgOpenTag.match(/\bviewBox\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
    const viewBoxRaw = (viewBoxMatch?.[1] ?? viewBoxMatch?.[2] ?? '').trim();
    const viewBoxParts = viewBoxRaw ? viewBoxRaw.split(/[\s,]+/).map(Number) : [];
    const hasValidViewBox =
      viewBoxParts.length === 4 &&
      viewBoxParts.every((n) => Number.isFinite(n)) &&
      viewBoxParts[2] > 0 &&
      viewBoxParts[3] > 0;
    metrics.svgViewBox = hasValidViewBox ? viewBoxRaw : null;

    if (!hasValidViewBox) {
      findings.push({
        code: 'SVG_SEM_VIEWBOX_VALIDO',
        severity: 'CRITICA',
        message: 'SVG não possui atributo viewBox válido (4 números com largura e altura positivas).',
        suggestion: 'Adicionar viewBox="0 0 L A" coerente com as coordenadas do desenho para escalar bem em telas mobile.',
      });
    }

    const fixedWidth = parseSvgNumericAttr(svgOpenTag, 'width');
    const fixedHeight = parseSvgNumericAttr(svgOpenTag, 'height');
    if (!hasValidViewBox && ((fixedWidth !== null && fixedWidth > 360) || (fixedHeight !== null && fixedHeight > 360))) {
      findings.push({
        code: 'SVG_QUEBRA_MOBILE',
        severity: 'CRITICA',
        message: `SVG possui width/height fixos > 360px (${fixedWidth ?? '-'}x${fixedHeight ?? '-'}) sem viewBox, podendo quebrar o layout mobile.`,
        suggestion: 'Definir viewBox adequado e evitar dimensões fixas maiores que 360px sem viewBox.',
      });
    } else if (hasValidViewBox && ((fixedWidth !== null && fixedWidth > 420) || (fixedHeight !== null && fixedHeight > 420))) {
      findings.push({
        code: 'SVG_DIMENSAO_FIXA_GRANDE',
        severity: 'ALERTA',
        message: `SVG declara width/height fixos elevados (${fixedWidth ?? '-'}x${fixedHeight ?? '-'}) além do viewBox.`,
        suggestion: 'Remover width/height fixos ou reduzi-los para <= 360px, deixando o container controlar o tamanho via viewBox.',
      });
    }

    // Teste no svgSanitizer.ts (detecção de alterações destrutivas)
    const safeCheck = isSafeInlineSvg(rawSvg);
    const sanitized = sanitizeInlineSvg(rawSvg);
    if (!safeCheck || sanitized.length === 0) {
      findings.push({
        code: 'SVG_REJEITADO_SANITIZER',
        severity: 'CRITICA',
        message: 'SVG falhou na verificação de segurança ou foi esvaziado por src/utils/svgSanitizer.ts.',
        suggestion: 'Remover tags/atributos bloqueados (<style>, scripts, eventos on*, href externo) e usar atributos SVG puros.',
      });
    } else {
      const rawCounts = countVectorTags(rawSvg);
      const sanCounts = countVectorTags(sanitized);
      const lostTags: string[] = [];
      for (const [tag, count] of Object.entries(rawCounts)) {
        if ((sanCounts[tag] ?? 0) < count) {
          lostTags.push(`${tag} (${count}->${sanCounts[tag] ?? 0})`);
        }
      }
      const hadStyleTag = /<\s*style\b/i.test(rawSvg);
      const normalizedRawLen = rawSvg.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim().length;
      const normalizedSanLen = sanitized.replace(/\s+/g, ' ').trim().length;
      const shrinkRatio = normalizedRawLen > 0 ? normalizedSanLen / normalizedRawLen : 1;

      if (lostTags.length > 0 || hadStyleTag || shrinkRatio < 0.92) {
        findings.push({
          code: 'SVG_ALTERACAO_DESTRUTIVA_SANITIZER',
          severity: lostTags.length > 0 || hadStyleTag ? 'CRITICA' : 'ALERTA',
          message: `svgSanitizer alterou o SVG de forma potencialmente destrutiva${
            lostTags.length > 0 ? ` (tags removidas: ${lostTags.join(', ')})` : ''
          }${hadStyleTag ? ' (bloco <style> removido)' : ''}${
            shrinkRatio < 0.92 ? ` (redução de ${Math.round((1 - shrinkRatio) * 100)}% no tamanho)` : ''
          }.`,
          suggestion: 'Reescrever estilos como atributos SVG inline diretos (fill, stroke, font-size) sem tags bloqueadas pelo sanitizador.',
        });
      }
    }

    // Legibilidade de texto no SVG (font-size < 10)
    const minFontSize = extractMinFontSize(rawSvg);
    metrics.svgMinFontSize = minFontSize;
    if (minFontSize !== null && minFontSize < 10) {
      findings.push({
        code: 'SVG_FONTE_ILEGIVEL',
        severity: minFontSize < 8 ? 'CRITICA' : 'ALERTA',
        message: `SVG contém texto com font-size=${minFontSize} (< 10), potencialmente ilegível em celulares e tablets escolares.`,
        suggestion: 'Aumentar font-size para no mínimo 11–14px e ajustar o viewBox se necessário.',
      });
    }
  }

  // 3. Auditoria específica de audio_listen e speech_record
  if (format === 'audio_listen' || format === 'speech_record') {
    const expectedLang: 'pt-BR' | 'en-US' = track === 'Inglês' ? 'en-US' : 'pt-BR';
    if (!q.audioLang) {
      findings.push({
        code: 'AUDIO_LANG_AUSENTE',
        severity: track === 'Inglês' ? 'CRITICA' : 'ALERTA',
        message: `Campo audioLang ausente em questão ${format} da trilha ${track} (esperado "${expectedLang}").`,
        suggestion: `Definir explicitamente "audioLang": "${expectedLang}".`,
      });
    } else if (q.audioLang !== expectedLang) {
      findings.push({
        code: 'AUDIO_LANG_INCOMPATIVEL',
        severity: 'CRITICA',
        message: `audioLang="${q.audioLang}" incompatível com a trilha ${track} (esperado "${expectedLang}").`,
        suggestion: `Corrigir "audioLang" para "${expectedLang}".`,
      });
    }

    const spokenText = format === 'audio_listen' ? q.audioText || '' : q.expectedSpeech || '';
    const ttsIssues = detectTtsProblematicPatterns(spokenText, expectedLang);
    if (ttsIssues.length > 0) {
      findings.push({
        code: 'TTS_SIMBOLOS_PROBLEMATICOS',
        severity: 'ALERTA',
        message: `Texto de áudio/fala contém ${ttsIssues.join('; ')}.`,
        suggestion: 'Escrever números, abreviações e pausas por extenso com pontuação natural para leitura clara no sintetizador/microfone.',
      });
    }

    if (format === 'speech_record') {
      const effectiveLevel: StudentLevel = competency?.level || q.level || 'Desbravador';
      const { wordCount, estimatedSeconds } = estimateSpeechDurationSeconds(spokenText, effectiveLevel);
      metrics.ttsWordCount = wordCount;
      metrics.ttsEstimatedSeconds = estimatedSeconds;

      if (estimatedSeconds > MEDIA_RECORDER_MAX_SECONDS) {
        findings.push({
          code: 'SPEECH_EXCEDE_15S',
          severity: 'CRITICA',
          message: `expectedSpeech possui ${wordCount} palavras (~${estimatedSeconds}s estimados para nível ${effectiveLevel}), excedendo o limite de ${MEDIA_RECORDER_MAX_SECONDS}s do MediaRecorder.`,
          suggestion: 'Encurtar a fala esperada para caber confortavelmente em 8–12 segundos de gravação escolar.',
        });
      } else if (estimatedSeconds > 12.5) {
        findings.push({
          code: 'SPEECH_PROXIMO_LIMITE_15S',
          severity: 'ALERTA',
          message: `expectedSpeech possui ${wordCount} palavras (~${estimatedSeconds}s estimados para nível ${effectiveLevel}), próximo do teto de ${MEDIA_RECORDER_MAX_SECONDS}s do MediaRecorder.`,
          suggestion: 'Considerar reduzir em ~20% a extensão da fala esperada para dar folga a pausas naturais do estudante.',
        });
      }
    }

    // Verificação anti-vazamento em audio_listen (transcrição literal no stem)
    if (format === 'audio_listen' && q.audioText) {
      const stemLower = q.stem.toLowerCase();
      const audioSentences = q.audioText
        .toLowerCase()
        .split(/[.!?]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 18);
      for (const sentence of audioSentences) {
        if (stemLower.includes(sentence)) {
          findings.push({
            code: 'AUDIO_VAZAMENTO_STEM',
            severity: 'CRITICA',
            message: `Trecho literal do audioText ("${sentence.slice(0, 60)}...") aparece transcrito no enunciado (stem).`,
            suggestion: 'Remover a transcrição do stem para garantir que a questão avalie efetivamente a escuta.',
          });
          break;
        }
      }
    }
  }

  // 4. Anti-chute estrutural em multiple_choice (alternativa correta > 2x a média dos distratores)
  if (
    format === 'multiple_choice' &&
    Array.isArray(q.options) &&
    q.options.length >= 2 &&
    typeof q.correctIndex === 'number' &&
    q.correctIndex >= 0 &&
    q.correctIndex < q.options.length
  ) {
    const correctLen = q.options[q.correctIndex].trim().length;
    const distractorLens = q.options
      .filter((_, idx) => idx !== q.correctIndex)
      .map((opt) => opt.trim().length);
    const avgDistractorLen =
      distractorLens.reduce((acc, len) => acc + len, 0) / Math.max(1, distractorLens.length);

    if (avgDistractorLen > 0) {
      const ratio = Number((correctLen / avgDistractorLen).toFixed(2));
      metrics.antiGuessRatio = ratio;
      if (correctLen > 2 * avgDistractorLen) {
        findings.push({
          code: 'ANTI_CHUTE_ALTERNATIVA_LONGA',
          severity: 'ALERTA',
          message: `Alternativa correta tem ${correctLen} caracteres vs. média de ${avgDistractorLen.toFixed(1)} nos distratores (${ratio}x > 2.0x), facilitando chute por extensão.`,
          suggestion: 'Equilibrar a extensão sintática entre o gabarito e os distratores sem perder clareza pedagógica.',
        });
      }
    }
  }

  const status: AuditStatus = findings.some((f) => f.severity === 'CRITICA')
    ? 'CRITICA'
    : findings.some((f) => f.severity === 'ALERTA')
    ? 'ALERTA'
    : 'APROVADA';

  return { status, findings, metrics };
}

// =============================================================================
// CAMADA 2 — AUDITORIA PEDAGÓGICA VIA GEMINI 2.5 FLASH (STRUCTURED OUTPUT)
// =============================================================================

const LAYER2_SYSTEM_INSTRUCTION = `Você é um auditor pedagógico e especialista psicométrico em BNCC, Zona de Desenvolvimento Proximal (ZDP) e avaliações adaptativas escolares (plataforma ATIIVA).
Sua função é auditar rigorosamente lotes de questões do MAPA (Leitura, Matemática, Redação e Inglês) nos formatos multiple_choice, visual_svg, audio_listen e speech_record.

Avalie cada questão segundo 5 critérios objetivos:
1) gabarito_unico: existe exatamente 1 resposta correta inequívoca? Sinalize CRITICA se houver erro matemático, gramatical, factual, gabarito trocado, gabarito duplo ou ambiguidade real.
2) qualidade_distratores: os distratores representam erros cognitivos plausíveis para a ZDP (sem pegadinhas injustas nem absurdos óbvios)? Para speech_record sem alternativas, retorne OK.
3) alinhamento_competencia_idade: a questão avalia exatamente a competência oficial fornecida e respeita a faixa etária/nível? ATENÇÃO ESPECIAL à colisão protegida: MA07 exige reta numérica de 0 a 20; MA7 exige reta numérica até 100.
4) coerencia_visual_svg: APENAS para format="visual_svg" (nos demais, retorne "N/A"). Leia atentamente o código SVG fornecido (coordenadas, quantidades, rótulos, frações pintadas, posição de ponto na reta numérica, ângulos, gráficos, tabelas) e confirme se o desenho corresponde EXATAMENTE ao enunciado e ao gabarito. Qualquer divergência visual entre SVG e enunciado/gabarito é CRITICA.
5) viabilidade_audio_fala: APENAS para format="audio_listen" ou "speech_record" (nos demais, retorne "N/A"). Verifique se é viável em sala de aula, se audioText não vaza no stem, se o idioma é coerente e se expectedSpeech + speechRubric são claros e realizáveis em até 15s.

Regras de classificação (status):
- CRITICA: erro de gabarito, gabarito duplo, contradição no SVG, desalinhamento grave de competência (ex.: MA07 usando números > 20), ou inviabilidade prática severa.
- ALERTA: questão funcional, mas com melhoria recomendável (distrator fraco, enunciado ligeiramente verboso, pequena imprecisão visual/editorial ou fala longa).
- APROVADA: todos os critérios aplicáveis estão OK, sem falhas relevantes.

Seja rigoroso, porém justo: não invente problemas inexistentes em questões corretas. Retorne TODOS os IDs do lote exatamente como recebidos, em português claro e conciso.`;

const LAYER2_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          status: { type: 'string', enum: ['APROVADA', 'ALERTA', 'CRITICA'] },
          criterios: {
            type: 'object',
            properties: {
              gabarito_unico: { type: 'string', enum: ['OK', 'ALERTA', 'CRITICA'] },
              qualidade_distratores: { type: 'string', enum: ['OK', 'ALERTA', 'CRITICA'] },
              alinhamento_competencia_idade: { type: 'string', enum: ['OK', 'ALERTA', 'CRITICA'] },
              coerencia_visual_svg: { type: 'string', enum: ['OK', 'ALERTA', 'CRITICA', 'N/A'] },
              viabilidade_audio_fala: { type: 'string', enum: ['OK', 'ALERTA', 'CRITICA', 'N/A'] },
            },
            required: [
              'gabarito_unico',
              'qualidade_distratores',
              'alinhamento_competencia_idade',
              'coerencia_visual_svg',
              'viabilidade_audio_fala',
            ],
          },
          motivo: { type: 'string' },
          sugestao_correcao: { type: 'string' },
        },
        required: ['id', 'status', 'criterios', 'motivo', 'sugestao_correcao'],
      },
    },
  },
  required: ['results'],
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadCache(noCache: boolean, modelName: string): CacheFile {
  if (noCache || !fs.existsSync(CACHE_PATH)) {
    return { model: modelName, schemaVersion: 1, entries: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf-8')) as CacheFile;
    if (parsed && parsed.schemaVersion === 1 && parsed.entries) {
      return parsed;
    }
  } catch {
    // Recria cache limpo se corrompido
  }
  return { model: modelName, schemaVersion: 1, entries: {} };
}

function saveCache(cache: CacheFile): void {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2), 'utf-8');
}

function extractInteractionText(interaction: any): string {
  if (typeof interaction?.output_text === 'string' && interaction.output_text.trim().length > 0) {
    return interaction.output_text.trim();
  }
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  return steps
    .flatMap((step: any) =>
      step?.type === 'model_output' && Array.isArray(step?.content) ? step.content : []
    )
    .filter(
      (part: any): part is { type: 'text'; text: string } =>
        part?.type === 'text' && typeof part?.text === 'string'
    )
    .map((part: { type: 'text'; text: string }) => part.text)
    .join('')
    .trim();
}

function stripMarkdownCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

async function auditBatchWithGemini(
  ai: GoogleGenAI,
  batch: LoadedQuestion[],
  modelRef: { activeModel: string }
): Promise<Map<string, Layer2Result>> {
  const payload = batch.map((entry) => {
    const q = entry.question;
    return {
      id: q.id,
      track: entry.track,
      format: entry.format,
      competencyCode: q.competencyCode,
      competencyOfficial: entry.competency
        ? {
            name: entry.competency.name,
            description: entry.competency.description,
            level: entry.competency.level,
            gradeLevel: entry.competency.gradeLevel,
            bnccCode: entry.competency.bnccCode,
          }
        : null,
      stem: q.stem,
      options: q.options ?? [],
      correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : null,
      correctOptionText:
        Array.isArray(q.options) && typeof q.correctIndex === 'number'
          ? q.options[q.correctIndex] ?? null
          : null,
      explanation: q.explanation,
      visualSvg: entry.format === 'visual_svg' ? q.visualSvg ?? null : undefined,
      audioText: entry.format === 'audio_listen' ? q.audioText ?? null : undefined,
      audioLang: q.audioLang ?? undefined,
      expectedSpeech: entry.format === 'speech_record' ? q.expectedSpeech ?? null : undefined,
      speechRubric: entry.format === 'speech_record' ? q.speechRubric ?? null : undefined,
    };
  });

  const userPrompt = `Audite este lote de ${batch.length} questões do MAPA e retorne um JSON estrito com o campo "results" contendo exatamente ${batch.length} itens (um para cada ID abaixo):\n\n${JSON.stringify(payload, null, 2)}`;

  let lastError: unknown = null;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: modelRef.activeModel,
        store: false,
        system_instruction: LAYER2_SYSTEM_INSTRUCTION,
        input: userPrompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: LAYER2_RESPONSE_SCHEMA,
        },
        generation_config: {
          max_output_tokens: 8192,
        },
      });

      const rawText = stripMarkdownCodeFences(extractInteractionText(interaction));
      if (!rawText) {
        throw new Error('Resposta vazia retornada pela API Gemini.');
      }

      const parsed = JSON.parse(rawText) as { results?: Layer2Result[] };
      if (!parsed || !Array.isArray(parsed.results)) {
        throw new Error('JSON retornado não contém array "results".');
      }

      const byId = new Map<string, Layer2Result>();
      for (const item of parsed.results) {
        if (item && typeof item.id === 'string') {
          byId.set(item.id, item);
        }
      }

      const missingIds = batch.filter((b) => !byId.has(b.question.id)).map((b) => b.question.id);
      if (missingIds.length > 0) {
        throw new Error(`Lote incompleto retornado pelo Gemini (IDs ausentes: ${missingIds.join(', ')}).`);
      }

      return byId;
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);

      // Se a chave atual retornar 404 para gemini-2.5-flash, alterna automaticamente para gemini-3.5-flash-lite
      if (
        /404|NOT_FOUND|no longer available/i.test(errMsg) &&
        modelRef.activeModel !== FALLBACK_GEMINI_MODEL
      ) {
        console.warn(
          `[Camada 2] Modelo "${modelRef.activeModel}" indisponível para esta chave (404). Alternando automaticamente para "${FALLBACK_GEMINI_MODEL}"...`
        );
        modelRef.activeModel = FALLBACK_GEMINI_MODEL;
        continue;
      }

      if (attempt < MAX_RETRIES) {
        const backoffMs = 2000 * Math.pow(2, attempt - 1);
        console.warn(
          `[Camada 2] Tentativa ${attempt}/${MAX_RETRIES} falhou (${errMsg.slice(0, 140)}). Aguardando ${backoffMs}ms...`
        );
        await sleep(backoffMs);
      }
    }
  }

  throw new Error(
    `Falha ao auditar lote após ${MAX_RETRIES} tentativas: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`
  );
}

// =============================================================================
// CONSOLIDAÇÃO E GERAÇÃO DOS RELATÓRIOS (MD + JSON)
// =============================================================================

function combineStatus(s1: AuditStatus, s2: AuditStatus | null): AuditStatus {
  if (s1 === 'CRITICA' || s2 === 'CRITICA') return 'CRITICA';
  if (s1 === 'ALERTA' || s2 === 'ALERTA') return 'ALERTA';
  return 'APROVADA';
}

function buildCountsTable<K extends string>(
  keys: readonly K[],
  records: AuditedQuestionRecord[],
  keyFn: (r: AuditedQuestionRecord) => K
): Record<K, { APROVADA: number; ALERTA: number; CRITICA: number; total: number }> {
  const out = {} as Record<K, { APROVADA: number; ALERTA: number; CRITICA: number; total: number }>;
  for (const k of keys) {
    out[k] = { APROVADA: 0, ALERTA: 0, CRITICA: 0, total: 0 };
  }
  for (const r of records) {
    const k = keyFn(r);
    if (!out[k]) {
      out[k] = { APROVADA: 0, ALERTA: 0, CRITICA: 0, total: 0 };
    }
    out[k][r.finalStatus]++;
    out[k].total++;
  }
  return out;
}

function generateMarkdownReport(params: {
  generatedAt: string;
  opts: CliOptions;
  records: AuditedQuestionRecord[];
  byTrack: Record<MapaEvaluatedTrack, { APROVADA: number; ALERTA: number; CRITICA: number; total: number }>;
  byFormat: Record<MapaQuestionFormat, { APROVADA: number; ALERTA: number; CRITICA: number; total: number }>;
  layer2Executed: boolean;
  effectiveModel: string | null;
  cacheHits: number;
}): string {
  const { generatedAt, opts, records, byTrack, byFormat, layer2Executed, effectiveModel, cacheHits } = params;

  const totals = {
    APROVADA: records.filter((r) => r.finalStatus === 'APROVADA').length,
    ALERTA: records.filter((r) => r.finalStatus === 'ALERTA').length,
    CRITICA: records.filter((r) => r.finalStatus === 'CRITICA').length,
    total: records.length,
  };

  const layer1CodeCounts = new Map<string, number>();
  for (const r of records) {
    for (const f of r.layer1.findings) {
      layer1CodeCounts.set(f.code, (layer1CodeCounts.get(f.code) || 0) + 1);
    }
  }

  const lines: string[] = [];
  lines.push('# Auditoria Pedagógica e Técnica — Banco MAPA (ATIIVA)');
  lines.push('');
  lines.push(`- **Data/Hora:** ${generatedAt}`);
  lines.push(`- **Escopo:** ${opts.track ?? 'Todas as 4 trilhas'}${opts.onlySvg ? ' | Somente visual_svg' : ''}${opts.limit ? ` | Limite: ${opts.limit}` : ''}`);
  lines.push(`- **Questões auditadas:** ${totals.total}`);
  lines.push(`- **Camada 2 (IA):** ${layer2Executed ? `Executada via \`${effectiveModel}\` (cache reutilizado: ${cacheHits})` : 'Ignorada (--skip-ai)'}`);
  lines.push(`- **Resumo Global:** **${totals.APROVADA}** APROVADA | **${totals.ALERTA}** ALERTA | **${totals.CRITICA}** CRITICA`);
  lines.push('');

  lines.push('## 1. Resumo Executivo por Trilha');
  lines.push('');
  lines.push('| Trilha | APROVADA | ALERTA | CRITICA | Total | % Aprovadas |');
  lines.push('|---|---:|---:|---:|---:|---:|');
  for (const track of MAPA_EVALUATED_TRACK_IDS) {
    const row = byTrack[track];
    if (!row || row.total === 0) continue;
    const pct = ((row.APROVADA / row.total) * 100).toFixed(1);
    lines.push(`| ${track} | ${row.APROVADA} | ${row.ALERTA} | ${row.CRITICA} | ${row.total} | ${pct}% |`);
  }
  const totalPct = totals.total > 0 ? ((totals.APROVADA / totals.total) * 100).toFixed(1) : '0.0';
  lines.push(`| **TOTAL** | **${totals.APROVADA}** | **${totals.ALERTA}** | **${totals.CRITICA}** | **${totals.total}** | **${totalPct}%** |`);
  lines.push('');

  lines.push('## 2. Resumo Executivo por Formato Multimodal');
  lines.push('');
  lines.push('| Formato | APROVADA | ALERTA | CRITICA | Total | % Aprovadas |');
  lines.push('|---|---:|---:|---:|---:|---:|');
  for (const fmt of FORMAT_ORDER) {
    const row = byFormat[fmt];
    if (!row || row.total === 0) continue;
    const pct = ((row.APROVADA / row.total) * 100).toFixed(1);
    lines.push(`| ${FORMAT_LABELS[fmt]} | ${row.APROVADA} | ${row.ALERTA} | ${row.CRITICA} | ${row.total} | ${pct}% |`);
  }
  lines.push(`| **TOTAL** | **${totals.APROVADA}** | **${totals.ALERTA}** | **${totals.CRITICA}** | **${totals.total}** | **${totalPct}%** |`);
  lines.push('');

  lines.push('## 3. Achados Determinísticos (Camada 1 — Custo Zero)');
  lines.push('');
  if (layer1CodeCounts.size === 0) {
    lines.push('Nenhum achado determinístico registrado nas questões auditadas.');
  } else {
    lines.push('| Código da Regra | Ocorrências |');
    lines.push('|---|---:|');
    for (const [code, count] of [...layer1CodeCounts.entries()].sort((a, b) => b[1] - a[1])) {
      lines.push(`| \`${code}\` | ${count} |`);
    }
  }
  lines.push('');

  const criticas = records.filter((r) => r.finalStatus === 'CRITICA');
  const alertas = records.filter((r) => r.finalStatus === 'ALERTA');

  lines.push(`## 4. Questões CRÍTICAS (${criticas.length})`);
  lines.push('');
  if (criticas.length === 0) {
    lines.push('Nenhuma questão classificada como `CRITICA`.');
    lines.push('');
  } else {
    for (const r of criticas) {
      lines.push(`### \`${r.id}\` — ${r.track} | ${r.competencyCode} (${r.level}) | \`${r.format}\``);
      lines.push(`- **Competência:** ${r.competencyCode} — ${r.competencyDescription} (${r.bnccCode})`);
      lines.push(`- **Classificação:** \`CRITICA\` (Camada 1: \`${r.layer1.status}\`${r.layer2 ? ` | Camada 2: \`${r.layer2.status}\`` : ''})`);
      lines.push(`- **Motivo objetivo:** ${r.combinedReason}`);
      lines.push(`- **Sugestão de correção:** ${r.combinedSuggestion}`);
      lines.push('');
    }
  }

  lines.push(`## 5. Questões em ALERTA (${alertas.length})`);
  lines.push('');
  if (alertas.length === 0) {
    lines.push('Nenhuma questão classificada como `ALERTA`.');
    lines.push('');
  } else {
    for (const r of alertas) {
      lines.push(`### \`${r.id}\` — ${r.track} | ${r.competencyCode} (${r.level}) | \`${r.format}\``);
      lines.push(`- **Competência:** ${r.competencyCode} — ${r.competencyDescription} (${r.bnccCode})`);
      lines.push(`- **Classificação:** \`ALERTA\` (Camada 1: \`${r.layer1.status}\`${r.layer2 ? ` | Camada 2: \`${r.layer2.status}\`` : ''})`);
      lines.push(`- **Motivo objetivo:** ${r.combinedReason}`);
      lines.push(`- **Sugestão de correção:** ${r.combinedSuggestion}`);
      lines.push('');
    }
  }

  return lines.join('\n');
}

async function main(): Promise<void> {
  const opts = parseCliArgs(process.argv.slice(2));
  const compIndex = buildOfficialCompetencyIndex();
  const loaded = loadQuestionsReadOnly(opts, compIndex);

  console.log('=========================================================================');
  console.log('  AUDITORIA PEDAGÓGICA E TÉCNICA — MAPA ATIIVA (SOMENTE LEITURA)');
  console.log('=========================================================================');
  console.log(
    `Escopo: ${opts.track ?? 'Todas as 4 trilhas'}${opts.onlySvg ? ' | --only-svg' : ''}${
      opts.limit ? ` | --limit=${opts.limit}` : ''
    } | Questões carregadas: ${loaded.length}`
  );

  // CAMADA 1: Determinística local em todas as questões filtradas
  const layer1ById = new Map<string, Layer1Result>();
  let l1Crit = 0;
  let l1Alert = 0;
  for (const entry of loaded) {
    const res = runLayer1Deterministic(entry);
    layer1ById.set(entry.question.id, res);
    if (res.status === 'CRITICA') l1Crit++;
    else if (res.status === 'ALERTA') l1Alert++;
  }
  console.log(
    `[Camada 1] Concluída (${loaded.length} questões): ${loaded.length - l1Crit - l1Alert} APROVADA | ${l1Alert} ALERTA | ${l1Crit} CRITICA`
  );

  // CAMADA 2: Auditoria pedagógica via Gemini em lotes de 10 com cache incremental
  const layer2ById = new Map<string, Layer2Result>();
  let cacheHits = 0;
  let layer2Executed = false;
  const modelRef = { activeModel: opts.model };

  if (!opts.skipAi) {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      throw new Error(
        'Variável de ambiente GEMINI_API_KEY não encontrada. Configure GEMINI_API_KEY para rodar a Camada 2 ou use --skip-ai para executar apenas a Camada 1 determinística.'
      );
    }

    layer2Executed = true;
    const cache = loadCache(opts.noCache, modelRef.activeModel);
    const pending: LoadedQuestion[] = [];

    for (const entry of loaded) {
      const cached = cache.entries[entry.question.id];
      if (cached && cached.hash === entry.hash) {
        layer2ById.set(entry.question.id, cached.result);
        cacheHits++;
      } else {
        pending.push(entry);
      }
    }

    console.log(
      `[Camada 2] Modelo: ${modelRef.activeModel} | Cache hits: ${cacheHits} | Pendentes: ${pending.length} (lotes de ${BATCH_SIZE})`
    );

    if (pending.length > 0) {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const totalBatches = Math.ceil(pending.length / BATCH_SIZE);
      for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
        const start = batchIdx * BATCH_SIZE;
        const batch = pending.slice(start, start + BATCH_SIZE);
        console.log(
          `[Camada 2] Processando lote ${batchIdx + 1}/${totalBatches} (${batch.length} questões: ${batch[0].question.id} .. ${batch[batch.length - 1].question.id})...`
        );

        const batchResults = await auditBatchWithGemini(ai, batch, modelRef);
        const nowIso = new Date().toISOString();
        cache.model = modelRef.activeModel;

        for (const entry of batch) {
          const result = batchResults.get(entry.question.id)!;
          layer2ById.set(entry.question.id, result);
          cache.entries[entry.question.id] = {
            hash: entry.hash,
            updatedAt: nowIso,
            result,
          };
        }

        // Salva progresso incremental após cada lote para retomada segura
        saveCache(cache);

        if (batchIdx < totalBatches - 1) {
          await sleep(INTER_BATCH_DELAY_MS);
        }
      }
    }
  } else {
    console.log('[Camada 2] Ignorada por --skip-ai.');
  }

  // Consolida resultados finais
  const records: AuditedQuestionRecord[] = loaded.map((entry) => {
    const q = entry.question;
    const l1 = layer1ById.get(q.id)!;
    const l2 = layer2ById.get(q.id) ?? null;
    const finalStatus = combineStatus(l1.status, l2 ? l2.status : null);

    const reasons: string[] = [];
    const suggestions: string[] = [];

    for (const f of l1.findings) {
      reasons.push(`[Camada 1 / ${f.code}] ${f.message}`);
      suggestions.push(`[Camada 1] ${f.suggestion}`);
    }
    if (l2 && l2.status !== 'APROVADA') {
      reasons.push(`[Camada 2 / Gemini] ${l2.motivo}`);
      if (l2.sugestao_correcao && l2.sugestao_correcao.trim().length > 0) {
        suggestions.push(`[Camada 2] ${l2.sugestao_correcao}`);
      }
    }

    return {
      id: q.id,
      track: entry.track,
      competencyCode: q.competencyCode,
      competencyName: entry.competency?.name || q.competencyCode,
      competencyDescription: entry.competency?.description || 'Descrição indisponível',
      bnccCode: entry.competency?.bnccCode || 'BNCC',
      level: entry.competency?.level || q.level || 'Desbravador',
      gradeLevel: entry.competency?.gradeLevel || '',
      format: entry.format,
      finalStatus,
      layer1: l1,
      layer2: l2,
      combinedReason: reasons.length > 0 ? reasons.join(' | ') : 'Sem apontamentos.',
      combinedSuggestion: suggestions.length > 0 ? suggestions.join(' | ') : 'Nenhuma alteração necessária.',
    };
  });

  const byTrack = buildCountsTable(MAPA_EVALUATED_TRACK_IDS, records, (r) => r.track);
  const byFormat = buildCountsTable(FORMAT_ORDER, records, (r) => r.format);
  const generatedAt = new Date().toISOString();

  const jsonPayload = {
    generatedAt,
    model: layer2Executed ? modelRef.activeModel : null,
    options: opts,
    summary: {
      total: records.length,
      APROVADA: records.filter((r) => r.finalStatus === 'APROVADA').length,
      ALERTA: records.filter((r) => r.finalStatus === 'ALERTA').length,
      CRITICA: records.filter((r) => r.finalStatus === 'CRITICA').length,
      byTrack,
      byFormat,
    },
    records,
  };

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.writeFileSync(REPORT_JSON_PATH, JSON.stringify(jsonPayload, null, 2) + '\n', 'utf-8');

  const mdContent = generateMarkdownReport({
    generatedAt,
    opts,
    records,
    byTrack,
    byFormat,
    layer2Executed,
    effectiveModel: layer2Executed ? modelRef.activeModel : null,
    cacheHits,
  });
  fs.writeFileSync(REPORT_MD_PATH, mdContent, 'utf-8');

  console.log('-------------------------------------------------------------------------');
  console.log(
    `RESULTADO FINAL (${records.length} questões): ${jsonPayload.summary.APROVADA} APROVADA | ${jsonPayload.summary.ALERTA} ALERTA | ${jsonPayload.summary.CRITICA} CRITICA`
  );
  console.log(`Relatório Markdown: ${path.relative(ROOT_DIR, REPORT_MD_PATH)}`);
  console.log(`Relatório JSON:     ${path.relative(ROOT_DIR, REPORT_JSON_PATH)}`);
  console.log('=========================================================================');
}

main().catch((err) => {
  console.error('[audit:pedagogico] Erro fatal:', err instanceof Error ? err.message : err);
  process.exit(1);
});
