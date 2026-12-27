export interface Project {
  id: number;
  title: string;
  path: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectWithCards extends Project {
  cards: CardSummary[];
  cardCounts: {
    todo: number;
    in_progress: number;
    done: number;
  };
}

export interface CardSummary {
  id: number;
  title: string;
  status: CardStatus;
}

export interface Card {
  id: number;
  title: string;
  status: CardStatus;
  project_id: number;
  path: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface CardWithContent extends Card {
  comments: CommentWithContent[];
  links: CardLinks;
  project_slug?: string;
  slug?: string;
}

// ---- Card links (relacionamentos entre cards) ----

/**
 * Tipo de relacionamento como exposto na API/MCP, do ponto de vista do card
 * de origem (`card_id`):
 * - 'child_of': o card é filho do card alvo (hierarquia)
 * - 'blocks': o card bloqueia o card alvo
 * - 'blocked_by': o card é bloqueado pelo card alvo
 * - 'related': relação simétrica (problemas parecidos / mesma investigação)
 */
export type LinkType = 'child_of' | 'blocks' | 'blocked_by' | 'related';

/**
 * Tipo persistido na tabela `card_links`:
 * - 'parent_of': from = pai, to = filho
 * - 'blocks': from = bloqueador, to = bloqueado
 * - 'related': armazenado em ordem canônica (from < to) e consultado nas duas direções
 */
export type CardLinkType = 'parent_of' | 'blocks' | 'related';

export interface CardLink {
  id: number;
  from_card_id: number;
  to_card_id: number;
  type: CardLinkType;
  created_at: string;
  updated_at: string;
}

export interface LinkedCardSummary {
  link_id: number;
  card: CardSummary;
}

export interface CardLinks {
  parent: LinkedCardSummary | null;
  children: LinkedCardSummary[];
  blocks: LinkedCardSummary[];
  blocked_by: LinkedCardSummary[];
  related: LinkedCardSummary[];
}

export type CardStatus = 'todo' | 'in_progress' | 'done' | 'creating';

export interface Comment {
  id: number;
  card_id: number;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface CommentWithContent extends Comment {
  content: string;
}

export interface CreateProjectInput {
  title: string;
}

export interface UpdateProjectInput {
  title?: string;
}

export interface CreateCardInput {
  title: string | null;
  description: string;
  status?: CardStatus;
}

export interface UpdateCardInput {
  title?: string;
  status?: CardStatus;
  content?: string;
}

export interface CreateCommentInput {
  content: string;
}

export interface Attachment {
  id: number;
  card_id: number;
  filename: string;
  original_filename: string;
  mime_type: string;
  size: number;
  created_at: string;
  download_url: string;
  content?: string | null;
}

export interface CreateAttachmentInput {
  card_id: number;
  filename: string;
  original_filename: string;
  mime_type: string;
  size: number;
}

// ---- Repositories (repositórios associados a um projeto) ----

export interface Repository {
  id: number;
  project_id: number;
  remote_url: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface CreateRepositoryInput {
  project_id: number;
  remote_url: string;
  description: string;
}

export interface UpdateRepositoryInput {
  remote_url?: string;
  description?: string;
}

/** Repositório com o projeto que reúne seus cards. */
export interface RepositoryWithProject extends Repository {
  project: Project;
}
