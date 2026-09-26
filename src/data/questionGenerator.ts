import type { AdaptiveQuestion, KnowledgeTrack, StudentLevel } from '../types/index.ts';
import { ATIVA_COMPETENCY_TREE } from './ativaMatrix.ts';

// Helper to shuffle array
function shuffle<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Map of track to mascot / subject details
interface SkillTemplateItem {
  statement: string;
  correct: string;
  distractors: string[];
  explanation: string;
}

/**
 * Rich specialized item templates for competencies across all tracks
 */
const TRACK_SPECIFIC_POOLS: Record<string, SkillTemplateItem[]> = {
  // --- LEITURA ---
  L1: [
    {
      statement: 'Qual das palavras abaixo começa com o mesmo som inicial da palavra "BOLA"?',
      correct: 'BONECA',
      distractors: ['PATO', 'CASA', 'GATO'],
      explanation: '"BOLA" e "BONECA" começam com o mesmo fonema /b/.',
    },
    {
      statement: 'Descubra a palavra que começa com o mesmo som da palavra "PIPA":',
      correct: 'PATO',
      distractors: ['BALA', 'DADO', 'MESA'],
      explanation: '"PIPA" e "PATO" iniciam com o fonema /p/.',
    },
    {
      statement: 'Qual palavra começa com o mesmo som da palavra "TATU"?',
      correct: 'TAPETE',
      distractors: ['DADO', 'SAPO', 'FOCA'],
      explanation: '"TATU" e "TAPETE" começam com o fonema /t/.',
    },
    {
      statement: 'Qual das palavras abaixo começa com o mesmo som de "MACACO"?',
      correct: 'MALA',
      distractors: ['VACA', 'LATA', 'FACA'],
      explanation: '"MACACO" e "MALA" compartilham o som inicial /m/.',
    },
    {
      statement: 'Identifique a palavra que inicia com o mesmo som de "SAPO":',
      correct: 'SACOLA',
      distractors: ['ZEBRA', 'GATO', 'RATO'],
      explanation: '"SAPO" e "SACOLA" começam com o som /s/.',
    },
    {
      statement: 'Qual palavra começa com o mesmo som de "GATO"?',
      correct: 'GOIABA',
      distractors: ['JACARÉ', 'CASA', 'RATO'],
      explanation: '"GATO" e "GOIABA" começam com o fonema /g/.',
    },
    {
      statement: 'Qual das palavras abaixo tem o mesmo som inicial de "FOCA"?',
      correct: 'FADA',
      distractors: ['VACA', 'PATO', 'BALA'],
      explanation: '"FOCA" e "FADA" começam com o fonema /f/.',
    },
    {
      statement: 'Descubra a palavra que começa com o mesmo som de "LUA":',
      correct: 'LÁPIS',
      distractors: ['RUA', 'SUCO', 'TELA'],
      explanation: '"LUA" e "LÁPIS" iniciam com a consoante /l/.',
    },
  ],

  L2: [
    {
      statement: 'Qual palavra termina com o mesmo som (rima) de "PÃO"?',
      correct: 'CHÃO',
      distractors: ['PÉ', 'BOLO', 'SOL'],
      explanation: '"PÃO" e "CHÃO" compartilham a terminação nasal "-ÃO".',
    },
    {
      statement: 'Qual das palavras abaixo rima com "FIM"?',
      correct: 'SIM',
      distractors: ['CASA', 'GATO', 'LUA'],
      explanation: '"FIM" e "SIM" terminam com o som "-IM".',
    },
    {
      statement: 'Qual palavra rima com "CORAÇÃO"?',
      correct: 'BALÃO',
      distractors: ['MENINO', 'FLOR', 'RIO'],
      explanation: '"CORAÇÃO" e "BALÃO" rimam com a terminação "-ÃO".',
    },
    {
      statement: 'Qual palavra rima com "PANELA"?',
      correct: 'JANELA',
      distractors: ['PORTA', 'MESA', 'CADERNO'],
      explanation: '"PANELA" e "JANELA" rimam com "-ELA".',
    },
    {
      statement: 'Descubra a palavra que rima com "CANETA":',
      correct: 'BORBOLETA',
      distractors: ['LÁPIS', 'LIVRO', 'MOCHILA'],
      explanation: '"CANETA" e "BORBOLETA" rimam com a terminação "-ETA".',
    },
    {
      statement: 'Qual palavra abaixo rima com "DENTE"?',
      correct: 'PENTE',
      distractors: ['BOCA', 'OLHO', 'NARIZ'],
      explanation: '"DENTE" e "PENTE" compartilham a terminação "-ENTE".',
    },
    {
      statement: 'Qual palavra rima com "JARDIM"?',
      correct: 'PUDIM',
      distractors: ['FLOR', 'GRAMA', 'ÁRVORE'],
      explanation: '"JARDIM" e "PUDIM" rimam com a terminação sonora "-IM".',
    },
    {
      statement: 'Qual palavra rima com "CASTELO"?',
      correct: 'MARTELO',
      distractors: ['REI', 'RAINHA', 'TORRE'],
      explanation: '"CASTELO" e "MARTELO" rimam com a terminação "-ELO".',
    },
  ],

  L3: [
    {
      statement: 'Identifique o grupo que contém apenas LETRAS do nosso alfabeto:',
      correct: 'B, M, A, T',
      distractors: ['3, 7, 9, 2', '★, ♣, ♠, ♦', '@, #, $, %'],
      explanation: 'B, M, A, T são símbolos gráficos alfabéticos.',
    },
    {
      statement: 'Qual dos seguintes caracteres é uma letra?',
      correct: 'R',
      distractors: ['8', '?', '+'],
      explanation: '"R" é uma letra (consoante) do alfabeto.',
    },
    {
      statement: 'Qual das opções possui SOMENTE letras maiúsculas?',
      correct: 'G - H - J - K',
      distractors: ['4 - 5 - 6 - 7', '! - ? - . - ,', 'a - b - c - d'],
      explanation: 'G, H, J, K são grafemas alfabéticos em caixa alta.',
    },
    {
      statement: 'Em qual das alternativas encontramos apenas letras minúsculas?',
      correct: 'p, q, r, s',
      distractors: ['P, Q, R, S', '1, 2, 3, 4', '&, %, $, #'],
      explanation: 'p, q, r, s são caracteres alfabéticos minúsculos.',
    },
    {
      statement: 'Quantas letras compõem o alfabeto da língua portuguesa oficial?',
      correct: '26 letras',
      distractors: ['20 letras', '30 letras', '10 letras'],
      explanation: 'O alfabeto da língua portuguesa possui 26 letras (incluindo K, W e Y).',
    },
    {
      statement: 'Qual das sequências abaixo está na ordem alfabética correta?',
      correct: 'A - B - C - D',
      distractors: ['B - A - D - C', 'Z - Y - X - W', 'A - C - B - D'],
      explanation: 'A, B, C, D segue a ordem canônica do alfabeto.',
    },
  ],

  L4: [
    {
      statement: 'Observe a placa: [RUA 12 ★]. Qual elemento representa uma LETRA?',
      correct: 'R',
      distractors: ['1', '2', '★'],
      explanation: '"R" é uma letra do alfabeto, enquanto 1 e 2 são algarismos e ★ é um ícone.',
    },
    {
      statement: 'Em um texto, para que usamos as LETRAS?',
      correct: 'Para escrever palavras e expressar a linguagem verbal',
      distractors: [
        'Apenas para fazer contas numéricas',
        'Somente para ilustrar com desenhos',
        'Para medir temperaturas',
      ],
      explanation: 'Letras são signos linguísticos para a escrita de palavras.',
    },
    {
      statement: 'Qual item abaixo é um NÚMERO e NÃO uma letra?',
      correct: '7',
      distractors: ['F', 'M', 'T'],
      explanation: '"7" é um algarismo numérico arábico, não uma letra.',
    },
    {
      statement: 'Qual dos símbolos abaixo é um SINAL DE PONTUAÇÃO e não uma letra?',
      correct: '?',
      distractors: ['E', 'A', 'O'],
      explanation: '"?" é o ponto de interrogação.',
    },
  ],

  L5: [
    {
      statement: 'Quais são as CINCO VOGAIS da língua portuguesa?',
      correct: 'A, E, I, O, U',
      distractors: ['B, C, D, F, G', 'A, B, C, D, E', 'L, M, N, P, R'],
      explanation: 'As vogais básicas do alfabeto são A, E, I, O, U.',
    },
    {
      statement: 'Qual das letras abaixo é uma VOGAL?',
      correct: 'E',
      distractors: ['P', 'T', 'M'],
      explanation: '"E" é uma vogal; P, T, M são consoantes.',
    },
    {
      statement: 'Na palavra "PIPOCA", quais são as vogais presentes?',
      correct: 'I, O, A',
      distractors: ['P, C', 'P, I, P', 'O, C, A'],
      explanation: 'Em PIPOCA as vogais são I, O, A.',
    },
    {
      statement: 'Qual das palavras abaixo começa com uma VOGAL?',
      correct: 'AMIGO',
      distractors: ['BOLA', 'CASA', 'DADO'],
      explanation: '"AMIGO" inicia com a vogal A.',
    },
  ],

  L6: [
    {
      statement: 'Qual das letras abaixo é uma CONSOANTE?',
      correct: 'D',
      distractors: ['A', 'E', 'O'],
      explanation: '"D" é uma consoante; A, E, O são vogais.',
    },
    {
      statement: 'Quantas consoantes existem na palavra "GATO"?',
      correct: '2 consoantes (G e T)',
      distractors: ['4 consoantes', '1 consoante', '3 consoantes'],
      explanation: 'Em "GATO", G e T são consoantes; A e O são vogais.',
    },
    {
      statement: 'Qual das palavras abaixo começa com uma CONSOANTE?',
      correct: 'NAVIO',
      distractors: ['ELEFANTE', 'IGLU', 'UVA'],
      explanation: '"NAVIO" começa com a consoante N.',
    },
    {
      statement: 'Identifique a opção que possui APENAS consoantes:',
      correct: 'B, C, D, F',
      distractors: ['A, B, C, D', 'E, I, O, U', 'A, E, I, O'],
      explanation: 'B, C, D e F são todas consoantes.',
    },
  ],

  L7: [
    {
      statement: 'Qual palavra começa com o som da letra "T"?',
      correct: 'TOMATE',
      distractors: ['DOMINGO', 'POMADA', 'BOMBA'],
      explanation: '"TOMATE" começa com o fonema /t/.',
    },
    {
      statement: 'Ao juntar a consoante "P" com a vogal "A", formamos o som:',
      correct: 'PA',
      distractors: ['BA', 'TA', 'DA'],
      explanation: 'P + A = PA (/pa/).',
    },
    {
      statement: 'Qual palavra começa com o som da consoante "V"?',
      correct: 'VASSOURA',
      distractors: ['FACA', 'BOLA', 'PATO'],
      explanation: '"VASSOURA" inicia com a consoante sonora /v/.',
    },
    {
      statement: 'Qual letra completa a palavra "_APO" para formar o nome de um anfíbio verde que pula?',
      correct: 'S',
      distractors: ['L', 'P', 'R'],
      explanation: 'S + APO = SAPO.',
    },
  ],

  L9: [
    {
      statement: 'Quantas sílabas (pedaços sonoros) tem a palavra "BO-LE-TI-M"?',
      correct: '3 sílabas',
      distractors: ['2 sílabas', '4 sílabas', '1 sílaba'],
      explanation: 'BO-LE-TIM possui 3 emissões sonoras.',
    },
    {
      statement: 'Quantas sílabas tem a palavra "SOL"?',
      correct: '1 sílaba (monossílaba)',
      distractors: ['2 sílabas', '3 sílabas', '0 sílabas'],
      explanation: '"SOL" é pronunciada em um único impulso de voz.',
    },
    {
      statement: 'Qual das palavras abaixo é formada por DUAS sílabas (dissílaba)?',
      correct: 'CA-SA',
      distractors: ['A-MA-RE-LO', 'PI-PO-CA', 'PÉ'],
      explanation: '"CA-SA" tem 2 sílabas.',
    },
    {
      statement: 'Como fica a separação silábica correta da palavra "BORBOLETA"?',
      correct: 'BOR - BO - LE - TA',
      distractors: ['BO - RBO - LE - TA', 'BORB - O - LE - TA', 'BOR - BOL - ETA'],
      explanation: 'A partição correta é BOR-BO-LE-TA (4 sílabas).',
    },
  ],

  L10: [
    {
      statement: 'Ao juntar as sílabas "MA" + "LA", qual palavra formamos?',
      correct: 'MALA',
      distractors: ['LAMA', 'MATA', 'LATA'],
      explanation: 'MA + LA = MALA.',
    },
    {
      statement: 'Juntando as sílabas "BO" + "LO", formamos:',
      correct: 'BOLO',
      distractors: ['LOBO', 'BOLA', 'BOTE'],
      explanation: 'BO + LO = BOLO.',
    },
    {
      statement: 'Qual palavra é formada pelas sílabas "SA" + "PA" + "TO"?',
      correct: 'SAPATO',
      distractors: ['TAPETE', 'PACOTE', 'SACOLA'],
      explanation: 'SA + PA + TO = SAPATO.',
    },
    {
      statement: 'Qual é a primeira sílaba da palavra "PIPOCA"?',
      correct: 'PI',
      distractors: ['PO', 'CA', 'P'],
      explanation: 'A primeira sílaba é PI.',
    },
  ],

  L13: [
    {
      statement: 'Qual das palavras abaixo possui um encontro com consoante no final da sílaba (CVC)?',
      correct: 'PASTA',
      distractors: ['PATO', 'BOLO', 'CASA'],
      explanation: 'Em "PAS-TA", a primeira sílaba termina com "S" (CVC).',
    },
    {
      statement: 'Leia a palavra "PRATO". A sílaba "PRA" é um exemplo de:',
      correct: 'Encontro consonantal (CCV: Consoante + Consoante + Vogal)',
      distractors: ['Vogal isolada', 'Dígrafo nasal', 'Apenas consoantes'],
      explanation: 'P + R + A forma uma estrutura CCV.',
    },
    {
      statement: 'Qual palavra é lida corretamente como "FLOR"?',
      correct: 'FLOR',
      distractors: ['FOR', 'FOL', 'FRO'],
      explanation: 'F-L-O-R = FLOR.',
    },
    {
      statement: 'Em "LIVRO", qual é a segunda sílaba?',
      correct: 'VRO',
      distractors: ['RO', 'VO', 'LIV'],
      explanation: 'A divisão de LIVRO é LI-VRO, logo a 2ª sílaba é VRO.',
    },
  ],

  // --- MATEMÁTICA ---
  MA1: [
    {
      statement: 'Em qual das situações abaixo utilizamos os NÚMEROS para identificar um código e não para contar?',
      correct: 'No número do telefone ou CEP de uma rua',
      distractors: [
        'Ao contar quantos alunos vieram hoje',
        'Ao medir a quantidade de maçãs na fruteira',
        'Ao somar a pontuação de um jogo',
      ],
      explanation: 'Telefone e CEP são números usados como código identificador.',
    },
    {
      statement: 'Onde vemos números sendo usados para medir o tempo no dia a dia?',
      correct: 'No relógio de parede e no calendário escolar',
      distractors: ['No espelho do banheiro', 'Na capa lisa de um caderno', 'Na janela da sala'],
      explanation: 'Relógios e calendários expressam unidades numéricas de tempo.',
    },
    {
      statement: 'Ao olhar a placa de um carro (ex: ABC-1234), os algarismos servem para:',
      correct: 'Identificar unicamente aquele veículo',
      distractors: ['Medir a velocidade máxima', 'Pesar o motor', 'Contar a quantidade de rodas'],
      explanation: 'Placas de veículos utilizam numeração como código de registro.',
    },
  ],

  MA2: [
    {
      statement: 'Se você tem 4 maçãs na mesa e ganha mais 3 maçãs, com quantas maçãs fica no total?',
      correct: '7 maçãs',
      distractors: ['6 maçãs', '8 maçãs', '5 maçãs'],
      explanation: '4 + 3 = 7 maçãs.',
    },
    {
      statement: 'Conte os dedinhos de uma mão inteira. Quantos dedinhos temos?',
      correct: '5 dedos',
      distractors: ['4 dedos', '6 dedos', '10 dedos'],
      explanation: 'Uma mão humana típica possui 5 dedos.',
    },
    {
      statement: 'Qual número vem imediatamente depois do 8 na contagem?',
      correct: '9',
      distractors: ['7', '10', '6'],
      explanation: 'O sucessor imediato de 8 é o 9.',
    },
    {
      statement: 'Qual número vem imediatamente antes do 6 na contagem?',
      correct: '5',
      distractors: ['7', '4', '8'],
      explanation: 'O antecessor de 6 é 5.',
    },
  ],

  MA3: [
    {
      statement: 'Ana tem 8 lápis de cor e Pedro tem 3 lápis. Quem tem MAIS lápis?',
      correct: 'Ana tem mais lápis (8 é maior que 3)',
      distractors: ['Pedro tem mais lápis', 'Ambos têm a mesma quantidade', 'Pedro tem o dobro'],
      explanation: '8 > 3, logo Ana tem maior quantidade.',
    },
    {
      statement: 'Uma caixa tem 5 brinquedos e outra tem 5 brinquedos. As quantidades são:',
      correct: 'Iguais (mesma quantidade)',
      distractors: ['Diferentes', 'A primeira tem o dobro', 'A segunda tem menos'],
      explanation: '5 é igual a 5.',
    },
    {
      statement: 'Qual número é MENOR: 2 ou 9?',
      correct: '2',
      distractors: ['9', 'São iguais', 'Nenhum dos dois'],
      explanation: '2 representa uma quantidade menor que 9.',
    },
  ],

  MA7: [
    {
      statement: 'Quanto é 5 + 4?',
      correct: '9',
      distractors: ['8', '10', '7'],
      explanation: '5 + 4 = 9.',
    },
    {
      statement: 'Em um ninho havia 6 passarinhos. Chegaram mais 2. Quantos passarinhos há agora?',
      correct: '8 passarinhos',
      distractors: ['7 passarinhos', '9 passarinhos', '10 passarinhos'],
      explanation: '6 + 2 = 8.',
    },
    {
      statement: 'Quanto é 3 + 3?',
      correct: '6',
      distractors: ['5', '7', '9'],
      explanation: '3 + 3 = 6.',
    },
    {
      statement: 'Se somarmos 7 + 0, qual é o resultado?',
      correct: '7',
      distractors: ['0', '70', '8'],
      explanation: 'Zero é o elemento neutro da adição: 7 + 0 = 7.',
    },
  ],

  MA9: [
    {
      statement: 'Quanto é 9 - 4?',
      correct: '5',
      distractors: ['6', '4', '3'],
      explanation: '9 - 4 = 5.',
    },
    {
      statement: 'Havia 7 balões na festa e 2 estouraram. Quantos balões sobraram?',
      correct: '5 balões',
      distractors: ['4 balões', '6 balões', '9 balões'],
      explanation: '7 - 2 = 5.',
    },
    {
      statement: 'Quanto é 10 - 7?',
      correct: '3',
      distractors: ['2', '4', '5'],
      explanation: '10 - 7 = 3.',
    },
    {
      statement: 'Se você tem 8 figurinhas e dá 8 figurinhas para um amigo, com quantas fica?',
      correct: '0 figurinhas',
      distractors: ['1 figurinha', '8 figurinhas', '16 figurinhas'],
      explanation: '8 - 8 = 0.',
    },
  ],

  MA15: [
    {
      statement: 'Um fazendeiro colheu 14 laranjas pela manhã e 12 laranjas à tarde. Quantas colheu no total?',
      correct: '26 laranjas',
      distractors: ['24 laranjas', '28 laranjas', '22 laranjas'],
      explanation: '14 + 12 = 26.',
    },
    {
      statement: 'Na biblioteca havia 20 livros na prateleira e foram colocados mais 15 livros. Quantos há agora?',
      correct: '35 livros',
      distractors: ['30 livros', '40 livros', '25 livros'],
      explanation: '20 + 15 = 35.',
    },
    {
      statement: 'Lucas economizou 25 reais em janeiro e 30 reais em fevereiro. Qual é o valor total economizado?',
      correct: '55 reais',
      distractors: ['50 reais', '60 reais', '45 reais'],
      explanation: '25 + 30 = 55.',
    },
  ],

  MA23: [
    {
      statement: 'Quanto é 3 x 4 (ou 3 grupos de 4)?',
      correct: '12',
      distractors: ['7', '10', '14'],
      explanation: '3 x 4 = 4 + 4 + 4 = 12.',
    },
    {
      statement: 'Mariana comprou 5 pacotes com 2 figurinhas cada. Quantas figurinhas comprou ao todo?',
      correct: '10 figurinhas',
      distractors: ['7 figurinhas', '8 figurinhas', '12 figurinhas'],
      explanation: '5 x 2 = 10.',
    },
    {
      statement: 'Quanto é 6 x 2?',
      correct: '12',
      distractors: ['8', '14', '16'],
      explanation: '6 x 2 = 12.',
    },
  ],

  MA26: [
    {
      statement: 'Dividindo 12 balas igualmente entre 3 crianças, quantas balas cada criança receberá?',
      correct: '4 balas cada',
      distractors: ['3 balas cada', '5 balas cada', '6 balas cada'],
      explanation: '12 ÷ 3 = 4 balas.',
    },
    {
      statement: 'Quanto é 15 dividido por 3?',
      correct: '5',
      distractors: ['4', '6', '3'],
      explanation: '15 ÷ 3 = 5, pois 5 x 3 = 15.',
    },
    {
      statement: 'Se você tem 20 lápis e quer guardar igualmente em 4 estojos, quantos cabem em cada estojo?',
      correct: '5 lápis',
      distractors: ['4 lápis', '6 lápis', '10 lápis'],
      explanation: '20 ÷ 4 = 5.',
    },
  ],

  // --- REDAÇÃO ---
  E1: [
    {
      statement: 'Qual das palavras abaixo está escrita com a grafia correta da língua portuguesa?',
      correct: 'PÁSSARO',
      distractors: ['PÁSARO', 'PÁÇARO', 'PÁZARO'],
      explanation: '"Pássaro" grafia-se com dígrafo SS entre vogais para som de /s/.',
    },
    {
      statement: 'Qual é a forma correta da palavra que indica o animal que mia?',
      correct: 'GATO',
      distractors: ['JATO', 'CATO', 'GHATO'],
      explanation: '"Gato" escreve-se com G.',
    },
    {
      statement: 'Como se escreve corretamente o nome do objeto usado para apagar o lápis?',
      correct: 'BORRACHA',
      distractors: ['BORAXA', 'BURRACHA', 'BORRAXA'],
      explanation: '"Borracha" escreve-se com RR e CH.',
    },
  ],

  E5: [
    {
      statement: 'Qual das opções forma uma FRASE COMPLETA e com sentido claro?',
      correct: 'Os alunos leram um livro interessante na biblioteca.',
      distractors: [
        'Na biblioteca livro interessante ontem muito.',
        'Os leram alunos quando mas.',
        'Biblioteca livro leram.',
      ],
      explanation: 'A frase possui sujeito, predicado e complementos articulados com sentido pleno.',
    },
    {
      statement: 'Em qual frase o verbo concorda corretamente com o sujeito?',
      correct: 'As crianças brincam no pátio.',
      distractors: [
        'As crianças brinca no pátio.',
        'A criança brincam no pátio.',
        'Eles brincou no pátio.',
      ],
      explanation: 'Sujeito plural (as crianças) concorda com verbo no plural (brincam).',
    },
  ],

  E18: [
    {
      statement: 'Qual sinal de pontuação deve ser colocado no final de uma PERGUNTA?',
      correct: 'Ponto de interrogação (?)',
      distractors: ['Ponto final (.)', 'Ponto de exclamação (!)', 'Vírgula (,)'],
      explanation: 'O ponto de interrogação indica entonação e finalidade interrogativa.',
    },
    {
      statement: 'Para demonstrar SURPRESA ou ENTUSIASMO em uma frase, usamos:',
      correct: 'Ponto de exclamação (!)',
      distractors: ['Ponto de interrogação (?)', 'Dois pontos (:)', 'Ponto e vírgula (;)'],
      explanation: 'O ponto de exclamação exprime espanto, emoção, ordem ou alegria.',
    },
  ],

  // --- INGLÊS ---
  IL2: [
    {
      statement: 'How do you say "BOM DIA" in English?',
      correct: 'Good morning',
      distractors: ['Good night', 'Goodbye', 'Good afternoon'],
      explanation: '"Good morning" significa "bom dia" em inglês.',
    },
    {
      statement: 'Which color is the sky on a sunny day in English?',
      correct: 'Blue',
      distractors: ['Red', 'Green', 'Yellow'],
      explanation: '"Blue" é a cor azul.',
    },
    {
      statement: 'What animal is "CAT" in Portuguese?',
      correct: 'Gato',
      distractors: ['Cachorro', 'Pássaro', 'Peixe'],
      explanation: '"Cat" traduz-se como gato.',
    },
  ],

  // --- DESCOBERTA ---
  D1: [
    {
      statement: 'Qual dos seguintes elementos é um SER VIVO?',
      correct: 'Uma planta de girassol',
      distractors: ['Uma pedra', 'A água da chuva', 'Um pedaço de plástico'],
      explanation: 'Plantas nascem, crescem, reproduzem-se e necessitam de nutrientes, sendo seres vivos.',
    },
    {
      statement: 'De que as plantas necessitam para realizar fotossíntese e produzir alimento?',
      correct: 'Luz do sol, água e gás carbônico',
      distractors: ['Apenas de escuridão total', 'Somente de suco e sal', 'Apenas de vento forte'],
      explanation: 'A fotossíntese requer luz solar, água e dióxido de carbono.',
    },
  ],

  // --- HABILIDADES PARA A VIDA ---
  H1: [
    {
      statement: 'Quando alguém reconhece que está irritado e decide respirar fundo antes de falar, está praticando:',
      correct: 'Autoconhecimento e autorregulação emocional',
      distractors: [
        'Falta de coragem para discutir',
        'Desinteresse total pelos amigos',
        'Fraqueza emocional',
      ],
      explanation: 'Identificar a própria emoção e modular a reação é a base da autorregulação socioemocional.',
    },
    {
      statement: 'O que significa ter EMPATIA em uma convivência escolar?',
      correct: 'Colocar-se no lugar do colega e buscar compreender seus sentimentos',
      distractors: [
        'Concordar sempre com tudo sem pensar',
        'Fazer piada quando alguém erra',
        'Ignorar quando alguém precisa de ajuda',
      ],
      explanation: 'Empatia é a capacidade de acolher e compreender a perspectiva e sentimentos alheios.',
    },
  ],
};

