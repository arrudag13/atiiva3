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

export type DbProviderType = 'json' | 'firestore' | 'postgres' | 'supabase';

export interface ServerUserRecord extends User {
  passwordHash?: string;
  demoFallbackHashes?: string[];
}

export interface SessionRecord {
  token: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
}

export interface AuditLogFilter {
  school_id?: string;
  actor_user_id?: string;
  action?: string;
  resource_type?: string;
  limit?: number;
}

export interface RouteHydrationOptions {
  schoolId?: string;
  isGlobalAdmin?: boolean;
  userId?: string;
  method?: string;
}

export interface PersistedDatabaseSnapshot {
  users: ServerUserRecord[];
  organizations: Organization[];
  classes: ClassRoom[];
  students: Student[];
  assessments: MAPAAssessment[];
  results: MAPAResult[];
  lessonPlans: LessonPlan[];
  auditLogs: AuditLogEntry[];
  adaptiveSessions: Record<string, AdaptiveTestSession>;
  attendance?: AttendanceRecord[];
  portfolio?: PortfolioItem[];
  comments?: PedagogicalComment[];
  customActivities?: CustomActivityRecord[];
  checkins?: LessonPlanCheckinRecord[];
  sessions?: Record<string, SessionRecord>;
}

/**
 * Contrato abstrato de persistência (Repository Pattern) do ATIVA.
 * Permite alternar o backend de armazenamento (`DB_PROVIDER=json|firestore|postgres|supabase`)
 * sem alterar controllers Express nem motores pedagógicos.
 */
export interface DataRepository {
  readonly provider: DbProviderType;

  // --- Organizations ---
  getOrganizations(): Organization[];
  findOrganizationById(id: string): Organization | undefined;
  findOrganizationByName(name: string): Organization | undefined;
  createOrganization(org: Organization): Organization;

  // --- Users ---
  getUsers(): ServerUserRecord[];
  findUserById(id: string): ServerUserRecord | undefined;
  findUserByEmail(email: string): ServerUserRecord | undefined;
  findUserByIdentifier(identifier: string): ServerUserRecord | undefined;
  findMasterAdmin(): ServerUserRecord | undefined;
  findUserByIdAsync(id: string): Promise<ServerUserRecord | undefined>;
  findUserByEmailAsync(email: string): Promise<ServerUserRecord | undefined>;
  findUserByIdentifierAsync(identifier: string): Promise<ServerUserRecord | undefined>;
  findMasterAdminAsync(): Promise<ServerUserRecord | undefined>;
  migrateUserRecord(
    rawUser: Partial<ServerUserRecord> & Record<string, any>,
    existingRecord?: ServerUserRecord
  ): ServerUserRecord;
  resolveUserSchoolId(user: Partial<User>): string;
  saveUser(user: ServerUserRecord, options?: { prepend?: boolean }): ServerUserRecord;
  upsertUsers(users: Array<Partial<ServerUserRecord> & Record<string, any>>): {
    changed: boolean;
    count: number;
  };
  deleteUser(id: string): ServerUserRecord | undefined;
  deleteUsersByStudentId(studentId: string): number;

  // --- Persistent Auth Sessions (outside RAM) ---
  getSession(token: string): Promise<SessionRecord | undefined>;
  saveSession(session: SessionRecord): Promise<void>;
  deleteSession(token: string): Promise<boolean>;

  // --- Classes ---
  getClasses(): ClassRoom[];
  findClassById(id: string): ClassRoom | undefined;
  saveClass(classroom: ClassRoom): ClassRoom;

  // --- Students ---
  getStudents(): Student[];
  findStudentById(id: string): Student | undefined;
  getStudentsByClassId(classId: string): Student[];
  saveStudent(student: Student): Student;
  deleteStudent(id: string): Student | undefined;

  // --- Assessments (MAPA) ---
  getAssessments(): MAPAAssessment[];
  findAssessmentById(id: string): MAPAAssessment | undefined;
  saveAssessment(assessment: MAPAAssessment, options?: { prepend?: boolean }): MAPAAssessment;

  // --- Assessment Results ---
  getResults(): MAPAResult[];
  getResultsByStudentId(studentId: string): MAPAResult[];
  addResult(result: MAPAResult): MAPAResult;

  // --- Lesson Plans & Check-ins ---
  getLessonPlans(): LessonPlan[];
  findLessonPlanById(id: string): LessonPlan | undefined;
  hydrateLessonPlan(plan: LessonPlan): LessonPlan;
  saveLessonPlan(plan: LessonPlan): LessonPlan;
  deleteLessonPlan(id: string): LessonPlan | undefined;
  getCheckins(planId?: string): LessonPlanCheckinRecord[];
  saveCheckin(checkin: LessonPlanCheckinRecord): LessonPlanCheckinRecord;

  // --- Custom Activities (Acervo da Escola + Atividades IA) ---
  getCustomActivities(schoolId?: string, track?: string): CustomActivityRecord[];
  saveCustomActivity(activity: CustomActivityRecord): CustomActivityRecord;

  // --- Adaptive Sessions ---
  getAdaptiveSessions(): Record<string, AdaptiveTestSession>;
  getAdaptiveSessionsByStudent(studentId: string): AdaptiveTestSession[];
  getAdaptiveSessionById(sessionId: string): AdaptiveTestSession | undefined;
  findUnfinishedAdaptiveSession(
    studentId: string,
    track: string,
    assessmentId?: string
  ): AdaptiveTestSession | undefined;
  saveAdaptiveSession(session: AdaptiveTestSession): AdaptiveTestSession;

  // --- Audit Logs (LGPD Art. 14) ---
  getAuditLogs(filter?: AuditLogFilter): AuditLogEntry[];
  appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'> & { id?: string; timestamp?: string }): AuditLogEntry;

  // --- Supporting Classroom Collections ---
  getAttendance(): AttendanceRecord[];
  saveAttendance(record: AttendanceRecord): AttendanceRecord;
  getPortfolio(): PortfolioItem[];
  addPortfolioItem(item: PortfolioItem): PortfolioItem;
  getComments(activityId?: string): PedagogicalComment[];
  addComment(comment: PedagogicalComment): PedagogicalComment;
  deleteComment(id: string): PedagogicalComment | undefined;

  // --- Serverless Hydration, Flush & Health ---
  ensureReadyForRoute(routePath: string, options?: RouteHydrationOptions): Promise<void>;
  hasPendingWrites(): boolean;
  flushPendingWrites(): Promise<void>;
  checkConnection(): Promise<boolean>;

  // --- Explicit Persistence Flush ---
  persist(): void;
}
