import type { Activity, KnowledgeTrack, StudentLevel } from '../types/index.ts';
import { ATIVA_COMPETENCY_TREE } from './ativaMatrix.ts';

// =========================================================================
// 1. BASE DE COMPETÊNCIAS (Banco_de_Recursos_Competencia)
// Colunas: ID, Skil ID, Competência, Descrição da competência
// =========================================================================
export interface BancoDeRecursosCompetenciaItem {
  ID: string;
  Skil_ID: string;
  Competencia: string;
  Descricao_da_competencia: string;
  Trilha: KnowledgeTrack;
  Nivel: StudentLevel;
}

export const Banco_de_Recursos_Competencia: BancoDeRecursosCompetenciaItem[] = ATIVA_COMPETENCY_TREE.map(
  (comp, index) => ({
    ID: `COMP-${String(index + 1).padStart(3, '0')}`,
    Skil_ID: comp.code,
    Competencia: comp.name,
    Descricao_da_competencia: comp.description,
    Trilha: comp.track,
    Nivel: comp.level,
  })
);

// =========================================================================
// 2. BASE DE ATIVIDADES (Banco_de_Recursos_Atividades)
// Colunas: ID, Skil ID, Competência, Descrição da competência,
// Nome da Atividade, Objetivos da Atividade (Descrição detalhada),
// Materiais, Duração sugerida, Links, Nível, Quantidade de alunos
// =========================================================================
export interface RawBancoDeRecursosAtividadeItem {
  ID: string;
  Skil_ID: string;
  Competencia: string;
  Descricao_da_competencia: string;
  Nome_da_Atividade: string;
  Objetivos_da_Atividade: string; // Descrição detalhada e objetivos práticos
  Materiais: string;
  Duracao_sugerida: number; // Em minutos
  Links: string;
  Nivel: StudentLevel;
  Quantidade_de_alunos: string;
  Momento_alocado: 1 | 2 | 3 | 4;
  Trilha?: KnowledgeTrack;
  Scaffolding?: string;
  Challenge?: string;
  Mascote?: string;
  created_by_ai?: boolean;
}

export interface ArticulatedCompetency {
  code: string;
  name: string;
  role: 'focal' | 'apoio' | 'desafio';
  differentiation_note?: string;
}

export function getArticulatedCompetenciesForSkill(
  primaryCode: string,
  track: KnowledgeTrack
): ArticulatedCompetency[] {
  const primaryNode =
    ATIVA_COMPETENCY_TREE.find((c) => c.code === primaryCode) ||
    ATIVA_COMPETENCY_TREE.find((c) => c.code.toLowerCase() === primaryCode.toLowerCase());

  let trackNodes = ATIVA_COMPETENCY_TREE.filter((c) => c.track === track);
  if (trackNodes.length === 0) {
    trackNodes = ATIVA_COMPETENCY_TREE.filter((c) => c.track === 'Habilidades para a Vida');
  }

  const focal: ArticulatedCompetency = {
    code: primaryCode,
    name: primaryNode ? primaryNode.name : 'Competência Focal da Aula',
    role: 'focal',
    differentiation_note: 'Foco central da intervenção pedagógica e mediação direta',
  };

  const currentIdx = trackNodes.findIndex((c) => c.code === primaryCode);

  let apoioNode = currentIdx > 0 ? trackNodes[currentIdx - 1] : null;
  let desafioNode = currentIdx >= 0 && currentIdx < trackNodes.length - 1 ? trackNodes[currentIdx + 1] : null;

  if (!apoioNode && trackNodes.length > 1) {
    apoioNode = trackNodes.find((c) => c.code !== primaryCode) || null;
  }
  if (!desafioNode && trackNodes.length > 2) {
    desafioNode = trackNodes.filter((c) => c.code !== primaryCode && c.code !== apoioNode?.code)[0] || null;
  }

  const result: ArticulatedCompetency[] = [focal];

  if (apoioNode && apoioNode.code !== focal.code) {
    result.push({
      code: apoioNode.code,
      name: apoioNode.name,
      role: 'apoio',
      differentiation_note: 'Diferenciação para nivelamento, suporte e ZDP proximal',
    });
  }

  if (desafioNode && desafioNode.code !== focal.code && desafioNode.code !== apoioNode?.code) {
    result.push({
      code: desafioNode.code,
      name: desafioNode.name,
      role: 'desafio',
      differentiation_note: 'Diferenciação para aprofundamento e extensão cognitiva',
    });
  }

  return result;
}

export interface BancoDeRecursosAtividadeItem extends RawBancoDeRecursosAtividadeItem {
  id: string;
  name: string;
  title: string;
  activity_name: string;
  detailed_description: string;
  description: string;
  materials: string[];
  suggested_duration_minutes: number;
  duration_minutes: number;
  required_level: StudentLevel;
  target_group_size: string;
  skill_code: string;
  competency_code: string;
  competency_name: string;
  track: KnowledgeTrack;
  scaffolding?: string;
  challenge?: string;
  articulated_skills: string[];
  articulated_competencies: ArticulatedCompetency[];
}

export function normalizeResourceItem(raw: RawBancoDeRecursosAtividadeItem): BancoDeRecursosAtividadeItem {
  const track: KnowledgeTrack =
    raw.Trilha ||
    (raw.Skil_ID.startsWith('MA')
      ? 'Matemática'
      : raw.Skil_ID.startsWith('H')
      ? 'Habilidades para a Vida'
      : raw.Skil_ID.startsWith('E')
      ? 'Redação'
      : raw.Skil_ID.startsWith('D')
      ? 'Descoberta'
      : 'Leitura');

  const materialsArr = raw.Materiais.split(',').map((s) => s.trim()).filter(Boolean);
  const articulated_competencies =
    raw.Momento_alocado === 1
      ? []
      : getArticulatedCompetenciesForSkill(raw.Skil_ID, track);
  const articulated_skills = articulated_competencies.map((c) => c.code);

  return {
    ...raw,
    id: raw.ID,
    name: raw.Nome_da_Atividade,
    title: raw.Nome_da_Atividade,
    activity_name: raw.Nome_da_Atividade,
    detailed_description: raw.Objetivos_da_Atividade,
    description: raw.Objetivos_da_Atividade,
    materials: materialsArr,
    suggested_duration_minutes: raw.Duracao_sugerida,
    duration_minutes: raw.Duracao_sugerida,
    required_level: raw.Nivel,
    target_group_size: raw.Quantidade_de_alunos,
    skill_code: raw.Skil_ID,
    competency_code: raw.Skil_ID,
    competency_name: raw.Competencia,
    track,
    scaffolding: raw.Scaffolding,
    challenge: raw.Challenge,
    articulated_skills,
    articulated_competencies,
  };
}

