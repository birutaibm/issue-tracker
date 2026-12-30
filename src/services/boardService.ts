import { getKnex } from '../db/client.js';
import {
  getBoardById,
  listBoards as listAllBoards,
  listBoardStatuses,
  listBoardTransitions,
  createProjectBoard,
  getProjectBoard,
  listBoardsByProjectId,
  deleteProjectBoard,
  countCardsByBoardId,
  countCardsByBoardAndStatus,
  countCardsByProjectAndBoard,
  type Board,
  type BoardStatus,
  type BoardTransition,
} from '../db/models/board.js';
import { getProjectById } from './projectService.js';
import type {
  BoardStatusInput,
  BoardTransitionInput,
  BoardWithDefinition,
  Project,
} from '../shared/types.js';

/**
 * Erro de domínio com status HTTP associado.
 * O controller/tools mapeiam `status` para a resposta (400/404/409/etc).
 */
export class BoardError extends Error {
  constructor(
    message: string,
    readonly status: number = 400
  ) {
    super(message);
    this.name = 'BoardError';
  }
}

const DEFAULT_STATUS_COLOR = '#607d8b';

function requireText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BoardError(`${field} is required`);
  }
  return value.trim();
}

/** Slugify (mesmos ajustes de generateSlug do FileSystem, sem dependência de fs). */
function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function validateStatusSlug(slug: string): string {
  if (!/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(slug)) {
    throw new BoardError(
      `Invalid status slug '${slug}': use lowercase letters, numbers, hyphens or underscores`
    );
  }
  return slug;
}

/** Normaliza a lista de statuses de entrada: slug resolvido, cor e posição aplicadas. */
function normalizeStatusInputs(
  inputs: BoardStatusInput[]
): { slug: string; label: string; color: string; position: number; id?: number }[] {
  const seen = new Set<string>();
  return inputs.map((input, index) => {
    const label = requireText(input.label, 'Status label');
    const slug = validateStatusSlug(input.slug?.trim() ? (input.slug as string) : slugify(label));
    if (!slug) {
      throw new BoardError(`Could not derive a slug from label '${label}'`);
    }
    if (seen.has(slug)) {
      throw new BoardError(`Duplicate status slug '${slug}' in board definition`);
    }
    seen.add(slug);
    return {
      id: input.id,
      slug,
      label,
      color: input.color?.trim() || DEFAULT_STATUS_COLOR,
      position: input.position ?? index,
    };
  });
}

function normalizeTransitionInputs(
  transitions: BoardTransitionInput[],
  validSlugs: Set<string>
): { from_slug: string; to_slug: string }[] {
  const seen = new Set<string>();
  return transitions.map((transition) => {
    const from = requireText(transition.from_slug, 'Transition from_slug');
    const to = requireText(transition.to_slug, 'Transition to_slug');
    if (!validSlugs.has(from)) {
      throw new BoardError(`Transition references unknown status '${from}'`);
    }
    if (!validSlugs.has(to)) {
      throw new BoardError(`Transition references unknown status '${to}'`);
    }
    if (from === to) {
      throw new BoardError(
        `A transition cannot have the same status ('${from}') as origin and target`
      );
    }
    const key = `${from}->${to}`;
    if (seen.has(key)) {
      throw new BoardError(`Duplicate transition '${from}' -> '${to}'`);
    }
    seen.add(key);
    return { from_slug: from, to_slug: to };
  });
}

/** Monta o board com seus statuses e transições. */
export async function getBoardWithDefinition(boardId: number): Promise<BoardWithDefinition | null> {
  const board = await getBoardById(boardId);
  if (!board) return null;
  const statuses = await listBoardStatuses(boardId);
  const transitions = await listBoardTransitions(boardId);
  return { ...board, statuses, transitions };
}

/** Status inicial do board: o primeiro por posição (empate pelo id). */
export function getInitialStatus(statuses: BoardStatus[]): BoardStatus {
  return [...statuses].sort((a, b) => a.position - b.position || a.id - b.id)[0];
}

