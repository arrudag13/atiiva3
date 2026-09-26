import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  Upload,
  Image as ImageIcon,
  MessageSquare,
  Sparkles,
  Send,
  Calendar,
  Tag,
  CheckCircle2,
  FileText,
  User,
  Trash2,
} from 'lucide-react';
import type { PortfolioItem, Student } from '../types/index.ts';
import { api } from '../services/api.ts';

interface StudentPortfolioFeedProps {
  student: Student;
  currentTeacherName?: string;
}

export const StudentPortfolioFeed: React.FC<StudentPortfolioFeedProps> = ({
  student,
  currentTeacherName = 'Prof. Carlos Drummond',
}) => {
  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [loading, setLoading] = useState(true);

  // New post creation form state
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [pedagogicalOpinion, setPedagogicalOpinion] = useState('');
  const [mediaUrl, setMediaUrl] = useState<string>('');
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [tagsInput, setTagsInput] = useState('Atividade Prática, Oficina ZDP');
  const [isPosting, setIsPosting] = useState(false);
  const [showPostForm, setShowPostForm] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    api
      .getPortfolio(student.id)
      .then((data) => {
        if (isMounted) setItems(data);
      })
      .catch((err) => console.error(err))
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
    if (!newTitle.trim() || !pedagogicalOpinion.trim()) {
      alert('Por favor, preencha o título da atividade e o parecer pedagógico.');
      return;
    }

    setIsPosting(true);
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const created = await api.createPortfolioItem({
        student_id: student.id,
        title: newTitle,
        description: newDescription,
        pedagogical_opinion: pedagogicalOpinion,
        media_url:
          mediaUrl ||
          'https://images.unsplash.com/photo-1509062522246-3755977927d7?w=700&auto=format&fit=crop&q=80',
        media_type: 'image',
        tags,
      });

      setItems((prev) => [created, ...prev]);

      // Reset form
      setNewTitle('');
      setNewDescription('');
      setPedagogicalOpinion('');
      setMediaUrl('');
      setMediaPreview(null);
      setShowPostForm(false);
    } catch (err: any) {
      alert(err.message || 'Erro ao publicar atividade no portfólio.');
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-extrabold text-base text-slate-900 font-['Outfit']">
              Portfólio Digital & Feed de Entregáveis
            </h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              Feed Vertical
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Registro contínuo das evidências práticas e pareceres pedagógicos para a trajetória do aluno
          </p>
        </div>

        <button
          onClick={() => setShowPostForm(!showPostForm)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-xs transition cursor-pointer self-start sm:self-auto"
        >
          <Camera className="w-4 h-4" />
          <span>{showPostForm ? 'Fechar Publicação' : 'Registrar Nova Atividade'}</span>
        </button>
      </div>

      {/* NOVO POST: FORMULÁRIO COM UPLOAD / CÂMERA E PARECER PEDAGÓGICO */}
      {showPostForm && (
        <form
          onSubmit={handlePublishDeliverable}
          className="p-5 sm:p-6 rounded-2xl bg-slate-50 border border-blue-200/80 space-y-4 animate-in fade-in zoom-in-95 duration-200"
        >
          <div className="flex items-center gap-2 text-blue-900 font-extrabold text-xs">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>Publicar Evidência de Aprendizagem para {student.name}</span>
          </div>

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
                Tags / Habilidades Trabalhadas
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Ex.: L2, Matemática Concreta, Duplas"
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

          {/* PARECER PEDAGÓGICO DO PROFESSOR (CAMPO EXIGIDO) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
              <span>Parecer Pedagógico do Professor *</span>
              <span className="text-[10px] text-blue-700 font-semibold">
                Docente: {currentTeacherName}
              </span>
            </label>
            <textarea
              required
              rows={3}
              value={pedagogicalOpinion}
              onChange={(e) => setPedagogicalOpinion(e.target.value)}
              placeholder="Ex.: O estudante demonstrou evolução na decodificação de sílabas complexas. Precisou de pouca mediação para associar as rimas e auxiliou o colega de mesa."
              className="w-full text-xs p-3.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition resize-y"
            />
          </div>

          {/* COMPONENTE DE UPLOAD / CÂMERA DO DISPOSITIVO */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">
              Evidência Fotográfica ou Registro Visual da Sala de Aula
            </label>

            <div className="flex flex-wrap items-center gap-3">
              {/* Botão Câmera do Dispositivo */}
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                <Camera className="w-4 h-4 text-amber-400" />
                <span>Abrir Câmera do Dispositivo</span>
              </button>
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileUpload}
                className="hidden"
              />

              {/* Botão Subir Arquivo / Mídia */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs shadow-xs transition cursor-pointer"
              >
                <Upload className="w-4 h-4 text-blue-600" />
                <span>Subir Arquivo / Foto</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />

              <span className="text-[11px] text-slate-400 italic">
                {mediaPreview ? 'Mídia carregada com sucesso!' : 'PNG, JPG ou foto direta'}
              </span>
            </div>

            {/* Media Preview Box */}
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
                  className="absolute top-2 right-2 p-1 rounded-full bg-slate-900/80 text-white hover:bg-rose-600 transition"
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
              <span>{isPosting ? 'Publicando...' : 'Publicar no Feed'}</span>
            </button>
          </div>
        </form>
      )}

      {/* FEED VERTICAL DE ENTREGÁVEIS */}
      <div className="space-y-6">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Carregando portfólio digital...
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
            <ImageIcon className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-xs font-medium">
              Nenhuma atividade prática registrada no portfólio deste aluno ainda.
            </p>
            <button
              type="button"
              onClick={() => setShowPostForm(true)}
              className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
            >
              Clique aqui para publicar a primeira evidência
            </button>
          </div>
        ) : (
          items.map((item) => (
            <article
              key={item.id}
              className="rounded-3xl border border-slate-200/90 bg-white overflow-hidden shadow-xs hover:border-slate-300 transition"
            >
              {/* Post Header */}
              <div className="p-4 sm:p-5 flex items-center justify-between gap-3 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center font-extrabold text-blue-700 text-xs">
                    {item.teacher?.name ? item.teacher.name.charAt(0) : 'P'}
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900">
                      {item.teacher?.name || 'Professor(a) Mediador(a)'}
                    </h4>
                    <p className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      <span>{item.date}</span>
                    </p>
                  </div>
                </div>

                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Entregável Avaliado</span>
                </span>
              </div>

              {/* Deliverable Image / Photo */}
              {item.media_url && (
                <div className="w-full max-h-96 bg-slate-900 overflow-hidden flex items-center justify-center">
                  <img
                    src={item.media_url}
                    alt={item.title}
                    className="w-full object-cover max-h-96 hover:scale-102 transition duration-300"
                  />
                </div>
              )}

              {/* Deliverable Content & Parecer Pedagógico */}
              <div className="p-5 sm:p-6 space-y-3">
                <div>
                  <h4 className="font-extrabold text-sm text-slate-900 font-['Outfit']">
                    {item.title}
                  </h4>
                  {item.description && (
                    <p className="text-xs text-slate-600 mt-1">{item.description}</p>
                  )}
                </div>

                {/* Parecer Pedagógico Card */}
                <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50/70 to-indigo-50/50 border border-blue-200/80 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 flex items-center gap-1">
                    <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                    <span>Parecer Pedagógico Docente</span>
                  </span>
                  <p className="text-xs text-slate-800 italic leading-relaxed">
                    "{item.pedagogical_opinion}"
                  </p>
                </div>

                {/* Tags */}
                {item.tags && item.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {item.tags.map((tag, idx) => (
                      <span
                        key={idx}
                        className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 flex items-center gap-1"
                      >
                        <Tag className="w-3 h-3 text-slate-400" />
                        <span>{tag}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
};
