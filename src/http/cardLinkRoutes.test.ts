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
import type { CardLinks } from '../shared/types.js';

describe('Card link HTTP routes', () => {
  let server: Server | undefined;
  let baseUrl: string;
  let projectId: number;
  let boardId: number;
  let cardAId: number;
  let cardBId: number;
  let cardCId: number;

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
    const cardA = await createCard(projectId, boardId, 'Card A', 'Description A');
    const cardB = await createCard(projectId, boardId, 'Card B', 'Description B');
    const cardC = await createCard(projectId, boardId, 'Card C', 'Description C');
    cardAId = cardA.id;
    cardBId = cardB.id;
    cardCId = cardC.id;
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

  const postLink = (cardId: number, body: Record<string, unknown>) =>
    fetch(`${baseUrl}/api/cards/${cardId}/links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  const getLinks = (cardId: number) => fetch(`${baseUrl}/api/cards/${cardId}/links`);

  const deleteLink = (cardId: number, linkId: number) =>
    fetch(`${baseUrl}/api/cards/${cardId}/links/${linkId}`, { method: 'DELETE' });

  it('POST /api/cards/:id/links creates a child_of link', async () => {
    const response = await postLink(cardBId, { type: 'child_of', target_card_id: cardAId });
    expect(response.status).toBe(201);

    const links = (await response.json()) as CardLinks;
    expect(links.parent).not.toBeNull();
    expect(links.parent?.card.id).toBe(cardAId);
    expect(links.parent?.card.title).toBe('Card A');
    expect(links.parent?.card.status).toBe('todo');
  });

  it('POST /api/cards/:id/links creates blocks, blocked_by and related links', async () => {
    const blocks = (await (
      await postLink(cardAId, { type: 'blocks', target_card_id: cardBId })
    ).json()) as CardLinks;
    expect(blocks.blocks).toHaveLength(1);
    expect(blocks.blocks[0].card.id).toBe(cardBId);

    const blockedBy = (await (
      await postLink(cardCId, { type: 'blocked_by', target_card_id: cardAId })
    ).json()) as CardLinks;
    expect(blockedBy.blocked_by).toHaveLength(1);
    expect(blockedBy.blocked_by[0].card.id).toBe(cardAId);

    const related = (await (
      await postLink(cardAId, { type: 'related', target_card_id: cardCId })
    ).json()) as CardLinks;
    expect(related.related).toHaveLength(1);
    expect(related.related[0].card.id).toBe(cardCId);
  });

  it('GET /api/cards/:id/links returns grouped links', async () => {
    await postLink(cardBId, { type: 'child_of', target_card_id: cardAId });
    await postLink(cardAId, { type: 'blocks', target_card_id: cardCId });

    const response = await getLinks(cardAId);
    expect(response.status).toBe(200);

    const links = (await response.json()) as CardLinks;
    expect(links.children).toHaveLength(1);
    expect(links.blocks).toHaveLength(1);
    expect(links.blocked_by).toEqual([]);
    expect(links.related).toEqual([]);
    expect(links.parent).toBeNull();
  });

  it('GET /api/cards/:id/links returns 404 for unknown card', async () => {
    const response = await getLinks(999);
    expect(response.status).toBe(404);
    const body = (await response.json()) as { error: string };
    expect(body.error).toBe('Card not found');
  });

  it('DELETE /api/cards/:id/links/:linkId removes the link', async () => {
    const created = (await (
      await postLink(cardAId, { type: 'blocks', target_card_id: cardBId })
    ).json()) as CardLinks;
    const linkId = created.blocks[0].link_id;

    const response = await deleteLink(cardAId, linkId);
    expect(response.status).toBe(204);

    const links = (await (await getLinks(cardAId)).json()) as CardLinks;
    expect(links.blocks).toEqual([]);
  });

  it('DELETE /api/cards/:id/links/:linkId returns 404 for a link of another card', async () => {
    const created = (await (
      await postLink(cardAId, { type: 'blocks', target_card_id: cardBId })
    ).json()) as CardLinks;
    const linkId = created.blocks[0].link_id;

    const response = await deleteLink(cardCId, linkId);
    expect(response.status).toBe(404);
  });

  it('DELETE /api/cards/:id/links/:linkId returns 404 for unknown link', async () => {
    const response = await deleteLink(cardAId, 999);
    expect(response.status).toBe(404);
  });

  it('POST rejects an invalid link type', async () => {
    const response = await postLink(cardAId, { type: 'parent_of', target_card_id: cardBId });
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string };
    expect(body.error).toBe('Invalid link type. Use one of: child_of, blocks, blocked_by, related');
  });

  it('POST rejects missing fields', async () => {
    const response = await postLink(cardAId, { type: 'related' });
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string };
    expect(body.error).toBe('type and target_card_id are required');
  });

  it('POST rejects a non-integer target_card_id', async () => {
    const response = await postLink(cardAId, { type: 'related', target_card_id: 'abc' });
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string };
    expect(body.error).toBe('target_card_id must be a valid card id');
  });

  it('POST rejects a self link', async () => {
    const response = await postLink(cardAId, { type: 'related', target_card_id: cardAId });
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string };
    expect(body.error).toBe('A card cannot be linked to itself');
  });

  it('POST rejects a duplicate link', async () => {
    await postLink(cardAId, { type: 'blocks', target_card_id: cardBId });
    const response = await postLink(cardAId, { type: 'blocks', target_card_id: cardBId });
    expect(response.status).toBe(400);
  });

  it('POST rejects a hierarchy cycle', async () => {
    await postLink(cardBId, { type: 'child_of', target_card_id: cardAId });
    const response = await postLink(cardAId, { type: 'child_of', target_card_id: cardBId });
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string };
    expect(body.error).toBe('This link would create a cycle in the card hierarchy');
  });

  it('POST rejects a blocks cycle', async () => {
    await postLink(cardAId, { type: 'blocks', target_card_id: cardBId });
    const response = await postLink(cardBId, { type: 'blocks', target_card_id: cardAId });
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string };
    expect(body.error).toBe('This link would create a cycle of blocked cards');
  });

  it('POST rejects links between different projects', async () => {
    const other = await createTestProjectWithBoard('Other Project');
    const otherCard = await createCard(
      other.project.id,
      other.board.id,
      'Other Card',
      'Other description'
    );

    const response = await postLink(cardAId, { type: 'related', target_card_id: otherCard.id });
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string };
    expect(body.error).toBe('Cards must belong to the same project to be linked');
  });

  it('POST returns 404 when the source card does not exist', async () => {
    const response = await postLink(999, { type: 'related', target_card_id: cardBId });
    expect(response.status).toBe(404);
  });

  it('POST returns 404 when the target card does not exist', async () => {
    const response = await postLink(cardAId, { type: 'related', target_card_id: 999 });
    expect(response.status).toBe(404);
  });

  it('GET /api/cards/:id includes links in the card response', async () => {
    await postLink(cardBId, { type: 'child_of', target_card_id: cardAId });

    const response = await fetch(`${baseUrl}/api/cards/${cardAId}`);
    expect(response.status).toBe(200);

    const card = (await response.json()) as { links: CardLinks };
    expect(card.links.children).toHaveLength(1);
    expect(card.links.children[0].card.id).toBe(cardBId);
  });
});
