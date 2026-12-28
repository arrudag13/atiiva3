import crypto from 'crypto';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { SEED_ORGANIZATIONS } from '../../src/data/seedData.js';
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
import { getFirebaseAdminApp } from '../firebaseAdmin.js';
import type {
  AuditLogFilter,
  DataRepository,
  DbProviderType,
  RouteHydrationOptions,
  ServerUserRecord,
  SessionRecord,
} from './DataRepository.js';

const COLLECTION_CACHE_TTL_MS = 30_000; // 30 segundos para coleções operacionais
const USER_KEY_CACHE_TTL_MS = 30_000; // 30 segundos para buscas pontuais de usuário por ID/e-mail
const SESSION_CACHE_TTL_MS = 60_000; // 60 segundos para sessões Bearer (economia de leituras Spark)
const HEALTH_OK_CACHE_TTL_MS = 60_000; // 60 segundos para probe positivo em /api/health
const HEALTH_FAIL_CACHE_TTL_MS = 15_000; // 15 segundos para retry após falha em /api/health
const AUDIT_LOGS_QUERY_LIMIT = 300;
const FIRESTORE_IN_QUERY_MAX = 30;

const COLLECTIONS = {
  users: 'users',
  organizations: 'organizations',
  classes: 'classes',
  students: 'students',
  assessments: 'assessments',
  results: 'results',
  adaptiveSessions: 'adaptiveSessions',
  lessonPlans: 'lessonPlans',
  attendance: 'attendance',
  portfolio: 'portfolio',
  checkins: 'checkins',
  customActivities: 'customActivities',
  comments: 'comments',
  auditLogs: 'auditLogs',
  sessions: 'sessions',
} as const;

type CollectionKey = keyof typeof COLLECTIONS;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const isProductionEnv = () => process.env.NODE_ENV === 'production';

const configuredFirestoreInstances = new WeakSet<Firestore>();
let cachedHealthProbe: { connected: boolean; expiresAt: number } | null = null;

function resolveFirestoreInstance(): Firestore | null {
  const app = getFirebaseAdminApp();
  if (!app) return null;

  const databaseId = process.env.FIREBASE_FIRESTORE_DATABASE_ID?.trim();
  const db =
    databaseId && databaseId !== '(default)' ? getFirestore(app, databaseId) : getFirestore(app);

  if (!configuredFirestoreInstances.has(db)) {
    try {
      db.settings({ ignoreUndefinedProperties: true });
    } catch {
      // Firestore já inicializado neste processo — ignoreUndefinedProperties ou stripUndefinedDeep garante segurança
    }
    configuredFirestoreInstances.add(db);
  }

  return db;
}

/**
 * Remove recursivamente propriedades `undefined` para evitar falhas de serialização no Firestore.
 */
function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function sanitizeUserForFirestore(user: ServerUserRecord): Record<string, any> {
  const clone: Record<string, any> = { ...user };
  delete clone.temporaryPassword;
  delete clone.password;
  if (isProductionEnv()) {
    clone.demoFallbackHashes = [];
  }
  return stripUndefinedDeep(clone);
}

/**
 * Verificação leve de conectividade com o Firestore com cache de 60s
 * para não consumir cota Spark em chamadas repetidas a GET /api/health.
 */
export async function probeFirestoreConnection(forceRefresh = false): Promise<boolean> {
  const now = Date.now();
  if (!forceRefresh && cachedHealthProbe && cachedHealthProbe.expiresAt > now) {
    return cachedHealthProbe.connected;
  }

  const db = resolveFirestoreInstance();
  if (!db) {
    cachedHealthProbe = { connected: false, expiresAt: now + HEALTH_FAIL_CACHE_TTL_MS };
    return false;
  }

  try {
    await db.collection(COLLECTIONS.organizations).limit(1).get();
    cachedHealthProbe = { connected: true, expiresAt: now + HEALTH_OK_CACHE_TTL_MS };
    return true;
  } catch (err: any) {
    console.warn(
      '[FirestoreRepository] Probe de conexão Firestore falhou:',
      err?.code || err?.message || err
    );
    cachedHealthProbe = { connected: false, expiresAt: now + HEALTH_FAIL_CACHE_TTL_MS };
    return false;
  }
}

/**
 * Implementação Cloud Firestore (via Firebase Admin SDK) do DataRepository.
 *
 * - Mantém TODOS os bancos pedagógicos estáticos (203 competências, 6 colisões protegidas,
 *   atividades das trilhas e 6 chaves do Acolhimento) FORA do Firestore (zero custo de leitura).
 * - Controla cota do plano Spark com cache de curta duração (30s coleções / 60s sessões),
 *   invalidação imediata em escritas e queries filtradas por `school_id` / `class_id` / `id`.
 * - Rastreia todas as gravações pendentes para garantir persistência completa antes da resposta
 *   HTTP em Serverless Functions da Vercel.
 */
export class FirestoreRepository implements DataRepository {
  public readonly provider: DbProviderType = 'firestore';

  private readonly organizationsMap = new Map<string, Organization>();
  private readonly usersMap = new Map<string, ServerUserRecord>();
  private readonly classesMap = new Map<string, ClassRoom>();
  private readonly studentsMap = new Map<string, Student>();
  private readonly assessmentsMap = new Map<string, MAPAAssessment>();
  private readonly resultsMap = new Map<string, MAPAResult>();
  private readonly lessonPlansMap = new Map<string, LessonPlan>();
  private readonly checkinsMap = new Map<string, LessonPlanCheckinRecord>();
  private readonly auditLogsMap = new Map<string, AuditLogEntry>();
  private readonly adaptiveSessionsMap = new Map<string, AdaptiveTestSession>();
  private readonly attendanceMap = new Map<string, AttendanceRecord>();
  private readonly portfolioMap = new Map<string, PortfolioItem>();
  private readonly commentsMap = new Map<string, PedagogicalComment>();
  private readonly customActivitiesMap = new Map<string, CustomActivityRecord>();

  // Controle de TTL por coleção + escopo (`collection:*` ou `collection:schoolId`)
  private readonly scopeFreshUntil = new Map<string, number>();

  // Caches pontuais de leitura por chave para evitar scans completos no plano Spark
  private readonly userByIdCache = new Map<string, CacheEntry<ServerUserRecord | null>>();
  private readonly userByEmailCache = new Map<string, CacheEntry<ServerUserRecord | null>>();
  private readonly sessionCache = new Map<string, CacheEntry<SessionRecord | null>>();

  // Controle de seed seguro na primeira execução
  private seeded = false;
  private seedInFlight: Promise<void> | null = null;

  // Rastreamento de escritas pendentes (essencial para durabilidade em Vercel Serverless)
  private readonly pendingWrites = new Set<Promise<void>>();

  constructor() {
    // Pré-aquece a organização padrão em memória apenas até o primeiro sync com Firestore
    // (não grava nada no Firestore até ensureSeeded verificar o banco real)
  }

  private getDb(): Firestore {
    const db = resolveFirestoreInstance();
    if (!db) {
      throw new Error(
        '[FirestoreRepository] Firebase Admin SDK não está inicializado. Configure FIREBASE_SERVICE_ACCOUNT_JSON.'
      );
    }
    return db;
  }

  private enqueueWrite(label: string, writeFn: (db: Firestore) => Promise<void>): void {
    let db: Firestore;
    try {
      db = this.getDb();
    } catch (err) {
      console.error(`[FirestoreRepository] Gravação "${label}" abortada (SDK indisponível):`, err);
      return;
    }

    const promise = writeFn(db)
      .catch((err) => {
        console.error(`[FirestoreRepository] Erro ao gravar "${label}" no Firestore:`, err);
        throw err;
      })
      .finally(() => {
        this.pendingWrites.delete(promise);
      });

    this.pendingWrites.add(promise);
  }

  public hasPendingWrites(): boolean {
    return this.pendingWrites.size > 0;
  }

