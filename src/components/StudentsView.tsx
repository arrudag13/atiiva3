import React, { useState } from 'react';
import {
  Users,
  Search,
  Filter,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Compass,
  Calendar,
  School,
  Lock,
  MoreVertical,
  Trash2,
  Key,
  Eye,
  EyeOff,
  X,
  AlertTriangle,
  ClipboardList,
} from 'lucide-react';
import type { ClassRoom, KnowledgeTrack, Student, User, UserRole, ZdpPlannerPrefill } from '../types/index.ts';
import { LevelBadge } from './LevelBadge.tsx';
import { StudentEvolutionChart } from './StudentEvolutionChart.tsx';
import { StudentTracksList } from './StudentTracksList.tsx';
import { StudentPortfolioFeed } from './StudentPortfolioFeed.tsx';
import { StudentHorizonPlanModal } from './StudentHorizonPlanModal.tsx';
import { AdaptiveQuizModal } from './AdaptiveQuizModal.tsx';
import { GuestRestrictedModal } from './GuestRestrictedModal.tsx';
import { ZdpRadarSection } from './ZdpRadarSection.tsx';
import { api } from '../services/api.ts';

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

  // Determine student's class scope: strictly only peers from the same class
  const studentClassId = currentUser?.studentId
    ? students.find((s) => s.id === currentUser.studentId)?.class_id
    : currentUser?.allowedTeams && currentUser.allowedTeams.length > 0 && currentUser.allowedTeams[0] !== '*'
    ? currentUser.allowedTeams[0]
    : classes[0]?.id;

  const scopedStudents = isStudentUser && studentClassId
    ? students.filter((s) => s.class_id === studentClassId)
    : students;

  const [activeStudentId, setActiveStudentId] = useState<string>(
    selectedStudentId || scopedStudents[0]?.id || students[0]?.id || ''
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

  const activeStudent =
    scopedStudents.find((s) => s.id === activeStudentId) || scopedStudents[0] || students[0];

  const handleSelectStudent = (id: string) => {
    setActiveStudentId(id);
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
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 font-['Outfit']">
              Alunos & Desenvolvimento Individual
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold border border-blue-200">
              Trajetória ZDP
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Consulte a evolução do aluno ao longo do tempo, visualize suas trilhas de aprendizagem, acesse o planejamento por horizontes temporais e o feed de entregáveis.
          </p>
        </div>

        {/* Global Level Automation notice + View Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
          {!isStudentUser && (
            <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('individual')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'individual'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Desenvolvimento Individual
              </button>
              <button
                type="button"
                onClick={() => setViewMode('zdp_radar')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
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

          <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            <Lock className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              Nível global atualizado de forma <strong>100% automatizada</strong> pelo MAPA.
            </span>
          </div>
        </div>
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Students Selector & Filter (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Lista de Estudantes ({filteredStudents.length})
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
                  placeholder="Buscar estudante..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
                className="w-full text-xs font-semibold p-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 cursor-pointer"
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
                  <div
                    key={std.id}
                    onClick={() => handleSelectStudent(std.id)}
                    className={`p-3 rounded-2xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/80 border-blue-500 shadow-xs'
                        : 'bg-white border-slate-200/80 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={std.avatar}
                        alt={std.name}
                        className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-xs text-slate-900 truncate">
                          {std.name}
                        </p>
                        <span className="text-[10px] text-slate-400 block truncate">
                          Matrícula: {std.registration_number}
                        </span>
                      </div>
                    </div>

                    <LevelBadge level={std.current_level} size="sm" />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Active Student Details & Views (8 cols) */}
        {activeStudent && (
          <div className="lg:col-span-8 space-y-6">
            {/* Active Student Profile Header */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <img
                  src={activeStudent.avatar}
                  alt={activeStudent.name}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-blue-200 shadow-sm shrink-0"
                />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-extrabold text-slate-900 font-['Outfit']">
                      {activeStudent.name}
                    </h3>
                    <LevelBadge level={activeStudent.current_level} size="md" />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {studentClass ? studentClass.name : 'Turma'} • Matrícula:{' '}
                    {activeStudent.registration_number} •{' '}
                    {activeStudent.age ? `${activeStudent.age} anos` : 'Aluno'}
                  </p>
                </div>
              </div>

              {/* Botão/Painel 'Acompanhar Aluno' & Iniciar Quiz Adaptativo */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!isStudentUser && onStartMapaForStudent && (
                  <button
                    type="button"
                    onClick={() => onStartMapaForStudent(activeStudent.class_id, activeStudent.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                    title="Criar avaliação MAPA para este estudante com aprovação de competências e data"
                  >
                    <ClipboardList className="w-4 h-4" />
                    <span>Criar MAPA para este Aluno</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowHorizonModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-xs transition cursor-pointer"
                  title="Abrir planejamento de aprendizagem de longo a curto prazo"
                >
                  <Compass className="w-4 h-4" />
                  <span>Acompanhar Aluno</span>
                </button>

                <div className="inline-flex items-center rounded-xl border border-blue-200 bg-blue-50/70 p-0.5 shadow-2xs">
                  <select
                    value={selectedMapaTrack}
                    onChange={(e) => setSelectedMapaTrack(e.target.value as KnowledgeTrack)}
                    className="text-xs font-bold text-blue-900 bg-transparent px-2.5 py-2 rounded-l-lg focus:outline-none cursor-pointer"
                    title="Selecionar trilha curricular para avaliação MAPA ZDP"
                    aria-label="Selecionar trilha do MAPA ZDP"
                  >
                    <option value="Leitura">Trilha: Leitura</option>
                    <option value="Redação">Trilha: Escrita / Redação</option>
                    <option value="Matemática">Trilha: Matemática</option>
                    <option value="Inglês">Trilha: Inglês</option>
                    <option value="Habilidades para a Vida">Trilha: Habilidades para a Vida</option>
                    <option value="Descoberta">Trilha: Descoberta</option>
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                    title="Iniciar teste adaptativo com algoritmo de parada na trilha selecionada"
                  >
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>Rodar MAPA ZDP</span>
                  </button>
                </div>

                {/* Botão Menu 3 Pontinhos para Excluir Matrícula (Exclusivo Administrador Master) */}
                {role === 'ADMIN' && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowOptionsDropdown(!showOptionsDropdown)}
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition cursor-pointer flex items-center justify-center shadow-xs"
                      title="Opções de administrador do aluno"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {showOptionsDropdown && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-full mt-2 w-52 bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 z-40 text-left animate-fadeIn ring-1 ring-black/5"
                      >
                        <div className="px-3 py-1.5 border-b border-slate-100 text-[10px] font-bold uppercase text-slate-400">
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
                          className="w-full px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition flex items-center gap-2.5 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Excluir Cadastro</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {deleteSuccessMsg && (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                <span>{deleteSuccessMsg}</span>
              </div>
            )}

            {/* GRÁFICO DE EVOLUÇÃO DE APRENDIZAGEM */}
            <StudentEvolutionChart student={activeStudent} />

            {/* VISUALIZAÇÃO DE TRILHAS E HABILIDADES */}
            <StudentTracksList student={activeStudent} />

            {/* PORTFÓLIO DIGITAL E FEED DE ENTREGÁVEIS */}
            <StudentPortfolioFeed student={activeStudent} />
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
          onClose={() => setShowQuizModal(false)}
          onTestFinished={(updated) => {
            if (onStudentUpdated) onStudentUpdated(updated);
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
