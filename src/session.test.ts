import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createSession, destroySession, getSession, sessions } from './session.js';

jest.mock('./tools/index.js', () => ({
  getTool: jest.fn(() => ({
    name: 'test_tool',
    schema: {
      description: 'A test tool',
      inputSchema: {},
    },
    execute: jest.fn(),
  })),
  listTools: jest.fn(() => ['test_tool']),
}));

describe('MCP session management', () => {
  beforeEach(() => {
    sessions.clear();
  });

  it('createSession creates a new McpServer + transport and registers it in the map', () => {
    const session = createSession('test-session-1');

    expect(session).toHaveProperty('server');
    expect(session).toHaveProperty('transport');
    expect(session.server).toBeInstanceOf(McpServer);
    expect(session.transport).toBeInstanceOf(StreamableHTTPServerTransport);
    expect(sessions.has('test-session-1')).toBe(true);
    const retrieved = getSession('test-session-1');
    expect(retrieved).toBeDefined();
    expect(retrieved?.server).toBe(session.server);
    expect(retrieved?.transport).toBe(session.transport);
  });

  it('createSession generates a random sessionId when none provided', () => {
    const session1 = createSession();
    const session2 = createSession();

    expect(session1).not.toBe(session2);
    expect(session1.transport).not.toBe(session2.transport);
    expect(sessions.size).toBe(2);
    // Each session gets its own entry in the map.
    const ids = Array.from(sessions.keys());
    expect(ids.length).toBe(2);
    expect(ids[0]).not.toBe(ids[1]);
  });

  it('destroySession removes a session from the map', () => {
    createSession('to-destroy');
    expect(sessions.has('to-destroy')).toBe(true);

    const result = destroySession('to-destroy');
    expect(result).toBe(true);
    expect(sessions.has('to-destroy')).toBe(false);
    expect(getSession('to-destroy')).toBeUndefined();
  });

  it('destroySession returns false for unknown sessionId', () => {
    const result = destroySession('non-existent');
    expect(result).toBe(false);
  });

  it('getSession returns undefined for unknown sessionId', () => {
    expect(getSession('non-existent')).toBeUndefined();
  });

  it('sessions are isolated: each has its own McpServer and transport', () => {
    const sessionA = createSession('session-a');
    const sessionB = createSession('session-b');

    expect(sessionA.server).not.toBe(sessionB.server);
    expect(sessionA.transport).not.toBe(sessionB.transport);
    expect(sessions.size).toBe(2);
  });
});
