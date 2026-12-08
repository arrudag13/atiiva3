/**
 * Script executável de saneamento, normalização e auditoria dos bancos JSON da Plataforma ATIVA.
 *
 * Uso:
 *   npx tsx scripts/sanitize-data.ts              # Modo auditoria (dry-run, exibe relatório completo)
 *   npx tsx scripts/sanitize-data.ts --write      # Gera os JSONs saneados em data/sanitized/
 *   npx tsx scripts/sanitize-data.ts --in-place   # Aplica saneamento diretamente sobre data/ (exceto campos extras)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  sanitizeCompetencyCatalog,
  sanitizeDescobertaBank,
  sanitizeTrackActivityBank,
  sanitizeAcolhimentoBank,
  StudentGroupSize,
} from '../server/dataSanitizer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');

const args = new Set(process.argv.slice(2));
const SHOULD_WRITE_SANITIZED = args.has('--write');
const SHOULD_WRITE_IN_PLACE = args.has('--in-place');

function resolveJsonPath(filename: string): string | null {
  const candidates = [
    path.join(DATA_DIR, filename),
    path.join(ROOT_DIR, filename),
    path.join(ROOT_DIR, 'public', 'data', filename),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function readJsonArray(filename: string): { path: string; data: any[] } | null {
  const resolved = resolveJsonPath(filename);
  if (!resolved) {
    console.warn(`[WARN] Arquivo não encontrado: ${filename}`);
    return null;
  }
  const raw = fs.readFileSync(resolved, 'utf8');
  const parsed = JSON.parse(raw);
  return { path: resolved, data: Array.isArray(parsed) ? parsed : [] };
}

function writeJsonOutput(targetPath: string, payload: unknown) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, JSON.stringify(payload, null, 2), 'utf8');
}

function countLegacyTerms(records: any[]): { alicerce: number; polo: number; liderDocente: number } {
  let alicerce = 0;
  let polo = 0;
  let liderDocente = 0;

  for (const r of records) {
    const text = [
      r['Nome da Atividade'],
      r['Objetivos da Atividade'],
      r['Descrição da competência'],
      r.Materiais,
      r['Momento 1 da Atividade'],
      r['Momento 2 da Atividade'],
      r['Momento 3 da Atividade'],
      r.Resumo,
      r.Preparação,
    ]
      .filter(Boolean)
      .join(' ');

    alicerce += (text.match(/\bAlicerce\b/gi) || []).length;
    polo += (
      text.match(
        /\bPolo\b(?!\s+(?:norte|sul|magn[eé]tic[oa]s?|aqu[aá]tic[oa]|positiv[oa]|negativ[oa]))/gi
      ) || []
    ).length;
    liderDocente += (
      text.match(/\b(?:[Oo]|[Dd]o|[Pp]elo|[Aa]o|com\s+o)\s+[Ll][ií]der\b/g) || []
    ).length;
  }

  return { alicerce, polo, liderDocente };
}

function run() {
  console.log('======================================================================');
  console.log('  ATIVA — PIPELINE DE SANEAMENTO E NORMALIZAÇÃO DE BANCOS JSON');
  console.log('======================================================================');
  const outDir = path.join(DATA_DIR, 'sanitized');

  // -------------------------------------------------------------------------
  // 1. CATÁLOGO DE COMPETÊNCIAS
  // -------------------------------------------------------------------------
  const compSource = readJsonArray('banco_de_competencia.json');
  if (compSource) {
    const compResult = sanitizeCompetencyCatalog(compSource.data, { logReport: true });
    console.log(
      `\n[1/4] banco_de_competencia.json: ${compResult.rawRowCount} linhas brutas -> ${compResult.deduplicatedCount} competências canônicas únicas (${compResult.inconsistencies.length} inconsistências auditadas).`
    );
    if (SHOULD_WRITE_SANITIZED) {
      writeJsonOutput(path.join(outDir, 'banco_de_competencia.sanitized.json'), compResult.catalog);
    }
  }

  // -------------------------------------------------------------------------
  // 2. TRILHA DESCOBERTA (CORREÇÃO DO ESPELHAMENTO DO MOMENTO 2)
  // -------------------------------------------------------------------------
  const descSource = readJsonArray('banco_atividades_descoberta.json');
  if (descSource) {
    const descResult = sanitizeDescobertaBank(descSource.data);
    console.log(
      `\n[2/4] banco_atividades_descoberta.json: ${descResult.items.length} atividades interdisciplinares | Momento 2 corrigidos: ${descResult.repairedCount}.`
    );
    const sampleA = descResult.items.find((i) => i.ID === 'DESC-021');
    const sampleB = descResult.items.find((i) => i.ID === 'DESC-031');
    if (sampleA && sampleB) {
      console.log(`      • Amostra DESC-021 (${sampleA['Nome da Atividade']}):`);
      console.log(`        M2 restaurado: ${sampleA['Momento 2 da Atividade'].slice(0, 120)}...`);
      console.log(`      • Amostra DESC-031 (${sampleB['Nome da Atividade']}):`);
      console.log(`        M2 restaurado: ${sampleB['Momento 2 da Atividade'].slice(0, 120)}...`);
    }

    if (SHOULD_WRITE_SANITIZED) {
      writeJsonOutput(path.join(outDir, 'banco_atividades_descoberta.sanitized.json'), descResult.items);
    }
    if (SHOULD_WRITE_IN_PLACE) {
      // Preserva exatamente o schema original de Descoberta ao gravar in-place
      const inPlacePayload = descResult.items.map((it) => ({
        ID: it.ID,
        Trilha: it.Trilha,
        'Assunto Principal': it['Assunto Principal'],
        'Nome da Atividade': it['Nome da Atividade'],
        'Objetivos da Atividade': it['Objetivos da Atividade'],
        Resumo: it.Resumo,
        Preparação: it.Preparação,
        'Momento 1 da Atividade': it['Momento 1 da Atividade'],
        'Momento 2 da Atividade': it['Momento 2 da Atividade'],
        'Momento 3 da Atividade': it['Momento 3 da Atividade'],
        'Duração sugerida': it['Duração sugerida'],
        'Quantidade de alunos': it['Quantidade de alunos'],
        Materiais: it.Materiais,
      }));
      writeJsonOutput(descSource.path, inPlacePayload);
    }
  }

  // -------------------------------------------------------------------------
  // 3. BANCOS DE ATIVIDADES (LEITURA, ESCRITA, MATEMÁTICA, INGLÊS, HABILIDADES)
  // -------------------------------------------------------------------------
  console.log('\n[3/4] Bancos de Atividades por Trilha:');
  const trackConfigs: Array<{ file: string; track: string }> = [
    { file: 'banco_atividades_leitura.json', track: 'Leitura' },
    { file: 'banco_atividades_escrita.json', track: 'Redação' },
    { file: 'banco_atividades_matematica.json', track: 'Matemática' },
    { file: 'banco_atividades_ingles.json', track: 'Inglês' },
    { file: 'banco_atividades_habilidades.json', track: 'Habilidades para a Vida' },
  ];

  const groupSizeTotals: Record<StudentGroupSize, number> = {
    [StudentGroupSize.INDIVIDUAL]: 0,
    [StudentGroupSize.DUPLA]: 0,
    [StudentGroupSize.PEQUENOS_GRUPOS]: 0,
    [StudentGroupSize.TURMA]: 0,
  };

  let totalVariations = 0;

  for (const cfg of trackConfigs) {
    const src = readJsonArray(cfg.file);
    if (!src) continue;

    const beforeLegacy = countLegacyTerms(src.data);
    const result = sanitizeTrackActivityBank(src.data, cfg.track);
    const afterLegacy = countLegacyTerms(result.items);

    let withVariations = 0;
    for (const item of result.items) {
      groupSizeTotals[item.groupSize]++;
      if (item.parsedObjectives.variations.G1 || item.parsedObjectives.variations.G2 || item.parsedObjectives.variations.GA) {
        withVariations++;
        totalVariations++;
      }
    }

    console.log(
      `      • ${cfg.file}: ${result.rawRowCount} linhas -> ${result.deduplicatedCount} IDs únicos (-${result.mergedDuplicatesCount} duplicatas agrupadas) | requiresPrintableSheet=${result.printableCount} | variações G1/G2/GA=${withVariations}`
    );
    console.log(
      `        Termos legados (antes -> depois): Alicerce ${beforeLegacy.alicerce}->${afterLegacy.alicerce}, Polo ${beforeLegacy.polo}->${afterLegacy.polo}, Líder(docente) ${beforeLegacy.liderDocente}->${afterLegacy.liderDocente}`
    );

    if (SHOULD_WRITE_SANITIZED) {
      writeJsonOutput(
        path.join(outDir, cfg.file.replace(/\.json$/, '.sanitized.json')),
        result.items
      );
    }
  }

  console.log(
    `      • Distribuição StudentGroupSize (primário): INDIVIDUAL=${groupSizeTotals.INDIVIDUAL}, DUPLA=${groupSizeTotals.DUPLA}, PEQUENOS_GRUPOS=${groupSizeTotals.PEQUENOS_GRUPOS}, TURMA=${groupSizeTotals.TURMA} | Total c/ variações G1/G2/GA=${totalVariations}`
  );

  // -------------------------------------------------------------------------
  // 4. BANCO DE ACOLHIMENTO (MOMENTO 1 INTACTO)
  // -------------------------------------------------------------------------
  const acolhSource = readJsonArray('banco_atividades_acolhimento_momento1.json');
  if (acolhSource) {
    const acolhItems = sanitizeAcolhimentoBank(acolhSource.data);
    const expectedKeys = [
      'ID',
      'Nome da Atividade',
      'RECEPÇÃO E CONEXÃO NA PORTA',
      'Preparação prévia',
      'CHAMADA CRIATIVA',
      'ROTEIRO DA ATIVIDADE DE MINDFULNESS',
    ];
    const allSchemaValid = acolhItems.every(
      (it) => JSON.stringify(Object.keys(it)) === JSON.stringify(expectedKeys)
    );
    console.log(
      `\n[4/4] banco_atividades_acolhimento_momento1.json: ${acolhItems.length} rituais preservados | Estrutura exclusiva intacta: ${allSchemaValid ? 'OK (6/6 chaves exatas)' : 'ERRO'}.`
    );

    if (SHOULD_WRITE_SANITIZED) {
      writeJsonOutput(
        path.join(outDir, 'banco_atividades_acolhimento_momento1.sanitized.json'),
        acolhItems
      );
    }
  }

  console.log('\n======================================================================');
  if (SHOULD_WRITE_SANITIZED) {
    console.log(`  Arquivos saneados gravados em: ${outDir}`);
  } else if (SHOULD_WRITE_IN_PLACE) {
    console.log('  Saneamento in-place aplicado com sucesso.');
  } else {
    console.log('  Auditoria concluída em modo dry-run (nenhum JSON original alterado).');
    console.log('  Execute com --write para exportar os JSONs saneados em data/sanitized/.');
  }
  console.log('======================================================================');
}

run();