  public async flushPendingWrites(): Promise<void> {
    while (this.pendingWrites.size > 0) {
      const batch = Array.from(this.pendingWrites);
      const results = await Promise.allSettled(batch);
      const firstRejected = results.find((r) => r.status === 'rejected') as
        | PromiseRejectedResult
        | undefined;
      if (firstRejected) {
        throw firstRejected.reason;
      }
    }
  }

  public async checkConnection(): Promise<boolean> {
    return probeFirestoreConnection();
  }

  public persist(): void {
    // Escritas são enviadas diretamente ao Firestore via enqueueWrite e aguardadas em flushPendingWrites()
  }

  // ===========================================================================
  // SEED AUTOMÁTICO SEGURO NA PRIMEIRA EXECUÇÃO (1 LEITURA)
  // ===========================================================================

  private async ensureSeeded(): Promise<void> {
    if (this.seeded) return;
    if (this.seedInFlight) return this.seedInFlight;

    this.seedInFlight = (async () => {
      const db = this.getDb();

      // Verifica se a coleção `users` está vazia (custo: no máximo 1 leitura)
      const usersProbe = await db.collection(COLLECTIONS.users).limit(1).get();
      if (!usersProbe.empty) {
        // Se MASTER_ADMIN_PASSWORD estiver configurada no ambiente (.env / Vercel), garante/atualiza o hash scrypt do Master Admin (1 leitura pontual)
        const envMasterPass = process.env.MASTER_ADMIN_PASSWORD?.trim();
        if (envMasterPass) {
          let masterDocSnap = await db.collection(COLLECTIONS.users).doc('user-admin').get();
          if (!masterDocSnap.exists) {
            const byEmailSnap = await db
              .collection(COLLECTIONS.users)
              .where('email', '==', 'luiz@atiiva.com')
              .limit(1)
              .get();
            if (!byEmailSnap.empty) {
              masterDocSnap = byEmailSnap.docs[0];
            }
          }

          if (masterDocSnap.exists) {
            const rawMaster = masterDocSnap.data() as ServerUserRecord;
            const currentMaster: ServerUserRecord = {
              ...rawMaster,
              id: rawMaster.id || masterDocSnap.id,
            };
            const alreadyMatches =
              currentMaster.passwordHash &&
              verifyPasswordScrypt(envMasterPass, currentMaster.passwordHash);
            const hasReg = Boolean(currentMaster.registration_number);

            if (!alreadyMatches || !hasReg) {
              const updatedMaster: ServerUserRecord = {
                ...currentMaster,
                email: 'luiz@atiiva.com',
                role: 'ADMIN',
                status: 'active',
                registration_number: normalizeRegistrationNumber(
                  currentMaster.registration_number || 'ATV-2026-0000'
                ),
                passwordHash: alreadyMatches
                  ? currentMaster.passwordHash
                  : hashPasswordScrypt(envMasterPass).encoded,
                demoFallbackHashes: isProductionEnv() ? [] : currentMaster.demoFallbackHashes,
              };
              await db
                .collection(COLLECTIONS.users)
                .doc(updatedMaster.id)
                .set(sanitizeUserForFirestore(updatedMaster));
              this.cacheUserRecord(updatedMaster);
              console.log(
                '[FirestoreRepository] Hash scrypt do Administrador Master (luiz@atiiva.com) sincronizado via MASTER_ADMIN_PASSWORD.'
              );
            }
          }
        }

        this.seeded = true;
        return;
      }

      // Garante a organização inicial (SEED_ORGANIZATIONS[0]) se `organizations` estiver vazia
      const orgsProbe = await db.collection(COLLECTIONS.organizations).limit(1).get();
      let initialOrg: Organization = SEED_ORGANIZATIONS[0];
      if (orgsProbe.empty) {
        await db
          .collection(COLLECTIONS.organizations)
          .doc(initialOrg.id)
          .set(stripUndefinedDeep(initialOrg));
      } else {
        const doc = orgsProbe.docs[0];
        initialOrg = { id: doc.id, ...(doc.data() as Omit<Organization, 'id'>) };
      }
      this.organizationsMap.set(initialOrg.id, initialOrg);

      // Cria exclusivamente o Master Admin usando MASTER_ADMIN_PASSWORD ou ADMIN_INITIAL_PASSWORD (sem hashes demo em produção)
      const envAdminPass = (
        process.env.MASTER_ADMIN_PASSWORD ||
        process.env.ADMIN_INITIAL_PASSWORD ||
        ''
      ).trim();
      let passwordHash: string;
      if (envAdminPass) {
        passwordHash = hashPasswordScrypt(envAdminPass).encoded;
      } else if (isProductionEnv()) {
        const lockSecret = crypto.randomBytes(24).toString('hex');
        console.warn(
          '[FirestoreRepository] AVISO DE SEGURANÇA: MASTER_ADMIN_PASSWORD/ADMIN_INITIAL_PASSWORD não definida em produção. Gerado hash aleatório de bloqueio para o Master Admin.'
        );
        passwordHash = hashPasswordScrypt(lockSecret).encoded;
      } else {
        passwordHash = hashPasswordScrypt('123').encoded;
      }

      const masterAdmin: ServerUserRecord = {
        id: 'user-admin',
        name: 'Luiz Arruda',
        email: 'luiz@atiiva.com',
        googleEmail: 'luizarrudag13@gmail.com',
        registration_number: 'ATV-2026-0000',
        role: 'ADMIN',
        school_id: initialOrg.id,
        schoolName: initialOrg.name,
        avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=LuizArruda&backgroundColor=0f172a',
        allowedTeams: ['*'],
        status: 'active',
        passwordHash,
        demoFallbackHashes: [],
        created_at: new Date().toISOString(),
      };

      await db
        .collection(COLLECTIONS.users)
        .doc(masterAdmin.id)
        .set(sanitizeUserForFirestore(masterAdmin));

      this.cacheUserRecord(masterAdmin);
      this.seeded = true;
      console.log(
        `[FirestoreRepository] Seed inicial seguro concluído: organização "${initialOrg.id}" e Master Admin ("luiz@atiiva.com") criados.`
      );
    })()
      .catch((err) => {
        console.error('[FirestoreRepository] Erro durante seed inicial:', err);
        throw err;
      })
      .finally(() => {
        this.seedInFlight = null;
      });

    return this.seedInFlight;
  }

  // ===========================================================================
  // CACHE HELPERS & TTL CONTROL
  // ===========================================================================

  private isScopeFresh(collection: CollectionKey, scopeKey: string): boolean {
    const now = Date.now();
    const globalUntil = this.scopeFreshUntil.get(`${collection}:*`) || 0;
    if (globalUntil > now) return true;
    const scopedUntil = this.scopeFreshUntil.get(`${collection}:${scopeKey}`) || 0;
    return scopedUntil > now;
  }

  private markScopeFresh(collection: CollectionKey, scopeKey: string): void {
    this.scopeFreshUntil.set(`${collection}:${scopeKey}`, Date.now() + COLLECTION_CACHE_TTL_MS);
  }

  private invalidateCollectionScope(collection: CollectionKey): void {
    const prefix = `${collection}:`;
    for (const key of this.scopeFreshUntil.keys()) {
      if (key.startsWith(prefix)) {
        this.scopeFreshUntil.delete(key);
      }
    }
  }

  private cacheUserRecord(user: ServerUserRecord): void {
    this.usersMap.set(user.id, user);
    const expiresAt = Date.now() + USER_KEY_CACHE_TTL_MS;
    this.userByIdCache.set(user.id, { value: user, expiresAt });
    if (user.email) {
      this.userByEmailCache.set(user.email.trim().toLowerCase(), { value: user, expiresAt });
    }
    if (user.googleEmail) {
      this.userByEmailCache.set(user.googleEmail.trim().toLowerCase(), { value: user, expiresAt });
    }
  }

