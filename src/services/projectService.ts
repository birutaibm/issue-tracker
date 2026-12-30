import { getKnex } from '../db/client.js';
import type { Project, ProjectWithCardCount, UpdateProjectInput } from '../shared/types.js';

interface ProjectWithCards extends ProjectWithCardCount {
  cards: { id: number; title: string; status: string; board_id: number }[];
}

// Cards in 'creating' status are preliminary and must not be visible
// in project listings nor counted in cardCount.

export async function listProjects(): Promise<ProjectWithCardCount[]> {
  const knex = getKnex();
  const projects = await knex('projects').orderBy('created_at', 'desc');

  // Get the card count for each project (exclude 'creating' cards).
  // Os statuses são definidos por board, então o projeto expõe apenas o total.
  for (const project of projects) {
    const [row] = await knex('cards')
      .where({ project_id: project.id })
      .whereNot('status', 'creating')
      .count('* as total');
    project.cardCount = Number(row?.total ?? 0);
  }

  return projects;
}

export async function createProject(title: string): Promise<Project> {
  const { generateSlug, ensureUniqueSlug, ensureProjectDirs, mountProjectPath } =
    await import('../services/FileSystem.js');

  const baseSlug = generateSlug(title);
  const projectSlug = await ensureUniqueSlug(baseSlug, async (slug) => {
    const existing = await getProjectByPath(mountProjectPath(slug));
    return !!existing;
  });

  const projectPath = await ensureProjectDirs(projectSlug);

  const knex = getKnex();
  const [project] = await knex.transaction(async (trx) => {
    const [p] = await trx('projects').insert({ title, path: projectPath }).returning('*');
    return [p];
  });

  return project;
}

export async function getProjectById(id: number): Promise<Project | null> {
  const knex = getKnex();
  const project = await knex('projects').where({ id }).first();
  return project || null;
}

export async function getProjectWithCards(id: number): Promise<ProjectWithCards | null> {
  const knex = getKnex();
  const project = await knex('projects').where({ id }).first();
  if (!project) return null;

  const cards = await knex('cards')
    .where({ project_id: id })
    .whereNot('status', 'creating')
    .orderBy('created_at', 'desc');

  return {
    ...project,
    cards: cards.map((c) => ({
      id: c.id,
      title: c.title,
      status: c.status,
      board_id: c.board_id,
    })),
    cardCount: cards.length,
  };
}

export async function getProjectByPath(path: string): Promise<Project | null> {
  const knex = getKnex();
  const project = await knex('projects').where({ path }).first();
  return project || null;
}

export async function updateProject(
  id: number,
  input: UpdateProjectInput
): Promise<Project | null> {
  const knex = getKnex();
  if (Object.keys(input).length === 0) {
    return getProjectById(id);
  }
  const [project] = await knex('projects').where({ id }).update(input).returning('*');
  return project || null;
}

export async function deleteProject(id: number): Promise<boolean> {
  const knex = getKnex();
  const project = await knex('projects').where({ id }).first();
  if (!project) return false;

  const cardIds = (await knex('cards').where({ project_id: id }).pluck('id')) as number[];

  const { removeProjectFiles } = await import('../services/FileSystem.js');

  await knex.transaction(async (trx) => {
    if (cardIds.length > 0) {
      // comments e attachments têm ON DELETE CASCADE; card_links não tem
      // cascade e as FKs são enforçadas (better-sqlite3), então os links dos
      // cards do projeto precisam sair antes dos próprios cards.
      await trx('comments').whereIn('card_id', cardIds).delete();
      await trx('card_links')
        .whereIn('from_card_id', cardIds)
        .orWhereIn('to_card_id', cardIds)
        .delete();
    }
    await trx('repositories').where({ project_id: id }).delete();
    await trx('project_boards').where({ project_id: id }).delete();
    await trx('cards').where({ project_id: id }).delete();
    await trx('projects').where({ id }).delete();
    await removeProjectFiles(project.path);
  });

  return true;
}