/** Lista todos os boards com seus statuses e transições. */
export async function listBoards(): Promise<BoardWithDefinition[]> {
  const boards = await listAllBoards();
  const result: BoardWithDefinition[] = [];
  for (const board of boards) {
    result.push({
      ...board,
      statuses: await listBoardStatuses(board.id),
      transitions: await listBoardTransitions(board.id),
    });
  }
  return result;
}

/** Lista os boards associados a um projeto (404 se o projeto não existir). */
export async function listProjectBoards(projectId: number): Promise<BoardWithDefinition[]> {
  await getProjectOrThrow(projectId);
  const boards = await listBoardsByProjectId(projectId);
  const result: BoardWithDefinition[] = [];
  for (const board of boards) {
    result.push({
      ...board,
      statuses: await listBoardStatuses(board.id),
      transitions: await listBoardTransitions(board.id),
    });
  }
  return result;
}

export async function getBoard(boardId: number): Promise<BoardWithDefinition | null> {
  return getBoardWithDefinition(boardId);
}

/**
 * Cria um board com seus statuses e transições.
 * O primeiro status (por posição) é o status inicial dos novos cards do board.
 */
export async function createBoard(input: {
  title: string;
  statuses: BoardStatusInput[];
  transitions: BoardTransitionInput[];
}): Promise<BoardWithDefinition> {
  const title = requireText(input.title, 'Title');
  if (!Array.isArray(input.statuses) || input.statuses.length === 0) {
    throw new BoardError('A board requires at least one status');
  }

  const statuses = normalizeStatusInputs(input.statuses);
  const transitions = normalizeTransitionInputs(
    Array.isArray(input.transitions) ? input.transitions : [],
    new Set(statuses.map((s) => s.slug))
  );

  const knex = getKnex();
  const boardId = await knex.transaction(async (trx) => {
    const [boardRow] = await trx('boards').insert({ title }).returning('*');
    const id = Number(boardRow.id);
    await trx('board_statuses').insert(
      statuses.map((status) => ({
        board_id: id,
        slug: status.slug,
        label: status.label,
        color: status.color,
        position: status.position,
      }))
    );

    if (transitions.length > 0) {
      // Lê os ids via trx (a transação ainda não commitou) para montar as transições.
      const insertedStatuses = await trx('board_statuses')
        .where({ board_id: id })
        .select('id', 'slug');
      const bySlug = new Map(insertedStatuses.map((status) => [status.slug, Number(status.id)]));
      await trx('board_transitions').insert(
        transitions.map((transition) => ({
          board_id: id,
          from_status_id: bySlug.get(transition.from_slug),
          to_status_id: bySlug.get(transition.to_slug),
        }))
      );
    }
    return id;
  });

  const board = await getBoardWithDefinition(boardId);
  if (!board) {
    throw new BoardError('Failed to create board', 500);
  }
  return board;
}

/**
 * Atualiza um board. `statuses` e `transitions`, quando informados, substituem
 * integralmente a definição atual (statuses são identificados pelo `id`).
 *
 * Regras:
 * - Não é possível remover um status que é usado por cards do board.
 * - Não é possível alterar o slug de um status em uso por cards.
 */
