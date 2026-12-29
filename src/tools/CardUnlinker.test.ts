import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import CardUnlinker from '../tools/CardUnlinker.js';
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

describe('CardUnlinker Tool', () => {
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

  it('should remove a child_of link, leaving the card without a parent', async () => {
    const { cardA, cardB } = await setupTwoCards();
    await CardLinker.execute({ card_id: cardB.id, target_card_id: cardA.id, type: 'child_of' });

    const result = await CardUnlinker.execute({
      card_id: cardB.id,
      target_card_id: cardA.id,
      type: 'child_of',
    });

    const links = JSON.parse(result.content[0].text);
    expect(links.parent).toBeNull();

    const knex = await getTestKnex();
    expect(await knex('card_links')).toHaveLength(0);
  });

  it('should remove a blocks link via the blocked side (blocked_by)', async () => {
    const { cardA, cardB } = await setupTwoCards();
    await CardLinker.execute({ card_id: cardA.id, target_card_id: cardB.id, type: 'blocks' });

    const result = await CardUnlinker.execute({
      card_id: cardB.id,
      target_card_id: cardA.id,
      type: 'blocked_by',
    });

    const links = JSON.parse(result.content[0].text);
    expect(links.blocked_by).toEqual([]);
  });

  it('should remove a related link', async () => {
    const { cardA, cardB } = await setupTwoCards();
    await CardLinker.execute({ card_id: cardA.id, target_card_id: cardB.id, type: 'related' });

    const result = await CardUnlinker.execute({
      card_id: cardA.id,
      target_card_id: cardB.id,
      type: 'related',
    });

    const links = JSON.parse(result.content[0].text);
    expect(links.related).toEqual([]);
  });

  it('should throw when the link does not exist', async () => {
    const { cardA, cardB } = await setupTwoCards();

    await expect(
      CardUnlinker.execute({ card_id: cardA.id, target_card_id: cardB.id, type: 'related' })
    ).rejects.toThrow(`No 'related' link found between card ${cardA.id} and card ${cardB.id}`);
  });

  it('should throw when required arguments are missing', async () => {
    const { cardA } = await setupTwoCards();

    await expect(CardUnlinker.execute({ card_id: cardA.id, type: 'related' })).rejects.toThrow(
      'card_id, target_card_id and type are required'
    );
  });
});
