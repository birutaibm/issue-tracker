import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import AttachmentAdder from '../tools/AttachmentAdder.js';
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
import { join } from 'path';

describe('AttachmentAdder Tool', () => {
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

  it('should add a text attachment to a card', async () => {
    const project = await createTestProject();
    const card = await createTestCard(project.id);

    const result = await AttachmentAdder.execute({
      card_id: card.id,
      filename: 'notes.txt',
      content: 'Hello world',
      mime_type: 'text/plain',
    });

    expect(result).toHaveProperty('content');
    const content = JSON.parse(result.content[0].text);
    expect(content).toMatchObject({
      card_id: card.id,
      original_filename: 'notes.txt',
      mime_type: 'text/plain',
      size: 11,
    });
    expect(content.id).toBeDefined();
    expect(content.filename).toBeDefined();
  });

  it('should add an image attachment to a card', async () => {
    const project = await createTestProject();
    const card = await createTestCard(project.id);
    const imageBuffer = Buffer.from('fake-image-bytes');
    const base64Content = imageBuffer.toString('base64');

    const result = await AttachmentAdder.execute({
      card_id: card.id,
      filename: 'photo.png',
      content: base64Content,
      mime_type: 'image/png',
      encoding: 'base64',
    });

    const content = JSON.parse(result.content[0].text);
    expect(content.mime_type).toBe('image/png');
    expect(content.original_filename).toBe('photo.png');
    expect(content.size).toBe(imageBuffer.length);
  });

  it('should auto-detect mime type from filename when not provided', async () => {
    const project = await createTestProject();
    const card = await createTestCard(project.id);

    const result = await AttachmentAdder.execute({
      card_id: card.id,
      filename: 'document.pdf',
      content: '%PDF-1.4',
    });

    const content = JSON.parse(result.content[0].text);
    expect(content.mime_type).toBe('application/pdf');
  });

  it('should write the attachment file to the card directory', async () => {
    const project = await createTestProject();
    const card = await createTestCard(project.id);

    await AttachmentAdder.execute({
      card_id: card.id,
      filename: 'notes.txt',
      content: 'File content here',
      mime_type: 'text/plain',
    });

    const fs = await import('fs/promises');
    const knex = await getTestKnex();
    const attachments = await knex('attachments').where({ card_id: card.id });
    const attachment = attachments[0];

    const attachmentPath = join(TEST_BASE_DIR, card.path.replace('.md', ''), attachment.filename);
    const fileContent = await fs.readFile(attachmentPath, 'utf-8');

    expect(fileContent).toBe('File content here');
  });

  it('should throw error when card_id is missing', async () => {
    await expect(AttachmentAdder.execute({ filename: 'file.txt', content: 'x' })).rejects.toThrow(
      'card_id, filename and content are required'
    );
  });

  it('should throw error when filename is missing', async () => {
    const project = await createTestProject();
    const card = await createTestCard(project.id);

    await expect(AttachmentAdder.execute({ card_id: card.id, content: 'x' })).rejects.toThrow(
      'card_id, filename and content are required'
    );
  });

  it('should throw error when content is missing', async () => {
    const project = await createTestProject();
    const card = await createTestCard(project.id);

    await expect(
      AttachmentAdder.execute({ card_id: card.id, filename: 'file.txt' })
    ).rejects.toThrow('card_id, filename and content are required');
  });

  it('should throw error for non-existent card', async () => {
    await expect(
      AttachmentAdder.execute({
        card_id: 999,
        filename: 'file.txt',
        content: 'x',
      })
    ).rejects.toThrow('Card with id 999 not found');
  });

  it('should reject disallowed file types', async () => {
    const project = await createTestProject();
    const card = await createTestCard(project.id);

    await expect(
      AttachmentAdder.execute({
        card_id: card.id,
        filename: 'malware.exe',
        content: 'binary',
        mime_type: 'application/x-msdownload',
      })
    ).rejects.toThrow('File type not allowed');
  });
});
