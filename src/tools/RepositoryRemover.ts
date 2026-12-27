import { removeRepository } from '../services/repositoryService.js';
import { z } from 'zod';

const name = 'remove_repository';

const schema = {
  description: 'Remove a repository from its project.',
  inputSchema: {
    id: z.number().describe('ID of the repository'),
  },
};

async function execute(args: Record<string, unknown> | undefined) {
  const id = args?.id as number;

  if (!id) {
    throw new Error('id is required');
  }

  const removed = await removeRepository(id);

  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify({ removed, id }, null, 2),
      },
    ],
  };
}

export default {
  name,
  schema,
  execute,
};
