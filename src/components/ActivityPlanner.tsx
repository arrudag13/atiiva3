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
} from 'lucide-react';
import type {
  Activity,
  ClassRoom,
  KnowledgeTrack,
  PedagogicalComment,
  Student,
  User,
  ZDPRecommendationResponse,
} from '../types/index.ts';
import { ATIVA_COMPETENCY_TREE, ATIVA_TRACKS } from '../data/ativaMatrix.ts';
import { LevelBadge } from './LevelBadge.tsx';
import { api } from '../services/api.ts';
import { GuestRestrictedModal } from './GuestRestrictedModal.tsx';

interface ActivityPlannerProps {
  students: Student[];
  classes: ClassRoom[];
  currentUser?: User | null;
  preselectedSkill?: string;
  onActivitySaved?: (activity: Activity) => void;
}

export const ActivityPlanner: React.FC<ActivityPlannerProps> = ({
  students,
  classes,
  currentUser,
  preselectedSkill,
  onActivitySaved,
}) => {
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [guestActionTitle, setGuestActionTitle] = useState('Criação de Atividades');
  const [selectedTrack, setSelectedTrack] = useState<KnowledgeTrack>('Leitura');
  const [selectedSkillCode, setSelectedSkillCode] = useState<string>(
    preselectedSkill || 'L2'
  );
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [recommendation, setRecommendation] = useState<ZDPRecommendationResponse | null>(null);
  const [loadingRecommendation, setLoadingRecommendation] = useState(false);

  // AI Generator state
  const [aiPrompt, setAiPrompt] = useState('');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [isSavingActivity, setIsSavingActivity] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);

  // Selected or active activity
  const [activeActivity, setActiveActivity] = useState<Activity | null>(null);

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
          setActiveActivity(data.recommended_activity || data.activity || null);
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
      setSaveSuccessMessage('Nova atividade gerada com sucesso pela Inteligência Artificial!');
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

  const trackCompetencies = ATIVA_COMPETENCY_TREE.filter((c) => c.track === selectedTrack);
  const selectedCompetency = ATIVA_COMPETENCY_TREE.find((c) => c.code === selectedSkillCode);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 font-['Outfit']">
              Planejador ZDP & Atividades com Diferenciação (BNCC)
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 font-semibold border border-amber-200 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>4 Momentos ATIVA</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Planejamento estruturado nos 4 momentos da metodologia ATIVA, com estratégias de andaime (scaffolding) e desafio para cada estudante.
          </p>
        </div>

        {/* AI Action button */}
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

          {/* Student selection */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                2. Estudantes da Intervenção ({selectedStudentIds.length})
              </span>
              <button
                type="button"
                onClick={() => setSelectedStudentIds(students.map((s) => s.id))}
                className="text-[11px] text-blue-600 hover:underline font-semibold cursor-pointer"
              >
                Todos
              </button>
            </div>

            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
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
                    Duração Total
                  </span>
                  <span className="font-extrabold text-slate-800">
                    {activeActivity.duration_minutes || 45} minutos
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

              {/* ESTRUTURA COMPLETA DOS 4 MOMENTOS DA METODOLOGIA ATIVA */}
              <div className="space-y-4">
                <h4 className="font-extrabold text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Compass className="w-4 h-4 text-blue-600" />
                  <span>Estrutura dos 4 Momentos da Metodologia ATIVA</span>
                </h4>

                <div className="space-y-3">
                  {/* Momento 1: Preparação */}
                  <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-900 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-[10px]">
                          1
                        </span>
                        <span>Preparação do Ambiente e Materiais</span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed pl-7">
                      {activeActivity.full_guide?.preparation ||
                        'Organizar as carteiras em ilhas de 4 alunos para favorecer a cooperação. Distribuir previamente os materiais manipulativos e as fichas de registro.'}
                    </p>
                    {activeActivity.materials && (
                      <div className="pl-7 pt-1 flex flex-wrap gap-1">
                        {Array.isArray(activeActivity.materials)
                          ? activeActivity.materials.map((mat: string, i: number) => (
                              <span
                                key={i}
                                className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600"
                              >
                                • {mat}
                              </span>
                            ))
                          : (
                              <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                • {String(activeActivity.materials)}
                              </span>
                            )}
                      </div>
                    )}
                  </div>

                  {/* Momento 2: Primeiro Momento (10-15 min) */}
                  <div className="p-4 rounded-2xl border border-blue-200 bg-blue-50/30 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-blue-900 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px]">
                          2
                        </span>
                        <span>Primeiro Momento: Acolhimento e Engajamento (10 a 15 min)</span>
                      </span>
                      <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                        Desafio Disparador
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed pl-7">
                      {activeActivity.full_guide?.first_moment ||
                        'Roda de acolhida para ativar conhecimentos prévios. O professor apresenta a história problematizadora do mascote e lança o enigma disparador.'}
                    </p>
                  </div>

                  {/* Momento 3: Segundo Momento (30 min) */}
                  <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/30 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-indigo-900 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">
                          3
                        </span>
                        <span>Segundo Momento: Laboratório Prático & Concreto (30 min)</span>
                      </span>
                      <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                        ZDP Ativa
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed pl-7">
                      {activeActivity.full_guide?.second_moment ||
                        'Trabalho prático colaborativo em pequenos grupos ou duplas. Os alunos manipulam materiais concretos e cartões para solucionar o desafio com mediação docente.'}
                    </p>
                  </div>

                  {/* Momento 4: Revisão / Sistematização (15 min) */}
                  <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/30 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-emerald-900 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px]">
                          4
                        </span>
                        <span>Revisão e Sistematização Coletiva (15 min)</span>
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                        Consolidação
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed pl-7">
                      {activeActivity.full_guide?.review ||
                        'Socialização das estratégias encontradas pelas duplas. O professor sintetiza a competência no quadro e orienta o registro fotográfico no portfólio.'}
                    </p>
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
                      {activeActivity.differentiation?.support ||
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
                      {activeActivity.differentiation?.challenge ||
                        'Proponha que os alunos elaborem uma nova variação do enigma para outra dupla resolver, estimulando a metacognição e autoria.'}
                    </p>
                  </div>
                </div>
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