  private invalidateUserCaches(user?: Partial<ServerUserRecord>): void {
    if (!user) return;
    if (user.id) this.userByIdCache.delete(user.id);
    if (user.email) this.userByEmailCache.delete(user.email.trim().toLowerCase());
    if (user.googleEmail) this.userByEmailCache.delete(user.googleEmail.trim().toLowerCase());
  }

  // ===========================================================================
  // HYDRATION POR ROTA (ESTRATÉGIA DE ECONOMIA SPARK)
  // ===========================================================================

  private async hydrateOrganizations(): Promise<void> {
    if (this.isScopeFresh('organizations', '*')) return;
    const db = this.getDb();
    const snap = await db.collection(COLLECTIONS.organizations).get();
    this.organizationsMap.clear();
    for (const doc of snap.docs) {
      const data = doc.data() as Organization;
      this.organizationsMap.set(doc.id, { ...data, id: data.id || doc.id });
    }
    this.markScopeFresh('organizations', '*');
  }

  private async hydrateUsers(schoolId?: string, isGlobalAdmin = false): Promise<void> {
    const scopeKey = !isGlobalAdmin && schoolId && schoolId !== '*' ? schoolId : '*';
    if (this.isScopeFresh('users', scopeKey)) return;

    const db = this.getDb();
    const snap =
      scopeKey === '*'
        ? await db.collection(COLLECTIONS.users).get()
        : await db.collection(COLLECTIONS.users).where('school_id', '==', scopeKey).get();

    if (scopeKey === '*') {
      this.usersMap.clear();
    }
    for (const doc of snap.docs) {
      const raw = doc.data() as ServerUserRecord;
      const record: ServerUserRecord = { ...raw, id: raw.id || doc.id };
      this.cacheUserRecord(record);
    }
    this.markScopeFresh('users', scopeKey);
  }

  private async hydrateClasses(schoolId?: string, isGlobalAdmin = false): Promise<void> {
    const scopeKey = !isGlobalAdmin && schoolId && schoolId !== '*' ? schoolId : '*';
    if (this.isScopeFresh('classes', scopeKey)) return;

    const db = this.getDb();
    const snap =
      scopeKey === '*'
        ? await db.collection(COLLECTIONS.classes).get()
        : await db.collection(COLLECTIONS.classes).where('school_id', '==', scopeKey).get();

    if (scopeKey === '*') {
      this.classesMap.clear();
    }
    for (const doc of snap.docs) {
      const data = doc.data() as ClassRoom;
      this.classesMap.set(doc.id, { ...data, id: data.id || doc.id });
    }
    this.markScopeFresh('classes', scopeKey);
  }

  private getScopedClassIds(schoolId?: string, isGlobalAdmin = false): string[] | null {
    if (isGlobalAdmin || !schoolId || schoolId === '*') return null;
    const ids: string[] = [];
    for (const cls of this.classesMap.values()) {
      const clsSchoolId =
        cls.school_id || this.findOrganizationByName(cls.school_name || '')?.id || 'org-1';
      if (clsSchoolId === schoolId) {
        ids.push(cls.id);
      }
    }
    return ids;
  }

  private async hydrateClassScopedCollection<T extends { id: string }>(
    collection: 'students' | 'assessments' | 'lessonPlans' | 'attendance' | 'checkins',
    targetMap: Map<string, T>,
    schoolId?: string,
    isGlobalAdmin = false,
    transform?: (item: T) => T
  ): Promise<void> {
    const scopedClassIds = this.getScopedClassIds(schoolId, isGlobalAdmin);
    const canUseInFilter =
      scopedClassIds !== null && scopedClassIds.length <= FIRESTORE_IN_QUERY_MAX;
    const scopeKey = canUseInFilter ? `school:${schoolId}` : '*';

    if (this.isScopeFresh(collection, scopeKey)) return;

    if (canUseInFilter && scopedClassIds!.length === 0) {
      this.markScopeFresh(collection, scopeKey);
      return;
    }

    const db = this.getDb();
    const snap = canUseInFilter
      ? await db.collection(COLLECTIONS[collection]).where('class_id', 'in', scopedClassIds!).get()
      : await db.collection(COLLECTIONS[collection]).get();

    if (!canUseInFilter) {
      targetMap.clear();
    }
    for (const doc of snap.docs) {
      const raw = doc.data() as T;
      const normalized = { ...raw, id: raw.id || doc.id };
      targetMap.set(normalized.id, transform ? transform(normalized) : normalized);
    }
    this.markScopeFresh(collection, scopeKey);
  }

  private getScopedStudentIds(schoolId?: string, isGlobalAdmin = false): string[] | null {
    const scopedClassIds = this.getScopedClassIds(schoolId, isGlobalAdmin);
    if (scopedClassIds === null) return null;
    const classSet = new Set(scopedClassIds);
    const ids: string[] = [];
    for (const s of this.studentsMap.values()) {
      if (classSet.has(s.class_id)) {
        ids.push(s.id);
      }
    }
    return ids;
  }

  private async hydrateStudentScopedCollection<T extends { id: string }>(
    collection: 'results' | 'adaptiveSessions' | 'portfolio',
    targetMap: Map<string, T>,
    schoolId?: string,
    isGlobalAdmin = false,
    transform?: (item: T) => T
  ): Promise<void> {
    const scopedStudentIds = this.getScopedStudentIds(schoolId, isGlobalAdmin);
    const canUseInFilter =
      scopedStudentIds !== null && scopedStudentIds.length <= FIRESTORE_IN_QUERY_MAX;
    const scopeKey = canUseInFilter ? `school:${schoolId}` : '*';

    if (this.isScopeFresh(collection, scopeKey)) return;

    if (canUseInFilter && scopedStudentIds!.length === 0) {
      this.markScopeFresh(collection, scopeKey);
      return;
    }

    const db = this.getDb();
    const snap = canUseInFilter
      ? await db
          .collection(COLLECTIONS[collection])
          .where('student_id', 'in', scopedStudentIds!)
          .get()
      : await db.collection(COLLECTIONS[collection]).get();

    if (!canUseInFilter) {
      targetMap.clear();
    }
    for (const doc of snap.docs) {
      const raw = doc.data() as T;
      const normalized = { ...raw, id: raw.id || doc.id };
      targetMap.set(normalized.id, transform ? transform(normalized) : normalized);
    }
    this.markScopeFresh(collection, scopeKey);
  }

  /**
   * Busca pontual de sessões adaptativas do MAPA filtrada estritamente por `student_id`
   * (nunca executa `collection.get()` sem filtro). Usa cache de frescor por estudante.
   */
  private async hydrateAdaptiveSessionsForStudent(studentId: string): Promise<void> {
    const cleanId = String(studentId || '').trim();
    if (!cleanId) return;

    const scopeKey = `student:${cleanId}`;
    if (this.isScopeFresh('adaptiveSessions', scopeKey)) return;

    const db = this.getDb();
    const snap = await db
      .collection(COLLECTIONS.adaptiveSessions)
      .where('student_id', '==', cleanId)
      .get();

    for (const doc of snap.docs) {
      const raw = doc.data() as AdaptiveTestSession;
      const sanitized = sanitizeAdaptiveSession({
        ...raw,
        id: raw.id || doc.id,
      });
      this.adaptiveSessionsMap.set(sanitized.id, sanitized);
    }
    this.markScopeFresh('adaptiveSessions', scopeKey);
  }

