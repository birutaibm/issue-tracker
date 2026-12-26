import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('card_links', (table: Knex.TableBuilder) => {
    table.increments('id').primary();
    table.integer('from_card_id').notNullable().references('id').inTable('cards');
    table.integer('to_card_id').notNullable().references('id').inTable('cards');
    // 'parent_of' (from = pai, to = filho)
    // 'blocks' (from = bloqueador, to = bloqueado)
    // 'related' (simétrico, armazenado em ordem canônica from < to)
    table.text('type').notNullable();
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());
    table.unique(['from_card_id', 'to_card_id', 'type']);
  });

  // Garante no banco, além do service, que um card tenha no máximo um pai.
  await knex.raw(
    "CREATE UNIQUE INDEX idx_card_links_single_parent ON card_links(to_card_id) WHERE type = 'parent_of'"
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('card_links');
}
