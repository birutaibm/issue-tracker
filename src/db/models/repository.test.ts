import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import {
  createRepository,
  getRepositoryById,
  getRepositoryByRemoteUrl,
  listRepositories,
  listRepositoriesByProjectId,
  updateRepository,
  deleteRepository,
  deleteRepositoriesByProjectId,
} from './repository.js';
import {
  getTestKnex,
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
} from '../../__tests__/test-db.js';

describe('Repository Model', () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await truncateTestTables();
  });

  const createTestProject = async (title: string, path: string) => {
    const knex = await getTestKnex();
    const [project] = await knex('projects').insert({ title, path }).returning('*');
    return project;
  };

  it('should create a repository and return it', async () => {
    const project = await createTestProject('Test Project', 'projects/test-project');
    const repository = await createRepository({
      project_id: project.id,
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend repository',
    });

    expect(repository.id).toBeDefined();
    expect(repository.remote_url).toBe('git@github.com:acme/web.git');
    expect(repository.description).toBe('Frontend repository');
    expect(repository.project_id).toBe(project.id);
  });

  it('should get a repository by id', async () => {
    const project = await createTestProject('Test Project', 'projects/test-project');
    const created = await createRepository({
      project_id: project.id,
      remote_url: 'git@github.com:acme/api.git',
      description: 'Backend repository',
    });

    const repository = await getRepositoryById(created.id);
    expect(repository).toBeDefined();
    expect(repository?.remote_url).toBe('git@github.com:acme/api.git');
  });

  it('should return undefined for unknown id', async () => {
    const repository = await getRepositoryById(999);
    expect(repository).toBeUndefined();
  });

  it('should get a repository by remote url', async () => {
    const project = await createTestProject('Test Project', 'projects/test-project');
    await createRepository({
      project_id: project.id,
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });

    const repository = await getRepositoryByRemoteUrl('git@github.com:acme/web.git');
    expect(repository).toBeDefined();
    expect(repository?.project_id).toBe(project.id);
  });

  it('should list repositories by project', async () => {
    const project = await createTestProject('Test Project', 'projects/test-project');
    const other = await createTestProject('Other Project', 'projects/other-project');
    await createRepository({
      project_id: project.id,
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });
    await createRepository({
      project_id: project.id,
      remote_url: 'git@github.com:acme/api.git',
      description: 'Backend',
    });
    await createRepository({
      project_id: other.id,
      remote_url: 'git@github.com:acme/docs.git',
      description: 'Docs',
    });

    const repositories = await listRepositoriesByProjectId(project.id);
    expect(repositories).toHaveLength(2);
    expect(repositories.map((r) => r.remote_url).sort()).toEqual([
      'git@github.com:acme/api.git',
      'git@github.com:acme/web.git',
    ]);
  });

  it('should list all repositories when no project id is given', async () => {
    const project = await createTestProject('Test Project', 'projects/test-project');
    await createRepository({
      project_id: project.id,
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });

    const repositories = await listRepositories();
    expect(repositories.length).toBeGreaterThanOrEqual(1);
  });

  it('should update a repository', async () => {
    const project = await createTestProject('Test Project', 'projects/test-project');
    const created = await createRepository({
      project_id: project.id,
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });

    const updated = await updateRepository(created.id, { description: 'Web frontend' });
    expect(updated?.description).toBe('Web frontend');
    expect(updated?.remote_url).toBe('git@github.com:acme/web.git');
  });

  it('should return the repository unchanged when update has no fields', async () => {
    const project = await createTestProject('Test Project', 'projects/test-project');
    const created = await createRepository({
      project_id: project.id,
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });

    const updated = await updateRepository(created.id, {});
    expect(updated?.description).toBe('Frontend');
  });

  it('should delete a repository', async () => {
    const project = await createTestProject('Test Project', 'projects/test-project');
    const created = await createRepository({
      project_id: project.id,
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });

    const deleted = await deleteRepository(created.id);
    expect(deleted).toBe(true);
    expect(await getRepositoryById(created.id)).toBeUndefined();
  });

  it('should delete all repositories of a project', async () => {
    const project = await createTestProject('Test Project', 'projects/test-project');
    await createRepository({
      project_id: project.id,
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });
    await createRepository({
      project_id: project.id,
      remote_url: 'git@github.com:acme/api.git',
      description: 'Backend',
    });

    await deleteRepositoriesByProjectId(project.id);
    expect(await listRepositoriesByProjectId(project.id)).toHaveLength(0);
  });
});
