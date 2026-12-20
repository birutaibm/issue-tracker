import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import type { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createExpressApp } from './index.js';
import { setupTestEnvironment, teardownTestEnvironment } from '../__tests__/test-utils.js';
import {
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
} from '../__tests__/test-db.js';
import { createProject } from '../services/projectService.js';
import { createCard } from '../services/cardService.js';

describe('Attachment HTTP routes', () => {
  let server: Server | undefined;
  let baseUrl: string;
  let projectId: number;
  let cardId: number;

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
    const project = await createProject('Test Project');
    projectId = project.id;
    const card = await createCard(projectId, 'Test Card', 'Description');
    cardId = card.id;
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

  it('POST /api/cards/:id/attachments uploads a file', async () => {
    const formData = new FormData();
    formData.append('file', new Blob(['hello world'], { type: 'text/plain' }), 'notes.txt');

    const response = await fetch(`${baseUrl}/api/cards/${cardId}/attachments`, {
      method: 'POST',
      body: formData,
    });

    expect(response.status).toBe(201);
    const body = (await response.json()) as {
      id: number;
      original_filename: string;
      mime_type: string;
      size: number;
    };
    expect(body.original_filename).toBe('notes.txt');
    expect(body.mime_type).toBe('text/plain');
    expect(body.size).toBe(11);
    expect(body.id).toBeDefined();
  });

  it('GET /api/cards/:id/attachments lists attachments', async () => {
    // Upload first
    const formData = new FormData();
    formData.append('file', new Blob(['hello world'], { type: 'text/plain' }), 'notes.txt');
    await fetch(`${baseUrl}/api/cards/${cardId}/attachments`, {
      method: 'POST',
      body: formData,
    });

    const response = await fetch(`${baseUrl}/api/cards/${cardId}/attachments`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as Array<{ original_filename: string }>;
    expect(body).toHaveLength(1);
    expect(body[0].original_filename).toBe('notes.txt');
  });

  it('GET /api/cards/:id/attachments/:id serves the file', async () => {
    // Upload first
    const formData = new FormData();
    formData.append('file', new Blob(['hello world'], { type: 'text/plain' }), 'notes.txt');
    const postResponse = await fetch(`${baseUrl}/api/cards/${cardId}/attachments`, {
      method: 'POST',
      body: formData,
    });
    const attachment = (await postResponse.json()) as { id: number };

    const response = await fetch(`${baseUrl}/api/cards/${cardId}/attachments/${attachment.id}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
    const text = await response.text();
    expect(text).toBe('hello world');
  });

  it('DELETE /api/cards/:id/attachments/:id deletes an attachment', async () => {
    // Upload first
    const formData = new FormData();
    formData.append('file', new Blob(['hello world'], { type: 'text/plain' }), 'notes.txt');
    const postResponse = await fetch(`${baseUrl}/api/cards/${cardId}/attachments`, {
      method: 'POST',
      body: formData,
    });
    const attachment = (await postResponse.json()) as { id: number };

    const deleteResponse = await fetch(
      `${baseUrl}/api/cards/${cardId}/attachments/${attachment.id}`,
      { method: 'DELETE' }
    );
    expect(deleteResponse.status).toBe(204);

    // Verify it's gone
    const listResponse = await fetch(`${baseUrl}/api/cards/${cardId}/attachments`);
    const body = (await listResponse.json()) as Array<{ original_filename: string }>;
    expect(body).toHaveLength(0);
  });

  it('returns 404 for uploading to non-existent card', async () => {
    const formData = new FormData();
    formData.append('file', new Blob(['x'], { type: 'text/plain' }), 'file.txt');
    const response = await fetch(`${baseUrl}/api/cards/999/attachments`, {
      method: 'POST',
      body: formData,
    });
    expect(response.status).toBe(400);
  });

  it('returns 404 for serving non-existent attachment', async () => {
    const response = await fetch(`${baseUrl}/api/cards/${cardId}/attachments/999`);
    expect(response.status).toBe(404);
  });

  it('returns 404 for deleting non-existent attachment', async () => {
    const response = await fetch(`${baseUrl}/api/cards/${cardId}/attachments/999`, {
      method: 'DELETE',
    });
    expect(response.status).toBe(404);
  });
});
