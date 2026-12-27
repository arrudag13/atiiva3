import type { KnowledgeTrack, StudentLevel } from '../types/index.js';

export interface CompetencyNode {
  code: string;
  name: string;
  track: KnowledgeTrack;
  level: StudentLevel;
  grade_level: string;
  description: string;
  objective: string;
  cognitiveAxis: string;
  isEssential?: boolean;
  bncc_code?: string;
}

export interface TrackDefinition {
  id: KnowledgeTrack;
  name: string;
  characterMascot: string;
  description: string;
  iconName: string;
  color: string;
  bgLight: string;
  badgeBorder: string;
}

export const ATIVA_TRACKS: TrackDefinition[] = [
  {
    id: 'Leitura',
    name: 'Leitura & Alfabetização',
    characterMascot: 'Guima',
    description: 'Decodificação fonológica, fluência leitora, inferência e interpretação crítica de textos.',
    iconName: 'BookOpen',
    color: 'text-blue-600',
    bgLight: 'bg-blue-50',
    badgeBorder: 'border-blue-200',
  },
  {
    id: 'Matemática',
    name: 'Matemática & Raciocínio Lógico',
    characterMascot: 'Cléo',
    description: 'Sentido numérico, operações básicas, pensamento algébrico, geometria e tratamento da informação.',
    iconName: 'Calculator',
    color: 'text-emerald-600',
    bgLight: 'bg-emerald-50',
    badgeBorder: 'border-emerald-200',
  },
  {
    id: 'Redação',
    name: 'Redação & Expressão Escrita',
    characterMascot: 'Édgar',
    description: 'Convenções ortográficas, estrutura de parágrafos, coesão, coerência e produção textual autoral.',
    iconName: 'PenTool',
    color: 'text-amber-600',
    bgLight: 'bg-amber-50',
    badgeBorder: 'border-amber-200',
  },
  {
    id: 'Inglês',
    name: 'Língua Inglesa (Recepção & Expressão)',
    characterMascot: 'Sydney',
    description: 'Compreensão auditiva, leitura internacional, vocabulário funcional e interação conversacional.',
    iconName: 'Globe',
    color: 'text-violet-600',
    bgLight: 'bg-violet-50',
    badgeBorder: 'border-violet-200',
  },
  {
    id: 'Descoberta',
    name: 'Descoberta & Ciências da Natureza',
    characterMascot: 'Ada',
    description: 'Investigação científica, raciocínio hipotético, sustentabilidade planetária e método experimental.',
    iconName: 'Compass',
    color: 'text-teal-600',
    bgLight: 'bg-teal-50',
    badgeBorder: 'border-teal-200',
  },
  {
    id: 'Habilidades para a Vida',
    name: 'Habilidades para a Vida & Socioemocional',
    characterMascot: 'Garu',
    description: 'Autoconhecimento, autorregulação, resolução colaborativa de conflitos, empatia e mentalidade de crescimento.',
    iconName: 'HeartHandshake',
    color: 'text-rose-600',
    bgLight: 'bg-rose-50',
    badgeBorder: 'border-rose-200',
  },
];

export type MapaEvaluatedTrack = 'Leitura' | 'Matemática' | 'Redação' | 'Inglês';

export const MAPA_EVALUATED_TRACK_IDS: readonly MapaEvaluatedTrack[] = [
  'Leitura',
  'Matemática',
  'Redação',
  'Inglês',
] as const;

export function isMapaEvaluatedTrack(
  track: string | KnowledgeTrack | null | undefined
): track is MapaEvaluatedTrack {
  return (
    track === 'Leitura' ||
    track === 'Matemática' ||
    track === 'Redação' ||
    track === 'Inglês'
  );
}

/**
 * Trilhas cognitivas mensuráveis disponíveis na prova adaptativa do MAPA (4 trilhas, 150 competências).
 * Habilidades para a Vida e Descoberta permanecem 100% ativas em ATIVA_TRACKS / ATIVA_COMPETENCY_TREE
 * para o Planejador de Aulas e catálogo pedagógico.
 */
export const MAPA_TRACKS: TrackDefinition[] = ATIVA_TRACKS.filter((t) =>
  isMapaEvaluatedTrack(t.id)
);

export const ATIVA_LEVELS = [
  {
    name: 'Desbravador' as StudentLevel,
    order: 1,
    ageRange: '6 a 8 anos',
    gradeRange: '1º e 2º Ano',
    description: 'Fase de alfabetização inicial, consciência fonológica e construção dos conceitos concretos de quantidade.',
    pedagogicalGoal: 'Consolidar correspondência grafema-fonema, leitura de palavras e fatos fundamentais da adição.',
  },
  {
    name: 'Mochileiro' as StudentLevel,
    order: 2,
    ageRange: '8 a 9 anos',
    gradeRange: '3º Ano',
    description: 'Fluência de leitura em frases e pequenos parágrafos, fatos da subtração, introdução à tabuada e cooperação.',
    pedagogicalGoal: 'Leitura com autonomia de textos instrucionais e domínio das operações com algoritmos formais.',
  },
  {
    name: 'Navegador' as StudentLevel,
    order: 3,
    ageRange: '9 a 10 anos',
    gradeRange: '4º Ano',
    description: 'Compreensão de inferências textuais sutis, divisão exata, grandezas, medidas e coordenação motora refinada.',
    pedagogicalGoal: 'Distinguir fato de opinião em reportagens e solucionar problemas multiplicativos compostos.',
  },
  {
    name: 'Mergulhador' as StudentLevel,
    order: 4,
    ageRange: '10 a 11 anos',
    gradeRange: '5º Ano',
    description: 'Frações, decimais, interpretação crítica e produção de narrativas com encadeamento lógico completo.',
    pedagogicalGoal: 'Transitar entre representação fracionária e decimal e produzir resenhas com posicionamento claro.',
  },
  {
    name: 'Alpinista' as StudentLevel,
    order: 5,
    ageRange: '11 a 12 anos',
    gradeRange: '6º Ano',
    description: 'Números racionais, equações iniciais, gramática contextual e análise comparativa de fontes de informação.',
    pedagogicalGoal: 'Equilíbrio algébrico, potenciação e identificação de tese e argumentos em textos de opinião.',
  },
  {
    name: 'Aviador' as StudentLevel,
    order: 6,
    ageRange: '12 a 13 anos',
    gradeRange: '7º Ano',
    description: 'Proporcionalidade, regra de três, orações coordenadas e discernimento crítico contra fake news.',
    pedagogicalGoal: 'Resolução de problemas de proporcionalidade direta/inversa e elaboração de relatórios investigativos.',
  },
  {
    name: 'Astronauta' as StudentLevel,
    order: 7,
    ageRange: '13 a 15 anos',
    gradeRange: '8º e 9º Ano',
    description: 'Geometria demonstrativa, funções, pensamento científico complexo, orações subordinadas e oratória pública.',
    pedagogicalGoal: 'Conectar múltiplas áreas de conhecimento para propor intervenções comunitárias reais alinhadas ao ODS 4.',
  },
];

