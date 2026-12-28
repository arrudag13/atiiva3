export type UserRole =
  | 'ADMIN'
  | 'DIRETOR'
  | 'COORDENADOR'
  | 'PROFESSOR'
  | 'ALUNO'
  | 'admin'
  | 'director'
  | 'coordinator'
  | 'teacher'
  | 'student';

export type StudentLevel =
  | 'Desbravador'
  | 'Mochileiro'
  | 'Navegador'
  | 'Mergulhador'
  | 'Alpinista'
  | 'Aviador'
  | 'Astronauta';

export type KnowledgeTrack =
  | 'Leitura'
  | 'Matemática'
  | 'Redação'
  | 'Inglês'
  | 'Descoberta'
  | 'Habilidades para a Vida'
  | 'Linguagens';

export type MAPATargetType = 'class' | 'student' | 'group';

export type MAPAStatus = 'Agendado' | 'Aplicado' | 'Em Andamento';

export interface OrganizationAddress {
  street?: string;
  number?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  zipCode?: string;
}

export interface Organization {
  id: string;
  name: string;
  cnpj?: string;
  phone?: string;
  email?: string;
  contact_person?: string;
  address?: OrganizationAddress;
  created_at?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  /** E-mail pessoal/institucional de contato da equipe (o login de acesso é sempre o @atiiva.com em `email`). */
  contact_email?: string;
  googleEmail?: string;
  role: UserRole;
  schoolName: string;
  school_id?: string;
  avatar: string;
  specialty?: string;
  studentId?: string; // If role is ALUNO
  registration_number?: string; // Standard 'ATV-YYYY-XXXX'
  allowedTeams?: string[]; // Array of class_ids ('*' for all)
  status?: 'active' | 'blocked';
  temporaryPassword?: string;
  /** Credencial emitida apenas uma vez na resposta de criação (nunca persistida em texto puro). */
  issued_credential?: string;
  phone?: string;
  age?: number;
  birth_date?: string; // Formato ISO YYYY-MM-DD (usado para cálculo automático de idade no MAPA)
  isExternalGuest?: boolean; // Unregistered Google login in read-only teacher demo mode
  created_at?: string;
}

export interface BulkStudentInputRow {
  name: string;
  birth_date?: string;
  email?: string;
}

export interface BulkStudentCreatedRecord {
  user: User;
  student: Student;
  registration_number: string;
  pin: string;
  birth_date?: string;
  age: number;
}

export interface BulkStudentCreationResponse {
  count: number;
  school_id: string;
  school_name: string;
  class_id: string;
  class_name: string;
  created: BulkStudentCreatedRecord[];
  errors: Array<{ line: number; name?: string; error: string }>;
}

export interface PedagogicalComment {
  id: string;
  activity_id: string;
  user_id: string;
  user_name: string;
  user_role: UserRole;
  user_avatar?: string;
  content: string;
  created_at: string;
}

export interface ClassRoom {
  id: string;
  name: string;
  teacher_id: string;
  grade_level: string;
  shift: 'Matutino' | 'Vespertino' | 'Integral' | 'Noturno';
  academic_year: number;
  school_id?: string;
  school_name?: string;
}

export interface Student {
  id: string;
  name: string;
  class_id: string;
  current_level: StudentLevel;
  avatar: string;
  registration_number: string;
  birth_date?: string;
  age?: number;
  last_assessment_score?: number;
  mastered_skills: string[];
  /** Nível obtido por trilha cognitiva do MAPA (Leitura, Matemática, Redação, Inglês). */
  track_levels?: Partial<Record<KnowledgeTrack, StudentLevel>>;
}

export interface StudentSkill {
  student_id: string;
  skill_code: string;
  mastered: boolean;
  conquest_date: string;
}

export interface ActivityGuide {
  preparation: string;
  first_moment: string;
  second_moment: string;
  review: string;
}

export interface ActivityDifferentiation {
  support: string;
  challenge: string;
}

