import { getCardById } from '../services/cardService.js';
import { uploadAttachment } from '../services/attachmentService.js';
import { lookup } from 'mime-types';
import { z } from 'zod';

const name = 'add_attachment';

const schema = {
  description: 'Add an attachment to a card (upload a file)',
  inputSchema: {
    card_id: z.number().describe('ID of the card'),
    filename: z.string().describe('Original filename of the attachment'),
    content: z.string().describe('File content as a string (UTF-8) or base64-encoded data'),
    mime_type: z.string().optional().describe('MIME type of the file (auto-detected if omitted)'),
    encoding: z
      .enum(['base64', 'utf8'])
      .optional()
      .describe('Encoding of the content field (default: utf8)'),
  },
};

async function execute(args: Record<string, unknown> | undefined) {
  const cardId = args?.card_id as number;
  const filename = args?.filename as string;
  const content = args?.content as string;
  const mimeType = args?.mime_type as string | undefined;
  const encoding = args?.encoding as 'base64' | 'utf8' | undefined;

  if (!cardId || !filename || content === undefined) {
    throw new Error('card_id, filename and content are required');
  }

  const card = await getCardById(cardId);
  if (!card) {
    throw new Error(`Card with id ${cardId} not found`);
  }

  let fileBuffer: Buffer;
  if (encoding === 'base64') {
    fileBuffer = Buffer.from(content, 'base64');
  } else {
    fileBuffer = Buffer.from(content, 'utf-8');
  }

  const detectedMimeType = mimeType || lookup(filename) || 'application/octet-stream';

  const attachment = await uploadAttachment(cardId, fileBuffer, filename, detectedMimeType);

  return {
    content: [{ type: 'text' as const, text: JSON.stringify(attachment, null, 2) }],
  };
}

export default {
  name,
  schema,
  execute,
};
