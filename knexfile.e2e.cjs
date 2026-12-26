const { resolve } = require('path');

// E2E tests use the same database path as the dev server, but reset it first
const DB_DIR = resolve(process.env.HOME || '', 'issue-tracker', '.data');
const DB_PATH = resolve(DB_DIR, 'database.sqlite');

module.exports = {
  client: 'better-sqlite3',
  connection: { filename: DB_PATH },
  useNullAsDefault: true,
  migrations: {
    directory: resolve(__dirname, 'dist/db/migrations'),
    tableName: 'knex_migrations',
    // O dist contém os .d.ts gerados pelo tsc; carregar apenas os .js compilados
    loadExtensions: ['.js'],
  },
};
