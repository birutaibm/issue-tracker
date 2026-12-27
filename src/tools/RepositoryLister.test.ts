import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import RepositoryLister from './RepositoryLister.js';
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

describe('RepositoryLister Tool', () => {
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

  it('should list repositories of a project', async () => {
    const project = await createProject('Test Project');
    await RepositoryAdder.execute({
      project_id: project.id,
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });
    await RepositoryAdder.execute({
      project_id: project.id,
      remote_url: 'git@github.com:acme/api.git',
      description: 'Backend',
    });

    const result = await RepositoryLister.execute({ project_id: project.id });
    const content = JSON.parse(result.content[0].text);
    expect(content).toHaveLength(2);
  });

  it('should list all repositories when project_id is omitted', async () => {
    const project = await createProject('Test Project');
    await RepositoryAdder.execute({
      project_id: project.id,
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });

    const result = await RepositoryLister.execute({});
    const content = JSON.parse(result.content[0].text);
    expect(content.length).toBeGreaterThanOrEqual(1);
  });

  it('should throw when project does not exist', async () => {
    await expect(RepositoryLister.execute({ project_id: 999 })).rejects.toThrow(
      /Project with id 999 not found/
    );
  });
});
