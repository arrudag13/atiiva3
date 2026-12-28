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
} from './src/data/seedData.js';
import {
  ATIVA_COMPETENCY_TREE,
  ATIVA_TRACKS,
  MAPA_COMPETENCY_TREE,
  isMapaEvaluatedTrack,
} from './src/data/ativaMatrix.js';
import {
  ALL_COMPETENCY_ACTIVITIES,
  COMPREHENSIVE_QUESTIONS,
  calculateAgeFromBirthDate,
  calculateConsolidatedStudentLevel,
  expandCumulativeMasteredSkills,
  findQuestionById,
  getNextUnaskedQuestion,
  getOrderedSkillsForTrack,
  getQuestionsForSkill,
  getStartingSkillForStudent,
  isAssessmentCompletedForStudent,
  parseBirthDateToIso,
} from './src/data/allCompetencyBank.js';
import {
  initializeAdaptiveSession,
  processAdaptiveAnswer,
} from './src/data/adaptiveEngine.js';
import type {
  Activity,
  AdaptiveQuestion,
  AdaptiveTestSession,
  AttendanceRecord,
  ClassRoom,
  CustomActivityRecord,
  ExecutionStep,
  LessonPlan,
  LessonPlanCheckinRecord,
  MAPAAssessment,
  MAPAResult,
  MediaResourceItem,
  Organization,
  PedagogicalComment,
  PortfolioItem,
  Student,
  StudentLevel,
  User,
  KnowledgeTrack,
} from './src/types/index.js';
import {
  sanitizeCompetencyCatalog,
  sanitizeDescobertaBank,
  sanitizeTrackActivityBank,
  sanitizeAcolhimentoBank,
  normalizeSkillCode,
  getReconciledSkillCodes,
  resolveExtendedToCanonical,
  mapDescobertaSubjectToCanonicalCompetencies,
  normalizeStudentGroupSize,
  detectRequiresPrintableSheet,
  parseStructuredActivityObjectives,
  extractMediaResources,
  normalizeStepTitleToEtapa,
  sanitizeUser,
  sanitizeUsers,
  normalizeLoginIdentifier,
  normalizeRegistrationNumber,
  verifyPasswordScrypt,
  containsForbiddenAudioFields,
  wipeForbiddenAudioFieldsInPlace,
  sanitizeAdaptiveSession,
} from './server/dataSanitizer.js';
import { anonymizeForAI, scrubPiiFromText } from './server/aiPrivacy.js';
import {
  ZdpAdaptRequestSchema,
  ZdpRadarQuerySchema,
  buildClassZdpRadarFromRepository,
  generatePrintableSheetWithRepository,
  generateZdpAdaptationWithRepository,
  normalizeTrackParameter,
} from './server/pedagogyEngine.js';
import {
  getDataRepository,
  probeFirestoreConnection,
  type ServerUserRecord,
  type SessionRecord,
} from './server/repositories/index.js';
import {
  getFirebaseAdminInitError,
  getFirebaseAdminProjectId,
  verifyFirebaseIdToken,
} from './server/firebaseAdmin.js';
import { ensureServerMapaBankLoaded } from './server/mapaQuestionLoader.js';

dotenv.config();
// Carrega os 4 bancos modulares do MAPA (data/mapa_questoes_*.json) em cache de memória (0 leituras no Firestore)
ensureServerMapaBankLoaded();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;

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

// Safe serverless & runtime health check endpoint (no secrets exposed, 60s cached Firestore probe)
app.get('/api/health', async (_req: Request, res: Response) => {
  const firebaseAdminProjectId = getFirebaseAdminProjectId();
  const firestoreConnected =
    repo.provider === 'firestore'
      ? await repo.checkConnection()
      : firebaseAdminProjectId
        ? await probeFirestoreConnection()
        : false;

  res.json({
    ok: true,
    vercel: process.env.VERCEL === '1',
    firebaseAdminInitialized: Boolean(firebaseAdminProjectId),
    firestoreConnected,
    dbProvider: repo.provider,
  });
});

// Catálogo estático somente-leitura (nunca mutado em RAM; atividades criadas/IA vão para repo.customActivities)
const dbActivities: readonly Activity[] = [
  ...SEED_ACTIVITIES,
  ...ALL_COMPETENCY_ACTIVITIES.filter(
    (a) => !SEED_ACTIVITIES.some((sa) => sa.skill_code === a.skill_code)
  ),
];

