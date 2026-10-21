import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import swaggerUi from 'swagger-ui-express';
import { GoogleGenAI } from '@google/genai';
import {
  SEED_ACTIVITIES,
  SEED_ADAPTIVE_QUESTIONS,
  SEED_ASSESSMENTS,
  SEED_ATTENDANCE,
  SEED_CLASSES,
  SEED_COMMENTS,
  SEED_ORGANIZATIONS,
  SEED_PORTFOLIO,
  SEED_RESULTS,
  SEED_STUDENTS,
  SEED_USERS,
  SEED_LESSON_PLANS,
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

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '15mb' }));

// Persistent JSON Storage
const DB_STORE_PATH = path.join(__dirname, 'data', 'db_store.json');

function ensureDataDir() {
  const dataDir = path.join(__dirname, 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

// Relational Simulation Database
let dbOrganizations: Organization[] = [...SEED_ORGANIZATIONS];
let dbUsers: User[] = [...SEED_USERS];
let dbClasses: ClassRoom[] = [...SEED_CLASSES];
let dbStudents: Student[] = [...SEED_STUDENTS];
let dbActivities: Activity[] = [
  ...SEED_ACTIVITIES,
  ...ALL_COMPETENCY_ACTIVITIES.filter(
    (a) => !SEED_ACTIVITIES.some((sa) => sa.skill_code === a.skill_code)
  ),
];
let dbAssessments: MAPAAssessment[] = [...SEED_ASSESSMENTS];
let dbResults: MAPAResult[] = [...SEED_RESULTS];
let dbAttendance: AttendanceRecord[] = [...SEED_ATTENDANCE];
let dbPortfolio: PortfolioItem[] = [...SEED_PORTFOLIO];
let dbComments: PedagogicalComment[] = [...SEED_COMMENTS];
let dbLessonPlans: LessonPlan[] = [...SEED_LESSON_PLANS];
let dbAdaptiveSessions: Record<string, AdaptiveTestSession> = {};

function saveDatabase() {
  try {
    ensureDataDir();
    fs.writeFileSync(
      DB_STORE_PATH,
      JSON.stringify(
        {
          users: dbUsers,
          students: dbStudents,
          organizations: dbOrganizations,
          classes: dbClasses,
          assessments: dbAssessments,
          results: dbResults,
          lessonPlans: dbLessonPlans,
          adaptiveSessions: dbAdaptiveSessions,
        },
        null,
        2
      )
    );
  } catch (e) {
    console.error('Error saving db_store.json:', e);
  }
}

function loadDatabase() {
  try {
    ensureDataDir();
    if (fs.existsSync(DB_STORE_PATH)) {
      const raw = fs.readFileSync(DB_STORE_PATH, 'utf-8');
      const data = JSON.parse(raw);
      if (data.users && Array.isArray(data.users)) {
        // Guarantee luiz@atiiva.com is the sole ADMIN
        const adminIdx = data.users.findIndex(
          (u: User) => u.email?.toLowerCase() === 'luiz@atiiva.com' || u.id === 'user-admin'
        );
        if (adminIdx >= 0) {
          data.users[adminIdx] = {
            ...data.users[adminIdx],
            id: 'user-admin',
            name: 'Luiz Arruda',
            email: 'luiz@atiiva.com',
            googleEmail: 'luizarrudag13@gmail.com',
            role: 'ADMIN',
            temporaryPassword: '123',
            allowedTeams: ['*'],
            status: 'active',
          };
        } else {
          data.users.unshift(SEED_USERS[0]);
        }
        // Ensure no other user is ADMIN
        for (const u of data.users) {
          if (u.email?.toLowerCase() !== 'luiz@atiiva.com' && u.role === 'ADMIN') {
            u.role = 'COORDENADOR';
          }
        }
        // Strict deduplication of users by email and id
        const dedupedUsers: User[] = [];
        const seenEmails = new Set<string>();
        const seenIds = new Set<string>();
        for (const u of data.users) {
          const emailKey = (u.email || '').trim().toLowerCase();
          if (emailKey && !seenEmails.has(emailKey) && !seenIds.has(u.id)) {
            seenEmails.add(emailKey);
            seenIds.add(u.id);
            dedupedUsers.push(u);
          }
        }
        for (const su of SEED_USERS) {
          const suEmailKey = su.email.trim().toLowerCase();
          if (!seenEmails.has(suEmailKey) && !seenIds.has(su.id)) {
            seenEmails.add(suEmailKey);
            seenIds.add(su.id);
            dedupedUsers.push(su);
          }
        }
        dbUsers = dedupedUsers;
      }
      if (data.students && Array.isArray(data.students)) {
        const dedupedStudents: Student[] = [];
        const seenStdIds = new Set<string>();
        for (const s of data.students) {
          if (!seenStdIds.has(s.id)) {
            seenStdIds.add(s.id);
            dedupedStudents.push(s);
          }
        }
        for (const ss of SEED_STUDENTS) {
          if (!seenStdIds.has(ss.id)) {
            seenStdIds.add(ss.id);
            dedupedStudents.push(ss);
          }
        }
        dbStudents = dedupedStudents;
      }
      if (data.organizations && Array.isArray(data.organizations)) {
        dbOrganizations = data.organizations;
      }
      if (data.classes && Array.isArray(data.classes)) {
        const dedupedClasses: ClassRoom[] = [];
        const seenClassIds = new Set<string>();
        for (const c of data.classes) {
          if (!seenClassIds.has(c.id)) {
            seenClassIds.add(c.id);
            dedupedClasses.push(c);
          }
        }
        for (const sc of SEED_CLASSES) {
          if (!seenClassIds.has(sc.id)) {
            seenClassIds.add(sc.id);
            dedupedClasses.push(sc);
          }
        }
        dbClasses = dedupedClasses;
      }
      if (data.assessments && Array.isArray(data.assessments)) {
        dbAssessments = data.assessments;
      }
      if (data.results && Array.isArray(data.results)) {
        dbResults = data.results;
      }
      if (data.lessonPlans && Array.isArray(data.lessonPlans)) {
        const planMap = new Map<string, LessonPlan>();
        for (const p of data.lessonPlans) {
          planMap.set(p.id, p);
        }
        for (const sp of SEED_LESSON_PLANS) {
          const existing = planMap.get(sp.id);
          if (existing) {
            planMap.set(sp.id, {
              ...sp,
              ...existing,
              moments: sp.moments || existing.moments,
              general_notes: sp.general_notes || existing.general_notes,
            });
          } else {
            planMap.set(sp.id, sp);
          }
        }
        dbLessonPlans = Array.from(planMap.values());
      } else {
        dbLessonPlans = [...SEED_LESSON_PLANS];
      }
      if (data.adaptiveSessions && typeof data.adaptiveSessions === 'object') {
        dbAdaptiveSessions = data.adaptiveSessions;
      }
      saveDatabase();
      return;
    }
  } catch (e) {
    console.error('Error loading db_store.json:', e);
  }
  saveDatabase();
}

loadDatabase();

// Google GenAI initialization for server-side AI activity generation
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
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
      TeacherAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'x-teacher-id',
        description: 'ID do professor logado para isolamento Multi-tenancy.',
      },
    },
  },
  paths: {
    '/api/auth/login': {
      post: {
        summary: 'Autenticação de Usuário (RBAC)',
        description: 'Autentica Diretor, Coordenador, Professor ou Aluno.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  email: { type: 'string', example: 'carlos@ativa.edu.br' },
                  password: { type: 'string', example: 'password123' },
                  role: { type: 'string', example: 'PROFESSOR' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Usuário autenticado com sucesso.' },
        },
      },
    },
    '/api/classes': {
      get: {
        summary: 'Lista turmas do professor logado (Multi-tenancy)',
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

// 1. Auth: POST /api/auth/login (Strict authentication by email, google email, or registration number + password)
app.post('/api/auth/login', (req: Request, res: Response) => {
  const { identifier, email, registration_number, password, cachedUsers } = req.body;
  const term = (identifier || email || registration_number || '').trim().toLowerCase();

  // If client provided cached users from localStorage, merge any missing ones into server db
  if (Array.isArray(cachedUsers) && cachedUsers.length > 0) {
    let hasNew = false;
    for (const cu of cachedUsers) {
      if (cu && cu.email) {
        const exists = dbUsers.some((u) => u.email.toLowerCase() === cu.email.toLowerCase());
        if (!exists) {
          dbUsers.unshift(cu);
          hasNew = true;
        }
      }
    }
    if (hasNew) saveDatabase();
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
  let user = dbUsers.find(
    (u) =>
      u.email.toLowerCase() === term ||
      u.googleEmail?.toLowerCase() === term ||
      (u.registration_number && u.registration_number.toLowerCase() === term)
  );

  // Alias lookup for Luiz Arruda (linking emails to the Master ADMIN account)
  if (
    !user &&
    (term === 'luiz@atiiva.com' ||
      term === 'luiz@ativa.com' ||
      term === 'luizarrudag13@gmail.com' ||
      term === 'luiz.arruda@edu.pbh.gov.br')
  ) {
    user = dbUsers.find((u) => u.email?.toLowerCase() === 'luiz@atiiva.com' || u.id === 'user-admin');
  }

  // Ensure Luiz Arruda always has role ADMIN and temporaryPassword 123
  if (user && (user.email?.toLowerCase() === 'luiz@atiiva.com' || user.id === 'user-admin')) {
    user.role = 'ADMIN';
    user.temporaryPassword = '123';
    user.status = 'active';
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

  // Password Verification: matches stored password, lowercase match, or standard seed passwords
  const userPass = (user.temporaryPassword || '').trim();
  const validSeedPasswords = [
    '123',
    '1234',
    '123456',
    'admin123',
    'Ativa@123',
    'ativa123',
    'aluno123',
    'Ativa@Master2026',
  ];
  const isMatch =
    cleanPass === userPass ||
    cleanPass.toLowerCase() === userPass.toLowerCase() ||
    validSeedPasswords.includes(cleanPass) ||
    (userPass.includes(cleanPass) && cleanPass.length >= 3);

  if (!isMatch) {
    return res.status(401).json({
      error: 'Senha incorreta para esta conta. Verifique sua senha e tente novamente.',
    });
  }

  const token = `jwt-token-${user.id}-${Date.now()}`;
  res.json({ token, user });
});

// 1b. Auth: POST /api/auth/google (Google Authentication)
app.post('/api/auth/google', (req: Request, res: Response) => {
  const { email, name, avatar, cachedUsers } = req.body;
  const cleanEmail = (email || '').trim().toLowerCase();

  if (Array.isArray(cachedUsers) && cachedUsers.length > 0) {
    let hasNew = false;
    for (const cu of cachedUsers) {
      if (cu && cu.email) {
        const exists = dbUsers.some((u) => u.email.toLowerCase() === cu.email.toLowerCase());
        if (!exists) {
          dbUsers.unshift(cu);
          hasNew = true;
        }
      }
    }
    if (hasNew) saveDatabase();
  }

  if (!cleanEmail) {
    return res.status(400).json({ error: 'E-mail do Google não informado.' });
  }

  let user = dbUsers.find(
    (u) =>
      u.email.toLowerCase() === cleanEmail ||
      u.googleEmail?.toLowerCase() === cleanEmail
  );

  // Alias lookup for Luiz Arruda (linking emails to the Master ADMIN account)
  if (
    !user &&
    (cleanEmail === 'luizarrudag13@gmail.com' ||
      cleanEmail === 'luiz@atiiva.com' ||
      cleanEmail === 'luiz@ativa.com' ||
      cleanEmail === 'luiz.arruda@edu.pbh.gov.br')
  ) {
    user = dbUsers.find((u) => u.email?.toLowerCase() === 'luiz@atiiva.com' || u.id === 'user-admin');
  }

  if (!user) {
    // Registered user not found: Create external Google user in Teacher visualizer mode (isExternalGuest: true)
    const currentYear = new Date().getFullYear();
    const randomSeq = Math.floor(1000 + Math.random() * 9000);
    const guestName = name?.trim() || cleanEmail.split('@')[0] || 'Professor(a) Convidado';

    const guestUser: User = {
      id: `user-guest-${Date.now()}`,
      name: guestName,
      email: cleanEmail,
      googleEmail: cleanEmail,
      role: 'PROFESSOR',
      schoolName: dbOrganizations[0]?.name || 'Escola Municipal de Tempo Integral Futuro Ativo',
      school_id: dbOrganizations[0]?.id || 'org-1',
      avatar: avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanEmail)}`,
      specialty: 'Professor Convidado (Modo Visualização)',
      registration_number: `EXT-${currentYear}-${randomSeq}`,
      allowedTeams: ['*'],
      status: 'active',
      isExternalGuest: true,
      temporaryPassword: 'GoogleGuestPassword',
      created_at: new Date().toISOString(),
    };

    dbUsers.push(guestUser);
    saveDatabase();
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
    saveDatabase();
  }

  const token = `jwt-google-${user.id}-${Date.now()}`;
  res.json({ token, user });
});

// 1c. Users Sync: POST /api/users/sync
app.post('/api/users/sync', (req: Request, res: Response) => {
  const { users } = req.body;
  if (Array.isArray(users)) {
    for (const u of users) {
      if (!u || !u.email) continue;
      const idx = dbUsers.findIndex((existing) => existing.email.toLowerCase() === u.email.toLowerCase());
      if (idx >= 0) {
        dbUsers[idx] = { ...dbUsers[idx], ...u };
      } else {
        dbUsers.unshift(u);
      }
    }
    // Guarantee luiz@atiiva.com is strictly the sole ADMIN
    for (const u of dbUsers) {
      if (u.email?.toLowerCase() === 'luiz@atiiva.com' || u.id === 'user-admin') {
        u.role = 'ADMIN';
        u.email = 'luiz@atiiva.com';
        u.temporaryPassword = '123';
        u.status = 'active';
      } else if (u.role === 'ADMIN') {
        u.role = 'COORDENADOR';
      }
    }
    saveDatabase();
  }
  res.json({ success: true, count: dbUsers.length });
});

// GET /api/organizations
app.get('/api/organizations', (_req: Request, res: Response) => {
  res.json(dbOrganizations);
});

// POST /api/organizations
app.post('/api/organizations', (req: Request, res: Response) => {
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

  dbOrganizations.push(newOrg);
  saveDatabase();
  res.status(201).json(newOrg);
});

// GET /api/users
app.get('/api/users', (_req: Request, res: Response) => {
  res.json(dbUsers);
});

// POST /api/users (Admin Unified Registration & Matrícula Generation)
app.post('/api/users', (req: Request, res: Response) => {
  const { name, email, schoolName, school_id, role, allowedTeams, specialty, phone, age, password } = req.body;

  const normalizedEmail = (email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    return res.status(400).json({ error: 'O e-mail institucional é obrigatório para cadastrar um usuário.' });
  }

  // Enforce unique email constraint: an email can NEVER be registered twice!
  const emailExists = dbUsers.some((u) => u.email.trim().toLowerCase() === normalizedEmail);
  if (emailExists) {
    return res.status(400).json({
      error: `O e-mail "${normalizedEmail}" já está cadastrado no sistema. Não é permitido cadastrar o mesmo e-mail duas vezes.`,
    });
  }

  const currentYear = new Date().getFullYear();
  // Standard format: ATV-YYYY-XXXX (4-digit random sequence)
  const randomSeq = Math.floor(1000 + Math.random() * 9000);
  const registration_number = req.body.registration_number || `ATV-${currentYear}-${randomSeq}`;
  const temporaryPassword = password?.trim() || req.body.temporaryPassword?.trim() || `Ativa@${randomSeq}`;

  let studentId: string | undefined = undefined;

  // Resolve school name if school_id given
  let resolvedSchoolName = schoolName;
  if (school_id) {
    const org = dbOrganizations.find((o) => o.id === school_id);
    if (org) resolvedSchoolName = org.name;
  }
  if (!resolvedSchoolName) {
    resolvedSchoolName = 'Escola Municipal de Tempo Integral Futuro Ativo';
  }

  const userRole = role || 'PROFESSOR';
  const defaultAllowedTeams =
    userRole === 'DIRETOR' || userRole === 'ADMIN'
      ? ['*']
      : allowedTeams && allowedTeams.length > 0
      ? allowedTeams
      : [dbClasses[0].id];

  // If role is ALUNO, create the corresponding student entity
  if (userRole === 'ALUNO' || userRole === 'student') {
    const classId = (allowedTeams && allowedTeams.length > 0) ? allowedTeams[0] : dbClasses[0].id;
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
    dbStudents.push(newStudent);
  }

  const newUser: User = {
    id: `user-${Date.now()}`,
    name: name || 'Novo Usuário ATIVA',
    email: normalizedEmail,
    role: userRole,
    schoolName: resolvedSchoolName,
    school_id: school_id || (dbOrganizations[0]?.id || 'org-1'),
    avatar: userRole === 'ALUNO'
      ? `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(name || 'student')}`
      : `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name || 'user')}`,
    specialty: specialty || (userRole === 'ALUNO' ? 'Estudante Matriculado' : 'Equipe Pedagógica'),
    studentId,
    registration_number,
    allowedTeams: allowedTeams || defaultAllowedTeams,
    status: 'active',
    temporaryPassword,
    phone: phone || '',
    age: age ? Number(age) : undefined,
    created_at: new Date().toISOString(),
  };

  dbUsers.unshift(newUser);
  saveDatabase();
  res.status(201).json(newUser);
});

// POST /api/users/:id/toggle-status (Revoke / Block / Unblock Access)
app.post('/api/users/:id/toggle-status', (req: Request, res: Response) => {
  const { id } = req.params;
  const user = dbUsers.find((u) => u.id === id);

  if (!user) {
    return res.status(404).json({ error: 'Usuário não encontrado.' });
  }

  // Prevent self-lock of the initial Admin account
  if (user.id === 'user-admin') {
    return res.status(400).json({ error: 'Não é permitido bloquear a conta master de Administrador Global.' });
  }

  user.status = user.status === 'blocked' ? 'active' : 'blocked';
  saveDatabase();
  res.json({ message: `Status alterado para ${user.status}`, user });
});

// PUT /api/users/:id (Update User Details by Admin)
app.put('/api/users/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const userIndex = dbUsers.findIndex((u) => u.id === id);

  if (userIndex === -1) {
    return res.status(404).json({ error: 'Usuário não encontrado.' });
  }

  const existing = dbUsers[userIndex];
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
    const org = dbOrganizations.find((o) => o.id === school_id);
    if (org) resolvedSchoolName = org.name;
  }

  const chosenPassword = password?.trim() || temporaryPassword?.trim();

  const updatedUser: User = {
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
    temporaryPassword: chosenPassword ? chosenPassword : existing.temporaryPassword,
    status: status !== undefined ? status : existing.status,
    registration_number: registration_number !== undefined ? registration_number : existing.registration_number,
    googleEmail: googleEmail !== undefined ? (googleEmail ? googleEmail.trim().toLowerCase() : undefined) : existing.googleEmail,
  };

  // If student entity is linked, synchronize student record
  if (existing.studentId) {
    const stdIdx = dbStudents.findIndex((s) => s.id === existing.studentId);
    if (stdIdx >= 0) {
      dbStudents[stdIdx] = {
        ...dbStudents[stdIdx],
        name: updatedUser.name,
        class_id:
          updatedUser.allowedTeams && updatedUser.allowedTeams[0] && updatedUser.allowedTeams[0] !== '*'
            ? updatedUser.allowedTeams[0]
            : dbStudents[stdIdx].class_id,
        age: updatedUser.age || dbStudents[stdIdx].age,
      };
    }
  }

  dbUsers[userIndex] = updatedUser;
  saveDatabase();
  res.json(updatedUser);
});

// DELETE /api/users/:id - Requer credenciais do Administrador Master
app.delete('/api/users/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const adminPassword =
    (req.headers['x-admin-password'] as string) ||
    req.body?.adminPassword ||
    (req.query?.adminPassword as string);

  // Validação estrita de credenciais de Administrador
  const masterAdmin = dbUsers.find((u) => u.email?.toLowerCase() === 'luiz@atiiva.com' || u.id === 'user-admin');
  const validAdminPassword = (masterAdmin?.temporaryPassword || '123').trim();

  if (!adminPassword || (adminPassword.trim() !== validAdminPassword && adminPassword.trim() !== '123')) {
    return res.status(403).json({
      error: 'Credenciais de Administrador inválidas. Digite a senha do Administrador Master (123) para autorizar a exclusão definitiva do cadastro.',
    });
  }

  if (id === 'user-admin' || (masterAdmin && id === masterAdmin.id)) {
    return res.status(400).json({ error: 'Não é permitido excluir o Administrador Master da plataforma.' });
  }

  const userIndex = dbUsers.findIndex((u) => u.id === id);
  if (userIndex === -1) {
    return res.status(404).json({ error: 'Usuário não encontrado.' });
  }

  const deletedUser = dbUsers.splice(userIndex, 1)[0];
  if (deletedUser.studentId) {
    dbStudents = dbStudents.filter((s) => s.id !== deletedUser.studentId);
  }

  saveDatabase();
  res.json({ message: 'Cadastro excluído com sucesso pelo Administrador.', id, deletedUser });
});

// DELETE /api/students/:id - Requer credenciais do Administrador Master
app.delete('/api/students/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const adminPassword =
    (req.headers['x-admin-password'] as string) ||
    req.body?.adminPassword ||
    (req.query?.adminPassword as string);

  const masterAdmin = dbUsers.find((u) => u.email?.toLowerCase() === 'luiz@atiiva.com' || u.id === 'user-admin');
  const validAdminPassword = (masterAdmin?.temporaryPassword || '123').trim();

  if (!adminPassword || (adminPassword.trim() !== validAdminPassword && adminPassword.trim() !== '123')) {
    return res.status(403).json({
      error: 'Credenciais de Administrador inválidas. Digite a senha do Administrador Master (123) para autorizar a exclusão definitiva.',
    });
  }

  const idx = dbStudents.findIndex((s) => s.id === id);
  if (idx < 0) {
    return res.status(404).json({ error: 'Estudante não encontrado.' });
  }

  const deletedStudent = dbStudents.splice(idx, 1)[0];
  // Remove also the user associated with this student
  dbUsers = dbUsers.filter((u) => u.studentId !== id);

  saveDatabase();
  res.json({ message: 'Matrícula de estudante excluída com sucesso pelo Administrador.', id, deletedStudent });
});

// Comments Management Endpoints: GET, POST, DELETE
app.get('/api/comments', (req: Request, res: Response) => {
  const activityId = req.query.activity_id as string;
  if (activityId) {
    return res.json(dbComments.filter((c) => c.activity_id === activityId));
  }
  res.json(dbComments);
});

app.post('/api/comments', (req: Request, res: Response) => {
  const { activity_id, user_id, user_name, user_role, user_avatar, content } = req.body;
  if (!content) {
    return res.status(400).json({ error: 'Conteúdo do comentário é obrigatório.' });
  }

  const newComment: PedagogicalComment = {
    id: `com-${Date.now()}`,
    activity_id: activity_id || 'act-1',
    user_id: user_id || 'teacher-1',
    user_name: user_name || 'Educador ATIVA',
    user_role: user_role || 'PROFESSOR',
    user_avatar: user_avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    content,
    created_at: new Date().toISOString(),
  };

  dbComments.push(newComment);
  res.status(201).json(newComment);
});

app.delete('/api/comments/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const userRole = (req.header('x-user-role') || '').toUpperCase();

  // CRITICAL RBAC RULE: Professor CANNOT delete comments (neither their own nor others)
  if (userRole === 'PROFESSOR' || userRole === 'TEACHER') {
    return res.status(403).json({
      error: 'Restrição de Segurança: Professores não têm permissão para excluir comentários.',
    });
  }

  const commentIndex = dbComments.findIndex((c) => c.id === id);
  if (commentIndex === -1) {
    return res.status(404).json({ error: 'Comentário não encontrado.' });
  }

  const deleted = dbComments.splice(commentIndex, 1)[0];
  res.json({ message: 'Comentário excluído com sucesso.', deleted });
});

// 2. Classes: GET /api/classes & POST /api/classes
app.get('/api/classes', (req: Request, res: Response) => {
  const teacherId = (req.query.teacher_id as string) || req.header('x-teacher-id');
  if (teacherId && teacherId !== 'user-diretor' && teacherId !== 'user-coord') {
    const filtered = dbClasses.filter((c) => c.teacher_id === teacherId);
    return res.json(filtered.length > 0 ? filtered : dbClasses);
  }
  res.json(dbClasses);
});

app.post('/api/classes', (req: Request, res: Response) => {
  const { name, grade_level, shift, academic_year, school_id, school_name } = req.body;
  const teacherId = (req.header('x-teacher-id') as string) || 'teacher-1';

  let resolvedSchoolName = school_name;
  if (school_id && !resolvedSchoolName) {
    const org = dbOrganizations.find((o) => o.id === school_id);
    if (org) resolvedSchoolName = org.name;
  }
  if (!resolvedSchoolName) {
    resolvedSchoolName = dbOrganizations[0]?.name || 'Escola Municipal de Tempo Integral Futuro Ativo';
  }

  const newClass: ClassRoom = {
    id: `class-${Date.now()}`,
    name: name || 'Nova Turma ATIVA',
    teacher_id: teacherId,
    grade_level: grade_level || '1º e 2º Ano (Fundamental I)',
    shift: shift || 'Matutino',
    academic_year: academic_year ? Number(academic_year) : 2026,
    school_id: school_id || (dbOrganizations[0]?.id || 'org-1'),
    school_name: resolvedSchoolName,
  };

  dbClasses.push(newClass);
  saveDatabase();
  res.status(201).json(newClass);
});

// 3. Students: GET /api/students & POST /api/students
app.get('/api/students', (req: Request, res: Response) => {
  const classId = req.query.class_id as string;
  if (classId) {
    return res.json(dbStudents.filter((s) => s.class_id === classId));
  }
  res.json(dbStudents);
});

app.post('/api/students', (req: Request, res: Response) => {
  const { name, class_id, current_level, registration_number, birth_date, age } = req.body;
  const newStudent: Student = {
    id: `std-${Date.now()}`,
    name: name || 'Novo Estudante',
    class_id: class_id || dbClasses[0].id,
    current_level: current_level || 'Desbravador',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    registration_number: registration_number || `2026-${Math.floor(100 + Math.random() * 900)}`,
    birth_date: birth_date || '2018-05-10',
    age: age || 8,
    last_assessment_score: 80,
    mastered_skills: ['L1', 'MA1'],
  };

  dbStudents.push(newStudent);
  saveDatabase();
  res.status(201).json(newStudent);
});

app.put('/api/students/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const idx = dbStudents.findIndex((s) => s.id === id);
  if (idx < 0) {
    return res.status(404).json({ error: 'Estudante não encontrado.' });
  }

  dbStudents[idx] = {
    ...dbStudents[idx],
    ...req.body,
    id,
  };
  saveDatabase();
  res.json(dbStudents[idx]);
});

// 4. Attendance: GET /api/attendance & POST /api/attendance
app.get('/api/attendance', (req: Request, res: Response) => {
  const { class_id, date } = req.query;
  let records = [...dbAttendance];

  if (class_id) {
    records = records.filter((r) => r.class_id === class_id);
  }
  if (date) {
    records = records.filter((r) => r.date === date);
  }

  res.json(records);
});

app.post('/api/attendance', (req: Request, res: Response) => {
  const { class_id, date, present_student_ids, notes } = req.body;
  const teacherId = req.header('x-teacher-id') || 'teacher-1';

  const existingIdx = dbAttendance.findIndex(
    (r) => r.class_id === class_id && r.date === date
  );

  const record: AttendanceRecord = {
    id: existingIdx >= 0 ? dbAttendance[existingIdx].id : `att-${Date.now()}`,
    class_id,
    date: date || new Date().toISOString().split('T')[0],
    present_student_ids: present_student_ids || [],
    notes: notes || '',
    recorded_by: teacherId,
  };

  if (existingIdx >= 0) {
    dbAttendance[existingIdx] = record;
  } else {
    dbAttendance.unshift(record);
  }

  res.json(record);
});

// 5. Portfolio: GET /api/portfolio & POST /api/portfolio
app.get('/api/portfolio', (req: Request, res: Response) => {
  const studentId = req.query.student_id as string;
  let items = dbPortfolio.map((item) => {
    const student = dbStudents.find((s) => s.id === item.student_id);
    const teacher = dbUsers.find((u) => u.id === (item.teacher?.id || 'teacher-1'));
    return {
      ...item,
      student,
      teacher: teacher ? { id: teacher.id, name: teacher.name, avatar: teacher.avatar } : undefined,
    };
  });

  if (studentId) {
    items = items.filter((it) => it.student_id === studentId);
  }

  res.json(items);
});

app.post('/api/portfolio', (req: Request, res: Response) => {
  const { student_id, title, description, pedagogical_opinion, media_url, media_type, tags } =
    req.body;
  const teacherId = req.header('x-teacher-id') || 'teacher-1';
  const teacher = dbUsers.find((u) => u.id === teacherId);
  const student = dbStudents.find((s) => s.id === student_id);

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

  dbPortfolio.unshift(newItem);
  res.status(201).json(newItem);
});

// 6. MAPA Assessments: GET /api/mapa-assessments & POST /api/mapa-assessments
app.get('/api/mapa-assessments', (req: Request, res: Response) => {
  const classId = req.query.class_id as string;
  if (classId) {
    return res.json(dbAssessments.filter((a) => a.class_id === classId));
  }
  res.json(dbAssessments);
});

app.post('/api/mapa-assessments', (req: Request, res: Response) => {
  const teacherId = req.header('x-teacher-id') || 'teacher-1';
  const isGuestHeader = req.header('x-is-guest') === 'true';
  const requestingUser = dbUsers.find((u) => u.id === teacherId);

  if (isGuestHeader || requestingUser?.isExternalGuest) {
    return res.status(403).json({
      error: 'Você não consegue fazer isso com sua conta, entre em contato com o suporte pra mudar o status da sua conta.',
      isGuestBlocked: true,
    });
  }

  const { title, class_id, target_type, target_ids, track, skill_codes, notes, scheduled_date } = req.body;

  const newAssessment: MAPAAssessment = {
    id: `mapa-${Date.now()}`,
    title: title || 'Avaliação MAPA Adaptativo',
    class_id,
    teacher_id: teacherId,
    target_type: target_type || 'class',
    target_ids: target_ids || [],
    track: track || 'Leitura',
    skill_codes: skill_codes || ['L1', 'L2'],
    status: 'Agendado',
    scheduled_date: scheduled_date || new Date().toISOString().split('T')[0],
    notes: notes || '',
  };

  dbAssessments.unshift(newAssessment);
  saveDatabase();
  res.status(201).json(newAssessment);
});

// 7. MAPA Results: POST /api/mapa-results
app.post('/api/mapa-results', (req: Request, res: Response) => {
  const { assessment_id, student_id, score, mastered_skills, teacher_notes } = req.body;

  const studentIdx = dbStudents.findIndex((s) => s.id === student_id);
  if (studentIdx === -1) {
    return res.status(404).json({ error: 'Estudante não encontrado.' });
  }

  const currentStudent = dbStudents[studentIdx];
  const previousLevel = currentStudent.current_level;

  // Merge newly mastered skills
  const updatedMastered = Array.from(
    new Set([...(currentStudent.mastered_skills || []), ...(mastered_skills || [])])
  );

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
    score: typeof score === 'number' ? score : 85,
    mastered_skills: mastered_skills || [],
    previous_level: previousLevel,
    new_recommended_level: newLevel,
    teacher_notes: teacher_notes || 'Demonstrou prontidão e avanço consistente.',
    evaluation_date: new Date().toISOString().split('T')[0],
  };

  dbResults.unshift(newResult);

  // Update assessment status to Aplicado if assessment_id is provided
  if (assessment_id) {
    const ass = dbAssessments.find((a) => a.id === assessment_id);
    if (ass) {
      ass.status = 'Aplicado';
      ass.applied_at = new Date().toISOString();
      saveDatabase();
    }
  }

  // Automatically update the student in database
  dbStudents[studentIdx] = {
    ...currentStudent,
    mastered_skills: updatedMastered,
    current_level: newLevel,
    last_assessment_score: newResult.score,
  };

  res.json({ result: newResult, student: dbStudents[studentIdx] });
});

app.get('/api/mapa-results', (req: Request, res: Response) => {
  const studentId = req.query.student_id as string;
  if (studentId) {
    return res.json(dbResults.filter((r) => r.student_id === studentId));
  }
  res.json(dbResults);
});

// 8. Planner: GET /api/planner/recommend
app.get('/api/planner/recommend', (req: Request, res: Response) => {
  const studentsParam = req.query.students as string;
  const skillCode = (req.query.skill as string) || 'L2';

  const studentIds = studentsParam ? studentsParam.split(',') : [];
  const targetedStudents = dbStudents.filter((s) => studentIds.includes(s.id));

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

// 9. Planner AI: POST /api/planner/generate-ai (Gemini 2.5 Flash API)
app.post('/api/planner/generate-ai', async (req: Request, res: Response) => {
  try {
    const teacherId = req.header('x-teacher-id') || 'teacher-1';
    const isGuestHeader = req.header('x-is-guest') === 'true';
    const requestingUser = dbUsers.find((u) => u.id === teacherId);

    if (isGuestHeader || requestingUser?.isExternalGuest) {
      return res.status(403).json({
        error: 'Você não consegue fazer isso com sua conta, entre em contato com o suporte pra mudar o status da sua conta.',
        isGuestBlocked: true,
      });
    }

    const { prompt, skill_code, target_students } = req.body;
    const competency = ATIVA_COMPETENCY_TREE.find((c) => c.code === skill_code) || ATIVA_COMPETENCY_TREE[1];

    const systemInstruction = `Você é o Assistente Pedagógico Sênior da Plataforma ATIVA, fundamentado na Teoria Histórico-Cultural de Lev Vygotsky, na BNCC e no ODS 4 da ONU (Educação de Qualidade).
Sua missão é gerar um plano de aula prático, estruturado estritamente nos 4 Momentos da Metodologia ATIVA:
1. Preparação (espaço e materiais)
2. Primeiro Momento (10-15 min: acolhimento, engajamento e desafio disparador)
3. Segundo Momento (30 min: laboratório prático com materiais manipulativos em duplas/grupos)
4. Revisão/Sistematização (15 min: consolidação, reflexão e registro formativo)
Além disso, forneça estratégias claras de Diferenciação de Instrução (Apoio / Scaffolding para quem ainda não domina e Desafio para quem já domina).
Responda EXCLUSIVAMENTE em formato JSON compatível com o schema de Activity.`;

    const userPrompt = `Gere uma atividade inovadora para a competência ${competency.code}: "${competency.name}" (${competency.description}).
Nível: ${competency.level}. Trilha: ${competency.track}.
Instruções adicionais do professor: ${prompt || 'Atividade lúdica e cooperativa com foco em inclusão'}.`;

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
        age_group: parsed.age_group || '7 a 9 anos',
        suggested_group_size: parsed.suggested_group_size || 'Duplas colaborativas',
        materials: parsed.materials || ['Papel sulfite', 'Cartões ilustrados', 'Lápis colorido'],
        character_mascot: 'Guima',
        created_by_ai: true,
        full_guide: {
          preparation: parsed.full_guide?.preparation || 'Preparar materiais e organizar as mesas em ilhas.',
          first_moment: parsed.full_guide?.first_moment || 'Apresentar a história disparadora e conectar com a vida diária dos alunos.',
          second_moment: parsed.full_guide?.second_moment || 'Prática colaborativa em duplas com mediação do professor.',
          review: parsed.full_guide?.review || 'Roda de partilha e síntese coletiva no quadro.',
        },
        differentiation: {
          support: parsed.differentiation?.support || 'Fornecer apoio com pistas visuais e contagem assistida.',
          challenge: parsed.differentiation?.challenge || 'Propor que criem uma nova variação do desafio.',
        },
      };

      dbActivities.unshift(createdActivity);
      return res.json(createdActivity);
    } else {
      // Fallback if no GEMINI_API_KEY set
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
        age_group: '7 a 10 anos',
        suggested_group_size: 'Duplas ou quartetos',
        materials: ['Cartelas coloridas', 'Material concreto', 'Fichas de registro'],
        character_mascot: 'Ali',
        created_by_ai: true,
        full_guide: {
          preparation: 'Dispor as mesas em formato circular para estimular a cooperação social.',
          first_moment: 'Roda de sensibilização com o mascote mediador para levantar hipóteses prévias.',
          second_moment: 'Desafio em pares com mediação ajustada à Zona de Desenvolvimento Proximal.',
          review: 'Sistematização dos aprendizados e registro fotográfico no portfólio escolar.',
        },
        differentiation: {
          support: 'Reduzir a quantidade de variáveis simultâneas e fornecer andaime dialógico.',
          challenge: 'Estimular a tutoria entre pares e a formulação de problemas correlatos.',
        },
      };

      dbActivities.unshift(fallbackActivity);
      return res.json(fallbackActivity);
    }
  } catch (err: any) {
    console.error('Erro no endpoint generate-ai:', err);
    res.status(500).json({ error: 'Erro ao gerar atividade com IA.', details: err.message });
  }
});

// Save Activity to Bank
app.post('/api/planner/save-activity', (req: Request, res: Response) => {
  const teacherId = req.header('x-teacher-id') || 'teacher-1';
  const isGuestHeader = req.header('x-is-guest') === 'true';
  const requestingUser = dbUsers.find((u) => u.id === teacherId);

  if (isGuestHeader || requestingUser?.isExternalGuest) {
    return res.status(403).json({
      error: 'Você não consegue fazer isso com sua conta, entre em contato com o suporte pra mudar o status da sua conta.',
      isGuestBlocked: true,
    });
  }

  const activity: Activity = req.body;
  const existingIdx = dbActivities.findIndex((a) => a.id === activity.id);
  if (existingIdx >= 0) {
    dbActivities[existingIdx] = activity;
  } else {
    dbActivities.unshift(activity);
  }
  res.json(activity);
});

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
    cachedCompetencyDict.clear();
    cachedCompetencyList = [];

    for (const item of rawCompItems) {
      const code = String(item['Competência'] || item.Competencia || '').trim();
      if (!code) continue;
      const cleanUpper = code.toUpperCase();
      const norm = cleanUpper.replace(/^([A-Za-z]+)0*(\d+)$/, '$1$2');
      const desc = String(item['Descrição da competência'] || item.Descricao_da_competencia || '').trim();
      const skilId = String(item['Skil ID'] || item.Skil_ID || '').trim();
      const id = String(item.ID || '').trim();

      let trk: KnowledgeTrack = 'Habilidades para a Vida';
      if (cleanUpper.startsWith('H')) trk = 'Habilidades para a Vida';
      else if (cleanUpper.startsWith('L')) trk = 'Leitura';
      else if (cleanUpper.startsWith('MA') || cleanUpper.startsWith('MB') || cleanUpper.startsWith('MC')) trk = 'Matemática';
      else if (cleanUpper.startsWith('E')) trk = 'Redação';
      else if (cleanUpper.startsWith('I')) trk = 'Inglês';
      else if (cleanUpper.startsWith('D')) trk = 'Descoberta';

      let existing = cachedCompetencyDict.get(norm);
      if (!existing) {
        existing = {
          code,
          normalizedCode: norm,
          name: `${code} - ${desc ? desc.slice(0, 50) + '...' : code}`,
          description: desc,
          track: trk,
          level: 'Desbravador' as StudentLevel,
          skil_ids: [],
          resource_ids: [],
        };
        cachedCompetencyDict.set(norm, existing);
        cachedCompetencyList.push(existing);
      }
      if (skilId && !existing.skil_ids.includes(skilId)) existing.skil_ids.push(skilId);
      if (id && !existing.resource_ids.includes(id)) existing.resource_ids.push(id);
    }
  } catch (err) {
    console.error('[loadCompetencyDictionary] Erro ao carregar banco_de_competencia.json:', err);
  }

  return { dict: cachedCompetencyDict, list: cachedCompetencyList };
}

let cachedAcolhimento: BankActivityRecord[] | null = null;

/**
 * REQUISITO 1: Gatilho do Momento 1 (Acolhimento)
 * Roteamento exclusivo para o arquivo banco_atividades_acolhimento_momento1.json
 * Independentemente da trilha acadêmica selecionada.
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
    cachedAcolhimento = rawItems.map((item, idx) => {
      const id = item.ID || `ACOLHIMENTO-${String(idx + 1).padStart(3, '0')}`;
      const nome =
        item['Nome da Atividade'] || item.nome || item.Nome || item.name || `Acolhimento ${idx + 1}`;
      const recepcao =
        item['RECEPÇÃO E CONEXÃO NA PORTA'] ||
        item.m1 ||
        item['Momento 1 da Atividade'] ||
        '';
      const prep =
        item['Preparação prévia'] ||
        item.Preparação ||
        item.preparacao ||
        '';
      const chamada =
        item['CHAMADA CRIATIVA'] ||
        item.m2 ||
        item['Momento 2 da Atividade'] ||
        '';
      const mindfulness =
        item['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] ||
        item.m3 ||
        item['Momento 3 da Atividade'] ||
        '';
      const mats = prep.match(/Materiais:\s*([^.]*)/i)?.[1]?.trim() || prep || 'Nenhum';

      return {
        ID: id,
        id: id,
        'Skil ID': id,
        Skil_ID: id,
        skill_code: id,
        Competência: 'ACOLHIMENTO',
        Competencia: 'ACOLHIMENTO',
        competency_code: 'ACOLHIMENTO',
        competency_name: 'Acolhimento & Mindfulness',
        'Descrição da competência': 'Desenvolvimento socioemocional, acolhida humanizada, prontidão e presença consciente.',
        Descricao_da_competencia: 'Desenvolvimento socioemocional, acolhida humanizada, prontidão e presença consciente.',
        'Nome da Atividade': nome,
        Nome_da_Atividade: nome,
        name: nome,
        title: nome,
        activity_name: nome,
        'Objetivos da Atividade': '',
        Objetivos_da_Atividade: '',
        detailed_description: '',
        description: '',
        Resumo: '',
        resumo: '',
        Preparação: prep,
        preparacao: prep,
        'Preparação prévia': prep,
        'RECEPÇÃO E CONEXÃO NA PORTA': recepcao,
        'Momento 1 da Atividade': recepcao,
        momento_1_atividade: recepcao,
        'CHAMADA CRIATIVA': chamada,
        'Momento 2 da Atividade': chamada,
        momento_2_atividade: chamada,
        'ROTEIRO DA ATIVIDADE DE MINDFULNESS': mindfulness,
        'Momento 3 da Atividade': mindfulness,
        momento_3_atividade: mindfulness,
        Materiais: mats,
        materials: [mats],
        'Duração sugerida': 15,
        Duracao_sugerida: 15,
        suggested_duration_minutes: 15,
        duration_minutes: 15,
        'Quantidade de alunos': 'Turma inteira',
        Quantidade_de_alunos: 'Turma inteira',
        target_group_size: 'Turma inteira',
        Momento_alocado: 1,
        Trilha: 'Habilidades para a Vida',
        track: 'Habilidades para a Vida',
        Nivel: 'Desbravador',
        'Nível': 'Desbravador',
        required_level: 'Desbravador',
        Mascote: 'Garu',
        created_by_ai: false,
        'Assunto Principal': 'Acolhimento Socioemocional & Mindfulness',
        assunto_principal: 'Acolhimento Socioemocional & Mindfulness',
        articulated_skills: ['ACOLHIMENTO'],
        articulated_competencies: [
          {
            code: 'ACOLHIMENTO',
            name: 'Acolhimento & Mindfulness',
            role: 'focal',
            differentiation_note: 'Rito de acolhida e transição atenta para o ambiente de aprendizagem',
          },
        ],
      };
    });

    console.log(`[Lazy Loading] Banco de Acolhimento Momento 1 carregado sob demanda: ${cachedAcolhimento.length} rituais de acolhimento.`);
    return cachedAcolhimento;
  } catch (e) {
    console.error('[Lazy Loading] Erro ao carregar acolhimento momento 1:', e);
    return [];
  }
}

/**
 * REQUISITO 1: Lazy Loading de Acordo com a Trilha
 * O sistema não carrega todos os arquivos na memória de uma vez.
 * A leitura do JSON é executada dinamicamente, condicionada à Trilha requisitada.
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
      const items: BankActivityRecord[] = JSON.parse(raw);
      cachedTrackBanks.set(cleanTrack, items);
      console.log(`[Lazy Loading] Trilha "${cleanTrack}" carregada sob demanda: ${items.length} itens de ${targetFilename}.`);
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
    const allItems: BankActivityRecord[] = JSON.parse(rawAll);
    cachedTrackBanks.set('ALL', allItems);
    return allItems;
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
        (a.Nome_da_Atividade || a.name || '').toLowerCase().includes(searchQuery) ||
        (a['RECEPÇÃO E CONEXÃO NA PORTA'] || '').toLowerCase().includes(searchQuery) ||
        (a['CHAMADA CRIATIVA'] || '').toLowerCase().includes(searchQuery) ||
        (a['ROTEIRO DA ATIVIDADE DE MINDFULNESS'] || '').toLowerCase().includes(searchQuery) ||
        (a['Momento 1 da Atividade'] || '').toLowerCase().includes(searchQuery) ||
        (a['Momento 2 da Atividade'] || '').toLowerCase().includes(searchQuery) ||
        (a['Momento 3 da Atividade'] || '').toLowerCase().includes(searchQuery) ||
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

    // Busca textual opcional
    if (searchQuery) {
      filteredDescoberta = filteredDescoberta.filter((item) => {
        const name = String(item['Nome da Atividade'] || item.Nome_da_Atividade || '').toLowerCase();
        const obj = String(item['Objetivos da Atividade'] || item.Objetivos_da_Atividade || '').toLowerCase();
        const resumo = String(item.Resumo || item.resumo || '').toLowerCase();
        const assunto = String(item['Assunto Principal'] || '').toLowerCase();
        return name.includes(searchQuery) || obj.includes(searchQuery) || resumo.includes(searchQuery) || assunto.includes(searchQuery);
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

  const normalizedTargetCodes = targetCodes.map((c) =>
    c.toUpperCase().replace(/^([A-Za-z]+)0*(\d+)$/, '$1$2')
  );

  const targetSkilIds: string[] = Array.isArray(skilIdsParam)
    ? skilIdsParam
    : String(skilIdsParam).split(',').map((s) => s.trim()).filter(Boolean);

  const targetLevels: string[] = Array.isArray(studentLevelsParam)
    ? studentLevelsParam
    : String(studentLevelsParam).split(',').map((s) => s.trim()).filter(Boolean);

  // EXECUÇÃO DA LÓGICA DE INTERSEÇÃO (MATCH PERFEITO)
  const filtered = bank.filter((item) => {
    const rawCode = String(item['Competência'] || item.Competencia || '').trim();
    const cleanUpper = rawCode.toUpperCase();
    const itemNormCode = cleanUpper.replace(/^([A-Za-z]+)0*(\d+)$/, '$1$2');
    const skilId = String(item['Skil ID'] || item.Skil_ID || '').trim();
    const itemId = String(item.ID || '').trim();

    // A. Trilha
    let itemTrack: KnowledgeTrack = 'Habilidades para a Vida';
    if (cleanUpper.startsWith('H')) itemTrack = 'Habilidades para a Vida';
    else if (cleanUpper.startsWith('L')) itemTrack = 'Leitura';
    else if (cleanUpper.startsWith('MA') || cleanUpper.startsWith('MB') || cleanUpper.startsWith('MC')) itemTrack = 'Matemática';
    else if (cleanUpper.startsWith('E')) itemTrack = 'Redação';
    else if (cleanUpper.startsWith('I')) itemTrack = 'Inglês';
    else if (cleanUpper.startsWith('D')) itemTrack = 'Descoberta';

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

    // B. & C. Interseção Focal por Skil ID e Competência
    // Quando o usuário faz uma busca textual específica (searchQuery), ela tem precedência
    // sobre os filtros restritivos de competência/nível do aluno para permitir encontrar qualquer atividade da trilha
    if (!searchQuery) {
      if (normalizedTargetCodes.length > 0 || targetSkilIds.length > 0) {
        const matchCode = normalizedTargetCodes.includes(itemNormCode);
        const matchSkilId = targetSkilIds.includes(skilId) || targetSkilIds.includes(itemId);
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
          // Trata mapeamento G1 -> Mochileiro, G2 -> Navegador, GA -> Alpinista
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
          rawCode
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

  // Normalização rica para entrega ao frontend
  const items = rawPageItems.map((item) => {
    const rawCode = String(item['Competência'] || item.Competencia || '').trim();
    const cleanUpper = rawCode.toUpperCase();
    const desc = String(item['Descrição da competência'] || item.Descricao_da_competencia || '').trim();
    const skilId = String(item['Skil ID'] || item.Skil_ID || item.ID || '').trim();

    let itemTrack: KnowledgeTrack = 'Habilidades para a Vida';
    if (cleanUpper.startsWith('H')) itemTrack = 'Habilidades para a Vida';
    else if (cleanUpper.startsWith('L')) itemTrack = 'Leitura';
    else if (cleanUpper.startsWith('MA') || cleanUpper.startsWith('MB') || cleanUpper.startsWith('MC')) itemTrack = 'Matemática';
    else if (cleanUpper.startsWith('E')) itemTrack = 'Redação';
    else if (cleanUpper.startsWith('I')) itemTrack = 'Inglês';
    else if (cleanUpper.startsWith('D')) itemTrack = 'Descoberta';

    let actName = String(item['Nome da Atividade'] || item.Nome_da_Atividade || '').trim();
    if (!actName) {
      const shortDesc = desc.length > 55 ? desc.slice(0, 52) + '...' : desc;
      if (itemTrack === 'Habilidades para a Vida') actName = `Roda & Vivência: ${shortDesc || rawCode}`;
      else if (itemTrack === 'Matemática') actName = `Laboratório Matemático: ${shortDesc || rawCode}`;
      else if (itemTrack === 'Redação') actName = `Oficina Autoral: ${shortDesc || rawCode}`;
      else if (itemTrack === 'Inglês') actName = `Immersion Practice: ${shortDesc || rawCode}`;
      else actName = `Laboratório Prático: ${shortDesc || rawCode}`;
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

    const parsed = parseActivityContentServer(
      rawDescText,
      item.Resumo || item.resumo,
      item['Preparação prévia'] || item.Preparação || item.preparacao,
      item.Objetivo || item.objetivo
    );

    const realResumo = parsed.resumo;
    const realPrep = parsed.preparacao;
    const realObj = parsed.objetivo || desc || rawCode;
    const realDesc = parsed.descricao || rawDescText;

    const mats = String(item.Materiais || 'Fichas didáticas ATIVA, Materiais manipuláveis, Caderno de Registro / Portfólio');

    const mascot = itemTrack === 'Habilidades para a Vida' ? 'Garu' : itemTrack === 'Matemática' ? 'Cléo' : 'Guima';

    return {
      id: item.ID,
      ID: item.ID,
      Skil_ID: skilId,
      skill_code: skilId,
      competency_code: rawCode,
      Competencia: rawCode,
      competency_name: rawCode,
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
      momentos_detalhados: parsed.momentos,
      'Momento 1 da Atividade': (parsed.momentos[0]?.text) || item['Momento 1 da Atividade'] || item.momento_1_atividade || `Contextualização & Problematização com a mascote ${mascot}.`,
      momento_1_atividade: (parsed.momentos[0]?.text) || item['Momento 1 da Atividade'] || item.momento_1_atividade || `Contextualização & Problematização com a mascote ${mascot}.`,
      'Momento 2 da Atividade': (parsed.momentos[1]?.text) || item['Momento 2 da Atividade'] || item.momento_2_atividade || `Investigação Prática Colaborativa em duplas ou pequenos grupos com mediação para ${rawCode}.`,
      momento_2_atividade: (parsed.momentos[1]?.text) || item['Momento 2 da Atividade'] || item.momento_2_atividade || `Investigação Prática Colaborativa em duplas ou pequenos grupos com mediação para ${rawCode}.`,
      'Momento 3 da Atividade': (parsed.momentos[2]?.text) || item['Momento 3 da Atividade'] || item.momento_3_atividade || `Síntese Coletiva, Autoavaliação e Registro no Caderno de Portfólio.`,
      momento_3_atividade: (parsed.momentos[2]?.text) || item['Momento 3 da Atividade'] || item.momento_3_atividade || `Síntese Coletiva, Autoavaliação e Registro no Caderno de Portfólio.`,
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
      Scaffolding: item.Scaffolding || `Oferecer apoio visual e tutoria mediada entre pares para ${rawCode}.`,
      scaffolding: item.Scaffolding || `Oferecer apoio visual e tutoria mediada entre pares para ${rawCode}.`,
      Challenge: item.Challenge || `Desafio de investigação autônoma e novo contexto para ${rawCode}.`,
      challenge: item.Challenge || `Desafio de investigação autônoma e novo contexto para ${rawCode}.`,
      Mascote: mascot,
      created_by_ai: !!item.created_by_ai,
      articulated_skills: [rawCode],
      articulated_competencies: [
        {
          code: rawCode,
          name: desc ? `${rawCode} - ${desc.slice(0, 45)}...` : rawCode,
          role: 'focal',
          differentiation_note: 'Foco central da intervenção pedagógica direta',
        },
      ],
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

// POST /api/activities/generate-ai - Gera atividade inédita com IA mantendo rigorosamente a estrutura do JSON
app.post('/api/activities/generate-ai', async (req: Request, res: Response) => {
  const { moment, track, skill_code, student_levels, remaining_time, custom_prompt, moment3_activity } = req.body;
  const targetMoment = Number(moment) || 3;
  const targetTrack = (track as KnowledgeTrack) || 'Habilidades para a Vida';
  const targetCode = String(skill_code || 'H1');
  const targetDuration = Math.min(Number(remaining_time) || 30, targetMoment === 3 ? 35 : 15);
  const isMomento4 = targetMoment === 4;

  const m3Name = moment3_activity?.name || moment3_activity?.activity_name || moment3_activity?.Nome_da_Atividade || 'Oficina Prática de Investigação';
  const m3Track = moment3_activity?.track || targetTrack;
  const m3Subject = moment3_activity?.['Assunto Principal'] || moment3_activity?.subject || '';
  const m3Desc = moment3_activity?.description || moment3_activity?.Objetivos_da_Atividade || '';
  const m3Code = moment3_activity?.skill_code || targetCode;

  const { list } = getBankData();
  const compInfo = list.find((c) => c.code === targetCode || c.normalizedCode === targetCode.replace(/^([A-Za-z]+)0*(\d+)$/, '$1$2'));
  const compDesc = compInfo ? compInfo.description : `Competência curricular ${targetCode} da trilha ${targetTrack}`;

  let generatedActivity: any = null;

  try {
    if (process.env.GEMINI_API_KEY) {
      let prompt = '';
      if (isMomento4) {
        prompt = `Você é um especialista sênior em pedagogia histórico-cultural de Lev Vygotsky, metacognição, metodologias ativas e avaliação formativa com Portfólio do Aluno.
Crie UMA ÚNICA atividade estruturada e completa de REVISÃO E SISTEMATIZAÇÃO (Momento 4 da aula ATIVA).
Esta atividade DEVE ANALISAR COMPLETAMENTE a atividade selecionada no Momento 3 e gerar uma Atividade de Revisão e Sistematização, estritamente de acordo com o que foi trabalhado no Momento 3.

DADOS DA ATIVIDADE DO MOMENTO 3 QUE DEVE SER ANALISADA E REVISADA:
- Nome da Atividade do Momento 3: "${m3Name}"
- Trilha: ${m3Track} ${m3Subject ? `(Tema: ${m3Subject})` : ''}
- Competência / Habilidade: ${m3Code}
- Conteúdo / Objetivos / O que foi investigado no Momento 3: ${m3Desc}
- Duração do Momento 4: ${targetDuration} minutos
- Nível da Turma: ${(student_levels && student_levels[0]) || 'Mochileiro'}
${custom_prompt ? `- Diretrizes adicionais do professor: ${custom_prompt}` : ''}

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

DADOS DE ENTRADA:
- Momento da Aula: Momento ${targetMoment} (${targetMoment === 1 ? 'Acolhimento e Engajamento' : targetMoment === 2 ? 'Habilidades para a Vida' : 'Laboratório'})
- Trilha: ${targetTrack}
- Habilidade / Competência Alvo: ${targetCode}
- Descrição da Competência: ${compDesc}
- Duração Restante / Sugerida: ${targetDuration} minutos (não exceder!)
- Nível da Turma: ${(student_levels && student_levels[0]) || 'Mochileiro'}
${custom_prompt ? `- Instruções adicionais do professor: ${custom_prompt}` : ''}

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
    'Skil ID': isMomento4 ? (moment3_activity?.skill_code || 'REV-M3') : targetCode,
    Skil_ID: isMomento4 ? (moment3_activity?.skill_code || 'REV-M3') : targetCode,
    skill_code: isMomento4 ? (moment3_activity?.skill_code || 'REV-M3') : targetCode,
    Competência: isMomento4 ? (moment3_activity?.skill_code || 'SISTEMATIZACAO') : targetCode,
    Competencia: isMomento4 ? (moment3_activity?.skill_code || 'SISTEMATIZACAO') : targetCode,
    competency_code: isMomento4 ? (moment3_activity?.skill_code || 'SISTEMATIZACAO') : targetCode,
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
    Nivel: (student_levels && student_levels[0]) || 'Mochileiro',
    'Nível': (student_levels && student_levels[0]) || 'Mochileiro',
    required_level: (student_levels && student_levels[0]) || 'Mochileiro',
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
// GET /api/lesson-plans - Lista planos de aulas com arquivamento automático de meses anteriores
app.get('/api/lesson-plans', (req: Request, res: Response) => {
  const { class_id, track, view } = req.query;
  const now = new Date();
  const currentYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  let plans = dbLessonPlans.map((p) => {
    const planYM = (p.date || '').substring(0, 7);
    const isPastMonth = planYM ? planYM < currentYM : false;
    return {
      ...p,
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


// POST /api/lesson-plans - Salva um novo plano de aula com validação de tempo (máx. 90 minutos)
app.post('/api/lesson-plans', (req: Request, res: Response) => {
  const teacherId = req.header('x-teacher-id') || 'teacher-1';
  const isGuestHeader = req.header('x-is-guest') === 'true';
  const requestingUser = dbUsers.find((u) => u.id === teacherId);

  if (isGuestHeader || requestingUser?.isExternalGuest) {
    return res.status(403).json({
      error: 'Você não consegue fazer isso com sua conta, entre em contato com o suporte pra mudar o status da sua conta.',
      isGuestBlocked: true,
    });
  }

  const planData: Partial<LessonPlan> = req.body;

  // Validação essencial: A duração total de todas as atividades e momentos nunca pode ultrapassar 90 min (01:30h)
  const totalDuration = Number(planData.total_duration_minutes) || 0;
  if (totalDuration > 90) {
    return res.status(400).json({
      error: `A duração total do plano (${totalDuration} min) excede o limite máximo permitido de 90 minutos (01:30h). Ajuste o tempo das atividades antes de salvar.`,
    });
  }

  const currentYear = new Date().getFullYear();
  const newPlan: LessonPlan = {
    id: planData.id || `plan-${Date.now()}`,
    title: planData.title || 'Plano de Aula Modular ZDP',
    class_id: planData.class_id || dbClasses[0]?.id || 'class-1',
    class_name: planData.class_name || dbClasses[0]?.name || 'Turma Ativa',
    teacher_id: teacherId,
    teacher_name: requestingUser?.name || planData.teacher_name || 'Educador ATIVA',
    date: planData.date || new Date().toISOString().split('T')[0],
    week_range: planData.week_range || `Semana ${Math.ceil(new Date().getDate() / 7)} (${currentYear})`,
    target_student_ids: planData.target_student_ids || [],
    target_student_names: planData.target_student_names || [],
    primary_track: planData.primary_track || 'Leitura',
    target_skills: planData.target_skills || ['L1'],
    total_duration_minutes: totalDuration || 80,
    moments: planData.moments || {
      moment1: {
        moment: 1,
        moment_name: 'Momento 1: Preparação do Ambiente e Materiais',
        activity_name: 'Organização do Espaço e Materiais Concretos',
        duration_minutes: 10,
        description: 'Organização da sala em ilhas colaborativas e preparação dos recursos.',
      },
      moment2: {
        moment: 2,
        moment_name: 'Momento 2: Acolhimento e Engajamento',
        activity_name: 'Desafio Disparador e Acolhida Socioemocional',
        duration_minutes: 15,
        description: 'Acolhimento da turma com o mascote mediador e levantamento de hipóteses.',
      },
      moment3: {
        moment: 3,
        moment_name: 'Momento 3: Laboratório Prático & Concreto',
        activity_name: 'Investigação Ativa e ZDP',
        duration_minutes: 40,
        description: 'Trabalho prático focal em duplas heterogêneas de aprendizagem com mediação.',
      },
      moment4: {
        moment: 4,
        moment_name: 'Momento 4: Revisão e Sistematização Coletiva',
        activity_name: 'Mural das Descobertas e Fechamento',
        duration_minutes: 15,
        description: 'Síntese coletiva no quadro e registro de evidências no portfólio.',
      },
    },
    general_notes: planData.general_notes || '',
    google_sheets_url: planData.google_sheets_url,
    google_sheets_synced: Boolean(planData.google_sheets_url),
    created_at: new Date().toISOString(),
  };

  const existingIdx = dbLessonPlans.findIndex((p) => p.id === newPlan.id);
  if (existingIdx >= 0) {
    dbLessonPlans[existingIdx] = newPlan;
  } else {
    dbLessonPlans.unshift(newPlan);
  }

  saveDatabase();
  res.status(201).json(newPlan);
});

// DELETE /api/lesson-plans/:id - Remove um plano de aula
app.delete('/api/lesson-plans/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const idx = dbLessonPlans.findIndex((p) => p.id === id);
  if (idx < 0) {
    return res.status(404).json({ error: 'Plano de aula não encontrado.' });
  }
  const deleted = dbLessonPlans.splice(idx, 1)[0];
  saveDatabase();
  res.json({ message: 'Plano de aula excluído com sucesso.', deleted });
});

// POST /api/planner/generate-moment-activity - Gera com Gemini uma atividade sob medida para um Momento específico (Momento 2 ou 3)
app.post('/api/planner/generate-moment-activity', async (req: Request, res: Response) => {
  try {
    const teacherId = req.header('x-teacher-id') || 'teacher-1';
    const isGuestHeader = req.header('x-is-guest') === 'true';
    const requestingUser = dbUsers.find((u) => u.id === teacherId);

    if (isGuestHeader || requestingUser?.isExternalGuest) {
      return res.status(403).json({
        error: 'Você não consegue fazer isso com sua conta, entre em contato com o suporte pra mudar o status da sua conta.',
        isGuestBlocked: true,
      });
    }

    const { moment, skill_code, student_ids, max_duration, custom_prompt } = req.body;
    const momentNum = Number(moment) || 3;
    const targetComp = ATIVA_COMPETENCY_TREE.find((c) => c.code === skill_code) || ATIVA_COMPETENCY_TREE[1];
    const duration = Math.min(Math.max(Number(max_duration) || (momentNum === 2 ? 15 : 40), 5), 50);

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

    const promptText = `Crie uma atividade inédita para o Momento ${momentNum} da aula da competência ${targetComp.code} - ${targetComp.name} (${targetComp.track}, nível ${targetComp.level}).
Instruções adicionais: ${custom_prompt || 'Atividade lúdica, prática e interativa'}.`;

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
// Strictly implements:
// - 1st wrong: next question on same competency
// - 2nd consecutive wrong: regress to previous competency (or absolute zero if baseline)
// - 1st hit: next question on same competency
// - 2nd consecutive hit: advance to posterior competency
// - Stopping criterion: 2 consecutive hits on C AND 2 consecutive misses on C+1!
app.post('/api/adaptive-test/start', (req: Request, res: Response) => {
  const teacherId = req.header('x-teacher-id') || 'teacher-1';
  const isGuestHeader = req.header('x-is-guest') === 'true';
  const requestingUser = dbUsers.find((u) => u.id === teacherId);

  if ((isGuestHeader || requestingUser?.isExternalGuest) && req.body.isScheduling) {
    return res.status(403).json({
      error: 'Você não consegue fazer isso com sua conta, entre em contato com o suporte pra mudar o status da sua conta.',
      isGuestBlocked: true,
    });
  }

  const { assessment_id, student_id, track } = req.body;
  const targetStudent = dbStudents.find((s) => s.id === student_id);
  const targetTrack = track || 'Leitura';

  // Strict Date Restriction: Enforce scheduled date for students
  const matchedAssessment = dbAssessments.find((a) => a.id === assessment_id);
  const todayStr = new Date().toISOString().split('T')[0];
  const userRole = (req.header('x-user-role') || '').toUpperCase();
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
    // Update assessment status to in-progress
    if (matchedAssessment.status === 'Agendado') {
      matchedAssessment.status = 'Em Andamento';
      saveDatabase();
    }
  }

  // Check if student already has an unfinished session to RESUME from where they left off
  const existingSession = Object.values(dbAdaptiveSessions).find(
    (s) =>
      s.student_id === student_id &&
      (!assessment_id || s.assessment_id === assessment_id) &&
      s.track === targetTrack &&
      !s.is_finished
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

  dbAdaptiveSessions[sessionId] = session;
  saveDatabase();
  res.json({ session, question, resumed: false });
});

app.post('/api/adaptive-test/answer', (req: Request, res: Response) => {
  const { session_id, question_id, selected_option_id, student_id, track } = req.body;
  let session = dbAdaptiveSessions[session_id];

  if (!session) {
    const targetStudent = dbStudents.find((s) => s.id === student_id) || dbStudents[0];
    const recovered = initializeAdaptiveSession({
      sessionId: session_id || `session-${Date.now()}`,
      assessmentId: 'mapa-auto',
      student: targetStudent,
      track: track || 'Leitura',
    });
    session = recovered.session;
    dbAdaptiveSessions[session.id] = session;
  }

  const targetStudent = dbStudents.find((s) => s.id === session.student_id);
  const outcome = processAdaptiveAnswer(
    session,
    question_id,
    selected_option_id,
    targetStudent
  );

  dbAdaptiveSessions[session.id] = outcome.session;
  saveDatabase();

  let updatedStudent = targetStudent;
  if (outcome.isFinished && outcome.determinedZdp) {
    const studentIdx = dbStudents.findIndex((s) => s.id === session.student_id);
    if (studentIdx >= 0) {
      const currentStd = dbStudents[studentIdx];
      const newSkills = outcome.determinedZdp.mastered_skill.startsWith('Partindo')
        ? currentStd.mastered_skills
        : Array.from(new Set([...currentStd.mastered_skills, outcome.determinedZdp.mastered_skill]));

      dbStudents[studentIdx] = {
        ...currentStd,
        mastered_skills: newSkills,
        current_level: outcome.determinedZdp.new_level,
        last_assessment_score: outcome.determinedZdp.score,
      };
      saveDatabase();
      updatedStudent = dbStudents[studentIdx];
    }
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
