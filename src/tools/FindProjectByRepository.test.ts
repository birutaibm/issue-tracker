import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import FindProjectByRepository from './FindProjectByRepository.js';
import RepositoryAdder from './RepositoryAdder.js';
import { createCard } from '../services/cardService.js';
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
  createTestProjectWithBoard,
} from '../__tests__/test-utils.js';
import { rm } from 'fs/promises';

describe('FindProjectByRepository Tool', () => {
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

  it('should find the project that gathers the cards of a repository', async () => {
    const { project, board } = await createTestProjectWithBoard('Test Project');
    await createCard(project.id, board.id, 'Card 1', 'Description 1');
    await RepositoryAdder.execute({
      project_id: project.id,
      remote_url: 'git@github.com:acme/web.git',
      description: 'Frontend',
    });

    const result = await FindProjectByRepository.execute({
      remote_url: 'git@github.com:acme/web.git',
    });
    const content = JSON.parse(result.content[0].text);
    expect(content.id).toBe(project.id);
    expect(content.title).toBe('Test Project');
    expect(content.cards.map((c: { title: string }) => c.title)).toEqual(['Card 1']);
  });

  it('should throw when no project is associated with the remote url', async () => {
    await expect(
      FindProjectByRepository.execute({ remote_url: 'git@github.com:acme/unknown.git' })
    ).rejects.toThrow(/No project found/);
  });

  it('should throw when remote_url is missing', async () => {
    await expect(FindProjectByRepository.execute({})).rejects.toThrow('remote_url is required');
  });
});