const RAW_BANCO_DE_RECURSOS_ATIVIDADES: RawBancoDeRecursosAtividadeItem[] = [
  // ================= MOMENTO 1: ACOLHIMENTO E ENGAJAMENTO (Recepção e Quebra-Gelo) =================
  {
    ID: 'ACT-001',
    Skil_ID: 'ACOLHIMENTO-1',
    Competencia: 'Recepção e Cumprimento Criativo',
    Descricao_da_competencia: 'Recepcionar calorosamente cada estudante na entrada da sala de aula com cumprimentos lúdicos.',
    Nome_da_Atividade: 'Ritual de Boas-Vindas & Escolha do Cumprimento à Porta',
    Objetivos_da_Atividade: 'Recepcionar individualmente cada estudante na porta da sala com uma escolha de cumprimento lúdico (toque de soquinho, dancinha rápida, aceno secreto ou abraço do mascote), criando conexão interpessoal e clima acolhedor imediato.',
    Materiais: 'Placa interativa de cumprimentos ilustrada na porta, Mascote de pelúcia',
    Duracao_sugerida: 8,
    Links: 'https://ativa.edu.br/recursos/ritual-cumprimentos',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Entrada individual com acolhimento de toda a turma',
    Momento_alocado: 1,
    Trilha: 'Habilidades para a Vida',
    Mascote: 'Garu',
  },
  {
    ID: 'ACT-002',
    Skil_ID: 'ACOLHIMENTO-2',
    Competencia: 'Roda de Acolhida e Canção Coletiva',
    Descricao_da_competencia: 'Estabelecer presença coletiva e sentimento de pertença através de canção de acolhida.',
    Nome_da_Atividade: 'Roda de Recepção & Canção Disparadora de Boas-Vindas',
    Objetivos_da_Atividade: 'Reunir os alunos no tapete central para uma canção ritmada de boas-vindas com palmas e chamamento animado de cada colega pelo nome, estabelecendo presença coletiva e alegria antes de qualquer atividade curricular.',
    Materiais: 'Tapete de acolhida, Instrumento de percussão suave (pandeiro ou chocalho)',
    Duracao_sugerida: 10,
    Links: 'https://ativa.edu.br/recursos/cancao-acolhida',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Grande círculo de acolhida',
    Momento_alocado: 1,
    Trilha: 'Habilidades para a Vida',
    Mascote: 'Guima',
  },
  {
    ID: 'ACT-003',
    Skil_ID: 'ACOLHIMENTO-3',
    Competencia: 'Check-in de Energia e Boas-Vindas',
    Descricao_da_competencia: 'Identificar a disposição inicial e receber validação afetiva do mediador e da turma.',
    Nome_da_Atividade: 'Check-in do Clima Pessoal e Acolhimento Afetivo',
    Objetivos_da_Atividade: 'Cada estudante escolhe um crachá de energia ou emoji visual para indicar como chega à aula, enquanto o professor-mediador valida o acolhimento com uma palavra de carinho e incentivo, criando segurança psicológica.',
    Materiais: 'Mural de emojis do tempo/clima pessoal, Pregadores coloridos dos alunos',
    Duracao_sugerida: 8,
    Links: 'https://ativa.edu.br/recursos/checkin-clima',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Turma em semicírculo de boas-vindas',
    Momento_alocado: 1,
    Trilha: 'Habilidades para a Vida',
    Mascote: 'Garu',
  },

  // ================= MOMENTO 2: ACOLHIMENTO E ENGAJAMENTO (Life Skills & Integração) =================
  {
    ID: 'ACT-010',
    Skil_ID: 'H1',
    Competencia: 'Controle de Atenção e Foco na Tarefa',
    Descricao_da_competencia: 'Sustentar o foco atencional na atividade pedagógica e regular distrações ambientais.',
    Nome_da_Atividade: 'A Viagem do Sino Mágico & Respiração da Flor',
    Objetivos_da_Atividade: 'Desenvolver a atenção plena, autorregulação e presença mental antes de iniciar os desafios cognitivos. O professor toca suavemente o sino e os alunos fecham os olhos, erguendo a mão quando o som sumir por completo.',
    Materiais: 'Sino tibetano ou triângulo musical, Cartaz da respiração flor-e-vela',
    Duracao_sugerida: 12,
    Links: 'https://ativa.edu.br/recursos/mindfulness-criancas',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Turma toda reunida em roda',
    Momento_alocado: 2,
    Mascote: 'Garu',
  },
  {
    ID: 'ACT-011',
    Skil_ID: 'H6',
    Competencia: 'Nomeação de Emoções Próprias',
    Descricao_da_competencia: 'Reconhecer e nomear estados emocionais internos (alegria, medo, raiva, frustração).',
    Nome_da_Atividade: 'Termômetro das Emoções com o Mascote Guima',
    Objetivos_da_Atividade: 'Identificar e verbalizar o estado emocional inicial, construindo segurança psicológica e empatia coletiva. Cada estudante fixa seu prendedor na cor correspondente e compartilha como chega à aula.',
    Materiais: 'Termômetro das Emoções colorido em feltro, Prendedores de madeira personalizados, Mascote Guima',
    Duracao_sugerida: 15,
    Links: 'https://ativa.edu.br/recursos/termometro-emocoes',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Roda de acolhida em grande grupo',
    Momento_alocado: 2,
    Mascote: 'Guima',
  },
  {
    ID: 'ACT-012',
    Skil_ID: 'H7',
    Competencia: 'Empatia e Percepção do Outro',
    Descricao_da_competencia: 'Demonstrar consideração pelos sentimentos alheios e oferecer ajuda espontânea.',
    Nome_da_Atividade: 'A Teia da Solidariedade e Elogio Sincero',
    Objetivos_da_Atividade: 'Estimular o reconhecimento positivo mútuo e a percepção de que a turma forma uma rede cooperativa interdependente através do lançamento de um novelo de lã entrelaçado.',
    Materiais: 'Novelo de lã colorida grossa',
    Duracao_sugerida: 15,
    Links: 'https://ativa.edu.br/recursos/teia-cooperativa',
    Nivel: 'Mochileiro',
    Quantidade_de_alunos: 'Roda em pé de 15 a 30 alunos',
    Momento_alocado: 2,
    Mascote: 'Garu',
  },
  {
    ID: 'ACT-013',
    Skil_ID: 'H2',
    Competencia: 'Controle Inibitório de Impulsos',
    Descricao_da_competencia: 'Aguardar a sua vez de falar e inibir respostas motoras ou verbais impulsivas.',
    Nome_da_Atividade: 'Desafio do Estatuto Secreto do Mascote Cléo',
    Objetivos_da_Atividade: 'Treinar o tempo de espera, escuta ativa e controle motor através de uma dinâmica musical de comandos visuais e inversão de regras lógicas.',
    Materiais: 'Pandeiro ou palmas ritmadas, Cartões de comando verde e vermelho',
    Duracao_sugerida: 12,
    Links: 'https://ativa.edu.br/recursos/controle-inibitorio-jogos',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Turma em círculo dinâmico',
    Momento_alocado: 2,
    Mascote: 'Cléo',
  },
  {
    ID: 'ACT-014',
    Skil_ID: 'H11',
    Competencia: 'Comunicação Assertiva e Escuta Ativa',
    Descricao_da_competencia: 'Expressar ideias com clareza e escutar com atenção sem interromper os pares.',
    Nome_da_Atividade: 'O Enigma do Mensageiro Secreto',
    Objetivos_da_Atividade: 'Exercitar a clareza na transmissão de pistas contextuais e checagem de entendimento mútuo para decifrar a mensagem secreta do dia.',
    Materiais: 'Cartões com charadas reflexivas, Ampulheta de 1 minuto',
    Duracao_sugerida: 15,
    Links: 'https://ativa.edu.br/recursos/comunicacao-assertiva',
    Nivel: 'Navegador',
    Quantidade_de_alunos: 'Pequenos grupos de 4 alunos',
    Momento_alocado: 2,
    Mascote: 'Sydney',
  },

  // ================= MOMENTO 3: LABORATÓRIO PRÁTICO & CONCRETO (Competências Técnicas/Focais) =================
  {
    ID: 'ACT-020',
    Skil_ID: 'L2',
    Competencia: 'Identificação de Rimas e Aliterações',
    Descricao_da_competencia: 'Identificar rimas e repetições de sons iniciais em cantigas e poemas.',
    Nome_da_Atividade: 'Laboratório das Rimas: O Baú Secreto dos Pares Sonoros',
    Objetivos_da_Atividade: 'Identificar semelhanças e diferenças fonológicas nos sons finais das palavras, unindo pares rimados (ex: PÃO - LEÃO, GATO - PATO) com pregadores e criando versos autorais.',
    Materiais: 'Cartões ilustrados com palavras rimadas, Baú lúdico do Guima, Fichas com círculos coloridos, Pregadores de madeira',
    Duracao_sugerida: 40,
    Links: 'https://ativa.edu.br/recursos/laboratorio-rimas',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Duplas colaborativas de ZDP heterogênea',
    Momento_alocado: 3,
    Scaffolding: 'Fornecer pistas visuais com destaque em cores fortes nas terminações rimadas e permitir que o professor fale o som final prolongado.',
    Challenge: 'Estimular a dupla a inventar uma parlenda inédita de 4 versos com 2 pares de rimas novos para apresentar.',
    Mascote: 'Guima',
  },
  {
    ID: 'ACT-021',
    Skil_ID: 'MA2',
    Competencia: 'Adição e Subtração Básicas',
    Descricao_da_competencia: 'Resolver problemas simples de adição e subtração com significados básicos.',
    Nome_da_Atividade: 'Oficina do Mercadinho Ativo com Material Dourado',
    Objetivos_da_Atividade: 'Resolver situações-problema de adição (juntar e acrescentar) e subtração (retirar e comparar) simulando um mercadinho escolar com contagem concreta de barras e cubinhos.',
    Materiais: 'Cédulas de dinheiro lúdico, Embalagens recicladas etiquetadas com preços até 20, Material dourado (barras e cubinhos), Tabelas de registro de compra',
    Duracao_sugerida: 45,
    Links: 'https://ativa.edu.br/recursos/mercadinho-matematica',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Grupos de 4 com funções rotativas (2 caixas, 2 compradores)',
    Momento_alocado: 3,
    Scaffolding: 'Restringir valores a números até 10 e utilizar a reta numérica tátil com tampinhas para apoiar o cálculo do troco.',
    Challenge: 'Propor compra de 3 itens com desconto de cupom de 5 reais, exigindo raciocínio aditivo e subtrativo combinado.',
    Mascote: 'Cléo',
  },
  {
    ID: 'ACT-022',
    Skil_ID: 'L13',
    Competencia: 'Decodificação e Fluência de Palavras Complexas',
    Descricao_da_competencia: 'Ler palavras com estruturas silábicas complexas (CCV, CVC) com precisão e velocidade.',
    Nome_da_Atividade: 'Trilha dos Mistérios: Leitura em Duplas Sombra',
    Objetivos_da_Atividade: 'Aumentar a precisão e a velocidade na decodificação de sílabas complexas (LH, NH, CH, dígrafos e encontros consonantais) com apoio mútuo através de leitura em eco.',
    Materiais: 'Tabuleiro da Trilha dos Mistérios, Cartas de palavras com desafios fonológicos, Cronômetro de areia de 1 min, Marcadores coloridos',
    Duracao_sugerida: 40,
    Links: 'https://ativa.edu.br/recursos/fluencia-sombra',
    Nivel: 'Mochileiro',
    Quantidade_de_alunos: 'Duplas de leitura assistida',
    Momento_alocado: 3,
    Scaffolding: 'Decompor as palavras em cartelas silábicas destacadas e fornecer pistas contextuais por figuras.',
    Challenge: 'Ler um parágrafo narrativo curto com 5 palavras complexas em menos de 40 segundos mantendo a expressividade.',
    Mascote: 'Guima',
  },
  {
    ID: 'ACT-023',
    Skil_ID: 'MA9',
    Competencia: 'Multiplicação como Adição de Parcelas Iguais',
    Descricao_da_competencia: 'Compreender a multiplicação como adição de parcelas iguais e organização retangular.',
    Nome_da_Atividade: 'Construção da Cidade Retangular & Malhas Geométricas',
    Objetivos_da_Atividade: 'Compreender a multiplicação através da organização retangular e da soma de parcelas iguais em papel quadriculado, lançando dados para delimitar áreas de prédios na malha.',
    Materiais: 'Malhas quadriculadas de 1cm, Lápis de cor, Dados de 6 faces, Fichas de registro de áreas',
    Duracao_sugerida: 45,
    Links: 'https://ativa.edu.br/recursos/cidade-retangular',
    Nivel: 'Mochileiro',
    Quantidade_de_alunos: 'Pares produtivos',
    Momento_alocado: 3,
    Scaffolding: 'Utilizar pecinhas de Lego ou cubinhos físicos para montar a estrutura 3D antes de passar para o desenho na malha.',
    Challenge: 'Calcular a área de edifícios compostos combinando dois retângulos vizinhos (propriedade distributiva intuitiva).',
    Mascote: 'Cléo',
  },
  {
    ID: 'ACT-024',
    Skil_ID: 'E1',
    Competencia: 'Escrita de Palavras e Segmentação Silábica',
    Descricao_da_competencia: 'Segmentar palavras em sílabas e associar fonemas aos grafemas correspondentes.',
    Nome_da_Atividade: 'Oficina das Letras Vivas e Carimbos Alfabéticos',
    Objetivos_da_Atividade: 'Segmentar oralmente palavras em sílabas e associar cada fonema ao seu respectivo grafema na escrita alfabética, carimbando letra por letra para ilustrar.',
    Materiais: 'Carimbos de letras ou blocos magnéticos, Almofadas de tinta atóxica, Tiras de papel pardo, Cartões de figuras',
    Duracao_sugerida: 40,
    Links: 'https://ativa.edu.br/recursos/letras-vivas',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Duplas colaborativas',
    Momento_alocado: 3,
    Scaffolding: 'Disponibilizar o alfabeto visual ilustrado com pistas anatômicas da boca na articulação do som.',
    Challenge: 'Escrever uma frase completa usando a palavra formada e adicionar uma característica descritiva.',
    Mascote: 'Édgar',
  },
  {
    ID: 'ACT-025',
    Skil_ID: 'D4',
    Competencia: 'Ciclos da Água e Recursos Hídricos',
    Descricao_da_competencia: 'Identificar as transformações da água na natureza e sua importância para os seres vivos.',
    Nome_da_Atividade: 'Construção do Mini-Terrário e Ciclo da Água no Pote',
    Objetivos_da_Atividade: 'Demonstrar empiricamente as etapas de evaporação, condensação e precipitação em um ecossistema fechado com plantas vivas e observação das gotículas.',
    Materiais: 'Potes de vidro transparentes com tampa, Pedregulhos, carvão ativado, terra e mudas de musgo, Borrifeador de água, Filme plástico',
    Duracao_sugerida: 45,
    Links: 'https://ativa.edu.br/recursos/terrario-ciclo-agua',
    Nivel: 'Mochileiro',
    Quantidade_de_alunos: 'Trios de investigação científica',
    Momento_alocado: 3,
    Scaffolding: 'Fornecer roteiro visual ilustrado com setas indicando cada camada e legenda explicativa simples.',
    Challenge: 'Elaborar uma hipótese sobre o que aconteceria se a luz solar fosse bloqueada por 48 horas e testar.',
    Mascote: 'Ada',
  },

  // ================= MOMENTO 4: REVISÃO E SISTEMATIZAÇÃO COLETIVA =================
  {
    ID: 'ACT-030',
    Skil_ID: 'L2',
    Competencia: 'Identificação de Rimas e Aliterações',
    Descricao_da_competencia: 'Identificar rimas e repetições de sons iniciais em cantigas e poemas.',
    Nome_da_Atividade: 'Mural Coletivo dos Pares Rimados & Registro Fotográfico',
    Objetivos_da_Atividade: 'Sistematizar a regra fonológica no quadro, validar o aprendizado com partilha coletiva e arquivar produções no portfólio autêntico do aluno.',
    Materiais: 'Mural de papel kraft, Post-its ou cartões produzidos pelas duplas, Fita adesiva, Tablet para foto',
    Duracao_sugerida: 15,
    Links: 'https://ativa.edu.br/recursos/mural-rimas',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Toda a turma no painel central',
    Momento_alocado: 4,
    Mascote: 'Guima',
  },
  {
    ID: 'ACT-031',
    Skil_ID: 'MA2',
    Competencia: 'Adição e Subtração Básicas',
    Descricao_da_competencia: 'Resolver problemas simples de adição e subtração com significados básicos.',
    Nome_da_Atividade: 'Auditoria dos Caixas e Diário de Bordo do Matemático',
    Objetivos_da_Atividade: 'Comparar estratégias de cálculo mental observadas durante a aula e registrar a conclusão formal no quadro.',
    Materiais: 'Quadro branco e canetas coloridas, Diário de Bordo ATIVA impresso',
    Duracao_sugerida: 15,
    Links: 'https://ativa.edu.br/recursos/diario-matematico',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Grande grupo reflexivo',
    Momento_alocado: 4,
    Mascote: 'Cléo',
  },
  {
    ID: 'ACT-032',
    Skil_ID: 'H1',
    Competencia: 'Controle de Atenção e Foco na Tarefa',
    Descricao_da_competencia: 'Sustentar o foco atencional na atividade pedagógica e regular distrações ambientais.',
    Nome_da_Atividade: 'Roda de Gratidão e Celebração do Esforço',
    Objetivos_da_Atividade: 'Consolidar o sentimento de pertença, valorizar o esforço na Zona de Desenvolvimento Proximal e fechar o ciclo pedagógico com tranquilidade.',
    Materiais: 'Mascote mediador Garu, Quadro de estrelas colaborativas',
    Duracao_sugerida: 10,
    Links: 'https://ativa.edu.br/recursos/roda-gratidao',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Círculo de fechamento da aula',
    Momento_alocado: 4,
    Mascote: 'Garu',
  },
  // Mais atividades para o Momento 1: Acolhimento e Engajamento
  {
    ID: 'ACT-004',
    Skil_ID: 'ACOLHIMENTO-4',
    Competencia: 'Quebra-Gelo e Integração Inicial',
    Descricao_da_competencia: 'Engajar os alunos corporalmente e vocalmente para despertar a prontidão e o riso compartilhado.',
    Nome_da_Atividade: 'Quebra-Gelo do Cumprimento em Onda Sonora',
    Objetivos_da_Atividade: 'Dinâmica rápida e divertida de engajamento motor: os alunos iniciam uma "onda" de cumprimento rápido pelos braços e um coro animado de boas-vindas celebrando o reencontro da turma.',
    Materiais: 'Ampulheta de 3 minutos, Fichas com gestos divertidos de boas-vindas',
    Duracao_sugerida: 8,
    Links: 'https://ativa.edu.br/recursos/onda-sonora',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Turma em pé no semicírculo de entrada',
    Momento_alocado: 1,
    Trilha: 'Habilidades para a Vida',
    Mascote: 'Guima',
  },
  {
    ID: 'ACT-005',
    Skil_ID: 'ACOLHIMENTO-5',
    Competencia: 'Gentileza e Conexão Interpessoal',
    Descricao_da_competencia: 'Praticar saudações amigáveis e acolher ativamente os colegas ao chegar à sala.',
    Nome_da_Atividade: 'Desafio do Sorriso Secreto e Boas-Vindas aos Colegas',
    Objetivos_da_Atividade: 'Receber os estudantes com um cartão de missão secreta de boas-vindas: encontrar um amigo na sala e dar um elogio ou sorriso genuíno antes de escolher seu lugar.',
    Materiais: 'Cartões ilustrados de gentileza matinal, Carimbo de presença com sorriso',
    Duracao_sugerida: 7,
    Links: 'https://ativa.edu.br/recursos/sorriso-secreto',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Duplas de recepção no espaço da sala',
    Momento_alocado: 1,
    Trilha: 'Habilidades para a Vida',
    Mascote: 'Garu',
  },
  {
    ID: 'ACT-006',
    Skil_ID: 'ACOLHIMENTO-6',
    Competencia: 'Partilha de Entrada e Vínculo Positivo',
    Descricao_da_competencia: 'Compartilhar pequenos momentos positivos e conectar o grupo antes do início das tarefas.',
    Nome_da_Atividade: 'A Caixa das Boas Notícias e Conexão Inicial',
    Objetivos_da_Atividade: 'Acolher a chegada dos alunos permitindo que quem desejar compartilhe rapidamente uma novidade boa da semana em até 30 segundos, aquecendo os vínculos interpessoais.',
    Materiais: 'Caixa decorada de boas notícias, Microfone lúdico de brinquedo',
    Duracao_sugerida: 10,
    Links: 'https://ativa.edu.br/recursos/caixa-boas-noticias',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Roda acolhedora no tapete',
    Momento_alocado: 1,
    Trilha: 'Habilidades para a Vida',
    Mascote: 'Cléo',
  },
  // Mais atividades para o Momento 2: Habilidades para a Vida
  {
    ID: 'ACT-015',
    Skil_ID: 'H14',
    Competencia: 'Persistência Diante de Desafios Difíceis',
    Descricao_da_competencia: 'Demonstrar persistência diante de obstáculos sem desistir precocemente.',
    Nome_da_Atividade: 'Roda da Coragem & O Poder da Palavra "Ainda"',
    Objetivos_da_Atividade: 'Refletir sobre o erro como oportunidade de aprendizagem neuroplástica. Cada aluno compartilha algo que "ainda não sabe fazer bem" e recebe o incentivo da turma.',
    Materiais: 'Crachá mágico do "Ainda", Cartaz da Mentalidade de Crescimento do Garu',
    Duracao_sugerida: 15,
    Links: 'https://ativa.edu.br/recursos/poder-do-ainda',
    Nivel: 'Mochileiro',
    Quantidade_de_alunos: 'Roda de conversa mediada',
    Momento_alocado: 2,
    Mascote: 'Garu',
  },
  {
    ID: 'ACT-016',
    Skil_ID: 'H21',
    Competencia: 'Resolução Positiva de Conflitos',
    Descricao_da_competencia: 'Solucionar desacordos com diálogo assertivo e empatia.',
    Nome_da_Atividade: 'Ponte da Conciliação e Diálogo sem Julgamentos',
    Objetivos_da_Atividade: 'Simular pequenos impasses do recreio usando fantoches e encontrar conjuntamente 3 alternativas pacíficas que contemplem as necessidades de ambas as partes.',
    Materiais: 'Dois fantoches de meia, Tapete da Ponte do Diálogo',
    Duracao_sugerida: 15,
    Links: 'https://ativa.edu.br/recursos/ponte-conciliacao',
    Nivel: 'Navegador',
    Quantidade_de_alunos: 'Turma em círculo de mediação',
    Momento_alocado: 2,
    Mascote: 'Garu',
  },
  // Mais atividades para o Momento 3: Laboratório Prático & Concreto
  {
    ID: 'ACT-026',
    Skil_ID: 'L1',
    Competencia: 'Consciência Fonológica e Fonemas',
    Descricao_da_competencia: 'Identificar fonemas e sons iniciais em palavras orais.',
    Nome_da_Atividade: 'Laboratório dos Caçadores de Sons & Pistas do Guima',
    Objetivos_da_Atividade: 'Duplas recebem lupas e cartelas de bingo sonoro. Devem explorar objetos dispostos nas bancadas e identificar aqueles que começam com o mesmo fonema-alvo sorteado.',
    Materiais: 'Lupas plásticas, Bandejas sensoriais com miniaturas de animais e objetos, Cartelas de bingo de fonemas',
    Duracao_sugerida: 40,
    Links: 'https://ativa.edu.br/recursos/bingo-fonemas',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Duplas cooperativas com mediação docente',
    Momento_alocado: 3,
    Scaffolding: 'Professor articula o som inicial com apoio visual de cartões articulatórios.',
    Challenge: 'Desafiar a dupla a escrever a letra inicial de 5 objetos e inventar uma frase com dois deles.',
    Mascote: 'Guima',
  },
  {
    ID: 'ACT-027',
    Skil_ID: 'MA1',
    Competencia: 'Sentido Numérico e Contagem',
    Descricao_da_competencia: 'Contar coleções e associar quantidades ao símbolo numérico.',
    Nome_da_Atividade: 'Balança dos Números e Desafio do Equilíbrio Concreto',
    Objetivos_da_Atividade: 'Utilizar balança pedagógica de dois pratos e pesos numerados para verificar equivalências de quantidade e relacionar numerais com agrupamentos concretos.',
    Materiais: 'Balanças pedagógicas de pratos, Pesos graduados coloridos, Fichas de desafios matemáticos da Cléo',
    Duracao_sugerida: 40,
    Links: 'https://ativa.edu.br/recursos/balanca-numerica',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Grupos de 3 a 4 alunos',
    Momento_alocado: 3,
    Scaffolding: 'Disponibilizar material dourado para que o aluno confira a quantidade física antes de pesar.',
    Challenge: 'Encontrar duas combinações diferentes de pesos que equilibrem a mesma massa no prato oposto.',
    Mascote: 'Cléo',
  },
  {
    ID: 'ACT-028',
    Skil_ID: 'H6',
    Competencia: 'Nomeação de Emoções Próprias',
    Descricao_da_competencia: 'Reconhecer e nomear estados emocionais internos.',
    Nome_da_Atividade: 'Laboratório das Expressões: O Espelho das Histórias Vivas',
    Objetivos_da_Atividade: 'Alunos trabalham em duplas com pequenos espelhos de mão e cartões de cenários do cotidiano, expressando corporalmente e registrando em diário visual a emoção provocada.',
    Materiais: 'Espelhos inquebráveis de mão, Cartões de cenários ilustrados, Fichas de registro do Diário Emocional',
    Duracao_sugerida: 35,
    Links: 'https://ativa.edu.br/recursos/laboratorio-emocoes',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Duplas reflexivas',
    Momento_alocado: 3,
    Trilha: 'Habilidades para a Vida',
    Scaffolding: 'Cartão com banco de palavras emocionais ilustradas com cores correspondentes.',
    Challenge: 'Criar uma estratégia prática que o personagem da história poderia usar para se acalmar.',
    Mascote: 'Garu',
  },
  {
    ID: 'ACT-029',
    Skil_ID: 'H1',
    Competencia: 'Controle de Atenção e Foco na Tarefa',
    Descricao_da_competencia: 'Sustentar o foco atencional na atividade pedagógica e regular distrações ambientais.',
    Nome_da_Atividade: 'Laboratório da Atenção Sustentada e Foco Laser',
    Objetivos_da_Atividade: 'Duplas realizam circuito de montagem com peças miúdas e labirinto de concentração com cronômetro cooperativo, monitorando o foco mútuo sem distrações.',
    Materiais: 'Labirintos de precisão em madeira, Peças de encaixe fino, Cronômetro de areia',
    Duracao_sugerida: 35,
    Links: 'https://ativa.edu.br/recursos/laboratorio-foco',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Duplas cooperativas',
    Momento_alocado: 3,
    Trilha: 'Habilidades para a Vida',
    Scaffolding: 'Reduzir o tempo para 2 minutos por rodada e utilizar sinal sonoro suave de checagem.',
    Challenge: 'Completar o percurso com estímulo sonoro de fundo moderado mantendo o silêncio.',
    Mascote: 'Garu',
  },
  {
    ID: 'ACT-029B',
    Skil_ID: 'H2',
    Competencia: 'Controle Inibitório de Impulsos',
    Descricao_da_competencia: 'Aguardar a sua vez de falar e inibir respostas motoras ou verbais impulsivas.',
    Nome_da_Atividade: 'Oficina do Controle Motor e Desafio dos Comandos Inversos',
    Objetivos_da_Atividade: 'Pequenos grupos trabalham circuitos de regras invertidas (ex: quando a luz for verde, parar; quando for vermelha, avançar) treinando inibição de respostas automáticas.',
    Materiais: 'Placas sinalizadoras coloridas, Bastões de equilíbrio em espuma',
    Duracao_sugerida: 35,
    Links: 'https://ativa.edu.br/recursos/oficina-controle-inibitorio',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Pequenos grupos de 4 alunos',
    Momento_alocado: 3,
    Trilha: 'Habilidades para a Vida',
    Scaffolding: 'Permitir um segundo de pausa reflexiva antes de cada comando.',
    Challenge: 'Adicionar um terceiro comando auditivo simultâneo.',
    Mascote: 'Cléo',
  },
  {
    ID: 'ACT-029C',
    Skil_ID: 'H7',
    Competencia: 'Empatia e Percepção do Outro',
    Descricao_da_competencia: 'Demonstrar consideração pelos sentimentos alheios e oferecer ajuda espontânea.',
    Nome_da_Atividade: 'Laboratório da Torre Cooperativa e Empatia em Duplas',
    Objetivos_da_Atividade: 'Duplas constroem uma estrutura vertical utilizando cordas conectadas a um gancho central, exigindo sincronização mútua e escuta das necessidades do colega.',
    Materiais: 'Kit de blocos de madeira com gancho central e 4 cordões, Tapete de montagem',
    Duracao_sugerida: 40,
    Links: 'https://ativa.edu.br/recursos/torre-cooperativa',
    Nivel: 'Mochileiro',
    Quantidade_de_alunos: 'Duplas colaborativas',
    Momento_alocado: 3,
    Trilha: 'Habilidades para a Vida',
    Scaffolding: 'Professor segura a base para estabilizar nas primeiras 2 peças.',
    Challenge: 'Construir a torre de 6 andares comunicando-se apenas por gestos e olhares.',
    Mascote: 'Garu',
  },
  {
    ID: 'ACT-029D',
    Skil_ID: 'L3',
    Competencia: 'Correspondência Grafema-Fonema',
    Descricao_da_competencia: 'Relacionar letras aos seus sons fonéticos correspondentes.',
    Nome_da_Atividade: 'Laboratório das Letras Secretas e Caixa Sensorial de Fonemas',
    Objetivos_da_Atividade: 'Investigar envelopes lacrados com pistas sonoras gravadas e associar cada som ao alfabeto magnético na bancada de exploração.',
    Materiais: 'Alfabeto móvel magnético, Lousas individuais, Cartões ilustrados de vocabulário',
    Duracao_sugerida: 40,
    Links: 'https://ativa.edu.br/recursos/grafema-fonema',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Duplas de investigação',
    Momento_alocado: 3,
    Trilha: 'Leitura',
    Scaffolding: 'Fornecer fichas articulatórias mostrando o formato da boca no som.',
    Challenge: 'Formar 3 palavras inéditas combinando os grafemas descobertos.',
    Mascote: 'Guima',
  },
  {
    ID: 'ACT-029E',
    Skil_ID: 'MA3',
    Competencia: 'Composição e Decomposição Decimal',
    Descricao_da_competencia: 'Compor e decompor números naturais em dezenas e unidades.',
    Nome_da_Atividade: 'Oficina do Banco do Mascote Cléo: Trocas de Dezenas',
    Objetivos_da_Atividade: 'Simular transações concretas no ábaco e material dourado, agrupando 10 cubinhos em 1 barra de dezena para resolver enigmas numéricos.',
    Materiais: 'Ábacos abertos de madeira, Material dourado, Fichas de desafios numéricos',
    Duracao_sugerida: 40,
    Links: 'https://ativa.edu.br/recursos/dezenas-unidades',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Grupos de 3 a 4 alunos',
    Momento_alocado: 3,
    Trilha: 'Matemática',
    Scaffolding: 'Utilizar tapete com duas colunas claramente coloridas (Vermelho = Dezena, Azul = Unidade).',
    Challenge: 'Decompor valores maiores que 50 de duas maneiras diferentes.',
    Mascote: 'Cléo',
  },
  // Mais atividades para o Momento 4: Revisão e Sistematização
  {
    ID: 'ACT-033',
    Skil_ID: 'L1',
    Competencia: 'Consciência Fonológica e Fonemas',
    Descricao_da_competencia: 'Identificar fonemas e sons iniciais em palavras orais.',
    Nome_da_Atividade: 'Passaporte das Descobertas: Registro Visual no Portfólio',
    Objetivos_da_Atividade: 'Cada aluno cola no seu passaporte pedagógico a ficha com os fonemas conquistados no dia e recebe o carimbo simbólico do mascote Guima.',
    Materiais: 'Passaporte ATIVA impresso, Carimbo do mascote Guima, Lápis de cor',
    Duracao_sugerida: 12,
    Links: 'https://ativa.edu.br/recursos/passaporte-conquistas',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Registro individual com socialização em duplas',
    Momento_alocado: 4,
    Mascote: 'Guima',
  },
  {
    ID: 'ACT-034',
    Skil_ID: 'H14',
    Competencia: 'Persistência Diante de Desafios Difíceis',
    Descricao_da_competencia: 'Demonstrar persistência diante de obstáculos sem desistir precocemente.',
    Nome_da_Atividade: 'Círculo da Metacognição: "O que aprendi hoje e como superei a dúvida"',
    Objetivos_da_Atividade: 'Socialização coletiva rápida onde 3 estudantes compartilham qual foi o momento mais difícil da aula de laboratório e qual estratégia usaram para não desistir.',
    Materiais: 'Bastão da fala de madeira, Quadro de honra do esforço',
    Duracao_sugerida: 10,
    Links: 'https://ativa.edu.br/recursos/circulo-metacognicao',
    Nivel: 'Mochileiro',
    Quantidade_de_alunos: 'Grande roda de síntese',
    Momento_alocado: 4,
    Trilha: 'Habilidades para a Vida',
    Mascote: 'Garu',
  },
  {
    ID: 'ACT-035',
    Skil_ID: 'H6',
    Competencia: 'Nomeação de Emoções Próprias',
    Descricao_da_competencia: 'Reconhecer e nomear emoções que sente.',
    Nome_da_Atividade: 'Mural das Emoções & Síntese no Diário Reflexivo',
    Objetivos_da_Atividade: 'Registrar no diário de bordo a emoção predominante durante os desafios práticos do laboratório e fixar a ficha de reflexão no portfólio individual.',
    Materiais: 'Diário de bordo das emoções, Fichas de carinhas ilustradas',
    Duracao_sugerida: 12,
    Links: 'https://ativa.edu.br/recursos/mural-emocoes-sintese',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Registro individual com socialização',
    Momento_alocado: 4,
    Trilha: 'Habilidades para a Vida',
    Mascote: 'Garu',
  },
  {
    ID: 'ACT-036',
    Skil_ID: 'MA1',
    Competencia: 'Sentido Numérico e Contagem',
    Descricao_da_competencia: 'Contar coleções e associar quantidades ao símbolo numérico.',
    Nome_da_Atividade: 'Varal das Quantidades & Registro Matemático no Portfólio',
    Objetivos_da_Atividade: 'Organizar os registros numéricos e as representações construídas durante o laboratório no varal didático, arquivando no portfólio pessoal.',
    Materiais: 'Varal e prendedores coloridos, Fichas de registro numérico da Cléo',
    Duracao_sugerida: 12,
    Links: 'https://ativa.edu.br/recursos/varal-quantidades',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Toda a turma no painel da sala',
    Momento_alocado: 4,
    Trilha: 'Matemática',
    Mascote: 'Cléo',
  },
];

