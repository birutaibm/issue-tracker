import { promises as fs } from 'fs';
import { join, resolve } from 'path';
import { lookup } from 'mime-types';
import { getCardById } from '../db/models/card.js';
import {
  createAttachment,
  listAttachmentsByCardId,
  getAttachmentById,
  deleteAttachment,
  type Attachment,
  type CreateAttachmentInput,
} from '../db/models/attachment.js';
import { getBaseDir, getCardAssetsDir, validatePath } from './FileSystem.js';

const TEXT_BASED_MIME_PREFIXES = [
  'text/',
  'application/json',
  'application/javascript',
  'application/xml',
  'text/xml',
  'text/csv',
  'text/markdown',
  'text/html',
];

const ALLOWED_MIME_PREFIXES = [
  'image/',
  'video/mp4',
  'video/webm',
  'video/ogg',
  'text/plain',
  'text/markdown',
  'text/csv',
  'text/html',
  'application/pdf',
  'application/json',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'application/xml',
  'text/xml',
];

export function isAllowedMimeType(mimeType: string | false): boolean {
  if (!mimeType) return false;
  return ALLOWED_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix));
}

export function isTextBasedMimeType(mimeType: string): boolean {
  return TEXT_BASED_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix));
}

export function detectMimeType(originalFilename: string): string {
  const detected = lookup(originalFilename);
  return detected || 'application/octet-stream';
}

export async function uploadAttachment(
  cardId: number,
  fileBuffer: Buffer,
  originalFilename: string,
  mimeType?: string
): Promise<Attachment> {
  const card = await getCardById(cardId);
  if (!card) {
    throw new Error(`Card with id ${cardId} not found`);
  }

  const resolvedMimeType = mimeType || detectMimeType(originalFilename);
  if (!isAllowedMimeType(resolvedMimeType)) {
    throw new Error(`File type not allowed: ${resolvedMimeType}`);
  }

  const assetsDir = getCardAssetsDir(card.path);
  const baseDir = getBaseDir();
  const fullDir = resolve(baseDir, assetsDir);
  await fs.mkdir(fullDir, { recursive: true });

  const filePath = join(fullDir, originalFilename);
  validatePath(filePath);
  await fs.writeFile(filePath, fileBuffer);

  const input: CreateAttachmentInput = {
    card_id: cardId,
    filename: originalFilename,
    original_filename: originalFilename,
    mime_type: resolvedMimeType,
    size: fileBuffer.length,
  };

  return createAttachment(input);
}

export async function listAttachmentsByCardIdWithContent(
  cardId: number
): Promise<(Attachment & { content?: string | null })[]> {
  const attachments = await listAttachmentsByCardId(cardId);
  const card = await getCardById(cardId);
  if (!card) return attachments;

  const assetsDir = getCardAssetsDir(card.path);

  const attachmentsWithContent = await Promise.all(
    attachments.map(async (attachment) => {
      let content: string | null = null;
      if (isTextBasedMimeType(attachment.mime_type)) {
        try {
          const filePath = validatePath(join(assetsDir, attachment.filename));
          content = await fs.readFile(filePath, 'utf-8');
        } catch {
          content = null;
        }
      }
      return {
        ...attachment,
        content,
      };
    })
  );

  return attachmentsWithContent;
}

export async function getAttachment(
  attachmentId: number
): Promise<{ path: string; mimeType: string; attachment: Attachment } | null> {
  const attachment = await getAttachmentById(attachmentId);
  if (!attachment) return null;

  const card = await getCardById(attachment.card_id);
  if (!card) return null;

  const assetsDir = getCardAssetsDir(card.path);
  const baseDir = getBaseDir();
  const fullPath = resolve(baseDir, assetsDir, attachment.filename);

  try {
    const stats = await fs.stat(fullPath);
    if (!stats.isFile()) return null;

    const mimeType = lookup(fullPath) || attachment.mime_type;
    return { path: fullPath, mimeType, attachment };
  } catch {
    return null;
  }
}

export async function deleteAttachmentService(attachmentId: number): Promise<boolean> {
  const attachment = await getAttachmentById(attachmentId);
  if (!attachment) return false;

  const card = await getCardById(attachment.card_id);
  if (!card) return false;

  const assetsDir = getCardAssetsDir(card.path);
  const baseDir = getBaseDir();
  const fullPath = resolve(baseDir, assetsDir, attachment.filename);

  // Remove the physical file if it exists (ignore errors if already missing).
  try {
    await fs.rm(fullPath, { force: true });
  } catch {
    // File may already be missing; proceed to delete the DB record anyway.
  }

  return deleteAttachment(attachmentId);
}
