import { getKnex } from '../db/client.js';
import type { Card, UpdateCardInput } from '../shared/types.js';
import type { Card as DbCard } from '../db/models/card.js';
import type { CardStatus } from '../shared/types.js';

interface CardWithContent extends Card {
  content: string;
  comments: {
    id: number;
    card_id: number;
    content: string;
    created_at: string;
    updated_at: string;
  }[];
  project_slug?: string;
  slug?: string;
}

export async function listCards(projectId: number): Promise<Card[]> {
  const knex = getKnex();
  return knex('cards')
    .where({ project_id: projectId })
    .whereNot({ status: 'creating' })
    .orderBy('created_at', 'desc');
}

export async function createCard(
  projectId: number,
  title: string | null,
  description: string,
  status: CardStatus = 'todo'
): Promise<Card> {
  const { getProjectById } = await import('./projectService.js');

  const project = await getProjectById(projectId);
  if (!project) {
    throw new Error(`Project with id ${projectId} not found`);
  }

  let cardPath: string;
  let cardContent: string | null = null;

  if (status !== 'creating') {
    const { generateSlug, ensureUniqueSlug, mountCardPath } =
      await import('../services/FileSystem.js');

    const baseSlug = generateSlug(title ?? '');
    const cardSlug = await ensureUniqueSlug(baseSlug, async (slug) => {
      const existing = await getCardByPath(mountCardPath(project, slug));
      return !!existing;
    });

    cardPath = mountCardPath(project, cardSlug);
    cardContent = `# ${title ?? ''}\n\n${description}`;
  } else {
    // For 'creating' cards, path is NOT NULL in the database, so we use a
    // temporary placeholder path. It will be replaced with the real slug
    // when the card is finalized via updateCard().
    cardPath = `projects/${project.path.split('/').pop()}/cards/temp-${Date.now()}.md`;
  }

  const { writeCardFile } = await import('../services/FileSystem.js');
  const knex = getKnex();
  const [card] = await knex.transaction(async (trx) => {
    if (cardPath && cardContent) {
      await writeCardFile(cardPath, cardContent);
    }

    const [c] = await trx('cards')
      .insert({
        title,
        path: cardPath,
        status,
        project_id: projectId,
      })
      .returning('*');
    return [c];
  });

  return card;
}

export async function getCardById(id: number): Promise<DbCard | null> {
  const knex = getKnex();
  const card = await knex('cards').where({ id }).first();
  return card || null;
}

export async function getCardByPath(path: string): Promise<DbCard | null> {
  const knex = getKnex();
  const card = await knex('cards').where({ path }).first();
  return card || null;
}

export async function getCardWithContent(id: number): Promise<CardWithContent | null> {
  const knex = getKnex();
  const card = await knex('cards').where({ id }).first();
  if (!card) return null;

  const { readCardFile, mountCommentPath, readCommentFile } =
    await import('../services/FileSystem.js');
  const { listComments } = await import('./commentService.js');

  // A card in 'creating' status may not have a markdown file yet
  const content = card.path ? await readCardFile(card.path) : '';

  const comments = await listComments(card.id);
  const commentsWithContent = [];
  for (const comment of comments) {
    const commentPath = mountCommentPath(card, comment);
    try {
      const commentContent = await readCommentFile(commentPath);
      commentsWithContent.push({ ...comment, content: commentContent });
    } catch {
      // If comment file doesn't exist, skip it
    }
  }

  // Extract slugs for asset serving
  const pathParts = card.path ? card.path.split('/') : [];
  const projectSlug = pathParts[1]; // projects/{projectSlug}/cards/{cardSlug}.md
  const cardSlug = pathParts[3]?.replace('.md', '');

  return {
    ...card,
    content,
    comments: commentsWithContent,
    project_slug: projectSlug,
    slug: cardSlug,
  };
}

export async function updateCard(id: number, input: UpdateCardInput): Promise<DbCard | null> {
  const knex = getKnex();
  const { content, ...dbInput } = input;
  const dbUpdate = Object.fromEntries(
    Object.entries(dbInput).filter(([, value]) => value !== undefined)
  );

  if (content === undefined && Object.keys(dbUpdate).length === 0) {
    return getCardById(id);
  }

  const existing = await getCardById(id);
  if (!existing) return null;

  const { writeCardFile, moveCardFiles } = await import('../services/FileSystem.js');

  // Compute the final path for a 'creating' card being finalized BEFORE the
  // transaction. Reading the card table from a separate connection while a
  // write transaction holds an exclusive SQLite lock would deadlock.
  let cardPath = existing.path;
  let pathChanged = false;
  if (existing.status === 'creating' && dbUpdate.status === 'todo' && dbUpdate.title) {
    const { generateSlug, ensureUniqueSlug, mountCardPath } =
      await import('../services/FileSystem.js');
    const { getProjectById } = await import('./projectService.js');

    const project = await getProjectById(existing.project_id);
    if (project) {
      const baseSlug = generateSlug(dbUpdate.title as string);
      const cardSlug = await ensureUniqueSlug(baseSlug, async (slug) => {
        const existingCard = await getCardByPath(mountCardPath(project, slug));
        return !!existingCard;
      });
      cardPath = mountCardPath(project, cardSlug);
      dbUpdate.path = cardPath;
      pathChanged = cardPath !== existing.path;
    }
  }

  await knex.transaction(async (trx) => {
    // Atualiza o banco primeiro (título/status/path) para manter os metadados consistentes.
    if (Object.keys(dbUpdate).length > 0) {
      const [updated] = await trx('cards').where({ id }).update(dbUpdate).returning('*');
      if (updated) {
        Object.assign(existing, updated);
      }
    }

    // Escreve o arquivo markdown dentro da transação. Se falhar, faz rollback de tudo.
    if (content !== undefined && cardPath) {
      await writeCardFile(cardPath, content);
    }
  });

  // Se o path mudou (card 'creating' finalizado), move fisicamente o arquivo
  // .md, a pasta de comentários e anexos do caminho temporário para o novo.
  if (pathChanged) {
    await moveCardFiles(existing.path, cardPath);
  }

  return existing || null;
}

export async function deleteCard(id: number): Promise<boolean> {
  const knex = getKnex();
  const card = await knex('cards').where({ id }).first();
  if (!card) return false;

  const { removeCardFiles } = await import('../services/FileSystem.js');

  await knex.transaction(async (trx) => {
    await trx('comments').where({ card_id: id }).delete();
    await trx('cards').where({ id }).delete();
    await removeCardFiles(card.path);
  });

  return true;
}
