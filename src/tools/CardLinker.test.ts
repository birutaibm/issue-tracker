import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import CardLinker from '../tools/CardLinker.js';
import {
  getTestKnex,
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
  createTestBoard,
} from '../__tests__/test-db.js';
import { ensureBaseDir } from '../services/FileSystem.js';
import {
  TEST_BASE_DIR,
  setupTestEnvironment,
  teardownTestEnvironment,
} from '../__tests__/test-utils.js';
import { rm } from 'fs/promises';

describe('CardLinker Tool', () => {
  beforeAll(async () => {
    await setupTestDatabase();
    await setupTestEnvironment();
  });

  afterAll(async () => {
    await teardownTestDatabase();
    await teardownTestEnvironment();
  });

  beforeEach(async () => {
    await truncateTestTables();
    await rm(TEST_BASE_DIR, { recursive: true, force: true }).catch(() => {});
    await ensureBaseDir();
  });

  const createTestProject = async () => {
    const knex = await getTestKnex();
    const [project] = await knex('projects')
      .insert({ title: 'Test Project', path: 'projects/test-project' })
      .returning('*');
    return project;
  };

  const createTestCard = async (projectId: number, title: string, path: string) => {
    const knex = await getTestKnex();
    const [card] = await knex('cards')
      .insert({ title, path, project_id: projectId, board_id: await createTestBoard() })
      .returning('*');
    return card;
  };

  const setupTwoCards = async () => {
    const project = await createTestProject();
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
    return { project, cardA, cardB };
  };

  const setupThreeCards = async () => {
    const { project, cardA, cardB } = await setupTwoCards();
    const cardC = await createTestCard(
      project.id,
      'Card C',
      'projects/test-project/cards/card-c.md'
    );
    return { project, cardA, cardB, cardC };
  };

  it('should link a card as child of the target', async () => {
    const { cardA, cardB } = await setupTwoCards();

    const result = await CardLinker.execute({
      card_id: cardB.id,
      target_card_id: cardA.id,
      type: 'child_of',
    });

    const links = JSON.parse(result.content[0].text);
    expect(links.parent).not.toBeNull();
    expect(links.parent.card.id).toBe(cardA.id);
    expect(links.parent.card.title).toBe('Card A');
  });

  it('should link blocks and blocked_by', async () => {
    const { cardA, cardB, cardC } = await setupThreeCards();

    const blocksResult = await CardLinker.execute({
      card_id: cardA.id,
      target_card_id: cardB.id,
      type: 'blocks',
    });
    const blocksLinks = JSON.parse(blocksResult.content[0].text);
    expect(blocksLinks.blocks).toHaveLength(1);
    expect(blocksLinks.blocks[0].card.id).toBe(cardB.id);

    // blocked_by é açúcar para blocks invertido (relação distinta da anterior)
    const blockedByResult = await CardLinker.execute({
      card_id: cardC.id,
      target_card_id: cardA.id,
      type: 'blocked_by',
    });
    const blockedByLinks = JSON.parse(blockedByResult.content[0].text);
    expect(blockedByLinks.blocked_by).toHaveLength(1);
    expect(blockedByLinks.blocked_by[0].card.id).toBe(cardA.id);
  });

  it('should link related cards symmetrically', async () => {
    const { cardA, cardB } = await setupTwoCards();

    const result = await CardLinker.execute({
      card_id: cardA.id,
      target_card_id: cardB.id,
      type: 'related',
    });

    const links = JSON.parse(result.content[0].text);
    expect(links.related).toHaveLength(1);
    expect(links.related[0].card.id).toBe(cardB.id);
  });

  it('should throw when required arguments are missing', async () => {
    const { cardA } = await setupTwoCards();

    await expect(CardLinker.execute({ card_id: cardA.id, type: 'related' })).rejects.toThrow(
      'card_id, target_card_id and type are required'
    );
  });

  it('should throw for a self link', async () => {
    const { cardA } = await setupTwoCards();

    await expect(
      CardLinker.execute({ card_id: cardA.id, target_card_id: cardA.id, type: 'related' })
    ).rejects.toThrow('A card cannot be linked to itself');
  });

  it('should throw for unknown cards', async () => {
    const { cardA } = await setupTwoCards();

    await expect(
      CardLinker.execute({ card_id: 999, target_card_id: cardA.id, type: 'related' })
    ).rejects.toThrow('Card with id 999 not found');

    await expect(
      CardLinker.execute({ card_id: cardA.id, target_card_id: 999, type: 'related' })
    ).rejects.toThrow('Card with id 999 not found');
  });

  it('should throw for a hierarchy cycle', async () => {
    const { cardA, cardB } = await setupTwoCards();

    await CardLinker.execute({
      card_id: cardB.id,
      target_card_id: cardA.id,
      type: 'child_of',
    });

    await expect(
      CardLinker.execute({ card_id: cardA.id, target_card_id: cardB.id, type: 'child_of' })
    ).rejects.toThrow('This link would create a cycle in the card hierarchy');
  });

  it('should throw for a blocks cycle', async () => {
    const { cardA, cardB } = await setupTwoCards();

    await CardLinker.execute({
      card_id: cardA.id,
      target_card_id: cardB.id,
      type: 'blocks',
    });

    await expect(
      CardLinker.execute({ card_id: cardB.id, target_card_id: cardA.id, type: 'blocks' })
    ).rejects.toThrow('This link would create a cycle of blocked cards');
  });
});
