import { listProjectRepositories } from '../services/repositoryService.js';
import { z } from 'zod';

const name = 'list_repositories';

const schema = {
  description:
    'List the repositories associated with projects. Pass project_id to list only the repositories of that project.',
  inputSchema: {
    project_id: z.number().optional().describe('ID of the project (optional)'),
  },
};

async function execute(args: Record<string, unknown> | undefined) {
  const projectId = args?.project_id as number | undefined;

  const repositories = await listProjectRepositories(projectId);

  return {
    content: [{ type: 'text' as const, text: JSON.stringify(repositories, null, 2) }],
  };
}

export default {
  name,
  schema,
  execute,
};
