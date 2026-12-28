import { getKnex } from '../db/client.js';
import {
  createCardLink,
  findCardLink,
  findRelatedLink,
  getCardLinkById,
  getParentLink,
  listCardLinksByCard,
  deleteCardLink,
  type CardLink,
} from '../db/models/cardLink.js';
import type { Card, CardStatus } from '../db/models/card.js';
import type { CardSummary, CardLinks, LinkedCardSummary, LinkType } from '../shared/types.js';

export const LINK_TYPES: readonly LinkType[] = ['child_of', 'blocks', 'blocked_by', 'related'];

/**
 * Erro de domínio com status HTTP associado.
 * O controller/tools mapeiam `status` para a resposta (400/404/etc).
 */
export class CardLinkError extends Error {
  constructor(
    message: string,
    readonly status: number = 400
  ) {
    super(message);
    this.name = 'CardLinkError';
  }
}

export function isLinkType(value: unknown): value is LinkType {
  return typeof value === 'string' && (LINK_TYPES as readonly string[]).includes(value);
}

async function getCardOrThrow(cardId: number): Promise<Card> {
  const knex = getKnex();
  const card = await knex('cards').where({ id: cardId }).first();
  if (!card) {
    throw new CardLinkError(`Card with id ${cardId} not found`, 404);
  }
  return card;
}

/**
 * Criar "parentId parent_of childId" criaria um ciclo se childId já for
 * ancestral de parentId. Com um pai por card, basta caminhar a cadeia de
 * ancestrais de parentId.
 */
async function wouldCreateHierarchyCycle(parentId: number, childId: number): Promise<boolean> {
  const knex = getKnex();
  const edges = await knex('card_links')
    .where({ type: 'parent_of' })
    .select('from_card_id', 'to_card_id');

  const parentOf = new Map<number, number>(); // filho -> pai
  for (const edge of edges) {
    parentOf.set(Number(edge.to_card_id), Number(edge.from_card_id));
  }

  let current: number | undefined = parentId;
  const seen = new Set<number>();
  while (current !== undefined && !seen.has(current)) {
    if (current === childId) return true;
    seen.add(current);
    current = parentOf.get(current);
  }
  return false;
}

/**
 * Criar "blockerId blocks blockedId" criaria um ciclo se já existir um
 * caminho blockedId ⇝ blockerId seguindo os links de bloqueio.
 * BFS carregando todas as arestas de 'blocks' (escala de issue tracker é pequena).
 */
async function wouldCreateBlocksCycle(blockerId: number, blockedId: number): Promise<boolean> {
  const knex = getKnex();
  const edges = await knex('card_links')
    .where({ type: 'blocks' })
    .select('from_card_id', 'to_card_id');

  const blocksOf = new Map<number, number[]>(); // bloqueador -> bloqueados
  for (const edge of edges) {
    const from = Number(edge.from_card_id);
    const targets = blocksOf.get(from) ?? [];
    targets.push(Number(edge.to_card_id));
    blocksOf.set(from, targets);
  }

  const queue: number[] = [blockedId];
  const visited = new Set<number>([blockedId]);
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === blockerId) return true;
    for (const next of blocksOf.get(current) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return false;
}

/** Retorna os relacionamentos do card agrupados por tipo. */
export async function getCardLinks(cardId: number): Promise<CardLinks> {
  const links = await listCardLinksByCard(cardId);

  const otherIds = new Set<number>();
  for (const link of links) {
    otherIds.add(link.from_card_id === cardId ? link.to_card_id : link.from_card_id);
  }

  const summaries = new Map<number, CardSummary>();
  if (otherIds.size > 0) {
    const knex = getKnex();
    const cards = await knex('cards')
      .whereIn('id', [...otherIds])
      .select('id', 'title', 'status', 'board_id');
    for (const card of cards) {
      summaries.set(Number(card.id), {
        id: Number(card.id),
        title: card.title ?? '',
        status: card.status as CardStatus,
        board_id: Number(card.board_id ?? 0),
      });
    }
  }

  const groups: CardLinks = { parent: null, children: [], blocks: [], blocked_by: [], related: [] };
  for (const link of links) {
    const otherId = link.from_card_id === cardId ? link.to_card_id : link.from_card_id;
    const summary = summaries.get(otherId);
    // Cards deletados não deixam links pendentes (deleteCard os remove),
    // mas ignorar aqui evita qualquer dangling em dados legados.
    if (!summary) continue;
    const entry: LinkedCardSummary = { link_id: link.id, card: summary };
    if (link.type === 'parent_of') {
      if (link.to_card_id === cardId) {
        groups.parent = entry;
      } else {
        groups.children.push(entry);
      }
    } else if (link.type === 'blocks') {
      if (link.from_card_id === cardId) {
        groups.blocks.push(entry);
      } else {
        groups.blocked_by.push(entry);
      }
    } else {
      groups.related.push(entry);
    }
  }
  return groups;
}

