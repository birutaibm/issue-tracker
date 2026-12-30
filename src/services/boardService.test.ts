import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import {
  listBoards,
  listProjectBoards,
  getBoard,
  createBoard,
  updateBoard,
  deleteBoard,
  associateBoardWithProject,
  dissociateBoardFromProject,
  getBoardWithDefinition,
  getInitialStatus,
  validateStatusTransition,
  BoardError,
} from '../services/boardService.js';
import { createCard } from '../services/cardService.js';
import {
  setupTestEnvironment,
  teardownTestEnvironment,
  createTestProjectWithBoard,
} from '../__tests__/test-utils.js';
import {
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
} from '../__tests__/test-db.js';

const SIMPLE_BOARD = {
  title: 'Simple Board',
  statuses: [
    { slug: 'todo', label: 'Todo', color: '#ff9800' },
    { slug: 'done', label: 'Done', color: '#4caf50' },
  ],
  transitions: [{ from_slug: 'todo', to_slug: 'done' }],
};

describe('Board Service', () => {
  beforeAll(async () => {
    await setupTestEnvironment();
    await setupTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
    await teardownTestEnvironment();
  });

  beforeEach(async () => {
    await truncateTestTables();
  });

  const expectBoardError = async (promise: Promise<unknown>, message: RegExp, status: number) => {
    try {
      await promise;
      throw new Error('Expected BoardError was not thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(BoardError);
      expect((err as BoardError).status).toBe(status);
      expect((err as Error).message).toMatch(message);
    }
  };

  describe('createBoard', () => {
    it('should create a board with statuses and transitions', async () => {
      const board = await createBoard(SIMPLE_BOARD);

      expect(board.title).toBe('Simple Board');
      expect(board.statuses.map((s) => s.slug)).toEqual(['todo', 'done']);
      expect(board.statuses.map((s) => s.position)).toEqual([0, 1]);
      expect(board.transitions).toHaveLength(1);
      expect(board.transitions[0]).toMatchObject({
        board_id: board.id,
      });
    });

    it('should derive slugs from labels when omitted', async () => {
      const board = await createBoard({
        title: 'Derived',
        statuses: [{ label: 'In Progress' }, { label: 'QA' }],
        transitions: [{ from_slug: 'in-progress', to_slug: 'qa' }],
      });
      expect(board.statuses.map((s) => s.slug)).toEqual(['in-progress', 'qa']);
    });

    it('should require a title', async () => {
      await expectBoardError(
        createBoard({ title: '', statuses: SIMPLE_BOARD.statuses, transitions: [] }),
        /Title is required/,
        400
      );
    });

    it('should require at least one status', async () => {
      await expectBoardError(
        createBoard({ title: 'X', statuses: [], transitions: [] }),
        /at least one status/,
        400
      );
    });

    it('should reject duplicate status slugs', async () => {
      await expectBoardError(
        createBoard({
          title: 'X',
          statuses: [
            { slug: 'todo', label: 'One' },
            { slug: 'todo', label: 'Two' },
          ],
          transitions: [],
        }),
        /Duplicate status slug 'todo'/,
        400
      );
    });

    it('should reject invalid status slugs', async () => {
      await expectBoardError(
        createBoard({
          title: 'X',
          statuses: [{ slug: 'Not Valid', label: 'One' }],
          transitions: [],
        }),
        /Invalid status slug/,
        400
      );
    });

    it('should reject transitions referencing unknown statuses', async () => {
      await expectBoardError(
        createBoard({
          title: 'X',
          statuses: [{ slug: 'todo', label: 'Todo' }],
          transitions: [{ from_slug: 'todo', to_slug: 'unknown' }],
        }),
        /unknown status 'unknown'/,
        400
      );
    });

    it('should reject self-transitions and duplicates', async () => {
      await expectBoardError(
        createBoard({
          title: 'X',
          statuses: [{ slug: 'todo', label: 'Todo' }],
          transitions: [{ from_slug: 'todo', to_slug: 'todo' }],
        }),
        /same status/,
        400
      );

      await expectBoardError(
        createBoard({
          title: 'X',
          statuses: [
            { slug: 'a', label: 'A' },
            { slug: 'b', label: 'B' },
          ],
          transitions: [
            { from_slug: 'a', to_slug: 'b' },
            { from_slug: 'a', to_slug: 'b' },
          ],
        }),
        /Duplicate transition 'a' -> 'b'/,
        400
      );
    });
  });

  describe('listBoards / getBoard', () => {
    it('should list boards with definitions', async () => {
      await createBoard(SIMPLE_BOARD);
      await createBoard({
        title: 'Empty Transitions',
        statuses: [{ slug: 's', label: 'S' }],
        transitions: [],
      });

      const boards = await listBoards();
      expect(boards).toHaveLength(2);
      expect(boards[0].statuses.length).toBeGreaterThan(0);
    });

    it('should return null for unknown board', async () => {
      expect(await getBoard(999)).toBeNull();
      expect(await getBoardWithDefinition(999)).toBeNull();
    });
  });

  describe('updateBoard', () => {
    it('should update the title', async () => {
      const board = await createBoard(SIMPLE_BOARD);
      const updated = await updateBoard(board.id, { title: 'Renamed Board' });
      expect(updated.title).toBe('Renamed Board');
      expect(updated.statuses).toHaveLength(2);
    });

    it('should add a status and replace transitions', async () => {
      const board = await createBoard(SIMPLE_BOARD);
      const updated = await updateBoard(board.id, {
        statuses: [
          { id: board.statuses[0].id, slug: 'todo', label: 'Todo' },
          { id: board.statuses[1].id, slug: 'done', label: 'Done' },
          { slug: 'qa', label: 'QA' },
        ],
        transitions: [
          { from_slug: 'todo', to_slug: 'qa' },
          { from_slug: 'qa', to_slug: 'done' },
        ],
      });

      expect(updated.statuses.map((s) => s.slug)).toEqual(['todo', 'done', 'qa']);
      expect(updated.transitions).toHaveLength(2);
    });

    it('should remove an unused status and its transitions', async () => {
      const board = await createBoard({
        title: 'Board',
        statuses: [
          { slug: 'a', label: 'A' },
          { slug: 'b', label: 'B' },
          { slug: 'c', label: 'C' },
        ],
        transitions: [
          { from_slug: 'a', to_slug: 'b' },
          { from_slug: 'b', to_slug: 'c' },
        ],
      });

      const a = board.statuses.find((s) => s.slug === 'a')!;
      const c = board.statuses.find((s) => s.slug === 'c')!;
      const updated = await updateBoard(board.id, {
        statuses: [
          { id: a.id, slug: 'a', label: 'A' },
          { id: c.id, slug: 'c', label: 'C' },
        ],
        transitions: [{ from_slug: 'a', to_slug: 'c' }],
      });

      expect(updated.statuses.map((s) => s.slug)).toEqual(['a', 'c']);
      expect(updated.transitions).toHaveLength(1);
    });

    it('should reject removing a status used by cards', async () => {
      const { project } = await createTestProjectWithBoard('Project');
      const boards = await listProjectBoards(project.id);
      const board = boards[0];

      await createCard(project.id, board.id, 'Card', 'Desc');

      const done = board.statuses.find((s) => s.slug === 'done')!;
      const inProgress = board.statuses.find((s) => s.slug === 'in_progress')!;
      await expectBoardError(
        updateBoard(board.id, {
          statuses: [
            { id: done.id, slug: 'done', label: 'Done' },
            { id: inProgress.id, slug: 'in_progress', label: 'In Progress' },
          ],
          transitions: [{ from_slug: 'in_progress', to_slug: 'done' }],
        }),
        /Status 'todo' cannot be removed/,
        409
      );
    });

    it('should reject renaming a status used by cards', async () => {
      const { project } = await createTestProjectWithBoard('Project');
      const boards = await listProjectBoards(project.id);
      const board = boards[0];

      await createCard(project.id, board.id, 'Card', 'Desc');

      const todo = board.statuses.find((s) => s.slug === 'todo')!;
      await expectBoardError(
        updateBoard(board.id, {
          statuses: [{ id: todo.id, slug: 'renamed', label: 'Todo' }],
        }),
        /Status 'todo' cannot be renamed/,
        409
      );
    });

    it('should allow renaming a status not used by cards', async () => {
      const board = await createBoard(SIMPLE_BOARD);
      const updated = await updateBoard(board.id, {
        statuses: [
          { id: board.statuses[0].id, slug: 'backlog', label: 'Backlog' },
          { id: board.statuses[1].id, slug: 'done', label: 'Done' },
        ],
        transitions: [{ from_slug: 'backlog', to_slug: 'done' }],
      });
      expect(updated.statuses.map((s) => s.slug)).toEqual(['backlog', 'done']);
    });

    it('should reject status ids from another board', async () => {
      const boardA = await createBoard(SIMPLE_BOARD);
      const boardB = await createBoard(SIMPLE_BOARD);
      await expectBoardError(
        updateBoard(boardB.id, {
          statuses: [{ id: boardA.statuses[0].id, slug: 'x', label: 'X' }],
        }),
        /does not belong to board/,
        400
      );
    });

    it('should reject removing all statuses', async () => {
      const board = await createBoard(SIMPLE_BOARD);
      await expectBoardError(updateBoard(board.id, { statuses: [] }), /at least one status/, 400);
    });

    it('should reject transitions referencing unknown statuses on update', async () => {
      const board = await createBoard(SIMPLE_BOARD);
      await expectBoardError(
        updateBoard(board.id, { transitions: [{ from_slug: 'todo', to_slug: 'nope' }] }),
        /unknown status 'nope'/,
        400
      );
    });

    it('should throw 404 for unknown board', async () => {
      await expectBoardError(updateBoard(999, { title: 'X' }), /not found/, 404);
    });
  });

  describe('deleteBoard', () => {
    it('should delete a board without cards', async () => {
      const board = await createBoard(SIMPLE_BOARD);
      const project = (await createTestProjectWithBoard('P')).project;
      await associateBoardWithProject(project.id, board.id);

      expect(await deleteBoard(board.id)).toBe(true);
      expect(await getBoard(board.id)).toBeNull();
    });

    it('should reject deleting a board with cards', async () => {
      const { project, board } = await createTestProjectWithBoard('Project');
      await createCard(project.id, board.id, 'Card', 'Desc');

      await expectBoardError(deleteBoard(board.id), /cannot be deleted/, 409);
      expect(await getBoard(board.id)).not.toBeNull();
    });

    it('should throw 404 for unknown board', async () => {
      await expectBoardError(deleteBoard(999), /not found/, 404);
    });
  });

  describe('project association (NxN)', () => {
    it('should associate and list boards of a project', async () => {
      const { project } = await createTestProjectWithBoard('Project One');
      const board = await createBoard(SIMPLE_BOARD);
      await associateBoardWithProject(project.id, board.id);

      const boards = await listProjectBoards(project.id);
      expect(boards.map((b) => b.id)).toContain(board.id);
      const listed = boards.find((b) => b.id === board.id)!;
      expect(listed.statuses).toHaveLength(2);
      expect(listed.statuses.map((s) => s.slug)).toEqual(['todo', 'done']);
    });

    it('should reject duplicate association', async () => {
      const { project, board } = await createTestProjectWithBoard('Project One');
      await expectBoardError(
        associateBoardWithProject(project.id, board.id),
        /already associated/,
        409
      );
    });

    it('should reject association with unknown project or board', async () => {
      const board = await createBoard(SIMPLE_BOARD);
      await expectBoardError(associateBoardWithProject(999, board.id), /not found/, 404);
      const { project } = await createTestProjectWithBoard('Project One');
      await expectBoardError(associateBoardWithProject(project.id, 999), /not found/, 404);
    });

    it('should dissociate a board without cards in the project', async () => {
      const { project } = await createTestProjectWithBoard('Project One');
      const board = await createBoard(SIMPLE_BOARD);
      await associateBoardWithProject(project.id, board.id);

      await dissociateBoardFromProject(project.id, board.id);
      expect((await listProjectBoards(project.id)).map((b) => b.id)).not.toContain(board.id);
    });

    it('should reject dissociating a board with cards in the project', async () => {
      const { project, board } = await createTestProjectWithBoard('Project One');
      await createCard(project.id, board.id, 'Card', 'Desc');

      await expectBoardError(
        dissociateBoardFromProject(project.id, board.id),
        /cannot be removed from project/,
        409
      );
    });

    it('should dissociate a board that has cards in another project', async () => {
      const one = await createTestProjectWithBoard('Project One');
      const two = await createTestProjectWithBoard('Project Two');
      await associateBoardWithProject(two.project.id, one.board.id);
      // Cards exist only no par One x board
      await createCard(one.project.id, one.board.id, 'Card', 'Desc');

      // Dissociating from Two is allowed (no cards in Two x board)
      await dissociateBoardFromProject(two.project.id, one.board.id);
      // Deleting is still blocked (cards exist in One)
      await expectBoardError(deleteBoard(one.board.id), /cannot be deleted/, 409);
    });

    it('should reject dissociating a non-associated board', async () => {
      const { project } = await createTestProjectWithBoard('Project One');
      const board = await createBoard(SIMPLE_BOARD);
      await expectBoardError(
        dissociateBoardFromProject(project.id, board.id),
        /not associated/,
        404
      );
    });

    it('should reject listing boards of unknown project', async () => {
      await expectBoardError(listProjectBoards(999), /not found/, 404);
    });
  });

  describe('status transition validation', () => {
    it('should validate transitions via the board definition', async () => {
      const { board } = await createTestProjectWithBoard('Project One');

      await validateStatusTransition(board.id, 'todo', 'in_progress');
      await validateStatusTransition(board.id, 'done', 'todo');
      await expectBoardError(
        validateStatusTransition(board.id, 'todo', 'unknown'),
        /Invalid status 'unknown'/,
        400
      );
    });

    it('should allow same-status (no-op) and creating cards', async () => {
      const { board } = await createTestProjectWithBoard('Project One');
      await validateStatusTransition(board.id, 'todo', 'todo');
      await validateStatusTransition(board.id, 'creating', 'done');
    });

    it('should get the initial status by position', async () => {
      const board = await createBoard({
        title: 'Ordered',
        statuses: [
          { slug: 'zzz', label: 'Last', position: 2 },
          { slug: 'first', label: 'First', position: 0 },
        ],
        transitions: [],
      });
      expect(getInitialStatus(board.statuses).slug).toBe('first');
    });
  });
});
