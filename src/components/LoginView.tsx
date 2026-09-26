import React, { useState } from 'react';
import {
  Compass,
  ArrowRight,
  ShieldCheck,
  Lock,
  Mail,
  AlertCircle,
  Hash,
  Eye,
  EyeOff,
  CheckCircle2,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  X,
  UserCheck,
  Key,
} from 'lucide-react';
import type { User } from '../types/index.ts';
import { ODSBadge } from './ODSBadge.tsx';
import { api } from '../services/api.ts';
import { authenticateWithRealGoogle } from '../services/firebaseAuth.ts';

interface LoginViewProps {
  usersList: User[];
  onLoginSuccess: (user: User) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ usersList, onLoginSuccess }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Google Sign-In Real Authentication State
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  // Collapsible demo credentials helper
  const [showDemoCredentials, setShowDemoCredentials] = useState(false);

  // Standard login via Email or Registration Number + Password
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanIdentifier = identifier.trim();
    const cleanPassword = password.trim();

    if (!cleanIdentifier) {
      setErrorMessage('Por favor, informe seu e-mail cadastrado ou número de matrícula.');
      return;
    }

    if (!cleanPassword) {
      setErrorMessage('Por favor, digite sua senha de acesso.');
      return;
    }

    setIsLoading(true);

    try {
      // Authenticate via API - NO role parameter is passed!
      // The backend/API identifies the user strictly by identifier and verifies password.
      const result = await api.login(cleanIdentifier, cleanPassword);
      onLoginSuccess(result.user);
    } catch (err: any) {
      setErrorMessage(
        err.message ||
          'Falha na autenticação. Verifique seu e-mail/matrícula e senha digitados.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Google Real Login Handler - Strictly authentic Google accounts
  const handleRealGoogleLogin = async () => {
    setErrorMessage(null);
    setGoogleError(null);
    setIsGoogleLoading(true);

    try {
      // 1. Authenticate with official Google popup via Firebase Auth (ensures true, authentic Google account)
      const googleUser = await authenticateWithRealGoogle();

      // 2. Authorize verified account on platform backend
      const result = await api.loginWithGoogle(
        googleUser.email,
        googleUser.displayName || undefined,
        googleUser.photoURL || undefined,
        googleUser.idToken
      );

      onLoginSuccess(result.user);
    } catch (err: any) {
      setGoogleError(
        err.message ||
          'Falha na autenticação com a conta Google. Apenas contas reais e autênticas são permitidas.'
      );
    } finally {
      setIsGoogleLoading(false);
    }
  };

  // Quick 1-click Admin Login for luiz@atiiva.com
  const handleQuickAdminLogin = async () => {
    setErrorMessage(null);
    setIsLoading(true);
    setIdentifier('luiz@atiiva.com');
    setPassword('123');
    try {
      const result = await api.login('luiz@atiiva.com', '123');
      onLoginSuccess(result.user);
    } catch (err: any) {
      setErrorMessage(err.message || 'Erro ao autenticar como Administrador Master.');
    } finally {
      setIsLoading(false);
    }
  };

  // Helper to fill credentials for testing without bypassing authentication
  const handlePreFill = (emailOrReg: string, pass: string) => {
    setIdentifier(emailOrReg);
    setPassword(pass);
    setErrorMessage(null);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-hidden font-['Inter',sans-serif]">
      {/* Dynamic Background subtle glows */}
      <div className="absolute top-0 right-1/4 w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-[500px] h-[500px] bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top Bar with Brand & ODS Badge */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between z-10">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/25 shrink-0">
            <Compass className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h1 className="font-black text-2xl tracking-tight text-white font-['Outfit']">
              ATIVA
            </h1>
            <p className="text-xs text-slate-400">
              Aprendizagem ativa e desenvolvimento potencial
            </p>
          </div>
        </div>

        <ODSBadge />
      </header>

      {/* Main Container Card */}
      <main className="max-w-md w-full mx-auto my-6 z-10">
        <div className="bg-slate-900/90 backdrop-blur-md rounded-3xl border border-slate-800 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-1.5">
            <h2 className="text-2xl font-black text-white font-['Outfit']">
              Acessar Plataforma
            </h2>
            <p className="text-xs text-slate-400">
              Identificação automática por E-mail Institucional ou Matrícula
            </p>
          </div>

          {/* Feedback error alert */}
          {errorMessage && (
            <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium flex items-start gap-3 animate-fadeIn">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">
                <span>{errorMessage}</span>
              </div>
            </div>
          )}

          {/* Atalho Rápido para o Administrador Global Master */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/20 via-blue-500/10 to-transparent border-2 border-amber-400/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs shadow-md">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-black text-amber-300 block text-xs font-['Outfit']">
                  Administrador Master (Único ADMIN)
                </span>
                <span className="text-[9px] uppercase font-black px-1.5 py-0.5 rounded bg-amber-500/30 text-amber-200 border border-amber-400/50">
                  Painel Admin
                </span>
              </div>
              <span className="text-[11px] text-slate-200 block mt-1">
                E-mail: <strong className="text-white">luiz@atiiva.com</strong> • Senha: <strong className="text-amber-300">123</strong>
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Faça login para visualizar a Aba de Admin e cadastrar outros usuários na plataforma.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => handlePreFill('luiz@atiiva.com', '123')}
                className="flex-1 sm:flex-initial px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[11px] border border-slate-600 transition cursor-pointer"
              >
                Preencher
              </button>
              <button
                type="button"
                onClick={handleQuickAdminLogin}
                disabled={isLoading}
                className="flex-1 sm:flex-initial px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-md transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Key className="w-3.5 h-3.5" />
                <span>Entrar como ADMIN</span>
              </button>
            </div>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Input E-mail or Matrícula */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-300">
                E-mail Institucional ou Matrícula
              </label>
              <div className="relative">
                <Hash className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="aluno@escola.gov.br ou ATV-2026-XXXX"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full text-xs pl-10 pr-3.5 py-3 rounded-xl border border-slate-700 bg-slate-950/80 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium transition"
                />
              </div>
              <p className="text-[11px] text-slate-400">
                O sistema localiza sua conta automaticamente sem necessidade de selecionar cargo.
              </p>
            </div>

            {/* Input Senha */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-300">
                  Senha de Acesso
                </label>
                <span className="text-[11px] text-slate-400">
                  Senha cadastrada ou provisória
                </span>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Digite sua senha de acesso"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full text-xs pl-10 pr-10 py-3 rounded-xl border border-slate-700 bg-slate-950/80 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="p-1.5 text-slate-400 hover:text-slate-200 absolute right-2.5 top-2.5 cursor-pointer rounded-lg hover:bg-slate-800 transition"
                  title={showPassword ? 'Ocultar senha' : 'Exibir senha'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Botão de Entrada Principal */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/20 transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>{isLoading ? 'Verificando credenciais...' : 'Entrar no Sistema'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Divisor "ou acesse com" */}
          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-slate-800" />
            <span className="shrink mx-3 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              ou acesse com
            </span>
            <div className="flex-grow border-t border-slate-800" />
          </div>

          {/* Botão de Login com o Google (Autêntico e Verificado) */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleRealGoogleLogin}
              disabled={isGoogleLoading || isLoading}
              className="w-full py-3.5 px-4 bg-slate-800 hover:bg-slate-750 text-white font-bold text-xs rounded-xl border border-slate-700 hover:border-slate-600 transition cursor-pointer flex items-center justify-center gap-3 shadow-md disabled:opacity-50"
            >
              {isGoogleLoading ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin shrink-0" />
                  <span>Conectando com o Google...</span>
                </div>
              ) : (
                <>
                  {/* Ícone Oficial Multicolorido do Google */}
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Continuar com o Google (Conta Autêntica)</span>
                </>
              )}
            </button>

            {googleError && (
              <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium flex items-start gap-2.5 animate-fadeIn">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{googleError}</span>
              </div>
            )}

            {/* Aviso de Autenticação Segura */}
            <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-300 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5 leading-relaxed">
                <p className="font-bold text-slate-200">
                  Autenticação Oficial Google:
                </p>
                <p className="text-[10px] text-slate-400">
                  Apenas contas Google <strong>verdadeiras e autênticas</strong> são aceitas. Contas institucionais cadastradas entram diretamente no respectivo perfil; usuários externos válidos entram como Professor Convidado.
                </p>
              </div>
            </div>
          </div>

          {/* Painel expansível com credenciais de demonstração */}
          <div className="pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => setShowDemoCredentials(!showDemoCredentials)}
              className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 font-medium py-1 transition cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                <span>Credenciais de Demonstração Rápidas</span>
              </span>
              {showDemoCredentials ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {showDemoCredentials && (
              <div className="mt-3 space-y-2 max-h-56 overflow-y-auto pr-1 animate-fadeIn">
                <p className="text-[10px] text-slate-400">
                  Clique em "Preencher" para carregar no formulário e autenticar pelo fluxo real:
                </p>

                {[...usersList]
                  .sort((a, b) => (a.role === 'ADMIN' ? -1 : b.role === 'ADMIN' ? 1 : 0))
                  .slice(0, 6)
                  .map((u) => {
                  const pass = u.temporaryPassword || '123456';
                  return (
                    <div
                      key={u.id}
                      className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-bold text-slate-200 truncate">
                          <span>{u.name}</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 uppercase">
                            {u.role}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {u.email} • Matrícula: {u.registration_number || 'S/N'}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handlePreFill(u.email, pass)}
                        className="px-2 py-1 rounded-lg bg-blue-600/20 text-blue-300 hover:bg-blue-600 hover:text-white text-[10px] font-bold transition cursor-pointer shrink-0"
                      >
                        Preencher
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="text-center text-xs text-slate-400 z-10 py-2">
        Plataforma ATIVA • Fundamentada em Lev Vygotsky, na BNCC e no ODS 4 da ONU
      </footer>
    </div>
  );
};