export interface Activity {
  id: string;
  skill_code: string;
  target_skill_code?: string;
  skill_name: string;
  description: string;
  activity_name: string;
  title?: string;
  track: KnowledgeTrack;
  required_level: StudentLevel;
  full_guide: ActivityGuide;
  materials: string | string[];
  duration_minutes: number;
  age_group: string;
  suggested_group_size: string;
  differentiation?: ActivityDifferentiation;
  character_mascot?: string;
  created_by_ai?: boolean;
  class_id?: string;
  assigned_student_ids?: string[];
}

export interface MAPAAssessment {
  id: string;
  title: string;
  class_id: string;
  teacher_id?: string;
  target_type: MAPATargetType;
  target_ids: string[];
  track: KnowledgeTrack;
  skill_codes: string[];
  status: MAPAStatus;
  scheduled_date?: string;
  applied_at?: string;
  notes?: string;
  /** IDs dos alunos que já concluíram esta trilha/avaliação (evita reabertura individual em MAPAs de turma/grupo). */
  completed_student_ids?: string[];
  /** Status por estudante nesta avaliação ('completed' | 'in_progress'). */
  student_statuses?: Record<string, 'completed' | 'in_progress'>;
}

export interface MAPAResult {
  id: string;
  assessment_id: string;
  student_id: string;
  score: number;
  mastered_skills: string[];
  previous_level: StudentLevel;
  new_recommended_level: StudentLevel;
  teacher_notes?: string;
  evaluation_date: string;
}

export interface AttendanceRecord {
  id: string;
  class_id: string;
  date: string;
  present_student_ids: string[];
  notes?: string;
  recorded_by?: string;
}

export interface PortfolioItem {
  id: string;
  student_id: string;
  student?: Student;
  title: string;
  description: string;
  pedagogical_opinion: string;
  media_url?: string;
  media_type?: 'image' | 'video' | 'document';
  date: string;
  teacher?: {
    id: string;
    name: string;
    avatar: string;
  };
  tags?: string[];
  track?: KnowledgeTrack;
  skill_codes?: string[];
  status?: string;
  source?: 'portfolio' | 'lesson_checkin' | 'lesson_plan' | 'custom_activity';
  class_name?: string;
}

export type MapaQuestionFormat =
  | 'multiple_choice'
  | 'visual_svg'
  | 'audio_listen'
  | 'speech_record';

export type MapaAudioLang = 'pt-BR' | 'en-US';

export interface MapaQuestion {
  id: string;
  competencyCode: string;
  track: KnowledgeTrack;
  level: StudentLevel;
  stem: string;
  format?: MapaQuestionFormat;
  options?: string[];
  correctIndex?: number;
  explanation: string;
  visualSvg?: string;
  audioText?: string;
  audioLang?: MapaAudioLang;
  expectedSpeech?: string;
  speechRubric?: string;
}

export interface SpeechEvaluationResult {
  mastered: boolean;
  score: number;
  feedback: string;
}

export interface AdaptiveQuestion {
  id: string;
  skill_code: string;
  skill_name: string;
  track: KnowledgeTrack;
  level: StudentLevel;
  statement: string;
  options: {
    id: string;
    text: string;
  }[];
  correct_option_id: string;
  explanation: string;
  format?: MapaQuestionFormat;
  visual_svg?: string;
  audio_text?: string;
  audio_lang?: MapaAudioLang;
  expected_speech?: string;
  speech_rubric?: string;
}

export interface AdaptiveHistoryItem {
  question_id: string;
  skill_code: string;
  is_correct: boolean;
  timestamp: string;
  selected_option_id?: string;
  selected_option_text?: string;
  correct_option_id?: string;
  correct_option_text?: string;
  statement?: string;
  skill_name?: string;
  level?: StudentLevel;
  format?: MapaQuestionFormat;
  explanation?: string;
  visual_svg?: string;
  evaluation_mode?: 'option' | 'speech_ai' | 'presencial';
  speech_score?: number;
  speech_feedback?: string;
}

