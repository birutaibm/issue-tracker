import { describe, it, expect, beforeEach, afterEach, afterAll } from '@jest/globals';
import {
  uploadAttachment,
  listAttachmentsByCardId,
  getAttachment,
  deleteAttachment,
} from '../services/attachmentService.js';
import { createCard } from '../services/cardService.js';
import {
  setupTestEnvironment,
  teardownTestEnvironment,
  createTestProjectWithBoard,
} from '../__tests__/test-utils.js';
import {
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
} from '../__tests__/test-db.js';

describe('Attachment Service', () => {
  let projectId: number;
  let boardId: number;
  let cardId: number;

  beforeEach(async () => {
    await setupTestEnvironment();
    await setupTestDatabase();
    const { project, board } = await createTestProjectWithBoard('Test Project');
    projectId = project.id;
    boardId = board.id;
    const card = await createCard(projectId, boardId, 'Test Card', 'Description');
    cardId = card.id;
  });

  afterEach(async () => {
    await truncateTestTables();
  });

  afterAll(async () => {
    await teardownTestDatabase();
    await teardownTestEnvironment();
  });

  describe('uploadAttachment', () => {
    it('should upload an image attachment', async () => {
      const buffer = Buffer.from('fake-image-content');
      const attachment = await uploadAttachment(cardId, buffer, 'minuta.png', 'image/png');

      expect(attachment).toMatchObject({
        card_id: cardId,
        original_filename: 'minuta.png',
        mime_type: 'image/png',
        size: buffer.length,
      });
      expect(attachment.id).toBeDefined();
      expect(attachment.filename).toBeDefined();
      expect(attachment.filename.endsWith('.png')).toBe(true);
    });

    it('should upload a PDF attachment', async () => {
      const buffer = Buffer.from('%PDF-1.4 fake pdf');
      const attachment = await uploadAttachment(cardId, buffer, 'documento.pdf', 'application/pdf');

      expect(attachment.mime_type).toBe('application/pdf');
      expect(attachment.original_filename).toBe('documento.pdf');
    });

    it('should reject disallowed file types', async () => {
      const buffer = Buffer.from('fake executable');
      await expect(
        uploadAttachment(cardId, buffer, 'malware.exe', 'application/x-msdownload')
      ).rejects.toThrow('File type not allowed');
    });

    it('should throw error for non-existent card', async () => {
      await expect(
        uploadAttachment(999, Buffer.from('x'), 'file.txt', 'text/plain')
      ).rejects.toThrow('Card with id 999 not found');
    });
  });

  describe('listAttachmentsByCardId', () => {
    it('should return empty array when no attachments exist', async () => {
      const attachments = await listAttachmentsByCardId(cardId);
      expect(attachments).toEqual([]);
    });

    it('should list uploaded attachments with metadata', async () => {
      await uploadAttachment(cardId, Buffer.from('image data'), 'img.png', 'image/png');
      await uploadAttachment(cardId, Buffer.from('text data'), 'notes.txt', 'text/plain');

      const attachments = await listAttachmentsByCardId(cardId);
      expect(attachments).toHaveLength(2);
      expect(attachments[0].original_filename).toBe('img.png');
      expect(attachments[1].original_filename).toBe('notes.txt');
    });

    it('should populate content for text mime types', async () => {
      await uploadAttachment(cardId, Buffer.from('hello world'), 'notes.txt', 'text/plain');

      const attachments = await listAttachmentsByCardId(cardId);
      expect(attachments).toHaveLength(1);
      expect(attachments[0].content).toBe('hello world');
    });

    it('should set content to null for binary mime types', async () => {
      await uploadAttachment(cardId, Buffer.from('binary'), 'img.png', 'image/png');

      const attachments = await listAttachmentsByCardId(cardId);
      expect(attachments).toHaveLength(1);
      expect(attachments[0].content).toBeNull();
    });
  });

  describe('getAttachment', () => {
    it('should return the physical path and mime type', async () => {
      await uploadAttachment(cardId, Buffer.from('data'), 'file.txt', 'text/plain');

      const attachments = await listAttachmentsByCardId(cardId);
      const result = await getAttachment(attachments[0].id);

      expect(result).not.toBeNull();
      expect(result!.mimeType).toBe('text/plain');
      expect(result!.originalFilename).toBe('file.txt');
    });

    it('should return null for non-existent attachment', async () => {
      const result = await getAttachment(999);
      expect(result).toBeNull();
    });
  });

  describe('deleteAttachment', () => {
    it('should delete the attachment file and record', async () => {
      await uploadAttachment(cardId, Buffer.from('data'), 'file.txt', 'text/plain');

      const attachments = await listAttachmentsByCardId(cardId);
      const attachmentId = attachments[0].id;

      const deleted = await deleteAttachment(attachmentId);
      expect(deleted).toBe(true);

      const remaining = await listAttachmentsByCardId(cardId);
      expect(remaining).toHaveLength(0);
    });

    it('should return false for non-existent attachment', async () => {
      const deleted = await deleteAttachment(999);
      expect(deleted).toBe(false);
    });
  });

  describe('cascade delete on card deletion', () => {
    it('should remove attachments when card is deleted', async () => {
      const { deleteCard } = await import('../services/cardService.js');

      await uploadAttachment(cardId, Buffer.from('data'), 'file.txt', 'text/plain');
      await uploadAttachment(cardId, Buffer.from('more'), 'file2.txt', 'text/plain');

      let attachments = await listAttachmentsByCardId(cardId);
      expect(attachments).toHaveLength(2);

      await deleteCard(cardId);

      attachments = await listAttachmentsByCardId(cardId);
      expect(attachments).toHaveLength(0);
    });
  });
});
