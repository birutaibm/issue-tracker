import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import RepositoryRemover from './RepositoryRemover.js';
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

describe('RepositoryRemover Tool', () => {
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

  it('should remove a repository', async () => {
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

    const result = await RepositoryRemover.execute({ id: created.id });
    const content = JSON.parse(result.content[0].text);
    expect(content.removed).toBe(true);
  });

  it('should throw when id is missing', async () => {
    await expect(RepositoryRemover.execute({})).rejects.toThrow('id is required');
  });

  it('should throw when repository does not exist', async () => {
    await expect(RepositoryRemover.execute({ id: 999 })).rejects.toThrow(
      /Repository with id 999 not found/
    );
  });
});
