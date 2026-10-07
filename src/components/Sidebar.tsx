import React from 'react';
import {
  LayoutDashboard,
  CalendarCheck,
  ClipboardList,
  UserCheck,
  Compass,
  BookOpen,
  Award,
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  GraduationCap,
  Key,
  ShieldCheck,
  Calendar,
} from 'lucide-react';
import type { User, UserRole } from '../types/index.ts';
import { hasAdminAccess } from '../types/index.ts';

export type TabType =
  | 'admin' // Painel de Administração Global (Exclusivo ADMIN)
  | 'overview' // Visão Geral
  | 'classes' // Turmas & Chamada
  | 'create_mapa' // Criar MAPA
  | 'students' // Alunos & Desenvolvimento
  | 'planner' // Planejador ZDP
  | 'lesson_plans' // Planos de Aulas da Semana
  | 'methodology'; // Guia Metodológico

interface SidebarProps {
  activeTab: TabType;
  onSelectTab: (tab: TabType) => void;
  currentUser: User | null;
  stats?: {
    classesCount: number;
    studentsCount: number;
    assessmentsCount: number;
  };
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  currentUser,
  stats,
  isCollapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const role: string = (currentUser?.role || 'PROFESSOR').toUpperCase();
  const isUserAdmin = hasAdminAccess(currentUser);

