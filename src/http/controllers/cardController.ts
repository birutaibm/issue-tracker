import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  listCards,
  createCard,
  getCardWithContent,
  updateCard,
  deleteCard,
} from '../../services/cardService.js';
import { getProjectById } from '../../services/projectService.js';
import { BoardError } from '../../services/boardService.js';
import type { UpdateCardInput } from '../../shared/types.js';

function handleBoardError(res: import('express').Response, err: unknown): boolean {
  if (err instanceof BoardError) {
    res.status(err.status).json({ error: err.message });
    return true;
  }
  return false;
}

export const listByProject = asyncHandler(async (req, res) => {
  const projectId = Number(req.params.projectId);
  const cards = await listCards(projectId);
  res.json(cards);
});

export const create = asyncHandler(async (req, res) => {
  const projectId = Number(req.params.projectId);
  const { title, description, status, board_id } = req.body;

  // A existência do projeto tem prioridade sobre a validação do corpo (404 > 400).
  const project = await getProjectById(projectId);
  if (!project) {
    return res.status(404).json({ error: `Project with id ${projectId} not found` });
  }

  const boardId = Number(board_id);
  if (!Number.isInteger(boardId)) {
    return res.status(400).json({ error: 'board_id is required' });
  }

  try {
    // A 'creating' card is preliminary: title may be null and no markdown file is written yet.
    if (status === 'creating') {
      const card = await createCard(
        projectId,
        boardId,
        title ?? null,
        description ?? '',
        'creating'
      );
      return res.status(201).json(card);
    }

    if (!title || !description) {
      return res.status(400).json({ error: 'Title and description are required' });
    }
    const card = await createCard(projectId, boardId, title, description, status);
    return res.status(201).json(card);
  } catch (err) {
    if (handleBoardError(res, err)) return;
    throw err;
  }
});

export const getById = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const card = await getCardWithContent(id);
  if (!card) {
    return res.status(404).json({ error: 'Card not found' });
  }
  res.json(card);
});

export const update = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { title, status, content } = req.body;

  const input: UpdateCardInput = {};
  if (title !== undefined) input.title = title;
  if (status !== undefined) input.status = status;
  if (content !== undefined) input.content = content;

  try {
    const card = await updateCard(id, input);
    if (!card) {
      return res.status(404).json({ error: 'Card not found' });
    }

    // include the markdown content in the response when it was edited
    return res.json(content !== undefined ? { ...card, content } : card);
  } catch (err) {
    if (handleBoardError(res, err)) return;
    throw err;
  }
});

export const remove = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const deleted = await deleteCard(id);
  if (!deleted) {
    return res.status(404).json({ error: 'Card not found' });
  }
  res.status(204).send();
});
