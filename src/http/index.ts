import express from 'express';
import { join, resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { requestLogger, errorHandler } from './middleware/errorHandler.js';
import router from './router.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { createSession, destroySession, getSession, type McpSession } from '../session.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const SESSION_COOKIE_NAME = 'mcp-session-id';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  return cookieHeader.split(';').reduce(
    (acc, cookie) => {
      const [key, value] = cookie.trim().split('=');
      if (key && value) acc[key] = value;
      return acc;
    },
    {} as Record<string, string>
  );
}

function getSessionIdFromRequest(req: express.Request): string | undefined {
  const headerSessionId = req.headers['mcp-session-id'];
  if (headerSessionId) {
    return Array.isArray(headerSessionId) ? headerSessionId[0] : headerSessionId;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME];
}

function setSessionCookie(res: express.Response, sessionId: string): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${sessionId}; Path=/mcp; HttpOnly; SameSite=Lax`
  );
}

function injectSessionId(req: express.Request, sessionId: string): void {
  req.headers['mcp-session-id'] = sessionId;
  (req as { rawHeaders?: string[] }).rawHeaders?.push('mcp-session-id', sessionId);
}

export function createExpressApp() {
  const app = express();

  app.use(express.json());
  app.use(requestLogger);

  // MCP endpoint - stateful Streamable HTTP transport with session cookie support.
  // Each initialize creates a new McpServer + StreamableHTTPServerTransport
  // (isolated per session). The sessionId is referenced in the sessions map.
  app.post('/mcp', async (req, res) => {
    console.error('[MCP] POST /mcp request received', {
      headers: req.headers,
      body: req.body,
    });

    const sessionIdFromReq = getSessionIdFromRequest(req);
    const isInit = isInitializeRequest(req.body);

    let session: McpSession | undefined;
    let sessionId: string;

    if (isInit) {
      // Cada initialize inicia uma nova sessão isolada com seu próprio
      // McpServer e StreamableHTTPServerTransport.
      sessionId = crypto.randomUUID();
      session = createSession(sessionId);
      console.error('[MCP] New session created:', sessionId);
    } else {
      sessionId = sessionIdFromReq!;
      session = getSession(sessionId);
      if (!session) {
        console.error('[MCP] Session not found:', sessionId);
        res.status(404).json({ error: 'Session not found' });
        return;
      }
    }

    injectSessionId(req, sessionId);

    // Captura o header mcp-session-id definido pelo transporte na resposta
    // para repassá-lo como cookie Set-Cookie ao cliente.
    const originalSetHeader = res.setHeader.bind(res);
    res.setHeader = (name: string, value: string | number | readonly string[]) => {
      if (name.toLowerCase() === 'mcp-session-id') {
        const sid = Array.isArray(value) ? value[0] : value;
        setSessionCookie(res, String(sid));
        console.error('[MCP] Set session cookie:', sid);
      }
      return originalSetHeader(name, value);
    };

    try {
      await session.transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error('[MCP] POST /mcp handler error:', error);
      console.error(
        '[MCP] POST /mcp handler error stack:',
        error instanceof Error ? error.stack : 'no stack'
      );
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  });

  app.get('/mcp', (req, res) => {
    console.error('[MCP] GET /mcp request received', {
      headers: req.headers,
    });

    const sessionId = getSessionIdFromRequest(req);
    if (!sessionId) {
      res.status(400).json({ error: 'Missing session id' });
      return;
    }

    const session = getSession(sessionId);
    if (!session) {
      console.error('[MCP] Session not found for GET:', sessionId);
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    injectSessionId(req, sessionId);

    try {
      session.transport.handleRequest(req, res);
    } catch (error) {
      console.error('[MCP] GET /mcp handler error:', error);
      console.error(
        '[MCP] GET /mcp handler error stack:',
        error instanceof Error ? error.stack : 'no stack'
      );
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  });

  // DESCARTA a sessão correspondente ao sessionId informado (header ou cookie).
  app.delete('/mcp', async (req, res) => {
    const sessionId = getSessionIdFromRequest(req);
    if (!sessionId) {
      res.status(400).json({ error: 'Missing session id' });
      return;
    }

    const destroyed = destroySession(sessionId);
    if (!destroyed) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    console.error('[MCP] Session deleted:', sessionId);
    res.status(204).end();
  });

  // MCP health check
  app.get('/mcp/health', (_req, res) => {
    res.json({ status: 'ok', transport: 'streamable-http', mode: 'stateful' });
  });

  // API routes
  app.use('/api', router);

  // Static file serving for Vue build
  const clientDist = resolve(__dirname, '../client');
  app.use(express.static(clientDist));

  // SPA fallback - serve index.html for all non-API routes
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api') && !req.path.startsWith('/mcp')) {
      res.sendFile(join(clientDist, 'index.html'));
    }
  });

  // Error handling
  app.use(errorHandler);

  return app;
}
