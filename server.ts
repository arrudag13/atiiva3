import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import swaggerUi from 'swagger-ui-express';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  SEED_ACTIVITIES,
} from './src/data/seedData.ts';
import { ATIVA_COMPETENCY_TREE, ATIVA_TRACKS } from './src/data/ativaMatrix.ts';
import {
  ALL_COMPETENCY_ACTIVITIES,
  COMPREHENSIVE_QUESTIONS,
  getNextUnaskedQuestion,
  getOrderedSkillsForTrack,
  getQuestionsForSkill,
  getStartingSkillForStudent,
} from './src/data/allCompetencyBank.ts';
import {
  initializeAdaptiveSession,
  processAdaptiveAnswer,
} from './src/data/adaptiveEngine.ts';
import type {
  Activity,
  AdaptiveQuestion,
  AdaptiveTestSession,
  AttendanceRecord,
  ClassRoom,
  LessonPlan,
  LessonPlanCheckinRecord,
  MAPAAssessment,
  MAPAResult,
  Organization,
  PedagogicalComment,
  PortfolioItem,
  Student,
  StudentLevel,
  User,
  KnowledgeTrack,
} from './src/types/index.ts';
import {
  sanitizeCompetencyCatalog,
  sanitizeDescobertaBank,
  sanitizeTrackActivityBank,
  sanitizeAcolhimentoBank,
  normalizeSkillCode,
  getReconciledSkillCodes,
  normalizeStudentGroupSize,
  detectRequiresPrintableSheet,
  parseStructuredActivityObjectives,
  sanitizeUser,
  sanitizeUsers,
  verifyPasswordScrypt,
} from './server/dataSanitizer.ts';
import { anonymizeForAI, scrubPiiFromText } from './server/aiPrivacy.ts';
import {
  ZdpAdaptRequestSchema,
  ZdpRadarQuerySchema,
  buildClassZdpRadarFromRepository,
  generatePrintableSheetWithRepository,
  generateZdpAdaptationWithRepository,
  normalizeTrackParameter,
} from './server/pedagogyEngine.ts';
import {
  getDataRepository,
  type ServerUserRecord,
} from './server/repositories/index.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '15mb' }));

// =============================================================================
// HARDENING DE PRODUÇÃO: HEADERS DE SEGURANÇA HTTP
// =============================================================================
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Em produção ou em todas as rotas de API, reforça proteção contra clickjacking
  // (em desenvolvimento, preserva renderização do preview em iframe no /).
  if (req.path.startsWith('/api') || process.env.NODE_ENV === 'production') {
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  }
  next();
});

// =============================================================================
// REPOSITORY PATTERN: INSTÂNCIA DESACOPLADA (DB_PROVIDER || 'json')
// =============================================================================

const repo = getDataRepository();

const dbActivities: Activity[] = [
  ...SEED_ACTIVITIES,
  ...ALL_COMPETENCY_ACTIVITIES.filter(
    (a) => !SEED_ACTIVITIES.some((sa) => sa.skill_code === a.skill_code)
  ),
];

export interface SchoolScopeContext {
  isGlobalAdmin: boolean;
  schoolId: string;
  allowedTeams: string[];
  allowedClassIds: Set<string>;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: ServerUserRecord;
      schoolScope?: SchoolScopeContext;
    }
  }
}

function resolveUserSchoolId(user: Partial<User>): string {
  return repo.resolveUserSchoolId(user);
}

function getRequestIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

/**
 * Verifica a senha do usuário exclusivamente por hash + salt usando
 * `crypto.scryptSync` e `crypto.timingSafeEqual` (sem nenhuma comparação em texto puro).
 */
function verifyUserPassword(user: ServerUserRecord | undefined, candidatePassword?: string): boolean {
  if (!user || !candidatePassword) return false;
  const cleanPass = String(candidatePassword).trim();
  if (!cleanPass) return false;

  if (user.passwordHash && verifyPasswordScrypt(cleanPass, user.passwordHash)) {
    return true;
  }

  if (Array.isArray(user.demoFallbackHashes)) {
    for (const fallbackHash of user.demoFallbackHashes) {
      if (verifyPasswordScrypt(cleanPass, fallbackHash)) {
        return true;
      }
    }
  }

  return false;
}

export interface ActiveSessionRecord {
  userId: string;
  createdAt: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas
export const activeSessions = new Map<string, ActiveSessionRecord>();

function issueSessionToken(userId: string): string {
  const now = Date.now();
  for (const [tok, sess] of activeSessions.entries()) {
    if (sess.expiresAt <= now) {
      activeSessions.delete(tok);
    }
  }

  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, {
    userId,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  return token;
}

function revokeSessionToken(token?: string): boolean {
  if (!token) return false;
  return activeSessions.delete(token);
}

function extractBearerToken(req: Request): string | null {
  const authHeader = (req.header('authorization') || '').trim();
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token || null;
}

function hydrateLessonPlan(plan: LessonPlan): LessonPlan {
  return repo.hydrateLessonPlan(plan);
}

// Google GenAI initialization for server-side AI activity generation
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// =============================================================================
// 2. MIDDLEWARES EXPRESS DEDICADOS (RBAC + MULTI-TENANT)
// =============================================================================

function extractUserFromRequest(req: Request): ServerUserRecord | undefined {
  const token = extractBearerToken(req);
  if (!token) return undefined;

  const session = activeSessions.get(token);
  if (!session) return undefined;

  if (session.expiresAt <= Date.now()) {
    activeSessions.delete(token);
    return undefined;
  }

  return repo.findUserById(session.userId);
}

/**
 * Middleware `requireAuth`: exige sessão válida via `Authorization: Bearer <token>`
 * validada exclusivamente contra o `Map` em memória no servidor (sem confiar em `x-user-id`/`x-teacher-id`).
 */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = extractUserFromRequest(req);
  if (!user) {
    return res.status(401).json({
      error: 'Não autenticado: Token de sessão ausente, expirado ou inválido. Faça login novamente.',
    });
  }

  if (user.status === 'blocked') {
    return res.status(403).json({
      error: 'Acesso bloqueado: As credenciais desta conta foram revogadas pelo Administrador Global do Sistema.',
    });
  }

  req.authUser = user;
  next();
}

/**
 * Middleware `requireWriteAccess`: bloqueia com HTTP 403 Forbidden qualquer operação
 * `POST`, `PUT`, `PATCH` ou `DELETE` executada por usuários com `isExternalGuest: true`
 * (Professor Convidado / Modo Visualização) ou `role === 'ALUNO'` em rotas docentes/administrativas.
 */
export function requireWriteAccess(req: Request, res: Response, next: NextFunction) {
  const user = req.authUser || extractUserFromRequest(req);
  if (!user) {
    return res.status(401).json({
      error: 'Não autenticado: Faça login para executar esta operação.',
    });
  }

  if (user.isExternalGuest) {
    return res.status(403).json({
      error:
        'Acesso negado (HTTP 403 Forbidden — Modo Visualização): Contas de Professor Convidado possuem acesso estritamente somente-leitura e não podem criar, editar ou excluir dados.',
      isGuestBlocked: true,
    });
  }

  const roleUpper = String(user.role || '').toUpperCase();
  if (roleUpper === 'ALUNO' || roleUpper === 'STUDENT') {
    return res.status(403).json({
      error:
        'Acesso negado (HTTP 403 Forbidden — RBAC): Contas com perfil ALUNO não possuem permissão de escrita em rotas docentes ou administrativas.',
    });
  }

  req.authUser = user;
  next();
}

/**
 * Middleware `requireSchoolScope`: calcula e impõe o escopo multi-tenant obrigatório por
 * `school_id` e `allowedTeams`, liberando acesso global exclusivamente para `role === 'ADMIN'`.
 */
export function requireSchoolScope(req: Request, res: Response, next: NextFunction) {
  const user = req.authUser || extractUserFromRequest(req);
  if (!user) {
    return res.status(401).json({
      error: 'Não autenticado: Faça login para consultar recursos com escopo escolar.',
    });
  }

  const roleUpper = String(user.role || '').toUpperCase();
  const isGlobalAdmin =
    roleUpper === 'ADMIN' ||
    user.id === 'user-admin' ||
    user.email?.toLowerCase() === 'luiz@atiiva.com';

  const userSchoolId = resolveUserSchoolId(user);
  const allowedTeams = Array.isArray(user.allowedTeams) ? user.allowedTeams : [];

  const allClasses = repo.getClasses();
  if (isGlobalAdmin) {
    req.schoolScope = {
      isGlobalAdmin: true,
      schoolId: '*',
      allowedTeams: ['*'],
      allowedClassIds: new Set(allClasses.map((c) => c.id)),
    };
    return next();
  }

  // Filtra turmas estritamente pelo school_id da organização do usuário
  const schoolClasses = allClasses.filter((cls) => {
    const clsSchoolId =
      cls.school_id ||
      repo.findOrganizationByName(cls.school_name || '')?.id ||
      'org-1';
    return clsSchoolId === userSchoolId;
  });

  // Aplica filtro de allowedTeams dentro da escola do usuário
  const hasWildcardTeam = allowedTeams.includes('*') || roleUpper === 'DIRETOR';
  const scopedClasses = hasWildcardTeam
    ? schoolClasses
    : schoolClasses.filter(
        (cls) => allowedTeams.includes(cls.id) || cls.teacher_id === user.id
      );

  req.schoolScope = {
    isGlobalAdmin: false,
    schoolId: userSchoolId,
    allowedTeams,
    allowedClassIds: new Set(scopedClasses.map((c) => c.id)),
  };

  next();
}

// Barreira global no servidor para bloquear qualquer POST/PUT/PATCH/DELETE de isExternalGuest: true
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  const isMutationMethod = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (!isMutationMethod) return next();

  // Exceções públicas de autenticação, logout, busca paginada somente-leitura e consulta de folha A4 sem forceRegenerate
  const openPaths = ['/auth/login', '/auth/google', '/auth/logout', '/activities/search'];
  const isPrintableSheetRead =
    /^\/activities\/[^/]+\/printable-sheet$/i.test(req.path) &&
    String(req.query.forceRegenerate || '').toLowerCase() !== 'true' &&
    req.body?.forceRegenerate !== true;
  if (openPaths.includes(req.path) || isPrintableSheetRead) {
    return next();
  }

  const user = extractUserFromRequest(req);
  if (user?.isExternalGuest) {
    return res.status(403).json({
      error:
        'Acesso negado (HTTP 403 Forbidden — Modo Visualização): Professor Convidado não possui permissão para executar operações de escrita.',
      isGuestBlocked: true,
    });
  }

  next();
});

// =============================================================================
// 3. SCHEMAS ZOD DE INTEGRIDADE RELACIONAL E NORMALIZAÇÃO DE COMPETÊNCIAS
// =============================================================================

const KnowledgeTrackSchema = z.enum([
  'Leitura',
  'Matemática',
  'Redação',
  'Inglês',
  'Descoberta',
  'Habilidades para a Vida',
  'Linguagens',
]);

/**
 * Schema Zod que reutiliza `normalizeSkillCode` de `server/dataSanitizer.ts`,
 * preservando as 6 colisões semânticas protegidas (H01/H1, H02/H2, H06/H6, H07/H7, MA07/MA7, D01/D1).
 */
const NormalizedSkillCodeSchema = z
  .string()
  .trim()
  .min(1, 'O código de competência não pode ser vazio.')
  .transform((code) => normalizeSkillCode(code))
  .refine((code) => code.length > 0, {
    message: 'Código de competência inválido após normalização.',
  });

const MapaAssessmentWriteSchema = z.object({
  title: z.string().trim().min(1).default('Avaliação MAPA Adaptativo'),
  class_id: z.string().trim().min(1, 'O identificador da turma (class_id) é obrigatório.'),
  target_type: z.enum(['class', 'student', 'group']).default('class'),
  target_ids: z.array(z.string().trim().min(1)).default([]),
  track: KnowledgeTrackSchema.default('Leitura'),
  skill_codes: z
    .array(NormalizedSkillCodeSchema)
    .min(1, 'Informe ao menos um código de competência (skill_codes).'),
  scheduled_date: z.string().trim().optional(),
  notes: z.string().optional().default(''),
});

const MapaResultWriteSchema = z.object({
  assessment_id: z.string().trim().min(1, 'O identificador da avaliação (assessment_id) é obrigatório.'),
  student_id: z.string().trim().min(1, 'O identificador do estudante (student_id) é obrigatório.'),
  score: z.coerce
    .number()
    .min(0, 'A pontuação mínima permitida é 0.')
    .max(100, 'A pontuação máxima permitida é 100.'),
  mastered_skills: z.array(NormalizedSkillCodeSchema).default([]),
  teacher_notes: z.string().optional().default('Demonstrou prontidão e avanço consistente.'),
});

const LessonMomentActivitySchema = z.object({
  moment: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  moment_name: z.string().trim().min(1, 'O nome do momento é obrigatório.'),
  activity_id: z.string().optional(),
  activity_name: z.string().trim().min(1, 'O nome da atividade do momento é obrigatório.'),
  skill_code: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? normalizeSkillCode(v) : undefined)),
  skill_name: z.string().optional(),
  track: KnowledgeTrackSchema.optional(),
  duration_minutes: z.coerce
    .number()
    .min(0, 'A duração do momento não pode ser negativa.')
    .max(90, 'A duração de um único momento não pode exceder 90 minutos.'),
  materials: z.union([z.string(), z.array(z.string())]).optional(),
  description: z.string().default(''),
  step_by_step: z.array(z.string()).optional(),
  scaffolding: z.string().optional(),
  challenge: z.string().optional(),
  requires_printable_sheet: z.boolean().optional(),
});

const LessonPlanWriteSchema = z
  .object({
    id: z.string().trim().optional(),
    title: z.string().trim().min(1, 'O título do plano de aula é obrigatório.').default('Plano de Aula Modular ZDP'),
    class_id: z.string().trim().min(1, 'O identificador da turma (class_id) é obrigatório.'),
    class_name: z.string().optional(),
    teacher_id: z.string().trim().optional(),
    teacher_name: z.string().optional(),
    date: z.string().trim().optional(),
    week_range: z.string().trim().optional(),
    target_student_ids: z.array(z.string().trim().min(1)).default([]),
    target_student_names: z.array(z.string()).optional(),
    primary_track: KnowledgeTrackSchema.default('Leitura'),
    target_skills: z
      .array(NormalizedSkillCodeSchema)
      .min(1, 'Informe ao menos uma competência alvo (target_skills).')
      .default(['L1']),
    total_duration_minutes: z.coerce
      .number()
      .positive('A duração total deve ser maior que 0 minutos.')
      .max(90, 'A duração total do plano de aula (total_duration_minutes) não pode exceder 90 minutos.')
      .default(80),
    moments: z
      .object({
        moment1: LessonMomentActivitySchema,
        moment2: LessonMomentActivitySchema,
        moment3: LessonMomentActivitySchema,
        moment4: LessonMomentActivitySchema,
      })
      .optional(),
    general_notes: z.string().optional().default(''),
    google_sheets_url: z.string().optional(),
    google_sheets_synced: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.total_duration_minutes > 90) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['total_duration_minutes'],
        message: `A duração total informada (${data.total_duration_minutes} min) excede o limite máximo de 90 minutos.`,
      });
    }
    if (data.moments) {
      const sumMoments =
        (data.moments.moment1.duration_minutes || 0) +
        (data.moments.moment2.duration_minutes || 0) +
        (data.moments.moment3.duration_minutes || 0) +
        (data.moments.moment4.duration_minutes || 0);
      if (sumMoments > 90) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['moments'],
          message: `A soma das durações dos 4 momentos (${sumMoments} min) excede o limite máximo permitido de 90 minutos (01:30h).`,
        });
      }
    }
  });

const LessonPlanCheckinSchema = z.object({
  presentStudentIds: z.array(z.string().trim().min(1)).default([]),
  masteredByStudent: z
    .record(z.string().trim().min(1), z.array(NormalizedSkillCodeSchema))
    .default({}),
  teacherObservation: z.string().trim().max(4000).optional().default(''),
  completedAt: z.string().trim().optional(),
});

