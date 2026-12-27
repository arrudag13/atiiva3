import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  SEED_ASSESSMENTS,
  SEED_ATTENDANCE,
  SEED_CLASSES,
  SEED_COMMENTS,
  SEED_LESSON_PLANS,
  SEED_ORGANIZATIONS,
  SEED_PORTFOLIO,
  SEED_RESULTS,
  SEED_STUDENTS,
  SEED_USERS,
} from '../../src/data/seedData.js';
import type {
  AdaptiveTestSession,
  AttendanceRecord,
  AuditLogEntry,
  ClassRoom,
  CustomActivityRecord,
  LessonPlan,
  LessonPlanCheckinRecord,
  MAPAAssessment,
  MAPAResult,
  Organization,
  PedagogicalComment,
  PortfolioItem,
  Student,
  User,
} from '../../src/types/index.js';
import {
  extractMediaResources,
  hashPasswordScrypt,
  isScryptEncoded,
  normalizeLoginIdentifier,
  normalizeRegistrationNumber,
  normalizeSkillCode,
  sanitizeAdaptiveSession,
  verifyPasswordScrypt,
} from '../dataSanitizer.js';
import type {
  AuditLogFilter,
  DataRepository,
  DbProviderType,
  PersistedDatabaseSnapshot,
  RouteHydrationOptions,
  ServerUserRecord,
  SessionRecord,
} from './DataRepository.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SOURCE_STORE_PATH = path.resolve(__dirname, '..', '..', 'data', 'db_store.json');
const VERCEL_TMP_STORE_PATH = '/tmp/atiiva_db_store.json';
const MAX_AUDIT_LOGS = 2000;

const isVercelRuntime = () => process.env.VERCEL === '1';
const isProductionEnv = () => process.env.NODE_ENV === 'production';

function resolveDefaultStorePath(): string {
  return isVercelRuntime() ? VERCEL_TMP_STORE_PATH : SOURCE_STORE_PATH;
}

// Pre-computed scrypt hashes for standard demo credentials (used ONLY outside production)
const DEMO_SEED_PASSWORD_HASHES: Record<string, string> = {};
if (!isProductionEnv()) {
  for (const su of SEED_USERS) {
    const plainSeedPass = (su.temporaryPassword || 'Ativa@123').trim();
    DEMO_SEED_PASSWORD_HASHES[su.id] = hashPasswordScrypt(plainSeedPass).encoded;
    DEMO_SEED_PASSWORD_HASHES[su.email.toLowerCase()] = DEMO_SEED_PASSWORD_HASHES[su.id];
  }
}
const COMMON_PREVIEW_DEMO_HASHES = isProductionEnv()
  ? []
  : [
      hashPasswordScrypt('123').encoded,
      hashPasswordScrypt('Ativa@123').encoded,
    ];

/**
 * Implementação baseada em arquivo JSON (`data/db_store.json`, ou `/tmp/atiiva_db_store.json` na Vercel) do DataRepository.
 * Utiliza escrita atômica (arquivo temporário no mesmo diretório + `fs.renameSync`)
 * para impedir corrupção de estado em requisições simultâneas.
 */
export class JsonFileRepository implements DataRepository {
  public readonly provider: DbProviderType = 'json';
  private readonly storePath: string;
  private readonly dataDir: string;

  private organizations: Organization[] = [...SEED_ORGANIZATIONS];
  private users: ServerUserRecord[] = [];
  private classes: ClassRoom[] = [...SEED_CLASSES];
  private students: Student[] = [...SEED_STUDENTS];
  private assessments: MAPAAssessment[] = [...SEED_ASSESSMENTS];
  private results: MAPAResult[] = [...SEED_RESULTS];
  private lessonPlans: LessonPlan[] = [...SEED_LESSON_PLANS];
  private auditLogs: AuditLogEntry[] = [];
  private adaptiveSessions: Record<string, AdaptiveTestSession> = {};
  private attendance: AttendanceRecord[] = [...SEED_ATTENDANCE];
  private portfolio: PortfolioItem[] = [...SEED_PORTFOLIO];
  private comments: PedagogicalComment[] = [...SEED_COMMENTS];
  private customActivities: CustomActivityRecord[] = [];
  private checkins: LessonPlanCheckinRecord[] = [];
  private sessions: Record<string, SessionRecord> = {};

  constructor(storePath?: string) {
    const resolvedPath = path.resolve(storePath || resolveDefaultStorePath());
    this.storePath = resolvedPath;
    this.dataDir = path.dirname(this.storePath);

    // Em ambiente serverless read-only (Vercel), inicializa /tmp/atiiva_db_store.json a partir de data/db_store.json (somente leitura)
    if (isVercelRuntime() && !storePath) {
      this.bootstrapVercelTmpStore();
    }

    this.loadFromDisk();
  }

