import { createCard } from '../services/cardService.js';
import { listProjectBoards } from '../services/boardService.js';
import { z } from 'zod';

const name = 'create_card';

const schema = {
  description: 'Create a new card in an existing project',
  inputSchema: {
    project_id: z.number().describe('ID of the project'),
    board_id: z
      .number()
      .optional()
      .describe(
        'ID of the board the card belongs to (project x board pair). ' +
          'Defaults to the single board associated with the project; required when the project has more than one board'
      ),
    title: z.string().describe('Title of the card'),
    description: z.string().describe('Markdown description of the card'),
    status: z
      .string()
      .optional()
      .describe(
        'Initial status: a status slug defined on the board. Defaults to the board initial status (first by position)'
      ),
  },
};

/**
 * Resolve o board do novo card: id explícito, ou o único board do projeto.
 * Erros orientam o agente (projetos sem board exigem associação via web UI).
 */
async function resolveBoardId(projectId: number, boardIdArg: number | undefined): Promise<number> {
  const boards = await listProjectBoards(projectId);

  if (boardIdArg !== undefined) {
    const board = boards.find((b) => b.id === boardIdArg);
    if (!board) {
      throw new Error(
        `Board with id ${boardIdArg} is not associated with project ${projectId}. Boards of this project: ${
          boards.map((b) => `${b.id} (${b.title})`).join(', ') || 'none'
        }`
      );
    }
    return board.id;
  }

  if (boards.length === 0) {
    throw new Error(
      `Project with id ${projectId} has no boards associated. Associate a board via the web UI before creating cards`
    );
  }
  if (boards.length > 1) {
    throw new Error(
      `Project with id ${projectId} has multiple boards; pass one of them as board_id: ${boards
        .map((b) => `${b.id} (${b.title})`)
        .join(', ')}`
    );
  }
  return boards[0].id;
}

async function execute(args: Record<string, unknown> | undefined) {
  const projectId = args?.project_id as number;
  const boardIdArg = args?.board_id as number | undefined;
  const title = args?.title as string;
  const description = args?.description as string;
  const status = args?.status as string | undefined;

  if (!projectId || !title || !description) {
    throw new Error('project_id, title, and description are required');
  }

  const boardId = await resolveBoardId(projectId, boardIdArg);
  const card = await createCard(projectId, boardId, title, description, status);

  return {
    content: [{ type: 'text' as const, text: JSON.stringify(card, null, 2) }],
  };
}

export default {
  name,
  schema,
  execute,
};
