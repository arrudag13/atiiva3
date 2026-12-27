import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ClipboardList,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Calendar,
  Check,
  Zap,
  Filter,
  AlertCircle,
  Search,
  Lock,
  CalendarDays,
  Building2,
  Users,
} from 'lucide-react';
import type {
  ClassRoom,
  KnowledgeTrack,
  MAPATargetType,
  Organization,
  Student,
  StudentLevel,
  User,
} from '../types/index.ts';
import { MAPA_COMPETENCY_TREE, MAPA_TRACKS } from '../data/ativaMatrix.ts';
import {
  getSuggestedMapaLevelForStudent,
  getSuggestedSkillsForTrack,
} from '../data/allCompetencyBank.ts';
import { LevelBadge } from './LevelBadge.tsx';
import { AdaptiveQuizModal } from './AdaptiveQuizModal.tsx';
import { StudentTrackRow } from './StudentTrackRow.tsx';
import { GuestRestrictedModal } from './GuestRestrictedModal.tsx';
import { formatDateBR, getTodayDateString } from '../utils/dateUtils.ts';

interface MapaStepperProps {
  classes: ClassRoom[];
  students: Student[];
  organizations?: Organization[];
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

const DEFAULT_MAPA_TRACKS: KnowledgeTrack[] = [
  'Leitura',
  'Matemática',
  'Redação',
  'Inglês',
];

function getInitials(name?: string): string {
  return (name || 'AL')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export const MapaStepper: React.FC<MapaStepperProps> = ({
  classes,
  students,
  organizations = [],
  currentUser,
  initialClassId,
  initialSelectedStudentIds,
  onApplyMapa,
  onEvaluationCreated,
  onStudentUpdated,
}) => {
  const [guestModalOpen, setGuestModalOpen] = useState<boolean>(false);
  const [step, setStep] = useState<number>(1);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Escolas acessíveis pelo usuário autenticado (RBAC já aplicado pelo servidor)
  const accessibleSchools = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();

    for (const org of organizations) {
      if (org?.id) {
        map.set(org.id, { id: org.id, name: org.name || org.id });
      }
    }

    for (const cls of classes) {
      const schoolId =
        cls.school_id || currentUser?.school_id || organizations[0]?.id || 'default-school';
      if (!map.has(schoolId)) {
        map.set(schoolId, {
          id: schoolId,
          name: cls.school_name || currentUser?.schoolName || schoolId,
        });
      }
    }

    return Array.from(map.values());
  }, [organizations, classes, currentUser?.school_id, currentUser?.schoolName]);

  const hasMultipleSchools = accessibleSchools.length > 1;

  const resolveClassSchoolId = (cls?: ClassRoom): string => {
    if (!cls) return accessibleSchools[0]?.id || '';
    return cls.school_id || currentUser?.school_id || accessibleSchools[0]?.id || 'default-school';
  };

  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(() => {
    const initialCls = classes.find((c) => c.id === initialClassId);
    if (initialCls) {
      return initialCls.school_id || currentUser?.school_id || organizations[0]?.id || 'default-school';
    }
    return accessibleSchools[0]?.id || '';
  });

  // Mantém escola válida sempre selecionada automaticamente
  useEffect(() => {
    if (accessibleSchools.length === 0) return;
    const isCurrentValid = accessibleSchools.some((s) => s.id === selectedSchoolId);
    if (!isCurrentValid) {
      const initialCls = classes.find((c) => c.id === initialClassId);
      const preferred = initialCls ? resolveClassSchoolId(initialCls) : accessibleSchools[0].id;
      setSelectedSchoolId(
        accessibleSchools.some((s) => s.id === preferred) ? preferred : accessibleSchools[0].id
      );
    }
  }, [accessibleSchools, selectedSchoolId, classes, initialClassId]);

  const visibleClasses = useMemo(() => {
    if (!hasMultipleSchools || !selectedSchoolId) {
      return classes;
    }
    return classes.filter((cls) => resolveClassSchoolId(cls) === selectedSchoolId);
  }, [classes, hasMultipleSchools, selectedSchoolId, accessibleSchools, currentUser?.school_id]);

  const [selectedClassId, setSelectedClassId] = useState<string>(
    initialClassId || visibleClasses[0]?.id || classes[0]?.id || ''
  );

