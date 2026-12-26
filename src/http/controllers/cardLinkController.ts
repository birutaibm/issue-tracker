import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  getCardLinks,
  linkCards,
  deleteCardLinkById,
  isLinkType,
  CardLinkError,
} from '../../services/cardLinkService.js';
import { getCardById } from '../../services/cardService.js';

export const list = asyncHandler(async (req, res) => {
  const cardId = Number(req.params.cardId);

  const card = await getCardById(cardId);
  if (!card) {
    return res.status(404).json({ error: 'Card not found' });
  }

  const links = await getCardLinks(cardId);
  return res.json(links);
});

export const create = asyncHandler(async (req, res) => {
  const cardId = Number(req.params.cardId);
  const { type, target_card_id: targetCardId } = req.body ?? {};

  if (type === undefined || targetCardId === undefined) {
    return res.status(400).json({ error: 'type and target_card_id are required' });
  }

  const target = Number(targetCardId);
  if (!Number.isInteger(target)) {
    return res.status(400).json({ error: 'target_card_id must be a valid card id' });
  }

  if (!isLinkType(type)) {
    return res
      .status(400)
      .json({ error: 'Invalid link type. Use one of: child_of, blocks, blocked_by, related' });
  }

  try {
    const links = await linkCards(cardId, target, type);
    return res.status(201).json(links);
  } catch (err) {
    if (err instanceof CardLinkError) {
      return res.status(err.status).json({ error: err.message });
    }
    throw err;
  }
});

export const remove = asyncHandler(async (req, res) => {
  const cardId = Number(req.params.cardId);
  const linkId = Number(req.params.linkId);

  const deleted = await deleteCardLinkById(cardId, linkId);
  if (!deleted) {
    return res.status(404).json({ error: 'Card link not found' });
  }

  return res.status(204).send();
});
