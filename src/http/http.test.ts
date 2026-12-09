import { describe, it, expect, beforeAll, afterAll, beforeEach, jest } from '@jest/globals';
import type { Server, ServerResponse } from 'http';
import type { AddressInfo } from 'net';
import type { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createExpressApp } from './index.js';
import {
  setupTestEnvironment,
  teardownTestEnvironment,
  TEST_BASE_DIR,
} from '../__tests__/test-utils.js';
import {
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
  getTestKnex,
} from '../__tests__/test-db.js';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { getCardAssetsDir } from '../services/FileSystem.js';

interface AttachmentResponse {
  id: number;
  filename: string;
  original_filename: string;
  mime_type: string;
  size: number;
  card_id: number;
  created_at: string;
  updated_at: string;
  download_url?: string;
}

function makeTransport(sessionId: string | undefined) {
  const handleRequest = jest.fn(
    async (_req: unknown, _res: ServerResponse, _parsedBody?: unknown) => {
      // No-op: this should NOT be invoked for a re-initialization request.
    }
  );
  const transport = {
    sessionId,
    handleRequest,
    onerror: undefined as unknown as ((error: Error) => void) | undefined,
  } as unknown as StreamableHTTPServerTransport;
  return { transport, handleRequest };
}

describe('HTTP error handling', () => {
  let server: Server | undefined;
  let baseUrl: string;

  beforeAll(async () => {
    await setupTestEnvironment();
    await setupTestDatabase();

    const transport = {} as unknown as StreamableHTTPServerTransport;
    const app = createExpressApp(transport);

    server = app.listen(0);
    await new Promise<void>((resolve) => {
      server?.once('listening', resolve);
    });

    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  beforeEach(async () => {
    await truncateTestTables();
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

  it('returns 404 without crashing when a project does not exist', async () => {
    const response = await fetch(`${baseUrl}/api/projects/999/cards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Card', description: 'Description' }),
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: 'Project with id 999 not found',
    });

    // The process must remain alive and able to serve subsequent requests.
    const health = await fetch(`${baseUrl}/mcp/health`);
    expect(health.status).toBe(200);
  });

  it('returns 404 without crashing when a card does not exist', async () => {
    const response = await fetch(`${baseUrl}/api/cards/999/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Comment' }),
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: 'Card with id 999 not found',
    });

    const health = await fetch(`${baseUrl}/mcp/health`);
    expect(health.status).toBe(200);
  });
});

describe('MCP re-initialization', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const { transport } = makeTransport('existing-session-id');
    const app = createExpressApp(transport);
    server = app.listen(0);
    await new Promise<void>((resolve) => {
      server.once('listening', () => resolve());
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it('returns 200 and resumes the existing session instead of "Server already initialized"', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 0,
        method: 'initialize',
        params: {
          protocolVersion: '2025-11-25',
          capabilities: {},
          clientInfo: { name: 'test', version: '1.0.0' },
        },
      }),
    });

    expect(response.status).toBe(200);

    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      jsonrpc: '2.0',
      id: 0,
      result: {
        protocolVersion: '2025-11-25',
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: 'issue-tracker-mcp', version: '1.0.0' },
      },
    });

    // Session cookie must be set so the client can resume the session.
    const setCookie = response.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('mcp-session-id=existing-session-id');
    expect(setCookie).toContain('Path=/mcp');
  });
});

describe('Attachment routes', () => {
  let server: Server | undefined;
  let baseUrl: string;
  let cardId: number;
  let attachmentId: number;

  beforeAll(async () => {
    await setupTestEnvironment();
    await setupTestDatabase();

    const transport = {} as unknown as StreamableHTTPServerTransport;
    const app = createExpressApp(transport);

    server = app.listen(0);
    await new Promise<void>((resolve) => {
      server?.once('listening', resolve);
    });

    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  beforeEach(async () => {
    await truncateTestTables();

    const knex = await getTestKnex();
    const [project] = await knex('projects')
      .insert({ title: 'Test Project', path: 'projects/test-project' })
      .returning('*');
    const [card] = await knex('cards')
      .insert({
        title: 'Test Card',
        path: 'projects/test-project/cards/test-card.md',
        status: 'todo',
        project_id: project.id,
      })
      .returning('*');
    cardId = card.id;

    // Create a physical attachment file and its DB record
    const assetsDir = getCardAssetsDir(card.path);
    const fullDir = join(TEST_BASE_DIR, assetsDir);
    await mkdir(fullDir, { recursive: true });
    await writeFile(join(fullDir, 'list.txt'), 'list content');
    const [attachment] = await knex('attachments')
      .insert({
        card_id: card.id,
        filename: 'list.txt',
        original_filename: 'list.txt',
        mime_type: 'text/plain',
        size: 12,
      })
      .returning('*');
    attachmentId = attachment.id;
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

  it('uploads a file and returns 201 with metadata', async () => {
    const formData = new FormData();
    formData.append('file', new Blob(['hello world'], { type: 'text/plain' }), 'note.txt');

    const response = await fetch(`${baseUrl}/api/cards/${cardId}/attachments`, {
      method: 'POST',
      body: formData,
    });

    expect(response.status).toBe(201);
    const body = (await response.json()) as AttachmentResponse;
    expect(body).toMatchObject({
      filename: 'note.txt',
      original_filename: 'note.txt',
      mime_type: 'text/plain',
      size: 11,
      card_id: cardId,
    });
    expect(body.download_url).toBe(`/api/cards/${cardId}/attachments/${body.id}`);
  });

  it('rejects non-allowed file types with 400', async () => {
    const formData = new FormData();
    formData.append('file', new Blob(['#!/bin/sh']), 'script.sh');

    const response = await fetch(`${baseUrl}/api/cards/${cardId}/attachments`, {
      method: 'POST',
      body: formData,
    });

    expect(response.status).toBe(400);
  });

  it('lists attachments of a card', async () => {
    const response = await fetch(`${baseUrl}/api/cards/${cardId}/attachments`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as AttachmentResponse[];
    expect(body).toHaveLength(1);
    expect(body[0].filename).toBe('list.txt');
    expect(body[0].download_url).toBe(`/api/cards/${cardId}/attachments/${body[0].id}`);
  });

  it('serves an attachment with correct content type', async () => {
    const response = await fetch(`${baseUrl}/api/cards/${cardId}/attachments/${attachmentId}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
    const text = await response.text();
    expect(text).toBe('list content');
  });

  it('deletes an attachment and returns 204', async () => {
    const response = await fetch(`${baseUrl}/api/cards/${cardId}/attachments/${attachmentId}`, {
      method: 'DELETE',
    });
    expect(response.status).toBe(204);

    // Attachment should no longer be listed
    const listResponse = await fetch(`${baseUrl}/api/cards/${cardId}/attachments`);
    const body = (await listResponse.json()) as AttachmentResponse[];
    expect(body).toHaveLength(0);
  });

  it('returns 404 when deleting a non-existent attachment', async () => {
    const response = await fetch(`${baseUrl}/api/cards/${cardId}/attachments/9999`, {
      method: 'DELETE',
    });
    expect(response.status).toBe(404);
  });

  it('returns 404 for non-existent attachment', async () => {
    const response = await fetch(`${baseUrl}/api/cards/${cardId}/attachments/9999`);
    expect(response.status).toBe(404);
  });

  it('returns 404 when card does not exist', async () => {
    const formData = new FormData();
    formData.append('file', new Blob(['x']), 'x.txt');

    const response = await fetch(`${baseUrl}/api/cards/9999/attachments`, {
      method: 'POST',
      body: formData,
    });
    expect(response.status).toBe(404);
  });
});
