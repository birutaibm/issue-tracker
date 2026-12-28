import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import {
  createBoard,
  getBoardById,
  listBoards,
  updateBoard,
  deleteBoard,
  createBoardStatuses,
  listBoardStatuses,
  updateBoardStatus,
  deleteBoardStatuses,
  createBoardTransitions,
  listBoardTransitions,
  deleteBoardTransitionsByBoardId,
  createProjectBoard,
  getProjectBoard,
  listBoardsByProjectId,
  listProjectIdsByBoardId,
  deleteProjectBoard,
  deleteProjectBoardsByProjectId,
  countCardsByBoardId,
  countCardsByProjectAndBoard,
  countCardsByBoardAndStatus,
} from './board.js';
import {
  getTestKnex,
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
} from '../../__tests__/test-db.js';

describe('Board Model', () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await truncateTestTables();
  });

  const createTestProject = async (title: string) => {
    const knex = await getTestKnex();
    const [project] = await knex('projects')
      .insert({ title, path: `projects/${title.toLowerCase().replace(/\s+/g, '-')}` })
      .returning('*');
    return project;
  };

  const createFullBoard = async (title: string) => {
    const board = await createBoard(title);
    const statuses = await createBoardStatuses([
      { board_id: board.id, slug: 'todo', label: 'Todo', color: '#ff9800', position: 0 },
      { board_id: board.id, slug: 'done', label: 'Done', color: '#4caf50', position: 1 },
    ]);
    await createBoardTransitions([
      { board_id: board.id, from_status_id: statuses[0].id, to_status_id: statuses[1].id },
    ]);
    return { board, statuses };
  };

  describe('boards', () => {
    it('should create a board and return it', async () => {
      const board = await createBoard('Main Board');
      expect(board.id).toBeDefined();
      expect(board.title).toBe('Main Board');
      expect(board.created_at).toBeDefined();
      expect(board.updated_at).toBeDefined();
    });

    it('should get a board by id', async () => {
      const created = await createBoard('Main Board');
      const board = await getBoardById(created.id);
      expect(board).toBeDefined();
      expect(board?.title).toBe('Main Board');
    });

    it('should return undefined for unknown id', async () => {
      expect(await getBoardById(999)).toBeUndefined();
    });

    it('should list boards ordered by created_at desc', async () => {
      await createBoard('First');
      await new Promise((r) => setTimeout(r, 1100));
      await createBoard('Second');
      const boards = await listBoards();
      expect(boards.map((b) => b.title)).toEqual(['Second', 'First']);
    });

    it('should update a board title', async () => {
      const created = await createBoard('Old Title');
      const updated = await updateBoard(created.id, 'New Title');
      expect(updated?.title).toBe('New Title');
    });

    it('should delete a board', async () => {
      const created = await createBoard('Main Board');
      expect(await deleteBoard(created.id)).toBe(true);
      expect(await getBoardById(created.id)).toBeUndefined();
    });

    it('should return false deleting an unknown board', async () => {
      expect(await deleteBoard(999)).toBe(false);
    });
  });

  describe('board_statuses', () => {
    it('should create and list statuses ordered by position', async () => {
      const board = await createBoard('Main');
      await createBoardStatuses([
        { board_id: board.id, slug: 'done', label: 'Done', position: 2 },
        { board_id: board.id, slug: 'todo', label: 'Todo', position: 0 },
        { board_id: board.id, slug: 'dev', label: 'Dev', position: 1 },
      ]);

      const statuses = await listBoardStatuses(board.id);
      expect(statuses.map((s) => s.slug)).toEqual(['todo', 'dev', 'done']);
      expect(statuses[0]).toMatchObject({ label: 'Todo', color: '#607d8b', position: 0 });
    });

    it('should update a status', async () => {
      const board = await createBoard('Main');
      const [status] = await createBoardStatuses([
        { board_id: board.id, slug: 'todo', label: 'Todo', position: 0 },
      ]);
      const updated = await updateBoardStatus(status.id, { label: 'Backlog', color: '#123456' });
      expect(updated).toMatchObject({ slug: 'todo', label: 'Backlog', color: '#123456' });
    });

    it('should delete statuses by ids', async () => {
      const board = await createBoard('Main');
      const statuses = await createBoardStatuses([
        { board_id: board.id, slug: 'todo', label: 'Todo', position: 0 },
        { board_id: board.id, slug: 'done', label: 'Done', position: 1 },
      ]);
      await deleteBoardStatuses([statuses[0].id]);
      const remaining = await listBoardStatuses(board.id);
      expect(remaining.map((s) => s.slug)).toEqual(['done']);
    });
  });

  describe('board_transitions', () => {
    it('should create and list transitions', async () => {
      const board = await createBoard('Main');
      const statuses = await createBoardStatuses([
        { board_id: board.id, slug: 'todo', label: 'Todo', position: 0 },
        { board_id: board.id, slug: 'done', label: 'Done', position: 1 },
      ]);
      await createBoardTransitions([
        { board_id: board.id, from_status_id: statuses[0].id, to_status_id: statuses[1].id },
        { board_id: board.id, from_status_id: statuses[1].id, to_status_id: statuses[0].id },
      ]);

      const transitions = await listBoardTransitions(board.id);
      expect(transitions).toHaveLength(2);
      expect(transitions[0]).toMatchObject({
        from_status_id: statuses[0].id,
        to_status_id: statuses[1].id,
      });
    });

    it('should delete all transitions of a board', async () => {
      const { board } = await createFullBoard('Main');
      await deleteBoardTransitionsByBoardId(board.id);
      expect(await listBoardTransitions(board.id)).toEqual([]);
    });
  });

  describe('project_boards', () => {
    it('should associate a board with a project and query both directions', async () => {
      const projectA = await createTestProject('Project A');
      const projectB = await createTestProject('Project B');
      const { board } = await createFullBoard('Main');

      await createProjectBoard(projectA.id, board.id);
      await createProjectBoard(projectB.id, board.id);

      const boardsOfA = await listBoardsByProjectId(projectA.id);
      expect(boardsOfA.map((b) => b.id)).toEqual([board.id]);

      const projectIds = await listProjectIdsByBoardId(board.id);
      expect(projectIds.sort((a, b) => a - b)).toEqual(
        [projectA.id, projectB.id].sort((a, b) => a - b)
      );

      const association = await getProjectBoard(projectA.id, board.id);
      expect(association).toBeDefined();
      expect(await getProjectBoard(projectB.id, 999)).toBeUndefined();
    });

    it('should dissociate a board from a project', async () => {
      const project = await createTestProject('Project A');
      const { board } = await createFullBoard('Main');
      await createProjectBoard(project.id, board.id);

      expect(await deleteProjectBoard(project.id, board.id)).toBe(true);
      expect(await getProjectBoard(project.id, board.id)).toBeUndefined();
      expect(await deleteProjectBoard(project.id, board.id)).toBe(false);
    });

    it('should remove all associations of a project', async () => {
      const project = await createTestProject('Project A');
      const { board } = await createFullBoard('Main');
      await createProjectBoard(project.id, board.id);

      await deleteProjectBoardsByProjectId(project.id);
      expect(await listBoardsByProjectId(project.id)).toEqual([]);
    });
  });

  describe('card counting helpers', () => {
    it('should count cards by board, by pair project x board and by status', async () => {
      const projectA = await createTestProject('Project A');
      const projectB = await createTestProject('Project B');
      const { board } = await createFullBoard('Main');
      await createProjectBoard(projectA.id, board.id);
      await createProjectBoard(projectB.id, board.id);

      const knex = await getTestKnex();
      await knex('cards').insert([
        {
          title: 'Card A todo',
          path: 'projects/project-a/cards/card-a.md',
          status: 'todo',
          project_id: projectA.id,
          board_id: board.id,
        },
        {
          title: 'Card B todo',
          path: 'projects/project-b/cards/card-b.md',
          status: 'todo',
          project_id: projectB.id,
          board_id: board.id,
        },
        {
          title: 'Card B done',
          path: 'projects/project-b/cards/card-b-2.md',
          status: 'done',
          project_id: projectB.id,
          board_id: board.id,
        },
        {
          title: 'Preliminary',
          path: 'projects/project-b/cards/temp.md',
          status: 'creating',
          project_id: projectB.id,
          board_id: board.id,
        },
      ]);

      expect(await countCardsByBoardId(board.id)).toBe(4);
      expect(await countCardsByProjectAndBoard(projectA.id, board.id)).toBe(1);
      expect(await countCardsByProjectAndBoard(projectB.id, board.id)).toBe(3);
      expect(await countCardsByBoardAndStatus(board.id, 'todo')).toBe(2);
      expect(await countCardsByBoardAndStatus(board.id, 'creating')).toBe(0);
    });
  });
});
