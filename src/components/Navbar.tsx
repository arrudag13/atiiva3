import React, { useState } from 'react';
import {
  Compass,
  ChevronDown,
  LogOut,
  School,
  ShieldCheck,
  GraduationCap,
  Users,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Key,
} from 'lucide-react';
import type { User, UserRole } from '../types/index.ts';
import { ODSBadge } from './ODSBadge.tsx';

interface NavbarProps {
  currentUser: User | null;
  usersList: User[];
  onSwitchUser: (user: User) => void;
  onLogout: () => void;
  onToggleMobileMenu?: () => void;
  onToggleCollapse?: () => void;
  isCollapsed?: boolean;
  onSwitchToAdmin?: () => void;
}

const ROLE_BADGE_CONFIG: Record<
  string,
  { label: string; bg: string; text: string; border: string }
> = {
  ADMIN: {
    label: 'Admin Global',
    bg: 'bg-amber-500/20',
    text: 'text-amber-300',
    border: 'border-amber-500/40',
  },
  admin: {
    label: 'Admin Global',
    bg: 'bg-amber-500/20',
    text: 'text-amber-300',
    border: 'border-amber-500/40',
  },
  DIRETOR: {
    label: 'Diretor Geral',
    bg: 'bg-purple-500/20',
    text: 'text-purple-300',
    border: 'border-purple-500/40',
  },
  director: {
    label: 'Diretor Geral',
    bg: 'bg-purple-500/20',
    text: 'text-purple-300',
    border: 'border-purple-500/40',
  },
  COORDENADOR: {
    label: 'Coordenação Pedagógica',
    bg: 'bg-indigo-500/20',
    text: 'text-indigo-300',
    border: 'border-indigo-500/40',
  },
  coordinator: {
    label: 'Coordenação Pedagógica',
    bg: 'bg-indigo-500/20',
    text: 'text-indigo-300',
    border: 'border-indigo-500/40',
  },
  PROFESSOR: {
    label: 'Professor(a)',
    bg: 'bg-blue-500/20',
    text: 'text-blue-300',
    border: 'border-blue-500/40',
  },
  teacher: {
    label: 'Professor(a)',
    bg: 'bg-blue-500/20',
    text: 'text-blue-300',
    border: 'border-blue-500/40',
  },
  ALUNO: {
    label: 'Estudante',
    bg: 'bg-emerald-500/20',
    text: 'text-emerald-300',
    border: 'border-emerald-500/40',
  },
  student: {
    label: 'Estudante',
    bg: 'bg-emerald-500/20',
    text: 'text-emerald-300',
    border: 'border-emerald-500/40',
  },
};

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  usersList,
  onSwitchUser,
  onLogout,
  onToggleMobileMenu,
  onToggleCollapse,
  isCollapsed = false,
  onSwitchToAdmin,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const roleStyle =
    (currentUser && (ROLE_BADGE_CONFIG[currentUser.role] || ROLE_BADGE_CONFIG[currentUser.role.toUpperCase()])) ||
    ROLE_BADGE_CONFIG.PROFESSOR;

  return (
    <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-40 shadow-sm">
      <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Left Side: Mobile Hamburger / Desktop Collapse + Brand ATIVA */}
        <div className="flex items-center gap-3 sm:gap-4">
          {/* Mobile Hamburger Button */}
          {onToggleMobileMenu && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 lg:hidden cursor-pointer transition"
              aria-label="Abrir menu de navegação"
              title="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}

          {/* Desktop Sidebar Collapse Toggle */}
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden lg:flex p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition"
              title={isCollapsed ? 'Expandir menu lateral' : 'Recuar menu lateral'}
              aria-label={isCollapsed ? 'Expandir menu lateral' : 'Recuar menu lateral'}
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-5 h-5 text-blue-400" />
              ) : (
                <PanelLeftClose className="w-5 h-5" />
              )}
            </button>
          )}

          {/* Brand Logo & Name */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/25 shrink-0">
              <Compass className="w-5 h-5 sm:w-6 sm:h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg sm:text-xl tracking-tight text-white font-['Outfit']">
                  ATIVA
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden md:block">
                Aprendizagem ativa e desenvolvimento potencial
              </p>
            </div>
          </div>

          <div className="hidden xl:block pl-3 border-l border-slate-700">
            <ODSBadge compact />
          </div>
        </div>

        {/* Right Actions: RBAC Role switcher & user profile */}
        <div className="flex items-center gap-2 sm:gap-3">
          {currentUser && currentUser.role?.toUpperCase() !== 'ADMIN' && onSwitchToAdmin && (
            <button
              onClick={onSwitchToAdmin}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 hover:text-amber-200 text-xs font-bold transition cursor-pointer shadow-xs"
              title="Acessar como Administrador Master (luiz@atiiva.com)"
            >
              <Key className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Acessar Admin</span>
            </button>
          )}

          {currentUser && (
            <div className="relative">
              <button
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-750 border border-slate-700 transition text-left cursor-pointer"
                title="Clique para alternar perfil de usuário (RBAC)"
              >
                <img
                  src={
                    currentUser.avatar ||
                    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                  }
                  alt={currentUser.name}
                  className="w-7 h-7 rounded-full object-cover border border-blue-400 shrink-0"
                />
                <div className="hidden sm:block">
                  <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5 leading-tight">
                    <span>{currentUser.name.split(' ')[0]}</span>
                    {currentUser.isExternalGuest ? (
                      <span className="text-[9px] px-1.5 py-0.2 rounded font-medium border bg-amber-500/20 text-amber-300 border-amber-500/40">
                        Professor (Convidado)
                      </span>
                    ) : (
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded font-medium border ${roleStyle.bg} ${roleStyle.text} ${roleStyle.border}`}
                      >
                        {currentUser.role}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate max-w-[120px] lg:max-w-[150px] flex items-center gap-1">
                    <School className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>{currentUser.schoolName || 'Escola ATIVA'}</span>
                  </div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-0.5 sm:ml-1 shrink-0" />
              </button>

              {/* RBAC Profile & Account Details Dropdown */}
              {dropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setDropdownOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl bg-slate-800 border border-slate-700 shadow-xl z-50 p-3 space-y-3">
                    {/* User Account Info Header */}
                    <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-700/80 space-y-2">
                      <div className="flex items-center gap-3">
                        <img
                          src={
                            currentUser.avatar ||
                            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                          }
                          alt={currentUser.name}
                          className="w-10 h-10 rounded-full object-cover shrink-0 border border-blue-400"
                        />
                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs font-bold text-white truncate">
                            {currentUser.name}
                          </h4>
                          <span
                            className={`inline-block text-[9px] uppercase px-1.5 py-0.5 rounded font-bold border ${roleStyle.bg} ${roleStyle.text} ${roleStyle.border} mt-0.5`}
                          >
                            {roleStyle.label}
                          </span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-800 text-[11px] space-y-1 text-slate-300">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Matrícula:</span>
                          <span className="font-mono font-bold text-indigo-300">
                            {currentUser.registration_number || 'S/N'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">E-mail:</span>
                          <span className="truncate max-w-[170px] text-slate-200">
                            {currentUser.email}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Instituição:</span>
                          <span className="truncate max-w-[170px] text-slate-200">
                            {currentUser.schoolName || 'Escola ATIVA'}
                          </span>
                        </div>
                      </div>

                      {currentUser.isExternalGuest && (
                        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-amber-300 text-[11px] leading-relaxed">
                          <strong>Conta Google Convidada:</strong> Visualização com perfil de Professor. Para habilitar criação de atividades e MAPAs, contate o suporte.
                        </div>
                      )}
                    </div>

                    {/* Quick switch to Admin for non-admins */}
                    {currentUser.role?.toUpperCase() !== 'ADMIN' && onSwitchToAdmin && (
                      <div className="pt-1">
                        <button
                          onClick={() => {
                            onSwitchToAdmin();
                            setDropdownOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-left transition cursor-pointer text-amber-300 hover:text-amber-200 shadow-xs"
                        >
                          <div className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black text-xs shrink-0 shadow-sm">
                            <Key className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-black text-amber-300">
                              Alternar para Admin Master
                            </div>
                            <div className="text-[10px] text-slate-300 mt-0.5">
                              luiz@atiiva.com • Senha: 123
                            </div>
                          </div>
                        </button>
                      </div>
                    )}

                    {/* Perspective simulator */}
                    <div className="space-y-1.5 pt-1">
                      <div className="px-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                          {currentUser.role?.toUpperCase() === 'ADMIN'
                            ? 'Modo Auditoria Global (Admin Master)'
                            : 'Alternar Usuário Cadastrado'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Selecione para navegar com outro perfil:
                        </p>
                      </div>

                      <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                        {usersList
                          .filter((u) => u.id !== currentUser.id)
                          .map((u) => {
                            const uBadge =
                              ROLE_BADGE_CONFIG[u.role] ||
                              ROLE_BADGE_CONFIG[u.role?.toUpperCase()] ||
                              ROLE_BADGE_CONFIG.PROFESSOR;
                            const isUserAdmin = u.role?.toUpperCase() === 'ADMIN' || u.email?.toLowerCase() === 'luiz@atiiva.com';
                            return (
                              <button
                                key={u.id}
                                onClick={() => {
                                  onSwitchUser(u);
                                  setDropdownOpen(false);
                                }}
                                className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-left transition cursor-pointer ${
                                  isUserAdmin
                                    ? 'bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-200'
                                    : 'hover:bg-slate-750 text-slate-300 hover:text-white'
                                }`}
                              >
                                <img
                                  src={
                                    u.avatar ||
                                    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                                  }
                                  alt={u.name}
                                  className="w-6 h-6 rounded-full object-cover shrink-0 border border-slate-600"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="text-[11px] font-semibold truncate flex items-center justify-between">
                                    <span>{u.name}</span>
                                    <span
                                      className={`text-[8px] uppercase px-1 py-0.2 rounded font-bold border ${uBadge.bg} ${uBadge.text} ${uBadge.border}`}
                                    >
                                      {u.role}
                                    </span>
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                      </div>
                    </div>

                    {/* Sair da Sessão */}
                    <div className="pt-2 border-t border-slate-700/80">
                      <button
                        onClick={() => {
                          setDropdownOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-rose-300 hover:text-rose-100 hover:bg-rose-500/20 rounded-xl transition cursor-pointer border border-rose-500/30"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sair da Sessão (Logout)</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Direct Logout Button */}
          <button
            onClick={onLogout}
            className="p-2 rounded-xl text-slate-400 hover:text-rose-300 hover:bg-slate-800 transition border border-transparent hover:border-slate-700 cursor-pointer"
            title="Encerrar sessão"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