export const Banco_de_Recursos_Atividades: BancoDeRecursosAtividadeItem[] =
  RAW_BANCO_DE_RECURSOS_ATIVIDADES.map(normalizeResourceItem);

// =========================================================================
// 3. MOTOR RELACIONAL DE BUSCA E CRUZAMENTO (LÓGICA EM 4 PASSOS)
// Passo 1: Mapeamento de Necessidade (Base_de_Competencias)
// Passo 2: Filtragem de Atividades (Base_de_Atividades)
// Passo 3: Restrição de Tempo (<= 90 min) e Nível
// Passo 4: Alocação Estratégica (Momento 3 para técnica; Momento 2 para Life Skills)
// Fallback: Geração Inédita com schema rigoroso
// =========================================================================

export interface RelationalQueryParams {
  skil_id?: string;
  competencia_nome?: string;
  tempo_disponivel_minutos?: number; // Teto de 90 min
  nivel_turma?: StudentLevel;
  momento_alvo?: 1 | 2 | 3 | 4;
}

export interface RelationalQueryResult {
  passo1_competencia: BancoDeRecursosCompetenciaItem | null;
  passo2_atividades_encontradas: BancoDeRecursosAtividadeItem[];
  passo3_atividades_filtradas: BancoDeRecursosAtividadeItem[];
  passo4_recomendacao_final: BancoDeRecursosAtividadeItem;
  is_inedita_fallback: boolean;
  justificativa_alocacao: string;
}

