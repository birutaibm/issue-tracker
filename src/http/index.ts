import express from 'express';
import { join, resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { requestLogger, errorHandler } from './middleware/errorHandler.js';
import router from './router.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import {
  createSession,
  destroySession,
  getSession,
  sessions,
  type McpSession,
} from '../session.js';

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

/**
 * Garante que a requisição chegue ao transporte MCP com exatamente um
 * header `mcp-session-id` cujo valor é o da sessão resolvida.
 *
 * O transporte do SDK converte o request Node para Web Request via
 * @hono/node-server, que constrói os headers a partir de `rawHeaders`
 * (fazendo `Headers.append` de cada par). Se o header já existir e apenas
 * empurrarmos outro par, os dois valores são concatenados em
 * "id, id" e o SDK rejeita a requisição com 404/-32001 "Session not found".
 * Por isso é preciso remover os pares existentes antes de adicionar.
 */
function injectSessionId(req: express.Request, sessionId: string): void {
  req.headers['mcp-session-id'] = sessionId;
  const rawHeaders = (req as { rawHeaders?: string[] }).rawHeaders;
  if (rawHeaders) {
    for (let i = 0; i < rawHeaders.length;) {
      if (rawHeaders[i]?.toLowerCase() === 'mcp-session-id') {
        rawHeaders.splice(i, 2);
      } else {
        i += 2;
      }
    }
    rawHeaders.push('mcp-session-id', sessionId);
  }
}

/**
 * Detecta se o corpo JSON-RPC é uma requisição server/discover.
 * Este método do MCP Streamable HTTP pode ser enviado sem mcp-session-id.
 */
function isServerDiscoverRequest(body: unknown): boolean {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return false;
  }
  const b = body as { method?: unknown };
  return b.method === 'server/discover';
}

/**
 * Responde 404 com o corpo de erro JSON-RPC usado pelo próprio SDK MCP
 * (-32001 "Session not found"), mantendo o formato consistente para os
 * clientes em todos os caminhos (rota própria ou transporte do SDK).
 */
function sendSessionNotFound(res: express.Response): void {
  res.status(404).json({
    jsonrpc: '2.0',
    error: { code: -32001, message: 'Session not found' },
    id: null,
  });
}

/**
 * Responde 400 no mesmo formato JSON-RPC do SDK para requisições sem
 * `mcp-session-id` em rotas que exigem sessão.
 */
function sendMissingSessionId(res: express.Response): void {
  res.status(400).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Bad Request: Mcp-Session-Id header is required' },
    id: null,
  });
}

export function createExpressApp() {
  const app = express();

  app.use(express.json());
  app.use(requestLogger);

  // MCP endpoint - stateful Streamable HTTP transport with session cookie support.
  // Each initialize creates a new McpServer + StreamableHTTPServerTransport
  // (isolated per session). The sessionId is referenced in the sessions map.
  app.post('/mcp', async (req, res) => {
    const sessionIdFromReq = getSessionIdFromRequest(req);
    const isInit = isInitializeRequest(req.body);
    const isServerDiscover = isServerDiscoverRequest(req.body);

    let session: McpSession | undefined;
    let sessionId: string;

    if (isInit) {
      // Cada initialize inicia uma nova sessão isolada com seu próprio
      // McpServer e StreamableHTTPServerTransport.
      sessionId = crypto.randomUUID();
      session = createSession(sessionId);
    } else if (isServerDiscover && (!sessionIdFromReq || !sessions.has(sessionIdFromReq))) {
      // server/discover pode ser enviado sem sessionId válido (MCP Streamable
      // HTTP spec). Responde com as capacidades do servidor sem criar sessão,
      // inclusive quando o cliente envia um sessionId obsoleto (ex.: servidor
      // reiniciado e mapa de sessões vazio).
      res.status(200).json({
        jsonrpc: '2.0',
        id: (req.body as { id?: unknown }).id ?? null,
        result: {
          capabilities: {
            tools: {},
            resources: {},
          },
          serverInfo: {
            name: 'issue-tracker-mcp',
            version: '1.0.0',
          },
        },
      });
      return;
    } else {
      sessionId = sessionIdFromReq!;
      session = sessions.get(sessionId);
      if (!session) {
        console.error(
          '[MCP] Session not found:',
          sessionId,
          'Method:',
          (req.body as { method?: unknown })?.method,
          'Map size:',
          sessions.size,
          'Cookie:',
          req.headers.cookie,
          'Header:',
          req.headers['mcp-session-id']
        );
        sendSessionNotFound(res);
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
      }
      return originalSetHeader(name, value);
    };

    try {
      // O transporte do SDK responde sozinho: 202 para notificações e
      // 200 (JSON ou SSE) para requisições. Qualquer erro aqui deve ser
      // 500 — não mascarar 404 do transporte com respostas fake.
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
    const sessionId = getSessionIdFromRequest(req);
    if (!sessionId) {
      sendMissingSessionId(res);
      return;
    }

    const session = getSession(sessionId);
    if (!session) {
      sendSessionNotFound(res);
      return;
    }

    injectSessionId(req, sessionId);

    session.transport.handleRequest(req, res).catch((error) => {
      console.error('[MCP] GET /mcp handler error:', error);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal server error' });
      }
    });
  });

  // DESCARTA a sessão correspondente ao sessionId informado (header ou cookie).
  app.delete('/mcp', async (req, res) => {
    const sessionId = getSessionIdFromRequest(req);
    if (!sessionId) {
      sendMissingSessionId(res);
      return;
    }

    const destroyed = destroySession(sessionId);
    if (!destroyed) {
      sendSessionNotFound(res);
      return;
    }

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
  app.get('/{*splat}', (req, res) => {
    if (!req.path.startsWith('/api') && !req.path.startsWith('/mcp')) {
      res.sendFile(join(clientDist, 'index.html'));
    }
  });

  // Error handling
  app.use(errorHandler);

  return app;
}
