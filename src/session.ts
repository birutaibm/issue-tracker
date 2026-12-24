import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { randomUUID } from 'crypto';
import { getTool, listTools } from './tools/index.js';

export type McpSession = {
  server: McpServer;
  transport: StreamableHTTPServerTransport;
};

function createMcpServer(): McpServer {
  const mcpServer = new McpServer(
    {
      name: 'issue-tracker-mcp',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
        resources: {},
      },
    }
  );

  // Register tools using the new McpServer API
  for (const toolName of listTools()) {
    const tool = getTool(toolName);
    mcpServer.registerTool(tool.name, tool.schema, tool.execute);
  }

  return mcpServer;
}

// Map de sessões MCP: cada sessionId referencia seu próprio McpServer
// e StreamableHTTPServerTransport (isolados entre si).
export const sessions = new Map<string, McpSession>();

/**
 * Cria uma nova sessão MCP isolada: um novo McpServer + um novo
 * StreamableHTTPServerTransport conectados, registrados no mapa pelo sessionId.
 */
export function createSession(sessionId?: string): McpSession {
  const id = sessionId ?? randomUUID();
  const server = createMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => id,
  });
  server.connect(transport).catch((error) => {
    console.error('[MCP] Error connecting McpServer for session:', id, error);
  });
  sessions.set(id, { server, transport });
  console.error('[MCP] Session registered in map:', id, 'Total sessions:', sessions.size);
  return { server, transport };
}

/**
 * Remove uma sessão pelo sessionId, fechando seu transporte e servidor.
 * Retorna true se a sessão existed e foi removida.
 */
export function destroySession(sessionId: string): boolean {
  const session = sessions.get(sessionId);
  if (!session) {
    return false;
  }
  sessions.delete(sessionId);
  void session.transport.close().catch((error) => {
    console.error('[MCP] Error closing transport for session:', sessionId, error);
  });
  void session.server.close().catch((error) => {
    console.error('[MCP] Error closing server for session:', sessionId, error);
  });
  return true;
}

/**
 * Retorna a sessão associada a um sessionId, ou undefined se não existir.
 */
export function getSession(sessionId: string): McpSession | undefined {
  const session = sessions.get(sessionId);
  if (!session) {
    console.error(
      '[MCP] getSession not found:',
      sessionId,
      'Available sessions:',
      Array.from(sessions.keys())
    );
  }
  return session;
}
