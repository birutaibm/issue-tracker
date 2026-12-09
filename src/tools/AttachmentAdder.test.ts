import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import AttachmentAdder from '../tools/AttachmentAdder.js';
import {
  getTestKnex,
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
} from '../__tests__/test-db.js';
import { ensureBaseDir } from '../services/FileSystem.js';
import {
  TEST_BASE_DIR,
  setupTestEnvironment,
  teardownTestEnvironment,
} from '../__tests__/test-utils.js';
import { rm } from 'fs/promises';

describe('AttachmentAdder Tool', () => {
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
    await ensureBaseDir();

    const knex = await getTestKnex();
    const [project] = await knex('projects')
      .insert({
        title: 'Test Project',
        path: 'projects/test-project',
      })
      .returning('*');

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

  it('should add a text attachment to a card', async () => {
    const result = await AttachmentAdder.execute({
      card_id: cardId,
      filename: 'note.txt',
      content: 'Hello attachment',
      mime_type: 'text/plain',
    });

    expect(result).toHaveProperty('content');
    const content = JSON.parse(result.content[0].text);
    expect(content).toMatchObject({
      card_id: cardId,
      filename: 'note.txt',
      original_filename: 'note.txt',
      mime_type: 'text/plain',
      size: 16,
    });
    expect(content.download_url).toBe(`/api/cards/${cardId}/attachments/${content.id}`);
    expect(content.id).toBeDefined();
  });

  it('should add a base64 encoded attachment', async () => {
    const base64 = Buffer.from('base64 content').toString('base64');
    const result = await AttachmentAdder.execute({
      card_id: cardId,
      filename: 'encoded.txt',
      content: base64,
      encoding: 'base64',
    });

    const content = JSON.parse(result.content[0].text);
    expect(content.size).toBe(14);
    expect(content.mime_type).toBe('text/plain');
  });

  it('should auto-detect mime type when not provided', async () => {
    const result = await AttachmentAdder.execute({
      card_id: cardId,
      filename: 'report.pdf',
      content: '%PDF-1.4 fake',
    });

    const content = JSON.parse(result.content[0].text);
    expect(content.mime_type).toBe('application/pdf');
  });

  it('should throw when card does not exist', async () => {
    await expect(
      AttachmentAdder.execute({
        card_id: 9999,
        filename: 'x.txt',
        content: 'x',
      })
    ).rejects.toThrow('Card with id 9999 not found');
  });

  it('should throw when required fields are missing', async () => {
    await expect(AttachmentAdder.execute({ card_id: cardId, filename: 'x.txt' })).rejects.toThrow(
      'card_id, filename, and content are required'
    );

    await expect(AttachmentAdder.execute({ card_id: cardId, content: 'x' })).rejects.toThrow(
      'card_id, filename, and content are required'
    );
  });

  it('should reject non-allowed file types', async () => {
    await expect(
      AttachmentAdder.execute({
        card_id: cardId,
        filename: 'script.sh',
        content: '#!/bin/sh',
        mime_type: 'application/x-sh',
      })
    ).rejects.toThrow('File type not allowed');
  });
});
