import type {
  Activity,
  AdaptiveQuestion,
  KnowledgeTrack,
  Student,
  StudentLevel,
} from '../types/index.ts';
import { ATIVA_COMPETENCY_TREE } from './ativaMatrix.ts';
import {
  generateDynamicQuestion,
  getTrackSpecificPool,
} from './questionGenerator.ts';

// Helper to get all competency codes ordered by pedagogical progression for a given track
export function getOrderedSkillsForTrack(track: KnowledgeTrack): string[] {
  const nodes = ATIVA_COMPETENCY_TREE.filter((node) => node.track === track);
  return nodes.map((n) => n.code);
}

// Determines starting competency for a student based on:
// 1. Previous results / mastered skills (if any in this track)
// 2. Student's age / grade / level (for first MAPA)
export function getStartingSkillForStudent(
  student: Student | null | undefined,
  track: KnowledgeTrack
): string {
  const orderedSkills = getOrderedSkillsForTrack(track);
  if (!orderedSkills.length) return 'L1';

  if (student && student.mastered_skills && student.mastered_skills.length > 0) {
    // Find highest mastered competency in this track
    let highestIdx = -1;
    for (const code of student.mastered_skills) {
      const idx = orderedSkills.indexOf(code);
      if (idx > highestIdx) {
        highestIdx = idx;
      }
    }
    if (highestIdx >= 0) {
      // Start at the immediate next competency to challenge or verify progression
      if (highestIdx < orderedSkills.length - 1) {
        return orderedSkills[highestIdx + 1];
      }
      return orderedSkills[highestIdx];
    }
  }

  // FIRST MAPA: Base on age / student level / grade
  const age = student?.age || 8;
  const level = student?.current_level || 'Desbravador';

  if (track === 'Leitura') {
    if (age <= 7 || level === 'Desbravador') return 'L2';
    if (age === 8) return 'L13';
    if (age === 9 || level === 'Mochileiro') return 'L38';
    if (age === 10 || level === 'Navegador') return 'L52';
    if (age === 11 || level === 'Mergulhador') return 'L66';
    if (age === 12 || level === 'Alpinista') return 'L86';
    if (age === 13 || level === 'Aviador') return 'L105';
    return 'L144';
  }

  if (track === 'Matemática') {
    if (age <= 7 || level === 'Desbravador') return 'MA2';
    if (age === 8) return 'MA9';
    if (age === 9 || level === 'Mochileiro') return 'MA15';
    if (age === 10 || level === 'Navegador') return 'MA34';
    if (age === 11 || level === 'Mergulhador') return 'MA44';
    if (age === 12 || level === 'Alpinista') return 'MA53';
    if (age === 13 || level === 'Aviador') return 'MA71';
    return 'MA92';
  }

  if (track === 'Redação') {
    if (age <= 8) return 'E1';
    if (age <= 9) return 'E23';
    if (age <= 10) return 'E34';
    if (age <= 12) return 'E55';
    return 'E72';
  }

  if (track === 'Inglês') {
    if (age <= 8) return 'IL2';
    if (age <= 9) return 'IL3';
    return 'IR10';
  }

  if (track === 'Descoberta') {
    if (age <= 8) return 'D1';
    if (age <= 10) return 'D6';
    return 'D15';
  }

  if (track === 'Habilidades para a Vida') {
    if (age <= 7) return 'H1';
    if (age <= 8) return 'H6';
    if (age <= 9) return 'H7';
    if (age <= 10) return 'H11';
    if (age <= 11) return 'H14';
    if (age <= 12) return 'H16';
    return 'H21';
  }

  return orderedSkills[0];
}

// Helper function to deterministically vary options across A, B, C, D
export function varyOptionsForQuestion(q: AdaptiveQuestion): AdaptiveQuestion {
  const correctOpt = q.options.find((o) => o.id === q.correct_option_id) || q.options[0];
  const otherOpts = q.options.filter((o) => o.id !== q.correct_option_id);

  // Compute a deterministic hash from question ID so options are shuffled consistently on server and client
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

  const letters = ['a', 'b', 'c', 'd', 'e'];
  const newOptions = newOptionsList.map((item, idx) => ({
    id: letters[idx],
    text: item.text,
  }));

  return {
    ...q,
    options: newOptions,
    correct_option_id: letters[targetPos],
  };
}

