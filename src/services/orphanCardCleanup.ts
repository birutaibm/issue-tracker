import { getKnex } from '../db/client.js';
import { deleteCard } from './cardService.js';

const MAX_AGE_HOURS = Number(process.env.ORPHAN_CARD_MAX_AGE_HOURS || 24);
const INTERVAL_MS = Number(process.env.ORPHAN_CLEANUP_INTERVAL_MS || 3600000);

export { MAX_AGE_HOURS, INTERVAL_MS };

/**
 * Remove preliminary 'creating' cards that are older than the configured
 * maximum age, together with their attachments.
 */
export async function cleanupOrphanCards(): Promise<number> {
  const knex = getKnex();

  // SQLite stores created_at as 'YYYY-MM-DD HH:MM:SS' in UTC.
  const cutoff = new Date(Date.now() - MAX_AGE_HOURS * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const cutoffStr = `${cutoff.getUTCFullYear()}-${pad(cutoff.getUTCMonth() + 1)}-${pad(
    cutoff.getUTCDate()
  )} ${pad(cutoff.getUTCHours())}:${pad(cutoff.getUTCMinutes())}:${pad(cutoff.getUTCSeconds())}`;

  const cards = await knex('cards')
    .where({ status: 'creating' })
    .whereRaw('datetime(created_at) < datetime(?)', [cutoffStr])
    .select('id', 'path');

  let removed = 0;
  for (const card of cards) {
    const deleted = await deleteCard(Number(card.id));
    if (deleted) removed++;
  }
  return removed;
}

let intervalHandle: NodeJS.Timeout | null = null;

/**
 * Start the orphan card cleanup job.
 *
 * Runs once on initialization and then periodically. The interval is
 * unref()ed so it does not prevent the Node.js process from exiting.
 */
export function startOrphanCardCleanup(): void {
  // Run on server initialization
  cleanupOrphanCards().catch((error) => {
    console.error('Orphan card cleanup (initial run) failed:', error);
  });

  // Run periodically
  intervalHandle = setInterval(() => {
    cleanupOrphanCards().catch((error) => {
      console.error('Orphan card cleanup (periodic run) failed:', error);
    });
  }, INTERVAL_MS);
  intervalHandle.unref();
}

/**
 * Stop the periodic cleanup job (useful in tests).
 */
export function stopOrphanCardCleanup(): void {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