  private async hydrateCustomActivities(schoolId?: string, isGlobalAdmin = false): Promise<void> {
    const scopeKey = !isGlobalAdmin && schoolId && schoolId !== '*' ? schoolId : '*';
    if (this.isScopeFresh('customActivities', scopeKey)) return;

    const db = this.getDb();
    const snap =
      scopeKey === '*'
        ? await db.collection(COLLECTIONS.customActivities).get()
        : await db
            .collection(COLLECTIONS.customActivities)
            .where('school_id', '==', scopeKey)
            .get();

    if (scopeKey === '*') {
      this.customActivitiesMap.clear();
    }
    for (const doc of snap.docs) {
      const raw = doc.data() as CustomActivityRecord;
      const record: CustomActivityRecord = {
        ...raw,
        id: raw.id || doc.id,
        skill_code: normalizeSkillCode(raw.skill_code) || raw.skill_code,
        media_resources: Array.isArray(raw.media_resources)
          ? raw.media_resources
          : extractMediaResources(raw.links, raw.description, raw.materials),
      };
      this.customActivitiesMap.set(record.id, record);
    }
    this.markScopeFresh('customActivities', scopeKey);
  }

  private async hydrateComments(): Promise<void> {
    if (this.isScopeFresh('comments', '*')) return;
    const db = this.getDb();
    const snap = await db.collection(COLLECTIONS.comments).get();
    this.commentsMap.clear();
    for (const doc of snap.docs) {
      const raw = doc.data() as PedagogicalComment;
      this.commentsMap.set(doc.id, { ...raw, id: raw.id || doc.id });
    }
    this.markScopeFresh('comments', '*');
  }

  private async hydrateAuditLogs(schoolId?: string, isGlobalAdmin = false): Promise<void> {
    const scopeKey = !isGlobalAdmin && schoolId && schoolId !== '*' ? schoolId : '*';
    if (this.isScopeFresh('auditLogs', scopeKey)) return;

    const db = this.getDb();
    // Sem orderBy combinado com where para evitar exigência de índice composto manual no Firestore
    const snap =
      scopeKey === '*'
        ? await db
            .collection(COLLECTIONS.auditLogs)
            .orderBy('createdAt', 'desc')
            .limit(AUDIT_LOGS_QUERY_LIMIT)
            .get()
        : await db
            .collection(COLLECTIONS.auditLogs)
            .where('school_id', '==', scopeKey)
            .limit(AUDIT_LOGS_QUERY_LIMIT)
            .get();

    if (scopeKey === '*') {
      this.auditLogsMap.clear();
    }
    for (const doc of snap.docs) {
      const raw = doc.data() as AuditLogEntry & { createdAt?: string };
      const entry: AuditLogEntry = {
        id: raw.id || doc.id,
        timestamp: raw.timestamp || raw.createdAt || new Date().toISOString(),
        actor_user_id: raw.actor_user_id,
        actor_role: raw.actor_role,
        actor_email: raw.actor_email,
        school_id: raw.school_id,
        action: raw.action,
        resource_type: raw.resource_type,
        resource_id: raw.resource_id,
        ip_address: raw.ip_address,
        metadata: raw.metadata,
      };
      this.auditLogsMap.set(entry.id, entry);
    }
    this.markScopeFresh('auditLogs', scopeKey);
  }

  /**
   * Hidrata apenas as coleções estritamente necessárias para a rota Express atual,
   * respeitando o cache TTL de 30s e filtrando por school_id / class_id quando aplicável.
   */
  public async ensureReadyForRoute(
    routePath: string,
    options?: RouteHydrationOptions
  ): Promise<void> {
    const cleanPath = String(routePath || '').toLowerCase();

    // Rotas que não precisam de varredura de coleções
    if (
      cleanPath === '/health' ||
      cleanPath.startsWith('/docs') ||
      cleanPath === '/auth/me' ||
      cleanPath === '/auth/logout' ||
      cleanPath.startsWith('/competencies') ||
      cleanPath.startsWith('/bank/')
    ) {
      return;
    }

    await this.ensureSeeded();

    // Auth login/google só precisa da semente + organizations (para resolveUserSchoolId)
    if (cleanPath === '/auth/login' || cleanPath === '/auth/google') {
      await this.hydrateOrganizations();
      return;
    }

    const schoolId = options?.schoolId;
    const isGlobalAdmin = Boolean(options?.isGlobalAdmin);

    // Base multi-tenant para requireSchoolScope: organizations + classes
    await Promise.all([
      this.hydrateOrganizations(),
      this.hydrateClasses(schoolId, isGlobalAdmin),
    ]);

    if (cleanPath.startsWith('/organizations') || cleanPath.startsWith('/classes')) {
      if (cleanPath.startsWith('/classes')) {
        await this.hydrateUsers(schoolId, isGlobalAdmin);
      }
      return;
    }

    if (cleanPath.startsWith('/auth/switch-profile') || cleanPath.startsWith('/users')) {
      await Promise.all([
        this.hydrateUsers(schoolId, isGlobalAdmin),
        this.hydrateClassScopedCollection('students', this.studentsMap, schoolId, isGlobalAdmin),
      ]);
      return;
    }

    const mapaHistoryMatch = cleanPath.match(/^\/students\/([^/]+)\/mapa-history$/);
    if (mapaHistoryMatch) {
      const targetStudentId = decodeURIComponent(mapaHistoryMatch[1] || '').trim();
      await Promise.all([
        this.hydrateClassScopedCollection('students', this.studentsMap, schoolId, isGlobalAdmin),
        this.hydrateAdaptiveSessionsForStudent(targetStudentId),
      ]);
      return;
    }

    if (cleanPath === '/students/bulk') {
      await Promise.all([
        this.hydrateUsers(schoolId, isGlobalAdmin),
        this.hydrateClassScopedCollection('students', this.studentsMap, schoolId, isGlobalAdmin),
      ]);
      return;
    }

    if (cleanPath.startsWith('/students')) {
      await Promise.all([
        this.hydrateClassScopedCollection('students', this.studentsMap, schoolId, isGlobalAdmin),
        options?.method === 'DELETE' ? this.hydrateUsers(schoolId, isGlobalAdmin) : Promise.resolve(),
      ]);
      return;
    }

    if (cleanPath.startsWith('/assessments') || cleanPath.startsWith('/results')) {
      await this.hydrateClassScopedCollection('students', this.studentsMap, schoolId, isGlobalAdmin);
      await Promise.all([
        this.hydrateClassScopedCollection(
          'assessments',
          this.assessmentsMap,
          schoolId,
          isGlobalAdmin,
          (a) => ({
            ...a,
            skill_codes: (a.skill_codes || []).map((sk) => normalizeSkillCode(sk)).filter(Boolean),
          })
        ),
        this.hydrateStudentScopedCollection(
          'results',
          this.resultsMap,
          schoolId,
          isGlobalAdmin,
          (r) => ({
            ...r,
            mastered_skills: (r.mastered_skills || [])
              .map((sk) => normalizeSkillCode(sk))
              .filter(Boolean),
          })
        ),
      ]);
      return;
    }

    if (cleanPath.startsWith('/adaptive') || cleanPath.startsWith('/mapa')) {
      await this.hydrateClassScopedCollection('students', this.studentsMap, schoolId, isGlobalAdmin);
      await Promise.all([
        this.hydrateClassScopedCollection(
          'assessments',
          this.assessmentsMap,
          schoolId,
          isGlobalAdmin
        ),
        this.hydrateStudentScopedCollection(
          'adaptiveSessions',
          this.adaptiveSessionsMap,
          schoolId,
          isGlobalAdmin,
          (session) => sanitizeAdaptiveSession(session)
        ),
        this.hydrateStudentScopedCollection('results', this.resultsMap, schoolId, isGlobalAdmin),
      ]);
      return;
    }

    if (cleanPath.startsWith('/lesson-plans')) {
      await Promise.all([
        this.hydrateUsers(schoolId, isGlobalAdmin),
        this.hydrateClassScopedCollection('students', this.studentsMap, schoolId, isGlobalAdmin),
      ]);
      await Promise.all([
        this.hydrateClassScopedCollection(
          'lessonPlans',
          this.lessonPlansMap,
          schoolId,
          isGlobalAdmin,
          (p) => this.hydrateLessonPlan(p)
        ),
        this.hydrateClassScopedCollection('checkins', this.checkinsMap, schoolId, isGlobalAdmin),
      ]);
      return;
    }

    if (cleanPath.startsWith('/attendance')) {
      await Promise.all([
        this.hydrateClassScopedCollection('students', this.studentsMap, schoolId, isGlobalAdmin),
        this.hydrateClassScopedCollection('attendance', this.attendanceMap, schoolId, isGlobalAdmin),
      ]);
      return;
    }

    if (cleanPath.startsWith('/portfolio')) {
      await Promise.all([
        this.hydrateUsers(schoolId, isGlobalAdmin),
        this.hydrateClassScopedCollection('students', this.studentsMap, schoolId, isGlobalAdmin),
        this.hydrateCustomActivities(schoolId, isGlobalAdmin),
      ]);
      await Promise.all([
        this.hydrateStudentScopedCollection(
          'portfolio',
          this.portfolioMap,
          schoolId,
          isGlobalAdmin
        ),
        this.hydrateClassScopedCollection(
          'lessonPlans',
          this.lessonPlansMap,
          schoolId,
          isGlobalAdmin,
          (p) => this.hydrateLessonPlan(p)
        ),
        this.hydrateClassScopedCollection('checkins', this.checkinsMap, schoolId, isGlobalAdmin),
      ]);
      return;
    }

    if (cleanPath.startsWith('/comments')) {
      await Promise.all([
        this.hydrateUsers(schoolId, isGlobalAdmin),
        this.hydrateComments(),
      ]);
      return;
    }

    if (
      cleanPath.startsWith('/planner') ||
      cleanPath.startsWith('/activities') ||
      cleanPath.startsWith('/custom-activities')
    ) {
      await Promise.all([
        this.hydrateCustomActivities(schoolId, isGlobalAdmin),
        this.hydrateClassScopedCollection('students', this.studentsMap, schoolId, isGlobalAdmin),
        cleanPath.includes('/search')
          ? this.hydrateClassScopedCollection(
              'lessonPlans',
              this.lessonPlansMap,
              schoolId,
              isGlobalAdmin,
              (p) => this.hydrateLessonPlan(p)
            )
          : Promise.resolve(),
      ]);
      return;
    }

    if (cleanPath.startsWith('/zdp') || cleanPath.startsWith('/analytics') || cleanPath.startsWith('/dashboard')) {
      await this.hydrateClassScopedCollection('students', this.studentsMap, schoolId, isGlobalAdmin);
      await Promise.all([
        this.hydrateStudentScopedCollection('results', this.resultsMap, schoolId, isGlobalAdmin),
        this.hydrateClassScopedCollection(
          'lessonPlans',
          this.lessonPlansMap,
          schoolId,
          isGlobalAdmin,
          (p) => this.hydrateLessonPlan(p)
        ),
        this.hydrateCustomActivities(schoolId, isGlobalAdmin),
      ]);
      return;
    }

    if (cleanPath.startsWith('/audit-logs')) {
      await this.hydrateAuditLogs(schoolId, isGlobalAdmin);
      return;
    }
  }

