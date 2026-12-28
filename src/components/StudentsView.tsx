import React, { useState } from 'react';
import {
  Users,
  Search,
  Sparkles,
  TrendingUp,
  Compass,
  Lock,
  MoreVertical,
  Trash2,
  Key,
  Eye,
  EyeOff,
  X,
  AlertTriangle,
  ClipboardList,
  ChevronDown,
  History,
  FolderOpen,
  Layers,
} from 'lucide-react';
import type { ClassRoom, KnowledgeTrack, Student, User, UserRole, ZdpPlannerPrefill } from '../types/index.ts';
import { LevelBadge } from './LevelBadge.tsx';
import { StudentEvolutionChart } from './StudentEvolutionChart.tsx';
import { StudentTracksList } from './StudentTracksList.tsx';
import { StudentPortfolioFeed } from './StudentPortfolioFeed.tsx';
import { StudentHorizonPlanModal } from './StudentHorizonPlanModal.tsx';
import { StudentMapaHistoryPanel } from './StudentMapaHistoryPanel.tsx';
import { AdaptiveQuizModal } from './AdaptiveQuizModal.tsx';
import { GuestRestrictedModal } from './GuestRestrictedModal.tsx';
import { ZdpRadarSection } from './ZdpRadarSection.tsx';
import { api } from '../services/api.ts';
import { expandCumulativeMasteredSkills } from '../data/allCompetencyBank.ts';

interface StudentsViewProps {
  students: Student[];
  classes: ClassRoom[];
  currentUser?: User | null;
  selectedStudentId?: string;
  onSelectStudent?: (studentId: string) => void;
  userRole?: UserRole;
  onNavigateToPlannerWithSkill?: (skillCode: string) => void;
  onStudentUpdated?: (updated: Student) => void;
  onDeleteStudent?: (studentId: string) => void;
  onStartMapaForStudent?: (classId: string, studentId: string) => void;
  onGeneratePlanFromGroup?: (prefill: ZdpPlannerPrefill) => void;
}