/**
 * Procedural Dynamic Question Generator for any competency code in the ATIVA Matrix.
 * Generates endless unique items on demand when standard banks run out!
 */
export function generateDynamicQuestion(
  skillCode: string,
  variantIndex: number
): AdaptiveQuestion {
  const node = ATIVA_COMPETENCY_TREE.find((n) => n.code === skillCode);
  const track = node?.track || 'Leitura';
  const level = (node?.level || 'Desbravador') as StudentLevel;
  const name = node?.name || skillCode;
  const objective = node?.objective || 'Desenvolvimento pedagógico da habilidade';

  // Seed question variations based on track
  let statement = '';
  let correct = '';
  let distractors: string[] = [];
  let explanation = '';

  if (track === 'Matemática') {
    const n1 = 3 + ((variantIndex * 7) % 20);
    const n2 = 2 + ((variantIndex * 5) % 15);
    const sum = n1 + n2;
    const prod = n1 * n2;
    const diff = Math.max(n1, n2) - Math.min(n1, n2);

    if (variantIndex % 3 === 0) {
      statement = `Desafio de ${name} (${skillCode}): Em uma atividade prática, foram reunidos ${n1} materiais na primeira etapa e ${n2} na segunda etapa. Quantos materiais foram reunidos no total?`;
      correct = `${sum} materiais`;
      distractors = [`${sum - 2} materiais`, `${sum + 3} materiais`, `${sum + 10} materiais`];
      explanation = `Somando as duas etapas: ${n1} + ${n2} = ${sum}.`;
    } else if (variantIndex % 3 === 1) {
      const top = Math.max(n1, n2) + 5;
      const sub = Math.min(n1, n2);
      const rest = top - sub;
      statement = `Situação-problema de ${name} (${skillCode}): Um grupo dispunha de ${top} itens e utilizou ${sub} para montar um projeto. Quantos itens restaram?`;
      correct = `${rest} itens`;
      distractors = [`${rest + 2} itens`, `${rest - 1} itens`, `${top + sub} itens`];
      explanation = `Subtraindo a quantidade utilizada: ${top} - ${sub} = ${rest}.`;
    } else {
      statement = `Aplicação de ${name} (${skillCode}): Se organizarmos ${n1} grupos com ${n2} elementos cada, quantos elementos teremos ao todo?`;
      correct = `${prod} elementos`;
      distractors = [`${prod + n1} elementos`, `${prod - 2} elementos`, `${n1 + n2} elementos`];
      explanation = `Multiplicação dos grupos: ${n1} x ${n2} = ${prod}.`;
    }
  } else if (track === 'Leitura' || track === 'Redação') {
    const contexts = [
      'ao ler uma notícia informativa',
      'na interpretação de um poema ilustrado',
      'durante a leitura de um conto com diálogos',
      'ao analisar um bilhete deixado pelo professor',
      'ao investigar um texto de divulgação científica',
    ];
    const ctx = contexts[variantIndex % contexts.length];

    if (variantIndex % 2 === 0) {
      statement = `Avaliação da competência ${skillCode} (${name}) ${ctx}: Considerando o objetivo "${objective}", qual alternativa representa a aplicação autônoma e correta deste conhecimento?`;
      correct = `Identificar e aplicar com clareza o objetivo de "${objective}" no contexto apresentado.`;
      distractors = [
        `Desconsiderar as evidências textuais e responder por suposição sem leitura prévia.`,
        `Confundir elementos secundários com a informação principal solicitada.`,
        `Copiar trechos aleatórios sem estabelecer conexão de sentido com a questão.`,
      ];
      explanation = `O domínio da competência ${skillCode} requer análise contextualizada orientada por: ${objective}.`;
    } else {
      statement = `Desafio de fixação em ${name} (${skillCode}): Ao vivenciar uma atividade prática na Trilha de ${track}, como o estudante mobiliza com sucesso esta habilidade?`;
      correct = `Demonstrando compreensão clara dos conceitos e autonomia na resolução da proposta.`;
      distractors = [
        `Dependendo de instruções prontas sem refletir sobre o significado do texto.`,
        `Ignorando as convenções da linguagem e as pistas contextuais.`,
        `Respondendo de forma apressada sem verificar a coerência das ideias.`,
      ];
      explanation = `A resposta reflete o domínio cognitivo esperado para a competência ${skillCode} no nível ${level}.`;
    }
  } else {
    statement = `Investigação da competência ${skillCode} - ${name}: Em uma situação real de aprendizagem orientada ao objetivo de "${objective}", qual atitude é a mais assertiva?`;
    correct = `Aplicar a estratégia correspondente com reflexão, autonomia e fundamentação prática.`;
    distractors = [
      `Agir de maneira impulsiva sem planejar os passos da atividade.`,
      `Esperar que outro colega execute a tarefa sem sua participação.`,
      `Abandonar o desafio ao encontrar o primeiro obstáculo.`,
    ];
    explanation = `O objetivo da competência ${skillCode} é desenvolver autonomia e competência prática em: ${objective}.`;
  }

  // Shuffle options and assign a, b, c, d
  const allChoices = shuffle([
    { isCorrect: true, text: correct },
    { isCorrect: false, text: distractors[0] },
    { isCorrect: false, text: distractors[1] },
    { isCorrect: false, text: distractors[2] },
  ]);

  const letters = ['a', 'b', 'c', 'd'];
  const options = allChoices.map((c, i) => ({
    id: letters[i],
    text: c.text,
  }));

  const correctOption = options.find((_, i) => allChoices[i].isCorrect)?.id || 'a';

  return {
    id: `q-${skillCode.toLowerCase()}-gen-${variantIndex}-${Date.now().toString(36)}`,
    skill_code: skillCode,
    skill_name: name,
    track,
    level,
    statement,
    options,
    correct_option_id: correctOption,
    explanation,
  };
}

