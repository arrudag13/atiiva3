import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Compass,
  Sparkles,
  Users,
  CheckCircle2,
  Clock,
  BookOpen,
  Send,
  Layers,
  HelpCircle,
  TrendingUp,
  AlertCircle,
  Save,
  Database,
  RefreshCw,
  Plus,
  Check,
  MessageSquare,
  Trash2,
  FileSpreadsheet,
  Calendar,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  X,
  HeartHandshake,
  Sliders,
  CheckSquare,
  Square,
  Info,
  Printer,
  FileDown,
  Eye,
  Search,
} from 'lucide-react';
import type {
  Activity,
  ClassRoom,
  KnowledgeTrack,
  LessonPlan,
  PedagogicalComment,
  Student,
  StudentLevel,
  User,
} from '../types/index.ts';
import {
  ATIVA_COMPETENCY_TREE,
  ATIVA_TRACKS,
  type CompetencyNode,
} from '../data/ativaMatrix.ts';
import {
  getArticulatedCompetenciesForSkill,
} from '../data/bancoDeRecursos.ts';
import {
  dataService,
  normalizeSkillCode,
  isValidExternalLink,
  parseActivityContent,
  type ActivityMomentItem,
  type BancoDeRecursosAtividadeItem,
  type ArticulatedCompetency,
} from '../services/dataService.ts';
import { getStartingSkillForStudent } from '../data/allCompetencyBank.ts';
import { LevelBadge } from './LevelBadge.tsx';
import { api } from '../services/api.ts';
import { GuestRestrictedModal } from './GuestRestrictedModal.tsx';
import { exportLessonPlanToGoogleSheets } from '../services/googleSheetsService.ts';
import { getCachedGoogleAccessToken } from '../services/firebaseAuth.ts';

interface ActivityPlannerProps {
  students: Student[];
  classes: ClassRoom[];
  currentUser?: User | null;
  preselectedSkill?: string;
  onActivitySaved?: (activity: Activity) => void;
  onNavigateToLessonPlans?: () => void;
}

interface MomentSelection {
  activity_id?: string;
  activity_name: string;
  duration: number;
  description: string;
  materials: string[];
  target_group_size?: string;
  skill_code?: string;
  competency_name?: string;
  track?: KnowledgeTrack;
  scaffolding?: string;
  challenge?: string;
  mascot?: string;
  created_by_ai?: boolean;
  articulated_competencies?: ArticulatedCompetency[];
  raw_activity?: BancoDeRecursosAtividadeItem;
}

export const DESCOBERTA_THEMES = [
  'Todos',
  'Ciência da Natureza',
  'Ciências Humanas',
  'Cidadania e Direitos',
  'Arte e Cultura',
  'Saúde',
  'Esporte',
  'Bem-estar',
  'Sustentabilidade',
  'Astronomia e Astronáutica',
  'Tecnologia',
  'Empreendedorismo',
];

