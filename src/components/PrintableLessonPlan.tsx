import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Calendar,
  Clock,
  Compass,
  Printer,
  Users,
  X,
} from 'lucide-react';
import type { ExecutionStep, LessonMomentActivity, MediaResourceItem } from '../types/index.ts';
import { extractNormalizedMediaResources } from './ActivityMediaBar.tsx';

export interface PrintableLessonPlanData {
  title: string;
  date?: string;
  class_name: string;
  teacher_name?: string;
  total_duration_minutes: number;
  primary_track: string;
  target_skills?: string[];
  target_student_names?: string[];
  general_notes?: string;
  moments: {
    moment1?: LessonMomentActivity | null;
    moment2?: LessonMomentActivity | null;
    moment3?: LessonMomentActivity | null;
    moment4?: LessonMomentActivity | null;
  };
}

interface PrintableLessonPlanProps {
  isOpen: boolean;
  onClose: () => void;
  plan: PrintableLessonPlanData | null;
}

function formatDateBR(dateStr?: string): string {
  if (!dateStr) return new Date().toLocaleDateString('pt-BR');
  if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    const [y, m, d] = dateStr.slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  }
  return dateStr;
}

function formatMaterialsText(materials: unknown): string {
  if (!materials) return '';
  if (Array.isArray(materials)) {
    return materials
      .map((m) => String(m || '').trim())
      .filter(Boolean)
      .join(', ');
  }
  return String(materials).trim();
}

function formatStepHeading(step: ExecutionStep, fallbackNumber: number): string {
  const num = step.stepNumber || fallbackNumber;
  const rawTitle = String(step.title || '').trim();
  if (!rawTitle || /^etapa\s+\d+$/i.test(rawTitle)) {
    return `Etapa ${num}`;
  }
  if (/^etapa\s+\d+\b/i.test(rawTitle)) {
    return rawTitle;
  }
  return `Etapa ${num} — ${rawTitle}`;
}

function resolveExecutionSteps(moment?: LessonMomentActivity | null): ExecutionStep[] {
  if (!moment) return [];
  if (Array.isArray(moment.execution_steps) && moment.execution_steps.length > 0) {
    return moment.execution_steps.filter((st) => st && String(st.instruction || '').trim().length > 0);
  }
  if (Array.isArray(moment.step_by_step) && moment.step_by_step.length > 0) {
    return moment.step_by_step
      .map((raw, idx) => {
        const clean = String(raw || '').trim();
        if (!clean) return null;
        return {
          stepNumber: idx + 1,
          title: `Etapa ${idx + 1}`,
          instruction: clean,
        } as ExecutionStep;
      })
      .filter((x): x is ExecutionStep => Boolean(x));
  }
  const desc = String(moment.description || '').trim();
  if (desc && desc !== 'Atividade não selecionada.') {
    const sentences = desc
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const intro =
      sentences.length > 1
        ? sentences[0]
        : `Apresentar a proposta "${moment.activity_name || 'da atividade'}", ativar conhecimentos prévios dos estudantes e combinar os objetivos da etapa.`;
    const practice =
      sentences.length > 1
        ? sentences.slice(1).join(' ')
        : desc;
    return [
      {
        stepNumber: 1,
        title: 'Etapa 1 — Mediação e Contextualização',
        instruction: intro,
      },
      {
        stepNumber: 2,
        title: 'Etapa 2 — Execução Prática',
        instruction: practice,
      },
    ];
  }
  return [];
}

function resolvePrintMediaLinks(moment?: LessonMomentActivity | null): MediaResourceItem[] {
  if (!moment) return [];
  const materialsStr = formatMaterialsText(moment.materials);
  return extractNormalizedMediaResources(moment.media_resources, undefined, [
    moment.description,
    materialsStr,
    ...(moment.step_by_step || []),
    ...(moment.execution_steps || []).map((s) => `${s.title} ${s.instruction}`),
  ]);
}


