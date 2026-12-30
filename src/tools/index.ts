import cardReader from './CardReader.js';
import projectCreator from './ProjectCreator.js';
import cardCreator from './CardCreator.js';
import projectLister from './ProjectLister.js';
import cardLister from './CardLister.js';
import boardLister from './BoardLister.js';
import commentAdder from './CommentAdder.js';
import attachmentAdder from './AttachmentAdder.js';
import attachmentLister from './AttachmentLister.js';
import cardLinker from './CardLinker.js';
import cardUnlinker from './CardUnlinker.js';
import repositoryAdder from './RepositoryAdder.js';
import repositoryLister from './RepositoryLister.js';
import repositoryUpdater from './RepositoryUpdater.js';
import repositoryRemover from './RepositoryRemover.js';
import findProjectByRepository from './FindProjectByRepository.js';
import { z } from 'zod';

type ZodSchema = z.ZodRawShape | z.ZodObject<z.ZodRawShape>;

interface Tool {
  name: string;
  schema: {
    description: string;
    inputSchema: ZodSchema;
  };
  execute(args: Record<string, unknown> | undefined): Promise<{
    content: Array<{ type: 'text'; text: string }>;
    isError?: boolean;
  }>;
}

const tools: Record<string, Tool> = {
  read_card: cardReader,
  create_project: projectCreator,
  create_card: cardCreator,
  list_projects: projectLister,
  list_cards: cardLister,
  list_boards: boardLister,
  add_comment: commentAdder,
  add_attachment: attachmentAdder,
  list_attachments: attachmentLister,
  link_cards: cardLinker,
  unlink_cards: cardUnlinker,
  add_repository: repositoryAdder,
  list_repositories: repositoryLister,
  update_repository: repositoryUpdater,
  remove_repository: repositoryRemover,
  find_project_by_repository: findProjectByRepository,
};

export function getTool(name: string): Tool {
  const tool = tools[name];
  if (!tool) {
    return {
      name,
      schema: { description: '', inputSchema: z.object({}) },
      execute() {
        throw new Error(`Unknown tool: ${name}`);
      },
    };
  }

  return tool;
}

export function listTools(): string[] {
  return Object.keys(tools);
}