  // Configura itens visíveis estritamente conforme o RBAC
  const getMenuItems = () => {
    switch (role) {
      case 'ADMIN':
        return [
          {
            id: 'admin' as TabType,
            label: 'Painel de Administração Global',
            icon: Key,
            badge: 'Master',
            description: 'Gestão escolar, matrículas e credenciais',
          },
          {
            id: 'overview' as TabType,
            label: 'Visão Geral',
            icon: LayoutDashboard,
            badge: 'Global',
            description: 'Macro visão escolar e ODS 4',
          },
          {
            id: 'classes' as TabType,
            label: 'Turmas & Chamada',
            icon: CalendarCheck,
            badge: stats ? `${stats.classesCount} turmas` : null,
            description: 'Gestão de todas as salas',
          },
          {
            id: 'students' as TabType,
            label: 'Alunos & Desenvolvimento',
            icon: UserCheck,
            badge: stats ? `${stats.studentsCount}` : null,
            description: 'Acompanhamento e portfólios',
          },
          {
            id: 'create_mapa' as TabType,
            label: 'Criar MAPA',
            icon: ClipboardList,
            badge: 'Diagnóstico',
            description: 'Ciclos avaliativos da escola',
          },
          {
            id: 'planner' as TabType,
            label: 'Planejador ZDP',
            icon: Compass,
            badge: 'Multi-nível',
            description: 'Banco de ideias e mediação',
          },
          {
            id: 'lesson_plans' as TabType,
            label: 'Planos de Aulas da Semana',
            icon: Calendar,
            badge: '4 Momentos',
            description: 'Aulas estruturadas e Google Sheets',
          },
          {
            id: 'methodology' as TabType,
            label: 'Guia Metodológico',
            icon: BookOpen,
            badge: 'BNCC',
            description: 'Matriz e ZDP Vygotsky',
          },
        ];

      case 'DIRETOR':
      case 'DIRECTOR':
        return [
          {
            id: 'overview' as TabType,
            label: 'Visão Geral',
            icon: LayoutDashboard,
            badge: 'Global',
            description: 'Macro visão escolar e ODS 4',
          },
          {
            id: 'classes' as TabType,
            label: 'Turmas & Chamada',
            icon: CalendarCheck,
            badge: stats ? `${stats.classesCount} turmas` : null,
            description: 'Gestão de todas as salas',
          },
          {
            id: 'students' as TabType,
            label: 'Alunos & Desenvolvimento',
            icon: UserCheck,
            badge: stats ? `${stats.studentsCount}` : null,
            description: 'Acompanhamento e portfólios',
          },
          {
            id: 'create_mapa' as TabType,
            label: 'Criar MAPA',
            icon: ClipboardList,
            badge: 'Diagnóstico',
            description: 'Ciclos avaliativos da escola',
          },
          {
            id: 'planner' as TabType,
            label: 'Planejador ZDP',
            icon: Compass,
            badge: 'Gestão',
            description: 'Planejamento e supervisão',
          },
          {
            id: 'lesson_plans' as TabType,
            label: 'Planos de Aulas da Semana',
            icon: Calendar,
            badge: '4 Momentos',
            description: 'Cronograma escolar semanal',
          },
          {
            id: 'methodology' as TabType,
            label: 'Guia Metodológico',
            icon: BookOpen,
            badge: 'BNCC',
            description: 'Matriz e ZDP Vygotsky',
          },
        ];

      case 'COORDENADOR':
      case 'COORDINATOR':
        return [
          {
            id: 'overview' as TabType,
            label: 'Visão Geral',
            icon: LayoutDashboard,
            badge: 'Coordenação',
            description: 'Monitoramento escolar',
          },
          {
            id: 'classes' as TabType,
            label: 'Turmas & Chamada',
            icon: CalendarCheck,
            badge: 'Gestão',
            description: 'Turmas e frequência diária',
          },
          {
            id: 'create_mapa' as TabType,
            label: 'Criar MAPA',
            icon: ClipboardList,
            badge: 'Adaptativo',
            description: 'Aplicação flexível por turma/aluno',
          },
          {
            id: 'students' as TabType,
            label: 'Alunos & Desenvolvimento',
            icon: UserCheck,
            badge: stats ? `${stats.studentsCount}` : null,
            description: 'Acompanhamento e portfólio',
          },
          {
            id: 'planner' as TabType,
            label: 'Planejador ZDP',
            icon: Compass,
            badge: 'Supervisão',
            description: 'Comentários e orientações pedagógicas',
          },
          {
            id: 'lesson_plans' as TabType,
            label: 'Planos de Aulas da Semana',
            icon: Calendar,
            badge: 'Supervisão',
            description: 'Monitoramento dos 4 momentos',
          },
          {
            id: 'methodology' as TabType,
            label: 'Guia Metodológico',
            icon: BookOpen,
            badge: 'Guia',
            description: 'Árvore de competências',
          },
        ];

      case 'ALUNO':
      case 'STUDENT':
        // RBAC: Criar MAPA, Planejador ZDP e Painel Admin são estritamente BLOQUEADOS e OCULTADOS do menu
        return [
          {
            id: 'overview' as TabType,
            label: 'Visão Geral',
            icon: Award,
            badge: 'Conquistas',
            description: 'Meu nível e selos conquistados',
          },
          {
            id: 'lesson_plans' as TabType,
            label: 'Planos de Aulas da Semana',
            icon: Calendar,
            badge: 'Aulas',
            description: 'Minhas atividades e desafios',
          },
          {
            id: 'students' as TabType,
            label: 'Meus Colegas de Turma',
            icon: UserCheck,
            badge: 'Turma',
            description: 'Visualizar colegas da minha turma',
          },
          {
            id: 'methodology' as TabType,
            label: 'Guia Metodológico',
            icon: BookOpen,
            badge: 'Guia',
            description: 'Conheça o método ATIVA',
          },
        ];

      case 'PROFESSOR':
      case 'TEACHER':
      default:
        return [
          {
            id: 'overview' as TabType,
            label: 'Visão Geral',
            icon: LayoutDashboard,
            badge: stats ? `${stats.classesCount} turmas` : null,
            description: 'Métricas e distribuição de níveis',
          },
          {
            id: 'classes' as TabType,
            label: 'Turmas & Chamada',
            icon: CalendarCheck,
            badge: 'Diário',
            description: 'Frequência escolar e chamada',
          },
          {
            id: 'create_mapa' as TabType,
            label: 'Criar MAPA',
            icon: ClipboardList,
            badge: 'Adaptativo',
            description: 'Avaliação diagnóstica flexível',
          },
          {
            id: 'students' as TabType,
            label: 'Alunos & Desenvolvimento',
            icon: UserCheck,
            badge: stats ? `${stats.studentsCount}` : null,
            description: 'Acompanhamento e portfólio',
          },
          {
            id: 'planner' as TabType,
            label: 'Planejador ZDP',
            icon: Compass,
            badge: 'Multi-nível',
            description: 'Atividades e mediação com IA',
          },
          {
            id: 'lesson_plans' as TabType,
            label: 'Planos de Aulas da Semana',
            icon: Calendar,
            badge: '4 Momentos',
            description: 'Aulas salvas e Google Sheets',
          },
          {
            id: 'methodology' as TabType,
            label: 'Guia Metodológico',
            icon: BookOpen,
            badge: 'Guia',
            description: 'Diretrizes, ZDP e competências',
          },
        ];
    }
  };

  const rawMenuItems = getMenuItems();

