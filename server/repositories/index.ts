import { getFirebaseAdminApp } from '../firebaseAdmin.js';
import type { DataRepository, DbProviderType } from './DataRepository.js';
import { FirestoreRepository } from './FirestoreRepository.js';
import { JsonFileRepository } from './JsonFileRepository.js';

let singletonRepository: DataRepository | null = null;

/**
 * Factory de persistência controlada por `process.env.DB_PROVIDER || 'json'`.
 * Garante desacoplamento total entre controllers/motores e o mecanismo de banco de dados.
 */
export function createDataRepository(providerOverride?: string): DataRepository {
  const provider = String(providerOverride || process.env.DB_PROVIDER || 'json')
    .trim()
    .toLowerCase() as DbProviderType;

  if (provider === 'firestore') {
    const adminApp = getFirebaseAdminApp();
    if (!adminApp) {
      console.warn(
        '[DataRepositoryFactory] DB_PROVIDER="firestore" configurado, mas Firebase Admin SDK não foi inicializado (verifique FIREBASE_SERVICE_ACCOUNT_JSON). Utilizando JsonFileRepository como fallback seguro.'
      );
      return new JsonFileRepository();
    }
    return new FirestoreRepository();
  }

  if (provider === 'json' || !provider) {
    return new JsonFileRepository();
  }

  if (provider === 'postgres' || provider === 'supabase') {
    console.warn(
      `[DataRepositoryFactory] DB_PROVIDER="${provider}" configurado sem adaptador SQL ativo neste ambiente; utilizando JsonFileRepository como fallback seguro. Aplique database/schema.sql no PostgreSQL/Supabase e conecte o adaptador correspondente em produção.`
    );
    return new JsonFileRepository();
  }

  console.warn(
    `[DataRepositoryFactory] DB_PROVIDER desconhecido ("${provider}"); utilizando "json" por padrão.`
  );
  return new JsonFileRepository();
}

export function getDataRepository(): DataRepository {
  if (!singletonRepository) {
    singletonRepository = createDataRepository();
  }
  return singletonRepository;
}

export type {
  AuditLogFilter,
  DataRepository,
  DbProviderType,
  PersistedDatabaseSnapshot,
  RouteHydrationOptions,
  ServerUserRecord,
  SessionRecord,
} from './DataRepository.js';
export { FirestoreRepository, probeFirestoreConnection } from './FirestoreRepository.js';
export { JsonFileRepository } from './JsonFileRepository.js';
