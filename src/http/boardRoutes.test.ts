import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { createExpressApp } from './index.js';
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
import { createCard } from '../services/cardService.js';
import { createBoard, associateBoardWithProject } from '../services/boardService.js';
import type { BoardWithDefinition } from '../shared/types.js';

interface JsonError {
  error?: string;
}

const errorOf = async (response: Response): Promise<string> =>
  ((await response.json()) as JsonError).error ?? '';

describe('Board HTTP routes', () => {
  let server: Server | undefined;
  let baseUrl: string;
  let projectId: number;
  let boardId: number;

  beforeAll(async () => {
    await setupTestEnvironment();
    await setupTestDatabase();

    const app = createExpressApp();

    server = app.listen(0);
    await new Promise<void>((resolve) => {
      server?.once('listening', resolve);
    });

    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  beforeEach(async () => {
    await truncateTestTables();
    const { project, board } = await createTestProjectWithBoard('Test Project');
    projectId = project.id;
    boardId = board.id;
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server?.close((error) => (error ? reject(error) : resolve()));
      });
    }
    await teardownTestDatabase();
    await teardownTestEnvironment();
  });

  const postBoard = (body: Record<string, unknown>) =>
    fetch(`${baseUrl}/api/boards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  const patchBoard = (id: number, body: Record<string, unknown>) =>
    fetch(`${baseUrl}/api/boards/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  describe('POST /api/boards', () => {
    it('creates a board with statuses and transitions', async () => {
      const response = await postBoard({
        title: 'Kanban',
        statuses: [
          { slug: 'backlog', label: 'Backlog', color: '#999999' },
          { slug: 'dev', label: 'Development' },
          { slug: 'done', label: 'Done' },
        ],
        transitions: [
          { from_slug: 'backlog', to_slug: 'dev' },
          { from_slug: 'dev', to_slug: 'done' },
        ],
      });
      expect(response.status).toBe(201);

      const board = (await response.json()) as BoardWithDefinition;
      expect(board.title).toBe('Kanban');
      expect(board.statuses.map((s) => s.slug)).toEqual(['backlog', 'dev', 'done']);
      expect(board.transitions).toHaveLength(2);
    });

    it('returns 400 when title is missing', async () => {
      const response = await postBoard({ statuses: [{ slug: 'a', label: 'A' }] });
      expect(response.status).toBe(400);
      expect(await errorOf(response)).toBe('Title is required');
    });

    it('returns 400 when statuses are missing', async () => {
      const response = await postBoard({ title: 'Kanban' });
      expect(response.status).toBe(400);
      expect(await errorOf(response)).toBe('statuses is required');
    });

    it('maps validation errors to 400', async () => {
      const response = await postBoard({
        title: 'Kanban',
        statuses: [{ slug: 'UPPER', label: 'A' }],
      });
      expect(response.status).toBe(400);
      expect(await errorOf(response)).toMatch(/Invalid status slug/);
    });
  });

  describe('GET /api/boards', () => {
    it('lists all boards with definitions', async () => {
      const response = await fetch(`${baseUrl}/api/boards`);
      expect(response.status).toBe(200);
      const boards = (await response.json()) as BoardWithDefinition[];
      expect(boards.length).toBeGreaterThan(0);
      expect(boards[0].statuses.length).toBeGreaterThan(0);
      expect(boards[0].transitions.length).toBeGreaterThan(0);
    });
  });

  describe('GET /api/boards/:id', () => {
    it('returns a board by id', async () => {
      const response = await fetch(`${baseUrl}/api/boards/${boardId}`);
      expect(response.status).toBe(200);
      const board = (await response.json()) as BoardWithDefinition;
      expect(board.id).toBe(boardId);
      expect(board.statuses.map((s) => s.slug)).toEqual(['todo', 'in_progress', 'done']);
    });

    it('returns 404 for unknown board', async () => {
      const response = await fetch(`${baseUrl}/api/boards/999`);
      expect(response.status).toBe(404);
      expect(await errorOf(response)).toMatch(/not found/);
    });
  });

  describe('PATCH /api/boards/:id', () => {
    it('updates title and definition', async () => {
      const response = await patchBoard(boardId, { title: 'Renamed' });
      expect(response.status).toBe(200);
      const board = (await response.json()) as BoardWithDefinition;
      expect(board.title).toBe('Renamed');
      expect(board.statuses).toHaveLength(3);
    });

    it('replaces statuses and transitions', async () => {
      const response = await patchBoard(boardId, {
        statuses: [
          { slug: 'open', label: 'Open' },
          { slug: 'closed', label: 'Closed' },
        ],
        transitions: [{ from_slug: 'open', to_slug: 'closed' }],
      });
      expect(response.status).toBe(200);
      const board = (await response.json()) as BoardWithDefinition;
      expect(board.statuses.map((s) => s.slug)).toEqual(['open', 'closed']);
      expect(board.transitions).toHaveLength(1);
    });

    it('returns 409 removing a status in use by cards', async () => {
      await createCard(projectId, boardId, 'Card', 'Desc');
      const board = (await (
        await fetch(`${baseUrl}/api/boards/${boardId}`)
      ).json()) as BoardWithDefinition;

      const response = await patchBoard(boardId, {
        statuses: board.statuses
          .filter((s) => s.slug !== 'todo')
          .map((s) => ({ id: s.id, slug: s.slug, label: s.label })),
        transitions: [],
      });
      expect(response.status).toBe(409);
      expect(await errorOf(response)).toMatch(/'todo' cannot be removed/);
    });

    it('returns 400 with no fields', async () => {
      const response = await patchBoard(boardId, {});
      expect(response.status).toBe(400);
    });

    it('returns 404 for unknown board', async () => {
      const response = await patchBoard(999, { title: 'X' });
      expect(response.status).toBe(404);
    });
  });

  describe('DELETE /api/boards/:id', () => {
    it('deletes a board without cards', async () => {
      const board = await createBoard({
        title: 'Empty',
        statuses: [{ slug: 'todo', label: 'Todo' }],
        transitions: [],
      });
      const response = await fetch(`${baseUrl}/api/boards/${board.id}`, { method: 'DELETE' });
      expect(response.status).toBe(204);
    });

    it('returns 409 for a board with cards', async () => {
      await createCard(projectId, boardId, 'Card', 'Desc');
      const response = await fetch(`${baseUrl}/api/boards/${boardId}`, { method: 'DELETE' });
      expect(response.status).toBe(409);
      expect(await errorOf(response)).toMatch(/cannot be deleted/);
    });

    it('returns 404 for unknown board', async () => {
      const response = await fetch(`${baseUrl}/api/boards/999`, { method: 'DELETE' });
      expect(response.status).toBe(404);
    });
  });

  describe('project board association', () => {
    it('lists the boards of a project', async () => {
      const response = await fetch(`${baseUrl}/api/projects/${projectId}/boards`);
      expect(response.status).toBe(200);
      const boards = (await response.json()) as BoardWithDefinition[];
      expect(boards.map((b) => b.id)).toEqual([boardId]);
    });

    it('associates a board with a project', async () => {
      const board = await createBoard({
        title: 'Extra Board',
        statuses: [{ slug: 'new', label: 'New' }],
        transitions: [],
      });
      const response = await fetch(`${baseUrl}/api/projects/${projectId}/boards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ board_id: board.id }),
      });
      expect(response.status).toBe(201);
      const returned = (await response.json()) as BoardWithDefinition;
      expect(returned.id).toBe(board.id);

      const list = (await (
        await fetch(`${baseUrl}/api/projects/${projectId}/boards`)
      ).json()) as BoardWithDefinition[];
      expect(list.map((b) => b.id)).toEqual([boardId, board.id]);
    });

    it('rejects a duplicate association', async () => {
      const response = await fetch(`${baseUrl}/api/projects/${projectId}/boards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ board_id: boardId }),
      });
      expect(response.status).toBe(409);
    });

    it('rejects associating an unknown board', async () => {
      const response = await fetch(`${baseUrl}/api/projects/${projectId}/boards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ board_id: 999 }),
      });
      expect(response.status).toBe(404);
    });

    it('dissociates a board from a project', async () => {
      const board = await createBoard({
        title: 'To Remove',
        statuses: [{ slug: 'new', label: 'New' }],
        transitions: [],
      });
      await associateBoardWithProject(projectId, board.id);

      const response = await fetch(`${baseUrl}/api/projects/${projectId}/boards/${board.id}`, {
        method: 'DELETE',
      });
      expect(response.status).toBe(204);
    });

    it('rejects dissociating a board with cards in the project', async () => {
      await createCard(projectId, boardId, 'Card', 'Desc');
      const response = await fetch(`${baseUrl}/api/projects/${projectId}/boards/${boardId}`, {
        method: 'DELETE',
      });
      expect(response.status).toBe(409);
    });

    it('returns 404 for an unknown project', async () => {
      const response = await fetch(`${baseUrl}/api/projects/999/boards`);
      expect(response.status).toBe(404);
    });
  });

  describe('card creation through the project cards route', () => {
    const postCard = (body: Record<string, unknown>) =>
      fetch(`${baseUrl}/api/projects/${projectId}/cards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

    it('creates a card in a board of the project', async () => {
      const response = await postCard({
        board_id: boardId,
        title: 'Via HTTP',
        description: 'Description',
      });
      expect(response.status).toBe(201);
      const card = (await response.json()) as { board_id: number; status: string };
      expect(card.board_id).toBe(boardId);
      expect(card.status).toBe('todo');
    });

    it('creates a preliminary creating card in a board', async () => {
      const response = await postCard({ board_id: boardId, status: 'creating' });
      expect(response.status).toBe(201);
      const card = (await response.json()) as { status: string; board_id: number };
      expect(card.status).toBe('creating');
      expect(card.board_id).toBe(boardId);
    });

    it('rejects a card without board_id', async () => {
      const response = await postCard({ title: 'No board', description: 'Desc' });
      expect(response.status).toBe(400);
      expect(await errorOf(response)).toBe('board_id is required');
    });

    it('rejects a board not associated with the project', async () => {
      const orphan = await createBoard({
        title: 'Orphan',
        statuses: [{ slug: 'todo', label: 'Todo' }],
        transitions: [],
      });
      const response = await postCard({
        board_id: orphan.id,
        title: 'Card',
        description: 'Desc',
      });
      expect(response.status).toBe(400);
      expect(await errorOf(response)).toMatch(/is not associated with project/);
    });
  });

  describe('card status update through the cards route', () => {
    it('accepts an allowed transition and rejects a disallowed one', async () => {
      const board = await createBoard({
        title: 'Strict',
        statuses: [
          { slug: 'open', label: 'Open' },
          { slug: 'closed', label: 'Closed' },
        ],
        transitions: [{ from_slug: 'open', to_slug: 'closed' }],
      });
      await associateBoardWithProject(projectId, board.id);

      const cardResponse = await fetch(`${baseUrl}/api/projects/${projectId}/cards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ board_id: board.id, title: 'Card', description: 'Desc' }),
      });
      const card = (await cardResponse.json()) as { id: number };

      const ok = await fetch(`${baseUrl}/api/cards/${card.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'closed' }),
      });
      expect(ok.status).toBe(200);
      expect(((await ok.json()) as { status: string }).status).toBe('closed');

      // closed -> open não é permitido
      const rejected = await fetch(`${baseUrl}/api/cards/${card.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'open' }),
      });
      expect(rejected.status).toBe(400);
      expect(await errorOf(rejected)).toMatch(/is not allowed on board/);
    });
  });
});
