import React, { useState } from 'react';
import {
  Calendar,
  Compass,
  CheckCircle2,
  Sparkles,
  Target,
  ArrowRight,
  BookOpen,
  Award,
  Layers,
  X,
} from 'lucide-react';
import type { Student } from '../types/index.ts';
import { LevelBadge } from './LevelBadge.tsx';

type HorizonTab = '6meses' | '2meses' | '1mes' | '15dias' | '1semana';

interface StudentHorizonPlanModalProps {
  student: Student;
  onClose: () => void;
  onNavigateToPlannerWithSkill?: (skillCode: string) => void;
}

export const StudentHorizonPlanModal: React.FC<StudentHorizonPlanModalProps> = ({
  student,
  onClose,
  onNavigateToPlannerWithSkill,
}) => {
  const [activeTab, setActiveTab] = useState<HorizonTab>('1semana');

  const horizonData: Record<
    HorizonTab,
    {
      title: string;
      horizonDesc: string;
      targetLevel: string;
      pedagogicalGoals: string[];
      focusSkills: { code: string; name: string; track: string }[];
      didacticIntervention: string;
      scaffoldingTip: string;
    }
  > = {
    '1semana': {
      title: 'Plano Imediato (Próxima 1 Semana)',
      horizonDesc: 'Microciclo de intervenção direta na sala de aula em pequenos grupos.',
      targetLevel: student.current_level,
      pedagogicalGoals: [
        'Consolidar leitura fluente de palavras com dígrafos e encontros consonantais simples.',
        'Dominar a representação com material dourado até 50 em duplas colaborativas.',
        'Desenvolver escuta atenta e registro pictórico de narrativas ouvidas.',
      ],
      focusSkills: [
        { code: 'L2', name: 'Decodificação e Leitura de Sílabas Complexas', track: 'Leitura' },
        { code: 'MA2', name: 'Contagem e Estimativa Concreta', track: 'Matemática' },
      ],
      didacticIntervention:
        'Trabalhar com duplas produtivas heterogêneas (um aluno tutor e um aluno em ZDP ativa). Utilizar jogos de rima e baralho silábico nos primeiros 15 minutos.',
      scaffoldingTip:
        'Fornecer cartão de apoio visual de consulta rápida para o aluno manter sobre a carteira durante os desafios autônomos.',
    },
    '15dias': {
      title: 'Ciclo Quinzenal (Próximos 15 Dias)',
      horizonDesc: 'Sistematização e validação das primeiras evidências de autonomia formativa.',
      targetLevel: student.current_level,
      pedagogicalGoals: [
        'Avançar na leitura de frases curtas sem silabação excessiva.',
        'Resolver situações-problema de adição com suporte de fichas escalonadas.',
        'Realizar autoavaliação com desenho guiado no Portfólio Digital.',
      ],
      focusSkills: [
        { code: 'L3', name: 'Compreensão de Pequenas Frases e Sentenças', track: 'Leitura' },
        { code: 'MA3', name: 'Adição e Subtração com Material Concreto', track: 'Matemática' },
        { code: 'R1', name: 'Registro Espontâneo e Expressão Escrita', track: 'Redação' },
      ],
      didacticIntervention:
        'Oficinas práticas em ilhas de aprendizagem rotativas. Aplicar quiz adaptativo rápido para monitorar avanço na ZDP.',
      scaffoldingTip:
        'Reduzir gradualmente o apoio do professor mediador, incentivando a consulta aos colegas e ao cantinho de leitura da sala.',
    },
    '1mes': {
      title: 'Ciclo Mensal (Próximo 1 Mês)',
      horizonDesc: 'Consolidação das competências estruturais do nível atual.',
      targetLevel: student.current_level,
      pedagogicalGoals: [
        'Leitura autônoma de pequenos parágrafos e localização de informação explícita.',
        'Compreensão do valor posicional em números até 100.',
        'Engajamento proativo nas atividades colaborativas da metodologia ATIVA.',
      ],
      focusSkills: [
        { code: 'L13', name: 'Identificação de Informações Explícitas no Texto', track: 'Leitura' },
        { code: 'MA9', name: 'Sistema de Numeração Decimal e Valor Posicional', track: 'Matemática' },
      ],
      didacticIntervention:
        'Agendar avaliação diagnóstica intermediária MAPA para checar prontidão para o salto de nível.',
      scaffoldingTip:
        'Organizar roda de partilha pedagógica onde o aluno apresente um projeto concreto produzido com a turma.',
    },
    '2meses': {
      title: 'Ciclo Bimestral (Próximos 2 Meses)',
      horizonDesc: 'Preparação para a transição formal de nível na matriz ATIVA.',
      targetLevel: 'Mochileiro',
      pedagogicalGoals: [
        'Transição do nível Desbravador para Mochileiro.',
        'Fluência leitora com ritmo adequado e entonação em diálogos.',
        'Resolução de problemas do cotidiano envolvendo medidas e cédulas do Real.',
      ],
      focusSkills: [
        { code: 'L38', name: 'Fluência Leitora e Prosódia', track: 'Leitura' },
        { code: 'MA15', name: 'Resolução de Problemas com Grandezas e Medidas', track: 'Matemática' },
      ],
      didacticIntervention:
        'Reunião de alinhamento com a coordenação pedagógica para analisar o portfólio de entregáveis e gráfico de evolução.',
      scaffoldingTip:
        'Desafiar o aluno a assumir papéis de liderança técnica em dinâmicas de laboratório colaborativo.',
    },
    '6meses': {
      title: 'Visão de Longo Prazo (Próximos 6 Meses)',
      horizonDesc: 'Impacto socioeducativo e consolidação da proficiência no ciclo anual (ODS 4).',
      targetLevel: 'Navegador',
      pedagogicalGoals: [
        'Autonomia plena na leitura crítica e produção textual autoral com começo, meio e fim.',
        'Raciocínio lógico-matemático com cálculo mental ágil.',
        'Garantia de permanência e equidade na trajetória de aprendizagem.',
      ],
      focusSkills: [
        { code: 'L48', name: 'Interpretação e Inferência de Sentido Global', track: 'Leitura' },
        { code: 'MA26', name: 'Estratégias Avançadas de Cálculo Mental', track: 'Matemática' },
      ],
      didacticIntervention:
        'Sistematização do Portfólio Semestral e entrega do Parecer Descritivo Consolidado às famílias.',
      scaffoldingTip:
        'Incentivar a participação em mostras culturais e feiras científicas da escola.',
    },
  };

  const currentHorizon = horizonData[activeTab];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-3xl w-full p-6 sm:p-8 space-y-6 shadow-2xl border border-slate-100 max-h-[90vh] flex flex-col justify-between overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-base text-slate-900 font-['Outfit']">
                  Acompanhar Aluno • Planejamento Temporal ZDP
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                  Vygotsky Horizon
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Estudante: <strong>{student.name}</strong> • Nível Atual:{' '}
                <LevelBadge level={student.current_level} size="sm" />
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Abas Temporais: [Próximos 6 meses], [2 meses], [1 mês], [15 dias] e [1 semana] */}
        <div className="flex items-center gap-1.5 p-1.5 bg-slate-100 rounded-2xl overflow-x-auto">
          {[
            { id: '1semana' as HorizonTab, label: '1 Semana' },
            { id: '15dias' as HorizonTab, label: '15 Dias' },
            { id: '1mes' as HorizonTab, label: '1 Mês' },
            { id: '2meses' as HorizonTab, label: '2 Meses' },
            { id: '6meses' as HorizonTab, label: 'Próximos 6 Meses' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-blue-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content of Selected Horizon */}
        <div className="space-y-5">
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-5 rounded-2xl border border-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">
                Horizonte Temporal Selecionado
              </span>
              <h4 className="text-base font-extrabold text-slate-900 font-['Outfit'] mt-0.5">
                {currentHorizon.title}
              </h4>
              <p className="text-xs text-slate-600 mt-1">{currentHorizon.horizonDesc}</p>
            </div>

            <div className="text-right sm:border-l sm:border-blue-200/80 sm:pl-4 shrink-0">
              <span className="text-[10px] text-slate-500 font-semibold block">
                Nível Alvo Esperado:
              </span>
              <span className="text-xs font-black text-blue-800 bg-white px-3 py-1 rounded-xl border border-blue-200 mt-1 inline-block">
                {currentHorizon.targetLevel}
              </span>
            </div>
          </div>

          {/* Metas Pedagógicas Claras */}
          <div className="space-y-2">
            <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
              <Target className="w-4 h-4 text-emerald-600" />
              <span>Metas Pedagógicas Claras para o Período</span>
            </span>
            <div className="space-y-2">
              {currentHorizon.pedagogicalGoals.map((goal, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-slate-50 rounded-xl border border-slate-200/70 text-xs text-slate-700 flex items-center gap-2.5"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{goal}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Competências-Foco da Matriz ATIVA */}
          <div className="space-y-2">
            <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Competências-Foco da Matriz ATIVA</span>
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {currentHorizon.focusSkills.map((sk) => (
                <div
                  key={sk.code}
                  className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/40 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-extrabold text-[10px] px-1.5 py-0.5 rounded bg-blue-600 text-white">
                        {sk.code}
                      </span>
                      <span className="font-bold text-xs text-slate-900">{sk.name}</span>
                    </div>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Trilha: {sk.track}
                    </span>
                  </div>

                  {onNavigateToPlannerWithSkill && (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateToPlannerWithSkill(sk.code);
                        onClose();
                      }}
                      className="text-[11px] font-bold text-blue-700 hover:text-blue-900 bg-white px-2.5 py-1 rounded-lg border border-blue-200 shrink-0 cursor-pointer"
                    >
                      Planejar Aula
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Sugestões de Intervenção Didática & Andaime (Scaffolding) */}
          <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-amber-900">
              <Compass className="w-4 h-4 text-amber-600" />
              <span>Sugestão de Intervenção Didática & Andaime Pedagógico (Scaffolding):</span>
            </div>
            <p className="text-slate-700 leading-relaxed">{currentHorizon.didacticIntervention}</p>
            <p className="text-slate-600 italic bg-white p-2.5 rounded-xl border border-amber-200/60">
              <strong>Dica prática de mediação:</strong> {currentHorizon.scaffoldingTip}
            </p>
          </div>
        </div>

        {/* Footer actions */}
        <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition cursor-pointer"
          >
            Fechar Planejamento
          </button>
        </div>
      </div>
    </div>
  );
};