export async function updateBoard(
  boardId: number,
  input: {
    title?: string;
    statuses?: BoardStatusInput[];
    transitions?: BoardTransitionInput[];
  }
): Promise<BoardWithDefinition> {
  const existingBoard = await getBoardById(boardId);
  if (!existingBoard) {
    throw new BoardError(`Board with id ${boardId} not found`, 404);
  }

  // ---- Planejamento (leituras fora da transação; escritas só dentro) ----
  const currentStatuses = await listBoardStatuses(boardId);

  const title = input.title !== undefined ? requireText(input.title, 'Title') : undefined;

  const statusInserts: { slug: string; label: string; color: string; position: number }[] = [];
  const statusUpdates: {
    id: number;
    slug: string;
    label: string;
    color: string;
    position: number;
  }[] = [];
  const statusDeletes: { id: number; slug: string }[] = [];
  const finalSlugs = new Set<string>();

  if (input.statuses !== undefined) {
    if (!Array.isArray(input.statuses) || input.statuses.length === 0) {
      throw new BoardError('A board requires at least one status');
    }
    const normalized = normalizeStatusInputs(input.statuses);
    const seenIds = new Set<number>();
    for (const status of normalized) {
      finalSlugs.add(status.slug);
      if (status.id === undefined) {
        statusInserts.push({
          slug: status.slug,
          label: status.label,
          color: status.color,
          position: status.position,
        });
        continue;
      }
      if (seenIds.has(status.id)) {
        throw new BoardError(`Duplicate status id ${status.id} in board definition`);
      }
      seenIds.add(status.id);
      const existing = currentStatuses.find((s) => s.id === status.id);
      if (!existing) {
        throw new BoardError(`Status with id ${status.id} does not belong to board ${boardId}`);
      }
      if (existing.slug !== status.slug) {
        const inUse = await countCardsByBoardAndStatus(boardId, existing.slug);
        if (inUse > 0) {
          throw new BoardError(
            `Status '${existing.slug}' cannot be renamed: it is used by ${inUse} card(s)`,
            409
          );
        }
      }
      statusUpdates.push({
        id: status.id,
        slug: status.slug,
        label: status.label,
        color: status.color,
        position: status.position,
      });
    }

    const removed = currentStatuses.filter((status) => !seenIds.has(status.id));
    for (const status of removed) {
      const inUse = await countCardsByBoardAndStatus(boardId, status.slug);
      if (inUse > 0) {
        throw new BoardError(
          `Status '${status.slug}' cannot be removed: it is used by ${inUse} card(s)`,
          409
        );
      }
      statusDeletes.push({ id: status.id, slug: status.slug });
    }
  } else {
    for (const status of currentStatuses) {
      finalSlugs.add(status.slug);
    }
  }

  const transitions =
    input.transitions !== undefined
      ? normalizeTransitionInputs(
          Array.isArray(input.transitions) ? input.transitions : [],
          finalSlugs
        )
      : undefined;

  // ---- Escritas ----
  const knex = getKnex();
  await knex.transaction(async (trx) => {
    if (title !== undefined) {
      await trx('boards').where({ id: boardId }).update({ title });
    }

    if (statusDeletes.length > 0) {
      const removedIds = statusDeletes.map((s) => s.id);
      await trx('board_transitions')
        .whereIn('from_status_id', removedIds)
        .orWhereIn('to_status_id', removedIds)
        .delete();
      await trx('board_statuses').whereIn('id', removedIds).delete();
    }

    for (const status of statusUpdates) {
      await trx('board_statuses').where({ id: status.id }).update({
        slug: status.slug,
        label: status.label,
        color: status.color,
        position: status.position,
      });
    }

    if (statusInserts.length > 0) {
      await trx('board_statuses').insert(
        statusInserts.map((status) => ({ board_id: boardId, ...status }))
      );
    }

    if (transitions !== undefined) {
      await trx('board_transitions').where({ board_id: boardId }).delete();
      if (transitions.length > 0) {
        // Lê o mapeamento slug -> id via trx (inclui os statuses recém-inseridos).
        const boardStatuses = await trx('board_statuses')
          .where({ board_id: boardId })
          .select('id', 'slug');
        const bySlug = new Map(boardStatuses.map((status) => [status.slug, Number(status.id)]));
        await trx('board_transitions').insert(
          transitions.map((transition) => ({
            board_id: boardId,
            from_status_id: bySlug.get(transition.from_slug),
            to_status_id: bySlug.get(transition.to_slug),
          }))
        );
      }
    }
  });

  const board = await getBoardWithDefinition(boardId);
  if (!board) {
    throw new BoardError(`Board with id ${boardId} not found`, 404);
  }
  return board;
}

