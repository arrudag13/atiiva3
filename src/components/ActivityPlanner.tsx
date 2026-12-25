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
  Target,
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
  FolderKanban,
  FileCheck,
  FileText,
  Loader2,
  Lock,
  Play,
} from 'lucide-react';
import type {
  Activity,
  ClassRoom,
  ExecutionStep,
  KnowledgeTrack,
  LessonPlan,
  MediaResourceItem,
  PedagogicalComment,
  Student,
  StudentLevel,
  User,
  ZdpPlannerPrefill,
} from '../types/index.ts';
import {
  ATIVA_COMPETENCY_TREE,
  ATIVA_LEVELS,
  ATIVA_TRACKS,
  type CompetencyNode,
} from '../data/ativaMatrix.ts';
import {
  getArticulatedCompetenciesForSkill,
} from '../data/bancoDeRecursos.ts';
import {
  adaptActivityZdpMoment3,
  dataService,
  deduceTrackFromCode,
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
import { PrintableSheetModal } from './PrintableSheetModal.tsx';
import { ActivityMediaBar } from './ActivityMediaBar.tsx';
import { PrintableLessonPlan } from './PrintableLessonPlan.tsx';
import { exportLessonPlanToGoogleSheets } from '../services/googleSheetsService.ts';

import {
  getTodayDateString,
  formatFullDateBR,
  formatDateBR,
  getWeekdayName,
  getWeekRangeForDate,
  shiftDateDays,
} from '../utils/dateUtils.ts';

interface ActivityPlannerProps {
  students: Student[];
  classes: ClassRoom[];
  currentUser?: User | null;
  preselectedSkill?: string;
  plannerPrefill?: ZdpPlannerPrefill | null;
  onConsumePrefill?: () => void;
  onActivitySaved?: (activity: Activity) => void;
  onNavigateToLessonPlans?: () => void;
  onStartClassroomMode?: (plan: LessonPlan) => void;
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
  step_by_step?: string[];
  execution_steps?: ExecutionStep[];
  media_resources?: MediaResourceItem[];
  links?: string;
  mascot?: string;
  created_by_ai?: boolean;
  used_fallback?: boolean;
  fallback_reason?: string;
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
  plannerPrefill,
  onConsumePrefill,
  onActivitySaved,
  onNavigateToLessonPlans,
  onStartClassroomMode,
}) => {
  // Modal de Restrição de Convidado
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [guestActionTitle, setGuestActionTitle] = useState('Planejador de Aula');

  // Contexto de Grupo vindo do Radar ZDP + estados dos novos motores pedagógicos
  const [activeZdpGroupContext, setActiveZdpGroupContext] = useState<{
    groupName: string;
    groupType: 'DUPLA' | 'TRIO';
    recommendedLevel: StudentLevel;
    targetSkills: string[];
    studentNames: string[];
    pedagogicalRationale?: string;
  } | null>(null);
  const prefillTargetSkillsRef = useRef<string[] | null>(null);
  const pendingAutoPickM1M2Ref = useRef<boolean>(false);
  const [isAdaptingMoment3Zdp, setIsAdaptingMoment3Zdp] = useState(false);
  const [zdpAdaptError, setZdpAdaptError] = useState<string | null>(null);
  const [moment4Checklist, setMoment4Checklist] = useState<Record<string, boolean>>({});
  const [printableModalTarget, setPrintableModalTarget] = useState<{
    activityId: string;
    activityTitle: string;
    track?: KnowledgeTrack;
    activity?: BancoDeRecursosAtividadeItem;
  } | null>(null);

  // Filtro de Tema da Trilha Descoberta (Assunto Principal)
  const [selectedDescobertaTheme, setSelectedDescobertaTheme] = useState<string>('Todos');

  // Estado de geração automática do Momento 4 com IA vinculado ao Momento 3
  const [isGeneratingM4, setIsGeneratingM4] = useState(false);
  // Metodologia pedagógica selecionada para a revisão única do Momento 4
  const [m4SelectedDynamic, setM4SelectedDynamic] = useState<'completo' | 'roda' | 'quiz' | 'escrever' | 'mapa'>('completo');

  const roleUpper = (currentUser?.role || '').toUpperCase();
  const isStudentUser = roleUpper === 'ALUNO' || roleUpper === 'STUDENT';
  const isExternalGuest = Boolean(currentUser?.isExternalGuest);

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

  // =========================================================================
  // DATA DO PLANEJAMENTO (1 Plano de Aula = 1 Dia de Planejamento)
  // Permite ao professor selecionar a data exata da aula que deseja planejar
  // =========================================================================
  const [selectedPlanningDate, setSelectedPlanningDate] = useState<string>(() => getTodayDateString());
  const [existingPlansForDate, setExistingPlansForDate] = useState<LessonPlan[]>([]);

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
  const [savingCustomActivityId, setSavingCustomActivityId] = useState<string | null>(null);
  const [savedCustomActivityIds, setSavedCustomActivityIds] = useState<Record<string, boolean>>({});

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

  // Quando os alunos selecionados mudam, atualiza as competências alvo marcadas (preservando prefill do Radar ZDP)
  useEffect(() => {
    if (prefillTargetSkillsRef.current && prefillTargetSkillsRef.current.length > 0) {
      setSelectedTargetSkillCodes(prefillTargetSkillsRef.current);
      if (availableTargetCompetencies.length > 0) {
        prefillTargetSkillsRef.current = null;
      }
      return;
    }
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

  // Consumo em 1 clique do contexto vindo do Radar ZDP ("Gerar Plano para este Grupo")
  useEffect(() => {
    if (!plannerPrefill) return;

    const canonicalTrack: KnowledgeTrack =
      plannerPrefill.requestedTrack === 'Escrita' ? 'Redação' : plannerPrefill.track;

    prefillTargetSkillsRef.current = plannerPrefill.targetSkills;
    pendingAutoPickM1M2Ref.current = true;

    setSelectedClassId(plannerPrefill.classId);
    setSelectedTrack(canonicalTrack);
    setSelectedStudentIds(plannerPrefill.studentIds);
    setSelectedTargetSkillCodes(plannerPrefill.targetSkills);
    setActiveZdpGroupContext({
      groupName: plannerPrefill.groupName,
      groupType: plannerPrefill.groupType,
      recommendedLevel: plannerPrefill.recommendedLevel,
      targetSkills: plannerPrefill.targetSkills,
      studentNames: plannerPrefill.studentNames,
      pedagogicalRationale: plannerPrefill.pedagogicalRationale,
    });
    setZdpAdaptError(null);
    setMomentPages({ 1: 1, 2: 1, 3: 1, 4: 1 });

    // Inicializa checklist de fechamento do Momento 4 para as competências-alvo do grupo
    const initialChecklist: Record<string, boolean> = {};
    plannerPrefill.targetSkills.forEach((code) => {
      initialChecklist[code] = false;
    });
    setMoment4Checklist(initialChecklist);

    const m3Ranked = plannerPrefill.initialMoment3Activity;
    const m3Duration = m3Ranked
      ? Math.min(45, Math.max(35, m3Ranked.durationMinutes || 40))
      : 40;

    setDurations({ 1: 10, 2: 15, 3: m3Duration, 4: 15 });

    if (m3Ranked) {
      const primarySkill =
        m3Ranked.primaryCompetency || plannerPrefill.targetSkills[0] || 'L1';
      const compNode = ATIVA_COMPETENCY_TREE.find((c) => c.code === primarySkill);
      const matsArr = String(m3Ranked.materials || 'Materiais manipuláveis ATIVA')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const prefilledM3Item: BancoDeRecursosAtividadeItem = {
        id: m3Ranked.id,
        ID: m3Ranked.id,
        Skil_ID: primarySkill,
        skill_code: primarySkill,
        competency_code: primarySkill,
        Competencia: primarySkill,
        competency_name: compNode?.name || primarySkill,
        Descricao_da_competencia: compNode?.description || m3Ranked.objective || primarySkill,
        Nome_da_Atividade: m3Ranked.title,
        'Nome da Atividade': m3Ranked.title,
        name: m3Ranked.title,
        title: m3Ranked.title,
        activity_name: m3Ranked.title,
        Objetivos_da_Atividade: m3Ranked.objective || `Desenvolver ${primarySkill} na ZDP.`,
        detailed_description: m3Ranked.objective || `Laboratório prático para ${primarySkill}.`,
        description: m3Ranked.objective || `Laboratório prático para ${primarySkill}.`,
        Materiais: m3Ranked.materials || 'Materiais manipuláveis concretos ATIVA',
        materials: matsArr.length > 0 ? matsArr : ['Materiais manipuláveis concretos ATIVA'],
        Duracao_sugerida: m3Duration,
        suggested_duration_minutes: m3Duration,
        duration_minutes: m3Duration,
        Links: '',
        Nivel: m3Ranked.recommendedLevel || plannerPrefill.recommendedLevel,
        required_level: m3Ranked.recommendedLevel || plannerPrefill.recommendedLevel,
        Quantidade_de_alunos: m3Ranked.groupSize || plannerPrefill.groupType,
        target_group_size: m3Ranked.groupSize || plannerPrefill.groupType,
        Momento_alocado: 3,
        Trilha: canonicalTrack,
        track: canonicalTrack,
        requiresPrintableSheet: m3Ranked.requiresPrintableSheet,
        articulated_skills:
          m3Ranked.competencies?.length > 0 ? m3Ranked.competencies : plannerPrefill.targetSkills,
        articulated_competencies: (
          m3Ranked.competencies?.length > 0 ? m3Ranked.competencies : plannerPrefill.targetSkills
        ).map((code, idx) => ({
          code,
          name: code,
          track: canonicalTrack,
          role: idx === 0 ? 'focal' : 'apoio',
        })),
      };

      handleSelectActivityForMoment(3, prefilledM3Item);
    }

    setFeedbackMessage(
      `Plano pré-configurado para "${plannerPrefill.groupName}" (${plannerPrefill.studentNames.length} estudantes · Nível ${plannerPrefill.recommendedLevel}).`
    );
    setTimeout(() => setFeedbackMessage(null), 5000);

    if (onConsumePrefill) {
      onConsumePrefill();
    }
  }, [plannerPrefill?.prefillId]);

  // Pré-carregamento do dicionário relacional de competências para discriminação imediata
  useEffect(() => {
    dataService.loadCompetencyDictionary().catch(() => {});
  }, []);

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

  // Carrega planos já existentes para a turma e data selecionadas
  useEffect(() => {
    let isMounted = true;
    async function checkExisting() {
      try {
        const plans = await api.getLessonPlans(selectedClassId);
        if (isMounted) {
          const matching = plans.filter((p) => p.date === selectedPlanningDate);
          setExistingPlansForDate(matching);
        }
      } catch (err) {
        // não bloqueante
      }
    }
    checkExisting();
    return () => {
      isMounted = false;
    };
  }, [selectedClassId, selectedPlanningDate]);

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

  // Função auxiliar para gerar a ATIVIDADE ÚNICA de Revisão e Sistematização do Momento 4 baseada no Momento 3
  const buildSingleReviewActivity = (
    m3: MomentSelection,
    track: KnowledgeTrack,
    mascot: string,
    dynamicStyle?: 'completo' | 'roda' | 'quiz' | 'escrever' | 'mapa'
  ): BancoDeRecursosAtividadeItem => {
    const m3Name = m3.activity_name || 'Atividade Prática do Laboratório';
    const m3CompName = m3.competency_name || 'Competência Trabalhada';
    const m3SkillCode = m3.skill_code || 'REV-M3';
    const m3Articulated =
      m3.articulated_competencies && m3.articulated_competencies.length > 0
        ? m3.articulated_competencies
        : [{ code: m3SkillCode, name: m3CompName, role: 'focal' as const }];
    const m3ArticulatedSkills = m3Articulated.map((c) => c.code);

    let title = `Roda de Síntese, Quiz & Portfólio: Revisando "${m3Name}"`;
    let dynamicDescription = 'Roda de conversa reflexiva, dinâmica "escrever para o outro responder", mini-quiz entre duplas e construção de mapa conceitual na lousa.';
    let momento2Texto = `Segundo momento - Dinâmica de Fixação, Quiz & "Escrever para o Outro Responder" (6 a 8 min): Organizados em duplas produtivas, cada aluno elabora em uma ficha um desafio conceitual ou mini-quiz com base em "${m3Name}" e entrega ao parceiro. O colega resolve e justifica sua linha de raciocínio. Como o professor aplica: Circula orientando os diálogos, mediando na Zona de Desenvolvimento Proximal (ZDP) e incentivando o vocabulário pedagógico correto.`;

    if (dynamicStyle === 'roda') {
      title = `Roda de Conversa Reflexiva & Portfólio: Revisando "${m3Name}"`;
      dynamicDescription = 'Roda de diálogo dialógica com perguntas disparadoras e resgate das hipóteses levantadas pelos alunos.';
      momento2Texto = `Segundo momento - Roda de Diálogo & Aprofundamento Conceitual (6 a 8 min): Em círculo, o professor lança perguntas instigantes sobre as conclusões de "${m3Name}". Os alunos debatem as divergências de estratégias e validam colaborativamente as melhores respostas. Como o professor aplica: Atua como mediador socrático, encorajando todos os estudantes a expressarem suas hipóteses.`;
    } else if (dynamicStyle === 'quiz') {
      title = `Quiz Relâmpago entre Pares & Portfólio: Revisando "${m3Name}"`;
      dynamicDescription = 'Batalha colaborativa de perguntas e respostas entre duplas com justificativa oral e escrita.';
      momento2Texto = `Segundo momento - Quiz Ativo em Duplas (6 a 8 min): Cada dupla recebe cartões de quiz para testar os conceitos fundamentais de "${m3Name}". Os alunos alternam os papéis de desafiante e respondedor, pontuando os acertos e esclarecendo dúvidas mútuas. Como o professor aplica: Monitora o engajamento e intervém com dicas conceituais pontuais quando necessário.`;
    } else if (dynamicStyle === 'escrever') {
      title = `Dinâmica "Escrever para o Outro Responder" & Portfólio: Revisando "${m3Name}"`;
      dynamicDescription = 'Elaboração de problemas autorais em cartões trocados entre colegas para resolução cruzada.';
      momento2Texto = `Segundo momento - Desafio Cruzado: Escrever para o Outro Responder (6 a 8 min): Cada estudante escreve em uma folha um problema ou questão reflexiva sobre "${m3Name}" para que o colega resolva. Em seguida, o autor analisa a resposta do amigo e valida a resolução. Como o professor aplica: Acompanha a clareza dos enunciados criados pelos alunos e media as trocas cognitivas.`;
    } else if (dynamicStyle === 'mapa') {
      title = `Mapa Conceitual Colaborativo & Portfólio: Revisando "${m3Name}"`;
      dynamicDescription = 'Estruturação gráfica de conceitos, termos-chave e procedimentos na lousa e no caderno.';
      momento2Texto = `Segundo momento - Construção Coletiva do Mapa Mental/Conceitual (6 a 8 min): Utilizando post-its coloridos e a lousa, os alunos conectam os conceitos centrais de "${m3Name}" com setas, termos de ligação e desenhos explicativos. Como o professor aplica: Organiza os tópicos na lousa junto com a turma e orienta os alunos a reproduzirem o esquema estruturado em seus cadernos.`;
    }

    const momento1Texto = `Primeiro momento - Retomada Ativa & Roda de Abertura (3 a 5 min): O professor reúne os alunos e realiza o resgate das experiências práticas vivenciadas em "${m3Name}". Como o professor aplica: Lança a pergunta disparadora reflexiva: "Quais foram nossas maiores descobertas e quais procedimentos foram mais desafiadores no laboratório?". Alunos compartilham suas percepções oralmente.`;

    const momento3Texto = `Terceiro momento - Sistematização Coletiva & Registro no Portfólio do Aluno (4 a 6 min): O professor consolida as respostas essenciais na lousa. Em seguida, cada estudante elabora seu registro autoral (síntese, resolução ou mapa) para documentar a aprendizagem. Como o professor registra: O professor valida e avalia as atividades de cada aluno trabalhadas em sala de aula, anotando a progressão na competência ${m3SkillCode} e arquivando a evidência oficial no Portfólio do Aluno.`;

    const registroPortfolioTexto = `Como Será Registrado & Registro no Portfólio do Aluno: Cada estudante elabora sua síntese autoral anexando a resposta da dinâmica. O professor acompanha individualmente, avalia a evolução na competência ${m3SkillCode} e arquiva formalmente no Portfólio do Aluno como evidência do processo de aprendizagem.`;

    const materiaisTexto = `Caderno de Portfólio do Aluno, fichas de registro autoral, cartões para dinâmica "escrever para o outro responder", post-its coloridos, canetas/lápis, lousa da sala, materiais de apoio de "${m3Name}"`;

    const actId = `m4-rev-unica-${m3.activity_id || 'active'}-${dynamicStyle || 'full'}`;

    return {
      id: actId,
      ID: actId,
      name: title,
      title: title,
      activity_name: title,
      Nome_da_Atividade: title,
      detailed_description: `Atividade única de revisão e sistematização pedagógica focada no que foi investigado em "${m3Name}". Dinâmicas aplicadas: ${dynamicDescription}. O professor conduz a mediação passo a passo e formaliza o registro individual no Portfólio do Aluno.`,
      description: `Atividade única de revisão e sistematização pedagógica focada no que foi investigado em "${m3Name}". Dinâmicas aplicadas: ${dynamicDescription}. O professor conduz a mediação passo a passo e formaliza o registro individual no Portfólio do Aluno.`,
      Objetivos_da_Atividade: `Analisar e revisar completamente os conceitos de "${m3Name}", promovendo fixação ativa entre pares (roda de conversa, quiz, escrita mútua ou mapa conceitual) e arquivando as evidências no Portfólio do Aluno.`,
      Descricao_da_competencia: `Revisão e consolidação da competência ${m3SkillCode} (${m3CompName}) com base na atividade "${m3Name}".`,
      Competencia: m3CompName,
      competency_name: m3CompName,
      skill_code: m3SkillCode,
      competency_code: m3SkillCode,
      Skil_ID: m3SkillCode,
      materials: [
        'Caderno de Portfólio do Aluno',
        'Fichas de registro autoral',
        'Cartões da dinâmica "Escrever para o outro responder" / Quiz',
        'Post-its coloridos',
        'Lousa da sala',
        'Lápis e canetas coloridas',
      ],
      Materiais: materiaisTexto,
      suggested_duration_minutes: durations[4] || 15,
      duration_minutes: durations[4] || 15,
      Duracao_sugerida: durations[4] || 15,
      required_level: 'Desbravador',
      Nivel: 'Desbravador',
      target_group_size: 'Turma inteira com partilha em duplas e registro individual no portfólio',
      Quantidade_de_alunos: 'Turma inteira com partilha em duplas e registro individual no portfólio',
      Momento_alocado: 4,
      track,
      Trilha: track,
      Mascote: mascot,
      Links: '',
      articulated_skills: m3ArticulatedSkills,
      articulated_competencies: m3Articulated,
      Resumo: `Revisão e sistematização focada em "${m3Name}". Consolida o aprendizado prático por meio de metodologias ativas e orienta o registro avaliativo no Portfólio de cada aluno.`,
      resumo: `Revisão e sistematização focada em "${m3Name}". Consolida o aprendizado prático por meio de metodologias ativas e orienta o registro avaliativo no Portfólio de cada aluno.`,
      Preparação: `Disponibilizar os Cadernos e Fichas de Portfólio de cada estudante, preparar cartões/folhas de registro para a dinâmica e reservar espaço na lousa para o fechamento coletivo sobre "${m3Name}".`,
      preparacao: `Disponibilizar os Cadernos e Fichas de Portfólio de cada estudante, preparar cartões/folhas de registro para a dinâmica e reservar espaço na lousa para o fechamento coletivo sobre "${m3Name}".`,
      'Descrição da Atividade': `Atividade estruturada de revisão e sistematização pedagógica focada no que foi investigado em "${m3Name}". O professor conduz a mediação em 3 momentos claros (Retomada em Roda, Fixação Ativa e Sistematização com Portfólio).`,
      descricao_atividade: `Atividade estruturada de revisão e sistematização pedagógica focada no que foi investigado em "${m3Name}". O professor conduz a mediação em 3 momentos claros (Retomada em Roda, Fixação Ativa e Sistematização com Portfólio).`,
      'Momento 1 da Atividade': momento1Texto,
      momento_1_atividade: momento1Texto,
      'Momento 2 da Atividade': momento2Texto,
      momento_2_atividade: momento2Texto,
      'Momento 3 da Atividade': momento3Texto,
      momento_3_atividade: momento3Texto,
      momentos_detalhados: [
        { title: 'Etapa 1 - Retomada Ativa & Roda de Conversa', text: momento1Texto },
        { title: 'Etapa 2 - Dinâmica de Fixação e Memorização', text: momento2Texto },
        { title: 'Etapa 3 - Sistematização Coletiva & Portfólio', text: momento3Texto },
      ],
      execution_steps: [
        { stepNumber: 1, title: 'Etapa 1 - Retomada Ativa & Roda de Conversa', durationMinutes: 4, instruction: momento1Texto },
        { stepNumber: 2, title: 'Etapa 2 - Dinâmica de Fixação e Memorização', durationMinutes: 7, instruction: momento2Texto },
        { stepNumber: 3, title: 'Etapa 3 - Sistematização Coletiva & Portfólio', durationMinutes: 4, instruction: momento3Texto },
      ],
      registro_portfolio: registroPortfolioTexto,
      Registro_no_Portfolio: registroPortfolioTexto,
      Scaffolding: `Apoio pedagógico com pistas visuais estruturadas e perguntas mediadoras para estudantes que sentiram dificuldade na atividade "${m3Name}".`,
      scaffolding: `Apoio pedagógico com pistas visuais estruturadas e perguntas mediadoras para estudantes que sentiram dificuldade na atividade "${m3Name}".`,
      Challenge: `Desafio metacognitivo para alunos que dominam o tema: formular nova questão inédita ou criar uma analogia prática sobre "${m3Name}".`,
      challenge: `Desafio metacognitivo para alunos que dominam o tema: formular nova questão inédita ou criar uma analogia prática sobre "${m3Name}".`,
      created_by_ai: false,
      usedFallback: true,
      fallbackReason: 'Modelo local estruturado de revisão',
    };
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
          classId: selectedClassId,
          studentIds: selectedStudentIds,
          studentCount: selectedStudentIds.length,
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
  }, [selectedTrack, selectedDescobertaTheme, selectedClassId, selectedStudentIds, selectedTargetSkillCodes, momentPages[3], momentSearchQueries[3], aiGeneratedByMoment[3]]);

  // Carregamento Assíncrono - Momento 4: Atividade Única de Revisão e Sistematização (Portfólio)
  // Regra Estrita: Gera e fixa UMA ÚNICA atividade de revisão e sistematização rigorosamente de acordo com o Momento 3
  useEffect(() => {
    let isCancelled = false;

    async function loadMoment4() {
      if (!moment3) {
        setMomentActivities((p) => ({ ...p, 4: [] }));
        setMomentTotals((p) => ({ ...p, 4: 0 }));
        setMomentTotalPages((p) => ({ ...p, 4: 1 }));
        setMoment4(null);
        return;
      }

      // Se já temos a atividade de revisão gerada para este moment3 atual, sincroniza
      if (
        moment4 &&
        ((moment3.activity_name && moment4.activity_name?.includes(moment3.activity_name)) ||
          (moment3.activity_name && moment4.competency_name?.includes(moment3.activity_name)) ||
          (moment3.activity_id && moment4.raw_activity?.id?.includes(moment3.activity_id)))
      ) {
        const item = moment4.raw_activity || buildSingleReviewActivity(moment3, selectedTrack, trackMascot, m4SelectedDynamic);
        setMomentActivities((p) => ({ ...p, 4: [item] }));
        setMomentTotals((p) => ({ ...p, 4: 1 }));
        setMomentTotalPages((p) => ({ ...p, 4: 1 }));
        return;
      }

      // Caso contrário, gera a atividade única de revisão com IA analisando o Momento 3
      triggerAutoGenerateMomento4(moment3, m4SelectedDynamic);
    }

    loadMoment4();
    return () => { isCancelled = true; };
  }, [moment3?.activity_id, moment3?.activity_name, selectedTrack, trackMascot]);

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
  const triggerAutoGenerateMomento4 = async (
    m3: MomentSelection,
    dynamicStyle?: 'completo' | 'roda' | 'quiz' | 'escrever' | 'mapa'
  ) => {
    setIsGeneratingM4(true);
    try {
      let customPrompt = '';
      if (dynamicStyle === 'roda') {
        customPrompt = 'Privilegiar Roda de Conversa reflexiva dialógica com perguntas disparadoras e resgate oral das hipóteses levantadas pelos alunos no Momento 3.';
      } else if (dynamicStyle === 'quiz') {
        customPrompt = 'Privilegiar Quiz ativo entre duplas com formulação de perguntas desafiadoras e resposta justificada entre os pares sobre os conceitos do Momento 3.';
      } else if (dynamicStyle === 'escrever') {
        customPrompt = 'Privilegiar dinâmica "Escrever para o outro responder" onde cada aluno escreve um desafio e entrega ao colega da dupla para resolver e argumentar sobre o Momento 3.';
      } else if (dynamicStyle === 'mapa') {
        customPrompt = 'Privilegiar Mapa Mental ou Conceitual colaborativo na lousa e no caderno individual sintetizando os pontos-chave e procedimentos do Momento 3.';
      }

      const effectiveStudentIds =
        selectedStudentIds.length > 0 ? selectedStudentIds : classStudents.map((s) => s.id);
      const selectedLevels = effectiveStudentIds
        .map((id) => students.find((s) => s.id === id)?.current_level)
        .filter(Boolean) as StudentLevel[];
      const targetSkillsToUse =
        selectedTargetSkillCodes.length > 0
          ? selectedTargetSkillCodes
          : m3.skill_code
          ? [m3.skill_code]
          : ['REV-M3'];

      const generated = await dataService.generateAiActivity({
        moment: 4,
        track: m3.track || selectedTrack,
        skill_code: m3.skill_code || targetSkillsToUse[0] || 'REV-M3',
        target_skills: targetSkillsToUse,
        class_id: selectedClassId,
        student_ids: effectiveStudentIds,
        student_levels: selectedLevels,
        remaining_time: durations[4] || 15,
        moment3_activity: { ...m3, ...(m3.raw_activity || {}) },
        custom_prompt: customPrompt,
      });

      // Se por algum motivo o gerador não trouxe a atividade enriquecida, usamos o builder estruturado honesto (created_by_ai: false)
      const enrichedItem = generated?.['Nome da Atividade'] || generated?.Nome_da_Atividade
        ? generated
        : buildSingleReviewActivity(m3, selectedTrack, trackMascot, dynamicStyle);

      setAiGeneratedByMoment((prev) => ({
        ...prev,
        [4]: [enrichedItem],
      }));
      setMomentActivities((prev) => ({
        ...prev,
        [4]: [enrichedItem],
      }));
      setMomentTotals((prev) => ({ ...prev, 4: 1 }));
      setMomentTotalPages((prev) => ({ ...prev, 4: 1 }));

      // Já seleciona e fixa automaticamente a revisão no Momento 4 sem duplicar etapas na descrição
      const duration = enrichedItem.suggested_duration_minutes || durations[4] || 15;
      const mats = Array.isArray(enrichedItem.materials)
        ? enrichedItem.materials
        : [enrichedItem.Materiais || 'Caderno de Portfólio, Post-its, Lousa'];
      const m4Steps: ExecutionStep[] =
        enrichedItem.execution_steps && enrichedItem.execution_steps.length > 0
          ? enrichedItem.execution_steps
          : (enrichedItem.momentos_detalhados || []).map((m, idx) => ({
              stepNumber: idx + 1,
              title: m.title.replace(/momento/gi, 'Etapa'),
              instruction: m.text,
            }));
      const cleanM4Description =
        enrichedItem.Resumo ||
        enrichedItem.resumo ||
        enrichedItem.Objetivo ||
        enrichedItem.objetivo ||
        enrichedItem.description ||
        `Revisão e sistematização pedagógica contextualizada para "${m3.activity_name}".`;

      const isGenuineAi = Boolean(enrichedItem.created_by_ai && !enrichedItem.usedFallback);
      const m4Selection: MomentSelection = {
        activity_id: enrichedItem.id || enrichedItem.ID,
        activity_name: enrichedItem.name || enrichedItem.Nome_da_Atividade,
        duration,
        description: cleanM4Description,
        materials: mats,
        target_group_size: enrichedItem.target_group_size || enrichedItem.Quantidade_de_alunos || 'Turma inteira com partilha em duplas e registro individual no portfólio',
        skill_code: enrichedItem.skill_code || m3.skill_code || 'REV-M3',
        competency_name: enrichedItem.competency_name || `Revisão de ${m3.activity_name}`,
        track: m3.track || selectedTrack,
        scaffolding: enrichedItem.scaffolding || enrichedItem.Scaffolding,
        challenge: enrichedItem.challenge || enrichedItem.Challenge,
        mascot: enrichedItem.Mascote || trackMascot,
        created_by_ai: isGenuineAi,
        used_fallback: Boolean(enrichedItem.usedFallback),
        fallback_reason: enrichedItem.fallbackReason,
        execution_steps: m4Steps,
        step_by_step: m4Steps.length > 0 ? m4Steps.map((st) => `${st.title}: ${st.instruction}`) : undefined,
        media_resources: enrichedItem.mediaResources,
        links: enrichedItem.Links || enrichedItem.links,
        articulated_competencies: enrichedItem.articulated_competencies,
        raw_activity: enrichedItem,
      };
      setMoment4(m4Selection);
      setFeedbackMessage(
        isGenuineAi
          ? `Atividade única de revisão gerada com IA Gemini 2.5 para "${m3.activity_name}"!`
          : `Revisão estruturada vinculada a "${m3.activity_name}" (modelo local — ${enrichedItem.fallbackReason || 'sem chave IA'}).`
      );
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err) {
      console.error('Erro na auto-geração do Momento 4 com IA:', err);
      // Fallback garantido localmente com transparência (created_by_ai: false, used_fallback: true)
      const fallbackItem = buildSingleReviewActivity(m3, selectedTrack, trackMascot, dynamicStyle);
      setMomentActivities((prev) => ({ ...prev, 4: [fallbackItem] }));
      setMomentTotals((prev) => ({ ...prev, 4: 1 }));
      setMomentTotalPages((prev) => ({ ...prev, 4: 1 }));
      setMoment4({
        activity_id: fallbackItem.id,
        activity_name: fallbackItem.name,
        duration: durations[4] || 15,
        description: fallbackItem.Resumo || fallbackItem.description,
        materials: fallbackItem.materials,
        target_group_size: fallbackItem.target_group_size,
        skill_code: fallbackItem.skill_code,
        competency_name: fallbackItem.competency_name,
        track: m3.track || selectedTrack,
        scaffolding: fallbackItem.scaffolding,
        challenge: fallbackItem.challenge,
        mascot: trackMascot,
        created_by_ai: false,
        used_fallback: true,
        fallback_reason: 'Falha na conexão com IA',
        execution_steps: fallbackItem.execution_steps,
        step_by_step: fallbackItem.execution_steps?.map((st) => `${st.title}: ${st.instruction}`),
        articulated_competencies: fallbackItem.articulated_competencies,
        raw_activity: fallbackItem,
      });
    } finally {
      setIsGeneratingM4(false);
    }
  };

  // Salvar atividade criada por IA no Acervo Customizado da Escola
  const handleSaveToSchoolCollection = async (
    act: BancoDeRecursosAtividadeItem,
    moment: 1 | 2 | 3 | 4
  ) => {
    if (isExternalGuest) {
      setGuestActionTitle('Salvar Atividade no Acervo da Escola');
      setGuestModalOpen(true);
      return;
    }
    const actId = String(act.id || act.ID || `custom-${Date.now()}`);
    if (savedCustomActivityIds[actId] || savingCustomActivityId === actId) return;

    setSavingCustomActivityId(actId);
    try {
      const steps: ExecutionStep[] =
        act.execution_steps && act.execution_steps.length > 0
          ? act.execution_steps
          : (act.momentos_detalhados || []).map((m, idx) => ({
              stepNumber: idx + 1,
              title: m.title,
              instruction: m.text,
            }));

      const primaryComp =
        act.skill_code ||
        act.Skil_ID ||
        selectedTargetSkillCodes[0] ||
        (act.competencies && act.competencies[0]) ||
        'H1';

      await dataService.saveCustomSchoolActivity({
        id: actId,
        title: String(act.name || act.Nome_da_Atividade || act['Nome da Atividade'] || 'Atividade ATIVA'),
        track: (act.track || selectedTrack) as KnowledgeTrack,
        skill_code: primaryComp,
        skill_name: act.Descricao_da_competencia || act.competency_name || primaryComp,
        required_level: (act.required_level || act.Nivel || 'Desbravador') as StudentLevel,
        duration_minutes: act.suggested_duration_minutes || act.Duracao_sugerida || durations[moment] || 15,
        target_group_size: String(act.target_group_size || act.Quantidade_de_alunos || 'Pequenos grupos'),
        description: act.Resumo || act.resumo || act.Objetivo || act.objetivo || act.description || '',
        materials: Array.isArray(act.materials) ? act.materials.join(', ') : String(act.Materiais || ''),
        execution_steps: steps,
        scaffolding: act.scaffolding || act.Scaffolding,
        challenge: act.challenge || act.Challenge,
        links: act.Links || act.links,
        media_resources: act.mediaResources,
        created_by_ai: Boolean(act.created_by_ai && !act.usedFallback),
      });

      setSavedCustomActivityIds((prev) => ({ ...prev, [actId]: true }));
      setFeedbackMessage(`Atividade "${act.name || act.Nome_da_Atividade}" salva no Acervo da Escola!`);
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err: any) {
      alert(err?.message || 'Erro ao salvar atividade no acervo da escola.');
    } finally {
      setSavingCustomActivityId(null);
    }
  };

  // Selecionar / Fixar atividade em um momento da aula (SEM DUPLICAR ETAPAS NA DESCRIÇÃO)
  const handleSelectActivityForMoment = (
    moment: 1 | 2 | 3 | 4,
    act: BancoDeRecursosAtividadeItem
  ) => {
    const duration = act.suggested_duration_minutes || act.Duracao_sugerida || durations[moment] || 15;
    const mats = Array.isArray(act.materials)
      ? act.materials
      : [act.Materiais || act['Preparação prévia'] || 'Materiais concretos ATIVA'];

    // Sincroniza a duração do momento com a atividade selecionada
    setDurations((prev) => ({ ...prev, [moment]: duration }));

    // Extrair etapas de execução padronizadas ("Etapa 1 / Etapa 2 / Etapa 3") sem colar o bloco todo em description
    let actMomentos: ActivityMomentItem[] = [];
    if (act.momentos_detalhados && act.momentos_detalhados.length > 0) {
      actMomentos = act.momentos_detalhados;
    } else {
      const d1 = act['Momento 1 da Atividade'] || act.momento_1_atividade || act['RECEPÇÃO E CONEXÃO NA PORTA'] || act.m1;
      const d2 = act['Momento 2 da Atividade'] || act.momento_2_atividade || act['CHAMADA CRIATIVA'] || act.m2;
      const d3 = act['Momento 3 da Atividade'] || act.momento_3_atividade || act['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] || act.m3;
      if (d1 || d2 || d3) {
        if (d1) {
          const match = String(d1).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
          actMomentos.push({
            title: match ? match[1].trim() : (act['RECEPÇÃO E CONEXÃO NA PORTA'] ? 'Etapa 1 — Recepção e Conexão na Porta' : 'Etapa 1 da Atividade'),
            text: match ? match[2].trim() : String(d1).trim(),
          });
        }
        if (d2) {
          const match = String(d2).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
          actMomentos.push({
            title: match ? match[1].trim() : (act['CHAMADA CRIATIVA'] ? 'Etapa 2 — Chamada Criativa' : 'Etapa 2 da Atividade'),
            text: match ? match[2].trim() : String(d2).trim(),
          });
        }
        if (d3) {
          const match = String(d3).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
          actMomentos.push({
            title: match ? match[1].trim() : (act['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] ? 'Etapa 3 — Roteiro de Mindfulness' : 'Etapa 3 da Atividade'),
            text: match ? match[2].trim() : String(d3).trim(),
          });
        }
      }
    }

    const executionSteps: ExecutionStep[] =
      act.execution_steps && act.execution_steps.length > 0
        ? act.execution_steps
        : actMomentos.map((m, idx) => ({
            stepNumber: idx + 1,
            title: m.title,
            instruction: m.text,
          }));

    // description recebe APENAS o resumo/objetivo limpo, sem repetir o step_by_step
    let cleanDescription = (
      act.Resumo ||
      act.resumo ||
      act.Objetivo ||
      act.objetivo ||
      act['Descrição da Atividade'] ||
      act.descricao_atividade ||
      act.description ||
      ''
    ).trim();

    if (
      executionSteps.length > 0 &&
      cleanDescription.includes(executionSteps[0].instruction.slice(0, 30))
    ) {
      cleanDescription = (act.Resumo || act.resumo || act.Objetivo || act.objetivo || '').trim();
    }

    if (!cleanDescription) {
      cleanDescription = `Atividade prática de ${act.track || selectedTrack} estruturada em ${executionSteps.length || 3} etapas.`;
    }

    const stepByStep =
      executionSteps.length > 0
        ? executionSteps.map((st) => `${st.title}: ${st.instruction}`)
        : undefined;

    const isGenuineAi = Boolean(act.created_by_ai && !act.usedFallback);

    const selection: MomentSelection = {
      activity_id: act.id || act.ID,
      activity_name: act.name || act.Nome_da_Atividade || act['Nome da Atividade'] || 'Atividade ZDP',
      duration,
      description: cleanDescription,
      materials: mats,
      target_group_size:
        act.target_group_size ||
        act.Quantidade_de_alunos ||
        (act as any)['Quantidade de alunos'] ||
        (moment === 1 ? 'Turma inteira' : 'Pequenos grupos'),
      skill_code: act.Competencia || act.competency_code || act.skill_code || act.Skil_ID,
      competency_name: act.Descricao_da_competencia || act.competency_name || act.Competencia,
      track: act.track,
      scaffolding: act.scaffolding || act.Scaffolding,
      challenge: act.challenge || act.Challenge,
      mascot: act.Mascote || trackMascot,
      created_by_ai: isGenuineAi,
      used_fallback: Boolean(act.usedFallback),
      fallback_reason: act.fallbackReason,
      articulated_competencies: act.articulated_competencies,
      execution_steps: executionSteps,
      media_resources: act.mediaResources || (act as any).media_resources,
      links: act.Links || act.links,
      raw_activity: {
        ...act,
        momentos_detalhados: actMomentos.length > 0 ? actMomentos : act.momentos_detalhados,
        execution_steps: executionSteps,
        detailed_description: cleanDescription,
        descricao_atividade: cleanDescription,
      },
      step_by_step: stepByStep,
    };

    if (moment === 1) setMoment1(selection);
    if (moment === 2) setMoment2(selection);
    if (moment === 3) {
      setMoment3(selection);
      setZdpAdaptError(null);
      // Requisito: O momento 4 deve ser criado levando sempre em consideração a atividade escolhida no momento 3 e os alunos selecionados
      triggerAutoGenerateMomento4(selection, m4SelectedDynamic);
    }
    if (moment === 4) setMoment4(selection);

    setFeedbackMessage(`Atividade "${selection.activity_name}" fixada no Momento ${moment}!`);
    setTimeout(() => setFeedbackMessage(null), 3500);
  };

  // Auto-seleção em 1 clique para Momento 1 (10 min) e Momento 2 (15 min) quando vindo do Radar ZDP
  useEffect(() => {
    if (!pendingAutoPickM1M2Ref.current) return;
    const m1List = momentActivities[1] || [];
    const m2List = momentActivities[2] || [];

    if (!moment1 && m1List.length > 0) {
      handleSelectActivityForMoment(1, {
        ...m1List[0],
        suggested_duration_minutes: 10,
        Duracao_sugerida: 10,
        duration_minutes: 10,
      });
    }
    if (!moment2 && m2List.length > 0) {
      handleSelectActivityForMoment(2, {
        ...m2List[0],
        suggested_duration_minutes: 15,
        Duracao_sugerida: 15,
        duration_minutes: 15,
      });
    }
    if ((moment1 || m1List.length > 0) && (moment2 || m2List.length > 0)) {
      pendingAutoPickM1M2Ref.current = false;
    }
  }, [momentActivities[1], momentActivities[2]]);

  const isPrintableItem = (act?: Partial<BancoDeRecursosAtividadeItem> | null): boolean => {
    if (!act) return false;
    if (typeof act.requiresPrintableSheet === 'boolean') {
      return act.requiresPrintableSheet;
    }
    const hay = [
      act.name,
      act.Nome_da_Atividade,
      act['Nome da Atividade'],
      act.Objetivos_da_Atividade,
      act.detailed_description,
      act.Materiais,
    ]
      .filter(Boolean)
      .join(' ');
    return /\b(?:pdf|imprima|anexos?|cartelas?|ca[çc]a[\s-]?palavras?)\b/i.test(hay);
  };

  // 1-clique: Trocar acolhimento no Momento 1 preservando 10 min e chaves originais
  const handleCycleMoment1Acolhimento = () => {
    const list = momentActivities[1] || [];
    if (list.length === 0) return;
    const currentIdx = moment1?.activity_id
      ? list.findIndex((a) => (a.id || a.ID) === moment1.activity_id)
      : -1;
    const nextItem = list[(currentIdx + 1) % list.length];
    handleSelectActivityForMoment(1, {
      ...nextItem,
      suggested_duration_minutes: 10,
      Duracao_sugerida: 10,
      duration_minutes: 10,
    });
  };

  // 1-clique: Sugerir / trocar micro-atividade do Momento 2 (15 min)
  const handleCycleMoment2MicroActivity = () => {
    const list = momentActivities[2] || [];
    if (list.length === 0) return;
    const currentIdx = moment2?.activity_id
      ? list.findIndex((a) => (a.id || a.ID) === moment2.activity_id)
      : -1;
    const nextItem = list[(currentIdx + 1) % list.length];
    handleSelectActivityForMoment(2, {
      ...nextItem,
      suggested_duration_minutes: 15,
      Duracao_sugerida: 15,
      duration_minutes: 15,
    });
  };

  // Momento 3: Chamar POST /api/ai/zdp-adapt para preencher Scaffolding e Desafio editáveis
  const handleAdaptMoment3Zdp = async () => {
    if (!moment3) return;
    if (isExternalGuest) {
      setGuestActionTitle('Adaptação ZDP (Scaffolding e Desafio com IA)');
      setGuestModalOpen(true);
      return;
    }

    setIsAdaptingMoment3Zdp(true);
    setZdpAdaptError(null);

    try {
      const selectedStudentsList = students.filter((s) => selectedStudentIds.includes(s.id));
      const studentLevel: StudentLevel =
        activeZdpGroupContext?.recommendedLevel ||
        selectedStudentsList[0]?.current_level ||
        moment3.raw_activity?.required_level ||
        'Desbravador';
      const levelMeta = ATIVA_LEVELS.find((l) => l.name === studentLevel);
      const ageRange = levelMeta?.ageRange || '6 a 10 anos';
      const targetSkills =
        selectedTargetSkillCodes.length > 0
          ? selectedTargetSkillCodes
          : moment3.skill_code
          ? [moment3.skill_code]
          : ['L1'];
      const groupSize =
        activeZdpGroupContext?.groupType === 'DUPLA'
          ? 'DUPLA'
          : moment3.target_group_size || 'PEQUENOS_GRUPOS';

      const result = await adaptActivityZdpMoment3({
        activityId: moment3.activity_id || 'act-moment-3',
        targetSkills,
        studentLevel,
        groupSize,
        ageRange,
      });

      setMoment3((prev) =>
        prev
          ? {
              ...prev,
              scaffolding: result.scaffolding,
              challenge: result.challenge,
            }
          : prev
      );
      setFeedbackMessage('Scaffolding e Desafio ZDP adaptados com IA para este grupo!');
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err: any) {
      setZdpAdaptError(err?.message || 'Erro ao adaptar atividade com IA.');
    } finally {
      setIsAdaptingMoment3Zdp(false);
    }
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
      const effectiveStudentIds =
        selectedStudentIds.length > 0 ? selectedStudentIds : classStudents.map((s) => s.id);
      const skillToUse = selectedTargetSkillCodes[0] || 'H1';
      const selectedLevels = effectiveStudentIds
        .map((id) => students.find((s) => s.id === id)?.current_level)
        .filter(Boolean) as StudentLevel[];

      const normalizedItem = await dataService.generateAiActivity({
        moment: aiModalMoment,
        track: selectedTrack,
        skill_code: skillToUse,
        target_skills: selectedTargetSkillCodes.length > 0 ? selectedTargetSkillCodes : [skillToUse],
        class_id: selectedClassId,
        student_ids: effectiveStudentIds,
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

    const weekRange = getWeekRangeForDate(selectedPlanningDate);
    const dateFormatted = formatDateBR(selectedPlanningDate);

    const planPayload: Partial<LessonPlan> = {
      title: `Plano ZDP (${dateFormatted}): ${moment3?.activity_name || moment2?.activity_name || 'Aula Integrada ATIVA'}`,
      class_id: selectedClass?.id || 'class-1',
      class_name: selectedClass?.name || 'Turma 101 - Desbravadores',
      teacher_id: currentUser?.id || 'teacher-1',
      teacher_name: currentUser?.name || 'Educador ATIVA',
      date: selectedPlanningDate,
      week_range: weekRange,
      target_student_ids: selectedStudentIds,
      target_student_names: targetStudentNames,
      primary_track: selectedTrack,
      target_skills: selectedTargetSkillCodes.length > 0 ? selectedTargetSkillCodes : ['H1'],
      total_duration_minutes: totalAllocatedMinutes,
      moments: {
        moment1: {
          moment: 1,
          moment_name: 'Momento 1 - Acolhimento e Engajamento (Recepcionar os alunos)',
          activity_id: moment1?.activity_id,
          activity_name: moment1?.activity_name || 'Acolhida e Roda de Recepção',
          duration_minutes: m1Duration,
          materials: moment1?.materials || ['Cartões ilustrados de boas-vindas', 'Painel das Emoções'],
          description: moment1?.description || 'Acolhimento individualizado dos estudantes na entrada da sala de aula com clima seguro e afetuoso. Organização das estações em círculo/ilhas pedagógicas e apresentação do roteiro dos 4 Momentos da Metodologia ATIVA.',
          step_by_step: moment1?.step_by_step || [
            'Etapa 1: Recepcionar cada estudante calorosamente na entrada da sala com escuta ativa.',
            'Etapa 2: Apresentar a proposta do dia e alinhar expectativas de forma dialógica.',
            'Etapa 3: Realizar dinâmica disparadora para conectar os estudantes à temática central.'
          ],
          execution_steps: moment1?.execution_steps,
          media_resources: moment1?.media_resources,
          links: moment1?.links,
          created_by_ai: moment1?.created_by_ai,
          used_fallback: moment1?.used_fallback,
        },
        moment2: {
          moment: 2,
          moment_name: 'Momento 2 - Habilidades para a Vida (Trabalhar atividades socioemocionais)',
          activity_id: moment2?.activity_id,
          activity_name: moment2?.activity_name || 'Dinâmica Socioemocional e Empatia',
          skill_code: moment2?.skill_code || 'H1',
          track: 'Habilidades para a Vida',
          duration_minutes: m2Duration,
          materials: moment2?.materials || ['Mascote Garu / Guima', 'Cartões de Dilemas de Convivência'],
          description: moment2?.description || 'Desenvolvimento intencional de competências socioemocionais (autorregulação, cooperação, comunicação empática e escuta ativa) com dinâmicas mediadas pelo mascote ATIVA.',
          step_by_step: moment2?.step_by_step || [
            'Etapa 1: Apresentar o dilema ou conto disparador trazido pelo mascote.',
            'Etapa 2: Estimular a escuta ativa e o debate empático em pequenos grupos ou duplas.',
            'Etapa 3: Sistematizar atitudes colaborativas para o convívio saudável na sala de aula.'
          ],
          execution_steps: moment2?.execution_steps,
          media_resources: moment2?.media_resources,
          links: moment2?.links,
          created_by_ai: moment2?.created_by_ai,
          used_fallback: moment2?.used_fallback,
        },
        moment3: {
          moment: 3,
          moment_name: 'Momento 3 - Laboratório (Trabalha as demais competências focais)',
          activity_id: moment3?.activity_id,
          activity_name: moment3?.activity_name || 'Laboratório Prático e Concreto na ZDP',
          skill_code: moment3?.skill_code || selectedTargetSkillCodes[0] || 'L2',
          track: selectedTrack,
          duration_minutes: m3Duration,
          materials: moment3?.materials || ['Materiais manipulativos concretos', 'Fichas investigativas'],
          description: moment3?.description || 'Investigação prática e cooperativa na Zona de Desenvolvimento Proximal (ZDP). Os estudantes manipulam materiais concretos e exercitam as competências focais com mediação docente direta e diferenciada.',
          scaffolding: moment3?.scaffolding || 'Fornecer pistas visuais passo a passo e mediação orientada para consolidação conceitual na ZDP.',
          challenge: moment3?.challenge || 'Propor uma variação investigativa ampliada com maior complexidade de resolução para avanço cognitivo.',
          step_by_step: moment3?.step_by_step || [
            'Etapa 1: Distribuir os materiais concretos para as duplas ou equipes heterogêneas.',
            'Etapa 2: Acompanhar e mediar a investigação na ZDP com base nos níveis de aprendizagem.',
            'Etapa 3: Registrar avanços conceituais e orientar a resolução colaborativa das tarefas.'
          ],
          execution_steps: moment3?.execution_steps,
          media_resources: moment3?.media_resources,
          links: moment3?.links,
          created_by_ai: moment3?.created_by_ai,
          used_fallback: moment3?.used_fallback,
          requires_printable_sheet: Boolean(moment3?.raw_activity?.requiresPrintableSheet),
        },
        moment4: {
          moment: 4,
          moment_name: 'Momento 4 - Revisão e Sistematização (Memorizar e registrar no portfólio)',
          activity_id: moment4?.activity_id,
          activity_name: moment4?.activity_name || 'Síntese Coletiva e Registro no Portfólio',
          duration_minutes: m4Duration,
          materials: moment4?.materials || ['Diário de Bordo', 'Portfólio Autêntico', 'Câmera/tablet'],
          description: moment4?.description || 'Fechamento pedagógico estruturado para consolidação dos aprendizados do dia, autoavaliação formativa e registro autoral fotográfico no portfólio/diário de bordo dos estudantes.',
          step_by_step: moment4?.step_by_step || [
            'Etapa 1: Compartilhar em plenária as principais produções e descobertas do laboratório.',
            'Etapa 2: Sistematizar os conceitos no quadro de forma dialógica com a turma.',
            'Etapa 3: Registrar a produção individual/coletiva no Diário de Bordo e fotografar para o portfólio.'
          ],
          execution_steps: moment4?.execution_steps,
          media_resources: moment4?.media_resources,
          links: moment4?.links,
          created_by_ai: moment4?.created_by_ai,
          used_fallback: moment4?.used_fallback,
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
      const result = await exportLessonPlanToGoogleSheets(
        createdLessonPlan,
        undefined,
        currentUser?.email
      );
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

  // Renderizador de Múltiplas Competências por Atividade (Diferenciação da Instrução Pedagógica & Discriminação da Habilidade)
  const renderCompetenciesBadges = (
    competencies?: ArticulatedCompetency[],
    primaryCode?: string,
    primaryName?: string,
    primaryDesc?: string,
    activityTrack?: string
  ) => {
    const isSalesforceId = (val?: string) => Boolean(val && /^a1[yz][0-9a-zA-Z]{10,20}$/i.test(val));

    // Resolve o código limpo e genuíno da competência (ex: H22, MA75, L128, EF01LP01)
    let fallbackCode = primaryCode && !isSalesforceId(primaryCode) ? primaryCode.trim() : '';
    if (!fallbackCode && primaryName && !isSalesforceId(primaryName)) {
      if (/^[A-Za-z]{1,4}\d{1,4}[A-Za-z0-9]*$/.test(primaryName.trim())) {
        fallbackCode = primaryName.trim();
      }
    }

    const list: ArticulatedCompetency[] =
      competencies && competencies.length > 0
        ? competencies.map((c) => ({
            ...c,
            code: isSalesforceId(c.code) && fallbackCode ? fallbackCode : c.code,
          }))
        : fallbackCode || primaryName || primaryDesc
        ? [
            {
              code: fallbackCode || 'COMP',
              name: primaryDesc || primaryName || 'Competência Focal',
              description: primaryDesc,
              role: 'focal' as const,
              differentiation_note: 'Foco central da intervenção pedagógica direta',
            },
          ]
        : [];

    if (list.length === 0 && !fallbackCode && !primaryDesc) return null;

    // Identifica a competência focal trabalhada na respectiva atividade
    const focalItem = list.find((c) => c.role === 'focal') || list[0] || {
      code: fallbackCode || 'COMP',
      name: primaryDesc || primaryName || 'Competência Focal',
      description: primaryDesc,
      role: 'focal' as const,
      differentiation_note: 'Foco central da intervenção pedagógica direta',
    };

    const focalCode = focalItem.code !== 'COMP' ? focalItem.code : fallbackCode || 'COMP';
    const dictFocal = dataService.getCompetencySync(focalCode);
    const treeFocal = ATIVA_COMPETENCY_TREE.find(
      (n) =>
        n.code.toLowerCase() === focalCode.toLowerCase() ||
        (fallbackCode && n.code.toLowerCase() === fallbackCode.toLowerCase())
    );

    // Extrai o título e a discriminação textual completa da habilidade trabalhada
    let focalTitle = treeFocal?.name || dictFocal?.name || '';
    let focalDesc =
      primaryDesc ||
      focalItem.description ||
      dictFocal?.description ||
      treeFocal?.description ||
      focalItem.name ||
      '';

    // Limpa código duplicado do início do título ou da descrição (ex: "H22 - ...")
    if (focalCode && focalCode !== 'COMP') {
      const prefixRegex = new RegExp(`^${focalCode}\\s*[-–—:]\\s*`, 'i');
      if (focalTitle) focalTitle = focalTitle.replace(prefixRegex, '').trim();
      if (focalDesc) focalDesc = focalDesc.replace(prefixRegex, '').trim();
    }

    // Se o título ficou idêntico à descrição, limpa o título para evitar redundância
    if (focalTitle && focalDesc && focalTitle.toLowerCase() === focalDesc.toLowerCase()) {
      focalTitle = '';
    }

    // Trilha curricular contextualizada
    const trackName =
      activityTrack ||
      focalItem.track ||
      dictFocal?.track ||
      treeFocal?.track ||
      (focalCode !== 'COMP' ? deduceTrackFromCode(focalCode) : '');

    // Competências de apoio e desafio articuladas (ZDP)
    const secondaryList = list.filter((c) => c !== focalItem && c.code !== focalCode);

    return (
      <div className="space-y-2 pt-2 border-t border-slate-200/80">
        {/* Cabeçalho da Seção de Competência */}
        <div className="flex items-center justify-between text-[11px] gap-2">
          <span className="font-bold text-slate-800 flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>Competência Trabalhada na Atividade:</span>
          </span>
        </div>

        {/* Card Principal: Discriminação Cristalina da Competência Trabalhada */}
        <div className="p-2.5 rounded-xl border border-blue-200/90 bg-gradient-to-br from-blue-50/80 via-white to-blue-50/40 text-blue-950 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-black text-xs px-2.5 py-0.5 rounded-md bg-blue-600 text-white border border-blue-700 tracking-wider shrink-0 shadow-2xs">
                {focalCode}
              </span>
            </div>
            {trackName && (
              <span className="text-[9px] font-semibold text-blue-800 bg-blue-100/70 px-2 py-0.5 rounded-md border border-blue-200 shrink-0">
                {trackName}
              </span>
            )}
          </div>

          {/* Discriminação Textual da Habilidade Pedagógica */}
          {focalDesc ? (
            <div className="bg-white p-2.5 rounded-lg border border-blue-200/70 text-[11px] leading-relaxed text-slate-800 space-y-1">
              <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-blue-700">
                <CheckCircle2 className="w-3 h-3 text-blue-600 shrink-0" />
                <span>Discriminação da Habilidade:</span>
              </div>
              <p className="font-normal text-slate-800">
                {focalDesc}
              </p>
            </div>
          ) : null}
        </div>

        {/* Diferenciação Pedagógica: Apoio ZDP e Desafio Cognitivo (se houver) */}
        {secondaryList.length > 0 && (
          <div className="space-y-1 pt-1 border-t border-slate-200/60">
            <div className="flex items-center justify-between text-[10px] text-slate-600">
              <span className="font-bold flex items-center gap-1">
                <Layers className="w-3 h-3 text-indigo-500 shrink-0" />
                <span>Diferenciação Pedagógica & ZDP:</span>
              </span>
              <span className="text-[9px] text-slate-500 font-medium">
                {secondaryList.length} {secondaryList.length > 1 ? 'níveis articulados' : 'nível articulado'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-1">
              {secondaryList.map((sec, sIdx) => {
                const isApoio = sec.role === 'apoio';
                const sDict = dataService.getCompetencySync(sec.code);
                let sDesc = sec.description || sDict?.description || sec.name || '';
                if (sec.code) {
                  sDesc = sDesc.replace(new RegExp(`^${sec.code}\\s*[-–—:]\\s*`, 'i'), '').trim();
                }

                return (
                  <div
                    key={`${sec.code}-${sIdx}`}
                    className={`p-1.5 rounded-lg border text-[10px] space-y-0.5 ${
                      isApoio
                        ? 'bg-amber-50/70 border-amber-200/80 text-amber-950'
                        : 'bg-emerald-50/70 border-emerald-200/80 text-emerald-950'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1 min-w-0">
                        <span
                          className={`font-black text-[10px] px-1.5 py-0.2 rounded border shrink-0 ${
                            isApoio
                              ? 'bg-amber-600 text-white border-amber-700'
                              : 'bg-emerald-600 text-white border-emerald-700'
                          }`}
                        >
                          {sec.code}
                        </span>
                        <span className="font-bold truncate text-[10px] text-slate-800">
                          {isApoio ? 'Apoio (ZDP Proximal)' : 'Desafio (Extensão Cognitiva)'}
                        </span>
                      </div>
                      <span className="text-[9px] text-slate-500 shrink-0">
                        {sec.differentiation_note || (isApoio ? 'Nivelamento & Suporte' : 'Aprofundamento')}
                      </span>
                    </div>
                    {sDesc && (
                      <p className="text-[10px] text-slate-700 font-normal leading-snug line-clamp-2">
                        {sDesc}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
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

    // Estados de expansão de texto no card: a descrição de todas as atividades e momentos devem aparecer completas
    const isCardFullyExpanded = true;
    const isResumoExpanded = true;
    const isPrepExpanded = true;
    const isObjExpanded = true;
    const isDescExpanded = true;
    const isRoteiroExpanded = true;
    const isM1Expanded = true;
    const isM2Expanded = true;
    const isM3Expanded = true;
    const isMateriaisExpanded = true;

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

    // 4. Momentos da Atividade (suporte nativo aos 220 itens de Descoberta e todas as trilhas)
    let momentosList: ActivityMomentItem[] = [];
    if (item.momentos_detalhados && item.momentos_detalhados.length > 0) {
      momentosList = item.momentos_detalhados;
    } else if (parsedCardContent.momentos && parsedCardContent.momentos.length > 0) {
      momentosList = parsedCardContent.momentos;
    } else {
      const dM1 = item['Momento 1 da Atividade'] || item.momento_1_atividade;
      const dM2 = item['Momento 2 da Atividade'] || item.momento_2_atividade;
      const dM3 = item['Momento 3 da Atividade'] || item.momento_3_atividade;
      if (dM1 || dM2 || dM3) {
        if (dM1) {
          const match = String(dM1).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
          momentosList.push({
            title: match ? match[1].trim() : '1º Momento da Atividade',
            text: match ? match[2].trim() : String(dM1).trim(),
          });
        }
        if (dM2) {
          const match = String(dM2).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
          momentosList.push({
            title: match ? match[1].trim() : '2º Momento da Atividade',
            text: match ? match[2].trim() : String(dM2).trim(),
          });
        }
        if (dM3) {
          const match = String(dM3).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
          momentosList.push({
            title: match ? match[1].trim() : '3º Momento da Atividade',
            text: match ? match[2].trim() : String(dM3).trim(),
          });
        }
      }
    }

    // 4b. Descrição da Atividade (se houver texto de descrição separado dos momentos)
    const rawDesc =
      item['Descrição da Atividade'] ||
      item.descricao_atividade ||
      parsedCardContent.descricao ||
      '';
    const descText = (momentosList.length > 0 && rawDesc.includes(momentosList[0].text.slice(0, 30)))
      ? ''
      : rawDesc;
    const isDescLong = descText.length > 185 || descText.split('\n').filter(Boolean).length > 3;

    // 3. Objetivo pedagógico
    const rawObjVal =
      parsedCardContent.objetivo ||
      item.Objetivo ||
      item.objetivo ||
      (item.track === 'Descoberta' ? (item['Objetivos da Atividade'] || item.Objetivos_da_Atividade || '') : '') ||
      (momentosList.length > 0 || descText ? '' : (item.detailed_description || item.Objetivos_da_Atividade || ''));
    const objText = (rawObjVal && rawObjVal !== descText) ? rawObjVal : '';
    const isObjLong = objText.length > 195 || objText.split('\n').filter(Boolean).length > 3;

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
              {item.name || item.Nome_da_Atividade || item['Nome da Atividade']}
            </span>
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
              {moment === 3 && typeof item.matchScore === 'number' && (
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black tabular-nums border ${
                    item.matchScore >= 80
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : item.matchScore >= 55
                      ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                      : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                  title="Aderência pedagógica calculada para a ZDP e perfil do grupo selecionado"
                >
                  ZDP {item.matchScore}%
                </span>
              )}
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
                  {item.created_by_ai && !item.usedFallback ? (
                    <span className="text-[9px] font-black text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full border border-purple-200">
                      IA Gemini 2.5 ✨
                    </span>
                  ) : item.usedFallback ? (
                    <span
                      className="text-[9px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300"
                      title={item.fallbackReason || 'Gerado a partir do modelo pedagógico estruturado local'}
                    >
                      Modelo Local
                    </span>
                  ) : (
                    (item.Skil_ID || item.skill_code) && (
                      <span className="hidden text-[9px] font-bold text-slate-600 bg-slate-200/80 px-2 py-0.5 rounded-full">
                        {item.Skil_ID || item.skill_code}
                      </span>
                    )
                  )}
                  {(item.created_by_ai || item.usedFallback) && !item.is_custom_school_activity && !isStudentUser && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSaveToSchoolCollection(item, moment);
                      }}
                      disabled={savingCustomActivityId === String(item.id || item.ID) || savedCustomActivityIds[String(item.id || item.ID)]}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 transition cursor-pointer border ${
                        savedCustomActivityIds[String(item.id || item.ID)]
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                      }`}
                      title="Salvar esta atividade no Acervo Customizado da Escola"
                    >
                      <Database className="w-2.5 h-2.5" />
                      <span>
                        {savedCustomActivityIds[String(item.id || item.ID)]
                          ? 'No Acervo ✓'
                          : savingCustomActivityId === String(item.id || item.ID)
                          ? 'Salvando...'
                          : 'Salvar no Acervo'}
                      </span>
                    </button>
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
              <span>{item.Quantidade_de_alunos || (item as any)['Quantidade de alunos'] || (moment === 1 ? 'Turma inteira' : 'Pequenos grupos')}</span>
            </span>

            {/* Mascote (apenas Momentos 2, 3 e 4) */}
            {moment !== 1 && item.Mascote && (
              <span className="text-slate-500 bg-white px-2 py-0.5 rounded-md border border-slate-200 text-[10px]">
                {item.Mascote}
              </span>
            )}
          </div>

          {/* Tags de Competências ZDP_NEXT atendidas (Momento 3) */}
          {moment === 3 &&
            (() => {
              const pool = new Set(
                [
                  ...(item.articulated_skills || []),
                  ...(item.competencies || []),
                  item.Competencia,
                  item.competency_code,
                  ...(item.zdp_next_skills || []),
                  ...(item.matchedZdpSkills || []),
                ]
                  .filter(Boolean)
                  .map((c) => normalizeSkillCode(String(c)))
              );
              const matchedNext = (
                item.matchedZdpSkills?.length
                  ? item.matchedZdpSkills
                  : selectedTargetSkillCodes.filter((c) => pool.has(normalizeSkillCode(c)))
              ).slice(0, 4);

              if (matchedNext.length === 0) return null;

              return (
                <div className="flex flex-wrap items-center gap-1 text-[10px]">
                  <span className="font-bold text-indigo-900 uppercase tracking-wider text-[9px]">
                    ZDP_NEXT atendidas:
                  </span>
                  {matchedNext.map((code) => (
                    <span
                      key={code}
                      className="px-1.5 py-0.5 rounded bg-indigo-100/90 text-indigo-900 border border-indigo-200 font-bold tabular-nums"
                    >
                      {code}
                    </span>
                  ))}
                </div>
              );
            })()}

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
                      📋 Etapas de Execução da Atividade:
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

                  {item.execution_steps && item.execution_steps.length > 0 ? (
                    <div className="space-y-1.5 pt-0.5">
                      {item.execution_steps.map((st, idx) => (
                        <div
                          key={idx}
                          className="bg-white/95 p-2 rounded-lg border border-slate-200/80 shadow-2xs space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[10px] text-blue-700 block">
                              Etapa {st.stepNumber || idx + 1}
                              {st.title && !/^etapa\s+\d+$/i.test(st.title.trim())
                                ? ` · ${st.title.replace(/(?:primeiro|1[ºo]?|segundo|2[ºo]?|terceiro|3[ºo]?|quarto|4[ºo]?)\s+momento/gi, '').replace(/^[\s:—\-–]+/, '').trim() || st.title}`
                                : ''}
                            </span>
                            {typeof st.durationMinutes === 'number' && st.durationMinutes > 0 && (
                              <span className="text-[9px] font-bold text-slate-500 tabular-nums shrink-0">
                                {st.durationMinutes} min
                              </span>
                            )}
                          </div>
                          <p className="whitespace-pre-line text-slate-800">{st.instruction}</p>
                        </div>
                      ))}
                    </div>
                  ) : momentosList && momentosList.length > 0 ? (
                    <div className="space-y-1.5 pt-0.5">
                      {momentosList.map((m, idx) => {
                        const mKey = `${cardId}-m-${idx}`;
                        const isMExpanded = isCardFullyExpanded || isDescExpanded || !!expandedTextKeys[mKey];
                        const isMLong = m.text.length > 150 || m.text.split('\n').filter(Boolean).length > 2;
                        const cleanStepTitle = m.title
                          .replace(/\b(?:primeiro|1[ºo]?)\s+momento(?:\s+da\s+atividade)?\b/gi, 'Etapa 1')
                          .replace(/\b(?:segundo|2[ºo]?)\s+momento(?:\s+da\s+atividade)?\b/gi, 'Etapa 2')
                          .replace(/\b(?:terceiro|3[ºo]?)\s+momento(?:\s+da\s+atividade)?\b/gi, 'Etapa 3')
                          .replace(/\b(?:quarto|4[ºo]?)\s+momento(?:\s+da\s+atividade)?\b/gi, 'Etapa 4');

                        return (
                          <div
                            key={idx}
                            className="bg-white/95 p-2 rounded-lg border border-slate-200/80 shadow-2xs space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-[10px] text-blue-700 block">
                                {cleanStepTitle}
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

          {/* Recursos de Mídia, Player YouTube 16:9, Drive e Folha A4 */}
          <ActivityMediaBar
            mediaResources={item.mediaResources || item.media_resources}
            links={item.Links || item.links || (item as any).Link || (item as any).link}
            extraTexts={[
              item.Materiais,
              item.Objetivos_da_Atividade,
              item.Resumo,
              item.detailed_description,
            ]}
            requiresPrintableSheet={moment !== 1 && isPrintableItem(item)}
            isStudent={isStudentUser}
            compact
            showHeading
            contextTitle={String(item.name || item.Nome_da_Atividade || item['Nome da Atividade'] || '')}
            className="pt-1.5 border-t border-slate-200/80"
            onOpenPrintableSheet={() =>
              setPrintableModalTarget({
                activityId: String(item.id || item.ID || item.name || item.Nome_da_Atividade),
                activityTitle: String(
                  item.name || item.Nome_da_Atividade || item['Nome da Atividade'] || 'Atividade'
                ),
                track: selectedTrack,
                activity: item,
              })
            }
          />

          {/* Competências que aborda (Apenas para Momentos 2, 3 e 4) */}
          {moment !== 1 &&
            renderCompetenciesBadges(
              item.articulated_competencies,
              item.Competencia || item.competency_code || item.skill_code || item.Skil_ID,
              item.Descricao_da_competencia || item.competency_name || item.Competencia,
              item.Descricao_da_competencia,
              item.track || (item as any).Trilha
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

      {/* ========================================================================= */}
      {/* FILTRO E SELEÇÃO DE DATA DO PLANEJAMENTO (1 PLANO = 1 DIA DE AULA)       */}
      {/* ========================================================================= */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-blue-200/90 bg-gradient-to-r from-blue-50/50 via-white to-indigo-50/40 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-black uppercase text-blue-900 tracking-wider flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-blue-600" />
              <span>Data do Planejamento da Aula</span>
            </span>
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
              1 Plano de Aula = 1 Dia de Planejamento
            </span>
            {existingPlansForDate.length > 0 && (
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                <AlertCircle className="w-3 h-3 text-amber-600" />
                <span>{existingPlansForDate.length} plano(s) já existente(s) nesta data</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600">
            Selecione qual data você deseja planejar. Cada aula salva equivale a um dia letivo e ficará elencada em ordem na aba Planos de Aula da Semana.
          </p>
          <div className="text-xs font-bold text-slate-800 pt-0.5">
            📅 <span className="text-blue-700 capitalize">{formatFullDateBR(selectedPlanningDate)}</span>
            <span className="text-slate-400 font-normal"> • {getWeekRangeForDate(selectedPlanningDate)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => setSelectedPlanningDate(shiftDateDays(selectedPlanningDate, -1))}
            className="p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-2xs transition cursor-pointer flex items-center gap-1 text-xs font-bold"
            title="Planejar dia anterior"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Dia Anterior</span>
          </button>

          <input
            type="date"
            value={selectedPlanningDate}
            onChange={(e) => {
              if (e.target.value) setSelectedPlanningDate(e.target.value);
            }}
            className="text-xs font-bold px-3 py-2 rounded-xl border border-blue-300 bg-white text-slate-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          />

          <button
            type="button"
            onClick={() => setSelectedPlanningDate(getTodayDateString())}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer border shadow-2xs ${
              selectedPlanningDate === getTodayDateString()
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
            title="Definir para hoje"
          >
            Hoje
          </button>

          <button
            type="button"
            onClick={() => setSelectedPlanningDate(shiftDateDays(selectedPlanningDate, 1))}
            className="p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-2xs transition cursor-pointer flex items-center gap-1 text-xs font-bold"
            title="Planejar próximo dia"
          >
            <span className="hidden sm:inline">Próximo Dia</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {feedbackMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl text-xs text-emerald-900 font-bold flex items-center gap-2.5 shadow-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{feedbackMessage}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* BARRA FIXA/DESTACADA DE DURAÇÃO EM TEMPO REAL (TETO RIGOROSO DE 90 MIN)   */}
      {/* ========================================================================= */}
      <div
        className={`sticky top-2 z-30 rounded-2xl p-3.5 sm:px-5 border shadow-md backdrop-blur-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isTimeValid
            ? 'bg-slate-900/95 border-slate-800 text-white'
            : 'bg-rose-950/95 border-rose-500 text-white ring-2 ring-rose-500/50'
        }`}
      >
        <div className="flex items-center gap-3 flex-wrap">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-black text-xs ${
              isTimeValid ? 'bg-blue-600 text-white' : 'bg-rose-600 text-white animate-pulse'
            }`}
          >
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black uppercase tracking-wider">
                Contador em Tempo Real: {totalAllocatedMinutes} / 90 min
              </span>
              {isTimeValid ? (
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                  ✓ Dentro do Teto (Restam {remainingMinutes} min)
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-rose-500 text-white text-[10px] font-black uppercase">
                  ⚠️ Excedeu {totalAllocatedMinutes - 90} min — Salvamento Bloqueado
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-300 font-medium mt-0.5">
              M1 (Acolhimento): <strong>{m1Duration}m</strong> • M2 (Habilidades): <strong>{m2Duration}m</strong> • M3 (Laboratório ZDP): <strong>{m3Duration}m</strong> • M4 (Sistematização): <strong>{m4Duration}m</strong>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleGenerateFinalLessonPlan}
            disabled={!isTimeValid || isSavingLessonPlan || selectedStudentIds.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-900 font-black text-xs transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
            title={
              !isTimeValid
                ? 'Reduza a duração dos momentos para no máximo 90 minutos antes de salvar'
                : 'Salvar Plano de Aula completo'
            }
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSavingLessonPlan ? 'Salvando...' : 'Salvar Plano (1-Clique)'}</span>
          </button>
        </div>
      </div>

      {/* BANNER DO AGRUPAMENTO PRODUTIVO ZDP QUANDO PRÉ-PREENCHIDO */}
      {activeZdpGroupContext && (
        <div className="bg-indigo-950 text-white rounded-2xl p-4 border border-indigo-700 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                Fluxo 1-Clique • Radar ZDP
              </span>
              <strong className="text-sm font-black font-['Outfit']">
                {activeZdpGroupContext.groupName}
              </strong>
              <span className="text-xs text-indigo-200 font-semibold">
                • Nível recomendado: {activeZdpGroupContext.recommendedLevel}
              </span>
            </div>
            <p className="text-xs text-indigo-200 leading-relaxed">
              {activeZdpGroupContext.pedagogicalRationale || 'Agrupamento produtivo pré-carregado com alunos-alvo, competências na ZDP e atividade recomendada no Momento 3.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveZdpGroupContext(null)}
            className="self-end sm:self-center px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-indigo-100 cursor-pointer shrink-0"
          >
            Ocultar aviso
          </button>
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
            <div className="bg-white rounded-3xl p-12 text-center text-slate-400 space-y-4 border border-slate-200 shadow-xs">
              <Compass className="w-12 h-12 mx-auto text-blue-600 animate-pulse" />
              <h3 className="text-base font-bold text-slate-800 font-['Outfit']">
                Comece Selecionando os Alunos na Barra Lateral ou Planeje para a Turma Toda
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Ao marcar os estudantes na lateral (ou clicar no botão abaixo para selecionar a turma toda), o sistema calculará as competências na ZDP (N+1) e ordenará o carrossel de atividades para os 4 momentos da aula.
              </p>
              {classStudents.length > 0 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleSelectAllStudents}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition cursor-pointer"
                  >
                    <Users className="w-4 h-4" />
                    <span>Selecionar Turma Toda ({classStudents.length} estudantes)</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* =============================================================== */}
              {/* MOMENTO 1: ACOLHIMENTO E ENGAJAMENTO (RECEPCIONAR OS ALUNOS)    */}
              {/* =============================================================== */}
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs space-y-3">
                {/* Header do Momento 1 */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100/90 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center font-black text-xs shadow-2xs shrink-0">
                      1
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-slate-900 font-['Outfit'] leading-tight truncate">
                        Momento 1: Acolhimento e Engajamento
                      </h3>
                      <p className="text-[11px] text-slate-500 leading-tight truncate mt-0.5">
                        Recepcionar os alunos, estabelecer segurança psicológica e ativar a prontidão mental
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    {/* Ajuste de Tempo com Botões Rápidos */}
                    <div className="flex items-center gap-1 bg-slate-50 hover:bg-slate-100/70 border border-slate-200 px-2 py-0.5 rounded-lg h-7 transition-colors shadow-2xs">
                      <Clock className="w-3 h-3 text-blue-600 shrink-0" />
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mr-0.5">Tempo:</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(1, m1Duration - 5)}
                        className="w-4 h-4 rounded text-slate-600 hover:text-blue-700 hover:bg-white text-xs font-black flex items-center justify-center cursor-pointer transition"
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
                        className="w-6 text-xs font-bold text-blue-900 bg-transparent text-center focus:outline-none p-0"
                      />
                      <span className="text-[10px] text-slate-400">min</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(1, m1Duration + 5)}
                        className="w-4 h-4 rounded text-slate-600 hover:text-blue-700 hover:bg-white text-xs font-black flex items-center justify-center cursor-pointer transition"
                        title="Aumentar 5 minutos"
                      >
                        +
                      </button>
                    </div>

                    {/* Botão Trocar Acolhimento em 1 Clique */}
                    <button
                      type="button"
                      onClick={handleCycleMoment1Acolhimento}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition cursor-pointer h-7 shadow-2xs"
                      title="Trocar atividade de acolhimento em 1 clique"
                    >
                      <RefreshCw className="w-3 h-3 text-blue-600" />
                      <span>Trocar acolhimento</span>
                    </button>

                    {/* Botão de IA */}
                    <button
                      onClick={() => handleOpenAiModal(1)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition cursor-pointer h-7 shadow-2xs"
                    >
                      <Sparkles className="w-3 h-3 text-amber-500" />
                      <span>Gerar com IA</span>
                    </button>
                  </div>
                </div>

                {/* Status da Atividade Selecionada no Momento 1 + Chaves Originais do Banco de Acolhimento */}
                {moment1 ? (
                  <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-200/90 shadow-2xs space-y-2.5">
                    <div className="flex items-center justify-between gap-2.5 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 bg-blue-100/70 px-1.5 py-0.5 rounded shrink-0">
                          FIXADA
                        </span>
                        <strong className="text-xs text-slate-900 font-bold truncate">
                          {moment1.raw_activity?.['Nome da Atividade'] || moment1.activity_name}
                        </strong>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={handleCycleMoment1Acolhimento}
                          className="px-2 py-0.5 rounded-md text-[11px] font-bold text-blue-700 bg-white hover:bg-blue-100 border border-blue-200 inline-flex items-center gap-1 transition cursor-pointer shadow-2xs h-6"
                          title="Trocar para o próximo acolhimento do banco em 1 clique"
                        >
                          <RefreshCw className="w-3 h-3 text-blue-600" />
                          <span>Trocar acolhimento</span>
                        </button>
                        <div className="flex items-center gap-1 bg-white border border-blue-200 px-1.5 py-0.5 rounded-md text-[11px] font-bold text-blue-900 h-6">
                          <button
                            type="button"
                            onClick={() => handleDurationChange(1, moment1.duration - 5)}
                            className="w-3.5 h-3.5 rounded hover:bg-blue-100 flex items-center justify-center text-blue-700 cursor-pointer"
                            title="Reduzir 5 min"
                          >
                            -
                          </button>
                          <span>{moment1.duration} min</span>
                          <button
                            type="button"
                            onClick={() => handleDurationChange(1, moment1.duration + 5)}
                            className="w-3.5 h-3.5 rounded hover:bg-blue-100 flex items-center justify-center text-blue-700 cursor-pointer"
                            title="Aumentar 5 min"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenActivityModal(1)}
                          className="px-2 py-0.5 rounded-md text-[11px] font-bold text-blue-700 bg-white hover:bg-blue-100 border border-blue-200 inline-flex items-center gap-1 transition cursor-pointer shadow-2xs h-6"
                          title="Ver conteúdo completo da atividade"
                        >
                          <Eye className="w-3 h-3 text-blue-600" />
                          <span>Ver</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUnpinActivity(1)}
                          className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 border border-blue-200 hover:border-red-200 bg-white inline-flex items-center justify-center transition cursor-pointer h-6 w-6"
                          title="Desfixar atividade deste momento"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Exibição direta das chaves originais do Banco de Acolhimento */}
                    {moment1.raw_activity && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
                        {(moment1.raw_activity['RECEPÇÃO E CONEXÃO NA PORTA'] || moment1.raw_activity['Momento 1 da Atividade']) && (
                          <div className="bg-white/90 p-2 rounded-lg border border-blue-200/70">
                            <strong className="text-[10px] font-black uppercase text-blue-900 block">
                              RECEPÇÃO E CONEXÃO NA PORTA
                            </strong>
                            <p className="text-slate-700 line-clamp-2 mt-0.5">
                              {moment1.raw_activity['RECEPÇÃO E CONEXÃO NA PORTA'] || moment1.raw_activity['Momento 1 da Atividade']}
                            </p>
                          </div>
                        )}
                        {(moment1.raw_activity['Preparação prévia'] || moment1.raw_activity.Preparação) && (
                          <div className="bg-amber-50/90 p-2 rounded-lg border border-amber-200/70">
                            <strong className="text-[10px] font-black uppercase text-amber-900 block">
                              Preparação prévia
                            </strong>
                            <p className="text-amber-950 line-clamp-2 mt-0.5">
                              {moment1.raw_activity['Preparação prévia'] || moment1.raw_activity.Preparação}
                            </p>
                          </div>
                        )}
                        {(moment1.raw_activity['CHAMADA CRIATIVA'] || moment1.raw_activity['Momento 2 da Atividade']) && (
                          <div className="bg-white/90 p-2 rounded-lg border border-blue-200/70">
                            <strong className="text-[10px] font-black uppercase text-blue-900 block">
                              CHAMADA CRIATIVA
                            </strong>
                            <p className="text-slate-700 line-clamp-2 mt-0.5">
                              {moment1.raw_activity['CHAMADA CRIATIVA'] || moment1.raw_activity['Momento 2 da Atividade']}
                            </p>
                          </div>
                        )}
                        {(moment1.raw_activity['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] || moment1.raw_activity['Momento 3 da Atividade']) && (
                          <div className="bg-white/90 p-2 rounded-lg border border-blue-200/70">
                            <strong className="text-[10px] font-black uppercase text-blue-900 block">
                              ROTEIRO DA ATIVIDADE DE MINDFULNESS
                            </strong>
                            <p className="text-slate-700 line-clamp-2 mt-0.5">
                              {moment1.raw_activity['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] || moment1.raw_activity['Momento 3 da Atividade']}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="px-3 py-1.5 bg-slate-50/80 border border-slate-200/90 rounded-xl text-xs flex items-center justify-between gap-2 shadow-2xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="text-[11px] text-slate-600 truncate">
                        Nenhuma atividade fixada ainda no plano deste momento.
                      </span>
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400 shrink-0 hidden sm:inline">
                      Escolha uma opção no carrossel abaixo
                    </span>
                  </div>
                )}

                {/* Carrossel de Cards do Momento 1 */}
                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700 shrink-0 flex items-center gap-1.5 text-xs">
                      <span className="font-bold text-slate-900">Opções do Banco ({momentTotals[1]})</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-500 font-medium">Pág. {momentPages[1]} de {momentTotalPages[1] || 1}</span>
                    </span>
                    <div className="flex items-center gap-2 flex-1 justify-end flex-wrap sm:flex-nowrap">
                      <div className="relative w-full sm:w-56 max-w-xs">
                        <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={momentSearchQueries[1] || ''}
                          onChange={(e) => handleSearchQueryChange(1, e.target.value)}
                          placeholder="Pesquisar atividades..."
                          className="w-full pl-7 pr-6 py-1 text-xs bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 text-slate-800 placeholder-slate-400 transition h-7 shadow-2xs"
                        />
                        {momentSearchQueries[1] && (
                          <button
                            type="button"
                            onClick={() => handleSearchQueryChange(1, '')}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                            title="Limpar pesquisa"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0 bg-slate-50 border border-slate-200 rounded-lg p-0.5 h-7 shadow-2xs">
                        <button
                          type="button"
                          onClick={() => setMomentsFullView((prev) => ({ ...prev, [1]: !prev[1] }))}
                          className={`hidden mr-1 px-2 py-0.5 rounded border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                            momentsFullView[1]
                              ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                              : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                          title="Expandir ou recolher todos os textos de todos os cards de Acolhimento"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>{momentsFullView[1] ? 'Resumo' : 'Textos'}</span>
                        </button>
                        <button
                          onClick={() => handlePageChange(1, 'prev')}
                          disabled={momentPages[1] <= 1}
                          className={`p-1 rounded transition cursor-pointer ${
                            momentPages[1] <= 1 ? 'opacity-30 cursor-not-allowed text-slate-300' : 'hover:bg-white text-slate-600 hover:text-blue-700'
                          }`}
                          title="Página anterior"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-1 text-[11px] font-bold text-slate-600 min-w-7 text-center">
                          {momentPages[1]}/{momentTotalPages[1] || 1}
                        </span>
                        <button
                          onClick={() => handlePageChange(1, 'next')}
                          disabled={momentPages[1] >= momentTotalPages[1]}
                          className={`p-1 rounded transition cursor-pointer ${
                            momentPages[1] >= momentTotalPages[1] ? 'opacity-30 cursor-not-allowed text-slate-300' : 'hover:bg-white text-slate-600 hover:text-blue-700'
                          }`}
                          title="Próxima página"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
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
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs space-y-3">
                {/* Header do Momento 2 */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100/90 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-rose-600 text-white flex items-center justify-center font-black text-xs shadow-2xs shrink-0">
                      2
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-slate-900 font-['Outfit'] leading-tight truncate">
                        Momento 2: Habilidades para a Vida
                      </h3>
                      <p className="text-[11px] text-slate-500 leading-tight truncate mt-0.5">
                        Trabalhar as atividades socioemocionais, autorregulação, empatia e mentalidade de crescimento
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    <div className="flex items-center gap-1 bg-slate-50 hover:bg-slate-100/70 border border-slate-200 px-2 py-0.5 rounded-lg h-7 transition-colors shadow-2xs">
                      <Clock className="w-3 h-3 text-rose-600 shrink-0" />
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mr-0.5">Tempo:</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(2, m2Duration - 5)}
                        className="w-4 h-4 rounded text-slate-600 hover:text-rose-700 hover:bg-white text-xs font-black flex items-center justify-center cursor-pointer transition"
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
                        className="w-6 text-xs font-black text-rose-900 bg-transparent text-center focus:outline-none p-0"
                      />
                      <span className="text-[10px] text-slate-400">min</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(2, m2Duration + 5)}
                        className="w-4 h-4 rounded text-slate-600 hover:text-rose-700 hover:bg-white text-xs font-black flex items-center justify-center cursor-pointer transition"
                        title="Aumentar 5 minutos"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleCycleMoment2MicroActivity}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition cursor-pointer h-7 shadow-2xs"
                      title="Sugerir ou trocar micro-atividade de Habilidades para a Vida em 1 clique"
                    >
                      <RefreshCw className="w-3 h-3 text-amber-600" />
                      <span>Sugerir Micro-atividade</span>
                    </button>

                    <button
                      onClick={() => handleOpenAiModal(2)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition cursor-pointer h-7 shadow-2xs"
                    >
                      <Sparkles className="w-3 h-3 text-amber-500" />
                      <span>Gerar com IA</span>
                    </button>
                  </div>
                </div>

                {/* Status da Atividade Selecionada no Momento 2 */}
                {moment2 ? (
                  <div className="px-3 py-1.5 rounded-xl bg-rose-50/80 border border-rose-200/90 shadow-2xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 bg-rose-100/70 px-1.5 py-0.5 rounded shrink-0">
                          FIXADA
                        </span>
                        <strong className="text-xs text-slate-900 font-bold truncate">
                          {moment2.activity_name}
                        </strong>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="flex items-center gap-1 bg-white border border-rose-200 px-1.5 py-0.5 rounded-md text-[11px] font-bold text-rose-900 h-6">
                          <button
                            type="button"
                            onClick={() => handleDurationChange(2, moment2.duration - 5)}
                            className="w-3.5 h-3.5 rounded hover:bg-rose-100 flex items-center justify-center text-rose-700 cursor-pointer"
                            title="Reduzir 5 min"
                          >
                            -
                          </button>
                          <span>{moment2.duration} min</span>
                          <button
                            type="button"
                            onClick={() => handleDurationChange(2, moment2.duration + 5)}
                            className="w-3.5 h-3.5 rounded hover:bg-rose-100 flex items-center justify-center text-rose-700 cursor-pointer"
                            title="Aumentar 5 min"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenActivityModal(2)}
                          className="px-2 py-0.5 rounded-md text-[11px] font-bold text-rose-700 bg-white hover:bg-rose-100 border border-rose-200 inline-flex items-center gap-1 transition cursor-pointer shadow-2xs h-6"
                          title="Ver conteúdo completo da atividade"
                        >
                          <Eye className="w-3 h-3 text-rose-600" />
                          <span>Ver</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUnpinActivity(2)}
                          className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 border border-rose-200 hover:border-red-200 bg-white inline-flex items-center justify-center transition cursor-pointer h-6 w-6"
                          title="Desfixar atividade deste momento"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {renderCompetenciesBadges(
                      moment2.articulated_competencies,
                      moment2.skill_code,
                      moment2.competency_name,
                      moment2.raw_activity?.Descricao_da_competencia,
                      moment2.track
                    )}
                  </div>
                ) : (
                  <div className="px-3 py-1.5 bg-slate-50/80 border border-slate-200/90 rounded-xl text-xs flex items-center justify-between gap-2 shadow-2xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="text-[11px] text-slate-600 truncate">
                        Nenhuma atividade socioemocional fixada ainda. Escolha no carrossel abaixo.
                      </span>
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400 shrink-0 hidden sm:inline">
                      Selecione uma opção no carrossel abaixo
                    </span>
                  </div>
                )}

                {/* Carrossel de Cards do Momento 2 */}
                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700 shrink-0 flex items-center gap-1.5 text-xs">
                      <span className="font-bold text-slate-900">Opções Socioemocionais ({momentTotals[2]})</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-500 font-medium">Pág. {momentPages[2]} de {momentTotalPages[2] || 1}</span>
                    </span>
                    <div className="flex items-center gap-2 flex-1 justify-end flex-wrap sm:flex-nowrap">
                      <div className="relative w-full sm:w-56 max-w-xs">
                        <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={momentSearchQueries[2] || ''}
                          onChange={(e) => handleSearchQueryChange(2, e.target.value)}
                          placeholder="Pesquisar socioemocionais..."
                          className="w-full pl-7 pr-6 py-1 text-xs bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-rose-500 focus:border-rose-500 text-slate-800 placeholder-slate-400 transition h-7 shadow-2xs"
                        />
                        {momentSearchQueries[2] && (
                          <button
                            type="button"
                            onClick={() => handleSearchQueryChange(2, '')}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                            title="Limpar pesquisa"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0 bg-slate-50 border border-slate-200 rounded-lg p-0.5 h-7 shadow-2xs">
                        <button
                          onClick={() => handlePageChange(2, 'prev')}
                          disabled={momentPages[2] <= 1}
                          className={`p-1 rounded transition cursor-pointer ${
                            momentPages[2] <= 1 ? 'opacity-30 cursor-not-allowed text-slate-300' : 'hover:bg-white text-slate-600 hover:text-rose-700'
                          }`}
                          title="Página anterior"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-1 text-[11px] font-bold text-slate-600 min-w-7 text-center">
                          {momentPages[2]}/{momentTotalPages[2] || 1}
                        </span>
                        <button
                          onClick={() => handlePageChange(2, 'next')}
                          disabled={momentPages[2] >= momentTotalPages[2]}
                          className={`p-1 rounded transition cursor-pointer ${
                            momentPages[2] >= momentTotalPages[2] ? 'opacity-30 cursor-not-allowed text-slate-300' : 'hover:bg-white text-slate-600 hover:text-rose-700'
                          }`}
                          title="Próxima página"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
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
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs space-y-3">
                {/* Header do Momento 3 */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100/90 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-black text-xs shadow-2xs shrink-0">
                      3
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-slate-900 font-['Outfit'] leading-tight truncate">
                        Momento 3: Laboratório Prático & Concreto
                      </h3>
                      <p className="text-[11px] text-slate-500 leading-tight truncate mt-0.5">
                        Trabalha as demais competências focais da trilha através de investigação em duplas e materiais concretos
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    <div className="flex items-center gap-1 bg-slate-50 hover:bg-slate-100/70 border border-slate-200 px-2 py-0.5 rounded-lg h-7 transition-colors shadow-2xs">
                      <Clock className="w-3 h-3 text-indigo-600 shrink-0" />
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mr-0.5">Tempo:</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(3, m3Duration - 5)}
                        className="w-4 h-4 rounded text-slate-600 hover:text-indigo-700 hover:bg-white text-xs font-black flex items-center justify-center cursor-pointer transition"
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
                        className="w-6 text-xs font-black text-indigo-900 bg-transparent text-center focus:outline-none p-0"
                      />
                      <span className="text-[10px] text-slate-400">min</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(3, m3Duration + 5)}
                        className="w-4 h-4 rounded text-slate-600 hover:text-indigo-700 hover:bg-white text-xs font-black flex items-center justify-center cursor-pointer transition"
                        title="Aumentar 5 minutos"
                      >
                        +
                      </button>
                    </div>

                    <button
                      onClick={() => handleOpenAiModal(3)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition cursor-pointer h-7 shadow-2xs"
                    >
                      <Sparkles className="w-3 h-3 text-amber-500" />
                      <span>Gerar com IA</span>
                    </button>
                  </div>
                </div>

                {/* FILTRO DE TEMA DA TRILHA DESCOBERTA (ASSUNTO PRINCIPAL) */}
                {selectedTrack === 'Descoberta' && (
                  <div className="p-3 bg-teal-50/90 border border-teal-200 rounded-2xl space-y-1.5">
                    <div className="flex items-center justify-between text-xs flex-wrap gap-2">
                      <span className="font-bold text-teal-950 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                        <Compass className="w-3.5 h-3.5 text-teal-600" />
                        <span>Filtro de Tema / Assunto Principal</span>
                      </span>
                      <span className="text-[10px] font-bold text-teal-800 bg-white px-2 py-0.5 rounded-full border border-teal-200">
                        {selectedDescobertaTheme === 'Todos' ? '11 Temas Interdisciplinares' : selectedDescobertaTheme}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-thin">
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
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition cursor-pointer border ${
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

                {/* Status da Atividade Selecionada no Momento 3 + Adaptação ZDP (IA) + Folha A4 */}
                {moment3 ? (
                  <div className="p-3.5 rounded-2xl bg-indigo-50/80 border border-indigo-200/90 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between gap-2.5 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 bg-indigo-100/70 px-1.5 py-0.5 rounded shrink-0">
                          FIXADA
                        </span>
                        <strong className="text-xs text-slate-900 font-bold truncate">
                          {moment3.activity_name}
                        </strong>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        {isPrintableItem(moment3.raw_activity) && !isStudentUser && (
                          <button
                            type="button"
                            onClick={() =>
                              setPrintableModalTarget({
                                activityId: String(moment3.activity_id || moment3.activity_name),
                                activityTitle: moment3.activity_name,
                                track: selectedTrack,
                                activity: moment3.raw_activity,
                              })
                            }
                            className="px-2.5 py-0.5 rounded-md text-[11px] font-bold text-indigo-800 bg-white hover:bg-indigo-100 border border-indigo-300 inline-flex items-center gap-1 transition cursor-pointer shadow-2xs h-6"
                            title="Gerar Folha Imprimível A4 e Gabarito do Professor"
                          >
                            <FileText className="w-3 h-3 text-indigo-600" />
                            <span>Gerar Folha Imprimível</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleAdaptMoment3Zdp}
                          disabled={isAdaptingMoment3Zdp || isExternalGuest}
                          title={
                            isExternalGuest
                              ? 'Disponível apenas para educadores autenticados da rede (bloqueado para visitante externo)'
                              : 'Adaptar Scaffolding (apoio) e Desafio com IA para o grupo ZDP'
                          }
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold inline-flex items-center gap-1 transition h-6 shadow-2xs ${
                            isExternalGuest
                              ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white border border-indigo-700 cursor-pointer'
                          }`}
                        >
                          {isAdaptingMoment3Zdp ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : isExternalGuest ? (
                            <Lock className="w-3 h-3" />
                          ) : (
                            <Sparkles className="w-3 h-3 text-amber-300" />
                          )}
                          <span>
                            {isAdaptingMoment3Zdp
                              ? 'Adaptando ZDP...'
                              : 'Adaptar Scaffolding e Desafio (IA)'}
                          </span>
                        </button>

                        <div className="flex items-center gap-1 bg-white border border-indigo-200 px-1.5 py-0.5 rounded-md text-[11px] font-bold text-indigo-900 h-6">
                          <button
                            type="button"
                            onClick={() => handleDurationChange(3, moment3.duration - 5)}
                            className="w-3.5 h-3.5 rounded hover:bg-indigo-100 flex items-center justify-center text-indigo-700 cursor-pointer"
                            title="Reduzir 5 min"
                          >
                            -
                          </button>
                          <span>{moment3.duration} min</span>
                          <button
                            type="button"
                            onClick={() => handleDurationChange(3, moment3.duration + 5)}
                            className="w-3.5 h-3.5 rounded hover:bg-indigo-100 flex items-center justify-center text-indigo-700 cursor-pointer"
                            title="Aumentar 5 min"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenActivityModal(3)}
                          className="px-2 py-0.5 rounded-md text-[11px] font-bold text-indigo-700 bg-white hover:bg-indigo-100 border border-indigo-200 inline-flex items-center gap-1 transition cursor-pointer shadow-2xs h-6"
                          title="Ver conteúdo completo da atividade"
                        >
                          <Eye className="w-3 h-3 text-indigo-600" />
                          <span>Ver</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUnpinActivity(3)}
                          className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 border border-indigo-200 hover:border-red-200 bg-white inline-flex items-center justify-center transition cursor-pointer h-6 w-6"
                          title="Desfixar atividade deste momento"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {renderCompetenciesBadges(
                      moment3.articulated_competencies,
                      moment3.skill_code,
                      moment3.competency_name,
                      moment3.raw_activity?.Descricao_da_competencia,
                      moment3.track
                    )}

                    {zdpAdaptError && (
                      <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 font-semibold">
                        {zdpAdaptError}
                      </div>
                    )}

                    {/* Campos Editáveis de Scaffolding e Challenge (Adaptação ZDP Momento 3) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                      <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-2.5 space-y-1">
                        <label className="text-[10px] font-black uppercase tracking-wider text-amber-900 flex items-center justify-between">
                          <span>🌱 Scaffolding (Apoio & Mediação ZDP)</span>
                          <span className="text-[9px] font-semibold text-amber-700">Editável</span>
                        </label>
                        <textarea
                          rows={3}
                          value={moment3.scaffolding || ''}
                          onChange={(e) =>
                            setMoment3((prev) =>
                              prev ? { ...prev, scaffolding: e.target.value } : prev
                            )
                          }
                          placeholder="Clique em 'Adaptar Scaffolding e Desafio (IA)' ou escreva o apoio concreto para mediação..."
                          className="w-full text-xs text-amber-950 bg-white/90 border border-amber-200 rounded-lg p-2 focus:outline-none focus:ring-1 focus:ring-amber-500 leading-relaxed"
                        />
                      </div>

                      <div className="bg-indigo-50/90 border border-indigo-200 rounded-xl p-2.5 space-y-1">
                        <label className="text-[10px] font-black uppercase tracking-wider text-indigo-900 flex items-center justify-between">
                          <span>🚀 Challenge (Desafio de Expansão)</span>
                          <span className="text-[9px] font-semibold text-indigo-700">Editável</span>
                        </label>
                        <textarea
                          rows={3}
                          value={moment3.challenge || ''}
                          onChange={(e) =>
                            setMoment3((prev) =>
                              prev ? { ...prev, challenge: e.target.value } : prev
                            )
                          }
                          placeholder="Clique em 'Adaptar Scaffolding e Desafio (IA)' ou escreva o desafio para quem concluir mais rápido..."
                          className="w-full text-xs text-indigo-950 bg-white/90 border border-indigo-200 rounded-lg p-2 focus:outline-none focus:ring-1 focus:ring-indigo-500 leading-relaxed"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="px-3 py-1.5 bg-slate-50/80 border border-slate-200/90 rounded-xl text-xs flex items-center justify-between gap-2 shadow-2xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="text-[11px] text-slate-600 truncate">
                        Nenhuma atividade focal fixada ainda. Escolha no carrossel de laboratório abaixo.
                      </span>
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400 shrink-0 hidden sm:inline">
                      Selecione uma opção no carrossel abaixo
                    </span>
                  </div>
                )}

                {/* Carrossel de Cards do Momento 3 */}
                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700 shrink-0 flex items-center gap-1.5 text-xs">
                      <span className="font-bold text-slate-900">Opções de Laboratório Focal ({momentTotals[3]})</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-500 font-medium">Pág. {momentPages[3]} de {momentTotalPages[3] || 1}</span>
                    </span>
                    <div className="flex items-center gap-2 flex-1 justify-end flex-wrap sm:flex-nowrap">
                      <div className="relative w-full sm:w-56 max-w-xs">
                        <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={momentSearchQueries[3] || ''}
                          onChange={(e) => handleSearchQueryChange(3, e.target.value)}
                          placeholder="Pesquisar laboratório..."
                          className="w-full pl-7 pr-6 py-1 text-xs bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 text-slate-800 placeholder-slate-400 transition h-7 shadow-2xs"
                        />
                        {momentSearchQueries[3] && (
                          <button
                            type="button"
                            onClick={() => handleSearchQueryChange(3, '')}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                            title="Limpar pesquisa"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0 bg-slate-50 border border-slate-200 rounded-lg p-0.5 h-7 shadow-2xs">
                        <button
                          onClick={() => handlePageChange(3, 'prev')}
                          disabled={momentPages[3] <= 1}
                          className={`p-1 rounded transition cursor-pointer ${
                            momentPages[3] <= 1 ? 'opacity-30 cursor-not-allowed text-slate-300' : 'hover:bg-white text-slate-600 hover:text-indigo-700'
                          }`}
                          title="Página anterior"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-1 text-[11px] font-bold text-slate-600 min-w-7 text-center">
                          {momentPages[3]}/{momentTotalPages[3] || 1}
                        </span>
                        <button
                          onClick={() => handlePageChange(3, 'next')}
                          disabled={momentPages[3] >= momentTotalPages[3]}
                          className={`p-1 rounded transition cursor-pointer ${
                            momentPages[3] >= momentTotalPages[3] ? 'opacity-30 cursor-not-allowed text-slate-300' : 'hover:bg-white text-slate-600 hover:text-indigo-700'
                          }`}
                          title="Próxima página"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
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
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs space-y-3">
                {/* Header do Momento 4 */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100/90 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-black text-xs shadow-2xs shrink-0">
                      4
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-slate-900 font-['Outfit'] leading-tight truncate">
                        Momento 4: Revisão e Sistematização
                      </h3>
                      <p className="text-[11px] text-slate-500 leading-tight truncate mt-0.5">
                        Memorizar e registrar no portfólio as atividades trabalhadas durante o Laboratório
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    <div className="flex items-center gap-1 bg-slate-50 hover:bg-slate-100/70 border border-slate-200 px-2 py-0.5 rounded-lg h-7 transition-colors shadow-2xs">
                      <Clock className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mr-0.5">Tempo:</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(4, m4Duration - 5)}
                        className="w-4 h-4 rounded text-slate-600 hover:text-emerald-700 hover:bg-white text-xs font-black flex items-center justify-center cursor-pointer transition"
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
                        className="w-6 text-xs font-black text-emerald-900 bg-transparent text-center focus:outline-none p-0"
                      />
                      <span className="text-[10px] text-slate-400">min</span>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(4, m4Duration + 5)}
                        className="w-4 h-4 rounded text-slate-600 hover:text-emerald-700 hover:bg-white text-xs font-black flex items-center justify-center cursor-pointer transition"
                        title="Aumentar 5 minutos"
                      >
                        +
                      </button>
                    </div>

                    <button
                      onClick={() => handleOpenAiModal(4)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition cursor-pointer h-7 shadow-2xs"
                    >
                      <Sparkles className="w-3 h-3 text-amber-500" />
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

                {/* Atividade Única de Revisão e Sistematização do Momento 3 */}
                {!moment3 ? (
                  <div className="p-6 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-2xs">
                      <BookOpen className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-sm font-extrabold text-emerald-950 font-['Outfit']">
                        Aguardando Seleção da Atividade do Momento 3 (Laboratório)
                      </h4>
                      <p className="text-xs text-slate-600 max-w-xl mx-auto leading-relaxed">
                        Selecione primeiro a atividade investigativa do <strong>Momento 3</strong> acima. O sistema analisará integralmente o que foi trabalhado em sala e gerará automaticamente uma <strong>única atividade de Revisão e Sistematização</strong>, com dinâmicas ativas (roda de conversa, quiz entre duplas, "escrever para o outro responder", mapa conceitual) e orientações detalhadas para registrar as produções no <strong>Portfólio do Aluno</strong>.
                      </p>
                    </div>
                  </div>
                ) : isGeneratingM4 ? (
                  <div className="p-6 rounded-2xl bg-emerald-50/90 border border-emerald-300 text-center space-y-3 animate-pulse shadow-xs">
                    <Sparkles className="w-8 h-8 text-emerald-600 animate-spin mx-auto" />
                    <div>
                      <h4 className="text-sm font-black text-emerald-950 font-['Outfit']">
                        ✨ Analisando "{moment3.activity_name}" e Estruturando a Atividade de Revisão...
                      </h4>
                      <p className="text-xs text-emerald-800 max-w-xl mx-auto mt-1 leading-relaxed">
                        Analisando objetivos, procedimentos e conceitos trabalhados no laboratório para gerar a dinâmica de revisão pedagógica e o protocolo de registro no Portfólio do Aluno.
                      </p>
                    </div>
                  </div>
                ) : (() => {
                  const m4Item: BancoDeRecursosAtividadeItem =
                    moment4?.raw_activity ||
                    momentActivities[4][0] ||
                    buildSingleReviewActivity(moment3, selectedTrack, trackMascot, m4SelectedDynamic);

                  return (
                    <div className="rounded-2xl border-2 border-emerald-300 bg-gradient-to-b from-emerald-50/40 via-white to-slate-50/60 p-5 sm:p-6 space-y-5 shadow-xs">
                      {/* Header com Metadados e Controles */}
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-emerald-200 pb-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-3 py-1 rounded-full bg-emerald-600 text-white font-black text-[10px] tracking-wide uppercase inline-flex items-center gap-1.5 shadow-2xs">
                              <Sparkles className="w-3 h-3 text-amber-300" />
                              Atividade Única de Revisão & Sistematização
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100/90 text-emerald-900 font-extrabold text-[11px] border border-emerald-200">
                              Trilha: {moment3.track || selectedTrack}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-indigo-100/90 text-indigo-900 font-extrabold text-[11px] border border-indigo-200">
                              Competência: {moment3.skill_code}
                            </span>
                          </div>
                          <p className="text-xs text-emerald-900 font-semibold mt-1">
                            🔗 Vinculada e analisada a partir do Momento 3: <strong className="text-emerald-950 underline underline-offset-2">"{moment3.activity_name}"</strong>
                          </p>
                        </div>

                        {/* Controles de Ação */}
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          {/* Ajuste de Duração */}
                          <div className="flex items-center gap-1 bg-white border border-emerald-200 px-2.5 py-1 rounded-xl text-xs font-bold text-emerald-900 shadow-2xs">
                            <Clock className="w-3.5 h-3.5 text-emerald-600 mr-0.5" />
                            <button
                              type="button"
                              onClick={() => handleDurationChange(4, (moment4?.duration || m4Duration) - 5)}
                              className="w-5 h-5 rounded hover:bg-emerald-100 flex items-center justify-center text-emerald-700 font-black cursor-pointer"
                              title="Reduzir 5 min"
                            >
                              -
                            </button>
                            <span className="px-1">{moment4?.duration || m4Duration} min</span>
                            <button
                              type="button"
                              onClick={() => handleDurationChange(4, (moment4?.duration || m4Duration) + 5)}
                              className="w-5 h-5 rounded hover:bg-emerald-100 flex items-center justify-center text-emerald-700 font-black cursor-pointer"
                              title="Aumentar 5 min"
                            >
                              +
                            </button>
                          </div>

                          {/* Ver Atividade Completa */}
                          <button
                            type="button"
                            onClick={() => handleOpenActivityModal(4)}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-800 bg-white hover:bg-emerald-100 border border-emerald-200 inline-flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                            title="Ver conteúdo completo no modal"
                          >
                            <Eye className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Ver Detalhes</span>
                          </button>

                          {/* Regenerar com IA */}
                          <button
                            type="button"
                            onClick={() => triggerAutoGenerateMomento4(moment3, m4SelectedDynamic)}
                            disabled={isGeneratingM4}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shrink-0 transition inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                            title="Regenerar proposta de revisão para este Momento 3"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                            <span>{isGeneratingM4 ? 'Gerando...' : 'Regenerar com IA'}</span>
                          </button>
                        </div>
                      </div>

                      {/* Seletor Rápido de Dinâmicas Pedagógicas de Revisão */}
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-extrabold uppercase text-slate-500 tracking-wider">
                            Metodologia Pedagógica da Revisão:
                          </span>
                          <span className="text-[10px] text-slate-400">
                            (Clique para alternar a abordagem pedagógica)
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {[
                            { id: 'completo', label: '⚡ Completa (Roda + Quiz + Portfólio)' },
                            { id: 'roda', label: '🗣️ Roda de Conversa Reflexiva' },
                            { id: 'quiz', label: '❓ Quiz entre Duplas' },
                            { id: 'escrever', label: '✍️ Escrever para o Outro Responder' },
                            { id: 'mapa', label: '🧠 Mapa Conceitual / Mental' },
                          ].map((dyn) => {
                            const isActive = m4SelectedDynamic === dyn.id;
                            return (
                              <button
                                key={dyn.id}
                                type="button"
                                onClick={() => {
                                  setM4SelectedDynamic(dyn.id as any);
                                  triggerAutoGenerateMomento4(moment3, dyn.id as any);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                                  isActive
                                    ? 'bg-emerald-700 text-white shadow-2xs border border-emerald-800'
                                    : 'bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-900 border border-slate-200'
                                }`}
                              >
                                {dyn.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Título da Atividade */}
                      <div className="space-y-1">
                        <h3 className="text-base sm:text-lg font-black text-emerald-950 font-['Outfit'] leading-snug">
                          {m4Item['Nome da Atividade'] || m4Item.Nome_da_Atividade || m4Item.name || moment4?.activity_name}
                        </h3>
                      </div>

                      {/* 1. Resumo Pedagógico e Objetivos */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                        <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-1 shadow-2xs">
                          <strong className="text-slate-900 font-bold block flex items-center gap-1.5">
                            <span>📌</span> Resumo da Revisão:
                          </strong>
                          <p className="text-slate-800 leading-relaxed whitespace-pre-line">
                            {m4Item.Resumo || m4Item.resumo || 'Consolidação e sistematização pedagógica das descobertas vivenciadas na atividade prática.'}
                          </p>
                        </div>

                        <div className="p-3.5 bg-blue-50/60 rounded-xl border border-blue-200 space-y-1 shadow-2xs">
                          <strong className="text-blue-950 font-bold block flex items-center gap-1.5">
                            <span>🎯</span> Objetivos de Aprendizagem & Retenção:
                          </strong>
                          <p className="text-blue-950 leading-relaxed whitespace-pre-line">
                            {m4Item.Objetivo || m4Item.objetivo || m4Item.Objetivos_da_Atividade || m4Item['Objetivos da Atividade'] || 'Revisar conceitos fundamentais, promover argumentação ativa entre pares e documentar a evolução no portfólio.'}
                          </p>
                        </div>
                      </div>

                      {/* 2. Materiais Necessários Detalhados */}
                      <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200 space-y-2">
                        <strong className="text-slate-900 font-bold text-xs block flex items-center gap-1.5">
                          <span>📦</span> Materiais Necessários:
                        </strong>
                        <div className="flex flex-wrap gap-1.5">
                          {(Array.isArray(m4Item.materials) && m4Item.materials.length > 0
                            ? m4Item.materials
                            : String(m4Item.Materiais || 'Caderno de Portfólio, Fichas de registro, Post-its, Lousa, Canetas').split(',')
                          ).map((mat: string, idx: number) => (
                            <span
                              key={idx}
                              className="px-2.5 py-1 bg-white border border-slate-200 text-slate-800 rounded-lg text-[11px] font-bold shadow-2xs inline-flex items-center gap-1"
                            >
                              <span>•</span> {mat.trim()}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* 3. Como o Professor Deve Aplicar este Momento (Passo a Passo da Mediação) */}
                      <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-3 shadow-2xs">
                        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                          <strong className="text-xs font-black uppercase text-slate-900 tracking-wider flex items-center gap-1.5">
                            <span>🧭</span> Como o Professor Deve Aplicar este Momento (Mediação Passo a Passo)
                          </strong>
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            Prática Pedagógica ZDP
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          {/* 1º Momento */}
                          <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200 space-y-1.5 text-xs">
                            <span className="text-[10px] font-black uppercase text-blue-800 block">
                              1º Momento • Retomada Ativa (3-5 min)
                            </span>
                            <p className="text-slate-800 leading-relaxed whitespace-pre-line text-[11px]">
                              {m4Item['Momento 1 da Atividade'] || m4Item.momento_1_atividade || 'Roda de conversa com questionamento disparador relembrando o experimento prático do Momento 3.'}
                            </p>
                          </div>

                          {/* 2º Momento */}
                          <div className="p-3 rounded-xl bg-purple-50/60 border border-purple-200 space-y-1.5 text-xs">
                            <span className="text-[10px] font-black uppercase text-purple-800 block">
                              2º Momento • Fixação & Dinâmica Ativa (6-8 min)
                            </span>
                            <p className="text-slate-800 leading-relaxed whitespace-pre-line text-[11px]">
                              {m4Item['Momento 2 da Atividade'] || m4Item.momento_2_atividade || 'Quiz entre duplas e dinâmica "escrever para o outro responder", incentivando a tutoria entre pares.'}
                            </p>
                          </div>

                          {/* 3º Momento */}
                          <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1.5 text-xs">
                            <span className="text-[10px] font-black uppercase text-emerald-800 block">
                              3º Momento • Sistematização Coletiva (3-5 min)
                            </span>
                            <p className="text-slate-800 leading-relaxed whitespace-pre-line text-[11px]">
                              {m4Item['Momento 3 da Atividade'] || m4Item.momento_3_atividade || 'Consolidação gráfica na lousa (mapa mental/conceitual) e fechamento reflexivo.'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* 4. BLOCO DE DESTAQUE: COMO SERÁ REGISTRADO & REGISTRO NO PORTFÓLIO DO ALUNO */}
                      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-emerald-50 via-emerald-100/40 to-teal-50 border-2 border-emerald-300 space-y-3 shadow-xs">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                            <FolderKanban className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-xs font-black uppercase text-emerald-950 tracking-wider">
                              Como Será Registrado & Registro no Portfólio do Aluno
                            </h4>
                            <span className="text-[11px] text-emerald-800 font-medium">
                              Protocolo oficial para o professor avaliar as atividades trabalhadas em sala e registrar as evidências
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
                          <div className="p-3 bg-white/90 rounded-xl border border-emerald-200 space-y-1 shadow-2xs">
                            <span className="text-[10px] font-extrabold uppercase text-emerald-800 block">
                              1. Produção Individual do Aluno
                            </span>
                            <p className="text-slate-700 leading-relaxed text-[11px]">
                              Cada estudante preenche sua folha de síntese autoral, respondendo ao desafio da dinâmica e anexando sua autoavaliação conceitual.
                            </p>
                          </div>

                          <div className="p-3 bg-white/90 rounded-xl border border-emerald-200 space-y-1 shadow-2xs">
                            <span className="text-[10px] font-extrabold uppercase text-emerald-800 block">
                              2. Acompanhamento em Sala
                            </span>
                            <p className="text-slate-700 leading-relaxed text-[11px]">
                              O professor circula validando as resoluções, verificando a argumentação oral dos alunos e anotando a evolução na competência {moment3.skill_code}.
                            </p>
                          </div>

                          <div className="p-3 bg-white/90 rounded-xl border border-emerald-200 space-y-1 shadow-2xs">
                            <span className="text-[10px] font-extrabold uppercase text-emerald-800 block">
                              3. Arquivamento no Portfólio
                            </span>
                            <p className="text-slate-700 leading-relaxed text-[11px]">
                              As produções são formalmente anexadas na pasta/caderno individual de Portfólio de cada aluno, servindo como documento de desenvolvimento formativo.
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* 5. Diferenciação Pedagógica (ZDP) */}
                      {(m4Item.Scaffolding || m4Item.Challenge) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          {m4Item.Scaffolding && (
                            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
                              <strong className="text-amber-900 font-bold block flex items-center gap-1 text-[11px]">
                                <span>🌱</span> Apoio Pedagógico (Scaffolding):
                              </strong>
                              <p className="text-amber-950 text-[11px] leading-relaxed">
                                {m4Item.Scaffolding}
                              </p>
                            </div>
                          )}
                          {m4Item.Challenge && (
                            <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1">
                              <strong className="text-indigo-900 font-bold block flex items-center gap-1 text-[11px]">
                                <span>🚀</span> Desafio de Aprofundamento (Challenge):
                              </strong>
                              <p className="text-indigo-950 text-[11px] leading-relaxed">
                                {m4Item.Challenge}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* CHECKLIST RÁPIDO DAS COMPETÊNCIAS-ALVO PARA FECHAMENTO DA AULA (MOMENTO 4) */}
                <div className="p-4 rounded-2xl bg-emerald-950 text-white space-y-2.5 border border-emerald-800 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <strong className="text-xs font-black uppercase tracking-wider">
                        Checklist Rápido de Fechamento • Competências-Alvo (15 min)
                      </strong>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-800 text-emerald-200">
                      {selectedTargetSkillCodes.filter((c) => moment4Checklist[c] !== false).length} / {selectedTargetSkillCodes.length} verificadas
                    </span>
                  </div>

                  {selectedTargetSkillCodes.length === 0 ? (
                    <p className="text-xs text-emerald-200">
                      Selecione alunos ou um agrupamento ZDP para listar as competências-alvo deste fechamento.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {selectedTargetSkillCodes.map((code) => {
                        const node = ATIVA_COMPETENCY_TREE.find((c) => c.code === code);
                        const isChecked = moment4Checklist[code] !== false;
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() =>
                              setMoment4Checklist((prev) => ({
                                ...prev,
                                [code]: !isChecked,
                              }))
                            }
                            className={`p-2.5 rounded-xl border text-left transition flex items-start gap-2.5 cursor-pointer ${
                              isChecked
                                ? 'bg-emerald-900/90 border-emerald-500 text-white'
                                : 'bg-emerald-950/60 border-emerald-800/80 text-emerald-300/70'
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded flex items-center justify-center shrink-0 mt-0.5 border ${
                                isChecked
                                  ? 'bg-emerald-400 border-emerald-300 text-slate-950'
                                  : 'border-emerald-700 bg-transparent'
                              }`}
                            >
                              {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                            <div className="min-w-0 text-xs">
                              <span className="font-black text-emerald-300 block">{code}</span>
                              <span className="text-[11px] leading-snug block text-emerald-100">
                                {node?.name || 'Competência avaliada na sistematização e portfólio'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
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
                <span className="text-slate-500">Data da Aula:</span>
                <span className="font-bold text-slate-800">
                  {formatFullDateBR(createdLessonPlan.date)}
                </span>
              </div>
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
              {onStartClassroomMode && createdLessonPlan && (
                <button
                  type="button"
                  onClick={() => {
                    const planToStart = createdLessonPlan;
                    setPlanCreatedModalOpen(false);
                    onStartClassroomMode(planToStart);
                  }}
                  className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm transition cursor-pointer flex items-center justify-center gap-2 shadow-sm"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Iniciar Aula (Modo Sala de Aula)</span>
                </button>
              )}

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
      {/* PORTAL EDITORIAL DE IMPRESSÃO MULTI-PÁGINA DO PLANO DE AULA               */}
      {/* ========================================================================= */}
      <PrintableLessonPlan
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        plan={{
          title:
            createdLessonPlan?.title ||
            `Plano ZDP (${formatDateBR(selectedPlanningDate)}): ${
              moment3?.activity_name || moment2?.activity_name || 'Aula Integrada ATIVA'
            }`,
          date: selectedPlanningDate,
          class_name: selectedClass?.name || 'Turma 101',
          teacher_name: currentUser?.name || 'Educador ATIVA',
          total_duration_minutes: totalAllocatedMinutes,
          primary_track: selectedTrack,
          target_skills: selectedTargetSkillCodes,
          target_student_names: students
            .filter((s) => selectedStudentIds.includes(s.id))
            .map((s) => s.name),
          moments: {
            moment1: moment1
              ? {
                  moment: 1,
                  moment_name: 'Momento 1: Acolhimento e Engajamento',
                  activity_id: moment1.activity_id,
                  activity_name: moment1.activity_name,
                  duration_minutes: m1Duration,
                  materials: moment1.materials,
                  description: moment1.description,
                  step_by_step: moment1.step_by_step,
                  execution_steps: moment1.execution_steps,
                  media_resources: moment1.media_resources,
                  links: moment1.links,
                }
              : null,
            moment2: moment2
              ? {
                  moment: 2,
                  moment_name: 'Momento 2: Habilidades para a Vida (Socioemocional)',
                  activity_id: moment2.activity_id,
                  activity_name: moment2.activity_name,
                  skill_code: moment2.skill_code,
                  track: moment2.track || 'Habilidades para a Vida',
                  duration_minutes: m2Duration,
                  materials: moment2.materials,
                  description: moment2.description,
                  step_by_step: moment2.step_by_step,
                  execution_steps: moment2.execution_steps,
                  media_resources: moment2.media_resources,
                  links: moment2.links,
                }
              : null,
            moment3: moment3
              ? {
                  moment: 3,
                  moment_name: 'Momento 3: Laboratório Prático & Concreto (ZDP)',
                  activity_id: moment3.activity_id,
                  activity_name: moment3.activity_name,
                  skill_code: moment3.skill_code || selectedTargetSkillCodes[0],
                  track: selectedTrack,
                  duration_minutes: m3Duration,
                  materials: moment3.materials,
                  description: moment3.description,
                  scaffolding: moment3.scaffolding,
                  challenge: moment3.challenge,
                  step_by_step: moment3.step_by_step,
                  execution_steps: moment3.execution_steps,
                  media_resources: moment3.media_resources,
                  links: moment3.links,
                }
              : null,
            moment4: moment4
              ? {
                  moment: 4,
                  moment_name: 'Momento 4: Revisão e Sistematização (Portfólio)',
                  activity_id: moment4.activity_id,
                  activity_name: moment4.activity_name,
                  duration_minutes: m4Duration,
                  materials: moment4.materials,
                  description: moment4.description,
                  step_by_step: moment4.step_by_step,
                  execution_steps: moment4.execution_steps,
                  media_resources: moment4.media_resources,
                  links: moment4.links,
                }
              : null,
          },
        }}
      />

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
                  {activityDetailModalItem.item.name || activityDetailModalItem.item.Nome_da_Atividade || activityDetailModalItem.item['Nome da Atividade']}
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
                  <span>{activityDetailModalItem.item.Quantidade_de_alunos || (activityDetailModalItem.item as any)['Quantidade de alunos'] || 'Turma inteira'}</span>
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

                const modalMomentos: ActivityMomentItem[] =
                  (activityDetailModalItem.item.momentos_detalhados && activityDetailModalItem.item.momentos_detalhados.length > 0)
                    ? activityDetailModalItem.item.momentos_detalhados
                    : (modalParsed.momentos && modalParsed.momentos.length > 0)
                    ? modalParsed.momentos
                    : [
                        activityDetailModalItem.item['Momento 1 da Atividade'] || activityDetailModalItem.item.momento_1_atividade
                          ? (() => {
                              const raw = String(activityDetailModalItem.item['Momento 1 da Atividade'] || activityDetailModalItem.item.momento_1_atividade);
                              const match = raw.match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
                              return { title: match ? match[1].trim() : '1º Momento da Atividade', text: match ? match[2].trim() : raw.trim() };
                            })()
                          : null,
                        activityDetailModalItem.item['Momento 2 da Atividade'] || activityDetailModalItem.item.momento_2_atividade
                          ? (() => {
                              const raw = String(activityDetailModalItem.item['Momento 2 da Atividade'] || activityDetailModalItem.item.momento_2_atividade);
                              const match = raw.match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
                              return { title: match ? match[1].trim() : '2º Momento da Atividade', text: match ? match[2].trim() : raw.trim() };
                            })()
                          : null,
                        activityDetailModalItem.item['Momento 3 da Atividade'] || activityDetailModalItem.item.momento_3_atividade
                          ? (() => {
                              const raw = String(activityDetailModalItem.item['Momento 3 da Atividade'] || activityDetailModalItem.item.momento_3_atividade);
                              const match = raw.match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
                              return { title: match ? match[1].trim() : '3º Momento da Atividade', text: match ? match[2].trim() : raw.trim() };
                            })()
                          : null,
                      ].filter(Boolean) as ActivityMomentItem[];

                const rawModalDesc =
                  activityDetailModalItem.item['Descrição da Atividade'] ||
                  activityDetailModalItem.item.descricao_atividade ||
                  modalParsed.descricao ||
                  '';
                const modalDesc = (modalMomentos.length > 0 && rawModalDesc.includes(modalMomentos[0].text.slice(0, 30)))
                  ? ''
                  : rawModalDesc;

                const rawModalObj =
                  modalParsed.objetivo ||
                  activityDetailModalItem.item.Objetivo ||
                  activityDetailModalItem.item.objetivo ||
                  (activityDetailModalItem.item.track === 'Descoberta' ? (activityDetailModalItem.item['Objetivos da Atividade'] || activityDetailModalItem.item.Objetivos_da_Atividade || '') : '') ||
                  (modalMomentos.length > 0 || modalDesc ? '' : (activityDetailModalItem.item.detailed_description || activityDetailModalItem.item.Objetivos_da_Atividade || ''));
                const modalObj = (rawModalObj && rawModalObj !== modalDesc) ? rawModalObj : '';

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

                    {/* 5. Registro no Portfólio do Aluno (quando presente ou momento 4) */}
                    {(activityDetailModalItem.item.registro_portfolio || activityDetailModalItem.item.Registro_no_Portfolio || activityDetailModalItem.moment === 4) && (
                      <div className="p-4 bg-emerald-50/80 rounded-2xl border border-emerald-300 space-y-1.5">
                        <strong className="text-emerald-950 block font-bold text-xs uppercase tracking-wider flex items-center gap-1.5">
                          <FolderKanban className="w-4 h-4 text-emerald-700" />
                          <span>Como Será Registrado & Registro no Portfólio do Aluno:</span>
                        </strong>
                        <p className="text-emerald-950 leading-relaxed whitespace-pre-line text-xs font-medium">
                          {activityDetailModalItem.item.registro_portfolio || activityDetailModalItem.item.Registro_no_Portfolio || 'Cada estudante elabora sua síntese autoral e anexa ao caderno/pasta de Portfólio. O professor avalia e valida as atividades de cada aluno trabalhadas em sala de aula e formaliza o registro da competência.'}
                        </p>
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

              {/* Mídia, Vídeos YouTube, Links Externos e Folha Imprimível A4 */}
              <ActivityMediaBar
                mediaResources={
                  activityDetailModalItem.item.mediaResources ||
                  activityDetailModalItem.item.media_resources
                }
                links={
                  activityDetailModalItem.item.Links ||
                  activityDetailModalItem.item.links ||
                  (activityDetailModalItem.item as any).Link ||
                  (activityDetailModalItem.item as any).link
                }
                extraTexts={[
                  activityDetailModalItem.item.Materiais,
                  activityDetailModalItem.item.Objetivos_da_Atividade,
                  activityDetailModalItem.item.Resumo,
                  activityDetailModalItem.item.detailed_description,
                ]}
                requiresPrintableSheet={
                  activityDetailModalItem.moment !== 1 &&
                  isPrintableItem(activityDetailModalItem.item)
                }
                isStudent={isStudentUser}
                showHeading
                contextTitle={String(
                  activityDetailModalItem.item.name ||
                    activityDetailModalItem.item.Nome_da_Atividade ||
                    activityDetailModalItem.item['Nome da Atividade'] ||
                    ''
                )}
                onOpenPrintableSheet={() => {
                  const targetItem = activityDetailModalItem.item;
                  setActivityDetailModalItem(null);
                  setPrintableModalTarget({
                    activityId: String(
                      targetItem.id ||
                        targetItem.ID ||
                        targetItem.name ||
                        targetItem.Nome_da_Atividade
                    ),
                    activityTitle: String(
                      targetItem.name ||
                        targetItem.Nome_da_Atividade ||
                        targetItem['Nome da Atividade'] ||
                        'Atividade'
                    ),
                    track: selectedTrack,
                    activity: targetItem,
                  });
                }}
              />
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
                    currentFixed.activity_name === (activityDetailModalItem.item.name || activityDetailModalItem.item.Nome_da_Atividade || activityDetailModalItem.item['Nome da Atividade']));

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

      {/* Modal Editorial de Folha Imprimível A4 + Gabarito Docente */}
      {printableModalTarget && !isStudentUser && (
        <PrintableSheetModal
          isOpen={Boolean(printableModalTarget)}
          onClose={() => setPrintableModalTarget(null)}
          activityId={printableModalTarget.activityId}
          activityTitle={printableModalTarget.activityTitle}
          track={printableModalTarget.track}
          currentUser={currentUser}
        />
      )}
    </div>
  );
};
