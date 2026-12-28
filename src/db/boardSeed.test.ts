import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { setupTestEnvironment, teardownTestEnvironment } from '../__tests__/test-utils.js';
import { setupTestDatabase, teardownTestDatabase } from '../__tests__/test-db.js';
import { listBoards } from '../services/boardService.js';
import { listProjectIdsByBoardId } from '../db/models/board.js';

/**
 * A migration de boards deve semear um board 'Main' com os statuses clássicos
 * (todo/in_progress/done), transições livres entre eles e associado aos
 * projetos existentes — garantindo compatibilidade com dados pré-boards.
 */
describe('Boards migration seed', () => {
  beforeAll(async () => {
    await setupTestEnvironment();
    // Roda as migrations do zero (drop + migrate) — o seed roda aqui.
    await setupTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
    await teardownTestEnvironment();
  });

  it('seeds the Main board with the classic statuses and free transitions', async () => {
    const boards = await listBoards();
    expect(boards).toHaveLength(1);

    const main = boards[0];
    expect(main.title).toBe('Main');
    expect(main.statuses.map((s) => s.slug)).toEqual(['todo', 'in_progress', 'done']);
    expect(main.statuses.map((s) => s.label)).toEqual(['Todo', 'In Progress', 'Done']);
    expect(main.statuses.map((s) => s.color)).toEqual(['#ff9800', '#2196f3', '#4caf50']);

    // Transições livres: todos os 6 pares ordenados entre os 3 statuses
    expect(main.transitions).toHaveLength(6);
    const pairs = main.transitions.map((t) => {
      const from = main.statuses.find((s) => s.id === t.from_status_id)?.slug;
      const to = main.statuses.find((s) => s.id === t.to_status_id)?.slug;
      return `${from}->${to}`;
    });
    expect(pairs.sort()).toEqual([
      'done->in_progress',
      'done->todo',
      'in_progress->done',
      'in_progress->todo',
      'todo->done',
      'todo->in_progress',
    ]);

    // Sem projetos existentes, o board default não fica associado a nada
    expect(await listProjectIdsByBoardId(main.id)).toEqual([]);
  });
});
