import { listAttachmentsByCardIdWithContent } from '../services/attachmentService.js';
import { getCardById } from '../db/models/card.js';
import { z } from 'zod';

const name = 'list_attachments';

const schema = {
  description: 'List attachments of a card',
  inputSchema: {
    card_id: z.number().describe('ID of the card'),
  },
};

async function execute(args: Record<string, unknown> | undefined) {
  const cardId = args?.card_id as number;

  if (!cardId) {
    throw new Error('card_id is required');
  }

  const card = await getCardById(cardId);
  if (!card) {
    throw new Error(`Card with id ${cardId} not found`);
  }

  const attachments = await listAttachmentsByCardIdWithContent(cardId);

  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(attachments, null, 2),
      },
    ],
  };
}

export default {
  name,
  schema,
  execute,
};