function activityToCustomActivityRecord(
  activity: Activity,
  user: ServerUserRecord,
  schoolId: string
): CustomActivityRecord {
  const normalizedSkill =
    normalizeSkillCode(activity.skill_code || activity.target_skill_code || 'L2') || 'L2';
  const materialsStr = Array.isArray(activity.materials)
    ? activity.materials.map((m) => String(m || '').trim()).filter(Boolean).join(', ')
    : String(activity.materials || '').trim();

  const rawGuide = activity.full_guide;
  const executionSteps: ExecutionStep[] = Array.isArray((activity as any).execution_steps) &&
    (activity as any).execution_steps.length > 0
    ? (activity as any).execution_steps
    : [
        {
          stepNumber: 1,
          title: 'Etapa 1 — Preparação',
          durationMinutes: 5,
          instruction:
            rawGuide?.preparation || 'Preparar materiais e organizar a sala em ilhas colaborativas.',
        },
        {
          stepNumber: 2,
          title: 'Etapa 2 — Primeiro Momento',
          durationMinutes: 10,
          instruction:
            rawGuide?.first_moment || 'Acolhimento, contextualização e desafio disparador.',
        },
        {
          stepNumber: 3,
          title: 'Etapa 3 — Prática Colaborativa',
          durationMinutes: Math.max(15, (Number(activity.duration_minutes) || 45) - 25),
          instruction:
            rawGuide?.second_moment || 'Investigação prática em duplas ou pequenos grupos com mediação.',
        },
        {
          stepNumber: 4,
          title: 'Etapa 4 — Revisão e Síntese',
          durationMinutes: 10,
          instruction:
            rawGuide?.review || 'Roda de partilha e sistematização coletiva dos aprendizados.',
        },
      ];

  const title =
    String(activity.activity_name || activity.title || '').trim() ||
    `Atividade ${normalizedSkill}`;
  const description = String(activity.description || '').trim() || title;
  const links = typeof (activity as any).links === 'string' ? (activity as any).links.trim() : '';

  return {
    id: activity.id || `custom-act-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    school_id: schoolId,
    created_by_user_id: user.id,
    created_by_name: user.name,
    created_at: new Date().toISOString(),
    track: (activity.track || 'Leitura') as KnowledgeTrack,
    skill_code: normalizedSkill,
    skill_name: activity.skill_name || normalizedSkill,
    title,
    description,
    materials: materialsStr || 'Papel sulfite, lápis e cartões',
    duration_minutes: Math.max(5, Math.min(90, Number(activity.duration_minutes) || 45)),
    required_level: (activity.required_level || 'Desbravador') as StudentLevel,
    target_group_size: String(activity.suggested_group_size || 'Duplas').trim(),
    execution_steps: executionSteps,
    scaffolding: activity.differentiation?.support || undefined,
    challenge: activity.differentiation?.challenge || undefined,
    links: links || undefined,
    media_resources: extractMediaResources(links, description, materialsStr),
    requires_printable_sheet: detectRequiresPrintableSheet(title, description, materialsStr),
    created_by_ai: Boolean(activity.created_by_ai),
  };
}

function customActivityToActivity(ca: CustomActivityRecord): Activity {
  const steps = Array.isArray(ca.execution_steps) ? ca.execution_steps : [];
  return {
    id: ca.id,
    skill_code: ca.skill_code,
    target_skill_code: ca.skill_code,
    skill_name: ca.skill_name || ca.skill_code,
    description: ca.description,
    activity_name: ca.title,
    title: ca.title,
    track: ca.track,
    required_level: ca.required_level,
    duration_minutes: ca.duration_minutes,
    age_group: '6 a 14 anos',
    suggested_group_size: ca.target_group_size || 'Duplas',
    materials: ca.materials
      ? ca.materials
          .split(',')
          .map((m) => m.trim())
          .filter(Boolean)
      : [],
    character_mascot: ca.created_by_ai ? 'Guima' : 'Ali',
    created_by_ai: ca.created_by_ai,
    full_guide: {
      preparation:
        steps[0]?.instruction || 'Preparar materiais e organizar a sala em ilhas colaborativas.',
      first_moment: steps[1]?.instruction || ca.description,
      second_moment:
        steps[2]?.instruction || 'Execução prática colaborativa com mediação docente.',
      review: steps[3]?.instruction || 'Roda de síntese e registro formativo.',
    },
    differentiation: {
      support:
        ca.scaffolding || 'Fornecer apoio visual e mediação guiada na Zona de Desenvolvimento Proximal.',
      challenge:
        ca.challenge || 'Propor ampliação criativa e tutoria colaborativa entre pares.',
    },
  };
}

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

  if (process.env.NODE_ENV !== 'production' && Array.isArray(user.demoFallbackHashes)) {
    for (const fallbackHash of user.demoFallbackHashes) {
      if (verifyPasswordScrypt(cleanPass, fallbackHash)) {
        return true;
      }
    }
  }

  return false;
}

export type ActiveSessionRecord = SessionRecord;

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas (persistidas no DataRepository + cache 60s)

async function issueSessionToken(userId: string): Promise<string> {
  const now = Date.now();
  const token = crypto.randomBytes(32).toString('hex');
  await repo.saveSession({
    token,
    userId,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  return token;
}

async function revokeSessionToken(token?: string): Promise<boolean> {
  if (!token) return false;
  return repo.deleteSession(token);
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
// 2. MIDDLEWARES EXPRESS DEDICADOS (PERSISTÊNCIA SERVERLESS, RBAC + MULTI-TENANT)
// =============================================================================

async function extractUserFromRequest(req: Request): Promise<ServerUserRecord | undefined> {
  if (req.authUser) return req.authUser;
  const token = extractBearerToken(req);
  if (!token) return undefined;

  const session = await repo.getSession(token);
  if (!session) return undefined;

  if (session.expiresAt <= Date.now()) {
    await repo.deleteSession(token);
    return undefined;
  }

  return repo.findUserByIdAsync(session.userId);
}

// Middleware A: Garante durabilidade de escritas pendentes no Firestore ANTES de encerrar
// a resposta HTTP (crítico em Vercel Serverless Functions para evitar perda de gravações).
app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
  const originalJson = res.json.bind(res);
  let jsonSent = false;

  res.json = ((body?: any) => {
    if (jsonSent) return res;
    jsonSent = true;

    if (!repo.hasPendingWrites()) {
      return originalJson(body);
    }

    repo
      .flushPendingWrites()
      .then(() => {
        if (!res.headersSent) {
          originalJson(body);
        }
      })
      .catch((err) => {
        console.error('[PersistenceFlush] Falha ao confirmar gravação no banco de dados:', err);
        if (!res.headersSent) {
          res.status(500);
          originalJson({
            error: 'Falha ao confirmar a gravação dos dados no banco. Tente novamente.',
          });
        }
      });

    return res;
  }) as Response['json'];

  next();
});

// Middleware B: Resolve sessão persistente, aplica barreira de Professor Convidado e
// hidrata somente as coleções Firestore necessárias para a rota atual (economia Spark).
app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (req.path === '/health' || req.path.startsWith('/docs')) {
      return next();
    }

    const authUser = await extractUserFromRequest(req);
    if (authUser) {
      req.authUser = authUser;
    }

    // Barreira global no servidor para bloquear qualquer POST/PUT/PATCH/DELETE de isExternalGuest: true
    const isMutationMethod = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
    if (isMutationMethod) {
      const openPaths = ['/auth/login', '/auth/google', '/auth/logout', '/activities/search'];
      const isPrintableSheetRead =
        /^\/activities\/[^/]+\/printable-sheet$/i.test(req.path) &&
        String(req.query.forceRegenerate || '').toLowerCase() !== 'true' &&
        req.body?.forceRegenerate !== true;
      if (!openPaths.includes(req.path) && !isPrintableSheetRead && authUser?.isExternalGuest) {
        return res.status(403).json({
          error:
            'Acesso negado (HTTP 403 Forbidden — Modo Visualização): Professor Convidado não possui permissão para executar operações de escrita.',
          isGuestBlocked: true,
        });
      }
    }

    const roleUpper = String(authUser?.role || '').trim().toUpperCase();
    const isGlobalAdmin = Boolean(
      authUser &&
        (roleUpper === 'ADMIN' ||
          authUser.id === 'user-admin' ||
          authUser.email?.toLowerCase() === 'luiz@atiiva.com')
    );

    await repo.ensureReadyForRoute(req.path, {
      schoolId: authUser?.school_id,
      isGlobalAdmin,
      userId: authUser?.id,
      method: req.method.toUpperCase(),
    });

    return next();
  } catch (err: any) {
    console.error('[ApiHydrationMiddleware] Erro ao preparar contexto de dados:', err?.message || err);
    return res.status(503).json({
      error: 'Serviço de dados temporariamente indisponível. Tente novamente em instantes.',
    });
  }
});

/**
 * Middleware `requireAuth`: exige sessão válida via `Authorization: Bearer <token>`
 * validada contra a coleção persistente `sessions` no DataRepository (sem confiar em headers de usuário).
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.authUser || (await extractUserFromRequest(req));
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
  } catch (err) {
    console.error('[requireAuth] Erro ao validar sessão:', err);
    return res.status(500).json({ error: 'Erro interno ao validar sessão de autenticação.' });
  }
}

/**
 * Middleware `requireWriteAccess`: bloqueia com HTTP 403 Forbidden qualquer operação
 * `POST`, `PUT`, `PATCH` ou `DELETE` executada por usuários com `isExternalGuest: true`
 * (Professor Convidado / Modo Visualização) ou `role === 'ALUNO'` em rotas docentes/administrativas.
 */
export async function requireWriteAccess(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.authUser || (await extractUserFromRequest(req));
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
  } catch (err) {
    console.error('[requireWriteAccess] Erro ao validar permissão de escrita:', err);
    return res.status(500).json({ error: 'Erro interno ao validar permissão de escrita.' });
  }
}

/**
 * Middleware `requireRole`: exige que o usuário autenticado possua um dos papéis
 * permitidos (comparação case-insensitive; Master Admin é sempre tratado como `ADMIN`).
 */
export function requireRole(...allowedRoles: string[]) {
  const normalizedAllowed = new Set(
    allowedRoles.map((r) => String(r || '').trim().toUpperCase()).filter(Boolean)
  );

  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.authUser || (await extractUserFromRequest(req));
      if (!user) {
        return res.status(401).json({
          error: 'Não autenticado: Faça login para acessar este recurso.',
        });
      }

      const roleUpper = String(user.role || '').trim().toUpperCase();
      const isMasterAdmin =
        roleUpper === 'ADMIN' ||
        user.id === 'user-admin' ||
        user.email?.toLowerCase() === 'luiz@atiiva.com';
      const effectiveRole = isMasterAdmin ? 'ADMIN' : roleUpper;

      if (!normalizedAllowed.has(effectiveRole)) {
        return res.status(403).json({
          error: `Acesso negado (HTTP 403 Forbidden — RBAC): Esta operação exige um dos perfis autorizados (${Array.from(normalizedAllowed).join(', ')}).`,
        });
      }

      req.authUser = user;
      next();
    } catch (err) {
      console.error('[requireRole] Erro ao validar papel do usuário:', err);
      return res.status(500).json({ error: 'Erro interno ao validar perfil de acesso.' });
    }
  };
}

/**
 * Middleware `requireSchoolScope`: calcula e impõe o escopo multi-tenant obrigatório por
 * `school_id` e `allowedTeams`, liberando acesso global exclusivamente para `role === 'ADMIN'`.
 */
export async function requireSchoolScope(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.authUser || (await extractUserFromRequest(req));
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
  } catch (err) {
    console.error('[requireSchoolScope] Erro ao resolver escopo escolar:', err);
    return res.status(500).json({ error: 'Erro interno ao resolver escopo escolar.' });
  }
}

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

const ExecutionStepSchema = z.object({
  stepNumber: z.coerce.number().int().min(1),
  title: z.string().trim().min(1),
  durationMinutes: z.coerce.number().positive().optional(),
  instruction: z.string().trim().min(1),
});

const MediaResourceItemSchema = z.object({
  type: z.enum(['youtube', 'drive', 'link']),
  url: z.string().trim().min(1),
  youtubeId: z.string().optional(),
  label: z.string().trim().default('Recurso Externo'),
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
  execution_steps: z.array(ExecutionStepSchema).optional(),
  scaffolding: z.string().optional(),
  challenge: z.string().optional(),
  requires_printable_sheet: z.boolean().optional(),
  links: z.string().optional(),
  media_resources: z.array(MediaResourceItemSchema).optional(),
  created_by_ai: z.boolean().optional(),
  used_fallback: z.boolean().optional(),
});

const CustomActivityWriteSchema = z.object({
  id: z.string().trim().optional(),
  track: KnowledgeTrackSchema.default('Leitura'),
  skill_code: z
    .string()
    .trim()
    .min(1)
    .transform((v) => normalizeSkillCode(v) || v),
  skill_name: z.string().optional(),
  title: z.string().trim().min(1, 'O título da atividade é obrigatório.'),
  description: z.string().trim().default(''),
  materials: z.union([z.string(), z.array(z.string())]).default(''),
  duration_minutes: z.coerce.number().min(5).max(90).default(35),
  required_level: z
    .enum([
      'Desbravador',
      'Mochileiro',
      'Navegador',
      'Mergulhador',
      'Alpinista',
      'Aviador',
      'Astronauta',
    ])
    .default('Mochileiro'),
  target_group_size: z.string().trim().default('Duplas ou pequenos grupos'),
  execution_steps: z.array(ExecutionStepSchema).optional(),
  step_by_step: z.array(z.string()).optional(),
  scaffolding: z.string().optional(),
  challenge: z.string().optional(),
  links: z.string().optional(),
  media_resources: z.array(MediaResourceItemSchema).optional(),
  requires_printable_sheet: z.boolean().optional(),
  created_by_ai: z.boolean().default(true),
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

// Proteção contra força bruta no login (5 falhas consecutivas por identificador -> bloqueio de 15 min / HTTP 429)
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
interface LoginAttemptState {
  consecutiveFailures: number;
  lockedUntil: number;
  lastAttemptAt: number;
}
const loginRateLimitMap = new Map<string, LoginAttemptState>();

function pruneLoginRateLimitMap(now: number): void {
  if (loginRateLimitMap.size <= 5000) return;
  for (const [key, state] of loginRateLimitMap.entries()) {
    if (state.lockedUntil <= now && now - state.lastAttemptAt > LOGIN_LOCKOUT_MS) {
      loginRateLimitMap.delete(key);
    }
  }
}

function getActiveLoginLockout(term: string, now = Date.now()): { locked: boolean; retryAfterSeconds: number; remainingMinutes: number } {
  const state = loginRateLimitMap.get(term);
  if (!state) return { locked: false, retryAfterSeconds: 0, remainingMinutes: 0 };
  if (state.lockedUntil > now) {
    const retryAfterSeconds = Math.max(1, Math.ceil((state.lockedUntil - now) / 1000));
    const remainingMinutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
    return { locked: true, retryAfterSeconds, remainingMinutes };
  }
  if (state.lockedUntil > 0 && state.lockedUntil <= now) {
    loginRateLimitMap.delete(term);
  }
  return { locked: false, retryAfterSeconds: 0, remainingMinutes: 0 };
}

function recordFailedLoginAttempt(term: string, now = Date.now()): { lockedNow: boolean; consecutiveFailures: number; retryAfterSeconds: number } {
  pruneLoginRateLimitMap(now);
  const current = loginRateLimitMap.get(term);
  const prevFailures =
    current && (current.lockedUntil === 0 || current.lockedUntil > now)
      ? current.consecutiveFailures
      : 0;
  const nextFailures = prevFailures + 1;
  const lockedNow = nextFailures >= MAX_LOGIN_ATTEMPTS;
  const lockedUntil = lockedNow ? now + LOGIN_LOCKOUT_MS : 0;

  loginRateLimitMap.set(term, {
    consecutiveFailures: nextFailures,
    lockedUntil,
    lastAttemptAt: now,
  });

  return {
    lockedNow,
    consecutiveFailures: nextFailures,
    retryAfterSeconds: lockedNow ? Math.ceil(LOGIN_LOCKOUT_MS / 1000) : 0,
  };
}

function clearLoginLockoutForUser(identifiers: Array<string | undefined | null>): void {
  for (const raw of identifiers) {
    const key = normalizeLoginIdentifier(raw).normalized.toLowerCase();
    if (key) loginRateLimitMap.delete(key);
  }
}

// 1. Auth: POST /api/auth/login (Login Institucional @atiiva.com ou Matrícula + PIN/Senha com proteção força bruta)
app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const { identifier, email, registration_number, password } = req.body;
    const idInfo = normalizeLoginIdentifier(identifier || email || registration_number || '');
    const lookupTerm = idInfo.normalized;
    const rateLimitKey = lookupTerm.toLowerCase();

    if (!lookupTerm) {
      return res.status(400).json({
        error: 'Por favor, informe seu login (@atiiva.com) ou matrícula do aluno.',
      });
    }

    const cleanPass = String(password || '').trim();
    if (!cleanPass) {
      return res.status(400).json({
        error: 'Por favor, informe seu PIN ou senha de acesso.',
      });
    }

    // Verifica bloqueio por força bruta (HTTP 429) antes de processar a autenticação
    const lockStatus = getActiveLoginLockout(rateLimitKey);
    if (lockStatus.locked) {
      res.setHeader('Retry-After', String(lockStatus.retryAfterSeconds));
      return res.status(429).json({
        code: 'TOO_MANY_LOGIN_ATTEMPTS',
        retryAfterSeconds: lockStatus.retryAfterSeconds,
        error: `Muitas tentativas de acesso falhas. Por segurança, este identificador foi bloqueado por 15 minutos. Tente novamente em ${lockStatus.remainingMinutes} minuto(s) ou solicite a redefinição ao Administrador Master da ATIIVA.`,
      });
    }

    // Look up user by email (@atiiva.com), googleEmail, or normalized registration_number (query pontual sem varredura completa)
    let user = await repo.findUserByIdentifierAsync(lookupTerm);

    // Alias lookup for Luiz Arruda (Master ADMIN: e-mail ou matrícula ATV-2026-0000 / ATV-2026-0001)
    if (
      !user &&
      (idInfo.emailLookup === 'luiz@atiiva.com' ||
        idInfo.emailLookup === 'luiz@ativa.com' ||
        idInfo.emailLookup === 'luizarrudag13@gmail.com' ||
        idInfo.emailLookup === 'luiz.arruda@edu.pbh.gov.br' ||
        idInfo.registrationLookup === 'ATV-2026-0000' ||
        idInfo.registrationLookup === 'ATV-2026-0001')
    ) {
      user = await repo.findMasterAdminAsync();
    }

    if (!user) {
      const failure = recordFailedLoginAttempt(rateLimitKey);
      if (failure.lockedNow) {
        res.setHeader('Retry-After', String(failure.retryAfterSeconds));
        return res.status(429).json({
          code: 'TOO_MANY_LOGIN_ATTEMPTS',
          retryAfterSeconds: failure.retryAfterSeconds,
          error:
            'Você atingiu o limite de 5 tentativas consecutivas sem sucesso. Por segurança, o acesso para este identificador foi bloqueado por 15 minutos. Solicite a redefinição ao Administrador Master da ATIIVA se precisar.',
        });
      }
      return res.status(401).json({
        error: 'Nenhuma conta encontrada com este login ou matrícula. Verifique os dados digitados.',
      });
    }

    // Security check: RBAC Account Status
    if (user.status === 'blocked') {
      return res.status(403).json({
        error: 'Acesso bloqueado: As credenciais desta conta foram revogadas ou bloqueadas pelo Administrador Master da ATIIVA.',
      });
    }

    // Cryptographic password/PIN verification using crypto.scryptSync and crypto.timingSafeEqual
    const isMatch = verifyUserPassword(user, cleanPass);

    if (!isMatch) {
      const failure = recordFailedLoginAttempt(rateLimitKey);
      if (failure.lockedNow) {
        res.setHeader('Retry-After', String(failure.retryAfterSeconds));
        return res.status(429).json({
          code: 'TOO_MANY_LOGIN_ATTEMPTS',
          retryAfterSeconds: failure.retryAfterSeconds,
          error:
            'Você atingiu o limite de 5 tentativas consecutivas com PIN/senha incorretos. Por segurança, o acesso para este identificador foi bloqueado por 15 minutos. Solicite a redefinição ao Administrador Master da ATIIVA se precisar.',
        });
      }
      return res.status(401).json({
        error: 'PIN ou senha incorreto para esta conta. Verifique suas credenciais e tente novamente.',
      });
    }

    clearLoginLockoutForUser([lookupTerm, user.email, user.registration_number]);
    const token = await issueSessionToken(user.id);
    return res.json({ token, user: sanitizeUser(user) });
  } catch (err: any) {
    console.error('[Auth/Login] Erro interno em POST /api/auth/login:', err?.message || err);
    return res.status(500).json({ error: 'Erro interno ao concluir o login. Tente novamente.' });
  }
});

// 1b. Auth: POST /api/auth/google (Cryptographic Firebase ID Token Verification via firebase-admin)
app.post('/api/auth/google', async (req: Request, res: Response) => {
  try {
    const rawIdToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    const avatar = typeof req.body?.avatar === 'string' ? req.body.avatar : undefined;

    if (!rawIdToken) {
      return res.status(401).json({
        code: 'TOKEN_MISSING',
        error: 'Token de autenticação Google (idToken) ausente. Faça login novamente com sua conta Google.',
        message: 'Token de autenticação Google (idToken) ausente. Faça login novamente com sua conta Google.',
      });
    }

    let verifiedEmail = '';
    let verifiedPicture: string | undefined;

    try {
      const decoded = await verifyFirebaseIdToken(rawIdToken);
      const identityEmails = (decoded as any)?.firebase?.identities?.email;
      const fallbackIdentityEmail =
        Array.isArray(identityEmails) && typeof identityEmails[0] === 'string'
          ? identityEmails[0]
          : '';
      verifiedEmail = String(decoded.email || fallbackIdentityEmail || '').trim().toLowerCase();
      verifiedPicture = typeof decoded.picture === 'string' ? decoded.picture : undefined;
    } catch (err: any) {
      const errCode = typeof err?.code === 'string' ? err.code : '';
      const errMsg = typeof err?.message === 'string' ? err.message : String(err || '');
      console.warn('[Auth/Google] Falha na verificação criptográfica do idToken:', {
        code: errCode || 'unknown',
        message: errMsg,
        adminProjectId: getFirebaseAdminProjectId(),
        adminInitError: getFirebaseAdminInitError(),
      });

      if (errCode === 'FIREBASE_ADMIN_NOT_CONFIGURED') {
        return res.status(503).json({
          code: 'FIREBASE_ADMIN_NOT_CONFIGURED',
          error: 'Serviço de validação Google (Firebase Admin) não está configurado no servidor.',
          message: 'Serviço de validação Google (Firebase Admin) não está configurado no servidor.',
        });
      }

      const mappedCode =
        errCode === 'auth/id-token-expired'
          ? 'TOKEN_EXPIRED'
          : errCode === 'auth/id-token-revoked'
            ? 'TOKEN_REVOKED'
            : 'TOKEN_VERIFICATION_FAILED';

      const friendlyMsg =
        mappedCode === 'TOKEN_EXPIRED'
          ? 'Sua sessão do Google expirou durante o login. Clique novamente para autenticar.'
          : mappedCode === 'TOKEN_REVOKED'
            ? 'A sessão Google foi revogada. Faça login novamente com sua conta Google.'
            : 'Token Google inválido, expirado ou não verificável pelo servidor. Faça login novamente.';

      return res.status(401).json({
        code: mappedCode,
        firebaseErrorCode: errCode || undefined,
        error: friendlyMsg,
        message: friendlyMsg,
      });
    }

    if (!verifiedEmail) {
      return res.status(401).json({
        code: 'TOKEN_VERIFICATION_FAILED',
        error: 'O token Google verificado não contém um e-mail válido.',
        message: 'O token Google verificado não contém um e-mail válido.',
      });
    }

    let user = await repo.findUserByEmailAsync(verifiedEmail);

    // Alias lookup for Luiz Arruda (linking verified Master ADMIN emails)
    if (
      !user &&
      (verifiedEmail === 'luizarrudag13@gmail.com' ||
        verifiedEmail === 'luiz@atiiva.com' ||
        verifiedEmail === 'luiz@ativa.com' ||
        verifiedEmail === 'luiz.arruda@edu.pbh.gov.br')
    ) {
      user = await repo.findMasterAdminAsync();
    }

    if (!user) {
      return res.status(403).json({
        code: 'ACCOUNT_NOT_REGISTERED',
        error: 'ACCOUNT_NOT_REGISTERED',
        email: verifiedEmail,
        message:
          'Sua conta Google ainda não está cadastrada na plataforma ATIVA. Entre em contato com nosso time comercial para liberar o acesso da sua escola.',
      });
    }

    if (user.status === 'blocked') {
      return res.status(403).json({
        code: 'ACCOUNT_BLOCKED',
        error: 'Acesso bloqueado: As credenciais desta conta foram revogadas ou bloqueadas pelo Administrador Global do Sistema.',
        message: 'Acesso bloqueado: As credenciais desta conta foram revogadas ou bloqueadas pelo Administrador Global do Sistema.',
      });
    }

    // Update avatar from verified Google token or client payload if user has generic avatar
    const resolvedAvatar = verifiedPicture || avatar;
    if (resolvedAvatar && (!user.avatar || user.avatar.includes('dicebear'))) {
      user.avatar = resolvedAvatar;
      repo.saveUser(user);
    }

    const token = await issueSessionToken(user.id);
    return res.json({ token, user: sanitizeUser(user) });
  } catch (err: any) {
    console.error('[Auth/Google] Erro interno inesperado em POST /api/auth/google:', err?.message || err);
    return res.status(500).json({
      code: 'SERVER_INTERNAL_ERROR',
      error: 'Erro interno no servidor ao concluir o login com o Google. Tente novamente.',
      message: 'Erro interno no servidor ao concluir o login com o Google. Tente novamente.',
    });
  }
});

// 1c. Session validation: GET /api/auth/me
app.get('/api/auth/me', requireAuth, (req: Request, res: Response) => {
  res.json({ user: sanitizeUser(req.authUser!) });
});

// 1c-bis. Session logout: POST /api/auth/logout
app.post('/api/auth/logout', async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (token) {
    await revokeSessionToken(token);
  }
  res.json({ success: true });
});

// 1c-ter. Authenticated profile switch: POST /api/auth/switch-profile
// Hardening de Produção: desabilitado em produção e restrito estritamente a ADMIN autenticado em ambiente não-produção.
app.post(
  '/api/auth/switch-profile',
  requireAuth,
  requireRole('ADMIN'),
  async (req: Request, res: Response) => {
    const currentUser = req.authUser!;
    const currentRole = String(currentUser.role || '').toUpperCase();
    const isProduction = process.env.NODE_ENV === 'production';

    if (isProduction) {
      return res.status(403).json({
        error:
          'Acesso negado (HTTP 403 Forbidden — Hardening de Produção): A alternância de perfil é desabilitada em produção.',
      });
    }

    const targetUserId = String(req.body?.userId || '').trim();
    if (!targetUserId) {
      return res.status(400).json({ error: 'ID do usuário alvo é obrigatório.' });
    }

    const targetUser = await repo.findUserByIdAsync(targetUserId);
    if (!targetUser) {
      return res.status(404).json({ error: 'Usuário alvo não encontrado.' });
    }
    if (targetUser.status === 'blocked') {
      return res.status(403).json({ error: 'Conta alvo bloqueada pelo Administrador.' });
    }

    const targetRole = String(targetUser.role || '').toUpperCase();

    const oldToken = extractBearerToken(req);
    if (oldToken) {
      await revokeSessionToken(oldToken);
    }
    const newToken = await issueSessionToken(targetUser.id);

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

    return res.json({ token: newToken, user: sanitizeUser(targetUser) });
  }
);

// 1c-bis. Auth: POST /api/auth/change-password (Exclusivo para equipe: ADMIN, DIRETOR, COORDENADOR, PROFESSOR; ALUNO recebe HTTP 403)
const ChangePasswordSchema = z.object({
  currentPassword: z.string().trim().min(1, 'Informe seu PIN ou senha atual.').max(128),
  newPassword: z
    .string()
    .trim()
    .min(6, 'O novo PIN ou senha deve ter pelo menos 6 caracteres.')
    .max(64, 'O novo PIN ou senha deve ter no máximo 64 caracteres.'),
});

app.post(
  '/api/auth/change-password',
  requireAuth,
  requireWriteAccess,
  async (req: Request, res: Response) => {
    try {
      const authUser = req.authUser!;
      const roleUpper = String(authUser.role || '').trim().toUpperCase();
      const allowedStaffRoles = new Set(['ADMIN', 'DIRETOR', 'COORDENADOR', 'PROFESSOR']);

      if (!allowedStaffRoles.has(roleUpper)) {
        return res.status(403).json({
          error:
            'Acesso negado (HTTP 403): Alunos não podem alterar o próprio PIN. Solicite a redefinição ao Administrador Master da ATIIVA.',
        });
      }

      const rawCurrent = req.body?.currentPassword ?? req.body?.currentPin ?? '';
      const rawNew = req.body?.newPassword ?? req.body?.newPin ?? '';
      const parsed = ChangePasswordSchema.safeParse({
        currentPassword: String(rawCurrent),
        newPassword: String(rawNew),
      });

      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Dados inválidos para alteração de PIN/senha.',
        });
      }

      const { currentPassword, newPassword } = parsed.data;
      if (currentPassword === newPassword) {
        return res.status(400).json({
          error: 'O novo PIN/senha deve ser diferente do atual.',
        });
      }

      const freshUser = (await repo.findUserByIdAsync(authUser.id)) || authUser;
      const isCurrentValid = verifyUserPassword(freshUser, currentPassword);
      if (!isCurrentValid) {
        return res.status(401).json({
          error: 'O PIN ou senha atual informado está incorreto.',
        });
      }

      const updatedUser = repo.migrateUserRecord(
        {
          ...freshUser,
          password: newPassword,
        },
        freshUser
      );
      repo.saveUser(updatedUser);
      clearLoginLockoutForUser([updatedUser.email, updatedUser.registration_number]);

      repo.appendAuditLog({
        actor_user_id: updatedUser.id,
        actor_role: roleUpper,
        actor_email: updatedUser.email,
        school_id: resolveUserSchoolId(updatedUser),
        action: 'AUTH_CHANGE_PASSWORD',
        resource_type: 'user',
        resource_id: updatedUser.id,
        ip_address: getRequestIp(req),
      });

      return res.json({
        success: true,
        message: 'Seu PIN / senha foi atualizado com sucesso.',
      });
    } catch (err: any) {
      console.error('[Auth/ChangePassword] Erro interno:', err?.message || err);
      return res.status(500).json({ error: 'Erro interno ao atualizar PIN/senha.' });
    }
  }
);

// 1d. Users Sync: POST /api/users/sync (Restrito estritamente ao ADMIN autenticado)
app.post('/api/users/sync', requireAuth, requireRole('ADMIN'), (req: Request, res: Response) => {
  const { users } = req.body;
  if (Array.isArray(users)) {
    repo.upsertUsers(users);
  }
  const allUsers = repo.getUsers();
  res.json({ success: true, count: allUsers.length, users: sanitizeUsers(allUsers) });
});

// GET /api/organizations (Protegido com requireAuth + requireSchoolScope)
app.get('/api/organizations', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const allOrgs = repo.getOrganizations();
  const scopedOrgs = scope.isGlobalAdmin
    ? allOrgs
    : allOrgs.filter((org) => org.id === scope.schoolId);
  res.json(scopedOrgs);
});

// POST /api/organizations (Apenas ADMIN)
app.post(
  '/api/organizations',
  requireAuth,
  requireWriteAccess,
  requireRole('ADMIN'),
  (req: Request, res: Response) => {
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
  }
);

// GET /api/users (Protegido com requireAuth + requireSchoolScope; sempre sanitizado)
app.get('/api/users', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const allUsers = repo.getUsers();
  const scopedUsers = scope.isGlobalAdmin
    ? allUsers
    : allUsers.filter((u) => resolveUserSchoolId(u) === scope.schoolId);
  res.json(sanitizeUsers(scopedUsers));
});

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function generateUniqueRegistrationNumber(existingRegs: Set<string>, year = new Date().getFullYear()): string {
  for (let attempt = 0; attempt < 30; attempt++) {
    const seq = crypto.randomInt(1000, 10000);
    const candidate = `ATV-${year}-${seq}`;
    if (!existingRegs.has(candidate.toUpperCase())) {
      existingRegs.add(candidate.toUpperCase());
      return candidate;
    }
  }
  const fallback = `ATV-${year}-${String(Date.now()).slice(-4)}${crypto.randomInt(10, 99)}`;
  existingRegs.add(fallback.toUpperCase());
  return fallback;
}

function generateStudentPin(): string {
  return String(crypto.randomInt(1000, 10000));
}

function generateStaffPin(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function normalizeInstitutionalLoginBase(fullName: string): string {
  const honorifics = new Set([
    'prof',
    'profa',
    'professor',
    'professora',
    'dr',
    'dra',
    'sr',
    'sra',
  ]);
  const rawTokens = String(fullName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const tokens =
    rawTokens.length > 2 && honorifics.has(rawTokens[0]) ? rawTokens.slice(1) : rawTokens;

  if (tokens.length === 0) return 'equipe';
  if (tokens.length === 1) return tokens[0];
  return `${tokens[0]}.${tokens[tokens.length - 1]}`;
}

async function generateUniqueInstitutionalLogin(
  fullName: string,
  existingEmails: Set<string>
): Promise<string> {
  const base = normalizeInstitutionalLoginBase(fullName);
  for (let suffix = 1; suffix <= 9999; suffix++) {
    const candidate = suffix === 1 ? `${base}@atiiva.com` : `${base}${suffix}@atiiva.com`;
    if (existingEmails.has(candidate)) continue;
    const existingRemote = await repo.findUserByIdentifierAsync(candidate);
    if (!existingRemote) {
      existingEmails.add(candidate);
      return candidate;
    }
    existingEmails.add(candidate);
  }
  const fallback = `${base}.${crypto.randomInt(1000, 9999)}@atiiva.com`;
  existingEmails.add(fallback);
  return fallback;
}

// POST /api/users (Apenas ADMIN e DIRETOR com requireSchoolScope)
app.post(
  '/api/users',
  requireAuth,
  requireWriteAccess,
  requireRole('ADMIN', 'DIRETOR'),
  requireSchoolScope,
  async (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const {
      name,
      email,
      contact_email,
      schoolName,
      school_id,
      role,
      allowedTeams,
      specialty,
      phone,
      age,
      birth_date,
      password,
    } = req.body;

    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'O nome completo é obrigatório para cadastrar um usuário.' });
    }

    const requestedRoleUpper = String(role || 'PROFESSOR').trim().toUpperCase();
    const isStudentRole = requestedRoleUpper === 'ALUNO' || requestedRoleUpper === 'STUDENT';

    if (!scope.isGlobalAdmin && requestedRoleUpper === 'ADMIN') {
      return res.status(403).json({
        error: 'Acesso negado (RBAC): Apenas o Administrador Master pode criar contas com perfil ADMIN.',
      });
    }

    if (!scope.isGlobalAdmin && school_id && school_id !== scope.schoolId) {
      return res.status(403).json({
        error: 'Acesso negado (Escopo Multi-Tenant): Diretores só podem cadastrar usuários em sua própria escola.',
      });
    }

    if (
      !scope.isGlobalAdmin &&
      Array.isArray(allowedTeams) &&
      allowedTeams.some((tid: string) => tid !== '*' && !scope.allowedClassIds.has(tid))
    ) {
      return res.status(403).json({
        error: 'Acesso negado (Escopo Multi-Tenant): Uma ou mais turmas informadas em allowedTeams não pertencem à sua escola.',
      });
    }

    const existingUsers = repo.getUsers();
    const existingEmails = new Set(
      existingUsers
        .map((u) => String(u.email || '').trim().toLowerCase())
        .filter(Boolean)
    );

    let finalLoginEmail = '';
    let resolvedContactEmail: string | undefined = undefined;

    if (isStudentRole) {
      // LGPD Art. 14: e-mail é 100% OPCIONAL para ALUNO; acesso exclusivo por Matrícula + PIN de 4 dígitos
      const studentOptionalEmail = String(email || '').trim().toLowerCase();
      if (studentOptionalEmail) {
        if (!EMAIL_FORMAT_REGEX.test(studentOptionalEmail)) {
          return res.status(400).json({
            error: `O e-mail "${studentOptionalEmail}" não possui um formato válido.`,
          });
        }
        if (existingEmails.has(studentOptionalEmail)) {
          return res.status(400).json({
            error: `O e-mail "${studentOptionalEmail}" já está cadastrado no sistema.`,
          });
        }
      }
      finalLoginEmail = studentOptionalEmail;
    } else {
      // Equipe (DIRETOR, COORDENADOR, PROFESSOR): salva e-mail informado em contact_email e gera login único @atiiva.com
      const rawContactEmail = String(contact_email ?? email ?? '').trim().toLowerCase();
      if (rawContactEmail && !EMAIL_FORMAT_REGEX.test(rawContactEmail)) {
        return res.status(400).json({
          error: `O e-mail de contato "${rawContactEmail}" não possui um formato válido.`,
        });
      }
      resolvedContactEmail = rawContactEmail || undefined;
      finalLoginEmail = await generateUniqueInstitutionalLogin(cleanName, existingEmails);
    }

    const currentYear = new Date().getFullYear();
    const existingRegs = new Set(
      existingUsers
        .map((u) => normalizeRegistrationNumber(u.registration_number))
        .filter(Boolean)
    );
    const requestedReg = normalizeRegistrationNumber(req.body.registration_number);
    const registration_number =
      requestedReg && !existingRegs.has(requestedReg)
        ? requestedReg
        : generateUniqueRegistrationNumber(existingRegs, currentYear);

    const explicitPassword =
      (typeof password === 'string' && password.trim()) ||
      (typeof req.body.temporaryPassword === 'string' && req.body.temporaryPassword.trim()) ||
      '';
    const rawInitialPassword =
      explicitPassword || (isStudentRole ? generateStudentPin() : generateStaffPin());

    let studentId: string | undefined = undefined;

    const defaultOrgId = repo.getOrganizations()[0]?.id || 'org-1';
    const effectiveSchoolId = scope.isGlobalAdmin ? school_id || defaultOrgId : scope.schoolId;

    let resolvedSchoolName = schoolName;
    const org = repo.findOrganizationById(effectiveSchoolId);
    if (org) {
      resolvedSchoolName = org.name;
    } else if (!resolvedSchoolName) {
      resolvedSchoolName = 'Escola Municipal de Tempo Integral Futuro Ativo';
    }

    const scopedClasses = scope.isGlobalAdmin
      ? repo.getClasses()
      : repo.getClasses().filter((c) => scope.allowedClassIds.has(c.id));
    const firstClassId = scopedClasses[0]?.id || 'class-1';
    const userRole = requestedRoleUpper === 'ADMIN' ? 'COORDENADOR' : isStudentRole ? 'ALUNO' : role || 'PROFESSOR';
    const defaultAllowedTeams =
      userRole === 'DIRETOR'
        ? ['*']
        : allowedTeams && allowedTeams.length > 0
        ? allowedTeams
        : [firstClassId];

    const normalizedBirthDate = parseBirthDateToIso(birth_date) || undefined;
    const computedAgeFromBirth = calculateAgeFromBirthDate(normalizedBirthDate);
    const parsedFallbackAge =
      typeof age === 'number' || (typeof age === 'string' && age.trim() !== '')
        ? Number(age)
        : undefined;
    const resolvedAge =
      computedAgeFromBirth ??
      (parsedFallbackAge && Number.isFinite(parsedFallbackAge) && parsedFallbackAge > 0
        ? Math.round(parsedFallbackAge)
        : isStudentRole
        ? 8
        : undefined);

    // If role is ALUNO, create the corresponding student entity
    if (isStudentRole) {
      const classId = allowedTeams && allowedTeams.length > 0 ? allowedTeams[0] : firstClassId;
      studentId = `std-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const finalStudentAge = resolvedAge ?? 8;
      const newStudent: Student = {
        id: studentId,
        name: cleanName,
        class_id: classId,
        current_level: 'Desbravador',
        avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(cleanName)}`,
        registration_number,
        birth_date: normalizedBirthDate || `${currentYear - finalStudentAge}-05-10`,
        age: finalStudentAge,
        last_assessment_score: 0,
        mastered_skills: [],
      };
      repo.saveStudent(newStudent);
    }

    const newUser = repo.migrateUserRecord({
      id: `user-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name: cleanName,
      email: finalLoginEmail,
      contact_email: resolvedContactEmail,
      role: userRole,
      schoolName: resolvedSchoolName,
      school_id: effectiveSchoolId,
      avatar: isStudentRole
        ? `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(cleanName)}`
        : `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanName)}`,
      specialty:
        specialty ||
        (isStudentRole
          ? `Estudante Matriculado • ${resolvedAge ?? 8} anos`
          : 'Equipe Pedagógica'),
      studentId,
      registration_number,
      allowedTeams: allowedTeams || defaultAllowedTeams,
      status: 'active',
      password: rawInitialPassword,
      phone: phone || '',
      age: resolvedAge,
      birth_date: normalizedBirthDate,
      created_at: new Date().toISOString(),
    });

    repo.saveUser(newUser, { prepend: true });
    // Retorna `issued_credential` apenas uma vez na resposta 201 (nunca persistida em texto puro)
    res.status(201).json({
      ...sanitizeUser(newUser),
      issued_credential: rawInitialPassword,
    });
  }
);

