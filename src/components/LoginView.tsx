import React, { useState } from 'react';
import {
  Compass,
  ArrowRight,
  Lock,
  AlertCircle,
  Hash,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-react';
import type { User } from '../types/index.ts';
import { ODSBadge } from './ODSBadge.tsx';
import { api } from '../services/api.ts';

interface LoginViewProps {
  usersList?: User[];
  onLoginSuccess: (user: User) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanIdentifier = identifier.trim();
    const cleanPassword = password.trim();

    if (!cleanIdentifier) {
      setErrorMessage('Por favor, informe seu login (@atiiva.com) ou matrícula do aluno.');
      return;
    }

    if (!cleanPassword) {
      setErrorMessage('Por favor, digite seu PIN ou senha de acesso.');
      return;
    }

    setIsLoading(true);

    try {
      const result = await api.login(cleanIdentifier, cleanPassword);
      onLoginSuccess(result.user);
    } catch (err: any) {
      setErrorMessage(
        err.message ||
          'Falha na autenticação. Verifique seu login ou matrícula e o PIN/senha digitado.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Background subtle atmospheric radial glow */}
      <div className="absolute top-0 right-1/4 w-[480px] h-[480px] bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-[480px] h-[480px] bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top Bar */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4 z-10">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/20 shrink-0">
            <Compass className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-extrabold text-2xl tracking-tight text-white font-['Outfit'] leading-none">
              ATIIVA
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Aprendizagem ativa e desenvolvimento potencial
            </p>
          </div>
        </div>

        <ODSBadge />
      </header>

      {/* Main Institutional Login Card */}
      <main className="max-w-md w-full mx-auto my-8 z-10">
        <div className="bg-slate-900/95 backdrop-blur-md rounded-2xl border border-slate-800 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-extrabold text-white font-['Outfit'] tracking-tight">
              Acesso Institucional
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Entre com seu login institucional <span className="font-mono text-slate-300">@atiiva.com</span> ou com a matrícula do aluno.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span className="flex-1 leading-relaxed">{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Campo 1: Login (@atiiva.com) ou Matrícula do Aluno */}
            <div className="space-y-1.5">
              <label
                htmlFor="login-identifier"
                className="block text-xs font-semibold text-slate-200"
              >
                Login (@atiiva.com) ou Matrícula do Aluno
              </label>
              <div className="relative">
                <Hash className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  id="login-identifier"
                  type="text"
                  required
                  autoFocus
                  autoComplete="username"
                  placeholder="nome.sobrenome@atiiva.com ou ATV-2026-XXXX"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full text-sm pl-10 pr-3.5 py-3 min-h-[44px] rounded-xl border border-slate-700 bg-slate-950/90 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium transition"
                />
              </div>
            </div>

            {/* Campo 2: PIN ou Senha */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-200"
                >
                  PIN ou Senha
                </label>
                <span className="text-[11px] text-slate-400">
                  PIN de 4 ou 6 dígitos
                </span>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="Digite seu PIN ou senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full text-sm pl-10 pr-11 py-3 min-h-[44px] rounded-xl border border-slate-700 bg-slate-950/90 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="p-2 text-slate-400 hover:text-slate-200 absolute right-2 top-2 cursor-pointer rounded-lg hover:bg-slate-800 transition"
                  aria-label={showPassword ? 'Ocultar PIN ou senha' : 'Exibir PIN ou senha'}
                  title={showPassword ? 'Ocultar PIN ou senha' : 'Exibir PIN ou senha'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Botão Principal */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-4 min-h-[44px] bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm rounded-xl shadow-lg shadow-blue-600/20 transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>{isLoading ? 'Verificando credenciais...' : 'Entrar'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Aviso discreto de redefinição via Master */}
          <div className="pt-4 border-t border-slate-800 flex items-start gap-2.5 text-xs text-slate-400 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <p>
              Esqueceu seu acesso? Solicite a redefinição ao Administrador Master da ATIIVA.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="text-center text-xs text-slate-500 z-10 py-2">
        Plataforma ATIIVA · Fundamentada em Lev Vygotsky, na BNCC e no ODS 4 da ONU
      </footer>
    </div>
  );
};
