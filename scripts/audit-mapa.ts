import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { MapaQuestionFormat, StudentLevel } from '../src/types/index.js';
import {
  ATIVA_COMPETENCY_TREE,
  MAPA_COMPETENCY_TREE,
  MAPA_EVALUATED_TRACK_IDS,
} from '../src/data/ativaMatrix.js';
import {
  sanitizeCompetencyCatalog,
  SKILL_SEMANTIC_COLLISIONS,
} from '../server/dataSanitizer.js';
import {
  MAPA_TRACK_FILES,
  VALID_MAPA_QUESTION_FORMATS,
  loadModularMapaQuestionsByTrack,
  resolveMapaQuestionFormat,
  validateMapaQuestionSchema,
  type MapaEvaluatedTrack,
} from '../server/mapaQuestionLoader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const TARGET_MIN_QUESTIONS_PER_COMPETENCY = 4;
const EXPECTED_MAPA_COMPETENCIES = 150;

const TRACK_ORDER: MapaEvaluatedTrack[] = [...MAPA_EVALUATED_TRACK_IDS];

const LEVEL_ORDER: StudentLevel[] = [
  'Desbravador',
  'Mochileiro',
  'Navegador',
  'Mergulhador',
  'Alpinista',
  'Aviador',
  'Astronauta',
];

const FORMAT_LABELS: Record<MapaQuestionFormat, string> = {
  multiple_choice: 'multiple_choice (Texto)',
  visual_svg: 'visual_svg (SVG Inline)',
  audio_listen: 'audio_listen (Áudio TTS)',
  speech_record: 'speech_record (Fala/IA)',
};

function padRight(str: string, width: number): string {
  return str.length >= width ? str.slice(0, width) : str + ' '.repeat(width - str.length);
}

function padLeft(str: string | number, width: number): string {
  const s = String(str);
  return s.length >= width ? s : ' '.repeat(width - s.length) + s;
}