  private bootstrapVercelTmpStore(): void {
    try {
      if (fs.existsSync(this.storePath)) {
        return;
      }

      const candidateSourcePaths = [
        SOURCE_STORE_PATH,
        path.resolve(process.cwd(), 'data', 'db_store.json'),
      ];

      for (const candidate of candidateSourcePaths) {
        if (candidate !== this.storePath && fs.existsSync(candidate)) {
          const initialRaw = fs.readFileSync(candidate, 'utf-8');
          this.ensureDataDir();
          fs.writeFileSync(this.storePath, initialRaw, { encoding: 'utf-8', mode: 0o600 });
          return;
        }
      }
    } catch (err) {
      console.warn('[JsonFileRepository] Aviso ao inicializar /tmp/atiiva_db_store.json na Vercel:', err);
    }
  }

  private ensureDataDir(): void {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
  }

  /**
   * Escrita atômica em disco: escreve em um arquivo temporário único no mesmo
   * diretório e executa `fs.renameSync` sobre o destino final.
   */
  public persist(): void {
    let tempFilePath: string | null = null;
    try {
      this.ensureDataDir();

      // Garante que nenhum temporaryPassword ou password em texto puro seja gravado em disco
      const persistedUsers = this.users.map((u) => {
        const clone = { ...u };
        delete (clone as any).temporaryPassword;
        delete (clone as any).password;
        return clone;
      });

      const snapshot: PersistedDatabaseSnapshot = {
        users: persistedUsers,
        students: this.students,
        organizations: this.organizations,
        classes: this.classes,
        assessments: this.assessments,
        results: this.results,
        lessonPlans: this.lessonPlans,
        auditLogs: this.auditLogs.slice(0, MAX_AUDIT_LOGS),
        adaptiveSessions: this.adaptiveSessions,
        attendance: this.attendance,
        portfolio: this.portfolio,
        comments: this.comments,
        customActivities: this.customActivities,
        checkins: this.checkins,
        sessions: this.sessions,
      };

      const serialized = JSON.stringify(snapshot, null, 2);
      const uniqueSuffix = `${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}`;
      tempFilePath = path.join(this.dataDir, `.db_store.${uniqueSuffix}.tmp`);

      fs.writeFileSync(tempFilePath, serialized, { encoding: 'utf-8', mode: 0o600 });
      fs.renameSync(tempFilePath, this.storePath);
      tempFilePath = null;
    } catch (err) {
      console.error('[JsonFileRepository] Erro na escrita atômica de db_store.json:', err);
      if (tempFilePath && fs.existsSync(tempFilePath)) {
        try {
          fs.unlinkSync(tempFilePath);
        } catch {
          // ignore cleanup errors
        }
      }
    }
  }