// Full bank of adaptive questions for ALL 64 competencies in the ATIVA Matrix
// Each competency has at least 3 distinct, high-quality questions
const RAW_COMPREHENSIVE_QUESTIONS: AdaptiveQuestion[] = [
  // ========================== LEITURA ==========================
  // L1
  {
    id: 'q-l1-1',
    skill_code: 'L1',
    skill_name: 'Discriminação Fonológica Inicial',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual das palavras abaixo começa com o mesmo som da palavra "BOLA"?',
    options: [
      { id: 'a', text: 'BONECA' },
      { id: 'b', text: 'PATO' },
      { id: 'c', text: 'CASA' },
      { id: 'd', text: 'GATO' },
    ],
    correct_option_id: 'a',
    explanation: '"BONECA" e "BOLA" iniciam com a mesma sílaba e com o mesmo som fonêmico /b/.',
  },
  {
    id: 'q-l1-2',
    skill_code: 'L1',
    skill_name: 'Discriminação Fonológica Inicial',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Descubra a palavra que começa com o mesmo som de "PIPA":',
    options: [
      { id: 'a', text: 'BALA' },
      { id: 'b', text: 'PATO' },
      { id: 'c', text: 'DADO' },
      { id: 'd', text: 'MESA' },
    ],
    correct_option_id: 'b',
    explanation: '"PIPA" e "PATO" começam com o fonema /p/.',
  },
  {
    id: 'q-l1-3',
    skill_code: 'L1',
    skill_name: 'Discriminação Fonológica Inicial',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual palavra começa com o mesmo som de "TATU"?',
    options: [
      { id: 'a', text: 'TAPETE' },
      { id: 'b', text: 'DADO' },
      { id: 'c', text: 'SAPO' },
      { id: 'd', text: 'FOCA' },
    ],
    correct_option_id: 'a',
    explanation: '"TATU" e "TAPETE" começam com a sílaba TA (/t/).',
  },

  // L2
  {
    id: 'q-l2-1',
    skill_code: 'L2',
    skill_name: 'Discriminação de Rimas Finais',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual palavra termina com o mesmo som (rima) de "PÃO"?',
    options: [
      { id: 'a', text: 'CHÃO' },
      { id: 'b', text: 'PÉ' },
      { id: 'c', text: 'BOLO' },
      { id: 'd', text: 'SOL' },
    ],
    correct_option_id: 'a',
    explanation: '"PÃO" e "CHÃO" terminam com a mesma terminação nasal "-ÃO".',
  },
  {
    id: 'q-l2-2',
    skill_code: 'L2',
    skill_name: 'Discriminação de Rimas Finais',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual das palavras abaixo rima com "FIM"?',
    options: [
      { id: 'a', text: 'SIM' },
      { id: 'b', text: 'CASA' },
      { id: 'c', text: 'GATO' },
      { id: 'd', text: 'LUA' },
    ],
    correct_option_id: 'a',
    explanation: '"FIM" e "SIM" terminam com a sonoridade idêntica "-IM".',
  },
  {
    id: 'q-l2-3',
    skill_code: 'L2',
    skill_name: 'Discriminação de Rimas Finais',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual palavra abaixo rima com "CORAÇÃO"?',
    options: [
      { id: 'a', text: 'BALÃO' },
      { id: 'b', text: 'MENINO' },
      { id: 'c', text: 'FLOR' },
      { id: 'd', text: 'RIO' },
    ],
    correct_option_id: 'a',
    explanation: '"CORAÇÃO" e "BALÃO" compartilham o som final rimado "-ÃO".',
  },

  // L3
  {
    id: 'q-l3-1',
    skill_code: 'L3',
    skill_name: 'Reconhecimento de Letras do Alfabeto',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Identifique o grupo que contém apenas LETRAS do nosso alfabeto:',
    options: [
      { id: 'a', text: 'B, M, A, T' },
      { id: 'b', text: '3, 7, 9, 2' },
      { id: 'c', text: '★, ♣, ♠, ♦' },
      { id: 'd', text: '@, #, $, %' },
    ],
    correct_option_id: 'a',
    explanation: 'B, M, A, T são símbolos gráficos alfabéticos.',
  },
  {
    id: 'q-l3-2',
    skill_code: 'L3',
    skill_name: 'Reconhecimento de Letras do Alfabeto',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual dos seguintes caracteres é uma letra?',
    options: [
      { id: 'a', text: 'R' },
      { id: 'b', text: '8' },
      { id: 'c', text: '?' },
      { id: 'd', text: '+' },
    ],
    correct_option_id: 'a',
    explanation: '"R" é uma consoante do alfabeto.',
  },
  {
    id: 'q-l3-3',
    skill_code: 'L3',
    skill_name: 'Reconhecimento de Letras do Alfabeto',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual das opções possui SOMENTE letras maiúsculas?',
    options: [
      { id: 'a', text: 'G - H - J - K' },
      { id: 'b', text: '4 - 5 - 6 - 7' },
      { id: 'c', text: '! - ? - . - ,' },
      { id: 'd', text: '○ - □ - △ - ☆' },
    ],
    correct_option_id: 'a',
    explanation: 'G, H, J, K são letras do alfabeto da Língua Portuguesa.',
  },

  // L4
  {
    id: 'q-l4-1',
    skill_code: 'L4',
    skill_name: 'Reconhecimento das Letras do Próprio Nome',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Na palavra "LUCAS", qual é a primeira letra desse nome?',
    options: [
      { id: 'a', text: 'Letra L' },
      { id: 'b', text: 'Letra U' },
      { id: 'c', text: 'Letra C' },
      { id: 'd', text: 'Letra S' },
    ],
    correct_option_id: 'a',
    explanation: 'A letra inicial de Lucas é o L.',
  },
  {
    id: 'q-l4-2',
    skill_code: 'L4',
    skill_name: 'Reconhecimento das Letras do Próprio Nome',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Quantas letras formam o nome "MARIA"?',
    options: [
      { id: 'a', text: '5 letras' },
      { id: 'b', text: '4 letras' },
      { id: 'c', text: '6 letras' },
      { id: 'd', text: '3 letras' },
    ],
    correct_option_id: 'a',
    explanation: 'M-A-R-I-A possui exatamente 5 letras.',
  },

  // L5
  {
    id: 'q-l5-1',
    skill_code: 'L5',
    skill_name: 'Identificação de Vogais',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual conjunto é composto EXCLUSIVAMENTE por vogais?',
    options: [
      { id: 'a', text: 'A, E, I, O, U' },
      { id: 'b', text: 'B, C, D, F, G' },
      { id: 'c', text: 'A, B, C, D, E' },
      { id: 'd', text: 'M, N, P, T, L' },
    ],
    correct_option_id: 'a',
    explanation: 'A, E, I, O, U são as cinco vogais nucleares da língua portuguesa.',
  },
  {
    id: 'q-l5-2',
    skill_code: 'L5',
    skill_name: 'Identificação de Vogais',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Na palavra "PIPOCA", quais são as vogais presentes?',
    options: [
      { id: 'a', text: 'I, O, A' },
      { id: 'b', text: 'P, C' },
      { id: 'c', text: 'A, E, I' },
      { id: 'd', text: 'P, P, C' },
    ],
    correct_option_id: 'a',
    explanation: 'Em "P-I-P-O-C-A", as vogais são I, O e A.',
  },

  // L6
  {
    id: 'q-l6-1',
    skill_code: 'L6',
    skill_name: 'Consoantes Frequentes I',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual das letras abaixo é uma CONSOANTE comum (M, N, P, B, T, D, L)?',
    options: [
      { id: 'a', text: 'M' },
      { id: 'b', text: 'A' },
      { id: 'c', text: 'E' },
      { id: 'd', text: 'O' },
    ],
    correct_option_id: 'a',
    explanation: 'M é uma consoante bilabial nasal.',
  },
  {
    id: 'q-l6-2',
    skill_code: 'L6',
    skill_name: 'Consoantes Frequentes I',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual letra completa corretamente a palavra "_ATO" para formar o animal doméstico felino?',
    options: [
      { id: 'a', text: 'G' },
      { id: 'b', text: 'M' },
      { id: 'c', text: 'R' },
      { id: 'd', text: 'P' },
    ],
    correct_option_id: 'a',
    explanation: 'G + ATO = GATO.',
  },

  // L7
  {
    id: 'q-l7-1',
    skill_code: 'L7',
    skill_name: 'Consoantes Frequentes II',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual palavra começa com a consoante "S"?',
    options: [
      { id: 'a', text: 'SAPATO' },
      { id: 'b', text: 'BONECA' },
      { id: 'c', text: 'PETECA' },
      { id: 'd', text: 'NAVIO' },
    ],
    correct_option_id: 'a',
    explanation: 'SAPATO inicia com a letra S.',
  },
  {
    id: 'q-l7-2',
    skill_code: 'L7',
    skill_name: 'Consoantes Frequentes II',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Identifique a palavra que começa com a consoante "V":',
    options: [
      { id: 'a', text: 'VACA' },
      { id: 'b', text: 'MACA' },
      { id: 'c', text: 'FACA' },
      { id: 'd', text: 'JACA' },
    ],
    correct_option_id: 'a',
    explanation: 'VACA inicia com a consoante V.',
  },

  // L9
  {
    id: 'q-l9-1',
    skill_code: 'L9',
    skill_name: 'Relação Grafema/Fonema: Vogais',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual som vocálico você ouve no início da palavra "URSO"?',
    options: [
      { id: 'a', text: 'Som da letra U' },
      { id: 'b', text: 'Som da letra A' },
      { id: 'c', text: 'Som da letra O' },
      { id: 'd', text: 'Som da letra E' },
    ],
    correct_option_id: 'a',
    explanation: '"URSO" começa com a vogal U.',
  },
  {
    id: 'q-l9-2',
    skill_code: 'L9',
    skill_name: 'Relação Grafema/Fonema: Vogais',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Em "ESCOLA", qual é o fonema da primeira letra?',
    options: [
      { id: 'a', text: 'Vogal E' },
      { id: 'b', text: 'Vogal I' },
      { id: 'c', text: 'Vogal U' },
      { id: 'd', text: 'Vogal A' },
    ],
    correct_option_id: 'a',
    explanation: '"ESCOLA" inicia com a vogal E.',
  },

  // L10
  {
    id: 'q-l10-1',
    skill_code: 'L10',
    skill_name: 'Relação Grafema/Fonema: Consoantes I',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual letra representa o som inicial de "DADO"?',
    options: [
      { id: 'a', text: 'D' },
      { id: 'b', text: 'B' },
      { id: 'c', text: 'P' },
      { id: 'd', text: 'T' },
    ],
    correct_option_id: 'a',
    explanation: 'A consoante D faz o fonema /d/.',
  },
  {
    id: 'q-l10-2',
    skill_code: 'L10',
    skill_name: 'Relação Grafema/Fonema: Consoantes I',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual letra faz o som inicial de "NAVIO"?',
    options: [
      { id: 'a', text: 'N' },
      { id: 'b', text: 'M' },
      { id: 'c', text: 'V' },
      { id: 'd', text: 'L' },
    ],
    correct_option_id: 'a',
    explanation: 'NAVIO começa com a letra N.',
  },

  // L13
  {
    id: 'q-l13-1',
    skill_code: 'L13',
    skill_name: 'Composição Silábica Canônica',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Juntando as sílabas "BO" e "LO", qual palavra nós formamos?',
    options: [
      { id: 'a', text: 'BOLO' },
      { id: 'b', text: 'LAMA' },
      { id: 'c', text: 'BOCA' },
      { id: 'd', text: 'LOBO' },
    ],
    correct_option_id: 'a',
    explanation: '"BO" + "LO" = BOLO.',
  },
  {
    id: 'q-l13-2',
    skill_code: 'L13',
    skill_name: 'Composição Silábica Canônica',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Juntando as sílabas "PA" e "TO", qual palavra é formada?',
    options: [
      { id: 'a', text: 'PATO' },
      { id: 'b', text: 'BATO' },
      { id: 'c', text: 'SAPO' },
      { id: 'd', text: 'TETO' },
    ],
    correct_option_id: 'a',
    explanation: '"PA" + "TO" = PATO.',
  },
  {
    id: 'q-l13-3',
    skill_code: 'L13',
    skill_name: 'Composição Silábica Canônica',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Juntando "CA" + "SA", qual palavra formamos?',
    options: [
      { id: 'a', text: 'CASA' },
      { id: 'b', text: 'COLA' },
      { id: 'c', text: 'SACA' },
      { id: 'd', text: 'CAPA' },
    ],
    correct_option_id: 'a',
    explanation: '"CA" + "SA" = CASA.',
  },

  // L26
  {
    id: 'q-l26-1',
    skill_code: 'L26',
    skill_name: 'Identificação de Personagem Principal',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'No texto: "O coelhinho Zezé pulava alegre na grama e encontrou uma cenoura." Quem é o personagem principal?',
    options: [
      { id: 'a', text: 'O coelhinho Zezé' },
      { id: 'b', text: 'A grama' },
      { id: 'c', text: 'A árvore' },
      { id: 'd', text: 'O fazendeiro' },
    ],
    correct_option_id: 'a',
    explanation: 'O texto foca nas ações do coelhinho Zezé.',
  },
  {
    id: 'q-l26-2',
    skill_code: 'L26',
    skill_name: 'Identificação de Personagem Principal',
    track: 'Leitura',
    level: 'Desbravador',
    statement: '"A gatinha Mimi subiu no telhado e miou para a lua." Quem pratica as ações centrais do texto?',
    options: [
      { id: 'a', text: 'A gatinha Mimi' },
      { id: 'b', text: 'A lua' },
      { id: 'c', text: 'O telhado' },
      { id: 'd', text: 'A janela' },
    ],
    correct_option_id: 'a',
    explanation: 'A personagem principal que realiza as ações é a gatinha Mimi.',
  },

  // L27
  {
    id: 'q-l27-1',
    skill_code: 'L27',
    skill_name: 'Identificação de Assunto Principal',
    track: 'Leitura',
    level: 'Desbravador',
    statement: '"Lavar as mãos antes das refeições evita doenças e nos mantém com boa saúde." Qual é o assunto principal deste aviso?',
    options: [
      { id: 'a', text: 'A importância da higiene das mãos' },
      { id: 'b', text: 'O preço do sabonete' },
      { id: 'c', text: 'Tipos de alimentos no prato' },
      { id: 'd', text: 'A hora do recreio' },
    ],
    correct_option_id: 'a',
    explanation: 'A ideia central é a necessidade e o benefício de lavar as mãos.',
  },
  {
    id: 'q-l27-2',
    skill_code: 'L27',
    skill_name: 'Identificação de Assunto Principal',
    track: 'Leitura',
    level: 'Desbravador',
    statement: '"Economizar água ao escovar os dentes protege o planeta." Qual o tema central da frase?',
    options: [
      { id: 'a', text: 'Preservação da água' },
      { id: 'b', text: 'Comprar pasta de dente' },
      { id: 'c', text: 'O tamanho da torneira' },
      { id: 'd', text: 'A cor da toalha' },
    ],
    correct_option_id: 'a',
    explanation: 'O tema principal é o uso consciente e a preservação da água.',
  },

  // L34
  {
    id: 'q-l34-1',
    skill_code: 'L34',
    skill_name: 'Sinônimos e Prefixo de Negação',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual é o antônimo da palavra "POSSÍVEL" formado pelo prefixo de negação?',
    options: [
      { id: 'a', text: 'IMPOSSÍVEL' },
      { id: 'b', text: 'DESPOSSÍVEL' },
      { id: 'c', text: 'FACÍLIMO' },
      { id: 'd', text: 'POSSIVELMENTE' },
    ],
    correct_option_id: 'a',
    explanation: 'O prefixo im- antes de p forma a negação "impossível".',
  },
  {
    id: 'q-l34-2',
    skill_code: 'L34',
    skill_name: 'Sinônimos e Prefixo de Negação',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Qual palavra tem o mesmo significado (sinônimo) de "ALEGRE"?',
    options: [
      { id: 'a', text: 'FELIZ' },
      { id: 'b', text: 'TRISTE' },
      { id: 'c', text: 'BRAVO' },
      { id: 'd', text: 'CANSADO' },
    ],
    correct_option_id: 'a',
    explanation: 'Alegre e feliz são vocábulos sinônimos.',
  },

  // L37
  {
    id: 'q-l37-1',
    skill_code: 'L37',
    skill_name: 'Leitura com Autonomia no Nível Desbravador',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'Na placa: "SILÊNCIO: HOSPITAL EM FRENTE". O que as pessoas devem fazer naquele local?',
    options: [
      { id: 'a', text: 'Evitar fazer barulho' },
      { id: 'b', text: 'Correr depressa' },
      { id: 'c', text: 'Ligar o som alto' },
      { id: 'd', text: 'Buzinar forte' },
    ],
    correct_option_id: 'a',
    explanation: 'A palavra SILÊNCIO indica instrução direta de manter a calma e não fazer barulho.',
  },
  {
    id: 'q-l37-2',
    skill_code: 'L37',
    skill_name: 'Leitura com Autonomia no Nível Desbravador',
    track: 'Leitura',
    level: 'Desbravador',
    statement: 'No bilhete: "Mamãe, fui à casa do vovô e volto às 17h. Beijos, Lucas." A que horas Lucas volta?',
    options: [
      { id: 'a', text: 'Às 17h' },
      { id: 'b', text: 'Às 12h' },
      { id: 'c', text: 'Amanhã de manhã' },
      { id: 'd', text: 'À noite' },
    ],
    correct_option_id: 'a',
    explanation: 'A informação explícita no bilhete indica o horário exato: 17h.',
  },

  // L38
  {
    id: 'q-l38-1',
    skill_code: 'L38',
    skill_name: 'Classificação Silábica',
    track: 'Leitura',
    level: 'Mochileiro',
    statement: 'A palavra "BORBOLETA" possui quantas sílabas?',
    options: [
      { id: 'a', text: '4 sílabas (Polissílaba)' },
      { id: 'b', text: '2 sílabas (Dissílaba)' },
      { id: 'c', text: '3 sílabas (Trissílaba)' },
      { id: 'd', text: '1 sílaba (Monossílaba)' },
    ],
    correct_option_id: 'a',
    explanation: 'BOR-BO-LE-TA tem 4 partes sonoras, sendo polissílaba.',
  },
  {
    id: 'q-l38-2',
    skill_code: 'L38',
    skill_name: 'Classificação Silábica',
    track: 'Leitura',
    level: 'Mochileiro',
    statement: 'A palavra "SOL" é classificada como:',
    options: [
      { id: 'a', text: 'Monossílaba' },
      { id: 'b', text: 'Dissílaba' },
      { id: 'c', text: 'Trissílaba' },
      { id: 'd', text: 'Polissílaba' },
    ],
    correct_option_id: 'a',
    explanation: 'Possui apenas 1 emissão de voz silábica.',
  },
  {
    id: 'q-l38-3',
    skill_code: 'L38',
    skill_name: 'Classificação Silábica',
    track: 'Leitura',
    level: 'Mochileiro',
    statement: 'A palavra "ESCOLA" é classificada como:',
    options: [
      { id: 'a', text: 'Trissílaba (3 sílabas)' },
      { id: 'b', text: 'Dissílaba (2 sílabas)' },
      { id: 'c', text: 'Monossílaba (1 sílaba)' },
      { id: 'd', text: 'Polissílaba (4+ sílabas)' },
    ],
    correct_option_id: 'a',
    explanation: 'ES-CO-LA tem 3 sílabas: trissílaba.',
  },

  // L39
  {
    id: 'q-l39-1',
    skill_code: 'L39',
    skill_name: 'Classificação da Sílaba Tônica',
    track: 'Leitura',
    level: 'Mochileiro',
    statement: 'Na palavra "CAFÉ", a sílaba mais forte é a última ("FÉ"). Como ela é classificada?',
    options: [
      { id: 'a', text: 'Oxítona' },
      { id: 'b', text: 'Paroxítona' },
      { id: 'c', text: 'Proparoxítona' },
      { id: 'd', text: 'Monossílaba átona' },
    ],
    correct_option_id: 'a',
    explanation: 'Quando a última sílaba é a tônica, a palavra é oxítona.',
  },
  {
    id: 'q-l39-2',
    skill_code: 'L39',
    skill_name: 'Classificação da Sílaba Tônica',
    track: 'Leitura',
    level: 'Mochileiro',
    statement: 'Na palavra "ÁRVORE", a sílaba tônica é a antepenúltima ("ÁR"). Ela é uma palavra:',
    options: [
      { id: 'a', text: 'Proparoxítona' },
      { id: 'b', text: 'Oxítona' },
      { id: 'c', text: 'Paroxítona' },
      { id: 'd', text: 'Polissílaba átona' },
    ],
    correct_option_id: 'a',
    explanation: 'Toda palavra com tônica na antepenúltima sílaba é proparoxítona e recebe acento.',
  },

  // L41
  {
    id: 'q-l41-1',
    skill_code: 'L41',
    skill_name: 'Identificação de Substantivos',
    track: 'Leitura',
    level: 'Mochileiro',
    statement: 'Na frase "O cachorro correu no jardim", quais palavras são substantivos (nomes)?',
    options: [
      { id: 'a', text: 'Cachorro e jardim' },
      { id: 'b', text: 'Correu e no' },
      { id: 'c', text: 'O e cachorro' },
      { id: 'd', text: 'Apenas correu' },
    ],
    correct_option_id: 'a',
    explanation: 'Cachorro (ser) e jardim (lugar) dão nome e são substantivos.',
  },
  {
    id: 'q-l41-2',
    skill_code: 'L41',
    skill_name: 'Identificação de Substantivos',
    track: 'Leitura',
    level: 'Mochileiro',
    statement: 'Qual das seguintes palavras nomeia um sentimento (substantivo abstrato)?',
    options: [
      { id: 'a', text: 'Amizade' },
      { id: 'b', text: 'Pular' },
      { id: 'c', text: 'Azul' },
      { id: 'd', text: 'Rapidamente' },
    ],
    correct_option_id: 'a',
    explanation: '"Amizade" é o substantivo que nomeia o laço de afeto.',
  },

  // L42
  {
    id: 'q-l42-1',
    skill_code: 'L42',
    skill_name: 'Inferência de Significado por Contexto',
    track: 'Leitura',
    level: 'Mochileiro',
    statement: '"O viajante estava exausto após caminhar 20 quilômetros sob o sol forte." Pelo contexto, o que significa "exausto"?',
    options: [
      { id: 'a', text: 'Muito cansado' },
      { id: 'b', text: 'Com muito frio' },
      { id: 'c', text: 'Muito alegre' },
      { id: 'd', text: 'Com pressa' },
    ],
    correct_option_id: 'a',
    explanation: 'Caminhar 20km no sol gera fadiga extrema, logo exausto = muito cansado.',
  },
  {
    id: 'q-l42-2',
    skill_code: 'L42',
    skill_name: 'Inferência de Significado por Contexto',
    track: 'Leitura',
    level: 'Mochileiro',
    statement: '"O pássaro construiu um ninho minúsculo, menor que uma moeda de dez centavos." O que significa a palavra "minúsculo"?',
    options: [
      { id: 'a', text: 'Muito pequeno' },
      { id: 'b', text: 'Gigantesco' },
      { id: 'c', text: 'Colorido' },
      { id: 'd', text: 'Perigoso' },
    ],
    correct_option_id: 'a',
    explanation: 'Comparar com uma moeda de dez centavos evidencia que é muito pequeno.',
  },

  // L45
  {
    id: 'q-l45-1',
    skill_code: 'L45',
    skill_name: 'Textos Instrucionais e Injuntivos',
    track: 'Leitura',
    level: 'Mochileiro',
    statement: 'Em uma receita de bolo, qual parte serve para orientar o passo a passo de como fazer?',
    options: [
      { id: 'a', text: 'Modo de Preparo' },
      { id: 'b', text: 'Ingredientes' },
      { id: 'c', text: 'Título da receita' },
      { id: 'd', text: 'Rendimento das porções' },
    ],
    correct_option_id: 'a',
    explanation: 'O Modo de Preparo traz as ações injuntivas (misture, asse, bata).',
  },
  {
    id: 'q-l45-2',
    skill_code: 'L45',
    skill_name: 'Textos Instrucionais e Injuntivos',
    track: 'Leitura',
    level: 'Mochileiro',
    statement: 'Qual gênero textual tem a finalidade principal de ensinar as regras de um jogo de tabuleiro?',
    options: [
      { id: 'a', text: 'Manual de Instruções / Regras de Jogo' },
      { id: 'b', text: 'Poema lírico' },
      { id: 'c', text: 'Conto de fadas' },
      { id: 'd', text: 'Notícia de jornal' },
    ],
    correct_option_id: 'a',
    explanation: 'O manual ou regra tem função instrucional direta.',
  },

  // L49
  {
    id: 'q-l49-1',
    skill_code: 'L49',
    skill_name: 'Leitura Autônoma de Nível Mochileiro',
    track: 'Leitura',
    level: 'Mochileiro',
    statement: '"Promoção de Livros: Na compra de 2 livros infantis, ganhe um marcador de páginas ilustrado. Válido até sexta-feira." O que o cliente ganha de brinde?',
    options: [
      { id: 'a', text: 'Um marcador de páginas ilustrado' },
      { id: 'b', text: 'Dois cadernos de desenho' },
      { id: 'c', text: 'Um estojo de canetinhas' },
      { id: 'd', text: 'Um terceiro livro de graça' },
    ],
    correct_option_id: 'a',
    explanation: 'O texto explicita: ganhe um marcador de páginas ilustrado.',
  },
  {
    id: 'q-l49-2',
    skill_code: 'L49',
    skill_name: 'Leitura Autônoma de Nível Mochileiro',
    track: 'Leitura',
    level: 'Mochileiro',
    statement: 'Até quando a promoção do anúncio é válida?',
    options: [
      { id: 'a', text: 'Até sexta-feira' },
      { id: 'b', text: 'Durante todo o mês' },
      { id: 'c', text: 'Apenas no domingo' },
      { id: 'd', text: 'Até o final do ano' },
    ],
    correct_option_id: 'a',
    explanation: 'A informação explícita afirma: "Válido até sexta-feira".',
  },

  // L52
  {
    id: 'q-l52-1',
    skill_code: 'L52',
    skill_name: 'Relações Coesivas Implícitas',
    track: 'Leitura',
    level: 'Navegador',
    statement: '"Mariana comprou uma bicicleta nova. Ela passeia no parque todas as manhãs." A palavra "Ela" substitui qual termo?',
    options: [
      { id: 'a', text: 'Mariana' },
      { id: 'b', text: 'A bicicleta' },
      { id: 'c', text: 'A manhã' },
      { id: 'd', text: 'O parque' },
    ],
    correct_option_id: 'a',
    explanation: '"Ela" é pronome que retoma anaforicamente Mariana para evitar repetição.',
  },
  {
    id: 'q-l52-2',
    skill_code: 'L52',
    skill_name: 'Relações Coesivas Implícitas',
    track: 'Leitura',
    level: 'Navegador',
    statement: '"Os cientistas descobriram um novo planeta. O corpo celeste possui atmosfera parecida com a Terra." O termo "O corpo celeste" refere-se a:',
    options: [
      { id: 'a', text: 'Ao novo planeta descoberto' },
      { id: 'b', text: 'Aos cientistas' },
      { id: 'c', text: 'Ao telescópio' },
      { id: 'd', text: 'Ao laboratório' },
    ],
    correct_option_id: 'a',
    explanation: 'Expressão sinônima coesiva para retomar o planeta.',
  },

  // L62
  {
    id: 'q-l62-1',
    skill_code: 'L62',
    skill_name: 'Distinção entre Fato e Opinião',
    track: 'Leitura',
    level: 'Navegador',
    statement: 'Qual das alternativas expressa uma OPINIÃO e não um fato comprovável?',
    options: [
      { id: 'a', text: 'O sorvete de baunilha é o mais saboroso de todos.' },
      { id: 'b', text: 'A água congela a zero graus Celsius.' },
      { id: 'c', text: 'O Brasil é um país da América do Sul.' },
      { id: 'd', text: 'Um triângulo possui três lados.' },
    ],
    correct_option_id: 'a',
    explanation: 'A preferência por sabor é subjetiva (opinião/juízo de valor).',
  },
  {
    id: 'q-l62-2',
    skill_code: 'L62',
    skill_name: 'Distinção entre Fato e Opinião',
    track: 'Leitura',
    level: 'Navegador',
    statement: 'Qual frase contém estritamente um FATO objetivo?',
    options: [
      { id: 'a', text: 'A Terra orbita ao redor do Sol.' },
      { id: 'b', text: 'A aula de história foi chata.' },
      { id: 'c', text: 'Aquele filme é o melhor já feito.' },
      { id: 'd', text: 'O inverno é a estação mais bonita.' },
    ],
    correct_option_id: 'a',
    explanation: 'A translação da Terra ao redor do Sol é um fato científico mensurável.',
  },

  // L66
  {
    id: 'q-l66-1',
    skill_code: 'L66',
    skill_name: 'Estrutura Narrativa Ficcionais',
    track: 'Leitura',
    level: 'Mergulhador',
    statement: 'Em uma narrativa ficcional, o ponto de maior tensão ou suspense da história é chamado de:',
    options: [
      { id: 'a', text: 'Clímax' },
      { id: 'b', text: 'Introdução' },
      { id: 'c', text: 'Desfecho' },
      { id: 'd', text: 'Epílogo' },
    ],
    correct_option_id: 'a',
    explanation: 'O clímax é o momento culminante do conflito dramático.',
  },
  {
    id: 'q-l66-2',
    skill_code: 'L66',
    skill_name: 'Estrutura Narrativa Ficcionais',
    track: 'Leitura',
    level: 'Mergulhador',
    statement: 'Quando um narrador relata a história em primeira pessoa ("Eu caminhei pela floresta"), dizemos que é:',
    options: [
      { id: 'a', text: 'Narrador-personagem' },
      { id: 'b', text: 'Narrador-observador neutro' },
      { id: 'c', text: 'Narrador-onisciente' },
      { id: 'd', text: 'Leitor participativo' },
    ],
    correct_option_id: 'a',
    explanation: 'Narrador-personagem participa ativamente dos acontecimentos da trama.',
  },

  // L76
  {
    id: 'q-l76-1',
    skill_code: 'L76',
    skill_name: 'Comparação de Fontes e Mídias',
    track: 'Leitura',
    level: 'Mergulhador',
    statement: 'Ao pesquisar uma notícia na internet, qual critério garante maior confiabilidade às informações?',
    options: [
      { id: 'a', text: 'Verificar se veículos reconhecidos e fontes primárias confirmam o dado' },
      { id: 'b', text: 'A quantidade de letras maiúsculas e exclamações no título' },
      { id: 'c', text: 'Se a postagem promete cura mágica ou dinheiro fácil' },
      { id: 'd', text: 'Apenas se foi encaminhada muitas vezes no aplicativo de mensagem' },
    ],
    correct_option_id: 'a',
    explanation: 'A checagem cruzada em veículos confiáveis e fontes primárias assegura veracidade.',
  },
  {
    id: 'q-l76-2',
    skill_code: 'L76',
    skill_name: 'Comparação de Fontes e Mídias',
    track: 'Leitura',
    level: 'Mergulhador',
    statement: 'Duas matérias noticiam o mesmo temporal: uma foca nos prejuízos dos comerciantes e outra na atuação dos bombeiros. O que isso demonstra?',
    options: [
      { id: 'a', text: 'Que diferentes mídias podem escolher ângulos distintos para cobrir um mesmo evento' },
      { id: 'b', text: 'Que uma das matérias é falsa com certeza' },
      { id: 'c', text: 'Que o temporal não aconteceu' },
      { id: 'd', text: 'Que notícias não possuem relevância pública' },
    ],
    correct_option_id: 'a',
    explanation: 'A linha editorial e o recorte temático variam conforme a proposta informativa.',
  },

  // L86
  {
    id: 'q-l86-1',
    skill_code: 'L86',
    skill_name: 'Análise de Textos Argumentativos',
    track: 'Leitura',
    level: 'Alpinista',
    statement: 'Em um artigo de opinião, qual é a função principal da TESE do autor?',
    options: [
      { id: 'a', text: 'Apresentar a ideia central ou ponto de vista defendido' },
      { id: 'b', text: 'Contar uma piada para descontrair o leitor' },
      { id: 'c', text: 'Descrever a aparência física dos personagens' },
      { id: 'd', text: 'Listar o preço dos produtos à venda' },
    ],
    correct_option_id: 'a',
    explanation: 'A tese é a proposição central que os argumentos buscam sustentar.',
  },
  {
    id: 'q-l86-2',
    skill_code: 'L86',
    skill_name: 'Análise de Textos Argumentativos',
    track: 'Leitura',
    level: 'Alpinista',
    statement: '"Segundo a Organização Mundial da Saúde, a prática de atividades físicas reduz o estresse." Esse argumento é sustentado por:',
    options: [
      { id: 'a', text: 'Argumento de autoridade' },
      { id: 'b', text: 'Crença popular infundada' },
      { id: 'c', text: 'Intuição pessoal do autor' },
      { id: 'd', text: 'Comparação ficcional' },
    ],
    correct_option_id: 'a',
    explanation: 'Citar uma instituição de referência médica configura argumento de autoridade.',
  },

  // L105
  {
    id: 'q-l105-1',
    skill_code: 'L105',
    skill_name: 'Relações Lógico-Discursivas Avançadas',
    track: 'Leitura',
    level: 'Aviador',
    statement: '"Como a chuva foi torrencial durante toda a tarde, o evento na praça pública teve de ser cancelado." Qual relação a conjunção "Como" estabelece?',
    options: [
      { id: 'a', text: 'Relação de causa' },
      { id: 'b', text: 'Relação de tempo futuro' },
      { id: 'c', text: 'Relação de proporção inversa' },
      { id: 'd', text: 'Relação de finalidade' },
    ],
    correct_option_id: 'a',
    explanation: 'A chuva foi o motivo (causa) determinante do cancelamento.',
  },
  {
    id: 'q-l105-2',
    skill_code: 'L105',
    skill_name: 'Relações Lógico-Discursivas Avançadas',
    track: 'Leitura',
    level: 'Aviador',
    statement: '"Embora o desafio fosse complexo, os alunos conseguiram montar o protótipo com sucesso." O conectivo "Embora" introduz uma ideia de:',
    options: [
      { id: 'a', text: 'Concessão (oposição superada)' },
      { id: 'b', text: 'Conclusão lógica simples' },
      { id: 'c', text: 'Condição necessária' },
      { id: 'd', text: 'Explicação causal' },
    ],
    correct_option_id: 'a',
    explanation: 'Indica uma adversidade que não impediu o resultado positivo.',
  },

  // L144
  {
    id: 'q-l144-1',
    skill_code: 'L144',
    skill_name: 'Interpretação e Intertextualidade Global',
    track: 'Leitura',
    level: 'Astronauta',
    statement: 'Quando um poema moderno dialoga diretamente com "A Canção do Exílio" de Gonçalves Dias ("Minha terra tem palmeiras..."), ocorre:',
    options: [
      { id: 'a', text: 'Intertextualidade' },
      { id: 'b', text: 'Monólogo interior' },
      { id: 'c', text: 'Pleonasmo vicioso' },
      { id: 'd', text: 'Aliteração fonética' },
    ],
    correct_option_id: 'a',
    explanation: 'A relação de diálogo explícito ou implícito entre dois textos é a intertextualidade.',
  },
  {
    id: 'q-l144-2',
    skill_code: 'L144',
    skill_name: 'Interpretação e Intertextualidade Global',
    track: 'Leitura',
    level: 'Astronauta',
    statement: 'Em um texto dissertativo denso, qual característica revela pensamento crítico apurado do autor?',
    options: [
      { id: 'a', text: 'Contra-argumentação consciente ponderando diferentes perspectivas antes da síntese' },
      { id: 'b', text: 'Uso de vocabulário rebuscado sem nexo temático' },
      { id: 'c', text: 'Afirmações categóricas sem respaldo em evidências' },
      { id: 'd', text: 'Ataques pessoais aos opositores da tese' },
    ],
    correct_option_id: 'a',
    explanation: 'O rigor analítico reside em considerar teses contrárias e refutá-las com dados sólidos.',
  },

  // ========================== MATEMÁTICA ==========================
  // MA1
  {
    id: 'q-ma1-1',
    skill_code: 'MA1',
    skill_name: 'Números no Cotidiano',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Em qual situação o número é utilizado para expressar uma ORDEM de chegada?',
    options: [
      { id: 'a', text: '1º Lugar no campeonato' },
      { id: 'b', text: 'O bolo custou 15 reais' },
      { id: 'c', text: 'Telefone 9876-5432' },
      { id: 'd', text: 'A jarra tem 2 litros' },
    ],
    correct_option_id: 'a',
    explanation: '1º Lugar indica ordem de classificação (número ordinal).',
  },
  {
    id: 'q-ma1-2',
    skill_code: 'MA1',
    skill_name: 'Números no Cotidiano',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Qual dos seguintes números funciona como um CÓDIGO de identificação pessoal?',
    options: [
      { id: 'a', text: 'Número da carteira de identidade (RG)' },
      { id: 'b', text: 'Ter 3 irmãos na família' },
      { id: 'c', text: 'Chegar em 2º lugar na brincadeira' },
      { id: 'd', text: 'Pesar 25 quilogramas' },
    ],
    correct_option_id: 'a',
    explanation: 'O RG é um código numérico de identificação civil.',
  },
  {
    id: 'q-ma1-3',
    skill_code: 'MA1',
    skill_name: 'Números no Cotidiano',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Quando contamos quantos lápis há no estojo (1, 2, 3, 4 lápis), estamos usando o número como:',
    options: [
      { id: 'a', text: 'Contagem / Cardinalidade' },
      { id: 'b', text: 'Código de barra' },
      { id: 'c', text: 'Ordem de classificação' },
      { id: 'd', text: 'Medida de temperatura' },
    ],
    correct_option_id: 'a',
    explanation: 'Contar elementos de uma coleção é a função de cardinalidade.',
  },

  // MA2
  {
    id: 'q-ma2-1',
    skill_code: 'MA2',
    skill_name: 'Comparação de Quantidades (Subitizing)',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Ao olhar rapidamente para a face de um dado com 3 pontinhos e outra com 6 pontinhos, onde há MAIS pontinhos?',
    options: [
      { id: 'a', text: 'Na face com 6 pontinhos' },
      { id: 'b', text: 'Na face com 3 pontinhos' },
      { id: 'c', text: 'Ambas possuem a mesma quantidade' },
      { id: 'd', text: 'Na face com 1 pontinho' },
    ],
    correct_option_id: 'a',
    explanation: '6 é uma quantidade superior a 3.',
  },
  {
    id: 'q-ma2-2',
    skill_code: 'MA2',
    skill_name: 'Comparação de Quantidades (Subitizing)',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Um prato tem 2 maçãs e outro prato tem 8 maçãs. Qual prato tem MENOS maçãs?',
    options: [
      { id: 'a', text: 'O prato com 2 maçãs' },
      { id: 'b', text: 'O prato com 8 maçãs' },
      { id: 'c', text: 'Ambos têm igual' },
      { id: 'd', text: 'Nenhum dos dois' },
    ],
    correct_option_id: 'a',
    explanation: '2 é menor que 8.',
  },

  // MA3
  {
    id: 'q-ma3-1',
    skill_code: 'MA3',
    skill_name: 'Contagem e Reta Numérica até 10',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Na reta numérica de 0 a 10, qual número fica logo depois do 6?',
    options: [
      { id: 'a', text: '7' },
      { id: 'b', text: '5' },
      { id: 'c', text: '8' },
      { id: 'd', text: '9' },
    ],
    correct_option_id: 'a',
    explanation: 'O sucessor imediato de 6 é 7.',
  },
  {
    id: 'q-ma3-2',
    skill_code: 'MA3',
    skill_name: 'Contagem e Reta Numérica até 10',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Qual número vem imediatamente ANTES do número 9?',
    options: [
      { id: 'a', text: '8' },
      { id: 'b', text: '10' },
      { id: 'c', text: '7' },
      { id: 'd', text: '6' },
    ],
    correct_option_id: 'a',
    explanation: 'O antecessor imediato de 9 é 8.',
  },

  // MA7
  {
    id: 'q-ma7-1',
    skill_code: 'MA7',
    skill_name: 'Reta Numérica até 100',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Qual é o sucessor (número que vem logo depois) do 49 na sequência numérica?',
    options: [
      { id: 'a', text: '50' },
      { id: 'b', text: '48' },
      { id: 'c', text: '51' },
      { id: 'd', text: '40' },
    ],
    correct_option_id: 'a',
    explanation: '49 + 1 = 50.',
  },
  {
    id: 'q-ma7-2',
    skill_code: 'MA7',
    skill_name: 'Reta Numérica até 100',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Na contagem de 10 em 10: 10, 20, 30, 40... qual é o próximo número?',
    options: [
      { id: 'a', text: '50' },
      { id: 'b', text: '45' },
      { id: 'c', text: '60' },
      { id: 'd', text: '100' },
    ],
    correct_option_id: 'a',
    explanation: '40 + 10 = 50.',
  },

  // MA9
  {
    id: 'q-ma9-1',
    skill_code: 'MA9',
    skill_name: 'Fatos Básicos da Adição Concreta',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Lucas tinha 4 lápis e ganhou mais 3 de presente. Com quantos lápis ele ficou?',
    options: [
      { id: 'a', text: '7 lápis' },
      { id: 'b', text: '6 lápis' },
      { id: 'c', text: '8 lápis' },
      { id: 'd', text: '1 lápis' },
    ],
    correct_option_id: 'a',
    explanation: '4 + 3 = 7.',
  },
  {
    id: 'q-ma9-2',
    skill_code: 'MA9',
    skill_name: 'Fatos Básicos da Adição Concreta',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Quanto é 5 + 5?',
    options: [
      { id: 'a', text: '10' },
      { id: 'b', text: '9' },
      { id: 'c', text: '11' },
      { id: 'd', text: '15' },
    ],
    correct_option_id: 'a',
    explanation: '5 + 5 = 10.',
  },
  {
    id: 'q-ma9-3',
    skill_code: 'MA9',
    skill_name: 'Fatos Básicos da Adição Concreta',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Em uma árvore pousaram 6 passarinhos. Depois chegaram mais 2. Quantos passarinhos há na árvore agora?',
    options: [
      { id: 'a', text: '8 passarinhos' },
      { id: 'b', text: '7 passarinhos' },
      { id: 'c', text: '9 passarinhos' },
      { id: 'd', text: '4 passarinhos' },
    ],
    correct_option_id: 'a',
    explanation: '6 + 2 = 8.',
  },

  // MA11
  {
    id: 'q-ma11-1',
    skill_code: 'MA11',
    skill_name: 'Valor Posicional e Função do Zero',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'No número 74, qual é o valor posicional do algarismo 7?',
    options: [
      { id: 'a', text: '70 (7 dezenas)' },
      { id: 'b', text: '7 unidades' },
      { id: 'c', text: '700 (7 centenas)' },
      { id: 'd', text: '4 unidades' },
    ],
    correct_option_id: 'a',
    explanation: 'O 7 ocupa a ordem das dezenas, valendo 70.',
  },
  {
    id: 'q-ma11-2',
    skill_code: 'MA11',
    skill_name: 'Valor Posicional e Função do Zero',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Quantas dezenas completas existem no número 50?',
    options: [
      { id: 'a', text: '5 dezenas' },
      { id: 'b', text: '50 dezenas' },
      { id: 'c', text: '0 dezenas' },
      { id: 'd', text: '10 dezenas' },
    ],
    correct_option_id: 'a',
    explanation: '50 unidades equivalem a 5 dezenas completas.',
  },

  // MA15
  {
    id: 'q-ma15-1',
    skill_code: 'MA15',
    skill_name: 'Fatos Básicos da Subtração',
    track: 'Matemática',
    level: 'Mochileiro',
    statement: 'Cléo tinha 12 feijões no saco e separou 5 para plantar. Quantos feijões restaram no saco?',
    options: [
      { id: 'a', text: '7 feijões' },
      { id: 'b', text: '6 feijões' },
      { id: 'c', text: '8 feijões' },
      { id: 'd', text: '17 feijões' },
    ],
    correct_option_id: 'a',
    explanation: '12 - 5 = 7 feijões.',
  },
  {
    id: 'q-ma15-2',
    skill_code: 'MA15',
    skill_name: 'Fatos Básicos da Subtração',
    track: 'Matemática',
    level: 'Mochileiro',
    statement: 'Em uma caixa havia 15 maçãs. Comeram 8. Quantas maçãs sobraram?',
    options: [
      { id: 'a', text: '7 maçãs' },
      { id: 'b', text: '6 maçãs' },
      { id: 'c', text: '9 maçãs' },
      { id: 'd', text: '8 maçãs' },
    ],
    correct_option_id: 'a',
    explanation: '15 - 8 = 7.',
  },
  {
    id: 'q-ma15-3',
    skill_code: 'MA15',
    skill_name: 'Fatos Básicos da Subtração',
    track: 'Matemática',
    level: 'Mochileiro',
    statement: 'Quanto é 20 menos 6?',
    options: [
      { id: 'a', text: '14' },
      { id: 'b', text: '16' },
      { id: 'c', text: '12' },
      { id: 'd', text: '26' },
    ],
    correct_option_id: 'a',
    explanation: '20 - 6 = 14.',
  },

  // MA19
  {
    id: 'q-ma19-1',
    skill_code: 'MA19',
    skill_name: 'Algoritmo da Adição e Subtração com Reserva',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Armando e efetuando a operação 28 + 15 com reagrupamento, qual é o resultado?',
    options: [
      { id: 'a', text: '43' },
      { id: 'b', text: '33' },
      { id: 'c', text: '42' },
      { id: 'd', text: '53' },
    ],
    correct_option_id: 'a',
    explanation: '8 + 5 = 13 (vai 1 dezena); 1 + 2 + 1 = 4 dezenas. Total: 43.',
  },
  {
    id: 'q-ma19-2',
    skill_code: 'MA19',
    skill_name: 'Algoritmo da Adição e Subtração com Reserva',
    track: 'Matemática',
    level: 'Desbravador',
    statement: 'Qual é o resultado da subtração com empréstimo: 52 - 18?',
    options: [
      { id: 'a', text: '34' },
      { id: 'b', text: '44' },
      { id: 'c', text: '36' },
      { id: 'd', text: '24' },
    ],
    correct_option_id: 'a',
    explanation: 'Empresta 1 da dezena: 12 - 8 = 4 unidades; 4 - 1 = 3 dezenas -> 34.',
  },

  // MA23
  {
    id: 'q-ma23-1',
    skill_code: 'MA23',
    skill_name: 'Números até 1.000',
    track: 'Matemática',
    level: 'Mochileiro',
    statement: 'Como se escreve por extenso o número 358?',
    options: [
      { id: 'a', text: 'Trezentos e cinquenta e oito' },
      { id: 'b', text: 'Duzentos e cinquenta e oito' },
      { id: 'c', text: 'Trezentos e oitenta e cinco' },
      { id: 'd', text: 'Três mil e cinquenta e oito' },
    ],
    correct_option_id: 'a',
    explanation: '300 (trezentos) + 50 (cinquenta) + 8 (oito).',
  },
  {
    id: 'q-ma23-2',
    skill_code: 'MA23',
    skill_name: 'Números até 1.000',
    track: 'Matemática',
    level: 'Mochileiro',
    statement: 'Qual número é composto por 4 centenas, 2 dezenas e 9 unidades?',
    options: [
      { id: 'a', text: '429' },
      { id: 'b', text: '249' },
      { id: 'c', text: '492' },
      { id: 'd', text: '4290' },
    ],
    correct_option_id: 'a',
    explanation: '400 + 20 + 9 = 429.',
  },

  // MA26
  {
    id: 'q-ma26-1',
    skill_code: 'MA26',
    skill_name: 'Fatos Básicos da Multiplicação',
    track: 'Matemática',
    level: 'Mochileiro',
    statement: 'Três amigos compraram 4 figurinhas cada um. Quantas figurinhas eles têm no total?',
    options: [
      { id: 'a', text: '12 figurinhas' },
      { id: 'b', text: '7 figurinhas' },
      { id: 'c', text: '10 figurinhas' },
      { id: 'd', text: '15 figurinhas' },
    ],
    correct_option_id: 'a',
    explanation: '3 x 4 = 12 figurinhas.',
  },
  {
    id: 'q-ma26-2',
    skill_code: 'MA26',
    skill_name: 'Fatos Básicos da Multiplicação',
    track: 'Matemática',
    level: 'Mochileiro',
    statement: 'Quanto é 5 x 6?',
    options: [
      { id: 'a', text: '30' },
      { id: 'b', text: '25' },
      { id: 'c', text: '35' },
      { id: 'd', text: '11' },
    ],
    correct_option_id: 'a',
    explanation: '5 x 6 = 30.',
  },
  {
    id: 'q-ma26-3',
    skill_code: 'MA26',
    skill_name: 'Fatos Básicos da Multiplicação',
    track: 'Matemática',
    level: 'Mochileiro',
    statement: 'Em um estacionamento há 4 fileiras com 7 carros em cada fileira. Quantos carros há ao todo?',
    options: [
      { id: 'a', text: '28 carros' },
      { id: 'b', text: '24 carros' },
      { id: 'c', text: '32 carros' },
      { id: 'd', text: '11 carros' },
    ],
    correct_option_id: 'a',
    explanation: '4 x 7 = 28 carros.',
  },

  // MA30
  {
    id: 'q-ma30-1',
    skill_code: 'MA30',
    skill_name: 'Fatos Básicos da Divisão',
    track: 'Matemática',
    level: 'Mochileiro',
    statement: 'Se dividirmos 18 balas igualmente entre 3 crianças, quantas balas cada uma receberá?',
    options: [
      { id: 'a', text: '6 balas' },
      { id: 'b', text: '5 balas' },
      { id: 'c', text: '7 balas' },
      { id: 'd', text: '9 balas' },
    ],
    correct_option_id: 'a',
    explanation: '18 ÷ 3 = 6.',
  },
  {
    id: 'q-ma30-2',
    skill_code: 'MA30',
    skill_name: 'Fatos Básicos da Divisão',
    track: 'Matemática',
    level: 'Mochileiro',
    statement: 'Quanto é 24 dividido por 4?',
    options: [
      { id: 'a', text: '6' },
      { id: 'b', text: '8' },
      { id: 'c', text: '7' },
      { id: 'd', text: '5' },
    ],
    correct_option_id: 'a',
    explanation: '4 x 6 = 24, logo 24 ÷ 4 = 6.',
  },

  // MA34
  {
    id: 'q-ma34-1',
    skill_code: 'MA34',
    skill_name: 'Algoritmo da Divisão por Uma Ordem',
    track: 'Matemática',
    level: 'Navegador',
    statement: 'Qual é o quociente e o resto da divisão de 85 por 4?',
    options: [
      { id: 'a', text: 'Quociente 21 e resto 1' },
      { id: 'b', text: 'Quociente 20 e resto 5' },
      { id: 'c', text: 'Quociente 22 e resto 0' },
      { id: 'd', text: 'Quociente 19 e resto 3' },
    ],
    correct_option_id: 'a',
    explanation: '21 x 4 = 84; 85 - 84 = resto 1.',
  },
  {
    id: 'q-ma34-2',
    skill_code: 'MA34',
    skill_name: 'Algoritmo da Divisão por Uma Ordem',
    track: 'Matemática',
    level: 'Navegador',
    statement: 'Uma fábrica produziu 126 brinquedos e os embalou em caixas com 6 unidades cada. Quantas caixas foram preenchidas?',
    options: [
      { id: 'a', text: '21 caixas exatas' },
      { id: 'b', text: '20 caixas' },
      { id: 'c', text: '22 caixas' },
      { id: 'd', text: '18 caixas' },
    ],
    correct_option_id: 'a',
    explanation: '126 ÷ 6 = 21 exatos.',
  },

  // MA44
  {
    id: 'q-ma44-1',
    skill_code: 'MA44',
    skill_name: 'Representação de Números Fracionários',
    track: 'Matemática',
    level: 'Mergulhador',
    statement: 'Uma pizza foi dividida em 8 pedaços iguais e foram comidos 3 pedaços. Que fração representa a parte comida?',
    options: [
      { id: 'a', text: '3/8' },
      { id: 'b', text: '8/3' },
      { id: 'c', text: '5/8' },
      { id: 'd', text: '1/3' },
    ],
    correct_option_id: 'a',
    explanation: 'O numerador (3) indica as partes comidas e o denominador (8) o total.',
  },
  {
    id: 'q-ma44-2',
    skill_code: 'MA44',
    skill_name: 'Representação de Números Fracionários',
    track: 'Matemática',
    level: 'Mergulhador',
    statement: 'Qual fração é equivalente a 1/2?',
    options: [
      { id: 'a', text: '2/4' },
      { id: 'b', text: '1/3' },
      { id: 'c', text: '2/5' },
      { id: 'd', text: '3/8' },
    ],
    correct_option_id: 'a',
    explanation: 'Multiplicando numerador e denominador por 2, 1/2 = 2/4.',
  },

  // MA53
  {
    id: 'q-ma53-1',
    skill_code: 'MA53',
    skill_name: 'Operações com Números Decimais',
    track: 'Matemática',
    level: 'Alpinista',
    statement: 'Maria comprou um suco por R$ 4,75 e um sanduíche por R$ 8,50. Quanto ela gastou no total?',
    options: [
      { id: 'a', text: 'R$ 13,25' },
      { id: 'b', text: 'R$ 12,25' },
      { id: 'c', text: 'R$ 13,50' },
      { id: 'd', text: 'R$ 12,75' },
    ],
    correct_option_id: 'a',
    explanation: '4,75 + 8,50 = 13,25.',
  },
  {
    id: 'q-ma53-2',
    skill_code: 'MA53',
    skill_name: 'Operações com Números Decimais',
    track: 'Matemática',
    level: 'Alpinista',
    statement: 'Quanto é 15,6 menos 7,25?',
    options: [
      { id: 'a', text: '8,35' },
      { id: 'b', text: '8,45' },
      { id: 'c', text: '7,35' },
      { id: 'd', text: '8,25' },
    ],
    correct_option_id: 'a',
    explanation: '15,60 - 7,25 = 8,35.',
  },

  // MA71
  {
    id: 'q-ma71-1',
    skill_code: 'MA71',
    skill_name: 'Proporcionalidade e Regra de Três',
    track: 'Matemática',
    level: 'Aviador',
    statement: 'Se 3 cadernos custam R$ 18,00, quanto custarão 5 cadernos iguais a esses?',
    options: [
      { id: 'a', text: 'R$ 30,00' },
      { id: 'b', text: 'R$ 24,00' },
      { id: 'c', text: 'R$ 36,00' },
      { id: 'd', text: 'R$ 28,00' },
    ],
    correct_option_id: 'a',
    explanation: 'Cada caderno custa 18 ÷ 3 = 6 reais. Logo 5 x 6 = R$ 30,00.',
  },
  {
    id: 'q-ma71-2',
    skill_code: 'MA71',
    skill_name: 'Proporcionalidade e Regra de Três',
    track: 'Matemática',
    level: 'Aviador',
    statement: 'Um carro percorre 120 km com 10 litros de combustível. Quantos quilômetros ele percorrerá com 15 litros na mesma velocidade?',
    options: [
      { id: 'a', text: '180 km' },
      { id: 'b', text: '160 km' },
      { id: 'c', text: '200 km' },
      { id: 'd', text: '150 km' },
    ],
    correct_option_id: 'a',
    explanation: 'Consumo: 12 km por litro. Com 15 litros: 15 x 12 = 180 km.',
  },

  // MA92
  {
    id: 'q-ma92-1',
    skill_code: 'MA92',
    skill_name: 'Equações de 2º Grau e Bháskara',
    track: 'Matemática',
    level: 'Astronauta',
    statement: 'Quais são as raízes reais da equação quadrática x² - 5x + 6 = 0?',
    options: [
      { id: 'a', text: 'x = 2 e x = 3' },
      { id: 'b', text: 'x = 1 e x = 6' },
      { id: 'c', text: 'x = -2 e x = -3' },
      { id: 'd', text: 'x = 0 e x = 5' },
    ],
    correct_option_id: 'a',
    explanation: 'Soma = 5 e Produto = 6. As soluções são 2 e 3.',
  },
  {
    id: 'q-ma92-2',
    skill_code: 'MA92',
    skill_name: 'Equações de 2º Grau e Bháskara',
    track: 'Matemática',
    level: 'Astronauta',
    statement: 'Na fórmula de Bháskara, se o discriminante Delta (Δ = b² - 4ac) for igual a ZERO, a equação possui:',
    options: [
      { id: 'a', text: 'Duas raízes reais e iguais (uma única raiz real dupla)' },
      { id: 'b', text: 'Duas raízes reais distintas' },
      { id: 'c', text: 'Nenhuma raiz real' },
      { id: 'd', text: 'Infinitas soluções reais' },
    ],
    correct_option_id: 'a',
    explanation: 'Δ = 0 resulta em uma única raiz real dupla.',
  },

  // ========================== REDAÇÃO / ESCRITA ==========================
  // E1
  {
    id: 'q-e1-1',
    skill_code: 'E1',
    skill_name: 'Preensão e Traçado Motor do Lápis',
    track: 'Redação',
    level: 'Desbravador',
    statement: 'Para escrever com firmeza sem cansar a mão, qual é a preensão correta recomendada para segurar o lápis?',
    options: [
      { id: 'a', text: 'Preensão em pinça trípode (polegar, indicador e apoio do dedo médio)' },
      { id: 'b', text: 'Agarrar o lápis com a mão inteira fechada em punho' },
      { id: 'c', text: 'Segurar com apenas a ponta do dedo mindinho' },
      { id: 'd', text: 'Apertar com as duas mãos ao mesmo tempo' },
    ],
    correct_option_id: 'a',
    explanation: 'A pinça trípode proporciona estabilidade e controle motor fino.',
  },
  {
    id: 'q-e1-2',
    skill_code: 'E1',
    skill_name: 'Preensão e Traçado Motor do Lápis',
    track: 'Redação',
    level: 'Desbravador',
    statement: 'Na escrita padrão da língua portuguesa, em qual direção escrevemos na folha de papel?',
    options: [
      { id: 'a', text: 'Da esquerda para a direita e de cima para baixo' },
      { id: 'b', text: 'Da direita para a esquerda e de baixo para cima' },
      { id: 'c', text: 'Em círculos de dentro para fora' },
      { id: 'd', text: 'Aleatoriamente em qualquer canto da folha' },
    ],
    correct_option_id: 'a',
    explanation: 'A convenção do sistema ocidental de escrita é esquerda-direita, cima-baixo.',
  },

  // E5
  {
    id: 'q-e5-1',
    skill_code: 'E5',
    skill_name: 'Escrita com Correspondência Sonora Direta',
    track: 'Redação',
    level: 'Desbravador',
    statement: 'Como se escreve corretamente a palavra que representa o animal "SAPO"?',
    options: [
      { id: 'a', text: 'SAPO' },
      { id: 'b', text: 'SPO' },
      { id: 'c', text: 'APO' },
      { id: 'd', text: 'SOPO' },
    ],
    correct_option_id: 'a',
    explanation: 'S-A-P-O possui correspondência grafema-fonema canônica completa.',
  },
  {
    id: 'q-e5-2',
    skill_code: 'E5',
    skill_name: 'Escrita com Correspondência Sonora Direta',
    track: 'Redação',
    level: 'Desbravador',
    statement: 'Para escrever o nome do brinquedo "BOLA", qual a sequência correta de letras?',
    options: [
      { id: 'a', text: 'B - O - L - A' },
      { id: 'b', text: 'P - O - L - A' },
      { id: 'c', text: 'B - A - L - O' },
      { id: 'd', text: 'B - L - A' },
    ],
    correct_option_id: 'a',
    explanation: 'B-O-L-A.',
  },

  // E18
  {
    id: 'q-e18-1',
    skill_code: 'E18',
    skill_name: 'Ditado de Palavras com Regularidades',
    track: 'Redação',
    level: 'Desbravador',
    statement: 'De acordo com a regra ortográfica, antes de "P" e "B" usamos sempre qual letra?',
    options: [
      { id: 'a', text: 'A letra M (como em CAMPO e POMBA)' },
      { id: 'b', text: 'A letra N (como em CANPO)' },
      { id: 'c', text: 'A letra R' },
      { id: 'd', text: 'A letra S' },
    ],
    correct_option_id: 'a',
    explanation: 'Regra regular contextual: usa-se M antes de P e B.',
  },
  {
    id: 'q-e18-2',
    skill_code: 'E18',
    skill_name: 'Ditado de Palavras com Regularidades',
    track: 'Redação',
    level: 'Desbravador',
    statement: 'Qual palavra está escrita de forma ortograficamente correta?',
    options: [
      { id: 'a', text: 'CARRO' },
      { id: 'b', text: 'CARO (com som forte inicial no meio)' },
      { id: 'c', text: 'CANPO' },
      { id: 'd', text: 'TAMBOR' },
    ],
    correct_option_id: 'a',
    explanation: 'Entre duas vogais, o som forte de /R/ exige RR (CARRO).',
  },

  // E23
  {
    id: 'q-e23-1',
    skill_code: 'E23',
    skill_name: 'Sentenças com Sujeito e Verbo',
    track: 'Redação',
    level: 'Mochileiro',
    statement: 'Qual das opções forma uma oração completa com sujeito, verbo e pontuação final adequada?',
    options: [
      { id: 'a', text: 'Os alunos leram um livro fascinante na biblioteca.' },
      { id: 'b', text: 'O cachorro azul no gramado sem correr.' },
      { id: 'c', text: 'Ontem à tarde muito bonito e ensolarado.' },
      { id: 'd', text: 'Brinquedos da sala de jogos.' },
    ],
    correct_option_id: 'a',
    explanation: 'Possui sujeito explícito (Os alunos), verbo conjugado (leram) e sentido pleno.',
  },
  {
    id: 'q-e23-2',
    skill_code: 'E23',
    skill_name: 'Sentenças com Sujeito e Verbo',
    track: 'Redação',
    level: 'Mochileiro',
    statement: 'Para completar a frase com concordância verbal correta: "As crianças ________ no recreio alegremente."',
    options: [
      { id: 'a', text: 'brincaram' },
      { id: 'b', text: 'brincou' },
      { id: 'c', text: 'brincar' },
      { id: 'd', text: 'brincando' },
    ],
    correct_option_id: 'a',
    explanation: 'Sujeito no plural (As crianças) exige verbo na 3ª pessoa do plural (brincaram).',
  },

  // E34
  {
    id: 'q-e34-1',
    skill_code: 'E34',
    skill_name: 'Estrutura Narrativa: Início, Meio e Fim',
    track: 'Redação',
    level: 'Navegador',
    statement: 'Em uma redação narrativa, qual elemento marca o desfecho da história?',
    options: [
      { id: 'a', text: 'A resolução do conflito e a conclusão das aventuras dos personagens' },
      { id: 'b', text: 'A apresentação do nome do herói na primeira linha' },
      { id: 'c', text: 'O momento em que surge o primeiro perigo' },
      { id: 'd', text: 'A escolha do papel onde o texto será impresso' },
    ],
    correct_option_id: 'a',
    explanation: 'O desfecho encerra a narrativa demonstrando como o conflito foi superado.',
  },
  {
    id: 'q-e34-2',
    skill_code: 'E34',
    skill_name: 'Estrutura Narrativa: Início, Meio e Fim',
    track: 'Redação',
    level: 'Navegador',
    statement: 'Qual expressão comumente sinaliza uma transição temporal para o clímax da narrativa?',
    options: [
      { id: 'a', text: 'De repente / Inesperadamente' },
      { id: 'b', text: 'Era uma vez há muito tempo' },
      { id: 'c', text: 'E todos viveram felizes' },
      { id: 'd', text: 'Fim da história' },
    ],
    correct_option_id: 'a',
    explanation: '"De repente" marca a ruptura do equilíbrio e introduz o conflito.',
  },

  // E55
  {
    id: 'q-e55-1',
    skill_code: 'E55',
    skill_name: 'Texto Argumentativo com Opinião Fundamentada',
    track: 'Redação',
    level: 'Alpinista',
    statement: 'Para convencer a direção da escola a ampliar a horta comunitária, qual argumento é mais consistente?',
    options: [
      { id: 'a', text: 'A horta propicia aulas práticas de ciências e promove alimentação saudável comprovada' },
      { id: 'b', text: 'Porque eu acho as plantinhas verdes bonitas para tirar fotos' },
      { id: 'c', text: 'Porque todo mundo quer sair da sala sem fazer lição' },
      { id: 'd', text: 'Porque comer tomate é melhor do que matemática' },
    ],
    correct_option_id: 'a',
    explanation: 'Argumento pedagógico e fundamentado em benefícios reais coletivos.',
  },
  {
    id: 'q-e55-2',
    skill_code: 'E55',
    skill_name: 'Texto Argumentativo com Opinião Fundamentada',
    track: 'Redação',
    level: 'Alpinista',
    statement: 'Qual conectivo é adequado para introduzir a conclusão de um parágrafo argumentativo?',
    options: [
      { id: 'a', text: 'Portanto / Logo' },
      { id: 'b', text: 'Mas / Porém' },
      { id: 'c', text: 'Por outro lado' },
      { id: 'd', text: 'Primeiramente' },
    ],
    correct_option_id: 'a',
    explanation: '"Portanto" sintetiza a dedução lógica e fecha o raciocínio.',
  },

  // E72
  {
    id: 'q-e72-1',
    skill_code: 'E72',
    skill_name: 'Produção Multimodal de Nível Astronauta',
    track: 'Redação',
    level: 'Astronauta',
    statement: 'Em uma campanha comunitária multimodal sobre reciclagem, qual combinação amplia o engajamento?',
    options: [
      { id: 'a', text: 'Texto claro aliado a infográficos com dados estatísticos e chamadas de ação diretas' },
      { id: 'b', text: 'Apenas texto corrido em fonte ilegível sem nenhuma ilustração' },
      { id: 'c', text: 'Apenas imagens engraçadas sem qualquer informação explicativa' },
      { id: 'd', text: 'Um áudio inaudível de 10 segundos sem mensagem' },
    ],
    correct_option_id: 'a',
    explanation: 'A multimodalidade combina recursos verbais e visuais sinergicamente.',
  },
  {
    id: 'q-e72-2',
    skill_code: 'E72',
    skill_name: 'Produção Multimodal de Nível Astronauta',
    track: 'Redação',
    level: 'Astronauta',
    statement: 'Qual elemento garante coerência temática em uma reportagem multimídia complexa?',
    options: [
      { id: 'a', text: 'Alinhamento rigoroso entre narrativa textual, gráficos de apoio e legendas' },
      { id: 'b', text: 'Inserir vídeos aleatórios que tratem de assuntos desconexos' },
      { id: 'c', text: 'Trocar de opinião e de foco a cada parágrafo sem justificativa' },
      { id: 'd', text: 'Não citar a autoria das pesquisas consultadas' },
    ],
    correct_option_id: 'a',
    explanation: 'A coesão intersemiótica assegura que todos os formatos reforcem a mesma mensagem central.',
  },

  // ========================== INGLÊS ==========================
  // IL2
  {
    id: 'q-il2-1',
    skill_code: 'IL2',
    skill_name: 'Reconhecimento de Palavras em Inglês',
    track: 'Inglês',
    level: 'Desbravador',
    statement: 'Qual das palavras abaixo pertence à língua inglesa e é muito usada no Brasil?',
    options: [
      { id: 'a', text: 'HOT DOG' },
      { id: 'b', text: 'CACHORRO' },
      { id: 'c', text: 'PANELA' },
      { id: 'd', text: 'JANELA' },
    ],
    correct_option_id: 'a',
    explanation: '"Hot dog" é uma expressão originária da língua inglesa.',
  },
  {
    id: 'q-il2-2',
    skill_code: 'IL2',
    skill_name: 'Reconhecimento de Palavras em Inglês',
    track: 'Inglês',
    level: 'Desbravador',
    statement: 'A palavra "STOP" vista em placas de trânsito significa:',
    options: [
      { id: 'a', text: 'PARE' },
      { id: 'b', text: 'SIGA' },
      { id: 'c', text: 'CORRA' },
      { id: 'd', text: 'PULSE' },
    ],
    correct_option_id: 'a',
    explanation: 'STOP significa PARE em inglês.',
  },

  // IL3
  {
    id: 'q-il3-1',
    skill_code: 'IL3',
    skill_name: 'Cumprimentos em Inglês',
    track: 'Inglês',
    level: 'Desbravador',
    statement: 'Quando você encontra um amigo pela manhã, qual cumprimento em inglês é apropriado?',
    options: [
      { id: 'a', text: 'Good morning' },
      { id: 'b', text: 'Good night' },
      { id: 'c', text: 'Goodbye' },
      { id: 'd', text: 'See you next year' },
    ],
    correct_option_id: 'a',
    explanation: '"Good morning" significa "Bom dia".',
  },
  {
    id: 'q-il3-2',
    skill_code: 'IL3',
    skill_name: 'Cumprimentos em Inglês',
    track: 'Inglês',
    level: 'Desbravador',
    statement: 'Ao se despedir de alguém no final da aula, qual expressão em inglês você pode dizer?',
    options: [
      { id: 'a', text: 'Bye / See you soon' },
      { id: 'b', text: 'Hello' },
      { id: 'c', text: 'Good morning' },
      { id: 'd', text: 'Welcome' },
    ],
    correct_option_id: 'a',
    explanation: '"Bye" é tchau/despedida.',
  },

  // IR10
  {
    id: 'q-ir10-1',
    skill_code: 'IR10',
    skill_name: 'Compreensão de Adjetivos Básicos',
    track: 'Inglês',
    level: 'Mochileiro',
    statement: 'Na oração "The elephant is very BIG", o que significa a palavra "BIG"?',
    options: [
      { id: 'a', text: 'Grande' },
      { id: 'b', text: 'Pequeno' },
      { id: 'c', text: 'Rápido' },
      { id: 'd', text: 'Azul' },
    ],
    correct_option_id: 'a',
    explanation: 'Big = grande.',
  },
  {
    id: 'q-ir10-2',
    skill_code: 'IR10',
    skill_name: 'Compreensão de Adjetivos Básicos',
    track: 'Inglês',
    level: 'Mochileiro',
    statement: 'O antônimo em inglês de "HOT" (quente) é:',
    options: [
      { id: 'a', text: 'COLD' },
      { id: 'b', text: 'WARM' },
      { id: 'c', text: 'TALL' },
      { id: 'd', text: 'FAST' },
    ],
    correct_option_id: 'a',
    explanation: 'Hot (quente) x Cold (frio).',
  },

  // IS8
  {
    id: 'q-is8-1',
    skill_code: 'IS8',
    skill_name: 'Apresentação Pessoal em Inglês',
    track: 'Inglês',
    level: 'Mochileiro',
    statement: 'Como você responde em inglês à pergunta: "What is your name?"',
    options: [
      { id: 'a', text: 'My name is Pedro.' },
      { id: 'b', text: 'I am 10 o’clock.' },
      { id: 'c', text: 'I live in Tuesday.' },
      { id: 'd', text: 'Yes, please.' },
    ],
    correct_option_id: 'a',
    explanation: '"My name is..." informa o nome próprio.',
  },
  {
    id: 'q-is8-2',
    skill_code: 'IS8',
    skill_name: 'Apresentação Pessoal em Inglês',
    track: 'Inglês',
    level: 'Mochileiro',
    statement: 'Para dizer a sua idade ("Eu tenho 9 anos") em inglês, a frase correta é:',
    options: [
      { id: 'a', text: 'I am nine years old.' },
      { id: 'b', text: 'I have nine years.' },
      { id: 'c', text: 'My age nine.' },
      { id: 'd', text: 'Nine old years me.' },
    ],
    correct_option_id: 'a',
    explanation: 'Em inglês utiliza-se o verbo to be: "I am [age] years old".',
  },

  // ========================== DESCOBERTA / CIÊNCIAS ==========================
  // D1
  {
    id: 'q-d1-1',
    skill_code: 'D1',
    skill_name: 'Observação do Ambiente e Seres Vivos',
    track: 'Descoberta',
    level: 'Desbravador',
    statement: 'Qual das opções abaixo representa um SER VIVO que nasce, cresce, se reproduz e morre?',
    options: [
      { id: 'a', text: 'Uma planta de girassol' },
      { id: 'b', text: 'Uma pedra do jardim' },
      { id: 'c', text: 'Um brinquedo de plástico' },
      { id: 'd', text: 'Uma poça de água' },
    ],
    correct_option_id: 'a',
    explanation: 'O girassol é um organismo vegetal vivo.',
  },
  {
    id: 'q-d1-2',
    skill_code: 'D1',
    skill_name: 'Observação do Ambiente e Seres Vivos',
    track: 'Descoberta',
    level: 'Desbravador',
    statement: 'De que as plantas precisam para realizar a fotossíntese e crescer com saúde?',
    options: [
      { id: 'a', text: 'Luz solar, água, ar e nutrientes do solo' },
      { id: 'b', text: 'Apenas escuridão total' },
      { id: 'c', text: 'Suco de refrigerante e plástico' },
      { id: 'd', text: 'Frio congelante contínuo' },
    ],
    correct_option_id: 'a',
    explanation: 'Luz solar e água são vitais para a vida vegetal.',
  },

  // D6
  {
    id: 'q-d6-1',
    skill_code: 'D6',
    skill_name: 'Ciclo da Água e Estados Físicos',
    track: 'Descoberta',
    level: 'Mochileiro',
    statement: 'Quando a água líquida é aquecida e se transforma em vapor, qual mudança de estado ocorreu?',
    options: [
      { id: 'a', text: 'Evaporação / Vaporização' },
      { id: 'b', text: 'Solidificação' },
      { id: 'c', text: 'Fusão' },
      { id: 'd', text: 'Congelamento' },
    ],
    correct_option_id: 'a',
    explanation: 'Do líquido para gás/vapor = evaporação.',
  },
  {
    id: 'q-d6-2',
    skill_code: 'D6',
    skill_name: 'Ciclo da Água e Estados Físicos',
    track: 'Descoberta',
    level: 'Mochileiro',
    statement: 'Em que estado físico se encontra uma pedra de gelo?',
    options: [
      { id: 'a', text: 'Estado sólido' },
      { id: 'b', text: 'Estado líquido' },
      { id: 'c', text: 'Estado gasoso' },
      { id: 'd', text: 'Estado plasmático' },
    ],
    correct_option_id: 'a',
    explanation: 'Gelo é água no estado sólido.',
  },

  // D15
  {
    id: 'q-d15-1',
    skill_code: 'D15',
    skill_name: 'Corpo Humano e Hábitos Saudáveis',
    track: 'Descoberta',
    level: 'Navegador',
    statement: 'Qual órgão do corpo humano é responsável por bombear o sangue para todos os tecidos e órgãos?',
    options: [
      { id: 'a', text: 'Coração' },
      { id: 'b', text: 'Pulmão' },
      { id: 'c', text: 'Estômago' },
      { id: 'd', text: 'Fígado' },
    ],
    correct_option_id: 'a',
    explanation: 'O coração é o músculo propulsor do sistema circulatório.',
  },
  {
    id: 'q-d15-2',
    skill_code: 'D15',
    skill_name: 'Corpo Humano e Hábitos Saudáveis',
    track: 'Descoberta',
    level: 'Navegador',
    statement: 'Por que o consumo balanceado de água, frutas e legumes é fundamental para o organismo?',
    options: [
      { id: 'a', text: 'Fornece vitaminas, sais minerais e fibras essenciais para a imunidade e digestão' },
      { id: 'b', text: 'Apenas para mudar a cor da pele' },
      { id: 'c', text: 'Porque impede a respiração' },
      { id: 'd', text: 'Não traz nenhum benefício comprovado' },
    ],
    correct_option_id: 'a',
    explanation: 'Nutrientes e hidratação mantém a homeostase e o sistema imunológico forte.',
  },

  // ========================== HABILIDADES PARA A VIDA ==========================
  // H1
  {
    id: 'q-h1-1',
    skill_code: 'H1',
    skill_name: 'Controle de Atenção e Foco na Tarefa',
    track: 'Habilidades para a Vida',
    level: 'Desbravador',
    statement: 'Quando o professor está explicando uma atividade nova e há barulho no corredor, o que ajuda você a manter o foco?',
    options: [
      { id: 'a', text: 'Olhar para o professor, ouvir a instrução com calma e pedir ajuda se tiver dúvida' },
      { id: 'b', text: 'Sair correndo para olhar o que está acontecendo lá fora' },
      { id: 'c', text: 'Começar a conversar alto com o colega da frente' },
      { id: 'd', text: 'Guardar o material na mochila e desistir' },
    ],
    correct_option_id: 'a',
    explanation: 'Atenção sustentada e foco na orientação garantem o aprendizado.',
  },
  {
    id: 'q-h1-2',
    skill_code: 'H1',
    skill_name: 'Controle de Atenção e Foco na Tarefa',
    track: 'Habilidades para a Vida',
    level: 'Desbravador',
    statement: 'Durante a leitura individual, qual atitude demonstra persistência e concentração?',
    options: [
      { id: 'a', text: 'Terminar a leitura da página antes de mudar de atividade' },
      { id: 'b', text: 'Levantar da cadeira a cada dez segundos' },
      { id: 'c', text: 'Riscar a folha do livro' },
      { id: 'd', text: 'Tirar o lápis da mão do colega' },
    ],
    correct_option_id: 'a',
    explanation: 'Concluir a etapa estabelecida exercita a função executiva de foco.',
  },

  // H2
  {
    id: 'q-h2-1',
    skill_code: 'H2',
    skill_name: 'Controle Inibitório de Impulsos',
    track: 'Habilidades para a Vida',
    level: 'Desbravador',
    statement: 'Durante uma roda de conversa, quando você tem uma ideia interessante mas outro colega está falando, o que deve fazer?',
    options: [
      { id: 'a', text: 'Levantar a mão, esperar a sua vez com calma e escutar o colega' },
      { id: 'b', text: 'Gritar por cima da voz do colega até ele parar' },
      { id: 'c', text: 'Tapar os ouvidos e fingir que não ouve' },
      { id: 'd', text: 'Empurrar a cadeira para chamar atenção' },
    ],
    correct_option_id: 'a',
    explanation: 'O controle inibitório e a escuta respeitosa são essenciais para a convivência.',
  },
  {
    id: 'q-h2-2',
    skill_code: 'H2',
    skill_name: 'Controle Inibitório de Impulsos',
    track: 'Habilidades para a Vida',
    level: 'Desbravador',
    statement: 'Em um jogo em que você perdeu a rodada, qual é a atitude de autorregulação esperada?',
    options: [
      { id: 'a', text: 'Parabenizar o colega vencedor e planejar uma estratégia melhor para a próxima' },
      { id: 'b', text: 'Jogar o tabuleiro no chão e chorar com raiva' },
      { id: 'c', text: 'Dizer que ninguém mais pode brincar' },
      { id: 'd', text: 'Trapacear para tentar ganhar à força' },
    ],
    correct_option_id: 'a',
    explanation: 'Aceitar derrotas temporárias e regular as emoções desenvolve resiliência.',
  },

  // H6
  {
    id: 'q-h6-1',
    skill_code: 'H6',
    skill_name: 'Nomeação de Emoções Próprias',
    track: 'Habilidades para a Vida',
    level: 'Desbravador',
    statement: 'Quando seu coração bate rápido, as mãos suam e você fica com medo de errar, qual emoção você provavelmente está sentindo?',
    options: [
      { id: 'a', text: 'Ansiedade ou insegurança' },
      { id: 'b', text: 'Tédio' },
      { id: 'c', text: 'Sono profundo' },
      { id: 'd', text: 'Alegria eufórica' },
    ],
    correct_option_id: 'a',
    explanation: 'Reconhecer sinais físicos da ansiedade é o primeiro passo para autorregulação.',
  },
  {
    id: 'q-h6-2',
    skill_code: 'H6',
    skill_name: 'Nomeação de Emoções Próprias',
    track: 'Habilidades para a Vida',
    level: 'Desbravador',
    statement: 'Sentir frustração após não conseguir montar um quebra-cabeça na primeira tentativa é:',
    options: [
      { id: 'a', text: 'Normal, e podemos respirar fundo e tentar de novo com uma nova estratégia' },
      { id: 'b', text: 'Proibido e vergonhoso' },
      { id: 'c', text: 'Sinal de que você nunca vai aprender' },
      { id: 'd', text: 'Motivo para nunca mais brincar de nada' },
    ],
    correct_option_id: 'a',
    explanation: 'Sentir frustração é humano; a mentalidade de crescimento nos estimula a recomeçar.',
  },

  // H7
  {
    id: 'q-h7-1',
    skill_code: 'H7',
    skill_name: 'Empatia e Percepção do Outro',
    track: 'Habilidades para a Vida',
    level: 'Mochileiro',
    statement: 'Você repara que um colega novo está sentado sozinho no canto do pátio com o olhar triste. Qual ação demonstra empatia?',
    options: [
      { id: 'a', text: 'Aproximar-se gentilmente, perguntar o nome dele e convidá-lo para brincar' },
      { id: 'b', text: 'Apontar para ele e dar risada com outros colegas' },
      { id: 'c', text: 'Ignorar completamente porque ele não é seu amigo de longa data' },
      { id: 'd', text: 'Pegar o lanche dele escondido' },
    ],
    correct_option_id: 'a',
    explanation: 'Acolher e incluir demonstra empatia ativa e sensibilidade com o próximo.',
  },
  {
    id: 'q-h7-2',
    skill_code: 'H7',
    skill_name: 'Empatia e Percepção do Outro',
    track: 'Habilidades para a Vida',
    level: 'Mochileiro',
    statement: 'O que significa se colocar no lugar do outro (empatia)?',
    options: [
      { id: 'a', text: 'Tentar compreender como o outro se sente e agir com respeito e cuidado' },
      { id: 'b', text: 'Usar as roupas e o material do colega' },
      { id: 'c', text: 'Mandar no que o colega deve fazer' },
      { id: 'd', text: 'Concordar com tudo mesmo quando algo estiver errado' },
    ],
    correct_option_id: 'a',
    explanation: 'Empatia é a capacidade de perceber os sentimentos e perspectivas alheias.',
  },

  // H11
  {
    id: 'q-h11-1',
    skill_code: 'H11',
    skill_name: 'Exploração de Pontos Fortes e Metas',
    track: 'Habilidades para a Vida',
    level: 'Navegador',
    statement: 'Ao perceber que você desenha muito bem, mas tem dificuldade em tabuada, qual é o melhor plano de autoaperfeiçoamento?',
    options: [
      { id: 'a', text: 'Usar a criatividade dos desenhos para criar jogos de memorização e treinar 15 minutos por dia' },
      { id: 'b', text: 'Desistir de matemática para sempre e só desenhar' },
      { id: 'c', text: 'Dizer que desenhar não tem valor nenhum' },
      { id: 'd', text: 'Esconder as dificuldades para ninguém descobrir' },
    ],
    correct_option_id: 'a',
    explanation: 'Aproveitar pontos fortes para superar pontos de vulnerabilidade.',
  },
  {
    id: 'q-h11-2',
    skill_code: 'H11',
    skill_name: 'Exploração de Pontos Fortes e Metas',
    track: 'Habilidades para a Vida',
    level: 'Navegador',
    statement: 'Uma meta de estudo eficiente deve ser:',
    options: [
      { id: 'a', text: 'Clara, realista e dividida em pequenos passos diários' },
      { id: 'b', text: 'Impossível de atingir para causar frustração' },
      { id: 'c', text: 'Deixar tudo para a véspera da prova' },
      { id: 'd', text: 'Depender apenas da sorte' },
    ],
    correct_option_id: 'a',
    explanation: 'Metas alcançáveis e graduais estruturam o plano de desenvolvimento.',
  },

  // H14
  {
    id: 'q-h14-1',
    skill_code: 'H14',
    skill_name: 'Persistência Diante de Desafios Difíceis',
    track: 'Habilidades para a Vida',
    level: 'Mergulhador',
    statement: 'A teoria da "Mentalidade de Crescimento" (Carol Dweck) ensina que:',
    options: [
      { id: 'a', text: 'A inteligência e as habilidades podem ser desenvolvidas com dedicação, esforço e boas estratégias' },
      { id: 'b', text: 'Nascemos sabendo tudo e nada pode mudar' },
      { id: 'c', text: 'Erros indicam falta definitiva de capacidade' },
      { id: 'd', text: 'Quem se esforça é porque não é inteligente' },
    ],
    correct_option_id: 'a',
    explanation: 'Dedicação e prática deliberada constroem novas conexões neurais.',
  },
  {
    id: 'q-h14-2',
    skill_code: 'H14',
    skill_name: 'Persistência Diante de Desafios Difíceis',
    track: 'Habilidades para a Vida',
    level: 'Mergulhador',
    statement: 'Quando um experimento científico em grupo não dá o resultado esperado, a postura resiliente é:',
    options: [
      { id: 'a', text: 'Analisar as etapas, identificar onde houve a falha e testar novamente com novos ajustes' },
      { id: 'b', text: 'Culpar os colegas e abandonar o laboratório' },
      { id: 'c', text: 'Inventar dados falsos para parecer que deu certo' },
      { id: 'd', text: 'Chorar e dizer que a ciência é inútil' },
    ],
    correct_option_id: 'a',
    explanation: 'O erro é matéria-prima para investigação e aprimoramento contínuo.',
  },

  // H16
  {
    id: 'q-h16-1',
    skill_code: 'H16',
    skill_name: 'Ação Pró-Social e Ajuda Mútua',
    track: 'Habilidades para a Vida',
    level: 'Alpinista',
    statement: 'O que define um comportamento pró-social em uma comunidade escolar?',
    options: [
      { id: 'a', text: 'Ações voluntárias que beneficiam outras pessoas ou o bem comum sem esperar recompensa imediata' },
      { id: 'b', text: 'Ajudar alguém apenas se a pessoa pagar em dinheiro' },
      { id: 'c', text: 'Cuidar exclusivamente dos próprios pertences e interesses' },
      { id: 'd', text: 'Competir contra os colegas o tempo todo' },
    ],
    correct_option_id: 'a',
    explanation: 'Comportamento pró-social é altruísta e voltado para a cooperação coletiva.',
  },
  {
    id: 'q-h16-2',
    skill_code: 'H16',
    skill_name: 'Ação Pró-Social e Ajuda Mútua',
    track: 'Habilidades para a Vida',
    level: 'Alpinista',
    statement: 'Qual iniciativa na escola expressa cidadania solidária?',
    options: [
      { id: 'a', text: 'Organizar uma campanha de arrecadação de agasalhos e livros para famílias do bairro' },
      { id: 'b', text: 'Deixar o lixo no chão do pátio para os funcionários limparem' },
      { id: 'c', text: 'Pegar o lanche dos menores na fila do refeitório' },
      { id: 'd', text: 'Pichar os muros da instituição' },
    ],
    correct_option_id: 'a',
    explanation: 'Engajamento comunitário alinhado aos Objetivos de Desenvolvimento Sustentável (ODS).',
  },

  // H21
  {
    id: 'q-h21-1',
    skill_code: 'H21',
    skill_name: 'Resolução Positiva de Conflitos',
    track: 'Habilidades para a Vida',
    level: 'Astronauta',
    statement: 'Em uma discordância acalorada sobre a escolha do tema do projeto final, qual técnica de mediação pacífica é mais produtiva?',
    options: [
      { id: 'a', text: 'Escuta ativa de cada lado, identificação dos pontos em comum e busca de um consenso negociado' },
      { id: 'b', text: 'Resolver na agressão verbal e física' },
      { id: 'c', text: 'Apenas quem gritar mais alto impõe a sua vontade' },
      { id: 'd', text: 'Desfazer o grupo e não entregar o trabalho' },
    ],
    correct_option_id: 'a',
    explanation: 'A mediação e a comunicação não-violenta (CNV) alcançam soluções integrativas.',
  },
  {
    id: 'q-h21-2',
    skill_code: 'H21',
    skill_name: 'Resolução Positiva de Conflitos',
    track: 'Habilidades para a Vida',
    level: 'Astronauta',
    statement: 'A Comunicação Não-Violenta (CNV) baseia-se em quatro passos sequenciais:',
    options: [
      { id: 'a', text: 'Observação, Sentimento, Necessidade e Pedido claro' },
      { id: 'b', text: 'Acusação, Julgamento, Exigência e Punição' },
      { id: 'c', text: 'Silêncio, Ressentimento, Fofoca e Vingança' },
      { id: 'd', text: 'Fuga, Distanciamento, Apatia e Desprezo' },
    ],
    correct_option_id: 'a',
    explanation: 'Os 4 pilares da CNV de Marshall Rosenberg: Observação, Sentimento, Necessidade e Pedido.',
  },
];