  // Mantém turma válida dentro da escola selecionada
  useEffect(() => {
    if (visibleClasses.length === 0) {
      if (selectedClassId) setSelectedClassId('');
      return;
    }
    if (!visibleClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(visibleClasses[0].id);
    }
  }, [visibleClasses, selectedClassId]);

  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(
    initialSelectedStudentIds || []
  );
  const [studentSearchTerm, setStudentSearchTerm] = useState<string>('');
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});

  // Controla seleção automática "TODOS MARCADOS" ao trocar de turma sem sobrescrever ação manual de "Desmarcar todos"
  const lastAutoSelectedClassKeyRef = useRef<string>('');
  const hasAppliedExplicitInitialRef = useRef<boolean>(false);

  const [applicationDate, setApplicationDate] = useState<string>(
    getTodayDateString()
  );

  // Per-student evaluation plans: studentId -> { activeTracks, skillsByTrack }
  const [studentPlans, setStudentPlans] = useState<Record<string, StudentEvaluationPlan>>({});
  // Override manual de nível escolhido com 1 clique pelo professor no card do aluno no Passo 2
  const [studentLevelOverrides, setStudentLevelOverrides] = useState<
    Record<string, StudentLevel>
  >({});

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

  // Sincroniza quando o usuário navega a partir de um aluno específico (ex.: botão "Aplicar MAPA" em StudentsView)
  useEffect(() => {
    if (initialClassId) {
      const cls = classes.find((c) => c.id === initialClassId);
      if (cls) {
        const clsSchool = resolveClassSchoolId(cls);
        if (clsSchool) setSelectedSchoolId(clsSchool);
      }
      setSelectedClassId(initialClassId);
    }
    if (initialSelectedStudentIds && initialSelectedStudentIds.length > 0) {
      hasAppliedExplicitInitialRef.current = true;
      lastAutoSelectedClassKeyRef.current = `${initialClassId || ''}:explicit`;
      setSelectedStudentIds(initialSelectedStudentIds);
    }
  }, [initialClassId, initialSelectedStudentIds]);

  const classStudents = useMemo(
    () => students.filter((s) => s.class_id === selectedClassId),
    [students, selectedClassId]
  );

  const activeClass =
    visibleClasses.find((c) => c.id === selectedClassId) ||
    classes.find((c) => c.id === selectedClassId) ||
    visibleClasses[0];

  // Ao selecionar uma turma (ou carregar alunos da turma), marca TODOS os alunos por padrão
  useEffect(() => {
    if (!selectedClassId) {
      setSelectedStudentIds([]);
      lastAutoSelectedClassKeyRef.current = '';
      return;
    }

    const classKey = `${selectedClassId}:${classStudents.map((s) => s.id).join(',')}`;
    if (
      hasAppliedExplicitInitialRef.current &&
      selectedClassId === initialClassId &&
      initialSelectedStudentIds &&
      initialSelectedStudentIds.length > 0
    ) {
      // Mantém a pré-seleção explícita vinda de outra aba apenas na primeira carga daquela turma
      const validIds = initialSelectedStudentIds.filter((id) =>
        classStudents.some((s) => s.id === id)
      );
      if (validIds.length > 0) {
        lastAutoSelectedClassKeyRef.current = classKey;
        hasAppliedExplicitInitialRef.current = false;
        setSelectedStudentIds(validIds);
        return;
      }
    }

    if (lastAutoSelectedClassKeyRef.current !== classKey) {
      lastAutoSelectedClassKeyRef.current = classKey;
      setSelectedStudentIds(classStudents.map((s) => s.id));
    }
  }, [selectedClassId, classStudents, initialClassId, initialSelectedStudentIds]);

  // Alunos efetivamente selecionados no Passo 1
  const targetStudents = useMemo(
    () => classStudents.filter((s) => selectedStudentIds.includes(s.id)),
    [classStudents, selectedStudentIds]
  );

  // Pré-preenche o plano de competências (Passo 2) usando nível esperado pela idade no 1º MAPA ou histórico ZDP
  useEffect(() => {
    if (targetStudents.length === 0) return;

    setStudentPlans((prev) => {
      const next = { ...prev };
      let changed = false;

      targetStudents.forEach((student) => {
        if (!next[student.id]) {
          changed = true;
          const initialSkills: Partial<Record<KnowledgeTrack, string[]>> = {};
          const overrideLevel = studentLevelOverrides[student.id];

          DEFAULT_MAPA_TRACKS.forEach((trk) => {
            initialSkills[trk] = getSuggestedSkillsForTrack(
              student,
              trk,
              overrideLevel
            ).skillCodes;
          });

          next[student.id] = {
            activeTracks: [...DEFAULT_MAPA_TRACKS],
            skillsByTrack: initialSkills,
          };
        }
      });

      return changed ? next : prev;
    });
  }, [targetStudents, studentLevelOverrides]);

  const handleSelectSchool = (schoolId: string) => {
    setValidationError(null);
    setSelectedSchoolId(schoolId);
    setStudentSearchTerm('');
    const nextClasses = classes.filter((cls) => resolveClassSchoolId(cls) === schoolId);
    const firstClassId = nextClasses[0]?.id || '';
    lastAutoSelectedClassKeyRef.current = '';
    setSelectedClassId(firstClassId);
  };

  const handleSelectClass = (classId: string) => {
    setValidationError(null);
    setStudentSearchTerm('');
    lastAutoSelectedClassKeyRef.current = '';
    setSelectedClassId(classId);
  };

  const toggleStudentSelection = (id: string) => {
    setValidationError(null);
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((sId) => sId !== id) : [...prev, id]
    );
  };

  const allClassStudentsSelected =
    classStudents.length > 0 && targetStudents.length === classStudents.length;

  const handleToggleAllClassStudents = () => {
    setValidationError(null);
    if (allClassStudentsSelected) {
      setSelectedStudentIds([]);
    } else {
      setSelectedStudentIds(classStudents.map((s) => s.id));
    }
  };

  const handleChangeStudentSuggestedLevel = (studentId: string, level: StudentLevel) => {
    const student = students.find((s) => s.id === studentId);
    setStudentLevelOverrides((prev) => ({
      ...prev,
      [studentId]: level,
    }));

    setStudentPlans((prev) => {
      const current = prev[studentId] || {
        activeTracks: [...DEFAULT_MAPA_TRACKS],
        skillsByTrack: {},
      };
      const updatedSkills: Partial<Record<KnowledgeTrack, string[]>> = {
        ...current.skillsByTrack,
      };

      MAPA_TRACKS.forEach((trk) => {
        updatedSkills[trk.id] = getSuggestedSkillsForTrack(student, trk.id, level).skillCodes;
      });

      return {
        ...prev,
        [studentId]: {
          activeTracks:
            current.activeTracks.length > 0 ? current.activeTracks : [...DEFAULT_MAPA_TRACKS],
          skillsByTrack: updatedSkills,
        },
      };
    });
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
        updatedSkills[track] = getSuggestedSkillsForTrack(
          student,
          track,
          studentLevelOverrides[studentId]
        ).skillCodes;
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
    const allCodes = MAPA_COMPETENCY_TREE.filter((c) => c.track === track).map((c) => c.code);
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
    const { skillCodes } = getSuggestedSkillsForTrack(
      student,
      track,
      studentLevelOverrides[studentId]
    );

    setStudentPlans((prev) => {
      const current = prev[studentId] || { activeTracks: [], skillsByTrack: {} };
      return {
        ...prev,
        [studentId]: {
          ...current,
          skillsByTrack: {
            ...current.skillsByTrack,
            [track]: skillCodes,
          },
        },
      };
    });
  };

  const handleEnableAllTracksForStudent = (studentId: string) => {
    const allTrackIds = MAPA_TRACKS.map((t) => t.id);
    const student = students.find((s) => s.id === studentId);
    setStudentPlans((prev) => {
      const current = prev[studentId] || { activeTracks: [], skillsByTrack: {} };
      const updatedSkills = { ...current.skillsByTrack };

      allTrackIds.forEach((trk) => {
        if (!updatedSkills[trk] || updatedSkills[trk]?.length === 0) {
          updatedSkills[trk] = getSuggestedSkillsForTrack(
            student,
            trk,
            studentLevelOverrides[studentId]
          ).skillCodes;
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
    setValidationError(null);
    if (step === 1) {
      if (!selectedClassId) {
        setValidationError('Selecione uma turma para continuar.');
        return;
      }
      if (targetStudents.length === 0) {
        setValidationError('Marque ao menos um estudante da turma para aplicar o MAPA.');
        return;
      }
      if (!applicationDate) {
        setValidationError('Selecione a data determinada de aplicação do MAPA.');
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
        setValidationError(
          'Aprove ao menos uma competência em uma trilha ativa para continuar.'
        );
        return;
      }
    }
    setStep((prev) => Math.min(prev + 1, 3));
  };

  const handlePrevStep = () => {
    setValidationError(null);
    setStep((prev) => Math.max(prev - 1, 1));
  };

  const handleSaveAndSchedule = async () => {
    if (currentUser?.isExternalGuest) {
      setGuestModalOpen(true);
      return;
    }

    setValidationError(null);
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
        setValidationError('Ative ao menos uma trilha com competências aprovadas.');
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
        const computedTargetType: MAPATargetType =
          targetIds.length === 1
            ? 'student'
            : targetIds.length === classStudents.length
            ? 'class'
            : 'group';
        const dynamicTitle =
          activeTracks.length > 1
            ? `${assessmentTitle} (${trk})`
            : assessmentTitle;

        await onApplyMapa({
          title: dynamicTitle,
          class_id: selectedClassId,
          target_type: computedTargetType,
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
        setValidationError(err.message || 'Erro ao criar avaliação MAPA.');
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
      setValidationError('Selecione ao menos um aluno para testar em tela.');
      return;
    }

    const candidatePlan = studentPlans[candidateStudent.id];
    const candidateTrack = candidatePlan?.activeTracks[0] || 'Leitura';

    setActiveQuizTrack(candidateTrack);
    setActiveQuizStudent(candidateStudent);
  };

  const filteredClassStudents = useMemo(() => {
    const q = studentSearchTerm.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        String(s.registration_number || '').toLowerCase().includes(q)
    );
  }, [classStudents, studentSearchTerm]);

  const classSectionNum = hasMultipleSchools ? 2 : 1;
  const studentsSectionNum = hasMultipleSchools ? 3 : 2;
  const dateSectionNum = hasMultipleSchools ? 4 : 3;

  return (
    <div className="space-y-6">
      {/* Stepper Progress Bar (Passo 1, Passo 2, Resumo) */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-xs">
        <div className="flex items-center justify-between">
          {[
            { num: 1, title: 'Turma, Alunos e Data' },
            { num: 2, title: 'Trilhas e Competências (ZDP)' },
            { num: 3, title: 'Gerar e Aplicar MAPA' },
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
                    className={`text-xs font-bold hidden sm:inline whitespace-nowrap ${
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

      {/* Inline Validation Alert */}
      {validationError && (
        <div
          role="alert"
          className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-900 font-semibold flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{validationError}</span>
          </div>
          <button
            type="button"
            onClick={() => setValidationError(null)}
            className="text-rose-700 hover:text-rose-900 text-xs font-bold cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Toast Feedback */}
      {successToast && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl text-xs text-emerald-900 font-bold flex items-center gap-2.5 shadow-md animate-in slide-in-from-top duration-300">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* PASSO 1: ESCOLA (SE MÚLTIPLAS), TURMA, ALUNOS (CHECKBOXES) E DATA */}
      {step === 1 && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
          <div>
            <p className="text-xs font-semibold text-blue-700">Agendamento MAPA</p>
            <h3 className="text-lg font-bold text-slate-900 font-['Outfit'] mt-1">
              Passo 1: Selecione a Turma, Confirme os Alunos e Defina a Data
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Todos os alunos matriculados na turma já vêm marcados. Desmarque apenas quem não realizará este ciclo do MAPA.
            </p>
          </div>

          {/* 1. Seletor de Escola — exibido SOMENTE quando o usuário tem acesso a mais de 1 escola */}
          {hasMultipleSchools && (
            <div className="space-y-2">
              <label
                htmlFor="mapa-school-select"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-700"
              >
                <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                <span>1. Selecione a Escola</span>
              </label>
              <div className="max-w-md">
                <select
                  id="mapa-school-select"
                  value={selectedSchoolId}
                  onChange={(e) => handleSelectSchool(e.target.value)}
                  className="w-full text-xs font-semibold px-3.5 py-3 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  {accessibleSchools.map((school) => {
                    const schoolClassCount = classes.filter(
                      (c) => resolveClassSchoolId(c) === school.id
                    ).length;
                    return (
                      <option key={school.id} value={school.id}>
                        {school.name} ({schoolClassCount}{' '}
                        {schoolClassCount === 1 ? 'turma' : 'turmas'})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          )}

          {/* Seletor de Turma */}
          <div className={`space-y-2.5 ${hasMultipleSchools ? 'pt-4 border-t border-slate-100' : ''}`}>
            <label className="block text-xs font-bold text-slate-700">
              {classSectionNum}. Selecione a Turma
            </label>

            {visibleClasses.length === 0 ? (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                Nenhuma turma cadastrada para esta escola.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {visibleClasses.map((cls) => {
                  const isSelected = cls.id === selectedClassId;
                  const count = students.filter((s) => s.class_id === cls.id).length;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => handleSelectClass(cls.id)}
                      className={`p-4 rounded-2xl border-2 transition cursor-pointer text-left flex flex-col justify-between gap-2 ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/50 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="font-bold text-xs text-slate-900 truncate">
                          {cls.name}
                        </span>
                        <div
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-blue-600 text-white' : 'border border-slate-300'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3" />}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {cls.grade_level} · {count} {count === 1 ? 'aluno' : 'alunos'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Lista Direta de Alunos da Turma com Checkboxes (TODOS MARCADOS por padrão) */}
          {selectedClassId && (
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>{studentsSectionNum}. Alunos da Turma</span>
                    </span>
                    <span className="text-xs text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs font-bold text-blue-700 tabular-nums">
                      {targetStudents.length} de {classStudents.length}{' '}
                      {classStudents.length === 1 ? 'aluno selecionado' : 'alunos selecionados'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Desmarque apenas quem não participará deste MAPA.
                  </p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  {classStudents.length > 5 && (
                    <div className="relative min-w-[190px]">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                      <input
                        type="text"
                        value={studentSearchTerm}
                        onChange={(e) => setStudentSearchTerm(e.target.value)}
                        placeholder="Filtrar aluno ou matrícula..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs bg-white rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  )}

                  {classStudents.length > 0 && (
                    <button
                      type="button"
                      onClick={handleToggleAllClassStudents}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {allClassStudentsSelected ? 'Desmarcar todos' : 'Marcar todos'}
                    </button>
                  )}
                </div>
              </div>

              {classStudents.length === 0 ? (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                  Nenhum aluno matriculado nesta turma.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {filteredClassStudents.map((std) => {
                    const isChecked = selectedStudentIds.includes(std.id);
                    const suggestion = getSuggestedMapaLevelForStudent(std);
                    const hasAvatarError = !!failedAvatars[std.id];

                    return (
                      <label
                        key={std.id}
                        className={`p-3 rounded-xl border transition flex items-center gap-3 cursor-pointer min-h-[56px] select-none ${
                          isChecked
                            ? 'border-blue-500/80 bg-blue-50/30 shadow-2xs'
                            : 'border-slate-200 hover:border-slate-300 bg-white opacity-70 hover:opacity-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleStudentSelection(std.id)}
                          className="sr-only"
                        />
                        <div
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border transition ${
                            isChecked
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                          aria-hidden="true"
                        >
                          {isChecked && <Check className="w-3 h-3" />}
                        </div>

                        {std.avatar && !hasAvatarError ? (
                          <img
                            src={std.avatar}
                            alt={std.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedAvatars((prev) => ({ ...prev, [std.id]: true }))
                            }
                            className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold flex items-center justify-center shrink-0 border border-slate-200">
                            {getInitials(std.name)}
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 truncate">{std.name}</p>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate mt-0.5">
                            <span className="font-mono tabular-nums">{std.registration_number}</span>
                            <span aria-hidden="true">·</span>
                            {suggestion.isFirstMapa ? (
                              <span className="text-indigo-700 font-semibold truncate">
                                1º MAPA: {suggestion.level}
                                {suggestion.effectiveAge !== null
                                  ? ` (${suggestion.effectiveAge}a)`
                                  : ''}
                              </span>
                            ) : (
                              <span className="truncate">
                                {std.current_level}
                                {suggestion.effectiveAge !== null
                                  ? ` · ${suggestion.effectiveAge}a`
                                  : ''}
                              </span>
                            )}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Seleção da Data Determinada e Regra de Disponibilidade */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <label
              htmlFor="mapa-application-date"
              className="flex items-center gap-1.5 text-xs font-bold text-slate-700"
            >
              <CalendarDays className="w-4 h-4 text-blue-600 shrink-0" />
              <span>{dateSectionNum}. Data Determinada de Realização do MAPA</span>
            </label>

            {/* Quick Presets */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-500">Atalhos:</span>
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
                  label: 'Em 7 dias',
                  val: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
                },
              ].map((preset) => {
                const isActive = applicationDate === preset.val;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setApplicationDate(preset.val)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border whitespace-nowrap shrink-0 ${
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
                id="mapa-application-date"
                type="date"
                value={applicationDate}
                onChange={(e) => setApplicationDate(e.target.value)}
                className="w-full text-xs font-bold p-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
              />
            </div>

            {/* Availability Rule Notice Box */}
            <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-amber-950 text-xs space-y-1">
              <div className="flex items-center gap-2 font-bold text-amber-900">
                <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Disponibilidade exclusiva na data determinada</span>
              </div>
              <p className="leading-relaxed text-[11px] text-amber-900/90">
                O MAPA gerado ficará liberado para o aluno realizar{' '}
                <strong>apenas em {formatDateBR(applicationDate)}</strong>. Antes desta data,
                aparecerá como agendado; após esta data, como expirado.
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
                <p className="text-xs font-semibold text-emerald-700">
                  Aprovação Docente de Competências
                </p>
                <h3 className="text-lg font-bold text-slate-900 font-['Outfit'] mt-1">
                  Passo 2: Revise e Aprove as Competências de Cada Aluno
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
                  No 1º MAPA, a sugestão segue automaticamente o nível esperado pela idade do aluno; alunos com histórico prévio mantêm sua progressão ZDP. Use o seletor rápido de nível no card para ajustar em 1 clique caso haja defasagem ou avanço.
                </p>
              </div>

              <div className="text-xs font-bold text-blue-800 shrink-0 flex items-center gap-2 tabular-nums">
                <CheckCircle2 className="w-4 h-4 text-blue-600" />
                <span>
                  {targetStudents.length}{' '}
                  {targetStudents.length === 1 ? 'aluno no escopo' : 'alunos no escopo'}
                </span>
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
                className={`px-3 py-1.5 rounded-xl font-bold transition shrink-0 cursor-pointer whitespace-nowrap ${
                  filterTrack === 'all'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Todas
              </button>
              {MAPA_TRACKS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterTrack(t.id)}
                  className={`px-3 py-1.5 rounded-xl font-bold transition shrink-0 cursor-pointer whitespace-nowrap ${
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
            {targetStudents.map((std) => {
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
                  selectedLevelOverride={studentLevelOverrides[std.id]}
                  onChangeSuggestedLevel={handleChangeStudentSuggestedLevel}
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
                <span className="text-[11px] font-semibold text-blue-700 block">
                  Data determinada de realização
                </span>
                <span className="text-base font-black text-slate-900 font-['Outfit'] tabular-nums">
                  {formatDateBR(applicationDate)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-bold text-blue-900">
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
                const totalSkills = plan.activeTracks.reduce(
                  (acc, trk) => acc + (plan.skillsByTrack[trk]?.length || 0),
                  0
                );
                const suggestion = getSuggestedMapaLevelForStudent(std);
                const effectiveLevel = studentLevelOverrides[std.id] || suggestion.level;
                const hasAvatarError = !!failedAvatars[std.id];

                return (
                  <div
                    key={std.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs bg-white hover:bg-slate-50 transition"
                  >
                    <div className="flex items-center gap-3">
                      {std.avatar && !hasAvatarError ? (
                        <img
                          src={std.avatar}
                          alt={std.name}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedAvatars((prev) => ({ ...prev, [std.id]: true }))
                          }
                          className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0 border border-slate-200">
                          {getInitials(std.name)}
                        </div>
                      )}
                      <div>
                        <span className="font-bold text-slate-900 block">{std.name}</span>
                        <div className="flex items-center gap-2 flex-wrap mt-0.5 text-[11px] text-slate-500">
                          {suggestion.isFirstMapa ? (
                            <span className="font-semibold text-indigo-700">
                              1º MAPA · {effectiveLevel}
                              {suggestion.effectiveAge !== null
                                ? ` (${suggestion.effectiveAge} anos)`
                                : ''}
                            </span>
                          ) : (
                            <LevelBadge level={effectiveLevel} size="sm" />
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-bold tabular-nums">
                            {totalSkills} comp. aprovadas
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-600 tabular-nums">
                      {plan.activeTracks.map((trk, idx) => (
                        <React.Fragment key={trk}>
                          {idx > 0 && (
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                          )}
                          <span className="font-semibold text-blue-800">
                            {trk}: {plan.skillsByTrack[trk]?.length || 0}
                          </span>
                        </React.Fragment>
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
              type="button"
              onClick={handleLaunchLiveAdaptiveTest}
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs shadow-md transition cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap"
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
          type="button"
          onClick={handlePrevStep}
          disabled={step === 1}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed whitespace-nowrap"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Voltar</span>
        </button>

        {step < 3 ? (
          <button
            type="button"
            onClick={handleNextStep}
            className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition cursor-pointer whitespace-nowrap"
          >
            <span>Avançar</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSaveAndSchedule}
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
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
          onTestFinished={(updated) => {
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
