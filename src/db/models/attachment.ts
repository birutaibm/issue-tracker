import { getKnex } from '../client.js';

export interface Attachment {
  id: number;
  card_id: number;
  filename: string;
  original_filename: string;
  mime_type: string;
  size: number;
  created_at: string;
  download_url?: string;
  content?: string | null;
}

export interface CreateAttachmentInput {
  card_id: number;
  filename: string;
  original_filename: string;
  mime_type: string;
  size: number;
}

export async function createAttachment(input: CreateAttachmentInput): Promise<Attachment> {
  const knex = getKnex();
  const [attachment] = await knex('attachments').insert(input).returning('*');
  return attachment;
}

export async function listAttachmentsByCardId(cardId: number): Promise<Attachment[]> {
  const knex = getKnex();
  return knex('attachments').where({ card_id: cardId }).orderBy('created_at', 'asc');
}

export async function getAttachmentById(id: number): Promise<Attachment | undefined> {
  const knex = getKnex();
  return knex('attachments').where({ id }).first();
}

export async function deleteAttachment(id: number): Promise<boolean> {
  const knex = getKnex();
  const deleted = await knex('attachments').where({ id }).delete();
  return deleted > 0;
}

export async function deleteAttachmentsByCardId(cardId: number): Promise<void> {
  const knex = getKnex();
  await knex('attachments').where({ card_id: cardId }).delete();
}
