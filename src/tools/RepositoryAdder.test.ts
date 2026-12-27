import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import RepositoryAdder from './RepositoryAdder.js';
import { createProject } from '../services/projectService.js';
import {
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
} from '../__tests__/test-db.js';
import { ensureBaseDir } from '../services/FileSystem.js';
import {
  TEST_BASE_DIR,
  setupTestEnvironment,
  teardownTestEnvironment,
} from '../__tests__/test-utils.js';
import { rm } from 'fs/promises';

describe('RepositoryAdder Tool', () => {
  beforeAll(async () => {
    await setupTestDatabase();
    await setupTestEnvironment();
  });

  afterAll(async () => {
    await teardownTestDatabase();
    await teardownTestEnvironment();
  });

  beforeEach(async () => {
    await truncateTestTables();
    await rm(TEST_BASE_DIR, { recursive: true, force: true }).catch(() => {});
    await ensureBaseDir();
  });

  it('should associate a repository with a project', async () => {
    const project = await createProject('Test Project');
    const result = await RepositoryAdder.execute({
      project_id: project.id,
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend repository',
    });

    const content = JSON.parse(result.content[0].text);
    expect(content.project_id).toBe(project.id);
    expect(content.remote_url).toBe('git@github.com:acme/web.git');
    expect(content.description).toBe('Frontend repository');
  });

  it('should throw when required args are missing', async () => {
    const project = await createProject('Test Project');
    await expect(RepositoryAdder.execute({ project_id: project.id })).rejects.toThrow(
      'project_id, remote_url and description are required'
    );
    await expect(
      RepositoryAdder.execute({
        project_id: project.id,
        remote_url: 'git@github.com:acme/web.git',
      })
    ).rejects.toThrow('project_id, remote_url and description are required');
  });

  it('should surface service errors (duplicate remote url)', async () => {
    const project = await createProject('Test Project');
    await RepositoryAdder.execute({
      project_id: project.id,
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });

    await expect(
      RepositoryAdder.execute({
        project_id: project.id,
        remote_url: 'git@github.com:acme/web.git',
        description: 'Duplicate',
      })
    ).rejects.toThrow(/already associated/);
  });
});
