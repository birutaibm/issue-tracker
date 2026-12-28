export interface Project {
  id: number;
  title: string;
  path: string;
  created_at: string;
  updated_at: string;
}

/** Projeto com a contagem total de cards (excluindo os preliminares 'creating'). */
export interface ProjectWithCardCount extends Project {
  cardCount: number;
}

export interface ProjectWithCards extends ProjectWithCardCount {
  cards: CardSummary[];
}

export interface CardSummary {
  id: number;
  title: string;
  status: CardStatus;
  board_id: number;
}

export interface Card {
  id: number;
  title: string;
  status: CardStatus;
  project_id: number;
  board_id: number;
  path: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface CardWithContent extends Card {
  comments: CommentWithContent[];
  links: CardLinks;
  /** Board do card com seus statuses e transições (quando disponível). */
  board?: BoardWithDefinition | null;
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

// ---- Boards ----

/**
 * Status de um card: slug de um status definido no board ao qual o card
 * pertence. O valor 'creating' é reservado para cards preliminares criados
 * antes do preenchimento do título/descrição e não pertence a nenhum board.
 */
export type CardStatus = string;

export interface Board {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
}

/** Status que os cards de um board podem assumir (slug + apresentação). */
export interface BoardStatus {
  id: number;
  board_id: number;
  slug: string;
  label: string;
  color: string;
  position: number;
  created_at: string;
  updated_at: string;
}

/** Transição permitida entre dois statuses do mesmo board. */
export interface BoardTransition {
  id: number;
  board_id: number;
  from_status_id: number;
  to_status_id: number;
  created_at: string;
  updated_at: string;
}

/** Board com seus statuses e transições (formato completo retornado pela API/MCP). */
export interface BoardWithDefinition extends Board {
  statuses: BoardStatus[];
  transitions: BoardTransition[];
}

/** Status de um board enviado na criação/edição. `id` identifica um status existente. */
export interface BoardStatusInput {
  id?: number;
  slug?: string;
  label: string;
  color?: string;
  position?: number;
}

/** Transição enviada na criação/edição, referenciando os statuses por slug. */
export interface BoardTransitionInput {
  from_slug: string;
  to_slug: string;
}

export interface CreateBoardInput {
  title: string;
  statuses: BoardStatusInput[];
  transitions: BoardTransitionInput[];
}

export interface UpdateBoardInput {
  title?: string;
  statuses?: BoardStatusInput[];
  transitions?: BoardTransitionInput[];
}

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
  /** Board ao qual o card pertence (par project x board). */
  board_id: number;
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
