import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('attachments', (table: Knex.TableBuilder) => {
    table.increments('id').primary();
    table.integer('card_id').notNullable().references('id').inTable('cards').onDelete('CASCADE');
    table.text('filename').notNullable(); // nome armazenado no filesystem
    table.text('original_filename').notNullable(); // nome original do upload
    table.text('mime_type').notNullable();
    table.integer('size').notNullable(); // bytes
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('attachments');
}
