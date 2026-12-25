import { linkCards } from '../services/cardLinkService.js';
import type { LinkType } from '../shared/types.js';
import { z } from 'zod';

const name = 'link_cards';

const schema = {
  description:
    'Create a relationship between two cards of the same project. ' +
    'child_of: the card becomes a child of the target card (hierarchy; replaces the current parent). ' +
    'blocks: the card blocks the target card. ' +
    'blocked_by: the card is blocked by the target card. ' +
    'related: symmetric relation for similar problems or cards found in the same investigation. ' +
    'Returns the updated relationships of the card.',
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

  const links = await linkCards(cardId, targetCardId, type);

  return {
    content: [{ type: 'text' as const, text: JSON.stringify(links, null, 2) }],
  };
}

export default {
  name,
  schema,
  execute,
};