export const ActivityPlanner: React.FC<ActivityPlannerProps> = ({
  students,
  classes,
  currentUser,
  preselectedSkill,
  onActivitySaved,
  onNavigateToLessonPlans,
}) => {
  // Modal de Restrição de Convidado
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [guestActionTitle, setGuestActionTitle] = useState('Planejador de Aula');

  // Filtro de Tema da Trilha Descoberta (Assunto Principal)
  const [selectedDescobertaTheme, setSelectedDescobertaTheme] = useState<string>('Todos');

  // Estado de geração automática do Momento 4 com IA vinculado ao Momento 3
  const [isGeneratingM4, setIsGeneratingM4] = useState(false);

  // =========================================================================
  // ESTADO INICIAL REQUERIDO:
  // 1. Não deve haver nenhuma atividade previamente selecionada.
  // 2. Primeiro campo deve ser para selecionar a Trilha.
  // 3. Sempre inicia a página na Trilha de Habilidades para a Vida.
  // 4. Lista de alunos vazia inicialmente (aguardando seleção).
  // 5. Competências Alvo vazia inicialmente (aguardando seleção de alunos).
  // =========================================================================
  const [selectedTrack, setSelectedTrack] = useState<KnowledgeTrack>('Habilidades para a Vida');
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || 'class-1');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [selectedTargetSkillCodes, setSelectedTargetSkillCodes] = useState<string[]>([]);

  // Momentos da Aula: INICIAM SEM NENHUMA ATIVIDADE PRÉ-SELECIONADA (null)
  const [moment1, setMoment1] = useState<MomentSelection | null>(null);
  const [moment2, setMoment2] = useState<MomentSelection | null>(null);
  const [moment3, setMoment3] = useState<MomentSelection | null>(null);
  const [moment4, setMoment4] = useState<MomentSelection | null>(null);

  // Durações ajustáveis independentemente (com valores padrão sugeridos)
  const [durations, setDurations] = useState<{ [key in 1 | 2 | 3 | 4]: number }>({
    1: 10,
    2: 15,
    3: 40,
    4: 15,
  });

  // Estado de cards com roteiro detalhado expandido
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});
  const toggleCardExpand = (id: string) => {
    setExpandedCardIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Atividades adicionadas por IA dinamicamente por momento
  const [aiGeneratedByMoment, setAiGeneratedByMoment] = useState<Record<number, BancoDeRecursosAtividadeItem[]>>({
    1: [],
    2: [],
    3: [],
    4: [],
  });

  // Índices do carrossel por momento para navegação
  const [carouselPage, setCarouselPage] = useState<{ [key in 1 | 2 | 3 | 4]: number }>({
    1: 0,
    2: 0,
    3: 0,
    4: 0,
  });

  // Modal para Gerar Atividade Inédita com IA para um Momento específico
  const [aiModalMoment, setAiModalMoment] = useState<1 | 2 | 3 | 4 | null>(null);
  const [aiModalPrompt, setAiModalPrompt] = useState('');
  const [isAiModalGenerating, setIsAiModalGenerating] = useState(false);

  // Modal de Confirmação do Plano Salvo
  const [planCreatedModalOpen, setPlanCreatedModalOpen] = useState(false);
  const [createdLessonPlan, setCreatedLessonPlan] = useState<LessonPlan | null>(null);
  const [isSavingLessonPlan, setIsSavingLessonPlan] = useState(false);
  const [isExportingSheets, setIsExportingSheets] = useState(false);
  const [sheetsUrl, setSheetsUrl] = useState<string | null>(null);
  const [sheetsError, setSheetsError] = useState<string | null>(null);

  // Modal para Exportar/Imprimir Cronograma Consolidado em PDF
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Mensagem temporária de sucesso
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Controle de expansão de textos nos cards (Resumo, Objetivos, Preparação, Roteiro)
  const [expandedTextKeys, setExpandedTextKeys] = useState<Record<string, boolean>>({});
  // Visualização expandida de todos os cards por momento
  const [momentsFullView, setMomentsFullView] = useState<Record<number, boolean>>({});
  // Modal de Leitura Completa da Atividade
  const [activityDetailModalItem, setActivityDetailModalItem] = useState<{
    item: BancoDeRecursosAtividadeItem;
    moment: 1 | 2 | 3 | 4;
  } | null>(null);

  const toggleTextExpanded = (key: string) => {
    setExpandedTextKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Pedagogical Comments & Supervision
  const [comments, setComments] = useState<PedagogicalComment[]>([]);
  const [newCommentText, setNewCommentText] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);

  // Refs para rolagem horizontal dos carrosséis
  const carouselRefs = {
    1: useRef<HTMLDivElement>(null),
    2: useRef<HTMLDivElement>(null),
    3: useRef<HTMLDivElement>(null),
    4: useRef<HTMLDivElement>(null),
  };

  const isTeacher =
    currentUser?.role === 'PROFESSOR' ||
    currentUser?.role === 'teacher' ||
    currentUser?.role?.toUpperCase() === 'PROFESSOR' ||
    currentUser?.role?.toUpperCase() === 'TEACHER';
  const canDeleteComment = !isTeacher;

  // Turma selecionada
  const selectedClass = useMemo(() => {
    return classes.find((c) => c.id === selectedClassId) || classes[0];
  }, [classes, selectedClassId]);

  // Alunos filtrados pela turma selecionada
  const classStudents = useMemo(() => {
    return students.filter((s) => !selectedClassId || s.class_id === selectedClassId);
  }, [students, selectedClassId]);

  // Mapeamento: Para cada aluno, calcula a competência exata que está trabalhando na Trilha escolhida
  const studentWorkingSkills = useMemo(() => {
    const map = new Map<string, CompetencyNode>();
    classStudents.forEach((std) => {
      const skillCode = getStartingSkillForStudent(std, selectedTrack);
      const node =
        ATIVA_COMPETENCY_TREE.find((c) => c.code === skillCode) ||
        ATIVA_COMPETENCY_TREE.find((c) => c.track === selectedTrack) ||
        ATIVA_COMPETENCY_TREE[0];
      if (node) {
        map.set(std.id, node);
      }
    });
    return map;
  }, [classStudents, selectedTrack]);

  // PASSO 2: Definição dinâmica das Competências Alvo
  // Consolida todas as competências que os alunos selecionados estão trabalhando na trilha escolhida
  const availableTargetCompetencies = useMemo(() => {
    if (selectedStudentIds.length === 0) return [];
    const map = new Map<string, CompetencyNode>();
    selectedStudentIds.forEach((id) => {
      const comp = studentWorkingSkills.get(id);
      if (comp && !map.has(comp.code)) {
        map.set(comp.code, comp);
      }
    });
    return Array.from(map.values());
  }, [selectedStudentIds, studentWorkingSkills]);

  // Quando os alunos selecionados mudam, atualiza as competências alvo marcadas
  useEffect(() => {
    const codes = availableTargetCompetencies.map((c) => c.code);
    setSelectedTargetSkillCodes(codes);
  }, [availableTargetCompetencies]);

  // Se o usuário selecionou uma habilidade prévia ao navegar para a tela
  useEffect(() => {
    if (preselectedSkill) {
      const matched = ATIVA_COMPETENCY_TREE.find((c) => c.code === preselectedSkill);
      if (matched) {
        setSelectedTrack(matched.track);
      }
    }
  }, [preselectedSkill]);

  // Carregar comentários pedagógicos
  useEffect(() => {
    async function loadComments() {
      try {
        const data = await api.getComments(moment3?.activity_id || 'act-1');
        setComments(data);
      } catch (err) {
        console.error('Erro ao carregar comentários:', err);
      }
    }
    loadComments();
  }, [moment3?.activity_id]);

  // Rastreamento de Tempo Total da Aula (Soma dos 4 momentos)
  // Utiliza a duração das atividades selecionadas ou das durações ajustadas
  const m1Duration = moment1 ? moment1.duration : durations[1];
  const m2Duration = moment2 ? moment2.duration : durations[2];
  const m3Duration = moment3 ? moment3.duration : durations[3];
  const m4Duration = moment4 ? moment4.duration : durations[4];

  const totalAllocatedMinutes = m1Duration + m2Duration + m3Duration + m4Duration;
  const isTimeValid = totalAllocatedMinutes <= 90;
  const remainingMinutes = 90 - totalAllocatedMinutes;

  // Mascote Mediador da trilha atual
  const trackMascot = useMemo(() => {
    const trk = ATIVA_TRACKS.find((t) => t.id === selectedTrack);
    return trk?.characterMascot || (selectedTrack === 'Habilidades para a Vida' ? 'Garu' : 'Guima');
  }, [selectedTrack]);

  // =========================================================================
  // ESTADOS ASSÍNCRONOS E PAGINAÇÃO DO BANCO REAL DE 12.002 ATIVIDADES
  // Nunca tenta carregar os 12.000 cards de uma vez na interface para não travar
  // =========================================================================
  const [momentActivities, setMomentActivities] = useState<{ [key in 1 | 2 | 3 | 4]: BancoDeRecursosAtividadeItem[] }>({
    1: [],
    2: [],
    3: [],
    4: [],
  });
  const [momentTotals, setMomentTotals] = useState<{ [key in 1 | 2 | 3 | 4]: number }>({
    1: 0,
    2: 0,
    3: 0,
    4: 0,
  });
  const [momentTotalPages, setMomentTotalPages] = useState<{ [key in 1 | 2 | 3 | 4]: number }>({
    1: 1,
    2: 1,
    3: 1,
    4: 1,
  });
  const [momentPages, setMomentPages] = useState<{ [key in 1 | 2 | 3 | 4]: number }>({
    1: 1,
    2: 1,
    3: 1,
    4: 1,
  });
  const [isSearchingMoments, setIsSearchingMoments] = useState<{ [key in 1 | 2 | 3 | 4]: boolean }>({
    1: false,
    2: false,
    3: false,
    4: false,
  });
  const [momentSearchQueries, setMomentSearchQueries] = useState<{ [key in 1 | 2 | 3 | 4]: string }>({
    1: '',
    2: '',
    3: '',
    4: '',
  });

  const handleSearchQueryChange = (moment: 1 | 2 | 3 | 4, value: string) => {
    setMomentSearchQueries((prev) => ({ ...prev, [moment]: value }));
    setMomentPages((prev) => ({ ...prev, [moment]: 1 }));
  };

  // Função auxiliar para gerar opções ricas de síntese do Momento 4 vinculadas ao Momento 3
  const getDynamicM4Options = (
    m3: MomentSelection,
    track: KnowledgeTrack,
    mascot: string
  ): BancoDeRecursosAtividadeItem[] => {
    const m3CompName = m3.competency_name || 'Competência do Laboratório';
    const m3SkillCode = m3.skill_code || 'L1';
    const m3Articulated =
      m3.articulated_competencies && m3.articulated_competencies.length > 0
        ? m3.articulated_competencies
        : [{ code: m3SkillCode, name: m3CompName, role: 'focal' as const }];
    const m3ArticulatedSkills = m3Articulated.map((c) => c.code);

    return [
      {
        id: `m4-dyn-1-${m3.activity_id}`,
        ID: `m4-dyn-1-${m3.activity_id}`,
        name: `Mural Coletivo & Registro no Portfólio: Síntese de ${m3.activity_name}`,
        title: `Mural Coletivo & Registro no Portfólio: Síntese de ${m3.activity_name}`,
        activity_name: `Mural Coletivo & Registro no Portfólio: Síntese de ${m3.activity_name}`,
        Nome_da_Atividade: `Mural Coletivo & Registro no Portfólio: Síntese de ${m3.activity_name}`,
        detailed_description: `Sistematizar no quadro as descobertas práticas da atividade "${m3.activity_name}", validar conclusões em grupo e arquivar os registros autorais no portfólio pedagógico individual.`,
        description: `Sistematizar no quadro as descobertas práticas da atividade "${m3.activity_name}", validar conclusões em grupo e arquivar os registros autorais no portfólio pedagógico individual.`,
        Objetivos_da_Atividade: `Sistematizar no quadro as descobertas práticas da atividade "${m3.activity_name}", validar conclusões em grupo e arquivar os registros autorais no portfólio pedagógico individual.`,
        Descricao_da_competencia: `Consolidar e arquivar as aprendizagens focais de ${m3.activity_name}.`,
        Competencia: m3CompName,
        competency_name: m3CompName,
        skill_code: m3SkillCode,
        competency_code: m3SkillCode,
        Skil_ID: m3SkillCode,
        materials: ['Mural coletivo', 'Fichas de registro do portfólio ATIVA', 'Pregadores'],
        Materiais: 'Mural coletivo, Fichas de registro do portfólio ATIVA, Pregadores',
        suggested_duration_minutes: 15,
        duration_minutes: 15,
        Duracao_sugerida: 15,
        required_level: 'Desbravador',
        Nivel: 'Desbravador',
        target_group_size: 'Toda a turma no painel central',
        Quantidade_de_alunos: 'Toda a turma no painel central',
        Momento_alocado: 4,
        track,
        Trilha: track,
        Mascote: mascot,
        Links: '',
        articulated_skills: m3ArticulatedSkills,
        articulated_competencies: m3Articulated,
      },
      {
        id: `m4-dyn-2-${m3.activity_id}`,
        ID: `m4-dyn-2-${m3.activity_id}`,
        name: `Diário de Bordo da Descoberta: Sistematizando ${m3.activity_name}`,
        title: `Diário de Bordo da Descoberta: Sistematizando ${m3.activity_name}`,
        activity_name: `Diário de Bordo da Descoberta: Sistematizando ${m3.activity_name}`,
        Nome_da_Atividade: `Diário de Bordo da Descoberta: Sistematizando ${m3.activity_name}`,
        detailed_description: `Cada estudante desenha e escreve em seu Diário de Bordo a regra principal ou hipótese confirmada durante "${m3.activity_name}", trocando impressões com sua dupla.`,
        description: `Cada estudante desenha e escreve em seu Diário de Bordo a regra principal ou hipótese confirmada durante "${m3.activity_name}", trocando impressões com sua dupla.`,
        Objetivos_da_Atividade: `Cada estudante desenha e escreve em seu Diário de Bordo a regra principal ou hipótese confirmada durante "${m3.activity_name}", trocando impressões com sua dupla.`,
        Descricao_da_competencia: `Registro reflexivo e memorização ativa de ${m3.activity_name}.`,
        Competencia: m3CompName,
        competency_name: m3CompName,
        skill_code: m3SkillCode,
        competency_code: m3SkillCode,
        Skil_ID: m3SkillCode,
        materials: ['Diário de Bordo ATIVA impresso', 'Lápis de cor', 'Carimbo do Mascote'],
        Materiais: 'Diário de Bordo ATIVA impresso, Lápis de cor, Carimbo do Mascote',
        suggested_duration_minutes: 15,
        duration_minutes: 15,
        Duracao_sugerida: 15,
        required_level: 'Desbravador',
        Nivel: 'Desbravador',
        target_group_size: 'Registro individual com partilha em duplas',
        Quantidade_de_alunos: 'Registro individual com partilha em duplas',
        Momento_alocado: 4,
        track,
        Trilha: track,
        Mascote: mascot,
        Links: '',
        articulated_skills: m3ArticulatedSkills,
        articulated_competencies: m3Articulated,
      },
    ];
  };

  // Carregamento Assíncrono - Momento 1: Acolhimento e Engajamento
  // Regra: NÃO utiliza competências alvo. Atividades gerais de recepção, cumprimento e quebra-gelo.
  useEffect(() => {
    let isCancelled = false;

    async function loadMoment1() {
      setIsSearchingMoments((p) => ({ ...p, 1: true }));
      try {
        const res = await dataService.searchActivities({
          moment: 1,
          searchQuery: momentSearchQueries[1],
          page: momentPages[1],
          limit: 10,
        });
        if (!isCancelled) {
          const aiItems = aiGeneratedByMoment[1] || [];
          setMomentActivities((p) => ({ ...p, 1: [...aiItems, ...res.items] }));
          setMomentTotals((p) => ({ ...p, 1: res.total + aiItems.length }));
          setMomentTotalPages((p) => ({ ...p, 1: res.totalPages || 1 }));
        }
      } catch (err) {
        console.error('Erro ao carregar Momento 1:', err);
      } finally {
        if (!isCancelled) setIsSearchingMoments((p) => ({ ...p, 1: false }));
      }
    }

    loadMoment1();
    return () => { isCancelled = true; };
  }, [momentPages[1], momentSearchQueries[1], aiGeneratedByMoment[1]]);

  // Carregamento Assíncrono - Momento 2: Habilidades para a Vida & Socioemocional
  useEffect(() => {
    let isCancelled = false;

    async function loadMoment2() {
      setIsSearchingMoments((p) => ({ ...p, 2: true }));
      try {
        const res = await dataService.searchActivities({
          track: 'Habilidades para a Vida',
          moment: 2,
          searchQuery: momentSearchQueries[2],
          page: momentPages[2],
          limit: 10,
        });
        if (!isCancelled) {
          const aiItems = aiGeneratedByMoment[2] || [];
          setMomentActivities((p) => ({ ...p, 2: [...aiItems, ...res.items] }));
          setMomentTotals((p) => ({ ...p, 2: res.total + aiItems.length }));
          setMomentTotalPages((p) => ({ ...p, 2: res.totalPages || 1 }));
        }
      } catch (err) {
        console.error('Erro ao carregar Momento 2:', err);
      } finally {
        if (!isCancelled) setIsSearchingMoments((p) => ({ ...p, 2: false }));
      }
    }

    loadMoment2();
    return () => { isCancelled = true; };
  }, [momentPages[2], momentSearchQueries[2], aiGeneratedByMoment[2]]);

  // Carregamento Assíncrono - Momento 3: Laboratório Focal
  // LÓGICA DE INTERSECÇÃO ESTRITA (MATCH PERFEITO):
  // A. Trilha selecionada na barra lateral.
  // B. Alunos selecionados e mapeamento no banco_de_competencia.json das competências/Skil IDs associados.
  // C. Busca no banco_recursos_competencia_12k.json filtrando APENAS atividades coincidentes e nível de aprendizagem.
  // D. Se Trilha for Descoberta: Roteamento estrito para banco_atividades_descoberta.json e filtro por Assunto Principal (sem exigir competência BNCC/nível)
  useEffect(() => {
    let isCancelled = false;

    async function loadMoment3() {
      if (selectedStudentIds.length === 0) {
        const aiItems = aiGeneratedByMoment[3] || [];
        setMomentActivities((p) => ({ ...p, 3: aiItems }));
        setMomentTotals((p) => ({ ...p, 3: aiItems.length }));
        setMomentTotalPages((p) => ({ ...p, 3: 1 }));
        return;
      }

      setIsSearchingMoments((p) => ({ ...p, 3: true }));
      try {
        const isDescoberta = selectedTrack === 'Descoberta';
        const selectedLevels = selectedStudentIds
          .map((id) => students.find((s) => s.id === id)?.current_level)
          .filter(Boolean) as StudentLevel[];

        const res = await dataService.searchActivities({
          track: selectedTrack,
          subject: isDescoberta && selectedDescobertaTheme !== 'Todos' ? selectedDescobertaTheme : undefined,
          skillCodes: !isDescoberta && selectedTargetSkillCodes.length > 0 ? selectedTargetSkillCodes : undefined,
          studentLevels: !isDescoberta && selectedLevels.length > 0 ? selectedLevels : undefined,
          moment: 3,
          searchQuery: momentSearchQueries[3],
          page: momentPages[3],
          limit: 10,
        });

        if (!isCancelled) {
          const aiItems = aiGeneratedByMoment[3] || [];
          setMomentActivities((p) => ({ ...p, 3: [...aiItems, ...res.items] }));
          setMomentTotals((p) => ({ ...p, 3: res.total + aiItems.length }));
          setMomentTotalPages((p) => ({ ...p, 3: res.totalPages || 1 }));
        }
      } catch (err) {
        console.error('Erro ao carregar Momento 3:', err);
      } finally {
        if (!isCancelled) setIsSearchingMoments((p) => ({ ...p, 3: false }));
      }
    }

    loadMoment3();
    return () => { isCancelled = true; };
  }, [selectedTrack, selectedDescobertaTheme, selectedStudentIds, selectedTargetSkillCodes, momentPages[3], momentSearchQueries[3], aiGeneratedByMoment[3]]);

  // Carregamento Assíncrono - Momento 4: Revisão e Sistematização (Portfólio)
  // Regra de Vínculo: Criada sempre com IA levando em consideração a atividade escolhida no Momento 3
  useEffect(() => {
    let isCancelled = false;

    async function loadMoment4() {
      if (!moment3) {
        setMomentActivities((p) => ({ ...p, 4: [] }));
        setMomentTotals((p) => ({ ...p, 4: 0 }));
        setMomentTotalPages((p) => ({ ...p, 4: 1 }));
        return;
      }

      setIsSearchingMoments((p) => ({ ...p, 4: true }));
      try {
        const targetCodes = moment3?.skill_code ? [moment3.skill_code] : undefined;
        const res = await dataService.searchActivities({
          track: selectedTrack,
          skillCodes: targetCodes,
          moment: 4,
          searchQuery: momentSearchQueries[4],
          page: momentPages[4],
          limit: 10,
        });

        if (!isCancelled) {
          const aiItems = aiGeneratedByMoment[4] || [];
          const dynOptions = moment3 ? getDynamicM4Options(moment3, selectedTrack, trackMascot) : [];
          setMomentActivities((p) => ({ ...p, 4: [...aiItems, ...dynOptions, ...res.items] }));
          setMomentTotals((p) => ({ ...p, 4: res.total + aiItems.length + dynOptions.length }));
          setMomentTotalPages((p) => ({ ...p, 4: res.totalPages || 1 }));
        }
      } catch (err) {
        console.error('Erro ao carregar Momento 4:', err);
      } finally {
        if (!isCancelled) setIsSearchingMoments((p) => ({ ...p, 4: false }));
      }
    }

    loadMoment4();
    return () => { isCancelled = true; };
  }, [moment3, selectedTrack, momentPages[4], momentSearchQueries[4], aiGeneratedByMoment[4], trackMascot]);

  // Alteração de duração direta no card pelo professor (recalcula o Rastreador de Tempo)
  const handleCardDurationChange = (moment: 1 | 2 | 3 | 4, actId: string, newDuration: number) => {
    const safeDuration = Math.max(5, Math.min(60, newDuration));
    setMomentActivities((prev) => {
      const list = (prev[moment] || []).map((item) => {
        if ((item.id || item.ID) === actId) {
          return {
            ...item,
            suggested_duration_minutes: safeDuration,
            Duracao_sugerida: safeDuration,
            duration_minutes: safeDuration,
          };
        }
        return item;
      });
      return { ...prev, [moment]: list };
    });

    // Se estiver selecionada no momento, atualiza a duração do momento imediatamente
    const currentMoment = moment === 1 ? moment1 : moment === 2 ? moment2 : moment === 3 ? moment3 : moment4;
    if (currentMoment?.activity_id === actId) {
      handleDurationChange(moment, safeDuration);
    }
  };

  // Navegação de páginas do carrossel por momento (lazy loading assíncrono)
  const handlePageChange = (moment: 1 | 2 | 3 | 4, direction: 'prev' | 'next') => {
    setMomentPages((prev) => {
      const current = prev[moment] || 1;
      const totalP = momentTotalPages[moment] || 1;
      let next = direction === 'next' ? current + 1 : current - 1;
      if (next < 1) next = 1;
      if (next > totalP) next = totalP;
      return { ...prev, [moment]: next };
    });
  };

  // Handlers para seleção de Trilha
  const handleTrackChange = (track: KnowledgeTrack) => {
    setSelectedTrack(track);
    setMomentPages({ 1: 1, 2: 1, 3: 1, 4: 1 });
  };

  // Alternar seleção de aluno individual
  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((sId) => sId !== id) : [...prev, id]
    );
  };

  // Selecionar todos os alunos da turma
  const handleSelectAllStudents = () => {
    setSelectedStudentIds(classStudents.map((s) => s.id));
  };

  // Limpar seleção de alunos
  const handleClearStudents = () => {
    setSelectedStudentIds([]);
    setSelectedTargetSkillCodes([]);
  };

  // Alternar checkbox de competência-alvo
  const toggleTargetSkill = (code: string) => {
    setSelectedTargetSkillCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  // Ajustar duração de um momento
  const handleDurationChange = (moment: 1 | 2 | 3 | 4, newDuration: number) => {
    const safeDuration = Math.max(5, Math.min(60, newDuration));
    setDurations((prev) => ({ ...prev, [moment]: safeDuration }));

    if (moment === 1 && moment1) setMoment1((prev) => prev && { ...prev, duration: safeDuration });
    if (moment === 2 && moment2) setMoment2((prev) => prev && { ...prev, duration: safeDuration });
    if (moment === 3 && moment3) setMoment3((prev) => prev && { ...prev, duration: safeDuration });
    if (moment === 4 && moment4) setMoment4((prev) => prev && { ...prev, duration: safeDuration });
  };

  // Auto-geração com IA do Momento 4 vinculada sempre à atividade do Momento 3
  const triggerAutoGenerateMomento4 = async (m3: MomentSelection) => {
    setIsGeneratingM4(true);
    try {
      const generated = await dataService.generateAiActivity({
        moment: 4,
        track: m3.track || selectedTrack,
        skill_code: m3.skill_code || 'REV-M3',
        remaining_time: durations[4] || 15,
        moment3_activity: m3,
      });

      setAiGeneratedByMoment((prev) => ({
        ...prev,
        [4]: [generated, ...(prev[4] || [])],
      }));
      setMomentActivities((prev) => ({
        ...prev,
        [4]: [generated, ...(prev[4] || [])],
      }));

      // Já seleciona e fixa automaticamente a revisão gerada por IA no Momento 4
      const duration = generated.suggested_duration_minutes || durations[4] || 15;
      const mats = Array.isArray(generated.materials)
        ? generated.materials
        : [generated.Materiais || 'Caderno de Portfólio, Post-its, Lousa'];
      const m4Selection: MomentSelection = {
        activity_id: generated.id || generated.ID,
        activity_name: generated.name || generated.Nome_da_Atividade,
        duration,
        description: generated.detailed_description || generated.Objetivos_da_Atividade || '',
        materials: mats,
        target_group_size: generated.target_group_size || generated.Quantidade_de_alunos || 'Turma inteira com partilha em duplas',
        skill_code: generated.skill_code || m3.skill_code || 'REV-M3',
        competency_name: generated.competency_name || `Revisão de ${m3.activity_name}`,
        track: m3.track || selectedTrack,
        scaffolding: generated.scaffolding || generated.Scaffolding,
        challenge: generated.challenge || generated.Challenge,
        mascot: generated.Mascote || trackMascot,
        created_by_ai: true,
        articulated_competencies: generated.articulated_competencies,
        raw_activity: generated,
      };
      setMoment4(m4Selection);
      setFeedbackMessage(`Momento 4 gerado com IA para revisar "${m3.activity_name}"!`);
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err) {
      console.error('Erro na auto-geração do Momento 4 com IA:', err);
    } finally {
      setIsGeneratingM4(false);
    }
  };

  // Selecionar / Fixar atividade em um momento da aula
  const handleSelectActivityForMoment = (
    moment: 1 | 2 | 3 | 4,
    act: BancoDeRecursosAtividadeItem
  ) => {
    const duration = act.suggested_duration_minutes || act.Duracao_sugerida || durations[moment] || 15;
    const mats = Array.isArray(act.materials) ? act.materials : [act.Materiais || 'Materiais concretos ATIVA'];

    // Sincroniza a duração do momento com a atividade selecionada
    setDurations((prev) => ({ ...prev, [moment]: duration }));

    const selection: MomentSelection = {
      activity_id: act.id || act.ID,
      activity_name: act.name || act.Nome_da_Atividade || 'Atividade ZDP',
      duration,
      description: act.detailed_description || act.Objetivos_da_Atividade || '',
      materials: mats,
      target_group_size: act.target_group_size || act.Quantidade_de_alunos || 'Pequenos grupos',
      skill_code: act.skill_code || act.Skil_ID,
      competency_name: act.competency_name || act.Competencia,
      track: act.track,
      scaffolding: act.scaffolding || act.Scaffolding,
      challenge: act.challenge || act.Challenge,
      mascot: act.Mascote || trackMascot,
      created_by_ai: act.created_by_ai,
      articulated_competencies: act.articulated_competencies,
      raw_activity: act,
    };

    if (moment === 1) setMoment1(selection);
    if (moment === 2) setMoment2(selection);
    if (moment === 3) {
      setMoment3(selection);
      // Requisito: O momento 4 deve ser criada sempre com IA levando sempre em consideração a atividade escolhida no momento 3
      triggerAutoGenerateMomento4(selection);
    }
    if (moment === 4) setMoment4(selection);

    setFeedbackMessage(`Atividade "${selection.activity_name}" fixada no Momento ${moment}!`);
    setTimeout(() => setFeedbackMessage(null), 3500);
  };

  // Navegação do Carrossel (Esquerda / Direita)
  const handleScrollCarousel = (moment: 1 | 2 | 3 | 4, direction: 'prev' | 'next') => {
    const list = momentActivities[moment];
    const total = list.length;
    if (total === 0) return;

    setCarouselPage((prev) => {
      const current = prev[moment] || 0;
      let nextIdx = direction === 'next' ? current + 1 : current - 1;
      if (nextIdx < 0) nextIdx = total - 1;
      if (nextIdx >= total) nextIdx = 0;
      return { ...prev, [moment]: nextIdx };
    });

    const el = carouselRefs[moment].current;
    if (el) {
      const cardWidth = 320;
      el.scrollBy({
        left: direction === 'next' ? cardWidth : -cardWidth,
        behavior: 'smooth',
      });
    }
  };

  // Desfixar atividade de um momento (sem excluir do banco ou carrossel)
  const handleUnpinActivity = (moment: 1 | 2 | 3 | 4) => {
    if (moment === 1) setMoment1(null);
    if (moment === 2) setMoment2(null);
    if (moment === 3) setMoment3(null);
    if (moment === 4) setMoment4(null);
    setFeedbackMessage(`Atividade desfixada do Momento ${moment}.`);
    setTimeout(() => setFeedbackMessage(null), 3000);
  };

  // Abrir modal com card e conteúdo completo da atividade fixada
  const handleOpenActivityModal = (moment: 1 | 2 | 3 | 4) => {
    const selection =
      moment === 1 ? moment1 : moment === 2 ? moment2 : moment === 3 ? moment3 : moment4;
    if (!selection) return;

    let item: BancoDeRecursosAtividadeItem | undefined = selection.raw_activity;
    if (!item && selection.activity_id) {
      const list = momentActivities[moment] || [];
      item = list.find((a: any) => (a.id || a.ID) === selection.activity_id);
    }
    if (!item) {
      item = {
        id: selection.activity_id || `act-moment-${moment}`,
        name: selection.activity_name,
        Nome_da_Atividade: selection.activity_name,
        suggested_duration_minutes: selection.duration,
        Duracao_sugerida: selection.duration,
        detailed_description: selection.description,
        Objetivos_da_Atividade: selection.description,
        materials: selection.materials,
        Materiais: Array.isArray(selection.materials) ? selection.materials.join(', ') : selection.materials,
        target_group_size: selection.target_group_size,
        Quantidade_de_alunos: selection.target_group_size,
        skill_code: selection.skill_code,
        Skil_ID: selection.skill_code,
        competency_name: selection.competency_name,
        track: selection.track,
        scaffolding: selection.scaffolding,
        Scaffolding: selection.scaffolding,
        challenge: selection.challenge,
        Challenge: selection.challenge,
        Mascote: selection.mascot,
        created_by_ai: selection.created_by_ai,
        articulated_competencies: selection.articulated_competencies,
      } as BancoDeRecursosAtividadeItem;
    }

    setActivityDetailModalItem({ item, moment });
  };

  // Gerar Atividade Inédita com IA para o Momento Selecionado
  const handleOpenAiModal = (moment: 1 | 2 | 3 | 4) => {
    setAiModalMoment(moment);
    setAiModalPrompt('');
  };

  const handleGenerateMomentWithAi = async () => {
    if (!aiModalMoment) return;
    if (currentUser?.isExternalGuest) {
      setGuestActionTitle('Geração de Atividade com IA');
      setGuestModalOpen(true);
      return;
    }

    setIsAiModalGenerating(true);
    try {
      const skillToUse = selectedTargetSkillCodes[0] || 'H1';
      const selectedLevels = selectedStudentIds
        .map((id) => students.find((s) => s.id === id)?.current_level)
        .filter(Boolean) as StudentLevel[];

      const normalizedItem = await dataService.generateAiActivity({
        moment: aiModalMoment,
        track: selectedTrack,
        skill_code: skillToUse,
        student_levels: selectedLevels,
        remaining_time: durations[aiModalMoment] || remainingMinutes,
        custom_prompt: aiModalPrompt,
        moment3_activity: aiModalMoment === 4 ? moment3 : undefined,
      });

      // Adiciona na lista do carrossel do momento e já seleciona!
      setAiGeneratedByMoment((prev) => ({
        ...prev,
        [aiModalMoment]: [normalizedItem, ...(prev[aiModalMoment] || [])],
      }));
      setMomentActivities((prev) => ({
        ...prev,
        [aiModalMoment]: [normalizedItem, ...(prev[aiModalMoment] || [])],
      }));

      handleSelectActivityForMoment(aiModalMoment, normalizedItem);
      setAiModalMoment(null);
    } catch (err: any) {
      if (err.message && err.message.includes('suporte')) {
        setGuestActionTitle('Geração de Atividade com IA');
        setGuestModalOpen(true);
      } else {
        alert(err.message || 'Erro ao gerar atividade com IA.');
      }
    } finally {
      setIsAiModalGenerating(false);
    }
  };

  // Gerar Plano de Aula Final e Salvar no Banco
  const handleGenerateFinalLessonPlan = async () => {
    if (!isTimeValid) {
      alert('O tempo total da aula excede 90 minutos (01:30h). Por favor, ajuste as durações dos momentos antes de gerar o plano.');
      return;
    }

    if (currentUser?.isExternalGuest) {
      setGuestActionTitle('Geração do Plano de Aula');
      setGuestModalOpen(true);
      return;
    }

    setIsSavingLessonPlan(true);
    setSheetsUrl(null);
    setSheetsError(null);

    const targetedStudents = students.filter((s) => selectedStudentIds.includes(s.id));
    const targetStudentNames = targetedStudents.map((s) => s.name);
    const currentYear = new Date().getFullYear();

    const planPayload: Partial<LessonPlan> = {
      title: `Plano ZDP: ${moment3?.activity_name || moment2?.activity_name || 'Aula Integrada ATIVA'}`,
      class_id: selectedClass?.id || 'class-1',
      class_name: selectedClass?.name || 'Turma 101 - Desbravadores',
      teacher_id: currentUser?.id || 'teacher-1',
      teacher_name: currentUser?.name || 'Educador ATIVA',
      date: new Date().toISOString().split('T')[0],
      week_range: `Semana ${Math.ceil(new Date().getDate() / 7)} (${currentYear})`,
      target_student_ids: selectedStudentIds,
      target_student_names: targetStudentNames,
      primary_track: selectedTrack,
      target_skills: selectedTargetSkillCodes.length > 0 ? selectedTargetSkillCodes : ['H1'],
      total_duration_minutes: totalAllocatedMinutes,
      moments: {
        moment1: {
          moment: 1,
          moment_name: 'Momento 1 - Acolhimento e Engajamento (Recepcionar os alunos)',
          activity_name: moment1?.activity_name || 'Acolhida e Roda de Recepção',
          duration_minutes: m1Duration,
          materials: moment1?.materials || ['Cartões de boas-vindas'],
          description: moment1?.description || 'Recepcionar os alunos com clima seguro e atividade de quebra-gelo.',
        },
        moment2: {
          moment: 2,
          moment_name: 'Momento 2 - Habilidades para a Vida (Trabalhar atividades socioemocionais)',
          activity_id: moment2?.activity_id,
          activity_name: moment2?.activity_name || 'Dinâmica Socioemocional',
          skill_code: moment2?.skill_code || 'H1',
          track: 'Habilidades para a Vida',
          duration_minutes: m2Duration,
          materials: moment2?.materials || ['Mascote Garu'],
          description: moment2?.description || 'Trabalho de autorregulação e empatia.',
        },
        moment3: {
          moment: 3,
          moment_name: 'Momento 3 - Laboratório (Trabalha as demais competências focais)',
          activity_id: moment3?.activity_id,
          activity_name: moment3?.activity_name || 'Laboratório Prático e Concreto',
          skill_code: moment3?.skill_code || selectedTargetSkillCodes[0] || 'L2',
          track: selectedTrack,
          duration_minutes: m3Duration,
          materials: moment3?.materials || ['Materiais concretos'],
          description: moment3?.description || 'Investigação prática e cooperativa.',
          scaffolding: moment3?.scaffolding,
          challenge: moment3?.challenge,
        },
        moment4: {
          moment: 4,
          moment_name: 'Momento 4 - Revisão e Sistematização (Memorizar e registrar no portfólio)',
          activity_name: moment4?.activity_name || 'Síntese Coletiva e Portfólio',
          duration_minutes: m4Duration,
          materials: moment4?.materials || ['Diário de Bordo', 'Portfólio'],
          description: moment4?.description || 'Socialização e registro fotográfico no portfólio.',
        },
      },
    };

    try {
      const saved = await api.saveLessonPlan(planPayload);
      setCreatedLessonPlan(saved);
      setPlanCreatedModalOpen(true);
    } catch (err: any) {
      if (err.message && err.message.includes('suporte')) {
        setGuestActionTitle('Geração do Plano de Aula');
        setGuestModalOpen(true);
      } else {
        alert(err.message || 'Erro ao salvar o plano de aula.');
      }
    } finally {
      setIsSavingLessonPlan(false);
    }
  };

  // Exportar Plano para o Google Sheets
  const handleExportCreatedPlanToSheets = async () => {
    if (!createdLessonPlan) return;
    setIsExportingSheets(true);
    setSheetsError(null);

    try {
      const token = getCachedGoogleAccessToken();
      if (!token) {
        throw new Error(
          'Para exportar diretamente para sua conta do Google Sheets, é necessário estar conectado com login Google. Faça login com o Google para autorizar.'
        );
      }
      const result = await exportLessonPlanToGoogleSheets(createdLessonPlan, token);
      if (result.spreadsheetUrl) {
        setSheetsUrl(result.spreadsheetUrl);
      } else {
        throw new Error('Link da planilha não retornado.');
      }
    } catch (err: any) {
      console.error('Erro na exportação para Google Sheets:', err);
      setSheetsError(err.message || 'Não foi possível sincronizar com o Google Sheets.');
    } finally {
      setIsExportingSheets(false);
    }
  };

  // Comentários pedagógicos
  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;
    setIsPostingComment(true);

    try {
      const created = await api.addComment({
        activity_id: moment3?.activity_id || 'act-1',
        user_id: currentUser?.id || 'teacher-1',
        user_name: currentUser?.name || 'Educador ATIVA',
        user_role: currentUser?.role || 'PROFESSOR',
        user_avatar: currentUser?.avatar,
        content: newCommentText.trim(),
      });
      setComments((prev) => [...prev, created]);
      setNewCommentText('');
    } catch (err: any) {
      alert(err.message || 'Erro ao registrar comentário.');
    } finally {
      setIsPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!canDeleteComment) {
      alert('Restrição de Segurança: Professores não têm permissão para excluir comentários.');
      return;
    }

    try {
      await api.deleteComment(commentId, currentUser?.role || 'DIRETOR');
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err: any) {
      alert(err.message || 'Erro ao excluir comentário.');
    }
  };

  // Renderizador de Múltiplas Competências por Atividade (Diferenciação da Instrução Pedagógica)
  const renderCompetenciesBadges = (
    competencies?: ArticulatedCompetency[],
    primaryCode?: string,
    primaryName?: string
  ) => {
    const list =
      competencies && competencies.length > 0
        ? competencies
        : primaryCode
        ? [{ code: primaryCode, name: primaryName || 'Competência Focal', role: 'focal' as const }]
        : [];

    if (list.length === 0) return null;

    return (
      <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-bold text-slate-700 flex items-center gap-1">
            <Layers className="w-3 h-3 text-indigo-500 shrink-0" />
            Competências Trabalhadas ({list.length}):
          </span>
          <span className="text-[9px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
            Diferenciação Pedagógica
          </span>
        </div>
        <div className="flex flex-wrap gap-1">
          {list.map((c, idx) => {
            const isFocal = c.role === 'focal';
            const isApoio = c.role === 'apoio';
            return (
              <div
                key={`${c.code}-${idx}`}
                title={`${c.code}: ${c.name}${c.differentiation_note ? ` • ${c.differentiation_note}` : ''}`}
                className={`hidden text-[10px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1.5 leading-tight ${
                  isFocal
                    ? 'bg-blue-50 text-blue-900 border-blue-300'
                    : isApoio
                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-300'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isFocal ? 'bg-blue-600' : isApoio ? 'bg-amber-600' : 'bg-emerald-600'
                  }`}
                />
                <span className="font-extrabold">{c.code}</span>
                <span className="text-slate-400 font-normal">|</span>
                <span className="truncate max-w-[125px] font-semibold">{c.name}</span>
                <span
                  className={`text-[9px] px-1 py-0.2 rounded font-black uppercase tracking-tighter ${
                    isFocal
                      ? 'bg-blue-200/70 text-blue-900'
                      : isApoio
                      ? 'bg-amber-200/70 text-amber-900'
                      : 'bg-emerald-200/70 text-emerald-900'
                  }`}
                >
                  {isFocal ? 'Focal' : isApoio ? 'Apoio' : 'Desafio'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Verifica se os materiais já estão descritos nas seções superiores (Preparação, Roteiro ou Objetivos)
  // Se forem os mesmos, evita duplicação desnecessária no card
  const isMaterialsDuplicate = (actItem: BancoDeRecursosAtividadeItem, targetMoment?: number) => {
    if (!actItem.Materiais || typeof actItem.Materiais !== 'string') return true;

    // No Momento 1 (Acolhimento & Mindfulness), todas as dinâmicas já integram seus recursos no roteiro da recepção (m1) ou mindfulness (m3).
    // O usuário solicitou explicitamente não repetir os materiais se já descritos acima.
    if (targetMoment === 1 || actItem.Momento_alocado === 1) return true;

    const normalize = (str?: string) =>
      !str
        ? ''
        : str
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

    const normMats = normalize(actItem.Materiais);
    if (!normMats) return true;

    // Se o texto for apenas indicativo de ausência de materiais
    if (
      normMats === 'nenhum' ||
      normMats.startsWith('nenhum') ||
      normMats.includes('nao se aplica') ||
      normMats.includes('sem materiais')
    ) {
      return true;
    }

    // Textos que aparecem acima na visualização do card
    const textAbove = [
      actItem.Preparação,
      actItem.preparacao,
      actItem['Momento 1 da Atividade'],
      actItem.momento_1_atividade,
      actItem['Momento 2 da Atividade'],
      actItem.momento_2_atividade,
      actItem['Momento 3 da Atividade'],
      actItem.momento_3_atividade,
      actItem.Resumo,
      actItem.resumo,
      actItem.detailed_description,
      actItem.Objetivos_da_Atividade,
    ]
      .filter(Boolean)
      .join(' ');

    const normAbove = normalize(textAbove);

    // Se o texto acima já contém a descrição dos materiais
    if (normAbove.includes(normMats)) {
      return true;
    }

    // Verificação de similaridade por termos relevantes (> 3 caracteres)
    const keywords = normMats.split(' ').filter((w) => w.length > 3);
    if (keywords.length >= 2) {
      const matchCount = keywords.filter((k) => normAbove.includes(k)).length;
      if (matchCount / keywords.length >= 0.7) {
        return true;
      }
    }

    return false;
  };

  // Renderizador Universal dos Cards das Atividades com Roteiro Completo e Ajuste de Tempo
  const renderActivityCard = (item: BancoDeRecursosAtividadeItem, moment: 1 | 2 | 3 | 4) => {
    const currentSelection = moment === 1 ? moment1 : moment === 2 ? moment2 : moment === 3 ? moment3 : moment4;
    const isSelected = currentSelection?.activity_id === (item.id || item.ID);
    const itemDuration = item.suggested_duration_minutes || item.Duracao_sugerida || (moment === 3 ? 35 : 15);
    const cardId = `${moment}-${item.id || item.ID}`;
    const isExpanded = !!expandedCardIds[cardId];

    // Parse inteligente dos campos reais do banco de atividades
    const parsedCardContent = parseActivityContent(
      item['Objetivos da Atividade'] || item.Objetivos_da_Atividade || item.detailed_description || '',
      item.Resumo || item.resumo,
      item['Preparação prévia'] || item.Preparação || item.preparacao,
      item.Objetivo || item.objetivo
    );

    // Estados de expansão de texto no card
    const isCardFullyExpanded = !!expandedTextKeys[`${cardId}-all`] || !!momentsFullView[moment];
    const isResumoExpanded = isCardFullyExpanded || !!expandedTextKeys[`${cardId}-resumo`];
    const isPrepExpanded = isCardFullyExpanded || !!expandedTextKeys[`${cardId}-prep`];
    const isObjExpanded = isCardFullyExpanded || !!expandedTextKeys[`${cardId}-obj`];
    const isDescExpanded = isCardFullyExpanded || !!expandedTextKeys[`${cardId}-desc`];
    const isRoteiroExpanded = isCardFullyExpanded || !!expandedTextKeys[`${cardId}-roteiro`];
    const isM1Expanded = isRoteiroExpanded || !!expandedTextKeys[`${cardId}-m1`];
    const isM2Expanded = isRoteiroExpanded || !!expandedTextKeys[`${cardId}-m2`];
    const isM3Expanded = isRoteiroExpanded || !!expandedTextKeys[`${cardId}-m3`];
    const isMateriaisExpanded = isCardFullyExpanded || !!expandedTextKeys[`${cardId}-mats`];

    // 1. Resumo (apenas resumo do banco de atividades, nunca inventado)
    let rawResumoVal = (item.Resumo || item.resumo || '').trim();
    if (/Atividade estruturada para o Momento/i.test(rawResumoVal)) {
      rawResumoVal = '';
    }
    const resumoText = rawResumoVal || parsedCardContent.resumo || '';
    const isResumoLong = resumoText.length > 185 || resumoText.split('\n').filter(Boolean).length > 3;

    // 2. Preparação
    const prepText =
      item['Preparação prévia'] ||
      item.Preparação ||
      item.preparacao ||
      parsedCardContent.preparacao ||
      '';
    const isPrepLong = prepText.length > 185 || prepText.split('\n').filter(Boolean).length > 3;

    // 3. Objetivo
    const objText =
      parsedCardContent.objetivo ||
      item.Objetivo ||
      item.objetivo ||
      (item.detailed_description && !parsedCardContent.descricao ? item.detailed_description : '') ||
      (item.Objetivos_da_Atividade && !parsedCardContent.descricao ? item.Objetivos_da_Atividade : '');
    const isObjLong = objText.length > 195 || objText.split('\n').filter(Boolean).length > 3;

    // 4. Descrição da Atividade e Momentos
    const descText =
      item['Descrição da Atividade'] ||
      item.descricao_atividade ||
      parsedCardContent.descricao ||
      '';
    const isDescLong = descText.length > 185 || descText.split('\n').filter(Boolean).length > 3;

    const momentosList: ActivityMomentItem[] =
      item.momentos_detalhados && item.momentos_detalhados.length > 0
        ? item.momentos_detalhados
        : parsedCardContent.momentos;

    const hasDescOrMoments = (momentosList && momentosList.length > 0) || Boolean(descText);

    const m1Text =
      item['RECEPÇÃO E CONEXÃO NA PORTA'] ||
      item['Momento 1 da Atividade'] ||
      item.momento_1_atividade ||
      item.m1 ||
      '';
    const m2Text =
      item['CHAMADA CRIATIVA'] ||
      item['Momento 2 da Atividade'] ||
      item.momento_2_atividade ||
      item.m2 ||
      '';
    const m3Text =
      item['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] ||
      item['Momento 3 da Atividade'] ||
      item.momento_3_atividade ||
      item.m3 ||
      '';
    const isM1Long = m1Text.length > 185 || m1Text.split('\n').filter(Boolean).length > 3;
    const isM2Long = m2Text.length > 185 || m2Text.split('\n').filter(Boolean).length > 3;
    const isM3Long = m3Text.length > 185 || m3Text.split('\n').filter(Boolean).length > 3;
    const isRoteiroLong = isM1Long || isM2Long || isM3Long;

    const matsText = item.Materiais || '';
    const isMatsLong = matsText.length > 180 || matsText.split('\n').filter(Boolean).length > 3;
    const hasDuplicateMats = isMaterialsDuplicate(item, moment);

    const theme = {
      1: { activeBg: 'bg-blue-50/90 border-blue-500 ring-1 ring-blue-400', btn: 'bg-blue-600 hover:bg-blue-700', text: 'text-blue-700' },
      2: { activeBg: 'bg-amber-50/90 border-amber-500 ring-1 ring-amber-400', btn: 'bg-amber-600 hover:bg-amber-700', text: 'text-amber-700' },
      3: { activeBg: 'bg-indigo-50/90 border-indigo-500 ring-1 ring-indigo-400', btn: 'bg-indigo-600 hover:bg-indigo-700', text: 'text-indigo-700' },
      4: { activeBg: 'bg-emerald-50/90 border-emerald-500 ring-1 ring-emerald-400', btn: 'bg-emerald-600 hover:bg-emerald-700', text: 'text-emerald-700' },
    }[moment];

    const itemLevel = item.Nivel || item.required_level || 'Desbravador';

    return (
      <div
        key={cardId}
        className={`min-w-[320px] sm:min-w-[380px] max-w-[380px] snap-start rounded-2xl border p-4.5 flex flex-col justify-between transition space-y-3.5 ${
          isSelected
            ? `${theme.activeBg} shadow-sm`
            : 'bg-slate-50/90 border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="space-y-3">
          {/* Header do Card */}
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-black text-slate-900 leading-snug">
              {item.name || item.Nome_da_Atividade}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActivityDetailModalItem({ item, moment });
                }}
                className="px-2 py-0.5 rounded-lg text-[10px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 inline-flex items-center gap-1 transition cursor-pointer"
                title="Abrir detalhes pedagógicos completos em tela cheia"
              >
                <Eye className="w-3 h-3 text-blue-600" />
                <span>Ver Completo</span>
              </button>
              {moment !== 1 && (
                <>
                  {item.created_by_ai ? (
                    <span className="hidden text-[9px] font-black text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full border border-purple-200">
                      IA ✨
                    </span>
                  ) : (
                    (item.Skil_ID || item.skill_code) && (
                      <span className="hidden text-[9px] font-bold text-slate-600 bg-slate-200/80 px-2 py-0.5 rounded-full">
                        {item.Skil_ID || item.skill_code}
                      </span>
                    )
                  )}
                </>
              )}
            </div>
          </div>

          {/* Metadados: Nível, Duração Editável, Grupo, Mascote, e Toggle de Textos */}
          <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
            {/* Badges de Taxonomia, Nível e Tema (Apenas trilhas regulares ou Descoberta nos Momentos 2, 3 e 4) */}
            {moment !== 1 && (item['Assunto Principal'] || item.assunto_principal) && (
              <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-teal-100 text-teal-900 border border-teal-200 flex items-center gap-1">
                <Compass className="w-2.5 h-2.5 text-teal-700" />
                <span>{item['Assunto Principal'] || item.assunto_principal}</span>
              </span>
            )}

            {/* Nível Traduzido com Badges Específicas (Apenas trilhas com nivelamento BNCC nos Momentos 2, 3 e 4) */}
            {moment !== 1 && item.track !== 'Descoberta' && !(item['Assunto Principal'] || item.assunto_principal) && (
              <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                itemLevel === 'Desbravador' ? 'bg-sky-100 text-sky-800' :
                itemLevel === 'Mochileiro' ? 'bg-emerald-100 text-emerald-800' :
                itemLevel === 'Navegador' ? 'bg-indigo-100 text-indigo-800' :
                itemLevel === 'Mergulhador' ? 'bg-blue-100 text-blue-800' :
                itemLevel === 'Alpinista' ? 'bg-amber-100 text-amber-800' :
                itemLevel === 'Aviador' ? 'bg-orange-100 text-orange-800' :
                'bg-purple-100 text-purple-800'
              }`}>
                Nível: {itemLevel}
              </span>
            )}

            {/* Duração Ajustável com Controles Imediatos (+5m / -5m) */}
            <div className="flex items-center gap-1 bg-white px-1.5 py-0.5 rounded-md border border-slate-200 shadow-2xs" title="Duração sugerida ajustável (recalcula o cronômetro da aula)">
              <Clock className="w-3 h-3 text-slate-400 shrink-0" />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCardDurationChange(moment, item.id || item.ID, itemDuration - 5);
                }}
                className="text-[10px] font-bold text-slate-400 hover:text-slate-700 px-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                -
              </button>
              <input
                type="number"
                min={5}
                max={60}
                step={5}
                value={itemDuration}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val)) {
                    handleCardDurationChange(moment, item.id || item.ID, val);
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-7 text-[11px] font-extrabold text-slate-800 bg-transparent text-center focus:outline-none focus:ring-1 focus:ring-slate-400 rounded"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCardDurationChange(moment, item.id || item.ID, itemDuration + 5);
                }}
                className="text-[10px] font-bold text-slate-400 hover:text-slate-700 px-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                +
              </button>
              <span className="text-[10px] text-slate-500 font-medium">min</span>
            </div>

            {/* Quantidade de alunos */}
            <span className="text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-200 font-medium inline-flex items-center gap-1">
              <Users className="w-2.5 h-2.5 text-slate-400" />
              <span>{item.Quantidade_de_alunos || (moment === 1 ? 'Turma inteira' : 'Pequenos grupos')}</span>
            </span>

            {/* Mascote (apenas Momentos 2, 3 e 4) */}
            {moment !== 1 && item.Mascote && (
              <span className="text-slate-500 bg-white px-2 py-0.5 rounded-md border border-slate-200 text-[10px]">
                {item.Mascote}
              </span>
            )}
          </div>

          {/* Momento 1: Divisão simplificada sem Resumo e sem Objetivos */}
          {moment === 1 ? (
            <div className="space-y-2 text-[10px]">
              {/* RECEPÇÃO E CONEXÃO NA PORTA */}
              {m1Text && (
                <div className="text-[11px] text-slate-700 bg-white/90 p-2.5 rounded-xl border border-slate-200/90 leading-relaxed shadow-2xs">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <strong className="text-slate-900 font-bold uppercase text-[10px]">
                      RECEPÇÃO E CONEXÃO NA PORTA:
                    </strong>
                    {isM1Long && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTextExpanded(`${cardId}-m1`);
                        }}
                        className="p-0.5 rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 transition cursor-pointer flex items-center justify-center shrink-0"
                        title={isM1Expanded ? 'Encolher texto' : 'Ampliar texto'}
                        aria-label={isM1Expanded ? 'Encolher texto' : 'Ampliar texto'}
                      >
                        {isM1Expanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-700" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </button>
                    )}
                  </div>
                  <p
                    onClick={() => isM1Long && toggleTextExpanded(`${cardId}-m1`)}
                    className={`transition-all ${
                      isM1Expanded
                        ? 'whitespace-pre-line text-slate-800'
                        : isM1Long
                        ? 'line-clamp-3 cursor-pointer hover:text-slate-900'
                        : 'text-slate-800'
                    }`}
                    title={isM1Long && !isM1Expanded ? 'Clique para ampliar' : undefined}
                  >
                    {m1Text}
                  </p>
                </div>
              )}

              {/* Preparação prévia */}
              {prepText && (
                <div className="text-[10px] text-amber-900 bg-amber-50/80 p-2 rounded-xl border border-amber-200/80 leading-relaxed">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <strong className="text-amber-950 font-bold text-[10px]">
                      Preparação prévia:
                    </strong>
                    {isPrepLong && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTextExpanded(`${cardId}-prep`);
                        }}
                        className="p-0.5 rounded hover:bg-amber-200/60 text-amber-800 hover:text-amber-950 transition cursor-pointer flex items-center justify-center shrink-0"
                        title={isPrepExpanded ? 'Encolher preparação' : 'Ampliar preparação'}
                        aria-label={isPrepExpanded ? 'Encolher preparação' : 'Ampliar preparação'}
                      >
                        {isPrepExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-amber-950" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-amber-800" />
                        )}
                      </button>
                    )}
                  </div>
                  <p
                    onClick={() => isPrepLong && toggleTextExpanded(`${cardId}-prep`)}
                    className={`transition-all ${
                      isPrepExpanded
                        ? 'whitespace-pre-line text-amber-950 font-medium'
                        : isPrepLong
                        ? 'line-clamp-3 cursor-pointer hover:text-amber-950'
                        : 'text-amber-950 font-medium'
                    }`}
                    title={isPrepLong && !isPrepExpanded ? 'Clique para ampliar a preparação' : undefined}
                  >
                    {prepText}
                  </p>
                </div>
              )}

              {/* CHAMADA CRIATIVA */}
              {m2Text && (
                <div className="text-[11px] text-slate-700 bg-white/90 p-2.5 rounded-xl border border-slate-200/90 leading-relaxed shadow-2xs">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <strong className="text-slate-900 font-bold uppercase text-[10px]">
                      CHAMADA CRIATIVA:
                    </strong>
                    {isM2Long && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTextExpanded(`${cardId}-m2`);
                        }}
                        className="p-0.5 rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 transition cursor-pointer flex items-center justify-center shrink-0"
                        title={isM2Expanded ? 'Encolher texto' : 'Ampliar texto'}
                        aria-label={isM2Expanded ? 'Encolher texto' : 'Ampliar texto'}
                      >
                        {isM2Expanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-700" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </button>
                    )}
                  </div>
                  <p
                    onClick={() => isM2Long && toggleTextExpanded(`${cardId}-m2`)}
                    className={`transition-all ${
                      isM2Expanded
                        ? 'whitespace-pre-line text-slate-800'
                        : isM2Long
                        ? 'line-clamp-3 cursor-pointer hover:text-slate-900'
                        : 'text-slate-800'
                    }`}
                    title={isM2Long && !isM2Expanded ? 'Clique para ampliar a chamada' : undefined}
                  >
                    {m2Text}
                  </p>
                </div>
              )}

              {/* ROTEIRO DA ATIVIDADE DE MINDFULNESS */}
              {m3Text && (
                <div className="text-[11px] text-slate-700 bg-white/90 p-2.5 rounded-xl border border-slate-200/90 leading-relaxed shadow-2xs">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <strong className="text-slate-900 font-bold uppercase text-[10px]">
                      ROTEIRO DA ATIVIDADE DE MINDFULNESS
                    </strong>
                    {isM3Long && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTextExpanded(`${cardId}-m3`);
                        }}
                        className="p-0.5 rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 transition cursor-pointer flex items-center justify-center shrink-0"
                        title={isM3Expanded ? 'Encolher texto' : 'Ampliar texto'}
                        aria-label={isM3Expanded ? 'Encolher texto' : 'Ampliar texto'}
                      >
                        {isM3Expanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-700" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </button>
                    )}
                  </div>
                  <p
                    onClick={() => isM3Long && toggleTextExpanded(`${cardId}-m3`)}
                    className={`transition-all ${
                      isM3Expanded
                        ? 'whitespace-pre-line text-slate-800'
                        : isM3Long
                        ? 'line-clamp-3 cursor-pointer hover:text-slate-900'
                        : 'text-slate-800'
                    }`}
                    title={isM3Long && !isM3Expanded ? 'Clique para ampliar o roteiro' : undefined}
                  >
                    {m3Text}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* 1. Resumo */}
              {resumoText && (
                <div className="text-[11px] text-slate-700 bg-white/90 p-2.5 rounded-xl border border-slate-200/90 leading-relaxed shadow-2xs">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <strong className="text-slate-900 font-bold">📌 Resumo:</strong>
                    {isResumoLong && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTextExpanded(`${cardId}-resumo`);
                        }}
                        className="p-0.5 rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 transition cursor-pointer flex items-center justify-center shrink-0"
                        title={isResumoExpanded ? 'Encolher resumo' : 'Ampliar resumo'}
                        aria-label={isResumoExpanded ? 'Encolher resumo' : 'Ampliar resumo'}
                      >
                        {isResumoExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-700" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </button>
                    )}
                  </div>
                  <p
                    onClick={() => isResumoLong && toggleTextExpanded(`${cardId}-resumo`)}
                    className={`transition-all ${
                      isResumoExpanded
                        ? 'whitespace-pre-line text-slate-800'
                        : isResumoLong
                        ? 'line-clamp-3 cursor-pointer hover:text-slate-900'
                        : 'text-slate-800'
                    }`}
                    title={isResumoLong && !isResumoExpanded ? 'Clique para ampliar o resumo' : undefined}
                  >
                    {resumoText}
                  </p>
                </div>
              )}

              {/* 2. Preparação */}
              {prepText && (
                <div className="text-[10px] text-amber-900 bg-amber-50/80 p-2 rounded-xl border border-amber-200/80 leading-relaxed">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <strong className="text-amber-950 font-bold">🛠️ Preparação:</strong>
                    {isPrepLong && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTextExpanded(`${cardId}-prep`);
                        }}
                        className="p-0.5 rounded hover:bg-amber-200/60 text-amber-800 hover:text-amber-950 transition cursor-pointer flex items-center justify-center shrink-0"
                        title={isPrepExpanded ? 'Encolher preparação' : 'Ampliar preparação'}
                        aria-label={isPrepExpanded ? 'Encolher preparação' : 'Ampliar preparação'}
                      >
                        {isPrepExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-amber-950" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-amber-800" />
                        )}
                      </button>
                    )}
                  </div>
                  <p
                    onClick={() => isPrepLong && toggleTextExpanded(`${cardId}-prep`)}
                    className={`transition-all ${
                      isPrepExpanded
                        ? 'whitespace-pre-line text-amber-950 font-medium'
                        : isPrepLong
                        ? 'line-clamp-3 cursor-pointer hover:text-amber-950'
                        : 'text-amber-950 font-medium'
                    }`}
                    title={isPrepLong && !isPrepExpanded ? 'Clique para ampliar a preparação' : undefined}
                  >
                    {prepText}
                  </p>
                </div>
              )}

              {/* 3. Objetivo */}
              {objText && (
                <div className="text-[11px] text-slate-700 bg-white/90 p-2.5 rounded-xl border border-slate-200/90 leading-relaxed shadow-2xs">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <strong className="text-slate-900 font-bold">🎯 Objetivo:</strong>
                    {isObjLong && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTextExpanded(`${cardId}-obj`);
                        }}
                        className="p-0.5 rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 transition cursor-pointer flex items-center justify-center shrink-0"
                        title={isObjExpanded ? 'Encolher objetivo' : 'Ampliar objetivo'}
                        aria-label={isObjExpanded ? 'Encolher objetivo' : 'Ampliar objetivo'}
                      >
                        {isObjExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-700" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </button>
                    )}
                  </div>
                  <p
                    onClick={() => isObjLong && toggleTextExpanded(`${cardId}-obj`)}
                    className={`transition-all ${
                      isObjExpanded
                        ? 'whitespace-pre-line text-slate-800'
                        : isObjLong
                        ? 'line-clamp-3 cursor-pointer hover:text-slate-900'
                        : 'text-slate-800'
                    }`}
                    title={isObjLong && !isObjExpanded ? 'Clique para ampliar o objetivo' : undefined}
                  >
                    {objText}
                  </p>
                </div>
              )}

              {/* 4. Descrição da Atividade com os seus respectivos momentos */}
              {hasDescOrMoments && (
                <div className="bg-slate-100/90 p-2.5 rounded-xl border border-slate-200/90 space-y-2 text-[10px]">
                  <div className="flex items-center justify-between gap-1">
                    <strong className="text-slate-900 font-bold uppercase tracking-wider text-[10px]">
                      📋 Descrição da Atividade:
                    </strong>
                    {isDescLong && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTextExpanded(`${cardId}-desc`);
                        }}
                        className="p-0.5 rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 transition cursor-pointer flex items-center justify-center shrink-0"
                        title={isDescExpanded ? 'Encolher descrição' : 'Ampliar descrição'}
                        aria-label={isDescExpanded ? 'Encolher descrição' : 'Ampliar descrição'}
                      >
                        {isDescExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-700" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </button>
                    )}
                  </div>

                  {momentosList && momentosList.length > 0 ? (
                    <div className="space-y-1.5 pt-0.5">
                      {momentosList.map((m, idx) => {
                        const mKey = `${cardId}-m-${idx}`;
                        const isMExpanded = isCardFullyExpanded || isDescExpanded || !!expandedTextKeys[mKey];
                        const isMLong = m.text.length > 150 || m.text.split('\n').filter(Boolean).length > 2;

                        return (
                          <div
                            key={idx}
                            className="bg-white/95 p-2 rounded-lg border border-slate-200/80 shadow-2xs space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-[10px] text-blue-700 block">
                                {m.title}
                              </span>
                              {isMLong && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleTextExpanded(mKey);
                                  }}
                                  className="p-0.5 rounded hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 transition cursor-pointer shrink-0"
                                  title={isMExpanded ? 'Encolher momento' : 'Ampliar momento'}
                                  aria-label={isMExpanded ? 'Encolher momento' : 'Ampliar momento'}
                                >
                                  {isMExpanded ? (
                                    <ChevronUp className="w-3 h-3 text-slate-700" />
                                  ) : (
                                    <ChevronDown className="w-3 h-3 text-slate-400" />
                                  )}
                                </button>
                              )}
                            </div>
                            <p
                              onClick={() => isMLong && toggleTextExpanded(mKey)}
                              className={`transition-all ${
                                isMExpanded
                                  ? 'whitespace-pre-line text-slate-800'
                                  : isMLong
                                  ? 'line-clamp-2 cursor-pointer hover:text-slate-900 text-slate-800'
                                  : 'text-slate-800'
                              }`}
                              title={isMLong && !isMExpanded ? 'Clique para ampliar o momento' : undefined}
                            >
                              {m.text}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  ) : descText ? (
                    <p
                      onClick={() => isDescLong && toggleTextExpanded(`${cardId}-desc`)}
                      className={`transition-all ${
                        isDescExpanded
                          ? 'whitespace-pre-line text-slate-800'
                          : isDescLong
                          ? 'line-clamp-3 cursor-pointer hover:text-slate-900'
                          : 'text-slate-800'
                      }`}
                      title={isDescLong && !isDescExpanded ? 'Clique para ampliar a descrição' : undefined}
                    >
                      {descText}
                    </p>
                  ) : null}
                </div>
              )}

            </>
          )}

          {/* Materiais e Links (apenas exibe links validados e existentes nos bancos; caso não tenha, o espaço fica vazio) */}
          {(() => {
            const rawLink = item.Links || item.links || (item as any).Link || (item as any).link;
            const validCardLink = isValidExternalLink(rawLink) ? String(rawLink).trim() : '';
            const showMaterials = !hasDuplicateMats && Boolean(item.Materiais);

            if (!showMaterials && !validCardLink) {
              return null;
            }

            return (
              <div className="space-y-1 text-[10px]">
                {showMaterials && (
                  <div
                    onClick={() => isMatsLong && toggleTextExpanded(`${cardId}-mats`)}
                    className={`text-slate-700 bg-white p-2 rounded-lg border border-slate-200 ${
                      isMateriaisExpanded
                        ? 'whitespace-pre-line'
                        : isMatsLong
                        ? 'line-clamp-2 cursor-pointer'
                        : ''
                    }`}
                    title={isMatsLong && !isMateriaisExpanded ? 'Clique para ver materiais completos' : undefined}
                  >
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <strong className="text-slate-900">📦 Materiais: </strong>
                      {isMatsLong && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleTextExpanded(`${cardId}-mats`);
                          }}
                          className="p-0.5 rounded hover:bg-slate-200/60 text-slate-500 hover:text-slate-800 transition cursor-pointer flex items-center justify-center shrink-0"
                          title={isMateriaisExpanded ? 'Encolher materiais' : 'Ampliar materiais'}
                          aria-label={isMateriaisExpanded ? 'Encolher materiais' : 'Ampliar materiais'}
                        >
                          {isMateriaisExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5 text-slate-700" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                          )}
                        </button>
                      )}
                    </div>
                    <span>{item.Materiais}</span>
                  </div>
                )}
                {validCardLink ? (
                  <div className="text-blue-700 bg-blue-50/80 p-2 rounded-lg border border-blue-200 flex items-center justify-between gap-1">
                    <span className="truncate"><strong>🔗 Link / Ficha: </strong> {validCardLink}</span>
                    <a
                      href={validCardLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1 hover:bg-blue-100 rounded text-blue-700 shrink-0"
                      title="Abrir recurso externo oficial"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ) : null}
              </div>
            );
          })()}

          {/* Botão de Expansão para ZDP Scaffolding e Desafio (Apenas para Momentos 2, 3 e 4) */}
          {moment !== 1 && (item.Scaffolding || item.Challenge) && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCardExpand(cardId);
                }}
                className="w-full py-1 px-2.5 text-[10px] font-bold text-slate-600 bg-white hover:bg-slate-100 rounded-lg border border-slate-200 transition flex items-center justify-between cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-slate-400" />
                  <span>{isExpanded ? 'Ocultar Apoio & Desafio ZDP' : 'Ver Diferenciação ZDP (Apoio & Desafio)'}</span>
                </span>
                {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
              </button>

              {isExpanded && (
                <div className="space-y-2 pt-1 border-t border-slate-200/70 text-[10px]">
                  {item.Scaffolding && (
                    <div className="text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200/60">
                      <strong>Apoio (ZDP Proximal):</strong> {item.Scaffolding}
                    </div>
                  )}
                  {item.Challenge && (
                    <div className="text-indigo-800 bg-indigo-50 p-2 rounded-lg border border-indigo-200/60">
                      <strong>Desafio (Extensão Cognitiva):</strong> {item.Challenge}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Competências que aborda (Apenas para Momentos 2, 3 e 4) */}
          {moment !== 1 &&
            renderCompetenciesBadges(
              item.articulated_competencies,
              item.Skil_ID || item.skill_code,
              item.Competencia || item.competency_name
            )}
        </div>

        {/* Botão de Inclusão no Momento da Aula */}
        <button
          onClick={() => handleSelectActivityForMoment(moment, item)}
          className={`w-full py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs ${
            isSelected
              ? `${theme.btn} text-white`
              : `bg-white hover:${theme.btn} hover:text-white ${theme.text} border border-slate-200`
          }`}
        >
          {isSelected ? (
            <>
              <Check className="w-4 h-4 stroke-[3]" />
              <span>Selecionada no Momento {moment}</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              <span>Incluir no Plano de Aula</span>
            </>
          )}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* ========================================================================= */}
      {/* CABEÇALHO DO PLANEJADOR ZDP                                              */}
      {/* ========================================================================= */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-slate-900 font-['Outfit']">
              Planejador de Aula ZDP
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-800 font-bold border border-rose-200 flex items-center gap-1">
              <HeartHandshake className="w-3.5 h-3.5 text-rose-500" />
              <span>4 Momentos Metodológicos</span>
            </span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 font-bold border border-blue-200 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              <span>Máx. 01:30h (90 min)</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Planejamento guiado: selecione a Trilha, marque os alunos para identificar as competências da turma,
            explore o carrossel de atividades para cada momento e ajuste os tempos com rastreamento contínuo.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0 no-print">
          <button
            onClick={() => setIsPrintModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer shadow-xs"
            title="Exportar ou Imprimir cronograma consolidado de todos os momentos da aula em PDF"
          >
            <Printer className="w-4 h-4 text-amber-300" />
            <span>Exportar/Imprimir Plano</span>
          </button>

          {onNavigateToLessonPlans && (
            <button
              onClick={onNavigateToLessonPlans}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
            >
              <Calendar className="w-4 h-4 text-slate-500" />
              <span>Ver Planos da Semana</span>
            </button>
          )}
        </div>
      </div>

      {feedbackMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl text-xs text-emerald-900 font-bold flex items-center gap-2.5 shadow-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{feedbackMessage}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* GRID PRINCIPAL: COLUNA LATERAL (SELEÇÃO) + ÁREA DE PLANEJAMENTO          */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* ======================================================================= */}
        {/* BARRA LATERAL (4 COLUNAS): 1. TRILHA -> 2. ALUNOS                       */}
        {/* ======================================================================= */}
        <div className="lg:col-span-4 space-y-4">
          {/* 1 - CAMPO DE SELEÇÃO DA TRILHA (PRIMEIRO CAMPO: INICIA EM HABILIDADES PARA A VIDA) */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-800 uppercase tracking-wider block">
                1. Seleção da Trilha
              </span>
              <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                Padrão: Habilidades para Vida
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {ATIVA_TRACKS.map((trk) => {
                const isSelected = selectedTrack === trk.id;
                return (
                  <button
                    key={trk.id}
                    onClick={() => handleTrackChange(trk.id)}
                    className={`p-2.5 rounded-2xl text-left transition cursor-pointer border flex flex-col gap-0.5 ${
                      isSelected
                        ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <span className="text-xs font-bold leading-tight line-clamp-1">{trk.name}</span>
                    <span
                      className={`text-[10px] ${
                        isSelected ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      Mascote: {trk.characterMascot}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <span>A trilha define o foco pedagógico e atualiza as competências exibidas nos alunos.</span>
            </div>
          </div>

          {/* FILTRO DE TEMA INTERDISCIPLINAR (TRILHA DESCOBERTA) */}
          {selectedTrack === 'Descoberta' && (
            <div className="bg-teal-50/90 rounded-3xl p-5 border border-teal-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-teal-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-teal-600" />
                  <span>Filtro de Tema (Descoberta)</span>
                </span>
                <span className="text-[10px] font-bold text-teal-700 bg-white px-2 py-0.5 rounded-full border border-teal-200">
                  Interdisciplinar
                </span>
              </div>
              <p className="text-[11px] text-teal-700 leading-tight">
                Selecione o Assunto Principal para explorar no Laboratório da Trilha Descoberta:
              </p>
              <select
                value={selectedDescobertaTheme}
                onChange={(e) => {
                  setSelectedDescobertaTheme(e.target.value);
                  setMomentPages((p) => ({ ...p, 3: 1 }));
                }}
                className="w-full text-xs font-bold p-2.5 rounded-xl border border-teal-300 bg-white text-teal-950 focus:outline-none focus:ring-2 focus:ring-teal-500 cursor-pointer shadow-2xs"
              >
                {DESCOBERTA_THEMES.map((theme) => (
                  <option key={theme} value={theme}>
                    {theme === 'Todos' ? '🌐 Todos os Temas Interdisciplinares' : theme}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 2 - SELEÇÃO DOS ALUNOS */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-800 uppercase tracking-wider">
                2. Seleção dos Alunos ({selectedStudentIds.length}/{classStudents.length})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAllStudents}
                  className="text-[11px] text-blue-600 hover:underline font-bold cursor-pointer"
                >
                  Marcar Todos
                </button>
                <span className="text-slate-300">•</span>
                <button
                  type="button"
                  onClick={handleClearStudents}
                  className="text-[11px] text-slate-400 hover:underline cursor-pointer"
                >
                  Limpar
                </button>
              </div>
            </div>

            {/* Seletor de Turma */}
            <select
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setSelectedStudentIds([]);
              }}
              className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.grade_level})
                </option>
              ))}
            </select>

            {/* Lista dos Alunos: Com Caixa de Seleção, Nome, Nível e Competência que está trabalhando na Trilha Selecionada */}
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {classStudents.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">Nenhum aluno encontrado nesta turma.</p>
              ) : (
                classStudents.map((std) => {
                  const isChecked = selectedStudentIds.includes(std.id);
                  const workingComp = studentWorkingSkills.get(std.id);

                  return (
                    <div
                      key={std.id}
                      onClick={() => toggleStudent(std.id)}
                      className={`p-3 rounded-2xl border transition flex items-start justify-between gap-2.5 cursor-pointer ${
                        isChecked
                          ? 'bg-blue-50/70 border-blue-400 shadow-2xs'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <img
                          src={std.avatar}
                          alt={std.name}
                          className="w-8 h-8 rounded-full object-cover shrink-0 mt-0.5 border border-slate-200"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-black text-slate-900 truncate">
                              {std.name}
                            </span>
                            <LevelBadge level={std.current_level} size="sm" />
                          </div>

                          {/* REQUISITO: Ao lado do nome/nível, aparece a competência que o aluno está trabalhando na Trilha escolhida */}
                          {workingComp && (
                            <div className="text-[11px] text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded-md font-semibold inline-block border border-blue-200 leading-tight">
                              Trabalhando: <strong>{workingComp.code}</strong> - {workingComp.name}
                            </div>
                          )}
                        </div>
                      </div>

                      <div
                        className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 mt-1 transition ${
                          isChecked
                            ? 'bg-blue-600 text-white'
                            : 'border border-slate-300 bg-white hover:border-blue-400'
                        }`}
                      >
                        {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* ======================================================================= */}
        {/* ÁREA PRINCIPAL (8 COLUNAS): OS 4 MOMENTOS COM CARROSSEL DE ATIVIDADES   */}
        {/* ======================================================================= */}
        <div className="lg:col-span-8 space-y-6">
          {selectedStudentIds.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center text-slate-400 space-y-3 border border-slate-200 shadow-xs">
              <Compass className="w-12 h-12 mx-auto text-blue-600 animate-pulse" />
              <h3 className="text-base font-bold text-slate-800 font-['Outfit']">
                Comece Selecionando os Alunos na Barra Lateral
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                A tela inicial do planejador inicia em branco. Ao marcar os estudantes na lateral, o sistema cruzará as competências da turma e gerará o carrossel de opções de atividades para cada um dos 4 momentos.
              </p>
            </div>
          ) : (
            <>
              {/* =============================================================== */}
              {/* MOMENTO 1: ACOLHIMENTO E ENGAJAMENTO (RECEPCIONAR OS ALUNOS)    */}
              {/* =============================================================== */}
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs space-y-4">
                {/* Header do Momento 1 */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-xs shadow-xs">
                      1
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 font-['Outfit']">
                        Momento 1: Acolhimento e Engajamento
                      </h3>
                      <p className="text-xs text-slate-500">
                        Recepcionar os alunos, estabelecer segurança psicológica e ativar a prontidão mental
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {/* Ajuste de Tempo com Botões Rápidos */}
                    <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-1 rounded-xl">
                      <Clock className="w-3.5 h-3.5 text-blue-600" />
                      <span className="text-[11px] font-bold text-slate-500 mr-0.5">Tempo:</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(1, m1Duration - 5)}
                        className="w-5 h-5 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center font-black text-xs cursor-pointer"
                        title="Diminuir 5 minutos"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={5}
                        max={45}
                        value={m1Duration}
                        onChange={(e) => handleDurationChange(1, Number(e.target.value))}
                        className="w-8 text-xs font-black text-blue-900 bg-transparent text-center focus:outline-none"
                      />
                      <span className="text-[10px] text-slate-400 mr-0.5">min</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(1, m1Duration + 5)}
                        className="w-5 h-5 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center font-black text-xs cursor-pointer"
                        title="Aumentar 5 minutos"
                      >
                        +
                      </button>
                    </div>

                    {/* Botão de IA */}
                    <button
                      onClick={() => handleOpenAiModal(1)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition cursor-pointer shadow-2xs"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Gerar com IA</span>
                    </button>
                  </div>
                </div>

                {/* Status da Atividade Selecionada no Momento 1 */}
                {moment1 ? (
                  <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-300 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-blue-600 block">
                            ATIVIDADE FIXADA
                          </span>
                          <strong className="text-xs text-blue-950 font-extrabold truncate block">
                            {moment1.activity_name}
                          </strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="flex items-center gap-1 bg-white border border-blue-200 px-2 py-0.5 rounded-lg text-xs font-bold text-blue-900">
                          <button
                            type="button"
                            onClick={() => handleDurationChange(1, moment1.duration - 5)}
                            className="w-4 h-4 rounded hover:bg-blue-100 flex items-center justify-center text-blue-700 cursor-pointer"
                            title="Reduzir 5 min"
                          >
                            -
                          </button>
                          <span>{moment1.duration} min</span>
                          <button
                            type="button"
                            onClick={() => handleDurationChange(1, moment1.duration + 5)}
                            className="w-4 h-4 rounded hover:bg-blue-100 flex items-center justify-center text-blue-700 cursor-pointer"
                            title="Aumentar 5 min"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenActivityModal(1)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-blue-700 bg-white hover:bg-blue-100 border border-blue-200 inline-flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                          title="Ver conteúdo completo da atividade"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-600" />
                          <span>Ver atividade</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUnpinActivity(1)}
                          className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-blue-200 hover:border-red-200 bg-white inline-flex items-center justify-center transition cursor-pointer"
                          title="Desfixar atividade deste momento"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 bg-amber-50/60 border border-amber-200 rounded-xl text-[11px] text-amber-800 flex items-center gap-2">
                    <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Nenhuma atividade fixada ainda. Navegue pelo carrossel abaixo e clique em "Incluir no Plano".</span>
                  </div>
                )}

                {/* Carrossel de Cards do Momento 1 */}
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <span className="font-bold text-slate-700 shrink-0">
                      Opções do Banco ({momentTotals[1]} disponíveis • Página {momentPages[1]} de {momentTotalPages[1] || 1}):
                    </span>
                    <div className="flex items-center gap-2 flex-1 justify-end flex-wrap">
                      <div className="relative w-full sm:w-60 max-w-xs">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={momentSearchQueries[1] || ''}
                          onChange={(e) => handleSearchQueryChange(1, e.target.value)}
                          placeholder="Pesquisar por palavras do nome..."
                          className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 text-slate-800 placeholder-slate-400 transition"
                        />
                        {momentSearchQueries[1] && (
                          <button
                            type="button"
                            onClick={() => handleSearchQueryChange(1, '')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                            title="Limpar pesquisa"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMomentsFullView((prev) => ({ ...prev, [1]: !prev[1] }))}
                          className={`hidden mr-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                            momentsFullView[1]
                              ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                              : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                          title="Expandir ou recolher todos os textos de todos os cards de Acolhimento"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>{momentsFullView[1] ? 'Modo Resumido' : '📖 Textos Completos'}</span>
                        </button>
                        <button
                          onClick={() => handlePageChange(1, 'prev')}
                          disabled={momentPages[1] <= 1}
                          className={`p-1 rounded-lg transition cursor-pointer ${
                            momentPages[1] <= 1 ? 'opacity-40 cursor-not-allowed text-slate-300' : 'hover:bg-slate-100 text-slate-600'
                          }`}
                          title="Página anterior"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-[11px] text-slate-500 font-bold">
                          {momentPages[1]} / {momentTotalPages[1] || 1}
                        </span>
                        <button
                          onClick={() => handlePageChange(1, 'next')}
                          disabled={momentPages[1] >= momentTotalPages[1]}
                          className={`p-1 rounded-lg transition cursor-pointer ${
                            momentPages[1] >= momentTotalPages[1] ? 'opacity-40 cursor-not-allowed text-slate-300' : 'hover:bg-slate-100 text-slate-600'
                          }`}
                          title="Próxima página"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {momentActivities[1].length === 0 ? (
                    <div className="p-6 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/40 text-center space-y-3">
                      <p className="text-xs text-slate-600">
                        Nenhuma atividade de acolhimento encontrada na página selecionada.
                      </p>
                      <button
                        onClick={() => handleOpenAiModal(1)}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition inline-flex items-center gap-2 cursor-pointer shadow-xs"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>✨ Gerar Atividade de Acolhimento com IA</span>
                      </button>
                    </div>
                  ) : (
                    <div
                      ref={carouselRefs[1]}
                      className="flex gap-4 overflow-x-auto scroll-smooth snap-x pb-2 pt-1 scrollbar-thin"
                    >
                      {momentActivities[1].map((item) => renderActivityCard(item, 1))}
                    </div>
                  )}
                </div>
              </div>

              {/* =============================================================== */}
              {/* MOMENTO 2: HABILIDADES PARA A VIDA (SOCIOEMOCIONAL)             */}
              {/* =============================================================== */}
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs space-y-4">
                {/* Header do Momento 2 */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-xl bg-rose-600 text-white flex items-center justify-center font-black text-xs shadow-xs">
                      2
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 font-['Outfit']">
                        Momento 2: Habilidades para a Vida
                      </h3>
                      <p className="text-xs text-slate-500">
                        Trabalhar as atividades socioemocionais, autorregulação, empatia e mentalidade de crescimento
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-1 rounded-xl">
                      <Clock className="w-3.5 h-3.5 text-rose-600" />
                      <span className="text-[11px] font-bold text-slate-500 mr-0.5">Tempo:</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(2, m2Duration - 5)}
                        className="w-5 h-5 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center font-black text-xs cursor-pointer"
                        title="Diminuir 5 minutos"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={5}
                        max={45}
                        value={m2Duration}
                        onChange={(e) => handleDurationChange(2, Number(e.target.value))}
                        className="w-8 text-xs font-black text-rose-900 bg-transparent text-center focus:outline-none"
                      />
                      <span className="text-[10px] text-slate-400 mr-0.5">min</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(2, m2Duration + 5)}
                        className="w-5 h-5 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center font-black text-xs cursor-pointer"
                        title="Aumentar 5 minutos"
                      >
                        +
                      </button>
                    </div>

                    <button
                      onClick={() => handleOpenAiModal(2)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition cursor-pointer shadow-2xs"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Gerar com IA</span>
                    </button>
                  </div>
                </div>

                {/* Status da Atividade Selecionada no Momento 2 */}
                {moment2 ? (
                  <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-300 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-rose-600 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-rose-600 block">
                            ATIVIDADE FIXADA
                          </span>
                          <strong className="text-xs text-rose-950 font-extrabold truncate block">
                            {moment2.activity_name}
                          </strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="flex items-center gap-1 bg-white border border-rose-200 px-2 py-0.5 rounded-lg text-xs font-bold text-rose-900">
                          <button
                            type="button"
                            onClick={() => handleDurationChange(2, moment2.duration - 5)}
                            className="w-4 h-4 rounded hover:bg-rose-100 flex items-center justify-center text-rose-700 cursor-pointer"
                            title="Reduzir 5 min"
                          >
                            -
                          </button>
                          <span>{moment2.duration} min</span>
                          <button
                            type="button"
                            onClick={() => handleDurationChange(2, moment2.duration + 5)}
                            className="w-4 h-4 rounded hover:bg-rose-100 flex items-center justify-center text-rose-700 cursor-pointer"
                            title="Aumentar 5 min"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenActivityModal(2)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-rose-700 bg-white hover:bg-rose-100 border border-rose-200 inline-flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                          title="Ver conteúdo completo da atividade"
                        >
                          <Eye className="w-3.5 h-3.5 text-rose-600" />
                          <span>Ver atividade</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUnpinActivity(2)}
                          className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-rose-200 hover:border-red-200 bg-white inline-flex items-center justify-center transition cursor-pointer"
                          title="Desfixar atividade deste momento"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {renderCompetenciesBadges(moment2.articulated_competencies, moment2.skill_code, moment2.competency_name)}
                  </div>
                ) : (
                  <div className="p-2.5 bg-amber-50/60 border border-amber-200 rounded-xl text-[11px] text-amber-800 flex items-center gap-2">
                    <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Nenhuma atividade socioemocional fixada ainda. Escolha no carrossel abaixo.</span>
                  </div>
                )}

                {/* Carrossel de Cards do Momento 2 */}
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <span className="font-bold text-slate-700 shrink-0">
                      Opções Socioemocionais ({momentTotals[2]} disponíveis • Página {momentPages[2]} de {momentTotalPages[2] || 1}):
                    </span>
                    <div className="flex items-center gap-2 flex-1 justify-end flex-wrap">
                      <div className="relative w-full sm:w-60 max-w-xs">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={momentSearchQueries[2] || ''}
                          onChange={(e) => handleSearchQueryChange(2, e.target.value)}
                          placeholder="Pesquisar por palavras do nome..."
                          className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400 text-slate-800 placeholder-slate-400 transition"
                        />
                        {momentSearchQueries[2] && (
                          <button
                            type="button"
                            onClick={() => handleSearchQueryChange(2, '')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                            title="Limpar pesquisa"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handlePageChange(2, 'prev')}
                          disabled={momentPages[2] <= 1}
                          className={`p-1 rounded-lg transition cursor-pointer ${
                            momentPages[2] <= 1 ? 'opacity-40 cursor-not-allowed text-slate-300' : 'hover:bg-slate-100 text-slate-600'
                          }`}
                          title="Página anterior"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-[11px] text-slate-500 font-bold">
                          {momentPages[2]} / {momentTotalPages[2] || 1}
                        </span>
                        <button
                          onClick={() => handlePageChange(2, 'next')}
                          disabled={momentPages[2] >= momentTotalPages[2]}
                          className={`p-1 rounded-lg transition cursor-pointer ${
                            momentPages[2] >= momentTotalPages[2] ? 'opacity-40 cursor-not-allowed text-slate-300' : 'hover:bg-slate-100 text-slate-600'
                          }`}
                          title="Próxima página"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {momentActivities[2].length === 0 ? (
                    <div className="p-6 rounded-2xl border-2 border-dashed border-rose-200 bg-rose-50/40 text-center space-y-3">
                      <p className="text-xs text-slate-600">
                        Nenhuma atividade socioemocional encontrada para os filtros atuais.
                      </p>
                      <button
                        onClick={() => handleOpenAiModal(2)}
                        className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition inline-flex items-center gap-2 cursor-pointer shadow-xs"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>✨ Gerar Atividade Socioemocional com IA</span>
                      </button>
                    </div>
                  ) : (
                    <div
                      ref={carouselRefs[2]}
                      className="flex gap-4 overflow-x-auto scroll-smooth snap-x pb-2 pt-1 scrollbar-thin"
                    >
                      {momentActivities[2].map((item) => renderActivityCard(item, 2))}
                    </div>
                  )}
                </div>
              </div>

              {/* =============================================================== */}
              {/* MOMENTO 3: LABORATÓRIO (TRABALHA AS DEMAIS COMPETÊNCIAS)         */}
              {/* =============================================================== */}
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs space-y-4">
                {/* Header do Momento 3 */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-xs shadow-xs">
                      3
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 font-['Outfit']">
                        Momento 3: Laboratório Prático & Concreto
                      </h3>
                      <p className="text-xs text-slate-500">
                        Trabalha as demais competências focais da trilha através de investigação em duplas e materiais concretos
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-1 rounded-xl">
                      <Clock className="w-3.5 h-3.5 text-indigo-600" />
                      <span className="text-[11px] font-bold text-slate-500 mr-0.5">Tempo:</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(3, m3Duration - 5)}
                        className="w-5 h-5 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center font-black text-xs cursor-pointer"
                        title="Diminuir 5 minutos"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={15}
                        max={60}
                        value={m3Duration}
                        onChange={(e) => handleDurationChange(3, Number(e.target.value))}
                        className="w-8 text-xs font-black text-indigo-900 bg-transparent text-center focus:outline-none"
                      />
                      <span className="text-[10px] text-slate-400 mr-0.5">min</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(3, m3Duration + 5)}
                        className="w-5 h-5 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center font-black text-xs cursor-pointer"
                        title="Aumentar 5 minutos"
                      >
                        +
                      </button>
                    </div>

                    <button
                      onClick={() => handleOpenAiModal(3)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition cursor-pointer shadow-2xs"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Gerar com IA</span>
                    </button>
                  </div>
                </div>

                {/* FILTRO DE TEMA DA TRILHA DESCOBERTA (ASSUNTO PRINCIPAL) */}
                {selectedTrack === 'Descoberta' && (
                  <div className="p-3.5 bg-teal-50/90 border border-teal-200 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between text-xs flex-wrap gap-2">
                      <span className="font-black text-teal-950 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                        <Compass className="w-3.5 h-3.5 text-teal-600" />
                        <span>Filtro de Tema / Assunto Principal (Trilha Descoberta)</span>
                      </span>
                      <span className="text-[10px] font-bold text-teal-800 bg-white px-2.5 py-0.5 rounded-full border border-teal-200">
                        {selectedDescobertaTheme === 'Todos' ? '11 Temas Interdisciplinares' : selectedDescobertaTheme}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
                      {DESCOBERTA_THEMES.map((theme) => {
                        const isSelected = selectedDescobertaTheme === theme;
                        return (
                          <button
                            key={theme}
                            type="button"
                            onClick={() => {
                              setSelectedDescobertaTheme(theme);
                              setMomentPages((p) => ({ ...p, 3: 1 }));
                            }}
                            className={`px-3 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap transition cursor-pointer border ${
                              isSelected
                                ? 'bg-teal-600 text-white border-teal-600 shadow-2xs'
                                : 'bg-white text-teal-800 border-teal-200 hover:bg-teal-100/70'
                            }`}
                          >
                            {theme === 'Todos' ? '🌐 Todos os Temas' : theme}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Status da Atividade Selecionada no Momento 3 */}
                {moment3 ? (
                  <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-300 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-indigo-600 block">
                            ATIVIDADE FIXADA
                          </span>
                          <strong className="text-xs text-indigo-950 font-extrabold truncate block">
                            {moment3.activity_name}
                          </strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="flex items-center gap-1 bg-white border border-indigo-200 px-2 py-0.5 rounded-lg text-xs font-bold text-indigo-900">
                          <button
                            type="button"
                            onClick={() => handleDurationChange(3, moment3.duration - 5)}
                            className="w-4 h-4 rounded hover:bg-indigo-100 flex items-center justify-center text-indigo-700 cursor-pointer"
                            title="Reduzir 5 min"
                          >
                            -
                          </button>
                          <span>{moment3.duration} min</span>
                          <button
                            type="button"
                            onClick={() => handleDurationChange(3, moment3.duration + 5)}
                            className="w-4 h-4 rounded hover:bg-indigo-100 flex items-center justify-center text-indigo-700 cursor-pointer"
                            title="Aumentar 5 min"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenActivityModal(3)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-indigo-700 bg-white hover:bg-indigo-100 border border-indigo-200 inline-flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                          title="Ver conteúdo completo da atividade"
                        >
                          <Eye className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Ver atividade</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUnpinActivity(3)}
                          className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-indigo-200 hover:border-red-200 bg-white inline-flex items-center justify-center transition cursor-pointer"
                          title="Desfixar atividade deste momento"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {renderCompetenciesBadges(moment3.articulated_competencies, moment3.skill_code, moment3.competency_name)}
                  </div>
                ) : (
                  <div className="p-2.5 bg-amber-50/60 border border-amber-200 rounded-xl text-[11px] text-amber-800 flex items-center gap-2">
                    <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Nenhuma atividade focal fixada ainda. Escolha no carrossel de laboratório abaixo.</span>
                  </div>
                )}

                {/* Carrossel de Cards do Momento 3 */}
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <span className="font-bold text-slate-700 shrink-0">
                      Opções de Laboratório Focal ({momentTotals[3]} disponíveis • Página {momentPages[3]} de {momentTotalPages[3] || 1}):
                    </span>
                    <div className="flex items-center gap-2 flex-1 justify-end flex-wrap">
                      <div className="relative w-full sm:w-60 max-w-xs">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={momentSearchQueries[3] || ''}
                          onChange={(e) => handleSearchQueryChange(3, e.target.value)}
                          placeholder="Pesquisar por palavras do nome..."
                          className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 text-slate-800 placeholder-slate-400 transition"
                        />
                        {momentSearchQueries[3] && (
                          <button
                            type="button"
                            onClick={() => handleSearchQueryChange(3, '')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                            title="Limpar pesquisa"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handlePageChange(3, 'prev')}
                          disabled={momentPages[3] <= 1}
                          className={`p-1 rounded-lg transition cursor-pointer ${
                            momentPages[3] <= 1 ? 'opacity-40 cursor-not-allowed text-slate-300' : 'hover:bg-slate-100 text-slate-600'
                          }`}
                          title="Página anterior"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-[11px] text-slate-500 font-bold">
                          {momentPages[3]} / {momentTotalPages[3] || 1}
                        </span>
                        <button
                          onClick={() => handlePageChange(3, 'next')}
                          disabled={momentPages[3] >= momentTotalPages[3]}
                          className={`p-1 rounded-lg transition cursor-pointer ${
                            momentPages[3] >= momentTotalPages[3] ? 'opacity-40 cursor-not-allowed text-slate-300' : 'hover:bg-slate-100 text-slate-600'
                          }`}
                          title="Próxima página"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {momentActivities[3].length === 0 ? (
                    <div className="p-6 rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/50 text-center space-y-3">
                      <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center mx-auto">
                        <Sparkles className="w-5 h-5 animate-pulse" />
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-xs font-bold text-indigo-950">
                          Nenhuma atividade no banco atende a todos os critérios e à janela de tempo restante ({remainingMinutes} min)
                        </h4>
                        <p className="text-[11px] text-slate-600 max-w-md mx-auto">
                          Gere uma atividade inédita personalizada para o perfil dos alunos e tempo restante, mantendo rigorosamente a mesma estrutura de campos do JSON.
                        </p>
                      </div>
                      <button
                        onClick={() => handleOpenAiModal(3)}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition inline-flex items-center gap-2 cursor-pointer shadow-xs"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>✨ Gerar Atividade com IA</span>
                      </button>
                    </div>
                  ) : (
                    <div
                      ref={carouselRefs[3]}
                      className="flex gap-4 overflow-x-auto scroll-smooth snap-x pb-2 pt-1 scrollbar-thin"
                    >
                      {momentActivities[3].map((item) => renderActivityCard(item, 3))}
                    </div>
                  )}
                </div>
              </div>

              {/* =============================================================== */}
              {/* MOMENTO 4: REVISÃO E SISTEMATIZAÇÃO (PORTFÓLIO E MEMORIZAÇÃO)    */}
              {/* =============================================================== */}
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs space-y-4">
                {/* Header do Momento 4 */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black text-xs shadow-xs">
                      4
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 font-['Outfit']">
                        Momento 4: Revisão e Sistematização
                      </h3>
                      <p className="text-xs text-slate-500">
                        Memorizar e registrar no portfólio as atividades trabalhadas durante o Laboratório
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-1 rounded-xl">
                      <Clock className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-[11px] font-bold text-slate-500 mr-0.5">Tempo:</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(4, m4Duration - 5)}
                        className="w-5 h-5 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center font-black text-xs cursor-pointer"
                        title="Diminuir 5 minutos"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={5}
                        max={45}
                        value={m4Duration}
                        onChange={(e) => handleDurationChange(4, Number(e.target.value))}
                        className="w-8 text-xs font-black text-emerald-900 bg-transparent text-center focus:outline-none"
                      />
                      <span className="text-[10px] text-slate-400 mr-0.5">min</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(4, m4Duration + 5)}
                        className="w-5 h-5 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center font-black text-xs cursor-pointer"
                        title="Aumentar 5 minutos"
                      >
                        +
                      </button>
                    </div>

                    <button
                      onClick={() => handleOpenAiModal(4)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition cursor-pointer shadow-2xs"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Gerar com IA</span>
                    </button>
                  </div>
                </div>

                {/* Indicador de Geração Automática com IA do Momento 4 */}
                {isGeneratingM4 && (
                  <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-2xl flex items-center gap-3 text-xs text-emerald-950 font-bold animate-pulse shadow-xs">
                    <Sparkles className="w-5 h-5 text-emerald-600 animate-spin shrink-0" />
                    <div>
                      <span className="block font-black">✨ IA elaborando a atividade de revisão e sistematização...</span>
                      <span className="text-[11px] font-normal text-emerald-800">
                        Construindo dinâmicas de memorização ativa e portfólio para revisar "{moment3?.activity_name}".
                      </span>
                    </div>
                  </div>
                )}

                {/* Banner de Vínculo: Momento 4 sempre baseado no Momento 3 */}
                {moment3 ? (
                  <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-2xl flex items-center justify-between gap-3 text-xs flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div className="min-w-0">
                        <span className="font-extrabold text-emerald-950 block truncate">
                          Revisão Vinculada ao Momento 3: "{moment3.activity_name}"
                        </span>
                        <span className="text-[11px] text-emerald-700 block">
                          Atividade elaborada com IA para revisar, fixar e memorizar o que foi trabalhado no Laboratório.
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerAutoGenerateMomento4(moment3)}
                      disabled={isGeneratingM4}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold shrink-0 transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      title="Gerar nova proposta de revisão com IA para este Momento 3"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>{isGeneratingM4 ? 'Gerando...' : 'Regenerar com IA'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="p-3 bg-amber-50/70 border border-dashed border-amber-300 rounded-2xl flex items-center gap-2.5 text-xs text-amber-900">
                    <Info className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      💡 Selecione primeiro a atividade do <strong>Momento 3 (Laboratório)</strong> para que a IA crie automaticamente a proposta de revisão, memorização e sistematização no portfólio.
                    </span>
                  </div>
                )}

                {/* Status da Atividade Selecionada no Momento 4 */}
                {moment4 ? (
                  <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-300 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-emerald-600 block">
                            ATIVIDADE FIXADA
                          </span>
                          <strong className="text-xs text-emerald-950 font-extrabold truncate block">
                            {moment4.activity_name}
                          </strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="flex items-center gap-1 bg-white border border-emerald-200 px-2 py-0.5 rounded-lg text-xs font-bold text-emerald-900">
                          <button
                            type="button"
                            onClick={() => handleDurationChange(4, moment4.duration - 5)}
                            className="w-4 h-4 rounded hover:bg-emerald-100 flex items-center justify-center text-emerald-700 cursor-pointer"
                            title="Reduzir 5 min"
                          >
                            -
                          </button>
                          <span>{moment4.duration} min</span>
                          <button
                            type="button"
                            onClick={() => handleDurationChange(4, moment4.duration + 5)}
                            className="w-4 h-4 rounded hover:bg-emerald-100 flex items-center justify-center text-emerald-700 cursor-pointer"
                            title="Aumentar 5 min"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenActivityModal(4)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-emerald-700 bg-white hover:bg-emerald-100 border border-emerald-200 inline-flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                          title="Ver conteúdo completo da atividade"
                        >
                          <Eye className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Ver atividade</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUnpinActivity(4)}
                          className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-emerald-200 hover:border-red-200 bg-white inline-flex items-center justify-center transition cursor-pointer"
                          title="Desfixar atividade deste momento"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {renderCompetenciesBadges(moment4.articulated_competencies, moment4.skill_code, moment4.competency_name)}
                  </div>
                ) : (
                  <div className="p-2.5 bg-amber-50/60 border border-amber-200 rounded-xl text-[11px] text-amber-800 flex items-center gap-2">
                    <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Nenhuma atividade de sistematização fixada ainda. Escolha no carrossel abaixo.</span>
                  </div>
                )}

                {/* Carrossel de Cards do Momento 4 */}
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <span className="font-bold text-slate-700 shrink-0">
                      Opções de Sistematização & Portfólio ({momentTotals[4]} disponíveis • Página {momentPages[4]} de {momentTotalPages[4] || 1}):
                    </span>
                    <div className="flex items-center gap-2 flex-1 justify-end flex-wrap">
                      <div className="relative w-full sm:w-60 max-w-xs">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={momentSearchQueries[4] || ''}
                          onChange={(e) => handleSearchQueryChange(4, e.target.value)}
                          placeholder="Pesquisar por palavras do nome..."
                          className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 text-slate-800 placeholder-slate-400 transition"
                        />
                        {momentSearchQueries[4] && (
                          <button
                            type="button"
                            onClick={() => handleSearchQueryChange(4, '')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                            title="Limpar pesquisa"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handlePageChange(4, 'prev')}
                          disabled={momentPages[4] <= 1}
                          className={`p-1 rounded-lg transition cursor-pointer ${
                            momentPages[4] <= 1 ? 'opacity-40 cursor-not-allowed text-slate-300' : 'hover:bg-slate-100 text-slate-600'
                          }`}
                          title="Página anterior"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-[11px] text-slate-500 font-bold">
                          {momentPages[4]} / {momentTotalPages[4] || 1}
                        </span>
                        <button
                          onClick={() => handlePageChange(4, 'next')}
                          disabled={momentPages[4] >= momentTotalPages[4]}
                          className={`p-1 rounded-lg transition cursor-pointer ${
                            momentPages[4] >= momentTotalPages[4] ? 'opacity-40 cursor-not-allowed text-slate-300' : 'hover:bg-slate-100 text-slate-600'
                          }`}
                          title="Próxima página"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {momentActivities[4].length === 0 ? (
                    <div className="p-6 rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 text-center space-y-3">
                      <p className="text-xs text-slate-600">
                        Nenhuma atividade de sistematização encontrada.
                      </p>
                      <button
                        onClick={() => handleOpenAiModal(4)}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition inline-flex items-center gap-2 cursor-pointer shadow-xs"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>✨ Gerar Atividade de Sistematização com IA</span>
                      </button>
                    </div>
                  ) : (
                    <div
                      ref={carouselRefs[4]}
                      className="flex gap-4 overflow-x-auto scroll-smooth snap-x pb-2 pt-1 scrollbar-thin"
                    >
                      {momentActivities[4].map((item) => renderActivityCard(item, 4))}
                    </div>
                  )}
                </div>
              </div>

              {/* =============================================================== */}
              {/* PASSO 5: DASHBOARD DE INFORMAÇÕES GERAIS E RASTREADOR DE TEMPO */}
              {/* CÓPIA EXATA E RIGOROSA DA IMAGEM FORNECIDA PELO USUÁRIO (PRINT)  */}
              {/* =============================================================== */}
              <div className="space-y-4">
                {/* 1. CARD SUPERIOR: INFORMAÇÕES GERAIS */}
                <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-xs">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    {/* DURAÇÃO FOCAL: O tempo total da aula (duração focal) deve ser a soma de todas as atividades */}
                    <div className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                        Duração Focal
                      </span>
                      <strong className="text-sm font-black text-slate-900 block">
                        {totalAllocatedMinutes} minutos
                      </strong>
                      <span className="text-[10px] text-slate-400 block leading-tight">
                        Soma dos 4 momentos (M1 + M2 + M3 + M4)
                      </span>
                    </div>

                    {/* AGRUPAMENTO */}
                    <div className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                        Agrupamento
                      </span>
                      <strong className="text-sm font-black text-slate-900 block leading-tight">
                        {moment3?.target_group_size || 'Duplas ou pequenos grupos de 4 alunos'}
                      </strong>
                    </div>

                    {/* FAIXA ETÁRIA */}
                    <div className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                        Faixa Etária
                      </span>
                      <strong className="text-sm font-black text-slate-900 block">
                        {selectedClass?.grade_level?.includes('Fundamental') ? '6 a 8 anos' : '6 a 8 anos'}
                      </strong>
                    </div>

                    {/* MASCOTE MEDIADOR */}
                    <div className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                        Mascote Mediador
                      </span>
                      <strong className="text-sm font-black text-blue-600 block">
                        {trackMascot}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* 2. CARD INFERIOR: RASTREADOR DE TEMPO DA AULA */}
                <div className="bg-blue-50/25 rounded-3xl p-6 border border-blue-200/80 shadow-xs space-y-3.5">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    {/* Ícone relógio + Título + Tempo */}
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full border border-blue-200 bg-white flex items-center justify-center text-blue-600 shadow-2xs">
                        <Clock className="w-4 h-4" />
                      </div>
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-blue-950 tracking-tight">
                          RASTREADOR DE TEMPO DA AULA:
                        </span>
                        <span className="text-sm font-black text-blue-900">
                          {totalAllocatedMinutes} / 90 min (01:30h)
                        </span>
                      </div>
                    </div>

                    {/* Badge Regulamentar / Excedido */}
                    {isTimeValid ? (
                      <div className="px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold flex items-center gap-1.5 shadow-2xs">
                        <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                        <span>Tempo Regulamentar Válido</span>
                      </div>
                    ) : (
                      <div className="px-3.5 py-1.5 rounded-full bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold flex items-center gap-1.5 shadow-2xs">
                        <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                        <span>Tempo Excedido</span>
                      </div>
                    )}
                  </div>

                  {/* Barra de Progresso */}
                  <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden relative border border-slate-200/60">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isTimeValid ? 'bg-blue-600' : 'bg-rose-500'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.round((totalAllocatedMinutes / 90) * 100))}%`,
                      }}
                    />
                  </div>

                  {/* Detalhamento inferior */}
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>
                      M1: {m1Duration}m • M2: {m2Duration}m • M3: {m3Duration}m • M4: {m4Duration}m
                    </span>
                    <span>
                      {isTimeValid
                        ? `${remainingMinutes} min restantes`
                        : `${totalAllocatedMinutes - 90} min excedidos`}
                    </span>
                  </div>
                </div>
              </div>

              {/* =============================================================== */}
              {/* BOTÃO FINAL OBRIGATÓRIO: 💾 GERAR PLANO DE AULA                 */}
              {/* =============================================================== */}
              <div className="p-6 rounded-3xl bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-blue-300">
                    Finalização do Planejamento
                  </span>
                  <h4 className="text-base font-black font-['Outfit']">
                    Plano de Aula Completo nos 4 Momentos ({totalAllocatedMinutes} min)
                  </h4>
                  <p className="text-xs text-blue-100 max-w-xl">
                    Ao clicar no botão, a aula será salva no banco de dados e enviada para a aba{' '}
                    <strong className="text-amber-300">"Planos de Aulas da Semana"</strong>, ficando disponível para consulta por toda a comunidade escolar.
                  </p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap shrink-0 no-print">
                  <button
                    onClick={() => setIsPrintModalOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs backdrop-blur-xs transition cursor-pointer"
                    title="Exportar ou Imprimir cronograma consolidado de todos os momentos da aula em PDF"
                  >
                    <Printer className="w-4 h-4 text-amber-300" />
                    <span>Exportar/Imprimir Plano</span>
                  </button>

                  <button
                    onClick={handleGenerateFinalLessonPlan}
                    disabled={!isTimeValid || isSavingLessonPlan}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-900 font-black text-xs shadow-md transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Save className="w-4 h-4 text-slate-900" />
                    <span>{isSavingLessonPlan ? 'Salvando Plano...' : '💾 Gerar Plano de Aula'}</span>
                  </button>
                </div>
              </div>

              {/* =============================================================== */}
              {/* BLOCO DE COMENTÁRIOS PEDAGÓGICOS E SUPERVISÃO                    */}
              {/* =============================================================== */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-indigo-600" />
                    <h4 className="font-extrabold text-sm text-slate-900 uppercase tracking-wider">
                      Comentários Pedagógicos & Supervisão ({comments.length})
                    </h4>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-400">
                    Mediação e pareceres da coordenação
                  </span>
                </div>

                <div className="space-y-3">
                  {comments.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-slate-50 text-slate-400 text-xs text-center border border-slate-100">
                      Nenhum comentário registrado ainda. Adicione observações sobre a aplicação da aula abaixo.
                    </div>
                  ) : (
                    comments.map((c) => (
                      <div
                        key={c.id}
                        className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <img
                              src={c.user_avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'}
                              alt={c.user_name}
                              className="w-6 h-6 rounded-full object-cover border border-slate-300"
                            />
                            <span className="text-xs font-bold text-slate-900">{c.user_name}</span>
                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                              {c.user_role}
                            </span>
                          </div>
                          {canDeleteComment && (
                            <button
                              onClick={() => handleDeleteComment(c.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                              title="Excluir Comentário"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 pl-8 leading-relaxed">{c.content}</p>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handlePostComment} className="space-y-2 pt-2">
                  <textarea
                    rows={2}
                    value={newCommentText}
                    onChange={(e) => setNewCommentText(e.target.value)}
                    placeholder="Adicionar parecer pedagógico, orientação ou feedback..."
                    className="w-full text-xs p-3 rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isPostingComment || !newCommentText.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isPostingComment ? 'Enviando...' : 'Comentar'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL PARA GERAR ATIVIDADE INÉDITA COM IA POR MOMENTO                      */}
      {/* ========================================================================= */}
      {aiModalMoment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-xs font-black">
                  {aiModalMoment}
                </span>
                <h3 className="text-sm font-extrabold text-slate-900 font-['Outfit']">
                  Gerar Atividade Inédita com IA (Momento {aiModalMoment})
                </h3>
              </div>
              <button
                onClick={() => setAiModalMoment(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              A inteligência artificial criará uma atividade customizada e alinhada à ZDP dos alunos da turma, estruturada para o{' '}
              <strong>
                {aiModalMoment === 1 && 'Momento 1 (Acolhimento e Recepção)'}
                {aiModalMoment === 2 && 'Momento 2 (Habilidades para a Vida & Socioemocional)'}
                {aiModalMoment === 3 && 'Momento 3 (Laboratório Prático & Concreto)'}
                {aiModalMoment === 4 && 'Momento 4 (Revisão, Sistematização e Portfólio)'}
              </strong>
              , respeitando o tempo de <strong>{durations[aiModalMoment]} minutos</strong>.
            </p>

            {aiModalMoment === 4 && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-emerald-900">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Revisão Metacognitiva do Momento 3:</span>
                </div>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  {moment3 ? (
                    <>A atividade será gerada com IA para <strong>revisar, memorizar e sistematizar</strong> diretamente a experiência prática de <strong>"{moment3.activity_name}"</strong>.</>
                  ) : (
                    <>Dica: Selecione a atividade do Momento 3 (Laboratório) para que a IA revise com precisão cirúrgica o conteúdo investigado.</>
                  )}
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                Instruções ou preferências pedagógicas (Opcional):
              </label>
              <textarea
                rows={3}
                value={aiModalPrompt}
                onChange={(e) => setAiModalPrompt(e.target.value)}
                placeholder="Ex.: Priorize materiais recicláveis, brincadeiras com parlendas e dinâmicas em quartetos..."
                className="w-full text-xs p-3 rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAiModalMoment(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleGenerateMomentWithAi}
                disabled={isAiModalGenerating}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>{isAiModalGenerating ? 'Gerando com IA...' : 'Gerar e Fixar Atividade'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL DE CONFIRMAÇÃO DO PLANO SALVO & EXPORTAÇÃO GOOGLE SHEETS            */}
      {/* ========================================================================= */}
      {planCreatedModalOpen && createdLessonPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl p-6 sm:p-7 border border-slate-200 text-center space-y-4">
            <div className="w-14 h-14 rounded-3xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-xs">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-black text-slate-900 font-['Outfit']">
                Plano de Aula Gerado com Sucesso!
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                A aula foi salva no banco de dados e enviada para a aba{' '}
                <strong className="text-slate-800 font-bold">"Planos de Aulas da Semana"</strong>, ficando disponível para consulta por toda a comunidade escolar.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-left space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Turma:</span>
                <span className="font-bold text-slate-800">{createdLessonPlan.class_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tempo Total:</span>
                <span className="font-bold text-emerald-700">
                  {createdLessonPlan.total_duration_minutes} min (01:30h Máx.)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Trilha:</span>
                <span className="font-bold text-blue-700">{createdLessonPlan.primary_track}</span>
              </div>
            </div>

            {sheetsUrl && (
              <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-900 font-bold flex items-center justify-between gap-2">
                <span>Planilha Sincronizada no Google Sheets</span>
                <a
                  href={sheetsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition flex items-center gap-1"
                >
                  <span>Abrir</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}

            {sheetsError && (
              <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-xl text-[11px] text-rose-800">
                {sheetsError}
              </div>
            )}

            <div className="flex flex-col gap-2 pt-2">
              <button
                onClick={handleExportCreatedPlanToSheets}
                disabled={isExportingSheets}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{isExportingSheets ? 'Exportando para o Google Sheets...' : 'Exportar para o Google Sheets'}</span>
              </button>

              {onNavigateToLessonPlans && (
                <button
                  onClick={() => {
                    setPlanCreatedModalOpen(false);
                    onNavigateToLessonPlans();
                  }}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Ver na Aba Planos de Aulas da Semana</span>
                </button>
              )}

              <button
                onClick={() => {
                  setPlanCreatedModalOpen(false);
                  setIsPrintModalOpen(true);
                }}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4 text-amber-300" />
                <span>Exportar / Imprimir Cronograma em PDF</span>
              </button>

              <button
                onClick={() => setPlanCreatedModalOpen(false)}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer"
              >
                Continuar Planejando
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL DE EXPORTAÇÃO / IMPRESSÃO EM PDF DO CRONOGRAMA CONSOLIDADO          */}
      {/* ========================================================================= */}
      {isPrintModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-4xl max-h-[94vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
            {/* Modal Header (Hidden on print) */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50 no-print">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center shadow-xs">
                  <Printer className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 font-['Outfit']">
                    Exportar / Imprimir Cronograma da Aula (PDF)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Cronograma consolidado de todos os momentos da aula pronto para impressão A4 ou salvar como PDF
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer shadow-xs"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir / Salvar PDF</span>
                </button>
                <button
                  onClick={() => setIsPrintModalOpen(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
                  title="Fechar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Scrollable Document Body */}
            <div className="p-6 sm:p-8 overflow-y-auto text-slate-800 bg-white space-y-6 printable-plan">
              {/* Document Header */}
              <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 block">
                    Plataforma Educacional ATIVA • Gestão Pedagógica ZDP
                  </span>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 font-['Outfit'] tracking-tight">
                    CRONOGRAMA CONSOLIDADO DE AULA
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Fundamentado na Teoria Histórico-Cultural de Lev Vygotsky, BNCC e ODS 4 da ONU
                  </p>
                </div>

                <div className="text-right sm:border-l sm:pl-4 border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Data da Sessão</span>
                  <strong className="text-xs text-slate-900">{new Date().toLocaleDateString('pt-BR')}</strong>
                  <span className="text-[10px] text-emerald-700 font-bold block mt-1">
                    {isTimeValid ? '✓ Tempo Regulamentar Válido' : '⚠️ Tempo Excedido'}
                  </span>
                </div>
              </div>

              {/* Informações Gerais da Turma e Planejamento */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Turma</span>
                  <strong className="text-slate-900 font-extrabold">{selectedClass?.name || 'Turma 101'}</strong>
                  <span className="text-[10px] text-slate-500 block">{selectedClass?.grade_level}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Trilha Principal</span>
                  <strong className="text-blue-700 font-extrabold">{selectedTrack}</strong>
                  <span className="text-[10px] text-slate-500 block">Mascote: {trackMascot}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Tempo Total</span>
                  <strong className="text-slate-900 font-extrabold">{totalAllocatedMinutes} min</strong>
                  <span className="text-[10px] text-slate-500 block">Máx. 90 min (01:30h)</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Professor(a)</span>
                  <strong className="text-slate-900 font-extrabold">{currentUser?.name || 'Educador ATIVA'}</strong>
                  <span className="text-[10px] text-slate-500 block">{currentUser?.schoolName || 'Rede Municipal'}</span>
                </div>
              </div>

              {/* Alunos Selecionados e Competências Alvo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-200 space-y-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Alunos Selecionados ({selectedStudentIds.length})
                  </span>
                  <p className="text-xs text-slate-800 leading-relaxed font-medium">
                    {students.filter((s) => selectedStudentIds.includes(s.id)).map((s) => s.name).join(', ') || 'Nenhum aluno selecionado'}
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-200 space-y-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Competências Alvo da Sessão
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {selectedTargetSkillCodes.length === 0 ? (
                      <span className="text-slate-400 text-xs">Nenhuma competência selecionada</span>
                    ) : (
                      selectedTargetSkillCodes.map((code) => {
                        const node = ATIVA_COMPETENCY_TREE.find((c) => c.code === code);
                        return (
                          <span
                            key={code}
                            className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-900 font-bold text-[11px]"
                          >
                            {code} {node ? `• ${node.name}` : ''}
                          </span>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Cronograma Consolidado dos 4 Momentos da Aula */}
              <div className="space-y-4">
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-2">
                  Estrutura Cronológica dos 4 Momentos da Metodologia ATIVA
                </h4>

                {/* Momento 1 */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/40 space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="font-black text-blue-900 text-xs uppercase flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px]">
                        1
                      </span>
                      <span>Momento 1: Acolhimento e Engajamento (Recepcionar os Alunos)</span>
                    </span>
                    <span className="font-extrabold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 text-[11px]">
                      {m1Duration} minutos
                    </span>
                  </div>
                  <div className="space-y-1">
                    <strong className="text-xs text-slate-900 block font-bold">
                      {moment1?.activity_name || 'Acolhida e Roda de Recepção'}
                    </strong>
                    <p className="text-slate-700 leading-relaxed text-xs">
                      {moment1?.description || 'Recepcionar os alunos com segurança psicológica, organizar os materiais e disparar o engajamento inicial.'}
                    </p>
                  </div>
                  {moment1?.materials && moment1.materials.length > 0 && (
                    <div className="text-[11px] text-slate-500 pt-1">
                      <strong>Materiais:</strong> {moment1.materials.join(', ')}
                    </div>
                  )}
                </div>

                {/* Momento 2 */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/40 space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="font-black text-rose-900 text-xs uppercase flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center text-[10px]">
                        2
                      </span>
                      <span>Momento 2: Habilidades para a Vida (Atividades Socioemocionais)</span>
                    </span>
                    <span className="font-extrabold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200 text-[11px]">
                      {m2Duration} minutos
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <strong className="text-xs text-slate-900 font-bold">
                        {moment2?.activity_name || 'Dinâmica Socioemocional Coletiva'}
                      </strong>
                      {moment2?.skill_code && (
                        <span className="text-[10px] text-rose-700 bg-rose-100 px-1.5 py-0.2 rounded font-bold">
                          {moment2.skill_code}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-700 leading-relaxed text-xs">
                      {moment2?.description || 'Atividade focada no desenvolvimento socioemocional, empatia, escuta ativa e autorregulação com o mascote Garu.'}
                    </p>
                  </div>
                  {moment2?.materials && moment2.materials.length > 0 && (
                    <div className="text-[11px] text-slate-500 pt-1">
                      <strong>Materiais:</strong> {moment2.materials.join(', ')}
                    </div>
                  )}
                  {renderCompetenciesBadges(moment2?.articulated_competencies, moment2?.skill_code, moment2?.competency_name)}
                </div>

                {/* Momento 3 */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/40 space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="font-black text-indigo-900 text-xs uppercase flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">
                        3
                      </span>
                      <span>Momento 3: Laboratório Prático & Concreto (Demais Competências)</span>
                    </span>
                    <span className="font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200 text-[11px]">
                      {m3Duration} minutos
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <strong className="text-xs text-slate-900 font-bold">
                        {moment3?.activity_name || 'Laboratório Investigativo ZDP'}
                      </strong>
                      {moment3?.skill_code && (
                        <span className="text-[10px] text-indigo-700 bg-indigo-100 px-1.5 py-0.2 rounded font-bold">
                          {moment3.skill_code}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-700 leading-relaxed text-xs">
                      {moment3?.description || 'Trabalho focal prático em pequenos grupos/duplas, com manipulação de materiais concretos e mediação docente na ZDP.'}
                    </p>
                  </div>
                  {moment3?.materials && moment3.materials.length > 0 && (
                    <div className="text-[11px] text-slate-500 pt-1">
                      <strong>Materiais:</strong> {moment3.materials.join(', ')}
                    </div>
                  )}
                  {renderCompetenciesBadges(moment3?.articulated_competencies, moment3?.skill_code, moment3?.competency_name)}
                  {/* Diferenciação Vygotskiana */}
                  {(moment3?.scaffolding || moment3?.challenge) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-[11px]">
                      {moment3.scaffolding && (
                        <div className="p-2 rounded-lg bg-amber-50/70 border border-amber-200 text-amber-900">
                          <strong>Apoio (Scaffolding):</strong> {moment3.scaffolding}
                        </div>
                      )}
                      {moment3.challenge && (
                        <div className="p-2 rounded-lg bg-blue-50/70 border border-blue-200 text-blue-900">
                          <strong>Desafio Ampliado:</strong> {moment3.challenge}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Momento 4 */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/40 space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="font-black text-emerald-900 text-xs uppercase flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px]">
                        4
                      </span>
                      <span>Momento 4: Revisão e Sistematização (Memorizar e Registrar no Portfólio)</span>
                    </span>
                    <span className="font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 text-[11px]">
                      {m4Duration} minutos
                    </span>
                  </div>
                  <div className="space-y-1">
                    <strong className="text-xs text-slate-900 block font-bold">
                      {moment4?.activity_name || 'Síntese Coletiva e Portfólio'}
                    </strong>
                    <p className="text-slate-700 leading-relaxed text-xs">
                      {moment4?.description || 'Socialização das aprendizagens, fechamento reflexivo no quadro e arquivamento fotográfico no portfólio autêntico do aluno.'}
                    </p>
                  </div>
                  {moment4?.materials && moment4.materials.length > 0 && (
                    <div className="text-[11px] text-slate-500 pt-1">
                      <strong>Materiais:</strong> {moment4.materials.join(', ')}
                    </div>
                  )}
                  {renderCompetenciesBadges(moment4?.articulated_competencies, moment4?.skill_code, moment4?.competency_name)}
                </div>
              </div>

              {/* Rastreamento de Tempo Consolidado */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700">
                  Cronômetro: M1 ({m1Duration}m) + M2 ({m2Duration}m) + M3 ({m3Duration}m) + M4 ({m4Duration}m)
                </span>
                <span className="font-black text-blue-900 text-sm">
                  Total: {totalAllocatedMinutes} / 90 minutos (01:30h)
                </span>
              </div>

              {/* Assinaturas para Impressão */}
              <div className="pt-8 border-t border-slate-300 grid grid-cols-2 gap-8 text-center text-xs">
                <div>
                  <div className="border-b border-slate-400 w-3/4 mx-auto mb-1"></div>
                  <span className="font-bold text-slate-900 block">{currentUser?.name || 'Professor(a) Responsável'}</span>
                  <span className="text-[10px] text-slate-400">Docente Mediador(a) ATIVA</span>
                </div>
                <div>
                  <div className="border-b border-slate-400 w-3/4 mx-auto mb-1"></div>
                  <span className="font-bold text-slate-900 block">Coordenação Pedagógica</span>
                  <span className="text-[10px] text-slate-400">Supervisão & Articulação BNCC</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Detalhes Pedagógicos Completos da Atividade */}
      {activityDetailModalItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setActivityDetailModalItem(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header do Modal */}
            <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50/80">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                    Momento {activityDetailModalItem.moment}: {
                      activityDetailModalItem.moment === 1
                        ? 'Acolhimento e Engajamento'
                        : activityDetailModalItem.moment === 2
                        ? 'Habilidades para a Vida'
                        : activityDetailModalItem.moment === 3
                        ? 'Laboratório Focal'
                        : 'Revisão & Sistematização'
                    }
                  </span>
                  {activityDetailModalItem.moment !== 1 && (activityDetailModalItem.item.Skil_ID || activityDetailModalItem.item.skill_code) && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                      {activityDetailModalItem.item.Skil_ID || activityDetailModalItem.item.skill_code}
                    </span>
                  )}
                </div>
                <h3 className="text-base font-extrabold text-slate-900 leading-snug font-['Outfit']">
                  {activityDetailModalItem.item.name || activityDetailModalItem.item.Nome_da_Atividade}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActivityDetailModalItem(null)}
                className="w-8 h-8 rounded-full bg-slate-200/80 hover:bg-slate-300 flex items-center justify-center text-slate-600 transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Conteúdo Completo do Modal */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs">
              {/* Metadados rápidos */}
              <div className="flex items-center gap-2 flex-wrap text-slate-600 pb-2 border-b border-slate-100">
                <span className="bg-slate-100 px-2.5 py-1 rounded-lg font-bold flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-blue-600" />
                  <span>Duração: {activityDetailModalItem.item.suggested_duration_minutes || activityDetailModalItem.item.Duracao_sugerida || 15} minutos</span>
                </span>
                <span className="bg-slate-100 px-2.5 py-1 rounded-lg font-medium flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  <span>{activityDetailModalItem.item.Quantidade_de_alunos || 'Turma inteira'}</span>
                </span>
                {activityDetailModalItem.moment !== 1 && activityDetailModalItem.item.Mascote && (
                  <span className="bg-purple-50 text-purple-800 border border-purple-200 px-2.5 py-1 rounded-lg font-bold">
                    Mascote: {activityDetailModalItem.item.Mascote}
                  </span>
                )}
                {activityDetailModalItem.moment !== 1 && activityDetailModalItem.item['Assunto Principal'] && (
                  <span className="bg-teal-50 text-teal-800 border border-teal-200 px-2.5 py-1 rounded-lg font-bold">
                    Tema: {activityDetailModalItem.item['Assunto Principal']}
                  </span>
                )}
              </div>

              {/* Modal Body: Para Momento 1, exibe a estrutura direta em 4 blocos sem Resumo e sem Objetivos */}
              {activityDetailModalItem.moment === 1 ? (
                <div className="space-y-3.5">
                  {/* RECEPÇÃO E CONEXÃO NA PORTA */}
                  {(activityDetailModalItem.item['RECEPÇÃO E CONEXÃO NA PORTA'] ||
                    activityDetailModalItem.item['Momento 1 da Atividade'] ||
                    activityDetailModalItem.item.momento_1_atividade ||
                    activityDetailModalItem.item.m1) && (
                    <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1.5">
                      <strong className="text-slate-900 block font-bold text-xs uppercase tracking-wider">
                        RECEPÇÃO E CONEXÃO NA PORTA:
                      </strong>
                      <p className="text-slate-800 leading-relaxed whitespace-pre-line text-xs">
                        {activityDetailModalItem.item['RECEPÇÃO E CONEXÃO NA PORTA'] ||
                          activityDetailModalItem.item['Momento 1 da Atividade'] ||
                          activityDetailModalItem.item.momento_1_atividade ||
                          activityDetailModalItem.item.m1}
                      </p>
                    </div>
                  )}

                  {/* Preparação prévia */}
                  {(activityDetailModalItem.item['Preparação prévia'] ||
                    activityDetailModalItem.item.Preparação ||
                    activityDetailModalItem.item.preparacao) && (
                    <div className="p-4 bg-amber-50/80 rounded-2xl border border-amber-200 space-y-1.5">
                      <strong className="text-amber-950 block font-bold text-xs">
                        Preparação prévia:
                      </strong>
                      <p className="text-amber-950 leading-relaxed whitespace-pre-line text-xs font-medium">
                        {activityDetailModalItem.item['Preparação prévia'] ||
                          activityDetailModalItem.item.Preparação ||
                          activityDetailModalItem.item.preparacao}
                      </p>
                    </div>
                  )}

                  {/* CHAMADA CRIATIVA */}
                  {(activityDetailModalItem.item['CHAMADA CRIATIVA'] ||
                    activityDetailModalItem.item['Momento 2 da Atividade'] ||
                    activityDetailModalItem.item.momento_2_atividade ||
                    activityDetailModalItem.item.m2) && (
                    <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1.5">
                      <strong className="text-slate-900 block font-bold text-xs uppercase tracking-wider">
                        CHAMADA CRIATIVA:
                      </strong>
                      <p className="text-slate-800 leading-relaxed whitespace-pre-line text-xs">
                        {activityDetailModalItem.item['CHAMADA CRIATIVA'] ||
                          activityDetailModalItem.item['Momento 2 da Atividade'] ||
                          activityDetailModalItem.item.momento_2_atividade ||
                          activityDetailModalItem.item.m2}
                      </p>
                    </div>
                  )}

                  {/* ROTEIRO DA ATIVIDADE DE MINDFULNESS */}
                  {(activityDetailModalItem.item['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] ||
                    activityDetailModalItem.item['Momento 3 da Atividade'] ||
                    activityDetailModalItem.item.momento_3_atividade ||
                    activityDetailModalItem.item.m3) && (
                    <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1.5">
                      <strong className="text-slate-900 block font-bold text-xs uppercase tracking-wider">
                        ROTEIRO DA ATIVIDADE DE MINDFULNESS
                      </strong>
                      <p className="text-slate-800 leading-relaxed whitespace-pre-line text-xs">
                        {activityDetailModalItem.item['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] ||
                          activityDetailModalItem.item['Momento 3 da Atividade'] ||
                          activityDetailModalItem.item.momento_3_atividade ||
                          activityDetailModalItem.item.m3}
                      </p>
                    </div>
                  )}
                </div>
              ) : (() => {
                const modalParsed = parseActivityContent(
                  activityDetailModalItem.item['Objetivos da Atividade'] ||
                  activityDetailModalItem.item.Objetivos_da_Atividade ||
                  activityDetailModalItem.item.detailed_description ||
                  '',
                  activityDetailModalItem.item.Resumo || activityDetailModalItem.item.resumo,
                  activityDetailModalItem.item['Preparação prévia'] ||
                  activityDetailModalItem.item.Preparação ||
                  activityDetailModalItem.item.preparacao,
                  activityDetailModalItem.item.Objetivo || activityDetailModalItem.item.objetivo
                );

                let rawModalResumo = (activityDetailModalItem.item.Resumo || activityDetailModalItem.item.resumo || '').trim();
                if (/Atividade estruturada para o Momento/i.test(rawModalResumo)) {
                  rawModalResumo = '';
                }
                const modalResumo = rawModalResumo || modalParsed.resumo || '';

                const modalPrep =
                  activityDetailModalItem.item['Preparação prévia'] ||
                  activityDetailModalItem.item.Preparação ||
                  activityDetailModalItem.item.preparacao ||
                  modalParsed.preparacao ||
                  '';

                const modalObj =
                  modalParsed.objetivo ||
                  activityDetailModalItem.item.Objetivo ||
                  activityDetailModalItem.item.objetivo ||
                  (activityDetailModalItem.item.detailed_description && !modalParsed.descricao ? activityDetailModalItem.item.detailed_description : '') ||
                  (activityDetailModalItem.item.Objetivos_da_Atividade && !modalParsed.descricao ? activityDetailModalItem.item.Objetivos_da_Atividade : '');

                const modalDesc =
                  activityDetailModalItem.item['Descrição da Atividade'] ||
                  activityDetailModalItem.item.descricao_atividade ||
                  modalParsed.descricao ||
                  '';

                const modalMomentos: ActivityMomentItem[] =
                  (activityDetailModalItem.item.momentos_detalhados && activityDetailModalItem.item.momentos_detalhados.length > 0)
                    ? activityDetailModalItem.item.momentos_detalhados
                    : (modalParsed.momentos && modalParsed.momentos.length > 0)
                    ? modalParsed.momentos
                    : [
                        activityDetailModalItem.item['Momento 1 da Atividade'] || activityDetailModalItem.item.momento_1_atividade
                          ? { title: '1º Momento da Atividade', text: activityDetailModalItem.item['Momento 1 da Atividade'] || activityDetailModalItem.item.momento_1_atividade || '' }
                          : null,
                        activityDetailModalItem.item['Momento 2 da Atividade'] || activityDetailModalItem.item.momento_2_atividade
                          ? { title: '2º Momento da Atividade', text: activityDetailModalItem.item['Momento 2 da Atividade'] || activityDetailModalItem.item.momento_2_atividade || '' }
                          : null,
                        activityDetailModalItem.item['Momento 3 da Atividade'] || activityDetailModalItem.item.momento_3_atividade
                          ? { title: '3º Momento da Atividade', text: activityDetailModalItem.item['Momento 3 da Atividade'] || activityDetailModalItem.item.momento_3_atividade || '' }
                          : null,
                      ].filter(Boolean) as ActivityMomentItem[];

                const modalHasDescOrMoments = modalMomentos.length > 0 || Boolean(modalDesc);

                return (
                  <>
                    {/* 1. Resumo */}
                    {modalResumo && (
                      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1.5">
                        <strong className="text-slate-900 block font-bold text-xs">📌 Resumo:</strong>
                        <p className="text-slate-800 leading-relaxed whitespace-pre-line text-xs">
                          {modalResumo}
                        </p>
                      </div>
                    )}

                    {/* 2. Preparação */}
                    {modalPrep && (
                      <div className="p-4 bg-amber-50/80 rounded-2xl border border-amber-200 space-y-1.5">
                        <strong className="text-amber-950 block font-bold text-xs">🛠️ Preparação:</strong>
                        <p className="text-amber-950 leading-relaxed whitespace-pre-line text-xs font-medium">
                          {modalPrep}
                        </p>
                      </div>
                    )}

                    {/* 3. Objetivo */}
                    {modalObj && (
                      <div className="p-4 bg-blue-50/70 rounded-2xl border border-blue-200 space-y-1.5">
                        <strong className="text-blue-950 block font-bold text-xs">🎯 Objetivo:</strong>
                        <p className="text-blue-950 leading-relaxed whitespace-pre-line text-xs">
                          {modalObj}
                        </p>
                      </div>
                    )}

                    {/* 4. Descrição da Atividade com os seus respectivos momentos */}
                    {modalHasDescOrMoments && (
                      <div className="p-4 bg-slate-100/90 rounded-2xl border border-slate-200 space-y-3">
                        <strong className="text-slate-900 block font-bold text-xs uppercase tracking-wider">
                          📋 Descrição da Atividade:
                        </strong>
                        {modalMomentos.length > 0 ? (
                          <div className="space-y-2.5">
                            {modalMomentos.map((m, idx) => (
                              <div key={idx} className="bg-white p-3 rounded-xl border border-slate-200 space-y-1">
                                <span className="text-[10px] font-black uppercase text-blue-700 block">
                                  {m.title}
                                </span>
                                <p className="text-slate-900 leading-relaxed whitespace-pre-line text-xs">
                                  {m.text}
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : modalDesc ? (
                          <div className="bg-white p-3 rounded-xl border border-slate-200">
                            <p className="text-slate-900 leading-relaxed whitespace-pre-line text-xs">
                              {modalDesc}
                            </p>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </>
                );
              })()}

              {/* Materiais e Recursos (oculto se já descritos no roteiro/preparação acima) */}
              {!isMaterialsDuplicate(activityDetailModalItem.item, activityDetailModalItem.moment) && activityDetailModalItem.item.Materiais && (
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <strong className="text-slate-900 font-bold block">📦 Materiais Necessários:</strong>
                  <p className="text-slate-700 leading-relaxed whitespace-pre-line">{activityDetailModalItem.item.Materiais}</p>
                </div>
              )}

              {/* Links validados e existentes nos bancos de atividades */}
              {(() => {
                const modalRawLink =
                  activityDetailModalItem.item.Links ||
                  activityDetailModalItem.item.links ||
                  (activityDetailModalItem.item as any).Link ||
                  (activityDetailModalItem.item as any).link;
                const modalValidLink = isValidExternalLink(modalRawLink) ? String(modalRawLink).trim() : '';

                if (!modalValidLink) return null;

                return (
                  <div className="p-3.5 bg-blue-50 rounded-xl border border-blue-200 flex items-center justify-between gap-2">
                    <div>
                      <strong className="text-blue-950 font-bold block">🔗 Link ou Ficha de Apoio:</strong>
                      <span className="text-blue-700 truncate block text-xs">{modalValidLink}</span>
                    </div>
                    <a
                      href={modalValidLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs flex items-center gap-1 transition shrink-0"
                    >
                      <span>Abrir</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                );
              })()}
            </div>

            {/* Footer do Modal */}
            <div className="p-4 border-t border-slate-200 flex items-center justify-between gap-3 bg-slate-50/80">
              <button
                type="button"
                onClick={() => setActivityDetailModalItem(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 transition cursor-pointer"
              >
                Fechar
              </button>
              {(() => {
                const currentFixed =
                  activityDetailModalItem.moment === 1
                    ? moment1
                    : activityDetailModalItem.moment === 2
                    ? moment2
                    : activityDetailModalItem.moment === 3
                    ? moment3
                    : moment4;
                const isFixed =
                  currentFixed &&
                  ((currentFixed.activity_id && currentFixed.activity_id === (activityDetailModalItem.item.id || activityDetailModalItem.item.ID)) ||
                    currentFixed.activity_name === (activityDetailModalItem.item.name || activityDetailModalItem.item.Nome_da_Atividade));

                if (isFixed) {
                  return (
                    <span className="px-4 py-2 rounded-xl bg-blue-100 text-blue-800 font-bold border border-blue-200 flex items-center gap-1.5 text-xs">
                      <CheckCircle2 className="w-4 h-4 text-blue-600" />
                      Atividade Fixada neste Momento
                    </span>
                  );
                }

                return (
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectActivityForMoment(activityDetailModalItem.moment, activityDetailModalItem.item);
                      setActivityDetailModalItem(null);
                    }}
                    className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold transition flex items-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>Incluir esta Atividade no Momento {activityDetailModalItem.moment}</span>
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Guest Restriction Modal */}
      <GuestRestrictedModal
        isOpen={guestModalOpen}
        onClose={() => setGuestModalOpen(false)}
        actionTitle={guestActionTitle}
        userEmail={currentUser?.email}
      />
    </div>
  );
};