export function consultarECruzarBancosDeRecursos(
  params: RelationalQueryParams
): RelationalQueryResult {
  const { skil_id, competencia_nome, tempo_disponivel_minutos = 40, nivel_turma, momento_alvo } = params;

  // PASSO 1: Mapeamento de Necessidade na Base de Competências
  let compItem: BancoDeRecursosCompetenciaItem | null = null;
  if (skil_id) {
    compItem =
      Banco_de_Recursos_Competencia.find(
        (c) => c.Skil_ID.toUpperCase() === skil_id.toUpperCase().trim()
      ) || null;
  }
  if (!compItem && competencia_nome) {
    const term = competencia_nome.toLowerCase().trim();
    compItem =
      Banco_de_Recursos_Competencia.find(
        (c) =>
          c.Competencia.toLowerCase().includes(term) ||
          term.includes(c.Competencia.toLowerCase())
      ) || null;
  }
  if (!compItem) {
    compItem = Banco_de_Recursos_Competencia[1]; // Fallback para L2
  }

  // PASSO 2: Filtragem de Atividades na Base de Atividades
  const atividadesEncontradas = Banco_de_Recursos_Atividades.filter(
    (act) =>
      act.Skil_ID.toUpperCase() === compItem?.Skil_ID.toUpperCase() ||
      act.Competencia.toLowerCase().includes(compItem?.Competencia.toLowerCase() || '')
  );

  // PASSO 3: Restrição de Tempo e Nível
  const atividadesFiltradas = atividadesEncontradas.filter((act) => {
    const fitsTime = act.Duracao_sugerida <= tempo_disponivel_minutos;
    const fitsLevel = !nivel_turma || act.Nivel === nivel_turma;
    return fitsTime && fitsLevel;
  });

  // PASSO 4: Alocação Estratégica
  const isLifeSkill =
    compItem.Trilha === 'Habilidades para a Vida' ||
    compItem.Skil_ID.startsWith('H');

  let momentoDestino: 1 | 2 | 3 | 4 = 3;
  let justificativaAlocacao = '';

  if (isLifeSkill) {
    // Pode ir para Momento 2 (Acolhimento) ou Momento 3
    momentoDestino = momento_alvo === 2 ? 2 : 2;
    justificativaAlocacao =
      'Competência de Habilidades para a Vida (Life Skills): alocada estrategicamente no Momento 2 (Acolhimento e Engajamento).';
  } else {
    // Competência técnica/cognitiva vai EXCLUSIVAMENTE para Momento 3
    momentoDestino = 3;
    justificativaAlocacao =
      'Competência técnica/focal da BNCC: alocada exclusivamente no Momento 3 (Laboratório Prático & Concreto).';
  }

  // Verificar se há atividade do banco no momento correto que respeita o tempo
  let atividadeFinal = atividadesFiltradas.find(
    (act) => act.Momento_alocado === momentoDestino
  );

  let isIneditaFallback = false;

  // GERAÇÃO INÉDITA (FALLBACK): Se a busca na planilha não retornar atividade perfeita
  if (!atividadeFinal) {
    isIneditaFallback = true;
    const duracaoAjustada = Math.min(tempo_disponivel_minutos, momentoDestino === 2 ? 15 : 45);

    const rawInedita: RawBancoDeRecursosAtividadeItem = {
      ID: `ACT-INEDITA-${Date.now()}`,
      Skil_ID: compItem.Skil_ID,
      Competencia: compItem.Competencia,
      Descricao_da_competencia: compItem.Descricao_da_competencia,
      Nome_da_Atividade:
        momentoDestino === 2
          ? `Desafio Disparador: Roda de Investigação de ${compItem.Competencia}`
          : `Laboratório Ativo de ${compItem.Competencia} com Materiais Concretos`,
      Objetivos_da_Atividade: `Atividade inédita estruturada especificamente para ${compItem.Competencia} (${compItem.Skil_ID}). Os estudantes desenvolvem a habilidade em agrupamento cooperativo com materiais manipulativos concretos e mediação docente ajustada à Zona de Desenvolvimento Proximal.`,
      Materiais: 'Cartões pedagógicos ilustrados ATIVA, Material concreto manipulável, Fichas de registro de hipóteses',
      Duracao_sugerida: duracaoAjustada,
      Links: `https://ativa.edu.br/recursos/${compItem.Skil_ID.toLowerCase()}-inedita`,
      Nivel: nivel_turma || compItem.Nivel,
      Quantidade_de_alunos: momentoDestino === 2 ? 'Turma em círculo de acolhida' : 'Duplas colaborativas de ZDP heterogênea',
      Momento_alocado: momentoDestino,
      Scaffolding: 'Fornecer pistas visuais escalonadas, modelos concretos e mediação dialógica passo a passo.',
      Challenge: 'Desafiar a formular uma variação inédita do problema para outra dupla investigar.',
      Mascote: compItem.Trilha === 'Matemática' ? 'Cléo' : compItem.Trilha === 'Habilidades para a Vida' ? 'Garu' : 'Guima',
      created_by_ai: true,
    };
    atividadeFinal = normalizeResourceItem(rawInedita);
  }

  return {
    passo1_competencia: compItem,
    passo2_atividades_encontradas: atividadesEncontradas,
    passo3_atividades_filtradas: atividadesFiltradas,
    passo4_recomendacao_final: atividadeFinal,
    is_inedita_fallback: isIneditaFallback,
    justificativa_alocacao: justificativaAlocacao,
  };
}