export interface AdaptiveTestSession {
  id: string;
  assessment_id: string;
  student_id: string;
  track: KnowledgeTrack;
  current_skill_index: number;
  tested_skills: string[];
  skill_consecutive_hits: Record<string, number>;
  skill_consecutive_misses: Record<string, number>;
  is_finished: boolean;
  started_at?: string;
  finished_at?: string;
  detected_zdp?: {
    mastered_skill: string;
    proximal_skill: string;
    new_level: StudentLevel;
    score: number;
    rationale: string;
  };
  history: AdaptiveHistoryItem[];
}

export interface LearningPlanHorizon {
  horizon: '6_meses' | '2_meses' | '1_mes' | '15_dias' | '1_semana';
  title: string;
  goals: string[];
  focus_competencies: string[];
  recommended_activities: string[];
  monitoring_notes: string;
}

export interface ZDPRecommendationResponse {
  activity?: Activity;
  recommended_activity?: Activity;
  studentsAnalyzed: {
    studentId: string;
    studentName: string;
    currentLevel: StudentLevel;
    levelDistance: number;
    differentiationTip: string;
  }[];
  vysgotskySummary: {
    actualDevelopmentLevel: string;
    proximalTargetLevel: string;
    scaffoldingAdvice: string;
  };
}

export const LEVEL_ORDER: StudentLevel[] = [
  'Desbravador',
  'Mochileiro',
  'Navegador',
  'Mergulhador',
  'Alpinista',
  'Aviador',
  'Astronauta',
];

export const LEVEL_METADATA: Record<
  StudentLevel,
  {
    grade: string;
    gradeRange: string;
    colorHex: string;
    bgBadge: string;
    description: string;
    mascot: string;
  }
> = {
  Desbravador: {
    grade: '1º e 2º Ano',
    gradeRange: '1º e 2º Ano EF',
    colorHex: '#3b82f6',
    bgBadge: 'bg-blue-50 text-blue-700 border-blue-200',
    description: 'Consciência fonológica, decodificação silábica e números no cotidiano.',
    mascot: 'Guima',
  },
  Mochileiro: {
    grade: '3º Ano',
    gradeRange: '3º Ano EF',
    colorHex: '#10b981',
    bgBadge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    description: 'Fluência leitora inicial, fatos da subtração, multiplicação e textos informativos.',
    mascot: 'Cléo',
  },
  Navegador: {
    grade: '4º Ano',
    gradeRange: '4º Ano EF',
    colorHex: '#06b6d4',
    bgBadge: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    description: 'Inferência textual, divisão exata, grandezas, medidas e narrativas.',
    mascot: 'Sydney',
  },
  Mergulhador: {
    grade: '5º Ano',
    gradeRange: '5º Ano EF',
    colorHex: '#14b8a6',
    bgBadge: 'bg-teal-50 text-teal-700 border-teal-200',
    description: 'Frações, decimais, interpretação crítica e produção de texto estruturada.',
    mascot: 'Ada',
  },
  Alpinista: {
    grade: '6º Ano',
    gradeRange: '6º Ano EF',
    colorHex: '#f59e0b',
    bgBadge: 'bg-amber-50 text-amber-700 border-amber-200',
    description: 'Números racionais, equações iniciais, gramática contextual e argumentação.',
    mascot: 'Édgar',
  },
  Aviador: {
    grade: '7º Ano',
    gradeRange: '7º Ano EF',
    colorHex: '#f97316',
    bgBadge: 'bg-orange-50 text-orange-700 border-orange-200',
    description: 'Álgebra, proporção, regra de três, gêneros jornalísticos e síntese textual.',
    mascot: 'Garu',
  },
  Astronauta: {
    grade: '8º e 9º Ano',
    gradeRange: '8º e 9º Ano EF',
    colorHex: '#8b5cf6',
    bgBadge: 'bg-purple-50 text-purple-700 border-purple-200',
    description: 'Geometria avançada, funções, pensamento crítico refinado e liderança cidadã.',
    mascot: 'Ali',
  },
};

export interface ExecutionStep {
  stepNumber: number;
  title: string;
  durationMinutes?: number;
  instruction: string;
}

export interface MediaResourceItem {
  type: 'youtube' | 'drive' | 'link';
  url: string;
  youtubeId?: string;
  label: string;
}

