import { getKnex } from '../client.js';

/**
 * Status de um card: slug de um status do board do card, ou 'creating'
 * (status de sistema para cards preliminares).
 */
export type CardStatus = string;

export interface Card {
  id: number;
  title: string | null;
  path: string;
  status: CardStatus;
  project_id: number;
  /** Board do card (par project x board); NOT NULL no banco. */
  board_id: number;
  created_at: string;
  updated_at: string;
}

export interface CreateCardInput {
  title: string | null;
  path: string;
  project_id: number;
  board_id?: number;
  status?: CardStatus;
}

export interface UpdateCardInput {
  title?: string | null;
  path?: string;
  status?: CardStatus;
  project_id?: number;
}

export async function createCard(input: CreateCardInput): Promise<Card> {
  const knex = getKnex();
  const [card] = await knex('cards').insert(input).returning('*');
  return card;
}

export async function getCardById(id: number): Promise<Card | undefined> {
  const knex = getKnex();
  return knex('cards').where({ id }).first();
}

export async function getCardByPath(path: string): Promise<Card | undefined> {
  const knex = getKnex();
  return knex('cards').where({ path }).first();
}

export async function listCards(projectId?: number): Promise<Card[]> {
  const knex = getKnex();
  const query = knex('cards').orderBy('created_at', 'desc').whereNot({ status: 'creating' });
  if (projectId !== undefined) {
    query.where({ project_id: projectId });
  }
  return query;
}

export async function updateCard(id: number, input: UpdateCardInput): Promise<Card | undefined> {
  const knex = getKnex();
  // If no fields to update, return the existing card
  if (Object.keys(input).length === 0) {
    return getCardById(id);
  }
  const [card] = await knex('cards').where({ id }).update(input).returning('*');
  return card;
}

export async function deleteCard(id: number): Promise<boolean> {
  const knex = getKnex();
  const deleted = await knex('cards').where({ id }).delete();
  return deleted > 0;
}
