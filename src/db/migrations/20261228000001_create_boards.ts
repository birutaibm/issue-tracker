import { Knex } from 'knex';

/**
 * Boards: cada board define os statuses que os cards podem assumir e as
 * transições permitidas entre eles. Projeto x Board é NxN (project_boards) e
 * cada card pertence a um par project x board (cards.board_id).
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('boards', (table) => {
    table.increments('id').primary();
    table.text('title').notNullable();
    table.timestamps(true, true);
  });

  await knex.schema.createTable('board_statuses', (table) => {
    table.increments('id').primary();
    table.integer('board_id').notNullable().references('id').inTable('boards').onDelete('CASCADE');
    // Slug do status — é o valor armazenado em cards.status.
    table.text('slug').notNullable();
    table.text('label').notNullable();
    table.text('color').notNullable().defaultTo('#607d8b');
    // Ordenação dos statuses no board; o primeiro é o status inicial dos novos cards.
    table.integer('position').notNullable().defaultTo(0);
    table.timestamps(true, true);
    table.unique(['board_id', 'slug']);
  });

  await knex.schema.createTable('board_transitions', (table) => {
    table.increments('id').primary();
    table.integer('board_id').notNullable().references('id').inTable('boards').onDelete('CASCADE');
    table
      .integer('from_status_id')
      .notNullable()
      .references('id')
      .inTable('board_statuses')
      .onDelete('CASCADE');
    table
      .integer('to_status_id')
      .notNullable()
      .references('id')
      .inTable('board_statuses')
      .onDelete('CASCADE');
    table.timestamps(true, true);
    table.unique(['from_status_id', 'to_status_id']);
  });

  await knex.schema.createTable('project_boards', (table) => {
    table
      .integer('project_id')
      .notNullable()
      .references('id')
      .inTable('projects')
      .onDelete('CASCADE');
    table.integer('board_id').notNullable().references('id').inTable('boards').onDelete('CASCADE');
    table.timestamps(true, true);
    table.primary(['project_id', 'board_id']);
  });

  // Board default para os dados existentes: mesmos statuses de hoje
  // (todo/in_progress/done) com transições livres entre eles, associado a
  // todos os projetos já existentes e fazendo backfill dos cards.
  const [mainBoardId] = await knex('boards').insert({ title: 'Main' });

  // Atenção: no SQLite, insert em lote retorna apenas o id da PRIMEIRA linha.
  // Insere um a um para obter os ids de todos os statuses.
  const statusIds: number[] = [];
  for (const status of [
    { slug: 'todo', label: 'Todo', color: '#ff9800', position: 0 },
    { slug: 'in_progress', label: 'In Progress', color: '#2196f3', position: 1 },
    { slug: 'done', label: 'Done', color: '#4caf50', position: 2 },
  ]) {
    const [id] = await knex('board_statuses').insert({ board_id: mainBoardId, ...status });
    statusIds.push(Number(id));
  }

  const transitions: { board_id: number; from_status_id: number; to_status_id: number }[] = [];
  for (const from of statusIds) {
    for (const to of statusIds) {
      if (from !== to) {
        transitions.push({ board_id: mainBoardId, from_status_id: from, to_status_id: to });
      }
    }
  }
  if (transitions.length > 0) {
    await knex('board_transitions').insert(transitions);
  }

  const projects = await knex('projects').select('id');
  if (projects.length > 0) {
    await knex('project_boards').insert(
      projects.map((project) => ({ project_id: project.id, board_id: mainBoardId }))
    );
  }

  // Coluna de board do card, adicionada ao final: NOT NULL com o board Main
  // como default. O default faz o backfill dos cards existentes (SQLite preenche
  // a nova coluna com o DEFAULT) e garante que todo card aponte para um board
  // também em inserts diretos no banco, sem depender da camada de serviço.
  await knex.schema.alterTable('cards', (table) => {
    table
      .integer('board_id')
      .notNullable()
      .defaultTo(mainBoardId)
      .references('id')
      .inTable('boards');
  });
  await knex.raw('CREATE INDEX idx_cards_board_id ON cards(board_id)');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('cards', (table) => {
    table.dropColumn('board_id');
  });
  await knex.schema.dropTable('project_boards');
  await knex.schema.dropTable('board_transitions');
  await knex.schema.dropTable('board_statuses');
  await knex.schema.dropTable('boards');
}