// Swagger Documentation Specification
const swaggerSpec = {
  openapi: '3.0.0',
  info: {
    title: 'ATIVA - API REST Educacional (ODS 4 & ZDP Vygotsky)',
    version: '2.0.0',
    description:
      'API REST da Plataforma ATIVA para Gestão de Turmas, Chamada Escolar, Avaliação Formativa Adaptativa MAPA e Planejamento ZDP alinhado à BNCC e ao ODS 4 (Educação de Qualidade).',
  },
  servers: [
    {
      url: 'http://localhost:3000',
      description: 'Servidor Local de Desenvolvimento',
    },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        description: 'Token opaco aleatório emitido pelo servidor no login.',
      },
    },
  },
  paths: {
    '/api/auth/login': {
      post: {
        summary: 'Autenticação de Usuário (RBAC)',
        description: 'Autentica Diretor, Coordenador, Professor ou Aluno via scryptSync + timingSafeEqual.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  email: { type: 'string', example: 'carlos@ativa.edu.br' },
                  password: { type: 'string', example: 'Ativa@123' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Usuário autenticado com sucesso (sanitizado).' },
        },
      },
    },
    '/api/classes': {
      get: {
        summary: 'Lista turmas do professor logado (Multi-tenancy por school_id e allowedTeams)',
        responses: { 200: { description: 'Lista de turmas vinculadas.' } },
      },
      post: {
        summary: 'Criação de nova turma escolar',
        responses: { 201: { description: 'Turma criada com sucesso.' } },
      },
    },
    '/api/students': {
      get: {
        summary: 'Lista estudantes de uma turma com seus níveis e competências',
        parameters: [
          {
            name: 'class_id',
            in: 'query',
            required: false,
            schema: { type: 'string' },
          },
        ],
        responses: { 200: { description: 'Lista de alunos com proficiências.' } },
      },
    },
    '/api/attendance': {
      get: {
        summary: 'Consulta registros de chamada e frequência escolar',
        parameters: [
          { name: 'class_id', in: 'query', schema: { type: 'string' } },
          { name: 'date', in: 'query', schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Histórico de assiduidade.' } },
      },
      post: {
        summary: 'Registra frequência diária dos estudantes na turma',
        responses: { 200: { description: 'Chamada registrada com sucesso.' } },
      },
    },
    '/api/mapa-assessments': {
      post: {
        summary: 'Agenda ou aplica uma avaliação formativa MAPA',
        responses: { 201: { description: 'MAPA criado/agendado.' } },
      },
    },
    '/api/mapa-results': {
      post: {
        summary: 'Registra notas e atualiza automaticamente proficiências e nível do aluno',
        responses: { 200: { description: 'Resultados salvos e nível atualizado.' } },
      },
    },
    '/api/planner/recommend': {
      get: {
        summary: 'Recomenda atividades baseadas na Zona de Desenvolvimento Proximal (ZDP)',
        parameters: [
          { name: 'students', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'skill', in: 'query', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Plano com 4 momentos e mediação.' } },
      },
    },
  },
};

// Mount Swagger UI
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// ======================== API REST CONTROLLERS ========================

// 1. Auth: POST /api/auth/login (Strict authentication by email, google email, or registration number + scrypt password verification)
app.post('/api/auth/login', (req: Request, res: Response) => {
  const { identifier, email, registration_number, password, cachedUsers } = req.body;
  const term = (identifier || email || registration_number || '').trim().toLowerCase();

  // If client provided cached users from localStorage, merge any missing ones into server db with scrypt migration
  if (Array.isArray(cachedUsers) && cachedUsers.length > 0) {
    const missing = cachedUsers.filter(
      (cu) => cu && cu.email && !repo.findUserByEmail(cu.email)
    );
    if (missing.length > 0) {
      repo.upsertUsers(missing);
    }
  }

  if (!term) {
    return res.status(400).json({
      error: 'Por favor, informe seu e-mail institucional ou número de matrícula.',
    });
  }

  const cleanPass = (password || '').trim();
  if (!cleanPass) {
    return res.status(400).json({
      error: 'Por favor, informe sua senha de acesso.',
    });
  }

  // Look up user by email, googleEmail, or registration_number
  let user = repo.findUserByIdentifier(term);

  // Alias lookup for Luiz Arruda (linking emails to the Master ADMIN account)
  if (
    !user &&
    (term === 'luiz@atiiva.com' ||
      term === 'luiz@ativa.com' ||
      term === 'luizarrudag13@gmail.com' ||
      term === 'luiz.arruda@edu.pbh.gov.br')
  ) {
    user = repo.findMasterAdmin();
  }

  if (!user) {
    return res.status(401).json({
      error: 'Nenhuma conta encontrada com este e-mail ou matrícula. Verifique os dados digitados.',
    });
  }

  // Security check: RBAC Account Status
  if (user.status === 'blocked') {
    return res.status(403).json({
      error: 'Acesso bloqueado: As credenciais desta conta foram revogadas ou bloqueadas pelo Administrador Global do Sistema.',
    });
  }

  // Cryptographic password verification using crypto.scryptSync and crypto.timingSafeEqual
  const isMatch = verifyUserPassword(user, cleanPass);

  if (!isMatch) {
    return res.status(401).json({
      error: 'Senha incorreta para esta conta. Verifique sua senha e tente novamente.',
    });
  }

  const token = issueSessionToken(user.id);
  res.json({ token, user: sanitizeUser(user) });
});

// 1b. Auth: POST /api/auth/google (Google Authentication)
app.post('/api/auth/google', (req: Request, res: Response) => {
  const { email, name, avatar, cachedUsers } = req.body;
  const cleanEmail = (email || '').trim().toLowerCase();

  if (Array.isArray(cachedUsers) && cachedUsers.length > 0) {
    const missing = cachedUsers.filter(
      (cu) => cu && cu.email && !repo.findUserByEmail(cu.email)
    );
    if (missing.length > 0) {
      repo.upsertUsers(missing);
    }
  }

  if (!cleanEmail) {
    return res.status(400).json({ error: 'E-mail do Google não informado.' });
  }

  let user = repo.findUserByEmail(cleanEmail);

  // Alias lookup for Luiz Arruda (linking emails to the Master ADMIN account)
  if (
    !user &&
    (cleanEmail === 'luizarrudag13@gmail.com' ||
      cleanEmail === 'luiz@atiiva.com' ||
      cleanEmail === 'luiz@ativa.com' ||
      cleanEmail === 'luiz.arruda@edu.pbh.gov.br')
  ) {
    user = repo.findMasterAdmin();
  }

  if (!user) {
    // Registered user not found: Create external Google user in Teacher visualizer mode (isExternalGuest: true)
    const currentYear = new Date().getFullYear();
    const randomSeq = Math.floor(1000 + Math.random() * 9000);
    const guestName = name?.trim() || cleanEmail.split('@')[0] || 'Professor(a) Convidado';
    const defaultOrg = repo.getOrganizations()[0];

    const guestUser = repo.migrateUserRecord({
      id: `user-guest-${Date.now()}`,
      name: guestName,
      email: cleanEmail,
      googleEmail: cleanEmail,
      role: 'PROFESSOR',
      schoolName: defaultOrg?.name || 'Escola Municipal de Tempo Integral Futuro Ativo',
      school_id: defaultOrg?.id || 'org-1',
      avatar: avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanEmail)}`,
      specialty: 'Professor Convidado (Modo Visualização)',
      registration_number: `EXT-${currentYear}-${randomSeq}`,
      allowedTeams: ['*'],
      status: 'active',
      isExternalGuest: true,
      password: crypto.randomBytes(24).toString('hex'),
      created_at: new Date().toISOString(),
    });

    repo.saveUser(guestUser);
    user = guestUser;
  }

  if (user.status === 'blocked') {
    return res.status(403).json({
      error: 'Acesso bloqueado: As credenciais desta conta foram revogadas ou bloqueadas pelo Administrador Global do Sistema.',
    });
  }

  // Update avatar from Google if user has generic avatar
  if (avatar && (!user.avatar || user.avatar.includes('dicebear'))) {
    user.avatar = avatar;
    repo.saveUser(user);
  }

  const token = issueSessionToken(user.id);
  res.json({ token, user: sanitizeUser(user) });
});

// 1c. Session validation: GET /api/auth/me
app.get('/api/auth/me', requireAuth, (req: Request, res: Response) => {
  res.json({ user: sanitizeUser(req.authUser!) });
});

// 1c-bis. Session logout: POST /api/auth/logout
app.post('/api/auth/logout', (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (token) {
    revokeSessionToken(token);
  }
  res.json({ success: true });
});

// 1c-ter. Authenticated profile switch: POST /api/auth/switch-profile
// Hardening de Produção: permitido apenas fora de produção OU para usuários autenticados com role === 'ADMIN'.
app.post('/api/auth/switch-profile', requireAuth, (req: Request, res: Response) => {
  const currentUser = req.authUser!;
  const currentRole = String(currentUser.role || '').toUpperCase();
  const isProduction = process.env.NODE_ENV === 'production';

  if (isProduction && currentRole !== 'ADMIN') {
    return res.status(403).json({
      error:
        'Acesso negado (HTTP 403 Forbidden — Hardening de Produção): A alternância de perfil é permitida em produção exclusivamente para usuários autenticados com perfil ADMIN.',
    });
  }

  const targetUserId = String(req.body?.userId || '').trim();
  if (!targetUserId) {
    return res.status(400).json({ error: 'ID do usuário alvo é obrigatório.' });
  }

  const targetUser = repo.findUserById(targetUserId);
  if (!targetUser) {
    return res.status(404).json({ error: 'Usuário alvo não encontrado.' });
  }
  if (targetUser.status === 'blocked') {
    return res.status(403).json({ error: 'Conta alvo bloqueada pelo Administrador.' });
  }

  const targetRole = String(targetUser.role || '').toUpperCase();
  if (currentRole !== 'ADMIN' && targetRole === 'ADMIN') {
    return res.status(403).json({
      error: 'Apenas o Administrador Master pode alternar para o perfil ADMIN.',
    });
  }

  const oldToken = extractBearerToken(req);
  if (oldToken) {
    revokeSessionToken(oldToken);
  }
  const newToken = issueSessionToken(targetUser.id);

  repo.appendAuditLog({
    actor_user_id: currentUser.id,
    actor_role: currentRole,
    actor_email: currentUser.email,
    school_id: resolveUserSchoolId(currentUser),
    action: 'AUTH_SWITCH_PROFILE',
    resource_type: 'user',
    resource_id: targetUser.id,
    ip_address: getRequestIp(req),
    metadata: {
      targetRole,
      environment: process.env.NODE_ENV || 'development',
    },
  });

  res.json({ token: newToken, user: sanitizeUser(targetUser) });
});

// 1d. Users Sync: POST /api/users/sync
app.post('/api/users/sync', (req: Request, res: Response) => {
  const { users } = req.body;
  if (Array.isArray(users)) {
    repo.upsertUsers(users);
  }
  const allUsers = repo.getUsers();
  res.json({ success: true, count: allUsers.length, users: sanitizeUsers(allUsers) });
});

// GET /api/organizations
app.get('/api/organizations', (_req: Request, res: Response) => {
  res.json(repo.getOrganizations());
});

// POST /api/organizations
app.post('/api/organizations', requireAuth, requireWriteAccess, (req: Request, res: Response) => {
  const { name, cnpj, phone, email, contact_person, address } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'Nome da organização/escola é obrigatório.' });
  }

  const newOrg: Organization = {
    id: `org-${Date.now()}`,
    name,
    cnpj: cnpj || '',
    phone: phone || '',
    email: email || '',
    contact_person: contact_person || '',
    address: address || {
      street: '',
      number: '',
      neighborhood: '',
      city: '',
      state: '',
      zipCode: '',
    },
    created_at: new Date().toISOString(),
  };

  repo.createOrganization(newOrg);
  res.status(201).json(newOrg);
});

// GET /api/users (Always sanitized via sanitizeUser)
app.get('/api/users', (_req: Request, res: Response) => {
  res.json(sanitizeUsers(repo.getUsers()));
});

// POST /api/users (Admin Unified Registration & Matrícula Generation)
app.post('/api/users', requireAuth, requireWriteAccess, (req: Request, res: Response) => {
  const { name, email, schoolName, school_id, role, allowedTeams, specialty, phone, age, password } = req.body;

  const normalizedEmail = (email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    return res.status(400).json({ error: 'O e-mail institucional é obrigatório para cadastrar um usuário.' });
  }

  // Enforce unique email constraint: an email can NEVER be registered twice!
  const emailExists = repo.getUsers().some((u) => u.email.trim().toLowerCase() === normalizedEmail);
  if (emailExists) {
    return res.status(400).json({
      error: `O e-mail "${normalizedEmail}" já está cadastrado no sistema. Não é permitido cadastrar o mesmo e-mail duas vezes.`,
    });
  }

  const currentYear = new Date().getFullYear();
  const randomSeq = Math.floor(1000 + Math.random() * 9000);
  const registration_number = req.body.registration_number || `ATV-${currentYear}-${randomSeq}`;
  const rawInitialPassword =
    password?.trim() || req.body.temporaryPassword?.trim() || `Ativa@${randomSeq}`;

  let studentId: string | undefined = undefined;

  let resolvedSchoolName = schoolName;
  if (school_id) {
    const org = repo.findOrganizationById(school_id);
    if (org) resolvedSchoolName = org.name;
  }
  if (!resolvedSchoolName) {
    resolvedSchoolName = 'Escola Municipal de Tempo Integral Futuro Ativo';
  }

  const allClasses = repo.getClasses();
  const firstClassId = allClasses[0]?.id || 'class-1';
  const userRole = role === 'ADMIN' ? 'COORDENADOR' : role || 'PROFESSOR';
  const defaultAllowedTeams =
    userRole === 'DIRETOR'
      ? ['*']
      : allowedTeams && allowedTeams.length > 0
      ? allowedTeams
      : [firstClassId];

  // If role is ALUNO, create the corresponding student entity
  if (userRole === 'ALUNO' || userRole === 'student') {
    const classId = allowedTeams && allowedTeams.length > 0 ? allowedTeams[0] : firstClassId;
    studentId = `std-${Date.now()}`;
    const parsedAge = age ? Number(age) : 8;
    const newStudent: Student = {
      id: studentId,
      name: name || 'Novo Estudante',
      class_id: classId,
      current_level: 'Desbravador',
      avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(name || 'student')}`,
      registration_number,
      birth_date: `${currentYear - parsedAge}-05-10`,
      age: parsedAge,
      last_assessment_score: 80,
      mastered_skills: ['L1'],
    };
    repo.saveStudent(newStudent);
  }

  const defaultOrgId = repo.getOrganizations()[0]?.id || 'org-1';
  const newUser = repo.migrateUserRecord({
    id: `user-${Date.now()}`,
    name: name || 'Novo Usuário ATIVA',
    email: normalizedEmail,
    role: userRole,
    schoolName: resolvedSchoolName,
    school_id: school_id || defaultOrgId,
    avatar:
      userRole === 'ALUNO'
        ? `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(name || 'student')}`
        : `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name || 'user')}`,
    specialty: specialty || (userRole === 'ALUNO' ? 'Estudante Matriculado' : 'Equipe Pedagógica'),
    studentId,
    registration_number,
    allowedTeams: allowedTeams || defaultAllowedTeams,
    status: 'active',
    password: rawInitialPassword,
    phone: phone || '',
    age: age ? Number(age) : undefined,
    created_at: new Date().toISOString(),
  });

  repo.saveUser(newUser, { prepend: true });
  res.status(201).json(sanitizeUser(newUser));
});

// POST /api/users/:id/toggle-status (Revoke / Block / Unblock Access)
app.post('/api/users/:id/toggle-status', requireAuth, requireWriteAccess, (req: Request, res: Response) => {
  const { id } = req.params;
  const user = repo.findUserById(id);

  if (!user) {
    return res.status(404).json({ error: 'Usuário não encontrado.' });
  }

  if (user.id === 'user-admin') {
    return res.status(400).json({ error: 'Não é permitido bloquear a conta master de Administrador Global.' });
  }

  user.status = user.status === 'blocked' ? 'active' : 'blocked';
  repo.saveUser(user);
  res.json({ message: `Status alterado para ${user.status}`, user: sanitizeUser(user) });
});

// PUT /api/users/:id (Update User Details by Admin)
app.put('/api/users/:id', requireAuth, requireWriteAccess, (req: Request, res: Response) => {
  const { id } = req.params;
  const existing = repo.findUserById(id);

  if (!existing) {
    return res.status(404).json({ error: 'Usuário não encontrado.' });
  }

  const {
    name,
    email,
    role,
    schoolName,
    school_id,
    allowedTeams,
    specialty,
    phone,
    age,
    temporaryPassword,
    password,
    status,
    registration_number,
    googleEmail,
  } = req.body;

  let resolvedSchoolName = schoolName || existing.schoolName;
  if (school_id && (!schoolName || schoolName === existing.schoolName)) {
    const org = repo.findOrganizationById(school_id);
    if (org) resolvedSchoolName = org.name;
  }

  const chosenPassword = password?.trim() || temporaryPassword?.trim();

  const updatedUser = repo.migrateUserRecord(
    {
      ...existing,
      name: name !== undefined ? name : existing.name,
      email: email !== undefined ? email.trim().toLowerCase() : existing.email,
      role: role !== undefined ? role : existing.role,
      schoolName: resolvedSchoolName,
      school_id: school_id !== undefined ? school_id : existing.school_id,
      allowedTeams: allowedTeams !== undefined ? allowedTeams : existing.allowedTeams,
      specialty: specialty !== undefined ? specialty : existing.specialty,
      phone: phone !== undefined ? phone : existing.phone,
      age: age !== undefined ? (age ? Number(age) : undefined) : existing.age,
      password: chosenPassword || undefined,
      status: status !== undefined ? status : existing.status,
      registration_number:
        registration_number !== undefined ? registration_number : existing.registration_number,
      googleEmail:
        googleEmail !== undefined
          ? googleEmail
            ? googleEmail.trim().toLowerCase()
            : undefined
          : existing.googleEmail,
    },
    existing
  );

  // If student entity is linked, synchronize student record
  if (existing.studentId) {
    const existingStd = repo.findStudentById(existing.studentId);
    if (existingStd) {
      repo.saveStudent({
        ...existingStd,
        name: updatedUser.name,
        class_id:
          updatedUser.allowedTeams &&
          updatedUser.allowedTeams[0] &&
          updatedUser.allowedTeams[0] !== '*'
            ? updatedUser.allowedTeams[0]
            : existingStd.class_id,
        age: updatedUser.age || existingStd.age,
      });
    }
  }

  repo.saveUser(updatedUser);
  res.json(sanitizeUser(updatedUser));
});

// DELETE /api/users/:id - Requer credenciais do Administrador Master verificadas por scryptSync + timingSafeEqual
app.delete('/api/users/:id', requireAuth, requireWriteAccess, (req: Request, res: Response) => {
  const { id } = req.params;
  const adminPassword =
    (req.headers['x-admin-password'] as string) ||
    req.body?.adminPassword ||
    (req.query?.adminPassword as string);

  const masterAdmin = repo.findMasterAdmin();

  if (!adminPassword || !verifyUserPassword(masterAdmin, adminPassword)) {
    return res.status(403).json({
      error:
        'Credenciais de Administrador inválidas. Digite a senha do Administrador Master para autorizar a exclusão definitiva do cadastro.',
    });
  }

  if (id === 'user-admin' || (masterAdmin && id === masterAdmin.id)) {
    return res.status(400).json({
      error: 'Não é permitido excluir o Administrador Master da plataforma.',
    });
  }

  const deletedUser = repo.deleteUser(id);
  if (!deletedUser) {
    return res.status(404).json({ error: 'Usuário não encontrado.' });
  }

  if (deletedUser.studentId) {
    repo.deleteStudent(deletedUser.studentId);
  }

  repo.appendAuditLog({
    actor_user_id: req.authUser!.id,
    actor_role: String(req.authUser!.role || ''),
    actor_email: req.authUser!.email,
    school_id: deletedUser.school_id || resolveUserSchoolId(req.authUser!),
    action: 'USER_DELETED',
    resource_type: 'user',
    resource_id: id,
    ip_address: getRequestIp(req),
    metadata: { deletedRole: deletedUser.role },
  });

  res.json({
    message: 'Cadastro excluído com sucesso pelo Administrador.',
    id,
    deletedUser: sanitizeUser(deletedUser),
  });
});

// DELETE /api/students/:id - Requer credenciais do Administrador Master verificadas por scryptSync + timingSafeEqual
app.delete(
  '/api/students/:id',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const { id } = req.params;
    const adminPassword =
      (req.headers['x-admin-password'] as string) ||
      req.body?.adminPassword ||
      (req.query?.adminPassword as string);

    const masterAdmin = repo.findMasterAdmin();

    if (!adminPassword || !verifyUserPassword(masterAdmin, adminPassword)) {
      return res.status(403).json({
        error:
          'Credenciais de Administrador inválidas. Digite a senha do Administrador Master para autorizar a exclusão definitiva.',
      });
    }

    const targetStudent = repo.findStudentById(id);
    if (!targetStudent) {
      return res.status(404).json({ error: 'Estudante não encontrado.' });
    }

    if (
      req.schoolScope &&
      !req.schoolScope.isGlobalAdmin &&
      !req.schoolScope.allowedClassIds.has(targetStudent.class_id)
    ) {
      return res.status(403).json({
        error:
          'Acesso negado (Escopo Multi-Tenant): Você não tem permissão para excluir estudantes fora da sua escola ou das suas turmas autorizadas.',
      });
    }

    const deletedStudent = repo.deleteStudent(id);
    repo.deleteUsersByStudentId(id);

    repo.appendAuditLog({
      actor_user_id: req.authUser!.id,
      actor_role: String(req.authUser!.role || ''),
      actor_email: req.authUser!.email,
      school_id: req.schoolScope?.schoolId || resolveUserSchoolId(req.authUser!),
      action: 'STUDENT_DELETED',
      resource_type: 'student',
      resource_id: id,
      ip_address: getRequestIp(req),
      metadata: { classId: targetStudent.class_id },
    });

    res.json({
      message: 'Matrícula de estudante excluída com sucesso pelo Administrador.',
      id,
      deletedStudent,
    });
  }
);

// Comments Management Endpoints: GET, POST, DELETE
app.get('/api/comments', (req: Request, res: Response) => {
  const activityId = req.query.activity_id as string | undefined;
  res.json(repo.getComments(activityId));
});

app.post('/api/comments', requireAuth, requireWriteAccess, (req: Request, res: Response) => {
  const { activity_id, user_id, user_name, user_role, user_avatar, content } = req.body;
  if (!content) {
    return res.status(400).json({ error: 'Conteúdo do comentário é obrigatório.' });
  }

  const newComment: PedagogicalComment = {
    id: `com-${Date.now()}`,
    activity_id: activity_id || 'act-1',
    user_id: req.authUser?.id || user_id || 'teacher-1',
    user_name: req.authUser?.name || user_name || 'Educador ATIVA',
    user_role: req.authUser?.role || user_role || 'PROFESSOR',
    user_avatar:
      req.authUser?.avatar ||
      user_avatar ||
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    content,
    created_at: new Date().toISOString(),
  };

  repo.addComment(newComment);
  res.status(201).json(newComment);
});

app.delete('/api/comments/:id', requireAuth, requireWriteAccess, (req: Request, res: Response) => {
  const { id } = req.params;
  const userRole = String(req.authUser?.role || '').toUpperCase();

  // CRITICAL RBAC RULE: Professor CANNOT delete comments (neither their own nor others)
  if (userRole === 'PROFESSOR' || userRole === 'TEACHER') {
    return res.status(403).json({
      error: 'Restrição de Segurança: Professores não têm permissão para excluir comentários.',
    });
  }

  const deleted = repo.deleteComment(id);
  if (!deleted) {
    return res.status(404).json({ error: 'Comentário não encontrado.' });
  }

  res.json({ message: 'Comentário excluído com sucesso.', deleted });
});

// 2. Classes: GET /api/classes & POST /api/classes (Scoped by school_id & allowedTeams)
app.get('/api/classes', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const teacherIdQuery = req.query.teacher_id as string | undefined;
  const allClasses = repo.getClasses();

  let scopedClasses = scope.isGlobalAdmin
    ? [...allClasses]
    : allClasses.filter((c) => scope.allowedClassIds.has(c.id));

  if (teacherIdQuery && scope.isGlobalAdmin) {
    scopedClasses = scopedClasses.filter((c) => c.teacher_id === teacherIdQuery);
  }

  res.json(scopedClasses);
});