// POST /api/students/bulk — Cadastro Rápido em Lote de Alunos (sem e-mail obrigatório, com Matrícula + PIN de 4 dígitos)
const BulkStudentRowSchema = z.object({
  name: z.string().trim().min(2, 'Nome do aluno deve ter ao menos 2 caracteres.').max(140),
  birth_date: z.string().trim().max(24).optional(),
  email: z.string().trim().max(180).optional(),
});

const BulkStudentsCreateSchema = z.object({
  school_id: z.string().trim().optional(),
  class_id: z.string().trim().min(1, 'Selecione a turma para vincular os alunos.'),
  students: z
    .array(BulkStudentRowSchema)
    .min(1, 'Informe ao menos 1 aluno na lista para cadastro em lote.')
    .max(150, 'Limite máximo de 150 alunos por lote.'),
});

app.post(
  '/api/students/bulk',
  requireAuth,
  requireWriteAccess,
  requireRole('ADMIN', 'DIRETOR', 'COORDENADOR', 'PROFESSOR'),
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const parsed = BulkStudentsCreateSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Dados inválidos para cadastro em lote de alunos.',
      });
    }

    const { class_id, school_id, students: rows } = parsed.data;
    const targetClass = repo.findClassById(class_id);
    if (!targetClass) {
      return res.status(404).json({ error: 'Turma selecionada não encontrada.' });
    }

    const classSchoolId =
      targetClass.school_id ||
      repo.findOrganizationByName(targetClass.school_name || '')?.id ||
      'org-1';

    if (!scope.isGlobalAdmin) {
      if (school_id && school_id !== scope.schoolId) {
        return res.status(403).json({
          error: 'Acesso negado (Escopo Multi-Tenant): você só pode cadastrar alunos em sua própria escola.',
        });
      }
      if (!scope.allowedClassIds.has(targetClass.id) || classSchoolId !== scope.schoolId) {
        return res.status(403).json({
          error: 'Acesso negado (Escopo Multi-Tenant): a turma selecionada não pertence ao seu escopo.',
        });
      }
    }

    const effectiveSchoolId = scope.isGlobalAdmin
      ? school_id || classSchoolId
      : scope.schoolId;
    const org = repo.findOrganizationById(effectiveSchoolId);
    const resolvedSchoolName =
      org?.name || targetClass.school_name || 'Escola Municipal de Tempo Integral Futuro Ativo';

    const currentYear = new Date().getFullYear();
    const existingUsers = repo.getUsers();
    const existingRegs = new Set(
      existingUsers
        .map((u) => String(u.registration_number || '').trim().toUpperCase())
        .filter(Boolean)
    );
    const existingEmails = new Set(
      existingUsers
        .map((u) => String(u.email || '').trim().toLowerCase())
        .filter(Boolean)
    );

    const created: Array<{
      user: ReturnType<typeof sanitizeUser>;
      student: Student;
      registration_number: string;
      pin: string;
      birth_date?: string;
      age: number;
    }> = [];
    const errors: Array<{ line: number; name?: string; error: string }> = [];

    rows.forEach((row, index) => {
      const lineNum = index + 1;
      const cleanName = row.name.trim();
      const normalizedEmail = String(row.email || '').trim().toLowerCase();

      if (normalizedEmail) {
        if (!EMAIL_FORMAT_REGEX.test(normalizedEmail)) {
          errors.push({ line: lineNum, name: cleanName, error: `E-mail inválido: "${normalizedEmail}".` });
          return;
        }
        if (existingEmails.has(normalizedEmail)) {
          errors.push({ line: lineNum, name: cleanName, error: `E-mail já cadastrado: "${normalizedEmail}".` });
          return;
        }
      }

      let isoBirthDate: string | undefined = undefined;
      if (row.birth_date && row.birth_date.trim()) {
        const parsedDate = parseBirthDateToIso(row.birth_date);
        if (!parsedDate) {
          errors.push({
            line: lineNum,
            name: cleanName,
            error: `Data de nascimento inválida: "${row.birth_date}". Use DD/MM/AAAA.`,
          });
          return;
        }
        isoBirthDate = parsedDate;
      }

      const computedAge = calculateAgeFromBirthDate(isoBirthDate) ?? 8;
      const registration_number = generateUniqueRegistrationNumber(existingRegs, currentYear);
      const pin = generateStudentPin();
      const uidSuffix = `${Date.now()}-${index}-${crypto.randomBytes(2).toString('hex')}`;
      const studentId = `std-${uidSuffix}`;
      const userId = `user-${uidSuffix}`;

      const newStudent: Student = {
        id: studentId,
        name: cleanName,
        class_id: targetClass.id,
        current_level: 'Desbravador',
        avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(cleanName)}`,
        registration_number,
        birth_date: isoBirthDate || `${currentYear - computedAge}-05-10`,
        age: computedAge,
        last_assessment_score: 0,
        mastered_skills: [],
      };
      repo.saveStudent(newStudent);

      const newUser = repo.migrateUserRecord({
        id: userId,
        name: cleanName,
        email: normalizedEmail,
        role: 'ALUNO',
        schoolName: resolvedSchoolName,
        school_id: effectiveSchoolId,
        avatar: newStudent.avatar,
        specialty: `Estudante Matriculado • ${computedAge} anos`,
        studentId,
        registration_number,
        allowedTeams: [targetClass.id],
        status: 'active',
        password: pin,
        phone: '',
        age: computedAge,
        birth_date: isoBirthDate,
        created_at: new Date().toISOString(),
      });
      repo.saveUser(newUser, { prepend: true });
      if (normalizedEmail) existingEmails.add(normalizedEmail);

      created.push({
        user: sanitizeUser(newUser),
        student: newStudent,
        registration_number,
        pin,
        birth_date: newStudent.birth_date,
        age: computedAge,
      });
    });

    if (created.length === 0 && errors.length > 0) {
      return res.status(400).json({
        error: errors[0].error,
        errors,
      });
    }

    res.status(201).json({
      count: created.length,
      school_id: effectiveSchoolId,
      school_name: resolvedSchoolName,
      class_id: targetClass.id,
      class_name: targetClass.name,
      created,
      errors,
    });
  }
);

// POST /api/users/:id/toggle-status (Apenas ADMIN e DIRETOR dentro do escopo escolar)
app.post(
  '/api/users/:id/toggle-status',
  requireAuth,
  requireWriteAccess,
  requireRole('ADMIN', 'DIRETOR'),
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const { id } = req.params;
    const user = repo.findUserById(id);

    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    if (user.id === 'user-admin' || String(user.role || '').toUpperCase() === 'ADMIN') {
      return res.status(403).json({ error: 'Não é permitido bloquear a conta de Administrador Global.' });
    }

    if (!scope.isGlobalAdmin && resolveUserSchoolId(user) !== scope.schoolId) {
      return res.status(403).json({
        error: 'Acesso negado (Escopo Multi-Tenant): Você não pode alterar o status de usuários de outra escola.',
      });
    }

    user.status = user.status === 'blocked' ? 'active' : 'blocked';
    repo.saveUser(user);
    res.json({ message: `Status alterado para ${user.status}`, user: sanitizeUser(user) });
  }
);

// POST /api/users/:id/reset-credential — Restrito EXCLUSIVAMENTE ao Master (ADMIN)
app.post(
  '/api/users/:id/reset-credential',
  requireAuth,
  requireWriteAccess,
  requireRole('ADMIN'),
  requireSchoolScope,
  async (req: Request, res: Response) => {
    try {
      const actor = req.authUser!;
      const actorRoleUpper = String(actor.role || '').trim().toUpperCase();
      if (actorRoleUpper !== 'ADMIN' && actor.id !== 'user-admin' && actor.email?.toLowerCase() !== 'luiz@atiiva.com') {
        return res.status(403).json({
          error:
            'Acesso negado (HTTP 403): Apenas o Administrador Master (ADMIN) pode redefinir PINs de usuários.',
        });
      }

      const { id } = req.params;
      const targetUser = (await repo.findUserByIdAsync(id)) || repo.findUserById(id);
      if (!targetUser) {
        return res.status(404).json({ error: 'Usuário não encontrado.' });
      }

      const targetRoleUpper = String(targetUser.role || '').trim().toUpperCase();
      const isTargetStudent = targetRoleUpper === 'ALUNO' || targetRoleUpper === 'STUDENT';
      const newPin = isTargetStudent ? generateStudentPin() : generateStaffPin();

      const updatedUser = repo.migrateUserRecord(
        {
          ...targetUser,
          password: newPin,
        },
        targetUser
      );
      repo.saveUser(updatedUser);
      clearLoginLockoutForUser([updatedUser.email, updatedUser.registration_number]);

      repo.appendAuditLog({
        actor_user_id: actor.id,
        actor_role: 'ADMIN',
        actor_email: actor.email,
        school_id: resolveUserSchoolId(updatedUser),
        action: 'ADMIN_RESET_CREDENTIAL',
        resource_type: 'user',
        resource_id: updatedUser.id,
        ip_address: getRequestIp(req),
        metadata: {
          targetRole: targetRoleUpper,
          credentialType: isTargetStudent ? 'student_pin_4' : 'staff_pin_6',
        },
      });

      return res.json({
        user: sanitizeUser(updatedUser),
        issued_credential: newPin,
        credential_type: isTargetStudent ? 'student_pin_4' : 'staff_pin_6',
      });
    } catch (err: any) {
      console.error('[Users/ResetCredential] Erro interno:', err?.message || err);
      return res.status(500).json({ error: 'Erro interno ao redefinir o PIN do usuário.' });
    }
  }
);

// PUT /api/users/:id (Apenas ADMIN e DIRETOR dentro do escopo escolar; bloqueia promoção a ADMIN)
app.put(
  '/api/users/:id',
  requireAuth,
  requireWriteAccess,
  requireRole('ADMIN', 'DIRETOR'),
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const { id } = req.params;
    const existing = repo.findUserById(id);

    if (!existing) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    const {
      name,
      email,
      contact_email,
      role,
      schoolName,
      school_id,
      allowedTeams,
      specialty,
      phone,
      age,
      birth_date,
      temporaryPassword,
      password,
      status,
      registration_number,
      googleEmail,
    } = req.body;

    if (!scope.isGlobalAdmin) {
      if (resolveUserSchoolId(existing) !== scope.schoolId) {
        return res.status(403).json({
          error: 'Acesso negado (Escopo Multi-Tenant): Diretores só podem editar usuários da própria escola.',
        });
      }
      if (existing.id === 'user-admin' || String(existing.role || '').toUpperCase() === 'ADMIN') {
        return res.status(403).json({
          error: 'Acesso negado (RBAC): Diretores não podem alterar a conta do Administrador Global.',
        });
      }
      if (role !== undefined && String(role).trim().toUpperCase() === 'ADMIN') {
        return res.status(403).json({
          error: 'Acesso negado (RBAC): Diretores não podem promover usuários ao perfil ADMIN.',
        });
      }
      if (school_id !== undefined && school_id !== scope.schoolId) {
        return res.status(403).json({
          error: 'Acesso negado (Escopo Multi-Tenant): Diretores não podem transferir usuários para outra escola.',
        });
      }
      if (
        Array.isArray(allowedTeams) &&
        allowedTeams.some((tid: string) => tid !== '*' && !scope.allowedClassIds.has(tid))
      ) {
        return res.status(403).json({
          error: 'Acesso negado (Escopo Multi-Tenant): Uma ou mais turmas em allowedTeams não pertencem à sua escola.',
        });
      }
      if ((typeof password === 'string' && password.trim()) || (typeof temporaryPassword === 'string' && temporaryPassword.trim())) {
        return res.status(403).json({
          error: 'Acesso negado (RBAC): Apenas o Administrador Master (ADMIN) pode redefinir PIN ou senha de outros usuários.',
        });
      }
    }

    const targetRoleUpper = String(role !== undefined ? role : existing.role || '').trim().toUpperCase();
    const isTargetStudent = targetRoleUpper === 'ALUNO' || targetRoleUpper === 'STUDENT';
    const nextEmail =
      email !== undefined ? String(email || '').trim().toLowerCase() : String(existing.email || '').trim().toLowerCase();

    if (!isTargetStudent && !nextEmail) {
      return res.status(400).json({ error: 'O login institucional (@atiiva.com) é obrigatório para membros da equipe.' });
    }
    if (nextEmail && !EMAIL_FORMAT_REGEX.test(nextEmail)) {
      return res.status(400).json({ error: `O login "${nextEmail}" não possui um formato válido.` });
    }
    if (nextEmail) {
      const conflict = repo
        .getUsers()
        .some((u) => u.id !== existing.id && String(u.email || '').trim().toLowerCase() === nextEmail);
      if (conflict) {
        return res.status(400).json({
          error: `O login "${nextEmail}" já pertence a outro usuário cadastrado.`,
        });
      }
    }

    const nextContactEmail =
      contact_email !== undefined
        ? String(contact_email || '').trim().toLowerCase() || undefined
        : existing.contact_email;
    if (nextContactEmail && !EMAIL_FORMAT_REGEX.test(nextContactEmail)) {
      return res.status(400).json({
        error: `O e-mail de contato "${nextContactEmail}" não possui um formato válido.`,
      });
    }

    const effectiveSchoolId = scope.isGlobalAdmin
      ? school_id !== undefined
        ? school_id
        : existing.school_id
      : scope.schoolId;

    let resolvedSchoolName = schoolName || existing.schoolName;
    if (effectiveSchoolId && (!schoolName || schoolName === existing.schoolName)) {
      const org = repo.findOrganizationById(effectiveSchoolId);
      if (org) resolvedSchoolName = org.name;
    }

    const chosenPassword = scope.isGlobalAdmin ? password?.trim() || temporaryPassword?.trim() : undefined;
    const nextBirthDate =
      birth_date !== undefined ? parseBirthDateToIso(birth_date) || undefined : existing.birth_date;
    const computedAge = calculateAgeFromBirthDate(nextBirthDate);
    const nextAge =
      computedAge ??
      (age !== undefined ? (age ? Number(age) : undefined) : existing.age);

    const updatedUser = repo.migrateUserRecord(
      {
        ...existing,
        name: name !== undefined ? name : existing.name,
        email: nextEmail,
        contact_email: nextContactEmail,
        role: role !== undefined ? role : existing.role,
        schoolName: resolvedSchoolName,
        school_id: effectiveSchoolId,
        allowedTeams: allowedTeams !== undefined ? allowedTeams : existing.allowedTeams,
        specialty: specialty !== undefined ? specialty : existing.specialty,
        phone: phone !== undefined ? phone : existing.phone,
        age: nextAge,
        birth_date: nextBirthDate,
        password: chosenPassword || undefined,
        status: status !== undefined ? status : existing.status,
        registration_number:
          registration_number !== undefined
            ? normalizeRegistrationNumber(registration_number) || undefined
            : existing.registration_number,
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
          birth_date: updatedUser.birth_date || existingStd.birth_date,
          age: updatedUser.age || existingStd.age,
          registration_number: updatedUser.registration_number || existingStd.registration_number,
        });
      }
    }

    repo.saveUser(updatedUser);
    res.json(sanitizeUser(updatedUser));
  }
);

// DELETE /api/users/:id - Apenas ADMIN e DIRETOR com requireSchoolScope + verificação de senha via header ou body (nunca query)
app.delete(
  '/api/users/:id',
  requireAuth,
  requireWriteAccess,
  requireRole('ADMIN', 'DIRETOR'),
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const { id } = req.params;
    const adminPassword =
      (req.headers['x-admin-password'] as string) || req.body?.adminPassword;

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

    const targetUser = repo.findUserById(id);
    if (!targetUser) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    if (!scope.isGlobalAdmin) {
      if (resolveUserSchoolId(targetUser) !== scope.schoolId) {
        return res.status(403).json({
          error: 'Acesso negado (Escopo Multi-Tenant): Você não pode excluir usuários de outra escola.',
        });
      }
      if (String(targetUser.role || '').toUpperCase() === 'ADMIN') {
        return res.status(403).json({
          error: 'Acesso negado (RBAC): Diretores não podem excluir contas ADMIN.',
        });
      }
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
  }
);

// DELETE /api/students/:id - Apenas ADMIN, DIRETOR ou COORDENADOR com requireSchoolScope + senha via header ou body (nunca query)
app.delete(
  '/api/students/:id',
  requireAuth,
  requireWriteAccess,
  requireRole('ADMIN', 'DIRETOR', 'COORDENADOR'),
  requireSchoolScope,
  (req: Request, res: Response) => {
    const { id } = req.params;
    const adminPassword =
      (req.headers['x-admin-password'] as string) || req.body?.adminPassword;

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

function resolveCommentSchoolId(comment: PedagogicalComment & { school_id?: string }): string {
  if (comment.school_id) return comment.school_id;
  const author = repo.findUserById(comment.user_id);
  if (author) return resolveUserSchoolId(author);
  return repo.getOrganizations()[0]?.id || 'org-1';
}

// Comments Management Endpoints: GET, POST, DELETE (Escopo escolar obrigatório)
app.get('/api/comments', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const activityId = req.query.activity_id as string | undefined;
  const allComments = repo.getComments(activityId);
  const scopedComments = scope.isGlobalAdmin
    ? allComments
    : allComments.filter((c) => resolveCommentSchoolId(c as any) === scope.schoolId);
  res.json(scopedComments);
});

app.post(
  '/api/comments',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const { activity_id, user_id, user_name, user_role, user_avatar, content } = req.body;
    if (!content) {
      return res.status(400).json({ error: 'Conteúdo do comentário é obrigatório.' });
    }

    const newComment: PedagogicalComment & { school_id?: string } = {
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
      school_id: scope.isGlobalAdmin ? resolveUserSchoolId(req.authUser!) : scope.schoolId,
      created_at: new Date().toISOString(),
    };

    repo.addComment(newComment);
    res.status(201).json(newComment);
  }
);

app.delete(
  '/api/comments/:id',
  requireAuth,
  requireWriteAccess,
  requireRole('ADMIN', 'DIRETOR', 'COORDENADOR'),
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const { id } = req.params;

    const existingComment = repo.getComments().find((c) => c.id === id);
    if (!existingComment) {
      return res.status(404).json({ error: 'Comentário não encontrado.' });
    }

    if (!scope.isGlobalAdmin && resolveCommentSchoolId(existingComment as any) !== scope.schoolId) {
      return res.status(403).json({
        error: 'Acesso negado (Escopo Multi-Tenant): Você não possui permissão para excluir comentários de outra escola.',
      });
    }

    const deleted = repo.deleteComment(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Comentário não encontrado.' });
    }

    res.json({ message: 'Comentário excluído com sucesso.', deleted });
  }
);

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

const isStudentActorRole = (user?: { role?: string } | null): boolean => {
  const r = String(user?.role || '').trim().toUpperCase();
  return r === 'ALUNO' || r === 'STUDENT';
};

// 3. Students: GET /api/students, POST /api/students & PUT /api/students/:id (Scoped by school_id, allowedTeams & LGPD Art. 14)
app.get('/api/students', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const currentUser = req.authUser!;
  const classId = req.query.class_id as string | undefined;

  // LGPD Art. 14: Perfil ALUNO recebe EXCLUSIVAMENTE os próprios dados (nunca dados de colegas)
  if (isStudentActorRole(currentUser)) {
    const ownStudentId = String(currentUser.studentId || '').trim();
    if (!ownStudentId) {
      return res.json([]);
    }
    const ownStudent = repo.findStudentById(ownStudentId);
    if (!ownStudent) {
      return res.json([]);
    }
    if (classId && classId !== ownStudent.class_id) {
      return res.status(403).json({
        error:
          'Acesso negado (LGPD Art. 14): estudantes podem consultar apenas seus próprios dados.',
      });
    }
    return res.json([ownStudent]);
  }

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
      registration_number:
        normalizeRegistrationNumber(registration_number) ||
        `ATV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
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

  // LGPD Art. 14: para perfil ALUNO, remove IDs de colegas da lista de presença
  if (isStudentActorRole(req.authUser)) {
    const ownStudentId = String(req.authUser?.studentId || '').trim();
    records = records.map((r) => ({
      ...r,
      present_student_ids:
        ownStudentId && Array.isArray(r.present_student_ids) && r.present_student_ids.includes(ownStudentId)
          ? [ownStudentId]
          : [],
    }));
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

// 5. Portfolio: GET /api/portfolio & POST /api/portfolio (LGPD Art. 14 + Atividades Concluídas & Registradas)
app.get('/api/portfolio', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const currentUser = req.authUser!;
  const isStudentActor = isStudentActorRole(currentUser);
  const requestedStudentId = String(req.query.student_id || '').trim();

  let effectiveStudentId = requestedStudentId;

  if (isStudentActor) {
    const ownStudentId = String(currentUser.studentId || '').trim();
    if (!ownStudentId) {
      return res.json([]);
    }
    if (requestedStudentId && requestedStudentId !== ownStudentId) {
      return res.status(403).json({
        error:
          'Acesso negado (LGPD Art. 14): estudantes podem visualizar apenas o próprio portfólio e suas próprias atividades.',
      });
    }
    effectiveStudentId = ownStudentId;
  } else if (requestedStudentId && !scope.isGlobalAdmin) {
    const targetStudent = repo.findStudentById(requestedStudentId);
    if (!targetStudent || !scope.allowedClassIds.has(targetStudent.class_id)) {
      return res.status(403).json({
        error:
          'Acesso negado (Escopo Multi-Tenant): Você não possui permissão para consultar o portfólio deste estudante.',
      });
    }
  }

  // 1) Registros diretos de Portfólio (PortfolioItem)
  let items: PortfolioItem[] = repo
    .getPortfolio()
    .map((item) => {
      const student = repo.findStudentById(item.student_id);
      const teacher = item.teacher?.id ? repo.findUserById(item.teacher.id) : undefined;
      return {
        ...item,
        student,
        status: item.status || 'Entregável Avaliado',
        source: item.source || 'portfolio',
        teacher: teacher
          ? { id: teacher.id, name: teacher.name, avatar: teacher.avatar }
          : item.teacher,
      };
    })
    .filter((item) => {
      if (effectiveStudentId) return item.student_id === effectiveStudentId;
      if (scope.isGlobalAdmin) return true;
      if (!item.student) return false;
      return scope.allowedClassIds.has(item.student.class_id);
    });

  // 2) Atividades concluídas em aula (check-ins formativos) e atividades/planos registrados pelo professor
  if (effectiveStudentId) {
    const targetStudent = repo.findStudentById(effectiveStudentId);
    if (
      targetStudent &&
      (isStudentActor || scope.isGlobalAdmin || scope.allowedClassIds.has(targetStudent.class_id))
    ) {
      const studentClass = repo.findClassById(targetStudent.class_id);
      const classLessonPlans = repo
        .getLessonPlans()
        .filter((plan) => plan.class_id === targetStudent.class_id);
      const planById = new Map(classLessonPlans.map((p) => [p.id, p]));

      // Coleta check-ins tanto da coleção global quanto aninhados nos planos (deduplicados por ID)
      const checkinById = new Map<string, LessonPlanCheckinRecord>();
      for (const c of repo.getCheckins()) {
        if (c.class_id === targetStudent.class_id) {
          checkinById.set(c.id, c);
        }
      }
      for (const plan of classLessonPlans) {
        if (Array.isArray(plan.checkins)) {
          for (const c of plan.checkins) {
            checkinById.set(c.id, c);
          }
        }
      }

      const coveredPlanIds = new Set<string>();
      const derivedItems: PortfolioItem[] = [];

      // 2a) Check-ins formativos realizados pelo professor com participação ou validação do aluno
      for (const checkin of checkinById.values()) {
        const wasPresent =
          Array.isArray(checkin.present_student_ids) &&
          checkin.present_student_ids.includes(targetStudent.id);
        const validatedSkills = Array.isArray(checkin.mastered_by_student?.[targetStudent.id])
          ? checkin.mastered_by_student[targetStudent.id]
          : [];

        if (!wasPresent && validatedSkills.length === 0) continue;

        const plan = planById.get(checkin.plan_id);
        if (plan) coveredPlanIds.add(plan.id);

        const teacherRecord = checkin.teacher_id ? repo.findUserById(checkin.teacher_id) : undefined;
        const skillCodes =
          validatedSkills.length > 0
            ? validatedSkills
            : Array.isArray(plan?.target_skills)
            ? plan.target_skills
            : [];
        const momentTitle =
          plan?.moments?.moment3?.activity_name ||
          plan?.moments?.moment2?.activity_name ||
          plan?.title ||
          'Atividade Concluída em Sala';
        const activityDate = String(checkin.completed_at || checkin.created_at || plan?.date || '')
          .slice(0, 10) || new Date().toISOString().split('T')[0];

        derivedItems.push({
          id: `checkin-act-${checkin.id}-${targetStudent.id}`,
          student_id: targetStudent.id,
          student: targetStudent,
          title: plan?.title ? `${plan.title}` : momentTitle,
          description:
            plan?.moments?.moment3?.activity_name && plan.moments.moment3.activity_name !== plan.title
              ? `Atividade principal: ${plan.moments.moment3.activity_name}`
              : plan?.moments?.moment2?.description ||
                'Atividade realizada em sala de aula com acompanhamento docente.',
          pedagogical_opinion:
            checkin.teacher_observation?.trim() ||
            (validatedSkills.length > 0
              ? `Competências validadas pelo professor nesta atividade: ${validatedSkills.join(', ')}.`
              : 'Participação confirmada pelo professor na atividade da turma.'),
          date: activityDate,
          teacher: {
            id: teacherRecord?.id || checkin.teacher_id || 'teacher',
            name: teacherRecord?.name || checkin.teacher_name || plan?.teacher_name || 'Professor(a)',
            avatar: teacherRecord?.avatar || '',
          },
          track: plan?.primary_track,
          skill_codes: skillCodes,
          status: validatedSkills.length > 0 ? 'Validada pelo Professor' : 'Concluída em Sala',
          source: 'lesson_checkin',
          class_name: studentClass?.name || plan?.class_name,
          tags: [
            ...(plan?.primary_track ? [plan.primary_track] : []),
            ...skillCodes,
          ],
        });
      }

      // 2b) Atividades / Planos de aula registrados pelo professor para o aluno ou sua turma
      for (const plan of classLessonPlans) {
        if (coveredPlanIds.has(plan.id)) continue;
        const isTargetedToStudent =
          !Array.isArray(plan.target_student_ids) ||
          plan.target_student_ids.length === 0 ||
          plan.target_student_ids.includes(targetStudent.id);
        if (!isTargetedToStudent) continue;

        const teacherRecord = plan.teacher_id ? repo.findUserById(plan.teacher_id) : undefined;
        const mainActivityTitle =
          plan.title ||
          plan.moments?.moment3?.activity_name ||
          plan.moments?.moment2?.activity_name ||
          'Atividade Registrada pelo Professor';
        const mainActivityDesc =
          plan.moments?.moment3?.description ||
          plan.moments?.moment2?.description ||
          plan.moments?.moment4?.description ||
          'Atividade planejada para a trilha ZDP da turma.';
        const skillCodes = Array.isArray(plan.target_skills) ? plan.target_skills : [];

        derivedItems.push({
          id: `plan-act-${plan.id}-${targetStudent.id}`,
          student_id: targetStudent.id,
          student: targetStudent,
          title: mainActivityTitle,
          description: mainActivityDesc,
          pedagogical_opinion:
            plan.general_notes?.trim() ||
            'Atividade registrada pelo professor para desenvolvimento das competências previstas nesta aula.',
          date: String(plan.date || plan.created_at || '').slice(0, 10) || new Date().toISOString().split('T')[0],
          teacher: {
            id: teacherRecord?.id || plan.teacher_id || 'teacher',
            name: teacherRecord?.name || plan.teacher_name || 'Professor(a)',
            avatar: teacherRecord?.avatar || '',
          },
          track: plan.primary_track,
          skill_codes: skillCodes,
          status: plan.archived ? 'Concluída (Turma)' : 'Registrada pelo Professor',
          source: 'lesson_plan',
          class_name: studentClass?.name || plan.class_name,
          tags: [
            ...(plan.primary_track ? [plan.primary_track] : []),
            ...skillCodes,
          ],
        });
      }

      items = [...items, ...derivedItems];
    }
  }

  items.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  res.json(items);
});

app.post(
  '/api/portfolio',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const scope = req.schoolScope!;
    const {
      student_id,
      title,
      description,
      pedagogical_opinion,
      media_url,
      media_type,
      tags,
      track,
      skill_codes,
      status,
    } = req.body;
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

    const sanitizedSkillCodes = Array.isArray(skill_codes)
      ? Array.from(
          new Set(skill_codes.map((c: unknown) => normalizeSkillCode(String(c || ''))).filter(Boolean))
        )
      : [];

    const newItem: PortfolioItem = {
      id: `port-${Date.now()}`,
      student_id,
      student,
      title: title || 'Registro de Atividade Prática',
      description: description || '',
      pedagogical_opinion:
        pedagogical_opinion ||
        'O estudante demonstrou evolução satisfatória na atividade e autonomia na resolução do desafio.',
      media_url: media_url || undefined,
      media_type: media_url ? media_type || 'image' : undefined,
      date: new Date().toISOString().split('T')[0],
      teacher: teacher ? { id: teacher.id, name: teacher.name, avatar: teacher.avatar } : undefined,
      tags: tags || ['Atividade Prática', 'ZDP'],
      track: track || undefined,
      skill_codes: sanitizedSkillCodes.length > 0 ? sanitizedSkillCodes : undefined,
      status: typeof status === 'string' && status.trim() ? status.trim() : 'Entregável Avaliado',
      source: 'portfolio',
    };

    repo.addPortfolioItem(newItem);
    res.status(201).json(newItem);
  }
);

// 6. MAPA Assessments: GET /api/mapa-assessments & POST /api/mapa-assessments (Zod + Multi-Tenant Scope)
app.get('/api/mapa-assessments', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const currentUser = req.authUser!;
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

  // LGPD Art. 14: perfil ALUNO vê apenas avaliações direcionadas a si e sem IDs/status de colegas
  if (isStudentActorRole(currentUser)) {
    const ownStudentId = String(currentUser.studentId || '').trim();
    if (!ownStudentId) {
      return res.json([]);
    }
    const ownStudent = repo.findStudentById(ownStudentId);
    scopedAssessments = scopedAssessments
      .filter((a) => {
        if (ownStudent && a.class_id !== ownStudent.class_id) return false;
        return (
          a.target_type === 'class' ||
          (Array.isArray(a.target_ids) && a.target_ids.includes(ownStudentId))
        );
      })
      .map((a) => ({
        ...a,
        target_ids:
          a.target_type === 'class'
            ? []
            : Array.isArray(a.target_ids) && a.target_ids.includes(ownStudentId)
            ? [ownStudentId]
            : [],
        completed_student_ids:
          Array.isArray(a.completed_student_ids) && a.completed_student_ids.includes(ownStudentId)
            ? [ownStudentId]
            : [],
        student_statuses: a.student_statuses?.[ownStudentId]
          ? { [ownStudentId]: a.student_statuses[ownStudentId] }
          : undefined,
      }));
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
  const currentUser = req.authUser!;
  const studentId = req.query.student_id as string | undefined;

  if (isStudentActorRole(currentUser)) {
    const ownStudentId = String(currentUser.studentId || '').trim();
    if (!ownStudentId) {
      return res.json([]);
    }
    if (studentId && studentId !== ownStudentId) {
      return res.status(403).json({
        error:
          'Acesso negado (LGPD Art. 14): estudantes podem consultar apenas seus próprios resultados do MAPA.',
      });
    }
    const ownResults = repo.getResults().filter((r) => r.student_id === ownStudentId);
    return res.json(ownResults);
  }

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

  const customSchoolActivities = repo
    .getCustomActivities(scope.isGlobalAdmin ? '*' : scope.schoolId)
    .map(customActivityToActivity);

  let matchedActivity =
    customSchoolActivities.find(
      (a) => a.skill_code === skillCode || a.target_skill_code === skillCode
    ) ||
    dbActivities.find((a) => a.skill_code === skillCode || a.target_skill_code === skillCode);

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

      let fallbackReason = '';
      if (process.env.GEMINI_API_KEY) {
        try {
          const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: userPrompt,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              temperature: 0.7,
            },
          });

          const responseText = response.text || '{}';
          const parsed = JSON.parse(responseText);

          const createdActivity: Activity & { usedFallback: boolean } = {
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
            usedFallback: false,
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

          const currentUser = req.authUser!;
          const targetSchoolId = scope.isGlobalAdmin
            ? resolveUserSchoolId(currentUser)
            : scope.schoolId;
          repo.saveCustomActivity(
            activityToCustomActivityRecord(createdActivity, currentUser, targetSchoolId)
          );
          return res.json(createdActivity);
        } catch (aiErr: any) {
          console.warn('[Gemini AI /api/planner/generate-ai] Falha na chamada ao Gemini, retornando fallback explícito:', aiErr);
          fallbackReason = aiErr?.message || 'Falha na comunicação com o modelo Gemini 2.5 Flash';
        }
      } else {
        fallbackReason = 'GEMINI_API_KEY não configurada no ambiente do servidor';
      }

      const fallbackActivity: Activity & { usedFallback: boolean; fallbackReason: string } = {
        id: `act-fallback-${Date.now()}`,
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
        created_by_ai: false,
        usedFallback: true,
        fallbackReason,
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

      const currentUser = req.authUser!;
      const targetSchoolId = scope.isGlobalAdmin
        ? resolveUserSchoolId(currentUser)
        : scope.schoolId;
      repo.saveCustomActivity(
        activityToCustomActivityRecord(fallbackActivity, currentUser, targetSchoolId)
      );
      return res.json(fallbackActivity);
    } catch (err: any) {
      console.error('Erro no endpoint generate-ai:', err);
      res.status(500).json({ error: 'Erro ao gerar atividade.', details: err.message });
    }
  }
);