/** Exclui um board (bloqueado se houver cards em qualquer projeto). */
export async function deleteBoard(boardId: number): Promise<boolean> {
  const board = await getBoardById(boardId);
  if (!board) {
    throw new BoardError(`Board with id ${boardId} not found`, 404);
  }

  const cardCount = await countCardsByBoardId(boardId);
  if (cardCount > 0) {
    throw new BoardError(
      `Board '${board.title}' cannot be deleted: it has ${cardCount} card(s). Delete or move them first.`,
      409
    );
  }

  const knex = getKnex();
  await knex.transaction(async (trx) => {
    await trx('project_boards').where({ board_id: boardId }).delete();
    await trx('board_transitions').where({ board_id: boardId }).delete();
    await trx('board_statuses').where({ board_id: boardId }).delete();
    await trx('boards').where({ id: boardId }).delete();
  });

  return true;
}

async function getProjectOrThrow(projectId: number): Promise<Project> {
  const project = await getProjectById(projectId);
  if (!project) {
    throw new BoardError(`Project with id ${projectId} not found`, 404);
  }
  return project;
}

async function getBoardOrThrow(boardId: number): Promise<Board> {
  const board = await getBoardById(boardId);
  if (!board) {
    throw new BoardError(`Board with id ${boardId} not found`, 404);
  }
  return board;
}

/** Associa um board a um projeto (relação NxN). */
export async function associateBoardWithProject(projectId: number, boardId: number): Promise<void> {
  await getProjectOrThrow(projectId);
  const board = await getBoardOrThrow(boardId);

  const existing = await getProjectBoard(projectId, boardId);
  if (existing) {
    throw new BoardError(
      `Board '${board.title}' is already associated with project ${projectId}`,
      409
    );
  }

  await createProjectBoard(projectId, boardId);
}

/** Remove a associação entre um board e um projeto (bloqueado se houver cards no par). */
export async function dissociateBoardFromProject(
  projectId: number,
  boardId: number
): Promise<void> {
  await getProjectOrThrow(projectId);
  const board = await getBoardOrThrow(boardId);

  const existing = await getProjectBoard(projectId, boardId);
  if (!existing) {
    throw new BoardError(`Board '${board.title}' is not associated with project ${projectId}`, 404);
  }

  const cardCount = await countCardsByProjectAndBoard(projectId, boardId);
  if (cardCount > 0) {
    throw new BoardError(
      `Board '${board.title}' cannot be removed from project ${projectId}: it has ${cardCount} card(s) in this project`,
      409
    );
  }

  await deleteProjectBoard(projectId, boardId);
}

/**
 * Valida uma mudança de status de um card conforme o board: o novo status deve
 * existir no board e a transição (status atual -> novo) deve estar definida.
 * Não se aplica a cards 'creating' nem a mudanças que não alteram o status.
 */
export async function validateStatusTransition(
  boardId: number,
  currentStatus: string,
  newStatus: string
): Promise<void> {
  if (currentStatus === 'creating' || currentStatus === newStatus) {
    return;
  }

  const board = await getBoardWithDefinition(boardId);
  if (!board) {
    throw new BoardError(`Board with id ${boardId} not found`, 404);
  }

  const fromStatus = board.statuses.find((s) => s.slug === currentStatus);
  const toStatus = board.statuses.find((s) => s.slug === newStatus);

  if (!fromStatus) {
    throw new BoardError(
      `Card status '${currentStatus}' is not defined on board '${board.title}'`,
      400
    );
  }
  if (!toStatus) {
    throw new BoardError(
      `Invalid status '${newStatus}' for board '${board.title}'. Valid statuses: ${board.statuses
        .map((s) => s.slug)
        .join(', ')}`,
      400
    );
  }

  const allowed = board.transitions.some(
    (transition) =>
      transition.from_status_id === fromStatus.id && transition.to_status_id === toStatus.id
  );
  if (!allowed) {
    throw new BoardError(
      `Transition '${currentStatus}' -> '${newStatus}' is not allowed on board '${board.title}'`,
      400
    );
  }
}

export type { BoardStatus, BoardTransition };
