import {
  createRepository,
  getRepositoryById,
  getRepositoryByRemoteUrl,
  listRepositories,
  listRepositoriesByProjectId,
  updateRepository,
  deleteRepository,
  type Repository,
} from '../db/models/repository.js';
import type {
  CreateRepositoryInput,
  UpdateRepositoryInput,
  Project,
  ProjectWithCards,
} from '../shared/types.js';
import { getProjectById, getProjectWithCards } from './projectService.js';

/**
 * Erro de domínio com status HTTP associado.
 * O controller/tools mapeiam `status` para a resposta (400/404/etc).
 */
export class RepositoryError extends Error {
  constructor(
    message: string,
    readonly status: number = 400
  ) {
    super(message);
    this.name = 'RepositoryError';
  }
}

async function getProjectOrThrow(projectId: number): Promise<Project> {
  const project = await getProjectById(projectId);
  if (!project) {
    throw new RepositoryError(`Project with id ${projectId} not found`, 404);
  }
  return project;
}

function requireText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new RepositoryError(`${field} is required`);
  }
  return value.trim();
}

/**
 * Normaliza a url de um remote para comparar formas equivalentes do mesmo
 * repositório (ssh `git@host:owner/repo.git`, ssh://, git:// e https, com ou
 * sem `.git` e slash final, host em qualquer caixa).
 * Retorna null quando a url não é uma url de remote reconhecível.
 */
export function normalizeRemoteUrl(url: string): string | null {
  const raw = url.trim();
  if (!raw) return null;
  let u = raw;

  let m = u.match(/^ssh:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/(.+)$/);
  if (m) {
    u = `https://${m[1]}/${m[2]}`;
  } else {
    m = u.match(/^git:\/\/([^/]+)\/(.+)$/);
    if (m) u = `https://${m[1]}/${m[2]}`;
    else if (!u.includes('://')) {
      // scp-like: [user@]host:path (ex.: git@github.com:acme/web.git)
      m = u.match(/^(?:[^@/]+@)?([A-Za-z0-9.-]+):(.+)$/);
      if (m) u = `https://${m[1]}/${m[2]}`;
    }
  }

  u = u.replace(/\/+$/, '');
  u = u.replace(/\.git$/, '');
  m = u.match(/^(https?:\/\/)([^/]+)(.*)$/i);
  if (m) u = `${m[1].toLowerCase()}${m[2].toLowerCase()}${m[3]}`;
  return u;
}

/**
 * Busca um repositório pela url do remote considerando formas equivalentes
 * (ssh/https, com ou sem .git). `excludeId` opcional ignora o próprio
 * repositório (útil ao renomear).
 */
async function findRepositoryByUrl(
  remoteUrl: string,
  excludeId?: number
): Promise<Repository | undefined> {
  const exact = await getRepositoryByRemoteUrl(remoteUrl);
  if (exact && (excludeId === undefined || exact.id !== excludeId)) {
    return exact;
  }
  const normalized = normalizeRemoteUrl(remoteUrl);
  if (!normalized) return undefined;
  const all = await listRepositories();
  for (const repository of all) {
    if (excludeId !== undefined && repository.id === excludeId) continue;
    if (normalizeRemoteUrl(repository.remote_url) === normalized) return repository;
  }
  return undefined;
}

/**
 * Associa um repositório (remote url + descrição) a um projeto.
 * A remote url é única globalmente: um mesmo remote identifica um único projeto.
 */
export async function addRepository(
  projectId: number,
  remoteUrl: string,
  description: string
): Promise<Repository> {
  await getProjectOrThrow(projectId);

  const remote = requireText(remoteUrl, 'remote_url');
  const desc = requireText(description, 'description');

  const existing = await findRepositoryByUrl(remote);
  if (existing) {
    const where =
      existing.project_id === projectId ? 'this project' : `project ${existing.project_id}`;
    throw new RepositoryError(
      `Remote url ${existing.remote_url} is already associated with ${where}`,
      409
    );
  }

  const input: CreateRepositoryInput = {
    project_id: projectId,
    remote_url: remote,
    description: desc,
  };
  return createRepository(input);
}

/** Lista repositórios de todos os projetos, ou de um projeto específico. */
export async function listProjectRepositories(projectId?: number): Promise<Repository[]> {
  if (projectId !== undefined) {
    await getProjectOrThrow(projectId);
    return listRepositoriesByProjectId(projectId);
  }
  return listRepositories();
}

export async function getRepository(id: number): Promise<Repository | null> {
  const repository = await getRepositoryById(id);
  return repository || null;
}

export async function updateProjectRepository(
  id: number,
  input: UpdateRepositoryInput
): Promise<Repository | null> {
  const repository = await getRepositoryById(id);
  if (!repository) {
    throw new RepositoryError(`Repository with id ${id} not found`, 404);
  }

  const update: UpdateRepositoryInput = {};
  if (input.remote_url !== undefined) {
    update.remote_url = requireText(input.remote_url, 'remote_url');
  }
  if (input.description !== undefined) {
    update.description = requireText(input.description, 'description');
  }
  if (Object.keys(update).length === 0) {
    return repository;
  }

  if (update.remote_url !== undefined) {
    const other = await findRepositoryByUrl(update.remote_url, id);
    if (other) {
      throw new RepositoryError(
        `Remote url ${other.remote_url} is already associated with project ${other.project_id}`,
        409
      );
    }
  }

  const updated = await updateRepository(id, update);
  return updated || null;
}

export async function removeRepository(id: number): Promise<boolean> {
  const repository = await getRepositoryById(id);
  if (!repository) {
    throw new RepositoryError(`Repository with id ${id} not found`, 404);
  }
  return deleteRepository(id);
}

/**
 * Identifica o projeto que reúne os cards de um repositório a partir da url
 * do seu remote. Retorna null quando nenhum projeto está associado a ela.
 */
export async function findProjectByRepository(remoteUrl: string): Promise<ProjectWithCards | null> {
  const remote = requireText(remoteUrl, 'remote_url');
  const repository = await findRepositoryByUrl(remote);
  if (!repository) {
    return null;
  }
  return getProjectWithCards(repository.project_id);
}

/** Retorna os repositórios de um projeto (lança 404 se o projeto não existir). */
export async function getProjectRepositories(projectId: number): Promise<Repository[]> {
  await getProjectOrThrow(projectId);
  return listRepositoriesByProjectId(projectId);
}
