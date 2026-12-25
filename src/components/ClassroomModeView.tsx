import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudOff,
  ExternalLink,
  FileText,
  Layers,
  ListChecks,
  Loader2,
  Package,
  Pause,
  Play,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  ClassRoom,
  ExecutionStep,
  LessonMomentActivity,
  LessonPlan,
  Student,
  User,
} from '../types/index.ts';
import {
  submitLessonCheckin,
  type LessonCheckinPayload,
  type LessonCheckinResponse,
} from '../services/dataService.ts';
import { PrintableSheetModal } from './PrintableSheetModal.tsx';
import { ActivityMediaBar } from './ActivityMediaBar.tsx';
import { formatDateBR } from '../utils/dateUtils.ts';

// =========================================================================
// CONSTANTES E HELPERS DE PERSISTÊNCIA LOCAL (LOCALSTORAGE)
// =========================================================================

export const CLASSROOM_ACTIVE_SESSION_KEY = 'ativa_classroom_active_session_v1';
export const CLASSROOM_PENDING_CHECKINS_KEY = 'ativa_classroom_pending_checkins_v1';

type MomentNumber = 1 | 2 | 3 | 4;

interface MomentTimerState {
  totalSeconds: number;
  remainingSeconds: number;
  isRunning: boolean;
  lastUpdatedAt: number;
}

export interface PersistedClassroomSession {
  plan: LessonPlan;
  activeMoment: MomentNumber;
  timers: Record<MomentNumber, MomentTimerState>;
  presentStudentIds: string[];
  masteredByStudent: Record<string, string[]>;
  teacherObservation: string;
  savedAt: string;
}

export interface PendingOfflineCheckin {
  id: string;
  planId: string;
  planTitle: string;
  className: string;
  payload: LessonCheckinPayload;
  queuedAt: string;
}

const DEFAULT_MOMENT_MINUTES: Record<MomentNumber, number> = {
  1: 10,
  2: 15,
  3: 40,
  4: 15,
};

const MOMENT_META: Record<
  MomentNumber,
  { shortLabel: string; fullTitle: string; subtitle: string }
> = {
  1: {
    shortLabel: 'Acolhimento',
    fullTitle: 'Momento 1: Acolhimento',
    subtitle: 'Conexão inicial, chamada criativa e prontidão da turma',
  },
  2: {
    shortLabel: 'Habilidades',
    fullTitle: 'Momento 2: Habilidades para a Vida',
    subtitle: 'Prática socioemocional, escuta ativa e convivência',
  },
  3: {
    shortLabel: 'Laboratório ZDP',
    fullTitle: 'Momento 3: Laboratório Prático ZDP',
    subtitle: 'Investigação focal em agrupamentos produtivos com mediação',
  },
  4: {
    shortLabel: 'Check-in ZDP',
    fullTitle: 'Momento 4: Sistematização & Check-in',
    subtitle: 'Fechamento coletivo, presença e registro de competências dominadas',
  },
};

function safeReadJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`[ClassroomMode] Não foi possível salvar em localStorage (${key}):`, err);
  }
}

export function loadPersistedClassroomSession(): PersistedClassroomSession | null {
  const data = safeReadJson<PersistedClassroomSession>(CLASSROOM_ACTIVE_SESSION_KEY);
  if (!data || !data.plan || !data.plan.id) return null;
  return data;
}

