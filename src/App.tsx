import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar.tsx';
import { Sidebar, type TabType } from './components/Sidebar.tsx';
import { DashboardOverview } from './components/DashboardOverview.tsx';
import { ClassManagement } from './components/ClassManagement.tsx';
import { MapaStepper } from './components/MapaStepper.tsx';
import { StudentsView } from './components/StudentsView.tsx';
import { ActivityPlanner } from './components/ActivityPlanner.tsx';
import { MethodologyView } from './components/MethodologyView.tsx';
import { AdminGlobalPanel } from './components/AdminGlobalPanel.tsx';
import { Footer } from './components/Footer.tsx';
import { LoginView } from './components/LoginView.tsx';
import { AdaptiveQuizModal } from './components/AdaptiveQuizModal.tsx';
import { Lock, ShieldAlert, Mail, Key } from 'lucide-react';
import { api } from './services/api.ts';
import { firebaseSignOut } from './services/firebaseAuth.ts';
import type {
  Activity,
  ClassRoom,
  KnowledgeTrack,
  MAPAAssessment,
  MAPATargetType,
  Organization,
  Student,
  User,
} from './types/index.ts';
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

  const [activeTab, setActiveTab] = useState<TabType>('admin');
  const [selectedClassId, setSelectedClassId] = useState<string>(SEED_CLASSES[0]?.id || '');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(SEED_STUDENTS[0]?.id || '');

  // Responsive Sidebar States: Collapsible on desktop, off-canvas drawer on mobile
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('ativa_sidebar_collapsed') === 'true';
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  // For navigating directly to MAPA with preselected students
  const [stepperInitialStudents, setStepperInitialStudents] = useState<string[]>([]);

  // Preselected skill for planner
  const [plannerSkill, setPlannerSkill] = useState<string | undefined>(undefined);

  // Standalone adaptive quiz modal
  const [activeQuizStudent, setActiveQuizStudent] = useState<Student | null>(null);
  const [activeQuizTrack, setActiveQuizTrack] = useState<KnowledgeTrack>('Leitura');
  const [activeQuizAssessmentId, setActiveQuizAssessmentId] = useState<string | undefined>(undefined);

  const [isLoadingInitial, setIsLoadingInitial] = useState(true);

  // Role helpers
  const currentRole = (currentUser?.role || '').toUpperCase();
  const isAdmin = currentRole === 'ADMIN';
  const isStudent = currentRole === 'ALUNO' || currentRole === 'STUDENT';

  // Initialize data on load
  useEffect(() => {
    async function loadData() {
      try {
        // Sync any locally stored users with backend on start
        const localStoredUsersRaw = localStorage.getItem('users');
        if (localStoredUsersRaw) {
          try {
            const parsedLocalUsers = JSON.parse(localStoredUsersRaw);
            if (Array.isArray(parsedLocalUsers) && parsedLocalUsers.length > 0) {
              api.syncUsers(parsedLocalUsers);
            }
          } catch {
            // Ignore parse errors
          }
        }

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

        // Check if there is already an authenticated session
        const storedUser = localStorage.getItem('ativa_user');
        if (storedUser) {
          try {
            const parsed: User = JSON.parse(storedUser);
            // Reconcile with latest users list
            const matchedUser = users.find(
              (u) =>
                u.id === parsed.id ||
                u.email.toLowerCase() === (parsed.email || '').toLowerCase() ||
                (u.registration_number && u.registration_number === parsed.registration_number)
            );

            if (matchedUser && matchedUser.status !== 'blocked') {
              setCurrentUser(matchedUser);
              localStorage.setItem('ativa_user', JSON.stringify(matchedUser));
              const r = (matchedUser.role || '').toUpperCase();
              if (r === 'ADMIN') {
                setActiveTab('admin');
              } else {
                setActiveTab('overview');
                if (matchedUser.studentId) {
                  setSelectedStudentId(matchedUser.studentId);
                }
              }
            } else {
              // Session expired, blocked or invalid
              localStorage.removeItem('ativa_user');
              localStorage.removeItem('ativa_token');
              localStorage.removeItem('ativa_user_id');
              setCurrentUser(null);
            }
          } catch {
            setCurrentUser(null);
          }
        } else {
          // No user session: Require authentication via LoginView
          setCurrentUser(null);
        }
      } catch (err) {
        console.error('Erro ao carregar dados iniciais:', err);
      } finally {
        setIsLoadingInitial(false);
      }
    }

    loadData();
  }, []);

  // Strict RBAC route guard: if user role changes or is unauthorized for activeTab, redirect safely
  useEffect(() => {
    if (!currentUser) return;
    const r = (currentUser.role || '').toUpperCase();

    if ((r === 'ALUNO' || r === 'STUDENT') && (activeTab === 'create_mapa' || activeTab === 'planner')) {
      setActiveTab('overview');
    }
  }, [currentUser?.role, activeTab]);

  const handleToggleSidebarCollapse = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('ativa_sidebar_collapsed', String(next));
      return next;
    });
  };

  const handleSwitchUser = (user: User) => {
    setCurrentUser(user);
    localStorage.setItem('ativa_user', JSON.stringify(user));
    localStorage.setItem('ativa_user_id', user.id);

    const targetRole = (user.role || '').toUpperCase();

    // If switched to admin, open admin dashboard
    if (targetRole === 'ADMIN') {
      setActiveTab('admin');
      return;
    }

    // If current tab is prohibited, redirect immediately
    if (targetRole === 'ALUNO' || targetRole === 'STUDENT') {
      if (activeTab === 'create_mapa' || activeTab === 'planner') {
        setActiveTab('overview');
      }
      if (user.studentId) {
        setSelectedStudentId(user.studentId);
      }
    }
  };

  const handleSwitchToAdmin = () => {
    const adminUser = usersList.find(
      (u) => u.email?.toLowerCase() === 'luiz@atiiva.com' || u.role?.toUpperCase() === 'ADMIN'
    ) || {
      id: 'user-admin',
      name: 'Luiz Arruda',
      email: 'luiz@atiiva.com',
      role: 'ADMIN' as const,
      schoolName: 'Gestão Central ATIVA Global',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=LuizArrudaAdmin',
      specialty: 'Administrador Master da Plataforma ATIVA',
      registration_number: 'ATV-2026-0001',
      allowedTeams: ['*'],
      status: 'active' as const,
      temporaryPassword: '123',
    };
    handleSwitchUser(adminUser);
  };

  const handleLogout = () => {
    firebaseSignOut().catch(() => {});
    localStorage.removeItem('ativa_user');
    localStorage.removeItem('ativa_token');
    localStorage.removeItem('ativa_user_id');
    setCurrentUser(null);
  };

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    localStorage.setItem('ativa_user', JSON.stringify(user));
    localStorage.setItem('ativa_user_id', user.id);

    const role = (user.role || '').toUpperCase();
    if (role === 'ADMIN') {
      setActiveTab('admin');
    } else {
      setActiveTab('overview');
      if (user.studentId) {
        setSelectedStudentId(user.studentId);
      }
    }
  };

  const handleUserCreated = (newUser: User) => {
    setUsersList((prev) => [newUser, ...prev]);

    // If new user is a student, automatically populate into students list
    if (newUser.role === 'ALUNO') {
      const newStudent: Student = {
        id: newUser.studentId || `std-${Date.now()}`,
        name: newUser.name,
        registration_number: newUser.registration_number || 'ATV-2026-0000',
        class_id: newUser.allowedTeams?.[0] || classes[0]?.id || 'class-1',
        avatar: newUser.avatar,
        current_level: 'Desbravador',
        mastered_skills: ['L1', 'L2'],
        age: 7,
        last_assessment_score: 85,
      };
      setStudents((prev) => [newStudent, ...prev]);
    }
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

  if (!currentUser) {
    return <LoginView usersList={usersList} onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-['Inter',sans-serif]">
      {/* Top Navbar with Responsive Toggles & Role Switcher */}
      <Navbar
        currentUser={currentUser}
        usersList={usersList}
        onSwitchUser={handleSwitchUser}
        onLogout={handleLogout}
        onToggleMobileMenu={() => setMobileSidebarOpen(!mobileSidebarOpen)}
        onToggleCollapse={handleToggleSidebarCollapse}
        isCollapsed={isSidebarCollapsed}
        onSwitchToAdmin={handleSwitchToAdmin}
      />

      {/* Main Responsive Layout: Sidebar on the Left + Fluid Main Content */}
      <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6 flex-1 flex flex-col lg:flex-row items-start gap-5 lg:gap-6">
        {/* Left Side Navigation Menu (Collapsible & Responsive Drawer) */}
        <Sidebar
          activeTab={activeTab}
          onSelectTab={(tab) => {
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
                onUserUpdated={handleUserUpdated}
                onUserDeleted={handleUserDeleted}
                onClassCreated={handleClassCreated}
                onOrganizationCreated={handleOrganizationCreated}
              />
            ) : (
              <div className="p-6 sm:p-8 max-w-2xl mx-auto bg-white rounded-3xl border border-amber-200 shadow-sm space-y-6 text-center">
                <div className="w-16 h-16 rounded-3xl bg-amber-100 text-amber-600 mx-auto flex items-center justify-center shadow-inner">
                  <Key className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-800 bg-amber-100 px-3 py-1 rounded-full inline-block">
                    Acesso Restrito ao Administrador Global
                  </span>
                  <h3 className="font-black text-2xl text-slate-900 font-['Outfit']">
                    Aba de Admin & Gestão de Usuários
                  </h3>
                  <p className="text-xs text-slate-600 max-w-lg mx-auto">
                    Você está atualmente logado como <strong>{currentUser.name}</strong> ({currentUser.role}). Para acessar a Aba de Admin e cadastrar outros usuários (professores, diretores, turmas e escolas), alterne para o usuário único ADMIN:
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-left flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-black text-slate-900 font-['Outfit']">
                      Administrador Master (Único ADMIN)
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      E-mail: <strong className="text-amber-900">luiz@atiiva.com</strong> • Senha: <strong className="text-amber-900 font-bold">123</strong>
                    </div>
                  </div>
                  <button
                    onClick={handleSwitchToAdmin}
                    className="w-full sm:w-auto px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition cursor-pointer flex items-center justify-center gap-2 shrink-0"
                  >
                    <Key className="w-4 h-4" />
                    <span>Acessar como luiz@atiiva.com</span>
                  </button>
                </div>

                <div className="pt-2 flex items-center justify-center gap-3">
                  <button
                    onClick={() => setActiveTab('overview')}
                    className="px-5 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                  >
                    Voltar à Visão Geral
                  </button>
                  <button
                    onClick={handleLogout}
                    className="px-5 py-2 text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition cursor-pointer"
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
              onStartStudentQuiz={(studentId, track, assessmentId) => {
                const std = students.find((s) => s.id === studentId) || students[0];
                setActiveQuizStudent(std);
                if (track) setActiveQuizTrack(track);
                if (assessmentId) {
                  setActiveQuizAssessmentId(assessmentId);
                } else {
                  setActiveQuizAssessmentId(`mapa-${std.id}-${track || 'Leitura'}`);
                }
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
                onActivitySaved={(saved) => {
                  // saved to bank
                }}
              />
            )
          )}

          {activeTab === 'methodology' && <MethodologyView />}
        </main>
      </div>

      {/* Standalone Adaptive Quiz Modal (when launched for student) */}
      {activeQuizStudent && (
        <AdaptiveQuizModal
          student={activeQuizStudent}
          track={activeQuizTrack}
          assessmentId={activeQuizAssessmentId || `mapa-${activeQuizStudent.id}-${activeQuizTrack}`}
          onClose={() => setActiveQuizStudent(null)}
          onTestFinished={(updated) => {
            handleStudentUpdated(updated);
          }}
        />
      )}

      {/* Global Footer - Visible on all screens */}
      <Footer />
    </div>
  );
}

