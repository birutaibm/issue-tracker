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
} from '../../__tests__/test-db.js';
import { CreateAttachmentInput } from './attachment.js';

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

  let projectId: number;
  let cardId: number;

  const createTestProjectAndCard = async () => {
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
  };

  beforeEach(async () => {
    await createTestProjectAndCard();
  });

  describe('createAttachment', () => {
    it('should create a new attachment', async () => {
      const input: CreateAttachmentInput = {
        card_id: cardId,
        filename: 'document.pdf',
        original_filename: 'Document.pdf',
        mime_type: 'application/pdf',
        size: 1024,
      };
      const attachment = await createAttachment(input);

      expect(attachment).toMatchObject({
        card_id: cardId,
        filename: 'document.pdf',
        original_filename: 'Document.pdf',
        mime_type: 'application/pdf',
        size: 1024,
      });
      expect(attachment.id).toBeDefined();
      expect(attachment.created_at).toBeDefined();
    });
  });

  describe('listAttachmentsByCardId', () => {
    it('should return empty array when no attachments exist', async () => {
      const attachments = await listAttachmentsByCardId(cardId);
      expect(attachments).toEqual([]);
    });

    it('should return attachments for the specified card', async () => {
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

      const attachments = await listAttachmentsByCardId(cardId);
      expect(attachments).toHaveLength(2);
      expect(attachments[0].filename).toBe('a.pdf');
      expect(attachments[1].filename).toBe('b.png');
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

      const attachments = await listAttachmentsByCardId(cardId);
      expect(attachments).toHaveLength(0);
    });
  });

  describe('getAttachmentById', () => {
    it('should return the attachment by id', async () => {
      const knex = await getTestKnex();
      const [created] = await knex('attachments')
        .insert({
          card_id: cardId,
          filename: 'doc.pdf',
          original_filename: 'Doc.pdf',
          mime_type: 'application/pdf',
          size: 100,
        })
        .returning('*');

      const attachment = await getAttachmentById(created.id);
      expect(attachment).toMatchObject({
        id: created.id,
        filename: 'doc.pdf',
        original_filename: 'Doc.pdf',
      });
    });

    it('should return undefined for non-existent id', async () => {
      const attachment = await getAttachmentById(9999);
      expect(attachment).toBeUndefined();
    });
  });

  describe('deleteAttachment', () => {
    it('should delete the attachment', async () => {
      const knex = await getTestKnex();
      const [created] = await knex('attachments')
        .insert({
          card_id: cardId,
          filename: 'doc.pdf',
          original_filename: 'Doc.pdf',
          mime_type: 'application/pdf',
          size: 100,
        })
        .returning('*');

      const deleted = await deleteAttachment(created.id);
      expect(deleted).toBe(true);

      const attachment = await getAttachmentById(created.id);
      expect(attachment).toBeUndefined();
    });

    it('should return false for non-existent id', async () => {
      const deleted = await deleteAttachment(9999);
      expect(deleted).toBe(false);
    });
  });
});
