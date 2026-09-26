import React, { useState, useEffect, useMemo } from 'react';
import {
  ClipboardList,
  CheckCircle2,
  Users,
  Layers,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  BookOpen,
  Calendar,
  Check,
  Zap,
  Compass,
  Filter,
  AlertCircle,
  X,
  UserCheck,
  Search,
  Lock,
  Clock,
  CalendarDays,
} from 'lucide-react';
import type {
  ClassRoom,
  KnowledgeTrack,
  MAPATargetType,
  Student,
  User,
} from '../types/index.ts';
import { ATIVA_COMPETENCY_TREE, ATIVA_TRACKS } from '../data/ativaMatrix.ts';
import { LevelBadge } from './LevelBadge.tsx';
import { AdaptiveQuizModal } from './AdaptiveQuizModal.tsx';
import { StudentTrackRow } from './StudentTrackRow.tsx';
import { GuestRestrictedModal } from './GuestRestrictedModal.tsx';
import { formatDateBR, getTodayDateString } from '../utils/dateUtils.ts';

interface MapaStepperProps {
  classes: ClassRoom[];
  students: Student[];
  currentUser?: User | null;
  initialClassId?: string;
  initialSelectedStudentIds?: string[];
  onApplyMapa: (payload: {
    title: string;
    class_id: string;
    target_type: MAPATargetType;
    target_ids: string[];
    track: KnowledgeTrack;
    skill_codes: string[];
    notes?: string;
    scheduled_date?: string;
  }) => Promise<void>;
  onEvaluationCreated: () => void;
  onStudentUpdated?: (updated: Student) => void;
}

export interface StudentEvaluationPlan {
  activeTracks: KnowledgeTrack[];
  skillsByTrack: Partial<Record<KnowledgeTrack, string[]>>;
}

