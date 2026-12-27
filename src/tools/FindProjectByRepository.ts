import { findProjectByRepository } from '../services/repositoryService.js';
import { z } from 'zod';

const name = 'find_project_by_repository';

const schema = {
  description:
    'Find the project that gathers the cards of a repository from its remote url. ' +
    'Use this when working in a repository (e.g. `git remote get-url origin`) to identify ' +
    'which issue tracker project its cards belong to. Equivalent url forms are accepted ' +
    '(ssh scp-like, ssh://, git:// or https, with or without .git).',
  inputSchema: {
    remote_url: z.string().describe('Remote url of the repository'),
  },
};

async function execute(args: Record<string, unknown> | undefined) {
  const remoteUrl = args?.remote_url as string;

  if (!remoteUrl) {
    throw new Error('remote_url is required');
  }

  const project = await findProjectByRepository(remoteUrl);

  if (!project) {
    throw new Error(`No project found for remote url ${remoteUrl}`);
  }

  return {
    content: [{ type: 'text' as const, text: JSON.stringify(project, null, 2) }],
  };
}

export default {
  name,
  schema,
  execute,
};
