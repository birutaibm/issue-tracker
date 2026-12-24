import { ensureBaseDir } from './services/FileSystem.js';
import { startOrphanCardCleanup } from './services/orphanCardCleanup.js';
import { createExpressApp } from './http/index.js';

async function main() {
  await ensureBaseDir();

  // Start the orphan card cleanup job (runs on init + periodic interval)
  startOrphanCardCleanup();

  // Cria o app Express (usa o mapa de sessões do módulo session.ts).
  const app = createExpressApp();

  // Start HTTP server (serves both REST API and MCP)
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.error(`HTTP + MCP server running on http://localhost:${PORT}`);
  });
}

main().catch((error) => {
  console.error('Server error:', error);
  process.exit(1);
});