  // RBAC Estrito: A aba de Painel de Admin só aparece para quem tem acesso exclusivo de administrador
  const menuItems = rawMenuItems.filter((item) => {
    if (item.id === 'admin') {
      return isUserAdmin;
    }
    return true;
  });

  // Se o usuário possui acesso exclusivo de administrador mas o item não estava presente na lista do perfil, adiciona no topo
  if (isUserAdmin && !menuItems.some((item) => item.id === 'admin')) {
    menuItems.unshift({
      id: 'admin' as TabType,
      label: 'Painel de Administração Global',
      icon: Key,
      badge: 'Master',
      description: 'Gestão escolar, matrículas e credenciais',
    });
  }

  const handleItemClick = (id: TabType) => {
    // Bloqueia clique na aba de admin para usuários sem permissão
    if (id === 'admin' && !isUserAdmin) {
      return;
    }
    onSelectTab(id);
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 lg:hidden transition-opacity duration-300"
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`
          fixed top-0 bottom-0 left-0 z-50 lg:static lg:z-auto
          bg-white border-r border-slate-200/90 shadow-sm
          flex flex-col shrink-0
          transition-all duration-300 ease-in-out
          ${
            mobileOpen
              ? 'translate-x-0 w-72'
              : '-translate-x-full lg:translate-x-0'
          }
          ${isCollapsed ? 'lg:w-20' : 'lg:w-72'}
          h-screen lg:h-[calc(100vh-5rem)] lg:sticky lg:top-20 lg:rounded-3xl lg:border lg:border-slate-200/90 lg:shadow-xs lg:overflow-hidden
        `}
      >
        {/* Brand & Collapse Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between min-h-[4rem]">
          {!isCollapsed ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-2xl bg-blue-50 text-blue-600 border border-blue-100 shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm text-slate-900 leading-tight font-['Outfit'] truncate">
                  Plataforma ATIVA
                </h3>
              </div>
            </div>
          ) : (
            <div className="w-full flex justify-center">
              <div className="p-2 rounded-2xl bg-blue-50 text-blue-600 border border-blue-100">
                <GraduationCap className="w-5 h-5" />
              </div>
            </div>
          )}

          {/* Mobile Close Button */}
          <button
            onClick={onCloseMobile}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 lg:hidden cursor-pointer"
            aria-label="Fechar menu"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Desktop Collapse Toggle Button (Inside header) */}
          <button
            onClick={onToggleCollapse}
            className={`
              hidden lg:flex items-center justify-center p-1.5 rounded-xl
              text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer
              ${isCollapsed ? 'hidden' : 'block'}
            `}
            title="Recuar menu lateral"
            aria-label="Recuar menu lateral"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="p-2.5 space-y-1.5 flex-1 overflow-y-auto overflow-x-hidden">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <div key={item.id} className="relative group">
                <button
                  onClick={() => handleItemClick(item.id)}
                  className={`w-full flex items-center ${
                    isCollapsed
                      ? 'justify-center p-3'
                      : 'items-start gap-3 px-3 py-2.5'
                  } rounded-2xl text-left transition duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-blue-50 text-blue-700 font-semibold shadow-xs border border-blue-200'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                  }`}
                  title={isCollapsed ? item.label : undefined}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      isActive ? 'text-blue-600' : 'text-slate-400 group-hover:text-slate-600'
                    }`}
                  />

                  {!isCollapsed && (
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold truncate">
                          {item.label}
                        </span>
                        {item.badge && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-tight shrink-0 ${
                              isActive
                                ? 'bg-blue-200 text-blue-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {item.description}
                      </p>
                    </div>
                  )}
                </button>

                {/* Floating Tooltip in collapsed mode */}
                {isCollapsed && (
                  <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 hidden group-hover:flex flex-col bg-slate-900 text-white text-xs font-bold px-3 py-2 rounded-xl shadow-xl z-50 whitespace-nowrap pointer-events-none animate-in fade-in zoom-in-95 duration-150">
                    <span className="text-white">{item.label}</span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      {item.description}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Footer Toggle Button */}
        <div className="p-3 border-t border-slate-100 bg-slate-50/60">
          {!isCollapsed ? (
            /* Botão Recuar Menu (Expandido) */
            <button
              onClick={onToggleCollapse}
              className="hidden lg:flex w-full items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Recuar Menu</span>
            </button>
          ) : (
            /* Botão Expandir Menu (Recuado) */
            <div className="flex justify-center">
              <button
                onClick={onToggleCollapse}
                className="hidden lg:flex p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                title="Expandir menu lateral"
                aria-label="Expandir menu lateral"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