  // ===========================================================================
  // PERSISTENT SESSIONS (COLEÇÃO `sessions`, TTL 12h + CACHE 60s EM MEMÓRIA)
  // ===========================================================================

  public async getSession(token: string): Promise<SessionRecord | undefined> {
    const cleanToken = String(token || '').trim();
    if (!cleanToken) return undefined;

    const now = Date.now();
    const cached = this.sessionCache.get(cleanToken);
    if (cached && cached.expiresAt > now) {
      if (!cached.value) return undefined;
      if (cached.value.expiresAt <= now) {
        this.sessionCache.delete(cleanToken);
        void this.deleteSession(cleanToken);
        return undefined;
      }
      return cached.value;
    }

    const db = this.getDb();
    const doc = await db.collection(COLLECTIONS.sessions).doc(cleanToken).get();
    if (!doc.exists) {
      this.sessionCache.set(cleanToken, { value: null, expiresAt: now + 10_000 });
      return undefined;
    }

    const data = doc.data() as Partial<SessionRecord>;
    const session: SessionRecord = {
      token: data.token || cleanToken,
      userId: String(data.userId || ''),
      createdAt: Number(data.createdAt || 0),
      expiresAt: Number(data.expiresAt || 0),
    };

    if (!session.userId || session.expiresAt <= now) {
      this.sessionCache.delete(cleanToken);
      void db
        .collection(COLLECTIONS.sessions)
        .doc(cleanToken)
        .delete()
        .catch(() => {});
      return undefined;
    }

    this.sessionCache.set(cleanToken, {
      value: session,
      expiresAt: Math.min(session.expiresAt, now + SESSION_CACHE_TTL_MS),
    });
    return session;
  }

  public async saveSession(session: SessionRecord): Promise<void> {
    const db = this.getDb();
    const payload = stripUndefinedDeep({
      token: session.token,
      userId: session.userId,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
      createdAtIso: new Date(session.createdAt).toISOString(),
      expiresAtIso: new Date(session.expiresAt).toISOString(),
    });

    await db.collection(COLLECTIONS.sessions).doc(session.token).set(payload);

    const now = Date.now();
    this.sessionCache.set(session.token, {
      value: session,
      expiresAt: Math.min(session.expiresAt, now + SESSION_CACHE_TTL_MS),
    });
  }

  public async deleteSession(token: string): Promise<boolean> {
    const cleanToken = String(token || '').trim();
    if (!cleanToken) return false;
    this.sessionCache.delete(cleanToken);
    try {
      const db = this.getDb();
      await db.collection(COLLECTIONS.sessions).doc(cleanToken).delete();
      return true;
    } catch (err) {
      console.warn('[FirestoreRepository] Aviso ao remover sessão:', err);
      return false;
    }
  }

  // ===========================================================================
  // ORGANIZATIONS
  // ===========================================================================

  public getOrganizations(): Organization[] {
    return Array.from(this.organizationsMap.values());
  }

  public findOrganizationById(id: string): Organization | undefined {
    return this.organizationsMap.get(id);
  }

  public findOrganizationByName(name: string): Organization | undefined {
    const clean = String(name || '').trim().toLowerCase();
    if (!clean) return undefined;
    for (const org of this.organizationsMap.values()) {
      if (org.name.trim().toLowerCase() === clean) return org;
    }
    return undefined;
  }

