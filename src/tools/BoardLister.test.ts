import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import BoardLister from './BoardLister.js';
import {
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
} from '../__tests__/test-db.js';
import {
  setupTestEnvironment,
  teardownTestEnvironment,
  createTestProjectWithBoard,
} from '../__tests__/test-utils.js';
import { createBoard, associateBoardWithProject } from '../services/boardService.js';

describe('BoardLister Tool', () => {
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
  });

  it('should list all boards with statuses, transitions (by slug) and project ids', async () => {
    const { project, board } = await createTestProjectWithBoard('Project One');

    const result = await BoardLister.execute(undefined);
    const boards = JSON.parse(result.content[0].text);

    expect(boards).toHaveLength(1);
    const listed = boards[0];
    expect(listed.id).toBe(board.id);
    expect(listed.title).toBe(`${'Project One'} Board`);
    expect(listed.statuses.map((s: { slug: string }) => s.slug)).toEqual([
      'todo',
      'in_progress',
      'done',
    ]);
    // Transições referenciadas por slug (legível para agentes)
    expect(listed.transitions).toContainEqual({ from: 'todo', to: 'in_progress' });
    expect(listed.transitions).toHaveLength(6);
    expect(listed.project_ids).toEqual([project.id]);
  });

  it('should filter boards by project', async () => {
    await createTestProjectWithBoard('Project One');
    const { createProject } = await import('../services/projectService.js');
    const other = await createProject('Project Two');
    const board = await createBoard({
      title: 'Only Two',
      statuses: [{ slug: 'new', label: 'New' }],
      transitions: [],
    });
    await associateBoardWithProject(other.id, board.id);

    const result = await BoardLister.execute({ project_id: other.id });
    const boards = JSON.parse(result.content[0].text);
    expect(boards.map((b: { title: string }) => b.title)).toEqual(['Only Two']);
  });

  it('should return an empty list for a project without boards', async () => {
    const { createProject } = await import('../services/projectService.js');
    const project = await createProject('Boardless');
    const result = await BoardLister.execute({ project_id: project.id });
    expect(JSON.parse(result.content[0].text)).toEqual([]);
  });

  it('should throw for a non-existent project filter', async () => {
    await expect(BoardLister.execute({ project_id: 999 })).rejects.toThrow(
      'Project with id 999 not found'
    );
  });
});