// Save Activity to Bank (persiste em customActivities do DataRepository fora da RAM)
app.post(
  '/api/planner/save-activity',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const currentUser = req.authUser!;
    const scope = req.schoolScope!;
    const activity: Activity = {
      ...req.body,
      id: req.body?.id || `act-saved-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      skill_code: req.body.skill_code ? normalizeSkillCode(req.body.skill_code) : req.body.skill_code,
    };
    const targetSchoolId = scope.isGlobalAdmin
      ? resolveUserSchoolId(currentUser)
      : scope.schoolId;
    repo.saveCustomActivity(activityToCustomActivityRecord(activity, currentUser, targetSchoolId));
    res.json(activity);
  }
);

// GET /api/activities - Returns persisted school custom/AI activities + static seed activities
app.get('/api/activities', (req: Request, res: Response) => {
  const authUser = req.authUser;
  const schoolId = authUser ? resolveUserSchoolId(authUser) : undefined;
  const persistedCustom = repo.getCustomActivities(schoolId).map(customActivityToActivity);
  const seenIds = new Set(persistedCustom.map((a) => a.id));
  const combined = [...persistedCustom, ...dbActivities.filter((a) => !seenIds.has(a.id))];
  res.json(combined);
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

  // GATILHO DE DESCOBERTA (INTERDISCIPLINAR COM FILTRO DE ASSUNTO PRINCIPAL + VÍNCULO CANÔNICO D01..D22)
  if (track === 'Descoberta') {
    const subjectParam = String(
      queryParams.subject || queryParams.theme || queryParams.assunto_principal || queryParams.assuntoPrincipal || ''
    ).trim();
    const skillCodesParamDescoberta = queryParams.skill_codes || queryParams.skillCodes || '';
    const targetCodesDescoberta: string[] = Array.isArray(skillCodesParamDescoberta)
      ? skillCodesParamDescoberta
      : String(skillCodesParamDescoberta).split(',').map((s) => s.trim()).filter(Boolean);
    const exactDescobertaSet = new Set(targetCodesDescoberta.map((c) => normalizeSkillCode(c)).filter(Boolean));
    const reconciledDescobertaSet = new Set(targetCodesDescoberta.flatMap((c) => getReconciledSkillCodes(c)));

    const { dict: descobertaCompDict } = loadCompetencyDictionary();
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
        const mappedCodes: string[] =
          Array.isArray(item.competencies) && item.competencies.length > 0
            ? item.competencies
            : mapDescobertaSubjectToCanonicalCompetencies(String(item['Assunto Principal'] || item.assunto_principal || ''));
        const hay = [
          item['Nome da Atividade'] || item.Nome_da_Atividade,
          item['Objetivos da Atividade'] || item.Objetivos_da_Atividade,
          item.Resumo || item.resumo,
          item['Assunto Principal'],
          item.ID,
          ...mappedCodes,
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

    // Ranqueamento/Filtro por competências canônicas de Descoberta (D01, D1, D5, D6, D8, D12, D15, D18, D22)
    let scoredDescoberta = filteredDescoberta.map((item) => {
      const assunto = String(item['Assunto Principal'] || item.assunto_principal || '');
      const itemCompetencies: string[] =
        Array.isArray(item.competencies) && item.competencies.length > 0
          ? item.competencies
          : mapDescobertaSubjectToCanonicalCompetencies(assunto);
      const hasExact = exactDescobertaSet.size > 0 && itemCompetencies.some((c) => exactDescobertaSet.has(c));
      const hasSemantic = !hasExact && reconciledDescobertaSet.size > 0 && itemCompetencies.some((c) => reconciledDescobertaSet.has(c));
      const matchTier: 'exact' | 'semantic_reconciled' | 'none' = hasExact
        ? 'exact'
        : hasSemantic
        ? 'semantic_reconciled'
        : 'none';
      const matchScore = exactDescobertaSet.size === 0 ? 85 : hasExact ? 95 : hasSemantic ? 88 : 65;
      return { item, itemCompetencies, matchTier, matchScore };
    });

    if (!searchQuery && reconciledDescobertaSet.size > 0) {
      const matchedOnly = scoredDescoberta.filter((e) => e.matchTier !== 'none');
      if (matchedOnly.length > 0) {
        scoredDescoberta = matchedOnly;
      }
      scoredDescoberta.sort((a, b) => b.matchScore - a.matchScore);
    }

    const total = scoredDescoberta.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const startIndex = (page - 1) * limit;
    const pageEntries = scoredDescoberta.slice(startIndex, startIndex + limit);

    const items = pageEntries.map(({ item, itemCompetencies, matchTier, matchScore }) => {
      const actName = String(item['Nome da Atividade'] || item.Nome_da_Atividade || '').trim();
      const rawDur = Number(item['Duração sugerida'] ?? item.Duracao_sugerida) || 50;
      const detailedDesc = String(item['Objetivos da Atividade'] || item.Objetivos_da_Atividade || '');
      const mats = String(item.Materiais || 'Materiais manipuláveis investigativos de Descoberta');
      const assunto = String(item['Assunto Principal'] || item.assunto_principal || 'Ciência e Descoberta');
      const primaryCode = itemCompetencies[0] || 'D01';
      const primaryCompEntry = descobertaCompDict.get(primaryCode);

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

      const rawSteps: ExecutionStep[] = Array.isArray(item.execution_steps) && item.execution_steps.length > 0
        ? item.execution_steps
        : dedicatedMoments.map((m, idx) => {
            const norm = normalizeStepTitleToEtapa(m.title, idx + 1);
            return {
              stepNumber: idx + 1,
              title: norm.title,
              durationMinutes: norm.durationMinutes,
              instruction: m.text,
            };
          });
      const executionSteps: ExecutionStep[] =
        rawSteps.length > 0
          ? rawSteps
          : parseStructuredActivityObjectives(detailedDesc, { resumo: item.Resumo || item.resumo }).execution_steps;

      const cleanMoments = executionSteps.map((st) => ({
        title: st.title,
        text: st.instruction,
      }));

      const rawLinks = String(item.Links || item.links || '').trim();
      const mediaResources = Array.isArray(item.mediaResources) && item.mediaResources.length > 0
        ? item.mediaResources
        : extractMediaResources(rawLinks, detailedDesc, item.Resumo || item.resumo, mats);

      const cleanSummary = item.Resumo || item.resumo || detailedDesc || `Investigação interdisciplinar do tema ${assunto}.`;

      return {
        id: item.ID,
        ID: item.ID,
        Skil_ID: item.ID,
        skill_code: primaryCode,
        competency_code: primaryCode,
        Competencia: primaryCode,
        competency_name: primaryCompEntry?.name || assunto,
        competencies: itemCompetencies,
        reconciledCanonicalCompetencies: itemCompetencies,
        Descricao_da_competencia:
          primaryCompEntry?.description ||
          `Trilha Descoberta: Investigação científica e interdisciplinar em ${assunto}.`,
        Nome_da_Atividade: actName,
        name: actName,
        title: actName,
        activity_name: actName,
        Objetivo: detailedDesc,
        objetivo: detailedDesc,
        Objetivos_da_Atividade: detailedDesc,
        detailed_description: cleanSummary,
        description: cleanSummary,
        'Descrição da Atividade': cleanSummary,
        descricao_atividade: cleanSummary,
        momentos_detalhados: cleanMoments,
        execution_steps: executionSteps,
        mediaResources,
        media_resources: mediaResources,
        Links: rawLinks,
        links: rawLinks,
        Resumo: cleanSummary,
        resumo: cleanSummary,
        Preparação: item['Preparação'] || item.Preparacao || item.preparacao || 'Organizar a sala em ilhas colaborativas e separar os materiais de observação.',
        preparacao: item['Preparação'] || item.Preparacao || item.preparacao || 'Organizar a sala em ilhas colaborativas e separar os materiais de observação.',
        'Momento 1 da Atividade': executionSteps[0]?.instruction || m1Raw || 'Contextualização e Problematização (10 min).',
        momento_1_atividade: executionSteps[0]?.instruction || m1Raw || 'Contextualização e Problematização (10 min).',
        'Momento 2 da Atividade': executionSteps[1]?.instruction || m2Raw || 'Investigação Prática e Colaborativa (30 min).',
        momento_2_atividade: executionSteps[1]?.instruction || m2Raw || 'Investigação Prática e Colaborativa (30 min).',
        'Momento 3 da Atividade': executionSteps[2]?.instruction || m3Raw || 'Síntese e Compartilhamento (10 min).',
        momento_3_atividade: executionSteps[2]?.instruction || m3Raw || 'Síntese e Compartilhamento (10 min).',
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
        matchScore,
        matchTier,
        articulated_skills: itemCompetencies,
        articulated_competencies: itemCompetencies.map((code, idx) => {
          const compEntry = descobertaCompDict.get(code);
          return {
            code,
            name: compEntry?.name || `${code} - ${assunto}`,
            role: idx === 0 ? 'focal' : 'apoio',
            differentiation_note:
              idx === 0
                ? `Desafio investigativo interdisciplinar (${assunto})`
                : 'Competência articulada da trilha Descoberta',
          };
        }),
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
        skill_codes: targetCodesDescoberta,
        moment: momentParam,
        source_file: 'banco_atividades_descoberta.json',
      },
    });
  }

  // Inclui atividades personalizadas salvas no acervo da escola do professor
  const authUser = req.authUser;
  const schoolIdForCustom = authUser ? resolveUserSchoolId(authUser) : undefined;
  const customSchoolActivities = repo.getCustomActivities(schoolIdForCustom, track || undefined).map((ca) => {
    const normCode = normalizeSkillCode(ca.skill_code) || ca.skill_code;
    const canonCode = resolveExtendedToCanonical(normCode);
    const customSteps =
      Array.isArray(ca.execution_steps) && ca.execution_steps.length > 0
        ? ca.execution_steps
        : parseStructuredActivityObjectives(ca.description || '').execution_steps;
    return {
      id: ca.id,
      ID: ca.id,
      competencies: [normCode],
      reconciledCanonicalCompetencies: canonCode ? [canonCode] : [],
      rawCompetencies: [ca.skill_code],
      skillIds: [ca.id, ca.skill_code],
      'Skil ID': ca.skill_code,
      Competência: ca.skill_code,
      'Descrição da competência': ca.skill_name || ca.description,
      'Nome da Atividade': ca.title,
      'Objetivos da Atividade': ca.description,
      Resumo: ca.description,
      Materiais: ca.materials,
      'Duração sugerida': ca.duration_minutes,
      Links: ca.links || '',
      'Nível': ca.required_level,
      'Quantidade de alunos': ca.target_group_size,
      groupSize: normalizeStudentGroupSize(ca.target_group_size).primary,
      groupSizes: normalizeStudentGroupSize(ca.target_group_size).all,
      requiresPrintableSheet: !!ca.requires_printable_sheet,
      execution_steps: customSteps,
      mediaResources: ca.media_resources || [],
      Scaffolding: ca.scaffolding,
      Challenge: ca.challenge,
      track: ca.track,
      created_by_ai: ca.created_by_ai,
      is_custom_school_activity: true,
    };
  });

  const bank = [...customSchoolActivities, ...getTrackActivitiesLazy(track)];
  const { dict } = loadCompetencyDictionary();

  const skillCodesParam = queryParams.skill_codes || queryParams.skillCodes || '';
  const skilIdsParam = queryParams.skil_ids || queryParams.skilIds || '';
  const studentLevelsParam = queryParams.student_levels || queryParams.studentLevels || '';
  const classIdParam = String(queryParams.class_id || queryParams.classId || '').trim();
  const studentIdsParam = queryParams.student_ids || queryParams.studentIds || '';
  const parsedStudentIds: string[] = Array.isArray(studentIdsParam)
    ? studentIdsParam
    : String(studentIdsParam)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
  const studentCountParam =
    Number(queryParams.student_count || queryParams.studentCount) || parsedStudentIds.length || 0;

  // Identifica atividades já aplicadas recentemente na mesma turma para penalização leve no ranking
  const recentlyUsedInClass = new Set<string>();
  if (classIdParam) {
    const classPlans = repo.getLessonPlans().filter((p) => p.class_id === classIdParam);
    for (const plan of classPlans) {
      if (!plan.moments) continue;
      for (const m of [plan.moments.moment1, plan.moments.moment2, plan.moments.moment3, plan.moments.moment4]) {
        if (!m) continue;
        if (m.activity_id) recentlyUsedInClass.add(String(m.activity_id).trim().toLowerCase());
        if (m.activity_name) recentlyUsedInClass.add(String(m.activity_name).trim().toLowerCase());
      }
    }
  }

  const targetCodes: string[] = Array.isArray(skillCodesParam)
    ? skillCodesParam
    : String(skillCodesParam).split(',').map((s) => s.trim()).filter(Boolean);

  const exactTargetCodeSet = new Set(
    targetCodes.map((c) => normalizeSkillCode(c)).filter(Boolean)
  );
  const normalizedTargetCodes = Array.from(
    new Set(targetCodes.flatMap((c) => getReconciledSkillCodes(c)))
  );
  const reconciledTargetCodeSet = new Set(normalizedTargetCodes);

  const targetSkilIds: string[] = Array.isArray(skilIdsParam)
    ? skilIdsParam
    : String(skilIdsParam).split(',').map((s) => s.trim()).filter(Boolean);

  const targetLevels: string[] = Array.isArray(studentLevelsParam)
    ? studentLevelsParam
    : String(studentLevelsParam).split(',').map((s) => s.trim()).filter(Boolean);

  const levelOrder = [
    'Desbravador',
    'Mochileiro',
    'Navegador',
    'Mergulhador',
    'Alpinista',
    'Aviador',
    'Astronauta',
  ];

  const resolveActivityLevel = (item: any, cleanUpper: string): string => {
    const rawItemLvl = String(item['Nível'] || item.Nivel || '').trim().toUpperCase();
    const desc = String(item['Descrição da competência'] || item.Descricao_da_competencia || '').toUpperCase();
    let actLevel = 'Desbravador';
    if (rawItemLvl === 'G1' || (rawItemLvl.includes('G1') && !rawItemLvl.includes('G2'))) actLevel = 'Mochileiro';
    else if (rawItemLvl === 'G2' || rawItemLvl.includes('G2')) actLevel = 'Navegador';
    else if (rawItemLvl === 'GA' || rawItemLvl.includes('GA')) actLevel = 'Alpinista';
    else if (
      ['DESBRAVADOR', 'MOCHILEIRO', 'NAVEGADOR', 'MERGULHADOR', 'ALPINISTA', 'AVIADOR', 'ASTRONAUTA'].includes(
        rawItemLvl
      )
    ) {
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
    return actLevel;
  };

  /**
   * Calcula o `matchScore` (0..100) explícito para ordenação pedagógica do Momento 3:
   * (a) Aderência às competências ZDP_NEXT dos alunos selecionados (até 40 pts)
   * (b) Proximidade de nível ZDP (até 25 pts)
   * (c) Compatibilidade do agrupamento com o número de alunos selecionados (até 15 pts)
   * (d) Encaixe no tempo restante (até 20 pts)
   * (e) Penalização leve (-12 pts) para atividades já aplicadas recentemente na mesma turma
   */
  const computeActivityMatchScore = (
    item: any,
    itemCompetencies: string[],
    itemReconciledCanonical: string[],
    itemSkillIds: string[],
    itemId: string,
    actLevel: string,
    duration: number
  ): {
    score: number;
    matchesSkill: boolean;
    matchTier: 'exact' | 'semantic_reconciled' | 'extended_reconciled' | 'none';
    minLevelDistance: number;
  } => {
    // (a) Aderência a ZDP_NEXT em 3 camadas (0..40):
    // Camada 1: Match canônico exato (40 pts)
    // Camada 2: Equivalência semântica protegida (35 pts)
    // Camada 3: Reconciliação segura de código estendido (30 pts)
    const matchSkilId =
      targetSkilIds.length > 0 &&
      (itemSkillIds.some((sid) => targetSkilIds.includes(sid)) || targetSkilIds.includes(itemId));
    const hasExactCodeMatch =
      exactTargetCodeSet.size > 0 && itemCompetencies.some((c) => exactTargetCodeSet.has(c));
    const hasSemanticReconciledMatch =
      !hasExactCodeMatch &&
      reconciledTargetCodeSet.size > 0 &&
      itemCompetencies.some((c) => reconciledTargetCodeSet.has(c));
    const hasExtendedReconciledMatch =
      !hasExactCodeMatch &&
      !hasSemanticReconciledMatch &&
      reconciledTargetCodeSet.size > 0 &&
      itemReconciledCanonical.some(
        (canon) => exactTargetCodeSet.has(canon) || reconciledTargetCodeSet.has(canon)
      );

    const matchTier: 'exact' | 'semantic_reconciled' | 'extended_reconciled' | 'none' =
      hasExactCodeMatch || matchSkilId
        ? 'exact'
        : hasSemanticReconciledMatch
        ? 'semantic_reconciled'
        : hasExtendedReconciledMatch
        ? 'extended_reconciled'
        : 'none';

    const matchesSkill = matchTier !== 'none';
    const skillScore =
      normalizedTargetCodes.length === 0 && targetSkilIds.length === 0
        ? 30
        : matchTier === 'exact'
        ? 40
        : matchTier === 'semantic_reconciled'
        ? 35
        : matchTier === 'extended_reconciled'
        ? 30
        : 12;

    // (b) Proximidade de Nível ZDP (0..25)
    const actIdx = Math.max(0, levelOrder.indexOf(actLevel));
    let minLevelDistance = 0;
    if (targetLevels.length > 0) {
      const distances = targetLevels.map((tl) => {
        let cleanLvl = tl;
        if (tl.toUpperCase() === 'G1') cleanLvl = 'Mochileiro';
        else if (tl.toUpperCase() === 'G2') cleanLvl = 'Navegador';
        else if (tl.toUpperCase() === 'GA') cleanLvl = 'Alpinista';
        const tIdx = Math.max(0, levelOrder.indexOf(cleanLvl));
        return Math.abs(actIdx - tIdx);
      });
      minLevelDistance = Math.min(...distances);
    }
    const levelScore =
      targetLevels.length === 0
        ? 20
        : minLevelDistance === 0
        ? 25
        : minLevelDistance === 1
        ? 18
        : minLevelDistance === 2
        ? 10
        : 4;

    // (c) Compatibilidade do agrupamento com a quantidade de alunos selecionados (0..15)
    const groupNorm = item.groupSize
      ? { primary: item.groupSize, all: item.groupSizes || [item.groupSize] }
      : normalizeStudentGroupSize(item['Quantidade de alunos'] || item.Quantidade_de_alunos);
    let groupScore = 12;
    if (studentCountParam > 0) {
      const idealGroup =
        studentCountParam === 1
          ? 'INDIVIDUAL'
          : studentCountParam === 2
          ? 'DUPLA'
          : studentCountParam <= 6
          ? 'PEQUENOS_GRUPOS'
          : 'TURMA';
      if (groupNorm.all.includes(idealGroup as any)) {
        groupScore = 15;
      } else if (
        (idealGroup === 'TURMA' && groupNorm.all.includes('PEQUENOS_GRUPOS' as any)) ||
        (idealGroup === 'PEQUENOS_GRUPOS' && groupNorm.all.includes('DUPLA' as any))
      ) {
        groupScore = 11;
      } else {
        groupScore = 6;
      }
    }

    // (d) Encaixe no tempo restante (0..20)
    const diffTime = maxDuration - duration;
    const durationScore =
      diffTime < 0 ? 0 : diffTime <= 15 ? 20 : diffTime <= 30 ? 16 : 12;

    // (e) Penalização leve (-12) para atividades já aplicadas recentemente na mesma turma
    const actNameKey = String(item['Nome da Atividade'] || item.Nome_da_Atividade || '')
      .trim()
      .toLowerCase();
    const wasRecentlyUsed =
      (itemId && recentlyUsedInClass.has(itemId.toLowerCase())) ||
      (actNameKey && recentlyUsedInClass.has(actNameKey));
    const recentPenalty = wasRecentlyUsed ? 12 : 0;

    const rawTotal = skillScore + levelScore + groupScore + durationScore - recentPenalty;
    const score = Math.max(5, Math.min(100, Math.round(rawTotal)));

    return { score, matchesSkill, matchTier, minLevelDistance };
  };

  // Filtra por Trilha, Duração e Busca Textual, calculando matchScore para ordenação inteligente
  const candidatesWithScore: Array<{
    item: any;
    matchScore: number;
    matchesSkill: boolean;
    matchTier: 'exact' | 'semantic_reconciled' | 'extended_reconciled' | 'none';
    minLevelDistance: number;
  }> = [];

  for (const item of bank) {
    const rawCode = String(item['Competência'] || (item as any).Competencia || '').trim();
    const cleanUpper = rawCode.toUpperCase();
    const itemNormCode = normalizeSkillCode(cleanUpper);
    const itemCompetencies: string[] =
      Array.isArray(item.competencies) && item.competencies.length > 0
        ? item.competencies
        : itemNormCode
        ? [itemNormCode]
        : [];
    const itemReconciledCanonical: string[] =
      Array.isArray(item.reconciledCanonicalCompetencies) && item.reconciledCanonicalCompetencies.length > 0
        ? item.reconciledCanonicalCompetencies
        : Array.from(
            new Set(
              itemCompetencies
                .map((c) => resolveExtendedToCanonical(c))
                .filter((c): c is string => Boolean(c))
            )
          );
    const itemSkillIds: string[] =
      Array.isArray(item.skillIds) && item.skillIds.length > 0
        ? item.skillIds
        : [String(item['Skil ID'] || (item as any).Skil_ID || '').trim()].filter(Boolean);
    const itemId = String(item.ID || '').trim();

    // A. Trilha
    let itemTrack: KnowledgeTrack = (item.track as KnowledgeTrack) || 'Habilidades para a Vida';
    if (!item.track) {
      if (cleanUpper.startsWith('H')) itemTrack = 'Habilidades para a Vida';
      else if (cleanUpper.startsWith('L')) itemTrack = 'Leitura';
      else if (cleanUpper.startsWith('MA') || cleanUpper.startsWith('MB') || cleanUpper.startsWith('MC'))
        itemTrack = 'Matemática';
      else if (cleanUpper.startsWith('E')) itemTrack = 'Redação';
      else if (cleanUpper.startsWith('I')) itemTrack = 'Inglês';
      else if (cleanUpper.startsWith('D')) itemTrack = 'Descoberta';
    }

    if (track) {
      if (track === 'Linguagens' || track === 'Língua Portuguesa' || track === 'Português') {
        if ((itemTrack as string) !== 'Leitura' && (itemTrack as string) !== 'Redação') {
          continue;
        }
      } else if (itemTrack !== track) {
        continue;
      }
    }

    // Duração máxima
    const rawDur = Number(item['Duração sugerida'] ?? (item as any).Duracao_sugerida);
    const duration = !isNaN(rawDur) && rawDur > 0 ? rawDur : momentParam === 3 ? 35 : 15;
    if (duration > maxDuration) {
      continue;
    }

    // Busca textual opcional
    if (searchQuery) {
      const norm = (s?: any) =>
        String(s ?? '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim();
      const qWords = norm(searchQuery).split(/\s+/).filter(Boolean);
      const nameNorm = norm(item['Nome da Atividade'] || (item as any).Nome_da_Atividade || '');
      const matchesName = qWords.length > 0 && qWords.every((w) => nameNorm.includes(w));
      if (!matchesName) {
        const otherNorm = norm(
          String(item['Descrição da competência'] || '') +
            ' ' +
            String(item['Objetivos da Atividade'] || '') +
            ' ' +
            String(item.Resumo || '') +
            ' ' +
            itemCompetencies.join(' ')
        );
        if (!qWords.every((w) => otherNorm.includes(w))) {
          continue;
        }
      }
    }

    const actLevel = resolveActivityLevel(item, cleanUpper);
    const { score, matchesSkill, matchTier, minLevelDistance } = computeActivityMatchScore(
      item,
      itemCompetencies,
      itemReconciledCanonical,
      itemSkillIds,
      itemId,
      actLevel,
      duration
    );

    candidatesWithScore.push({
      item,
      matchScore: score,
      matchesSkill,
      matchTier,
      minLevelDistance,
    });
  }

  // Se não houver query textual e houver filtro de competências/nível, prioriza interseção canônica exata
  // com fallback imediato para códigos estendidos reconciliados (EXTENDED_CODE_TO_CANONICAL);
  // caso a interseção fique vazia (ex.: janela de tempo muito restrita), mantém os melhores da trilha.
  let strictCandidates = candidatesWithScore;
  if (!searchQuery && momentParam !== 1) {
    if (normalizedTargetCodes.length > 0 || targetSkilIds.length > 0) {
      const skillMatched = strictCandidates.filter((c) => c.matchesSkill);
      if (skillMatched.length > 0) {
        strictCandidates = skillMatched;
      }
    }
    if (targetLevels.length > 0) {
      const levelMatched = strictCandidates.filter((c) => c.minLevelDistance <= 1);
      if (levelMatched.length > 0) {
        strictCandidates = levelMatched;
      }
    }
  }

  const tierPriority: Record<'exact' | 'semantic_reconciled' | 'extended_reconciled' | 'none', number> = {
    exact: 3,
    semantic_reconciled: 2,
    extended_reconciled: 1,
    none: 0,
  };
  strictCandidates.sort((a, b) => {
    const tierDiff = tierPriority[b.matchTier] - tierPriority[a.matchTier];
    if (tierDiff !== 0) return tierDiff;
    return b.matchScore - a.matchScore;
  });

  const total = strictCandidates.length;
  const totalPages = Math.ceil(total / limit) || 1;
  const startIndex = (page - 1) * limit;
  const rawPageEntries = strictCandidates.slice(startIndex, startIndex + limit);

  // Normalização rica para entrega ao frontend (incluindo competencies[], reconciledCanonicalCompetencies[], execution_steps, mediaResources, matchScore)
  const items = rawPageEntries.map(({ item, matchScore, matchTier }) => {
    const rawCode = String(item['Competência'] || item.Competencia || '').trim();
    const cleanUpper = rawCode.toUpperCase();
    const primaryCode = normalizeSkillCode(cleanUpper) || rawCode;
    const competencies: string[] =
      Array.isArray(item.competencies) && item.competencies.length > 0
        ? item.competencies
        : primaryCode
        ? [primaryCode]
        : [];
    const desc = String(item['Descrição da competência'] || item.Descricao_da_competencia || '').trim();
    const skilId = String(item['Skil ID'] || item.Skil_ID || item.ID || '').trim();

    let itemTrack: KnowledgeTrack = (item.track as KnowledgeTrack) || 'Habilidades para a Vida';
    if (!item.track) {
      if (cleanUpper.startsWith('H')) itemTrack = 'Habilidades para a Vida';
      else if (cleanUpper.startsWith('L')) itemTrack = 'Leitura';
      else if (cleanUpper.startsWith('MA') || cleanUpper.startsWith('MB') || cleanUpper.startsWith('MC'))
        itemTrack = 'Matemática';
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

    const actLevel = resolveActivityLevel(item, cleanUpper);
    const rawDur = Number(item['Duração sugerida'] ?? item.Duracao_sugerida);
    const duration = !isNaN(rawDur) && rawDur > 0 ? rawDur : momentParam === 3 ? 35 : 15;

    const rawDescText = String(
      item['Objetivos da Atividade'] || item.Objetivos_da_Atividade || item.detailed_description || ''
    ).trim();

    const structuredParsed =
      item.parsedObjectives ||
      parseStructuredActivityObjectives(rawDescText, {
        resumo: item.Resumo || item.resumo,
        preparacao: item['Preparação prévia'] || item.Preparação || item.preparacao,
        objetivo: item.Objetivo || item.objetivo,
      });

    const realResumo = structuredParsed.summary;
    const realPrep = structuredParsed.preparation;
    const realObj = structuredParsed.objective || desc || primaryCode;
    const realDesc = structuredParsed.description || realResumo || realObj;
    const realMoments = structuredParsed.moments || [];
    const executionSteps: ExecutionStep[] =
      Array.isArray(item.execution_steps) && item.execution_steps.length > 0
        ? item.execution_steps
        : structuredParsed.execution_steps || [];

    const mats = String(
      item.Materiais || 'Fichas didáticas ATIVA, Materiais manipuláveis, Caderno de Registro / Portfólio'
    );
    const mascot =
      itemTrack === 'Habilidades para a Vida' ? 'Garu' : itemTrack === 'Matemática' ? 'Cléo' : 'Guima';
    const groupNorm = item.groupSize
      ? { primary: item.groupSize, all: item.groupSizes || [item.groupSize] }
      : normalizeStudentGroupSize(item['Quantidade de alunos'] || item.Quantidade_de_alunos);
    const requiresPrintable =
      typeof item.requiresPrintableSheet === 'boolean'
        ? item.requiresPrintableSheet
        : detectRequiresPrintableSheet(actName, rawDescText, mats);

    const rawLinkField = String(item.Links || item.links || item.Link || item.link || '').trim();
    const validLinkStr = isValidExternalLink(rawLinkField) ? rawLinkField : '';
    const mediaResources: MediaResourceItem[] =
      Array.isArray(item.mediaResources) && item.mediaResources.length > 0
        ? item.mediaResources
        : extractMediaResources(rawLinkField, rawDescText, mats);

    const reconciledCanonicalCompetencies: string[] =
      Array.isArray(item.reconciledCanonicalCompetencies) && item.reconciledCanonicalCompetencies.length > 0
        ? item.reconciledCanonicalCompetencies
        : Array.from(
            new Set(
              competencies
                .map((c) => resolveExtendedToCanonical(c))
                .filter((c): c is string => Boolean(c))
            )
          );

    return {
      id: item.ID,
      ID: item.ID,
      Skil_ID: skilId,
      skill_code: skilId,
      competency_code: primaryCode,
      Competencia: primaryCode,
      competency_name: primaryCode,
      competencies,
      reconciledCanonicalCompetencies,
      matchTier,
      Descricao_da_competencia: desc,
      Nome_da_Atividade: actName,
      name: actName,
      title: actName,
      activity_name: actName,
      Objetivo: realObj,
      objetivo: realObj,
      Objetivos_da_Atividade: realObj,
      detailed_description: realDesc,
      description: realDesc,
      Resumo: realResumo,
      resumo: realResumo,
      Preparação: realPrep,
      preparacao: realPrep,
      'Descrição da Atividade': realDesc,
      descricao_atividade: realDesc,
      momentos_detalhados: realMoments,
      execution_steps: executionSteps,
      mediaResources,
      media_resources: mediaResources,
      variations: structuredParsed.variations,
      parsedObjectives: structuredParsed,
      requiresPrintableSheet: requiresPrintable,
      groupSize: groupNorm.primary,
      groupSizes: groupNorm.all,
      'Momento 1 da Atividade':
        executionSteps[0]?.instruction ||
        realMoments[0]?.text ||
        item['Momento 1 da Atividade'] ||
        item.momento_1_atividade ||
        `Contextualização & Problematização com a mascote ${mascot}.`,
      momento_1_atividade:
        executionSteps[0]?.instruction ||
        realMoments[0]?.text ||
        item['Momento 1 da Atividade'] ||
        item.momento_1_atividade ||
        `Contextualização & Problematização com a mascote ${mascot}.`,
      'Momento 2 da Atividade':
        executionSteps[1]?.instruction ||
        realMoments[1]?.text ||
        item['Momento 2 da Atividade'] ||
        item.momento_2_atividade ||
        `Investigação Prática Colaborativa em duplas ou pequenos grupos com mediação para ${primaryCode}.`,
      momento_2_atividade:
        executionSteps[1]?.instruction ||
        realMoments[1]?.text ||
        item['Momento 2 da Atividade'] ||
        item.momento_2_atividade ||
        `Investigação Prática Colaborativa em duplas ou pequenos grupos com mediação para ${primaryCode}.`,
      'Momento 3 da Atividade':
        executionSteps[2]?.instruction ||
        realMoments[2]?.text ||
        item['Momento 3 da Atividade'] ||
        item.momento_3_atividade ||
        `Síntese Coletiva, Autoavaliação e Registro no Caderno de Portfólio.`,
      momento_3_atividade:
        executionSteps[2]?.instruction ||
        realMoments[2]?.text ||
        item['Momento 3 da Atividade'] ||
        item.momento_3_atividade ||
        `Síntese Coletiva, Autoavaliação e Registro no Caderno de Portfólio.`,
      Materiais: mats,
      materials: mats.split(',').map((s) => s.trim()),
      Duracao_sugerida: duration,
      suggested_duration_minutes: duration,
      duration_minutes: duration,
      Links: validLinkStr || (mediaResources[0]?.url ?? ''),
      links: validLinkStr || (mediaResources[0]?.url ?? ''),
      Nivel: actLevel,
      'Nível': actLevel,
      required_level: actLevel,
      raw_level: item['Nível'] || item.Nivel,
      Quantidade_de_alunos:
        item['Quantidade de alunos'] || item.Quantidade_de_alunos || 'Pequenos grupos de 3 a 4 alunos',
      target_group_size:
        item['Quantidade de alunos'] || item.Quantidade_de_alunos || 'Pequenos grupos de 3 a 4 alunos',
      Momento_alocado: momentParam as 1 | 2 | 3 | 4,
      Trilha: itemTrack,
      track: itemTrack,
      Scaffolding:
        structuredParsed.variations?.G1 ||
        item.Scaffolding ||
        `Oferecer apoio visual e tutoria mediada entre pares para ${primaryCode}.`,
      scaffolding:
        structuredParsed.variations?.G1 ||
        item.Scaffolding ||
        `Oferecer apoio visual e tutoria mediada entre pares para ${primaryCode}.`,
      Challenge:
        structuredParsed.variations?.GA ||
        structuredParsed.variations?.G2 ||
        item.Challenge ||
        `Desafio de investigação autônoma e novo contexto para ${primaryCode}.`,
      challenge:
        structuredParsed.variations?.GA ||
        structuredParsed.variations?.G2 ||
        item.Challenge ||
        `Desafio de investigação autônoma e novo contexto para ${primaryCode}.`,
      Mascote: mascot,
      created_by_ai: !!item.created_by_ai,
      is_custom_school_activity: !!item.is_custom_school_activity,
      matchScore,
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

  const customHit = repo
    .getCustomActivities()
    .find((ca) => String(ca.id || '').trim().toUpperCase() === cleanId.toUpperCase());
  if (customHit) {
    return {
      ID: customHit.id,
      id: customHit.id,
      Competência: customHit.skill_code,
      'Nome da Atividade': customHit.title,
      'Objetivos da Atividade': customHit.description,
      Materiais: customHit.materials,
      'Duração sugerida': customHit.duration_minutes || 35,
      Nível: customHit.required_level,
      track: customHit.track,
      execution_steps: customHit.execution_steps,
    };
  }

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
          'Parâmetro track inválido. Valores aceitos: Leitura, Escrita, Matemática, Inglês, Habilidades para a Vida ou Descoberta.',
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
  const {
    moment,
    track,
    skill_code,
    target_skills,
    class_id,
    student_levels,
    student_ids,
    students,
    remaining_time,
    custom_prompt,
    moment3_activity,
  } = req.body;
  const targetMoment = Number(moment) || 3;
  const targetTrack = (track as KnowledgeTrack) || 'Habilidades para a Vida';
  const normalizedTargetCode = normalizeSkillCode(String(skill_code || 'H1')) || 'H1';
  const targetDuration = Math.min(Number(remaining_time) || 30, targetMoment === 3 ? 35 : 15);
  const isMomento4 = targetMoment === 4;

  const allStudents = repo.getStudents();
  const scopedStudents = allStudents.filter((s) => scope.isGlobalAdmin || scope.allowedClassIds.has(s.class_id));

  // Filtra estritamente pelos alunos selecionados pelo professor (ou pelos alunos da turma informada em class_id),
  // nunca despejando todos os estudantes da escola inteira quando student_ids ou class_id forem informados.
  const requestedStudentIds: string[] = Array.isArray(student_ids)
    ? student_ids.map((id: any) => String(id).trim()).filter(Boolean)
    : typeof student_ids === 'string'
    ? student_ids.split(',').map((s: string) => s.trim()).filter(Boolean)
    : [];

  let rawStudentList: Student[] = [];
  if (Array.isArray(students) && students.length > 0) {
    rawStudentList = students;
  } else if (requestedStudentIds.length > 0) {
    const idSet = new Set(requestedStudentIds);
    rawStudentList = scopedStudents.filter((s) => idSet.has(s.id));
  } else if (class_id && typeof class_id === 'string' && class_id.trim()) {
    rawStudentList = scopedStudents.filter((s) => s.class_id === class_id.trim());
  }

  const { list } = getBankData();
  const trackOrderedSkills = list
    .filter((c) => c.track === targetTrack)
    .map((c) => c.code);

  const rawTargetSkills: string[] = Array.isArray(target_skills)
    ? target_skills.map((s: any) => String(s).trim()).filter(Boolean)
    : typeof target_skills === 'string'
    ? target_skills.split(',').map((s: string) => s.trim()).filter(Boolean)
    : [normalizedTargetCode];

  const safeAiPayload = anonymizeForAI({
    students: rawStudentList,
    targetSkills: rawTargetSkills.length > 0 ? rawTargetSkills : [normalizedTargetCode],
    competencyCodes: [normalizedTargetCode],
    trackOrderedSkills,
    track: targetTrack,
    customPrompt: typeof custom_prompt === 'string' ? custom_prompt : '',
    fallbackLevels: Array.isArray(student_levels) && student_levels.length > 0 ? student_levels : ['Mochileiro'],
    knownStudentNames: allStudents.map((s) => s.name),
  });

  const targetCode = safeAiPayload.competencyCodes[0] || normalizedTargetCode;
  const safeCustomPrompt = safeAiPayload.sanitizedCustomPrompt;
  const primaryZdpLevel = safeAiPayload.zdpLevels[0] || 'Mochileiro';
  const zdpNextSummary = safeAiPayload.zdpNextSkills.join(', ');
  const levelDistSummary = Object.entries(safeAiPayload.levelDistribution)
    .map(([lvl, cnt]) => `${lvl}: ${cnt} aluno(s)`)
    .join(', ');

  const m3Name =
    moment3_activity?.name ||
    moment3_activity?.activity_name ||
    moment3_activity?.Nome_da_Atividade ||
    'Oficina Prática de Investigação';
  const m3Track = moment3_activity?.track || targetTrack;
  const m3Subject = moment3_activity?.['Assunto Principal'] || moment3_activity?.subject || '';
  const m3Desc = moment3_activity?.description || moment3_activity?.Objetivos_da_Atividade || '';
  const m3Code = normalizeSkillCode(String(moment3_activity?.skill_code || targetCode)) || targetCode;

  const compInfo = list.find((c) => c.code === targetCode || c.normalizedCode === targetCode);
  const compDesc = compInfo ? compInfo.description : `Competência curricular ${targetCode} da trilha ${targetTrack}`;

  let generatedActivity: any = null;
  let usedFallback = false;
  let fallbackReason = '';

  try {
    if (process.env.GEMINI_API_KEY) {
      let prompt = '';
      if (isMomento4) {
        prompt = `Você é um especialista sênior em pedagogia histórico-cultural de Lev Vygotsky, metacognição, metodologias ativas e avaliação formativa com Portfólio do Aluno.
Crie UMA ÚNICA atividade estruturada e completa de REVISÃO E SISTEMATIZAÇÃO (Momento 4 da aula ATIVA).
Esta atividade DEVE ANALISAR COMPLETAMENTE a atividade selecionada no Momento 3 e gerar uma Atividade de Revisão e Sistematização contextualizada exatamente para o perfil ZDP dos alunos selecionados.

DADOS DA ATIVIDADE DO MOMENTO 3 E PERFIL ZDP DOS ALUNOS SELECIONADOS (ANONIMIZADOS - LGPD Art. 14):
- Nome da Atividade do Momento 3: "${m3Name}"
- Trilha: ${m3Track} ${m3Subject ? `(Tema: ${m3Subject})` : ''}
- Competência Principal Trabalhada no Momento 3: ${m3Code}
- Competências na ZDP (Próximo Passo N+1 do Grupo): ${zdpNextSummary}
- Competências Já Dominadas pelo Grupo (Base Real): ${
          safeAiPayload.masteredSkillsAggregated.slice(0, 12).join(', ') || 'Em sondagem inicial'
        }
- Conteúdo / Objetivos / O que foi investigado no Momento 3: ${m3Desc}
- Duração do Momento 4: ${targetDuration} minutos
- Distribuição Anônima de Níveis ZDP do Grupo: ${levelDistSummary}
- Faixa Etária Aproximada: ${safeAiPayload.ageRangeLabel}
- Quantidade Exata de Alunos Selecionados: ${safeAiPayload.studentCount}
${safeCustomPrompt ? `- Diretrizes adicionais do professor: ${safeCustomPrompt}` : ''}

DIRETRIZES PEDAGÓGICAS OBRIGATÓRIAS PARA ESTE MOMENTO 4:
1. Conectar diretamente e citar os conceitos, procedimentos e conclusões específicas vivenciadas em "${m3Name}".
2. Estruturar o passo a passo interno da revisão em 3 Etapas claras (Etapa 1: Retomada Ativa, Etapa 2: Dinâmica de Fixação e Checagem de Evidências ZDP, Etapa 3: Sistematização e Registro no Portfólio do Aluno).
3. Incluir perguntas-chave e critérios concretos de verificação de evidências para o check-in formativo das competências ${zdpNextSummary}.

Retorne ESTRITAMENTE um objeto JSON válido com os seguintes campos:
{
  "Nome_da_Atividade": "Nome criativo e pedagógico da revisão contextualizada para ${m3Name}",
  "Resumo": "Resumo pedagógico conciso (2 a 3 frases) conectando os conceitos de ${m3Name} à verificação das competências ${zdpNextSummary}.",
  "Preparacao": "Instruções prévias para o professor organizar o espaço e os portfólios dos ${safeAiPayload.studentCount} alunos.",
  "Objetivo": "Objetivo pedagógico claro da revisão, fixação de conteúdo e verificação formativa na ZDP.",
  "Etapa_1_da_Atividade": "Etapa 1 — Retomada Ativa (3 a 5 min): Como o professor inicia a roda de conversa ou questionamento disparador relembrando o que foi feito em ${m3Name}.",
  "Etapa_2_da_Atividade": "Etapa 2 — Dinâmica de Fixação e Evidências ZDP (6 a 10 min): Como os alunos realizam o quiz em pares, 'escrever para o outro responder' ou mapa mental calibrado para os níveis ${safeAiPayload.zdpLevels.join(', ')}.",
  "Etapa_3_da_Atividade": "Etapa 3 — Sistematização & Registro no Portfólio (4 a 6 min): Passo a passo de como o aluno produz o registro autoral e como o professor verifica o domínio de ${zdpNextSummary}.",
  "Materiais": "Caderno de Portfólio do Aluno, fichas de registro, post-its, canetas coloridas, lousa",
  "Duracao_sugerida": ${targetDuration},
  "Quantidade_de_alunos": "${
    safeAiPayload.studentCount <= 2
      ? 'Dupla produtiva ZDP'
      : safeAiPayload.studentCount <= 6
      ? `Pequeno grupo ZDP (${safeAiPayload.studentCount} alunos)`
      : `Turma (${safeAiPayload.studentCount} alunos) com partilha em duplas`
  }",
  "Scaffolding": "Orientações de mediação ZDP para apoiar alunos que apresentaram dúvidas na atividade ${m3Name}",
  "Challenge": "Desafio metacognitivo para alunos que já demonstraram domínio das competências ${zdpNextSummary}"
}`;
      } else {
        prompt = `Você é um especialista em pedagogia histórico-cultural de Lev Vygotsky, BNCC e ODS 4 da ONU.
Crie UMA atividade educacional inédita para a plataforma ATIVA calibrada especificamente para a Zona de Desenvolvimento Proximal (N+1) dos alunos selecionados.

DADOS DE ENTRADA DO GRUPO SELECIONADO (ANONIMIZADOS - LGPD Art. 14):
- Momento da Aula: Momento ${targetMoment} (${
          targetMoment === 1
            ? 'Acolhimento e Engajamento'
            : targetMoment === 2
            ? 'Habilidades para a Vida'
            : 'Laboratório Principal da Trilha'
        })
- Trilha: ${safeAiPayload.track}
- Competência Focal Alvo: ${targetCode} (${compDesc})
- Competências na ZDP (Próximo Passo N+1 do Grupo): ${zdpNextSummary}
- Competências Já Dominadas pelo Grupo (Base Real): ${
          safeAiPayload.masteredSkillsAggregated.slice(0, 12).join(', ') || 'Em sondagem inicial'
        }
- Duração Restante / Sugerida: ${targetDuration} minutos (não exceder!)
- Distribuição Anônima de Níveis ZDP do Grupo: ${levelDistSummary}
- Faixa Etária Aproximada: ${safeAiPayload.ageRangeLabel}
- Quantidade Exata de Alunos Selecionados: ${safeAiPayload.studentCount}
${safeCustomPrompt ? `- Instruções adicionais do professor: ${safeCustomPrompt}` : ''}

Retorne ESTRITAMENTE um objeto JSON válido com os campos (use a terminologia "Etapa 1", "Etapa 2", "Etapa 3" para as etapas internas da atividade):
{
  "Nome_da_Atividade": "Nome criativo, claro e instigante",
  "Resumo": "Resumo pedagógico limpo da atividade (sem repetir o passo a passo das etapas)",
  "Preparacao": "Preparação prática antes da atividade",
  "Objetivo": "Objetivo pedagógico direto focado no avanço N+1 para ${zdpNextSummary}",
  "Etapa_1_da_Atividade": "Etapa 1 — Contextualização e Disparador (instrução clara de execução)",
  "Etapa_2_da_Atividade": "Etapa 2 — Investigação Prática e Colaborativa (instrução clara de execução)",
  "Etapa_3_da_Atividade": "Etapa 3 — Síntese e Verificação Formativa (instrução clara de execução)",
  "Materiais": "Lista de materiais concretos separados por vírgula",
  "Duracao_sugerida": ${targetDuration},
  "Quantidade_de_alunos": "${
    safeAiPayload.studentCount === 1
      ? 'Individual com mediação docente'
      : safeAiPayload.studentCount === 2
      ? 'Dupla produtiva ZDP'
      : safeAiPayload.studentCount <= 6
      ? `Pequeno grupo produtivo (${safeAiPayload.studentCount} alunos)`
      : 'Pequenos grupos ou duplas produtivas'
  }",
  "Scaffolding": "Dica concreta de andaime (scaffolding) para os alunos em transição para ${targetCode}",
  "Challenge": "Dica concreta de expansão para os alunos que consolidarem ${targetCode} rapidamente"
}`;
      }

      const aiResponse = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          temperature: 0.7,
          responseMimeType: 'application/json',
        },
      });

      if (aiResponse.text) {
        generatedActivity = JSON.parse(aiResponse.text);
      } else {
        usedFallback = true;
        fallbackReason = 'Resposta vazia retornada pelo modelo Gemini 2.5 Flash';
      }
    } else {
      usedFallback = true;
      fallbackReason = 'GEMINI_API_KEY não configurada no ambiente do servidor';
    }
  } catch (err: any) {
    console.warn('[Gemini AI /api/activities/generate-ai] Falha ao gerar via API, aplicando fallback explícito:', err);
    usedFallback = true;
    fallbackReason = err?.message || 'Falha na chamada ao modelo Gemini 2.5 Flash';
  }

  const isCreatedByAi = !usedFallback && !!generatedActivity;
  const actId = isCreatedByAi ? `ACT-AI-${Date.now()}` : `ACT-LOCAL-${Date.now()}`;
  const matsStr =
    generatedActivity?.Materiais ||
    (isMomento4
      ? 'Caderno de Portfólio, Post-its, Lápis grafite, Lousa da sala'
      : 'Cartões didáticos visuais ATIVA, Fichas de registro autoral, Materiais manipuláveis');
  let mascot = 'Garu';
  if (targetTrack === 'Matemática') mascot = 'Cléo';
  else if (targetTrack === 'Leitura') mascot = 'Guima';
  else if (targetTrack === 'Redação') mascot = 'Ayla';
  else if (targetTrack === 'Inglês') mascot = 'Leo';
  else if (targetTrack === 'Descoberta') mascot = 'Milo';

  const defaultActName = isMomento4
    ? `Roda de Síntese, Quiz entre Pares & Portfólio: Revisando "${m3Name}"`
    : `Oficina Estruturada ZDP: ${targetCode} (${isCreatedByAi ? 'Criada por IA' : 'Modelo Local'})`;
  const defaultResumo = isMomento4
    ? `Revisão e sistematização da atividade "${m3Name}" alinhada às competências ZDP (${zdpNextSummary}) para ${safeAiPayload.studentCount} aluno(s) nos níveis ${safeAiPayload.zdpLevels.join(', ')}.`
    : `Atividade prática estruturada para o Momento ${targetMoment} focada no avanço ZDP (N+1) da competência ${targetCode}: ${compDesc}.`;
  const defaultPrep = isMomento4
    ? `Disponibilizar os Cadernos e Fichas de Portfólio do Aluno para os ${safeAiPayload.studentCount} estudantes; organizar a roda de síntese e o espaço no quadro para consolidar "${m3Name}".`
    : 'Organizar os estudantes em agrupamento produtivo ZDP, apresentar a pergunta disparadora e distribuir os materiais manipuláveis.';
  const defaultStep1 = isMomento4
    ? `O professor reúne o grupo (${safeAiPayload.studentCount} aluno(s)) e lança duas perguntas disparadoras resgatando as descobertas práticas feitas durante "${m3Name}".`
    : `A mascote ${mascot} apresenta o desafio disparador conectando a competência ${targetCode} (${compDesc}) ao repertório já dominado pelo grupo.`;
  const defaultStep2 = isMomento4
    ? `Em duplas produtivas, cada estudante formula uma pergunta-chave ou mini-desafio sobre "${m3Name}" para o colega resolver e explicar o raciocínio (checagem de evidência para ${zdpNextSummary}).`
    : `Os estudantes realizam a investigação prática em agrupamento produtivo (${levelDistSummary}) manipulando os recursos concretos com mediação ativa do professor.`;
  const defaultStep3 = isMomento4
    ? `O professor consolida os conceitos centrais na lousa e realiza o check-in formativo individual, registrando as evidências no Portfólio do Aluno.`
    : `Cada estudante registra sua síntese autoral e o professor valida as evidências de avanço na competência ${targetCode}.`;

  const finalName = generatedActivity?.Nome_da_Atividade || defaultActName;
  const finalResumo = generatedActivity?.Resumo || generatedActivity?.resumo || defaultResumo;
  const finalPrep =
    generatedActivity?.Preparacao || generatedActivity?.Preparação || generatedActivity?.preparacao || defaultPrep;
  const finalObj =
    generatedActivity?.Objetivo || generatedActivity?.objetivo || generatedActivity?.Objetivos_da_Atividade || finalResumo;

  const rawStep1 =
    generatedActivity?.Etapa_1_da_Atividade ||
    generatedActivity?.Momento_1_da_Atividade ||
    generatedActivity?.['Momento 1 da Atividade'] ||
    generatedActivity?.momento_1_atividade ||
    defaultStep1;
  const rawStep2 =
    generatedActivity?.Etapa_2_da_Atividade ||
    generatedActivity?.Momento_2_da_Atividade ||
    generatedActivity?.['Momento 2 da Atividade'] ||
    generatedActivity?.momento_2_atividade ||
    defaultStep2;
  const rawStep3 =
    generatedActivity?.Etapa_3_da_Atividade ||
    generatedActivity?.Momento_3_da_Atividade ||
    generatedActivity?.['Momento 3 da Atividade'] ||
    generatedActivity?.momento_3_atividade ||
    defaultStep3;

  const cleanStepInstruction = (text: string) =>
    String(text || '')
      .replace(/^(?:Etapa\s+\d+|(?:Primeir[oa]|Segund[oa]|Terceir[oa]|\d+[ºo°ªa])\s+(?:momento|etapa))[^:—\-–]*[:—\-–]\s*/i, '')
      .trim();

  const executionSteps: ExecutionStep[] = [
    {
      stepNumber: 1,
      title: isMomento4 ? 'Etapa 1 — Retomada Ativa' : 'Etapa 1 — Contextualização e Disparador',
      durationMinutes: Math.max(3, Math.round(targetDuration * 0.25)),
      instruction: cleanStepInstruction(rawStep1) || defaultStep1,
    },
    {
      stepNumber: 2,
      title: isMomento4 ? 'Etapa 2 — Dinâmica de Fixação e Evidências ZDP' : 'Etapa 2 — Investigação Prática e Colaborativa',
      durationMinutes: Math.max(5, Math.round(targetDuration * 0.5)),
      instruction: cleanStepInstruction(rawStep2) || defaultStep2,
    },
    {
      stepNumber: 3,
      title: isMomento4 ? 'Etapa 3 — Sistematização e Registro no Portfólio' : 'Etapa 3 — Síntese e Verificação Formativa',
      durationMinutes: Math.max(3, targetDuration - Math.round(targetDuration * 0.75)),
      instruction: cleanStepInstruction(rawStep3) || defaultStep3,
    },
  ];

  // Garante que description receba apenas o resumo/objetivo limpo, sem duplicar as etapas
  const cleanDescription = finalResumo || finalObj;

  const finalRegistroPortfolio = isMomento4
    ? generatedActivity?.Registro_no_Portfolio ||
      generatedActivity?.registro_portfolio ||
      `Registro e Avaliação no Portfólio do Aluno: Cada estudante elabora sua síntese autoral e arquiva a produção no seu caderno/pasta individual de Portfólio. O professor verifica o domínio de ${zdpNextSummary}.`
    : '';

  const finalMats = isMomento4
    ? generatedActivity?.Materiais ||
      'Caderno de Portfólio do Aluno, fichas de registro autoral, cartões de perguntas para dinâmica "escrever para o outro responder", post-its coloridos, canetas/lápis, lousa da sala'
    : matsStr;

  const mediaResources = extractMediaResources(cleanDescription, finalMats);

  const responseItem = {
    ID: actId,
    id: actId,
    'Skil ID': isMomento4 ? m3Code : targetCode,
    Skil_ID: isMomento4 ? m3Code : targetCode,
    skill_code: isMomento4 ? m3Code : targetCode,
    Competência: isMomento4 ? m3Code : targetCode,
    Competencia: isMomento4 ? m3Code : targetCode,
    competency_code: isMomento4 ? m3Code : targetCode,
    competencies: safeAiPayload.zdpNextSkills,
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
    detailed_description: cleanDescription,
    description: cleanDescription,
    'Descrição da Atividade': cleanDescription,
    descricao_atividade: cleanDescription,
    Resumo: finalResumo,
    resumo: finalResumo,
    Preparação: finalPrep,
    preparacao: finalPrep,
    'Preparação prévia': finalPrep,
    'Momento 1 da Atividade': executionSteps[0].instruction,
    momento_1_atividade: executionSteps[0].instruction,
    'Momento 2 da Atividade': executionSteps[1].instruction,
    momento_2_atividade: executionSteps[1].instruction,
    'Momento 3 da Atividade': executionSteps[2].instruction,
    momento_3_atividade: executionSteps[2].instruction,
    execution_steps: executionSteps,
    momentos_detalhados: executionSteps.map((st) => ({
      title: st.title,
      text: st.instruction,
    })),
    mediaResources,
    media_resources: mediaResources,
    Materiais: finalMats,
    materials: finalMats.split(',').map((s: string) => s.trim()),
    registro_portfolio: finalRegistroPortfolio,
    Registro_no_Portfolio: finalRegistroPortfolio,
    'Duração sugerida': targetDuration,
    Duracao_sugerida: targetDuration,
    suggested_duration_minutes: targetDuration,
    duration_minutes: targetDuration,
    'Quantidade de alunos':
      generatedActivity?.Quantidade_de_alunos ||
      (safeAiPayload.studentCount <= 2
        ? 'Dupla produtiva ZDP'
        : `Agrupamento produtivo (${safeAiPayload.studentCount} alunos)`),
    Quantidade_de_alunos:
      generatedActivity?.Quantidade_de_alunos ||
      (safeAiPayload.studentCount <= 2
        ? 'Dupla produtiva ZDP'
        : `Agrupamento produtivo (${safeAiPayload.studentCount} alunos)`),
    target_group_size:
      generatedActivity?.Quantidade_de_alunos ||
      (safeAiPayload.studentCount <= 2
        ? 'Dupla produtiva ZDP'
        : `Agrupamento produtivo (${safeAiPayload.studentCount} alunos)`),
    Momento_alocado: targetMoment,
    Trilha: targetTrack,
    track: targetTrack,
    Nivel: primaryZdpLevel,
    'Nível': primaryZdpLevel,
    required_level: primaryZdpLevel,
    Links: '',
    links: '',
    Scaffolding:
      generatedActivity?.Scaffolding || `Pistas visuais estruturadas e tutoria entre pares baseadas em ${m3Name}.`,
    scaffolding:
      generatedActivity?.Scaffolding || `Pistas visuais estruturadas e tutoria entre pares baseadas em ${m3Name}.`,
    Challenge:
      generatedActivity?.Challenge || `Extensão cognitiva e formulação de novo problema correlato a ${m3Name}.`,
    challenge:
      generatedActivity?.Challenge || `Extensão cognitiva e formulação de novo problema correlato a ${m3Name}.`,
    Mascote: mascot,
    created_by_ai: isCreatedByAi,
    usedFallback,
    fallbackReason: usedFallback ? fallbackReason : undefined,
    zdp_context: {
      selected_student_count: safeAiPayload.studentCount,
      level_distribution: safeAiPayload.levelDistribution,
      zdp_next_skills: safeAiPayload.zdpNextSkills,
    },
    articulated_skills: safeAiPayload.zdpNextSkills,
    articulated_competencies: safeAiPayload.zdpNextSkills.map((code, idx) => ({
      code,
      name: isMomento4 && idx === 0 ? `Revisão de ${m3Name}` : `${code}`,
      role: idx === 0 ? 'focal' : 'apoio',
      differentiation_note: isMomento4
        ? 'Revisão, memorização e registro autoral vinculado ao Momento 3'
        : 'Competência ZDP (N+1) dos alunos selecionados',
    })),
  };

  res.json(responseItem);
});

// GET /api/activities/custom - Lista atividades salvas no acervo da escola
app.get('/api/activities/custom', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const track = typeof req.query.track === 'string' ? req.query.track.trim() : undefined;
  const items = repo.getCustomActivities(scope.isGlobalAdmin ? '*' : scope.schoolId, track);
  res.json({ items, total: items.length });
});

// POST /api/activities/custom - Salva uma atividade (criada com IA ou autoral) no acervo da escola
app.post(
  '/api/activities/custom',
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req: Request, res: Response) => {
    const parsed = CustomActivityWriteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Dados inválidos para salvar atividade no acervo da escola.',
        details: parsed.error.issues,
      });
    }

    const user = req.authUser!;
    const scope = req.schoolScope!;
    const data = parsed.data;
    const schoolId = scope.isGlobalAdmin ? resolveUserSchoolId(user) : scope.schoolId;

    const materialsStr = Array.isArray(data.materials)
      ? data.materials.join(', ')
      : String(data.materials || '');

    const executionSteps: ExecutionStep[] =
      Array.isArray(data.execution_steps) && data.execution_steps.length > 0
        ? data.execution_steps
        : Array.isArray(data.step_by_step) && data.step_by_step.length > 0
        ? data.step_by_step.map((stepText, idx) => {
            const norm = normalizeStepTitleToEtapa(`Etapa ${idx + 1}`, idx + 1);
            return {
              stepNumber: idx + 1,
              title: norm.title,
              instruction: String(stepText).replace(/^Etapa\s+\d+\s*[:—\-–]?\s*/i, '').trim(),
            };
          })
        : [
            {
              stepNumber: 1,
              title: 'Etapa 1 — Desenvolvimento Prático',
              instruction: data.description || data.title,
            },
          ];

    const mediaResources: MediaResourceItem[] =
      Array.isArray(data.media_resources) && data.media_resources.length > 0
        ? data.media_resources
        : extractMediaResources(data.links, data.description, materialsStr);

    const record: CustomActivityRecord = {
      id: data.id || `ACT-SCHOOL-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      school_id: schoolId,
      created_by_user_id: user.id,
      created_by_name: user.name,
      created_at: new Date().toISOString(),
      track: data.track,
      skill_code: data.skill_code,
      skill_name: data.skill_name || data.skill_code,
      title: data.title,
      description: data.description || data.title,
      materials: materialsStr,
      duration_minutes: data.duration_minutes,
      required_level: data.required_level,
      target_group_size: data.target_group_size,
      execution_steps: executionSteps,
      scaffolding: data.scaffolding,
      challenge: data.challenge,
      links: data.links || (mediaResources[0]?.url ?? ''),
      media_resources: mediaResources,
      requires_printable_sheet:
        typeof data.requires_printable_sheet === 'boolean'
          ? data.requires_printable_sheet
          : detectRequiresPrintableSheet(data.title, data.description, materialsStr),
      created_by_ai: data.created_by_ai,
    };

    const saved = repo.saveCustomActivity(record);

    repo.appendAuditLog({
      actor_user_id: user.id,
      actor_role: user.role,
      actor_email: user.email,
      school_id: schoolId,
      action: 'CUSTOM_ACTIVITY_SAVED',
      resource_type: 'custom_activity',
      resource_id: saved.id,
      ip_address: req.ip,
      metadata: {
        track: saved.track,
        skill_code: saved.skill_code,
        created_by_ai: saved.created_by_ai,
      },
    });

    return res.status(201).json(saved);
  }
);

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

  // LGPD Art. 14: perfil ALUNO recebe apenas aulas da própria turma/próprio alvo, sem dados de colegas
  if (isStudentActorRole(req.authUser)) {
    const ownStudentId = String(req.authUser?.studentId || '').trim();
    const ownStudent = ownStudentId ? repo.findStudentById(ownStudentId) : undefined;
    plans = plans
      .filter((p) => {
        if (ownStudent && p.class_id !== ownStudent.class_id) return false;
        if (!Array.isArray(p.target_student_ids) || p.target_student_ids.length === 0) return true;
        return ownStudentId ? p.target_student_ids.includes(ownStudentId) : false;
      })
      .map((p) => ({
        ...p,
        target_student_ids:
          ownStudentId && Array.isArray(p.target_student_ids) && p.target_student_ids.includes(ownStudentId)
            ? [ownStudentId]
            : [],
        target_student_names:
          ownStudent && Array.isArray(p.target_student_ids) && p.target_student_ids.includes(ownStudent.id)
            ? [ownStudent.name]
            : [],
        checkins: Array.isArray(p.checkins)
          ? p.checkins
              .filter(
                (c) =>
                  ownStudentId &&
                  ((Array.isArray(c.present_student_ids) && c.present_student_ids.includes(ownStudentId)) ||
                    Boolean(c.mastered_by_student?.[ownStudentId]?.length))
              )
              .map((c) => ({
                ...c,
                present_student_ids:
                  Array.isArray(c.present_student_ids) && c.present_student_ids.includes(ownStudentId)
                    ? [ownStudentId]
                    : [],
                mastered_by_student: c.mastered_by_student?.[ownStudentId]
                  ? { [ownStudentId]: c.mastered_by_student[ownStudentId] }
                  : {},
              }))
          : [],
      }));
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

    repo.saveCheckin(checkinRecord);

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

    let fallbackReason = '';
    if (process.env.GEMINI_API_KEY) {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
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
          step_by_step: parsed.step_by_step || ['Etapa 1 — Apresentação da proposta', 'Etapa 2 — Prática em pares', 'Etapa 3 — Fechamento'],
          scaffolding: parsed.scaffolding || 'Pistas visuais e mediação individualizada.',
          challenge: parsed.challenge || 'Formulação de novos problemas e tutoria.',
          mascot: targetComp.track === 'Matemática' ? 'Cléo' : targetComp.track === 'Habilidades para a Vida' ? 'Garu' : 'Guima',
          created_by_ai: true,
          usedFallback: false,
        };

        return res.json(activityResult);
      } catch (aiErr: any) {
        console.warn('[Gemini AI /api/planner/generate-moment-activity] Falha na chamada ao Gemini, aplicando fallback explícito:', aiErr);
        fallbackReason = aiErr?.message || 'Falha na chamada ao modelo Gemini 2.5 Flash';
      }
    } else {
      fallbackReason = 'GEMINI_API_KEY não configurada no ambiente do servidor';
    }

    // Fallback estruturado explícito (nunca finge que foi criado por IA)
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
        'Etapa 1 — Apresentação do desafio com o mascote mediador.',
        'Etapa 2 — Investigação em pares com material manipulativo.',
        'Etapa 3 — Validação da solução e registro coletivo.',
      ],
      scaffolding: 'Reduzir a complexidade inicial e fornecer apoio com pistas visuais escalonadas.',
      challenge: 'Desafiar a criar uma variação do problema para a dupla vizinha resolver.',
      mascot: targetComp.track === 'Matemática' ? 'Cléo' : targetComp.track === 'Habilidades para a Vida' ? 'Garu' : 'Guima',
      created_by_ai: false,
      usedFallback: true,
      fallbackReason,
    };
    return res.json(fallbackResult);
  } catch (err: any) {
    console.error('Erro ao gerar atividade por momento:', err);
    res.status(500).json({ error: 'Erro ao gerar atividade.', details: err.message });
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

  const { assessment_id, student_id, track, starting_level, check_only } = req.body;
  const targetStudent = repo.findStudentById(String(student_id || ''));
  if (targetStudent && !scope.isGlobalAdmin && !scope.allowedClassIds.has(targetStudent.class_id)) {
    return res.status(403).json({
      error: 'Acesso negado (403 Forbidden): este estudante não pertence ao seu escopo de escola ou turma.',
    });
  }

  const targetTrack = track || 'Leitura';
  if (!isMapaEvaluatedTrack(targetTrack)) {
    return res.status(400).json({
      error: `A trilha "${targetTrack}" não participa da prova adaptativa de múltipla escolha do MAPA. Utilize Leitura, Matemática, Redação ou Inglês.`,
    });
  }

  // Strict Date Restriction: Enforce scheduled date for students
  const matchedAssessment = assessment_id ? repo.findAssessmentById(String(assessment_id)) : undefined;
  if (matchedAssessment && !scope.isGlobalAdmin && matchedAssessment.class_id && !scope.allowedClassIds.has(matchedAssessment.class_id)) {
    return res.status(403).json({
      error: 'Acesso negado (403 Forbidden): esta avaliação MAPA não pertence à sua turma ou escola.',
    });
  }

  const todayStr = new Date().toISOString().split('T')[0];
  const userRole = String(currentUser.role || '').trim().toUpperCase();
  const isEducatorOrAdmin = userRole !== 'ALUNO' && userRole !== 'STUDENT';
  const isStudentAttempt =
    userRole === 'ALUNO' || userRole === 'STUDENT' || req.body.isStudentAttempt;

  if (matchedAssessment && isStudentAttempt) {
    if (targetStudent && isAssessmentCompletedForStudent(matchedAssessment, targetStudent.id)) {
      return res.status(403).json({
        error:
          'Esta trilha do MAPA já foi concluída por você e está bloqueada para nova realização. Consulte seu resultado no painel.',
        alreadyCompleted: true,
      });
    }
    if (matchedAssessment.scheduled_date && matchedAssessment.scheduled_date !== todayStr) {
      return res.status(403).json({
        error: `Este MAPA foi programado para a data determinada ${matchedAssessment.scheduled_date}. O acesso para realizar a avaliação está disponível apenas nesta data.`,
        isDateRestricted: true,
        scheduled_date: matchedAssessment.scheduled_date,
      });
    }
    if (!check_only) {
      const nextStudentStatuses: Record<string, 'completed' | 'in_progress'> = {
        ...(matchedAssessment.student_statuses || {}),
      };
      if (targetStudent && nextStudentStatuses[targetStudent.id] !== 'completed') {
        nextStudentStatuses[targetStudent.id] = 'in_progress';
      }
      if (matchedAssessment.status === 'Agendado' || targetStudent) {
        repo.saveAssessment({
          ...matchedAssessment,
          status: matchedAssessment.status === 'Agendado' ? 'Em Andamento' : matchedAssessment.status,
          student_statuses: nextStudentStatuses,
        });
      }
    }
  }

  // Valida starting_level opcional (aceito apenas para educadores/admins)
  const validLevels = new Set<StudentLevel>([
    'Desbravador',
    'Mochileiro',
    'Navegador',
    'Mergulhador',
    'Alpinista',
    'Aviador',
    'Astronauta',
  ]);
  let validatedStartingLevel: StudentLevel | undefined;
  if (typeof starting_level === 'string' && starting_level.trim().length > 0) {
    const trimmedLevel = starting_level.trim() as StudentLevel;
    if (!validLevels.has(trimmedLevel)) {
      return res.status(400).json({
        error: `Nível inicial inválido: "${starting_level}". Utilize um dos 7 níveis da Matriz ATIVA (Desbravador a Astronauta).`,
      });
    }
    if (isEducatorOrAdmin) {
      validatedStartingLevel = trimmedLevel;
    }
  }

  // Garante cache em memória dos 4 bancos modulares de questões do MAPA (0 leituras no Firestore)
  ensureServerMapaBankLoaded();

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

  // Modo de inspeção pré-início: informa se há sessão em aberto e a sugestão automática sem criar sessão ainda
  if (check_only) {
    const suggestedSkill = getStartingSkillForStudent(targetStudent, targetTrack);
    const suggestedNode = MAPA_COMPETENCY_TREE.find((n) => n.code === suggestedSkill);
    return res.json({
      session: null,
      question: null,
      resumed: false,
      can_override_level: isEducatorOrAdmin,
      suggested_skill: suggestedSkill,
      suggested_level: suggestedNode?.level || targetStudent?.current_level || 'Desbravador',
    });
  }

  const sessionId = `session-${Date.now()}`;
  const { session, question } = initializeAdaptiveSession({
    sessionId,
    assessmentId: assessment_id || 'mapa-auto',
    student: targetStudent,
    track: targetTrack,
    startingLevel: validatedStartingLevel,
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

  // LGPD Art. 14: rejeita explicitamente qualquer campo de áudio no endpoint de gravação de resposta
  if (containsForbiddenAudioFields(req.body)) {
    wipeForbiddenAudioFieldsInPlace(req.body);
    return res.status(400).json({
      error:
        'LGPD Art. 14: gravações ou arquivos de áudio (audioBase64, audioBlob, audioUrl) não podem ser enviados ou armazenados no histórico de respostas do MAPA.',
    });
  }

  ensureServerMapaBankLoaded();

  const {
    session_id,
    question_id,
    selected_option_id,
    student_id,
    track,
    override_is_correct,
    evaluation_mode,
    speech_score,
    speech_feedback,
  } = req.body;
  const userRoleUpper = String(currentUser.role || '').trim().toUpperCase();
  const isStudentActor = userRoleUpper === 'ALUNO' || userRoleUpper === 'STUDENT';
  const isEducatorOrAdmin = !isStudentActor;

  let session = session_id ? repo.getAdaptiveSessionById(String(session_id)) : undefined;

  if (!session) {
    const allStudents = repo.getStudents();
    const targetStudent =
      (student_id ? repo.findStudentById(String(student_id)) : undefined) || allStudents[0];
    if (isStudentActor) {
      if (!targetStudent || !currentUser.studentId || currentUser.studentId !== targetStudent.id) {
        return res.status(403).json({
          error: 'Acesso negado (403 Forbidden): estudantes podem responder apenas às próprias sessões do MAPA.',
        });
      }
    } else if (targetStudent && !scope.isGlobalAdmin && !scope.allowedClassIds.has(targetStudent.class_id)) {
      return res.status(403).json({
        error: 'Acesso negado (403 Forbidden): este estudante não pertence ao seu escopo de escola ou turma.',
      });
    }
    const requestedTrack = track || 'Leitura';
    if (!isMapaEvaluatedTrack(requestedTrack)) {
      return res.status(400).json({
        error: `A trilha "${requestedTrack}" não participa da prova adaptativa de múltipla escolha do MAPA. Utilize Leitura, Matemática, Redação ou Inglês.`,
      });
    }
    const recovered = initializeAdaptiveSession({
      sessionId: session_id || `session-${Date.now()}`,
      assessmentId: 'mapa-auto',
      student: targetStudent,
      track: requestedTrack,
    });
    session = repo.saveAdaptiveSession(recovered.session);
  }

  if (!isMapaEvaluatedTrack(session.track)) {
    return res.status(400).json({
      error: `A trilha "${session.track}" não participa da prova adaptativa de múltipla escolha do MAPA. Utilize Leitura, Matemática, Redação ou Inglês.`,
    });
  }

  const targetStudent = repo.findStudentById(session.student_id);
  if (isStudentActor) {
    if (!targetStudent || !currentUser.studentId || currentUser.studentId !== targetStudent.id) {
      return res.status(403).json({
        error: 'Acesso negado (403 Forbidden): estudantes podem responder apenas às próprias sessões do MAPA.',
      });
    }
  } else if (targetStudent && !scope.isGlobalAdmin && !scope.allowedClassIds.has(targetStudent.class_id)) {
    return res.status(403).json({
      error: 'Acesso negado (403 Forbidden): este estudante não pertence ao seu escopo de escola ou turma.',
    });
  }

  // Permite override booleano apenas para questões de fala/áudio ou avaliação presencial pelo educador
  const answeredQuestion = question_id ? findQuestionById(String(question_id)) : undefined;
  const questionFormat = answeredQuestion?.format || 'multiple_choice';
  const safeOverrideIsCorrect =
    typeof override_is_correct === 'boolean' &&
    (questionFormat === 'speech_record' ||
      questionFormat === 'audio_listen' ||
      isEducatorOrAdmin)
      ? override_is_correct
      : undefined;

  const safeEvaluationMode =
    evaluation_mode === 'option' ||
    evaluation_mode === 'speech_ai' ||
    evaluation_mode === 'presencial'
      ? evaluation_mode
      : undefined;
  const safeSpeechScore =
    typeof speech_score === 'number' && Number.isFinite(speech_score)
      ? Math.max(0, Math.min(100, Math.round(speech_score)))
      : undefined;
  const safeSpeechFeedback =
    typeof speech_feedback === 'string' && speech_feedback.trim().length > 0
      ? speech_feedback.trim().slice(0, 600)
      : undefined;

  const outcome = processAdaptiveAnswer(
    session,
    question_id,
    selected_option_id,
    targetStudent,
    safeOverrideIsCorrect,
    {
      evaluationMode: safeEvaluationMode,
      speechScore: safeSpeechScore,
      speechFeedback: safeSpeechFeedback,
    }
  );

  const sanitizedSession = repo.saveAdaptiveSession(outcome.session);

  let updatedStudent = targetStudent;
  let updatedAssessment: MAPAAssessment | undefined;
  let consolidatedLevelStatus: ReturnType<typeof calculateConsolidatedStudentLevel> | undefined;

  if (outcome.isFinished && outcome.determinedZdp && targetStudent) {
    const normalizedMastered =
      normalizeSkillCode(outcome.determinedZdp.mastered_skill) ||
      outcome.determinedZdp.mastered_skill;
    const baseSkills = outcome.determinedZdp.mastered_skill.startsWith('Partindo')
      ? [...(targetStudent.mastered_skills || [])]
      : Array.from(new Set([...(targetStudent.mastered_skills || []), normalizedMastered]));

    // Regra cumulativa da ZDP: ao dominar highestIdx na trilha concluída,
    // grava TODAS as competências anteriores (0..highestIdx) daquela trilha como dominadas
    // preservando as 6 colisões semânticas protegidas (ex.: MA07 vs MA7).
    const newSkills = expandCumulativeMasteredSkills(baseSkills, session.track);

    // Salva o nível obtido nesta trilha e só consolida/promove o current_level geral
    // quando TODAS as 4 trilhas do MAPA estiverem concluídas (média dos índices 0..6)
    const nextTrackLevels: Partial<Record<KnowledgeTrack, StudentLevel>> = {
      ...(targetStudent.track_levels || {}),
      [session.track]: outcome.determinedZdp.new_level,
    };
    consolidatedLevelStatus = calculateConsolidatedStudentLevel(
      nextTrackLevels,
      targetStudent.current_level
    );

    updatedStudent = repo.saveStudent({
      ...targetStudent,
      mastered_skills: newSkills,
      track_levels: nextTrackLevels,
      current_level: consolidatedLevelStatus.consolidatedLevel,
      last_assessment_score: outcome.determinedZdp.score,
    });

    // Atualiza imediatamente o status da avaliação/trilha do aluno para concluído no repositório
    const todayStr = new Date().toISOString().split('T')[0];
    const matchedAssessment =
      (session.assessment_id ? repo.findAssessmentById(String(session.assessment_id)) : undefined) ||
      repo.getAssessments().find((a) => {
        if (a.track !== session.track || a.class_id !== targetStudent.class_id) return false;
        if (a.scheduled_date && a.scheduled_date !== todayStr) return false;
        if (isAssessmentCompletedForStudent(a, targetStudent.id)) return false;
        return (
          a.target_type === 'class' ||
          (Array.isArray(a.target_ids) && a.target_ids.includes(targetStudent.id))
        );
      });

    if (matchedAssessment) {
      const nextCompletedIds = Array.from(
        new Set([...(matchedAssessment.completed_student_ids || []), targetStudent.id])
      );
      const nextStudentStatuses: Record<string, 'completed' | 'in_progress'> = {
        ...(matchedAssessment.student_statuses || {}),
        [targetStudent.id]: 'completed',
      };

      const expectedTargetIds =
        matchedAssessment.target_type === 'class'
          ? repo.getStudentsByClassId(matchedAssessment.class_id).map((s) => s.id)
          : Array.isArray(matchedAssessment.target_ids)
          ? matchedAssessment.target_ids
          : [];

      const allTargetsCompleted =
        expectedTargetIds.length > 0
          ? expectedTargetIds.every((id) => nextCompletedIds.includes(id))
          : true;

      updatedAssessment = repo.saveAssessment({
        ...matchedAssessment,
        completed_student_ids: nextCompletedIds,
        student_statuses: nextStudentStatuses,
        status: allTargetsCompleted ? 'Aplicado' : matchedAssessment.status,
        applied_at: allTargetsCompleted
          ? matchedAssessment.applied_at || new Date().toISOString()
          : matchedAssessment.applied_at,
      });
    }
  }

  res.json({
    ...outcome,
    session: sanitizedSession,
    updatedStudent,
    ...(updatedAssessment ? { updatedAssessment } : {}),
    ...(consolidatedLevelStatus ? { consolidatedLevelStatus } : {}),
  });
});

// 10a. Histórico Detalhado de Respostas do Aluno no MAPA (com enriquecimento pelo banco)
app.get('/api/students/:id/mapa-history', requireAuth, requireSchoolScope, (req: Request, res: Response) => {
  const scope = req.schoolScope!;
  const currentUser = req.authUser!;
  const studentId = String(req.params.id || '').trim();

  if (!studentId) {
    return res.status(400).json({ error: 'ID do estudante inválido.' });
  }

  const targetStudent = repo.findStudentById(studentId);
  if (!targetStudent) {
    return res.status(404).json({ error: 'Estudante não encontrado.' });
  }

  const roleUpper = String(currentUser.role || '').trim().toUpperCase();
  const isStudentActor = roleUpper === 'ALUNO' || roleUpper === 'STUDENT';

  if (isStudentActor) {
    // Fail-closed: exige studentId explicitamente vinculado e igual ao estudante consultado
    if (!currentUser.studentId || currentUser.studentId !== targetStudent.id) {
      return res.status(403).json({
        error: 'Acesso negado (403 Forbidden): estudantes podem visualizar apenas o próprio histórico do MAPA.',
      });
    }
  } else if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(targetStudent.class_id)) {
    return res.status(403).json({
      error: 'Acesso negado (403 Forbidden): este estudante não pertence ao seu escopo de escola ou turma.',
    });
  }

  ensureServerMapaBankLoaded();

  const studentRawSessions = repo.getAdaptiveSessionsByStudent(targetStudent.id);
  const studentSessions = studentRawSessions
    .filter((s) => s && s.student_id === targetStudent.id && Array.isArray(s.history) && s.history.length > 0)
    .map((session) => {
      const enrichedHistory = session.history.map((item) => {
        const question = findQuestionById(item.question_id);
        const correctOpt = question?.options.find((o) => o.id === question.correct_option_id);
        const selectedOpt = item.selected_option_id
          ? question?.options.find((o) => o.id === item.selected_option_id)
          : undefined;

        return {
          ...item,
          statement: item.statement || question?.statement,
          skill_name: item.skill_name || question?.skill_name,
          level: item.level || question?.level,
          format: item.format || question?.format || 'multiple_choice',
          explanation: item.explanation || question?.explanation,
          visual_svg: item.visual_svg || question?.visual_svg,
          correct_option_id: item.correct_option_id || question?.correct_option_id,
          correct_option_text:
            item.correct_option_text ||
            correctOpt?.text ||
            question?.expected_speech,
          selected_option_text: item.selected_option_text || selectedOpt?.text,
        };
      });

      const lastTimestamp =
        session.finished_at ||
        enrichedHistory[enrichedHistory.length - 1]?.timestamp ||
        session.started_at ||
        '';

      return sanitizeAdaptiveSession({
        ...session,
        started_at: session.started_at || enrichedHistory[0]?.timestamp,
        finished_at: session.finished_at || (session.is_finished ? lastTimestamp : undefined),
        history: enrichedHistory,
      });
    })
    .sort((a, b) => {
      const timeA = Date.parse(
        a.finished_at || a.history[a.history.length - 1]?.timestamp || a.started_at || ''
      ) || 0;
      const timeB = Date.parse(
        b.finished_at || b.history[b.history.length - 1]?.timestamp || b.started_at || ''
      ) || 0;
      return timeB - timeA;
    });

  res.json({
    studentId: targetStudent.id,
    sessions: studentSessions,
  });
});