app.post(
  '/api/classes',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const { name, grade_level, shift, academic_year, school_id, school_name } = req.body;
    const teacherId = req.authUser!.id;

    if (!scope.isGlobalAdmin && school_id && school_id !== scope.schoolId) {
      return res.status(403).json({
        error:
          'Acesso negado (Escopo Multi-Tenant): Você não possui permissão para criar turmas em outra unidade escolar.',
      });
    }

    const defaultOrg = repo.getOrganizations()[0];
    const effectiveSchoolId = scope.isGlobalAdmin
      ? school_id || defaultOrg?.id || 'org-1'
      : scope.schoolId;

    let resolvedSchoolName = school_name;
    const org = repo.findOrganizationById(effectiveSchoolId);
    if (org) {
      resolvedSchoolName = org.name;
    } else if (!resolvedSchoolName) {
      resolvedSchoolName =
        defaultOrg?.name || 'Escola Municipal de Tempo Integral Futuro Ativo';
    }

    const newClass: ClassRoom = {
      id: `class-${Date.now()}`,
      name: name || 'Nova Turma ATIVA',
      teacher_id: teacherId,
      grade_level: grade_level || '1º e 2º Ano (Fundamental I)',
      shift: shift || 'Matutino',
      academic_year: academic_year ? Number(academic_year) : 2026,
      school_id: effectiveSchoolId,
      school_name: resolvedSchoolName,
    };

    repo.saveClass(newClass);

    // Vincula automaticamente a nova turma ao allowedTeams do criador caso não possua curinga '*'
    if (req.authUser && Array.isArray(req.authUser.allowedTeams) && !req.authUser.allowedTeams.includes('*')) {
      req.authUser.allowedTeams.push(newClass.id);
      repo.saveUser(req.authUser);
    }

    res.status(201).json(newClass);
  }
);

// 3. Students: GET /api/students, POST /api/students & PUT /api/students/:id (Scoped by school_id & allowedTeams)
app.get('/api/students', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const classId = req.query.class_id as string | undefined;

  if (classId && !scope.isGlobalAdmin && !scope.allowedClassIds.has(classId)) {
    return res.status(403).json({
      error:
        'Acesso negado (Escopo Multi-Tenant): Você não possui permissão para consultar estudantes desta turma ou escola.',
    });
  }

  const allStudents = repo.getStudents();
  let scopedStudents = scope.isGlobalAdmin
    ? [...allStudents]
    : allStudents.filter((s) => scope.allowedClassIds.has(s.class_id));

  if (classId) {
    scopedStudents = scopedStudents.filter((s) => s.class_id === classId);
  }

  res.json(scopedStudents);
});

app.post(
  '/api/students',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const { name, class_id, current_level, registration_number, birth_date, age } = req.body;
    const targetClassId =
      class_id || Array.from(scope.allowedClassIds)[0] || repo.getClasses()[0]?.id;

    if (!scope.isGlobalAdmin && (!targetClassId || !scope.allowedClassIds.has(targetClassId))) {
      return res.status(403).json({
        error:
          'Acesso negado (Escopo Multi-Tenant): Você não pode matricular estudantes em uma turma fora da sua escola ou fora de suas turmas autorizadas.',
      });
    }

    const newStudent: Student = {
      id: `std-${Date.now()}`,
      name: name || 'Novo Estudante',
      class_id: targetClassId,
      current_level: current_level || 'Desbravador',
      avatar:
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      registration_number: registration_number || `2026-${Math.floor(100 + Math.random() * 900)}`,
      birth_date: birth_date || '2018-05-10',
      age: age || 8,
      last_assessment_score: 80,
      mastered_skills: ['L1', 'MA1'],
    };

    repo.saveStudent(newStudent);
    res.status(201).json(newStudent);
  }
);

app.put(
  '/api/students/:id',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const { id } = req.params;
    const existingStudent = repo.findStudentById(id);
    if (!existingStudent) {
      return res.status(404).json({ error: 'Estudante não encontrado.' });
    }

    const nextClassId = req.body.class_id || existingStudent.class_id;

    if (
      !scope.isGlobalAdmin &&
      (!scope.allowedClassIds.has(existingStudent.class_id) ||
        !scope.allowedClassIds.has(nextClassId))
    ) {
      return res.status(403).json({
        error:
          'Acesso negado (Escopo Multi-Tenant): Você não possui permissão para alterar dados de estudantes fora da sua escola ou das suas turmas autorizadas.',
      });
    }

    const normalizedMastered = Array.isArray(req.body.mastered_skills)
      ? Array.from(
          new Set(req.body.mastered_skills.map((sk: string) => normalizeSkillCode(sk)).filter(Boolean))
        )
      : existingStudent.mastered_skills;

    const updated = repo.saveStudent({
      ...existingStudent,
      ...req.body,
      mastered_skills: normalizedMastered,
      id,
    });
    res.json(updated);
  }
);

// 4. Attendance: GET /api/attendance & POST /api/attendance
app.get('/api/attendance', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const { class_id, date } = req.query;

  if (class_id && !scope.isGlobalAdmin && !scope.allowedClassIds.has(String(class_id))) {
    return res.status(403).json({
      error: 'Acesso negado (Escopo Multi-Tenant): Turma fora do escopo autorizado.',
    });
  }

  const allAttendance = repo.getAttendance();
  let records = scope.isGlobalAdmin
    ? [...allAttendance]
    : allAttendance.filter((r) => scope.allowedClassIds.has(r.class_id));

  if (class_id) {
    records = records.filter((r) => r.class_id === class_id);
  }
  if (date) {
    records = records.filter((r) => r.date === date);
  }

  res.json(records);
});

app.post(
  '/api/attendance',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const { class_id, date, present_student_ids, notes } = req.body;
    const teacherId = req.authUser!.id;

    if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(class_id)) {
      return res.status(403).json({
        error:
          'Acesso negado (Escopo Multi-Tenant): Você não pode registrar frequência para uma turma fora do seu escopo.',
      });
    }

    const existing = repo
      .getAttendance()
      .find((r) => r.class_id === class_id && r.date === date);

    const record: AttendanceRecord = {
      id: existing ? existing.id : `att-${Date.now()}`,
      class_id,
      date: date || new Date().toISOString().split('T')[0],
      present_student_ids: present_student_ids || [],
      notes: notes || '',
      recorded_by: teacherId,
    };

    repo.saveAttendance(record);
    res.json(record);
  }
);

// 5. Portfolio: GET /api/portfolio & POST /api/portfolio
app.get('/api/portfolio', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const studentId = req.query.student_id as string;

  let items = repo
    .getPortfolio()
    .map((item) => {
      const student = repo.findStudentById(item.student_id);
      const teacher = repo.findUserById(item.teacher?.id || 'teacher-1');
      return {
        ...item,
        student,
        teacher: teacher
          ? { id: teacher.id, name: teacher.name, avatar: teacher.avatar }
          : undefined,
      };
    })
    .filter((item) => {
      if (scope.isGlobalAdmin) return true;
      if (!item.student) return false;
      return scope.allowedClassIds.has(item.student.class_id);
    });

  if (studentId) {
    items = items.filter((it) => it.student_id === studentId);
  }

  res.json(items);
});

app.post(
  '/api/portfolio',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const { student_id, title, description, pedagogical_opinion, media_url, media_type, tags } =
      req.body;
    const teacherId = req.authUser!.id;
    const teacher = repo.findUserById(teacherId);
    const student = repo.findStudentById(student_id);

    if (!student) {
      return res.status(404).json({ error: 'Estudante não encontrado.' });
    }
    if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(student.class_id)) {
      return res.status(403).json({
        error:
          'Acesso negado (Escopo Multi-Tenant): Você não pode registrar portfólio para um estudante fora das suas turmas autorizadas.',
      });
    }

    const newItem: PortfolioItem = {
      id: `port-${Date.now()}`,
      student_id,
      student,
      title: title || 'Registro de Atividade Prática',
      description: description || '',
      pedagogical_opinion:
        pedagogical_opinion ||
        'O estudante demonstrou evolução satisfatória na atividade e autonomia na resolução do desafio.',
      media_url:
        media_url ||
        'https://images.unsplash.com/photo-1509062522246-3755977927d7?w=700&auto=format&fit=crop&q=80',
      media_type: media_type || 'image',
      date: new Date().toISOString().split('T')[0],
      teacher: teacher ? { id: teacher.id, name: teacher.name, avatar: teacher.avatar } : undefined,
      tags: tags || ['Atividade Prática', 'ZDP'],
    };

    repo.addPortfolioItem(newItem);
    res.status(201).json(newItem);
  }
);

// 6. MAPA Assessments: GET /api/mapa-assessments & POST /api/mapa-assessments (Zod + Multi-Tenant Scope)
app.get('/api/mapa-assessments', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const classId = req.query.class_id as string | undefined;

  if (classId && !scope.isGlobalAdmin && !scope.allowedClassIds.has(classId)) {
    return res.status(403).json({
      error:
        'Acesso negado (Escopo Multi-Tenant): Você não possui permissão para consultar avaliações MAPA desta turma.',
    });
  }

  const allAssessments = repo.getAssessments();
  let scopedAssessments = scope.isGlobalAdmin
    ? [...allAssessments]
    : allAssessments.filter((a) => scope.allowedClassIds.has(a.class_id));

  if (classId) {
    scopedAssessments = scopedAssessments.filter((a) => a.class_id === classId);
  }

  res.json(scopedAssessments);
});

app.post(
  '/api/mapa-assessments',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const teacherId = req.authUser!.id;

    const parsed = MapaAssessmentWriteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues.map((i) => i.message).join(' '),
        issues: parsed.error.issues,
      });
    }

    const payload = parsed.data;

    if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(payload.class_id)) {
      return res.status(403).json({
        error:
          'Acesso negado (Escopo Multi-Tenant): Você não possui permissão para agendar avaliações MAPA para uma turma fora da sua escola ou fora do seu allowedTeams.',
      });
    }

    if (
      !scope.isGlobalAdmin &&
      (payload.target_type === 'student' || payload.target_type === 'group') &&
      payload.target_ids.length > 0
    ) {
      const hasUnauthorizedStudent = payload.target_ids.some((sid) => {
        const std = repo.findStudentById(sid);
        return !std || !scope.allowedClassIds.has(std.class_id);
      });
      if (hasUnauthorizedStudent) {
        return res.status(403).json({
          error:
            'Acesso negado (Escopo Multi-Tenant): Um ou mais estudantes selecionados não pertencem às suas turmas autorizadas.',
        });
      }
    }

    const newAssessment: MAPAAssessment = {
      id: `mapa-${Date.now()}`,
      title: payload.title,
      class_id: payload.class_id,
      teacher_id: teacherId,
      target_type: payload.target_type,
      target_ids: payload.target_ids,
      track: payload.track,
      skill_codes: Array.from(new Set(payload.skill_codes)),
      status: 'Agendado',
      scheduled_date: payload.scheduled_date || new Date().toISOString().split('T')[0],
      notes: payload.notes,
    };

    repo.saveAssessment(newAssessment, { prepend: true });
    res.status(201).json(newAssessment);
  }
);

// 7. MAPA Results: POST /api/mapa-results & GET /api/mapa-results (Zod + Multi-Tenant Scope)
app.post(
  '/api/mapa-results',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const parsed = MapaResultWriteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues.map((i) => i.message).join(' '),
        issues: parsed.error.issues,
      });
    }

    const { assessment_id, student_id, score, mastered_skills, teacher_notes } = parsed.data;

    const currentStudent = repo.findStudentById(student_id);
    if (!currentStudent) {
      return res.status(404).json({ error: 'Estudante não encontrado.' });
    }

    if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(currentStudent.class_id)) {
      return res.status(403).json({
        error:
          'Acesso negado (Escopo Multi-Tenant): Você não possui permissão para registrar resultados MAPA para estudantes fora das suas turmas autorizadas.',
      });
    }

    if (assessment_id) {
      const targetAssessment = repo.findAssessmentById(assessment_id);
      if (
        targetAssessment &&
        !scope.isGlobalAdmin &&
        !scope.allowedClassIds.has(targetAssessment.class_id)
      ) {
        return res.status(403).json({
          error:
            'Acesso negado (Escopo Multi-Tenant): A avaliação MAPA informada pertence a uma turma fora do seu escopo.',
        });
      }
    }

    const previousLevel = currentStudent.current_level;

    // Merge newly mastered skills normalized via normalizeSkillCode
    const updatedMastered = Array.from(
      new Set([
        ...(currentStudent.mastered_skills || []).map((sk) => normalizeSkillCode(sk)),
        ...mastered_skills,
      ])
    ).filter(Boolean);

    // Progressive level promotion based on mastered competencies count
    let newLevel: StudentLevel = previousLevel;
    if (updatedMastered.length >= 10 && previousLevel === 'Desbravador') {
      newLevel = 'Mochileiro';
    } else if (updatedMastered.length >= 14 && previousLevel === 'Mochileiro') {
      newLevel = 'Navegador';
    } else if (updatedMastered.length >= 18 && previousLevel === 'Navegador') {
      newLevel = 'Mergulhador';
    }

    const newResult: MAPAResult = {
      id: `res-${Date.now()}`,
      assessment_id,
      student_id,
      score,
      mastered_skills,
      previous_level: previousLevel,
      new_recommended_level: newLevel,
      teacher_notes,
      evaluation_date: new Date().toISOString().split('T')[0],
    };

    repo.addResult(newResult);

    // Update assessment status to Aplicado if assessment_id is provided
    if (assessment_id) {
      const ass = repo.findAssessmentById(assessment_id);
      if (ass) {
        ass.status = 'Aplicado';
        ass.applied_at = new Date().toISOString();
        repo.saveAssessment(ass);
      }
    }

    // Automatically update the student in database
    const updatedStudent = repo.saveStudent({
      ...currentStudent,
      mastered_skills: updatedMastered,
      current_level: newLevel,
      last_assessment_score: newResult.score,
    });

    res.json({ result: newResult, student: updatedStudent });
  }
);

app.get('/api/mapa-results', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const studentId = req.query.student_id as string | undefined;

  if (studentId && !scope.isGlobalAdmin) {
    const targetStudent = repo.findStudentById(studentId);
    if (!targetStudent || !scope.allowedClassIds.has(targetStudent.class_id)) {
      return res.status(403).json({
        error:
          'Acesso negado (Escopo Multi-Tenant): Você não possui permissão para consultar resultados deste estudante.',
      });
    }
  }

  let scopedResults = repo.getResults().filter((r) => {
    if (scope.isGlobalAdmin) return true;
    const std = repo.findStudentById(r.student_id);
    return Boolean(std && scope.allowedClassIds.has(std.class_id));
  });

  if (studentId) {
    scopedResults = scopedResults.filter((r) => r.student_id === studentId);
  }

  res.json(scopedResults);
});

// 8. Planner: GET /api/planner/recommend
app.get('/api/planner/recommend', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const studentsParam = req.query.students as string;
  const skillCode = normalizeSkillCode((req.query.skill as string) || 'L2') || 'L2';

  const studentIds = studentsParam ? studentsParam.split(',') : [];
  const targetedStudents = repo.getStudents().filter(
    (s) =>
      studentIds.includes(s.id) &&
      (scope.isGlobalAdmin || scope.allowedClassIds.has(s.class_id))
  );

  let matchedActivity = dbActivities.find(
    (a) => a.skill_code === skillCode || a.target_skill_code === skillCode
  );

  if (!matchedActivity) {
    matchedActivity = dbActivities[0];
  }

  const studentsAnalyzed = targetedStudents.map((std) => {
    const hasMastered = (std.mastered_skills || []).includes(skillCode);
    return {
      studentId: std.id,
      studentName: std.name,
      currentLevel: std.current_level,
      levelDistance: hasMastered ? 0 : 1,
      differentiationTip: hasMastered
        ? `${std.name} já domina a habilidade ${skillCode}. Oriente-o a atuar como monitor parceiro do colega.`
        : `${std.name} está em fase de ZDP ativa. Forneça suporte de mediação e materiais concretos manipulativos.`,
    };
  });

  res.json({
    activity: matchedActivity,
    recommended_activity: matchedActivity,
    studentsAnalyzed,
    vysgotskySummary: {
      actualDevelopmentLevel: 'Nível Real: Resolução com apoio e decodificação estruturada.',
      proximalTargetLevel: `Zona de Desenvolvimento Proximal (ZDP): Consolidação da competência ${skillCode}.`,
      scaffoldingAdvice:
        'Trabalhar com duplas produtivas heterogêneas e alternar momentos de exploração concreta com síntese reflexiva.',
    },
  });
});

// 9. Planner AI: POST /api/planner/generate-ai (Protected with anonymizeForAI LGPD Art. 14)
app.post(
  '/api/planner/generate-ai',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  async (req: Request, res: Response) => {
    try {
      const scope = req.schoolScope!;
      const { prompt, skill_code, target_students } = req.body;
      const normalizedSkill = normalizeSkillCode(skill_code || 'L2') || 'L2';
      const competency =
        ATIVA_COMPETENCY_TREE.find((c) => c.code === normalizedSkill) || ATIVA_COMPETENCY_TREE[1];

      const rawStudentIds: string[] = Array.isArray(target_students)
        ? target_students.map((s: any) => (typeof s === 'string' ? s : s?.id)).filter(Boolean)
        : [];
      const allStudents = repo.getStudents();
      const resolvedStudents = allStudents.filter(
        (s) =>
          rawStudentIds.includes(s.id) &&
          (scope.isGlobalAdmin || scope.allowedClassIds.has(s.class_id))
      );

      // LGPD Art. 14: Remove obrigatoriamente nome completo, matrícula, e-mail e data de nascimento antes de chamar o Gemini
      const aiSafe = anonymizeForAI({
        students: resolvedStudents,
        skillCodes: [competency.code],
        zdpLevels: [competency.level],
        track: competency.track,
        studentCount: resolvedStudents.length || rawStudentIds.length || 1,
        prompt: prompt || 'Atividade lúdica e cooperativa com foco em inclusão',
        knownStudentNames: allStudents.map((s) => s.name),
      });

      const systemInstruction = `Você é o Assistente Pedagógico Sênior da Plataforma ATIVA, fundamentado na Teoria Histórico-Cultural de Lev Vygotsky, na BNCC e no ODS 4 da ONU (Educação de Qualidade).
Sua missão é gerar um plano de aula prático, estruturado estritamente nos 4 Momentos da Metodologia ATIVA:
1. Preparação (espaço e materiais)
2. Primeiro Momento (10-15 min: acolhimento, engajamento e desafio disparador)
3. Segundo Momento (30 min: laboratório prático com materiais manipulativos em duplas/grupos)
4. Revisão/Sistematização (15 min: consolidação, reflexão e registro formativo)
Além disso, forneça estratégias claras de Diferenciação de Instrução (Apoio / Scaffolding para quem ainda não domina e Desafio para quem já domina).
Responda EXCLUSIVAMENTE em formato JSON compatível com o schema de Activity.`;

      const userPrompt = `Gere uma atividade inovadora para a competência ${aiSafe.competencyCodes[0]}: "${competency.name}" (${competency.description}).
Contexto Anonimizado (LGPD Art. 14): ${aiSafe.pedagogicalPromptContext}.
Instruções adicionais do professor: ${aiSafe.sanitizedPrompt || 'Atividade lúdica e cooperativa com foco em inclusão'}.`;

      if (process.env.GEMINI_API_KEY) {
        const response = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: userPrompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            temperature: 0.7,
          },
        });

        const responseText = response.text || '{}';
        const parsed = JSON.parse(responseText);

        const createdActivity: Activity = {
          id: `act-ai-${Date.now()}`,
          skill_code: competency.code,
          target_skill_code: competency.code,
          skill_name: competency.name,
          description: parsed.description || competency.description,
          activity_name: parsed.activity_name || `Oficina Prática de ${competency.name}`,
          title: parsed.activity_name || `Oficina Prática de ${competency.name}`,
          track: competency.track,
          required_level: competency.level,
          duration_minutes: parsed.duration_minutes || 45,
          age_group: parsed.age_group || aiSafe.approximateAgeRange,
          suggested_group_size: parsed.suggested_group_size || 'Duplas colaborativas',
          materials: parsed.materials || ['Papel sulfite', 'Cartões ilustrados', 'Lápis colorido'],
          character_mascot: 'Guima',
          created_by_ai: true,
          full_guide: {
            preparation:
              parsed.full_guide?.preparation || 'Preparar materiais e organizar as mesas em ilhas.',
            first_moment:
              parsed.full_guide?.first_moment ||
              'Apresentar a história disparadora e conectar com a vida diária dos alunos.',
            second_moment:
              parsed.full_guide?.second_moment ||
              'Prática colaborativa em duplas com mediação do professor.',
            review:
              parsed.full_guide?.review || 'Roda de partilha e síntese coletiva no quadro.',
          },
          differentiation: {
            support:
              parsed.differentiation?.support ||
              'Fornecer apoio com pistas visuais e contagem assistida.',
            challenge:
              parsed.differentiation?.challenge ||
              'Propor que criem uma nova variação do desafio.',
          },
        };

        dbActivities.unshift(createdActivity);
        return res.json(createdActivity);
      } else {
        const fallbackActivity: Activity = {
          id: `act-ai-fallback-${Date.now()}`,
          skill_code: competency.code,
          target_skill_code: competency.code,
          skill_name: competency.name,
          description: `Atividade prática adaptada para ${competency.name}.`,
          activity_name: `Laboratório Ativo: ${competency.name}`,
          title: `Laboratório Ativo: ${competency.name}`,
          track: competency.track,
          required_level: competency.level,
          duration_minutes: 45,
          age_group: aiSafe.approximateAgeRange,
          suggested_group_size: 'Duplas ou quartetos',
          materials: ['Cartelas coloridas', 'Material concreto', 'Fichas de registro'],
          character_mascot: 'Ali',
          created_by_ai: true,
          full_guide: {
            preparation: 'Dispor as mesas em formato circular para estimular a cooperação social.',
            first_moment:
              'Roda de sensibilização com o mascote mediador para levantar hipóteses prévias.',
            second_moment:
              'Desafio em pares com mediação ajustada à Zona de Desenvolvimento Proximal.',
            review:
              'Sistematização dos aprendizados e registro fotográfico no portfólio escolar.',
          },
          differentiation: {
            support:
              'Reduzir a quantidade de variáveis simultâneas e fornecer andaime dialógico.',
            challenge:
              'Estimular a tutoria entre pares e a formulação de problemas correlatos.',
          },
        };

        dbActivities.unshift(fallbackActivity);
        return res.json(fallbackActivity);
      }
    } catch (err: any) {
      console.error('Erro no endpoint generate-ai:', err);
      res.status(500).json({ error: 'Erro ao gerar atividade com IA.', details: err.message });
    }
  }
);