/**
 * Retorna atividades do banco filtradas pelo Momento da Aula e Competência(s)
 * - Momento 1: Apenas atividades cadastradas para o Momento 1 (Acolhimento e Engajamento)
 * - Momento 2: Apenas atividades cadastradas para o Momento 2 (Habilidades para a Vida)
 * - Momento 3: Atividades de Laboratório, analisando toda a base de acordo com a trilha selecionada e competências dos alunos
 * - Momento 4: Apenas atividades cadastradas para o Momento 4 (Revisão e Sistematização)
 */
export function getActivitiesFromBank(
  moment: 1 | 2 | 3 | 4,
  competencyCodes?: string | string[],
  track?: KnowledgeTrack
): BancoDeRecursosAtividadeItem[] {
  const codesList: string[] = Array.isArray(competencyCodes)
    ? competencyCodes
    : competencyCodes
    ? [competencyCodes]
    : [];

  // Filtra ESTRITAMENTE as atividades do momento correspondente
  const list = Banco_de_Recursos_Atividades.filter((a) => a.Momento_alocado === moment);

  if (moment === 1) {
    // Momento 1: Acolhimento e Engajamento
    // Regra: NÃO utilize as competências alvo para este momento.
    // Conteúdo: Sugira atividades rápidas e gerais de recepção, cumprimento, quebra-gelo e acolhimento.
    return list;
  }

  if (moment === 2) {
    // Momento 2: Habilidades para a Vida & Socioemocional
    // Prioriza atividades socioemocionais alinhadas ao perfil da turma
    if (codesList.length > 0) {
      const matching = list.filter((a) =>
        codesList.includes(a.Skil_ID) || a.articulated_skills.some((s) => codesList.includes(s))
      );
      const others = list.filter((a) => !matching.includes(a));
      return [...matching, ...others];
    }
    return list;
  }

  if (moment === 3) {
    // Momento 3: Laboratório
    // REGRA DE INTERSECÇÃO ESTRITA:
    // 1) As sugestões devem OBRIGATORIAMENTE pertencer à Trilha selecionada
    // 2) Devem atender EXCLUSIVAMENTE às competências dos alunos selecionados
    let filtered = list;

    if (track) {
      filtered = filtered.filter((a) => a.track === track);
    }

    if (codesList.length > 0) {
      filtered = filtered.filter((a) =>
        codesList.includes(a.Skil_ID) || a.articulated_skills.some((s) => codesList.includes(s))
      );
    }

    return filtered;
  }

  if (moment === 4) {
    // Momento 4: Revisão e Sistematização (Portfólio)
    // Regra de Vínculo: As atividades deste momento dependem da escolha feita no Momento 3
    if (codesList.length > 0) {
      const matching = list.filter((a) =>
        codesList.includes(a.Skil_ID) || a.articulated_skills.some((s) => codesList.includes(s))
      );
      if (matching.length > 0) return matching;
    }
    if (track) {
      const trackMatching = list.filter((a) => a.track === track);
      if (trackMatching.length > 0) return trackMatching;
    }
    return list;
  }

  return list;
}