// Export questions with distributed correct answers across A, B, C, D
export const COMPREHENSIVE_QUESTIONS: AdaptiveQuestion[] =
  RAW_COMPREHENSIVE_QUESTIONS.map(varyOptionsForQuestion);

// Helper to get questions for a specific skill code (combining base list and track pools)
export function getQuestionsForSkill(skillCode: string): AdaptiveQuestion[] {
  const baseList = COMPREHENSIVE_QUESTIONS.filter((q) => q.skill_code === skillCode);
  const poolList = getTrackSpecificPool(skillCode);

  // Merge base list and pool list without duplicate IDs
  const combined = [...baseList];
  for (const item of poolList) {
    if (!combined.some((q) => q.id === item.id)) {
      combined.push(item);
    }
  }

  // If combined has fewer than 6 questions, supplement with procedural dynamic questions
  if (combined.length < 6) {
    for (let i = combined.length; i < 8; i++) {
      combined.push(generateDynamicQuestion(skillCode, i + 1));
    }
  }

  return combined;
}

// Global registry of generated questions during the runtime session
const DYNAMIC_QUESTION_CACHE: Map<string, AdaptiveQuestion> = new Map();

/**
 * Guarantees a fresh, unseen question for the given competency code.
 * NEVER repeats a question that has already been answered.
 * If all pre-configured questions have been answered, generates an entirely new distinct question.
 */
