import { addRepository } from '../services/repositoryService.js';
import { z } from 'zod';

const name = 'add_repository';

const schema = {
  description:
    'Associate a repository (its remote url and a short description) with a project, ' +
    'so agents or people working in that repository can find the project that gathers its cards. ' +
    'A project can have one or more repositories (e.g. backend and frontend). ' +
    'The remote url is unique: a repository already associated with any project ' +
    '(even in another url form) cannot be added again.',
  inputSchema: {
    project_id: z.number().describe('ID of the project'),
    remote_url: z
      .string()
      .describe('Remote url of the repository, e.g. `git remote get-url origin`'),
    description: z.string().describe('Short textual description of the repository'),
  },
};

async function execute(args: Record<string, unknown> | undefined) {
  const projectId = args?.project_id as number;
  const remoteUrl = args?.remote_url as string;
  const description = args?.description as string;

  if (!projectId || !remoteUrl || !description) {
    throw new Error('project_id, remote_url and description are required');
  }

  const repository = await addRepository(projectId, remoteUrl, description);

  return {
    content: [{ type: 'text' as const, text: JSON.stringify(repository, null, 2) }],
  };
}

export default {
  name,
  schema,
  execute,
};
