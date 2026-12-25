import type { DataRepository, DbProviderType } from './DataRepository.js';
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
  ServerUserRecord,
} from './DataRepository.js';
export { JsonFileRepository } from './JsonFileRepository.js';
