import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import {
  createAttachment,
  listAttachmentsByCardId,
  getAttachmentById,
  deleteAttachment,
} from './attachment.js';
import {
  getTestKnex,
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
  createTestBoard,
} from '../../__tests__/test-db.js';
import type { CreateAttachmentInput } from './attachment.js';

describe('Attachment Model', () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await truncateTestTables();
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

  describe('createAttachment', () => {
    it('should create a new attachment', async () => {
      const project = await createTestProject();
      const card = await createTestCard(project.id);
      const input: CreateAttachmentInput = {
        card_id: card.id,
        filename: 'file-123.png',
        original_filename: 'minuta.png',
        mime_type: 'image/png',
        size: 1024,
      };
      const attachment = await createAttachment(input);

      expect(attachment).toMatchObject({
        card_id: card.id,
        filename: 'file-123.png',
        original_filename: 'minuta.png',
        mime_type: 'image/png',
        size: 1024,
      });
      expect(attachment.id).toBeDefined();
      expect(attachment.created_at).toBeDefined();
    });

    it('should auto-increment IDs', async () => {
      const project = await createTestProject();
      const card = await createTestCard(project.id);
      const input: CreateAttachmentInput = {
        card_id: card.id,
        filename: 'file-1.png',
        original_filename: 'file1.png',
        mime_type: 'image/png',
        size: 100,
      };
      const attachment1 = await createAttachment(input);
      const attachment2 = await createAttachment(input);

      expect(attachment2.id).toBe(attachment1.id + 1);
    });
  });

  describe('listAttachmentsByCardId', () => {
    it('should return empty array when no attachments exist', async () => {
      const project = await createTestProject();
      const card = await createTestCard(project.id);
      const attachments = await listAttachmentsByCardId(card.id);
      expect(attachments).toEqual([]);
    });

    it('should return attachments ordered by created_at asc', async () => {
      const project = await createTestProject();
      const card = await createTestCard(project.id);

      const input: CreateAttachmentInput = {
        card_id: card.id,
        filename: 'file-1.png',
        original_filename: 'file1.png',
        mime_type: 'image/png',
        size: 100,
      };
      const a1 = await createAttachment(input);
      await new Promise((resolve) => setTimeout(resolve, 10));
      const a2 = await createAttachment(input);
      await new Promise((resolve) => setTimeout(resolve, 10));
      const a3 = await createAttachment(input);

      const attachments = await listAttachmentsByCardId(card.id);
      expect(attachments).toHaveLength(3);
      expect(attachments[0].id).toBe(a1.id);
      expect(attachments[1].id).toBe(a2.id);
      expect(attachments[2].id).toBe(a3.id);
    });

    it('should only return attachments for the specified card', async () => {
      const project = await createTestProject();
      const card1 = await createTestCard(project.id);
      const knex = await getTestKnex();
      const [card2] = await knex('cards')
        .insert({
          title: 'Card 2',
          path: 'projects/test-project/cards/card-2.md',
          project_id: project.id,
          board_id: await createTestBoard(),
        })
        .returning('*');

      const input: CreateAttachmentInput = {
        card_id: card1.id,
        filename: 'file-1.png',
        original_filename: 'file1.png',
        mime_type: 'image/png',
        size: 100,
      };
      await createAttachment({ ...input, card_id: card1.id });
      await createAttachment({ ...input, card_id: card1.id });
      await createAttachment({ ...input, card_id: card2.id });

      const attachmentsCard1 = await listAttachmentsByCardId(card1.id);
      const attachmentsCard2 = await listAttachmentsByCardId(card2.id);

      expect(attachmentsCard1).toHaveLength(2);
      expect(attachmentsCard2).toHaveLength(1);
    });
  });

  describe('getAttachmentById', () => {
    it('should return the attachment by id', async () => {
      const project = await createTestProject();
      const card = await createTestCard(project.id);
      const input: CreateAttachmentInput = {
        card_id: card.id,
        filename: 'file-1.png',
        original_filename: 'file1.png',
        mime_type: 'image/png',
        size: 100,
      };
      const created = await createAttachment(input);
      const found = await getAttachmentById(created.id);

      expect(found).toMatchObject({ id: created.id, card_id: card.id });
    });

    it('should return undefined for non-existent attachment', async () => {
      const found = await getAttachmentById(999);
      expect(found).toBeUndefined();
    });
  });

  describe('deleteAttachment', () => {
    it('should delete an attachment', async () => {
      const project = await createTestProject();
      const card = await createTestCard(project.id);
      const input: CreateAttachmentInput = {
        card_id: card.id,
        filename: 'file-1.png',
        original_filename: 'file1.png',
        mime_type: 'image/png',
        size: 100,
      };
      const created = await createAttachment(input);

      const deleted = await deleteAttachment(created.id);
      expect(deleted).toBe(true);

      const found = await getAttachmentById(created.id);
      expect(found).toBeUndefined();
    });

    it('should return false for non-existent attachment', async () => {
      const deleted = await deleteAttachment(999);
      expect(deleted).toBe(false);
    });
  });
});
