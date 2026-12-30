import { getKnex } from '../client.js';
import type { BoardStatusInput, BoardTransitionInput } from '../../shared/types.js';

export interface Board {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface BoardStatus {
  id: number;
  board_id: number;
  slug: string;
  label: string;
  color: string;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface BoardTransition {
  id: number;
  board_id: number;
  from_status_id: number;
  to_status_id: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectBoard {
  project_id: number;
  board_id: number;
  created_at: string;
  updated_at: string;
}

export interface CreateBoardStatusRow {
  board_id: number;
  slug: string;
  label: string;
  /** Opcional: a coluna tem default '#607d8b'. */
  color?: string;
  position: number;
}

export interface CreateBoardTransitionRow {
  board_id: number;
  from_status_id: number;
  to_status_id: number;
}

// ---- boards ----

export async function createBoard(title: string): Promise<Board> {
  const knex = getKnex();
  const [board] = await knex('boards').insert({ title }).returning('*');
  return board;
}

export async function getBoardById(id: number): Promise<Board | undefined> {
  const knex = getKnex();
  return knex('boards').where({ id }).first();
}

export async function listBoards(): Promise<Board[]> {
  const knex = getKnex();
  return knex('boards').orderBy('created_at', 'desc');
}

export async function updateBoard(id: number, title: string): Promise<Board | undefined> {
  const knex = getKnex();
  const [board] = await knex('boards').where({ id }).update({ title }).returning('*');
  return board;
}

export async function deleteBoard(id: number): Promise<boolean> {
  const knex = getKnex();
  const deleted = await knex('boards').where({ id }).delete();
  return deleted > 0;
}

// ---- board_statuses ----

export async function createBoardStatuses(rows: CreateBoardStatusRow[]): Promise<BoardStatus[]> {
  const knex = getKnex();
  if (rows.length === 0) return [];
  return knex('board_statuses').insert(rows).returning('*');
}

export async function listBoardStatuses(boardId: number): Promise<BoardStatus[]> {
  const knex = getKnex();
  return knex('board_statuses')
    .where({ board_id: boardId })
    .orderBy('position', 'asc')
    .orderBy('id', 'asc');
}

export async function updateBoardStatus(
  id: number,
  input: Pick<BoardStatusInput, 'slug' | 'label' | 'color' | 'position'>
): Promise<BoardStatus | undefined> {
  const knex = getKnex();
  const update = Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined)
  );
  if (Object.keys(update).length === 0) {
    return knex('board_statuses').where({ id }).first();
  }
  const [status] = await knex('board_statuses').where({ id }).update(update).returning('*');
  return status;
}

export async function deleteBoardStatuses(ids: number[]): Promise<void> {
  const knex = getKnex();
  if (ids.length === 0) return;
  await knex('board_statuses').whereIn('id', ids).delete();
}

export async function deleteBoardStatusesByBoardId(boardId: number): Promise<void> {
  const knex = getKnex();
  await knex('board_statuses').where({ board_id: boardId }).delete();
}

export async function countCardsByBoardAndStatus(boardId: number, status: string): Promise<number> {
  const knex = getKnex();
  const [row] = await knex('cards')
    .where({ board_id: boardId, status })
    .whereNot('status', 'creating')
    .count('* as total');
  return Number(row?.total ?? 0);
}

// ---- board_transitions ----

export async function createBoardTransitions(
  rows: CreateBoardTransitionRow[]
): Promise<BoardTransition[]> {
  const knex = getKnex();
  if (rows.length === 0) return [];
  return knex('board_transitions').insert(rows).returning('*');
}

export async function listBoardTransitions(boardId: number): Promise<BoardTransition[]> {
  const knex = getKnex();
  return knex('board_transitions').where({ board_id: boardId }).orderBy('id', 'asc');
}

export async function deleteBoardTransitionsByBoardId(boardId: number): Promise<void> {
  const knex = getKnex();
  await knex('board_transitions').where({ board_id: boardId }).delete();
}

// ---- project_boards ----

export async function createProjectBoard(
  projectId: number,
  boardId: number
): Promise<ProjectBoard> {
  const knex = getKnex();
  const [projectBoard] = await knex('project_boards')
    .insert({ project_id: projectId, board_id: boardId })
    .returning('*');
  return projectBoard;
}

export async function getProjectBoard(
  projectId: number,
  boardId: number
): Promise<ProjectBoard | undefined> {
  const knex = getKnex();
  return knex('project_boards').where({ project_id: projectId, board_id: boardId }).first();
}

export async function listBoardsByProjectId(projectId: number): Promise<Board[]> {
  const knex = getKnex();
  return knex('project_boards')
    .join('boards', 'boards.id', 'project_boards.board_id')
    .where('project_boards.project_id', projectId)
    .select('boards.*')
    .orderBy('project_boards.created_at', 'asc');
}

export async function listProjectIdsByBoardId(boardId: number): Promise<number[]> {
  const knex = getKnex();
  const rows = await knex('project_boards').where({ board_id: boardId }).pluck('project_id');
  return rows.map(Number);
}

export async function deleteProjectBoard(projectId: number, boardId: number): Promise<boolean> {
  const knex = getKnex();
  const deleted = await knex('project_boards')
    .where({ project_id: projectId, board_id: boardId })
    .delete();
  return deleted > 0;
}

export async function deleteProjectBoardsByProjectId(projectId: number): Promise<void> {
  const knex = getKnex();
  await knex('project_boards').where({ project_id: projectId }).delete();
}

export async function countCardsByBoardId(boardId: number): Promise<number> {
  const knex = getKnex();
  const [row] = await knex('cards').where({ board_id: boardId }).count('* as total');
  return Number(row?.total ?? 0);
}

export async function countCardsByProjectAndBoard(
  projectId: number,
  boardId: number
): Promise<number> {
  const knex = getKnex();
  const [row] = await knex('cards')
    .where({ project_id: projectId, board_id: boardId })
    .count('* as total');
  return Number(row?.total ?? 0);
}

/** Tipos de entrada reexportados para conveniência da camada de serviço. */
export type { BoardStatusInput, BoardTransitionInput };
