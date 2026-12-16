import { getKnex } from '../db/client.js';
import {
  getAttachmentPath,
  attachmentFileExists,
  writeAttachmentFile,
  readAttachmentFile,
  removeAttachmentFile,
} from './FileSystem.js';
import { getCardById } from '../services/cardService.js';
import type { Attachment, CreateAttachmentInput } from '../shared/types.js';
import { lookup } from 'mime-types';

// Mime types permitidos para upload de anexos
const ALLOWED_MIME_TYPES = new Set([
  // Imagens
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  'image/bmp',
  'image/tiff',
  'image/x-icon',
  // Vídeo
  'video/mp4',
  'video/webm',
  'video/ogg',
  // Texto / escritório
  'text/plain',
  'text/markdown',
  'text/csv',
  'text/html',
  'text/xml',
  'application/pdf',
  'application/json',
  'application/javascript',
  'application/xml',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
]);

// Mime types cujos conteúdos são lidos como texto para exposição via MCP/front-end
const TEXT_MIME_TYPES = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
  'text/html',
  'text/xml',
  'application/json',
  'application/javascript',
  'application/xml',
]);

function isAllowedMimeType(mimeType: string): boolean {
  const baseType = mimeType.split(';')[0].trim().toLowerCase();
  if (ALLOWED_MIME_TYPES.has(baseType)) return true;
  // Permite qualquer image/* e vídeo genérico
  if (baseType.startsWith('image/')) return true;
  if (baseType.startsWith('video/')) return true;
  if (baseType.startsWith('application/vnd.openxmlformats-officedocument.')) return true;
  return false;
}

function isTextMimeType(mimeType: string): boolean {
  const baseType = mimeType.split(';')[0].trim().toLowerCase();
  if (TEXT_MIME_TYPES.has(baseType)) return true;
  if (baseType.startsWith('text/')) return true;
  if (
    baseType === 'application/json' ||
    baseType === 'application/javascript' ||
    baseType === 'application/xml'
  )
    return true;
  return false;
}

export async function uploadAttachment(
  cardId: number,
  fileBuffer: Buffer,
  originalFilename: string,
  mimeType: string
): Promise<Attachment> {
  if (!isAllowedMimeType(mimeType)) {
    throw new Error(`File type not allowed: ${mimeType}`);
  }

  const card = await getCardById(cardId);
  if (!card) {
    throw new Error(`Card with id ${cardId} not found`);
  }

  // Nome seguro para armazenamento no filesystem (mantém extensão original)
  const ext = originalFilename.includes('.')
    ? originalFilename.slice(originalFilename.lastIndexOf('.'))
    : '';
  const safeBase = originalFilename.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeBase}-${Date.now()}${ext}`;

  await writeAttachmentFile(card.path, filename, fileBuffer);

  const input: CreateAttachmentInput = {
    card_id: cardId,
    filename,
    original_filename: originalFilename,
    mime_type: mimeType,
    size: fileBuffer.length,
  };

  const knex = getKnex();
  const [attachment] = await knex('attachments').insert(input).returning('*');
  return attachment;
}

export async function listAttachmentsByCardId(cardId: number): Promise<Attachment[]> {
  const knex = getKnex();
  const attachments = await knex('attachments')
    .where({ card_id: cardId })
    .orderBy('created_at', 'asc');

  // Busca o path do card uma única vez para leitura de arquivos de texto
  const card = await knex('cards').where({ id: cardId }).first();

  const result: Attachment[] = [];
  for (const attachment of attachments) {
    const entry: Attachment = { ...attachment };

    // Monta download URL usando a rota de assets (mesma pasta do card)
    entry.download_url = `/api/projects/${cardId}/attachments/${attachment.id}`;

    // Para tipos de texto, lê o conteúdo do arquivo
    if (isTextMimeType(attachment.mime_type) && card) {
      try {
        const blob = await readAttachmentFile(card.path, attachment.filename);
        entry.content = await blob.text();
      } catch {
        entry.content = null;
      }
    } else {
      entry.content = null;
    }

    result.push(entry);
  }

  return result;
}

export async function getAttachment(
  attachmentId: number
): Promise<{ path: string; mimeType: string; originalFilename: string } | null> {
  const knex = getKnex();
  const attachment = await knex('attachments').where({ id: attachmentId }).first();
  if (!attachment) return null;

  const card = await knex('cards').where({ id: attachment.card_id }).first();
  if (!card) return null;

  const fullPath = getAttachmentPath(card.path, attachment.filename);

  if (!(await attachmentFileExists(card.path, attachment.filename))) {
    return null;
  }

  const mimeType = lookup(fullPath) || attachment.mime_type;
  return {
    path: fullPath,
    mimeType: String(mimeType),
    originalFilename: attachment.original_filename,
  };
}

export async function deleteAttachment(attachmentId: number): Promise<boolean> {
  const knex = getKnex();
  const attachment = await knex('attachments').where({ id: attachmentId }).first();
  if (!attachment) return false;

  const card = await knex('cards').where({ id: attachment.card_id }).first();
  if (card) {
    try {
      await removeAttachmentFile(card.path, attachment.filename);
    } catch {
      // Arquivo pode já não existir; prossegue com a exclusão do registro
    }
  }

  const deleted = await knex('attachments').where({ id: attachmentId }).delete();
  return deleted > 0;
}
