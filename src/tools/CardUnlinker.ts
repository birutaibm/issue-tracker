import { unlinkCards } from '../services/cardLinkService.js';
import type { LinkType } from '../shared/types.js';
import { z } from 'zod';

const name = 'unlink_cards';

const schema = {
  description:
    'Remove a relationship between two cards. The type follows the same semantics as link_cards ' +
    '(from the card point of view): child_of removes the target as parent of the card; ' +
    'blocks removes that the card blocks the target; blocked_by removes that the target blocks the card; ' +
    'related removes the symmetric relation. Returns the updated relationships of the card.',
  inputSchema: {
    card_id: z.number().describe('ID of the card'),
    target_card_id: z.number().describe('ID of the other card'),
    type: z
      .enum(['child_of', 'blocks', 'blocked_by', 'related'])
      .describe('Relationship type from the card point of view'),
  },
};

async function execute(args: Record<string, unknown> | undefined) {
  const cardId = args?.card_id as number;
  const targetCardId = args?.target_card_id as number;
  const type = args?.type as LinkType;

  if (!cardId || !targetCardId || !type) {
    throw new Error('card_id, target_card_id and type are required');
  }

  const links = await unlinkCards(cardId, targetCardId, type);

  return {
    content: [{ type: 'text' as const, text: JSON.stringify(links, null, 2) }],
  };
}

export default {
  name,
  schema,
  execute,
};
