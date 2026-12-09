import { uploadAttachment } from '../services/attachmentService.js';
import { getCardById } from '../db/models/card.js';
import { z } from 'zod';

const name = 'add_attachment';

const schema = {
  description: 'Add an attachment to a card',
  inputSchema: {
    card_id: z.number().describe('ID of the card'),
    filename: z.string().describe('Name of the file to store'),
    content: z.string().describe('File content (UTF-8 text or base64)'),
    mime_type: z.string().optional().describe('MIME type of the file (auto-detected if omitted)'),
    encoding: z
      .enum(['base64', 'utf8'])
      .optional()
      .describe('Encoding of the content (default utf8)'),
  },
};

async function execute(args: Record<string, unknown> | undefined) {
  const cardId = args?.card_id as number;
  const filename = args?.filename as string;
  const content = args?.content as string;
  const mimeType = args?.mime_type as string | undefined;
  const encoding = (args?.encoding as 'base64' | 'utf8') || 'utf8';

  if (!cardId || !filename || !content) {
    throw new Error('card_id, filename, and content are required');
  }

  const card = await getCardById(cardId);
  if (!card) {
    throw new Error(`Card with id ${cardId} not found`);
  }

  const fileBuffer =
    encoding === 'base64' ? Buffer.from(content, 'base64') : Buffer.from(content, 'utf-8');

  const attachment = await uploadAttachment(cardId, fileBuffer, filename, mimeType);

  const download_url = `/api/cards/${cardId}/attachments/${attachment.id}`;
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify({ ...attachment, download_url }, null, 2),
      },
    ],
  };
}

export default {
  name,
  schema,
  execute,
};
