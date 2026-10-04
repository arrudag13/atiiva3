import type { Activity, KnowledgeTrack, StudentLevel } from '../types/index.ts';
import { ATIVA_COMPETENCY_TREE } from './ativaMatrix.ts';
import {
  type ArticulatedCompetency,
  type BancoDeRecursosAtividadeItem,
  type RawBancoDeRecursosItem,
  dataService,
  normalizeActivityItem,
  normalizeSkillCode,
  deduceTrackFromCode,
  normalizeStudentLevel,
} from '../services/dataService.ts';

export type {
  ArticulatedCompetency,
  BancoDeRecursosAtividadeItem,
  RawBancoDeRecursosItem,
};

// =========================================================================
// 1. BASE DE COMPETÊNCIAS RELACIONAL
// =========================================================================
export interface BancoDeRecursosCompetenciaItem {
  ID: string;
  Skil_ID: string;
  Competencia: string;
  Descricao_da_competencia: string;
  Trilha: KnowledgeTrack;
  Nivel: StudentLevel;
}

export const Banco_de_Recursos_Competencia: BancoDeRecursosCompetenciaItem[] = ATIVA_COMPETENCY_TREE.map(
  (comp, index) => ({
    ID: `COMP-${String(index + 1).padStart(3, '0')}`,
    Skil_ID: comp.code,
    Competencia: comp.name,
    Descricao_da_competencia: comp.description,
    Trilha: comp.track,
    Nivel: comp.level,
  })
);

// =========================================================================
// 2. COMPETÊNCIAS ARTICULADAS (Focal, Apoio, Desafio - ZDP Vygotsky)
// =========================================================================
export function getArticulatedCompetenciesForSkill(
  primaryCode: string,
  track: KnowledgeTrack
): ArticulatedCompetency[] {
  const normPrimary = normalizeSkillCode(primaryCode);
  const primaryNode =
    ATIVA_COMPETENCY_TREE.find((c) => normalizeSkillCode(c.code) === normPrimary) ||
    ATIVA_COMPETENCY_TREE.find((c) => c.track === track) ||
    ATIVA_COMPETENCY_TREE[0];

  let trackNodes = ATIVA_COMPETENCY_TREE.filter((c) => c.track === track);
  if (trackNodes.length === 0) {
    trackNodes = ATIVA_COMPETENCY_TREE.filter((c) => c.track === 'Habilidades para a Vida');
  }

  const focal: ArticulatedCompetency = {
    code: primaryCode,
    name: primaryNode ? primaryNode.name : 'Competência Focal da Aula',
    role: 'focal',
    differentiation_note: 'Foco central da intervenção pedagógica e mediação direta',
  };

  const currentIdx = trackNodes.findIndex((c) => normalizeSkillCode(c.code) === normPrimary);

  let apoioNode = currentIdx > 0 ? trackNodes[currentIdx - 1] : null;
  let desafioNode = currentIdx >= 0 && currentIdx < trackNodes.length - 1 ? trackNodes[currentIdx + 1] : null;

  if (!apoioNode && trackNodes.length > 1) {
    apoioNode = trackNodes.find((c) => normalizeSkillCode(c.code) !== normPrimary) || null;
  }
  if (!desafioNode && trackNodes.length > 2) {
    desafioNode = trackNodes.filter((c) => normalizeSkillCode(c.code) !== normPrimary && c.code !== apoioNode?.code)[0] || null;
  }

  const result: ArticulatedCompetency[] = [focal];

  if (apoioNode && apoioNode.code !== focal.code) {
    result.push({
      code: apoioNode.code,
      name: apoioNode.name,
      role: 'apoio',
      differentiation_note: 'Diferenciação para nivelamento, suporte e ZDP proximal',
    });
  }

  if (desafioNode && desafioNode.code !== focal.code && desafioNode.code !== apoioNode?.code) {
    result.push({
      code: desafioNode.code,
      name: desafioNode.name,
      role: 'desafio',
      differentiation_note: 'Diferenciação para aprofundamento e extensão cognitiva',
    });
  }

  return result;
}

// =========================================================================
// 3. BASE DE ATIVIDADES DINÂMICA
// A base estática de demonstração (seed de 34 itens) foi permanentemente
// abandonada. O banco agora consome exclusivamente os arquivos JSON completos:
// banco_recursos_12k.json e banco_de_competencia.json via dataService.
// =========================================================================

export const Banco_de_Recursos_Atividades: BancoDeRecursosAtividadeItem[] = [];

/**
 * Função legado para retrocompatibilidade: agora delega para busca rápida síncrona
 * enquanto a busca principal ocorre de forma assíncrona paginada no Planejador.
 */
export function getActivitiesFromBank(
  moment: 1 | 2 | 3 | 4,
  competencyCodes?: string | string[],
  track?: KnowledgeTrack
): BancoDeRecursosAtividadeItem[] {
  // Retorna vazio por padrão se chamado antes do carregamento assíncrono.
  // O carrossel do Planejador agora utiliza dataService.searchActivities com lazy loading.
  return [];
}

/**
 * Converte um item da Base de Atividades para a interface padrão Activity da plataforma
 */
export function convertResourceToActivity(resource: BancoDeRecursosAtividadeItem): Activity {
  return {
    id: resource.ID,
    skill_code: resource.Skil_ID,
    target_skill_code: resource.Skil_ID,
    skill_name: resource.Competencia,
    activity_name: resource.Nome_da_Atividade,
    title: resource.Nome_da_Atividade,
    description: resource.Objetivos_da_Atividade,
    track: resource.track || deduceTrackFromCode(resource.Skil_ID, resource.Trilha),
    required_level: resource.required_level || resource.Nivel,
    duration_minutes: resource.Duracao_sugerida || resource.suggested_duration_minutes || 35,
    age_group: '7 a 10 anos',
    suggested_group_size: resource.Quantidade_de_alunos || resource.target_group_size || 'Pequenos grupos',
    character_mascot: resource.Mascote || 'Guima',
    materials: resource.materials || (resource.Materiais ? resource.Materiais.split(',').map((s) => s.trim()) : ['Materiais didáticos ATIVA']),
    full_guide: {
      preparation: resource.Momento_alocado === 1 ? resource.Objetivos_da_Atividade : 'Organizar materiais concretos e fichas didáticas.',
      first_moment: resource.Momento_alocado === 2 ? resource.Objetivos_da_Atividade : 'Acolhimento com o mascote e ativação de conhecimentos prévios.',
      second_moment: resource.Momento_alocado === 3 ? resource.Objetivos_da_Atividade : 'Laboratório prático colaborativo em duplas ou grupos.',
      review: resource.Momento_alocado === 4 ? resource.Objetivos_da_Atividade : 'Mural coletivo e registro individual no portfólio pedagógico.',
    },
    differentiation: {
      support: resource.Scaffolding || resource.scaffolding || 'Oferecer pistas visuais e tutoria entre pares.',
      challenge: resource.Challenge || resource.challenge || 'Propor criação de um novo problema correlato ou expansão autônoma.',
    },
  };
}

export type ResourceBankActivity = BancoDeRecursosAtividadeItem;
export const BANCO_DE_RECURSOS_ATIVIDADES = Banco_de_Recursos_Atividades;
export { normalizeActivityItem, normalizeSkillCode, deduceTrackFromCode, normalizeStudentLevel };