// Save Activity to Bank
app.post(
  '/api/planner/save-activity',
  requireAuth,
  requireWriteAccess,
  (req: Request, res: Response) => {
    const activity: Activity = {
      ...req.body,
      skill_code: req.body.skill_code ? normalizeSkillCode(req.body.skill_code) : req.body.skill_code,
    };
    const existingIdx = dbActivities.findIndex((a) => a.id === activity.id);
    if (existingIdx >= 0) {
      dbActivities[existingIdx] = activity;
    } else {
      dbActivities.unshift(activity);
    }
    res.json(activity);
  }
);

// GET /api/activities - Returns all programmed and matrix activities
app.get('/api/activities', (_req: Request, res: Response) => {
  res.json(dbActivities);
});

// ================= 12K BANCO DE RECURSOS & COMPETÊNCIAS REAL =================
// Carregamento otimizado em memória dos 12.002 registros e dicionário relacional
interface BankActivityRecord {
  ID: string;
  'Skil ID'?: string;
  Skil_ID?: string;
  Competência?: string;
  Competencia?: string;
  'Descrição da competência'?: string;
  Descricao_da_competencia?: string;
  'Nome da Atividade'?: string;
  Nome_da_Atividade?: string;
  'Objetivos da Atividade'?: string;
  Objetivos_da_Atividade?: string;
  Materiais?: string;
  'Duração sugerida'?: number | string;
  Duracao_sugerida?: number | string;
  Links?: string;
  'Nível'?: string;
  Nivel?: string;
  'Quantidade de alunos'?: string;
  Quantidade_de_alunos?: string;
  Momento_alocado?: 1 | 2 | 3 | 4;
  Trilha?: KnowledgeTrack;
  [key: string]: any;
}

function isValidExternalLink(link: any): boolean {
  if (!link || typeof link !== 'string') return false;
  const trimmed = link.trim();
  if (
    !trimmed ||
    trimmed.toLowerCase() === 'null' ||
    trimmed.toLowerCase() === 'undefined' ||
    trimmed.toLowerCase() === 'n/a' ||
    trimmed.toLowerCase() === 'sem link' ||
    trimmed.toLowerCase() === 'nenhum' ||
    trimmed.toLowerCase() === '-' ||
    trimmed === '#' ||
    trimmed.toLowerCase().includes('ativa.educacao.gov.br') ||
    trimmed.toLowerCase().includes('localhost') ||
    trimmed.toLowerCase().includes('example.com')
  ) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return /^https?:\/\/[^\s]+$/i.test(trimmed);
  }
}

let cachedTrackBanks: Map<string, BankActivityRecord[]> = new Map();
let cachedCompetencyDict: Map<string, any> = new Map();
let cachedCompetencyList: any[] = [];

function loadCompetencyDictionary() {
  if (cachedCompetencyList.length > 0) {
    return { dict: cachedCompetencyDict, list: cachedCompetencyList };
  }

  try {
    const compCandidates = [
      path.join(__dirname, 'data', 'banco_de_competencia.json'),
      path.join(__dirname, 'banco_de_competencia.json'),
      path.join(__dirname, 'public', 'data', 'banco_de_competencia.json'),
      path.join(__dirname, 'data', 'banco_de_competência.json'),
    ];
    let rawComp = '[]';
    for (const p of compCandidates) {
      if (fs.existsSync(p)) {
        rawComp = fs.readFileSync(p, 'utf8');
        break;
      }
    }

    const rawCompItems: any[] = JSON.parse(rawComp);
    const sanitized = sanitizeCompetencyCatalog(rawCompItems, { logReport: true });

    cachedCompetencyDict.clear();
    cachedCompetencyList = sanitized.catalog;

    for (const entry of sanitized.catalog) {
      cachedCompetencyDict.set(entry.code, entry);
      cachedCompetencyDict.set(entry.normalizedCode, entry);
      for (const alias of entry.aliases || []) {
        if (!cachedCompetencyDict.has(alias)) {
          cachedCompetencyDict.set(alias, entry);
        }
      }
    }
  } catch (err) {
    console.error('[loadCompetencyDictionary] Erro ao carregar banco_de_competencia.json:', err);
  }

  return { dict: cachedCompetencyDict, list: cachedCompetencyList };
}

let cachedAcolhimento: BankActivityRecord[] | null = null;

/**
 * REQUISITO 1 & 4: Gatilho do Momento 1 (Acolhimento)
 * Roteamento exclusivo para o arquivo banco_atividades_acolhimento_momento1.json
 * preservando intacta a estrutura exclusiva do Momento 1 (RECEPÇÃO E CONEXÃO NA PORTA,
 * Preparação prévia, CHAMADA CRIATIVA, ROTEIRO DA ATIVIDADE DE MINDFULNESS).
 */
function getAcolhimentoActivitiesLazy(): BankActivityRecord[] {
  if (cachedAcolhimento && cachedAcolhimento.length > 0) return cachedAcolhimento;

  const candidatePaths = [
    path.join(__dirname, 'data', 'banco_atividades_acolhimento_momento1.json'),
    path.join(__dirname, 'banco_atividades_acolhimento_momento1.json'),
    path.join(__dirname, 'public', 'data', 'banco_atividades_acolhimento_momento1.json'),
    path.join(process.cwd(), 'data', 'banco_atividades_acolhimento_momento1.json'),
    path.join(process.cwd(), 'public', 'data', 'banco_atividades_acolhimento_momento1.json'),
  ];

  let raw = '[]';
  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      raw = fs.readFileSync(p, 'utf8');
      break;
    }
  }

  try {
    const rawItems: any[] = JSON.parse(raw);
    cachedAcolhimento = sanitizeAcolhimentoBank(rawItems) as unknown as BankActivityRecord[];
    console.log(`[Lazy Loading] Banco de Acolhimento Momento 1 carregado sob demanda (estrutura intacta): ${cachedAcolhimento.length} rituais de acolhimento.`);
    return cachedAcolhimento;
  } catch (e) {
    console.error('[Lazy Loading] Erro ao carregar acolhimento momento 1:', e);
    return [];
  }
}

/**
 * REQUISITO 1, 2 & 3: Lazy Loading de Acordo com a Trilha + Saneamento Programático
 * O sistema não carrega todos os arquivos na memória de uma vez.
 * A leitura e o saneamento do JSON são executados dinamicamente, condicionados à Trilha requisitada.
 * Roteamento bifurcado para Linguagens (Leitura + Escrita).
 */
function getTrackActivitiesLazy(track?: string): BankActivityRecord[] {
  const cleanTrack = String(track || '').trim();

  // Roteamento bifurcado especial para Linguagens -> Leitura + Escrita
  if (
    cleanTrack === 'Linguagens' ||
    cleanTrack === 'Língua Portuguesa' ||
    cleanTrack === 'Português'
  ) {
    if (cachedTrackBanks.has('Linguagens')) {
      return cachedTrackBanks.get('Linguagens')!;
    }
    const leitura = getTrackActivitiesLazy('Leitura');
    const escrita = getTrackActivitiesLazy('Redação');
    const combined = [...leitura, ...escrita];
    cachedTrackBanks.set('Linguagens', combined);
    console.log(`[Lazy Loading] Roteamento bifurcado de Linguagens: ${leitura.length} Leitura + ${escrita.length} Escrita = ${combined.length} total.`);
    return combined;
  }

  if (cleanTrack && cachedTrackBanks.has(cleanTrack)) {
    return cachedTrackBanks.get(cleanTrack)!;
  }

  const fileMap: Record<string, string> = {
    'Matemática': 'banco_atividades_matematica.json',
    'Habilidades para a Vida': 'banco_atividades_habilidades.json',
    'Leitura': 'banco_atividades_leitura.json',
    'Redação': 'banco_atividades_escrita.json',
    'Escrita': 'banco_atividades_escrita.json',
    'Inglês': 'banco_atividades_ingles.json',
    'Descoberta': 'banco_atividades_descoberta.json',
  };

  const targetFilename = cleanTrack ? fileMap[cleanTrack] : null;

  if (targetFilename) {
    const candidatePaths = [
      path.join(__dirname, 'data', targetFilename),
      path.join(__dirname, targetFilename),
      path.join(__dirname, 'public', 'data', targetFilename),
    ];

    let raw = '[]';
    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        raw = fs.readFileSync(p, 'utf8');
        break;
      }
    }

    try {
      const parsedRaw: any[] = JSON.parse(raw);

      if (cleanTrack === 'Descoberta') {
        const sanitizedDesc = sanitizeDescobertaBank(parsedRaw);
        const items = sanitizedDesc.items as unknown as BankActivityRecord[];
        cachedTrackBanks.set(cleanTrack, items);
        console.log(
          `[Lazy Loading] Trilha "Descoberta" carregada e saneada sob demanda: ${items.length} itens (${sanitizedDesc.repairedCount} Momento 2 corrigidos).`
        );
        return items;
      }

      const sanitizedTrack = sanitizeTrackActivityBank(parsedRaw, cleanTrack);
      const items = sanitizedTrack.items as unknown as BankActivityRecord[];
      cachedTrackBanks.set(cleanTrack, items);
      console.log(
        `[Lazy Loading] Trilha "${cleanTrack}" carregada e saneada sob demanda: ${sanitizedTrack.rawRowCount} linhas -> ${items.length} atividades únicas (-${sanitizedTrack.mergedDuplicatesCount} duplicatas agrupadas).`
      );
      return items;
    } catch (e) {
      console.error(`[Lazy Loading] Erro ao carregar arquivo da trilha ${cleanTrack}:`, e);
      cachedTrackBanks.set(cleanTrack, []);
      return [];
    }
  }

  // Se nenhuma trilha foi especificada, carrega banco unificado sob demanda
  if (cachedTrackBanks.has('ALL')) {
    return cachedTrackBanks.get('ALL')!;
  }

  const candidateAllPaths = [
    path.join(__dirname, 'data', 'banco_de_atividades.json'),
    path.join(__dirname, 'banco_de_atividades.json'),
    path.join(__dirname, 'public', 'data', 'banco_de_atividades.json'),
  ];
  let rawAll = '[]';
  for (const p of candidateAllPaths) {
    if (fs.existsSync(p)) {
      rawAll = fs.readFileSync(p, 'utf8');
      break;
    }
  }

  try {
    const allRaw: any[] = JSON.parse(rawAll);
    if (allRaw.length > 0) {
      const sanitizedAll = sanitizeTrackActivityBank(allRaw);
      const items = sanitizedAll.items as unknown as BankActivityRecord[];
      cachedTrackBanks.set('ALL', items);
      return items;
    }
    return [];
  } catch {
    return [];
  }
}

function getBankData() {
  const { dict, list } = loadCompetencyDictionary();
  const bank = getTrackActivitiesLazy();
  return { bank, dict, list };
}

function parseActivityContentServer(
  rawText?: string,
  rawResumo?: string,
  rawPrep?: string,
  rawObj?: string
) {
  let resumo = (rawResumo || '').trim();
  if (/Atividade estruturada para o Momento/i.test(resumo)) {
    resumo = '';
  }
  let preparacao = (rawPrep || '').trim();
  let objetivo = (rawObj || '').trim();
  let descricao = '';
  const momentos: Array<{ title: string; text: string }> = [];

  const text = (rawText || '').trim();
  if (text) {
    const sectionRegex = /(?:^|[\n.\s])\s*(OBJETIVOS?|RESUMO|PREPARA[ÇC][ÃA]O(?:\s*\([^)]*\))?|DESCRI[ÇC][ÃA]O(?:\s+DA\s+ATIVIDADE)?)(?:\s*:|\s*(?=\n))/gi;
    let match: RegExpExecArray | null;
    const sections: Array<{ header: string; start: number; headerEnd: number }> = [];

    while ((match = sectionRegex.exec(text)) !== null) {
      sections.push({
        header: match[1].toUpperCase(),
        start: match.index,
        headerEnd: sectionRegex.lastIndex,
      });
    }

    if (sections.length > 0) {
      for (let i = 0; i < sections.length; i++) {
        const curr = sections[i];
        const nextStart = i + 1 < sections.length ? sections[i + 1].start : text.length;
        const sectionContent = text.slice(curr.headerEnd, nextStart).trim();
        const h = curr.header;

        if (/RESUMO/i.test(h)) {
          if (!resumo) resumo = sectionContent;
        } else if (/PREPARA/i.test(h)) {
          if (!preparacao) preparacao = sectionContent;
        } else if (/OBJETIVO/i.test(h)) {
          if (!objetivo) objetivo = sectionContent;
        } else if (/DESCRI/i.test(h)) {
          descricao = sectionContent;
        }
      }
    } else {
      if (!objetivo) objetivo = text;
    }
  }

  const textToParseMoments = descricao || text;
  if (textToParseMoments) {
    const momentRegex = /(?:^|\n|(?<=\.\s+))\s*((?:(?:PRIMEIR[OA]|SEGUND[OA]|TERCEIR[OA]|QUART[OA]|QUINT[OA]|SEXT[OA]|S[EÉ]TIM[OA]|[UÚ]LTIM[OA]|1[ºo°ªa]|2[ºo°ªa]|3[ºo°ªa]|4[ºo°ªa]|5[ºo°ªa])\s+(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)|(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)\s+(?:\d+|[IVXLCDM]+)|Primeir[oa]\s+(?:momento|parte|etapa|fase|passo)|Segund[oa]\s+(?:momento|parte|etapa|fase|passo)|Terceir[oa]\s+(?:momento|parte|etapa|fase|passo)|Quart[oa]\s+(?:momento|parte|etapa|fase|passo)|Quint[oa]\s+(?:momento|parte|etapa|fase|passo)|[UÚ]ltim[oa]\s+(?:momento|parte|etapa|fase|passo))(?:(?:\s*[—\-–]\s*revis[ãa]o\s+(?:de|do)\s+conte[úu]do)?[^\n:]*?(?:\([^)]*min[^)]*\)|[:—\-–]))?)/gi;
    let mMatch: RegExpExecArray | null;
    const mIndices: Array<{ title: string; index: number; end: number }> = [];

    while ((mMatch = momentRegex.exec(textToParseMoments)) !== null) {
      const matchedTitle = mMatch[1].trim();
      const matchIndex = mMatch.index + (mMatch[0].length - mMatch[1].length);

      // Descarta falsos positivos causados por menções narrativas no meio de frases:
      // Ex: "No segundo momento...", "Neste segundo momento...", "Finalizado o segundo momento..."
      const prefix = textToParseMoments.slice(Math.max(0, matchIndex - 30), matchIndex).toLowerCase();
      if (/\b(no|neste|num|do|da|nesse|durante\s+o|após\s+o|finalizado\s+o|ao\s+final\s+do)\s+$/i.test(prefix)) {
        continue;
      }

      // Descarta menções em prosa que não têm formato de cabeçalho e terminam com pontuação narrativa
      const postChar = textToParseMoments.slice(matchIndex + matchedTitle.length, matchIndex + matchedTitle.length + 5);
      if (!/[:—\-–]|\([^)]*min/i.test(matchedTitle) && /^[,.]/.test(postChar.trim())) {
        continue;
      }

      mIndices.push({
        title: matchedTitle,
        index: matchIndex,
        end: matchIndex + matchedTitle.length,
      });
    }

    if (mIndices.length > 0) {
      for (let i = 0; i < mIndices.length; i++) {
        const curr = mIndices[i];
        const nextStart = i + 1 < mIndices.length ? mIndices[i + 1].index : textToParseMoments.length;
        let body = textToParseMoments.slice(curr.end, nextStart).trim();
        body = body.replace(/^[:—\-–\s]+/, '');
        const cleanTitle = curr.title.replace(/[:—\-–\s]+$/, '').trim();
        momentos.push({ title: cleanTitle, text: body });
      }
    } else if (descricao && descricao.length > 20) {
      momentos.push({
        title: 'Desenvolvimento Prático da Atividade',
        text: descricao,
      });
    }
  }

  return {
    resumo,
    preparacao,
    objetivo,
    descricao: descricao || (momentos.length > 0 ? '' : text),
    momentos,
  };
}

