import React, { useState, useEffect } from 'react';
import {
  Compass,
  Sparkles,
  Users,
  CheckCircle2,
  Clock,
  BookOpen,
  ArrowRight,
  Send,
  Layers,
  HelpCircle,
  TrendingUp,
  Award,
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
  ChevronRight,
  X,
  FileText,
} from 'lucide-react';
import type {
  Activity,
  ClassRoom,
  KnowledgeTrack,
  LessonPlan,
  PedagogicalComment,
  Student,
  User,
  ZDPRecommendationResponse,
} from '../types/index.ts';
import { ATIVA_COMPETENCY_TREE, ATIVA_TRACKS } from '../data/ativaMatrix.ts';
import {
  BANCO_DE_RECURSOS_ATIVIDADES,
  getActivitiesFromBank,
  convertResourceToActivity,
  type ResourceBankActivity,
} from '../data/bancoDeRecursos.ts';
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

export const ActivityPlanner: React.FC<ActivityPlannerProps> = ({
  students,
  classes,
  currentUser,
  preselectedSkill,
  onActivitySaved,
  onNavigateToLessonPlans,
}) => {
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [guestActionTitle, setGuestActionTitle] = useState('Criação de Atividades');
  const [selectedTrack, setSelectedTrack] = useState<KnowledgeTrack>('Leitura');
  const [selectedSkillCode, setSelectedSkillCode] = useState<string>(
    preselectedSkill || 'L2'
  );
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || 'class-1');
  const [recommendation, setRecommendation] = useState<ZDPRecommendationResponse | null>(null);
  const [loadingRecommendation, setLoadingRecommendation] = useState(false);

  // AI Generator state
  const [aiPrompt, setAiPrompt] = useState('');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [isSavingActivity, setIsSavingActivity] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);

  // Active activity (focal)
  const [activeActivity, setActiveActivity] = useState<Activity | null>(null);

  // ================= ESTRUTURA MODULAR DOS 4 MOMENTOS DA AULA =================
  const [moment1, setMoment1] = useState<{
    activity_name: string;
    duration: number;
    description: string;
    materials: string[];
  }>({
    activity_name: 'Preparação do Ambiente e Materiais Concretos',
    duration: 10,
    description:
      'Organizar as carteiras em ilhas de 4 alunos para favorecer a cooperação. Distribuir previamente os materiais manipulativos e as fichas de registro.',
    materials: ['Cartões ilustrados ATIVA', 'Material manipulável concreto', 'Fichas de registro'],
  });

  const [moment2, setMoment2] = useState<{
    activity_id?: string;
    activity_name: string;
    duration: number;
    description: string;
    skill_code?: string;
    track?: KnowledgeTrack;
    materials: string[];
  }>({
    activity_name: 'Primeiro Momento: Acolhimento e Engajamento',
    duration: 15,
    description:
      'Roda de acolhida para ativar conhecimentos prévios. O professor apresenta a história problematizadora do mascote e lança o enigma disparador.',
    materials: ['Mascote mediador', 'Cartaz disparador'],
  });

  const [moment3, setMoment3] = useState<{
    activity_id?: string;
    activity_name: string;
    duration: number;
    description: string;
    skill_code?: string;
    track?: KnowledgeTrack;
    materials: string[];
    scaffolding?: string;
    challenge?: string;
  }>({
    activity_name: 'Segundo Momento: Laboratório Prático & Concreto',
    duration: 40,
    description:
      'Trabalho prático colaborativo em pequenos grupos ou duplas. Os alunos manipulam materiais concretos e cartões para solucionar o desafio com mediação docente.',
    materials: ['Kits concretos de investigação', 'Caderno de descobertas'],
    scaffolding: 'Fornecer fichas escalonadas com pistas visuais e contagem assistida.',
    challenge: 'Propor que criem uma nova variação do enigma para outra dupla resolver.',
  });

  const [moment4, setMoment4] = useState<{
    activity_name: string;
    duration: number;
    description: string;
    materials: string[];
  }>({
    activity_name: 'Revisão e Sistematização Coletiva',
    duration: 15,
    description:
      'Socialização das estratégias encontradas pelas duplas. O professor sintetiza a competência no quadro e orienta o registro fotográfico no portfólio.',
    materials: ['Mural coletivo', 'Registro no portfólio'],
  });

  // Rastreamento de Tempo Total: Limite estrito de 90 minutos (01:30h)
  const totalAllocatedMinutes = moment1.duration + moment2.duration + moment3.duration + moment4.duration;
  const isTimeValid = totalAllocatedMinutes <= 90;

  // Modal para Adicionar Atividade a um Momento específico
  const [modalTargetMoment, setModalTargetMoment] = useState<1 | 2 | 3 | 4 | null>(null);
  const [modalTab, setModalTab] = useState<'bank' | 'ai'>('bank');
  const [modalAiPrompt, setModalAiPrompt] = useState('');
  const [isModalGeneratingAi, setIsModalGeneratingAi] = useState(false);
  const [modalGeneratedActivity, setModalGeneratedActivity] = useState<ResourceBankActivity | null>(null);

  // Modal de Confirmação do Plano de Aula Gerado
  const [planCreatedModalOpen, setPlanCreatedModalOpen] = useState(false);
  const [createdLessonPlan, setCreatedLessonPlan] = useState<LessonPlan | null>(null);
  const [isSavingLessonPlan, setIsSavingLessonPlan] = useState(false);
  const [isExportingSheets, setIsExportingSheets] = useState(false);
  const [sheetsUrl, setSheetsUrl] = useState<string | null>(null);
  const [sheetsError, setSheetsError] = useState<string | null>(null);

  // Pedagogical Comments & Supervision
  const [comments, setComments] = useState<PedagogicalComment[]>([]);
  const [newCommentText, setNewCommentText] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);

  // Role check: Professors cannot delete comments
  const isTeacher =
    currentUser?.role === 'PROFESSOR' ||
    currentUser?.role === 'teacher' ||
    currentUser?.role?.toUpperCase() === 'PROFESSOR' ||
    currentUser?.role?.toUpperCase() === 'TEACHER';
  const canDeleteComment = !isTeacher;

  useEffect(() => {
    async function loadComments() {
      try {
        const data = await api.getComments(activeActivity?.id || 'act-1');
        setComments(data);
      } catch (err) {
        console.error('Erro ao carregar comentários:', err);
      }
    }
    loadComments();
  }, [activeActivity?.id]);

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;
    setIsPostingComment(true);

    try {
      const created = await api.addComment({
        activity_id: activeActivity?.id || 'act-1',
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

  useEffect(() => {
    if (preselectedSkill) {
      setSelectedSkillCode(preselectedSkill);
      const matched = ATIVA_COMPETENCY_TREE.find((c) => c.code === preselectedSkill);
      if (matched) setSelectedTrack(matched.track);
    }
  }, [preselectedSkill]);

  // Default select the first 3 students
  useEffect(() => {
    if (students.length > 0 && selectedStudentIds.length === 0) {
      setSelectedStudentIds(students.slice(0, 3).map((s) => s.id));
    }
  }, [students]);

  // Load recommendation when skill or students change
  useEffect(() => {
    if (selectedSkillCode && selectedStudentIds.length > 0) {
      setLoadingRecommendation(true);
      api
        .recommendActivity(selectedStudentIds, selectedSkillCode)
        .then((data) => {
          setRecommendation(data);
          const act = data.recommended_activity || data.activity || null;
          setActiveActivity(act);

          // Atualiza automaticamente o Momento 3 (Laboratório) com a competência focal selecionada
          if (act) {
            setMoment3((prev) => ({
              ...prev,
              activity_id: act.id,
              activity_name: act.activity_name || act.title || 'Oficina ZDP',
              duration: 40,
              description: act.full_guide?.second_moment || act.description,
              skill_code: act.skill_code,
              track: act.track,
              materials: Array.isArray(act.materials) ? act.materials : [String(act.materials)],
              scaffolding: act.differentiation?.support,
              challenge: act.differentiation?.challenge,
            }));

            // Atualiza preparação e revisão
            if (act.full_guide?.preparation) {
              setMoment1((prev) => ({ ...prev, description: act.full_guide.preparation }));
            }
            if (act.full_guide?.review) {
              setMoment4((prev) => ({ ...prev, description: act.full_guide.review }));
            }
          }
        })
        .catch((err) => console.error(err))
        .finally(() => setLoadingRecommendation(false));
    }
  }, [selectedSkillCode, selectedStudentIds]);

  const handleTrackChange = (track: KnowledgeTrack) => {
    setSelectedTrack(track);
    const comps = ATIVA_COMPETENCY_TREE.filter((c) => c.track === track);
    if (comps.length > 0) {
      setSelectedSkillCode(comps[0].code);
    }
  };

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((sId) => sId !== id) : [...prev, id]
    );
  };

  // AI Generation with Gemini via backend
  const handleGenerateWithAi = async () => {
    if (currentUser?.isExternalGuest) {
      setGuestActionTitle('Geração de Atividades com IA');
      setGuestModalOpen(true);
      return;
    }

    setIsGeneratingAi(true);
    setSaveSuccessMessage(null);
    try {
      const generated = await api.generateAiActivity({
        prompt: aiPrompt,
        skill_code: selectedSkillCode,
        target_students: selectedStudentIds,
      });

      setActiveActivity(generated);

      // Encaixa no Momento 3 (Laboratório)
      setMoment3({
        activity_id: generated.id,
        activity_name: generated.activity_name || generated.title || 'Laboratório Ativo',
        duration: 40,
        description: generated.full_guide?.second_moment || generated.description,
        skill_code: generated.skill_code,
        track: generated.track,
        materials: Array.isArray(generated.materials) ? generated.materials : [String(generated.materials)],
        scaffolding: generated.differentiation?.support,
        challenge: generated.differentiation?.challenge,
      });

      if (generated.full_guide?.first_moment) {
        setMoment2((prev) => ({
          ...prev,
          description: generated.full_guide.first_moment,
        }));
      }

      setSaveSuccessMessage('Nova atividade gerada com sucesso pela IA e encaixada no Momento 3 (Laboratório)!');
      setTimeout(() => setSaveSuccessMessage(null), 4000);
    } catch (err: any) {
      if (err.message && err.message.includes('suporte')) {
        setGuestActionTitle('Geração de Atividades');
        setGuestModalOpen(true);
      } else {
        alert(err.message || 'Erro ao gerar atividade com IA.');
      }
    } finally {
      setIsGeneratingAi(false);
    }
  };

  // Save activity to database
  const handleSaveToBank = async () => {
    if (!activeActivity) return;

    if (currentUser?.isExternalGuest) {
      setGuestActionTitle('Salvar Atividade no Banco');
      setGuestModalOpen(true);
      return;
    }

    setIsSavingActivity(true);
    setSaveSuccessMessage(null);
    try {
      const saved = await api.saveActivity(activeActivity);
      if (onActivitySaved) onActivitySaved(saved);
      setSaveSuccessMessage('Atividade salva com sucesso no Banco de Atividades ATIVA!');
      setTimeout(() => setSaveSuccessMessage(null), 4000);
    } catch (err: any) {
      if (err.message && err.message.includes('suporte')) {
        setGuestActionTitle('Salvar Atividade');
        setGuestModalOpen(true);
      } else {
        alert(err.message || 'Erro ao salvar atividade.');
      }
    } finally {
      setIsSavingActivity(false);
    }
  };

  // Encaixar atividade escolhida em um momento específico
  const handleSlotActivityIntoMoment = (
    targetMoment: 1 | 2 | 3 | 4,
    act: ResourceBankActivity | Activity
  ) => {
    const anyAct = act as any;
    const actName: string = anyAct.name || anyAct.activity_name || anyAct.title || 'Atividade ZDP';
    const desc: string = anyAct.detailed_description || anyAct.description || '';
    const mats: string[] = Array.isArray(anyAct.materials) ? anyAct.materials : [String(anyAct.materials || '')];
    const duration: number = Number(anyAct.suggested_duration_minutes || anyAct.duration_minutes || (targetMoment === 2 ? 15 : 40));
    const skillCode: string = anyAct.competency_code || anyAct.skill_code || selectedSkillCode;
    const scaffolding: string | undefined = anyAct.scaffolding || anyAct.differentiation?.support;
    const challenge: string | undefined = anyAct.challenge || anyAct.differentiation?.challenge;

    if (targetMoment === 1) {
      setMoment1({
        activity_name: actName,
        duration: Math.min(duration, 15),
        description: desc,
        materials: mats,
      });
    } else if (targetMoment === 2) {
      setMoment2({
        activity_id: anyAct.id || anyAct.ID,
        activity_name: actName,
        duration: Math.min(duration, 20),
        description: desc,
        skill_code: skillCode,
        track: anyAct.track || selectedTrack,
        materials: mats,
      });
    } else if (targetMoment === 3) {
      setMoment3({
        activity_id: anyAct.id || anyAct.ID,
        activity_name: actName,
        duration: Math.min(duration, 50),
        description: desc,
        skill_code: skillCode,
        track: anyAct.track || selectedTrack,
        materials: mats,
        scaffolding: scaffolding,
        challenge: challenge,
      });
    } else if (targetMoment === 4) {
      setMoment4({
        activity_name: actName,
        duration: Math.min(duration, 20),
        description: desc,
        materials: mats,
      });
    }

    setModalTargetMoment(null);
    setSaveSuccessMessage(`Atividade "${actName}" encaixada no Momento ${targetMoment}!`);
    setTimeout(() => setSaveSuccessMessage(null), 3000);
  };

  // Gerar com IA dentro do Modal de Momento
  const handleModalGenerateAi = async () => {
    if (!modalTargetMoment) return;
    setIsModalGeneratingAi(true);

    try {
      const generated = await api.generateMomentActivity({
        moment: modalTargetMoment,
        skill_code: selectedSkillCode,
        student_ids: selectedStudentIds,
        max_duration: modalTargetMoment === 2 ? 15 : 40,
        custom_prompt: modalAiPrompt,
      });
      setModalGeneratedActivity(generated);
    } catch (err: any) {
      alert(err.message || 'Erro ao gerar atividade com IA.');
    } finally {
      setIsModalGeneratingAi(false);
    }
  };

  // ================= AÇÃO FINAL: GERAR PLANO DE AULA =================
  const handleGenerateLessonPlan = async () => {
    if (!isTimeValid) {
      alert('A duração total da aula excede 90 minutos (01:30h). Por favor, ajuste o tempo das atividades antes de gerar o plano.');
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

    const selectedClass = classes.find((c) => c.id === selectedClassId) || classes[0];
    const targetedStudents = students.filter((s) => selectedStudentIds.includes(s.id));
    const targetStudentNames = targetedStudents.map((s) => s.name);
    const currentYear = new Date().getFullYear();

    const planPayload: Partial<LessonPlan> = {
      title: `Plano de Aula: ${activeActivity?.activity_name || activeActivity?.title || 'Oficina ZDP'}`,
      class_id: selectedClass?.id || 'class-1',
      class_name: selectedClass?.name || 'Turma 2º Ano A',
      teacher_id: currentUser?.id || 'teacher-1',
      teacher_name: currentUser?.name || 'Educador ATIVA',
      date: new Date().toISOString().split('T')[0],
      week_range: `Semana ${Math.ceil(new Date().getDate() / 7)} (${currentYear})`,
      target_student_ids: selectedStudentIds,
      target_student_names: targetStudentNames,
      primary_track: selectedTrack,
      target_skills: [selectedSkillCode],
      total_duration_minutes: totalAllocatedMinutes,
      moments: {
        moment1: {
          moment: 1,
          moment_name: 'Momento 1: Preparação do Ambiente e Materiais',
          activity_name: moment1.activity_name,
          duration_minutes: moment1.duration,
          materials: moment1.materials,
          description: moment1.description,
        },
        moment2: {
          moment: 2,
          moment_name: 'Momento 2: Acolhimento e Engajamento',
          activity_id: moment2.activity_id,
          activity_name: moment2.activity_name,
          skill_code: moment2.skill_code,
          track: moment2.track,
          duration_minutes: moment2.duration,
          materials: moment2.materials,
          description: moment2.description,
        },
        moment3: {
          moment: 3,
          moment_name: 'Momento 3: Laboratório Prático & Concreto',
          activity_id: moment3.activity_id,
          activity_name: moment3.activity_name,
          skill_code: moment3.skill_code || selectedSkillCode,
          track: moment3.track || selectedTrack,
          duration_minutes: moment3.duration,
          materials: moment3.materials,
          description: moment3.description,
          scaffolding: moment3.scaffolding,
          challenge: moment3.challenge,
        },
        moment4: {
          moment: 4,
          moment_name: 'Momento 4: Revisão e Sistematização Coletiva',
          activity_name: moment4.activity_name,
          duration_minutes: moment4.duration,
          materials: moment4.materials,
          description: moment4.description,
        },
      },
      general_notes: `Plano modular de ${totalAllocatedMinutes} minutos alinhado à BNCC e aos princípios vygotskianos. Respeita o teto de 01:30h.`,
    };

    try {
      const saved = await api.saveLessonPlan(planPayload);
      setCreatedLessonPlan(saved);
      setPlanCreatedModalOpen(true);
    } catch (err: any) {
      if (err.message && err.message.includes('suporte')) {
        setGuestActionTitle('Salvar Plano de Aula');
        setGuestModalOpen(true);
      } else {
        alert(err.message || 'Erro ao salvar plano de aula.');
      }
    } finally {
      setIsSavingLessonPlan(false);
    }
  };

  // Exportar para o Google Sheets direto do modal de confirmação
  const handleExportCreatedPlanToSheets = async () => {
    if (!createdLessonPlan) return;
    setIsExportingSheets(true);
    setSheetsError(null);

    try {
      const token = getCachedGoogleAccessToken();
      if (!token) {
        throw new Error(
          'Para exportar diretamente para sua planilha no Google Sheets, é necessário estar conectado com sua Conta Google autêntica.'
        );
      }

      const res = await exportLessonPlanToGoogleSheets(createdLessonPlan, token);
      setSheetsUrl(res.spreadsheetUrl);

      // Atualiza plano com URL do sheets
      const updatedPlan: LessonPlan = {
        ...createdLessonPlan,
        google_sheets_url: res.spreadsheetUrl,
        google_sheets_synced: true,
      };
      await api.saveLessonPlan(updatedPlan);
      setCreatedLessonPlan(updatedPlan);
    } catch (err: any) {
      console.error('Erro na exportação para Google Sheets:', err);
      setSheetsError(err.message || 'Falha ao sincronizar com o Google Sheets.');
    } finally {
      setIsExportingSheets(false);
    }
  };

  const trackCompetencies = ATIVA_COMPETENCY_TREE.filter((c) => c.track === selectedTrack);
  const selectedCompetency = ATIVA_COMPETENCY_TREE.find((c) => c.code === selectedSkillCode);

  // Atividades recomendadas pelo Banco de Recursos para os Momentos 2 e 3
  const bankActivitiesForMoment2 = getActivitiesFromBank(2, selectedSkillCode, selectedTrack);
  const bankActivitiesForMoment3 = getActivitiesFromBank(3, selectedSkillCode, selectedTrack);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-slate-900 font-['Outfit']">
              Planejador ZDP & Atividades Modulares (4 Momentos)
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 font-semibold border border-amber-200 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>4 Momentos ATIVA</span>
            </span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 font-semibold border border-blue-200 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              <span>Máx. 01:30h (90 min)</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Planejamento estruturado nos 4 momentos da metodologia ATIVA. Encaixe diferentes atividades do banco infinito ou gere com IA, respeitando o teto de 90 minutos e a ZDP dos alunos selecionados.
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onNavigateToLessonPlans && (
            <button
              onClick={onNavigateToLessonPlans}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
            >
              <Calendar className="w-4 h-4 text-slate-500" />
              <span>Ver Planos da Semana</span>
            </button>
          )}

          <button
            onClick={handleGenerateWithAi}
            disabled={isGeneratingAi}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs shadow-md shadow-blue-500/25 transition cursor-pointer disabled:opacity-50"
          >
            {isGeneratingAi ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Gerando com IA...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Gerar Nova Atividade com IA</span>
              </>
            )}
          </button>
        </div>
      </div>

      {saveSuccessMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl text-xs text-emerald-900 font-bold flex items-center gap-2.5 shadow-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{saveSuccessMessage}</span>
        </div>
      )}

      {/* Grid: Selectors & AI Prompt */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Side: Track & Competency Selector + Students Selection (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          {/* 1. Selecionar Trilha e Competência */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-4">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
              1. Selecionar Trilha e Competência
            </span>

            {/* Tracks Pills */}
            <div className="flex flex-wrap gap-1.5">
              {ATIVA_TRACKS.map((trk) => (
                <button
                  key={trk.id}
                  onClick={() => handleTrackChange(trk.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    selectedTrack === trk.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {trk.name}
                </button>
              ))}
            </div>

            {/* Competencies Dropdown */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Competência-Alvo (ZDP):
              </label>
              <select
                value={selectedSkillCode}
                onChange={(e) => setSelectedSkillCode(e.target.value)}
                className="w-full text-xs font-bold p-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                {trackCompetencies.map((comp) => (
                  <option key={comp.code} value={comp.code}>
                    {comp.code} - {comp.name} ({comp.level})
                  </option>
                ))}
              </select>
            </div>

            {selectedCompetency && (
              <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-blue-900">{selectedCompetency.name}</span>
                  <LevelBadge level={selectedCompetency.level} size="sm" />
                </div>
                <p className="text-slate-600 text-[11px] leading-relaxed">
                  {selectedCompetency.description}
                </p>
              </div>
            )}
          </div>

          {/* 2. Selecionar Estudantes e Turma */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                2. Turma e Estudantes ({selectedStudentIds.length})
              </span>
              <button
                type="button"
                onClick={() => setSelectedStudentIds(students.map((s) => s.id))}
                className="text-[11px] text-blue-600 hover:underline font-semibold cursor-pointer"
              >
                Todos
              </button>
            </div>

            {/* Class Selector */}
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full text-xs font-semibold p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.grade_level})
                </option>
              ))}
            </select>

            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {students.map((std) => {
                const isChecked = selectedStudentIds.includes(std.id);
                return (
                  <div
                    key={std.id}
                    onClick={() => toggleStudent(std.id)}
                    className={`p-2.5 rounded-xl border transition flex items-center justify-between gap-2 cursor-pointer ${
                      isChecked
                        ? 'bg-blue-50/60 border-blue-400 font-semibold'
                        : 'bg-white border-slate-200 hover:border-slate-300 opacity-75'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={std.avatar}
                        alt={std.name}
                        className="w-7 h-7 rounded-full object-cover shrink-0"
                      />
                      <span className="text-xs text-slate-900 truncate">{std.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <LevelBadge level={std.current_level} size="sm" />
                      <div
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center ${
                          isChecked ? 'bg-blue-600 text-white' : 'border border-slate-300'
                        }`}
                      >
                        {isChecked && <Check className="w-2.5 h-2.5" />}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sugestões Inteligentes da IA para Encaixe nos Momentos 2 e 3 */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Sugestões Rápidas do Banco</span>
              </span>
              <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">
                ZDP Alinhada
              </span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Atividades do banco selecionadas para a competência e alunos da aula:
            </p>

            <div className="space-y-2">
              {/* Sugestão Momento 2 */}
              {bankActivitiesForMoment2.slice(0, 1).map((item) => (
                <div key={item.id} className="p-3 rounded-2xl bg-blue-50/50 border border-blue-200 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-blue-900 line-clamp-1">{item.name}</span>
                    <span className="text-[10px] font-semibold text-blue-700 bg-blue-100 px-2 py-0.2 rounded-md shrink-0">
                      Momento 2 ({item.suggested_duration_minutes}m)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 line-clamp-2">{item.detailed_description}</p>
                  <button
                    onClick={() => handleSlotActivityIntoMoment(2, item)}
                    className="w-full py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Encaixar no Momento 2 (Acolhimento)</span>
                  </button>
                </div>
              ))}

              {/* Sugestão Momento 3 */}
              {bankActivitiesForMoment3.slice(0, 1).map((item) => (
                <div key={item.id} className="p-3 rounded-2xl bg-indigo-50/50 border border-indigo-200 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-indigo-900 line-clamp-1">{item.name}</span>
                    <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-100 px-2 py-0.2 rounded-md shrink-0">
                      Momento 3 ({item.suggested_duration_minutes}m)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 line-clamp-2">{item.detailed_description}</p>
                  <button
                    onClick={() => handleSlotActivityIntoMoment(3, item)}
                    className="w-full py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Encaixar no Momento 3 (Laboratório)</span>
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* AI Prompt Input Card */}
          <div className="bg-gradient-to-br from-indigo-50 to-blue-50 p-5 rounded-3xl border border-indigo-200 space-y-3">
            <div className="flex items-center gap-1.5 text-indigo-900 text-xs font-extrabold">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Prompt Personalizado para a IA</span>
            </div>
            <textarea
              rows={3}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Ex.: Crie uma atividade prática com foco em jogos de tabuleiro reciclados para alunos com dificuldade em rimas."
              className="w-full text-xs p-3 rounded-xl border border-indigo-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
            />
            <button
              onClick={handleGenerateWithAi}
              disabled={isGeneratingAi}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>{isGeneratingAi ? 'Gerando Plano...' : 'Gerar com Inteligência Artificial'}</span>
            </button>
          </div>
        </div>

        {/* Right Side: 4 MOMENTOS DA METODOLOGIA ATIVA & DIFERENCIAÇÃO (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {activeActivity ? (
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
              {/* Activity Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                      Competência: {activeActivity.skill_code}
                    </span>
                    <LevelBadge level={activeActivity.required_level} size="sm" />
                    {activeActivity.created_by_ai && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-amber-500" />
                        <span>Gerada por IA</span>
                      </span>
                    )}
                  </div>

                  <h3 className="text-xl font-extrabold text-slate-900 font-['Outfit']">
                    {activeActivity.activity_name || activeActivity.title}
                  </h3>
                  <p className="text-xs text-slate-500">{activeActivity.description}</p>
                </div>

                {/* BOTÃO PARA SALVAR NO BANCO DE ATIVIDADES (EXIGIDO) */}
                <button
                  onClick={handleSaveToBank}
                  disabled={isSavingActivity}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition cursor-pointer self-start sm:self-auto shrink-0 disabled:opacity-50"
                  title="Salvar esta atividade no banco de atividades escolar"
                >
                  <Database className="w-4 h-4" />
                  <span>{isSavingActivity ? 'Salvando...' : 'Salvar no Banco de Atividades'}</span>
                </button>
              </div>

              {/* Quick Info Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/70 text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">
                    Duração Focal
                  </span>
                  <span className="font-extrabold text-slate-800">
                    {moment3.duration} minutos
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">
                    Agrupamento
                  </span>
                  <span className="font-extrabold text-slate-800">
                    {activeActivity.suggested_group_size || 'Duplas colaborativas'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">
                    Faixa Etária
                  </span>
                  <span className="font-extrabold text-slate-800">
                    {activeActivity.age_group || '7 a 9 anos'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">
                    Mascote Mediador
                  </span>
                  <span className="font-extrabold text-blue-700">
                    {activeActivity.character_mascot || 'Guima'}
                  </span>
                </div>
              </div>

              {/* RASTREADOR DE TEMPO VISÍVEL (MÁXIMO 90 MINUTOS / 01:30h) */}
              <div className={`p-4 rounded-2xl border transition ${
                isTimeValid
                  ? 'bg-gradient-to-r from-blue-50/60 to-indigo-50/60 border-blue-200'
                  : 'bg-rose-50 border-rose-300'
              }`}>
                <div className="flex items-center justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2">
                    <Clock className={`w-4 h-4 ${isTimeValid ? 'text-blue-600' : 'text-rose-600'}`} />
                    <span className="text-xs font-black text-slate-800 uppercase tracking-wide">
                      Rastreador de Tempo da Aula:
                    </span>
                    <strong className={`text-sm ${isTimeValid ? 'text-blue-900' : 'text-rose-800'}`}>
                      {totalAllocatedMinutes} / 90 min (01:30h)
                    </strong>
                  </div>

                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                    isTimeValid
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-rose-100 text-rose-800 border border-rose-300'
                  }`}>
                    {isTimeValid ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Tempo Regulamentar Válido</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-3 h-3" />
                        <span>Tempo Excedido em {totalAllocatedMinutes - 90} min!</span>
                      </>
                    )}
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="w-full bg-slate-200/80 rounded-full h-2.5 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 rounded-full ${
                      isTimeValid ? 'bg-gradient-to-r from-blue-500 to-indigo-600' : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.min((totalAllocatedMinutes / 90) * 100, 100)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1.5">
                  <span>M1: {moment1.duration}m • M2: {moment2.duration}m • M3: {moment3.duration}m • M4: {moment4.duration}m</span>
                  <span>{90 - totalAllocatedMinutes >= 0 ? `${90 - totalAllocatedMinutes} min restantes` : 'Reduza minutos nos momentos'}</span>
                </div>
              </div>

              {/* ESTRUTURA COMPLETA DOS 4 MOMENTOS DA METODOLOGIA ATIVA COM BOTÕES DE ADICIONAR ATIVIDADE */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <Compass className="w-4 h-4 text-blue-600" />
                    <span>Estrutura dos 4 Momentos da Metodologia ATIVA</span>
                  </h4>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Clique em [+ Adicionar Atividade] para trocar ou encaixar opções
                  </span>
                </div>

                <div className="space-y-3.5">
                  {/* Momento 1: Preparação */}
                  <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-black text-slate-900 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-[10px]">
                          1
                        </span>
                        <span>Momento 1: Preparação do Ambiente e Materiais ({moment1.duration} min)</span>
                      </span>

                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 bg-slate-50 px-2 py-1 rounded-lg border border-slate-200">
                          <Clock className="w-3 h-3 text-slate-400" />
                          <input
                            type="number"
                            min="5"
                            max="20"
                            value={moment1.duration}
                            onChange={(e) => setMoment1((prev) => ({ ...prev, duration: Number(e.target.value) || 5 }))}
                            className="w-10 text-xs font-bold text-slate-800 bg-transparent text-center focus:outline-none"
                            title="Ajustar duração em minutos"
                          />
                          <span className="text-[10px] text-slate-400">min</span>
                        </div>

                        <button
                          onClick={() => {
                            setModalTargetMoment(1);
                            setModalTab('bank');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Adicionar Atividade</span>
                        </button>
                      </div>
                    </div>

                    <div className="pl-7 space-y-1">
                      <strong className="text-xs text-slate-800 block">{moment1.activity_name}</strong>
                      <p className="text-xs text-slate-600 leading-relaxed">{moment1.description}</p>
                    </div>

                    {moment1.materials && moment1.materials.length > 0 && (
                      <div className="pl-7 pt-1 flex flex-wrap gap-1">
                        {moment1.materials.map((mat, i) => (
                          <span key={i} className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                            • {mat}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Momento 2: Acolhimento e Engajamento (10 a 15 min) */}
                  <div className="p-4 rounded-2xl border border-blue-200 bg-blue-50/30 space-y-2">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-xs font-black text-blue-900 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px]">
                          2
                        </span>
                        <span>Momento 2: Acolhimento e Engajamento ({moment2.duration} min)</span>
                      </span>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                          {moment2.track === 'Habilidades para a Vida' ? 'Habilidades para a Vida' : 'Desafio Disparador'}
                        </span>

                        <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-blue-200">
                          <Clock className="w-3 h-3 text-blue-400" />
                          <input
                            type="number"
                            min="5"
                            max="25"
                            value={moment2.duration}
                            onChange={(e) => setMoment2((prev) => ({ ...prev, duration: Number(e.target.value) || 10 }))}
                            className="w-10 text-xs font-bold text-blue-900 bg-transparent text-center focus:outline-none"
                            title="Ajustar duração em minutos"
                          />
                          <span className="text-[10px] text-blue-500">min</span>
                        </div>

                        {/* BOTÃO EXIGIDO: + Adicionar Atividade ao Momento 2 */}
                        <button
                          onClick={() => {
                            setModalTargetMoment(2);
                            setModalTab('bank');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Adicionar Atividade</span>
                        </button>
                      </div>
                    </div>

                    <div className="pl-7 space-y-1">
                      <strong className="text-xs text-blue-950 block">{moment2.activity_name}</strong>
                      <p className="text-xs text-slate-700 leading-relaxed">{moment2.description}</p>
                    </div>

                    {moment2.materials && moment2.materials.length > 0 && (
                      <div className="pl-7 pt-1 flex flex-wrap gap-1">
                        {moment2.materials.map((mat, i) => (
                          <span key={i} className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-blue-100/70 text-blue-800">
                            • {mat}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Momento 3: Laboratório Prático & Concreto (30 a 45 min) */}
                  <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/30 space-y-2">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-xs font-black text-indigo-900 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">
                          3
                        </span>
                        <span>Momento 3: Laboratório Prático & Concreto ({moment3.duration} min)</span>
                      </span>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                          ZDP Focal
                        </span>

                        <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-indigo-200">
                          <Clock className="w-3 h-3 text-indigo-400" />
                          <input
                            type="number"
                            min="20"
                            max="50"
                            value={moment3.duration}
                            onChange={(e) => setMoment3((prev) => ({ ...prev, duration: Number(e.target.value) || 30 }))}
                            className="w-10 text-xs font-bold text-indigo-900 bg-transparent text-center focus:outline-none"
                            title="Ajustar duração em minutos"
                          />
                          <span className="text-[10px] text-indigo-500">min</span>
                        </div>

                        {/* BOTÃO EXIGIDO: + Adicionar Atividade ao Momento 3 */}
                        <button
                          onClick={() => {
                            setModalTargetMoment(3);
                            setModalTab('bank');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Adicionar Atividade</span>
                        </button>
                      </div>
                    </div>

                    <div className="pl-7 space-y-1">
                      <strong className="text-xs text-indigo-950 block">{moment3.activity_name}</strong>
                      <p className="text-xs text-slate-700 leading-relaxed">{moment3.description}</p>
                    </div>

                    {moment3.materials && moment3.materials.length > 0 && (
                      <div className="pl-7 pt-1 flex flex-wrap gap-1">
                        {moment3.materials.map((mat, i) => (
                          <span key={i} className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-indigo-100/70 text-indigo-800">
                            • {mat}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Momento 4: Revisão e Sistematização Coletiva (15 min) */}
                  <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/30 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-black text-emerald-900 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px]">
                          4
                        </span>
                        <span>Momento 4: Revisão e Sistematização Coletiva ({moment4.duration} min)</span>
                      </span>

                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-emerald-200">
                          <Clock className="w-3 h-3 text-emerald-500" />
                          <input
                            type="number"
                            min="5"
                            max="25"
                            value={moment4.duration}
                            onChange={(e) => setMoment4((prev) => ({ ...prev, duration: Number(e.target.value) || 10 }))}
                            className="w-10 text-xs font-bold text-emerald-900 bg-transparent text-center focus:outline-none"
                            title="Ajustar duração em minutos"
                          />
                          <span className="text-[10px] text-emerald-600">min</span>
                        </div>

                        <button
                          onClick={() => {
                            setModalTargetMoment(4);
                            setModalTab('bank');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Adicionar Atividade</span>
                        </button>
                      </div>
                    </div>

                    <div className="pl-7 space-y-1">
                      <strong className="text-xs text-emerald-950 block">{moment4.activity_name}</strong>
                      <p className="text-xs text-slate-700 leading-relaxed">{moment4.description}</p>
                    </div>

                    {moment4.materials && moment4.materials.length > 0 && (
                      <div className="pl-7 pt-1 flex flex-wrap gap-1">
                        {moment4.materials.map((mat, i) => (
                          <span key={i} className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-emerald-100/70 text-emerald-800">
                            • {mat}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* BLOCO DE DIFERENCIAÇÃO DE INSTRUÇÃO: APOIO (SCAFFOLDING) E DESAFIO */}
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <h4 className="font-extrabold text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-500" />
                  <span>Diferenciação de Instrução Vygotskiana</span>
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Apoio / Scaffolding */}
                  <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-1.5 text-xs">
                    <span className="font-extrabold text-amber-900 flex items-center gap-1.5">
                      <HelpCircle className="w-4 h-4 text-amber-600" />
                      <span>Apoio Pedagógico (Scaffolding): Para quem ainda não domina</span>
                    </span>
                    <p className="text-slate-700 leading-relaxed">
                      {moment3.scaffolding ||
                        activeActivity.differentiation?.support ||
                        'Forneça fichas escalonadas com pistas visuais e contagem assistida. Organize duplas com um colega tutor para facilitar a mediação dialógica.'}
                    </p>
                  </div>

                  {/* Desafio Ampliado */}
                  <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-1.5 text-xs">
                    <span className="font-extrabold text-blue-900 flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-blue-600" />
                      <span>Desafio Ampliado: Para quem já domina a competência</span>
                    </span>
                    <p className="text-slate-700 leading-relaxed">
                      {moment3.challenge ||
                        activeActivity.differentiation?.challenge ||
                        'Proponha que os alunos elaborem uma nova variação do enigma para outra dupla resolver, estimulando a metacognição e autoria.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* AÇÃO FINAL OBRIGATÓRIA: BOTÃO GERAR PLANO DE AULA (SALVA E ENVIA PARA A ABA PLANOS DE AULAS DA SEMANA) */}
              <div className="p-5 rounded-3xl bg-gradient-to-r from-blue-900 to-indigo-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg shadow-indigo-900/20">
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-blue-300">
                    Etapa Final do Planejamento
                  </span>
                  <h4 className="text-base font-bold font-['Outfit']">
                    Plano de Aula Completo nos 4 Momentos ({totalAllocatedMinutes} min)
                  </h4>
                  <p className="text-xs text-blue-100 max-w-xl">
                    Ao acionar a geração, a aula será salva no banco de dados e enviada para a aba{' '}
                    <strong>"Planos de Aulas da Semana"</strong>, ficando disponível para consulta por toda a comunidade escolar.
                  </p>
                </div>

                <button
                  onClick={handleGenerateLessonPlan}
                  disabled={!isTimeValid || isSavingLessonPlan}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-900 font-extrabold text-xs shadow-md transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSavingLessonPlan ? 'Gerando Plano...' : '💾 Gerar Plano de Aula'}</span>
                </button>
              </div>

              {/* BLOCO DE COMENTÁRIOS PEDAGÓGICOS E SUPERVISÃO RBAC */}
              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-indigo-600" />
                    <h4 className="font-extrabold text-sm text-slate-900 uppercase tracking-wider">
                      Comentários Pedagógicos & Supervisão ({comments.length})
                    </h4>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Articulação BNCC & Pareceres ZDP
                  </span>
                </div>

                {/* Comments List */}
                <div className="space-y-3">
                  {comments.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-slate-50 text-slate-400 text-xs text-center border border-slate-100">
                      Nenhum comentário registrado ainda. Utilize o formulário abaixo para adicionar observações pedagógicas.
                    </div>
                  ) : (
                    comments.map((c) => {
                      const isCoordOrDirector =
                        c.user_role === 'COORDENADOR' ||
                        c.user_role === 'DIRETOR' ||
                        c.user_role === 'ADMIN';

                      return (
                        <div
                          key={c.id}
                          className={`p-3.5 rounded-2xl border transition ${
                            isCoordOrDirector
                              ? 'bg-indigo-50/40 border-indigo-200'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <img
                                src={
                                  c.user_avatar ||
                                  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                                }
                                alt={c.user_name}
                                className="w-7 h-7 rounded-full object-cover shrink-0 border border-slate-300"
                              />
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-slate-900">
                                    {c.user_name}
                                  </span>
                                  <span
                                    className={`text-[9px] font-black uppercase px-2 py-0.2 rounded-full border ${
                                      isCoordOrDirector
                                        ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                                        : 'bg-blue-100 text-blue-800 border-blue-300'
                                    }`}
                                  >
                                    {c.user_role}
                                  </span>
                                </div>
                                <span className="text-[10px] text-slate-400 block">
                                  {new Date(c.created_at).toLocaleDateString('pt-BR', {
                                    day: '2-digit',
                                    month: '2-digit',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                            </div>

                            {/* CRITICAL RBAC CHECK: Render delete button ONLY if user is NOT teacher */}
                            {canDeleteComment && (
                              <button
                                onClick={() => handleDeleteComment(c.id)}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                title="Excluir Comentário (Permissão de Coordenação/Direção/Admin)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <p className="mt-2 text-xs text-slate-700 leading-relaxed pl-9">
                            {c.content}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Form to post new comment */}
                <form onSubmit={handlePostComment} className="space-y-2 pt-2">
                  <div className="relative">
                    <textarea
                      rows={2}
                      value={newCommentText}
                      onChange={(e) => setNewCommentText(e.target.value)}
                      placeholder="Adicionar comentário pedagógico, orientação da coordenação ou feedback de aplicação..."
                      className="w-full text-xs p-3 rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">
                      {isTeacher
                        ? 'Professores podem registrar comentários. Exclusão restrita à coordenação e direção.'
                        : 'Você possui permissão de supervisão e moderação de comentários.'}
                    </span>

                    <button
                      type="submit"
                      disabled={isPostingComment || !newCommentText.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition cursor-pointer shadow-xs disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isPostingComment ? 'Enviando...' : 'Comentar'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-3xl p-12 text-center text-slate-400 space-y-3 border border-slate-200">
              <Compass className="w-8 h-8 mx-auto text-blue-600" />
              <p className="text-xs">Selecione uma competência para carregar o plano de aula ZDP.</p>
            </div>
          )}
        </div>
      </div>

      {/* ================= MODAL DE SELEÇÃO / GERAÇÃO DE ATIVIDADE PARA UM MOMENTO ================= */}
      {modalTargetMoment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                  Encaixar no Momento {modalTargetMoment}
                </span>
                <h3 className="text-base font-bold text-slate-900 font-['Outfit']">
                  {modalTargetMoment === 1 && 'Momento 1: Preparação do Ambiente e Materiais'}
                  {modalTargetMoment === 2 && 'Momento 2: Acolhimento e Engajamento (Integração & Life Skills)'}
                  {modalTargetMoment === 3 && 'Momento 3: Laboratório Prático & Concreto (ZDP Focal)'}
                  {modalTargetMoment === 4 && 'Momento 4: Revisão e Sistematização Coletiva'}
                </h3>
              </div>
              <button
                onClick={() => setModalTargetMoment(null)}
                className="p-1 rounded-xl text-slate-400 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex border-b border-slate-200 bg-slate-50 px-5">
              <button
                onClick={() => setModalTab('bank')}
                className={`py-3 px-4 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                  modalTab === 'bank'
                    ? 'border-blue-600 text-blue-700 bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>Banco de Atividades da Metodologia</span>
              </button>
              <button
                onClick={() => setModalTab('ai')}
                className={`py-3 px-4 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                  modalTab === 'ai'
                    ? 'border-indigo-600 text-indigo-700 bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Gerar Inédita com IA para este Momento</span>
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 overflow-y-auto space-y-4">
              {modalTab === 'bank' ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500">
                    Selecione uma atividade curada do banco para encaixar diretamente no{' '}
                    <strong>Momento {modalTargetMoment}</strong>:
                  </p>

                  <div className="space-y-3">
                    {getActivitiesFromBank(modalTargetMoment, selectedSkillCode, selectedTrack).map((item) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl border border-slate-200 hover:border-blue-300 bg-slate-50 hover:bg-blue-50/20 transition space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-xs text-slate-900">{item.name}</span>
                          <span className="text-[10px] font-bold text-slate-700 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                            {item.suggested_duration_minutes} min • {item.target_group_size}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 leading-relaxed">{item.detailed_description}</p>

                        {item.materials && (
                          <div className="text-[11px] text-slate-500">
                            <strong>Materiais:</strong> {item.materials.join(', ')}
                          </div>
                        )}

                        <div className="flex justify-end pt-1">
                          <button
                            onClick={() => handleSlotActivityIntoMoment(modalTargetMoment, item)}
                            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Encaixar neste Momento</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 bg-indigo-50/60 rounded-2xl border border-indigo-200 space-y-2">
                    <span className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Instruções Pedagógicas para a IA (Momento {modalTargetMoment})</span>
                    </span>
                    <textarea
                      rows={3}
                      value={modalAiPrompt}
                      onChange={(e) => setModalAiPrompt(e.target.value)}
                      placeholder={`Ex.: Crie uma atividade prática para o Momento ${modalTargetMoment} focada em interação lúdica...`}
                      className="w-full text-xs p-3 rounded-xl border border-indigo-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                    />

                    <button
                      onClick={handleModalGenerateAi}
                      disabled={isModalGeneratingAi}
                      className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>{isModalGeneratingAi ? 'Gerando com Inteligência Artificial...' : 'Gerar Atividade Inédita'}</span>
                    </button>
                  </div>

                  {modalGeneratedActivity && (
                    <div className="p-4 rounded-2xl border border-emerald-300 bg-emerald-50/40 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-xs text-emerald-950">
                          {modalGeneratedActivity.name}
                        </span>
                        <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                          Gerada com IA ({modalGeneratedActivity.suggested_duration_minutes} min)
                        </span>
                      </div>

                      <p className="text-xs text-slate-700 leading-relaxed">
                        {modalGeneratedActivity.detailed_description}
                      </p>

                      <div className="flex justify-end pt-2">
                        <button
                          onClick={() => handleSlotActivityIntoMoment(modalTargetMoment, modalGeneratedActivity)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Encaixar Atividade Gerada no Momento {modalTargetMoment}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL DE CONFIRMAÇÃO: PLANO DE AULA SALVO ================= */}
      {planCreatedModalOpen && createdLessonPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl p-6 sm:p-7 border border-slate-200 text-center space-y-4">
            <div className="w-14 h-14 rounded-3xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-xs">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-slate-900 font-['Outfit']">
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
                <span className="text-slate-500">Competência:</span>
                <span className="font-bold text-blue-700">{createdLessonPlan.target_skills.join(', ')}</span>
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
                onClick={() => setPlanCreatedModalOpen(false)}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer"
              >
                Continuar Planejando
              </button>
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