export const StudentsView: React.FC<StudentsViewProps> = ({
  students,
  classes,
  currentUser,
  selectedStudentId,
  onSelectStudent,
  userRole = 'PROFESSOR',
  onNavigateToPlannerWithSkill,
  onStudentUpdated,
  onDeleteStudent,
  onStartMapaForStudent,
  onGeneratePlanFromGroup,
}) => {
  const role = (currentUser?.role || userRole || 'PROFESSOR').toUpperCase();
  const isStudentUser = role === 'ALUNO' || role === 'STUDENT';
  const [viewMode, setViewMode] = useState<'individual' | 'zdp_radar'>('individual');
  const [detailTab, setDetailTab] = useState<'overview' | 'mapa_history' | 'portfolio'>('overview');
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  // LGPD Art. 14: Perfil ALUNO visualiza EXCLUSIVAMENTE o próprio registro (nunca colegas)
  const scopedStudents = isStudentUser
    ? students.filter((s) => currentUser?.studentId && s.id === currentUser.studentId)
    : students;

  const [activeStudentId, setActiveStudentId] = useState<string>(
    isStudentUser
      ? currentUser?.studentId || scopedStudents[0]?.id || ''
      : selectedStudentId || scopedStudents[0]?.id || students[0]?.id || ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('todos');

  // Horizon Modal State ("Acompanhar Aluno")
  const [showHorizonModal, setShowHorizonModal] = useState(false);

  // Adaptive Quiz Modal State
  const [showQuizModal, setShowQuizModal] = useState(false);
  const [selectedMapaTrack, setSelectedMapaTrack] = useState<KnowledgeTrack>('Leitura');
  const [guestModalOpen, setGuestModalOpen] = useState(false);

  // Admin Delete Student Options State
  const [showOptionsDropdown, setShowOptionsDropdown] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteAdminPassword, setDeleteAdminPassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteSuccessMsg, setDeleteSuccessMsg] = useState<string | null>(null);

  const activeStudent = isStudentUser
    ? scopedStudents[0]
    : scopedStudents.find((s) => s.id === activeStudentId) || scopedStudents[0] || students[0];

  const canInspectActiveMapaHistory =
    !isStudentUser || (!!currentUser?.studentId && activeStudent?.id === currentUser.studentId);

  const handleSelectStudent = (id: string) => {
    setActiveStudentId(id);
    setMobileListOpen(false);
    if (isStudentUser && currentUser?.studentId && id !== currentUser.studentId && detailTab === 'mapa_history') {
      setDetailTab('overview');
    }
    if (onSelectStudent) onSelectStudent(id);
  };

  const handleConfirmDeleteStudent = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeStudent) return;

    if (!deleteAdminPassword.trim()) {
      setDeleteError('Por favor, digite a senha do Administrador para autorizar a exclusão.');
      return;
    }

    setIsDeleting(true);
    setDeleteError(null);

    try {
      await api.deleteStudent(activeStudent.id, deleteAdminPassword.trim());
      if (onDeleteStudent) {
        onDeleteStudent(activeStudent.id);
      }
      setDeleteSuccessMsg(`Matrícula de ${activeStudent.name} excluída com sucesso.`);
      setTimeout(() => setDeleteSuccessMsg(null), 4000);
      setShowDeleteModal(false);
      setDeleteAdminPassword('');
    } catch (err: any) {
      setDeleteError(err.message || 'Erro ao excluir matrícula.');
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredStudents = scopedStudents.filter((std) => {
    const matchesSearch =
      std.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      std.registration_number.includes(searchQuery);
    const matchesLevel =
      levelFilter === 'todos' || std.current_level === levelFilter;
    return matchesSearch && matchesLevel;
  });

  const studentClass = classes.find((c) => c.id === activeStudent?.class_id);

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-['Outfit']">
            {isStudentUser ? 'Portfólio' : 'Alunos & Desenvolvimento'}
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>
              {isStudentUser
                ? 'Minha evolução, MAPA e atividades'
                : 'Trajetória ZDP, histórico detalhado do MAPA e portfólio'}
            </span>
            <span className="hidden sm:inline text-slate-300" aria-hidden="true">·</span>
            <span className="hidden sm:inline-flex items-center gap-1 text-slate-500">
              <Lock className="w-3 h-3 text-blue-600" />
              Nível atualizado automaticamente pelo MAPA
            </span>
          </p>
        </div>

        {/* View Switcher (Individual vs Radar ZDP) */}
        {!isStudentUser && (
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/80 self-start md:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('individual')}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                viewMode === 'individual'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Individual
            </button>
            <button
              type="button"
              onClick={() => setViewMode('zdp_radar')}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                viewMode === 'zdp_radar'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Radar ZDP & Grupos</span>
            </button>
          </div>
        )}
      </div>

      {!isStudentUser && viewMode === 'zdp_radar' ? (
        <ZdpRadarSection
          classes={classes}
          initialClassId={activeStudent?.class_id || classes[0]?.id}
          currentUser={currentUser}
          onGeneratePlanFromGroup={(prefill) => {
            if (onGeneratePlanFromGroup) {
              onGeneratePlanFromGroup(prefill);
            }
          }}
        />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Mobile Compact Student Switcher (< lg) — Oculto para ALUNO (LGPD Art. 14) */}
        {!isStudentUser && (
        <div className="lg:hidden bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <button
            type="button"
            onClick={() => setMobileListOpen((prev) => !prev)}
            aria-expanded={mobileListOpen}
            className="w-full px-4 py-3.5 min-h-[52px] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50 transition"
          >
            <div className="flex items-center gap-3 min-w-0">
              {activeStudent?.avatar ? (
                <img
                  src={activeStudent.avatar}
                  alt={activeStudent.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
                  {activeStudent?.name?.slice(0, 2).toUpperCase() || 'AL'}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500">
                  Estudante selecionado ({filteredStudents.length})
                </p>
                <p className="text-sm font-bold text-slate-900 truncate">
                  {activeStudent?.name || 'Selecione um estudante'}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 shrink-0 whitespace-nowrap">
              <span>{mobileListOpen ? 'Fechar' : 'Trocar'}</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${mobileListOpen ? 'rotate-180' : ''}`}
              />
            </span>
          </button>

          {mobileListOpen && (
            <div className="p-4 pt-2 border-t border-slate-100 space-y-3 bg-slate-50/50">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar estudante..."
                    className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <select
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                  aria-label="Filtrar por nível"
                  className="w-full text-xs font-semibold px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 cursor-pointer"
                >
                  <option value="todos">Todos os Níveis</option>
                  <option value="Desbravador">Desbravador</option>
                  <option value="Mochileiro">Mochileiro</option>
                  <option value="Navegador">Navegador</option>
                  <option value="Mergulhador">Mergulhador</option>
                  <option value="Alpinista">Alpinista</option>
                  <option value="Aviador">Aviador</option>
                  <option value="Astronauta">Astronauta</option>
                </select>
              </div>

              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {filteredStudents.map((std) => {
                  const isSelected = std.id === activeStudent?.id;
                  return (
                    <button
                      key={std.id}
                      type="button"
                      onClick={() => handleSelectStudent(std.id)}
                      className={`w-full p-2.5 min-h-[48px] rounded-xl border transition flex items-center justify-between gap-3 text-left cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 border-blue-500'
                          : 'bg-white border-slate-200/80 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={std.avatar}
                          alt={std.name}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-xs text-slate-900 truncate">
                            {std.name}
                          </p>
                          <span className="text-[11px] text-slate-400 font-mono tabular-nums block truncate">
                            {std.registration_number}
                          </span>
                        </div>
                      </div>
                      <LevelBadge level={std.current_level} size="sm" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        )}

        {/* Desktop Left Column: Students Selector & Filter (4 cols) — Oculto para ALUNO (LGPD Art. 14) */}
        {!isStudentUser && (
        <div className="hidden lg:block lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Estudantes ({filteredStudents.length})
              </span>
              <span className="text-xs text-slate-400 tabular-nums">
                {scopedStudents.length} total
              </span>
            </div>

            {/* Search and Level Filter */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por nome ou matrícula..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
                aria-label="Filtrar estudantes por nível"
                className="w-full text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 cursor-pointer"
              >
                <option value="todos">Todos os Níveis</option>
                <option value="Desbravador">Desbravador</option>
                <option value="Mochileiro">Mochileiro</option>
                <option value="Navegador">Navegador</option>
                <option value="Mergulhador">Mergulhador</option>
                <option value="Alpinista">Alpinista</option>
                <option value="Aviador">Aviador</option>
                <option value="Astronauta">Astronauta</option>
              </select>
            </div>

            {/* Students List */}
            <div className="space-y-1.5 max-h-[580px] overflow-y-auto pr-1 pt-1">
              {filteredStudents.map((std) => {
                const isSelected = std.id === activeStudent?.id;
                return (
                  <button
                    key={std.id}
                    type="button"
                    onClick={() => handleSelectStudent(std.id)}
                    className={`w-full p-3 rounded-xl border transition flex items-center justify-between gap-3 text-left cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/80 border-blue-500 shadow-2xs'
                        : 'bg-white border-slate-200/80 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={std.avatar}
                        alt={std.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-xs text-slate-900 truncate">
                          {std.name}
                        </p>
                        <span className="text-[11px] text-slate-400 font-mono tabular-nums block truncate">
                          {std.registration_number}
                        </span>
                      </div>
                    </div>

                    <LevelBadge level={std.current_level} size="sm" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        )}

        {/* Right Column: Active Student Details & Views (12 cols em largura total para ALUNO; 8 cols para docentes) */}
        {activeStudent && (
          <div className={isStudentUser ? 'lg:col-span-12 space-y-5' : 'lg:col-span-8 space-y-5'}>
            {/* Active Student Profile Header */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={activeStudent.avatar}
                    alt={activeStudent.name}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg font-bold text-slate-900 font-['Outfit'] truncate">
                        {activeStudent.name}
                      </h3>
                      <LevelBadge level={activeStudent.current_level} size="md" />
                    </div>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                      {studentClass ? studentClass.name : 'Turma'} · {activeStudent.registration_number}
                      {activeStudent.age ? ` · ${activeStudent.age} anos` : ''} ·{' '}
                      {expandCumulativeMasteredSkills(activeStudent.mastered_skills || []).length}{' '}
                      competências dominadas
                    </p>
                  </div>
                </div>

                {/* Admin 3-dots menu */}
                {role === 'ADMIN' && (
                  <div className="relative self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => setShowOptionsDropdown(!showOptionsDropdown)}
                      className="p-2.5 min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition cursor-pointer flex items-center justify-center"
                      title="Opções de administrador do aluno"
                      aria-label="Opções de administrador do aluno"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {showOptionsDropdown && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-full mt-2 w-52 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 z-40 text-left ring-1 ring-black/5"
                      >
                        <div className="px-3 py-1.5 border-b border-slate-100 text-[11px] font-semibold text-slate-400">
                          Opções de Administrador
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setShowOptionsDropdown(false);
                            setShowDeleteModal(true);
                            setDeleteAdminPassword('');
                            setDeleteError(null);
                          }}
                          className="w-full px-3 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition flex items-center gap-2.5 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Excluir Cadastro</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Clean, Mobile-Friendly Action Bar */}
              <div className="pt-3.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {!isStudentUser && onStartMapaForStudent && (
                    <button
                      type="button"
                      onClick={() => onStartMapaForStudent(activeStudent.class_id, activeStudent.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition cursor-pointer whitespace-nowrap"
                      title="Agendar avaliação MAPA para este estudante"
                    >
                      <ClipboardList className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Agendar MAPA</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowHorizonModal(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition cursor-pointer whitespace-nowrap"
                    title="Abrir planejamento por horizontes temporais"
                  >
                    <Compass className="w-3.5 h-3.5 text-amber-600" />
                    <span>Horizontes ZDP</span>
                  </button>
                </div>

                {/* Primary CTA: Rodar MAPA ZDP (exclusivo para perfis docentes/admin; oculto para ALUNO) */}
                {!isStudentUser && (
                  <div className="flex items-center rounded-xl border border-blue-200 bg-blue-50/60 p-1 w-full sm:w-auto">
                    <select
                      value={selectedMapaTrack}
                      onChange={(e) => setSelectedMapaTrack(e.target.value as KnowledgeTrack)}
                      className="flex-1 sm:flex-none text-xs font-semibold text-blue-900 bg-transparent px-2.5 py-2 min-h-[38px] rounded-lg focus:outline-none cursor-pointer"
                      title="Selecionar trilha curricular para avaliação MAPA ZDP"
                      aria-label="Selecionar trilha do MAPA ZDP"
                    >
                      <option value="Leitura">Leitura</option>
                      <option value="Redação">Redação</option>
                      <option value="Matemática">Matemática</option>
                      <option value="Inglês">Inglês</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (currentUser?.isExternalGuest) {
                          setGuestModalOpen(true);
                          return;
                        }
                        setShowQuizModal(true);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition cursor-pointer whitespace-nowrap shrink-0"
                      title="Iniciar teste adaptativo na trilha selecionada"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Rodar MAPA</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Detail Sub-tabs to reduce vertical density */}
              <div
                className="flex items-center gap-1 pt-1 overflow-x-auto -mx-1 px-1"
                role="tablist"
                aria-label="Seções do estudante"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'overview'}
                  onClick={() => setDetailTab('overview')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    detailTab === 'overview'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Evolução & Trilhas</span>
                </button>

                {canInspectActiveMapaHistory && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={detailTab === 'mapa_history'}
                    onClick={() => setDetailTab('mapa_history')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      detailTab === 'mapa_history'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Respostas do MAPA</span>
                  </button>
                )}

                <button
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'portfolio'}
                  onClick={() => setDetailTab('portfolio')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    detailTab === 'portfolio'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Portfólio</span>
                </button>
              </div>
            </div>

            {deleteSuccessMsg && (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                <span>{deleteSuccessMsg}</span>
              </div>
            )}

            {/* Focused Tab Body */}
            {detailTab === 'overview' && (
              <div className="space-y-5">
                <StudentEvolutionChart student={activeStudent} />
                <StudentTracksList student={activeStudent} />
              </div>
            )}

            {detailTab === 'mapa_history' && canInspectActiveMapaHistory && (
              <StudentMapaHistoryPanel
                student={activeStudent}
                isStudentView={isStudentUser}
                refreshKey={historyRefreshKey}
                onStartMapa={
                  isStudentUser
                    ? undefined
                    : (preferredTrack) => {
                        if (currentUser?.isExternalGuest) {
                          setGuestModalOpen(true);
                          return;
                        }
                        if (preferredTrack) setSelectedMapaTrack(preferredTrack);
                        setShowQuizModal(true);
                      }
                }
              />
            )}

            {detailTab === 'portfolio' && (
              <StudentPortfolioFeed
                student={activeStudent}
                currentTeacherName={currentUser?.name || 'Professor(a)'}
                isStudentView={isStudentUser}
              />
            )}
          </div>
        )}
      </div>
      )}

      {/* MODAL: ACOMPANHAR ALUNO (HORIZONTES 6 MESES, 2 MESES, 1 MÊS, 15 DIAS, 1 SEMANA) */}
      {showHorizonModal && activeStudent && (
        <StudentHorizonPlanModal
          student={activeStudent}
          onClose={() => setShowHorizonModal(false)}
          onNavigateToPlannerWithSkill={onNavigateToPlannerWithSkill}
        />
      )}

      {/* MODAL: QUIZ ADAPTATIVO COM MOTOR DE PARADA E ATUALIZAÇÃO AUTOMÁTICA */}
      {showQuizModal && activeStudent && (
        <AdaptiveQuizModal
          student={activeStudent}
          track={selectedMapaTrack}
          assessmentId={`mapa-${activeStudent.id}-${selectedMapaTrack}`}
          onClose={() => {
            setShowQuizModal(false);
            setHistoryRefreshKey((k) => k + 1);
          }}
          onTestFinished={(updated) => {
            if (onStudentUpdated) onStudentUpdated(updated);
            setHistoryRefreshKey((k) => k + 1);
          }}
        />
      )}

      {/* MODAL DE RESTRIÇÃO PARA USUÁRIO CONVIDADO EXTERNO */}
      <GuestRestrictedModal
        isOpen={guestModalOpen}
        onClose={() => setGuestModalOpen(false)}
        actionTitle="Aplicação de MAPA Adaptativo"
        userEmail={currentUser?.email}
      />

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO DE MATRÍCULA (ADMIN) */}
      {showDeleteModal && activeStudent && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl border border-rose-200 shadow-2xl max-w-lg w-full p-6 sm:p-7 space-y-5 animate-scaleUp">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 font-['Outfit']">
                    Excluir Matrícula de Aluno
                  </h3>
                  <p className="text-xs text-rose-600 font-semibold">
                    Requer credenciais do Administrador Master
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteAdminPassword('');
                  setDeleteError(null);
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-3">
              <img
                src={activeStudent.avatar}
                alt={activeStudent.name}
                className="w-11 h-11 rounded-2xl object-cover shrink-0 border border-slate-300"
              />
              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-bold text-slate-900 truncate">
                  {activeStudent.name}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Matrícula: {activeStudent.registration_number} • Nível: {activeStudent.current_level}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Esta ação excluirá permanentemente a matrícula, histórico do MAPA e dados de <strong>{activeStudent.name}</strong>.
              </p>
            </div>

            <form onSubmit={handleConfirmDeleteStudent} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  Senha do Administrador Master (luiz@atiiva.com)
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showDeletePassword ? 'text' : 'password'}
                    autoFocus
                    required
                    value={deleteAdminPassword}
                    onChange={(e) => {
                      setDeleteAdminPassword(e.target.value);
                      if (deleteError) setDeleteError(null);
                    }}
                    placeholder="Digite sua senha de Admin (123)"
                    className="w-full text-xs pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500 font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowDeletePassword(!showDeletePassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showDeletePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[10px] text-slate-500">
                  Use a senha de Administrador Master (<strong>123</strong>) para autorizar.
                </p>
              </div>

              {deleteError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                  <X className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{deleteError}</span>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteModal(false);
                    setDeleteAdminPassword('');
                    setDeleteError(null);
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isDeleting}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{isDeleting ? 'Excluindo...' : 'Confirmar Exclusão'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