const PrintableLessonPlanDocument: React.FC<{ plan: PrintableLessonPlanData }> = ({ plan }) => {
  const momentConfigs: Array<{
    num: 1 | 2 | 3 | 4;
    fallbackName: string;
    data?: LessonMomentActivity | null;
  }> = [
    {
      num: 1,
      fallbackName: 'Momento 1: Acolhimento e Recepção',
      data: plan.moments?.moment1,
    },
    {
      num: 2,
      fallbackName: 'Momento 2: Habilidades para a Vida & Socioemocional',
      data: plan.moments?.moment2,
    },
    {
      num: 3,
      fallbackName: 'Momento 3: Laboratório Prático ZDP',
      data: plan.moments?.moment3,
    },
    {
      num: 4,
      fallbackName: 'Momento 4: Revisão e Sistematização Coletiva',
      data: plan.moments?.moment4,
    },
  ];

  const studentsList = (plan.target_student_names || []).filter(Boolean);
  const skillsList = (plan.target_skills || []).filter(Boolean);

  return (
    <article className="max-w-[21cm] mx-auto bg-white text-slate-900 space-y-5 font-['Inter',sans-serif]">
      {/* Cabeçalho Institucional (Sub-bloco indivisível) */}
      <header className="border-b-2 border-slate-900 pb-4 space-y-3 printable-avoid-break">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-[10px] font-black uppercase tracking-wider text-slate-600">
              ATIVA · Planejamento Pedagógico ZDP · BNCC &amp; ODS 4
            </div>
            <h1 className="text-xl font-black text-slate-950 font-['Outfit'] leading-tight">
              {plan.title || 'Plano de Aula Estruturado (4 Momentos)'}
            </h1>
          </div>

          <div className="text-xs text-slate-700 sm:text-right sm:border-l sm:border-slate-300 sm:pl-4 space-y-0.5 shrink-0">
            <div className="font-bold text-slate-900 tabular-nums">
              Data: {formatDateBR(plan.date)}
            </div>
            <div className="font-bold text-slate-900 tabular-nums">
              Duração Total: {plan.total_duration_minutes} min (Máx. 90 min)
            </div>
          </div>
        </div>

        {/* Grade de Metadados da Aula */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Turma
            </span>
            <strong className="text-slate-900">{plan.class_name || 'Não informada'}</strong>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Educador(a)
            </span>
            <strong className="text-slate-900">{plan.teacher_name || 'Equipe Docente'}</strong>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Trilha Principal
            </span>
            <strong className="text-slate-900">{plan.primary_track}</strong>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Competências ZDP
            </span>
            <strong className="text-slate-900">
              {skillsList.length > 0 ? skillsList.join(', ') : 'Competências da trilha'}
            </strong>
          </div>
        </div>

        {/* Estudantes-Alvo */}
        <div className="text-xs bg-white border border-slate-300 rounded-xl p-3">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
            Estudantes-Alvo da Mediação ({studentsList.length > 0 ? studentsList.length : 'Turma completa'})
          </span>
          <p className="text-slate-900 font-medium leading-relaxed">
            {studentsList.length > 0
              ? studentsList.join(' · ')
              : 'Toda a turma selecionada para mediação coletiva e em pequenos grupos.'}
          </p>
        </div>
      </header>

      {/* Fluxo Contínuo dos 4 Macro-Momentos da Aula (sem break-inside no container externo) */}
      <div className="space-y-5">
        {momentConfigs.map(({ num, fallbackName, data }) => {
          const steps = resolveExecutionSteps(data);
          const materialsText = formatMaterialsText(data?.materials);
          const mediaLinks = resolvePrintMediaLinks(data);
          const rawDescription = String(data?.description || '').trim();
          const hasOnlyPlaceholderDesc =
            !rawDescription || rawDescription === 'Atividade não selecionada.';

          return (
            <section
              key={num}
              className="border border-slate-300 rounded-xl p-4 space-y-3 bg-white"
            >
              {/* Sub-bloco 1: Cabeçalho do Momento */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-2.5 printable-avoid-break">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-black tabular-nums shrink-0">
                      {num}
                    </span>
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                      {data?.moment_name || fallbackName}
                    </span>
                    {data?.skill_code && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded border border-slate-300 bg-slate-50 text-slate-800">
                        Competência: {data.skill_code}
                      </span>
                    )}
                  </div>
                  <h2 className="text-sm font-black text-slate-950 font-['Outfit'] pt-1">
                    {data?.activity_name || 'Atividade não definida'}
                  </h2>
                </div>

                <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 text-slate-900 tabular-nums shrink-0">
                  {data?.duration_minutes ?? 0} min
                </span>
              </div>

              {/* Sub-bloco 2: Objetivo / Resumo Pedagógico */}
              {!hasOnlyPlaceholderDesc && (
                <div className="text-xs text-slate-800 leading-relaxed whitespace-pre-line printable-avoid-break">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-0.5">
                    Objetivo &amp; Resumo da Proposta
                  </span>
                  {rawDescription}
                </div>
              )}

              {/* Sub-bloco 3: Etapas de Execução da Atividade (cada etapa com printable-avoid-break individual) */}
              {steps.length > 0 && (
                <div className="space-y-2 pt-1">
                  <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-600 printable-avoid-break">
                    Etapas de Execução da Atividade
                  </h3>
                  <ol className="space-y-2">
                    {steps.map((step, sIdx) => (
                      <li
                        key={sIdx}
                        className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs text-slate-800 leading-relaxed printable-avoid-break"
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <strong className="text-slate-950 font-bold">
                            {formatStepHeading(step, sIdx + 1)}
                          </strong>
                          {typeof step.durationMinutes === 'number' && step.durationMinutes > 0 && (
                            <span className="text-[10px] font-bold text-slate-600 tabular-nums shrink-0">
                              {step.durationMinutes} min
                            </span>
                          )}
                        </div>
                        <p className="whitespace-pre-line">{step.instruction}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Sub-bloco 4: Materiais e Referências de Mídia (texto limpo, sem botões interativos) */}
              {(materialsText || mediaLinks.length > 0) && (
                <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-800 space-y-1.5 printable-avoid-break">
                  {materialsText && (
                    <div>
                      <strong className="text-slate-950">Materiais de Apoio: </strong>
                      <span>{materialsText}</span>
                    </div>
                  )}
                  {mediaLinks.length > 0 && (
                    <div className="pt-1 border-t border-slate-200 space-y-0.5">
                      <strong className="text-[10px] uppercase tracking-wider text-slate-600 block">
                        Referências Digitais / Anexos:
                      </strong>
                      <ul className="space-y-0.5 text-[11px] text-slate-700 break-all">
                        {mediaLinks.map((m, mIdx) => (
                          <li key={`${m.url}-${mIdx}`}>
                            <span className="font-semibold text-slate-900">
                              [{m.type === 'youtube' ? 'Vídeo YouTube' : m.type === 'drive' ? 'Google Drive' : 'Link'}] {m.label}:
                            </span>{' '}
                            <span>{m.url}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Sub-bloco 5: Diferenciação ZDP (Apoio & Desafio) */}
              {(data?.scaffolding || data?.challenge) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {data?.scaffolding && (
                    <div className="p-2.5 rounded-lg border border-slate-300 bg-white printable-avoid-break">
                      <strong className="text-[10px] uppercase tracking-wider text-slate-700 block mb-0.5">
                        Apoio (ZDP Proximal)
                      </strong>
                      <p className="text-slate-800 leading-relaxed">{data.scaffolding}</p>
                    </div>
                  )}
                  {data?.challenge && (
                    <div className="p-2.5 rounded-lg border border-slate-300 bg-white printable-avoid-break">
                      <strong className="text-[10px] uppercase tracking-wider text-slate-700 block mb-0.5">
                        Desafio (Extensão Cognitiva)
                      </strong>
                      <p className="text-slate-800 leading-relaxed">{data.challenge}</p>
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Observações Gerais do Educador */}
      {plan.general_notes && plan.general_notes.trim().length > 0 && (
        <section className="p-3.5 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-800 printable-avoid-break">
          <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
            Observações Gerais e Registros de Mediação
          </h3>
          <p className="leading-relaxed whitespace-pre-line">{plan.general_notes}</p>
        </section>
      )}

      {/* Rodapé Institucional da Ficha */}
      <footer className="printable-sheet-footer pt-3 border-t border-slate-300 flex items-center justify-between text-[10px] text-slate-500 printable-avoid-break">
        <span>Plataforma Educacional ATIVA · Cronograma Pedagógico Multi-Página</span>
        <span>Impresso em {new Date().toLocaleDateString('pt-BR')}</span>
      </footer>
    </article>
  );
};

export const PrintableLessonPlan: React.FC<PrintableLessonPlanProps> = ({
  isOpen,
  onClose,
  plan,
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  if (!isOpen || !plan) return null;

  const openCleanPrintWindow = (): boolean => {
    const sheetEl = sheetRef.current;
    if (!sheetEl || typeof window === 'undefined') return false;

    const popup = window.open('', '_blank', 'width=900,height=1000');
    if (!popup) {
      setPrintNotice(
        'O navegador bloqueou a abertura da janela de impressão. Permita pop-ups para este site e clique novamente em "Imprimir plano de aula".'
      );
      return false;
    }

    try {
      const targetDoc = popup.document;
      const rootEl = targetDoc.documentElement;
      rootEl.setAttribute('lang', 'pt-BR');

      const head = targetDoc.head;
      head.textContent = '';

      const metaCharset = targetDoc.createElement('meta');
      metaCharset.setAttribute('charset', 'UTF-8');
      head.appendChild(metaCharset);

      const titleEl = targetDoc.createElement('title');
      titleEl.textContent = plan.title || 'Plano de Aula A4 — ATIVA';
      head.appendChild(titleEl);

      // Copia folhas de estilo e estilos compilados do app usando DOM cloning seguro
      const styleNodes = document.querySelectorAll('link[rel="stylesheet"], style');
      styleNodes.forEach((node) => {
        if (node.tagName === 'LINK') {
          const link = targetDoc.createElement('link');
          link.rel = 'stylesheet';
          link.href = (node as HTMLLinkElement).href;
          head.appendChild(link);
        } else {
          const style = targetDoc.createElement('style');
          style.textContent = node.textContent || '';
          head.appendChild(style);
        }
      });

      const printStyle = targetDoc.createElement('style');
      printStyle.textContent = `
        @page { margin: 1.2cm; size: A4 portrait; }
        html, body { background: #ffffff !important; color: #0f172a !important; margin: 0 !important; padding: 16px !important; }
        .printable-a4-sheet { width: 100% !important; max-width: 21cm !important; margin: 0 auto !important; padding: 0 !important; border: none !important; box-shadow: none !important; }
        .printable-avoid-break { break-inside: avoid !important; page-break-inside: avoid !important; }
        .printable-sheet-footer { display: flex !important; }
        @media print { html, body { padding: 0 !important; } }
      `;
      head.appendChild(printStyle);

      const body = targetDoc.body;
      body.textContent = '';
      body.appendChild(targetDoc.importNode(sheetEl, true));

      setPrintNotice(null);
      popup.focus();
      window.setTimeout(() => {
        try {
          popup.print();
        } catch {
          // O usuário ainda pode usar Ctrl+P / Cmd+P diretamente na aba limpa
        }
      }, 350);

      return true;
    } catch {
      try {
        popup.close();
      } catch {
        // ignore close failure
      }
      setPrintNotice(
        'Não foi possível preparar a janela auxiliar de impressão. Abra o preview em uma nova aba e tente novamente.'
      );
      return false;
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/75 backdrop-blur-xs overflow-y-auto printable-a4-modal-root"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pré-visualização de Impressão do Plano de Aula"
    >
      <div
        className="bg-white w-full max-w-4xl max-h-[94vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 printable-a4-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra Superior Interativa (Oculta na impressão via .no-print e print:hidden) */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50 no-print print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center shadow-xs shrink-0">
              <Printer className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-slate-900 font-['Outfit'] truncate">
                Imprimir / Salvar PDF — Plano Completo dos 4 Momentos
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {formatDateBR(plan.date)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  {plan.class_name}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Compass className="w-3 h-3" />
                  {plan.primary_track}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="w-3 h-3" />
                  {plan.total_duration_minutes} min
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openCleanPrintWindow}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer shadow-xs"
              title="Abrir folha limpa em nova janela para imprimir ou salvar PDF"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir plano de aula</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition cursor-pointer"
              title="Fechar"
              aria-label="Fechar pré-visualização"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Aviso contextual caso iframe ou popup exija ação do usuário */}
        {printNotice && (
          <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-start gap-2 text-xs text-amber-900 no-print print:hidden">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{printNotice}</p>
          </div>
        )}

        {/* Corpo da Pré-Visualização / Folha A4 (Única fonte de verdade na impressão) */}
        <div className="p-5 sm:p-8 overflow-y-auto bg-slate-100/70 flex-1 printable-a4-scroll-body">
          <div
            ref={sheetRef}
            className="printable-a4-sheet max-w-[21cm] mx-auto bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 text-slate-900"
          >
            <PrintableLessonPlanDocument plan={plan} />
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
