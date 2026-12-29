import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { setupTestEnvironment, teardownTestEnvironment } from '../__tests__/test-utils.js';
import { setupTestDatabase, teardownTestDatabase } from '../__tests__/test-db.js';
import { listBoards } from '../services/boardService.js';
import { listProjectIdsByBoardId } from '../db/models/board.js';
import { getKnex } from '../db/client.js';

/**
 * A migration de boards deve semear um board 'Main' com os statuses clássicos
 * (todo/in_progress/done), transições livres entre eles e associado aos
 * projetos existentes — garantindo compatibilidade com dados pré-boards.
 * A coluna cards.board_id entra como NOT NULL com o board Main como default
 * (o default faz o backfill dos cards existentes).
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

  async function getMainBoard() {
    const boards = await listBoards();
    expect(boards).toHaveLength(1);
    return boards[0];
  }

  it('seeds the Main board with the classic statuses and free transitions', async () => {
    const main = await getMainBoard();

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

  it('adds cards.board_id as NOT NULL with the Main board as default', async () => {
    const main = await getMainBoard();
    const knex = getKnex();

    const info = await knex.raw('PRAGMA table_info(cards)');
    const boardIdColumn = info.find((column: { name: string }) => column.name === 'board_id');
    expect(boardIdColumn).toBeDefined();
    expect(boardIdColumn.notnull).toBe(1);
    // O SQLite reporta o default com aspas (ex.: "'1'")
    expect(String(boardIdColumn.dflt_value).replace(/'/g, '')).toBe(String(main.id));

    // Sem FK declarada: o SQLite rejeita ADD COLUMN com REFERENCES e default
    // não-nulo (e o rebuild do alterTable é inseguro com dados reais — ver
    // comentário na migration). A integridade é garantida pelos services.
    const fk = await knex.raw('PRAGMA foreign_key_list(cards)');
    const boardFk = fk.find((column: { table: string; from: string }) => column.table === 'boards');
    expect(boardFk).toBeUndefined();
  });
});