function main() {
  // 1. Valida sincronia integral do catálogo (203 canônicas + 6 colisões protegidas) e escopo MAPA (150 canônicas em 4 trilhas)
  const rawCompPath = path.join(ROOT_DIR, 'data', 'banco_de_competencia.json');
  const rawComp = JSON.parse(fs.readFileSync(rawCompPath, 'utf-8'));
  const { catalog } = sanitizeCompetencyCatalog(rawComp, { logReport: false });

  const catalogCodes = new Set(catalog.map((c) => c.code));
  const fullTreeCodes = new Set(ATIVA_COMPETENCY_TREE.map((n) => n.code));
  const mapaTreeCodes = new Set(MAPA_COMPETENCY_TREE.map((n) => n.code));
  const mapaTrackByCode = new Map(MAPA_COMPETENCY_TREE.map((n) => [n.code, n.track]));

  const missingInTree = [...catalogCodes].filter((c) => !fullTreeCodes.has(c));
  const extraInTree = [...fullTreeCodes].filter((c) => !catalogCodes.has(c));

  const protectedPairs: Array<[string, string]> = [
    ['H01', 'H1'],
    ['H02', 'H2'],
    ['H06', 'H6'],
    ['H07', 'H7'],
    ['MA07', 'MA7'],
    ['D01', 'D1'],
  ];
  const preservedCollisions = protectedPairs.filter(
    ([a, b]) => fullTreeCodes.has(a) && fullTreeCodes.has(b)
  ).length;
  const mapaCollisionIntact = mapaTreeCodes.has('MA07') && mapaTreeCodes.has('MA7');

  // 2. Carrega e valida exclusivamente os 4 bancos modulares de questões do MAPA (incluindo formatos multimodais)
  const byTrackQuestions = loadModularMapaQuestionsByTrack(true);
  const questionCountByCode = new Map<string, number>();
  const seenQuestionIds = new Set<string>();
  const formatTotals: Record<MapaQuestionFormat, number> = {
    multiple_choice: 0,
    visual_svg: 0,
    audio_listen: 0,
    speech_record: 0,
  };
  const formatByTrack: Record<MapaEvaluatedTrack, Record<MapaQuestionFormat, number>> = {
    Leitura: { multiple_choice: 0, visual_svg: 0, audio_listen: 0, speech_record: 0 },
    Matemática: { multiple_choice: 0, visual_svg: 0, audio_listen: 0, speech_record: 0 },
    Redação: { multiple_choice: 0, visual_svg: 0, audio_listen: 0, speech_record: 0 },
    Inglês: { multiple_choice: 0, visual_svg: 0, audio_listen: 0, speech_record: 0 },
  };

  let totalFixedQuestions = 0;
  let schemaInvalidCount = 0;
  let duplicateIdCount = 0;

  for (const track of TRACK_ORDER) {
    // Valida também contagem bruta no arquivo para detectar itens rejeitados no loader
    const filePath = path.join(ROOT_DIR, 'data', MAPA_TRACK_FILES[track]);
    if (fs.existsSync(filePath)) {
      const rawParsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (Array.isArray(rawParsed)) {
        for (const rawItem of rawParsed) {
          const check = validateMapaQuestionSchema(rawItem);
          const trackMatches =
            typeof rawItem?.competencyCode === 'string' &&
            mapaTreeCodes.has(rawItem.competencyCode) &&
            mapaTrackByCode.get(rawItem.competencyCode) === track;
          if (!check.valid || !trackMatches) {
            schemaInvalidCount++;
          }
        }
      }
    }

    const list = byTrackQuestions.get(track) || [];
    totalFixedQuestions += list.length;
    for (const q of list) {
      if (seenQuestionIds.has(q.id)) {
        duplicateIdCount++;
      } else {
        seenQuestionIds.add(q.id);
      }

      const fmt = resolveMapaQuestionFormat(q);
      formatTotals[fmt] = (formatTotals[fmt] || 0) + 1;
      formatByTrack[track][fmt] = (formatByTrack[track][fmt] || 0) + 1;

      questionCountByCode.set(
        q.competencyCode,
        (questionCountByCode.get(q.competencyCode) || 0) + 1
      );
    }
  }

  console.log('\n=========================================================================================================');
  console.log('  AUDITORIA DE COBERTURA DO MAPA — ATIIVA (150 COMPETÊNCIAS COGNITIVAS x 4 BANCOS MODULARES MULTIMODAIS)');
  console.log('=========================================================================================================');
  console.log(
    `  Escopo MAPA (4 trilhas cognitivas): ${MAPA_COMPETENCY_TREE.length}/${EXPECTED_MAPA_COMPETENCIES} canônicas | ` +
      `Catálogo geral: ${ATIVA_COMPETENCY_TREE.length}/203 (Faltantes: ${missingInTree.length} | Extras: ${extraInTree.length})`
  );
  console.log(
    `  Colisões semânticas protegidas: ${preservedCollisions}/${Object.keys(SKILL_SEMANTIC_COLLISIONS).length} intactas no catálogo | ` +
      `Colisão MAPA MA07/MA7: ${mapaCollisionIntact ? 'OK' : 'QUEBRADA'}`
  );
  console.log(
    `  Questões fixas modulares: ${totalFixedQuestions} itens válidos em 4 JSONs | ` +
      `Inválidas: ${schemaInvalidCount} | IDs duplicados: ${duplicateIdCount} | Meta: >= ${TARGET_MIN_QUESTIONS_PER_COMPETENCY} Q/comp.`
  );
  console.log(
    `  Formatos multimodais: multiple_choice=${formatTotals.multiple_choice} | ` +
      `visual_svg=${formatTotals.visual_svg} | audio_listen=${formatTotals.audio_listen} | speech_record=${formatTotals.speech_record}`
  );
  console.log('=========================================================================================================\n');

  // 3. Tabela Resumo por Trilha (4 trilhas cognitivas do MAPA)
  console.log('1) RESUMO POR TRILHA DO MAPA (4 TRILHAS COGNITIVAS)');
  console.log(
    `${padRight('Trilha', 26)} | ${padLeft('Comp.', 5)} | ${padLeft('Quest.', 6)} | ${padLeft('>=4 Q', 5)} | ${padLeft('1-3 Q', 5)} | ${padLeft('0 Q', 5)} | ${padLeft('Faltam (Comp)', 13)} | ${padLeft('Faltam (Q)', 10)} | ${padLeft('% Prontas', 9)}`
  );
  console.log('-'.repeat(105));

  let grandComps = 0;
  let grandQuestions = 0;
  let grandReady = 0;
  let grandPartial = 0;
  let grandZero = 0;
  let grandMissingQuestions = 0;

  for (const track of TRACK_ORDER) {
    const nodes = MAPA_COMPETENCY_TREE.filter((n) => n.track === track);
    const trackQs = (byTrackQuestions.get(track) || []).length;
    let ready = 0;
    let partial = 0;
    let zero = 0;
    let missingQs = 0;

    for (const node of nodes) {
      const count = questionCountByCode.get(node.code) || 0;
      if (count >= TARGET_MIN_QUESTIONS_PER_COMPETENCY) {
        ready++;
      } else if (count > 0) {
        partial++;
        missingQs += TARGET_MIN_QUESTIONS_PER_COMPETENCY - count;
      } else {
        zero++;
        missingQs += TARGET_MIN_QUESTIONS_PER_COMPETENCY;
      }
    }

    const pendingComps = nodes.length - ready;
    const pct = nodes.length > 0 ? ((ready / nodes.length) * 100).toFixed(1) + '%' : '0.0%';

    grandComps += nodes.length;
    grandQuestions += trackQs;
    grandReady += ready;
    grandPartial += partial;
    grandZero += zero;
    grandMissingQuestions += missingQs;

    console.log(
      `${padRight(track, 26)} | ${padLeft(nodes.length, 5)} | ${padLeft(trackQs, 6)} | ${padLeft(ready, 5)} | ${padLeft(partial, 5)} | ${padLeft(zero, 5)} | ${padLeft(pendingComps, 13)} | ${padLeft(missingQs, 10)} | ${padLeft(pct, 9)}`
    );
  }

  console.log('-'.repeat(105));
  const grandPending = grandComps - grandReady;
  const grandPct = grandComps > 0 ? ((grandReady / grandComps) * 100).toFixed(1) + '%' : '0.0%';
  console.log(
    `${padRight('TOTAL MAPA (4 TRILHAS)', 26)} | ${padLeft(grandComps, 5)} | ${padLeft(grandQuestions, 6)} | ${padLeft(grandReady, 5)} | ${padLeft(grandPartial, 5)} | ${padLeft(grandZero, 5)} | ${padLeft(grandPending, 13)} | ${padLeft(grandMissingQuestions, 10)} | ${padLeft(grandPct, 9)}`
  );

  // 4. Tabela de Distribuição por Formato Multimodal
  console.log('\n2) DISTRIBUIÇÃO POR FORMATO MULTIMODAL (TEXTO, SVG, ÁUDIO E FALA)');
  console.log(
    `${padRight('Formato', 28)} | ${padLeft('Leitura', 8)} | ${padLeft('Matemática', 10)} | ${padLeft('Redação', 8)} | ${padLeft('Inglês', 8)} | ${padLeft('Total', 7)} | ${padLeft('% Banco', 8)}`
  );
  console.log('-'.repeat(92));
  for (const fmt of VALID_MAPA_QUESTION_FORMATS) {
    const totalFmt = formatTotals[fmt] || 0;
    const pctFmt =
      totalFixedQuestions > 0 ? ((totalFmt / totalFixedQuestions) * 100).toFixed(1) + '%' : '0.0%';
    console.log(
      `${padRight(FORMAT_LABELS[fmt], 28)} | ${padLeft(formatByTrack.Leitura[fmt], 8)} | ${padLeft(formatByTrack['Matemática'][fmt], 10)} | ${padLeft(formatByTrack['Redação'][fmt], 8)} | ${padLeft(formatByTrack['Inglês'][fmt], 8)} | ${padLeft(totalFmt, 7)} | ${padLeft(pctFmt, 8)}`
    );
  }
  console.log('-'.repeat(92));
  console.log(
    `${padRight('TOTAL GERAL', 28)} | ${padLeft((byTrackQuestions.get('Leitura') || []).length, 8)} | ${padLeft((byTrackQuestions.get('Matemática') || []).length, 10)} | ${padLeft((byTrackQuestions.get('Redação') || []).length, 8)} | ${padLeft((byTrackQuestions.get('Inglês') || []).length, 8)} | ${padLeft(totalFixedQuestions, 7)} | ${padLeft('100.0%', 8)}`
  );

  // 5. Tabela Detalhada por Trilha x Nível
  console.log('\n3) DETALHAMENTO POR TRILHA E NÍVEL ZDP');
  console.log(
    `${padRight('Trilha', 24)} | ${padRight('Nível', 12)} | ${padLeft('Comp.', 5)} | ${padLeft('Quest.', 6)} | ${padLeft('>=4 Q', 5)} | ${padLeft('1-3 Q', 5)} | ${padLeft('0 Q', 5)} | ${padLeft('Faltam (Comp)', 13)} | ${padLeft('Faltam (Q)', 10)}`
  );
  console.log('-'.repeat(105));

  for (const track of TRACK_ORDER) {
    const trackNodes = MAPA_COMPETENCY_TREE.filter((n) => n.track === track);
    for (const level of LEVEL_ORDER) {
      const levelNodes = trackNodes.filter((n) => n.level === level);
      if (levelNodes.length === 0) continue;

      let lvlQs = 0;
      let ready = 0;
      let partial = 0;
      let zero = 0;
      let missingQs = 0;

      for (const node of levelNodes) {
        const count = questionCountByCode.get(node.code) || 0;
        lvlQs += count;
        if (count >= TARGET_MIN_QUESTIONS_PER_COMPETENCY) {
          ready++;
        } else if (count > 0) {
          partial++;
          missingQs += TARGET_MIN_QUESTIONS_PER_COMPETENCY - count;
        } else {
          zero++;
          missingQs += TARGET_MIN_QUESTIONS_PER_COMPETENCY;
        }
      }

      const pendingComps = levelNodes.length - ready;
      console.log(
        `${padRight(track, 24)} | ${padRight(level, 12)} | ${padLeft(levelNodes.length, 5)} | ${padLeft(lvlQs, 6)} | ${padLeft(ready, 5)} | ${padLeft(partial, 5)} | ${padLeft(zero, 5)} | ${padLeft(pendingComps, 13)} | ${padLeft(missingQs, 10)}`
      );
    }
  }

  console.log('\n4) ARQUIVOS MODULARES DE QUESTÕES DO MAPA (data/mapa_questoes_*.json)');
  for (const [track, fileName] of Object.entries(MAPA_TRACK_FILES) as Array<
    [MapaEvaluatedTrack, string]
  >) {
    const count = (byTrackQuestions.get(track) || []).length;
    console.log(`  • ${padRight(`data/${fileName}`, 42)} -> ${padLeft(count, 4)} questões fixas`);
  }
  console.log('');

  if (
    ATIVA_COMPETENCY_TREE.length !== 203 ||
    MAPA_COMPETENCY_TREE.length !== EXPECTED_MAPA_COMPETENCIES ||
    missingInTree.length > 0 ||
    extraInTree.length > 0 ||
    preservedCollisions !== 6 ||
    !mapaCollisionIntact ||
    schemaInvalidCount > 0 ||
    duplicateIdCount > 0
  ) {
    console.error('❌ Falha de integridade estrutural detectada na auditoria do MAPA.');
    process.exit(1);
  }
}

main();