// 10b. Avaliação Multimodal de Fala / Fluência Leitora (LGPD Art. 14 — Efêmero em RAM)
const ALLOWED_SPEECH_MIME_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
  'audio/flac',
  'audio/opus',
]);

const evaluateSpeechRequestSchema = z.object({
  audioBase64: z.string().min(16, 'Áudio vazio ou muito curto.').max(5_600_000, 'Áudio excede o limite máximo permitido (~15s).'),
  mimeType: z.string().min(5).max(120),
  expectedSpeech: z.string().trim().min(1, 'Texto/fala esperada é obrigatório.').max(1500),
  speechRubric: z.string().trim().max(1500).optional().default(''),
  competencyCode: z.string().trim().min(1).max(32),
  track: z.string().trim().min(1).max(40),
});

app.post(
  '/api/adaptive-test/evaluate-speech',
  requireAuth,
  requireSchoolScope,
  async (req: Request, res: Response) => {
    const currentUser = req.authUser!;

    if (currentUser.isExternalGuest) {
      return res.status(403).json({
        error:
          'Acesso negado (403 Forbidden): contas em modo Professor Convidado (somente leitura) não podem enviar áudio para avaliação.',
        isGuestBlocked: true,
      });
    }

    const parsedBody = evaluateSpeechRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      if (req.body && typeof req.body === 'object' && 'audioBase64' in req.body) {
        req.body.audioBase64 = '';
      }
      return res.status(400).json({
        error: 'Payload inválido para avaliação de fala.',
        details: parsedBody.error.issues.map((i) => i.message),
      });
    }

    const { audioBase64, mimeType, expectedSpeech, speechRubric, competencyCode, track } =
      parsedBody.data;

    if (!isMapaEvaluatedTrack(track)) {
      if (req.body && typeof req.body === 'object' && 'audioBase64' in req.body) {
        req.body.audioBase64 = '';
      }
      return res.status(400).json({
        error: `A trilha "${track}" não participa da avaliação MAPA. Utilize Leitura, Matemática, Redação ou Inglês.`,
      });
    }

    const normalizedMime = mimeType.split(';')[0].trim().toLowerCase();
    if (!ALLOWED_SPEECH_MIME_TYPES.has(normalizedMime)) {
      if (req.body && typeof req.body === 'object' && 'audioBase64' in req.body) {
        req.body.audioBase64 = '';
      }
      return res.status(400).json({
        error: `Formato de áudio não suportado (${normalizedMime}). Use gravação do microfone ou avalie presencialmente.`,
      });
    }

    const geminiMimeType =
      normalizedMime === 'audio/mp4' || normalizedMime === 'audio/x-m4a'
        ? 'audio/m4a'
        : normalizedMime;

    // Remove eventual prefixo data:audio/...;base64, e valida base64 em RAM (nunca gravar em disco/BD/logs)
    let ephemeralAudioBase64: string | null = audioBase64
      .replace(/^data:audio\/[a-z0-9.+-]+(?:;[^,]*)?;base64,/i, '')
      .replace(/\s+/g, '');

    try {
      if (!ephemeralAudioBase64 || !/^[A-Za-z0-9+/=]+$/.test(ephemeralAudioBase64)) {
        return res.status(400).json({
          error: 'Conteúdo de áudio em base64 inválido.',
        });
      }

      const estimatedBytes = Math.floor((ephemeralAudioBase64.length * 3) / 4);
      if (estimatedBytes < 100 || estimatedBytes > 4 * 1024 * 1024) {
        return res.status(400).json({
          error: 'O clipe de áudio deve ter entre 1 segundo e 15 segundos (máximo de 4 MB).',
        });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error:
            'Avaliação automática de fala indisponível no servidor no momento. Utilize a opção "Sem microfone / Avaliar presencialmente".',
        });
      }

      const systemInstruction = `Você é um avaliador pedagógico especialista da metodologia ATIIVA (alinhada à BNCC e à Teoria Histórico-Cultural de Vygotsky) para crianças e adolescentes do Ensino Fundamental.
Sua tarefa é escutar um clipe curto de áudio enviado de forma estritamente efêmera (sem dados pessoais do aluno — LGPD Art. 14) e avaliar se o estudante demonstrou domínio na leitura em voz alta ou pronúncia oral esperada.

Diretrizes obrigatórias:
- Avalie compreensão, precisão da leitura/fala em relação ao texto esperado e cumprimento da rubrica pedagógica.
- Seja acolhedor e adequado à faixa etária: não penalize sotaques regionais brasileiros ou pequenas variações naturais de fala infantil quando a palavra/frase estiver compreensível e correta.
- Se o áudio estiver silencioso, inaudível, vazio ou totalmente diferente do esperado, marque mastered=false e score baixo.
- Considere mastered=true quando o estudante atingir proficiência satisfatória (score >= 70) nos critérios essenciais da rubrica.
- Escreva o feedback SEMPRE em português do Brasil, em 1 ou 2 frases curtas, claras e encorajadoras.
- Responda estritamente em JSON válido no formato: { "mastered": boolean, "score": number, "feedback": string }.`;

      const evaluationPrompt = `Avalie o áudio recebido para o MAPA Adaptativo (sem dados pessoais — LGPD Art. 14):
- Trilha: ${track}
- Competência canônica: ${competencyCode}
- Fala / Leitura esperada: "${expectedSpeech}"
- Rubrica pedagógica: ${speechRubric || 'Pronúncia compreensível, fluência adequada à etapa e fidelidade ao conteúdo esperado.'}

Retorne apenas o JSON com mastered (boolean), score (inteiro de 0 a 100) e feedback (string curta em português).`;

      const interaction = await ai.interactions.create({
        model: 'gemini-2.5-flash',
        store: false,
        system_instruction: systemInstruction,
        input: [
          {
            type: 'audio',
            mime_type: geminiMimeType,
            data: ephemeralAudioBase64,
          },
          {
            type: 'text',
            text: evaluationPrompt,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              mastered: { type: 'boolean' },
              score: { type: 'number' },
              feedback: { type: 'string' },
            },
            required: ['mastered', 'score', 'feedback'],
          },
        },
        generation_config: {
          max_output_tokens: 400,
        },
      });

      const rawText = (interaction.steps || [])
        .flatMap((step) =>
          step.type === 'model_output' && Array.isArray(step.content) ? step.content : []
        )
        .filter(
          (part): part is { type: 'text'; text: string } =>
            part.type === 'text' && typeof part.text === 'string'
        )
        .map((part) => part.text)
        .join('')
        .trim();

      if (!rawText) {
        return res.status(502).json({
          error:
            'Não foi possível obter a avaliação do áudio no momento. Tente gravar novamente ou use "Sem microfone / Avaliar presencialmente".',
        });
      }

      const cleanedJson = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      const resultObj = JSON.parse(cleanedJson);
      const numericScore = Number(resultObj?.score);
      const clampedScore = Number.isFinite(numericScore)
        ? Math.max(0, Math.min(100, Math.round(numericScore)))
        : resultObj?.mastered
        ? 85
        : 45;
      const mastered =
        typeof resultObj?.mastered === 'boolean' ? resultObj.mastered : clampedScore >= 70;
      const feedback =
        typeof resultObj?.feedback === 'string' && resultObj.feedback.trim().length > 0
          ? resultObj.feedback.trim().slice(0, 400)
          : mastered
          ? 'Excelente leitura e pronúncia! O estudante demonstrou domínio nesta competência.'
          : 'Ainda em desenvolvimento: vale praticar novamente a pronúncia e o ritmo com apoio do educador.';

      return res.json({
        mastered,
        score: clampedScore,
        feedback,
      });
    } catch (err: any) {
      // Nunca logar audioBase64 ou conteúdo binário (LGPD Art. 14)
      console.error('[EvaluateSpeech] Falha efêmera ao avaliar fala com Gemini 2.5 Flash:', {
        competencyCode,
        track,
        mimeType: geminiMimeType,
        message: err?.message || 'Erro desconhecido',
      });
      return res.status(502).json({
        error:
          'Não foi possível processar o áudio com a IA agora. Tente novamente ou use "Sem microfone / Avaliar presencialmente".',
      });
    } finally {
      // Garante descarte imediato em RAM do áudio efêmero (LGPD Art. 14 — zero persistência)
      ephemeralAudioBase64 = null;
      if (req.body && typeof req.body === 'object' && 'audioBase64' in req.body) {
        req.body.audioBase64 = '';
      }
    }
  }
);

