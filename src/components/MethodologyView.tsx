import React, { useState } from 'react';
import {
  BookOpen,
  Compass,
  CheckCircle2,
  Sparkles,
  Layers,
  Award,
  Globe,
  HeartHandshake,
  Calculator,
  PenTool,
  Search,
  Filter,
  Users,
} from 'lucide-react';
import {
  ATIVA_COMPETENCY_TREE,
  ATIVA_TRACKS,
  ATIVA_METHODOLOGY_STEPS,
} from '../data/ativaMatrix.ts';
import { LEVEL_METADATA, LEVEL_ORDER } from '../types/index.ts';
import type { KnowledgeTrack, StudentLevel } from '../types/index.ts';
import { LevelBadge } from './LevelBadge.tsx';
import { ODSBadge } from './ODSBadge.tsx';

export const MethodologyView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'matrix' | 'levels' | 'moments' | 'vygotsky'>('matrix');
  const [selectedTrack, setSelectedTrack] = useState<KnowledgeTrack | 'all'>('all');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredCompetencies = ATIVA_COMPETENCY_TREE.filter((comp) => {
    const matchTrack = selectedTrack === 'all' || comp.track === selectedTrack;
    const matchLevel = selectedLevel === 'all' || comp.level === selectedLevel;
    const matchSearch =
      comp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      comp.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      comp.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchTrack && matchLevel && matchSearch;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white p-6 sm:p-8 rounded-3xl shadow-lg border border-blue-800/40 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30">
                Diretrizes Pedagógicas Oficiais
              </span>
              <ODSBadge compact />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight font-['Outfit']">
              Guia Metodológico ATIVA
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Consulte a matriz completa com todas as trilhas e competências pedagógicas, fundamentadas na Teoria Histórico-Cultural de Lev Vygotsky, na BNCC e no ODS 4 da ONU.
            </p>
          </div>

          <div className="shrink-0 flex flex-col gap-2">
            <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-xs border border-white/15 text-center">
              <span className="text-2xl font-black text-amber-400 font-['Outfit'] block">
                {ATIVA_COMPETENCY_TREE.length}
              </span>
              <span className="text-[11px] text-slate-300 font-medium">
                Competências Mapeadas
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="bg-white rounded-3xl p-2 border border-slate-200/90 shadow-xs flex flex-wrap gap-1.5">
        {[
          { id: 'matrix' as const, label: 'Matriz Completa de Competências', icon: Layers },
          { id: 'levels' as const, label: 'Os 7 Níveis de Desenvolvimento', icon: Award },
          { id: 'moments' as const, label: 'Os 4 Momentos da Metodologia', icon: Compass },
          { id: 'vygotsky' as const, label: 'Fundamentação Vygotsky & ODS 4', icon: BookOpen },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: MATRIZ COMPLETA DE COMPETÊNCIAS */}
      {activeTab === 'matrix' && (
        <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-extrabold text-base text-slate-900 font-['Outfit']">
                Todas as Trilhas & Competências da Matriz ATIVA
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Exibindo {filteredCompetencies.length} de {ATIVA_COMPETENCY_TREE.length} competências
              </p>
            </div>

            {/* Filter Search */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por código ou descrição..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Track Filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              onClick={() => setSelectedTrack('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition cursor-pointer ${
                selectedTrack === 'all'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Todas as Trilhas
            </button>
            {ATIVA_TRACKS.map((t) => (
              <button
                key={t.id}
                onClick={() => setSelectedTrack(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition cursor-pointer ${
                  selectedTrack === t.id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>

          {/* Level Filter */}
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-slate-500">Filtrar por Nível:</span>
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className="text-xs font-semibold p-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 cursor-pointer"
            >
              <option value="all">Todos os Níveis</option>
              {LEVEL_ORDER.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          {/* Competencies Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                  <th className="pb-3 px-3">Código</th>
                  <th className="pb-3 px-3">Competência</th>
                  <th className="pb-3 px-3">Trilha</th>
                  <th className="pb-3 px-3">Nível Sugerido</th>
                  <th className="pb-3 px-3">BNCC Alinhada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCompetencies.map((comp) => (
                  <tr key={comp.code} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-3">
                      <span className="font-black px-2 py-0.5 rounded-md bg-slate-100 text-blue-700 border border-slate-200 font-mono text-[11px]">
                        {comp.code}
                      </span>
                    </td>
                    <td className="py-3 px-3 max-w-md">
                      <p className="font-bold text-slate-900 text-xs">{comp.name}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                        {comp.description}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 font-semibold text-[10px]">
                        {comp.track}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <LevelBadge level={comp.level} size="sm" />
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                        {comp.bncc_code || 'BNCC Transversal'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: OS 7 NÍVEIS DE DESENVOLVIMENTO */}
      {activeTab === 'levels' && (
        <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs space-y-6">
          <div>
            <h3 className="font-extrabold text-base text-slate-900 font-['Outfit']">
              Os 7 Níveis da Jornada de Desenvolvimento ATIVA
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Escala progressiva inspirada no desenvolvimento potencial de Lev Vygotsky
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {LEVEL_ORDER.map((level, idx) => {
              const meta = LEVEL_METADATA[level];
              return (
                <div
                  key={level}
                  className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:shadow-xs transition space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Nível {idx + 1}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700">
                      {meta.gradeRange}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <LevelBadge level={level} size="md" />
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {meta.description}
                  </p>

                  <div className="pt-2 border-t border-slate-200/60 text-[11px] text-slate-500 font-medium">
                    Ano sugerido: <strong className="text-slate-800">{meta.grade}</strong>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: OS 4 MOMENTOS DA METODOLOGIA ATIVA */}
      {activeTab === 'moments' && (
        <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs space-y-6">
          <div>
            <h3 className="font-extrabold text-base text-slate-900 font-['Outfit']">
              Os 4 Momentos da Aula ATIVA
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Arquitetura didática estruturada para engajamento, exploração concreta e síntese
            </p>
          </div>

          <div className="space-y-4">
            {ATIVA_METHODOLOGY_STEPS.map((step, idx) => (
              <div
                key={idx}
                className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-blue-300 transition space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-xl bg-blue-600 text-white font-extrabold flex items-center justify-center text-xs">
                      {step.step}
                    </span>
                    <h4 className="font-bold text-sm text-slate-900">{step.name}</h4>
                  </div>
                  <span className="text-xs font-black text-blue-700 bg-blue-50 px-3 py-1 rounded-full border border-blue-200">
                    {step.duration}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed pl-11">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: FUNDAMENTAÇÃO TEÓRICA LEV VYGOTSKY & ODS 4 */}
      {activeTab === 'vygotsky' && (
        <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-blue-50/50 border border-blue-200 space-y-3">
              <div className="flex items-center gap-2 text-blue-900 font-extrabold text-sm">
                <Compass className="w-5 h-5 text-blue-600" />
                <span>Teoria Histórico-Cultural de Lev Vygotsky</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                Vygotsky definiu a <strong>Zona de Desenvolvimento Proximal (ZDP)</strong> como a distância entre o nível de desenvolvimento real (o que a criança resolve sozinha) e o nível de desenvolvimento potencial (o que resolve sob mediação de um adulto ou colega mais experiente).
              </p>
              <p className="text-xs text-slate-700 leading-relaxed">
                Na plataforma ATIVA, o teste adaptativo MAPA diagnostica a fronteira exata da ZDP através do critério de parada automatizado, permitindo que o professor aplique andaimes didáticos ajustados.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-rose-50/50 border border-rose-200 space-y-3">
              <div className="flex items-center gap-2 text-rose-950 font-extrabold text-sm">
                <BookOpen className="w-5 h-5 text-rose-600" />
                <span>ODS 4 da ONU • Educação de Qualidade</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                O Objetivo de Desenvolvimento Sustentável 4 busca <em>"assegurar a educação inclusiva e equitativa de qualidade, e promover oportunidades de aprendizagem ao longo da vida para todos"</em>.
              </p>
              <p className="text-xs text-slate-700 leading-relaxed">
                A ATIVA combate a exclusão e o abandono escolar fornecendo personalização do ensino, acompanhamento contínuo de assiduidade e valorização da aprendizagem ativa para todos os estudantes.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
