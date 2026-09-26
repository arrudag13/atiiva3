import React, { useState } from 'react';
import {
  Sparkles,
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  Award,
  X,
  Users,
  Compass,
  FileText,
  ChevronRight,
  Lightbulb,
} from 'lucide-react';
import type { Activity, Student } from '../types/index.ts';
import { LevelBadge } from './LevelBadge.tsx';

interface StudentActivityModalProps {
  activity: Activity;
  student?: Student | null;
  isOpen: boolean;
  onClose: () => void;
  onMarkCompleted?: () => void;
}

export const StudentActivityModal: React.FC<StudentActivityModalProps> = ({
  activity,
  student,
  isOpen,
  onClose,
  onMarkCompleted,
}) => {
  const [completed, setCompleted] = useState(false);

  if (!isOpen || !activity) return null;

  const handleComplete = () => {
    setCompleted(true);
    if (onMarkCompleted) onMarkCompleted();
  };

  const materialsList = Array.isArray(activity.materials)
    ? activity.materials
    : [activity.materials || 'Material didático ATIVA'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 sm:p-7 space-y-6 max-h-[90vh] flex flex-col justify-between overflow-y-auto animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-500/25">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                  Missão da Semana • Trilha de {activity.track}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  Código: {activity.skill_code}
                </span>
              </div>
              <h3 className="text-xl font-black text-slate-900 font-['Outfit'] mt-1">
                {activity.activity_name || activity.title || 'Atividade Programada'}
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

        {/* Content Body */}
        <div className="space-y-5 text-slate-700">
          {/* Overview Info Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Nível Alvo
              </span>
              <div className="mt-1">
                <LevelBadge level={activity.required_level} size="sm" />
              </div>
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Duração Sugerida
              </span>
              <span className="font-bold text-slate-800 flex items-center gap-1 mt-1">
                <Clock className="w-3.5 h-3.5 text-blue-600" />
                {activity.duration_minutes || 45} minutos
              </span>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Mascote Guia
              </span>
              <span className="font-bold text-indigo-700 mt-1 block">
                {activity.character_mascot || 'Guima'}
              </span>
            </div>
          </div>

          {/* Description & Objective */}
          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 space-y-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
              <span>O que vamos aprender nesta atividade:</span>
            </span>
            <p className="text-xs text-indigo-950 font-medium leading-relaxed">
              {activity.description}
            </p>
          </div>

          {/* Step-by-Step Moments from Teacher Guide */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-blue-600" />
              <span>Roteiro Programado pelo Professor (4 Momentos ATIVA)</span>
            </h4>

            <div className="space-y-2.5">
              {/* Preparação */}
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-blue-100 text-blue-800 font-black text-[10px] flex items-center justify-center">
                    1
                  </span>
                  <span className="font-bold text-xs text-slate-900">
                    Preparação do Espaço e Materiais
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed pl-7">
                  {activity.full_guide?.preparation ||
                    'Organização da sala de aula e recursos concretos para início da dinâmica.'}
                </p>
              </div>

              {/* 1º Momento */}
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-indigo-100 text-indigo-800 font-black text-[10px] flex items-center justify-center">
                    2
                  </span>
                  <span className="font-bold text-xs text-slate-900">
                    1º Momento: Acolhimento e Pergunta Disparadora
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed pl-7">
                  {activity.full_guide?.first_moment ||
                    'Apresentação do desafio e ativação dos conhecimentos prévios da turma.'}
                </p>
              </div>

              {/* 2º Momento */}
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-amber-100 text-amber-900 font-black text-[10px] flex items-center justify-center">
                    3
                  </span>
                  <span className="font-bold text-xs text-slate-900">
                    2º Momento: Desafio Prático & Investigação em Duplas
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed pl-7">
                  {activity.full_guide?.second_moment ||
                    'Investigação em grupo com apoio do material manipulativo e mediação pedagógica.'}
                </p>
              </div>

              {/* Sistematização */}
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-800 font-black text-[10px] flex items-center justify-center">
                    4
                  </span>
                  <span className="font-bold text-xs text-slate-900">
                    Sistematização & Conclusão
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed pl-7">
                  {activity.full_guide?.review ||
                    'Compartilhamento dos resultados e registro da conquista no portfólio.'}
                </p>
              </div>
            </div>
          </div>

          {/* Materiais Necessários */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Materiais Utilizados na Sala:
            </span>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {materialsList.map((mat, i) => (
                <li key={i} className="text-xs text-slate-700 flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                  <span>{mat}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-slate-500 text-center sm:text-left">
            Atividade vinculada à sua turma e supervisionada pelo professor.
          </p>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-bold transition cursor-pointer"
            >
              Fechar
            </button>

            <button
              type="button"
              onClick={handleComplete}
              disabled={completed}
              className={`w-full sm:w-auto px-5 py-2.5 rounded-xl text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-sm cursor-pointer ${
                completed
                  ? 'bg-emerald-600'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{completed ? 'Marcada como Realizada!' : 'Marcar como Realizada'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
