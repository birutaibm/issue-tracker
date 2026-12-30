import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  listBoards,
  listProjectBoards,
  getBoard,
  createBoard,
  updateBoard,
  deleteBoard,
  associateBoardWithProject,
  dissociateBoardFromProject,
  BoardError,
} from '../../services/boardService.js';

function handleBoardError(res: import('express').Response, err: unknown): boolean {
  if (err instanceof BoardError) {
    res.status(err.status).json({ error: err.message });
    return true;
  }
  return false;
}

// ---- /boards ----

export const list = asyncHandler(async (req, res) => {
  const boards = await listBoards();
  res.json(boards);
});

export const create = asyncHandler(async (req, res) => {
  const { title, statuses, transitions } = req.body ?? {};
  if (title === undefined) {
    return res.status(400).json({ error: 'Title is required' });
  }
  if (statuses === undefined) {
    return res.status(400).json({ error: 'statuses is required' });
  }
  try {
    const board = await createBoard({
      title,
      statuses,
      transitions: transitions ?? [],
    });
    return res.status(201).json(board);
  } catch (err) {
    if (handleBoardError(res, err)) return;
    throw err;
  }
});

export const getById = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  try {
    const board = await getBoard(id);
    if (!board) {
      return res.status(404).json({ error: `Board with id ${id} not found` });
    }
    return res.json(board);
  } catch (err) {
    if (handleBoardError(res, err)) return;
    throw err;
  }
});

export const update = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { title, statuses, transitions } = req.body ?? {};
  if (title === undefined && statuses === undefined && transitions === undefined) {
    return res.status(400).json({ error: 'title, statuses or transitions is required' });
  }
  try {
    const board = await updateBoard(id, { title, statuses, transitions });
    return res.json(board);
  } catch (err) {
    if (handleBoardError(res, err)) return;
    throw err;
  }
});

export const remove = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  try {
    await deleteBoard(id);
    return res.status(204).send();
  } catch (err) {
    if (handleBoardError(res, err)) return;
    throw err;
  }
});

// ---- /projects/:projectId/boards ----

export const listForProject = asyncHandler(async (req, res) => {
  const projectId = Number(req.params.projectId);
  try {
    const boards = await listProjectBoards(projectId);
    return res.json(boards);
  } catch (err) {
    if (handleBoardError(res, err)) return;
    throw err;
  }
});

export const associate = asyncHandler(async (req, res) => {
  const projectId = Number(req.params.projectId);
  const boardId = Number(req.body?.board_id);
  if (!Number.isInteger(boardId)) {
    return res.status(400).json({ error: 'board_id is required' });
  }
  try {
    await associateBoardWithProject(projectId, boardId);
    const board = await getBoard(boardId);
    return res.status(201).json(board);
  } catch (err) {
    if (handleBoardError(res, err)) return;
    throw err;
  }
});

export const dissociate = asyncHandler(async (req, res) => {
  const projectId = Number(req.params.projectId);
  const boardId = Number(req.params.boardId);
  try {
    await dissociateBoardFromProject(projectId, boardId);
    return res.status(204).send();
  } catch (err) {
    if (handleBoardError(res, err)) return;
    throw err;
  }
});