/**
 * Converte um item da Base de Atividades para a interface padrão Activity da plataforma
 */
export function convertResourceToActivity(resource: BancoDeRecursosAtividadeItem): Activity {
  return {
    id: resource.ID,
    skill_code: resource.Skil_ID,
    target_skill_code: resource.Skil_ID,
    skill_name: resource.Competencia,
    activity_name: resource.Nome_da_Atividade,
    title: resource.Nome_da_Atividade,
    description: resource.Objetivos_da_Atividade,
    track: resource.Skil_ID.startsWith('MA')
      ? 'Matemática'
      : resource.Skil_ID.startsWith('H')
      ? 'Habilidades para a Vida'
      : resource.Skil_ID.startsWith('E')
      ? 'Redação'
      : resource.Skil_ID.startsWith('D')
      ? 'Descoberta'
      : 'Leitura',
    required_level: resource.Nivel,
    duration_minutes: resource.Duracao_sugerida,
    age_group: '7 a 10 anos',
    suggested_group_size: resource.Quantidade_de_alunos,
    character_mascot: resource.Mascote || 'Guima',
    materials: resource.Materiais.split(',').map((s) => s.trim()),
    full_guide: {
      preparation: resource.Momento_alocado === 1 ? resource.Objetivos_da_Atividade : 'Organizar materiais concretos.',
      first_moment: resource.Momento_alocado === 2 ? resource.Objetivos_da_Atividade : 'Acolhimento com o mascote.',
      second_moment: resource.Momento_alocado === 3 ? resource.Objetivos_da_Atividade : 'Laboratório prático colaborativo.',
      review: resource.Momento_alocado === 4 ? resource.Objetivos_da_Atividade : 'Mural coletivo e registro.',
    },
    differentiation: {
      support: resource.Scaffolding || 'Oferecer pistas visuais e tutoria entre pares.',
      challenge: resource.Challenge || 'Propor criação de um novo problema correlato.',
    },
  };
}

export type ResourceBankActivity = BancoDeRecursosAtividadeItem;
export const BANCO_DE_RECURSOS_ATIVIDADES = Banco_de_Recursos_Atividades;

