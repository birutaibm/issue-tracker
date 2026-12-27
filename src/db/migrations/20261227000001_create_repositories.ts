import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('repositories', (table: Knex.TableBuilder) => {
    table.increments('id').primary();
    table
      .integer('project_id')
      .notNullable()
      .references('id')
      .inTable('projects')
      .onDelete('CASCADE');
    // URL do remote do repositório (ex.: `git remote get-url origin`).
    // Único globalmente: um remote identifica um único projeto, permitindo
    // a busca "qual projeto reúne os cards deste repositório".
    table.text('remote_url').notNullable().unique();
    table.text('description').notNullable();
    table.timestamps(true, true);
  });

  // Índice para listar repositórios de um projeto (o FK por si só não cria índice no SQLite).
  await knex.raw('CREATE INDEX idx_repositories_project_id ON repositories(project_id)');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('repositories');
}