// GET & POST /api/activities/search - Busca assíncrona paginada com Lazy Loading e Perfect Match
const handleActivitySearch = (req: Request, res: Response) => {
  const queryParams = req.method === 'POST' ? req.body : req.query;
  const track = (queryParams.track as string) || '';
  const momentParam = Number(queryParams.moment) || 3;
  const maxDuration = Number(queryParams.max_duration || queryParams.maxDuration) || 90;
  const searchQuery = String(queryParams.query || queryParams.searchQuery || '').trim().toLowerCase();
  const page = Math.max(1, Number(queryParams.page) || 1);
  const limit = Math.max(1, Math.min(50, Number(queryParams.limit) || 12));

  // GATILHO DO MOMENTO 1 (ACOLHIMENTO)
  // Independentemente da Trilha acadêmica selecionada (Matemática, Inglês, etc.),
  // quando o front-end requisitar o bloco inicial da aula (momento 1),
  // o sistema roteia a busca exclusivamente para o arquivo banco_atividades_acolhimento_momento1.json.
  if (momentParam === 1) {
    const acolhimentoList = getAcolhimentoActivitiesLazy();
    let filteredAcolhimento = acolhimentoList;
    if (searchQuery) {
      filteredAcolhimento = acolhimentoList.filter((a) =>
        (a['Nome da Atividade'] || a.Nome_da_Atividade || a.name || '').toLowerCase().includes(searchQuery) ||
        (a['RECEPÇÃO E CONEXÃO NA PORTA'] || '').toLowerCase().includes(searchQuery) ||
        (a['CHAMADA CRIATIVA'] || '').toLowerCase().includes(searchQuery) ||
        (a['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] || '').toLowerCase().includes(searchQuery) ||
        (a['Preparação prévia'] || '').toLowerCase().includes(searchQuery)
      );
    }
    const total = filteredAcolhimento.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const startIndex = (page - 1) * limit;
    const paginatedItems = filteredAcolhimento.slice(startIndex, startIndex + limit);

    return res.json({
      items: paginatedItems,
      total,
      page,
      limit,
      totalPages,
      hasMore: page < totalPages,
      criteria: {
        track: track || 'Acolhimento',
        moment: 1,
        source_file: 'banco_atividades_acolhimento_momento1.json',
      },
    });
  }

  // GATILHO DE DESCOBERTA (INTERDISCIPLINAR COM FILTRO DE ASSUNTO PRINCIPAL)
  if (track === 'Descoberta') {
    const subjectParam = String(
      queryParams.subject || queryParams.theme || queryParams.assunto_principal || queryParams.assuntoPrincipal || ''
    ).trim();

    const descobertaBank = getTrackActivitiesLazy('Descoberta');
    let filteredDescoberta = descobertaBank;

    // Matching por "Assunto Principal"
    if (subjectParam && subjectParam.toLowerCase() !== 'todos' && subjectParam.toLowerCase() !== 'all') {
      const normSubject = subjectParam.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      filteredDescoberta = descobertaBank.filter((item) => {
        const itemAssunto = String(item['Assunto Principal'] || item.assunto_principal || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        return itemAssunto.includes(normSubject) || normSubject.includes(itemAssunto);
      });
    }

    // Busca textual opcional (normalizada sem acentos)
    if (searchQuery) {
      const normSearch = searchQuery.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      filteredDescoberta = filteredDescoberta.filter((item) => {
        const hay = [
          item['Nome da Atividade'] || item.Nome_da_Atividade,
          item['Objetivos da Atividade'] || item.Objetivos_da_Atividade,
          item.Resumo || item.resumo,
          item['Assunto Principal'],
          item.ID,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        return hay.includes(normSearch);
      });
    }

    // Duração sugerida
    filteredDescoberta = filteredDescoberta.filter((item) => {
      const rawDur = Number(item['Duração sugerida'] ?? item.Duracao_sugerida);
      const duration = !isNaN(rawDur) && rawDur > 0 ? rawDur : 50;
      return duration <= maxDuration;
    });

    const total = filteredDescoberta.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const startIndex = (page - 1) * limit;
    const pageItems = filteredDescoberta.slice(startIndex, startIndex + limit);

    const items = pageItems.map((item) => {
      const actName = String(item['Nome da Atividade'] || item.Nome_da_Atividade || '').trim();
      const rawDur = Number(item['Duração sugerida'] ?? item.Duracao_sugerida) || 50;
      const detailedDesc = String(item['Objetivos da Atividade'] || item.Objetivos_da_Atividade || '');
      const mats = String(item.Materiais || 'Materiais manipuláveis investigativos de Descoberta');
      const assunto = String(item['Assunto Principal'] || item.assunto_principal || 'Ciência e Descoberta');

      const m1Raw = item['Momento 1 da Atividade'] || item.momento_1_atividade || '';
      const m2Raw = item['Momento 2 da Atividade'] || item.momento_2_atividade || '';
      const m3Raw = item['Momento 3 da Atividade'] || item.momento_3_atividade || '';

      const dedicatedMoments: Array<{ title: string; text: string }> = [];
      if (m1Raw) {
        const match = String(m1Raw).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
        dedicatedMoments.push({
          title: match ? match[1].trim() : '1º Momento: Contextualização e Problematização',
          text: match ? match[2].trim() : String(m1Raw).trim(),
        });
      }
      if (m2Raw) {
        const match = String(m2Raw).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
        dedicatedMoments.push({
          title: match ? match[1].trim() : '2º Momento: Investigação Prática e Colaborativa',
          text: match ? match[2].trim() : String(m2Raw).trim(),
        });
      }
      if (m3Raw) {
        const match = String(m3Raw).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
        dedicatedMoments.push({
          title: match ? match[1].trim() : '3º Momento: Síntese e Compartilhamento',
          text: match ? match[2].trim() : String(m3Raw).trim(),
        });
      }

      const fullDesc = dedicatedMoments.length > 0
        ? dedicatedMoments.map((m) => `${m.title}: ${m.text}`).join('\n\n')
        : detailedDesc;

      return {
        id: item.ID,
        ID: item.ID,
        Skil_ID: item.ID,
        skill_code: item.ID,
        competency_code: 'DESCOBERTA',
        Competencia: 'DESCOBERTA',
        competency_name: assunto,
        Descricao_da_competencia: `Trilha Descoberta: Investigação científica e interdisciplinar em ${assunto}.`,
        Nome_da_Atividade: actName,
        name: actName,
        title: actName,
        activity_name: actName,
        Objetivo: detailedDesc,
        objetivo: detailedDesc,
        Objetivos_da_Atividade: detailedDesc,
        detailed_description: fullDesc,
        description: fullDesc,
        'Descrição da Atividade': fullDesc,
        descricao_atividade: fullDesc,
        momentos_detalhados: dedicatedMoments,
        Resumo: item.Resumo || item.resumo || `Investigação interdisciplinar do tema ${assunto}.`,
        resumo: item.Resumo || item.resumo || `Investigação interdisciplinar do tema ${assunto}.`,
        Preparação: item['Preparação'] || item.Preparacao || item.preparacao || 'Organizar a sala em ilhas colaborativas e separar os materiais de observação.',
        preparacao: item['Preparação'] || item.Preparacao || item.preparacao || 'Organizar a sala em ilhas colaborativas e separar os materiais de observação.',
        'Momento 1 da Atividade': m1Raw || 'Contextualização e Problematização (10 min).',
        momento_1_atividade: m1Raw || 'Contextualização e Problematização (10 min).',
        'Momento 2 da Atividade': m2Raw || 'Investigação Prática e Colaborativa (30 min).',
        momento_2_atividade: m2Raw || 'Investigação Prática e Colaborativa (30 min).',
        'Momento 3 da Atividade': m3Raw || 'Síntese e Compartilhamento (10 min).',
        momento_3_atividade: m3Raw || 'Síntese e Compartilhamento (10 min).',
        Materiais: mats,
        materials: mats.split(',').map((s) => s.trim()),
        Duracao_sugerida: rawDur,
        suggested_duration_minutes: rawDur,
        duration_minutes: rawDur,
        Nivel: 'Desbravador',
        'Nível': 'Desbravador',
        required_level: 'Desbravador',
        Quantidade_de_alunos: item['Quantidade de alunos'] || 'Pequenos grupos',
        target_group_size: item['Quantidade de alunos'] || 'Pequenos grupos',
        Momento_alocado: (momentParam as 1 | 2 | 3 | 4) || 3,
        Trilha: 'Descoberta',
        track: 'Descoberta',
        'Assunto Principal': assunto,
        assunto_principal: assunto,
        groupSize: item.groupSize || normalizeStudentGroupSize(item['Quantidade de alunos']).primary,
        groupSizes: item.groupSizes || normalizeStudentGroupSize(item['Quantidade de alunos']).all,
        requiresPrintableSheet:
          typeof item.requiresPrintableSheet === 'boolean'
            ? item.requiresPrintableSheet
            : detectRequiresPrintableSheet(actName, detailedDesc, mats),
        Mascote: 'Milo',
        created_by_ai: false,
        articulated_skills: ['DESCOBERTA'],
        articulated_competencies: [
          {
            code: 'DESCOBERTA',
            name: assunto,
            role: 'focal',
            differentiation_note: 'Desafio investigativo interdisciplinar',
          },
        ],
      };
    });

    return res.json({
      items,
      total,
      page,
      limit,
      totalPages,
      hasMore: page < totalPages,
      criteria: {
        track: 'Descoberta',
        subject: subjectParam,
        moment: momentParam,
        source_file: 'banco_atividades_descoberta.json',
      },
    });
  }

  const bank = getTrackActivitiesLazy(track);
  const { dict } = loadCompetencyDictionary();

  const skillCodesParam = queryParams.skill_codes || queryParams.skillCodes || '';
  const skilIdsParam = queryParams.skil_ids || queryParams.skilIds || '';
  const studentLevelsParam = queryParams.student_levels || queryParams.studentLevels || '';

  const targetCodes: string[] = Array.isArray(skillCodesParam)
    ? skillCodesParam
    : String(skillCodesParam).split(',').map((s) => s.trim()).filter(Boolean);

  const normalizedTargetCodes = Array.from(
    new Set(targetCodes.flatMap((c) => getReconciledSkillCodes(c)))
  );

  const targetSkilIds: string[] = Array.isArray(skilIdsParam)
    ? skilIdsParam
    : String(skilIdsParam).split(',').map((s) => s.trim()).filter(Boolean);

  const targetLevels: string[] = Array.isArray(studentLevelsParam)
    ? studentLevelsParam
    : String(studentLevelsParam).split(',').map((s) => s.trim()).filter(Boolean);

  // EXECUÇÃO DA LÓGICA DE INTERSEÇÃO (MATCH PERFEITO COM COMPETÊNCIAS AGRUPADAS E RECONCILIADAS)
  const filtered = bank.filter((item) => {
    const rawCode = String(item['Competência'] || item.Competencia || '').trim();
    const cleanUpper = rawCode.toUpperCase();
    const itemNormCode = normalizeSkillCode(cleanUpper);
    const itemCompetencies: string[] = Array.isArray(item.competencies) && item.competencies.length > 0
      ? item.competencies
      : (itemNormCode ? [itemNormCode] : []);
    const itemSkillIds: string[] = Array.isArray(item.skillIds) && item.skillIds.length > 0
      ? item.skillIds
      : [String(item['Skil ID'] || item.Skil_ID || '').trim()].filter(Boolean);
    const itemId = String(item.ID || '').trim();

    // A. Trilha
    let itemTrack: KnowledgeTrack = (item.track as KnowledgeTrack) || 'Habilidades para a Vida';
    if (!item.track) {
      if (cleanUpper.startsWith('H')) itemTrack = 'Habilidades para a Vida';
      else if (cleanUpper.startsWith('L')) itemTrack = 'Leitura';
      else if (cleanUpper.startsWith('MA') || cleanUpper.startsWith('MB') || cleanUpper.startsWith('MC')) itemTrack = 'Matemática';
      else if (cleanUpper.startsWith('E')) itemTrack = 'Redação';
      else if (cleanUpper.startsWith('I')) itemTrack = 'Inglês';
      else if (cleanUpper.startsWith('D')) itemTrack = 'Descoberta';
    }

    if (track) {
      if (track === 'Linguagens' || track === 'Língua Portuguesa' || track === 'Português') {
        if ((itemTrack as string) !== 'Leitura' && (itemTrack as string) !== 'Redação') {
          return false;
        }
      } else if (itemTrack !== track) {
        return false;
      }
    }

    // Momento 1: Acolhimento e engajamento não filtra por habilidade alvo curricular
    if (momentParam === 1) {
      return true;
    }

    // B. & C. Interseção Focal por Skil ID e Competência (suporta array competencies[] agrupado por ID)
    if (!searchQuery) {
      if (normalizedTargetCodes.length > 0 || targetSkilIds.length > 0) {
        const matchCode = itemCompetencies.some((c) => normalizedTargetCodes.includes(c));
        const matchSkilId =
          itemSkillIds.some((sid) => targetSkilIds.includes(sid)) || targetSkilIds.includes(itemId);
        if (!matchCode && !matchSkilId) {
          return false;
        }
      }

      // C. Nível dos alunos (ignora rótulo antigo G1/G2, mapeia taxonomia e ZDP)
      if (targetLevels.length > 0) {
        const rawItemLvl = String(item['Nível'] || item.Nivel || '').trim().toUpperCase();
        const desc = String(item['Descrição da competência'] || item.Descricao_da_competencia || '').toUpperCase();
        let actLevel = 'Desbravador';
        if (rawItemLvl === 'G1') actLevel = 'Mochileiro';
        else if (rawItemLvl === 'G2') actLevel = 'Navegador';
        else if (rawItemLvl === 'GA') actLevel = 'Alpinista';
        else if (['DESBRAVADOR', 'MOCHILEIRO', 'NAVEGADOR', 'MERGULHADOR', 'ALPINISTA', 'AVIADOR', 'ASTRONAUTA'].includes(rawItemLvl)) {
          actLevel = rawItemLvl.charAt(0) + rawItemLvl.slice(1).toLowerCase();
        } else if (desc.includes('ASTRONAUTA')) actLevel = 'Astronauta';
        else if (desc.includes('AVIADOR')) actLevel = 'Aviador';
        else if (desc.includes('ALPINISTA')) actLevel = 'Alpinista';
        else if (desc.includes('MERGULHADOR')) actLevel = 'Mergulhador';
        else if (desc.includes('NAVEGADOR')) actLevel = 'Navegador';
        else if (desc.includes('MOCHILEIRO')) actLevel = 'Mochileiro';
        else {
          const numMatch = cleanUpper.match(/\d+/);
          if (numMatch) {
            const n = parseInt(numMatch[0], 10);
            if (n <= 10) actLevel = 'Desbravador';
            else if (n <= 25) actLevel = 'Mochileiro';
            else if (n <= 45) actLevel = 'Navegador';
            else if (n <= 70) actLevel = 'Mergulhador';
            else if (n <= 95) actLevel = 'Alpinista';
            else if (n <= 120) actLevel = 'Aviador';
            else actLevel = 'Astronauta';
          }
        }

        const levelOrder = ['Desbravador', 'Mochileiro', 'Navegador', 'Mergulhador', 'Alpinista', 'Aviador', 'Astronauta'];
        const actIdx = levelOrder.indexOf(actLevel);
        const matchesLevel = targetLevels.some((tl) => {
          let cleanLvl = tl;
          if (tl.toUpperCase() === 'G1') cleanLvl = 'Mochileiro';
          if (tl.toUpperCase() === 'G2') cleanLvl = 'Navegador';
          if (tl.toUpperCase() === 'GA') cleanLvl = 'Alpinista';

          const tIdx = levelOrder.indexOf(cleanLvl);
          return Math.abs(actIdx - tIdx) <= 1; // ZDP proximal
        });

        if (!matchesLevel) return false;
      }
    }

    // Duração máxima
    const rawDur = Number(item['Duração sugerida'] ?? item.Duracao_sugerida);
    const duration = !isNaN(rawDur) && rawDur > 0 ? rawDur : (momentParam === 3 ? 35 : 15);
    if (duration > maxDuration) {
      return false;
    }

    // Busca textual opcional por palavras dos nomes das atividades
    if (searchQuery) {
      const norm = (s?: any) =>
        String(s ?? '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim();
      const qWords = norm(searchQuery).split(/\s+/).filter(Boolean);
      const nameNorm = norm(item['Nome da Atividade'] || item.Nome_da_Atividade || '');
      const matchesName = qWords.length > 0 && qWords.every((w) => nameNorm.includes(w));
      if (!matchesName) {
        const otherNorm = norm(
          String(item['Descrição da competência'] || '') + ' ' +
          String(item['Objetivos da Atividade'] || '') + ' ' +
          String(item.Resumo || '') + ' ' +
          itemCompetencies.join(' ')
        );
        if (!qWords.every((w) => otherNorm.includes(w))) {
          return false;
        }
      }
    }

    return true;
  });

  const total = filtered.length;
  const totalPages = Math.ceil(total / limit) || 1;
  const startIndex = (page - 1) * limit;
  const rawPageItems = filtered.slice(startIndex, startIndex + limit);

  // Normalização rica para entrega ao frontend (incluindo competencies[], groupSize, requiresPrintableSheet e variations)
  const items = rawPageItems.map((item) => {
    const rawCode = String(item['Competência'] || item.Competencia || '').trim();
    const cleanUpper = rawCode.toUpperCase();
    const primaryCode = normalizeSkillCode(cleanUpper) || rawCode;
    const competencies: string[] = Array.isArray(item.competencies) && item.competencies.length > 0
      ? item.competencies
      : (primaryCode ? [primaryCode] : []);
    const desc = String(item['Descrição da competência'] || item.Descricao_da_competencia || '').trim();
    const skilId = String(item['Skil ID'] || item.Skil_ID || item.ID || '').trim();

    let itemTrack: KnowledgeTrack = (item.track as KnowledgeTrack) || 'Habilidades para a Vida';
    if (!item.track) {
      if (cleanUpper.startsWith('H')) itemTrack = 'Habilidades para a Vida';
      else if (cleanUpper.startsWith('L')) itemTrack = 'Leitura';
      else if (cleanUpper.startsWith('MA') || cleanUpper.startsWith('MB') || cleanUpper.startsWith('MC')) itemTrack = 'Matemática';
      else if (cleanUpper.startsWith('E')) itemTrack = 'Redação';
      else if (cleanUpper.startsWith('I')) itemTrack = 'Inglês';
      else if (cleanUpper.startsWith('D')) itemTrack = 'Descoberta';
    }

    let actName = String(item['Nome da Atividade'] || item.Nome_da_Atividade || '').trim();
    if (!actName) {
      const shortDesc = desc.length > 55 ? desc.slice(0, 52) + '...' : desc;
      if (itemTrack === 'Habilidades para a Vida') actName = `Roda & Vivência: ${shortDesc || primaryCode}`;
      else if (itemTrack === 'Matemática') actName = `Laboratório Matemático: ${shortDesc || primaryCode}`;
      else if (itemTrack === 'Redação') actName = `Oficina Autoral: ${shortDesc || primaryCode}`;
      else if (itemTrack === 'Inglês') actName = `Immersion Practice: ${shortDesc || primaryCode}`;
      else actName = `Laboratório Prático: ${shortDesc || primaryCode}`;
    }

    const rawItemLvl = String(item['Nível'] || item.Nivel || '').trim().toUpperCase();
    let actLevel = 'Desbravador';
    if (rawItemLvl === 'G1' || (rawItemLvl.includes('G1') && !rawItemLvl.includes('G2'))) actLevel = 'Mochileiro';
    else if (rawItemLvl === 'G2' || rawItemLvl.includes('G2')) actLevel = 'Navegador';
    else if (rawItemLvl === 'GA' || rawItemLvl.includes('GA')) actLevel = 'Alpinista';
    else if (['DESBRAVADOR', 'MOCHILEIRO', 'NAVEGADOR', 'MERGULHADOR', 'ALPINISTA', 'AVIADOR', 'ASTRONAUTA'].includes(rawItemLvl)) {
      actLevel = rawItemLvl.charAt(0) + rawItemLvl.slice(1).toLowerCase();
    } else if (desc.toUpperCase().includes('ASTRONAUTA')) actLevel = 'Astronauta';
    else if (desc.toUpperCase().includes('AVIADOR')) actLevel = 'Aviador';
    else if (desc.toUpperCase().includes('ALPINISTA')) actLevel = 'Alpinista';
    else if (desc.toUpperCase().includes('MERGULHADOR')) actLevel = 'Mergulhador';
    else if (desc.toUpperCase().includes('NAVEGADOR')) actLevel = 'Navegador';
    else if (desc.toUpperCase().includes('MOCHILEIRO')) actLevel = 'Mochileiro';
    else {
      const numMatch = cleanUpper.match(/\d+/);
      if (numMatch) {
        const n = parseInt(numMatch[0], 10);
        if (n <= 10) actLevel = 'Desbravador';
        else if (n <= 25) actLevel = 'Mochileiro';
        else if (n <= 45) actLevel = 'Navegador';
        else if (n <= 70) actLevel = 'Mergulhador';
        else if (n <= 95) actLevel = 'Alpinista';
        else if (n <= 120) actLevel = 'Aviador';
        else actLevel = 'Astronauta';
      }
    }

    const rawDur = Number(item['Duração sugerida'] ?? item.Duracao_sugerida);
    const duration = !isNaN(rawDur) && rawDur > 0 ? rawDur : (momentParam === 3 ? 35 : 15);

    const rawDescText = String(
      item['Objetivos da Atividade'] ||
      item.Objetivos_da_Atividade ||
      item.detailed_description ||
      ''
    ).trim();

    const structuredParsed = item.parsedObjectives || parseStructuredActivityObjectives(rawDescText, {
      resumo: item.Resumo || item.resumo,
      preparacao: item['Preparação prévia'] || item.Preparação || item.preparacao,
      objetivo: item.Objetivo || item.objetivo,
    });

    const realResumo = structuredParsed.summary;
    const realPrep = structuredParsed.preparation;
    const realObj = structuredParsed.objective || desc || primaryCode;
    const realDesc = structuredParsed.description || rawDescText;
    const realMoments = structuredParsed.moments || [];

    const mats = String(item.Materiais || 'Fichas didáticas ATIVA, Materiais manipuláveis, Caderno de Registro / Portfólio');
    const mascot = itemTrack === 'Habilidades para a Vida' ? 'Garu' : itemTrack === 'Matemática' ? 'Cléo' : 'Guima';
    const groupNorm = item.groupSize
      ? { primary: item.groupSize, all: item.groupSizes || [item.groupSize] }
      : normalizeStudentGroupSize(item['Quantidade de alunos'] || item.Quantidade_de_alunos);
    const requiresPrintable =
      typeof item.requiresPrintableSheet === 'boolean'
        ? item.requiresPrintableSheet
        : detectRequiresPrintableSheet(actName, rawDescText, mats);

    return {
      id: item.ID,
      ID: item.ID,
      Skil_ID: skilId,
      skill_code: skilId,
      competency_code: primaryCode,
      Competencia: primaryCode,
      competency_name: primaryCode,
      competencies,
      Descricao_da_competencia: desc,
      Nome_da_Atividade: actName,
      name: actName,
      title: actName,
      activity_name: actName,
      Objetivo: realObj,
      objetivo: realObj,
      Objetivos_da_Atividade: realObj,
      detailed_description: realDesc || realObj,
      description: realDesc || realObj,
      Resumo: realResumo,
      resumo: realResumo,
      Preparação: realPrep,
      preparacao: realPrep,
      'Descrição da Atividade': realDesc,
      descricao_atividade: realDesc,
      momentos_detalhados: realMoments,
      variations: structuredParsed.variations,
      parsedObjectives: structuredParsed,
      requiresPrintableSheet: requiresPrintable,
      groupSize: groupNorm.primary,
      groupSizes: groupNorm.all,
      'Momento 1 da Atividade': (realMoments[0]?.text) || item['Momento 1 da Atividade'] || item.momento_1_atividade || `Contextualização & Problematização com a mascote ${mascot}.`,
      momento_1_atividade: (realMoments[0]?.text) || item['Momento 1 da Atividade'] || item.momento_1_atividade || `Contextualização & Problematização com a mascote ${mascot}.`,
      'Momento 2 da Atividade': (realMoments[1]?.text) || item['Momento 2 da Atividade'] || item.momento_2_atividade || `Investigação Prática Colaborativa em duplas ou pequenos grupos com mediação para ${primaryCode}.`,
      momento_2_atividade: (realMoments[1]?.text) || item['Momento 2 da Atividade'] || item.momento_2_atividade || `Investigação Prática Colaborativa em duplas ou pequenos grupos com mediação para ${primaryCode}.`,
      'Momento 3 da Atividade': (realMoments[2]?.text) || item['Momento 3 da Atividade'] || item.momento_3_atividade || `Síntese Coletiva, Autoavaliação e Registro no Caderno de Portfólio.`,
      momento_3_atividade: (realMoments[2]?.text) || item['Momento 3 da Atividade'] || item.momento_3_atividade || `Síntese Coletiva, Autoavaliação e Registro no Caderno de Portfólio.`,
      Materiais: mats,
      materials: mats.split(',').map((s) => s.trim()),
      Duracao_sugerida: duration,
      suggested_duration_minutes: duration,
      duration_minutes: duration,
      Links: isValidExternalLink(item.Links || item.links || item.Link || item.link) ? String(item.Links || item.links || item.Link || item.link).trim() : '',
      links: isValidExternalLink(item.Links || item.links || item.Link || item.link) ? String(item.Links || item.links || item.Link || item.link).trim() : '',
      Nivel: actLevel,
      'Nível': actLevel,
      required_level: actLevel,
      raw_level: item['Nível'] || item.Nivel,
      Quantidade_de_alunos: item['Quantidade de alunos'] || item.Quantidade_de_alunos || 'Pequenos grupos de 3 a 4 alunos',
      target_group_size: item['Quantidade de alunos'] || item.Quantidade_de_alunos || 'Pequenos grupos de 3 a 4 alunos',
      Momento_alocado: momentParam as 1 | 2 | 3 | 4,
      Trilha: itemTrack,
      track: itemTrack,
      Scaffolding: structuredParsed.variations?.G1 || item.Scaffolding || `Oferecer apoio visual e tutoria mediada entre pares para ${primaryCode}.`,
      scaffolding: structuredParsed.variations?.G1 || item.Scaffolding || `Oferecer apoio visual e tutoria mediada entre pares para ${primaryCode}.`,
      Challenge: structuredParsed.variations?.GA || structuredParsed.variations?.G2 || item.Challenge || `Desafio de investigação autônoma e novo contexto para ${primaryCode}.`,
      challenge: structuredParsed.variations?.GA || structuredParsed.variations?.G2 || item.Challenge || `Desafio de investigação autônoma e novo contexto para ${primaryCode}.`,
      Mascote: mascot,
      created_by_ai: !!item.created_by_ai,
      articulated_skills: competencies,
      articulated_competencies: competencies.map((code, idx) => {
        const compEntry = dict.get(code);
        const compDesc = compEntry?.description || desc;
        return {
          code,
          name: compDesc ? `${code} - ${compDesc.slice(0, 45)}...` : code,
          role: idx === 0 ? 'focal' : 'apoio',
          differentiation_note:
            idx === 0
              ? 'Foco central da intervenção pedagógica direta'
              : 'Competência articulada da mesma atividade',
        };
      }),
    };
  });

  res.json({
    items,
    total,
    page,
    limit,
    totalPages,
    hasMore: page < totalPages,
    criteria: {
      track,
      skill_codes: targetCodes,
      skil_ids: targetSkilIds,
      moment: momentParam,
      max_duration: maxDuration,
    },
  });
};

app.get('/api/activities/search', handleActivitySearch);
app.post('/api/activities/search', handleActivitySearch);

// GET /api/competencies - Retorna o dicionário completo de 497 competências relacionais
app.get('/api/competencies', (_req: Request, res: Response) => {
  const { list } = getBankData();
  res.json(list);
});

/**
 * Localiza uma atividade pelo ID nos bancos saneados das trilhas (com Lazy Loading) ou em dbActivities.
 */
function findSanitizedActivityById(
  activityId: string,
  trackHint?: string
): Record<string, any> | null {
  const cleanId = String(activityId || '').trim();
  if (!cleanId) return null;

  const candidateTracks: string[] = [];
  if (trackHint) {
    const normTrack = normalizeTrackParameter(trackHint).canonicalTrack;
    candidateTracks.push(normTrack);
  }
  for (const t of [
    'Leitura',
    'Redação',
    'Matemática',
    'Inglês',
    'Habilidades para a Vida',
    'Descoberta',
  ]) {
    if (!candidateTracks.includes(t)) candidateTracks.push(t);
  }

  for (const t of candidateTracks) {
    const bank = getTrackActivitiesLazy(t);
    const hit = bank.find(
      (item) =>
        String(item.ID || item.id || '').trim().toUpperCase() === cleanId.toUpperCase() ||
        String(item['Skil ID'] || item.Skil_ID || '').trim().toUpperCase() === cleanId.toUpperCase()
    );
    if (hit) return hit;
  }

  const acolhimentoHit = getAcolhimentoActivitiesLazy().find(
    (item) => String(item.ID || item.id || '').trim().toUpperCase() === cleanId.toUpperCase()
  );
  if (acolhimentoHit) return acolhimentoHit;

  const seedHit = dbActivities.find(
    (a) =>
      String(a.id || '').trim().toUpperCase() === cleanId.toUpperCase() ||
      String(a.skill_code || '').trim().toUpperCase() === cleanId.toUpperCase()
  );
  if (seedHit) {
    return {
      ID: seedHit.id,
      id: seedHit.id,
      Competência: seedHit.skill_code,
      'Nome da Atividade': seedHit.title || (seedHit as any).name || seedHit.id,
      'Objetivos da Atividade': seedHit.description,
      Materiais: Array.isArray(seedHit.materials)
        ? seedHit.materials.join(', ')
        : seedHit.materials || '',
      'Duração sugerida': seedHit.duration_minutes || 35,
      Nível: seedHit.required_level,
      track: seedHit.track,
    };
  }

  return null;
}

// =============================================================================
// MOTORES DE INTELIGÊNCIA PEDAGÓGICA (ZDP VYGOTSKY & FOLHA IMPRIMÍVEL A4)
// =============================================================================

// 1. Endpoint de Radar ZDP e Agrupamentos Produtivos (GET /api/classes/:classId/zdp-radar)
app.get(
  '/api/classes/:classId/zdp-radar',
  requireAuth,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const currentUser = req.authUser!;
    const classId = String(req.params.classId || '').trim();

    const targetClass = repo.findClassById(classId);
    if (!targetClass) {
      return res.status(404).json({
        error: `Turma "${classId}" não encontrada.`,
      });
    }

    if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(targetClass.id)) {
      return res.status(403).json({
        error:
          'Acesso negado (HTTP 403 Forbidden — Escopo Escolar): Esta turma não pertence à sua escola ou às suas equipes autorizadas.',
      });
    }

    const rawTrackParam =
      typeof req.query.track === 'string' && req.query.track.trim()
        ? req.query.track.trim()
        : 'Leitura';

    const parsedTrack = ZdpRadarQuerySchema.safeParse({ track: rawTrackParam });
    if (!parsedTrack.success) {
      return res.status(400).json({
        error:
          'Parâmetro track inválido. Valores aceitos: Leitura, Escrita, Matemática, Inglês ou Habilidades para a Vida.',
        details: parsedTrack.error.flatten(),
      });
    }

    const { canonicalTrack } = normalizeTrackParameter(parsedTrack.data.track);
    const { list: competencyCatalog } = loadCompetencyDictionary();
    const trackActivities = getTrackActivitiesLazy(canonicalTrack);

    const radarPayload = buildClassZdpRadarFromRepository(repo, {
      classId: targetClass.id,
      requestedTrack: parsedTrack.data.track,
      competencyCatalog,
      trackActivities,
      actor: {
        userId: currentUser.id,
        role: currentUser.role,
        email: currentUser.email,
        schoolId: targetClass.school_id || repo.resolveUserSchoolId(currentUser),
        ipAddress: getRequestIp(req),
      },
    });

    if (!radarPayload) {
      return res.status(404).json({
        error: `Turma "${classId}" não encontrada.`,
      });
    }

    return res.json(radarPayload);
  }
);

// 2. Endpoint de Adaptação ZDP para o Momento 3 (POST /api/ai/zdp-adapt)
app.post(
  '/api/ai/zdp-adapt',
  requireAuth,
  requireWriteAccess,
  async (req: Request, res: Response) => {
    const currentUser = req.authUser!;
    const parsedBody = ZdpAdaptRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({
        error: 'Payload inválido para adaptação ZDP do Momento 3.',
        details: parsedBody.error.flatten(),
      });
    }

    const input = parsedBody.data;
    const activityRecord = findSanitizedActivityById(input.activityId);

    const adaptation = await generateZdpAdaptationWithRepository(repo, {
      input,
      activityRecord,
      actor: {
        userId: currentUser.id,
        role: currentUser.role,
        email: currentUser.email,
        schoolId: repo.resolveUserSchoolId(currentUser),
        ipAddress: getRequestIp(req),
      },
    });

    return res.json(adaptation);
  }
);

// 3. Endpoint de Folha Imprimível A4 com Cache (POST /api/activities/:activityId/printable-sheet)
app.post(
  '/api/activities/:activityId/printable-sheet',
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    const user = req.authUser!;
    const roleUpper = String(user.role || '').toUpperCase();

    // Bloqueia estritamente perfil ALUNO
    if (roleUpper === 'ALUNO' || roleUpper === 'STUDENT') {
      return res.status(403).json({
        error:
          'Acesso negado (HTTP 403 Forbidden — RBAC): O gerador de Folha Imprimível A4 e Gabarito do Professor é restrito a docentes, coordenadores, diretores e administradores.',
      });
    }

    const forceRegenerate =
      String(req.query.forceRegenerate || '').toLowerCase() === 'true' ||
      req.body?.forceRegenerate === true;

    const actor = {
      userId: user.id,
      role: user.role,
      email: user.email,
      schoolId: repo.resolveUserSchoolId(user),
      ipAddress: getRequestIp(req),
    };

    // Permite ?forceRegenerate=true somente quando o usuário passar na regra de requireWriteAccess
    if (forceRegenerate) {
      return requireWriteAccess(req, res, async () => {
        try {
          const activityId = String(req.params.activityId || '').trim();
          const activityRecord =
            findSanitizedActivityById(activityId, req.body?.track) || req.body?.activity || null;

          if (!activityRecord && !req.body?.activity) {
            return res.status(404).json({
              error: `Atividade "${activityId}" não encontrada no banco saneado.`,
            });
          }

          const sheet = await generatePrintableSheetWithRepository(repo, {
            activityId,
            forceRegenerate: true,
            activityRecord,
            actor,
          });
          return res.json(sheet);
        } catch (err) {
          next(err);
        }
      });
    }

    try {
      const activityId = String(req.params.activityId || '').trim();
      const activityRecord =
        findSanitizedActivityById(activityId, req.body?.track) || req.body?.activity || null;

      if (!activityRecord && !req.body?.activity) {
        return res.status(404).json({
          error: `Atividade "${activityId}" não encontrada no banco saneado.`,
        });
      }

      const sheet = await generatePrintableSheetWithRepository(repo, {
        activityId,
        forceRegenerate: false,
        activityRecord,
        actor,
      });

      return res.json(sheet);
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/activities/generate-ai - Gera atividade inédita com IA mantendo rigorosamente a estrutura do JSON (LGPD Art. 14 - Anonimizado)
app.post('/api/activities/generate-ai', requireAuth, requireWriteAccess, requireSchoolScope, async (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const { moment, track, skill_code, student_levels, student_ids, students, remaining_time, custom_prompt, moment3_activity } = req.body;
  const targetMoment = Number(moment) || 3;
  const targetTrack = (track as KnowledgeTrack) || 'Habilidades para a Vida';
  const normalizedTargetCode = normalizeSkillCode(String(skill_code || 'H1')) || 'H1';
  const targetDuration = Math.min(Number(remaining_time) || 30, targetMoment === 3 ? 35 : 15);
  const isMomento4 = targetMoment === 4;

  const allStudents = repo.getStudents();
  const scopedStudents = allStudents.filter((s) => scope.isGlobalAdmin || scope.allowedClassIds.has(s.class_id));
  const rawStudentList = Array.isArray(students)
    ? students
    : Array.isArray(student_ids)
    ? scopedStudents.filter((s) => student_ids.includes(s.id))
    : scopedStudents;

  const safeAiPayload = anonymizeForAI({
    students: rawStudentList,
    competencyCodes: [normalizedTargetCode],
    track: targetTrack,
    customPrompt: typeof custom_prompt === 'string' ? custom_prompt : '',
    fallbackLevels: Array.isArray(student_levels) ? student_levels : ['Mochileiro'],
    knownStudentNames: allStudents.map((s) => s.name),
  });

  const targetCode = safeAiPayload.competencyCodes[0] || normalizedTargetCode;
  const safeCustomPrompt = safeAiPayload.sanitizedCustomPrompt;
  const primaryZdpLevel = safeAiPayload.zdpLevels[0] || 'Mochileiro';

  const m3Name = moment3_activity?.name || moment3_activity?.activity_name || moment3_activity?.Nome_da_Atividade || 'Oficina Prática de Investigação';
  const m3Track = moment3_activity?.track || targetTrack;
  const m3Subject = moment3_activity?.['Assunto Principal'] || moment3_activity?.subject || '';
  const m3Desc = moment3_activity?.description || moment3_activity?.Objetivos_da_Atividade || '';
  const m3Code = normalizeSkillCode(String(moment3_activity?.skill_code || targetCode)) || targetCode;

  const { list } = getBankData();
  const compInfo = list.find((c) => c.code === targetCode || c.normalizedCode === targetCode);
  const compDesc = compInfo ? compInfo.description : `Competência curricular ${targetCode} da trilha ${targetTrack}`;

  let generatedActivity: any = null;

  try {
    if (process.env.GEMINI_API_KEY) {
      let prompt = '';
      if (isMomento4) {
        prompt = `Você é um especialista sênior em pedagogia histórico-cultural de Lev Vygotsky, metacognição, metodologias ativas e avaliação formativa com Portfólio do Aluno.
Crie UMA ÚNICA atividade estruturada e completa de REVISÃO E SISTEMATIZAÇÃO (Momento 4 da aula ATIVA).
Esta atividade DEVE ANALISAR COMPLETAMENTE a atividade selecionada no Momento 3 e gerar uma Atividade de Revisão e Sistematização, estritamente de acordo com o que foi trabalhado no Momento 3.

DADOS DA ATIVIDADE DO MOMENTO 3 QUE DEVE SER ANALISADA E REVISADA (DADOS ANONIMIZADOS - LGPD Art. 14):
- Nome da Atividade do Momento 3: "${m3Name}"
- Trilha: ${m3Track} ${m3Subject ? `(Tema: ${m3Subject})` : ''}
- Competência / Habilidade: ${m3Code}
- Conteúdo / Objetivos / O que foi investigado no Momento 3: ${m3Desc}
- Duração do Momento 4: ${targetDuration} minutos
- Nível ZDP da Turma: ${safeAiPayload.zdpLevels.join(', ')}
- Faixa Etária Aproximada: ${safeAiPayload.ageRangeLabel}
- Quantidade de Alunos: ${safeAiPayload.studentCount}
${safeCustomPrompt ? `- Diretrizes adicionais do professor: ${safeCustomPrompt}` : ''}

DIRETRIZES PEDAGÓGICAS OBRIGATÓRIAS PARA ESTE MOMENTO 4:
1. Conectar diretamente e citar os conceitos, procedimentos e conclusões específicas vivenciadas em "${m3Name}".
2. Aplicar recursos da pedagogia para revisão de conteúdo (escolha a melhor dinâmica entre: roda de conversa reflexiva, quiz entre duplas, "escrever para o outro responder", mapa mental, mapa conceitual, mural relâmpago de síntese ou desafio prático de retenção).
3. Descrever detalhadamente COMO o professor deve mediar e aplicar cada momento.
4. Descrever com rigor o REGISTRO NO PORTFÓLIO DO ALUNO: este momento também serve para o professor registrar as atividades de cada aluno trabalhadas em sala e registrar a evidência no portfólio autoral do Aluno.

Retorne ESTRITAMENTE um objeto JSON válido (sem delimitadores adicionais além de json válido) com os seguintes campos detalhados:
{
  "Nome_da_Atividade": "Nome criativo e pedagógico da revisão (ex: Roda de Síntese & Quiz entre Pares: Revisando ${m3Name})",
  "Resumo": "Resumo pedagógico conciso conectando os conceitos de ${m3Name} à dinâmica de revisão e ao registro no portfólio.",
  "Preparacao": "Instruções prévias para o professor organizar o espaço, separar os portfólios dos alunos, murais ou instrumentos de mediação.",
  "Objetivo": "Objetivo pedagógico claro da revisão, fixação de conteúdo e sistematização avaliativa.",
  "Descricao_da_Atividade": "Descrição completa e detalhada da atividade e de como o professor a conduzirá.",
  "Momento_1_da_Atividade": "Primeiro momento - Retomada Ativa (3 a 5 min): Como o professor inicia a roda de conversa ou questionamento disparador relembrando o que foi feito em ${m3Name}.",
  "Momento_2_da_Atividade": "Segundo momento - Dinâmica de Fixação e Memorização (6 a 10 min): Como os alunos realizam o quiz em pares, 'escrever para o outro responder', mapa mental/conceitual ou síntese mediada.",
  "Momento_3_da_Atividade": "Terceiro momento - Sistematização & Registro no Portfólio (4 a 6 min): Passo a passo de como o aluno produz o registro autoral e como o professor avalia e arquiva a evidência no Portfólio do Aluno.",
  "Materiais": "Caderno de Portfólio do Aluno, fichas de registro, post-its, canetas coloridas, lousa (listar todos com precisão)",
  "Duracao_sugerida": ${targetDuration},
  "Quantidade_de_alunos": "Turma inteira com momentos em duplas e registro individual no portfólio",
  "Scaffolding": "Orientações de mediação ZDP para apoiar alunos que apresentaram dúvidas na atividade ${m3Name}",
  "Challenge": "Desafio metacognitivo para alunos que dominam o conteúdo (ex: formular nova pergunta ou criar analogia)"
}`;
      } else {
        prompt = `Você é um especialista em pedagogia histórico-cultural de Lev Vygotsky, BNCC e ODS 4 da ONU.
Crie UMA atividade educacional inédita para a plataforma ATIVA com estrita aderência ao schema JSON da base de recursos.

DADOS DE ENTRADA (ANONIMIZADOS - LGPD Art. 14):
- Momento da Aula: Momento ${targetMoment} (${targetMoment === 1 ? 'Acolhimento e Engajamento' : targetMoment === 2 ? 'Habilidades para a Vida' : 'Laboratório'})
- Trilha: ${safeAiPayload.track}
- Habilidade / Competência Alvo: ${targetCode}
- Descrição da Competência: ${compDesc}
- Duração Restante / Sugerida: ${targetDuration} minutos (não exceder!)
- Nível ZDP da Turma: ${safeAiPayload.zdpLevels.join(', ')}
- Faixa Etária Aproximada: ${safeAiPayload.ageRangeLabel}
- Quantidade de Alunos: ${safeAiPayload.studentCount}
${safeCustomPrompt ? `- Instruções adicionais do professor: ${safeCustomPrompt}` : ''}

Retorne ESTRITAMENTE um objeto JSON válido (sem blocos markdown extras) com os campos:
{
  "Nome_da_Atividade": "Nome criativo e instigante",
  "Resumo": "Resumo pedagógico claro da atividade",
  "Preparacao": "Preparação antes da aula",
  "Objetivo": "Objetivo pedagógico da atividade",
  "Descricao_da_Atividade": "Descrição detalhada com os momentos",
  "Momento_1_da_Atividade": "Primeiro momento (Contextualização e disparador)",
  "Momento_2_da_Atividade": "Segundo momento (Investigação prática e colaborativa)",
  "Momento_3_da_Atividade": "Terceiro momento (Síntese e registro)",
  "Materiais": "Lista de materiais concretos separados por vírgula",
  "Duracao_sugerida": ${targetDuration},
  "Quantidade_de_alunos": "Pequenos grupos ou duplas produtivas",
  "Scaffolding": "Dica de nivelamento para quem precisa de apoio ZDP",
  "Challenge": "Dica de aprofundamento para alunos mais rápidos"
}`;
      }

      const aiResponse = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          temperature: 0.7,
          responseMimeType: 'application/json',
        },
      });

      if (aiResponse.text) {
        generatedActivity = JSON.parse(aiResponse.text);
      }
    }
  } catch (err) {
    console.warn('[Gemini AI] Falha ao gerar via API, aplicando fallback estruturado:', err);
  }

  const actId = `ACT-AI-${Date.now()}`;
  const matsStr = generatedActivity?.Materiais || (isMomento4 ? 'Caderno de Portfólio, Post-its, Lápis grafite, Lousa da sala' : 'Cartões didáticos visuais ATIVA, Fichas de registro autoral, Materiais manipuláveis');
  let mascot = 'Garu';
  if (targetTrack === 'Matemática') mascot = 'Cléo';
  else if (targetTrack === 'Leitura') mascot = 'Guima';
  else if (targetTrack === 'Redação') mascot = 'Ayla';
  else if (targetTrack === 'Inglês') mascot = 'Leo';
  else if (targetTrack === 'Descoberta') mascot = 'Milo';

  const defaultActName = isMomento4
    ? `Roda de Síntese, Quiz entre Pares & Portfólio: Revisando "${m3Name}"`
    : `Desafio Investigativo: ${targetCode} (Inédita IA)`;
  const defaultDesc = isMomento4
    ? `Atividade estruturada de revisão e sistematização pedagógica focada no que foi investigado em "${m3Name}". O professor conduz a turma por meio de dinâmicas ativas consagradas: roda de conversa reflexiva, dinâmica "escrever para o outro responder" em duplas, formulação de quiz relâmpago e elaboração de mapa conceitual na lousa. O professor orienta a reflexão metacognitiva, acompanha o desempenho individual e registra as evidências de aprendizagem no Portfólio do Aluno.`
    : `Atividade gerada sob medida para a janela de ${targetDuration} minutos, focada em ${compDesc}. Desenvolve 3 momentos internos estruturados com mediação ZDP e registro autoral no portfólio.`;
  const defaultResumo = isMomento4
    ? `Revisão profunda e sistematização da atividade "${m3Name}". Consolida conceitos essenciais através de roda de diálogo, quiz em duplas ('escrever para o outro responder') e mapa conceitual, finalizando com o registro avaliativo individual no Portfólio do Aluno.`
    : `Atividade inédita personalizada para o Momento ${targetMoment} da aula ATIVA com foco direto na competência ${targetCode}.`;
  const defaultPrep = isMomento4
    ? `Disponibilizar os Cadernos e Fichas de Portfólio do Aluno para cada estudante; preparar fichas ou folhas de registro para a dinâmica 'escrever para o outro responder'; organizar a sala em semi-círculo para a roda de conversa; reservar espaço na lousa para a construção do mapa mental/conceitual colaborativo sobre "${m3Name}".`
    : 'Organizar os alunos em duplas colaborativas ZDP, projetar a pergunta disparadora e distribuir fichas autorais.';
  const defaultM1 = isMomento4
    ? `Primeiro momento - Retomada Ativa & Roda de Conversa (3-5 min): O professor reúne a turma em roda e faz perguntas disparadoras resgatando o experimento de "${m3Name}". Como mediar: Pedir que dois estudantes voluntários expliquem com suas próprias palavras o principal desafio enfrentado no laboratório e o que descobriram, conectando os conceitos centrais.`
    : `Contextualização & Problematização (5 min): A mascote ${mascot} lança o desafio disparador conectando ${targetCode} à vivência dos estudantes.`;
  const defaultM2 = isMomento4
    ? `Segundo momento - Dinâmica de Fixação, Quiz & "Escrever para o Outro Responder" (6-8 min): Em duplas produtivas, cada aluno elabora em uma ficha uma pergunta-desafio ou mini-quiz com base em "${m3Name}" e entrega ao colega para que ele responda e justifique o raciocínio. Como o professor aplica: O professor circula entre as duplas atuando na ZDP, estimulando o uso correto dos termos pedagógicos e incentivando a tutoria entre pares.`
    : `Investigação Prática Colaborativa (15-20 min): Alunos exploram o desafio prático em duplas produtivas com tutoria mediada e manipulação de recursos.`;
  const defaultM3 = isMomento4
    ? `Terceiro momento - Sistematização Coletiva & Registro no Portfólio do Aluno (4-6 min): O professor consolida na lousa um mapa conceitual com as respostas-chave da turma. Em seguida, cada aluno preenche sua folha de síntese autoral anexando a resposta da dinâmica. Como o professor registra: O professor valida as produções trabalhadas em sala de cada aluno, anota as observações de desenvolvimento e arquiva a evidência oficial no Portfólio do Aluno.`
    : `Síntese & Autoavaliação (5-10 min): Cada equipe registra sua evidência de aprendizagem da competência ${targetCode} no caderno de portfólio.`;

  const finalName = generatedActivity?.Nome_da_Atividade || defaultActName;
  const finalResumo = generatedActivity?.Resumo || generatedActivity?.resumo || defaultResumo;
  const finalPrep = generatedActivity?.Preparacao || generatedActivity?.Preparação || generatedActivity?.preparacao || defaultPrep;
  const finalObj = generatedActivity?.Objetivo || generatedActivity?.objetivo || generatedActivity?.Objetivos_da_Atividade || defaultDesc;
  const finalDesc = generatedActivity?.Descricao_da_Atividade || generatedActivity?.descricao_da_atividade || generatedActivity?.Objetivos_da_Atividade || defaultDesc;

  const finalM1 = generatedActivity?.Momento_1_da_Atividade || generatedActivity?.['Momento 1 da Atividade'] || generatedActivity?.momento_1_atividade || defaultM1;
  const finalM2 = generatedActivity?.Momento_2_da_Atividade || generatedActivity?.['Momento 2 da Atividade'] || generatedActivity?.momento_2_atividade || defaultM2;
  const finalM3 = generatedActivity?.Momento_3_da_Atividade || generatedActivity?.['Momento 3 da Atividade'] || generatedActivity?.momento_3_atividade || defaultM3;

  const finalRegistroPortfolio = isMomento4
    ? (generatedActivity?.Registro_no_Portfolio || generatedActivity?.registro_portfolio || `Registro e Avaliação no Portfólio do Aluno: Cada estudante elabora sua síntese autoral e arquiva a produção no seu caderno/pasta individual de Portfólio. O professor avalia as atividades de cada aluno trabalhadas em sala e registra formalmente no Portfólio a rubrica de desenvolvimento da competência ${m3Code}.`)
    : '';

  const finalMats = isMomento4
    ? (generatedActivity?.Materiais || 'Caderno de Portfólio do Aluno, fichas de registro autoral, cartões de perguntas para dinâmica "escrever para o outro responder", post-its coloridos, canetas/lápis, lousa da sala')
    : matsStr;

  const responseItem = {
    ID: actId,
    id: actId,
    'Skil ID': isMomento4 ? m3Code : targetCode,
    Skil_ID: isMomento4 ? m3Code : targetCode,
    skill_code: isMomento4 ? m3Code : targetCode,
    Competência: isMomento4 ? m3Code : targetCode,
    Competencia: isMomento4 ? m3Code : targetCode,
    competency_code: isMomento4 ? m3Code : targetCode,
    'Descrição da competência': isMomento4 ? `Revisão e consolidação da atividade "${m3Name}".` : compDesc,
    Descricao_da_competencia: isMomento4 ? `Revisão e consolidação da atividade "${m3Name}".` : compDesc,
    'Nome da Atividade': finalName,
    Nome_da_Atividade: finalName,
    name: finalName,
    title: finalName,
    activity_name: finalName,
    Objetivo: finalObj,
    objetivo: finalObj,
    'Objetivos da Atividade': finalObj,
    Objetivos_da_Atividade: finalObj,
    detailed_description: finalDesc,
    description: finalDesc,
    'Descrição da Atividade': finalDesc,
    descricao_atividade: finalDesc,
    Resumo: finalResumo,
    resumo: finalResumo,
    Preparação: finalPrep,
    preparacao: finalPrep,
    'Preparação prévia': finalPrep,
    'Momento 1 da Atividade': finalM1,
    momento_1_atividade: finalM1,
    'Momento 2 da Atividade': finalM2,
    momento_2_atividade: finalM2,
    'Momento 3 da Atividade': finalM3,
    momento_3_atividade: finalM3,
    momentos_detalhados: [
      { title: '1º Momento da Atividade - Retomada', text: finalM1 },
      { title: '2º Momento da Atividade - Dinâmica de Fixação', text: finalM2 },
      { title: '3º Momento da Atividade - Registro no Portfólio', text: finalM3 },
    ],
    Materiais: finalMats,
    materials: finalMats.split(',').map((s: string) => s.trim()),
    registro_portfolio: finalRegistroPortfolio,
    Registro_no_Portfolio: finalRegistroPortfolio,
    'Duração sugerida': targetDuration,
    Duracao_sugerida: targetDuration,
    suggested_duration_minutes: targetDuration,
    duration_minutes: targetDuration,
    'Quantidade de alunos': generatedActivity?.Quantidade_de_alunos || 'Turma inteira com partilha em duplas',
    Quantidade_de_alunos: generatedActivity?.Quantidade_de_alunos || 'Turma inteira com partilha em duplas',
    target_group_size: generatedActivity?.Quantidade_de_alunos || 'Turma inteira com partilha em duplas',
    Momento_alocado: targetMoment,
    Trilha: targetTrack,
    track: targetTrack,
    Nivel: primaryZdpLevel,
    'Nível': primaryZdpLevel,
    required_level: primaryZdpLevel,
    Links: '',
    links: '',
    Scaffolding: generatedActivity?.Scaffolding || `Pistas visuais estruturadas e tutoria entre pares baseadas em ${m3Name}.`,
    scaffolding: generatedActivity?.Scaffolding || `Pistas visuais estruturadas e tutoria entre pares baseadas em ${m3Name}.`,
    Challenge: generatedActivity?.Challenge || `Extensão cognitiva e formulação de novo problema correlato a ${m3Name}.`,
    challenge: generatedActivity?.Challenge || `Extensão cognitiva e formulação de novo problema correlato a ${m3Name}.`,
    Mascote: mascot,
    created_by_ai: true,
    articulated_skills: [targetCode],
    articulated_competencies: [
      {
        code: targetCode,
        name: isMomento4 ? `Revisão de ${m3Name}` : `${targetCode} - ${compDesc.slice(0, 45)}...`,
        role: 'focal',
        differentiation_note: isMomento4 ? 'Revisão, memorização e registro autoral vinculado ao Momento 3' : 'Foco central da intervenção pedagógica direta criada com IA',
      },
    ],
  };

  res.json(responseItem);
});

// ================= LESSON PLANS (PLANOS DE AULAS DA SEMANA) =================
// GET /api/lesson-plans - Lista planos de aulas com escopo multi-tenant, hidratação relacional e arquivamento automático
app.get('/api/lesson-plans', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const { class_id, track, view } = req.query;
  const scope = req.schoolScope!;

  if (class_id && typeof class_id === 'string' && !scope.isGlobalAdmin && !scope.allowedClassIds.has(class_id)) {
    return res.status(403).json({
      error: 'Acesso negado (403 Forbidden): você não possui escopo para consultar planos de aula desta turma.',
    });
  }

  const now = new Date();
  const currentYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  let plans = repo
    .getLessonPlans()
    .filter((p) => scope.isGlobalAdmin || scope.allowedClassIds.has(p.class_id))
    .map((p) => {
      const hydrated = hydrateLessonPlan(p);
      const planYM = (hydrated.date || '').substring(0, 7);
      const isPastMonth = planYM ? planYM < currentYM : false;
      return {
        ...hydrated,
        archived: isPastMonth,
        archive_status: isPastMonth ? ('auto_archived' as const) : ('active' as const),
      };
    });

  if (class_id) {
    plans = plans.filter((p) => p.class_id === class_id);
  }
  if (track) {
    plans = plans.filter((p) => p.primary_track === track);
  }
  if (view === 'current_month') {
    plans = plans.filter((p) => !p.archived);
  } else if (view === 'archived') {
    plans = plans.filter((p) => p.archived);
  }

  // Ordena por ordem cronológica (crescente por data da aula)
  plans.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  res.json(plans);
});

