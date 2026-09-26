import React from 'react';
import { Compass, BookOpen, Heart, ShieldCheck } from 'lucide-react';
import { ODSBadge } from './ODSBadge.tsx';

export const Footer: React.FC = () => {
  return (
    <footer className="w-full bg-slate-900 text-slate-400 border-t border-slate-800 mt-12 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
        {/* Brand & Mission */}
        <div className="flex items-center gap-3 text-center md:text-left">
          <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 justify-center md:justify-start">
              <span className="font-extrabold text-sm text-white font-['Outfit']">
                ATIVA
              </span>
              <span className="text-[10px] text-slate-400">•</span>
              <span className="text-xs text-slate-300 font-medium">
                Aprendizagem ativa e desenvolvimento potencial
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Metodologia fundamentada na Teoria Histórico-Cultural de Lev Vygotsky e na BNCC.
            </p>
          </div>
        </div>

        {/* Center: ODS 4 Badge */}
        <div className="flex items-center gap-3">
          <ODSBadge compact />
          <span className="text-xs text-slate-400 font-medium hidden sm:inline">
            Compromisso com o ODS 4 da ONU (Educação de Qualidade e Equidade)
          </span>
        </div>

        {/* Right: Copyright & Version */}
        <div className="text-center md:text-right text-[11px] text-slate-500 space-y-0.5">
          <p>© 2026 Plataforma ATIVA • Todos os direitos reservados.</p>
          <p className="text-slate-600">
            Ambiente de Produção Escolar • Versão 2.0
          </p>
        </div>
      </div>
    </footer>
  );
};