  private loadFromDisk(): void {
    try {
      this.ensureDataDir();
      this.users = SEED_USERS.map((su) => this.migrateUserRecord(su));

      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf-8');
        const data = JSON.parse(raw);

        if (Array.isArray(data.organizations) && data.organizations.length > 0) {
          this.organizations = data.organizations;
        }

        if (Array.isArray(data.classes)) {
          const dedupedClasses: ClassRoom[] = [];
          const seenClassIds = new Set<string>();
          for (const c of data.classes) {
            if (c?.id && !seenClassIds.has(c.id)) {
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
          this.classes = dedupedClasses;
        }

        if (Array.isArray(data.students)) {
          const dedupedStudents: Student[] = [];
          const seenStdIds = new Set<string>();
          for (const s of data.students) {
            if (s?.id && !seenStdIds.has(s.id)) {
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
          this.students = dedupedStudents;
        }

        if (Array.isArray(data.users)) {
          const dedupedUsers: ServerUserRecord[] = [];
          const seenEmails = new Set<string>();
          const seenIds = new Set<string>();

          for (const u of data.users) {
            if (!u?.id || seenIds.has(u.id)) continue;
            const emailKey = (u?.email || '').trim().toLowerCase();
            // Preserva alunos sem e-mail (LGPD Art. 14), deduplicando e-mail apenas quando preenchido
            if (emailKey && seenEmails.has(emailKey)) continue;
            const migrated = this.migrateUserRecord(u);
            if (migrated.email) {
              seenEmails.add(migrated.email.toLowerCase());
            }
            seenIds.add(migrated.id);
            dedupedUsers.push(migrated);
          }
          for (const su of SEED_USERS) {
            const suEmailKey = su.email.trim().toLowerCase();
            if (!seenEmails.has(suEmailKey) && !seenIds.has(su.id)) {
              const migratedSeed = this.migrateUserRecord(su);
              seenEmails.add(suEmailKey);
              seenIds.add(migratedSeed.id);
              dedupedUsers.push(migratedSeed);
            }
          }
          this.users = dedupedUsers;
        }

        if (Array.isArray(data.assessments)) {
          this.assessments = data.assessments.map((a: MAPAAssessment) => ({
            ...a,
            skill_codes: (a.skill_codes || [])
              .map((sk) => normalizeSkillCode(sk))
              .filter(Boolean),
          }));
        }

        if (Array.isArray(data.results)) {
          this.results = data.results.map((r: MAPAResult) => ({
            ...r,
            mastered_skills: (r.mastered_skills || [])
              .map((sk) => normalizeSkillCode(sk))
              .filter(Boolean),
          }));
        }

        if (Array.isArray(data.lessonPlans)) {
          const planMap = new Map<string, LessonPlan>();
          for (const p of data.lessonPlans) {
            if (p?.id) {
              planMap.set(p.id, this.hydrateLessonPlan(p));
            }
          }
          for (const sp of SEED_LESSON_PLANS) {
            const existing = planMap.get(sp.id);
            if (existing) {
              planMap.set(
                sp.id,
                this.hydrateLessonPlan({
                  ...sp,
                  ...existing,
                  moments: sp.moments || existing.moments,
                  general_notes: sp.general_notes || existing.general_notes,
                })
              );
            } else {
              planMap.set(sp.id, this.hydrateLessonPlan(sp));
            }
          }
          this.lessonPlans = Array.from(planMap.values());
        } else {
          this.lessonPlans = SEED_LESSON_PLANS.map((sp) => this.hydrateLessonPlan(sp));
        }

        if (Array.isArray(data.auditLogs)) {
          this.auditLogs = data.auditLogs.slice(0, MAX_AUDIT_LOGS);
        }

        if (Array.isArray(data.customActivities)) {
          this.customActivities = data.customActivities.map((act: CustomActivityRecord) => ({
            ...act,
            skill_code: normalizeSkillCode(act.skill_code) || act.skill_code,
            media_resources: Array.isArray(act.media_resources)
              ? act.media_resources
              : extractMediaResources(act.links, act.description, act.materials),
          }));
        }

        if (data.adaptiveSessions && typeof data.adaptiveSessions === 'object') {
          this.adaptiveSessions = data.adaptiveSessions;
        }

        if (Array.isArray(data.attendance)) {
          this.attendance = data.attendance;
        }

        if (Array.isArray(data.portfolio)) {
          this.portfolio = data.portfolio;
        }

        if (Array.isArray(data.comments)) {
          this.comments = data.comments;
        }

        if (Array.isArray(data.checkins)) {
          this.checkins = data.checkins;
        }

        if (data.sessions && typeof data.sessions === 'object') {
          const now = Date.now();
          const active: Record<string, SessionRecord> = {};
          for (const [tok, sess] of Object.entries(data.sessions as Record<string, SessionRecord>)) {
            if (sess && sess.userId && Number(sess.expiresAt) > now) {
              active[tok] = { ...sess, token: sess.token || tok };
            }
          }
          this.sessions = active;
        }

        this.applyMasterAdminPasswordFromEnv();
        this.persist();
        return;
      }
    } catch (err) {
      console.error('[JsonFileRepository] Erro ao carregar db_store.json:', err);
    }

    this.lessonPlans = this.lessonPlans.map((sp) => this.hydrateLessonPlan(sp));
    this.applyMasterAdminPasswordFromEnv();
    this.persist();
  }

  private applyMasterAdminPasswordFromEnv(): void {
    const envMasterPass = process.env.MASTER_ADMIN_PASSWORD?.trim();
    if (!envMasterPass) return;

    const masterIdx = this.users.findIndex(
      (u) => u.id === 'user-admin' || String(u.email || '').trim().toLowerCase() === 'luiz@atiiva.com'
    );
    if (masterIdx < 0) return;

    const currentMaster = this.users[masterIdx];
    const alreadyMatches =
      currentMaster.passwordHash && verifyPasswordScrypt(envMasterPass, currentMaster.passwordHash);
    if (!alreadyMatches) {
      this.users[masterIdx] = {
        ...currentMaster,
        passwordHash: hashPasswordScrypt(envMasterPass).encoded,
        demoFallbackHashes: isProductionEnv() ? [] : currentMaster.demoFallbackHashes,
      };
    }
  }

  // ===========================================================================
  // ORGANIZATIONS
  // ===========================================================================

  public getOrganizations(): Organization[] {
    return this.organizations;
  }

  public findOrganizationById(id: string): Organization | undefined {
    return this.organizations.find((o) => o.id === id);
  }

  public findOrganizationByName(name: string): Organization | undefined {
    const clean = String(name || '').trim().toLowerCase();
    if (!clean) return undefined;
    return this.organizations.find((o) => o.name.trim().toLowerCase() === clean);
  }

  public createOrganization(org: Organization): Organization {
    this.organizations.push(org);
    this.persist();
    return org;
  }

  // ===========================================================================
  // USERS & CREDENTIAL MIGRATION
  // ===========================================================================

  public resolveUserSchoolId(user: Partial<User>): string {
    if (user.school_id) return user.school_id;
    if (user.schoolName) {
      const matchedOrg = this.findOrganizationByName(user.schoolName);
      if (matchedOrg) return matchedOrg.id;
    }
    return this.organizations[0]?.id || 'org-1';
  }

  public migrateUserRecord(
    rawUser: Partial<ServerUserRecord> & Record<string, any>,
    existingRecord?: ServerUserRecord
  ): ServerUserRecord {
    const emailLower = String(rawUser.email || existingRecord?.email || '')
      .trim()
      .toLowerCase();
    const isMasterAdmin =
      emailLower === 'luiz@atiiva.com' ||
      rawUser.id === 'user-admin' ||
      existingRecord?.id === 'user-admin';

    const seedMatch = SEED_USERS.find(
      (su) => su.id === rawUser.id || su.email.toLowerCase() === emailLower
    );

    let passwordHash = isScryptEncoded(rawUser.passwordHash)
      ? rawUser.passwordHash
      : isScryptEncoded(existingRecord?.passwordHash)
      ? existingRecord!.passwordHash
      : undefined;

    const incomingPlain =
      typeof rawUser.password === 'string' && rawUser.password.trim()
        ? rawUser.password.trim()
        : typeof rawUser.temporaryPassword === 'string' && rawUser.temporaryPassword.trim()
        ? rawUser.temporaryPassword.trim()
        : undefined;

    if (incomingPlain && !isScryptEncoded(incomingPlain)) {
      passwordHash = hashPasswordScrypt(incomingPlain).encoded;
    } else if (incomingPlain && isScryptEncoded(incomingPlain)) {
      passwordHash = incomingPlain;
    }

    if (!passwordHash) {
      if (isMasterAdmin) {
        const envAdminPass = (
          process.env.MASTER_ADMIN_PASSWORD ||
          process.env.ADMIN_INITIAL_PASSWORD ||
          ''
        ).trim();
        if (envAdminPass) {
          passwordHash = hashPasswordScrypt(envAdminPass).encoded;
        } else if (isProductionEnv()) {
          const ephemeralSecret = crypto.randomBytes(24).toString('hex');
          console.warn(
            '[JsonFileRepository] AVISO DE SEGURANÇA: MASTER_ADMIN_PASSWORD/ADMIN_INITIAL_PASSWORD não definida em produção. Gerado hash aleatório de bloqueio para o Master Admin.'
          );
          passwordHash = hashPasswordScrypt(ephemeralSecret).encoded;
        } else {
          passwordHash = hashPasswordScrypt('123').encoded;
        }
      } else if (seedMatch && !isProductionEnv()) {
        passwordHash =
          DEMO_SEED_PASSWORD_HASHES[seedMatch.id] ||
          hashPasswordScrypt(seedMatch.temporaryPassword || 'Ativa@123').encoded;
      } else if (isProductionEnv()) {
        passwordHash = hashPasswordScrypt(crypto.randomBytes(24).toString('hex')).encoded;
      } else {
        passwordHash = hashPasswordScrypt('Ativa@123').encoded;
      }
    }

    const fallbackHashes = new Set<string>();
    if (!isProductionEnv()) {
      if (seedMatch && DEMO_SEED_PASSWORD_HASHES[seedMatch.id]) {
        fallbackHashes.add(DEMO_SEED_PASSWORD_HASHES[seedMatch.id]);
      }
      if (isMasterAdmin || seedMatch) {
        for (const h of COMMON_PREVIEW_DEMO_HASHES) {
          fallbackHashes.add(h);
        }
      }
    }

    const resolvedSchoolId = this.resolveUserSchoolId({
      school_id: rawUser.school_id || existingRecord?.school_id,
      schoolName: rawUser.schoolName || existingRecord?.schoolName,
    });

    const baseRecord: ServerUserRecord = {
      ...(existingRecord || {}),
      ...(rawUser as User),
      id: isMasterAdmin
        ? 'user-admin'
        : rawUser.id || existingRecord?.id || `user-${Date.now()}`,
      name: isMasterAdmin
        ? 'Luiz Arruda'
        : rawUser.name || existingRecord?.name || 'Educador ATIVA',
      email: isMasterAdmin ? 'luiz@atiiva.com' : emailLower,
      googleEmail: isMasterAdmin
        ? 'luizarrudag13@gmail.com'
        : rawUser.googleEmail ?? existingRecord?.googleEmail,
      role: isMasterAdmin
        ? 'ADMIN'
        : (rawUser.role || existingRecord?.role || 'PROFESSOR') === 'ADMIN'
        ? 'COORDENADOR'
        : rawUser.role || existingRecord?.role || 'PROFESSOR',
      school_id: resolvedSchoolId,
      schoolName:
        rawUser.schoolName ||
        existingRecord?.schoolName ||
        this.organizations.find((o) => o.id === resolvedSchoolId)?.name ||
        'Escola Municipal de Tempo Integral Futuro Ativo',
      allowedTeams: isMasterAdmin
        ? ['*']
        : rawUser.allowedTeams || existingRecord?.allowedTeams || ['class-1'],
      status: isMasterAdmin ? 'active' : rawUser.status || existingRecord?.status || 'active',
      passwordHash,
      demoFallbackHashes: Array.from(fallbackHashes),
    };

    delete (baseRecord as any).temporaryPassword;
    delete (baseRecord as any).password;

    return baseRecord;
  }

  public getUsers(): ServerUserRecord[] {
    return this.users;
  }

  public findUserById(id: string): ServerUserRecord | undefined {
    return this.users.find((u) => u.id === id);
  }

  public findUserByEmail(email: string): ServerUserRecord | undefined {
    const lower = String(email || '').trim().toLowerCase();
    if (!lower) return undefined;
    return this.users.find((u) => {
      const uEmail = String(u.email || '').trim().toLowerCase();
      const uGoogle = String(u.googleEmail || '').trim().toLowerCase();
      return (uEmail && uEmail === lower) || (uGoogle && uGoogle === lower);
    });
  }

  public findUserByIdentifier(identifier: string): ServerUserRecord | undefined {
    const idInfo = normalizeLoginIdentifier(identifier);
    if (!idInfo.normalized) return undefined;

    if (idInfo.isEmail) {
      const byEmail = this.findUserByEmail(idInfo.emailLookup);
      if (byEmail) return byEmail;
    }

    const byReg = this.users.find((u) => {
      const uReg = normalizeRegistrationNumber(u.registration_number);
      return Boolean(uReg) && uReg === idInfo.registrationLookup;
    });
    if (byReg) return byReg;

    if (!idInfo.isEmail) {
      return this.findUserByEmail(idInfo.emailLookup);
    }
    return undefined;
  }

  public findMasterAdmin(): ServerUserRecord | undefined {
    return this.users.find(
      (u) => u.email?.toLowerCase() === 'luiz@atiiva.com' || u.id === 'user-admin'
    );
  }

  public async findUserByIdAsync(id: string): Promise<ServerUserRecord | undefined> {
    return this.findUserById(id);
  }

  public async findUserByEmailAsync(email: string): Promise<ServerUserRecord | undefined> {
    return this.findUserByEmail(email);
  }

  public async findUserByIdentifierAsync(identifier: string): Promise<ServerUserRecord | undefined> {
    return this.findUserByIdentifier(identifier);
  }

  public async findMasterAdminAsync(): Promise<ServerUserRecord | undefined> {
    return this.findMasterAdmin();
  }

  public async getSession(token: string): Promise<SessionRecord | undefined> {
    const cleanToken = String(token || '').trim();
    if (!cleanToken) return undefined;
    const sess = this.sessions[cleanToken];
    if (!sess) return undefined;
    if (sess.expiresAt <= Date.now()) {
      delete this.sessions[cleanToken];
      this.persist();
      return undefined;
    }
    return sess;
  }

  public async saveSession(session: SessionRecord): Promise<void> {
    const now = Date.now();
    for (const [tok, existing] of Object.entries(this.sessions)) {
      if (existing.expiresAt <= now) {
        delete this.sessions[tok];
      }
    }
    this.sessions[session.token] = session;
    this.persist();
  }

  public async deleteSession(token: string): Promise<boolean> {
    const cleanToken = String(token || '').trim();
    if (!cleanToken || !this.sessions[cleanToken]) return false;
    delete this.sessions[cleanToken];
    this.persist();
    return true;
  }

  public saveUser(
    user: ServerUserRecord,
    options?: { prepend?: boolean }
  ): ServerUserRecord {
    const normalizedUser: ServerUserRecord = {
      ...user,
      email: String(user.email || '').trim().toLowerCase(),
      registration_number: user.registration_number
        ? normalizeRegistrationNumber(user.registration_number)
        : user.registration_number,
    };
    const idx = this.users.findIndex((u) => u.id === normalizedUser.id);
    if (idx >= 0) {
      this.users[idx] = normalizedUser;
    } else if (options?.prepend) {
      this.users.unshift(normalizedUser);
    } else {
      this.users.push(normalizedUser);
    }
    this.persist();
    return normalizedUser;
  }

  public upsertUsers(
    incomingUsers: Array<Partial<ServerUserRecord> & Record<string, any>>
  ): { changed: boolean; count: number } {
    let changed = false;
    for (const u of incomingUsers) {
      if (!u || typeof u.email !== 'string' || !u.email.trim()) continue;
      if (u.isExternalGuest) continue;
      const normalizedEmail = u.email.trim().toLowerCase();
      const safeIncoming = {
        ...u,
        email: u.email.trim(),
        role:
          u.role === 'ADMIN' && normalizedEmail !== 'luiz@atiiva.com'
            ? 'COORDENADOR'
            : u.role,
      };
      const idx = this.users.findIndex(
        (existing) => existing.email.toLowerCase() === normalizedEmail
      );
      if (idx >= 0) {
        this.users[idx] = this.migrateUserRecord(safeIncoming, this.users[idx]);
      } else {
        this.users.unshift(this.migrateUserRecord(safeIncoming));
      }
      changed = true;
    }
    if (changed) {
      this.persist();
    }
    return { changed, count: this.users.length };
  }

  public deleteUser(id: string): ServerUserRecord | undefined {
    const idx = this.users.findIndex((u) => u.id === id);
    if (idx < 0) return undefined;
    const deleted = this.users.splice(idx, 1)[0];
    this.persist();
    return deleted;
  }

  public deleteUsersByStudentId(studentId: string): number {
    const before = this.users.length;
    this.users = this.users.filter((u) => u.studentId !== studentId);
    const removed = before - this.users.length;
    if (removed > 0) {
      this.persist();
    }
    return removed;
  }

  // ===========================================================================
  // CLASSES
  // ===========================================================================

  public getClasses(): ClassRoom[] {
    return this.classes;
  }

  public findClassById(id: string): ClassRoom | undefined {
    return this.classes.find((c) => c.id === id);
  }

  public saveClass(classroom: ClassRoom): ClassRoom {
    const idx = this.classes.findIndex((c) => c.id === classroom.id);
    if (idx >= 0) {
      this.classes[idx] = classroom;
    } else {
      this.classes.push(classroom);
    }
    this.persist();
    return classroom;
  }

  // ===========================================================================
  // STUDENTS
  // ===========================================================================

  public getStudents(): Student[] {
    return this.students;
  }

  public findStudentById(id: string): Student | undefined {
    return this.students.find((s) => s.id === id);
  }

  public getStudentsByClassId(classId: string): Student[] {
    return this.students.filter((s) => s.class_id === classId);
  }

  public saveStudent(student: Student): Student {
    const idx = this.students.findIndex((s) => s.id === student.id);
    if (idx >= 0) {
      this.students[idx] = student;
    } else {
      this.students.push(student);
    }
    this.persist();
    return student;
  }

  public deleteStudent(id: string): Student | undefined {
    const idx = this.students.findIndex((s) => s.id === id);
    if (idx < 0) return undefined;
    const deleted = this.students.splice(idx, 1)[0];
    this.persist();
    return deleted;
  }

  // ===========================================================================
  // ASSESSMENTS & RESULTS
  // ===========================================================================

  public getAssessments(): MAPAAssessment[] {
    return this.assessments;
  }

  public findAssessmentById(id: string): MAPAAssessment | undefined {
    return this.assessments.find((a) => a.id === id);
  }

  public saveAssessment(
    assessment: MAPAAssessment,
    options?: { prepend?: boolean }
  ): MAPAAssessment {
    const idx = this.assessments.findIndex((a) => a.id === assessment.id);
    if (idx >= 0) {
      this.assessments[idx] = assessment;
    } else if (options?.prepend) {
      this.assessments.unshift(assessment);
    } else {
      this.assessments.push(assessment);
    }
    this.persist();
    return assessment;
  }

  public getResults(): MAPAResult[] {
    return this.results;
  }

  public getResultsByStudentId(studentId: string): MAPAResult[] {
    return this.results.filter((r) => r.student_id === studentId);
  }

  public addResult(result: MAPAResult): MAPAResult {
    this.results.unshift(result);
    this.persist();
    return result;
  }

  // ===========================================================================
  // LESSON PLANS
  // ===========================================================================

  public hydrateLessonPlan(plan: LessonPlan): LessonPlan {
    const officialClass = this.classes.find((c) => c.id === plan.class_id);
    const resolvedTeacherId = plan.teacher_id || officialClass?.teacher_id || 'teacher-1';
    const officialTeacher = this.users.find((u) => u.id === resolvedTeacherId);

    const validStudentIds: string[] = [];
    const hydratedStudentNames: string[] = [];

    for (const sid of plan.target_student_ids || []) {
      const std = this.students.find((s) => s.id === sid);
      if (std) {
        validStudentIds.push(std.id);
        hydratedStudentNames.push(std.name);
      }
    }

    const normalizedTargetSkills = Array.from(
      new Set((plan.target_skills || []).map((sk) => normalizeSkillCode(sk)).filter(Boolean))
    );

    const normalizeMoment = (
      m: LessonPlan['moments']['moment1'],
      momentNumber: 1 | 2 | 3 | 4
    ) => {
      const existingMedia = Array.isArray(m.media_resources) ? m.media_resources : [];
      const extractedMedia =
        existingMedia.length > 0
          ? existingMedia
          : extractMediaResources(
              m.links,
              m.description,
              Array.isArray(m.materials) ? m.materials.join(' ') : m.materials
            );

      return {
        ...m,
        moment: momentNumber,
        skill_code: m.skill_code ? normalizeSkillCode(m.skill_code) : undefined,
        duration_minutes: Math.max(0, Number(m.duration_minutes) || 0),
        links: m.links ? String(m.links).trim() : undefined,
        media_resources: extractedMedia,
        execution_steps: Array.isArray(m.execution_steps) ? m.execution_steps : undefined,
      };
    };

    const hydratedMoments = plan.moments
      ? {
          moment1: normalizeMoment(plan.moments.moment1, 1),
          moment2: normalizeMoment(plan.moments.moment2, 2),
          moment3: normalizeMoment(plan.moments.moment3, 3),
          moment4: normalizeMoment(plan.moments.moment4, 4),
        }
      : plan.moments;

    const momentsSum = hydratedMoments
      ? (hydratedMoments.moment1.duration_minutes || 0) +
        (hydratedMoments.moment2.duration_minutes || 0) +
        (hydratedMoments.moment3.duration_minutes || 0) +
        (hydratedMoments.moment4.duration_minutes || 0)
      : Number(plan.total_duration_minutes) || 80;

    return {
      ...plan,
      class_id: officialClass?.id || plan.class_id,
      class_name: officialClass ? officialClass.name : plan.class_name,
      teacher_id: officialTeacher?.id || resolvedTeacherId,
      teacher_name: officialTeacher ? officialTeacher.name : plan.teacher_name,
      target_student_ids: validStudentIds.length > 0 ? validStudentIds : plan.target_student_ids || [],
      target_student_names: hydratedStudentNames,
      target_skills: normalizedTargetSkills.length > 0 ? normalizedTargetSkills : ['L1'],
      total_duration_minutes: Math.min(90, Number(plan.total_duration_minutes) || momentsSum || 80),
      moments: hydratedMoments,
    };
  }

  public getLessonPlans(): LessonPlan[] {
    return this.lessonPlans;
  }

  public findLessonPlanById(id: string): LessonPlan | undefined {
    return this.lessonPlans.find((p) => p.id === id);
  }

  public saveLessonPlan(plan: LessonPlan): LessonPlan {
    const hydrated = this.hydrateLessonPlan(plan);
    const idx = this.lessonPlans.findIndex((p) => p.id === hydrated.id);
    if (idx >= 0) {
      this.lessonPlans[idx] = hydrated;
    } else {
      this.lessonPlans.unshift(hydrated);
    }
    this.persist();
    return hydrated;
  }

  public deleteLessonPlan(id: string): LessonPlan | undefined {
    const idx = this.lessonPlans.findIndex((p) => p.id === id);
    if (idx < 0) return undefined;
    const deleted = this.hydrateLessonPlan(this.lessonPlans.splice(idx, 1)[0]);
    this.persist();
    return deleted;
  }

  public getCheckins(planId?: string): LessonPlanCheckinRecord[] {
    if (planId) {
      return this.checkins.filter((c) => c.plan_id === planId);
    }
    return this.checkins;
  }

  public saveCheckin(checkin: LessonPlanCheckinRecord): LessonPlanCheckinRecord {
    const idx = this.checkins.findIndex((c) => c.id === checkin.id);
    if (idx >= 0) {
      this.checkins[idx] = checkin;
    } else {
      this.checkins.unshift(checkin);
    }
    this.persist();
    return checkin;
  }

  // ===========================================================================
  // CUSTOM ACTIVITIES (ACERVO DA ESCOLA)
  // ===========================================================================

  public getCustomActivities(schoolId?: string, track?: string): CustomActivityRecord[] {
    let list = [...this.customActivities];
    if (schoolId && schoolId !== '*') {
      list = list.filter((a) => a.school_id === schoolId);
    }
    if (track) {
      const lowerTrack = track.trim().toLowerCase();
      list = list.filter((a) => (a.track || '').toLowerCase() === lowerTrack);
    }
    return list;
  }

  public saveCustomActivity(activity: CustomActivityRecord): CustomActivityRecord {
    const normalized: CustomActivityRecord = {
      ...activity,
      skill_code: normalizeSkillCode(activity.skill_code) || activity.skill_code,
      media_resources:
        Array.isArray(activity.media_resources) && activity.media_resources.length > 0
          ? activity.media_resources
          : extractMediaResources(activity.links, activity.description, activity.materials),
    };
    const existingIdx = this.customActivities.findIndex((a) => a.id === normalized.id);
    if (existingIdx >= 0) {
      this.customActivities[existingIdx] = normalized;
    } else {
      this.customActivities.unshift(normalized);
    }
    this.persist();
    return normalized;
  }

  // ===========================================================================
  // ADAPTIVE SESSIONS
  // ===========================================================================

  public getAdaptiveSessions(): Record<string, AdaptiveTestSession> {
    const out: Record<string, AdaptiveTestSession> = {};
    for (const [id, session] of Object.entries(this.adaptiveSessions)) {
      if (session) out[id] = sanitizeAdaptiveSession(session);
    }
    return out;
  }

  public getAdaptiveSessionsByStudent(studentId: string): AdaptiveTestSession[] {
    const cleanId = String(studentId || '').trim();
    if (!cleanId) return [];
    return Object.values(this.adaptiveSessions)
      .filter((s) => s && s.student_id === cleanId)
      .map((s) => sanitizeAdaptiveSession(s));
  }

  public getAdaptiveSessionById(sessionId: string): AdaptiveTestSession | undefined {
    const session = this.adaptiveSessions[sessionId];
    return session ? sanitizeAdaptiveSession(session) : undefined;
  }

  public findUnfinishedAdaptiveSession(
    studentId: string,
    track: string,
    assessmentId?: string
  ): AdaptiveTestSession | undefined {
    const found = Object.values(this.adaptiveSessions).find(
      (s) =>
        s.student_id === studentId &&
        (!assessmentId || s.assessment_id === assessmentId) &&
        s.track === track &&
        !s.is_finished
    );
    return found ? sanitizeAdaptiveSession(found) : undefined;
  }

  public saveAdaptiveSession(session: AdaptiveTestSession): AdaptiveTestSession {
    const sanitized = sanitizeAdaptiveSession(session);
    this.adaptiveSessions[sanitized.id] = sanitized;
    this.persist();
    return sanitized;
  }

  // ===========================================================================
  // AUDIT LOGS (LGPD Art. 14)
  // ===========================================================================

  public getAuditLogs(filter?: AuditLogFilter): AuditLogEntry[] {
    let logs = [...this.auditLogs];
    if (filter?.school_id && filter.school_id !== '*') {
      logs = logs.filter((l) => l.school_id === filter.school_id);
    }
    if (filter?.actor_user_id) {
      logs = logs.filter((l) => l.actor_user_id === filter.actor_user_id);
    }
    if (filter?.action) {
      logs = logs.filter((l) => l.action === filter.action);
    }
    if (filter?.resource_type) {
      logs = logs.filter((l) => l.resource_type === filter.resource_type);
    }
    if (filter?.limit && filter.limit > 0) {
      logs = logs.slice(0, filter.limit);
    }
    return logs;
  }

  public appendAuditLog(
    entry: Omit<AuditLogEntry, 'id' | 'timestamp'> & { id?: string; timestamp?: string }
  ): AuditLogEntry {
    const record: AuditLogEntry = {
      id: entry.id || `audit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp: entry.timestamp || new Date().toISOString(),
      actor_user_id: entry.actor_user_id,
      actor_role: entry.actor_role,
      actor_email: entry.actor_email,
      school_id: entry.school_id,
      action: entry.action,
      resource_type: entry.resource_type,
      resource_id: entry.resource_id,
      ip_address: entry.ip_address,
      metadata: entry.metadata,
    };

    this.auditLogs.unshift(record);
    if (this.auditLogs.length > MAX_AUDIT_LOGS) {
      this.auditLogs = this.auditLogs.slice(0, MAX_AUDIT_LOGS);
    }
    this.persist();
    return record;
  }

  // ===========================================================================
  // SUPPORTING COLLECTIONS (ATTENDANCE, PORTFOLIO, COMMENTS)
  // ===========================================================================

  public getAttendance(): AttendanceRecord[] {
    return this.attendance;
  }

  public saveAttendance(record: AttendanceRecord): AttendanceRecord {
    const existingIdx = this.attendance.findIndex(
      (r) => r.class_id === record.class_id && r.date === record.date
    );
    if (existingIdx >= 0) {
      this.attendance[existingIdx] = record;
    } else {
      this.attendance.unshift(record);
    }
    this.persist();
    return record;
  }

  public getPortfolio(): PortfolioItem[] {
    return this.portfolio;
  }

  public addPortfolioItem(item: PortfolioItem): PortfolioItem {
    this.portfolio.unshift(item);
    this.persist();
    return item;
  }

  public getComments(activityId?: string): PedagogicalComment[] {
    if (activityId) {
      return this.comments.filter((c) => c.activity_id === activityId);
    }
    return this.comments;
  }

  public addComment(comment: PedagogicalComment): PedagogicalComment {
    this.comments.push(comment);
    this.persist();
    return comment;
  }

  public deleteComment(id: string): PedagogicalComment | undefined {
    const idx = this.comments.findIndex((c) => c.id === id);
    if (idx < 0) return undefined;
    const deleted = this.comments.splice(idx, 1)[0];
    this.persist();
    return deleted;
  }

  // ===========================================================================
  // SERVERLESS LIFECYCLE & HEALTH HOOKS (NO-OP PARA JSON LOCAL)
  // ===========================================================================

  public async ensureReadyForRoute(
    _routePath: string,
    _options?: RouteHydrationOptions
  ): Promise<void> {
    // Dados JSON já estão carregados em memória síncrona
  }

  public hasPendingWrites(): boolean {
    return false;
  }

  public async flushPendingWrites(): Promise<void> {
    // Escrita atômica já concluída sincronamente em persist()
  }

  public async checkConnection(): Promise<boolean> {
    return true;
  }
}