// POST /api/lesson-plans - Salva um novo plano de aula com validação Zod (máx. 90 minutos total e soma dos 4 momentos) e hidratação relacional
app.post('/api/lesson-plans', requireAuth, requireWriteAccess, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const currentUser = req.authUser!;

  const parsed = LessonPlanWriteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Payload de plano de aula inválido.',
      details: parsed.error.issues,
    });
  }

  const planData = parsed.data;
  const targetClassId =
    planData.class_id || Array.from(scope.allowedClassIds)[0] || repo.getClasses()[0]?.id || 'class-1';

  if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(targetClassId)) {
    return res.status(403).json({
      error: 'Acesso negado (403 Forbidden): você não possui escopo para criar ou alterar planos de aula desta turma.',
    });
  }

  // Valida que todos os target_student_ids informados pertençam à escola/turmas permitidas
  const invalidStudentId = (planData.target_student_ids || []).find((sid) => {
    const st = repo.findStudentById(sid);
    return !st || (!scope.isGlobalAdmin && !scope.allowedClassIds.has(st.class_id));
  });
  if (invalidStudentId) {
    return res.status(403).json({
      error: `Acesso negado (403 Forbidden): o estudante '${invalidStudentId}' não pertence ao seu escopo de turmas.`,
    });
  }

  const defaultMoments = {
    moment1: {
      moment: 1 as const,
      moment_name: 'Momento 1: Preparação do Ambiente e Materiais',
      activity_name: 'Organização do Espaço e Materiais Concretos',
      duration_minutes: 10,
      description: 'Organização da sala em ilhas colaborativas e preparação dos recursos.',
    },
    moment2: {
      moment: 2 as const,
      moment_name: 'Momento 2: Acolhimento e Engajamento',
      activity_name: 'Desafio Disparador e Acolhida Socioemocional',
      duration_minutes: 15,
      description: 'Acolhimento da turma com o mascote mediador e levantamento de hipóteses.',
    },
    moment3: {
      moment: 3 as const,
      moment_name: 'Momento 3: Laboratório Prático & Concreto',
      activity_name: 'Investigação Ativa e ZDP',
      duration_minutes: 40,
      description: 'Trabalho prático focal em duplas heterogêneas de aprendizagem com mediação.',
    },
    moment4: {
      moment: 4 as const,
      moment_name: 'Momento 4: Revisão e Sistematização Coletiva',
      activity_name: 'Mural das Descobertas e Fechamento',
      duration_minutes: 15,
      description: 'Síntese coletiva no quadro e registro de evidências no portfólio.',
    },
  };

  const resolvedMoments = planData.moments
    ? {
        moment1: { ...defaultMoments.moment1, ...planData.moments.moment1, moment: 1 as const },
        moment2: { ...defaultMoments.moment2, ...planData.moments.moment2, moment: 2 as const },
        moment3: { ...defaultMoments.moment3, ...planData.moments.moment3, moment: 3 as const },
        moment4: { ...defaultMoments.moment4, ...planData.moments.moment4, moment: 4 as const },
      }
    : defaultMoments;

  const momentsSum =
    (Number(resolvedMoments.moment1.duration_minutes) || 0) +
    (Number(resolvedMoments.moment2.duration_minutes) || 0) +
    (Number(resolvedMoments.moment3.duration_minutes) || 0) +
    (Number(resolvedMoments.moment4.duration_minutes) || 0);

  const totalDuration = Number(planData.total_duration_minutes ?? momentsSum) || momentsSum;
  if (totalDuration > 90 || momentsSum > 90) {
    return res.status(400).json({
      error: `A duração total do plano (${Math.max(totalDuration, momentsSum)} min) excede o limite máximo permitido de 90 minutos (01:30h). Ajuste o tempo das atividades antes de salvar.`,
    });
  }

  const currentYear = new Date().getFullYear();
  const resolvedTeacherId = planData.teacher_id && scope.isGlobalAdmin ? planData.teacher_id : currentUser.id;
  const targetPlanId = planData.id || `plan-${Date.now()}`;
  const existingPlan = repo.findLessonPlanById(targetPlanId);

  if (existingPlan && !scope.isGlobalAdmin && !scope.allowedClassIds.has(existingPlan.class_id)) {
    return res.status(403).json({
      error: 'Acesso negado (403 Forbidden): você não possui permissão para sobrescrever este plano de aula.',
    });
  }

  const rawPlan: LessonPlan = {
    id: targetPlanId,
    title: planData.title || 'Plano de Aula Modular ZDP',
    class_id: targetClassId,
    class_name: planData.class_name || 'Turma Ativa',
    teacher_id: resolvedTeacherId,
    teacher_name: currentUser.name,
    date: planData.date || new Date().toISOString().split('T')[0],
    week_range: planData.week_range || `Semana ${Math.ceil(new Date().getDate() / 7)} (${currentYear})`,
    target_student_ids: planData.target_student_ids || [],
    target_student_names: planData.target_student_names || [],
    primary_track: planData.primary_track || 'Leitura',
    target_skills: planData.target_skills.length > 0 ? planData.target_skills : ['L1'],
    total_duration_minutes: totalDuration,
    moments: resolvedMoments,
    general_notes: planData.general_notes || '',
    google_sheets_url: planData.google_sheets_url,
    google_sheets_synced: Boolean(planData.google_sheets_url),
    checkins: existingPlan?.checkins || [],
    last_checkin_at: existingPlan?.last_checkin_at,
    created_at: existingPlan?.created_at || new Date().toISOString(),
  };

  // Hidrata dinamicamente class_name, teacher_name e target_student_names a partir do repositório oficial
  const savedPlan = repo.saveLessonPlan(rawPlan);
  res.status(201).json(savedPlan);
});

