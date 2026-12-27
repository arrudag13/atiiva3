import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AdaptiveQuestion,
  KnowledgeTrack,
  MapaAudioLang,
  MapaQuestion,
  MapaQuestionFormat,
} from '../src/types/index.js';
import {
  isMapaEvaluatedTrack,
  type MapaEvaluatedTrack,
} from '../src/data/ativaMatrix.js';
import {
  type ModularMapaQuestion,
  modularToAdaptiveQuestion,
  registerModularQuestionBank,
} from '../src/data/allCompetencyBank.js';
import { isSafeInlineSvg, sanitizeInlineSvg } from '../src/utils/svgSanitizer.js';

export type { MapaEvaluatedTrack, MapaQuestion, MapaQuestionFormat, MapaAudioLang };

export const VALID_MAPA_QUESTION_FORMATS: readonly MapaQuestionFormat[] = [
  'multiple_choice',
  'visual_svg',
  'audio_listen',
  'speech_record',
] as const;

export const VALID_MAPA_AUDIO_LANGS: readonly MapaAudioLang[] = ['pt-BR', 'en-US'] as const;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const MAPA_TRACK_FILES: Record<MapaEvaluatedTrack, string> = {
  Leitura: 'mapa_questoes_leitura.json',
  Matemática: 'mapa_questoes_matematica.json',
  Redação: 'mapa_questoes_escrita.json',
  Inglês: 'mapa_questoes_ingles.json',
};

let cachedModularByTrack: Map<MapaEvaluatedTrack, ModularMapaQuestion[]> | null = null;
let cachedAdaptiveAll: AdaptiveQuestion[] | null = null;
let isRegisteredInBank = false;

/**
 * Resolve o formato efetivo de uma questão do MAPA mantendo 100% de compatibilidade
 * retroativa: questões sem o campo `format` assumem 'multiple_choice'.
 */
export function resolveMapaQuestionFormat(item: { format?: unknown } | null | undefined): MapaQuestionFormat {
  if (
    item &&
    typeof item.format === 'string' &&
    (VALID_MAPA_QUESTION_FORMATS as readonly string[]).includes(item.format)
  ) {
    return item.format as MapaQuestionFormat;
  }
  return 'multiple_choice';
}

/**
 * Valida a integridade estrutural e multimodal de uma questão do MAPA.
 */
export function validateMapaQuestionSchema(item: any): {
  valid: boolean;
  format: MapaQuestionFormat;
  reason?: string;
} {
  if (!item || typeof item !== 'object') {
    return { valid: false, format: 'multiple_choice', reason: 'item_not_object' };
  }

  if (
    item.format !== undefined &&
    (typeof item.format !== 'string' ||
      !(VALID_MAPA_QUESTION_FORMATS as readonly string[]).includes(item.format))
  ) {
    return { valid: false, format: 'multiple_choice', reason: 'invalid_format' };
  }

  const format = resolveMapaQuestionFormat(item);

  if (typeof item.id !== 'string' || item.id.trim().length === 0) {
    return { valid: false, format, reason: 'missing_id' };
  }
  if (typeof item.competencyCode !== 'string' || item.competencyCode.trim().length === 0) {
    return { valid: false, format, reason: 'missing_competency_code' };
  }
  if (typeof item.stem !== 'string' || item.stem.trim().length === 0) {
    return { valid: false, format, reason: 'missing_stem' };
  }
  if (typeof item.explanation !== 'string') {
    return { valid: false, format, reason: 'missing_explanation' };
  }

  if (format === 'speech_record') {
    if (typeof item.expectedSpeech !== 'string' || item.expectedSpeech.trim().length === 0) {
      return { valid: false, format, reason: 'missing_expected_speech' };
    }
    if (
      item.speechRubric !== undefined &&
      (typeof item.speechRubric !== 'string' || item.speechRubric.trim().length === 0)
    ) {
      return { valid: false, format, reason: 'invalid_speech_rubric' };
    }
    if (
      item.audioLang !== undefined &&
      !(VALID_MAPA_AUDIO_LANGS as readonly string[]).includes(item.audioLang)
    ) {
      return { valid: false, format, reason: 'invalid_audio_lang' };
    }
    if (item.options !== undefined) {
      if (!Array.isArray(item.options)) {
        return { valid: false, format, reason: 'invalid_options_array' };
      }
      if (
        item.options.length > 0 &&
        (typeof item.correctIndex !== 'number' ||
          item.correctIndex < 0 ||
          item.correctIndex >= item.options.length)
      ) {
        return { valid: false, format, reason: 'invalid_correct_index' };
      }
    }
    return { valid: true, format };
  }

  // Formatos baseados em alternativas: multiple_choice, visual_svg, audio_listen
  if (!Array.isArray(item.options) || item.options.length < 2) {
    return { valid: false, format, reason: 'insufficient_options' };
  }
  if (
    typeof item.correctIndex !== 'number' ||
    item.correctIndex < 0 ||
    item.correctIndex >= item.options.length
  ) {
    return { valid: false, format, reason: 'invalid_correct_index' };
  }

  if (format === 'visual_svg') {
    if (typeof item.visualSvg !== 'string' || !isSafeInlineSvg(item.visualSvg)) {
      return { valid: false, format, reason: 'invalid_or_unsafe_visual_svg' };
    }
  }

  if (format === 'audio_listen') {
    if (typeof item.audioText !== 'string' || item.audioText.trim().length === 0) {
      return { valid: false, format, reason: 'missing_audio_text' };
    }
    if (
      item.audioLang !== undefined &&
      !(VALID_MAPA_AUDIO_LANGS as readonly string[]).includes(item.audioLang)
    ) {
      return { valid: false, format, reason: 'invalid_audio_lang' };
    }
  }

  return { valid: true, format };
}

