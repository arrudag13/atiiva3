import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar.tsx';
import { Sidebar, type TabType } from './components/Sidebar.tsx';
import { DashboardOverview } from './components/DashboardOverview.tsx';
import { ClassManagement } from './components/ClassManagement.tsx';
import { MapaStepper } from './components/MapaStepper.tsx';
import { StudentsView } from './components/StudentsView.tsx';
import { ActivityPlanner } from './components/ActivityPlanner.tsx';
import { LessonPlansWeekView } from './components/LessonPlansWeekView.tsx';
import { MethodologyView } from './components/MethodologyView.tsx';
import { AdminGlobalPanel } from './components/AdminGlobalPanel.tsx';
import { Footer } from './components/Footer.tsx';
import { LoginView } from './components/LoginView.tsx';
import {
  AdaptiveQuizModal,
  type PendingTrackQueueItem,
} from './components/AdaptiveQuizModal.tsx';
import {
  ClassroomModeView,
  clearPersistedClassroomSession,
  loadPersistedClassroomSession,
} from './components/ClassroomModeView.tsx';
import {
  Lock,
  ShieldAlert,
  Mail,
  LayoutDashboard,
  UserCheck,
  ClipboardList,
  Calendar,
  BookOpen,
  Menu,
  Compass,
  FolderOpen,
} from 'lucide-react';
import { api } from './services/api.ts';
import {
  clearSessionToken,
  getSessionToken,
  type LessonCheckinResponse,
} from './services/dataService.ts';
import { firebaseSignOut } from './services/firebaseAuth.ts';
import type {
  Activity,
  BulkStudentCreationResponse,
  ClassRoom,
  KnowledgeTrack,
  LessonPlan,
  MAPAAssessment,
  MAPATargetType,
  Organization,
  Student,
  User,
  ZdpPlannerPrefill,
} from './types/index.ts';
import { hasAdminAccess } from './types/index.ts';
import {
  SEED_ASSESSMENTS,
  SEED_CLASSES,
  SEED_ORGANIZATIONS,
  SEED_STUDENTS,
  SEED_USERS,
} from './data/seedData.ts';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [usersList, setUsersList] = useState<User[]>(SEED_USERS);
  const [classes, setClasses] = useState<ClassRoom[]>(SEED_CLASSES);
  const [students, setStudents] = useState<Student[]>(SEED_STUDENTS);
  const [organizations, setOrganizations] = useState<Organization[]>(SEED_ORGANIZATIONS);
  const [assessments, setAssessments] = useState<MAPAAssessment[]>(SEED_ASSESSMENTS);

  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [selectedClassId, setSelectedClassId] = useState<string>(SEED_CLASSES[0]?.id || '');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(SEED_STUDENTS[0]?.id || '');

  // Responsive Sidebar States: Collapsible on desktop, off-canvas drawer on mobile
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('ativa_sidebar_collapsed') === 'true';
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  // For navigating directly to MAPA with preselected students
  const [stepperInitialStudents, setStepperInitialStudents] = useState<string[]>([]);

  // Preselected skill or ZDP Radar group prefill for planner
  const [plannerSkill, setPlannerSkill] = useState<string | undefined>(undefined);
  const [plannerPrefill, setPlannerPrefill] = useState<ZdpPlannerPrefill | null>(null);

  // Standalone adaptive quiz modal (suporta trilha individual ou ciclo completo encadeado)
  const [activeQuizStudent, setActiveQuizStudent] = useState<Student | null>(null);
  const [activeQuizTrack, setActiveQuizTrack] = useState<KnowledgeTrack>('Leitura');
  const [activeQuizAssessmentId, setActiveQuizAssessmentId] = useState<string | undefined>(undefined);
  const [activeQuizQueue, setActiveQuizQueue] = useState<PendingTrackQueueItem[]>([]);

  // Modo Sala de Aula (tela cheia sem sidebar, com recuperação automática após reload)
  const [activeClassroomPlan, setActiveClassroomPlan] = useState<LessonPlan | null>(null);
  const [mapaHistoryRefreshKey, setMapaHistoryRefreshKey] = useState(0);
  const [isAdaptiveQuizOpen, setIsAdaptiveQuizOpen] = useState<boolean>(
    () => typeof document !== 'undefined' && document.body.dataset.adaptiveQuizOpen === 'true'
  );

  useEffect(() => {
    const handleQuizVisibility = (event: Event) => {
      const customEvent = event as CustomEvent<{ open?: boolean }>;
      setIsAdaptiveQuizOpen(Boolean(customEvent.detail?.open));
    };
    window.addEventListener('ativa:adaptive-quiz-visibility', handleQuizVisibility);
    return () => {
      window.removeEventListener('ativa:adaptive-quiz-visibility', handleQuizVisibility);
    };
  }, []);

  const [isLoadingInitial, setIsLoadingInitial] = useState(true);

  // Role helpers - exclusive admin access verification
  const currentRole = (currentUser?.role || '').toUpperCase();
  const isAdmin = hasAdminAccess(currentUser);
  const isStudent = currentRole === 'ALUNO' || currentRole === 'STUDENT';

  const hydrateWorkspaceData = async () => {
    const [users, classList, studentList, assessList, orgList] = await Promise.all([
      api.getUsers(),
      api.getClasses(),
      api.getStudents(),
      api.getMapaAssessments(),
      api.getOrganizations(),
    ]);

    setUsersList(users);
    setClasses(classList);
    setStudents(studentList);
    setAssessments(assessList);
    if (orgList && orgList.length > 0) {
      setOrganizations(orgList);
    }

    if (classList.length > 0) {
      setSelectedClassId(classList[0].id);
    }
    if (studentList.length > 0) {
      setSelectedStudentId(studentList[0].id);
    }
  };

  // Initialize data on load verifying Bearer session token against server
  useEffect(() => {
    async function loadData() {
      try {
        const token = getSessionToken();
        if (!token) {
          clearSessionToken();
          setCurrentUser(null);
          return;
        }

        const verifiedUser = await api.getMe();
        if (!verifiedUser || verifiedUser.status === 'blocked') {
          clearSessionToken();
          setCurrentUser(null);
          return;
        }

        setCurrentUser(verifiedUser);
        const verifiedRole = (verifiedUser.role || '').toUpperCase();
        if (hasAdminAccess(verifiedUser)) {
          setActiveTab('admin');
        } else {
          setActiveTab('overview');
          if (verifiedUser.studentId) {
            setSelectedStudentId(verifiedUser.studentId);
          }
        }

        // Restaura aula em andamento se o professor recarregou a página ou o Wi-Fi oscilou
        if (verifiedRole !== 'ALUNO' && verifiedRole !== 'STUDENT') {
          const persistedClassroom = loadPersistedClassroomSession();
          if (persistedClassroom?.plan) {
            setActiveClassroomPlan(persistedClassroom.plan);
          }
        }

        await hydrateWorkspaceData();
      } catch (err) {
        console.error('Erro ao carregar dados iniciais:', err);
        clearSessionToken();
        setCurrentUser(null);
      } finally {
        setIsLoadingInitial(false);
      }
    }

    loadData();
  }, []);

  // Strict RBAC route guard: if user role changes or is unauthorized for activeTab, redirect safely
  useEffect(() => {
    if (!currentUser) return;
    const isUserAdmin = hasAdminAccess(currentUser);
    const r = (currentUser.role || '').toUpperCase();

    // Bloqueio estrito da aba admin para não-administradores
    if (!isUserAdmin && activeTab === 'admin') {
      setActiveTab('overview');
      return;
    }

    if ((r === 'ALUNO' || r === 'STUDENT') && (activeTab === 'create_mapa' || activeTab === 'planner')) {
      setActiveTab('overview');
    }
  }, [currentUser, activeTab]);

  const handleToggleSidebarCollapse = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('ativa_sidebar_collapsed', String(next));
      return next;
    });
  };

  const handleSwitchUser = async (user: User) => {
    let activeProfile = user;
    try {
      const switched = await api.switchProfile(user);
      activeProfile = switched.user;
    } catch {
      // Fallback local state only if server unavailable
      localStorage.setItem('ativa_user', JSON.stringify(user));
      localStorage.setItem('ativa_user_id', user.id);
    }

    setCurrentUser(activeProfile);
    hydrateWorkspaceData().catch(() => {});

    const isUserAdmin = hasAdminAccess(activeProfile);

    // If switched to admin, open admin dashboard
    if (isUserAdmin) {
      setActiveTab('admin');
      return;
    }

    // Se o usuário alternado não tiver acesso exclusivo de admin e a aba atual for admin, redireciona para overview
    if (activeTab === 'admin') {
      setActiveTab('overview');
    }

    const targetRole = (activeProfile.role || '').toUpperCase();
    // If current tab is prohibited, redirect immediately
    if (targetRole === 'ALUNO' || targetRole === 'STUDENT') {
      if (activeTab === 'create_mapa' || activeTab === 'planner') {
        setActiveTab('overview');
      }
      if (activeClassroomPlan) {
        clearPersistedClassroomSession();
        setActiveClassroomPlan(null);
      }
      if (activeProfile.studentId) {
        setSelectedStudentId(activeProfile.studentId);
      }
    }
  };

  const handleLogout = () => {
    firebaseSignOut().catch(() => {});
    api.logout().catch(() => {});
    clearSessionToken();
    clearPersistedClassroomSession();
    setActiveClassroomPlan(null);
    setCurrentUser(null);
  };

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    hydrateWorkspaceData().catch(() => {});

    if (hasAdminAccess(user)) {
      setActiveTab('admin');
    } else {
      setActiveTab('overview');
      if (user.studentId) {
        setSelectedStudentId(user.studentId);
      }
    }
  };

  const handleUserCreated = (newUser: User) => {
    const { issued_credential: _ic, ...cleanUser } = newUser;
    setUsersList((prev) => [cleanUser, ...prev.filter((u) => u.id !== cleanUser.id)]);

    // If new user is a student, automatically populate into students list with real birth_date and age
    if (cleanUser.role === 'ALUNO') {
      const resolvedAge =
        typeof cleanUser.age === 'number' && Number.isFinite(cleanUser.age) && cleanUser.age > 0
          ? cleanUser.age
          : 8;
      const newStudent: Student = {
        id: cleanUser.studentId || `std-${Date.now()}`,
        name: cleanUser.name,
        registration_number: cleanUser.registration_number || 'ATV-2026-0000',
        class_id: cleanUser.allowedTeams?.[0] || classes[0]?.id || 'class-1',
        avatar: cleanUser.avatar,
        current_level: 'Desbravador',
        mastered_skills: [],
        birth_date: cleanUser.birth_date,
        age: resolvedAge,
        last_assessment_score: 0,
      };
      setStudents((prev) => [newStudent, ...prev.filter((s) => s.id !== newStudent.id)]);
    }
  };

  const handleStudentsBulkCreated = (result: BulkStudentCreationResponse) => {
    if (!result?.created?.length) return;
    const newUsers = result.created.map((item) => {
      const { issued_credential: _ic, ...cleanUser } = item.user;
      return cleanUser;
    });
    const newUserIds = new Set(newUsers.map((u) => u.id));
    setUsersList((prev) => [...newUsers, ...prev.filter((u) => !newUserIds.has(u.id))]);

    const newStudents = result.created.map((item) => item.student);
    const newStdIds = new Set(newStudents.map((s) => s.id));
    setStudents((prev) => [...newStudents, ...prev.filter((s) => !newStdIds.has(s.id))]);
  };

  const handleUserUpdated = (updatedUser: User) => {
    setUsersList((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    if (currentUser && currentUser.id === updatedUser.id) {
      setCurrentUser(updatedUser);
    }
  };

  const handleUserDeleted = (userId: string) => {
    const deletedUser = usersList.find((u) => u.id === userId);
    setUsersList((prev) => prev.filter((u) => u.id !== userId));
    if (deletedUser?.studentId) {
      setStudents((prev) => prev.filter((s) => s.id !== deletedUser.studentId));
    }
  };

  const handleStudentDeleted = (studentId: string) => {
    setStudents((prev) => prev.filter((s) => s.id !== studentId));
    setUsersList((prev) => prev.filter((u) => u.studentId !== studentId));
  };

  const handleClassCreated = (newClass: ClassRoom) => {
    setClasses((prev) => [...prev, newClass]);
  };

  const handleOrganizationCreated = (newOrg: Organization) => {
    setOrganizations((prev) => [...prev, newOrg]);
  };

  // Start MAPA from Class Attendance
  const handleStartMapaForStudents = (classId: string, studentIds: string[]) => {
    setSelectedClassId(classId);
    setStepperInitialStudents(studentIds);
    setActiveTab('create_mapa');
  };

  // Select student details from Class list
  const handleSelectStudentDetails = (student: Student) => {
    setSelectedStudentId(student.id);
    setActiveTab('students');
  };

  // Apply new MAPA Assessment
  const handleApplyMapa = async (payload: {
    title: string;
    class_id: string;
    target_type: MAPATargetType;
    target_ids: string[];
    track: KnowledgeTrack;
    skill_codes: string[];
    notes?: string;
    scheduled_date?: string;
  }) => {
    const created = await api.createMapaAssessment(payload);
    setAssessments((prev) => [created, ...prev]);
  };

  // When student level or skills are updated by adaptive quiz
  const handleStudentUpdated = (updated: Student) => {
    setStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  // Abre o Modo Sala de Aula em tela cheia para o plano selecionado
  const handleStartClassroomMode = (plan: LessonPlan) => {
    if (isStudent) return;
    setSelectedClassId(plan.class_id);
    setActiveClassroomPlan(plan);
  };

  // Atualiza mastered_skills dos estudantes imediatamente após o check-in formativo
  const handleClassroomCheckinCompleted = (response: LessonCheckinResponse) => {
    if (!response?.updatedStudents || response.updatedStudents.length === 0) return;
    const skillsByStudentId = new Map(
      response.updatedStudents.map((item) => [item.studentId, item.masteredSkills])
    );
    setStudents((prev) =>
      prev.map((student) => {
        const refreshedSkills = skillsByStudentId.get(student.id);
        return refreshedSkills ? { ...student, mastered_skills: refreshedSkills } : student;
      })
    );
  };

  if (isLoadingInitial) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 font-['Plus_Jakarta_Sans',sans-serif]">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm mb-4">
          <Compass className="w-6 h-6" />
        </div>
        <p className="text-sm font-semibold text-slate-900 font-['Outfit']">
          Carregando Plataforma ATIVA
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Verificando sessão e preparando sua área de trabalho...
        </p>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginView usersList={usersList} onLoginSuccess={handleLoginSuccess} />;
  }

  // Modo Sala de Aula: tela cheia focada (sem Navbar, Sidebar ou Footer)
  if (activeClassroomPlan && !isStudent) {
    return (
      <ClassroomModeView
        plan={activeClassroomPlan}
        students={students}
        classes={classes}
        currentUser={currentUser}
        onExit={() => {
          clearPersistedClassroomSession();
          setActiveClassroomPlan(null);
        }}
        onNavigateToRadar={() => {
          clearPersistedClassroomSession();
          setSelectedClassId(activeClassroomPlan.class_id);
          setActiveClassroomPlan(null);
          setActiveTab('students');
        }}
        onCheckinCompleted={handleClassroomCheckinCompleted}
      />
    );
  }

  const mobileNavItems: Array<{
    id: TabType | 'more';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = isStudent
    ? [
        { id: 'overview', label: 'Início', icon: LayoutDashboard },
        { id: 'lesson_plans', label: 'Aulas', icon: Calendar },
        { id: 'students', label: 'Portfólio', icon: FolderOpen },
        { id: 'methodology', label: 'Guia', icon: BookOpen },
      ]
    : [
        { id: 'overview', label: 'Início', icon: LayoutDashboard },
        { id: 'students', label: 'Alunos', icon: UserCheck },
        { id: 'create_mapa', label: 'MAPA', icon: ClipboardList },
        { id: 'more', label: 'Menu', icon: Menu },
      ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-['Plus_Jakarta_Sans',sans-serif] pb-16 lg:pb-0">
      {/* Top Navbar with Responsive Toggles & Role Switcher */}
      <Navbar
        currentUser={currentUser}
        usersList={usersList}
        onSwitchUser={handleSwitchUser}
        onLogout={handleLogout}
        onToggleMobileMenu={() => setMobileSidebarOpen(!mobileSidebarOpen)}
        onToggleCollapse={handleToggleSidebarCollapse}
        isCollapsed={isSidebarCollapsed}
      />

      {/* Main Responsive Layout: Sidebar on the Left + Fluid Main Content */}
      <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6 flex-1 flex flex-col lg:flex-row items-start gap-5 lg:gap-6">
        {/* Left Side Navigation Menu (Collapsible & Responsive Drawer) */}
        <Sidebar
          activeTab={activeTab}
          onSelectTab={(tab) => {
            if (tab === 'admin' && !hasAdminAccess(currentUser)) {
              setActiveTab('overview');
              return;
            }
            setActiveTab(tab);
            setStepperInitialStudents([]);
          }}
          currentUser={currentUser}
          stats={{
            classesCount: classes.length,
            studentsCount: students.length,
            assessmentsCount: assessments.length,
          }}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={handleToggleSidebarCollapse}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        {/* Dynamic Content View on the Right (Fluid & Fully Responsive) */}
        <main className="flex-1 min-w-0 w-full transition-all duration-300">
          {/* Banner de Convidado Externo Google (Nível Professor / Demonstração) */}
          {currentUser.isExternalGuest && (
            <div className="mb-5 p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-300/80 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-700 flex items-center justify-center shrink-0 border border-amber-300">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-amber-900 font-['Outfit']">
                      Acesso Convidado Google (Visualização Nível Professor)
                    </h4>
                    <span className="text-[9px] font-extrabold uppercase tracking-wide bg-amber-200/80 text-amber-800 px-2 py-0.5 rounded">
                      Modo Demonstração
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-800/90 mt-0.5">
                    Você tem acesso para navegar por todas as turmas, alunos e metodologias pedagógicas. Para liberar a criação de atividades e MAPAs, solicite ao suporte a ativação do seu cadastro.
                  </p>
                </div>
              </div>
              <a
                href="mailto:suporte@ativa.edu.br?subject=Solicita%C3%A7%C3%A3o%20de%20Libera%C3%A7%C3%A3o%20de%20Conta%20ATIVA"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold transition shrink-0 cursor-pointer shadow-xs"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Contatar Suporte</span>
              </a>
            </div>
          )}

          {/* TAB: Painel de Administração Global (Exclusivo ADMIN) */}
          {activeTab === 'admin' && (
            isAdmin ? (
              <AdminGlobalPanel
                currentUser={currentUser}
                usersList={usersList}
                classes={classes}
                organizations={organizations}
                onUserCreated={handleUserCreated}
                onStudentsBulkCreated={handleStudentsBulkCreated}
                onUserUpdated={handleUserUpdated}
                onUserDeleted={handleUserDeleted}
                onClassCreated={handleClassCreated}
                onOrganizationCreated={handleOrganizationCreated}
              />
            ) : (
              <div className="p-6 sm:p-8 max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-sm space-y-6 text-center">
                <div className="w-16 h-16 rounded-3xl bg-slate-100 text-slate-600 mx-auto flex items-center justify-center shadow-inner">
                  <Lock className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 bg-slate-100 px-3 py-1 rounded-full inline-block">
                    Acesso Restrito
                  </span>
                  <h3 className="font-black text-2xl text-slate-900 font-['Outfit']">
                    Área Administrativa Restrita
                  </h3>
                  <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
                    Você está atualmente conectado como <strong>{currentUser.name}</strong> ({currentUser.role}). Este módulo é de uso restrito à equipe de administração do sistema.
                  </p>
                </div>

                <div className="pt-2 flex items-center justify-center gap-3">
                  <button
                    onClick={() => setActiveTab('overview')}
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs"
                  >
                    Voltar à Visão Geral
                  </button>
                  <button
                    onClick={handleLogout}
                    className="px-5 py-2.5 text-xs font-bold text-slate-600 hover:text-rose-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                  >
                    Fazer Logout
                  </button>
                </div>
              </div>
            )
          )}

          {activeTab === 'overview' && (
            <DashboardOverview
              currentUser={currentUser}
              classes={classes}
              students={students}
              assessments={assessments}
              selectedClassId={selectedClassId}
              onSelectClass={(id) => setSelectedClassId(id)}
              onNavigateToClasses={() => setActiveTab('classes')}
              onNavigateToMapa={() => {
                setStepperInitialStudents([]);
                setActiveTab('create_mapa');
              }}
              onNavigateToStudents={() => setActiveTab('students')}
              onNavigateToPlanner={() => setActiveTab('planner')}
              onNavigateToMethodology={() => setActiveTab('methodology')}
              mapaHistoryRefreshKey={mapaHistoryRefreshKey}
              onStartStudentQuiz={(studentId, track, assessmentId) => {
                const std = students.find((s) => s.id === studentId) || students[0];
                setActiveQuizQueue([]);
                setActiveQuizStudent(std);
                if (track) setActiveQuizTrack(track);
                if (assessmentId) {
                  setActiveQuizAssessmentId(assessmentId);
                } else {
                  setActiveQuizAssessmentId(`mapa-${std.id}-${track || 'Leitura'}`);
                }
              }}
              onStartFullMapaCycle={(studentId, pendingAssessments) => {
                if (!pendingAssessments || pendingAssessments.length === 0) return;
                const std = students.find((s) => s.id === studentId) || students[0];
                const [first, ...rest] = pendingAssessments;
                setActiveQuizStudent(std);
                setActiveQuizTrack(first.track);
                setActiveQuizAssessmentId(first.id);
                setActiveQuizQueue(
                  rest.map((item) => ({
                    assessmentId: item.id,
                    track: item.track,
                    title: item.title,
                  }))
                );
              }}
            />
          )}

          {activeTab === 'classes' && (
            <ClassManagement
              classes={classes}
              selectedClassId={selectedClassId}
              onSelectClass={(id) => setSelectedClassId(id)}
              students={students.filter((s) => s.class_id === selectedClassId)}
              userRole={currentUser.role}
              onStartMapaForStudents={handleStartMapaForStudents}
              onSelectStudentDetails={handleSelectStudentDetails}
            />
          )}

          {/* TAB: Criar MAPA (Bloqueada para Alunos) */}
          {activeTab === 'create_mapa' && (
            isStudent ? (
              <div className="p-8 text-center bg-white rounded-3xl border border-amber-200 shadow-xs space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 mx-auto flex items-center justify-center">
                  <Lock className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-lg text-slate-900 font-['Outfit']">
                  Funcionalidade Restrita à Equipe Pedagógica
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  A criação e agendamento de MAPAs é de competência dos professores e da coordenação.
                </p>
                <button
                  onClick={() => setActiveTab('overview')}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                >
                  Voltar às Minhas Conquistas
                </button>
              </div>
            ) : (
              <MapaStepper
                classes={classes}
                students={students}
                organizations={organizations}
                currentUser={currentUser}
                initialClassId={selectedClassId}
                initialSelectedStudentIds={stepperInitialStudents}
                onApplyMapa={handleApplyMapa}
                onEvaluationCreated={() => {
                  setActiveTab('overview');
                }}
                onStudentUpdated={handleStudentUpdated}
              />
            )
          )}

          {activeTab === 'students' && (
            <StudentsView
              students={students}
              classes={classes}
              currentUser={currentUser}
              selectedStudentId={selectedStudentId}
              onSelectStudent={(id) => setSelectedStudentId(id)}
              userRole={currentUser.role}
              onNavigateToPlannerWithSkill={(skillCode) => {
                setPlannerSkill(skillCode);
                setActiveTab('planner');
              }}
              onStudentUpdated={handleStudentUpdated}
              onDeleteStudent={handleStudentDeleted}
              onStartMapaForStudent={(classId, studentId) => handleStartMapaForStudents(classId, [studentId])}
              onGeneratePlanFromGroup={(prefill) => {
                setSelectedClassId(prefill.classId);
                setPlannerPrefill(prefill);
                setActiveTab('planner');
              }}
            />
          )}

          {/* TAB: Planejador ZDP (Bloqueada para Alunos) */}
          {activeTab === 'planner' && (
            isStudent ? (
              <div className="p-8 text-center bg-white rounded-3xl border border-amber-200 shadow-xs space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 mx-auto flex items-center justify-center">
                  <Lock className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-lg text-slate-900 font-['Outfit']">
                  Planejador Restrito à Equipe Docente
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  O planejamento de intervenções pedagógicas multi-nível é acessível para professores, coordenadores e diretores.
                </p>
                <button
                  onClick={() => setActiveTab('overview')}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                >
                  Voltar à Visão Geral
                </button>
              </div>
            ) : (
              <ActivityPlanner
                students={students}
                classes={classes}
                currentUser={currentUser}
                preselectedSkill={plannerSkill}
                plannerPrefill={plannerPrefill}
                onConsumePrefill={() => setPlannerPrefill(null)}
                onActivitySaved={(saved) => {
                  // saved to bank
                }}
                onNavigateToLessonPlans={() => setActiveTab('lesson_plans')}
                onStartClassroomMode={handleStartClassroomMode}
              />
            )
          )}

          {activeTab === 'lesson_plans' && (
            <LessonPlansWeekView
              currentUser={currentUser}
              classes={classes}
              onNavigateToPlanner={() => setActiveTab('planner')}
              onStartClassroomMode={handleStartClassroomMode}
            />
          )}

          {activeTab === 'methodology' && <MethodologyView />}
        </main>
      </div>

      {/* Standalone Adaptive Quiz Modal (when launched for student) */}
      {activeQuizStudent && (
        <AdaptiveQuizModal
          key={`${activeQuizStudent.id}-${activeQuizTrack}-${activeQuizAssessmentId || 'auto'}`}
          student={activeQuizStudent}
          track={activeQuizTrack}
          assessmentId={activeQuizAssessmentId || `mapa-${activeQuizStudent.id}-${activeQuizTrack}`}
          nextPendingTrack={activeQuizQueue[0] || null}
          remainingTracksCount={activeQuizQueue.length}
          onAdvanceToNextTrack={() => {
            const [nextItem, ...remaining] = activeQuizQueue;
            if (!nextItem) {
              setActiveQuizStudent(null);
              setActiveQuizQueue([]);
              setMapaHistoryRefreshKey((k) => k + 1);
              return;
            }
            setActiveQuizQueue(remaining);
            setActiveQuizTrack(nextItem.track);
            setActiveQuizAssessmentId(nextItem.assessmentId);
            setActiveQuizStudent((prev) =>
              prev ? students.find((s) => s.id === prev.id) || prev : prev
            );
          }}
          onClose={() => {
            setActiveQuizStudent(null);
            setActiveQuizQueue([]);
            setMapaHistoryRefreshKey((k) => k + 1);
          }}
          onTestFinished={(updated, _result, updatedAssessment) => {
            handleStudentUpdated(updated);
            setActiveQuizStudent(updated);
            if (updatedAssessment) {
              setAssessments((prev) =>
                prev.map((a) => (a.id === updatedAssessment.id ? updatedAssessment : a))
              );
            }
            api
              .getMapaAssessments()
              .then((fresh) => {
                if (Array.isArray(fresh) && fresh.length > 0) {
                  setAssessments(fresh);
                }
              })
              .catch(() => {});
            setMapaHistoryRefreshKey((k) => k + 1);
          }}
        />
      )}

      {/* Mobile Bottom Navigation Bar (1-tap access, oculta durante MAPA, Modo Sala de Aula e impressão A4) */}
      {!isAdaptiveQuizOpen && !activeQuizStudent && !activeClassroomPlan && (
        <nav
          aria-label="Navegação rápida mobile"
          className="mobile-bottom-nav lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-t border-slate-200 px-2 flex items-center justify-around print:hidden"
        >
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id !== 'more' && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'more') {
                    setMobileSidebarOpen(true);
                    return;
                  }
                  setActiveTab(item.id);
                  setStepperInitialStudents([]);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-0.5 min-w-[60px] min-h-[44px] px-2 rounded-xl transition cursor-pointer ${
                  isActive
                    ? 'text-blue-700 font-semibold'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'text-blue-600' : ''}`} />
                <span className="text-[11px] leading-none whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Global Footer - Visible on all screens */}
      <Footer />
    </div>
  );
}