export function clearPersistedClassroomSession(): void {
  try {
    localStorage.removeItem(CLASSROOM_ACTIVE_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadPendingCheckins(): PendingOfflineCheckin[] {
  const data = safeReadJson<PendingOfflineCheckin[]>(CLASSROOM_PENDING_CHECKINS_KEY);
  return Array.isArray(data) ? data : [];
}

function savePendingCheckins(queue: PendingOfflineCheckin[]): void {
  safeWriteJson(CLASSROOM_PENDING_CHECKINS_KEY, queue);
}

function getMomentData(plan: LessonPlan, moment: MomentNumber): LessonMomentActivity | undefined {
  const moments = plan.moments;
  if (!moments) return undefined;
  if (moment === 1) return moments.moment1;
  if (moment === 2) return moments.moment2;
  if (moment === 3) return moments.moment3;
  return moments.moment4;
}

function getMomentDurationMinutes(plan: LessonPlan, moment: MomentNumber): number {
  const m = getMomentData(plan, moment);
  const dur = Number(m?.duration_minutes);
  if (!Number.isNaN(dur) && dur > 0) return Math.min(dur, 90);
  return DEFAULT_MOMENT_MINUTES[moment];
}

function createInitialTimers(plan: LessonPlan): Record<MomentNumber, MomentTimerState> {
  const now = Date.now();
  const build = (m: MomentNumber): MomentTimerState => {
    const total = getMomentDurationMinutes(plan, m) * 60;
    return {
      totalSeconds: total,
      remainingSeconds: total,
      isRunning: false,
      lastUpdatedAt: now,
    };
  };
  return {
    1: build(1),
    2: build(2),
    3: build(3),
    4: build(4),
  };
}

function reconcileTimersOnLoad(
  plan: LessonPlan,
  savedTimers?: Partial<Record<MomentNumber, MomentTimerState>>
): Record<MomentNumber, MomentTimerState> {
  const base = createInitialTimers(plan);
  if (!savedTimers) return base;

  const now = Date.now();
  ([1, 2, 3, 4] as MomentNumber[]).forEach((m) => {
    const saved = savedTimers[m];
    if (!saved || typeof saved.remainingSeconds !== 'number') return;
    let remaining = Math.max(0, Math.round(saved.remainingSeconds));
    if (saved.isRunning && typeof saved.lastUpdatedAt === 'number') {
      const elapsedSec = Math.max(0, Math.floor((now - saved.lastUpdatedAt) / 1000));
      remaining = Math.max(0, remaining - elapsedSec);
    }
    base[m] = {
      totalSeconds: saved.totalSeconds > 0 ? saved.totalSeconds : base[m].totalSeconds,
      remainingSeconds: remaining,
      isRunning: Boolean(saved.isRunning && remaining > 0),
      lastUpdatedAt: now,
    };
  });

  return base;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function normalizeMaterialsList(materials?: string | string[]): string[] {
  if (!materials) return [];
  if (Array.isArray(materials)) {
    return materials.map((item) => String(item).trim()).filter(Boolean);
  }
  return String(materials)
    .split(/[,;\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function detectMomentRequiresPrintableSheet(moment?: LessonMomentActivity): boolean {
  if (!moment) return false;
  if (typeof moment.requires_printable_sheet === 'boolean') {
    return moment.requires_printable_sheet;
  }
  const haystack = [
    moment.activity_name,
    moment.description,
    Array.isArray(moment.materials) ? moment.materials.join(' ') : moment.materials,
  ]
    .filter(Boolean)
    .join(' ');
  return /\b(?:pdf|imprima|anexos?|cartelas?|ca[çc]a[\s-]?palavras?|folha\s+imprim[ií]vel|recort[ae]|ficha\s+de\s+leitura)\b/i.test(
    haystack
  );
}

function isNetworkOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (err instanceof TypeError) return true;
  const msg = String((err as any)?.message || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('offline')
  );
}

// =========================================================================
// COMPONENTE COLLAPSIBLE CARD (ERGONOMIA EM PÉ NA SALA)
// =========================================================================

interface CollapsibleCardProps {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  tone?: 'neutral' | 'amber' | 'blue' | 'emerald';
  children: React.ReactNode;
}

const CollapsibleCard: React.FC<CollapsibleCardProps> = ({
  title,
  subtitle,
  icon,
  isOpen,
  onToggle,
  tone = 'neutral',
  children,
}) => {
  const toneClasses: Record<NonNullable<CollapsibleCardProps['tone']>, string> = {
    neutral: 'bg-white border-slate-200',
    amber: 'bg-amber-50/50 border-amber-200',
    blue: 'bg-blue-50/40 border-blue-200',
    emerald: 'bg-emerald-50/40 border-emerald-200',
  };

  return (
    <section className={`rounded-2xl border overflow-hidden ${toneClasses[tone]}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="w-full min-h-[56px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-900/[0.02] active:bg-slate-900/[0.04] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-600"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center shrink-0 text-slate-700">
            {icon}
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-950 truncate font-['Outfit']">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-slate-600 truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>
        <span className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 shrink-0">
          {isOpen ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </span>
      </button>

      {isOpen && (
        <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-slate-200/70 text-[15px] leading-relaxed text-slate-800">
          {children}
        </div>
      )}
    </section>
  );
};

// =========================================================================
// COMPONENTE PRINCIPAL: MODO SALA DE AULA
// =========================================================================

export interface ClassroomModeViewProps {
  plan: LessonPlan;
  students: Student[];
  classes: ClassRoom[];
  currentUser: User | null;
  onExit: () => void;
  onNavigateToRadar?: () => void;
  onCheckinCompleted?: (response: LessonCheckinResponse) => void;
}

export const ClassroomModeView: React.FC<ClassroomModeViewProps> = ({
  plan,
  students,
  classes,
  currentUser,
  onExit,
  onNavigateToRadar,
  onCheckinCompleted,
}) => {
  // Carrega sessão persistida se pertencer a este plano
  const restoredSession = useMemo(() => {
    const saved = loadPersistedClassroomSession();
    return saved && saved.plan.id === plan.id ? saved : null;
  }, [plan.id]);

  // Estudantes-alvo do plano (prioriza target_student_ids; fallback para turma inteira)
  const targetStudents = useMemo(() => {
    const byId = new Map(students.map((s) => [s.id, s]));
    const resolved: Student[] = [];

    if (Array.isArray(plan.target_student_ids) && plan.target_student_ids.length > 0) {
      plan.target_student_ids.forEach((sid, idx) => {
        const match = byId.get(sid);
        if (match) {
          resolved.push(match);
        } else {
          const fallbackName = plan.target_student_names?.[idx] || `Estudante ${idx + 1}`;
          resolved.push({
            id: sid,
            name: fallbackName,
            registration_number: '',
            class_id: plan.class_id,
            avatar: '',
            current_level: 'Desbravador',
            mastered_skills: [],
          });
        }
      });
    } else {
      students
        .filter((s) => s.class_id === plan.class_id)
        .forEach((s) => resolved.push(s));
    }

    return resolved;
  }, [plan.target_student_ids, plan.target_student_names, plan.class_id, students]);

  // Competências-alvo do plano
  const targetSkills = useMemo(() => {
    const set = new Set<string>();
    (plan.target_skills || []).forEach((c) => {
      const clean = String(c || '').trim();
      if (clean) set.add(clean);
    });
    const m3Code = String(plan.moments?.moment3?.skill_code || '').trim();
    if (m3Code) set.add(m3Code);
    const m2Code = String(plan.moments?.moment2?.skill_code || '').trim();
    if (m2Code && set.size === 0) set.add(m2Code);
    return Array.from(set);
  }, [plan.target_skills, plan.moments?.moment2?.skill_code, plan.moments?.moment3?.skill_code]);

  const classNameLabel = useMemo(() => {
    if (plan.class_name) return plan.class_name;
    const matched = classes.find((c) => c.id === plan.class_id);
    return matched?.name || 'Turma Ativa';
  }, [plan.class_name, plan.class_id, classes]);

  // RBAC coerente com o backend
  const userRoleUpper = String(currentUser?.role || '').toUpperCase();
  const isExternalGuest = Boolean(currentUser?.isExternalGuest);
  const isStudentRole = userRoleUpper === 'ALUNO' || userRoleUpper === 'STUDENT';
  const canSubmitCheckin = !isExternalGuest && !isStudentRole;

  // Estado principal do Modo Sala de Aula
  const [activeMoment, setActiveMoment] = useState<MomentNumber>(
    restoredSession?.activeMoment || 1
  );
  const [timers, setTimers] = useState<Record<MomentNumber, MomentTimerState>>(() =>
    reconcileTimersOnLoad(plan, restoredSession?.timers)
  );

  // Estado dos cards colapsáveis por momento
  const [openCards, setOpenCards] = useState<Record<string, boolean>>({
    overview: true,
    materials: false,
    steps: true,
    scaffolding: false,
    challenge: false,
  });

  // Estado do Check-in Formativo (Momento 4)
  const [presentStudentIds, setPresentStudentIds] = useState<string[]>(() => {
    if (restoredSession?.presentStudentIds) return restoredSession.presentStudentIds;
    return targetStudents.map((s) => s.id);
  });

  const [masteredByStudent, setMasteredByStudent] = useState<Record<string, string[]>>(() => {
    if (restoredSession?.masteredByStudent) return restoredSession.masteredByStudent;
    const initial: Record<string, string[]> = {};
    targetStudents.forEach((s) => {
      // Pré-seleciona habilidades que o aluno já dominava dentre as alvo para contexto claro
      const alreadyMastered = (s.mastered_skills || []).filter((code) =>
        targetSkills.includes(code)
      );
      initial[s.id] = alreadyMastered;
    });
    return initial;
  });

  const [teacherObservation, setTeacherObservation] = useState<string>(
    restoredSession?.teacherObservation || ''
  );

  // Conectividade e fila offline
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingQueue, setPendingQueue] = useState<PendingOfflineCheckin[]>(() =>
    loadPendingCheckins()
  );
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  // Submissão do Check-in
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completedResponse, setCompletedResponse] = useState<LessonCheckinResponse | null>(null);

  // Modal de Folha Imprimível A4 (Momento 3)
  const [printableModalOpen, setPrintableModalOpen] = useState(false);

  // Garante que novos alunos carregados após hidratação inicial entrem na presença padrão se não havia sessão restaurada
  const initializedStudentsRef = useRef(Boolean(restoredSession));
  useEffect(() => {
    if (!initializedStudentsRef.current && targetStudents.length > 0 && presentStudentIds.length === 0) {
      setPresentStudentIds(targetStudents.map((s) => s.id));
      initializedStudentsRef.current = true;
    }
  }, [targetStudents, presentStudentIds.length]);

  // Tick do cronômetro (1s)
  const activeTimer = timers[activeMoment];
  useEffect(() => {
    if (!activeTimer.isRunning) return;

    const intervalId = window.setInterval(() => {
      setTimers((prev) => {
        const current = prev[activeMoment];
        if (!current.isRunning) return prev;
        const nextRemaining = Math.max(0, current.remainingSeconds - 1);
        return {
          ...prev,
          [activeMoment]: {
            ...current,
            remainingSeconds: nextRemaining,
            isRunning: nextRemaining > 0,
            lastUpdatedAt: Date.now(),
          },
        };
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [activeMoment, activeTimer.isRunning]);

  // Persistência automática no localStorage durante toda a aula
  useEffect(() => {
    if (completedResponse) return;
    const session: PersistedClassroomSession = {
      plan,
      activeMoment,
      timers,
      presentStudentIds,
      masteredByStudent,
      teacherObservation,
      savedAt: new Date().toISOString(),
    };
    safeWriteJson(CLASSROOM_ACTIVE_SESSION_KEY, session);
  }, [
    plan,
    activeMoment,
    timers,
    presentStudentIds,
    masteredByStudent,
    teacherObservation,
    completedResponse,
  ]);

  // Sincronização da fila offline
  const syncPendingCheckins = useCallback(
    async (silentIfEmpty = false) => {
      if (!canSubmitCheckin) return;
      const currentQueue = loadPendingCheckins();
      if (currentQueue.length === 0) {
        if (!silentIfEmpty) {
          setSyncNotice({ type: 'success', text: 'Não há check-ins pendentes para sincronizar.' });
        }
        setPendingQueue([]);
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncNotice({
          type: 'warning',
          text: 'Dispositivo ainda offline. A sincronização acontecerá automaticamente assim que a conexão retornar.',
        });
        return;
      }

      setIsSyncingQueue(true);
      const remaining: PendingOfflineCheckin[] = [];
      let syncedCount = 0;
      let lastErrorMessage = '';

      for (const item of currentQueue) {
        try {
          const response = await submitLessonCheckin(item.planId, item.payload);
          syncedCount += 1;
          onCheckinCompleted?.(response);
        } catch (err: any) {
          remaining.push(item);
          lastErrorMessage = err?.message || 'Erro ao sincronizar check-in.';
          if (isNetworkOfflineError(err)) {
            // Interrompe restante da fila se caiu a conexão no meio
            const idx = currentQueue.indexOf(item);
            if (idx >= 0) {
              remaining.push(...currentQueue.slice(idx + 1));
            }
            break;
          }
        }
      }

      // Deduplica caso o break tenha inserido itens
      const dedupedRemaining = Array.from(
        new Map(remaining.map((entry) => [entry.id, entry])).values()
      );
      savePendingCheckins(dedupedRemaining);
      setPendingQueue(dedupedRemaining);
      setIsSyncingQueue(false);

      if (syncedCount > 0 && dedupedRemaining.length === 0) {
        setSyncNotice({
          type: 'success',
          text:
            syncedCount === 1
              ? '1 check-in salvo offline foi sincronizado e o Radar ZDP foi atualizado.'
              : `${syncedCount} check-ins salvos offline foram sincronizados e o Radar ZDP foi atualizado.`,
        });
      } else if (syncedCount > 0 && dedupedRemaining.length > 0) {
        setSyncNotice({
          type: 'warning',
          text: `${syncedCount} check-in(s) sincronizado(s); ${dedupedRemaining.length} ainda pendente(s).`,
        });
      } else if (dedupedRemaining.length > 0) {
        setSyncNotice({
          type: 'error',
          text: lastErrorMessage || 'Não foi possível sincronizar os check-ins pendentes agora.',
        });
      }
    },
    [canSubmitCheckin, onCheckinCompleted]
  );

  // Monitoramento de conectividade Online / Offline + auto-sync ao reconectar
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncPendingCheckins(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Tenta sincronizar pendências caso abra já online
    if (typeof navigator !== 'undefined' && navigator.onLine && loadPendingCheckins().length > 0) {
      syncPendingCheckins(true);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncPendingCheckins]);

  // Ações do Cronômetro
  const handleToggleTimer = () => {
    setTimers((prev) => {
      const curr = prev[activeMoment];
      if (curr.remainingSeconds <= 0) {
        return {
          ...prev,
          [activeMoment]: {
            ...curr,
            remainingSeconds: curr.totalSeconds,
            isRunning: true,
            lastUpdatedAt: Date.now(),
          },
        };
      }
      return {
        ...prev,
        [activeMoment]: {
          ...curr,
          isRunning: !curr.isRunning,
          lastUpdatedAt: Date.now(),
        },
      };
    });
  };

  const handleResetTimer = () => {
    setTimers((prev) => {
      const curr = prev[activeMoment];
      return {
        ...prev,
        [activeMoment]: {
          ...curr,
          remainingSeconds: curr.totalSeconds,
          isRunning: false,
          lastUpdatedAt: Date.now(),
        },
      };
    });
  };

  const handleSwitchMoment = (nextMoment: MomentNumber) => {
    setTimers((prev) => {
      const curr = prev[activeMoment];
      if (!curr.isRunning) return prev;
      return {
        ...prev,
        [activeMoment]: {
          ...curr,
          isRunning: false,
          lastUpdatedAt: Date.now(),
        },
      };
    });
    setActiveMoment(nextMoment);
  };

  const handleAdvanceMoment = () => {
    if (activeMoment < 4) {
      handleSwitchMoment((activeMoment + 1) as MomentNumber);
    }
  };

  const toggleCard = (key: string) => {
    setOpenCards((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Ações do Check-in Formativo
  const toggleStudentPresence = (studentId: string) => {
    setPresentStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const toggleStudentSkill = (studentId: string, skillCode: string) => {
    // Se o professor tocar em uma competência de um aluno marcado ausente, marca o aluno como presente automaticamente
    if (!presentStudentIds.includes(studentId)) {
      setPresentStudentIds((prev) => [...prev, studentId]);
    }
    setMasteredByStudent((prev) => {
      const current = prev[studentId] || [];
      const next = current.includes(skillCode)
        ? current.filter((c) => c !== skillCode)
        : [...current, skillCode];
      return { ...prev, [studentId]: next };
    });
  };

  const handleSelectAllPresent = () => {
    setPresentStudentIds(targetStudents.map((s) => s.id));
  };

  const handleClearAllPresent = () => {
    setPresentStudentIds([]);
  };

  const handleSubmitCheckin = async () => {
    if (!canSubmitCheckin || isSubmitting) return;
    setSubmitError(null);
    setSyncNotice(null);

    // Envia apenas habilidades dos alunos marcados como presentes
    const presentSet = new Set(presentStudentIds);
    const filteredMastered: Record<string, string[]> = {};
    presentStudentIds.forEach((sid) => {
      const skills = masteredByStudent[sid] || [];
      if (skills.length > 0) {
        filteredMastered[sid] = skills;
      }
    });

    const payload: LessonCheckinPayload = {
      presentStudentIds: Array.from(presentSet),
      masteredByStudent: filteredMastered,
      teacherObservation: teacherObservation.trim(),
      completedAt: new Date().toISOString(),
    };

    const enqueueOffline = () => {
      const entry: PendingOfflineCheckin = {
        id: `offline-checkin-${plan.id}-${Date.now()}`,
        planId: plan.id,
        planTitle: plan.title,
        className: classNameLabel,
        payload,
        queuedAt: new Date().toISOString(),
      };
      const updatedQueue = [entry, ...loadPendingCheckins()];
      savePendingCheckins(updatedQueue);
      setPendingQueue(updatedQueue);
      setSyncNotice({
        type: 'warning',
        text: 'Sem conexão no momento. O check-in desta aula foi salvo com segurança no dispositivo e será enviado ao Radar ZDP assim que a internet voltar.',
      });
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueueOffline();
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await submitLessonCheckin(plan.id, payload);
      clearPersistedClassroomSession();
      setCompletedResponse(response);
      onCheckinCompleted?.(response);
    } catch (err: any) {
      if (isNetworkOfflineError(err)) {
        setIsOnline(false);
        enqueueOffline();
      } else {
        setSubmitError(
          err?.message || 'Não foi possível concluir o check-in da aula. Tente novamente.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExitClassroom = () => {
    clearPersistedClassroomSession();
    onExit();
  };

  // Dados derivados do momento ativo
  const currentMomentData = getMomentData(plan, activeMoment);
  const currentMeta = MOMENT_META[activeMoment];
  const materialsList = normalizeMaterialsList(currentMomentData?.materials);
  const executionStepsList = useMemo<ExecutionStep[]>(() => {
    if (Array.isArray(currentMomentData?.execution_steps) && currentMomentData.execution_steps.length > 0) {
      return currentMomentData.execution_steps;
    }
    if (Array.isArray(currentMomentData?.step_by_step) && currentMomentData.step_by_step.length > 0) {
      return currentMomentData.step_by_step.filter(Boolean).map((step, idx) => ({
        stepNumber: idx + 1,
        title: `Etapa ${idx + 1}`,
        instruction: step,
      }));
    }
    return [];
  }, [currentMomentData?.execution_steps, currentMomentData?.step_by_step]);
  const mediaResourcesList = Array.isArray(currentMomentData?.media_resources)
    ? currentMomentData.media_resources
    : [];

  const moment3Data = getMomentData(plan, 3);
  const moment3HasPrintableSheet = useMemo(
    () => detectMomentRequiresPrintableSheet(moment3Data),
    [moment3Data]
  );
  const printableActivityId =
    moment3Data?.activity_id || moment3Data?.skill_code || plan.target_skills?.[0] || plan.id;

  // Estados visuais do cronômetro (< 2 min ou zerado)
  const isTimeZero = activeTimer.remainingSeconds === 0;
  const isTimeLow = !isTimeZero && activeTimer.remainingSeconds < 120;
  const progressPercent =
    activeTimer.totalSeconds > 0
      ? Math.min(
          100,
          Math.max(
            0,
            ((activeTimer.totalSeconds - activeTimer.remainingSeconds) / activeTimer.totalSeconds) *
              100
          )
        )
      : 100;

  const timerCardTone = isTimeZero
    ? 'bg-rose-50 border-rose-300'
    : isTimeLow
    ? 'bg-amber-50 border-amber-300'
    : 'bg-white border-slate-200';

  const progressBarColor = isTimeZero
    ? 'bg-rose-600'
    : isTimeLow
    ? 'bg-amber-500'
    : 'bg-slate-900';

  const totalMarkedSkillsCount = useMemo(() => {
    const presentSet = new Set(presentStudentIds);
    return Object.entries(masteredByStudent).reduce((acc, [sid, skills]) => {
      if (!presentSet.has(sid)) return acc;
      return acc + skills.length;
    }, 0);
  }, [presentStudentIds, masteredByStudent]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950 flex flex-col font-['Inter',sans-serif]">
      {/* Barra Superior Enxuta (Sticky, altura compacta respeitando <= 15% mobile) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-sm sm:text-base font-bold text-slate-950 truncate font-['Outfit']">
              {plan.title}
            </h1>
            <div className="flex items-center gap-1.5 text-xs text-slate-600 truncate">
              <span className="truncate">{classNameLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">{plan.primary_track}</span>
              {plan.date && (
                <>
                  <span aria-hidden="true" className="hidden sm:inline">
                    ·
                  </span>
                  <span className="hidden sm:inline shrink-0">{formatDateBR(plan.date)}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Indicador real de conexão */}
            <div
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                isOnline ? 'text-emerald-700' : 'text-amber-800'
              }`}
            >
              {isOnline ? (
                <Wifi className="w-4 h-4 shrink-0" />
              ) : (
                <WifiOff className="w-4 h-4 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {isOnline ? 'Online' : 'Offline — salvo no dispositivo'}
              </span>
              <span className="sm:hidden">{isOnline ? 'Online' : 'Offline'}</span>
            </div>

            <button
              type="button"
              onClick={handleExitClassroom}
              className="min-h-[44px] px-3.5 sm:px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 active:scale-[0.98] text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Sair da Aula</span>
            </button>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal Mobile-First */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 pb-12">
        {/* Aviso Offline / Fila Pendente */}
        {(!isOnline || pendingQueue.length > 0 || syncNotice) && (
          <div
            className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              syncNotice?.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : syncNotice?.type === 'error'
                ? 'bg-rose-50 border-rose-300 text-rose-950'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              {syncNotice?.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <CloudOff className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              )}
              <div className="text-sm leading-snug">
                {syncNotice ? (
                  <p className="font-medium">{syncNotice.text}</p>
                ) : !isOnline ? (
                  <p className="font-medium">
                    Sem internet — o andamento desta aula e o cronômetro continuam salvos no dispositivo.
                  </p>
                ) : (
                  <p className="font-medium">
                    Há {pendingQueue.length} check-in(s) salvo(s) offline aguardando envio ao Radar ZDP.
                  </p>
                )}
              </div>
            </div>

            {pendingQueue.length > 0 && canSubmitCheckin && (
              <button
                type="button"
                onClick={() => syncPendingCheckins(false)}
                disabled={isSyncingQueue || !isOnline}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                {isSyncingQueue ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>
                  {isSyncingQueue
                    ? 'Sincronizando...'
                    : `Sincronizar pendentes (${pendingQueue.length})`}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Tela de Conclusão do Check-in */}
        {completedResponse ? (
          <section className="rounded-3xl bg-white border border-emerald-200 p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl sm:text-2xl font-bold text-slate-950 font-['Outfit']">
                  Aula concluída e Radar ZDP atualizado
                </h2>
                <p className="text-sm text-slate-600">
                  O check-in formativo foi registrado com sucesso e as novas competências dominadas já estão refletidas no mapa da turma.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-xs text-slate-600">Estudantes presentes</p>
                <p className="text-2xl font-bold text-slate-950 font-mono tabular-nums mt-1">
                  {completedResponse.checkin.present_student_ids.length}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-xs text-slate-600">Novas competências consolidadas</p>
                <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
                  {completedResponse.updatedStudents.reduce(
                    (sum, st) => sum + st.newlyMasteredSkills.length,
                    0
                  )}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-xs text-slate-600">Registro formativo</p>
                <p className="text-sm font-semibold text-slate-900 mt-2">
                  Auditado (LGPD Art. 14)
                </p>
              </div>
            </div>

            {completedResponse.updatedStudents.some((u) => u.newlyMasteredSkills.length > 0) && (
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  Avanços registrados nesta aula
                </h3>
                <ul className="divide-y divide-slate-100">
                  {completedResponse.updatedStudents
                    .filter((u) => u.newlyMasteredSkills.length > 0)
                    .map((u) => (
                      <li
                        key={u.studentId}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm"
                      >
                        <span className="font-medium text-slate-900">{u.studentName}</span>
                        <span className="text-emerald-800 font-semibold font-mono tabular-nums">
                          + {u.newlyMasteredSkills.join(', ')}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              {onNavigateToRadar && (
                <button
                  type="button"
                  onClick={() => {
                    clearPersistedClassroomSession();
                    onNavigateToRadar();
                  }}
                  className="min-h-[48px] px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  <span>Abrir Radar ZDP da Turma</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleExitClassroom}
                className="min-h-[48px] px-6 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar aos Planos de Aula</span>
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Navegação Stepper pelos 4 Momentos */}
            <nav aria-label="Momentos da aula" className="w-full">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
                {([1, 2, 3, 4] as MomentNumber[]).map((m) => {
                  const isActive = activeMoment === m;
                  const mTimer = timers[m];
                  const mMinutes = getMomentDurationMinutes(plan, m);
                  const isDone = mTimer.remainingSeconds === 0;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSwitchMoment(m)}
                      aria-current={isActive ? 'step' : undefined}
                      className={`min-h-[56px] px-3.5 py-2.5 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                        isActive
                          ? 'bg-slate-950 text-white border-slate-950 shadow-sm'
                          : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-medium ${
                            isActive ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          Momento {m} · <span className="font-mono tabular-nums">{mMinutes} min</span>
                        </div>
                        <div className="text-sm font-bold truncate font-['Outfit'] mt-0.5">
                          {MOMENT_META[m].shortLabel}
                        </div>
                      </div>
                      {isDone && (
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-emerald-400' : 'text-emerald-600'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </nav>

            {/* Layout 2 colunas no desktop (Cronômetro + Roteiro/Check-in) e pilha fluida no mobile */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Coluna Principal Esquerda / Topo: Cronômetro Integrado do Momento */}
              <div className="lg:col-span-5 space-y-4">
                <section
                  className={`rounded-3xl border p-5 sm:p-6 space-y-5 transition-colors ${timerCardTone}`}
                >
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-600">
                      {currentMeta.fullTitle}
                    </p>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-950 leading-snug font-['Outfit']">
                      {currentMomentData?.activity_name || currentMeta.fullTitle}
                    </h2>
                    <p className="text-xs text-slate-600">{currentMeta.subtitle}</p>
                  </div>

                  {/* Display Tabular de Alto Contraste */}
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className={`text-5xl sm:text-6xl font-bold tracking-tight font-mono tabular-nums ${
                          isTimeZero
                            ? 'text-rose-700'
                            : isTimeLow
                            ? 'text-amber-800'
                            : 'text-slate-950'
                        }`}
                      >
                        {formatCountdown(activeTimer.remainingSeconds)}
                      </span>
                      <span className="text-sm font-medium text-slate-600 font-mono tabular-nums">
                        / {getMomentDurationMinutes(plan, activeMoment)} min
                      </span>
                    </div>

                    {/* Barra de progresso */}
                    <div className="h-2.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${progressBarColor}`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>

                    {/* Alerta visual e textual (< 2 min ou zerado) */}
                    {(isTimeLow || isTimeZero) && (
                      <div
                        role="alert"
                        className={`rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold flex items-center gap-2 ${
                          isTimeZero
                            ? 'bg-rose-100 text-rose-900 border border-rose-200'
                            : 'bg-amber-100 text-amber-950 border border-amber-200'
                        }`}
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          {isTimeZero
                            ? 'Tempo encerrado para este momento. Avance quando a turma estiver pronta.'
                            : 'Menos de 2 minutos restantes neste momento. Prepare a transição.'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Controles Grandes para Toque em Sala */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleToggleTimer}
                      className={`min-h-[52px] px-4 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer ${
                        activeTimer.isRunning
                          ? 'bg-amber-600 hover:bg-amber-700 text-white'
                          : 'bg-slate-950 hover:bg-slate-800 text-white'
                      }`}
                    >
                      {activeTimer.isRunning ? (
                        <>
                          <Pause className="w-5 h-5" />
                          <span>Pausar</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-5 h-5" />
                          <span>{isTimeZero ? 'Recomeçar' : 'Iniciar'}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleResetTimer}
                      className="min-h-[52px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 active:scale-[0.98] text-slate-900 font-semibold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Reiniciar</span>
                    </button>
                  </div>

                  {activeMoment < 4 && (
                    <button
                      type="button"
                      onClick={handleAdvanceMoment}
                      className="w-full min-h-[52px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <span>
                        {activeMoment === 3
                          ? 'Avançar para Check-in Formativo'
                          : `Avançar para Momento ${activeMoment + 1}`}
                      </span>
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  )}

                  {/* Atalho direto para Folha Imprimível A4 no Momento 3 */}
                  {activeMoment === 3 && moment3HasPrintableSheet && !isStudentRole && (
                    <div className="pt-3 border-t border-slate-200/80">
                      <button
                        type="button"
                        onClick={() => setPrintableModalOpen(true)}
                        className="w-full min-h-[50px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <Printer className="w-4 h-4" />
                        <span>Abrir Folha Imprimível A4</span>
                      </button>
                    </div>
                  )}
                </section>

                {/* Resumo Rápido de Competências e Duração Total */}
                <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3.5 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>
                      Duração total da aula:{' '}
                      <strong className="font-mono tabular-nums text-slate-950">
                        {plan.total_duration_minutes} min
                      </strong>
                    </span>
                  </div>
                  {targetSkills.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>
                        Competências:{' '}
                        <strong className="text-slate-950">{targetSkills.join(', ')}</strong>
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Coluna Direita: Cards Colapsáveis + Check-in Formativo no Momento 4 */}
              <div className="lg:col-span-7 space-y-4">
                {/* Cards Colapsáveis para Consulta Rápida em Pé na Sala */}
                <div className="space-y-3">
                  {currentMomentData?.description && (
                    <CollapsibleCard
                      title="Roteiro e Orientações"
                      subtitle={
                        currentMomentData.skill_code
                          ? `Competência foco: ${currentMomentData.skill_code}`
                          : 'Resumo prático para condução em sala'
                      }
                      icon={<BookOpen className="w-4 h-4" />}
                      isOpen={openCards.overview}
                      onToggle={() => toggleCard('overview')}
                    >
                      <p className="whitespace-pre-line">{currentMomentData.description}</p>
                    </CollapsibleCard>
                  )}

                  <CollapsibleCard
                    title="Materiais & Recursos de Mídia"
                    subtitle={
                      materialsList.length > 0 || mediaResourcesList.length > 0
                        ? `${materialsList.length} material(is) · ${mediaResourcesList.length} link(s)/vídeo(s)`
                        : 'Sem materiais específicos registrados'
                    }
                    icon={<Package className="w-4 h-4" />}
                    isOpen={openCards.materials}
                    onToggle={() => toggleCard('materials')}
                  >
                    <div className="space-y-3">
                      {materialsList.length > 0 ? (
                        <ul className="space-y-2">
                          {materialsList.map((mat, idx) => (
                            <li key={idx} className="flex items-start gap-2.5">
                              <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-700 text-xs font-mono tabular-nums font-bold flex items-center justify-center shrink-0 mt-0.5">
                                {idx + 1}
                              </span>
                              <span>{mat}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-slate-600">
                          Nenhum material extra listado para este momento.
                        </p>
                      )}

                      {(mediaResourcesList.length > 0 ||
                        currentMomentData?.links ||
                        (activeMoment === 3 && moment3HasPrintableSheet)) && (
                        <div className="pt-2 border-t border-slate-200/70">
                          <ActivityMediaBar
                            mediaResources={mediaResourcesList}
                            links={currentMomentData?.links}
                            extraTexts={[
                              currentMomentData?.description,
                              materialsList.join(', '),
                              ...executionStepsList.map((s) => `${s.title} ${s.instruction}`),
                            ]}
                            requiresPrintableSheet={activeMoment === 3 && moment3HasPrintableSheet}
                            isStudent={
                              String(currentUser?.role || '').toUpperCase() === 'ALUNO' ||
                              String(currentUser?.role || '').toUpperCase() === 'STUDENT'
                            }
                            showHeading
                            headingLabel="Anexos Digitais & Vídeos em Sala"
                            contextTitle={currentMomentData?.activity_name || plan.title}
                            onOpenPrintableSheet={
                              activeMoment === 3 && moment3HasPrintableSheet
                                ? () => setPrintableModalOpen(true)
                                : undefined
                            }
                          />
                        </div>
                      )}
                    </div>
                  </CollapsibleCard>

                  <CollapsibleCard
                    title="Passo a Passo (Etapas da Atividade)"
                    subtitle={
                      executionStepsList.length > 0
                        ? `${executionStepsList.length} etapa(s) de condução`
                        : 'Sequência livre orientada pelo roteiro'
                    }
                    icon={<ListChecks className="w-4 h-4" />}
                    isOpen={openCards.steps}
                    onToggle={() => toggleCard('steps')}
                  >
                    {executionStepsList.length > 0 ? (
                      <ol className="space-y-3">
                        {executionStepsList.map((step, idx) => (
                          <li key={idx} className="flex items-start gap-3">
                            <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-mono tabular-nums font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {step.stepNumber || idx + 1}
                            </span>
                            <div className="space-y-0.5 leading-relaxed">
                              {step.title && !step.instruction.startsWith(step.title) && (
                                <strong className="block text-sm font-bold text-slate-950">
                                  {step.title}
                                  {step.durationMinutes ? ` (${step.durationMinutes} min)` : ''}
                                </strong>
                              )}
                              <span className="block text-slate-800">{step.instruction}</span>
                            </div>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="text-sm text-slate-600">
                        Siga o roteiro principal acima ajustando o ritmo conforme a participação da turma.
                      </p>
                    )}
                  </CollapsibleCard>

                  {(currentMomentData?.scaffolding || activeMoment === 3) && (
                    <CollapsibleCard
                      title="Scaffolding (Apoio ZDP)"
                      subtitle="Mediação extra para estudantes que precisarem de suporte"
                      icon={<FileText className="w-4 h-4 text-amber-700" />}
                      tone="amber"
                      isOpen={openCards.scaffolding}
                      onToggle={() => toggleCard('scaffolding')}
                    >
                      <p className="whitespace-pre-line text-amber-950">
                        {currentMomentData?.scaffolding ||
                          'Ofereça pistas visuais graduais, decomponha a tarefa em passos menores e incentive a mediação em duplas.'}
                      </p>
                    </CollapsibleCard>
                  )}

                  {(currentMomentData?.challenge || activeMoment === 3) && (
                    <CollapsibleCard
                      title="Desafio (Expansão)"
                      subtitle="Aprofundamento para estudantes que concluírem mais rápido"
                      icon={<Sparkles className="w-4 h-4 text-blue-700" />}
                      tone="blue"
                      isOpen={openCards.challenge}
                      onToggle={() => toggleCard('challenge')}
                    >
                      <p className="whitespace-pre-line text-blue-950">
                        {currentMomentData?.challenge ||
                          'Convide os estudantes a criarem uma nova variação do desafio ou explicarem a estratégia usada para outro grupo.'}
                      </p>
                    </CollapsibleCard>
                  )}
                </div>

                {/* MOMENTO 4: CHECK-IN FORMATIVO & ATUALIZAÇÃO DO RADAR ZDP */}
                {activeMoment === 4 && (
                  <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                      <div>
                        <h3 className="text-lg sm:text-xl font-bold text-slate-950 font-['Outfit']">
                          Check-in Formativo da Aula
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                          Confirme quem esteve presente e toque nas competências demonstradas hoje para atualizar o Radar ZDP.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleSelectAllPresent}
                          className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 transition cursor-pointer whitespace-nowrap"
                        >
                          Todos presentes
                        </button>
                        <button
                          type="button"
                          onClick={handleClearAllPresent}
                          className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 transition cursor-pointer whitespace-nowrap"
                        >
                          Limpar
                        </button>
                      </div>
                    </div>

                    {/* Aviso RBAC para Professor Convidado ou Aluno */}
                    {!canSubmitCheckin && (
                      <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex items-start gap-3 text-sm text-amber-950">
                        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">
                            {isExternalGuest
                              ? 'Modo Professor Convidado (somente leitura)'
                              : 'Perfil Aluno (somente visualização)'}
                          </p>
                          <p className="text-xs sm:text-sm text-amber-900 mt-0.5">
                            Você pode acompanhar o roteiro e o cronômetro da aula, mas o envio do check-in formativo para atualizar o Radar ZDP está bloqueado para este perfil.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Contadores resumidos (texto limpo tabular) */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-600">
                      <span>
                        Presentes:{' '}
                        <strong className="text-slate-950 font-mono tabular-nums">
                          {presentStudentIds.length}/{targetStudents.length}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Competências marcadas:{' '}
                        <strong className="text-slate-950 font-mono tabular-nums">
                          {totalMarkedSkillsCount}
                        </strong>
                      </span>
                    </div>

                    {/* Lista de Estudantes-Alvo */}
                    {targetStudents.length === 0 ? (
                      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 text-sm text-slate-600 text-center">
                        Nenhum estudante vinculado a este plano ou turma. Você ainda pode registrar uma observação docente e concluir a aula.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {targetStudents.map((student) => {
                          const isPresent = presentStudentIds.includes(student.id);
                          const selectedSkills = masteredByStudent[student.id] || [];
                          const previousSkills = new Set(student.mastered_skills || []);

                          return (
                            <div
                              key={student.id}
                              className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                                isPresent
                                  ? 'bg-white border-slate-200'
                                  : 'bg-slate-50/80 border-slate-200/70 opacity-75'
                              }`}
                            >
                              {/* Linha de Presença (hitbox >= 48px) */}
                              <div className="flex items-center justify-between gap-3">
                                <button
                                  type="button"
                                  onClick={() => toggleStudentPresence(student.id)}
                                  role="checkbox"
                                  aria-checked={isPresent}
                                  className="flex items-center gap-3 min-h-[44px] flex-1 text-left cursor-pointer"
                                >
                                  <span
                                    className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors ${
                                      isPresent
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'bg-white border-slate-300 text-transparent'
                                    }`}
                                  >
                                    <Check className="w-4 h-4 stroke-[3]" />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-base font-semibold text-slate-950 truncate">
                                      {student.name}
                                    </div>
                                    <div className="text-xs text-slate-600">
                                      {student.current_level} ·{' '}
                                      {isPresent ? 'Presente na aula' : 'Ausente'}
                                    </div>
                                  </div>
                                </button>
                              </div>

                              {/* Seleção em 1 toque das competências-alvo */}
                              {targetSkills.length > 0 && (
                                <div className="pt-2 border-t border-slate-100">
                                  <p className="text-xs font-medium text-slate-600 mb-2">
                                    Competências demonstradas hoje (toque para marcar):
                                  </p>
                                  <div className="flex flex-wrap gap-2">
                                    {targetSkills.map((skillCode) => {
                                      const isSelected = selectedSkills.includes(skillCode);
                                      const wasAlreadyMastered = previousSkills.has(skillCode);
                                      return (
                                        <button
                                          key={skillCode}
                                          type="button"
                                          disabled={!isPresent}
                                          onClick={() => toggleStudentSkill(student.id, skillCode)}
                                          aria-pressed={isSelected}
                                          className={`min-h-[44px] px-3.5 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] ${
                                            isSelected
                                              ? 'bg-emerald-700 border-emerald-700 text-white'
                                              : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                                          }`}
                                          title={
                                            wasAlreadyMastered
                                              ? `${skillCode} já constava como dominada antes desta aula`
                                              : `Marcar ${skillCode} como dominada por ${student.name}`
                                          }
                                        >
                                          {isSelected && <Check className="w-4 h-4 shrink-0" />}
                                          <span className="font-mono">{skillCode}</span>
                                          {wasAlreadyMastered && !isSelected && (
                                            <span className="text-[11px] font-normal opacity-75">
                                              (anterior)
                                            </span>
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Observação Docente Opcional */}
                    <div className="space-y-1.5">
                      <label
                        htmlFor="classroom-teacher-observation"
                        className="block text-sm font-semibold text-slate-900"
                      >
                        Observação rápida da aula (opcional)
                      </label>
                      <textarea
                        id="classroom-teacher-observation"
                        rows={3}
                        value={teacherObservation}
                        onChange={(e) => setTeacherObservation(e.target.value)}
                        placeholder="Ex.: Duplas engajadas na mediação; retomar a competência L2 com apoio visual na próxima aula."
                        className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      />
                    </div>

                    {submitError && (
                      <div
                        role="alert"
                        className="rounded-2xl bg-rose-50 border border-rose-300 p-4 text-sm text-rose-900 font-medium flex items-start gap-2.5"
                      >
                        <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                        <span>{submitError}</span>
                      </div>
                    )}

                    {/* Botão Principal de Conclusão */}
                    <button
                      type="button"
                      disabled={!canSubmitCheckin || isSubmitting}
                      onClick={handleSubmitCheckin}
                      className="w-full min-h-[54px] px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed active:scale-[0.99] text-white font-bold text-base inline-flex items-center justify-center gap-2.5 transition cursor-pointer shadow-sm"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Salvando Check-in e Atualizando Radar ZDP...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-5 h-5" />
                          <span>Concluir Aula e Atualizar Radar ZDP</span>
                        </>
                      )}
                    </button>
                  </section>
                )}
              </div>
            </div>
          </>
        )}
      </main>

      {/* Modal Editorial de Folha Imprimível A4 (Momento 3) */}
      {moment3HasPrintableSheet && (
        <PrintableSheetModal
          isOpen={printableModalOpen}
          activityId={printableActivityId}
          activityTitle={moment3Data?.activity_name || plan.title}
          track={moment3Data?.track || plan.primary_track}
          initialActivityData={{
            ID: printableActivityId,
            'Nome da Atividade': moment3Data?.activity_name || plan.title,
            'Objetivos da Atividade': moment3Data?.description || '',
            Materiais: Array.isArray(moment3Data?.materials)
              ? moment3Data.materials.join(', ')
              : moment3Data?.materials || '',
            'Duração sugerida': moment3Data?.duration_minutes || 40,
            track: moment3Data?.track || plan.primary_track,
            Competência: moment3Data?.skill_code || plan.target_skills?.[0] || '',
            requiresPrintableSheet: true,
          }}
          currentUser={currentUser}
          onClose={() => setPrintableModalOpen(false)}
        />
      )}
    </div>
  );
};