function normalizeLoadedQuestion(item: any): ModularMapaQuestion {
  const format = resolveMapaQuestionFormat(item);
  const normalized: ModularMapaQuestion = {
    ...item,
    format,
  };

  if (typeof item.visualSvg === 'string' && item.visualSvg.trim().length > 0) {
    normalized.visualSvg = sanitizeInlineSvg(item.visualSvg);
  }

  if (format === 'speech_record' && !Array.isArray(normalized.options)) {
    normalized.options = [];
  }

  return normalized;
}

function resolveDataFilePath(fileName: string): string | null {
  const candidates = [
    path.join(__dirname, '..', 'data', fileName),
    path.join(process.cwd(), 'data', fileName),
    path.join(__dirname, 'data', fileName),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Carrega os 4 bancos modulares de questões do MAPA diretamente do disco (data/mapa_questoes_*.json)
 * com cache em memória no servidor — 0 leituras no Firestore.
 */
export function loadModularMapaQuestionsByTrack(
  forceReload: boolean = false
): Map<MapaEvaluatedTrack, ModularMapaQuestion[]> {
  if (cachedModularByTrack && !forceReload) {
    return cachedModularByTrack;
  }

  const byTrack = new Map<MapaEvaluatedTrack, ModularMapaQuestion[]>();

  for (const [track, fileName] of Object.entries(MAPA_TRACK_FILES) as Array<
    [MapaEvaluatedTrack, string]
  >) {
    const filePath = resolveDataFilePath(fileName);
    if (!filePath) {
      console.warn(
        JSON.stringify({
          level: 'warn',
          event: 'MAPA_MODULAR_FILE_MISSING',
          track,
          fileName,
          timestamp: new Date().toISOString(),
        })
      );
      byTrack.set(track, []);
      continue;
    }

    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      const validItems: ModularMapaQuestion[] = Array.isArray(parsed)
        ? parsed
            .filter((item: any) => validateMapaQuestionSchema(item).valid)
            .map((item: any) => normalizeLoadedQuestion(item))
        : [];
      byTrack.set(track, validItems);
    } catch (err: any) {
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'MAPA_MODULAR_FILE_PARSE_ERROR',
          track,
          fileName,
          error: err?.message || String(err),
          timestamp: new Date().toISOString(),
        })
      );
      byTrack.set(track, []);
    }
  }

  cachedModularByTrack = byTrack;
  cachedAdaptiveAll = null;
  isRegisteredInBank = false;
  return byTrack;
}

/**
 * Garante que todas as questões fixas dos 4 JSONs modulares estejam carregadas em cache
 * e registradas no motor adaptativo (allCompetencyBank / adaptiveEngine).
 */
export function ensureServerMapaBankLoaded(forceReload: boolean = false): AdaptiveQuestion[] {
  if (isRegisteredInBank && cachedAdaptiveAll && !forceReload) {
    return cachedAdaptiveAll;
  }

  const byTrack = loadModularMapaQuestionsByTrack(forceReload);
  const allModular: ModularMapaQuestion[] = [];
  for (const items of byTrack.values()) {
    allModular.push(...items);
  }

  const allAdaptive = allModular.map(modularToAdaptiveQuestion);
  registerModularQuestionBank(allAdaptive);
  cachedAdaptiveAll = allAdaptive;
  isRegisteredInBank = true;
  return allAdaptive;
}

export function getServerMapaBankStats(): {
  loaded: boolean;
  totalQuestions: number;
  byTrack: Record<string, number>;
  byFormat: Record<MapaQuestionFormat, number>;
} {
  const byTrackMap = loadModularMapaQuestionsByTrack(false);
  const byTrack: Record<string, number> = {};
  const byFormat: Record<MapaQuestionFormat, number> = {
    multiple_choice: 0,
    visual_svg: 0,
    audio_listen: 0,
    speech_record: 0,
  };
  let totalQuestions = 0;
  for (const [track, list] of byTrackMap.entries()) {
    byTrack[track] = list.length;
    totalQuestions += list.length;
    for (const q of list) {
      const fmt = resolveMapaQuestionFormat(q);
      byFormat[fmt] = (byFormat[fmt] || 0) + 1;
    }
  }
  return {
    loaded: isRegisteredInBank,
    totalQuestions,
    byTrack,
    byFormat,
  };
}

export function getModularQuestionsForTrackFromDisk(track: KnowledgeTrack): ModularMapaQuestion[] {
  const byTrack = loadModularMapaQuestionsByTrack(false);
  if (track === 'Linguagens') {
    return [...(byTrack.get('Leitura') || []), ...(byTrack.get('Redação') || [])];
  }
  if (!isMapaEvaluatedTrack(track)) {
    return [];
  }
  return byTrack.get(track) || [];
}
