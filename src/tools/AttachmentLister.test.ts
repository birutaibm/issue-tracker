import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import AttachmentLister from '../tools/AttachmentLister.js';
import {
  getTestKnex,
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
} from '../__tests__/test-db.js';
import {
  TEST_BASE_DIR,
  setupTestEnvironment,
  teardownTestEnvironment,
} from '../__tests__/test-utils.js';
import { rm } from 'fs/promises';

describe('AttachmentLister Tool', () => {
  let projectId: number;
  let cardId: number;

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

    const knex = await getTestKnex();
    const [project] = await knex('projects')
      .insert({
        title: 'Test Project',
        path: 'projects/test-project',
      })
      .returning('*');
    projectId = project.id;

    const [card] = await knex('cards')
      .insert({
        title: 'Test Card',
        path: 'projects/test-project/cards/test-card.md',
        status: 'todo',
        project_id: project.id,
      })
      .returning('*');
    cardId = card.id;
  });

  it('should return empty array when no attachments exist', async () => {
    const result = await AttachmentLister.execute({ card_id: cardId });
    const content = JSON.parse(result.content[0].text);
    expect(content).toEqual([]);
  });

  it('should list attachments of a card', async () => {
    const knex = await getTestKnex();
    await knex('attachments').insert([
      {
        card_id: cardId,
        filename: 'a.pdf',
        original_filename: 'A.pdf',
        mime_type: 'application/pdf',
        size: 100,
      },
      {
        card_id: cardId,
        filename: 'b.png',
        original_filename: 'B.png',
        mime_type: 'image/png',
        size: 200,
      },
    ]);

    const result = await AttachmentLister.execute({ card_id: cardId });
    const content = JSON.parse(result.content[0].text);
    expect(content).toHaveLength(2);
    expect(content[0].filename).toBe('a.pdf');
    expect(content[1].filename).toBe('b.png');
  });

  it('should not return attachments from other cards', async () => {
    const knex = await getTestKnex();
    const [otherCard] = await knex('cards')
      .insert({
        title: 'Other Card',
        path: 'projects/test-project/cards/other-card.md',
        status: 'todo',
        project_id: projectId,
      })
      .returning('*');

    await knex('attachments').insert({
      card_id: otherCard.id,
      filename: 'other.pdf',
      original_filename: 'Other.pdf',
      mime_type: 'application/pdf',
      size: 50,
    });

    const result = await AttachmentLister.execute({ card_id: cardId });
    const content = JSON.parse(result.content[0].text);
    expect(content).toHaveLength(0);
  });

  it('should throw when card does not exist', async () => {
    await expect(AttachmentLister.execute({ card_id: 9999 })).rejects.toThrow(
      'Card with id 9999 not found'
    );
  });

  it('should throw when card_id is missing', async () => {
    await expect(AttachmentLister.execute({} as Record<string, unknown>)).rejects.toThrow(
      'card_id is required'
    );
  });
});