export interface LessonMomentActivity {
  moment: 1 | 2 | 3 | 4;
  moment_name: string;
  activity_id?: string;
  activity_name: string;
  skill_code?: string;
  skill_name?: string;
  track?: KnowledgeTrack;
  duration_minutes: number;
  materials?: string | string[];
  description: string;
  step_by_step?: string[];
  execution_steps?: ExecutionStep[];
  scaffolding?: string;
  challenge?: string;
  requires_printable_sheet?: boolean;
  links?: string;
  media_resources?: MediaResourceItem[];
  created_by_ai?: boolean;
  used_fallback?: boolean;
}

export interface CustomActivityRecord {
  id: string;
  school_id: string;
  created_by_user_id: string;
  created_by_name?: string;
  created_at: string;
  track: KnowledgeTrack;
  skill_code: string;
  skill_name?: string;
  title: string;
  description: string;
  materials: string;
  duration_minutes: number;
  required_level: StudentLevel;
  target_group_size: string;
  execution_steps: ExecutionStep[];
  scaffolding?: string;
  challenge?: string;
  links?: string;
  media_resources: MediaResourceItem[];
  requires_printable_sheet?: boolean;
  created_by_ai: boolean;
}

export interface LessonPlanCheckinRecord {
  id: string;
  plan_id: string;
  class_id: string;
  teacher_id: string;
  teacher_name: string;
  present_student_ids: string[];
  mastered_by_student: Record<string, string[]>;
  teacher_observation: string;
  completed_at: string;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor_user_id: string;
  actor_role: string;
  actor_email?: string;
  school_id: string;
  action: string;
  resource_type: string;
  resource_id: string;
  ip_address?: string;
  metadata?: Record<string, unknown>;
}

export interface LessonPlan {
  id: string;
  title: string;
  class_id: string;
  class_name: string;
  teacher_id?: string;
  teacher_name?: string;
  date: string;
  week_range?: string;
  target_student_ids: string[];
  target_student_names: string[];
  primary_track: KnowledgeTrack;
  target_skills: string[];
  total_duration_minutes: number;
  moments: {
    moment1: LessonMomentActivity;
    moment2: LessonMomentActivity;
    moment3: LessonMomentActivity;
    moment4: LessonMomentActivity;
  };
  general_notes?: string;
  google_sheets_url?: string;
  google_sheets_synced?: boolean;
  archived?: boolean;
  archive_status?: 'active' | 'auto_archived';
  checkins?: LessonPlanCheckinRecord[];
  last_checkin_at?: string;
  created_at: string;
}

/**
 * Verifica se um usuário possui acesso exclusivo ao Painel de Administração Global.
 * Restrito estritamente a administradores do sistema (ADMIN ou conta master).
 */
export const hasAdminAccess = (user: User | null | undefined): boolean => {
  if (!user) return false;
  const role = (user.role || '').toUpperCase();
  const email = (user.email || '').toLowerCase().trim();
  const googleEmail = (user.googleEmail || '').toLowerCase().trim();
  return (
    role === 'ADMIN' ||
    email === 'luiz@atiiva.com' ||
    googleEmail === 'luiz@atiiva.com' ||
    googleEmail === 'luizarrudag13@gmail.com' ||
    user.id === 'user-admin'
  );
};

export interface ZdpPlannerPrefill {
  prefillId: string;
  classId: string;
  studentIds: string[];
  studentNames: string[];
  track: KnowledgeTrack;
  requestedTrack?: string;
  targetSkills: string[];
  recommendedLevel: StudentLevel;
  groupName: string;
  groupType: 'DUPLA' | 'TRIO';
  pedagogicalRationale?: string;
  initialMoment3Activity?: {
    id: string;
    title: string;
    competencies: string[];
    primaryCompetency: string;
    track: KnowledgeTrack;
    recommendedLevel: StudentLevel;
    groupSize: string;
    durationMinutes: number;
    requiresPrintableSheet: boolean;
    objective: string;
    materials: string;
  };
}