export const MapaStepper: React.FC<MapaStepperProps> = ({
  classes,
  students,
  currentUser,
  initialClassId,
  initialSelectedStudentIds,
  onApplyMapa,
  onEvaluationCreated,
  onStudentUpdated,
}) => {
  const [guestModalOpen, setGuestModalOpen] = useState<boolean>(false);
  const [step, setStep] = useState<number>(1);
  const [selectedClassId, setSelectedClassId] = useState<string>(
    initialClassId || classes[0]?.id || ''
  );
  const [targetType, setTargetType] = useState<MAPATargetType>(
    initialSelectedStudentIds && initialSelectedStudentIds.length === 1
      ? 'student'
      : initialSelectedStudentIds && initialSelectedStudentIds.length > 1
      ? 'group'
      : 'student'
  );
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(
    initialSelectedStudentIds || []
  );
  const [studentSearchTerm, setStudentSearchTerm] = useState<string>('');

  const [applicationDate, setApplicationDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );

  // Per-student evaluation plans: studentId -> { activeTracks, skillsByTrack }
  const [studentPlans, setStudentPlans] = useState<Record<string, StudentEvaluationPlan>>({});

  // Filters in Step 2
  const [filterTrack, setFilterTrack] = useState<KnowledgeTrack | 'all'>('all');

  const [assessmentTitle, setAssessmentTitle] = useState<string>(
    'MAPA Diagnóstico Ciclo 1 - Matriz ATIVA'
  );
  const [assessmentNotes, setAssessmentNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Adaptive test modal trigger
  const [activeQuizStudent, setActiveQuizStudent] = useState<Student | null>(null);
  const [activeQuizTrack, setActiveQuizTrack] = useState<KnowledgeTrack>('Leitura');

  useEffect(() => {
    if (initialClassId) setSelectedClassId(initialClassId);
    if (initialSelectedStudentIds && initialSelectedStudentIds.length > 0) {
      setSelectedStudentIds(initialSelectedStudentIds);
      setTargetType(initialSelectedStudentIds.length === 1 ? 'student' : 'group');
    }
  }, [initialClassId, initialSelectedStudentIds]);

  const classStudents = students.filter((s) => s.class_id === selectedClassId);
  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0];

  // Auto-select first student if targetType is student and no student selected yet
  useEffect(() => {
    if (targetType === 'student' && selectedStudentIds.length === 0 && classStudents.length > 0) {
      setSelectedStudentIds([classStudents[0].id]);
    }
  }, [targetType, selectedClassId, classStudents.length]);

  // Target students selected in Step 1
  const targetStudents = useMemo(() => {
    if (targetType === 'class') {
      return classStudents;
    }
    if (targetType === 'student') {
      const single = classStudents.find((s) => selectedStudentIds.includes(s.id));
      return single ? [single] : (classStudents[0] ? [classStudents[0]] : []);
    }
    return classStudents.filter((s) => selectedStudentIds.includes(s.id));
  }, [targetType, classStudents, selectedStudentIds]);

  // Pre-fill student plans based on student's current level (ZDP)
  useEffect(() => {
    if (targetStudents.length === 0) return;

    setStudentPlans((prev) => {
      const next = { ...prev };
      let changed = false;

      const defaultTracks: KnowledgeTrack[] = [
        'Leitura',
        'Matemática',
        'Redação',
        'Descoberta',
        'Habilidades para a Vida',
      ];

      targetStudents.forEach((student) => {
        if (!next[student.id]) {
          changed = true;
          const initialSkills: Partial<Record<KnowledgeTrack, string[]>> = {};

          defaultTracks.forEach((trk) => {
            const trackComps = ATIVA_COMPETENCY_TREE.filter((c) => c.track === trk);
            const levelComps = trackComps.filter((c) => c.level === student.current_level);
            if (levelComps.length > 0) {
              initialSkills[trk] = levelComps.map((c) => c.code);
            } else {
              initialSkills[trk] = trackComps.slice(0, Math.min(2, trackComps.length)).map((c) => c.code);
            }
          });

          next[student.id] = {
            activeTracks: defaultTracks,
            skillsByTrack: initialSkills,
          };
        }
      });

      return changed ? next : prev;
    });
  }, [targetStudents]);

  const toggleStudentSelection = (id: string) => {
    if (targetType === 'student') {
      setSelectedStudentIds([id]);
    } else {
      setSelectedStudentIds((prev) =>
        prev.includes(id) ? prev.filter((sId) => sId !== id) : [...prev, id]
      );
    }
  };

  const handleToggleTrackForStudent = (studentId: string, track: KnowledgeTrack) => {
    setStudentPlans((prev) => {
      const current = prev[studentId] || { activeTracks: [], skillsByTrack: {} };
      const isActive = current.activeTracks.includes(track);
      const updatedTracks = isActive
        ? current.activeTracks.filter((t) => t !== track)
        : [...current.activeTracks, track];

      const updatedSkills = { ...current.skillsByTrack };
      if (!isActive && (!updatedSkills[track] || updatedSkills[track]?.length === 0)) {
        const student = students.find((s) => s.id === studentId);
        const trackComps = ATIVA_COMPETENCY_TREE.filter((c) => c.track === track);
        const levelComps = trackComps.filter((c) => c.level === student?.current_level);
        updatedSkills[track] =
          levelComps.length > 0
            ? levelComps.map((c) => c.code)
            : trackComps.slice(0, Math.min(2, trackComps.length)).map((c) => c.code);
      }

      return {
        ...prev,
        [studentId]: {
          activeTracks: updatedTracks,
          skillsByTrack: updatedSkills,
        },
      };
    });
  };

  const handleToggleSkill = (studentId: string, track: KnowledgeTrack, skillCode: string) => {
    setStudentPlans((prev) => {
      const current = prev[studentId] || { activeTracks: [], skillsByTrack: {} };
      const currentSkills = current.skillsByTrack[track] || [];
      const updatedSkills = currentSkills.includes(skillCode)
        ? currentSkills.filter((c) => c !== skillCode)
        : [...currentSkills, skillCode];

      return {
        ...prev,
        [studentId]: {
          ...current,
          skillsByTrack: {
            ...current.skillsByTrack,
            [track]: updatedSkills,
          },
        },
      };
    });
  };

  const handleSelectAllSkills = (studentId: string, track: KnowledgeTrack) => {
    const allCodes = ATIVA_COMPETENCY_TREE.filter((c) => c.track === track).map((c) => c.code);
    setStudentPlans((prev) => {
      const current = prev[studentId] || { activeTracks: [], skillsByTrack: {} };
      return {
        ...prev,
        [studentId]: {
          ...current,
          skillsByTrack: {
            ...current.skillsByTrack,
            [track]: allCodes,
          },
        },
      };
    });
  };

  const handleSelectZdpSkills = (studentId: string, track: KnowledgeTrack) => {
    const student = students.find((s) => s.id === studentId);
    const trackComps = ATIVA_COMPETENCY_TREE.filter((c) => c.track === track);
    const levelComps = trackComps.filter((c) => c.level === student?.current_level);
    const codes =
      levelComps.length > 0
        ? levelComps.map((c) => c.code)
        : trackComps.slice(0, Math.min(2, trackComps.length)).map((c) => c.code);

    setStudentPlans((prev) => {
      const current = prev[studentId] || { activeTracks: [], skillsByTrack: {} };
      return {
        ...prev,
        [studentId]: {
          ...current,
          skillsByTrack: {
            ...current.skillsByTrack,
            [track]: codes,
          },
        },
      };
    });
  };

  const handleEnableAllTracksForStudent = (studentId: string) => {
    const allTrackIds = ATIVA_TRACKS.map((t) => t.id);
    const student = students.find((s) => s.id === studentId);
    setStudentPlans((prev) => {
      const current = prev[studentId] || { activeTracks: [], skillsByTrack: {} };
      const updatedSkills = { ...current.skillsByTrack };

      allTrackIds.forEach((trk) => {
        if (!updatedSkills[trk] || updatedSkills[trk]?.length === 0) {
          const trackComps = ATIVA_COMPETENCY_TREE.filter((c) => c.track === trk);
          const levelComps = trackComps.filter((c) => c.level === student?.current_level);
          updatedSkills[trk] =
            levelComps.length > 0
              ? levelComps.map((c) => c.code)
              : trackComps.slice(0, Math.min(2, trackComps.length)).map((c) => c.code);
        }
      });

      return {
        ...prev,
        [studentId]: {
          activeTracks: allTrackIds,
          skillsByTrack: updatedSkills,
        },
      };
    });
  };

  const handleDisableAllTracksForStudent = (studentId: string) => {
    setStudentPlans((prev) => {
      const current = prev[studentId] || { activeTracks: [], skillsByTrack: {} };
      return {
        ...prev,
        [studentId]: {
          ...current,
          activeTracks: [],
        },
      };
    });
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (!selectedClassId) {
        alert('Por favor, selecione uma turma.');
        return;
      }
      if (targetType === 'student' && selectedStudentIds.length === 0) {
        alert('Por favor, selecione o aluno para a avaliação individual.');
        return;
      }
      if (targetType === 'group' && selectedStudentIds.length === 0) {
        alert('Por favor, selecione ao menos um estudante para a aplicação.');
        return;
      }
      if (!applicationDate) {
        alert('Por favor, selecione a data determinada de aplicação do MAPA.');
        return;
      }
    }
    if (step === 2) {
      let hasValid = false;
      for (const std of targetStudents) {
        const plan = studentPlans[std.id];
        if (plan && plan.activeTracks.length > 0) {
          for (const trk of plan.activeTracks) {
            if ((plan.skillsByTrack[trk]?.length || 0) > 0) {
              hasValid = true;
              break;
            }
          }
        }
        if (hasValid) break;
      }

      if (!hasValid) {
        alert('Por favor, aprove ao menos uma competência em uma trilha ativa para o aluno.');
        return;
      }
    }
    setStep((prev) => Math.min(prev + 1, 3));
  };

  const handlePrevStep = () => {
    setStep((prev) => Math.max(prev - 1, 1));
  };

  const handleSaveAndSchedule = async () => {
    if (currentUser?.isExternalGuest) {
      setGuestModalOpen(true);
      return;
    }

    setIsSubmitting(true);
    try {
      const activeTracksSet = new Set<KnowledgeTrack>();
      targetStudents.forEach((std) => {
        const plan = studentPlans[std.id];
        if (plan) {
          plan.activeTracks.forEach((trk) => {
            if ((plan.skillsByTrack[trk]?.length || 0) > 0) {
              activeTracksSet.add(trk);
            }
          });
        }
      });

      const activeTracks = Array.from(activeTracksSet);
      if (activeTracks.length === 0) {
        alert('Por favor, ative ao menos uma trilha para ao menos um aluno.');
        setIsSubmitting(false);
        return;
      }

      for (const trk of activeTracks) {
        const studentsForTrack = targetStudents.filter((std) => {
          const plan = studentPlans[std.id];
          return (
            plan &&
            plan.activeTracks.includes(trk) &&
            (plan.skillsByTrack[trk]?.length || 0) > 0
          );
        });

        if (studentsForTrack.length === 0) continue;

        const skillCodes = Array.from(
          new Set(
            studentsForTrack.flatMap(
              (std) => studentPlans[std.id]?.skillsByTrack[trk] || []
            )
          )
        );

        const targetIds = studentsForTrack.map((s) => s.id);
        const dynamicTitle =
          activeTracks.length > 1
            ? `${assessmentTitle} (${trk})`
            : assessmentTitle;

        await onApplyMapa({
          title: dynamicTitle,
          class_id: selectedClassId,
          target_type:
            targetType === 'student'
              ? 'student'
              : targetIds.length === classStudents.length
              ? 'class'
              : 'group',
          target_ids: targetIds,
          track: trk,
          skill_codes: skillCodes,
          notes: assessmentNotes,
          scheduled_date: applicationDate,
        });
      }

      setSuccessToast(
        `MAPA gerado e agendado com sucesso! Estará disponível para o aluno realizar exclusivamente em ${formatDateBR(applicationDate)}.`
      );
      setTimeout(() => {
        setSuccessToast(null);
        onEvaluationCreated();
      }, 2500);
    } catch (err: any) {
      if (err.message && err.message.includes('suporte')) {
        setGuestModalOpen(true);
      } else {
        alert(err.message || 'Erro ao criar avaliação MAPA.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLaunchLiveAdaptiveTest = () => {
    if (currentUser?.isExternalGuest) {
      setGuestModalOpen(true);
      return;
    }

    let candidateStudent: Student | undefined = targetStudents.find((s) => {
      const plan = studentPlans[s.id];
      return plan && plan.activeTracks.length > 0;
    });

    if (!candidateStudent) {
      candidateStudent = targetStudents[0] || classStudents[0];
    }

    if (!candidateStudent) {
      alert('Selecione um aluno para iniciar a testagem adaptativa em tela.');
      return;
    }

    const candidatePlan = studentPlans[candidateStudent.id];
    const candidateTrack = candidatePlan?.activeTracks[0] || 'Leitura';

    setActiveQuizTrack(candidateTrack);
    setActiveQuizStudent(candidateStudent);
  };

  const filteredTargetStudents = targetStudents;

  return (
    <div className="space-y-6">
      {/* Stepper Progress Bar (Passo 1, Passo 2, Resumo) */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-xs">
        <div className="flex items-center justify-between">
          {[
            { num: 1, title: 'Filtro & Escopo' },
            { num: 2, title: 'Trilhas & Habilidades (ZDP)' },
            { num: 3, title: 'Gerar & Aplicar MAPA' },
          ].map((item, index) => {
            const isActive = step === item.num;
            const isPassed = step > item.num;
            return (
              <React.Fragment key={item.num}>
                <div className="flex items-center gap-2">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs transition ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30'
                        : isPassed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {isPassed ? <Check className="w-4 h-4" /> : item.num}
                  </div>
                  <span
                    className={`text-xs font-bold hidden sm:inline ${
                      isActive ? 'text-blue-700' : isPassed ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {item.title}
                  </span>
                </div>
                {index < 2 && (
                  <div
                    className={`flex-1 h-1 mx-2 sm:mx-4 rounded-full ${
                      step > index + 1 ? 'bg-emerald-500' : 'bg-slate-100'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Toast Feedback */}
      {successToast && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl text-xs text-emerald-900 font-bold flex items-center gap-2.5 shadow-md animate-in slide-in-from-top duration-300">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* PASSO 1: FILTRO E ESCOPO DA TURMA & ALUNOS */}
      {step === 1 && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
                Professor para Aluno
              </span>
            </div>
            <h3 className="text-lg font-bold text-slate-900 font-['Outfit'] mt-1.5">
              Passo 1: Escolha a Turma, o Aluno e a Data Determinada
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Selecione a turma, escolha o aluno individual ou grupo que será avaliado, e determine a data em que o MAPA estará disponível.
            </p>
          </div>

          {/* 1. Seletor de Turma */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              1. Selecione a Turma:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {classes.map((cls) => {
                const isSelected = cls.id === selectedClassId;
                const count = students.filter((s) => s.class_id === cls.id).length;
                return (
                  <div
                    key={cls.id}
                    onClick={() => {
                      setSelectedClassId(cls.id);
                      setSelectedStudentIds([]);
                    }}
                    className={`p-4 rounded-2xl border-2 transition cursor-pointer flex flex-col justify-between gap-2 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/50 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-900">{cls.name}</span>
                      <div
                        className={`w-4 h-4 rounded-full flex items-center justify-center ${
                          isSelected ? 'bg-blue-600 text-white' : 'border border-slate-300'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {cls.grade_level} • {count} alunos matriculados
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Escopo: Aluno Individual / Grupo / Turma Toda */}
          <div className="space-y-3 pt-3 border-t border-slate-100">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              2. Escolha o Aluno ou Escopo da Avaliação:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  id: 'student' as MAPATargetType,
                  title: 'Aluno Individual',
                  desc: 'Professor escolhe um aluno específico para avaliação diagnóstica individualizada.',
                  icon: UserCheck,
                  badge: 'Recomendado',
                },
                {
                  id: 'group' as MAPATargetType,
                  title: 'Grupo de Alunos',
                  desc: 'Selecione múltiplos alunos específicos da sala com trilhas personalizadas.',
                  icon: Layers,
                },
                {
                  id: 'class' as MAPATargetType,
                  title: 'Turma Completa',
                  desc: 'Aplica a avaliação diagnóstica para todos os alunos matriculados nesta turma.',
                  icon: Users,
                },
              ].map((tgt) => {
                const Icon = tgt.icon;
                const isSelected = targetType === tgt.id;
                return (
                  <div
                    key={tgt.id}
                    onClick={() => {
                      setTargetType(tgt.id);
                      if (tgt.id === 'class') {
                        setSelectedStudentIds([]);
                      } else if (tgt.id === 'student' && classStudents.length > 0) {
                        setSelectedStudentIds([classStudents[0].id]);
                      }
                    }}
                    className={`p-4 rounded-2xl border-2 transition cursor-pointer flex flex-col justify-between gap-2.5 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/60 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-blue-600 text-white shadow-2xs' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="font-bold text-xs text-slate-900">{tgt.title}</span>
                      </div>
                      <div
                        className={`w-4 h-4 rounded-full flex items-center justify-center ${
                          isSelected ? 'bg-blue-600 text-white' : 'border border-slate-300'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">{tgt.desc}</p>
                    {tgt.badge && (
                      <span className="inline-block self-start text-[9px] font-bold text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded-md">
                        {tgt.badge}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2a. Seletor de Aluno Individual */}
          {targetType === 'student' && (
            <div className="space-y-3 p-4.5 rounded-2xl bg-slate-50/80 border border-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-blue-600" />
                    <span>Selecione o Aluno para este MAPA ({classStudents.length} na turma):</span>
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Clique sobre o card do aluno desejado para direcionar a avaliação:
                  </p>
                </div>
                {/* Search */}
                <div className="relative min-w-[200px]">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={studentSearchTerm}
                    onChange={(e) => setStudentSearchTerm(e.target.value)}
                    placeholder="Filtrar por nome ou matrícula..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
                {classStudents
                  .filter((s) => {
                    if (!studentSearchTerm.trim()) return true;
                    const q = studentSearchTerm.toLowerCase();
                    return (
                      s.name.toLowerCase().includes(q) ||
                      s.registration_number.toLowerCase().includes(q)
                    );
                  })
                  .map((std) => {
                    const isSelected = selectedStudentIds.includes(std.id);
                    return (
                      <div
                        key={std.id}
                        onClick={() => setSelectedStudentIds([std.id])}
                        className={`p-3 rounded-2xl border-2 transition cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'border-blue-600 bg-white shadow-xs ring-1 ring-blue-500/20'
                            : 'border-slate-200 hover:border-slate-300 bg-white/90'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={std.avatar}
                            alt={std.name}
                            className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200 shadow-2xs"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">{std.name}</p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <LevelBadge level={std.current_level} size="sm" />
                              <span className="text-[10px] text-slate-400 font-mono">
                                #{std.registration_number}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-blue-600 text-white' : 'border border-slate-300 bg-white'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3" />}
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* Selected Student Highlight Banner */}
              {targetStudents.length > 0 && (
                <div className="p-3 bg-blue-100/60 border border-blue-300 rounded-xl flex items-center justify-between gap-3 text-xs text-blue-900 font-bold">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>
                      Aluno Selecionado: <strong>{targetStudents[0].name}</strong> • Nível: <strong>{targetStudents[0].current_level}</strong> • Matrícula: {targetStudents[0].registration_number}
                    </span>
                  </div>
                  <span className="text-[10px] uppercase font-black tracking-wide bg-blue-600 text-white px-2 py-0.5 rounded">
                    Ativo
                  </span>
                </div>
              )}
            </div>
          )}

          {/* 2b. Seletor de Grupo de Alunos */}
          {targetType === 'group' && (
            <div className="space-y-3 p-4.5 rounded-2xl bg-slate-50/80 border border-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  Selecione os Alunos do Grupo ({selectedStudentIds.length} selecionados):
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedStudentIds(classStudents.map((s) => s.id))}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    Selecionar Todos
                  </button>
                  <span className="text-slate-300">•</span>
                  <button
                    type="button"
                    onClick={() => setSelectedStudentIds([])}
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
                {classStudents.map((std) => {
                  const isChecked = selectedStudentIds.includes(std.id);
                  return (
                    <div
                      key={std.id}
                      onClick={() => toggleStudentSelection(std.id)}
                      className={`p-3 rounded-xl border transition flex items-center justify-between gap-2 cursor-pointer ${
                        isChecked
                          ? 'border-blue-500 bg-white font-semibold shadow-2xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white opacity-80'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={std.avatar}
                          alt={std.name}
                          className="w-8 h-8 rounded-full object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{std.name}</p>
                          <LevelBadge level={std.current_level} size="sm" />
                        </div>
                      </div>
                      <div
                        className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 ${
                          isChecked ? 'bg-blue-600 text-white' : 'border border-slate-300'
                        }`}
                      >
                        {isChecked && <Check className="w-3 h-3" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Seleção da Data Determinada e Regra de Disponibilidade */}
          <div className="space-y-3 pt-3 border-t border-slate-100">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-blue-600" />
              <span>3. Selecione a Data Determinada de Realização do MAPA:</span>
            </label>

            {/* Quick Presets */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-500">Atalhos de data:</span>
              {[
                { label: 'Hoje', val: getTodayDateString() },
                {
                  label: 'Amanhã',
                  val: new Date(Date.now() + 86400000).toISOString().split('T')[0],
                },
                {
                  label: 'Em 3 dias',
                  val: new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
                },
                {
                  label: 'Em 7 dias (Próx. Semana)',
                  val: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
                },
              ].map((preset) => {
                const isActive = applicationDate === preset.val;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setApplicationDate(preset.val)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
                      isActive
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {preset.label} ({formatDateBR(preset.val)})
                  </button>
                );
              })}
            </div>

            {/* Custom Date Input */}
            <div className="max-w-xs">
              <input
                type="date"
                value={applicationDate}
                onChange={(e) => setApplicationDate(e.target.value)}
                className="w-full text-xs font-bold p-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
              />
            </div>

            {/* Availability Rule Notice Box */}
            <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-300 text-amber-950 text-xs space-y-1.5 shadow-2xs">
              <div className="flex items-center gap-2 font-black text-amber-900 font-['Outfit']">
                <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Regra do Sistema: Disponibilidade Exclusiva na Data Determinada</span>
              </div>
              <p className="leading-relaxed text-[11px] text-amber-900/90">
                O MAPA gerado estará disponível no perfil do estudante para realização <strong>apenas na data determinada ({formatDateBR(applicationDate)})</strong>.
                Antes desta data, a avaliação aparecerá como <strong>Agendada / Bloqueada</strong> para o aluno; e após esta data, constará como prazo expirado.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* PASSO 2: APROVAÇÃO DAS COMPETÊNCIAS PELO PROFESSOR */}
      {step === 2 && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100/70 px-2.5 py-1 rounded-lg border border-emerald-300">
                    Aprovação Docente de Competências
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 font-['Outfit'] mt-1.5">
                  Passo 2: Aprove as Competências a Ser Avaliada de Cada Aluno
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
                  Abaixo está cada aluno selecionado com as competências previamente recomendadas pela IA baseada na Zona de Desenvolvimento Proximal (ZDP). O professor tem total autonomia para aprovar, desmarcar ou incluir habilidades antes de gerar o MAPA.
                </p>
              </div>

              <div className="px-4 py-2.5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-bold shrink-0 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-600" />
                <span>{targetStudents.length} Aluno(s) no Escopo</span>
              </div>
            </div>

            {/* Filtrar Trilha */}
            <div className="pt-3 border-t border-slate-100 flex items-center gap-2 overflow-x-auto text-xs pb-1">
              <span className="text-slate-500 font-bold text-xs shrink-0 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-blue-600" />
                <span>Filtrar Trilha:</span>
              </span>
              <button
                type="button"
                onClick={() => setFilterTrack('all')}
                className={`px-3 py-1.5 rounded-xl font-bold transition shrink-0 cursor-pointer ${
                  filterTrack === 'all'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Todas
              </button>
              {ATIVA_TRACKS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterTrack(t.id)}
                  className={`px-3 py-1.5 rounded-xl font-bold transition shrink-0 cursor-pointer ${
                    filterTrack === t.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {t.id}
                </button>
              ))}
            </div>
          </div>

          {/* Renderiza cada aluno e as competências aprovadas */}
          <div className="space-y-4">
            {filteredTargetStudents.map((std) => {
              const plan = studentPlans[std.id] || {
                activeTracks: [],
                skillsByTrack: {},
              };

              return (
                <StudentTrackRow
                  key={std.id}
                  student={std}
                  activeTracks={plan.activeTracks}
                  skillsByTrack={plan.skillsByTrack}
                  onToggleTrack={handleToggleTrackForStudent}
                  onToggleSkill={handleToggleSkill}
                  onSelectAllSkills={handleSelectAllSkills}
                  onSelectZdpSkills={handleSelectZdpSkills}
                  onEnableAllTracks={handleEnableAllTracksForStudent}
                  onDisableAllTracks={handleDisableAllTracksForStudent}
                  filterTrack={filterTrack}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* PASSO 3: REVISÃO, DATA DETERMINADA E GERAÇÃO DO MAPA */}
      {step === 3 && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 font-['Outfit']">
              Passo 3: Revisão e Geração do MAPA Agendado
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Confira os dados da turma, aluno(s), competências aprovadas e a data determinada em que o MAPA estará liberado.
            </p>
          </div>

          {/* Date & Rule Confirmation Card */}
          <div className="p-4.5 rounded-2xl bg-gradient-to-r from-blue-50 via-indigo-50 to-slate-50 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700 block">
                  Data Determinada de Realização:
                </span>
                <span className="text-base font-black text-slate-900 font-['Outfit']">
                  {formatDateBR(applicationDate)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-blue-200 text-xs font-bold text-blue-900">
              <Lock className="w-3.5 h-3.5 text-blue-600" />
              <span>Liberado apenas nesta data</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 p-3.5 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Alunos e Competências Aprovadas</span>
              <span>Turma: {activeClass?.name}</span>
            </div>

            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {targetStudents.map((std) => {
                const plan = studentPlans[std.id] || { activeTracks: [], skillsByTrack: {} };
                const totalSkills = Object.values(plan.skillsByTrack).reduce(
                  (acc, curr) => acc + (curr?.length || 0),
                  0
                );
                return (
                  <div
                    key={std.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs bg-white hover:bg-slate-50 transition"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={std.avatar}
                        alt={std.name}
                        className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200"
                      />
                      <div>
                        <span className="font-bold text-slate-900 block">{std.name}</span>
                        <div className="flex items-center gap-2 mt-0.5">
                          <LevelBadge level={std.current_level} size="sm" />
                          <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            {totalSkills} comp. aprovadas
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {plan.activeTracks.map((trk) => (
                        <span
                          key={trk}
                          className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold"
                        >
                          {trk}: {plan.skillsByTrack[trk]?.length || 0} comp.
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Título do MAPA</label>
            <input
              type="text"
              value={assessmentTitle}
              onChange={(e) => setAssessmentTitle(e.target.value)}
              className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Orientações para os Professores e Aplicadores (Opcional)
            </label>
            <textarea
              rows={2}
              value={assessmentNotes}
              onChange={(e) => setAssessmentNotes(e.target.value)}
              placeholder="Ex.: Realizar mediação dialógica sem antecipar respostas. Observar autonomia."
              className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          {/* Opção Interativa: Iniciar Teste Adaptativo Imediato */}
          <div className="p-5 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-blue-800 text-xs font-bold">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>Demonstração Docente: Testar em Tela Imediatamente</span>
              </div>
              <p className="text-xs text-slate-600 max-w-md">
                Como professor, você pode testar o algoritmo adaptativo em tempo real para visualizar a experiência que o estudante terá na data programada.
              </p>
            </div>

            <button
              onClick={handleLaunchLiveAdaptiveTest}
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs shadow-md transition cursor-pointer flex items-center gap-2 shrink-0"
            >
              <Zap className="w-4 h-4 fill-slate-950" />
              <span>Testar em Tela</span>
            </button>
          </div>
        </div>
      )}

      {/* Stepper Navigation Buttons */}
      <div className="flex items-center justify-between pt-2">
        <button
          onClick={handlePrevStep}
          disabled={step === 1}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Voltar</span>
        </button>

        {step < 3 ? (
          <button
            onClick={handleNextStep}
            className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition cursor-pointer"
          >
            <span>Avançar</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={handleSaveAndSchedule}
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition cursor-pointer disabled:opacity-50"
          >
            <ClipboardList className="w-4 h-4" />
            <span>{isSubmitting ? 'Gerando e Liberando...' : 'Gerar e Liberar MAPA para Alunos'}</span>
          </button>
        )}
      </div>

      {/* MODAL ADAPTATIVO EM TEMPO REAL */}
      {activeQuizStudent && (
        <AdaptiveQuizModal
          student={activeQuizStudent}
          track={activeQuizTrack}
          assessmentId={`mapa-teacher-${activeQuizStudent.id}-${activeQuizTrack}`}
          onClose={() => setActiveQuizStudent(null)}
          onTestFinished={(updated, result) => {
            if (onStudentUpdated) onStudentUpdated(updated);
          }}
        />
      )}

      {/* MODAL DE RESTRIÇÃO PARA CONVIDADO EXTERNO */}
      <GuestRestrictedModal
        isOpen={guestModalOpen}
        onClose={() => setGuestModalOpen(false)}
        actionTitle="Aplicação de MAPA"
        userEmail={currentUser?.email}
      />
    </div>
  );
};
