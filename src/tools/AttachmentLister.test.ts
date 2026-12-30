import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import AttachmentLister from '../tools/AttachmentLister.js';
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

describe('AttachmentLister Tool', () => {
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
      .insert({
        title: 'Test Project',
        path: 'projects/test-project',
      })
      .returning('*');
    return project;
  };

  const createTestCard = async (projectId: number) => {
    const knex = await getTestKnex();
    const [card] = await knex('cards')
      .insert({
        title: 'Test Card',
        path: 'projects/test-project/cards/test-card.md',
        project_id: projectId,
        board_id: await createTestBoard(),
      })
      .returning('*');
    return card;
  };

  it('should return empty array when card has no attachments', async () => {
    const project = await createTestProject();
    const card = await createTestCard(project.id);

    const result = await AttachmentLister.execute({ card_id: card.id });
    const attachments = JSON.parse(result.content[0].text);

    expect(attachments).toEqual([]);
  });

  it('should list attachments of a card with metadata', async () => {
    const project = await createTestProject();
    const card = await createTestCard(project.id);

    const { uploadAttachment } = await import('../services/attachmentService.js');
    await uploadAttachment(card.id, Buffer.from('img data'), 'photo.png', 'image/png');
    await uploadAttachment(card.id, Buffer.from('text data'), 'notes.txt', 'text/plain');

    const result = await AttachmentLister.execute({ card_id: card.id });
    const attachments = JSON.parse(result.content[0].text);

    expect(attachments).toHaveLength(2);
    expect(attachments[0].original_filename).toBe('photo.png');
    expect(attachments[1].original_filename).toBe('notes.txt');
    expect(attachments[0].mime_type).toBe('image/png');
    expect(attachments[1].mime_type).toBe('text/plain');
  });

  it('should populate content for text mime types', async () => {
    const project = await createTestProject();
    const card = await createTestCard(project.id);

    const { uploadAttachment } = await import('../services/attachmentService.js');
    await uploadAttachment(card.id, Buffer.from('hello world'), 'notes.txt', 'text/plain');

    const result = await AttachmentLister.execute({ card_id: card.id });
    const attachments = JSON.parse(result.content[0].text);

    expect(attachments).toHaveLength(1);
    expect(attachments[0].content).toBe('hello world');
  });

  it('should set content to null for binary mime types', async () => {
    const project = await createTestProject();
    const card = await createTestCard(project.id);

    const { uploadAttachment } = await import('../services/attachmentService.js');
    await uploadAttachment(card.id, Buffer.from('binary'), 'photo.png', 'image/png');

    const result = await AttachmentLister.execute({ card_id: card.id });
    const attachments = JSON.parse(result.content[0].text);

    expect(attachments).toHaveLength(1);
    expect(attachments[0].content).toBeNull();
  });

  it('should throw error when card_id is missing', async () => {
    await expect(AttachmentLister.execute({})).rejects.toThrow('card_id is required');
  });

  it('should throw error for non-existent card', async () => {
    await expect(AttachmentLister.execute({ card_id: 999 })).rejects.toThrow(
      'Card with id 999 not found'
    );
  });
});
