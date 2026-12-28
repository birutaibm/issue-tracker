import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { createExpressApp } from './index.js';
import {
  setupTestEnvironment,
  teardownTestEnvironment,
  TEST_BASE_DIR,
  createTestProjectWithBoard,
} from '../__tests__/test-utils.js';
import {
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
} from '../__tests__/test-db.js';
import { createCard } from '../services/cardService.js';
import { ensureBaseDir } from '../services/FileSystem.js';
import { rm } from 'fs/promises';

interface JsonError {
  error?: string;
}

const errorOf = async (response: Response): Promise<string> =>
  ((await response.json()) as JsonError).error ?? '';

describe('Repository HTTP routes', () => {
  let server: Server | undefined;
  let baseUrl: string;
  let projectId: number;
  let boardId: number;

  beforeAll(async () => {
    await setupTestEnvironment();
    await setupTestDatabase();

    const app = createExpressApp();

    server = app.listen(0);
    await new Promise<void>((resolve) => {
      server?.once('listening', resolve);
    });

    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  beforeEach(async () => {
    await truncateTestTables();
    await rm(TEST_BASE_DIR, { recursive: true, force: true }).catch(() => {});
    await ensureBaseDir();
    const { project, board } = await createTestProjectWithBoard('Test Project');
    projectId = project.id;
    boardId = board.id;
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server?.close((error) => (error ? reject(error) : resolve()));
      });
    }
    await teardownTestDatabase();
    await teardownTestEnvironment();
  });

  const postRepository = (body: Record<string, unknown>) =>
    fetch(`${baseUrl}/api/projects/${projectId}/repositories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  const createdRepository = async () =>
    (await (
      await postRepository({
        remote_url: 'git@github.com:acme/web.git',
        description: 'Frontend',
      })
    ).json()) as { id: number };

  it('lists repositories of a project (empty)', async () => {
    const response = await fetch(`${baseUrl}/api/projects/${projectId}/repositories`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  it('creates a repository', async () => {
    const response = await postRepository({
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend repository',
    });
    expect(response.status).toBe(201);
    const repository = (await response.json()) as {
      project_id: number;
      remote_url: string;
    };
    expect(repository.project_id).toBe(projectId);
    expect(repository.remote_url).toBe('git@github.com:acme/web.git');
  });

  it('rejects creating a repository without remote_url or description', async () => {
    const response = await postRepository({ remote_url: 'git@github.com:acme/web.git' });
    expect(response.status).toBe(400);
    expect(await errorOf(response)).toContain('remote_url and description are required');

    const empty = await postRepository({});
    expect(empty.status).toBe(400);
  });

  it('rejects creating a repository for an unknown project', async () => {
    const response = await fetch(`${baseUrl}/api/projects/999/repositories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        remote_url: 'git@github.com:acme/web.git',
        description: 'Frontend',
      }),
    });
    expect(response.status).toBe(404);
  });

  it('rejects a duplicate remote url with 409', async () => {
    await postRepository({
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });
    const response = await postRepository({
      remote_url: 'git@github.com:acme/web.git',
      description: 'Duplicate',
    });
    expect(response.status).toBe(409);
    expect(await errorOf(response)).toContain('already associated');
  });

  it('lists repositories after creation', async () => {
    await postRepository({
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });
    await postRepository({
      remote_url: 'git@github.com:acme/api.git',
      description: 'Backend',
    });

    const response = await fetch(`${baseUrl}/api/projects/${projectId}/repositories`);
    const repositories = (await response.json()) as unknown[];
    expect(repositories).toHaveLength(2);
  });

  it('updates a repository description', async () => {
    const created = await createdRepository();

    const response = await fetch(`${baseUrl}/api/repositories/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: 'Web frontend' }),
    });
    expect(response.status).toBe(200);
    expect(((await response.json()) as { description: string }).description).toBe('Web frontend');
  });

  it('rejects updating without fields', async () => {
    const created = await createdRepository();

    const response = await fetch(`${baseUrl}/api/repositories/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(response.status).toBe(400);
  });

  it('returns 404 when updating an unknown repository', async () => {
    const response = await fetch(`${baseUrl}/api/repositories/999`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: 'x' }),
    });
    expect(response.status).toBe(404);
  });

  it('removes a repository', async () => {
    const created = await createdRepository();

    const response = await fetch(`${baseUrl}/api/repositories/${created.id}`, {
      method: 'DELETE',
    });
    expect(response.status).toBe(204);

    const list = await fetch(`${baseUrl}/api/projects/${projectId}/repositories`);
    expect(await list.json()).toHaveLength(0);
  });

  it('returns 404 when removing an unknown repository', async () => {
    const response = await fetch(`${baseUrl}/api/repositories/999`, { method: 'DELETE' });
    expect(response.status).toBe(404);
    expect(await errorOf(response)).toContain('Repository');
  });

  it('finds the project by repository remote url', async () => {
    await createCard(projectId, boardId, 'Card 1', 'Description 1');
    await postRepository({
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });

    const response = await fetch(
      `${baseUrl}/api/projects/by-repository?remote_url=${encodeURIComponent('git@github.com:acme/web.git')}`
    );
    expect(response.status).toBe(200);
    const project = (await response.json()) as {
      id: number;
      cards: { title: string }[];
    };
    expect(project.id).toBe(projectId);
    expect(project.cards.map((c) => c.title)).toEqual(['Card 1']);
  });

  it('returns 404 when no project matches the remote url', async () => {
    const response = await fetch(
      `${baseUrl}/api/projects/by-repository?remote_url=${encodeURIComponent('git@github.com:acme/unknown.git')}`
    );
    expect(response.status).toBe(404);
    expect(await errorOf(response)).toContain('No project found');
  });

  it('returns 400 when remote_url query param is missing', async () => {
    const response = await fetch(`${baseUrl}/api/projects/by-repository`);
    expect(response.status).toBe(400);
  });
});
