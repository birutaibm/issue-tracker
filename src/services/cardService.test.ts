import { describe, it, expect, beforeEach, afterEach, afterAll } from '@jest/globals';
import {
  listCards,
  createCard,
  getCardById,
  getCardByPath,
  getCardWithContent,
  updateCard,
  deleteCard,
} from '../services/cardService.js';
import { createBoard, associateBoardWithProject, BoardError } from '../services/boardService.js';
import { createComment } from '../services/commentService.js';
import { mountCommentPath, readCommentFile } from '../services/FileSystem.js';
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

describe('Card Service', () => {
  let projectId: number;
  let boardId: number;

  beforeEach(async () => {
    await setupTestEnvironment();
    await setupTestDatabase();
    const { project, board } = await createTestProjectWithBoard('Test Project');
    projectId = project.id;
    boardId = board.id;
  });

  afterEach(async () => {
    await truncateTestTables();
  });

  afterAll(async () => {
    await teardownTestDatabase();
    await teardownTestEnvironment();
  });

  describe('listCards', () => {
    it('should return empty array when no cards exist', async () => {
      const cards = await listCards(projectId);
      expect(cards).toEqual([]);
    });

    it('should return cards ordered by created_at desc', async () => {
      await createCard(projectId, boardId, 'First Card', 'Desc 1');
      await new Promise((r) => setTimeout(r, 1100));
      await createCard(projectId, boardId, 'Second Card', 'Desc 2');
      await new Promise((r) => setTimeout(r, 1100));
      await createCard(projectId, boardId, 'Third Card', 'Desc 3');

      const cards = await listCards(projectId);
      expect(cards).toHaveLength(3);
      expect(cards[0].title).toBe('Third Card');
      expect(cards[1].title).toBe('Second Card');
      expect(cards[2].title).toBe('First Card');
    });

    it('should only return cards for the specified project', async () => {
      const other = await createTestProjectWithBoard('Other Project');
      await createCard(projectId, boardId, 'Project 1 Card', 'Desc');
      await createCard(other.project.id, other.board.id, 'Project 2 Card', 'Desc');

      const cards = await listCards(projectId);
      expect(cards).toHaveLength(1);
      expect(cards[0].title).toBe('Project 1 Card');
    });

    it('should not return cards with status creating', async () => {
      await createCard(projectId, boardId, 'Visible Card', 'Desc');
      // Create a preliminary 'creating' card directly with a null title
      const knex = (await import('../db/client.js')).getKnex();
      await knex('cards').insert({
        title: null,
        path: 'projects/test-project/cards/temp-card.md',
        status: 'creating',
        project_id: projectId,
        board_id: boardId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      const cards = await listCards(projectId);
      expect(cards).toHaveLength(1);
      expect(cards[0].title).toBe('Visible Card');
    });
  });

  describe('createCard', () => {
    it('should create a new card with the board initial status', async () => {
      const card = await createCard(projectId, boardId, 'Test Card', 'Description');
      expect(card).toMatchObject({
        title: 'Test Card',
        status: 'todo',
        project_id: projectId,
        board_id: boardId,
      });
      expect(card.id).toBeDefined();
      expect(card.path).toContain('test-card');
    });

    it('should accept an initial status defined on the board', async () => {
      const card = await createCard(projectId, boardId, 'Test Card', 'Description', 'done');
      expect(card.status).toBe('done');
    });

    it('should reject a status that is not defined on the board', async () => {
      const promise = createCard(projectId, boardId, 'Test Card', 'Description', 'unknown');
      await expect(promise).rejects.toThrow(BoardError);
      await expect(promise).rejects.toThrow(/Invalid status 'unknown' for board/);
    });

    it('should reject a board that is not associated with the project', async () => {
      const other = await createTestProjectWithBoard('Unrelated Project');
      await expect(
        createCard(projectId, other.board.id, 'Test Card', 'Description')
      ).rejects.toThrow(/is not associated with project/);
    });

    it('should reject a non-existent board', async () => {
      await expect(createCard(projectId, 999, 'Test Card', 'Description')).rejects.toThrow(
        'Board with id 999 not found'
      );
    });

    it('should generate unique slugs for duplicate titles', async () => {
      await createCard(projectId, boardId, 'Test Card', 'Desc 1');
      const card2 = await createCard(projectId, boardId, 'Test Card', 'Desc 2');
      const card3 = await createCard(projectId, boardId, 'Test Card', 'Desc 3');

      expect(card2.path).toContain('test-card-1');
      expect(card3.path).toContain('test-card-2');
    });

    it('should throw error for non-existent project', async () => {
      await expect(createCard(999, boardId, 'Test Card', 'Desc')).rejects.toThrow(
        'Project with id 999 not found'
      );
    });

    it('should create a preliminary creating card with null title and no file', async () => {
      const card = await createCard(projectId, boardId, null, '', 'creating');

      expect(card).toMatchObject({
        title: null,
        status: 'creating',
        project_id: projectId,
        board_id: boardId,
      });
      expect(card.id).toBeDefined();
      // path is NOT NULL in the database — a temporary placeholder is used
      expect(card.path).toBeDefined();
      expect(card.path).not.toBeNull();

      // Confirm the DB record really stores null title and a non-null path
      const knex = (await import('../db/client.js')).getKnex();
      const stored = await knex('cards').where({ id: card.id }).first();
      expect(stored.title).toBeNull();
      expect(stored.path).toBeDefined();
      expect(stored.path).not.toBeNull();
      expect(stored.status).toBe('creating');
    });
  });

  describe('getCardById', () => {
    it('should return card by id', async () => {
      const created = await createCard(projectId, boardId, 'Test Card', 'Description');
      const card = await getCardById(created.id);

      expect(card).not.toBeNull();
      expect(card?.id).toBe(created.id);
      expect(card?.title).toBe('Test Card');
    });

    it('should return null for non-existent id', async () => {
      const card = await getCardById(999);
      expect(card).toBeNull();
    });
  });

  describe('getCardByPath', () => {
    it('should return card by path', async () => {
      const created = await createCard(projectId, boardId, 'Test Card', 'Description');
      const card = await getCardByPath(created.path);

      expect(card).not.toBeNull();
      expect(card?.id).toBe(created.id);
    });

    it('should return null for non-existent path', async () => {
      const card = await getCardByPath('projects/non-existent/cards/card.md');
      expect(card).toBeNull();
    });
  });

  describe('getCardWithContent', () => {
    it('should return card with markdown content, comments and board', async () => {
      const card = await createCard(
        projectId,
        boardId,
        'Test Card',
        '# Description\n\nContent here'
      );
      const { createComment } = await import('../services/commentService.js');

      await createComment(card.id, 'First comment');
      await createComment(card.id, 'Second comment');

      const cardWithContent = await getCardWithContent(card.id);

      expect(cardWithContent).not.toBeNull();
      expect(cardWithContent?.content).toBe('# Test Card\n\n# Description\n\nContent here');
      expect(cardWithContent?.comments).toHaveLength(2);
      expect(cardWithContent?.project_slug).toBeDefined();
      expect(cardWithContent?.slug).toBeDefined();
      expect(cardWithContent?.board?.id).toBe(boardId);
      expect(cardWithContent?.board?.statuses.map((s) => s.slug)).toEqual([
        'todo',
        'in_progress',
        'done',
      ]);
    });

    it('should return null for non-existent card', async () => {
      const card = await getCardWithContent(999);
      expect(card).toBeNull();
    });
  });

  describe('updateCard', () => {
    it('should update card title', async () => {
      const card = await createCard(projectId, boardId, 'Old Title', 'Description');
      const updated = await updateCard(card.id, { title: 'New Title' });

      expect(updated).not.toBeNull();
      expect(updated?.title).toBe('New Title');
    });

    it('should update card status when the transition is allowed', async () => {
      const card = await createCard(projectId, boardId, 'Test Card', 'Description');
      const updated = await updateCard(card.id, { status: 'in_progress' });

      expect(updated).not.toBeNull();
      expect(updated?.status).toBe('in_progress');
    });

    it('should reject a status change when the transition is not allowed', async () => {
      const strict = await createBoard({
        title: 'Strict Board',
        statuses: [
          { slug: 'backlog', label: 'Backlog' },
          { slug: 'dev', label: 'Dev' },
          { slug: 'qa', label: 'QA' },
        ],
        transitions: [
          { from_slug: 'backlog', to_slug: 'dev' },
          { from_slug: 'dev', to_slug: 'qa' },
        ],
      });
      await associateBoardWithProject(projectId, strict.id);

      const card = await createCard(projectId, strict.id, 'Test Card', 'Description');
      expect(card.status).toBe('backlog');

      await expect(updateCard(card.id, { status: 'qa' })).rejects.toThrow(
        "Transition 'backlog' -> 'qa' is not allowed on board 'Strict Board'"
      );

      const viaDev = await updateCard(card.id, { status: 'dev' });
      expect(viaDev?.status).toBe('dev');
      const thenQa = await updateCard(card.id, { status: 'qa' });
      expect(thenQa?.status).toBe('qa');
    });

    it('should reject a status that is not defined on the board', async () => {
      const card = await createCard(projectId, boardId, 'Test Card', 'Description');
      await expect(updateCard(card.id, { status: 'unknown' })).rejects.toThrow(
        /Invalid status 'unknown' for board/
      );
    });

    it('should allow setting the same status (no transition needed)', async () => {
      const card = await createCard(projectId, boardId, 'Test Card', 'Description');
      const updated = await updateCard(card.id, { status: 'todo' });
      expect(updated?.status).toBe('todo');
    });

    it('should update card content in the markdown file', async () => {
      const card = await createCard(projectId, boardId, 'Test Card', 'Description');
      const updated = await updateCard(card.id, { content: '# Updated\n\nNew content' });

      expect(updated).not.toBeNull();
      expect(updated?.title).toBe('Test Card');

      const cardWithContent = await getCardWithContent(card.id);
      expect(cardWithContent?.content).toBe('# Updated\n\nNew content');
    });

    it('should return null for non-existent card', async () => {
      const updated = await updateCard(999, { title: 'New Title' });
      expect(updated).toBeNull();
    });

    it('should return existing card when no fields provided', async () => {
      const card = await createCard(projectId, boardId, 'Test Card', 'Description');
      const updated = await updateCard(card.id, {});

      expect(updated).not.toBeNull();
      expect(updated?.id).toBe(card.id);
    });

    it('should finalize a creating card with title, content and the board initial status', async () => {
      const card = await createCard(projectId, boardId, null, '', 'creating');
      expect(card.status).toBe('creating');
      expect(card.title).toBeNull();

      const updated = await updateCard(card.id, {
        title: 'Final Title',
        content: '# Final Title\n\nFinal content',
      });

      expect(updated).not.toBeNull();
      expect(updated?.status).toBe('todo');
      expect(updated?.title).toBe('Final Title');
      expect(updated?.path).toBeDefined();
      expect(updated?.path).toContain('final-title');

      // The markdown file should have been written
      const cardWithContent = await getCardWithContent(card.id);
      expect(cardWithContent?.content).toBe('# Final Title\n\nFinal content');
      expect(cardWithContent?.slug).toBe('final-title');
    });

    it('should finalize a creating card with a provided board status', async () => {
      const card = await createCard(projectId, boardId, null, '', 'creating');
      const updated = await updateCard(card.id, {
        title: 'Direct To Done',
        status: 'done',
      });

      expect(updated?.status).toBe('done');
      expect(updated?.title).toBe('Direct To Done');
      expect(updated?.path).toContain('direct-to-done');
    });

    it('should reject finalizing a creating card with a status outside the board', async () => {
      const card = await createCard(projectId, boardId, null, '', 'creating');
      await expect(updateCard(card.id, { title: 'Invalid', status: 'unknown' })).rejects.toThrow(
        /Invalid status 'unknown' for board/
      );
    });

    it('should reject a status change on a creating card without a title', async () => {
      const card = await createCard(projectId, boardId, null, '', 'creating');
      await expect(updateCard(card.id, { status: 'todo' })).rejects.toThrow(
        /must be finalized with a title/
      );
    });
  });

  describe('deleteCard', () => {
    it('should delete card', async () => {
      const card = await createCard(projectId, boardId, 'Test Card', 'Description');
      const deleted = await deleteCard(card.id);
      expect(deleted).toBe(true);

      const found = await getCardById(card.id);
      expect(found).toBeNull();
    });

    it('should delete comments of the card', async () => {
      const card = await createCard(projectId, boardId, 'Test Card', 'Description');
      await createComment(card.id, 'Comment 1');
      await createComment(card.id, 'Comment 2');

      const deleted = await deleteCard(card.id);
      expect(deleted).toBe(true);

      const comments = await (await import('../services/commentService.js')).listComments(card.id);
      expect(comments).toHaveLength(0);
    });

    it('should remove card markdown file and comments directory', async () => {
      const card = await createCard(projectId, boardId, 'Test Card', 'Description');
      await createComment(card.id, 'Comment 1');

      const comment = (
        await (await import('../services/commentService.js')).listComments(card.id)
      )[0];
      const commentPath = mountCommentPath(card, comment);
      await expect(readCommentFile(commentPath)).resolves.toBe('Comment 1');

      await deleteCard(card.id);
      await expect(readCommentFile(commentPath)).rejects.toThrow();
    });

    it('should return false for non-existent card', async () => {
      const deleted = await deleteCard(999);
      expect(deleted).toBe(false);
    });

    it('should delete a preliminary creating card with null title', async () => {
      const card = await createCard(projectId, boardId, null, '', 'creating');
      expect(card.title).toBeNull();
      // path is NOT NULL in the database — a temporary placeholder is used
      expect(card.path).toBeDefined();

      const deleted = await deleteCard(card.id);
      expect(deleted).toBe(true);

      const found = await getCardById(card.id);
      expect(found).toBeNull();
    });
  });
});