  public createOrganization(org: Organization): Organization {
    this.organizationsMap.set(org.id, org);
    this.invalidateCollectionScope('organizations');
    this.enqueueWrite(`organizations/${org.id}`, async (db) => {
      await db.collection(COLLECTIONS.organizations).doc(org.id).set(stripUndefinedDeep(org));
    });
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
    const firstOrg = this.organizationsMap.values().next().value as Organization | undefined;
    return firstOrg?.id || 'org-1';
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
          passwordHash = hashPasswordScrypt(crypto.randomBytes(24).toString('hex')).encoded;
        } else {
          passwordHash = hashPasswordScrypt('123').encoded;
        }
      } else if (isProductionEnv()) {
        passwordHash = hashPasswordScrypt(crypto.randomBytes(24).toString('hex')).encoded;
      } else {
        passwordHash = hashPasswordScrypt('Ativa@123').encoded;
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
        : rawUser.googleEmail
        ? String(rawUser.googleEmail).trim().toLowerCase()
        : existingRecord?.googleEmail
        ? String(existingRecord.googleEmail).trim().toLowerCase()
        : undefined,
      role: isMasterAdmin
        ? 'ADMIN'
        : (rawUser.role || existingRecord?.role || 'PROFESSOR') === 'ADMIN'
        ? 'COORDENADOR'
        : rawUser.role || existingRecord?.role || 'PROFESSOR',
      school_id: resolvedSchoolId,
      schoolName:
        rawUser.schoolName ||
        existingRecord?.schoolName ||
        this.organizationsMap.get(resolvedSchoolId)?.name ||
        'Escola Municipal de Tempo Integral Futuro Ativo',
      allowedTeams: isMasterAdmin
        ? ['*']
        : rawUser.allowedTeams || existingRecord?.allowedTeams || ['class-1'],
      status: isMasterAdmin ? 'active' : rawUser.status || existingRecord?.status || 'active',
      passwordHash,
      demoFallbackHashes: [],
    };

    delete (baseRecord as any).temporaryPassword;
    delete (baseRecord as any).password;

    return baseRecord;
  }

  public getUsers(): ServerUserRecord[] {
    return Array.from(this.usersMap.values());
  }

  public findUserById(id: string): ServerUserRecord | undefined {
    const cached = this.userByIdCache.get(id);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value || undefined;
    }
    return this.usersMap.get(id);
  }

  public findUserByEmail(email: string): ServerUserRecord | undefined {
    const lower = String(email || '').trim().toLowerCase();
    if (!lower) return undefined;

    const cached = this.userByEmailCache.get(lower);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value || undefined;
    }

    for (const u of this.usersMap.values()) {
      const uEmail = String(u.email || '').trim().toLowerCase();
      const uGoogle = String(u.googleEmail || '').trim().toLowerCase();
      if ((uEmail && uEmail === lower) || (uGoogle && uGoogle === lower)) {
        return u;
      }
    }
    return undefined;
  }

  public findUserByIdentifier(identifier: string): ServerUserRecord | undefined {
    const idInfo = normalizeLoginIdentifier(identifier);
    if (!idInfo.normalized) return undefined;

    if (idInfo.isEmail) {
      const byEmail = this.findUserByEmail(idInfo.emailLookup);
      if (byEmail) return byEmail;
    }

    for (const u of this.usersMap.values()) {
      const uReg = normalizeRegistrationNumber(u.registration_number);
      if (uReg && uReg === idInfo.registrationLookup) {
        return u;
      }
    }

    if (!idInfo.isEmail) {
      return this.findUserByEmail(idInfo.emailLookup);
    }
    return undefined;
  }

  public findMasterAdmin(): ServerUserRecord | undefined {
    const byId = this.findUserById('user-admin');
    if (byId) return byId;
    return this.findUserByEmail('luiz@atiiva.com');
  }

  public async findUserByIdAsync(id: string): Promise<ServerUserRecord | undefined> {
    const cleanId = String(id || '').trim();
    if (!cleanId) return undefined;

    const now = Date.now();
    const cached = this.userByIdCache.get(cleanId);
    if (cached && cached.expiresAt > now) {
      return cached.value || undefined;
    }

    await this.ensureSeeded();

    if (this.isScopeFresh('users', '*')) {
      const hit = this.usersMap.get(cleanId) || null;
      this.userByIdCache.set(cleanId, { value: hit, expiresAt: now + USER_KEY_CACHE_TTL_MS });
      return hit || undefined;
    }

    const db = this.getDb();
    const doc = await db.collection(COLLECTIONS.users).doc(cleanId).get();
    if (!doc.exists) {
      this.userByIdCache.set(cleanId, { value: null, expiresAt: now + 10_000 });
      return undefined;
    }

    const raw = doc.data() as ServerUserRecord;
    const record: ServerUserRecord = { ...raw, id: raw.id || doc.id };
    this.cacheUserRecord(record);
    return record;
  }

  public async findUserByEmailAsync(email: string): Promise<ServerUserRecord | undefined> {
    const lower = String(email || '').trim().toLowerCase();
    if (!lower) return undefined;

    const now = Date.now();
    const cached = this.userByEmailCache.get(lower);
    if (cached && cached.expiresAt > now) {
      return cached.value || undefined;
    }

    await this.ensureSeeded();

    const memHit = this.findUserByEmail(lower);
    if (memHit && this.isScopeFresh('users', '*')) {
      this.userByEmailCache.set(lower, { value: memHit, expiresAt: now + USER_KEY_CACHE_TTL_MS });
      return memHit;
    }

    const db = this.getDb();
    const byEmailSnap = await db
      .collection(COLLECTIONS.users)
      .where('email', '==', lower)
      .limit(1)
      .get();

    if (!byEmailSnap.empty) {
      const doc = byEmailSnap.docs[0];
      const raw = doc.data() as ServerUserRecord;
      const record: ServerUserRecord = { ...raw, id: raw.id || doc.id };
      this.cacheUserRecord(record);
      return record;
    }

    const byGoogleSnap = await db
      .collection(COLLECTIONS.users)
      .where('googleEmail', '==', lower)
      .limit(1)
      .get();

    if (!byGoogleSnap.empty) {
      const doc = byGoogleSnap.docs[0];
      const raw = doc.data() as ServerUserRecord;
      const record: ServerUserRecord = { ...raw, id: raw.id || doc.id };
      this.cacheUserRecord(record);
      return record;
    }

    this.userByEmailCache.set(lower, { value: null, expiresAt: now + 10_000 });
    return undefined;
  }

  public async findUserByIdentifierAsync(identifier: string): Promise<ServerUserRecord | undefined> {
    const idInfo = normalizeLoginIdentifier(identifier);
    if (!idInfo.normalized) return undefined;

    if (idInfo.isEmail) {
      const byEmail = await this.findUserByEmailAsync(idInfo.emailLookup);
      if (byEmail) return byEmail;
    }

    await this.ensureSeeded();

    // Verifica cache em memória antes de consultar Firestore por matrícula normalizada (UPPERCASE + hífen ASCII)
    for (const u of this.usersMap.values()) {
      const uReg = normalizeRegistrationNumber(u.registration_number);
      if (uReg && uReg === idInfo.registrationLookup) {
        return u;
      }
    }

    const db = this.getDb();
    const regSnap = await db
      .collection(COLLECTIONS.users)
      .where('registration_number', '==', idInfo.registrationLookup)
      .limit(1)
      .get();

    if (!regSnap.empty) {
      const doc = regSnap.docs[0];
      const raw = doc.data() as ServerUserRecord;
      const record: ServerUserRecord = {
        ...raw,
        id: raw.id || doc.id,
        registration_number: raw.registration_number
          ? normalizeRegistrationNumber(raw.registration_number)
          : raw.registration_number,
      };
      this.cacheUserRecord(record);
      return record;
    }

    // Fallback pontual: se a matrícula existir na coleção `students` e estiver vinculada por `studentId` em `users`
    if (!idInfo.isEmail) {
      const studentSnap = await db
        .collection(COLLECTIONS.students)
        .where('registration_number', '==', idInfo.registrationLookup)
        .limit(1)
        .get();
      if (!studentSnap.empty) {
        const studentId = studentSnap.docs[0].id;
        const linkedUserSnap = await db
          .collection(COLLECTIONS.users)
          .where('studentId', '==', studentId)
          .limit(1)
          .get();
        if (!linkedUserSnap.empty) {
          const doc = linkedUserSnap.docs[0];
          const raw = doc.data() as ServerUserRecord;
          const record: ServerUserRecord = {
            ...raw,
            id: raw.id || doc.id,
            registration_number: normalizeRegistrationNumber(
              raw.registration_number || idInfo.registrationLookup
            ),
          };
          this.cacheUserRecord(record);
          return record;
        }
      }

      return this.findUserByEmailAsync(idInfo.emailLookup);
    }

    return undefined;
  }

  public async findMasterAdminAsync(): Promise<ServerUserRecord | undefined> {
    const byId = await this.findUserByIdAsync('user-admin');
    if (byId) return byId;
    return this.findUserByEmailAsync('luiz@atiiva.com');
  }

  public saveUser(user: ServerUserRecord, _options?: { prepend?: boolean }): ServerUserRecord {
    const previous = this.usersMap.get(user.id);
    this.invalidateUserCaches(previous);
    this.invalidateUserCaches(user);

    const normalized: ServerUserRecord = {
      ...user,
      email: String(user.email || '').trim().toLowerCase(),
      googleEmail: user.googleEmail ? String(user.googleEmail).trim().toLowerCase() : undefined,
      registration_number: user.registration_number
        ? normalizeRegistrationNumber(user.registration_number)
        : user.registration_number,
    };
    delete (normalized as any).temporaryPassword;
    delete (normalized as any).password;

    this.cacheUserRecord(normalized);
    this.invalidateCollectionScope('users');

    this.enqueueWrite(`users/${normalized.id}`, async (db) => {
      await db
        .collection(COLLECTIONS.users)
        .doc(normalized.id)
        .set(sanitizeUserForFirestore(normalized));
    });

    return normalized;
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
        email: normalizedEmail,
        role:
          u.role === 'ADMIN' && normalizedEmail !== 'luiz@atiiva.com'
            ? 'COORDENADOR'
            : u.role,
      };
      const existing = this.findUserByEmail(normalizedEmail);
      const migrated = this.migrateUserRecord(safeIncoming, existing);
      this.saveUser(migrated);
      changed = true;
    }
    return { changed, count: this.usersMap.size };
  }

  public deleteUser(id: string): ServerUserRecord | undefined {
    const deleted = this.usersMap.get(id);
    if (!deleted) return undefined;

    this.usersMap.delete(id);
    this.invalidateUserCaches(deleted);
    this.invalidateCollectionScope('users');

    this.enqueueWrite(`delete users/${id}`, async (db) => {
      await db.collection(COLLECTIONS.users).doc(id).delete();
    });

    return deleted;
  }

  public deleteUsersByStudentId(studentId: string): number {
    const toRemove: ServerUserRecord[] = [];
    for (const u of this.usersMap.values()) {
      if (u.studentId === studentId) {
        toRemove.push(u);
      }
    }
    for (const u of toRemove) {
      this.deleteUser(u.id);
    }
    return toRemove.length;
  }

  // ===========================================================================
  // CLASSES
  // ===========================================================================

  public getClasses(): ClassRoom[] {
    return Array.from(this.classesMap.values());
  }

  public findClassById(id: string): ClassRoom | undefined {
    return this.classesMap.get(id);
  }

  public saveClass(classroom: ClassRoom): ClassRoom {
    const normalized: ClassRoom = {
      ...classroom,
      school_id:
        classroom.school_id ||
        this.findOrganizationByName(classroom.school_name || '')?.id ||
        this.organizationsMap.values().next().value?.id ||
        'org-1',
    };
    this.classesMap.set(normalized.id, normalized);
    this.invalidateCollectionScope('classes');
    this.enqueueWrite(`classes/${normalized.id}`, async (db) => {
      await db
        .collection(COLLECTIONS.classes)
        .doc(normalized.id)
        .set(stripUndefinedDeep(normalized));
    });
    return normalized;
  }

  // ===========================================================================
  // STUDENTS
  // ===========================================================================

  public getStudents(): Student[] {
    return Array.from(this.studentsMap.values());
  }

  public findStudentById(id: string): Student | undefined {
    return this.studentsMap.get(id);
  }

  public getStudentsByClassId(classId: string): Student[] {
    return Array.from(this.studentsMap.values()).filter((s) => s.class_id === classId);
  }

  public saveStudent(student: Student): Student {
    this.studentsMap.set(student.id, student);
    this.invalidateCollectionScope('students');
    this.enqueueWrite(`students/${student.id}`, async (db) => {
      await db.collection(COLLECTIONS.students).doc(student.id).set(stripUndefinedDeep(student));
    });
    return student;
  }

  public deleteStudent(id: string): Student | undefined {
    const deleted = this.studentsMap.get(id);
    if (!deleted) return undefined;
    this.studentsMap.delete(id);
    this.invalidateCollectionScope('students');
    this.enqueueWrite(`delete students/${id}`, async (db) => {
      await db.collection(COLLECTIONS.students).doc(id).delete();
    });
    return deleted;
  }

  // ===========================================================================
  // ASSESSMENTS & RESULTS
  // ===========================================================================

  public getAssessments(): MAPAAssessment[] {
    return Array.from(this.assessmentsMap.values());
  }

  public findAssessmentById(id: string): MAPAAssessment | undefined {
    return this.assessmentsMap.get(id);
  }

  public saveAssessment(
    assessment: MAPAAssessment,
    _options?: { prepend?: boolean }
  ): MAPAAssessment {
    const normalized: MAPAAssessment = {
      ...assessment,
      skill_codes: (assessment.skill_codes || [])
        .map((sk) => normalizeSkillCode(sk))
        .filter(Boolean),
    };
    this.assessmentsMap.set(normalized.id, normalized);
    this.invalidateCollectionScope('assessments');
    this.enqueueWrite(`assessments/${normalized.id}`, async (db) => {
      await db
        .collection(COLLECTIONS.assessments)
        .doc(normalized.id)
        .set(stripUndefinedDeep(normalized));
    });
    return normalized;
  }

  public getResults(): MAPAResult[] {
    return Array.from(this.resultsMap.values()).sort((a, b) =>
      String(b.evaluation_date || '').localeCompare(String(a.evaluation_date || ''))
    );
  }

  public getResultsByStudentId(studentId: string): MAPAResult[] {
    return this.getResults().filter((r) => r.student_id === studentId);
  }

  public addResult(result: MAPAResult): MAPAResult {
    const normalized: MAPAResult = {
      ...result,
      mastered_skills: (result.mastered_skills || [])
        .map((sk) => normalizeSkillCode(sk))
        .filter(Boolean),
    };
    this.resultsMap.set(normalized.id, normalized);
    this.invalidateCollectionScope('results');
    this.enqueueWrite(`results/${normalized.id}`, async (db) => {
      await db
        .collection(COLLECTIONS.results)
        .doc(normalized.id)
        .set(stripUndefinedDeep(normalized));
    });
    return normalized;
  }

  // ===========================================================================
  // LESSON PLANS & CHECK-INS
  // ===========================================================================

  public hydrateLessonPlan(plan: LessonPlan): LessonPlan {
    const officialClass = this.classesMap.get(plan.class_id);
    const resolvedTeacherId = plan.teacher_id || officialClass?.teacher_id || 'teacher-1';
    const officialTeacher = this.usersMap.get(resolvedTeacherId);

    const validStudentIds: string[] = [];
    const hydratedStudentNames: string[] = [];

    for (const sid of plan.target_student_ids || []) {
      const std = this.studentsMap.get(sid);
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
      target_student_names:
        hydratedStudentNames.length > 0 ? hydratedStudentNames : plan.target_student_names || [],
      target_skills: normalizedTargetSkills.length > 0 ? normalizedTargetSkills : ['L1'],
      total_duration_minutes: Math.min(90, Number(plan.total_duration_minutes) || momentsSum || 80),
      moments: hydratedMoments,
    };
  }

  public getLessonPlans(): LessonPlan[] {
    return Array.from(this.lessonPlansMap.values()).sort((a, b) =>
      String(b.created_at || b.date || '').localeCompare(String(a.created_at || a.date || ''))
    );
  }

  public findLessonPlanById(id: string): LessonPlan | undefined {
    return this.lessonPlansMap.get(id);
  }

  public saveLessonPlan(plan: LessonPlan): LessonPlan {
    const hydrated = this.hydrateLessonPlan(plan);
    this.lessonPlansMap.set(hydrated.id, hydrated);
    this.invalidateCollectionScope('lessonPlans');
    this.enqueueWrite(`lessonPlans/${hydrated.id}`, async (db) => {
      await db
        .collection(COLLECTIONS.lessonPlans)
        .doc(hydrated.id)
        .set(stripUndefinedDeep(hydrated));
    });
    return hydrated;
  }

  public deleteLessonPlan(id: string): LessonPlan | undefined {
    const existing = this.lessonPlansMap.get(id);
    if (!existing) return undefined;
    const deleted = this.hydrateLessonPlan(existing);
    this.lessonPlansMap.delete(id);
    this.invalidateCollectionScope('lessonPlans');
    this.enqueueWrite(`delete lessonPlans/${id}`, async (db) => {
      await db.collection(COLLECTIONS.lessonPlans).doc(id).delete();
    });
    return deleted;
  }

  public getCheckins(planId?: string): LessonPlanCheckinRecord[] {
    let list = Array.from(this.checkinsMap.values()).sort((a, b) =>
      String(b.created_at || b.completed_at || '').localeCompare(
        String(a.created_at || a.completed_at || '')
      )
    );
    if (planId) {
      list = list.filter((c) => c.plan_id === planId);
    }
    return list;
  }

  public saveCheckin(checkin: LessonPlanCheckinRecord): LessonPlanCheckinRecord {
    this.checkinsMap.set(checkin.id, checkin);
    this.invalidateCollectionScope('checkins');
    this.enqueueWrite(`checkins/${checkin.id}`, async (db) => {
      await db.collection(COLLECTIONS.checkins).doc(checkin.id).set(stripUndefinedDeep(checkin));
    });
    return checkin;
  }

  // ===========================================================================
  // CUSTOM ACTIVITIES (ACERVO DA ESCOLA + ATIVIDADES IA)
  // ===========================================================================

  public getCustomActivities(schoolId?: string, track?: string): CustomActivityRecord[] {
    let list = Array.from(this.customActivitiesMap.values()).sort((a, b) =>
      String(b.created_at || '').localeCompare(String(a.created_at || ''))
    );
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
    this.customActivitiesMap.set(normalized.id, normalized);
    this.invalidateCollectionScope('customActivities');
    this.enqueueWrite(`customActivities/${normalized.id}`, async (db) => {
      await db
        .collection(COLLECTIONS.customActivities)
        .doc(normalized.id)
        .set(stripUndefinedDeep(normalized));
    });
    return normalized;
  }

  // ===========================================================================
  // ADAPTIVE SESSIONS
  // ===========================================================================

  public getAdaptiveSessions(): Record<string, AdaptiveTestSession> {
    const out: Record<string, AdaptiveTestSession> = {};
    for (const [id, session] of this.adaptiveSessionsMap.entries()) {
      out[id] = sanitizeAdaptiveSession(session);
    }
    return out;
  }

  public getAdaptiveSessionsByStudent(studentId: string): AdaptiveTestSession[] {
    const cleanId = String(studentId || '').trim();
    if (!cleanId) return [];
    const list: AdaptiveTestSession[] = [];
    for (const session of this.adaptiveSessionsMap.values()) {
      if (session && session.student_id === cleanId) {
        list.push(sanitizeAdaptiveSession(session));
      }
    }
    return list;
  }

  public getAdaptiveSessionById(sessionId: string): AdaptiveTestSession | undefined {
    const session = this.adaptiveSessionsMap.get(sessionId);
    return session ? sanitizeAdaptiveSession(session) : undefined;
  }

  public findUnfinishedAdaptiveSession(
    studentId: string,
    track: string,
    assessmentId?: string
  ): AdaptiveTestSession | undefined {
    for (const s of this.adaptiveSessionsMap.values()) {
      if (
        s.student_id === studentId &&
        (!assessmentId || s.assessment_id === assessmentId) &&
        s.track === track &&
        !s.is_finished
      ) {
        return sanitizeAdaptiveSession(s);
      }
    }
    return undefined;
  }

  public saveAdaptiveSession(session: AdaptiveTestSession): AdaptiveTestSession {
    const sanitized = sanitizeAdaptiveSession(session);
    this.adaptiveSessionsMap.set(sanitized.id, sanitized);
    this.invalidateCollectionScope('adaptiveSessions');
    this.enqueueWrite(`adaptiveSessions/${sanitized.id}`, async (db) => {
      await db
        .collection(COLLECTIONS.adaptiveSessions)
        .doc(sanitized.id)
        .set(stripUndefinedDeep(sanitized));
    });
    return sanitized;
  }

  // ===========================================================================
  // AUDIT LOGS (LGPD Art. 14 — APPEND-ONLY NO FIRESTORE, SEM TETO CIRCULAR DE 2.000)
  // ===========================================================================

  public getAuditLogs(filter?: AuditLogFilter): AuditLogEntry[] {
    let logs = Array.from(this.auditLogsMap.values()).sort((a, b) =>
      String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
    );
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
    const timestamp = entry.timestamp || new Date().toISOString();
    const record: AuditLogEntry = {
      id: entry.id || `audit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp,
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

    // Append-only no Firestore com createdAt (sem remoção ou truncamento de logs anteriores)
    this.auditLogsMap.set(record.id, record);
    this.invalidateCollectionScope('auditLogs');
    this.enqueueWrite(`auditLogs/${record.id}`, async (db) => {
      await db
        .collection(COLLECTIONS.auditLogs)
        .doc(record.id)
        .set(stripUndefinedDeep({ ...record, createdAt: timestamp }));
    });
    return record;
  }

  // ===========================================================================
  // SUPPORTING COLLECTIONS (ATTENDANCE, PORTFOLIO, COMMENTS)
  // ===========================================================================

  public getAttendance(): AttendanceRecord[] {
    return Array.from(this.attendanceMap.values()).sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || ''))
    );
  }

  public saveAttendance(record: AttendanceRecord): AttendanceRecord {
    // Reutiliza o ID existente caso já haja registro para a mesma turma e data
    let resolvedId = record.id;
    for (const existing of this.attendanceMap.values()) {
      if (existing.class_id === record.class_id && existing.date === record.date) {
        resolvedId = existing.id;
        break;
      }
    }
    const normalized: AttendanceRecord = { ...record, id: resolvedId };
    this.attendanceMap.set(normalized.id, normalized);
    this.invalidateCollectionScope('attendance');
    this.enqueueWrite(`attendance/${normalized.id}`, async (db) => {
      await db
        .collection(COLLECTIONS.attendance)
        .doc(normalized.id)
        .set(stripUndefinedDeep(normalized));
    });
    return normalized;
  }

  public getPortfolio(): PortfolioItem[] {
    return Array.from(this.portfolioMap.values()).sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || ''))
    );
  }

  public addPortfolioItem(item: PortfolioItem): PortfolioItem {
    this.portfolioMap.set(item.id, item);
    this.invalidateCollectionScope('portfolio');
    this.enqueueWrite(`portfolio/${item.id}`, async (db) => {
      await db.collection(COLLECTIONS.portfolio).doc(item.id).set(stripUndefinedDeep(item));
    });
    return item;
  }

  public getComments(activityId?: string): PedagogicalComment[] {
    const all = Array.from(this.commentsMap.values()).sort((a, b) =>
      String(a.created_at || '').localeCompare(String(b.created_at || ''))
    );
    if (activityId) {
      return all.filter((c) => c.activity_id === activityId);
    }
    return all;
  }

  public addComment(comment: PedagogicalComment): PedagogicalComment {
    this.commentsMap.set(comment.id, comment);
    this.invalidateCollectionScope('comments');
    this.enqueueWrite(`comments/${comment.id}`, async (db) => {
      await db.collection(COLLECTIONS.comments).doc(comment.id).set(stripUndefinedDeep(comment));
    });
    return comment;
  }

  public deleteComment(id: string): PedagogicalComment | undefined {
    const deleted = this.commentsMap.get(id);
    if (!deleted) return undefined;
    this.commentsMap.delete(id);
    this.invalidateCollectionScope('comments');
    this.enqueueWrite(`delete comments/${id}`, async (db) => {
      await db.collection(COLLECTIONS.comments).doc(id).delete();
    });
    return deleted;
  }
}
