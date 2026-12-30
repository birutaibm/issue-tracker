import { describe, it, expect, beforeEach, afterEach, afterAll, jest } from '@jest/globals';
import {
  cleanupOrphanCards,
  startOrphanCardCleanup,
  stopOrphanCardCleanup,
} from './orphanCardCleanup.js';
import { createProject } from './projectService.js';
import { setupTestEnvironment, teardownTestEnvironment } from '../__tests__/test-utils.js';
import {
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
  getTestKnex,
  createTestBoard,
} from '../__tests__/test-db.js';

describe('Orphan Card Cleanup', () => {
  let projectId: number;

  beforeEach(async () => {
    await setupTestEnvironment();
    await setupTestDatabase();
    const project = await createProject('Test Project');
    projectId = project.id;
  });

  afterEach(async () => {
    stopOrphanCardCleanup();
    await truncateTestTables();
  });

  afterAll(async () => {
    await teardownTestDatabase();
    await teardownTestEnvironment();
  });

  // Insert a preliminary 'creating' card with a controlled created_at timestamp.
  const insertCreatingCard = async (createdAt: string, title: string | null = null) => {
    const knex = await getTestKnex();
    const [card] = await knex('cards')
      .insert({
        title,
        path: 'projects/test-project/cards/temp-card.md',
        status: 'creating',
        project_id: projectId,
        created_at: createdAt,
        updated_at: createdAt,
      })
      .returning('*');
    return card;
  };

  const toDbDateTime = (date: Date): string => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return (
      `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
      `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`
    );
  };

  describe('cleanupOrphanCards', () => {
    it('should remove creating cards older than the configured max age', async () => {
      const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000); // 25 hours ago (> 24h default)
      await insertCreatingCard(toDbDateTime(oldDate), null);

      const recentDate = new Date(Date.now() - 1 * 60 * 60 * 1000); // 1 hour ago
      await insertCreatingCard(toDbDateTime(recentDate), null);

      const removed = await cleanupOrphanCards();
      expect(removed).toBe(1);

      const knex = await getTestKnex();
      const remaining = await knex('cards').where({ status: 'creating' });
      expect(remaining).toHaveLength(1);
      expect(remaining[0].title).toBeNull();
      expect(remaining[0].path).toBeDefined();
    });

    it('should not remove non-creating cards even if old', async () => {
      const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000);
      const knex = await getTestKnex();
      await knex('cards').insert({
        title: 'Old Todo Card',
        path: 'projects/test-project/cards/old-todo.md',
        status: 'todo',
        project_id: projectId,
        board_id: await createTestBoard(),
        created_at: toDbDateTime(oldDate),
        updated_at: toDbDateTime(oldDate),
      });

      const removed = await cleanupOrphanCards();
      expect(removed).toBe(0);

      const cards = await knex('cards').where({ status: 'todo' });
      expect(cards).toHaveLength(1);
    });

    it('should remove the card record for orphan creating cards (no file to delete)', async () => {
      const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000);
      await insertCreatingCard(toDbDateTime(oldDate), null);

      await cleanupOrphanCards();

      const knex = await getTestKnex();
      const cards = await knex('cards').where({ status: 'creating' });
      expect(cards).toHaveLength(0);
    });

    it('should return 0 when there are no orphan cards', async () => {
      const removed = await cleanupOrphanCards();
      expect(removed).toBe(0);
    });
  });

  describe('startOrphanCardCleanup', () => {
    it('should set up a periodic interval that is unrefed', () => {
      const fakeUnref = jest.fn();
      const fakeHandle = { unref: fakeUnref, ref: jest.fn() };
      const setIntervalSpy = jest
        .spyOn(globalThis, 'setInterval')
        .mockImplementation(() => fakeHandle as unknown as NodeJS.Timeout);

      startOrphanCardCleanup();

      expect(setIntervalSpy).toHaveBeenCalled();
      expect(fakeUnref).toHaveBeenCalled();

      setIntervalSpy.mockRestore();
      stopOrphanCardCleanup();
    });
  });
});
