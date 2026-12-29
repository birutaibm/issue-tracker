import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import {
  createCardLink,
  getCardLinkById,
  findCardLink,
  findRelatedLink,
  getParentLink,
  listCardLinksByCard,
  deleteCardLink,
} from './cardLink.js';
import {
  getTestKnex,
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
  createTestBoard,
} from '../../__tests__/test-db.js';

describe('CardLink Model', () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await truncateTestTables();
  });

  const createTestProject = async (title: string, path: string) => {
    const knex = await getTestKnex();
    const [project] = await knex('projects').insert({ title, path }).returning('*');
    return project;
  };

  const createTestCard = async (projectId: number, title: string, path: string) => {
    const knex = await getTestKnex();
    const [card] = await knex('cards')
      .insert({ title, path, project_id: projectId, board_id: await createTestBoard() })
      .returning('*');
    return card;
  };

  const setupCards = async () => {
    const project = await createTestProject('Test Project', 'projects/test-project');
    const cardA = await createTestCard(
      project.id,
      'Card A',
      'projects/test-project/cards/card-a.md'
    );
    const cardB = await createTestCard(
      project.id,
      'Card B',
      'projects/test-project/cards/card-b.md'
    );
    const cardC = await createTestCard(
      project.id,
      'Card C',
      'projects/test-project/cards/card-c.md'
    );
    return { project, cardA, cardB, cardC };
  };

  describe('createCardLink', () => {
    it('should create a new card link', async () => {
      const { cardA, cardB } = await setupCards();
      const link = await createCardLink({
        from_card_id: cardA.id,
        to_card_id: cardB.id,
        type: 'parent_of',
      });

      expect(link).toMatchObject({
        from_card_id: cardA.id,
        to_card_id: cardB.id,
        type: 'parent_of',
      });
      expect(link.id).toBeDefined();
      expect(link.created_at).toBeDefined();
    });

    it('should reject duplicate (from, to, type) links', async () => {
      const { cardA, cardB } = await setupCards();
      await createCardLink({ from_card_id: cardA.id, to_card_id: cardB.id, type: 'blocks' });

      await expect(
        createCardLink({ from_card_id: cardA.id, to_card_id: cardB.id, type: 'blocks' })
      ).rejects.toThrow();
    });

    it('should allow the same pair with different types', async () => {
      const { cardA, cardB } = await setupCards();
      await createCardLink({ from_card_id: cardA.id, to_card_id: cardB.id, type: 'blocks' });

      await expect(
        createCardLink({ from_card_id: cardA.id, to_card_id: cardB.id, type: 'related' })
      ).resolves.toBeDefined();
    });

    it('should enforce a single parent per card (partial unique index)', async () => {
      const { cardA, cardB, cardC } = await setupCards();
      // cardA é pai de cardC
      await createCardLink({ from_card_id: cardA.id, to_card_id: cardC.id, type: 'parent_of' });
      // cardB também tentaria ser pai de cardC
      await expect(
        createCardLink({ from_card_id: cardB.id, to_card_id: cardC.id, type: 'parent_of' })
      ).rejects.toThrow();
    });

    it('should allow the same card to parent multiple children', async () => {
      const { cardA, cardB, cardC } = await setupCards();
      await createCardLink({ from_card_id: cardA.id, to_card_id: cardB.id, type: 'parent_of' });
      await expect(
        createCardLink({ from_card_id: cardA.id, to_card_id: cardC.id, type: 'parent_of' })
      ).resolves.toBeDefined();
    });
  });

  describe('getCardLinkById', () => {
    it('should return a link by id', async () => {
      const { cardA, cardB } = await setupCards();
      const created = await createCardLink({
        from_card_id: cardA.id,
        to_card_id: cardB.id,
        type: 'related',
      });

      const link = await getCardLinkById(created.id);
      expect(link).toMatchObject({ id: created.id, type: 'related' });
    });

    it('should return undefined for non-existent id', async () => {
      expect(await getCardLinkById(999)).toBeUndefined();
    });
  });

  describe('findCardLink', () => {
    it('should find a link by pair and type', async () => {
      const { cardA, cardB } = await setupCards();
      await createCardLink({ from_card_id: cardA.id, to_card_id: cardB.id, type: 'blocks' });

      const link = await findCardLink(cardA.id, cardB.id, 'blocks');
      expect(link).toBeDefined();
      expect(link?.from_card_id).toBe(cardA.id);
    });

    it('should not find the reverse pair for directional links', async () => {
      const { cardA, cardB } = await setupCards();
      await createCardLink({ from_card_id: cardA.id, to_card_id: cardB.id, type: 'blocks' });

      expect(await findCardLink(cardB.id, cardA.id, 'blocks')).toBeUndefined();
    });
  });

  describe('findRelatedLink', () => {
    it('should find a related link in canonical order', async () => {
      const { cardA, cardB } = await setupCards();
      await createCardLink({
        from_card_id: Math.min(cardA.id, cardB.id),
        to_card_id: Math.max(cardA.id, cardB.id),
        type: 'related',
      });

      expect(await findRelatedLink(cardA.id, cardB.id)).toBeDefined();
      expect(await findRelatedLink(cardB.id, cardA.id)).toBeDefined();
    });

    it('should return undefined when no related link exists', async () => {
      const { cardA, cardB } = await setupCards();
      expect(await findRelatedLink(cardA.id, cardB.id)).toBeUndefined();
    });
  });

  describe('getParentLink', () => {
    it('should return the parent link of a child card', async () => {
      const { cardA, cardB } = await setupCards();
      await createCardLink({ from_card_id: cardA.id, to_card_id: cardB.id, type: 'parent_of' });

      const link = await getParentLink(cardB.id);
      expect(link?.from_card_id).toBe(cardA.id);
      expect(link?.to_card_id).toBe(cardB.id);
    });

    it('should return undefined when the card has no parent', async () => {
      const { cardA } = await setupCards();
      expect(await getParentLink(cardA.id)).toBeUndefined();
    });
  });

  describe('listCardLinksByCard', () => {
    it('should list links in both directions', async () => {
      const { cardA, cardB, cardC } = await setupCards();
      await createCardLink({ from_card_id: cardA.id, to_card_id: cardB.id, type: 'parent_of' });
      await createCardLink({ from_card_id: cardC.id, to_card_id: cardA.id, type: 'blocks' });
      await createCardLink({
        from_card_id: Math.min(cardA.id, cardC.id),
        to_card_id: Math.max(cardA.id, cardC.id),
        type: 'related',
      });

      const links = await listCardLinksByCard(cardA.id);
      expect(links).toHaveLength(3);
      expect(links.map((l) => l.type).sort()).toEqual(['blocks', 'parent_of', 'related']);
    });

    it('should return empty array when the card has no links', async () => {
      const { cardA } = await setupCards();
      expect(await listCardLinksByCard(cardA.id)).toEqual([]);
    });
  });

  describe('deleteCardLink', () => {
    it('should delete a link by id', async () => {
      const { cardA, cardB } = await setupCards();
      const created = await createCardLink({
        from_card_id: cardA.id,
        to_card_id: cardB.id,
        type: 'related',
      });

      expect(await deleteCardLink(created.id)).toBe(true);
      expect(await getCardLinkById(created.id)).toBeUndefined();
    });

    it('should return false for non-existent id', async () => {
      expect(await deleteCardLink(999)).toBe(false);
    });
  });
});
