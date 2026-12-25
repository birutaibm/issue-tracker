import { getKnex } from '../client.js';

export type CardLinkType = 'parent_of' | 'blocks' | 'related';

export interface CardLink {
  id: number;
  from_card_id: number;
  to_card_id: number;
  type: CardLinkType;
  created_at: string;
  updated_at: string;
}

export interface CreateCardLinkInput {
  from_card_id: number;
  to_card_id: number;
  type: CardLinkType;
}

export async function createCardLink(input: CreateCardLinkInput): Promise<CardLink> {
  const knex = getKnex();
  const [link] = await knex('card_links').insert(input).returning('*');
  return link;
}

export async function getCardLinkById(id: number): Promise<CardLink | undefined> {
  const knex = getKnex();
  return knex('card_links').where({ id }).first();
}

export async function findCardLink(
  fromCardId: number,
  toCardId: number,
  type: CardLinkType
): Promise<CardLink | undefined> {
  const knex = getKnex();
  return knex('card_links').where({ from_card_id: fromCardId, to_card_id: toCardId, type }).first();
}

/**
 * Links 'related' são armazenados em ordem canônica (from < to);
 * a busca considera as duas direções.
 */
export async function findRelatedLink(
  cardAId: number,
  cardBId: number
): Promise<CardLink | undefined> {
  const knex = getKnex();
  return knex('card_links')
    .where({ type: 'related' })
    .andWhere((builder) => {
      builder.where({ from_card_id: cardAId, to_card_id: cardBId });
      builder.orWhere({ from_card_id: cardBId, to_card_id: cardAId });
    })
    .first();
}

/** Retorna o link de hierarquia em que o card é filho (to_card_id). */
export async function getParentLink(cardId: number): Promise<CardLink | undefined> {
  const knex = getKnex();
  return knex('card_links').where({ to_card_id: cardId, type: 'parent_of' }).first();
}

/** Lista todos os links em que o card participa (em qualquer direção). */
export async function listCardLinksByCard(cardId: number): Promise<CardLink[]> {
  const knex = getKnex();
  return knex('card_links')
    .where({ from_card_id: cardId })
    .orWhere({ to_card_id: cardId })
    .orderBy('id', 'asc');
}

export async function deleteCardLink(id: number): Promise<boolean> {
  const knex = getKnex();
  const deleted = await knex('card_links').where({ id }).delete();
  return deleted > 0;
}
