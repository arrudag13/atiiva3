import React, { useEffect, useState } from 'react';
import {
  Compass,
  ChevronDown,
  LogOut,
  School,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import type { User } from '../types/index.ts';
import { hasAdminAccess } from '../types/index.ts';
import { ODSBadge } from './ODSBadge.tsx';

interface NavbarProps {
  currentUser: User | null;
  usersList: User[];
  onSwitchUser: (user: User) => void;
  onLogout: () => void;
  onToggleMobileMenu?: () => void;
  onToggleCollapse?: () => void;
  isCollapsed?: boolean;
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

const AvatarChip: React.FC<{
  src?: string;
  name: string;
  sizeClass: string;
  borderClass?: string;
}> = ({ src, name, sizeClass, borderClass = 'border-slate-600' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = (name || 'AT')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  if (!src || imgFailed) {
    return (
      <div
        aria-hidden="true"
        className={`${sizeClass} rounded-full bg-blue-600/30 text-blue-100 border ${borderClass} flex items-center justify-center font-bold text-[10px] shrink-0`}
      >
        {initials || 'AT'}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${sizeClass} rounded-full object-cover border ${borderClass} shrink-0`}
    />
  );
};

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  usersList,
  onSwitchUser,
  onLogout,
  onToggleMobileMenu,
  onToggleCollapse,
  isCollapsed = false,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dropdownOpen]);

  const roleStyle =
    (currentUser && (ROLE_BADGE_CONFIG[currentUser.role] || ROLE_BADGE_CONFIG[currentUser.role.toUpperCase()])) ||
    ROLE_BADGE_CONFIG.PROFESSOR;

  return (
    <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-40 shadow-xs">
      <div className="w-full px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
        {/* Left Side: Mobile Hamburger / Desktop Collapse + Brand ATIVA */}
        <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
          {onToggleMobileMenu && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              className="p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 lg:hidden cursor-pointer transition"
              aria-label="Abrir menu de navegação"
              title="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}

          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden lg:flex p-2 min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition"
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
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="font-extrabold text-lg tracking-tight text-white font-['Outfit'] whitespace-nowrap block leading-none">
                ATIVA
              </span>
              <p className="text-[11px] text-slate-400 hidden md:block mt-0.5 whitespace-nowrap">
                Aprendizagem ativa e desenvolvimento potencial
              </p>
            </div>
          </div>

          <div className="hidden xl:block pl-3 border-l border-slate-700">
            <ODSBadge compact />
          </div>
        </div>

        {/* Right Actions: RBAC Role switcher & user profile */}
        <div className="flex items-center gap-2 shrink-0">
          {currentUser && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setDropdownOpen(!dropdownOpen)}
                aria-expanded={dropdownOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3 py-1.5 min-h-[44px] sm:min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700/80 border border-slate-700 transition text-left cursor-pointer"
                title="Alternar perfil ou ver dados da conta"
              >
                <AvatarChip
                  src={currentUser.avatar}
                  name={currentUser.name}
                  sizeClass="w-7 h-7"
                  borderClass="border-blue-400"
                />
                <div className="hidden sm:block">
                  <div className="text-xs font-semibold text-slate-100 flex items-center gap-1.5 leading-tight whitespace-nowrap">
                    <span>{currentUser.name.split(' ')[0]}</span>
                    <span className="text-slate-500" aria-hidden="true">·</span>
                    <span className={`text-[11px] font-medium ${roleStyle.text}`}>
                      {currentUser.isExternalGuest ? 'Convidado' : roleStyle.label}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate max-w-[140px] lg:max-w-[170px] flex items-center gap-1">
                    <School className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">{currentUser.schoolName || 'Escola ATIVA'}</span>
                  </div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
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
                        <AvatarChip
                          src={currentUser.avatar}
                          name={currentUser.name}
                          sizeClass="w-10 h-10"
                          borderClass="border-blue-400"
                        />
                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs font-bold text-white truncate">
                            {currentUser.name}
                          </h4>
                          <p className={`text-[11px] font-medium mt-0.5 ${roleStyle.text}`}>
                            {roleStyle.label}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-800 text-[11px] space-y-1 text-slate-300">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Matrícula</span>
                          <span className="font-mono font-semibold text-indigo-300 tabular-nums">
                            {currentUser.registration_number || 'S/N'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">E-mail</span>
                          <span className="truncate max-w-[170px] text-slate-200">
                            {currentUser.email}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Instituição</span>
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

                    {/* Perspective simulator */}
                    <div className="space-y-1.5 pt-1">
                      <div className="px-1">
                        <p className="text-[11px] font-semibold text-amber-300">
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
                          .filter((u) => {
                            if (u.id === currentUser.id) return false;
                            if (!hasAdminAccess(currentUser) && hasAdminAccess(u)) {
                              return false;
                            }
                            return true;
                          })
                          .map((u) => {
                            const uBadge =
                              ROLE_BADGE_CONFIG[u.role] ||
                              ROLE_BADGE_CONFIG[u.role?.toUpperCase()] ||
                              ROLE_BADGE_CONFIG.PROFESSOR;
                            const isUserAdmin = hasAdminAccess(u);
                            return (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => {
                                  onSwitchUser(u);
                                  setDropdownOpen(false);
                                }}
                                className={`w-full flex items-center gap-2.5 px-2.5 py-2 min-h-[40px] rounded-xl text-left transition cursor-pointer ${
                                  isUserAdmin
                                    ? 'bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-200'
                                    : 'hover:bg-slate-700/70 text-slate-300 hover:text-white'
                                }`}
                              >
                                <AvatarChip
                                  src={u.avatar}
                                  name={u.name}
                                  sizeClass="w-6 h-6"
                                  borderClass="border-slate-600"
                                />
                                <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                                  <span className="text-xs font-medium truncate">{u.name}</span>
                                  <span className={`text-[10px] font-semibold shrink-0 ${uBadge.text}`}>
                                    {u.role}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                      </div>
                    </div>

                    {/* Sair da Sessão */}
                    <div className="pt-2 border-t border-slate-700/80">
                      <button
                        type="button"
                        onClick={() => {
                          setDropdownOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2.5 min-h-[40px] text-xs font-semibold text-rose-300 hover:text-rose-100 hover:bg-rose-500/20 rounded-xl transition cursor-pointer border border-rose-500/30"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sair da Sessão</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Direct Logout Button */}
          <button
            type="button"
            onClick={onLogout}
            className="p-2.5 min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-300 hover:bg-slate-800 transition border border-transparent hover:border-slate-700 cursor-pointer"
            title="Encerrar sessão"
            aria-label="Encerrar sessão"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