// DELETE /api/lesson-plans/:id - Remove um plano de aula dentro do escopo permitido
app.delete('/api/lesson-plans/:id', requireAuth, requireWriteAccess, requireSchoolScope, (req: Request, res: Response) => {
  const { id } = req.params;
  const scope = req.schoolScope!;
  const existing = repo.findLessonPlanById(id);
  if (!existing) {
    return res.status(404).json({ error: 'Plano de aula não encontrado.' });
  }
  if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(existing.class_id)) {
    return res.status(403).json({
      error: 'Acesso negado (403 Forbidden): você não possui permissão para excluir um plano de aula de outra escola ou turma.',
    });
  }
  const deleted = repo.deleteLessonPlan(id);
  res.json({ message: 'Plano de aula excluído com sucesso.', deleted });
});

// POST /api/lesson-plans/:planId/checkin - Check-in Formativo de Aula (Modo Sala de Aula)
app.post(
  '/api/lesson-plans/:planId/checkin',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const currentUser = req.authUser!;
    const scope = req.schoolScope!;
    const roleUpper = String(currentUser.role || '').toUpperCase();

    // Defesa em profundidade explícita contra isExternalGuest e ALUNO
    if (currentUser.isExternalGuest || roleUpper === 'ALUNO' || roleUpper === 'STUDENT') {
      return res.status(403).json({
        error:
          'Acesso negado (HTTP 403 Forbidden): o check-in formativo de aula é bloqueado para contas de Professor Convidado ou perfil Aluno.',
        isGuestBlocked: Boolean(currentUser.isExternalGuest),
      });
    }

    const planId = String(req.params.planId || '').trim();
    const existingPlan = repo.findLessonPlanById(planId);
    if (!existingPlan) {
      return res.status(404).json({
        error: `Plano de aula "${planId}" não encontrado.`,
      });
    }

    if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(existingPlan.class_id)) {
      return res.status(403).json({
        error:
          'Acesso negado (HTTP 403 Forbidden — Escopo Escolar): você não possui permissão para registrar check-in neste plano de aula.',
      });
    }

    const parsed = LessonPlanCheckinSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Payload inválido para check-in formativo da aula.',
        details: parsed.error.flatten(),
      });
    }

    const { presentStudentIds, masteredByStudent, teacherObservation, completedAt } = parsed.data;
    const uniquePresentIds = Array.from(new Set(presentStudentIds));
    const presentSet = new Set(uniquePresentIds);

    // Valida escopo multi-tenant para todos os alunos informados (presentes ou com habilidades marcadas)
    const referencedStudentIds = Array.from(
      new Set([...uniquePresentIds, ...Object.keys(masteredByStudent)])
    );

    for (const sid of referencedStudentIds) {
      const student = repo.findStudentById(sid);
      if (!student) {
        return res.status(404).json({
          error: `Estudante "${sid}" não encontrado no repositório.`,
        });
      }
      if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(student.class_id)) {
        return res.status(403).json({
          error: `Acesso negado (HTTP 403 Forbidden — Escopo Escolar): o estudante "${sid}" não pertence à sua escola ou turmas autorizadas.`,
        });
      }
    }

    const normalizedCompletedAt =
      completedAt && !Number.isNaN(Date.parse(completedAt))
        ? new Date(completedAt).toISOString()
        : new Date().toISOString();

    const sanitizedMasteredByStudent: Record<string, string[]> = {};
    const updatedStudents: Array<{
      studentId: string;
      studentName: string;
      newlyMasteredSkills: string[];
      masteredSkills: string[];
    }> = [];

    // Atualiza mastered_skills de forma aditiva (sem sobrescrever competências anteriores)
    // respeitando as 6 colisões semânticas protegidas via normalizeSkillCode
    for (const studentId of uniquePresentIds) {
      const student = repo.findStudentById(studentId);
      if (!student) continue;

      const existingNormalized = Array.from(
        new Set(
          (student.mastered_skills || [])
            .map((code) => normalizeSkillCode(String(code || '')))
            .filter(Boolean)
        )
      );
      const existingSet = new Set(existingNormalized);

      const submittedForStudent = Array.from(
        new Set(
          (masteredByStudent[studentId] || [])
            .map((code) => normalizeSkillCode(String(code || '')))
            .filter(Boolean)
        )
      );

      sanitizedMasteredByStudent[studentId] = submittedForStudent;
      const newlyMasteredSkills = submittedForStudent.filter((code) => !existingSet.has(code));
      const mergedMasteredSkills = Array.from(
        new Set([...existingNormalized, ...submittedForStudent])
      );

      const savedStudent = repo.saveStudent({
        ...student,
        mastered_skills: mergedMasteredSkills,
      });

      updatedStudents.push({
        studentId: savedStudent.id,
        studentName: savedStudent.name,
        newlyMasteredSkills,
        masteredSkills: savedStudent.mastered_skills,
      });
    }

    // Filtra apenas alunos presentes para registro histórico do check-in
    const checkinRecord: LessonPlanCheckinRecord = {
      id: `checkin-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      plan_id: existingPlan.id,
      class_id: existingPlan.class_id,
      teacher_id: currentUser.id,
      teacher_name: currentUser.name,
      present_student_ids: Array.from(presentSet),
      mastered_by_student: sanitizedMasteredByStudent,
      teacher_observation: teacherObservation || '',
      completed_at: normalizedCompletedAt,
      created_at: new Date().toISOString(),
    };

    const updatedPlan = repo.saveLessonPlan({
      ...existingPlan,
      checkins: [checkinRecord, ...(existingPlan.checkins || [])],
      last_checkin_at: normalizedCompletedAt,
    });

    const targetClass = repo.findClassById(existingPlan.class_id);
    const totalNewSkillsCount = updatedStudents.reduce(
      (sum, item) => sum + item.newlyMasteredSkills.length,
      0
    );

    const auditEntry = repo.appendAuditLog({
      actor_user_id: currentUser.id,
      actor_role: currentUser.role,
      actor_email: currentUser.email,
      school_id: targetClass?.school_id || repo.resolveUserSchoolId(currentUser),
      action: 'LESSON_CHECKIN_SUBMITTED',
      resource_type: 'lesson_plan',
      resource_id: existingPlan.id,
      ip_address: getRequestIp(req),
      metadata: {
        checkinId: checkinRecord.id,
        classId: existingPlan.class_id,
        presentStudentCount: uniquePresentIds.length,
        newlyMasteredSkillsCount: totalNewSkillsCount,
        completedAt: normalizedCompletedAt,
      },
    });

    return res.status(201).json({
      message: 'Check-in formativo registrado com sucesso.',
      checkin: checkinRecord,
      lessonPlan: updatedPlan,
      updatedStudents,
      auditLogId: auditEntry.id,
    });
  }
);

// GET /api/audit-logs - Consulta de trilha de auditoria LGPD Art. 14 (ADMIN global ou DIRETOR da própria escola)
app.get('/api/audit-logs', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const currentUser = req.authUser!;
  const scope = req.schoolScope!;
  const roleUpper = String(currentUser.role || '').toUpperCase();

  if (!scope.isGlobalAdmin && roleUpper !== 'DIRETOR') {
    return res.status(403).json({
      error:
        'Acesso negado (HTTP 403 Forbidden — LGPD): A consulta de logs de auditoria é restrita a administradores e diretores escolares.',
    });
  }

  const limitParam = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
  const actionParam = typeof req.query.action === 'string' && req.query.action.trim() ? req.query.action.trim() : undefined;
  const schoolFilter = scope.isGlobalAdmin
    ? typeof req.query.school_id === 'string' && req.query.school_id.trim()
      ? req.query.school_id.trim()
      : undefined
    : scope.schoolId;

  const logs = repo.getAuditLogs({
    school_id: schoolFilter,
    action: actionParam,
    limit: limitParam,
  });

  return res.json(logs);
});

// POST /api/planner/generate-moment-activity - Gera com Gemini uma atividade sob medida para um Momento específico (LGPD Art. 14 - Anonimizado)
app.post('/api/planner/generate-moment-activity', requireAuth, requireWriteAccess, requireSchoolScope, async (req: Request, res: Response) => {
  try {
    const scope = req.schoolScope!;
    const { moment, skill_code, student_ids, max_duration, custom_prompt } = req.body;
    const momentNum = Number(moment) || 3;
    const normalizedCode = normalizeSkillCode(String(skill_code || '')) || String(skill_code || '');
    const targetComp =
      ATIVA_COMPETENCY_TREE.find((c) => c.code === normalizedCode || c.code === skill_code) ||
      ATIVA_COMPETENCY_TREE[1];
    const duration = Math.min(Math.max(Number(max_duration) || (momentNum === 2 ? 15 : 40), 5), 50);

    const allStudents = repo.getStudents();
    const scopedStudents = allStudents.filter(
      (s) =>
        (scope.isGlobalAdmin || scope.allowedClassIds.has(s.class_id)) &&
        (!Array.isArray(student_ids) || student_ids.length === 0 || student_ids.includes(s.id))
    );

    const safeAiPayload = anonymizeForAI({
      students: scopedStudents,
      competencyCodes: [targetComp.code],
      track: targetComp.track,
      customPrompt: typeof custom_prompt === 'string' ? custom_prompt : '',
      fallbackLevels: [targetComp.level],
      knownStudentNames: allStudents.map((s) => s.name),
    });

    const momentDirectives =
      momentNum === 1
        ? 'MOMENTO 1: Acolhimento e Engajamento (Recepcionar os alunos, 5 a 15 min). Atividades curtas, dinâmicas de recepção, roda de boas-vindas, checagem de clima emocional e enigma disparador com mascote.'
        : momentNum === 2
        ? 'MOMENTO 2: Habilidades para a Vida (Trabalhar as atividades socioemocionais, 10 a 20 min). Atividades focadas em competências socioemocionais, autorregulação, empatia, escuta ativa e acordos de convivência.'
        : momentNum === 4
        ? 'MOMENTO 4: Revisão e Sistematização (10 a 20 min). Memorizar e registrar no portfólio as atividades trabalhadas durante o Laboratório, síntese coletiva no quadro, diário de bordo e celebração.'
        : 'MOMENTO 3: Laboratório (30 a 50 min). Trabalho focal intensivo nas competências da trilha, investigação prática e concreta com materiais manipulativos, andaimes (scaffolding) e desafio ampliado.';

    const momentNames: Record<number, string> = {
      1: 'Momento 1 - Acolhimento e Engajamento',
      2: 'Momento 2 - Habilidades para a Vida',
      3: 'Momento 3 - Laboratório',
      4: 'Momento 4 - Revisão e Sistematização',
    };

    const systemInstruction = `Você é o Motor de IA do Planejador ZDP da Plataforma ATIVA, fundamentado em Lev Vygotsky e na BNCC.
Sua missão é gerar uma atividade pedagógica inédita, detalhada e modular para o ${momentDirectives}.
Duração máxima permitida para esta atividade: ${duration} minutos.
Responda EXCLUSIVAMENTE em formato JSON com o schema:
{
  "name": "Nome da Atividade",
  "objectives": "Objetivos claros de aprendizagem",
  "materials": ["item 1", "item 2"],
  "suggested_duration_minutes": ${duration},
  "target_group_size": "Duplas colaborativas ou pequenos grupos",
  "detailed_description": "Descrição detalhada de como o professor e os alunos executam",
  "step_by_step": ["Passo 1", "Passo 2", "Passo 3"],
  "scaffolding": "Estratégia de apoio para quem ainda não domina",
  "challenge": "Estratégia de desafio ampliado para quem já domina"
}`;

    const promptText = `Crie uma atividade inédita para o Momento ${momentNum} da aula (DADOS ANONIMIZADOS - LGPD Art. 14):
- Competência: ${safeAiPayload.competencyCodes[0]} - ${targetComp.name}
- Trilha: ${safeAiPayload.track}
- Nível ZDP dos estudantes: ${safeAiPayload.zdpLevels.join(', ')}
- Faixa Etária Aproximada: ${safeAiPayload.ageRangeLabel}
- Quantidade de Alunos: ${safeAiPayload.studentCount}
- Instruções adicionais: ${safeAiPayload.sanitizedCustomPrompt || 'Atividade lúdica, prática e interativa'}.`;

    if (process.env.GEMINI_API_KEY) {
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: promptText,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          temperature: 0.7,
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      const activityResult = {
        id: `gen-m${momentNum}-${Date.now()}`,
        competency_code: targetComp.code,
        competency_name: targetComp.name,
        track: targetComp.track,
        level: targetComp.level,
        name: parsed.name || `Atividade de ${targetComp.name}`,
        moment: momentNum as 1 | 2 | 3 | 4,
        moment_name: momentNames[momentNum] || `Momento ${momentNum}`,
        suggested_duration_minutes: parsed.suggested_duration_minutes || duration,
        target_group_size: parsed.target_group_size || 'Duplas colaborativas',
        objectives: parsed.objectives || targetComp.objective,
        materials: parsed.materials || ['Cartelas ATIVA', 'Material concreto'],
        detailed_description: parsed.detailed_description || targetComp.description,
        step_by_step: parsed.step_by_step || ['Apresentação da proposta', 'Prática em pares', 'Fechamento'],
        scaffolding: parsed.scaffolding || 'Pistas visuais e mediação individualizada.',
        challenge: parsed.challenge || 'Formulação de novos problemas e tutoria.',
        mascot: targetComp.track === 'Matemática' ? 'Cléo' : targetComp.track === 'Habilidades para a Vida' ? 'Garu' : 'Guima',
        created_by_ai: true,
      };

      return res.json(activityResult);
    } else {
      // Fallback robusto
      const fallbackResult = {
        id: `gen-fallback-m${momentNum}-${Date.now()}`,
        competency_code: targetComp.code,
        competency_name: targetComp.name,
        track: targetComp.track,
        level: targetComp.level,
        name: momentNum === 2 ? `Desafio Disparador: O Segredo de ${targetComp.name}` : `Laboratório Ativo de ${targetComp.name}`,
        moment: momentNum as 1 | 2 | 3 | 4,
        moment_name: momentNames[momentNum] || `Momento ${momentNum}`,
        suggested_duration_minutes: duration,
        target_group_size: 'Duplas colaborativas de ZDP heterogênea',
        objectives: `Desenvolver e consolidar a competência ${targetComp.code} de forma prática e colaborativa.`,
        materials: ['Cartões ilustrados ATIVA', 'Material manipulável concreto', 'Ficha de registro de hipóteses'],
        detailed_description: `Atividade investigativa elaborada para o Momento ${momentNum}. Os alunos trabalham em duplas articulando hipóteses com mediação do professor e apoio do mascote mediador.`,
        step_by_step: [
          'Apresentação do desafio com o mascote mediador.',
          'Investigação em pares com material manipulativo.',
          'Validação da solução e registro coletivo.',
        ],
        scaffolding: 'Reduzir a complexidade inicial e fornecer apoio com pistas visuais escalonadas.',
        challenge: 'Desafiar a criar uma variação do problema para a dupla vizinha resolver.',
        mascot: targetComp.track === 'Matemática' ? 'Cléo' : targetComp.track === 'Habilidades para a Vida' ? 'Garu' : 'Guima',
        created_by_ai: true,
      };
      return res.json(fallbackResult);
    }
  } catch (err: any) {
    console.error('Erro ao gerar atividade por momento:', err);
    res.status(500).json({ error: 'Erro ao gerar atividade com IA.', details: err.message });
  }
});

// 10. Adaptive Test Motor: POST /api/adaptive-test/start & POST /api/adaptive-test/answer
app.post('/api/adaptive-test/start', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const currentUser = req.authUser!;

  if (currentUser.isExternalGuest) {
    return res.status(403).json({
      error: 'Acesso negado (403 Forbidden): contas em modo Professor Convidado (somente leitura) não podem iniciar avaliações.',
      isGuestBlocked: true,
    });
  }

  const { assessment_id, student_id, track } = req.body;
  const targetStudent = repo.findStudentById(String(student_id || ''));
  if (targetStudent && !scope.isGlobalAdmin && !scope.allowedClassIds.has(targetStudent.class_id)) {
    return res.status(403).json({
      error: 'Acesso negado (403 Forbidden): este estudante não pertence ao seu escopo de escola ou turma.',
    });
  }

  const targetTrack = track || 'Leitura';

  // Strict Date Restriction: Enforce scheduled date for students
  const matchedAssessment = assessment_id ? repo.findAssessmentById(String(assessment_id)) : undefined;
  if (matchedAssessment && !scope.isGlobalAdmin && matchedAssessment.class_id && !scope.allowedClassIds.has(matchedAssessment.class_id)) {
    return res.status(403).json({
      error: 'Acesso negado (403 Forbidden): esta avaliação MAPA não pertence à sua turma ou escola.',
    });
  }

  const todayStr = new Date().toISOString().split('T')[0];
  const userRole = String(currentUser.role || '').toUpperCase();
  const isStudentAttempt =
    userRole === 'ALUNO' || userRole === 'STUDENT' || req.body.isStudentAttempt;

  if (matchedAssessment && matchedAssessment.scheduled_date && isStudentAttempt) {
    if (matchedAssessment.scheduled_date !== todayStr) {
      return res.status(403).json({
        error: `Este MAPA foi programado para a data determinada ${matchedAssessment.scheduled_date}. O acesso para realizar a avaliação está disponível apenas nesta data.`,
        isDateRestricted: true,
        scheduled_date: matchedAssessment.scheduled_date,
      });
    }
    if (matchedAssessment.status === 'Agendado') {
      repo.saveAssessment({
        ...matchedAssessment,
        status: 'Em Andamento',
      });
    }
  }

  // Check if student already has an unfinished session to RESUME from where they left off
  const existingSession = repo.findUnfinishedAdaptiveSession(
    String(student_id || ''),
    targetTrack,
    assessment_id ? String(assessment_id) : undefined
  );

  if (existingSession) {
    const orderedSkills = getOrderedSkillsForTrack(existingSession.track);
    const activeSkillCode = orderedSkills[existingSession.current_skill_index] || orderedSkills[0];
    const answeredIds = existingSession.history.map((h) => h.question_id);
    const question = getNextUnaskedQuestion(activeSkillCode, answeredIds, answeredIds.length);
    return res.json({ session: existingSession, question, resumed: true });
  }

  const sessionId = `session-${Date.now()}`;
  const { session, question } = initializeAdaptiveSession({
    sessionId,
    assessmentId: assessment_id || 'mapa-auto',
    student: targetStudent,
    track: targetTrack,
  });

  repo.saveAdaptiveSession(session);
  res.json({ session, question, resumed: false });
});

app.post('/api/adaptive-test/answer', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const currentUser = req.authUser!;

  if (currentUser.isExternalGuest) {
    return res.status(403).json({
      error: 'Acesso negado (403 Forbidden): contas em modo Professor Convidado (somente leitura) não podem submeter respostas.',
      isGuestBlocked: true,
    });
  }

  const { session_id, question_id, selected_option_id, student_id, track } = req.body;
  let session = session_id ? repo.getAdaptiveSessionById(String(session_id)) : undefined;

  if (!session) {
    const allStudents = repo.getStudents();
    const targetStudent =
      (student_id ? repo.findStudentById(String(student_id)) : undefined) || allStudents[0];
    if (targetStudent && !scope.isGlobalAdmin && !scope.allowedClassIds.has(targetStudent.class_id)) {
      return res.status(403).json({
        error: 'Acesso negado (403 Forbidden): este estudante não pertence ao seu escopo de escola ou turma.',
      });
    }
    const recovered = initializeAdaptiveSession({
      sessionId: session_id || `session-${Date.now()}`,
      assessmentId: 'mapa-auto',
      student: targetStudent,
      track: track || 'Leitura',
    });
    session = repo.saveAdaptiveSession(recovered.session);
  }

  const targetStudent = repo.findStudentById(session.student_id);
  if (targetStudent && !scope.isGlobalAdmin && !scope.allowedClassIds.has(targetStudent.class_id)) {
    return res.status(403).json({
      error: 'Acesso negado (403 Forbidden): este estudante não pertence ao seu escopo de escola ou turma.',
    });
  }

  const outcome = processAdaptiveAnswer(
    session,
    question_id,
    selected_option_id,
    targetStudent
  );

  repo.saveAdaptiveSession(outcome.session);

  let updatedStudent = targetStudent;
  if (outcome.isFinished && outcome.determinedZdp && targetStudent) {
    const normalizedMastered =
      normalizeSkillCode(outcome.determinedZdp.mastered_skill) ||
      outcome.determinedZdp.mastered_skill;
    const newSkills = outcome.determinedZdp.mastered_skill.startsWith('Partindo')
      ? targetStudent.mastered_skills
      : Array.from(new Set([...targetStudent.mastered_skills, normalizedMastered]));

    updatedStudent = repo.saveStudent({
      ...targetStudent,
      mastered_skills: newSkills,
      current_level: outcome.determinedZdp.new_level,
      last_assessment_score: outcome.determinedZdp.score,
    });
  }

  res.json({
    ...outcome,
    updatedStudent,
  });
});

// Vite middleware mounting in development or static serving in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, () => {
    console.log(`🚀 ATIVA Full-Stack Server rodando na porta ${PORT}`);
    console.log(`📖 Swagger API Docs disponível em: http://localhost:${PORT}/api/docs`);
  });
}

startServer();