/**
 * Returns a list of available pre-configured questions for a skill from TRACK_SPECIFIC_POOLS
 */
export function getTrackSpecificPool(skillCode: string): AdaptiveQuestion[] {
  const pool = TRACK_SPECIFIC_POOLS[skillCode];
  if (!pool || pool.length === 0) return [];

  const node = ATIVA_COMPETENCY_TREE.find((n) => n.code === skillCode);
  const track = node?.track || 'Leitura';
  const level = (node?.level || 'Desbravador') as StudentLevel;
  const name = node?.name || skillCode;

  return pool.map((item, idx) => {
    // Generate deterministic shuffled options for consistency
    const all = [
      { isCorrect: true, text: item.correct },
      ...item.distractors.map((d) => ({ isCorrect: false, text: d })),
    ];
    // Rotate positions so 'a' isn't always correct
    const shift = idx % 4;
    const rotated = [...all.slice(shift), ...all.slice(0, shift)];
    const letters = ['a', 'b', 'c', 'd'];
    const options = rotated.map((r, i) => ({ id: letters[i], text: r.text }));
    const correctOptionId = letters[rotated.findIndex((r) => r.isCorrect)] || 'a';

    return {
      id: `q-${skillCode.toLowerCase()}-pool-${idx + 1}`,
      skill_code: skillCode,
      skill_name: name,
      track,
      level,
      statement: item.statement,
      options,
      correct_option_id: correctOptionId,
      explanation: item.explanation,
    };
  });
}
