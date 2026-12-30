import { listBoards, listProjectBoards } from '../services/boardService.js';
import { listProjectIdsByBoardId } from '../db/models/board.js';
import { z } from 'zod';

const name = 'list_boards';

const schema = {
  description:
    'List boards with their statuses and allowed status transitions. ' +
    'Optionally filter by project. Read-only: boards are managed via the web UI.',
  inputSchema: {
    project_id: z
      .number()
      .optional()
      .describe('ID of the project to filter boards associated with it'),
  },
};

/**
 * Board no formato consumido por agentes: transições referenciadas por slug
 * (amigável) além dos ids, e a lista de projetos associados.
 */
function toAgentBoard(board: Awaited<ReturnType<typeof listBoards>>[number]) {
  const slugById = new Map(board.statuses.map((status) => [status.id, status.slug]));
  return {
    id: board.id,
    title: board.title,
    statuses: board.statuses.map((status) => ({
      slug: status.slug,
      label: status.label,
      color: status.color,
      position: status.position,
    })),
    transitions: board.transitions
      .filter(
        (transition) =>
          slugById.has(transition.from_status_id) && slugById.has(transition.to_status_id)
      )
      .map((transition) => ({
        from: slugById.get(transition.from_status_id),
        to: slugById.get(transition.to_status_id),
      })),
  };
}

async function execute(args: Record<string, unknown> | undefined) {
  const projectId = args?.project_id as number | undefined;

  const boards = projectId !== undefined ? await listProjectBoards(projectId) : await listBoards();

  const result = [];
  for (const board of boards) {
    result.push({
      ...toAgentBoard(board),
      project_ids: await listProjectIdsByBoardId(board.id),
    });
  }

  return {
    content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
  };
}

export default {
  name,
  schema,
  execute,
};
