import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import RepositoryUpdater from './RepositoryUpdater.js';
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

describe('RepositoryUpdater Tool', () => {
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

  it('should update the description', async () => {
    const project = await createProject('Test Project');
    const created = JSON.parse(
      (
        await RepositoryAdder.execute({
          project_id: project.id,
          remote_url: 'git@github.com:acme/web.git',
          description: 'Frontend',
        })
      ).content[0].text
    );

    const result = await RepositoryUpdater.execute({
      id: created.id,
      description: 'Web frontend',
    });
    const content = JSON.parse(result.content[0].text);
    expect(content.description).toBe('Web frontend');
  });

  it('should throw when id is missing', async () => {
    await expect(RepositoryUpdater.execute({ description: 'x' })).rejects.toThrow('id is required');
  });

  it('should throw when nothing to update', async () => {
    await expect(RepositoryUpdater.execute({ id: 1 })).rejects.toThrow(
      'remote_url or description is required'
    );
  });
});
