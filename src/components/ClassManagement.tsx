import React, { useState, useEffect } from 'react';
import {
  Users,
  School,
  CalendarCheck,
  CheckCircle2,
  XCircle,
  ClipboardList,
  Save,
  History,
  TrendingUp,
  AlertCircle,
  Plus,
  Compass,
  ArrowRight,
  Filter,
  Edit3,
} from 'lucide-react';
import type { AttendanceRecord, ClassRoom, Student, StudentLevel, UserRole } from '../types/index.ts';
import { LevelBadge } from './LevelBadge.tsx';
import { api } from '../services/api.ts';

interface ClassManagementProps {
  classes: ClassRoom[];
  selectedClassId: string;
  onSelectClass: (classId: string) => void;
  students: Student[];
  userRole?: UserRole;
  onStartMapaForStudents: (classId: string, studentIds: string[]) => void;
  onSelectStudentDetails?: (student: Student) => void;
}

export const ClassManagement: React.FC<ClassManagementProps> = ({
  classes,
  selectedClassId,
  onSelectClass,
  students,
  userRole = 'PROFESSOR',
  onStartMapaForStudents,
  onSelectStudentDetails,
}) => {
  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0];

  // Attendance state
  const todayStr = new Date().toISOString().split('T')[0];
  const [attendanceDate, setAttendanceDate] = useState<string>(todayStr);
  const [presentStudentIds, setPresentStudentIds] = useState<string[]>([]);
  const [attendanceNotes, setAttendanceNotes] = useState<string>('');
  const [isSavingAttendance, setIsSavingAttendance] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);
  const [isEditingExisting, setIsEditingExisting] = useState<boolean>(false);

  // History state
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyRecords, setHistoryRecords] = useState<AttendanceRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Create class modal (for Coordinator / Director)
  const [showCreateClassModal, setShowCreateClassModal] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newClassGrade, setNewClassGrade] = useState('1º e 2º Ano (Fundamental I)');
  const [newClassShift, setNewClassShift] = useState<'Matutino' | 'Vespertino' | 'Integral'>('Matutino');

  // Search & Level filters for students list
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLevelFilter, setSelectedLevelFilter] = useState<string>('todos');

  // When class or date changes, load attendance
  useEffect(() => {
    if (!activeClass) return;

    const classStudentIds = students.map((s) => s.id);

    api
      .getAttendance(activeClass.id, attendanceDate)
      .then((records) => {
        if (records && records.length > 0) {
          const latest = records[0];
          setPresentStudentIds(latest.present_student_ids || []);
          setAttendanceNotes(latest.notes || '');
          setIsEditingExisting(true);
        } else {
          setPresentStudentIds(classStudentIds);
          setAttendanceNotes('');
          setIsEditingExisting(false);
        }
      })
      .catch((err) => {
        console.error('Erro ao carregar presença:', err);
      });
  }, [activeClass?.id, attendanceDate, students]);

  const toggleStudentPresence = (studentId: string) => {
    setPresentStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const selectAll = (all: boolean) => {
    if (all) {
      setPresentStudentIds(students.map((s) => s.id));
    } else {
      setPresentStudentIds([]);
    }
  };

  const handleSaveAttendance = async () => {
    if (!activeClass) return;
    setIsSavingAttendance(true);
    setSaveSuccessMessage(null);

    try {
      await api.recordAttendance({
        class_id: activeClass.id,
        date: attendanceDate,
        present_student_ids: presentStudentIds,
        notes: attendanceNotes,
      });

      setSaveSuccessMessage(
        isEditingExisting
          ? 'Chamada atualizada com sucesso no banco de dados!'
          : 'Chamada enviada com sucesso no banco de dados!'
      );
      setIsEditingExisting(true);
      setTimeout(() => setSaveSuccessMessage(null), 3500);
    } catch (err: any) {
      alert(err.message || 'Erro ao registrar chamada.');
    } finally {
      setIsSavingAttendance(false);
    }
  };

  const handleOpenHistory = async () => {
    if (!activeClass) return;
    setShowHistoryModal(true);
    setLoadingHistory(true);
    try {
      const records = await api.getAttendance(activeClass.id);
      setHistoryRecords(records);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleLoadPastAttendanceToEdit = (record: AttendanceRecord) => {
    setAttendanceDate(record.date);
    setPresentStudentIds(record.present_student_ids);
    setAttendanceNotes(record.notes || '');
    setIsEditingExisting(true);
    setShowHistoryModal(false);
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;

    try {
      const created = await api.createClass({
        name: newClassName,
        grade_level: newClassGrade,
        shift: newClassShift,
      });
      setShowCreateClassModal(false);
      setNewClassName('');
      onSelectClass(created.id);
    } catch (err: any) {
      alert(err.message || 'Erro ao criar turma.');
    }
  };

  // Filter students by query and level
  const filteredStudents = students.filter((s) => {
    const matchesQuery =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.registration_number.includes(searchQuery);
    const matchesLevel =
      selectedLevelFilter === 'todos' || s.current_level === selectedLevelFilter;
    return matchesQuery && matchesLevel;
  });

  const presencePercent =
    students.length > 0 ? Math.round((presentStudentIds.length / students.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Top Header with Class Filter Selector */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 font-['Outfit']">
              Gerenciamento de Turmas & Chamada Diária
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold border border-blue-200">
              Presença e Assiduidade
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Selecione a turma para alternar o painel instantaneamente, lance a frequência com observações e acione MAPAs para os alunos presentes.
          </p>
        </div>

        {/* Top Class Dropdown & New Class action */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
              <School className="w-4 h-4 text-blue-600" />
              <span>Turma:</span>
            </label>
            <select
              value={selectedClassId}
              onChange={(e) => onSelectClass(e.target.value)}
              className="text-xs font-bold p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800 cursor-pointer"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} ({cls.shift})
                </option>
              ))}
            </select>
          </div>

          {(userRole === 'COORDENADOR' || userRole === 'DIRETOR') && (
            <button
              onClick={() => setShowCreateClassModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nova Turma</span>
            </button>
          )}
        </div>
      </div>


      {/* SISTEMA DE CHAMADA INTEGRADO */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 sm:p-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <CalendarCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base text-slate-900 font-['Outfit']">
                  Chamada Diária • {activeClass?.name}
                </h3>
                {isEditingExisting && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
                    <Edit3 className="w-3 h-3" />
                    <span>Modo Edição</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {activeClass?.grade_level} • Turno {activeClass?.shift} ({students.length} matriculados)
              </p>
            </div>
          </div>
        </div>

        {/* Success Alert */}
        {saveSuccessMessage && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{saveSuccessMessage}</span>
          </div>
        )}

        {/* Presence Counter & Select All */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-slate-700">
              Alunos Presentes no Dia:
            </span>
            <span
              className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                presencePercent >= 85
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {presentStudentIds.length} / {students.length} ({presencePercent}%)
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              onClick={() => selectAll(true)}
              className="text-blue-600 hover:text-blue-700 font-bold cursor-pointer"
            >
              Marcar Todos
            </button>
            <span className="text-slate-300">|</span>
            <button
              onClick={() => selectAll(false)}
              className="text-slate-500 hover:text-slate-700 font-semibold cursor-pointer"
            >
              Desmarcar Todos
            </button>
          </div>
        </div>

        {/* Students Checklist Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {students.map((student) => {
            const isPresent = presentStudentIds.includes(student.id);
            return (
              <div
                key={student.id}
                onClick={() => toggleStudentPresence(student.id)}
                className={`p-3.5 rounded-2xl border transition flex items-center justify-between gap-3 cursor-pointer select-none ${
                  isPresent
                    ? 'bg-emerald-50/50 border-emerald-300 hover:bg-emerald-50 shadow-2xs'
                    : 'bg-slate-50/70 border-slate-200 opacity-60 hover:opacity-90'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={student.avatar}
                    alt={student.name}
                    className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-xs text-slate-900 truncate">
                      {student.name}
                    </p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <LevelBadge level={student.current_level} size="sm" />
                    </div>
                  </div>
                </div>

                <div className="shrink-0 flex items-center">
                  {isPresent ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full border border-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Presente</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 bg-rose-50 px-2.5 py-1 rounded-full border border-rose-200">
                      <XCircle className="w-3.5 h-3.5 text-rose-500" />
                      <span>Ausente</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Observações da Chamada (Expansível) */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Observações da Chamada (Ocorrências pedagógicas, atestados médicos, justificativas)
          </label>
          <textarea
            value={attendanceNotes}
            onChange={(e) => setAttendanceNotes(e.target.value)}
            placeholder="Ex.: Lucas ausente com justificativa médica. Turma muito participativa na dinâmica de rimas com materiais concretos."
            rows={3}
            className="w-full text-xs p-3.5 rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition resize-y min-h-[70px]"
          />
        </div>

        {/* Botões de Ação Exigidos: Enviar Chamada / Editar Chamada / Iniciar MAPA */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <button
              onClick={handleSaveAttendance}
              disabled={isSavingAttendance}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {isSavingAttendance
                  ? 'Salvando...'
                  : isEditingExisting
                  ? 'Editar Chamada'
                  : 'Enviar Chamada'}
              </span>
            </button>

            <button
              onClick={handleOpenHistory}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
            >
              <History className="w-4 h-4 text-slate-500" />
              <span>Acessar Chamadas Anteriores</span>
            </button>
          </div>

          <button
            onClick={() => {
              if (presentStudentIds.length === 0) {
                alert('Selecione ao menos um aluno presente para iniciar o MAPA.');
                return;
              }
              onStartMapaForStudents(activeClass.id, presentStudentIds);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-md transition cursor-pointer"
          >
            <ClipboardList className="w-4 h-4" />
            <span>Iniciar MAPA para os Presentes ({presentStudentIds.length})</span>
            <ArrowRight className="w-3.5 h-3.5 ml-1" />
          </button>
        </div>
      </div>

      {/* LISTA COMPLETA DE ALUNOS COM FILTRO POR TODOS OS NÍVEIS */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 sm:p-7 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-base text-slate-900 font-['Outfit']">
              Estudantes Matriculados na Turma
            </h3>
            <p className="text-xs text-slate-500">
              Filtre por qualquer nível do sistema ATIVA e consulte as competências dominadas
            </p>
          </div>

          {/* Filtro de Trilha */}
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-600">Trilha / Nível:</label>
            <select
              value={selectedLevelFilter}
              onChange={(e) => setSelectedLevelFilter(e.target.value)}
              className="text-xs font-bold px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 cursor-pointer"
            >
              <option value="todos">Todas as Trilhas / Níveis</option>
              <option value="Desbravador">Desbravador</option>
              <option value="Mochileiro">Mochileiro</option>
              <option value="Navegador">Navegador</option>
              <option value="Mergulhador">Mergulhador</option>
              <option value="Alpinista">Alpinista</option>
              <option value="Aviador">Aviador</option>
              <option value="Astronauta">Astronauta</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider">
                <th className="pb-3 px-3">Estudante</th>
                <th className="pb-3 px-3">Matrícula</th>
                <th className="pb-3 px-3">Nível Atual (ZDP)</th>
                <th className="pb-3 px-3">Competências Masterizadas</th>
                <th className="pb-3 px-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400 italic">
                    Nenhum estudante encontrado com o filtro selecionado.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((std) => (
                  <tr key={std.id} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={std.avatar}
                          alt={std.name}
                          className="w-8 h-8 rounded-full object-cover"
                        />
                        <span className="font-bold text-slate-900">{std.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-500 font-mono">
                      {std.registration_number}
                    </td>
                    <td className="py-3 px-3">
                      <LevelBadge level={std.current_level} size="sm" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1">
                        {std.mastered_skills?.slice(0, 4).map((sk) => (
                          <span
                            key={sk}
                            className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-200"
                          >
                            {sk}
                          </span>
                        ))}
                        {(std.mastered_skills?.length || 0) > 4 && (
                          <span className="text-[10px] text-slate-400 self-center">
                            +{(std.mastered_skills?.length || 0) - 4}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => onSelectStudentDetails && onSelectStudentDetails(std)}
                        className="text-xs font-bold text-blue-600 hover:text-blue-800 transition cursor-pointer"
                      >
                        Ver Detalhes
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: HISTÓRICO DE FREQUÊNCIA & EDITAR REGISTROS ANTIGOS */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-7 space-y-4 shadow-2xl border border-slate-100 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-base text-slate-900 font-['Outfit']">
                  Histórico de Chamadas Anteriores • {activeClass?.name}
                </h3>
              </div>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {loadingHistory ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Carregando registros de frequência...
                </div>
              ) : historyRecords.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Nenhuma chamada registrada anteriormente nesta turma.
                </div>
              ) : (
                historyRecords.map((rec) => {
                  const pct = Math.round(
                    (rec.present_student_ids.length / (students.length || 1)) * 100
                  );
                  return (
                    <div
                      key={rec.id}
                      className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5">
                          <CalendarCheck className="w-4 h-4 text-blue-600" />
                          <span>{rec.date}</span>
                        </span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-black px-2 py-0.5 rounded-full text-[11px] ${
                              pct >= 85
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {rec.present_student_ids.length} presentes ({pct}%)
                          </span>
                          <button
                            onClick={() => handleLoadPastAttendanceToEdit(rec)}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold text-[11px] transition cursor-pointer flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Editar</span>
                          </button>
                        </div>
                      </div>
                      {rec.notes && (
                        <p className="text-slate-600 bg-white p-2.5 rounded-xl border border-slate-200/60 text-[11px]">
                          <strong>Obs:</strong> {rec.notes}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 text-right">
              <button
                onClick={() => setShowHistoryModal(false)}
                className="px-4 py-2 bg-slate-800 text-white rounded-xl text-xs font-bold hover:bg-slate-700 transition cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CRIAR NOVA TURMA (COORDENADOR / DIRETOR) */}
      {showCreateClassModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateClass}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-100"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900 font-['Outfit']">Criar Nova Turma</h3>
              <button
                type="button"
                onClick={() => setShowCreateClassModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nome da Turma
              </label>
              <input
                type="text"
                required
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                placeholder="Ex.: Turma 202 - Mochileiros do Saber"
                className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Série / Ciclo Escolar
              </label>
              <select
                value={newClassGrade}
                onChange={(e) => setNewClassGrade(e.target.value)}
                className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="1º e 2º Ano (Fundamental I)">1º e 2º Ano (Fundamental I)</option>
                <option value="3º Ano (Fundamental I)">3º Ano (Fundamental I)</option>
                <option value="4º e 5º Ano (Fundamental I)">4º e 5º Ano (Fundamental I)</option>
                <option value="6º ao 9º Ano (Fundamental II)">6º ao 9º Ano (Fundamental II)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Turno</label>
              <select
                value={newClassShift}
                onChange={(e) => setNewClassShift(e.target.value as any)}
                className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="Matutino">Matutino</option>
                <option value="Vespertino">Vespertino</option>
                <option value="Integral">Integral</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowCreateClassModal(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-200 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-500 transition cursor-pointer shadow-xs"
              >
                Salvar Turma
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
