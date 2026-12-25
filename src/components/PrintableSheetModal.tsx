import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Printer,
  RefreshCw,
  X,
  AlertCircle,
  BookOpen,
  Scissors,
  FileText,
  Clock,
  GraduationCap,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import type { KnowledgeTrack, User } from '../types/index.ts';
import {
  generatePrintableSheetA4,
  type BancoDeRecursosAtividadeItem,
  type PrintableSheetDocument,
  type PrintableSheetSection,
} from '../services/dataService.ts';

interface PrintableSheetModalProps {
  isOpen: boolean;
  activityId: string;
  activityTitle?: string;
  track?: KnowledgeTrack | string;
  initialActivityData?: Partial<BancoDeRecursosAtividadeItem> | Record<string, any>;
  currentUser?: User | null;
  onClose: () => void;
}

export const PrintableSheetModal: React.FC<PrintableSheetModalProps> = ({
  isOpen,
  activityId,
  activityTitle,
  track,
  initialActivityData,
  currentUser,
  onClose,
}) => {
  const [sheet, setSheet] = useState<PrintableSheetDocument | null>(null);
  const [loading, setLoading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const role = (currentUser?.role || '').toUpperCase();
  const isStudent = role === 'ALUNO' || role === 'STUDENT';
  const isExternalGuest = Boolean(currentUser?.isExternalGuest);
  const canRegenerate = !isStudent && !isExternalGuest;

  useEffect(() => {
    if (!isOpen || !activityId || isStudent) return;

    let cancelled = false;
    setError(null);
    setLoading(true);
    setSheet(null);

    generatePrintableSheetA4(activityId, {
      forceRegenerate: false,
      track,
      activity: initialActivityData,
    })
      .then((doc) => {
        if (!cancelled) {
          setSheet(doc);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err?.message || 'Não foi possível gerar a folha imprimível A4.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activityId, isStudent]);

  if (!isOpen || isStudent) return null;

  const handleRegenerate = async () => {
    if (!canRegenerate || regenerating || loading) return;
    setRegenerating(true);
    setError(null);
    try {
      const updated = await generatePrintableSheetA4(activityId, {
        forceRegenerate: true,
        track,
        activity: initialActivityData,
      });
      setSheet(updated);
    } catch (err: any) {
      setError(err?.message || 'Erro ao regenerar folha com IA.');
    } finally {
      setRegenerating(false);
    }
  };

  const renderSection = (section: PrintableSheetSection, idx: number) => {
    const sectionNumber = idx + 1;

    return (
      <section
        key={`${section.type}-${idx}`}
        className="border border-slate-300 rounded-xl p-5 bg-white space-y-3 printable-avoid-break"
      >
        <div className="flex items-baseline justify-between gap-2 border-b border-slate-200 pb-2">
          <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wide font-['Outfit']">
            {sectionNumber}. {section.heading}
          </h3>
          {section.type === 'cutout_cards' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
              <Scissors className="w-3.5 h-3.5 text-slate-500" />
              <span>Recortar na linha tracejada</span>
            </span>
          )}
        </div>

        {section.instructions && (
          <p className="text-xs text-slate-700 font-medium leading-relaxed">
            {section.instructions}
          </p>
        )}

        {/* 1. Texto de Leitura */}
        {section.type === 'reading_text' && (
          <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-4 space-y-2">
            {section.content && (
              <div className="text-sm text-slate-900 leading-7 whitespace-pre-line font-serif">
                {section.content}
              </div>
            )}
            {section.items && section.items.length > 0 && (
              <div className="space-y-2 text-sm text-slate-900 leading-7 font-serif">
                {section.items.map((paragraph, pIdx) => (
                  <p key={pIdx}>{paragraph}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 2. Questões Estruturadas */}
        {section.type === 'questions' && (
          <div className="space-y-4 pt-1">
            {section.content && (
              <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                {section.content}
              </p>
            )}
            <ol className="space-y-4">
              {(section.items || []).map((q, qIdx) => (
                <li
                  key={qIdx}
                  className="space-y-2.5 text-xs sm:text-sm text-slate-900 printable-avoid-break"
                >
                  <p className="font-semibold leading-relaxed">
                    <span className="font-bold mr-1.5">{String.fromCharCode(97 + (qIdx % 26))})</span>
                    {q}
                  </p>
                  <div className="space-y-3 pt-1">
                    <div className="border-b border-slate-400 h-5" />
                    <div className="border-b border-slate-400 h-5" />
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* 3. Cartelas / Fichas de Recorte */}
        {section.type === 'cutout_cards' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
            {(section.items || []).map((cardText, cIdx) => (
              <div
                key={cIdx}
                className="relative border-2 border-dashed border-slate-400 rounded-lg p-3.5 min-h-[82px] flex items-center justify-center text-center bg-slate-50/40 printable-avoid-break"
              >
                <Scissors className="w-3 h-3 text-slate-400 absolute top-1.5 right-1.5" />
                <span className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                  {cardText}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* 4. Caça-Palavras */}
        {section.type === 'word_search' && (
          <div className="space-y-4 pt-1">
            {Array.isArray(section.grid) && section.grid.length > 0 && (
              <div className="overflow-x-auto flex justify-center">
                <table className="border-collapse border border-slate-400 bg-white">
                  <tbody>
                    {section.grid.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((letter, cIdx) => (
                          <td
                            key={cIdx}
                            className="w-7 h-7 sm:w-8 sm:h-8 border border-slate-300 text-center font-mono text-xs sm:text-sm font-bold text-slate-900 uppercase select-none"
                          >
                            {letter}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {section.items && section.items.length > 0 && (
              <div className="border-t border-slate-200 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Palavras para encontrar:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-bold text-slate-800">
                  {section.items.map((word, wIdx) => (
                    <div
                      key={wIdx}
                      className="flex items-center gap-2 border border-slate-200 rounded px-2.5 py-1.5 bg-slate-50"
                    >
                      <span className="w-3.5 h-3.5 border border-slate-400 rounded-xs inline-block shrink-0" />
                      <span className="truncate">{word}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 5. Linhas de Produção Escrita */}
        {section.type === 'writing_lines' && (
          <div className="space-y-3 pt-1">
            {section.content && (
              <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                {section.content}
              </p>
            )}
            {section.items && section.items.length > 0 && (
              <ul className="space-y-1 text-xs text-slate-800 list-disc list-inside">
                {section.items.map((prompt, pIdx) => (
                  <li key={pIdx}>{prompt}</li>
                ))}
              </ul>
            )}
            <div className="space-y-4 pt-2">
              {Array.from({ length: Math.max(3, Math.min(24, section.lineCount || 6)) }).map(
                (_, lineIdx) => (
                  <div
                    key={lineIdx}
                    className="border-b border-slate-400 h-6 w-full"
                  />
                )
              )}
            </div>
          </div>
        )}
      </section>
    );
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/75 backdrop-blur-xs overflow-y-auto printable-a4-modal-root"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-4xl max-h-[94vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 printable-a4-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Bar (Hidden on print) */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-slate-900 font-['Outfit'] truncate">
                Folha Imprimível A4 {activityTitle ? `· ${activityTitle}` : ''}
              </h3>
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <span>Formato pronto para impressão ou salvar PDF</span>
                {sheet && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-700">
                      {sheet.cached ? 'Cache local' : sheet.generatedByAI ? 'Gerado por IA' : 'Modelo estruturado'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canRegenerate && (
              <button
                type="button"
                onClick={handleRegenerate}
                disabled={loading || regenerating}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                title="Gerar uma nova versão da folha A4 usando IA"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                <span>{regenerating ? 'Regenerando...' : 'Regenerar com IA'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading || !sheet}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / Salvar PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition cursor-pointer"
              title="Fechar modal"
              aria-label="Fechar modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Editorial Body */}
        <div className="p-5 sm:p-8 overflow-y-auto bg-slate-100/70 flex-1">
          {loading ? (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-3">
              <Loader2 className="w-7 h-7 text-blue-600 animate-spin mx-auto" />
              <p className="text-sm font-bold text-slate-800">
                Preparando folha pedagógica A4...
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Organizando enunciados, cartelas, instruções para o estudante e página separada de gabarito docente.
              </p>
            </div>
          ) : error ? (
            <div className="bg-white rounded-xl border border-rose-200 p-8 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
              <h4 className="text-sm font-bold text-slate-900">Não foi possível carregar a folha A4</h4>
              <p className="text-xs text-rose-700 max-w-md mx-auto">{error}</p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          ) : sheet ? (
            <div className="printable-a4-sheet max-w-[21cm] mx-auto bg-white shadow-sm border border-slate-200 p-6 sm:p-8 space-y-6 text-slate-900">
              {/* PÁGINA 1+: FOLHA DO ESTUDANTE */}
              <header className="border-b-2 border-slate-900 pb-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      <span>ATIVA · Ficha Pedagógica A4</span>
                      <span aria-hidden="true">·</span>
                      <span>{sheet.track}</span>
                    </div>
                    <h1 className="text-xl sm:text-2xl font-black text-slate-950 font-['Outfit'] leading-tight">
                      {sheet.title}
                    </h1>
                    {sheet.subtitle && (
                      <p className="text-xs sm:text-sm text-slate-600 font-medium">
                        {sheet.subtitle}
                      </p>
                    )}
                  </div>

                  <div className="flex sm:flex-col items-start sm:items-end gap-2 sm:gap-1 shrink-0 text-xs text-slate-700 border-t sm:border-t-0 sm:border-l border-slate-200 pt-2 sm:pt-0 sm:pl-4">
                    <div className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                      <GraduationCap className="w-3.5 h-3.5 text-slate-600" />
                      <span>Nível {sheet.recommendedLevel}</span>
                    </div>
                    <div className="inline-flex items-center gap-1.5 tabular-nums text-slate-600">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      <span>{sheet.estimatedMinutes} min</span>
                    </div>
                    {sheet.competencies && sheet.competencies.length > 0 && (
                      <div className="text-[11px] font-semibold text-slate-700">
                        Competências: {sheet.competencies.join(', ')}
                      </div>
                    )}
                  </div>
                </div>

                {/* Campos de Identificação do Estudante */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 text-xs">
                  <div className="sm:col-span-8 flex items-end gap-2">
                    <span className="font-bold text-slate-800 shrink-0">Nome do Estudante:</span>
                    <div className="flex-1 border-b border-slate-500 h-4" />
                  </div>
                  <div className="sm:col-span-4 flex items-end gap-2">
                    <span className="font-bold text-slate-800 shrink-0">Data:</span>
                    <div className="flex-1 border-b border-slate-500 h-4 text-center text-slate-400">
                      ___ / ___ / ______
                    </div>
                  </div>
                </div>
              </header>

              {/* Orientações ao Estudante */}
              {sheet.studentInstructions && (
                <div className="bg-slate-50 border border-slate-300 rounded-lg p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    <BookOpen className="w-3.5 h-3.5 text-slate-700" />
                    <span>Orientações para a Atividade</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                    {sheet.studentInstructions}
                  </p>
                </div>
              )}

              {/* Seções Dinâmicas da Folha */}
              <div className="space-y-5">
                {sheet.sections.map((section, idx) => renderSection(section, idx))}
              </div>

              {/* PÁGINA SEPARADA: GABARITO E MEDIAÇÃO DO PROFESSOR */}
              {sheet.teacherAnswerKey && sheet.teacherAnswerKey.length > 0 && (
                <div className="printable-answer-key break-before-page pt-6 border-t-2 border-dashed border-slate-300 space-y-5">
                  <div className="border-b-2 border-slate-900 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                        Uso Exclusivo do Professor · Página Separada na Impressão
                      </span>
                      <h2 className="text-lg font-black text-slate-950 font-['Outfit']">
                        Gabarito e Mediação Pedagógica ZDP
                      </h2>
                    </div>
                    <span className="text-xs font-semibold text-slate-700">
                      {sheet.title}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {sheet.teacherAnswerKey.map((item, kIdx) => (
                      <div
                        key={kIdx}
                        className="border border-slate-300 rounded-xl p-4 bg-slate-50/50 space-y-2 printable-avoid-break"
                      >
                        <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                          {item.sectionHeading}
                        </h4>
                        <div className="text-xs text-slate-800 leading-relaxed">
                          <span className="font-bold text-slate-900">Resposta esperada: </span>
                          <span>{item.expectedAnswer}</span>
                        </div>
                        <div className="text-xs text-slate-700 leading-relaxed pt-1 border-t border-slate-200 flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold text-slate-800">Mediação docente: </span>
                            <span>{item.mediationTip}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
