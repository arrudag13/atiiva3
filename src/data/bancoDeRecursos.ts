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
  const track: KnowledgeTrack = raw.Skil_ID.startsWith('MA')
    ? 'Matemática'
    : raw.Skil_ID.startsWith('H')
    ? 'Habilidades para a Vida'
    : raw.Skil_ID.startsWith('E')
    ? 'Redação'
    : raw.Skil_ID.startsWith('D')
    ? 'Descoberta'
    : 'Leitura';

  const materialsArr = raw.Materiais.split(',').map((s) => s.trim()).filter(Boolean);
  const articulated_competencies = getArticulatedCompetenciesForSkill(raw.Skil_ID, track);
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
  // ================= MOMENTO 1: PREPARAÇÃO DO AMBIENTE E MATERIAIS =================
  {
    ID: 'ACT-001',
    Skil_ID: 'L1',
    Competencia: 'Consciência Fonológica e Fonemas',
    Descricao_da_competencia: 'Identificar fonemas e sons iniciais em palavras orais.',
    Nome_da_Atividade: 'Ilhas Fonológicas de Alfabetização',
    Objetivos_da_Atividade: 'Organizar o espaço físico da sala em ilhas colaborativas e disponibilizar envelopes com pistas sonoras para manipulação sensorial imediata pelos estudantes.',
    Materiais: 'Cartões ilustrados de objetos, Caixas sensoriais com letras móveis em EVA, Tapete de acolhida',
    Duracao_sugerida: 10,
    Links: 'https://ativa.edu.br/recursos/fonologia-ilhas',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Toda a turma (ilhas de 4 alunos)',
    Momento_alocado: 1,
    Mascote: 'Guima',
  },
  {
    ID: 'ACT-002',
    Skil_ID: 'MA1',
    Competencia: 'Sentido Numérico e Contagem',
    Descricao_da_competencia: 'Contar coleções e associar quantidades ao símbolo numérico.',
    Nome_da_Atividade: 'Estações de Manipulação Concreta e Contagem',
    Objetivos_da_Atividade: 'Dispor materiais manipulativos (material dourado, sementes e tampinhas) organizados por quantidade em bandejas para exploração tátil sem dispersão.',
    Materiais: 'Material Dourado (cubinhos e barras), Tampinhas plásticas coloridas, Potes transparentes graduados, Fichas numéricas',
    Duracao_sugerida: 10,
    Links: 'https://ativa.edu.br/recursos/contagem-concreta',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Toda a turma (bancadas em semicírculo)',
    Momento_alocado: 1,
    Mascote: 'Cléo',
  },
  {
    ID: 'ACT-003',
    Skil_ID: 'H1',
    Competencia: 'Controle de Atenção e Foco na Tarefa',
    Descricao_da_competencia: 'Sustentar o foco atencional na atividade pedagógica e regular distrações ambientais.',
    Nome_da_Atividade: 'Círculo de Acolhida e Espaço de Respiração Atenta',
    Objetivos_da_Atividade: 'Preparar o ambiente da sala em roda limpa e previsível para reduzir estímulos concorrentes e preparar a atenção sustentada dos alunos.',
    Materiais: 'Almofadas de chão ou cadeiras em círculo, Termômetro das Emoções em cartaz, Mascote Garu',
    Duracao_sugerida: 5,
    Links: 'https://ativa.edu.br/recursos/atencao-foco',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Turma completa em círculo',
    Momento_alocado: 1,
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
    Skil_ID: 'L2',
    Competencia: 'Identificação de Rimas e Aliterações',
    Descricao_da_competencia: 'Identificar rimas e repetições de sons iniciais em cantigas e poemas.',
    Nome_da_Atividade: 'A Caixa Secreta do Mascote e Enigma Disparador',
    Objetivos_da_Atividade: 'Recepcionar os alunos com uma caixa misteriosa contendo objetos rimados. Cada aluno tira um objeto e o grupo encontra sua rima cantada antes de se acomodar.',
    Materiais: 'Caixa decorada com o mascote Guima, Objetos concretos simples (pato, sapato, botão, pião)',
    Duracao_sugerida: 10,
    Links: 'https://ativa.edu.br/recursos/caixa-secreta-rimas',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Turma em pé no semicírculo de entrada',
    Momento_alocado: 1,
    Mascote: 'Guima',
  },
  {
    ID: 'ACT-005',
    Skil_ID: 'H6',
    Competencia: 'Nomeação de Emoções Próprias',
    Descricao_da_competencia: 'Reconhecer e nomear emoções que sente.',
    Nome_da_Atividade: 'Desafio Matinal: O Dado dos Sentimentos e Boas-Vindas',
    Objetivos_da_Atividade: 'Lançar um dado gigante de espuma com carinhas expressivas e convidar voluntários a demonstrar corporalmente a emoção sorteada em tom acolhedor e seguro.',
    Materiais: 'Dado gigante de espuma com expressões faciais, Painel de acolhida',
    Duracao_sugerida: 10,
    Links: 'https://ativa.edu.br/recursos/dado-sentimentos',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Turma reunida na entrada da sala',
    Momento_alocado: 1,
    Mascote: 'Garu',
  },
  {
    ID: 'ACT-006',
    Skil_ID: 'MA1',
    Competencia: 'Sentido Numérico e Contagem',
    Descricao_da_competencia: 'Contar coleções e associar quantidades ao símbolo numérico.',
    Nome_da_Atividade: 'Contagem das Pegadas do Mascote Cléo',
    Objetivos_da_Atividade: 'Alunos entram na sala pisando em pegadas numeradas de 1 a 20 coladas no chão, contando em voz alta ritmada até encontrar seu lugar designado.',
    Materiais: 'Adesivos de pegadas coloridas numeradas de 1 a 20, Cartão do mascote Cléo',
    Duracao_sugerida: 8,
    Links: 'https://ativa.edu.br/recursos/pegadas-numeradas',
    Nivel: 'Desbravador',
    Quantidade_de_alunos: 'Entrada individual e acolhida coletiva',
    Momento_alocado: 1,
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
    Scaffolding: 'Cartão com banco de palavras emocionais ilustradas com cores correspondentes.',
    Challenge: 'Criar uma estratégia prática que o personagem da história poderia usar para se acalmar.',
    Mascote: 'Garu',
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
    Mascote: 'Garu',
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
    if (codesList.length > 0) {
      const matchingCodes = list.filter((a) =>
        codesList.includes(a.Skil_ID) || a.articulated_skills.some((s) => codesList.includes(s))
      );
      const others = list.filter((a) => !matchingCodes.includes(a));
      return [...matchingCodes, ...others];
    }
    return list;
  }

  if (moment === 2) {
    // Momento 2: Habilidades para a Vida & Socioemocional
    // Prioriza atividades que contemplam as competências socioemocionais dos alunos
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
    // Analisa toda a planilha do sheets/banco para as melhores recomendações
    // cruzando a trilha selecionada e as competências dos alunos selecionados
    return [...list].sort((a, b) => {
      let scoreA = 0;
      let scoreB = 0;

      // Correspondência com a trilha selecionada (+10 pontos)
      if (track && a.track === track) scoreA += 10;
      if (track && b.track === track) scoreB += 10;

      // Correspondência direta com competências dos alunos (+20 pontos)
      if (codesList.includes(a.Skil_ID)) scoreA += 20;
      if (codesList.includes(b.Skil_ID)) scoreB += 20;

      // Correspondência nas competências articuladas da instrução diferenciada (+5 pontos)
      const aArticulatedMatch = a.articulated_skills.filter((s) => codesList.includes(s)).length;
      const bArticulatedMatch = b.articulated_skills.filter((s) => codesList.includes(s)).length;
      scoreA += aArticulatedMatch * 5;
      scoreB += bArticulatedMatch * 5;

      return scoreB - scoreA;
    });
  }

  if (moment === 4) {
    // Momento 4: Revisão e Sistematização (Portfólio)
    if (codesList.length > 0) {
      const matching = list.filter((a) =>
        codesList.includes(a.Skil_ID) || a.articulated_skills.some((s) => codesList.includes(s))
      );
      const others = list.filter((a) => !matching.includes(a));
      return [...matching, ...others];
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