// Sincronizado com 100% das 203 competências canônicas de data/banco_de_competencia.json
// Preservando intactas as 6 colisões semânticas protegidas: H01/H1, H02/H2, H06/H6, H07/H7, MA07/MA7, D01/D1.
export const ATIVA_COMPETENCY_TREE: CompetencyNode[] = [
  {
    "code": "L1",
    "name": "Discriminação Fonológica Inicial",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Discrimina sons das letras no início de uma sílaba (ex.: PA x BA; TI x DI, etc.).",
    "objective": "Consciência fonêmica de contraste consonantal.",
    "cognitiveAxis": "Consciência Fonológica",
    "isEssential": true
  },
  {
    "code": "L2",
    "name": "Discriminação de Rimas Finais",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Discrimina sons semelhantes no final da palavra (rimas como: pão - chão e fim - sim).",
    "objective": "Reconhecimento auditivo e pareamento de rimas poéticas.",
    "cognitiveAxis": "Consciência Fonológica",
    "isEssential": true
  },
  {
    "code": "L3",
    "name": "Reconhecimento de Letras do Alfabeto",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Reconhece as letras do alfabeto: discrimina letras a partir de outras representações gráficas (desenhos, numerais).",
    "objective": "Diferenciação visual de signos alfabéticos.",
    "cognitiveAxis": "Princípio Alfabético",
    "isEssential": true
  },
  {
    "code": "L4",
    "name": "Reconhecimento das Letras do Próprio Nome",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Reconhece as letras do alfabeto: discrimina as letras do seu próprio nome.",
    "objective": "Identidade e função social do nome.",
    "cognitiveAxis": "Princípio Alfabético"
  },
  {
    "code": "L5",
    "name": "Identificação de Vogais",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Reconhece as letras do alfabeto: identifica vogais (A - E - I - O - U).",
    "objective": "Núcleo silábico da língua portuguesa.",
    "cognitiveAxis": "Grafema-Fonema",
    "isEssential": true
  },
  {
    "code": "L6",
    "name": "Consoantes Frequentes I",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Reconhece as consoantes mais frequentes (M, N, P, B, T, D, L).",
    "objective": "Reconhecimento rápido de consoantes oclusivas e nasais.",
    "cognitiveAxis": "Grafema-Fonema",
    "isEssential": true
  },
  {
    "code": "L7",
    "name": "Consoantes Frequentes II",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Reconhece as consoantes frequentes (C, Q, G, F, V, R, S, Z).",
    "objective": "Reconhecimento de fricativas e velares.",
    "cognitiveAxis": "Grafema-Fonema",
    "isEssential": true
  },
  {
    "code": "L9",
    "name": "Relação Grafema/Fonema: Vogais",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Associa as letras do alfabeto aos seus respectivos sons: vogais (A - E - I - O - U).",
    "objective": "Vocalização correta dos sons vocálicos.",
    "cognitiveAxis": "Decodificação",
    "isEssential": true
  },
  {
    "code": "L10",
    "name": "Relação Grafema/Fonema: Consoantes I",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Associa as letras do alfabeto aos seus respectivos sons: consoantes frequentes (M, N, P, B, T, D, L).",
    "objective": "Articulação sonora consonantal.",
    "cognitiveAxis": "Decodificação",
    "isEssential": true
  },
  {
    "code": "L13",
    "name": "Composição de Palavras por Sílabas Canônicas",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Compõe palavras a partir de sílabas canônicas: PA, BA, TA, DA, LA.",
    "objective": "Síntese silábica em palavras dissílabas.",
    "cognitiveAxis": "Fluência Leitora",
    "isEssential": true
  },
  {
    "code": "L23",
    "name": "Lê com fluência listas de palavras conhecidas, de alta...",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Lê com fluência listas de palavras conhecidas, de alta ocorrência na língua.",
    "objective": "Lê com fluência listas de palavras conhecidas, de alta ocorrência na língua.",
    "cognitiveAxis": "Compreensão e Fluência Leitora"
  },
  {
    "code": "L26",
    "name": "Identificação de Personagem Principal",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Identifica personagem principal de um texto curto e ilustrado.",
    "objective": "Compreensão de narrativa simples.",
    "cognitiveAxis": "Compreensão Leitora",
    "isEssential": true
  },
  {
    "code": "L27",
    "name": "Identificação de Assunto Principal",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Identifica assunto principal de um texto curto e ilustrado.",
    "objective": "Ideia central em fábulas e parlendas.",
    "cognitiveAxis": "Compreensão Leitora",
    "isEssential": true
  },
  {
    "code": "L33",
    "name": "Lê sentenças com autonomia, em textos curtos, de assunto...",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Lê sentenças com autonomia, em textos curtos, de assunto familiar e ilustrados.",
    "objective": "Lê sentenças com autonomia, em textos curtos, de assunto familiar e ilustrados.",
    "cognitiveAxis": "Compreensão e Fluência Leitora"
  },
  {
    "code": "L34",
    "name": "Sinônimos e Prefixo de Negação",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "2º Ano",
    "description": "Identifica e compreende sinônimos de palavras e reconhece antônimos pelo acréscimo do prefixo in-/im-.",
    "objective": "Morfologia lexical básica.",
    "cognitiveAxis": "Vocabulário",
    "isEssential": true
  },
  {
    "code": "L37",
    "name": "Leitura com Autonomia no Nível Desbravador",
    "track": "Leitura",
    "level": "Desbravador",
    "grade_level": "2º Ano",
    "description": "Lê textos de DESBRAVADOR - Identifica informações explícitas em textos curtos contextualizados (placas, bilhetes, cantigas).",
    "objective": "Leitura independente com compreensão literal.",
    "cognitiveAxis": "Fluência e Autonomia",
    "isEssential": true
  },
  {
    "code": "L38",
    "name": "Classificação Silábica",
    "track": "Leitura",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Identifica o número de sílabas das palavras, classificando-as em monossílabas, dissílabas, trissílabas e polissílabas.",
    "objective": "Segmentação fonológica de palavras complexas.",
    "cognitiveAxis": "Morfologia",
    "isEssential": true
  },
  {
    "code": "L39",
    "name": "Classificação da Sílaba Tônica",
    "track": "Leitura",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Identifica a sílaba tônica das palavras e as classifica em oxítonas, paroxítonas e proparoxítonas.",
    "objective": "Prosódia e acentuação gráfica.",
    "cognitiveAxis": "Fonologia e Ortografia",
    "isEssential": true
  },
  {
    "code": "L41",
    "name": "Identificação de Substantivos",
    "track": "Leitura",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Identifica substantivos em sentenças e compreende suas funções nucleares.",
    "objective": "Classes gramaticais funcionais.",
    "cognitiveAxis": "Morfossintaxe",
    "isEssential": true
  },
  {
    "code": "L42",
    "name": "Inferência de Significado por Contexto",
    "track": "Leitura",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Relaciona informações do texto para inferir o sentido de uma palavra ou expressão desconhecida.",
    "objective": "Inferência semântica contextual.",
    "cognitiveAxis": "Compreensão Leitora",
    "isEssential": true
  },
  {
    "code": "L45",
    "name": "Textos Instrucionais e Injuntivos",
    "track": "Leitura",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Lê e compreende, com autonomia, textos injuntivos instrucionais (receitas, manuais de regras e montagem).",
    "objective": "Gêneros da vida prática.",
    "cognitiveAxis": "Gêneros Textuais",
    "isEssential": true
  },
  {
    "code": "L49",
    "name": "Leitura Autônoma de Nível Mochileiro",
    "track": "Leitura",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Lê e interpreta textos do nível MOCHILEIRO - Identifica informações explícitas em receitas, cartas e propagandas.",
    "objective": "Consolidação de leitura autônoma.",
    "cognitiveAxis": "Fluência e Compreensão",
    "isEssential": true
  },
  {
    "code": "L52",
    "name": "Relações Coesivas Implícitas",
    "track": "Leitura",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Entende relações dentro de partes delimitadas de um texto quando as informações não aparecem em destaque.",
    "objective": "Coesão referencial profunda.",
    "cognitiveAxis": "Compreensão Textual",
    "isEssential": true
  },
  {
    "code": "L58",
    "name": "Interpreta texto com o auxílio de material gráfico diverso...",
    "track": "Leitura",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Interpreta texto com o auxílio de material gráfico diverso (tirinhas, anúncios, gráficos).",
    "objective": "Interpreta texto com o auxílio de material gráfico diverso (tirinhas, anúncios, gráficos).",
    "cognitiveAxis": "Compreensão e Fluência Leitora"
  },
  {
    "code": "L62",
    "name": "Distinção entre Fato e Opinião",
    "track": "Leitura",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Distingue com segurança um fato objetivo de uma opinião expressa relativa a esse fato.",
    "objective": "Leitura crítica para cidadania.",
    "cognitiveAxis": "Pensamento Crítico",
    "isEssential": true
  },
  {
    "code": "L66",
    "name": "Estrutura Narrativa Ficcionais",
    "track": "Leitura",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Lê e compreende narrativas ficcionais observando enredo, tempo, espaço, personagens e discurso direto/indireto.",
    "objective": "Apreciação literária estruturada.",
    "cognitiveAxis": "Literatura e Narrativa",
    "isEssential": true
  },
  {
    "code": "L67",
    "name": "Identifica gênero, função social e destinatário de um texto",
    "track": "Leitura",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Identifica gênero, função social e destinatário de um texto.",
    "objective": "Identifica gênero, função social e destinatário de um texto.",
    "cognitiveAxis": "Compreensão e Fluência Leitora"
  },
  {
    "code": "L76",
    "name": "Comparação de Fontes e Mídias",
    "track": "Leitura",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Compara informações sobre um mesmo fato veiculadas em diferentes mídias e avalia confiabilidade.",
    "objective": "Letramento midiático contra desinformação.",
    "cognitiveAxis": "Letramento Midiático",
    "isEssential": true
  },
  {
    "code": "L77",
    "name": "Lê e interpreta textos do nível Mergulhador - Identifica...",
    "track": "Leitura",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Lê e interpreta textos do nível Mergulhador - Identifica informações implícitas e tema.",
    "objective": "Lê e interpreta textos do nível Mergulhador - Identifica informações implícitas e tema.",
    "cognitiveAxis": "Compreensão e Fluência Leitora"
  },
  {
    "code": "L86",
    "name": "Análise de Textos Argumentativos",
    "track": "Leitura",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Identifica e avalia teses, opiniões e argumentos em cartas de leitor, artigos de opinião e resenhas críticas.",
    "objective": "Reconhecimento da estrutura dissertativa.",
    "cognitiveAxis": "Argumentação",
    "isEssential": true
  },
  {
    "code": "L91",
    "name": "Reconhece efeito de sentido decorrente do uso de determinada...",
    "track": "Leitura",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Reconhece efeito de sentido decorrente do uso de determinada pontuação ou palavra.",
    "objective": "Reconhece efeito de sentido decorrente do uso de determinada pontuação ou palavra.",
    "cognitiveAxis": "Compreensão e Fluência Leitora"
  },
  {
    "code": "L101",
    "name": "Identifica e compreende as funções de preposições e...",
    "track": "Leitura",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Identifica e compreende as funções de preposições e conjunções conectivas.",
    "objective": "Identifica e compreende as funções de preposições e conjunções conectivas.",
    "cognitiveAxis": "Compreensão e Fluência Leitora"
  },
  {
    "code": "L105",
    "name": "Relações Lógico-Discursivas Avançadas",
    "track": "Leitura",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Estabelece relações lógico-discursivas: causa/efeito, tese/argumentos, problema/solução em textos não familiares.",
    "objective": "Interpretação inferencial superior.",
    "cognitiveAxis": "Lógica Textual",
    "isEssential": true
  },
  {
    "code": "L107",
    "name": "Identifica efeitos de ironia ou humor em crônicas e contos...",
    "track": "Leitura",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Identifica efeitos de ironia ou humor em crônicas e contos variados.",
    "objective": "Identifica efeitos de ironia ou humor em crônicas e contos variados.",
    "cognitiveAxis": "Compreensão e Fluência Leitora"
  },
  {
    "code": "L109",
    "name": "Reconhece diferentes formas de tratar uma informação na...",
    "track": "Leitura",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Reconhece diferentes formas de tratar uma informação na comparação de múltiplos textos.",
    "objective": "Reconhece diferentes formas de tratar uma informação na comparação de múltiplos textos.",
    "cognitiveAxis": "Compreensão e Fluência Leitora"
  },
  {
    "code": "L111",
    "name": "Reconhece diferentes figuras de linguagem (metáfora,...",
    "track": "Leitura",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Reconhece diferentes figuras de linguagem (metáfora, antítese, personificação).",
    "objective": "Reconhece diferentes figuras de linguagem (metáfora, antítese, personificação).",
    "cognitiveAxis": "Compreensão e Fluência Leitora"
  },
  {
    "code": "L128",
    "name": "Identifica e compreende variações linguísticas regionais,...",
    "track": "Leitura",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Identifica e compreende variações linguísticas regionais, históricas e sociais.",
    "objective": "Identifica e compreende variações linguísticas regionais, históricas e sociais.",
    "cognitiveAxis": "Compreensão e Fluência Leitora"
  },
  {
    "code": "L144",
    "name": "Interpretação e Intertextualidade Global",
    "track": "Leitura",
    "level": "Astronauta",
    "grade_level": "9º Ano",
    "description": "Lê e interpreta textos complexos (notícias, ensaios, poesias), aplicando intertextualidade e avaliando argumentos.",
    "objective": "Pleno domínio crítico da língua.",
    "cognitiveAxis": "Intertextualidade e Crítica",
    "isEssential": true
  },
  {
    "code": "MA1",
    "name": "Números no Cotidiano",
    "track": "Matemática",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Reconhece os números e seus usos frequentes no cotidiano (contagem, código, ordem e medida).",
    "objective": "Sentido numérico e utilidade social do número.",
    "cognitiveAxis": "Números e Álgebra",
    "isEssential": true
  },
  {
    "code": "MA2",
    "name": "Comparação de Quantidades (Subitizing)",
    "track": "Matemática",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Compara quantidades até 10, sem contar (estimativa perceptiva visual).",
    "objective": "Percepção de magnitude numérica.",
    "cognitiveAxis": "Números e Álgebra",
    "isEssential": true
  },
  {
    "code": "MA3",
    "name": "Contagem e Reta Numérica até 10",
    "track": "Matemática",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Conta, representa e grafa números até 10 na reta numérica e os relaciona à sua respectiva quantidade.",
    "objective": "Correspondência biunívoca e cardinalidade.",
    "cognitiveAxis": "Números e Álgebra",
    "isEssential": true
  },
  {
    "code": "MA4",
    "name": "Compara e estima quantidades até 20, sem contar",
    "track": "Matemática",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Compara e estima quantidades até 20, sem contar.",
    "objective": "Compara e estima quantidades até 20, sem contar.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA5",
    "name": "Conta, representa e grafa números até 20 na reta numérica",
    "track": "Matemática",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Conta, representa e grafa números até 20 na reta numérica.",
    "objective": "Conta, representa e grafa números até 20 na reta numérica.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA7",
    "name": "Reta Numérica até 100",
    "track": "Matemática",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Conta, representa e grafa números naturais até 100 na reta numérica.",
    "objective": "Sequência numérica e ordenação.",
    "cognitiveAxis": "Números e Álgebra",
    "isEssential": true
  },
  {
    "code": "MA07",
    "name": "Conta, representa e grafa números naturais até 20 na reta...",
    "track": "Matemática",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Conta, representa e grafa números naturais até 20 na reta numérica.",
    "objective": "Conta, representa e grafa números naturais até 20 na reta numérica.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA9",
    "name": "Fatos Básicos da Adição Concreta",
    "track": "Matemática",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Utiliza fatos básicos da adição com o auxílio de material manipulável concreto.",
    "objective": "Conceito de juntar e acrescentar.",
    "cognitiveAxis": "Operações Fundamentais",
    "isEssential": true
  },
  {
    "code": "MA10",
    "name": "Compõe e decompõe números de até duas ordens, por meio da...",
    "track": "Matemática",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Compõe e decompõe números de até duas ordens, por meio da adição (com material manipulável).",
    "objective": "Compõe e decompõe números de até duas ordens, por meio da adição (com material manipulável).",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA11",
    "name": "Valor Posicional e Função do Zero",
    "track": "Matemática",
    "level": "Desbravador",
    "grade_level": "2º Ano",
    "description": "Compreende o valor posicional de unidades e dezenas e a função do zero no sistema decimal.",
    "objective": "Base decimal e reagrupamento.",
    "cognitiveAxis": "Sistema Decimal",
    "isEssential": true
  },
  {
    "code": "MA19",
    "name": "Algoritmo da Adição e Subtração com Reserva",
    "track": "Matemática",
    "level": "Desbravador",
    "grade_level": "2º Ano",
    "description": "Aplica o algoritmo da adição e da subtração com reserva em números naturais de até duas ordens.",
    "objective": "Técnica operatória formal com reagrupamento.",
    "cognitiveAxis": "Operações Fundamentais",
    "isEssential": true
  },
  {
    "code": "MA15",
    "name": "Fatos Básicos da Subtração",
    "track": "Matemática",
    "level": "Mochileiro",
    "grade_level": "2º / 3º Ano",
    "description": "Utiliza os fatos básicos da subtração (conceito de tirar, comparar e completar diferenças).",
    "objective": "Raciocínio subtrativo com e sem suporte concreto.",
    "cognitiveAxis": "Operações Fundamentais",
    "isEssential": true
  },
  {
    "code": "MA16",
    "name": "Conhece e aplica o algoritmo da subtração em contas sem reserva",
    "track": "Matemática",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Conhece e aplica o algoritmo da subtração em contas sem reserva.",
    "objective": "Conhece e aplica o algoritmo da subtração em contas sem reserva.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA17",
    "name": "Soluciona problemas envolvendo adição (sem reserva) com...",
    "track": "Matemática",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Soluciona problemas envolvendo adição (sem reserva) com números naturais de até duas ordens.",
    "objective": "Soluciona problemas envolvendo adição (sem reserva) com números naturais de até duas ordens.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA18",
    "name": "Soluciona problemas envolvendo subtração (sem reserva) com...",
    "track": "Matemática",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Soluciona problemas envolvendo subtração (sem reserva) com números naturais de até duas ordens.",
    "objective": "Soluciona problemas envolvendo subtração (sem reserva) com números naturais de até duas ordens.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA20",
    "name": "Soluciona problemas envolvendo adição e subtração com...",
    "track": "Matemática",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Soluciona problemas envolvendo adição e subtração com números naturais de até duas ordens.",
    "objective": "Soluciona problemas envolvendo adição e subtração com números naturais de até duas ordens.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA22",
    "name": "Soluciona problemas envolvendo os significados de dobro,...",
    "track": "Matemática",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Soluciona problemas envolvendo os significados de dobro, metade, triplo.",
    "objective": "Soluciona problemas envolvendo os significados de dobro, metade, triplo.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA23",
    "name": "Números até 1.000",
    "track": "Matemática",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Compara, grafa e ordena números naturais até 1.000 na reta numérica e escreve por extenso.",
    "objective": "Compreensão da centena e milhar.",
    "cognitiveAxis": "Números e Álgebra",
    "isEssential": true
  },
  {
    "code": "MA25",
    "name": "Completa sequências obedecendo a padrões e determina...",
    "track": "Matemática",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Completa sequências obedecendo a padrões e determina elementos ausentes.",
    "objective": "Completa sequências obedecendo a padrões e determina elementos ausentes.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA26",
    "name": "Fatos Básicos da Multiplicação (Tabuada)",
    "track": "Matemática",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Utiliza os fatos básicos da multiplicação construindo as relações da tabuada.",
    "objective": "Adição de parcelas iguais e matriz retangular.",
    "cognitiveAxis": "Multiplicação e Divisão",
    "isEssential": true
  },
  {
    "code": "MA30",
    "name": "Fatos Básicos da Divisão",
    "track": "Matemática",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Utiliza os fatos básicos da divisão compreendendo partição equitativa e medida.",
    "objective": "Distribuição igualitária e verificação.",
    "cognitiveAxis": "Multiplicação e Divisão",
    "isEssential": true
  },
  {
    "code": "MB13",
    "name": "Estima, mede e compara unidades de medida padronizadas...",
    "track": "Matemática",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Estima, mede e compara unidades de medida padronizadas (metro, litro, grama).",
    "objective": "Estima, mede e compara unidades de medida padronizadas (metro, litro, grama).",
    "cognitiveAxis": "Geometria e Grandezas"
  },
  {
    "code": "MA34",
    "name": "Algoritmo da Divisão por Uma Ordem",
    "track": "Matemática",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Aplica o algoritmo formal da divisão com divisor natural de uma ordem.",
    "objective": "Cálculo de quociente e resto com exatidão.",
    "cognitiveAxis": "Multiplicação e Divisão",
    "isEssential": true
  },
  {
    "code": "MA41",
    "name": "Reconhece e resolve expressões numéricas simples,...",
    "track": "Matemática",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Reconhece e resolve expressões numéricas simples, respeitando a ordem de operações.",
    "objective": "Reconhece e resolve expressões numéricas simples, respeitando a ordem de operações.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MB17",
    "name": "Compreende o conceito de simetria em figuras planas e o...",
    "track": "Matemática",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Compreende o conceito de simetria em figuras planas e o aplica graficamente.",
    "objective": "Compreende o conceito de simetria em figuras planas e o aplica graficamente.",
    "cognitiveAxis": "Geometria e Grandezas"
  },
  {
    "code": "MB21",
    "name": "Classifica e compara polígonos em relação aos seus lados e...",
    "track": "Matemática",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Classifica e compara polígonos em relação aos seus lados e vértices.",
    "objective": "Classifica e compara polígonos em relação aos seus lados e vértices.",
    "cognitiveAxis": "Geometria e Grandezas"
  },
  {
    "code": "MA43",
    "name": "Compreende que a fração é uma divisão e opera com frações...",
    "track": "Matemática",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Compreende que a fração é uma divisão e opera com frações equivalentes.",
    "objective": "Compreende que a fração é uma divisão e opera com frações equivalentes.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA44",
    "name": "Representação de Números Fracionários",
    "track": "Matemática",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Identifica, compreende e representa números fracionários a partir de relações parte-todo.",
    "objective": "Sentido fracionário e fração como operador.",
    "cognitiveAxis": "Números Racionais",
    "isEssential": true
  },
  {
    "code": "MB22",
    "name": "Relaciona figuras tridimensionais às suas planificações",
    "track": "Matemática",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Relaciona figuras tridimensionais às suas planificações.",
    "objective": "Relaciona figuras tridimensionais às suas planificações.",
    "cognitiveAxis": "Geometria e Grandezas"
  },
  {
    "code": "MB24",
    "name": "Compreende coordenadas cartesianas e localização no plano",
    "track": "Matemática",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Compreende coordenadas cartesianas e localização no plano.",
    "objective": "Compreende coordenadas cartesianas e localização no plano.",
    "cognitiveAxis": "Geometria e Grandezas"
  },
  {
    "code": "MA53",
    "name": "Operações com Números Decimais",
    "track": "Matemática",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Resolve as quatro operações fundamentais com números decimais no sistema monetário e medidas.",
    "objective": "Cálculo com casas decimais e alinhamento de vírgula.",
    "cognitiveAxis": "Números Racionais",
    "isEssential": true
  },
  {
    "code": "MA62",
    "name": "Compreende e utiliza sinais de associação (parênteses,...",
    "track": "Matemática",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Compreende e utiliza sinais de associação (parênteses, colchetes e chaves) em expressões.",
    "objective": "Compreende e utiliza sinais de associação (parênteses, colchetes e chaves) em expressões.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA65",
    "name": "Entende o conceito de potenciação, classificando e aplicando...",
    "track": "Matemática",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Entende o conceito de potenciação, classificando e aplicando suas propriedades.",
    "objective": "Entende o conceito de potenciação, classificando e aplicando suas propriedades.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA66",
    "name": "Soluciona problemas envolvendo potenciação e radiciação",
    "track": "Matemática",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Soluciona problemas envolvendo potenciação e radiciação.",
    "objective": "Soluciona problemas envolvendo potenciação e radiciação.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MB29",
    "name": "Explora e mede ângulos retos, agudos e obtusos usando...",
    "track": "Matemática",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Explora e mede ângulos retos, agudos e obtusos usando transferidor.",
    "objective": "Explora e mede ângulos retos, agudos e obtusos usando transferidor.",
    "cognitiveAxis": "Geometria e Grandezas"
  },
  {
    "code": "MA71",
    "name": "Proporcionalidade e Regra de Três",
    "track": "Matemática",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Compreende e aplica o conceito de razão, proporção e a regra de três simples em situações práticas.",
    "objective": "Raciocínio proporcional multiplicativo.",
    "cognitiveAxis": "Álgebra e Funções",
    "isEssential": true
  },
  {
    "code": "MA74",
    "name": "Realiza operações com números inteiros (respeitando as...",
    "track": "Matemática",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Realiza operações com números inteiros (respeitando as regras de sinais).",
    "objective": "Realiza operações com números inteiros (respeitando as regras de sinais).",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA75",
    "name": "Entende e usa incógnitas, fórmulas, relações numéricas e...",
    "track": "Matemática",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Entende e usa incógnitas, fórmulas, relações numéricas e padrões algébricos.",
    "objective": "Entende e usa incógnitas, fórmulas, relações numéricas e padrões algébricos.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA81",
    "name": "Soluciona problemas envolvendo potenciação e radiciação...",
    "track": "Matemática",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Soluciona problemas envolvendo potenciação e radiciação aplicadas a equações.",
    "objective": "Soluciona problemas envolvendo potenciação e radiciação aplicadas a equações.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MA82",
    "name": "Compreende e utiliza regras da notação científica e...",
    "track": "Matemática",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Compreende e utiliza regras da notação científica e grandezas astronômicas.",
    "objective": "Compreende e utiliza regras da notação científica e grandezas astronômicas.",
    "cognitiveAxis": "Números, Operações e Álgebra"
  },
  {
    "code": "MB34",
    "name": "Reconhece e aplica reflexão, rotação e translação na...",
    "track": "Matemática",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Reconhece e aplica reflexão, rotação e translação na simetria espacial.",
    "objective": "Reconhece e aplica reflexão, rotação e translação na simetria espacial.",
    "cognitiveAxis": "Geometria e Grandezas"
  },
  {
    "code": "MA92",
    "name": "Equações de 2º Grau e Bháskara",
    "track": "Matemática",
    "level": "Astronauta",
    "grade_level": "9º Ano",
    "description": "Identifica e compreende equações completas e incompletas do 2º grau, aplicando a fórmula de Bháskara.",
    "objective": "Resolução analítica de equações quadráticas.",
    "cognitiveAxis": "Álgebra Superior",
    "isEssential": true
  },
  {
    "code": "E1",
    "name": "Preensão e Traçado Motor do Lápis",
    "track": "Redação",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Segura o lápis com preensão apropriada e faz pressão adequada sobre o papel (letras bastão).",
    "objective": "Coordenação psicomotora e traçado legível.",
    "cognitiveAxis": "Grafomotricidade"
  },
  {
    "code": "E2",
    "name": "Grafa as letras do alfabeto, copiando-as e reconhecendo...",
    "track": "Redação",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Grafa as letras do alfabeto, copiando-as e reconhecendo diferentes tipografias.",
    "objective": "Grafa as letras do alfabeto, copiando-as e reconhecendo diferentes tipografias.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E5",
    "name": "Escrita com Correspondência Sonora Direta",
    "track": "Redação",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Escreve palavras usando correspondência direta entre letra e som (hipótese alfabética inicial).",
    "objective": "Registro alfabético autônomo.",
    "cognitiveAxis": "Aquisição da Escrita"
  },
  {
    "code": "E7",
    "name": "Escreve palavras com correspondência regular direta entre...",
    "track": "Redação",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Escreve palavras com correspondência regular direta entre fonemas e grafemas.",
    "objective": "Escreve palavras com correspondência regular direta entre fonemas e grafemas.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E18",
    "name": "Ditado de Palavras com Regularidades",
    "track": "Redação",
    "level": "Desbravador",
    "grade_level": "1º Ano",
    "description": "Realiza ditado de palavras com correspondência regular direta e contextual (C/QU, G/GU, R/RR, M/N antes de P/B).",
    "objective": "Ortografia inicial estruturada.",
    "cognitiveAxis": "Ortografia"
  },
  {
    "code": "E19",
    "name": "Compreende e usa espaços entre palavras e pontuação no final...",
    "track": "Redação",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Compreende e usa espaços entre palavras e pontuação no final da frase.",
    "objective": "Compreende e usa espaços entre palavras e pontuação no final da frase.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E21",
    "name": "Escreve palavras com correspondência irregular frequente...",
    "track": "Redação",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Escreve palavras com correspondência irregular frequente (pássaro, piscina, chave).",
    "objective": "Escreve palavras com correspondência irregular frequente (pássaro, piscina, chave).",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E23",
    "name": "Sentenças com Sujeito e Verbo",
    "track": "Redação",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Escreve sentenças completas com sujeito e verbo, aplicando concordância e pontuação terminal.",
    "objective": "Construção da frase canônica.",
    "cognitiveAxis": "Estruturação Sintática"
  },
  {
    "code": "E30",
    "name": "Planeja textos narrativos curtos detalhando onde, quando,...",
    "track": "Redação",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Planeja textos narrativos curtos detalhando onde, quando, como e por que.",
    "objective": "Planeja textos narrativos curtos detalhando onde, quando, como e por que.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E33",
    "name": "Conhece conjugações verbais e utiliza concordância verbal...",
    "track": "Redação",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Conhece conjugações verbais e utiliza concordância verbal simples.",
    "objective": "Conhece conjugações verbais e utiliza concordância verbal simples.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E34",
    "name": "Estrutura Narrativa: Início, Meio e Fim",
    "track": "Redação",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Produz texto aplicando com clareza a estrutura de uma narrativa com começo, clímax e desfecho.",
    "objective": "Progressão temporal e encadeamento de eventos.",
    "cognitiveAxis": "Gêneros Literários"
  },
  {
    "code": "E40",
    "name": "Planeja e produz escrita de textos narrativos e descritivos...",
    "track": "Redação",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Planeja e produz escrita de textos narrativos e descritivos considerando o tema central.",
    "objective": "Planeja e produz escrita de textos narrativos e descritivos considerando o tema central.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E42",
    "name": "Respeita convenções ortográficas, acentuação e pontuação...",
    "track": "Redação",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Respeita convenções ortográficas, acentuação e pontuação expressiva.",
    "objective": "Respeita convenções ortográficas, acentuação e pontuação expressiva.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E43",
    "name": "Planeja e produz a escrita de textos narrativos considerando...",
    "track": "Redação",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Planeja e produz a escrita de textos narrativos considerando a sequência lógico-temporal.",
    "objective": "Planeja e produz a escrita de textos narrativos considerando a sequência lógico-temporal.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E44",
    "name": "Utiliza flexão nominal de número, gênero e grau e...",
    "track": "Redação",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Utiliza flexão nominal de número, gênero e grau e concordância em diversos tempos.",
    "objective": "Utiliza flexão nominal de número, gênero e grau e concordância em diversos tempos.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E46",
    "name": "Utiliza variedades linguísticas apropriadas à situação...",
    "track": "Redação",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Utiliza variedades linguísticas apropriadas à situação discursiva.",
    "objective": "Utiliza variedades linguísticas apropriadas à situação discursiva.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E47",
    "name": "Emprega sinônimos, antônimos, prefixos e sufixos com riqueza...",
    "track": "Redação",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Emprega sinônimos, antônimos, prefixos e sufixos com riqueza vocabular.",
    "objective": "Emprega sinônimos, antônimos, prefixos e sufixos com riqueza vocabular.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E55",
    "name": "Texto Argumentativo com Opinião Fundamentada",
    "track": "Redação",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Produz textos argumentativos expressando ideias e opiniões com recursos linguísticos de persuasão.",
    "objective": "Defesa de ponto de vista com justificativas.",
    "cognitiveAxis": "Dissertação e Argumentação"
  },
  {
    "code": "E57",
    "name": "Reescreve e organiza os próprios textos a partir de revisão...",
    "track": "Redação",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Reescreve e organiza os próprios textos a partir de revisão colaborativa e rubricas.",
    "objective": "Reescreve e organiza os próprios textos a partir de revisão colaborativa e rubricas.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E58",
    "name": "Utiliza figuras de linguagem e vocabulário expressivo...",
    "track": "Redação",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Utiliza figuras de linguagem e vocabulário expressivo autoral em textos.",
    "objective": "Utiliza figuras de linguagem e vocabulário expressivo autoral em textos.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E59",
    "name": "Utiliza vocabulário variado, incluindo diferentes classes de...",
    "track": "Redação",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Utiliza vocabulário variado, incluindo diferentes classes de palavras e termos técnicos.",
    "objective": "Utiliza vocabulário variado, incluindo diferentes classes de palavras e termos técnicos.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E60",
    "name": "Produz texto dissertativo-argumentativo com tese clara,...",
    "track": "Redação",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Produz texto dissertativo-argumentativo com tese clara, argumentos e proposta.",
    "objective": "Produz texto dissertativo-argumentativo com tese clara, argumentos e proposta.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E69",
    "name": "Utiliza variação linguística reflexiva nos textos produzidos...",
    "track": "Redação",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Utiliza variação linguística reflexiva nos textos produzidos na internet e transmídia.",
    "objective": "Utiliza variação linguística reflexiva nos textos produzidos na internet e transmídia.",
    "cognitiveAxis": "Produção Textual e Ortografia"
  },
  {
    "code": "E72",
    "name": "Produção Multimodal de Nível Astronauta",
    "track": "Redação",
    "level": "Astronauta",
    "grade_level": "9º Ano",
    "description": "Produz textos de nível ASTRONAUTA integrando diferentes tipos textuais, recursos multimidiáticos e adequação formal.",
    "objective": "Comunicação complexa, autoral e cidadã.",
    "cognitiveAxis": "Autoria Avançada"
  },
  {
    "code": "IL2",
    "name": "Reconhecimento de Palavras em Inglês",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Reconhece palavras como pertencentes à língua inglesa quando as escuta no ambiente.",
    "objective": "Identificação perceptual de sonoridade em língua estrangeira.",
    "cognitiveAxis": "Recepção Auditiva",
    "isEssential": true
  },
  {
    "code": "IL3",
    "name": "Cumprimentos em Inglês",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Identifica cumprimentos cotidianos em inglês (Hello, Good morning, Bye) ao escutá-los.",
    "objective": "Saudações sociais e fórmulas de cortesia.",
    "cognitiveAxis": "Comunicação Interpessoal",
    "isEssential": true
  },
  {
    "code": "IL7",
    "name": "Reconhece a diferença dos sons do \"r\" e do \"h\" na fala...",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Reconhece a diferença dos sons do \"r\" e do \"h\" na fala inglesa (red vs. head).",
    "objective": "Reconhece a diferença dos sons do \"r\" e do \"h\" na fala inglesa (red vs. head).",
    "cognitiveAxis": "Recepção Auditiva (Listening)"
  },
  {
    "code": "IL8",
    "name": "Reconhece a diferença dos sons nasais [m] e [n] no fim de...",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Reconhece a diferença dos sons nasais [m] e [n] no fim de palavras (sun vs. sum).",
    "objective": "Reconhece a diferença dos sons nasais [m] e [n] no fim de palavras (sun vs. sum).",
    "cognitiveAxis": "Recepção Auditiva (Listening)"
  },
  {
    "code": "IL9",
    "name": "Reconhece a diferença entre os fonemas [d] e [dʒ] (deep vs....",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Reconhece a diferença entre os fonemas [d] e [dʒ] (deep vs. jeep).",
    "objective": "Reconhece a diferença entre os fonemas [d] e [dʒ] (deep vs. jeep).",
    "cognitiveAxis": "Recepção Auditiva (Listening)"
  },
  {
    "code": "IR1",
    "name": "Lê palavras isoladas e identifica vocabulário contextual em...",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Lê palavras isoladas e identifica vocabulário contextual em inglês.",
    "objective": "Lê palavras isoladas e identifica vocabulário contextual em inglês.",
    "cognitiveAxis": "Leitura e Interpretação (Reading)"
  },
  {
    "code": "IR7",
    "name": "Lê orações curtas e placas ilustradas com autonomia",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Lê orações curtas e placas ilustradas com autonomia.",
    "objective": "Lê orações curtas e placas ilustradas com autonomia.",
    "cognitiveAxis": "Leitura e Interpretação (Reading)"
  },
  {
    "code": "IS1",
    "name": "Consegue se comunicar usando saudações e palavras soltas em...",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Consegue se comunicar usando saudações e palavras soltas em inglês.",
    "objective": "Consegue se comunicar usando saudações e palavras soltas em inglês.",
    "cognitiveAxis": "Expressão Oral (Speaking)"
  },
  {
    "code": "IS3",
    "name": "Pronuncia palavras terminadas em consoantes sem acrescentar...",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Pronuncia palavras terminadas em consoantes sem acrescentar vogal epentética.",
    "objective": "Pronuncia palavras terminadas em consoantes sem acrescentar vogal epentética.",
    "cognitiveAxis": "Expressão Oral (Speaking)"
  },
  {
    "code": "IS6",
    "name": "Diferencia na pronúncia os fonemas plosivos e africados com...",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Diferencia na pronúncia os fonemas plosivos e africados com clareza.",
    "objective": "Diferencia na pronúncia os fonemas plosivos e africados com clareza.",
    "cognitiveAxis": "Expressão Oral (Speaking)"
  },
  {
    "code": "IW1",
    "name": "Escreve palavras básicas e nomes de objetos cotidianos em inglês",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Escreve palavras básicas e nomes de objetos cotidianos em inglês.",
    "objective": "Escreve palavras básicas e nomes de objetos cotidianos em inglês.",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IW2",
    "name": "Compõe textos de nível Desbravador com orações simples",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Compõe textos de nível Desbravador com orações simples.",
    "objective": "Compõe textos de nível Desbravador com orações simples.",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IW3",
    "name": "Escreve plurais regulares (-s, -es, -ies) em inglês",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Escreve plurais regulares (-s, -es, -ies) em inglês.",
    "objective": "Escreve plurais regulares (-s, -es, -ies) em inglês.",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IW4",
    "name": "Compõe sentenças estruturadas a partir de palavras e conectivos",
    "track": "Inglês",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Compõe sentenças estruturadas a partir de palavras e conectivos.",
    "objective": "Compõe sentenças estruturadas a partir de palavras e conectivos.",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IR10",
    "name": "Compreensão de Adjetivos Básicos",
    "track": "Inglês",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Compreende adjetivos descritivos comuns (big, small, hot, happy) em orações simples em inglês.",
    "objective": "Expansão de vocabulário descritivo.",
    "cognitiveAxis": "Vocabulário e Sintaxe",
    "isEssential": true
  },
  {
    "code": "IS8",
    "name": "Apresentação Pessoal em Inglês",
    "track": "Inglês",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Consegue se apresentar oralmente e fornecer dados pessoais elementares (nome, idade, preferências).",
    "objective": "Expressão oral autêntica em inglês.",
    "cognitiveAxis": "Fluência Oral"
  },
  {
    "code": "IS10",
    "name": "Fala orações simples com encadeamento e vocabulário correto",
    "track": "Inglês",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Fala orações simples com encadeamento e vocabulário correto.",
    "objective": "Fala orações simples com encadeamento e vocabulário correto.",
    "cognitiveAxis": "Expressão Oral (Speaking)"
  },
  {
    "code": "IW10",
    "name": "Compõe textos de nível Mochileiro com descrição de rotinas e...",
    "track": "Inglês",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Compõe textos de nível Mochileiro com descrição de rotinas e preferências.",
    "objective": "Compõe textos de nível Mochileiro com descrição de rotinas e preferências.",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IW14",
    "name": "Utiliza o present continuous para expressar ideia de...",
    "track": "Inglês",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Utiliza o present continuous para expressar ideia de continuidade e ação presente.",
    "objective": "Utiliza o present continuous para expressar ideia de continuidade e ação presente.",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IL21",
    "name": "Reconhece o ritmo, entonação e tonicidade da língua inglesa",
    "track": "Inglês",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Reconhece o ritmo, entonação e tonicidade da língua inglesa.",
    "objective": "Reconhece o ritmo, entonação e tonicidade da língua inglesa.",
    "cognitiveAxis": "Recepção Auditiva (Listening)"
  },
  {
    "code": "IR21",
    "name": "Cria hipóteses sobre significado de palavras a partir do...",
    "track": "Inglês",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Cria hipóteses sobre significado de palavras a partir do contexto escrito.",
    "objective": "Cria hipóteses sobre significado de palavras a partir do contexto escrito.",
    "cognitiveAxis": "Leitura e Interpretação (Reading)"
  },
  {
    "code": "IR24",
    "name": "Interpreta textos de nível Navegador (pequenas biografias,...",
    "track": "Inglês",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Interpreta textos de nível Navegador (pequenas biografias, instruções, notícias).",
    "objective": "Interpreta textos de nível Navegador (pequenas biografias, instruções, notícias).",
    "cognitiveAxis": "Leitura e Interpretação (Reading)"
  },
  {
    "code": "IS15",
    "name": "Fala orações com encadeamento rítmico e conectores naturais",
    "track": "Inglês",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Fala orações com encadeamento rítmico e conectores naturais.",
    "objective": "Fala orações com encadeamento rítmico e conectores naturais.",
    "cognitiveAxis": "Expressão Oral (Speaking)"
  },
  {
    "code": "IW15",
    "name": "Compõe textos de nível Navegador com vocabulário situacional",
    "track": "Inglês",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Compõe textos de nível Navegador com vocabulário situacional.",
    "objective": "Compõe textos de nível Navegador com vocabulário situacional.",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IW17",
    "name": "Conjuga verbos irregulares comuns no passado simples (past...",
    "track": "Inglês",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Conjuga verbos irregulares comuns no passado simples (past simple).",
    "objective": "Conjuga verbos irregulares comuns no passado simples (past simple).",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IW18",
    "name": "Utiliza conectivos de adição, oposição e causa (and, but,...",
    "track": "Inglês",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Utiliza conectivos de adição, oposição e causa (and, but, so, because).",
    "objective": "Utiliza conectivos de adição, oposição e causa (and, but, so, because).",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IL22",
    "name": "Compreende discursos mais fluidos sobre assuntos variados e...",
    "track": "Inglês",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Compreende discursos mais fluidos sobre assuntos variados e cotidianos.",
    "objective": "Compreende discursos mais fluidos sobre assuntos variados e cotidianos.",
    "cognitiveAxis": "Recepção Auditiva (Listening)"
  },
  {
    "code": "IR33",
    "name": "Compreende advérbios de tempo, lugar, modo e intensidade em...",
    "track": "Inglês",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Compreende advérbios de tempo, lugar, modo e intensidade em textos.",
    "objective": "Compreende advérbios de tempo, lugar, modo e intensidade em textos.",
    "cognitiveAxis": "Leitura e Interpretação (Reading)"
  },
  {
    "code": "IS16",
    "name": "Participa de debates e simulações em grupo sem bloqueios...",
    "track": "Inglês",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Participa de debates e simulações em grupo sem bloqueios linguísticos.",
    "objective": "Participa de debates e simulações em grupo sem bloqueios linguísticos.",
    "cognitiveAxis": "Expressão Oral (Speaking)"
  },
  {
    "code": "IW23",
    "name": "Grafa corretamente palavras com fonemas e padrões complexos...",
    "track": "Inglês",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Grafa corretamente palavras com fonemas e padrões complexos (ex: -ough, silent letters).",
    "objective": "Grafa corretamente palavras com fonemas e padrões complexos (ex: -ough, silent letters).",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IW25",
    "name": "Compõe textos de nível Mergulhador com períodos compostos e...",
    "track": "Inglês",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Compõe textos de nível Mergulhador com períodos compostos e coerência.",
    "objective": "Compõe textos de nível Mergulhador com períodos compostos e coerência.",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IW26",
    "name": "Utiliza advérbios de frequência, modo, tempo e lugar em...",
    "track": "Inglês",
    "level": "Mergulhador",
    "grade_level": "5º Ano",
    "description": "Utiliza advérbios de frequência, modo, tempo e lugar em produções autorais.",
    "objective": "Utiliza advérbios de frequência, modo, tempo e lugar em produções autorais.",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IL23",
    "name": "Recupera informações explícitas e implícitas em áudios de...",
    "track": "Inglês",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Recupera informações explícitas e implícitas em áudios de extensão média.",
    "objective": "Recupera informações explícitas e implícitas em áudios de extensão média.",
    "cognitiveAxis": "Recepção Auditiva (Listening)"
  },
  {
    "code": "IR36",
    "name": "Compreende determinantes e quantificadores (both, neither,...",
    "track": "Inglês",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Compreende determinantes e quantificadores (both, neither, either, several).",
    "objective": "Compreende determinantes e quantificadores (both, neither, either, several).",
    "cognitiveAxis": "Leitura e Interpretação (Reading)"
  },
  {
    "code": "IR37",
    "name": "Compreende conjunções subordinativas em textos narrativos e...",
    "track": "Inglês",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Compreende conjunções subordinativas em textos narrativos e expositivos.",
    "objective": "Compreende conjunções subordinativas em textos narrativos e expositivos.",
    "cognitiveAxis": "Leitura e Interpretação (Reading)"
  },
  {
    "code": "IR38",
    "name": "Identifica figuras de linguagem em poemas e músicas em...",
    "track": "Inglês",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Identifica figuras de linguagem em poemas e músicas em língua inglesa.",
    "objective": "Identifica figuras de linguagem em poemas e músicas em língua inglesa.",
    "cognitiveAxis": "Leitura e Interpretação (Reading)"
  },
  {
    "code": "IS19",
    "name": "Comunica-se com fluência contínua, autocorrigindo-se com...",
    "track": "Inglês",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Comunica-se com fluência contínua, autocorrigindo-se com autonomia.",
    "objective": "Comunica-se com fluência contínua, autocorrigindo-se com autonomia.",
    "cognitiveAxis": "Expressão Oral (Speaking)"
  },
  {
    "code": "IW30",
    "name": "Utiliza o passado perfeito (past perfect) para...",
    "track": "Inglês",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Utiliza o passado perfeito (past perfect) para sequenciamento temporal.",
    "objective": "Utiliza o passado perfeito (past perfect) para sequenciamento temporal.",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IW35",
    "name": "Emprega conectivos avançados (although, moreover, since,...",
    "track": "Inglês",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Emprega conectivos avançados (although, moreover, since, therefore).",
    "objective": "Emprega conectivos avançados (although, moreover, since, therefore).",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IW36",
    "name": "Compõe textos de nível Alpinista com argumentação e síntese...",
    "track": "Inglês",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Compõe textos de nível Alpinista com argumentação e síntese crítica.",
    "objective": "Compõe textos de nível Alpinista com argumentação e síntese crítica.",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "IR44",
    "name": "Compreende preposições de lugar e movimento com precisão...",
    "track": "Inglês",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Compreende preposições de lugar e movimento com precisão semântica.",
    "objective": "Compreende preposições de lugar e movimento com precisão semântica.",
    "cognitiveAxis": "Leitura e Interpretação (Reading)"
  },
  {
    "code": "IR45",
    "name": "Compreende Zero, First e Second Conditionals em textos de...",
    "track": "Inglês",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Compreende Zero, First e Second Conditionals em textos de divulgação científica.",
    "objective": "Compreende Zero, First e Second Conditionals em textos de divulgação científica.",
    "cognitiveAxis": "Leitura e Interpretação (Reading)"
  },
  {
    "code": "IS20",
    "name": "Comunica-se sem pausas longas e com precisão gramatical",
    "track": "Inglês",
    "level": "Aviador",
    "grade_level": "7º Ano",
    "description": "Comunica-se sem pausas longas e com precisão gramatical.",
    "objective": "Comunica-se sem pausas longas e com precisão gramatical.",
    "cognitiveAxis": "Expressão Oral (Speaking)"
  },
  {
    "code": "IR48",
    "name": "Interpreta textos complexos de nível Aviador e Astronauta...",
    "track": "Inglês",
    "level": "Astronauta",
    "grade_level": "8º e 9º Ano",
    "description": "Interpreta textos complexos de nível Aviador e Astronauta com visão crítica.",
    "objective": "Interpreta textos complexos de nível Aviador e Astronauta com visão crítica.",
    "cognitiveAxis": "Leitura e Interpretação (Reading)"
  },
  {
    "code": "IS22",
    "name": "Apresenta projetos e discursa em público em inglês com...",
    "track": "Inglês",
    "level": "Astronauta",
    "grade_level": "8º e 9º Ano",
    "description": "Apresenta projetos e discursa em público em inglês com naturalidade.",
    "objective": "Apresenta projetos e discursa em público em inglês com naturalidade.",
    "cognitiveAxis": "Expressão Oral (Speaking)"
  },
  {
    "code": "IW50",
    "name": "Emprega segundas e terceiras condicionais (if clauses) em...",
    "track": "Inglês",
    "level": "Astronauta",
    "grade_level": "8º e 9º Ano",
    "description": "Emprega segundas e terceiras condicionais (if clauses) em análises hipotéticas.",
    "objective": "Emprega segundas e terceiras condicionais (if clauses) em análises hipotéticas.",
    "cognitiveAxis": "Produção Escrita (Writing)"
  },
  {
    "code": "D1",
    "name": "Observação do Ambiente e Seres Vivos",
    "track": "Descoberta",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Identifica características dos seres vivos e dos elementos não vivos do ambiente imediato.",
    "objective": "Consciência ecológica e observação atenta.",
    "cognitiveAxis": "Ecologia e Investigação",
    "isEssential": true
  },
  {
    "code": "D01",
    "name": "Observa, descreve e classifica elementos da natureza viva e...",
    "track": "Descoberta",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Observa, descreve e classifica elementos da natureza viva e inanimada.",
    "objective": "Observa, descreve e classifica elementos da natureza viva e inanimada.",
    "cognitiveAxis": "Investigação Científica e Sustentabilidade"
  },
  {
    "code": "D5",
    "name": "Identifica propriedades dos materiais cotidianos...",
    "track": "Descoberta",
    "level": "Desbravador",
    "grade_level": "1º e 2º Ano",
    "description": "Identifica propriedades dos materiais cotidianos (flexibilidade, transparência, dureza).",
    "objective": "Identifica propriedades dos materiais cotidianos (flexibilidade, transparência, dureza).",
    "cognitiveAxis": "Investigação Científica e Sustentabilidade"
  },
  {
    "code": "D6",
    "name": "Ciclo da Água e Estados Físicos",
    "track": "Descoberta",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Compreende o ciclo hidrológico e identifica os estados físicos da matéria em experimentos práticos.",
    "objective": "Transformações da matéria e recursos hídricos.",
    "cognitiveAxis": "Física e Clima",
    "isEssential": true
  },
  {
    "code": "D8",
    "name": "Compreende ciclos naturais (água, estações, dia/noite) e...",
    "track": "Descoberta",
    "level": "Mochileiro",
    "grade_level": "3º Ano",
    "description": "Compreende ciclos naturais (água, estações, dia/noite) e impactos ecológicos.",
    "objective": "Compreende ciclos naturais (água, estações, dia/noite) e impactos ecológicos.",
    "cognitiveAxis": "Investigação Científica e Sustentabilidade"
  },
  {
    "code": "D12",
    "name": "Formula hipóteses investigativas e registra dados...",
    "track": "Descoberta",
    "level": "Navegador",
    "grade_level": "4º Ano",
    "description": "Formula hipóteses investigativas e registra dados experimentais em tabelas.",
    "objective": "Formula hipóteses investigativas e registra dados experimentais em tabelas.",
    "cognitiveAxis": "Investigação Científica e Sustentabilidade"
  },
  {
    "code": "D15",
    "name": "Corpo Humano e Hábitos Saudáveis",
    "track": "Descoberta",
    "level": "Navegador",
    "grade_level": "4º e 5º Ano",
    "description": "Reconhece o funcionamento integrado dos sistemas digestório e respiratório e a importância da nutrição.",
    "objective": "Promoção da saúde e autocuidado.",
    "cognitiveAxis": "Biologia Humana",
    "isEssential": true
  },
  {
    "code": "D18",
    "name": "Analisa transformações químicas e físicas com foco em...",
    "track": "Descoberta",
    "level": "Alpinista",
    "grade_level": "6º Ano",
    "description": "Analisa transformações químicas e físicas com foco em tecnologia e bioeconomia.",
    "objective": "Analisa transformações químicas e físicas com foco em tecnologia e bioeconomia.",
    "cognitiveAxis": "Investigação Científica e Sustentabilidade"
  },
  {
    "code": "D22",
    "name": "Projeta soluções de engenharia e biotecnologia alinhadas aos...",
    "track": "Descoberta",
    "level": "Astronauta",
    "grade_level": "8º e 9º Ano",
    "description": "Projeta soluções de engenharia e biotecnologia alinhadas aos ODS da ONU.",
    "objective": "Projeta soluções de engenharia e biotecnologia alinhadas aos ODS da ONU.",
    "cognitiveAxis": "Investigação Científica e Sustentabilidade"
  },
  {
    "code": "H1",
    "name": "Controle de Atenção e Foco na Tarefa",
    "track": "Habilidades para a Vida",
    "level": "Desbravador",
    "grade_level": "Multisseriado",
    "description": "É capaz de manter a atenção sustentada numa tarefa de sala de aula até finalizá-la.",
    "objective": "Função executiva de foco e persistência.",
    "cognitiveAxis": "Pensar (Cognição)",
    "isEssential": true
  },
  {
    "code": "H01",
    "name": "Reconhece e dá nome às emoções que sente",
    "track": "Habilidades para a Vida",
    "level": "Desbravador",
    "grade_level": "Multisseriado",
    "description": "Reconhece e dá nome às emoções que sente",
    "objective": "Reconhece e dá nome às emoções que sente",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H2",
    "name": "Controle Inibitório de Impulsos",
    "track": "Habilidades para a Vida",
    "level": "Desbravador",
    "grade_level": "Multisseriado",
    "description": "É capaz de inibir comportamentos impulsivos, aguardar a vez de falar e seguir combinados.",
    "objective": "Autorregulação da conduta em grupo.",
    "cognitiveAxis": "Pensar (Cognição)",
    "isEssential": true
  },
  {
    "code": "H02",
    "name": "Percebe quais situações despertam certas emoções",
    "track": "Habilidades para a Vida",
    "level": "Desbravador",
    "grade_level": "Multisseriado",
    "description": "Percebe quais situações despertam certas emoções",
    "objective": "Percebe quais situações despertam certas emoções",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H3",
    "name": "Percebe como as diferentes emoções mudam seu comportamento",
    "track": "Habilidades para a Vida",
    "level": "Desbravador",
    "grade_level": "Multisseriado",
    "description": "Percebe como as diferentes emoções mudam seu comportamento",
    "objective": "Percebe como as diferentes emoções mudam seu comportamento",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H5",
    "name": "Capaz de mudar o foco de sua atenção quando é preciso ou é...",
    "track": "Habilidades para a Vida",
    "level": "Desbravador",
    "grade_level": "Multisseriado",
    "description": "Capaz de mudar o foco de sua atenção quando é preciso ou é solicitado",
    "objective": "Capaz de mudar o foco de sua atenção quando é preciso ou é solicitado",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H6",
    "name": "Nomeação de Emoções Próprias",
    "track": "Habilidades para a Vida",
    "level": "Desbravador",
    "grade_level": "Multisseriado",
    "description": "Consegue reconhecer e nomear emoções que sente (alegria, medo, raiva, tristeza, ansiedade).",
    "objective": "Alfabetização emocional e consciência de si.",
    "cognitiveAxis": "Sentir (Emoção)",
    "isEssential": true
  },
  {
    "code": "H06",
    "name": "Capaz de sustentar sua atenção até terminar uma atividade",
    "track": "Habilidades para a Vida",
    "level": "Desbravador",
    "grade_level": "Multisseriado",
    "description": "Capaz de sustentar sua atenção até terminar uma atividade",
    "objective": "Capaz de sustentar sua atenção até terminar uma atividade",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H07",
    "name": "Aplica estratégias para controlar o efeito das diferentes...",
    "track": "Habilidades para a Vida",
    "level": "Desbravador",
    "grade_level": "Multisseriado",
    "description": "Aplica estratégias para controlar o efeito das diferentes emoções em seu comportamento",
    "objective": "Aplica estratégias para controlar o efeito das diferentes emoções em seu comportamento",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H8",
    "name": "Capaz de se acalmar sozinho quando está agitado",
    "track": "Habilidades para a Vida",
    "level": "Desbravador",
    "grade_level": "Multisseriado",
    "description": "Capaz de se acalmar sozinho quando está agitado",
    "objective": "Capaz de se acalmar sozinho quando está agitado",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H7",
    "name": "Empatia e Percepção do Outro",
    "track": "Habilidades para a Vida",
    "level": "Mochileiro",
    "grade_level": "Multisseriado",
    "description": "Consegue reconhecer e nomear as emoções que os colegas e adultos estão demonstrando sentir.",
    "objective": "Desenvolvimento da perspectiva e empatia ativa.",
    "cognitiveAxis": "Sentir (Emoção)",
    "isEssential": true
  },
  {
    "code": "H10",
    "name": "Identifica situações em que precisa pedir ajuda externa para...",
    "track": "Habilidades para a Vida",
    "level": "Mochileiro",
    "grade_level": "Multisseriado",
    "description": "Identifica situações em que precisa pedir ajuda externa para controlar seu comportamento",
    "objective": "Identifica situações em que precisa pedir ajuda externa para controlar seu comportamento",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H17",
    "name": "Mantém o contato visual em situações de comunicação",
    "track": "Habilidades para a Vida",
    "level": "Mochileiro",
    "grade_level": "Multisseriado",
    "description": "Mantém o contato visual em situações de comunicação",
    "objective": "Mantém o contato visual em situações de comunicação",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H18",
    "name": "Mantém uma escuta ativa, ou seja, escuta com atenção para...",
    "track": "Habilidades para a Vida",
    "level": "Mochileiro",
    "grade_level": "Multisseriado",
    "description": "Mantém uma escuta ativa, ou seja, escuta com atenção para entender o que a pessoa quer dizer",
    "objective": "Mantém uma escuta ativa, ou seja, escuta com atenção para entender o que a pessoa quer dizer",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H19",
    "name": "Espera sua vez para falar em uma conversa, sem interromper o...",
    "track": "Habilidades para a Vida",
    "level": "Mochileiro",
    "grade_level": "Multisseriado",
    "description": "Espera sua vez para falar em uma conversa, sem interromper o outro",
    "objective": "Espera sua vez para falar em uma conversa, sem interromper o outro",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H20",
    "name": "Respeita o espaço individual do outro (não chega perto...",
    "track": "Habilidades para a Vida",
    "level": "Mochileiro",
    "grade_level": "Multisseriado",
    "description": "Respeita o espaço individual do outro (não chega perto demais, não encosta e não empurra)",
    "objective": "Respeita o espaço individual do outro (não chega perto demais, não encosta e não empurra)",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H11",
    "name": "Exploração de Pontos Fortes e Metas",
    "track": "Habilidades para a Vida",
    "level": "Navegador",
    "grade_level": "Multisseriado",
    "description": "Conhece e explora seus pontos fortes e consegue traçar estratégias para superar suas limitações.",
    "objective": "Autoeficácia e plano de crescimento pessoal.",
    "cognitiveAxis": "Autoconhecimento",
    "isEssential": true
  },
  {
    "code": "H13",
    "name": "Consegue ajustar seu comportamento a partir de devolutiva do...",
    "track": "Habilidades para a Vida",
    "level": "Navegador",
    "grade_level": "Multisseriado",
    "description": "Consegue ajustar seu comportamento a partir de devolutiva do outro",
    "objective": "Consegue ajustar seu comportamento a partir de devolutiva do outro",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H22",
    "name": "Segue as regras acordadas para um determinado espaço social...",
    "track": "Habilidades para a Vida",
    "level": "Navegador",
    "grade_level": "Multisseriado",
    "description": "Segue as regras acordadas para um determinado espaço social (combinados, horários, cuidado com o uso do ambiente comum, etc)",
    "objective": "Segue as regras acordadas para um determinado espaço social (combinados, horários, cuidado com o uso do ambiente comum, etc)",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H23",
    "name": "Respeita as pessoas que são diferentes de si",
    "track": "Habilidades para a Vida",
    "level": "Navegador",
    "grade_level": "Multisseriado",
    "description": "Respeita as pessoas que são diferentes de si",
    "objective": "Respeita as pessoas que são diferentes de si",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H24",
    "name": "Expressa gratidão",
    "track": "Habilidades para a Vida",
    "level": "Navegador",
    "grade_level": "Multisseriado",
    "description": "Expressa gratidão",
    "objective": "Expressa gratidão",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H14",
    "name": "Persistência Diante de Desafios Difíceis",
    "track": "Habilidades para a Vida",
    "level": "Mergulhador",
    "grade_level": "Multisseriado",
    "description": "Demonstra a habilidade de persistir em tarefas difíceis sem desistir precocemente.",
    "objective": "Resiliência e mentalidade de crescimento.",
    "cognitiveAxis": "Autoconhecimento",
    "isEssential": true
  },
  {
    "code": "H15",
    "name": "Age com empatia, colocando-se no lugar do outro",
    "track": "Habilidades para a Vida",
    "level": "Mergulhador",
    "grade_level": "Multisseriado",
    "description": "Age com empatia, colocando-se no lugar do outro",
    "objective": "Age com empatia, colocando-se no lugar do outro",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H26",
    "name": "Colabora para realizar tarefas em equipe",
    "track": "Habilidades para a Vida",
    "level": "Mergulhador",
    "grade_level": "Multisseriado",
    "description": "Colabora para realizar tarefas em equipe",
    "objective": "Colabora para realizar tarefas em equipe",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H27",
    "name": "É responsável com sua parte da tarefa",
    "track": "Habilidades para a Vida",
    "level": "Mergulhador",
    "grade_level": "Multisseriado",
    "description": "É responsável com sua parte da tarefa",
    "objective": "É responsável com sua parte da tarefa",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H30",
    "name": "Oferece ajuda espontaneamente aos colegas",
    "track": "Habilidades para a Vida",
    "level": "Mergulhador",
    "grade_level": "Multisseriado",
    "description": "Oferece ajuda espontaneamente aos colegas",
    "objective": "Oferece ajuda espontaneamente aos colegas",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H31",
    "name": "Demonstra tolerância a frustrações",
    "track": "Habilidades para a Vida",
    "level": "Mergulhador",
    "grade_level": "Multisseriado",
    "description": "Demonstra tolerância a frustrações",
    "objective": "Demonstra tolerância a frustrações",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H16",
    "name": "Ação Pró-Social e Ajuda Mútua",
    "track": "Habilidades para a Vida",
    "level": "Alpinista",
    "grade_level": "Multisseriado",
    "description": "Consegue perceber indicativos de como os outros estão se sentindo e atua ativamente para ajudar.",
    "objective": "Cidadania colaborativa e solidariedade.",
    "cognitiveAxis": "Contribuir & Retribuir",
    "isEssential": true
  },
  {
    "code": "H33",
    "name": "Age com persistência",
    "track": "Habilidades para a Vida",
    "level": "Alpinista",
    "grade_level": "Multisseriado",
    "description": "Age com persistência",
    "objective": "Age com persistência",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H34",
    "name": "Age com resiliência",
    "track": "Habilidades para a Vida",
    "level": "Alpinista",
    "grade_level": "Multisseriado",
    "description": "Age com resiliência",
    "objective": "Age com resiliência",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H35",
    "name": "Estabelece metas pessoais",
    "track": "Habilidades para a Vida",
    "level": "Alpinista",
    "grade_level": "Multisseriado",
    "description": "Estabelece metas pessoais",
    "objective": "Estabelece metas pessoais",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H36",
    "name": "Desenvolve um plano para alcançar metas",
    "track": "Habilidades para a Vida",
    "level": "Alpinista",
    "grade_level": "Multisseriado",
    "description": "Desenvolve um plano para alcançar metas",
    "objective": "Desenvolve um plano para alcançar metas",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H37",
    "name": "Estabelece prioridades e estratégias para alcançar metas",
    "track": "Habilidades para a Vida",
    "level": "Alpinista",
    "grade_level": "Multisseriado",
    "description": "Estabelece prioridades e estratégias para alcançar metas",
    "objective": "Estabelece prioridades e estratégias para alcançar metas",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H41",
    "name": "Possui perspectiva otimista para o futuro",
    "track": "Habilidades para a Vida",
    "level": "Aviador",
    "grade_level": "Multisseriado",
    "description": "Possui perspectiva otimista para o futuro",
    "objective": "Possui perspectiva otimista para o futuro",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H42",
    "name": "Possui pensamento crítico",
    "track": "Habilidades para a Vida",
    "level": "Aviador",
    "grade_level": "Multisseriado",
    "description": "Possui pensamento crítico",
    "objective": "Possui pensamento crítico",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H43",
    "name": "Identifica uma situação-problema",
    "track": "Habilidades para a Vida",
    "level": "Aviador",
    "grade_level": "Multisseriado",
    "description": "Identifica uma situação-problema",
    "objective": "Identifica uma situação-problema",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H44",
    "name": "Identifica possíveis soluções para um problema",
    "track": "Habilidades para a Vida",
    "level": "Aviador",
    "grade_level": "Multisseriado",
    "description": "Identifica possíveis soluções para um problema",
    "objective": "Identifica possíveis soluções para um problema",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H45",
    "name": "Projeta os resultados de diferentes soluções para um problema",
    "track": "Habilidades para a Vida",
    "level": "Aviador",
    "grade_level": "Multisseriado",
    "description": "Projeta os resultados de diferentes soluções para um problema",
    "objective": "Projeta os resultados de diferentes soluções para um problema",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H46",
    "name": "Adota a criatividade como uma estratégia para solução de...",
    "track": "Habilidades para a Vida",
    "level": "Aviador",
    "grade_level": "Multisseriado",
    "description": "Adota a criatividade como uma estratégia para solução de problemas",
    "objective": "Adota a criatividade como uma estratégia para solução de problemas",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H47",
    "name": "Verifica se a solução adotada foi bem sucedida",
    "track": "Habilidades para a Vida",
    "level": "Aviador",
    "grade_level": "Multisseriado",
    "description": "Verifica se a solução adotada foi bem sucedida",
    "objective": "Verifica se a solução adotada foi bem sucedida",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H21",
    "name": "Resolução Positiva de Conflitos",
    "track": "Habilidades para a Vida",
    "level": "Astronauta",
    "grade_level": "Multisseriado",
    "description": "Identifica e pratica comportamentos adequados de escuta e mediação que resultam em resolução pacífica de conflitos.",
    "objective": "Cultura de paz e mediação entre pares.",
    "cognitiveAxis": "Autossuperação",
    "isEssential": true
  },
  {
    "code": "H48",
    "name": "Fala com articulação clara",
    "track": "Habilidades para a Vida",
    "level": "Astronauta",
    "grade_level": "Multisseriado",
    "description": "Fala com articulação clara",
    "objective": "Fala com articulação clara",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H51",
    "name": "Usa expressão corporal que facilita a comunicação do seu...",
    "track": "Habilidades para a Vida",
    "level": "Astronauta",
    "grade_level": "Multisseriado",
    "description": "Usa expressão corporal que facilita a comunicação do seu objetivo",
    "objective": "Usa expressão corporal que facilita a comunicação do seu objetivo",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  },
  {
    "code": "H52",
    "name": "Escolhe palavras que ajudam a alcançar o objetivo da comunicação",
    "track": "Habilidades para a Vida",
    "level": "Astronauta",
    "grade_level": "Multisseriado",
    "description": "Escolhe palavras que ajudam a alcançar o objetivo da comunicação",
    "objective": "Escolhe palavras que ajudam a alcançar o objetivo da comunicação",
    "cognitiveAxis": "Desenvolvimento Socioemocional"
  }
];

