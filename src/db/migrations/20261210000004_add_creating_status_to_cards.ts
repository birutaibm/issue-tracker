import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('cards', (table: Knex.TableBuilder) => {
    // Allow title to be NULL temporarily for preliminary 'creating' cards.
    // The path column remains NOT NULL — a temporary placeholder path is used
    // until the card is finalized and a proper slug is generated.
    table.text('title').nullable().alter();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('cards', (table: Knex.TableBuilder) => {
    table.text('title').notNullable().alter();
  });
}
