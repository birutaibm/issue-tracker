import { describe, it, expect, beforeEach, afterEach, afterAll } from '@jest/globals';
import {
  getCardLinks,
  linkCards,
  unlinkCards,
  deleteCardLinkById,
  isLinkType,
  CardLinkError,
} from '../services/cardLinkService.js';
import { createCard, deleteCard, getCardWithContent } from '../services/cardService.js';
import {
  setupTestEnvironment,
  teardownTestEnvironment,
  createTestProjectWithBoard,
} from '../__tests__/test-utils.js';
import {
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
  getTestKnex,
} from '../__tests__/test-db.js';

describe('Card Link Service', () => {
  let projectId: number;
  let projectBId: number;
  let boardId: number;
  let boardBId: number;
  let cardA: { id: number };
  let cardB: { id: number };
  let cardC: { id: number };

  beforeEach(async () => {
    await setupTestEnvironment();
    await setupTestDatabase();
    const { project, board } = await createTestProjectWithBoard('Test Project');
    const { project: projectB, board: boardB } = await createTestProjectWithBoard('Other Project');
    projectId = project.id;
    projectBId = projectB.id;
    boardId = board.id;
    boardBId = boardB.id;
    cardA = await createCard(projectId, boardId, 'Card A', 'Description A');
    cardB = await createCard(projectId, boardId, 'Card B', 'Description B');
    cardC = await createCard(projectId, boardId, 'Card C', 'Description C');
  });

  afterEach(async () => {
    await truncateTestTables();
  });

  afterAll(async () => {
    await teardownTestDatabase();
    await teardownTestEnvironment();
  });

  const expectCardLinkError = async (
    promise: Promise<unknown>,
    message: string,
    status: number
  ) => {
    const err = await promise.catch((e) => e);
    expect(err).toBeInstanceOf(CardLinkError);
    expect((err as CardLinkError).message).toBe(message);
    expect((err as CardLinkError).status).toBe(status);
  };

  describe('isLinkType', () => {
    it('should accept the four link types', () => {
      expect(isLinkType('child_of')).toBe(true);
      expect(isLinkType('blocks')).toBe(true);
      expect(isLinkType('blocked_by')).toBe(true);
      expect(isLinkType('related')).toBe(true);
    });

    it('should reject invalid values', () => {
      expect(isLinkType('parent_of')).toBe(false);
      expect(isLinkType('')).toBe(false);
      expect(isLinkType(1)).toBe(false);
      expect(isLinkType(undefined)).toBe(false);
    });
  });

  describe('getCardLinks', () => {
    it('should return empty groups for a card without links', async () => {
      const links = await getCardLinks(cardA.id);
      expect(links).toEqual({
        parent: null,
        children: [],
        blocks: [],
        blocked_by: [],
        related: [],
      });
    });
  });

  describe('linkCards child_of', () => {
    it('should set the target as parent of the card', async () => {
      const links = await linkCards(cardB.id, cardA.id, 'child_of');

      expect(links.parent).not.toBeNull();
      expect(links.parent?.card.id).toBe(cardA.id);
      expect(links.parent?.card.title).toBe('Card A');
      expect(links.parent?.card.status).toBe('todo');
      expect(links.children).toEqual([]);
    });

    it('should show the card as a child from the parent side', async () => {
      await linkCards(cardB.id, cardA.id, 'child_of');

      const childLinks = await getCardLinks(cardB.id);
      const parentLinks = await getCardLinks(cardA.id);
      expect(parentLinks.parent).toBeNull();
      expect(parentLinks.children).toHaveLength(1);
      expect(parentLinks.children[0].card.id).toBe(cardB.id);
      expect(parentLinks.children[0].link_id).toBe(childLinks.parent?.link_id);
    });

    it('should replace the previous parent', async () => {
      await linkCards(cardB.id, cardA.id, 'child_of');
      const links = await linkCards(cardB.id, cardC.id, 'child_of');

      expect(links.parent?.card.id).toBe(cardC.id);

      // O link antigo foi removido: cardA não tem mais cardB como filho
      const oldParentLinks = await getCardLinks(cardA.id);
      expect(oldParentLinks.children).toHaveLength(0);

      const knex = await getTestKnex();
      const count = await knex('card_links').where({ type: 'parent_of', to_card_id: cardB.id });
      expect(count).toHaveLength(1);
    });

    it('should be idempotent when setting the same parent again', async () => {
      await linkCards(cardB.id, cardA.id, 'child_of');
      const links = await linkCards(cardB.id, cardA.id, 'child_of');

      expect(links.parent?.card.id).toBe(cardA.id);

      const knex = await getTestKnex();
      const rows = await knex('card_links').where({ type: 'parent_of', to_card_id: cardB.id });
      expect(rows).toHaveLength(1);
    });

    it('should allow one parent to have many children', async () => {
      await linkCards(cardB.id, cardA.id, 'child_of');
      await linkCards(cardC.id, cardA.id, 'child_of');

      const parentLinks = await getCardLinks(cardA.id);
      const childIds = parentLinks.children.map((c) => c.card.id).sort();
      expect(childIds).toEqual([cardB.id, cardC.id].sort());
    });

    it('should reject a direct hierarchy cycle', async () => {
      await linkCards(cardB.id, cardA.id, 'child_of');
      await expectCardLinkError(
        linkCards(cardA.id, cardB.id, 'child_of'),
        'This link would create a cycle in the card hierarchy',
        400
      );
    });

    it('should reject a transitive hierarchy cycle', async () => {
      // C filho de B, B filho de A; C como pai de A fecharia o ciclo
      await linkCards(cardC.id, cardB.id, 'child_of');
      await linkCards(cardB.id, cardA.id, 'child_of');

      await expectCardLinkError(
        linkCards(cardA.id, cardC.id, 'child_of'),
        'This link would create a cycle in the card hierarchy',
        400
      );
    });
  });

  describe('linkCards blocks', () => {
    it('should register that the card blocks the target', async () => {
      const links = await linkCards(cardA.id, cardB.id, 'blocks');

      expect(links.blocks).toHaveLength(1);
      expect(links.blocks[0].card.id).toBe(cardB.id);
      expect(links.blocked_by).toEqual([]);
    });

    it('should show as blocked_by from the target side', async () => {
      await linkCards(cardA.id, cardB.id, 'blocks');

      const targetLinks = await getCardLinks(cardB.id);
      expect(targetLinks.blocked_by).toHaveLength(1);
      expect(targetLinks.blocked_by[0].card.id).toBe(cardA.id);
      expect(targetLinks.blocks).toEqual([]);
    });

    it('should reject duplicate blocks', async () => {
      await linkCards(cardA.id, cardB.id, 'blocks');
      await expectCardLinkError(
        linkCards(cardA.id, cardB.id, 'blocks'),
        `Card ${cardA.id} already blocks card ${cardB.id}`,
        400
      );
    });

    it('should reject a direct blocks cycle', async () => {
      await linkCards(cardA.id, cardB.id, 'blocks');
      await expectCardLinkError(
        linkCards(cardB.id, cardA.id, 'blocks'),
        'This link would create a cycle of blocked cards',
        400
      );
    });

    it('should reject a transitive blocks cycle', async () => {
      // A blocks B, B blocks C; C blocks A fecharia o ciclo
      await linkCards(cardA.id, cardB.id, 'blocks');
      await linkCards(cardB.id, cardC.id, 'blocks');

      await expectCardLinkError(
        linkCards(cardC.id, cardA.id, 'blocks'),
        'This link would create a cycle of blocked cards',
        400
      );
    });

    it('should allow one card to block many cards', async () => {
      await linkCards(cardA.id, cardB.id, 'blocks');
      await linkCards(cardA.id, cardC.id, 'blocks');

      const links = await getCardLinks(cardA.id);
      expect(links.blocks).toHaveLength(2);
    });
  });

  describe('linkCards blocked_by', () => {
    it('should register the target as blocker of the card', async () => {
      const links = await linkCards(cardB.id, cardA.id, 'blocked_by');

      expect(links.blocked_by).toHaveLength(1);
      expect(links.blocked_by[0].card.id).toBe(cardA.id);

      const blockerLinks = await getCardLinks(cardA.id);
      expect(blockerLinks.blocks).toHaveLength(1);
      expect(blockerLinks.blocks[0].card.id).toBe(cardB.id);
    });

    it('should be a duplicate when the block already exists in the other direction', async () => {
      await linkCards(cardA.id, cardB.id, 'blocks');
      await expectCardLinkError(
        linkCards(cardB.id, cardA.id, 'blocked_by'),
        `Card ${cardB.id} is already blocked by card ${cardA.id}`,
        400
      );
    });

    it('should reject a blocks cycle created via blocked_by', async () => {
      await linkCards(cardA.id, cardB.id, 'blocks');
      await expectCardLinkError(
        linkCards(cardA.id, cardB.id, 'blocked_by'),
        'This link would create a cycle of blocked cards',
        400
      );
    });
  });

  describe('linkCards related', () => {
    it('should create a symmetric related link', async () => {
      const links = await linkCards(cardA.id, cardB.id, 'related');

      expect(links.related).toHaveLength(1);
      expect(links.related[0].card.id).toBe(cardB.id);

      const otherLinks = await getCardLinks(cardB.id);
      expect(otherLinks.related).toHaveLength(1);
      expect(otherLinks.related[0].card.id).toBe(cardA.id);
    });

    it('should be direction-agnostic (same link either way)', async () => {
      await linkCards(cardA.id, cardB.id, 'related');

      await expectCardLinkError(
        linkCards(cardB.id, cardA.id, 'related'),
        `Cards ${cardB.id} and ${cardA.id} are already related`,
        400
      );

      const knex = await getTestKnex();
      const rows = await knex('card_links').where({ type: 'related' });
      expect(rows).toHaveLength(1);
    });

    it('should store the pair in canonical order', async () => {
      await linkCards(cardA.id, cardB.id, 'related');

      const knex = await getTestKnex();
      const rows = await knex('card_links').where({ type: 'related' });
      expect(rows).toHaveLength(1);
      expect(rows[0].from_card_id).toBe(Math.min(cardA.id, cardB.id));
      expect(rows[0].to_card_id).toBe(Math.max(cardA.id, cardB.id));
    });
  });

  describe('linkCards validations', () => {
    it('should reject self links', async () => {
      await expectCardLinkError(
        linkCards(cardA.id, cardA.id, 'related'),
        'A card cannot be linked to itself',
        400
      );
    });

    it('should reject invalid link types', async () => {
      await expectCardLinkError(
        linkCards(cardA.id, cardB.id, 'parent_of' as never),
        'Invalid link type: parent_of. Use one of: child_of, blocks, blocked_by, related',
        400
      );
    });

    it('should reject when the source card does not exist', async () => {
      await expectCardLinkError(
        linkCards(999, cardB.id, 'related'),
        'Card with id 999 not found',
        404
      );
    });

    it('should reject when the target card does not exist', async () => {
      await expectCardLinkError(
        linkCards(cardA.id, 999, 'blocks'),
        'Card with id 999 not found',
        404
      );
    });

    it('should reject links between different projects', async () => {
      const otherCard = await createCard(projectBId, boardBId, 'Other Card', 'Other description');
      await expectCardLinkError(
        linkCards(cardA.id, otherCard.id, 'related'),
        'Cards must belong to the same project to be linked',
        400
      );
    });

    it("should reject preliminary 'creating' cards as source", async () => {
      const creatingCard = await createCard(projectId, boardId, null, '', 'creating');
      await expectCardLinkError(
        linkCards(creatingCard.id, cardB.id, 'related'),
        "Preliminary 'creating' cards cannot be linked",
        400
      );
    });

    it("should reject preliminary 'creating' cards as target", async () => {
      const creatingCard = await createCard(projectId, boardId, null, '', 'creating');
      await expectCardLinkError(
        linkCards(cardA.id, creatingCard.id, 'blocks'),
        "Preliminary 'creating' cards cannot be linked",
        400
      );
    });
  });

  describe('unlinkCards', () => {
    it('should remove a parent link via child_of', async () => {
      await linkCards(cardB.id, cardA.id, 'child_of');
      const links = await unlinkCards(cardB.id, cardA.id, 'child_of');

      expect(links.parent).toBeNull();
      expect(await getCardLinks(cardA.id)).toMatchObject({ children: [] });
    });

    it('should remove a blocks link', async () => {
      await linkCards(cardA.id, cardB.id, 'blocks');
      const links = await unlinkCards(cardA.id, cardB.id, 'blocks');

      expect(links.blocks).toEqual([]);
    });

    it('should remove a blocked_by link from the blocked side', async () => {
      await linkCards(cardA.id, cardB.id, 'blocks');
      const links = await unlinkCards(cardB.id, cardA.id, 'blocked_by');

      expect(links.blocked_by).toEqual([]);
    });

    it('should remove a related link from either side', async () => {
      await linkCards(cardA.id, cardB.id, 'related');

      const links = await unlinkCards(cardB.id, cardA.id, 'related');
      expect(links.related).toEqual([]);
      expect(await getCardLinks(cardA.id)).toMatchObject({ related: [] });
    });

    it('should throw 404 when the link does not exist', async () => {
      await expectCardLinkError(
        unlinkCards(cardA.id, cardB.id, 'related'),
        `No 'related' link found between card ${cardA.id} and card ${cardB.id}`,
        404
      );
    });
  });

  describe('deleteCardLinkById', () => {
    it('should delete a link that belongs to the card', async () => {
      const links = await linkCards(cardA.id, cardB.id, 'blocks');
      const linkId = links.blocks[0].link_id;

      expect(await deleteCardLinkById(cardA.id, linkId)).toBe(true);
      expect(await getCardLinks(cardA.id)).toMatchObject({ blocks: [] });
    });

    it('should delete a link from the other side of the relation', async () => {
      const links = await linkCards(cardA.id, cardB.id, 'blocks');
      const linkId = links.blocks[0].link_id;

      expect(await deleteCardLinkById(cardB.id, linkId)).toBe(true);
    });

    it('should return false for a link of another card', async () => {
      const links = await linkCards(cardA.id, cardB.id, 'blocks');
      const linkId = links.blocks[0].link_id;

      expect(await deleteCardLinkById(cardC.id, linkId)).toBe(false);
    });

    it('should return false for a non-existent link', async () => {
      expect(await deleteCardLinkById(cardA.id, 999)).toBe(false);
    });
  });

  describe('integration with cardService', () => {
    it('should include links in getCardWithContent', async () => {
      await linkCards(cardB.id, cardA.id, 'child_of');
      await linkCards(cardA.id, cardC.id, 'blocks');

      const card = await getCardWithContent(cardA.id);
      expect(card?.links.parent).toBeNull();
      expect(card?.links.children).toHaveLength(1);
      expect(card?.links.blocks).toHaveLength(1);
    });

    it('should remove links when deleting a card', async () => {
      await linkCards(cardB.id, cardA.id, 'child_of');
      await linkCards(cardA.id, cardC.id, 'blocks');
      await linkCards(cardB.id, cardC.id, 'related');

      await deleteCard(cardA.id);

      // Filho fica órfão, bloqueado é liberado; o related B↔C não envolvia
      // cardA e deve sobreviver.
      const orphan = await getCardLinks(cardB.id);
      expect(orphan.parent).toBeNull();
      const freed = await getCardLinks(cardC.id);
      expect(freed.blocked_by).toEqual([]);
      expect(freed.related).toHaveLength(1);

      const knex = await getTestKnex();
      const remaining = await knex('card_links');
      expect(remaining).toHaveLength(1);
      expect(remaining[0].type).toBe('related');
    });
  });
});