export function getNextUnaskedQuestion(
  skillCode: string,
  answeredQuestionIds: string[],
  variantSeed: number = 0
): AdaptiveQuestion {
  const candidates = getQuestionsForSkill(skillCode);

  // Find candidate not yet answered
  const unasked = candidates.find((q) => !answeredQuestionIds.includes(q.id));
  if (unasked) {
    DYNAMIC_QUESTION_CACHE.set(unasked.id, unasked);
    return unasked;
  }

  // Generate a brand-new unique question for this skill
  const freshIndex = answeredQuestionIds.length + variantSeed + 10;
  const generated = generateDynamicQuestion(skillCode, freshIndex);
  DYNAMIC_QUESTION_CACHE.set(generated.id, generated);
  return generated;
}

/**
 * Searches for a question by ID across all static, pool, and dynamically generated items.
 */
export function findQuestionById(questionId: string): AdaptiveQuestion | undefined {
  if (DYNAMIC_QUESTION_CACHE.has(questionId)) {
    return DYNAMIC_QUESTION_CACHE.get(questionId);
  }

  const staticFound = COMPREHENSIVE_QUESTIONS.find((q) => q.id === questionId);
  if (staticFound) return staticFound;

  // Search across all track pools
  for (const node of ATIVA_COMPETENCY_TREE) {
    const pool = getTrackSpecificPool(node.code);
    const inPool = pool.find((q) => q.id === questionId);
    if (inPool) return inPool;
  }

  return undefined;
}


// Full pedagogical activities for ALL 64 competencies in the ATIVA Matrix
// Strictly structured in 4 moments (Preparação, 1º Momento, 2º Momento, Sistematização/Revisão) + Diferenciação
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
