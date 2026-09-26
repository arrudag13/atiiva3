import React, { useState } from 'react';
import { ShieldAlert, Mail, Copy, Check, X, ExternalLink, MessageCircle } from 'lucide-react';

interface GuestRestrictedModalProps {
  isOpen: boolean;
  onClose: () => void;
  actionTitle?: string;
  customMessage?: string;
  userEmail?: string;
}

export const GuestRestrictedModal: React.FC<GuestRestrictedModalProps> = ({
  isOpen,
  onClose,
  actionTitle = 'Ação Restrita',
  customMessage = 'Você não consegue fazer isso com sua conta, entre em contato com o suporte pra mudar o status da sua conta.',
  userEmail,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const supportEmail = 'suporte@ativa.edu.br';

  const handleCopy = () => {
    navigator.clipboard.writeText(supportEmail);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const mailtoUrl = `mailto:${supportEmail}?subject=${encodeURIComponent(
    'Solicitação de Alteração de Status de Conta - ATIVA'
  )}&body=${encodeURIComponent(
    `Olá, Equipe de Suporte da Plataforma ATIVA,\n\nSolicito a alteração do status da minha conta de Professor Visitante para conta com permissão de criação de atividades e avaliações MAPA.\n\nMeu e-mail Google: ${userEmail || 'Minha conta Google'}\n\nAtenciosamente,`
  )}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 sm:p-7 space-y-6 animate-scaleIn">
        {/* Header with Icon */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0 border border-amber-200 shadow-xs">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                Acesso de Visitante Externo
              </span>
              <h3 className="text-lg font-extrabold text-slate-900 font-['Outfit'] mt-1">
                {actionTitle}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            title="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* User Prompt Message Banner */}
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200/80 space-y-2">
          <p className="text-sm font-bold text-amber-900 leading-snug">
            {customMessage}
          </p>
          <p className="text-xs text-amber-800/80 leading-relaxed">
            Sua conta Google está autenticada em <strong>Modo Convidado de Demonstração (Nível Professor)</strong>. Você possui acesso total para visualizar turmas, estudantes, portfólios, matrizes e metodologias, mas a criação e gravação de novos MAPAs e atividades é restrita a educadores autorizados.
          </p>
        </div>

        {/* Support Contact Box */}
        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Mail className="w-4 h-4 text-indigo-600" />
              <span>Central de Suporte e Ativação:</span>
            </div>
            <span className="text-[10px] font-mono bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded font-bold">
              suporte@ativa.edu.br
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
            <a
              href={mailtoUrl}
              className="w-full sm:flex-1 py-2.5 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-xs cursor-pointer text-center"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Enviar E-mail ao Suporte</span>
            </a>

            <button
              type="button"
              onClick={handleCopy}
              className="w-full sm:w-auto py-2.5 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">E-mail Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Copiar E-mail</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Close Button */}
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer shadow-sm"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
