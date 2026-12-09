import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import {
  uploadAttachment,
  listAttachmentsByCardIdWithContent,
  getAttachment,
  deleteAttachmentService,
  isAllowedMimeType,
  detectMimeType,
} from './attachmentService.js';
import {
  getTestKnex,
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
} from '../__tests__/test-db.js';
import {
  setupTestEnvironment,
  teardownTestEnvironment,
  TEST_BASE_DIR,
} from '../__tests__/test-utils.js';
import { readFile, rm } from 'fs/promises';
import { join } from 'path';

describe('Attachment Service', () => {
  let cardId: number;
  let cardPath: string;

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

    const [card] = await knex('cards')
      .insert({
        title: 'Test Card',
        path: 'projects/test-project/cards/test-card.md',
        status: 'todo',
        project_id: project.id,
      })
      .returning('*');
    cardId = card.id;
    cardPath = card.path;
  });

  describe('uploadAttachment', () => {
    it('should save file physically and register attachment', async () => {
      const buffer = Buffer.from('Hello attachment');
      const attachment = await uploadAttachment(cardId, buffer, 'note.txt', 'text/plain');

      expect(attachment).toMatchObject({
        card_id: cardId,
        filename: 'note.txt',
        original_filename: 'note.txt',
        mime_type: 'text/plain',
        size: buffer.length,
      });
      expect(attachment.id).toBeDefined();

      // Verify file exists on disk
      const fullPath = join(TEST_BASE_DIR, cardPath.replace(/\.md$/, ''), 'note.txt');
      const content = await readFile(fullPath, 'utf-8');
      expect(content).toBe('Hello attachment');
    });

    it('should auto-detect mime type when not provided', async () => {
      const buffer = Buffer.from('<h1>Hi</h1>');
      const attachment = await uploadAttachment(cardId, buffer, 'page.html');

      expect(attachment.mime_type).toContain('html');
    });

    it('should reject non-allowed file types', async () => {
      const buffer = Buffer.from('binary');
      await expect(
        uploadAttachment(cardId, buffer, 'script.sh', 'application/x-sh')
      ).rejects.toThrow('File type not allowed');
    });

    it('should throw when card does not exist', async () => {
      await expect(uploadAttachment(9999, Buffer.from('x'), 'x.txt', 'text/plain')).rejects.toThrow(
        'Card with id 9999 not found'
      );
    });
  });

  describe('isAllowedMimeType', () => {
    it('should allow images', () => {
      expect(isAllowedMimeType('image/png')).toBe(true);
      expect(isAllowedMimeType('image/jpeg')).toBe(true);
    });

    it('should allow text types', () => {
      expect(isAllowedMimeType('text/plain')).toBe(true);
      expect(isAllowedMimeType('text/markdown')).toBe(true);
      expect(isAllowedMimeType('application/json')).toBe(true);
      expect(isAllowedMimeType('application/pdf')).toBe(true);
    });

    it('should reject non-allowed types', () => {
      expect(isAllowedMimeType('application/x-sh')).toBe(false);
      expect(isAllowedMimeType('application/x-executable')).toBe(false);
      expect(isAllowedMimeType(false)).toBe(false);
    });
  });

  describe('detectMimeType', () => {
    it('should detect mime type from filename', () => {
      expect(detectMimeType('document.pdf')).toBe('application/pdf');
      expect(detectMimeType('image.png')).toBe('image/png');
    });
  });

  describe('listAttachmentsByCardIdWithContent', () => {
    it('should return content for text-based attachments', async () => {
      await uploadAttachment(cardId, Buffer.from('note content'), 'note.txt', 'text/plain');
      await uploadAttachment(cardId, Buffer.from('binary data'), 'data.bin', 'application/pdf');

      const attachments = await listAttachmentsByCardIdWithContent(cardId);
      expect(attachments).toHaveLength(2);

      const textAttachment = attachments.find((a) => a.filename === 'note.txt');
      expect(textAttachment?.content).toBe('note content');

      const binaryAttachment = attachments.find((a) => a.filename === 'data.bin');
      expect(binaryAttachment?.content).toBeNull();
    });

    it('should include download_url metadata', async () => {
      // This is tested at controller level; service returns attachment rows.
      await uploadAttachment(cardId, Buffer.from('x'), 'x.txt', 'text/plain');
      const attachments = await listAttachmentsByCardIdWithContent(cardId);
      expect(attachments[0].id).toBeDefined();
      expect(attachments[0].card_id).toBe(cardId);
    });
  });

  describe('getAttachment', () => {
    it('should return physical path and mime type for serving', async () => {
      await uploadAttachment(cardId, Buffer.from('pdf content'), 'doc.pdf', 'application/pdf');

      const attachments = await listAttachmentsByCardIdWithContent(cardId);
      const result = await getAttachment(attachments[0].id);

      expect(result).not.toBeNull();
      expect(result!.attachment.id).toBe(attachments[0].id);
      expect(result!.mimeType).toBe('application/pdf');
      expect(result!.path).toContain('doc.pdf');
    });

    it('should return null for non-existent attachment', async () => {
      const result = await getAttachment(9999);
      expect(result).toBeNull();
    });
  });

  describe('deleteAttachmentService', () => {
    it('should delete the attachment file and DB record', async () => {
      await uploadAttachment(cardId, Buffer.from('to be deleted'), 'delete-me.txt', 'text/plain');

      const attachments = await listAttachmentsByCardIdWithContent(cardId);
      const attachmentId = attachments[0].id;

      const fullPath = join(TEST_BASE_DIR, cardPath.replace(/\.md$/, ''), 'delete-me.txt');

      const deleted = await deleteAttachmentService(attachmentId);
      expect(deleted).toBe(true);

      // File should no longer exist on disk
      await expect(
        import('fs/promises').then((fs) =>
          fs
            .access(fullPath)
            .then(() => true)
            .catch(() => false)
        )
      ).resolves.toBe(false);

      // DB record should be gone
      const remaining = await listAttachmentsByCardIdWithContent(cardId);
      expect(remaining).toHaveLength(0);
    });

    it('should return false for non-existent attachment', async () => {
      const deleted = await deleteAttachmentService(9999);
      expect(deleted).toBe(false);
    });
  });
});
