import Knex, { Knex as KnexType } from 'knex';
import { fileURLToPath } from 'url';
import { resolve } from 'path';
import { setupTestEnvironment } from './test-utils.js';
import { setTestKnexInstance, clearTestKnexInstance } from '../db/client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, '..', '..');

let testKnexInstance: KnexType | null = null;

export function getTestKnexConfig() {
  // Use shared in-memory database to allow multiple connections to see the same data
  return {
    client: 'better-sqlite3',
    connection: {
      filename: 'file::memory:?cache=shared',
    },
    useNullAsDefault: true,
    migrations: {
      directory: resolve(__dirname, 'db/migrations'),
      tableName: 'knex_migrations',
    },
  };
}

export async function getTestKnex(): Promise<KnexType> {
  if (!testKnexInstance) {
    testKnexInstance = Knex(getTestKnexConfig());
    setTestKnexInstance(testKnexInstance);
  }
  return testKnexInstance;
}

export async function runTestMigrations(): Promise<void> {
  const knex = await getTestKnex();
  await knex.migrate.latest();
}

export async function rollbackTestMigrations(): Promise<void> {
  const knex = await getTestKnex();
  await knex.migrate.rollback();
}

export async function closeTestKnex(): Promise<void> {
  if (testKnexInstance) {
    await testKnexInstance.destroy();
    testKnexInstance = null;
    clearTestKnexInstance();
  }
}

export async function setupTestDatabase(): Promise<void> {
  await setupTestEnvironment();
  const knex = await getTestKnex();
  // Drop all known tables to ensure a completely clean state in the shared
  // in-memory database, then run all migrations from scratch. A ordem respeita
  // as FKs (o better-sqlite3 do knex enforça foreign_keys): tabelas que
  // referenciam são derrubadas antes das referenciadas.
  await knex.schema.dropTableIfExists('repositories');
  await knex.schema.dropTableIfExists('card_links');
  await knex.schema.dropTableIfExists('comments');
  await knex.schema.dropTableIfExists('attachments');
  await knex.schema.dropTableIfExists('project_boards');
  await knex.schema.dropTableIfExists('board_transitions');
  await knex.schema.dropTableIfExists('board_statuses');
  await knex.schema.dropTableIfExists('cards');
  await knex.schema.dropTableIfExists('boards');
  await knex.schema.dropTableIfExists('projects');
  await knex.schema.dropTableIfExists('knex_migrations');
  await knex.schema.dropTableIfExists('knex_migrations_lock');
  await runTestMigrations();
}

export async function teardownTestDatabase(): Promise<void> {
  await closeTestKnex();
}

/**
 * Cria um board diretamente no banco (sem passar pelos services) para testes
 * que inserem cards via model/knex: cards.board_id é NOT NULL com FK
 * enforçada, então todo insert de card precisa de um board válido.
 */
export async function createTestBoard(title = 'Test Board'): Promise<number> {
  const knex = await getTestKnex();
  const [id] = await knex('boards').insert({ title });
  return Number(id);
}

export async function truncateTestTables(): Promise<void> {
  const knex = await getTestKnex();
  // Ordem reversa às dependências das FKs (enforçadas pelo better-sqlite3):
  // tabelas que referenciam são limpas antes das referenciadas.
  await knex('card_links').delete();
  await knex('comments').delete();
  await knex('attachments').delete();
  await knex('repositories').delete();
  await knex('project_boards').delete();
  await knex('board_transitions').delete();
  await knex('board_statuses').delete();
  await knex('cards').delete();
  await knex('boards').delete();
  await knex('projects').delete();
}

export function resetTestKnex(): void {
  if (testKnexInstance) {
    testKnexInstance.destroy();
    testKnexInstance = null;
    clearTestKnexInstance();
  }
}
