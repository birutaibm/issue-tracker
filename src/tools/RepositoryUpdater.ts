import { updateProjectRepository } from '../services/repositoryService.js';
import type { UpdateRepositoryInput } from '../shared/types.js';
import { z } from 'zod';

const name = 'update_repository';

const schema = {
  description:
    'Update the remote url and/or the description of a repository associated with a project.',
  inputSchema: {
    id: z.number().describe('ID of the repository'),
    remote_url: z.string().optional().describe('New remote url of the repository'),
    description: z.string().optional().describe('New short textual description'),
  },
};

async function execute(args: Record<string, unknown> | undefined) {
  const id = args?.id as number;
  const remoteUrl = args?.remote_url as string | undefined;
  const description = args?.description as string | undefined;

  if (!id) {
    throw new Error('id is required');
  }
  if (remoteUrl === undefined && description === undefined) {
    throw new Error('remote_url or description is required');
  }

  const input: UpdateRepositoryInput = {};
  if (remoteUrl !== undefined) input.remote_url = remoteUrl;
  if (description !== undefined) input.description = description;

  const repository = await updateProjectRepository(id, input);

  return {
    content: [{ type: 'text' as const, text: JSON.stringify(repository, null, 2) }],
  };
}

export default {
  name,
  schema,
  execute,
};
