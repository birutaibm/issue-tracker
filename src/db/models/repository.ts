import { getKnex } from '../client.js';

export interface Repository {
  id: number;
  project_id: number;
  remote_url: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface CreateRepositoryInput {
  project_id: number;
  remote_url: string;
  description: string;
}

export interface UpdateRepositoryInput {
  remote_url?: string;
  description?: string;
}

export async function createRepository(input: CreateRepositoryInput): Promise<Repository> {
  const knex = getKnex();
  const [repository] = await knex('repositories').insert(input).returning('*');
  return repository;
}

export async function getRepositoryById(id: number): Promise<Repository | undefined> {
  const knex = getKnex();
  return knex('repositories').where({ id }).first();
}

export async function getRepositoryByRemoteUrl(remoteUrl: string): Promise<Repository | undefined> {
  const knex = getKnex();
  return knex('repositories').where({ remote_url: remoteUrl }).first();
}

/** Lista todos os repositórios, ou apenas os de um projeto quando projectId é informado. */
export async function listRepositories(projectId?: number): Promise<Repository[]> {
  const knex = getKnex();
  const query = knex('repositories').orderBy('created_at', 'desc');
  if (projectId !== undefined) {
    query.where({ project_id: projectId });
  }
  return query;
}

export async function listRepositoriesByProjectId(projectId: number): Promise<Repository[]> {
  const knex = getKnex();
  return knex('repositories').where({ project_id: projectId }).orderBy('created_at', 'desc');
}

export async function updateRepository(
  id: number,
  input: UpdateRepositoryInput
): Promise<Repository | undefined> {
  const knex = getKnex();
  if (Object.keys(input).length === 0) {
    return getRepositoryById(id);
  }
  const [repository] = await knex('repositories').where({ id }).update(input).returning('*');
  return repository;
}

export async function deleteRepository(id: number): Promise<boolean> {
  const knex = getKnex();
  const deleted = await knex('repositories').where({ id }).delete();
  return deleted > 0;
}

export async function deleteRepositoriesByProjectId(projectId: number): Promise<void> {
  const knex = getKnex();
  await knex('repositories').where({ project_id: projectId }).delete();
}
