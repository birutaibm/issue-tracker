import { getKnex } from '../db/client.js';
import type { Card, CardLinks, UpdateCardInput, BoardWithDefinition } from '../shared/types.js';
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
  links: CardLinks;
  board?: BoardWithDefinition | null;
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
  boardId: number,
  title: string | null,
  description: string,
  status?: CardStatus
): Promise<Card> {
  const { getProjectById } = await import('./projectService.js');
  const { getBoardWithDefinition, getInitialStatus, BoardError } =
    await import('./boardService.js');
  const { getProjectBoard } = await import('../db/models/board.js');

  const project = await getProjectById(projectId);
  if (!project) {
    throw new Error(`Project with id ${projectId} not found`);
  }

  // Cada card pertence a um par project x board: o par precisa existir.
  const board = await getBoardWithDefinition(boardId);
  if (!board) {
    throw new Error(`Board with id ${boardId} not found`);
  }
  const association = await getProjectBoard(projectId, boardId);
  if (!association) {
    throw new BoardError(`Board '${board.title}' is not associated with project ${projectId}`);
  }

  let cardStatus: CardStatus;
  if (status === 'creating') {
    cardStatus = 'creating';
  } else if (status === undefined || status === null) {
    // Status inicial do board: o primeiro status por posição.
    cardStatus = getInitialStatus(board.statuses).slug;
  } else {
    if (!board.statuses.some((s) => s.slug === status)) {
      throw new BoardError(
        `Invalid status '${status}' for board '${board.title}'. Valid statuses: ${board.statuses
          .map((s) => s.slug)
          .join(', ')}`
      );
    }
    cardStatus = status;
  }

  const { generateSlug, ensureUniqueSlug, mountCardPath, writeCardFile } =
    await import('../services/FileSystem.js');

  let cardPath: string;
  let cardContent: string = '';

  if (cardStatus !== 'creating') {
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
    cardPath = mountCardPath(project, `temp-${Date.now()}.md`);
  }

  const knex = getKnex();
  const [card] = await knex.transaction(async (trx) => {
    await writeCardFile(cardPath, cardContent);

    const [c] = await trx('cards')
      .insert({
        title,
        path: cardPath,
        status: cardStatus,
        project_id: projectId,
        board_id: boardId,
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
  const { getCardLinks } = await import('./cardLinkService.js');
  const { getBoardWithDefinition } = await import('./boardService.js');

  const content = await readCardFile(card.path);
  const links = await getCardLinks(card.id);
  const board = card.board_id ? await getBoardWithDefinition(card.board_id) : null;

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
  const pathParts = card.path.split('/');
  const projectSlug = pathParts[1]; // projects/{projectSlug}/cards/{cardSlug}.md
  const cardSlug = pathParts[3]?.replace('.md', '');

  return {
    ...card,
    content,
    comments: commentsWithContent,
    links,
    board,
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
  const { getBoardWithDefinition, getInitialStatus, validateStatusTransition, BoardError } =
    await import('./boardService.js');

  // Um card 'creating' é finalizado quando recebe título. O status final é o
  // inicial do board (ou um status válido informado junto com o título).
  const isFinalize = existing.status === 'creating' && dbUpdate.title !== undefined;
  if (isFinalize) {
    const board = existing.board_id ? await getBoardWithDefinition(existing.board_id) : null;
    if (!board) {
      throw new BoardError(`Card with id ${id} has no board and cannot be finalized`);
    }

    let target = getInitialStatus(board.statuses).slug;
    if (dbUpdate.status !== undefined && dbUpdate.status !== 'creating') {
      if (!board.statuses.some((s) => s.slug === dbUpdate.status)) {
        throw new BoardError(
          `Invalid status '${dbUpdate.status}' for board '${board.title}'. Valid statuses: ${board.statuses
            .map((s) => s.slug)
            .join(', ')}`
        );
      }
      target = dbUpdate.status;
    }
    dbUpdate.status = target;
  } else if (dbUpdate.status !== undefined && dbUpdate.status !== existing.status) {
    // Mudança de status de um card já existente: valida statuses e transições do board.
    if (existing.status === 'creating') {
      throw new BoardError(
        `A preliminary card must be finalized with a title before changing its status`
      );
    }
    if (existing.board_id) {
      await validateStatusTransition(existing.board_id, existing.status, dbUpdate.status);
    } else {
      throw new BoardError(`Card with id ${id} has no board`);
    }
  }

  // Compute the final path for a 'creating' card being finalized BEFORE the
  // transaction. Reading the card table from a separate connection while a
  // write transaction holds an exclusive SQLite lock would deadlock.
  let cardPath = existing.path;
  let pathChanged = false;
  if (isFinalize) {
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
    // Se o path mudou (card 'creating' finalizado), move fisicamente o arquivo
    // .md, a pasta de comentários e anexos do caminho temporário para o novo.
    if (pathChanged) {
      await moveCardFiles(existing.path, cardPath);
    }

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

  return existing || null;
}

export async function deleteCard(id: number): Promise<boolean> {
  const knex = getKnex();
  const card = await knex('cards').where({ id }).first();
  if (!card) return false;

  const { removeCardFiles } = await import('../services/FileSystem.js');

  await knex.transaction(async (trx) => {
    await trx('comments').where({ card_id: id }).delete();
    await trx('attachments').where({ card_id: id }).delete();
    // Links são apagados nas duas direções: filhos ficam órfãos e cards
    // bloqueados por este card são liberados (sem cascata de exclusão de cards).
    await trx('card_links').where({ from_card_id: id }).orWhere({ to_card_id: id }).delete();
    await trx('cards').where({ id }).delete();
    await removeCardFiles(card.path);
  });

  return true;
}
