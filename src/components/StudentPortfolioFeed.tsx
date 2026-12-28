import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  Upload,
  FolderOpen,
  MessageSquare,
  Sparkles,
  Send,
  Calendar,
  Tag,
  CheckCircle2,
  ClipboardCheck,
  BookOpen,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import type { KnowledgeTrack, PortfolioItem, Student } from '../types/index.ts';
import { api } from '../services/api.ts';

interface StudentPortfolioFeedProps {
  student: Student;
  currentTeacherName?: string;
  isStudentView?: boolean;
}

const PORTFOLIO_TRACK_OPTIONS: KnowledgeTrack[] = [
  'Leitura',
  'Matemática',
  'Redação',
  'Inglês',
  'Descoberta',
  'Habilidades para a Vida',
];

function formatDateBr(raw?: string): string {
  if (!raw) return '—';
  const clean = String(raw).trim().slice(0, 10);
  const parts = clean.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return clean;
}

function getStatusBadgeClasses(item: PortfolioItem): string {
  const status = (item.status || '').toLowerCase();
  if (status.includes('validada') || status.includes('avaliado') || status.includes('concluída')) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (status.includes('registrada') || item.source === 'lesson_plan') {
    return 'bg-blue-50 text-blue-700 border-blue-200';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

export const StudentPortfolioFeed: React.FC<StudentPortfolioFeedProps> = ({
  student,
  currentTeacherName = 'Professor(a)',
  isStudentView = false,
}) => {
  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // New post creation form state (exclusivo para docentes/admin)
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newTrack, setNewTrack] = useState<KnowledgeTrack>('Leitura');
  const [skillCodesInput, setSkillCodesInput] = useState('');
  const [pedagogicalOpinion, setPedagogicalOpinion] = useState('');
  const [mediaUrl, setMediaUrl] = useState<string>('');
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [tagsInput, setTagsInput] = useState('Atividade Prática, Oficina ZDP');
  const [isPosting, setIsPosting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showPostForm, setShowPostForm] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setLoadError(null);
    api
      .getPortfolio(student.id)
      .then((data) => {
        if (isMounted) setItems(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (isMounted) {
          setLoadError(err?.message || 'Não foi possível carregar as atividades do portfólio.');
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [student.id]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setMediaPreview(result);
      setMediaUrl(result);
    };
    reader.readAsDataURL(file);
  };

  const handlePublishDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isStudentView) return;

    if (!newTitle.trim() || !pedagogicalOpinion.trim()) {
      setFormError('Por favor, preencha o título da atividade e o parecer pedagógico.');
      return;
    }

    setFormError(null);
    setIsPosting(true);
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const skillCodes = skillCodesInput
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);

      const created = await api.createPortfolioItem({
        student_id: student.id,
        title: newTitle.trim(),
        description: newDescription.trim(),
        pedagogical_opinion: pedagogicalOpinion.trim(),
        media_url: mediaUrl || undefined,
        media_type: mediaUrl ? 'image' : undefined,
        tags,
        track: newTrack,
        skill_codes: skillCodes.length > 0 ? skillCodes : undefined,
        status: 'Entregável Avaliado',
      });

      setItems((prev) => [created, ...prev]);

      // Reset form
      setNewTitle('');
      setNewDescription('');
      setSkillCodesInput('');
      setPedagogicalOpinion('');
      setMediaUrl('');
      setMediaPreview(null);
      setShowPostForm(false);
    } catch (err: any) {
      setFormError(err?.message || 'Erro ao publicar atividade no portfólio.');
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-extrabold text-base text-slate-900 font-['Outfit']">
              {isStudentView ? 'Minhas Atividades e Registros' : 'Portfólio & Atividades Registradas'}
            </h3>
            {items.length > 0 && (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 tabular-nums">
                {items.length} {items.length === 1 ? 'registro' : 'registros'}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isStudentView
              ? 'Atividades concluídas em aula, evidências avaliadas e registros acompanhados pelo professor'
              : 'Atividades concluídas pelo estudante, entregáveis e registros lançados para o aluno ou sua turma'}
          </p>
        </div>

        {!isStudentView && (
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowPostForm(!showPostForm);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-xs transition cursor-pointer self-start sm:self-auto"
          >
            <Camera className="w-4 h-4" />
            <span>{showPostForm ? 'Fechar Publicação' : 'Registrar Nova Atividade'}</span>
          </button>
        )}
      </div>

      {/* FORMULÁRIO DOCENTE: REGISTRAR NOVA ATIVIDADE NO PORTFÓLIO */}
      {!isStudentView && showPostForm && (
        <form
          onSubmit={handlePublishDeliverable}
          className="p-5 sm:p-6 rounded-2xl bg-slate-50 border border-blue-200/80 space-y-4 animate-in fade-in zoom-in-95 duration-200"
        >
          <div className="flex items-center gap-2 text-blue-900 font-extrabold text-xs">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>Publicar Evidência de Aprendizagem para {student.name}</span>
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Título da Atividade / Entregável *
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Ex.: Construção de Rimas com Cartões Ilustrados"
                className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Trilha Pedagógica
              </label>
              <select
                value={newTrack}
                onChange={(e) => setNewTrack(e.target.value as KnowledgeTrack)}
                className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                {PORTFOLIO_TRACK_OPTIONS.map((trk) => (
                  <option key={trk} value={trk}>
                    {trk}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Competências Trabalhadas (códigos)
              </label>
              <input
                type="text"
                value={skillCodesInput}
                onChange={(e) => setSkillCodesInput(e.target.value)}
                placeholder="Ex.: L12, MA14, E05"
                className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tags Adicionais
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Ex.: Atividade Prática, Duplas"
                className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Breve Descrição do Contexto da Atividade
            </label>
            <input
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Ex.: Realizada no 2º momento em grupos de 3 alunos com suporte de materiais manipulativos."
              className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
              <span>Observação / Parecer Pedagógico do Professor *</span>
              <span className="text-[10px] text-blue-700 font-semibold">
                Docente: {currentTeacherName}
              </span>
            </label>
            <textarea
              required
              rows={3}
              value={pedagogicalOpinion}
              onChange={(e) => setPedagogicalOpinion(e.target.value)}
              placeholder="Ex.: O estudante demonstrou evolução na leitura e autonomia durante a mediação em grupo."
              className="w-full text-xs p-3.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition resize-y"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">
              Evidência Fotográfica (opcional)
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                <Camera className="w-4 h-4 text-amber-400" />
                <span>Abrir Câmera</span>
              </button>
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileUpload}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs shadow-xs transition cursor-pointer"
              >
                <Upload className="w-4 h-4 text-blue-600" />
                <span>Subir Foto</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />

              <span className="text-[11px] text-slate-400 italic">
                {mediaPreview ? 'Imagem carregada com sucesso!' : 'PNG, JPG ou foto direta'}
              </span>
            </div>

            {mediaPreview && (
              <div className="mt-3 relative w-48 h-32 rounded-2xl overflow-hidden border border-slate-300 shadow-sm">
                <img
                  src={mediaPreview}
                  alt="Pré-visualização"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setMediaPreview(null);
                    setMediaUrl('');
                  }}
                  className="absolute top-2 right-2 p-1 rounded-full bg-slate-900/80 text-white hover:bg-rose-600 transition cursor-pointer"
                  title="Remover foto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowPostForm(false)}
              className="px-4 py-2 bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-300 transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPosting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isPosting ? 'Publicando...' : 'Publicar no Portfólio'}</span>
            </button>
          </div>
        </form>
      )}

      {/* LISTA DE ATIVIDADES E REGISTROS DO PORTFÓLIO */}
      <div className="space-y-4">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Carregando atividades do portfólio...
          </div>
        ) : loadError ? (
          <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center mx-auto text-slate-400">
              <FolderOpen className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-bold text-slate-800 font-['Outfit']">
              {isStudentView
                ? 'Seu portfólio ainda não tem atividades registradas'
                : 'Nenhuma atividade registrada no portfólio deste aluno ainda'}
            </h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              {isStudentView
                ? 'Assim que seu professor registrar atividades da turma, concluir check-ins de aula ou publicar entregáveis avaliados, eles aparecerão automaticamente aqui.'
                : 'Atividades de planos de aula, check-ins formativos e entregáveis publicados para este estudante aparecerão automaticamente nesta seção.'}
            </p>
            {!isStudentView && (
              <button
                type="button"
                onClick={() => setShowPostForm(true)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:underline cursor-pointer pt-1"
              >
                <span>Clique aqui para registrar a primeira atividade</span>
              </button>
            )}
          </div>
        ) : (
          items.map((item) => {
            const statusLabel = item.status || 'Entregável Avaliado';
            const skillCodes = Array.isArray(item.skill_codes) ? item.skill_codes : [];
            const extraTags = (item.tags || []).filter(
              (tag) => tag !== item.track && !skillCodes.includes(tag)
            );

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden shadow-2xs hover:border-slate-300 transition"
              >
                {/* Header */}
                <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/50">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center font-extrabold text-blue-700 text-xs shrink-0">
                      {item.source === 'lesson_checkin' || item.source === 'lesson_plan' ? (
                        <ClipboardCheck className="w-4 h-4" />
                      ) : item.teacher?.name ? (
                        item.teacher.name.charAt(0).toUpperCase()
                      ) : (
                        'P'
                      )}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-xs text-slate-900 truncate">
                        {item.teacher?.name || 'Professor(a) Mediador(a)'}
                      </h4>
                      <p className="text-[11px] text-slate-500 flex items-center gap-1.5 tabular-nums">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span>{formatDateBr(item.date)}</span>
                        {item.class_name && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="truncate">{item.class_name}</span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-full border flex items-center gap-1 shrink-0 ${getStatusBadgeClasses(
                      item
                    )}`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{statusLabel}</span>
                  </span>
                </div>

                {/* Deliverable Image / Photo (somente quando existe mídia) */}
                {item.media_url && (
                  <div className="w-full max-h-80 bg-slate-900 overflow-hidden flex items-center justify-center">
                    <img
                      src={item.media_url}
                      alt={item.title}
                      className="w-full object-cover max-h-80"
                    />
                  </div>
                )}

                {/* Content */}
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.track && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                          <BookOpen className="w-3 h-3" />
                          <span>{item.track}</span>
                        </span>
                      )}
                      {skillCodes.map((code) => (
                        <span
                          key={code}
                          className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200 font-mono"
                        >
                          {code}
                        </span>
                      ))}
                    </div>

                    <h4 className="font-extrabold text-sm text-slate-900 font-['Outfit']">
                      {item.title}
                    </h4>
                    {item.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
                    )}
                  </div>

                  {/* Observação / Parecer do Professor */}
                  {item.pedagogical_opinion && (
                    <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/70 space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                        <span>Observação do Professor</span>
                      </span>
                      <p className="text-xs text-slate-800 leading-relaxed">
                        {item.pedagogical_opinion}
                      </p>
                    </div>
                  )}

                  {/* Extra Tags */}
                  {extraTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {extraTags.map((tag, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 flex items-center gap-1"
                        >
                          <Tag className="w-3 h-3 text-slate-400" />
                          <span>{tag}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