/**
 * Árvore de competências avaliadas na prova adaptativa do MAPA (4 trilhas cognitivas mensuráveis:
 * Leitura 38 + Matemática 42 [incluindo colisão protegida MA07/MA7] + Redação 24 + Inglês 46 = 150 canônicas).
 */
export const MAPA_COMPETENCY_TREE: CompetencyNode[] = ATIVA_COMPETENCY_TREE.filter((node) =>
  isMapaEvaluatedTrack(node.track)
);

export const ATIVA_METHODOLOGY_STEPS = [
  {
    step: 1,
    name: 'Preparação do Espaço e Materiais',
    duration: 'Antes da aula',
    description:
      'Organização do ambiente em ilhas colaborativas de 3 a 4 alunos, disposição dos materiais manipulativos concretos (material dourado, cartões silábicos, tangram, fichas de registro) e definição dos papéis da equipe.',
  },
  {
    step: 2,
    name: 'Primeiro Momento: Acolhimento e Engajamento',
    duration: '10 a 15 minutos',
    description:
      'Acolhida calorosa, ativação de conhecimentos prévios e apresentação do desafio disparador mediado pelo mascote da turma (Guima ou Sofia). O professor estimula perguntas e formula hipóteses coletivas.',
  },
  {
    step: 3,
    name: 'Segundo Momento: Laboratório Prático & Concreto',
    duration: '30 minutos',
    description:
      'Exploração em duplas produtivas heterogêneas na Zona de Desenvolvimento Proximal (ZDP). Os alunos utilizam materiais concretos para testar soluções, enquanto o professor atua como mediador dialógico com andaimes (scaffolding).',
  },
  {
    step: 4,
    name: 'Revisão e Sistematização Coletiva',
    duration: '15 minutos',
    description:
      'Roda de partilha onde as duplas apresentam suas estratégias e descobertas. O professor formaliza a competência construída, registra a síntese conceitual no quadro e orienta o registro fotográfico no portfólio digital.',
  },
];