// Bloqueio defensivo de arquivos e diretórios sensíveis (dev via Vite middleware e prod)
function isBlockedSensitivePath(rawPath: string): boolean {
  let decoded = rawPath;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    decoded = rawPath;
  }

  let normalized = decoded.replace(/\\/g, '/').replace(/\/+/g, '/');
  // Remove eventual prefixo /@fs/<raiz-do-projeto> usado pelo dev server do Vite
  const fsPrefix = `/@fs${__dirname.replace(/\\/g, '/')}`;
  if (normalized.toLowerCase().startsWith(fsPrefix.toLowerCase())) {
    normalized = normalized.slice(fsPrefix.length) || '/';
  }
  normalized = path.posix.normalize(normalized);

  return (
    /(?:^|\/)db_store\.json(?:\/|$)/i.test(normalized) ||
    /^\/\.cache(?:\/|$)/i.test(normalized) ||
    /^\/server(?:\.ts|\.js)?(?:\/|$)/i.test(normalized) ||
    /^\/database(?:\/|$)/i.test(normalized) ||
    /(?:^|\/)\.env(?:\.[^/]*)?(?:\/|$)/i.test(normalized)
  );
}

// Vite middleware mounting in development or static serving in production
async function startServer() {
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (isBlockedSensitivePath(req.path)) {
      return res.status(404).type('text/plain').send('Not Found');
    }
    next();
  });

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
    const fbProjectId = getFirebaseAdminProjectId();
    const fbInitErr = getFirebaseAdminInitError();
    console.log(`🚀 ATIVA Full-Stack Server rodando na porta ${PORT}`);
    console.log(`📖 Swagger API Docs disponível em: http://localhost:${PORT}/api/docs`);
    console.log(
      fbProjectId
        ? `🔐 Firebase Admin SDK pronto (projectId=${fbProjectId})`
        : `⚠️ Firebase Admin SDK indisponível: ${fbInitErr || 'não configurado'}`
    );
  });
}

if (process.env.VERCEL !== '1') {
  startServer();
}

export { app };
export default app;