/**
 * Cria um relacionamento entre dois cards, do ponto de vista de `cardId`:
 * - child_of: `cardId` passa a ser filho de `targetCardId` (substitui o pai atual)
 * - blocks: `cardId` bloqueia `targetCardId`
 * - blocked_by: `targetCardId` bloqueia `cardId`
 * - related: relação simétrica
 *
 * Retorna os links atualizados de `cardId`.
 */
export async function linkCards(
  cardId: number,
  targetCardId: number,
  type: LinkType
): Promise<CardLinks> {
  if (!isLinkType(type)) {
    throw new CardLinkError(
      `Invalid link type: ${String(type)}. Use one of: ${LINK_TYPES.join(', ')}`
    );
  }
  if (cardId === targetCardId) {
    throw new CardLinkError('A card cannot be linked to itself');
  }

  const source = await getCardOrThrow(cardId);
  const target = await getCardOrThrow(targetCardId);

  if (source.project_id !== target.project_id) {
    throw new CardLinkError('Cards must belong to the same project to be linked');
  }
  if (source.status === 'creating' || target.status === 'creating') {
    throw new CardLinkError("Preliminary 'creating' cards cannot be linked");
  }

  const knex = getKnex();

  if (type === 'child_of') {
    const existingParent = await getParentLink(cardId);
    if (existingParent && existingParent.from_card_id === targetCardId) {
      // set_parent idempotente: o alvo já é o pai atual
      return getCardLinks(cardId);
    }
    if (await wouldCreateHierarchyCycle(targetCardId, cardId)) {
      throw new CardLinkError('This link would create a cycle in the card hierarchy');
    }
    await knex.transaction(async (trx) => {
      if (existingParent) {
        await trx('card_links').where({ id: existingParent.id }).delete();
      }
      await trx('card_links').insert({
        from_card_id: targetCardId,
        to_card_id: cardId,
        type: 'parent_of',
      });
    });
  } else if (type === 'blocks') {
    if (await findCardLink(cardId, targetCardId, 'blocks')) {
      throw new CardLinkError(`Card ${cardId} already blocks card ${targetCardId}`);
    }
    if (await wouldCreateBlocksCycle(cardId, targetCardId)) {
      throw new CardLinkError('This link would create a cycle of blocked cards');
    }
    await createCardLink({ from_card_id: cardId, to_card_id: targetCardId, type: 'blocks' });
  } else if (type === 'blocked_by') {
    if (await findCardLink(targetCardId, cardId, 'blocks')) {
      throw new CardLinkError(`Card ${cardId} is already blocked by card ${targetCardId}`);
    }
    if (await wouldCreateBlocksCycle(targetCardId, cardId)) {
      throw new CardLinkError('This link would create a cycle of blocked cards');
    }
    await createCardLink({ from_card_id: targetCardId, to_card_id: cardId, type: 'blocks' });
  } else {
    if (await findRelatedLink(cardId, targetCardId)) {
      throw new CardLinkError(`Cards ${cardId} and ${targetCardId} are already related`);
    }
    const [from, to] = cardId < targetCardId ? [cardId, targetCardId] : [targetCardId, cardId];
    await createCardLink({ from_card_id: from, to_card_id: to, type: 'related' });
  }

  return getCardLinks(cardId);
}

/** Resolve o link correspondente ao trio (card, alvo, tipo) sem deletar. */
async function resolveLink(
  cardId: number,
  targetCardId: number,
  type: LinkType
): Promise<CardLink | undefined> {
  if (type === 'child_of') {
    return findCardLink(targetCardId, cardId, 'parent_of');
  }
  if (type === 'blocks') {
    return findCardLink(cardId, targetCardId, 'blocks');
  }
  if (type === 'blocked_by') {
    return findCardLink(targetCardId, cardId, 'blocks');
  }
  return findRelatedLink(cardId, targetCardId);
}

/**
 * Remove o relacionamento (card, alvo, tipo). Retorna os links atualizados
 * de `cardId`. Lança 404 se o link não existir.
 */
export async function unlinkCards(
  cardId: number,
  targetCardId: number,
  type: LinkType
): Promise<CardLinks> {
  if (!isLinkType(type)) {
    throw new CardLinkError(
      `Invalid link type: ${String(type)}. Use one of: ${LINK_TYPES.join(', ')}`
    );
  }

  const link = await resolveLink(cardId, targetCardId, type);
  if (!link) {
    throw new CardLinkError(
      `No '${type}' link found between card ${cardId} and card ${targetCardId}`,
      404
    );
  }

  await deleteCardLink(link.id);
  return getCardLinks(cardId);
}

/**
 * Remove um link pelo id, verificando que ele pertence ao card.
 * Retorna false se o link não existir ou não tocar o card.
 */
export async function deleteCardLinkById(cardId: number, linkId: number): Promise<boolean> {
  const link = await getCardLinkById(linkId);
  if (!link || (link.from_card_id !== cardId && link.to_card_id !== cardId)) {
    return false;
  }
  return deleteCardLink(linkId);
}
