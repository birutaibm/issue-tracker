# Issue Tracker MCP Server

A Model Context Protocol (MCP) server that provides database persistence for an issue tracker system. Allows AI agents to manage projects and cards through a SQLite database with associated markdown content.

Now includes an **Express HTTP server + Vue 3 frontend** for web-based access to the same data.

## Features

- **Read card** - Get card data from the database together with its markdown content and comments
- **Create project** - Create new projects in the issue tracker
- **Create card** - Create new cards within a project
- **List projects** - List all projects
- **List cards** - List all cards in a specific project
- **Boards** - A board defines the statuses cards can take and the transitions allowed between them. Project x Board is NxN and each card belongs to a project x board pair; the project page groups its cards by board. MCP tools are read-only for boards (`list_boards`); boards are created/edited via the web UI (Boards page + per-project association)
- **Add comment** - Add comments to cards (stored in database + markdown files)
- **Delete comment** - Delete a comment (database record + markdown file)
- **Delete card** - Delete a card (comments, markdown file, and assets folder)
- **Delete project** - Delete a project (cards, comments, project folder, and database records)
- **Card relationships** - Link cards as parent/subcard, blocking (`blocks`/`blocked_by`) and related cards
- **Database persistence** - SQLite database with Knex.js for projects, cards, and comments
- **Repositories** - Associate one or more repositories (remote url + short description) with a project (e.g. backend and frontend); an AI agent (via MCP) or a human (via web) working in a repository can find the project that gathers its cards by the remote url
- **HTTP API** - RESTful API for all CRUD operations
- **Vue 3 Frontend** - Web interface for managing projects, cards, comments and boards
- **Advanced Markdown** - Syntax highlighting (Shiki) including Vue SFCs and unknown-language fallback, code blocks, Mermaid diagrams, task lists, image serving

## Tools (MCP)

| Tool | Description |
|------|-------------|
| `read_card` | Get card data + markdown content + comments, including the card's board with its statuses and transitions (requires `card_id` or `card_path`) |
| `create_project` | Create a new project (requires `title`) |
| `create_card` | Create a new card in a project (requires `project_id`, `title`, `description`; optional `board_id` — defaults to the single board of the project, required when it has more than one; optional `status` — a board status slug, defaults to the board initial status) |
| `list_projects` | List all projects |
| `list_cards` | List all cards in a project (requires `project_id`) |
| `list_boards` | List boards with their statuses and allowed transitions, optionally filtered by `project_id` (read-only; boards are managed via the web UI) |
| `add_comment` | Add a comment to a card (requires `card_id`, `content`) |
| `add_attachment` | Add an attachment to a card (requires `card_id`, `filename`, `content`) |
| `list_attachments` | List attachments of a card (requires `card_id`) |
| `link_cards` | Create a relationship between two cards (requires `card_id`, `target_card_id`, `type`: `child_of`, `blocks`, `blocked_by` or `related`) |
| `unlink_cards` | Remove a relationship between two cards (requires `card_id`, `target_card_id`, `type`) |
| `add_repository` | Associate a repository with a project (requires `project_id`, `remote_url`, `description`) |
| `list_repositories` | List repositories (`project_id` optional to filter by project) |
| `update_repository` | Update a repository's `remote_url` and/or `description` (requires `id`) |
| `remove_repository` | Remove a repository from its project (requires `id`) |
| `find_project_by_repository` | Find the project that gathers the cards of a repository by its `remote_url` |

## HTTP API

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/projects` | List all projects (with total `cardCount`) |
| POST | `/api/projects` | Create project |
| GET | `/api/projects/:id` | Get project with card summary |
| PATCH | `/api/projects/:id` | Update project title |
| GET | `/api/projects/:id/cards` | List cards in project |
| POST | `/api/projects/:id/cards` | Create card (`board_id` required; `status`: `creating` or a board status) |
| GET | `/api/cards/:id` | Get card with content + comments + board |
| PATCH | `/api/cards/:id` | Update card (title, status, content) — status changes validated against the board transitions |
| DELETE | `/api/cards/:id` | Delete card |
| GET | `/api/cards/:id/comments` | List comments |
| POST | `/api/cards/:id/comments` | Add comment |
| DELETE | `/api/cards/:cardId/comments/:id` | Delete comment |
| GET | `/api/cards/:id/links` | List card relationships (grouped) |
| POST | `/api/cards/:id/links` | Create relationship (`type`: `child_of`, `blocks`, `blocked_by`, `related`; `target_card_id`) |
| DELETE | `/api/cards/:id/links/:linkId` | Remove a relationship |
| POST | `/api/cards/:id/attachments` | Upload an attachment (multipart, field `file`) |
| GET | `/api/cards/:id/attachments` | List attachments of a card |
| GET | `/api/cards/:id/attachments/:attachmentId` | Serve/download an attachment file |
| DELETE | `/api/cards/:id/attachments/:attachmentId` | Delete an attachment (front-end only) |
| DELETE | `/api/projects/:id` | Delete project |
| GET | `/api/projects/by-repository?remote_url=...` | Find the project that gathers the cards of a repository by its remote url |
| GET | `/api/projects/:id/repositories` | List repositories of a project |
| POST | `/api/projects/:id/repositories` | Create repository (`remote_url`, `description`) |
| PATCH | `/api/repositories/:id` | Update repository (`remote_url` and/or `description`) |
| DELETE | `/api/repositories/:id` | Remove repository |
| GET | `/api/boards` | List all boards with statuses and transitions |
| POST | `/api/boards` | Create board (`title`, `statuses[]` with `slug`/`label`/`color`/`position`, `transitions[]` with `from_slug`/`to_slug`) |
| GET | `/api/boards/:id` | Get board with statuses and transitions |
| PATCH | `/api/boards/:id` | Update board (title and/or full replacement of statuses/transitions) |
| DELETE | `/api/boards/:id` | Delete board (rejected while it has cards) |
| GET | `/api/projects/:projectId/boards` | List boards associated with a project |
| POST | `/api/projects/:projectId/boards` | Associate a board with a project (`board_id`) |
| DELETE | `/api/projects/:projectId/boards/:boardId` | Dissociate a board (rejected if the pair project x board has cards) |
| GET | `/api/projects/:projectSlug/assets/:cardSlug/:filename` | Serve image/file |

## Database

The server includes a persistence layer using **Knex.js + SQLite**:

### Tables

**`projects`**
| Column | Type | Constraints |
|--------|------|-------------|
| `id` | INTEGER | PRIMARY KEY, AUTOINCREMENT |
| `title` | TEXT | NOT NULL |
| `path` | TEXT | NOT NULL, UNIQUE |
| `created_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |
| `updated_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |

**`repositories`**
| Column | Type | Constraints |
|--------|------|-------------|
| `id` | INTEGER | PRIMARY KEY, AUTOINCREMENT |
| `project_id` | INTEGER | NOT NULL, FOREIGN KEY REFERENCES projects(id) ON DELETE CASCADE |
| `remote_url` | TEXT | NOT NULL, UNIQUE (url do remote; identifica um único projeto) |
| `description` | TEXT | NOT NULL (descrição textual curta) |
| `created_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |
| `updated_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |

A project can have one or more repositories (e.g. backend and frontend). The `remote_url` is unique globally, so looking it up identifies exactly one project — the one that gathers the cards of that repository. Deleting a project removes its repositories.

The lookup (`find_project_by_repository` / `GET /api/projects/by-repository?remote_url=...`) accepts equivalent url forms of the same remote (ssh scp-like `git@host:owner/repo.git`, `ssh://`, `git://` or `https://`, with or without trailing `.git`), and registering a repository already associated in another form is rejected.

**`cards`**
| Column | Type | Constraints |
|--------|------|-------------|
| `id` | INTEGER | PRIMARY KEY, AUTOINCREMENT |
| `title` | TEXT | NULLABLE for preliminary 'creating' cards |
| `path` | TEXT | NOT NULL |
| `status` | TEXT | NOT NULL, DEFAULT 'todo' (a status slug of the card's board, or 'creating') |
| `project_id` | INTEGER | NOT NULL, FOREIGN KEY REFERENCES projects(id) |
| `board_id` | INTEGER | NOT NULL, DEFAULT = id do board `Main` (set by the boards migration; added via native `ADD COLUMN` — SQLite does not allow a `REFERENCES` clause together with a non-NULL default, so the board integrity is enforced by the service layer) |
| `created_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |
| `updated_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |

Cards with status `creating` are preliminary cards created before the user
fills in title/description. They use a temporary path until finalized, at which
point the file, comments folder, and assets are moved to the final path and the
status becomes the initial status of the card's board (or a board status
informed in the same request). They are excluded from project card listings and
from `cardCount`, and are cleaned up automatically by the orphan card cleanup
job once they exceed `ORPHAN_CARD_MAX_AGE_HOURS` (default 24h). The cleanup job
runs on server initialization and then every `ORPHAN_CLEANUP_INTERVAL_MS`
(default 1 hour).

**`boards`**
| Column | Type | Constraints |
|--------|------|-------------|
| `id` | INTEGER | PRIMARY KEY, AUTOINCREMENT |
| `title` | TEXT | NOT NULL |
| `created_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |
| `updated_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |

**`board_statuses`** — statuses that the cards of a board can assume
| Column | Type | Constraints |
|--------|------|-------------|
| `id` | INTEGER | PRIMARY KEY, AUTOINCREMENT |
| `board_id` | INTEGER | NOT NULL, FOREIGN KEY REFERENCES boards(id) ON DELETE CASCADE |
| `slug` | TEXT | NOT NULL (value stored in `cards.status`); UNIQUE per board |
| `label` | TEXT | NOT NULL (display label) |
| `color` | TEXT | NOT NULL, DEFAULT '#607d8b' |
| `position` | INTEGER | NOT NULL, DEFAULT 0 (ordering; the first status is the initial status of new cards) |
| `created_at` / `updated_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |

**`board_transitions`** — allowed status transitions of a board
| Column | Type | Constraints |
|--------|------|-------------|
| `id` | INTEGER | PRIMARY KEY, AUTOINCREMENT |
| `board_id` | INTEGER | NOT NULL, FOREIGN KEY REFERENCES boards(id) ON DELETE CASCADE |
| `from_status_id` | INTEGER | NOT NULL, FOREIGN KEY REFERENCES board_statuses(id) ON DELETE CASCADE |
| `to_status_id` | INTEGER | NOT NULL, FOREIGN KEY REFERENCES board_statuses(id) ON DELETE CASCADE |
| `created_at` / `updated_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |

Unique constraint: `(from_status_id, to_status_id)`.

**`project_boards`** — NxN relationship between projects and boards
| Column | Type | Constraints |
|--------|------|-------------|
| `project_id` | INTEGER | NOT NULL, FOREIGN KEY REFERENCES projects(id) ON DELETE CASCADE |
| `board_id` | INTEGER | NOT NULL, FOREIGN KEY REFERENCES boards(id) ON DELETE CASCADE |
| `created_at` / `updated_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |

Primary key: `(project_id, board_id)`.

### Boards rules

- A board defines the statuses its cards can assume and the transitions
  allowed between them. Status changes on a card are validated against the
  transitions of its board (the service rejects invalid statuses and
  disallowed transitions with HTTP 400).
- The first status of a board (by position) is the **initial status** of new
  cards and of finalized `creating` cards.
- MCP tooling is **read-only** for boards (`list_boards`); creating, editing
  and deleting boards and their associations is done via the web UI
  (Boards page and each project's page).
- A board cannot be deleted while any card uses it (409). A board cannot be
  dissociated from a project while the pair project x board has cards (409).
- A board status cannot be removed or renamed while cards use it (409).
- Listing cards remains project-scoped (there is no cross-project listing by
  board); the project page groups the cards by board.

**Migration/backfill**: the boards migration seeds a `Main` board with the
classic statuses (`todo`, `in_progress`, `done`) and all six transitions
between them (preserving the previous free-form behavior) and associates it
with every existing project. `cards.board_id` is added as `NOT NULL DEFAULT`
pointing to that board, so the SQLite default itself backfills existing cards
(and covers any direct insert that omits the column). New projects start
without boards — associate a board via the project page to create cards.

**`comments`**
| Column | Type | Constraints |
|--------|------|-------------|
| `id` | INTEGER | PRIMARY KEY, AUTOINCREMENT |
| `card_id` | INTEGER | NOT NULL, FOREIGN KEY REFERENCES cards(id) ON DELETE CASCADE |
| `created_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |
| `updated_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |

**Note**: Comment content is NOT stored in the database. It is stored as markdown files in `projects/{project-slug}/cards/{card-slug}/comments/{comment-id}.md`

**`card_links`**
| Column | Type | Constraints |
|--------|------|-------------|
| `id` | INTEGER | PRIMARY KEY, AUTOINCREMENT |
| `from_card_id` | INTEGER | NOT NULL, FOREIGN KEY REFERENCES cards(id) |
| `to_card_id` | INTEGER | NOT NULL, FOREIGN KEY REFERENCES cards(id) |
| `type` | TEXT | NOT NULL ('parent_of', 'blocks', 'related') |
| `created_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |
| `updated_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |

Unique constraints:
- `(from_card_id, to_card_id, type)` — no duplicate relationships
- Partial unique index on `to_card_id` where `type = 'parent_of'` — at most one parent per card

### Card relationships

Cards can be linked to other cards of the **same project** with three relationship types,
exposed from the card's point of view:

- `child_of` — the card is a child of the target card (hierarchy). Stored as `parent_of`
  (`from` = parent, `to` = child). Each card has at most one parent: setting a new parent
  replaces the previous one (idempotent when it is already the parent). Cycles are rejected.
- `blocks` / `blocked_by` — directional blocking, stored as `blocks`
  (`from` = blocker, `to` = blocked). `blocked_by` is sugar for the inverted direction.
  Blocking cycles (direct or transitive, e.g. A blocks B, B blocks C, C blocks A) are rejected.
- `related` — symmetric relation for similar problems or cards found in the same
  investigation. Stored in canonical order (`from` < `to`), so it is direction-agnostic.

Rules enforced by the service layer:
- No self-links and no duplicates
- Preliminary `creating` cards cannot be linked
- Deleting a card removes its links: children become orphans (no cascade of card deletions)
  and cards it blocked are released

### Models

- **Project** (`src/db/models/project.ts`) - CRUD: `createProject`, `getProjectById`, `getProjectByPath`, `listProjects`, `updateProject`, `deleteProject`
- **Card** (`src/db/models/card.ts`) - CRUD: `createCard`, `getCardById`, `getCardByPath`, `listCards`, `updateCard`, `deleteCard`
- **Comment** (`src/db/models/comment.ts`) - CRUD: `createComment`, `getCommentsByCardId`, `deleteComment`
- **CardLink** (`src/db/models/cardLink.ts`) - CRUD: `createCardLink`, `getCardLinkById`, `findCardLink`, `findRelatedLink`, `getParentLink`, `listCardLinksByCard`, `deleteCardLink`
- **Repository** (`src/db/models/repository.ts`) - CRUD: `createRepository`, `getRepositoryById`, `getRepositoryByRemoteUrl`, `listRepositories`, `listRepositoriesByProjectId`, `updateRepository`, `deleteRepository`, `deleteRepositoriesByProjectId`
- **Board** (`src/db/models/board.ts`) - CRUD: `createBoard`, `getBoardById`, `listBoards`, `updateBoard`, `deleteBoard`, board statuses (`createBoardStatuses`, `listBoardStatuses`, `updateBoardStatus`, `deleteBoardStatuses`), board transitions (`createBoardTransitions`, `listBoardTransitions`, `deleteBoardTransitionsByBoardId`) and project associations (`createProjectBoard`, `getProjectBoard`, `listBoardsByProjectId`, `deleteProjectBoard`, card counting helpers)

### Database Location

`~/issue-tracker/.data/database.sqlite`

## Installation

```bash
# Clone and install dependencies
cd issue-tracker-mcp
npm install

# Build TypeScript
npm run build

# Run migrations
NODE_OPTIONS="--import tsx" npx knex migrate:latest --knexfile knexfile.ts
```

## Usage with OpenCode

Add to your OpenCode config (`~/.config/opencode/opencode.json`):

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "issue-tracker": {
        "type": "remote",
        "url": "http://localhost:3000/mcp"
      }
    }
  }
}
```

For Docker/container environments, use `host.docker.internal`:
```json
{
  "mcp": {
    "servers": {
      "issue-tracker": {
        "type": "remote",
        "url": "http://host.docker.internal:3000/mcp"
      }
    }
  }
}
```

Then restart OpenCode. The tools will be available as `issue-tracker_*` (e.g., `issue-tracker_read_card`).

**Note**: The MCP endpoint uses stateful Streamable HTTP. OpenCode (like the official MCP SDK clients) persists the session via the `Mcp-Session-Id` **response header**, sending it back as a request header on every subsequent call — it does not use cookies. The `Set-Cookie` issued by the server is only a convenience for browser-based clients.

## HTTP Server + MCP

The server runs both **MCP (Streamable HTTP at /mcp)** and **HTTP REST API (port 3000)** in the same process:

```bash
# Development (both servers with hot reload)
npm run dev

# Production build
npm run build

# Run production (serves both MCP and HTTP)
npm start
```

The Vue frontend will be available at `http://localhost:3000` (serves static files from `dist/client/`).
The MCP endpoint is available at `http://localhost:3000/mcp` (stateful Streamable HTTP transport with cookie-based session persistence).

### MCP sessions

Each `initialize` request to `POST /mcp` creates a **new, isolated session** with its own `sessionId`, `McpServer`, and `StreamableHTTPServerTransport`. The `sessionId` is returned in the `mcp-session-id` response header and also set as a `Set-Cookie` cookie (`mcp-session-id=<id>; Path=/mcp; HttpOnly; SameSite=Lax`) so cookie-based clients can persist the session automatically. Official SDK clients (including OpenCode) use the header, not the cookie.

Subsequent MCP requests (`tools/list`, `tools/call`, etc.) must include the `mcp-session-id` header or cookie to route to the correct session.

Requests with an unknown or expired `sessionId` (including `GET`/`DELETE`) are rejected with `404` and the standard JSON-RPC error `{"code":-32001,"message":"Session not found"}` — the same body the SDK transport itself produces, so clients behave consistently.

`POST server/discover` may be sent without a valid session: it is answered inline with the server capabilities even when no `mcp-session-id` is present or the one sent is stale (e.g. after a server restart).

A `DELETE /mcp` request with the `mcp-session-id` header or cookie discards the corresponding session, closing its transport and server. After deletion, any further request using that `sessionId` returns `404 Session not found`.

**Sessions live in memory only.** Restarting the server discards every session; clients that still hold the old `sessionId` will receive `404/-32001` until they re-`initialize`. OpenCode reconnects on its own triggers (MCP panel, config reload, or its periodic refresh) — after restarting this server, reconnect it via the OpenCode MCP panel (`/mcps`) or reload the OpenCode config if tools still show a failure.

| Method | Path | Description |
|--------|------|-------------|
| POST | `/mcp` | MCP JSON-RPC endpoint. `initialize` creates a new isolated session. |
| GET | `/mcp` | MCP SSE stream for an existing session (requires `mcp-session-id`). |
| DELETE | `/mcp` | Discards a session (requires `mcp-session-id` header or cookie). Returns `204`. |
| GET | `/mcp/health` | Health check: `{ status: 'ok', transport: 'streamable-http', mode: 'stateful' }`. |

## Development

```bash
# Run in development mode (both MCP + Express + Vite)
npm run dev

# Build for production
npm run build

# Run production build
npm start

# Run migrations
NODE_OPTIONS="--import tsx" npx knex migrate:latest --knexfile knexfile.ts

# Check migration status
NODE_OPTIONS="--import tsx" npx knex migrate:status --knexfile knexfile.ts

# Lint code
npm run lint

# Fix lint errors automatically
npm run lint:fix

# Format code with Prettier
npm run format

# Check code formatting
npm run format:check

# Run unit/integration tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run E2E tests (Playwright starts the server automatically)
npx playwright test
```

## Project Structure

```
issue-tracker-mcp/
├── src/
│   ├── index.ts              # Main entry (MCP + Express)
│   ├── http/                 # Express HTTP server
│   │   ├── index.ts          # Express app factory
│   │   ├── router.ts         # Route aggregator
│   │   ├── middleware/       # Error handler, request logger
│   │   ├── controllers/      # Project, Card, CardLink, Comment, Asset, Repository, Board controllers
│   │   └── routes/           # Route definitions
│   ├── services/             # Shared services layer
│   │   ├── FileSystem.ts     # File system operations
│   │   ├── projectService.ts # Project business logic
│   │   ├── repositoryService.ts # Repository business logic
│   │   ├── boardService.ts   # Board business logic (statuses, transitions, associations)
│   │   ├── cardService.ts    # Card business logic (project x board pair, status validation)
│   │   ├── cardLinkService.ts # Card relationship business logic
│   │   ├── commentService.ts # Comment business logic
│   │   ├── orphanCardCleanup.ts # Orphan 'creating' card cleanup job
│   │   └── assetService.ts   # Asset serving
│   ├── tools/                # MCP tool implementations
│   │   ├── CardReader.ts     # Read card tool
│   │   ├── CardCreator.ts    # Create card tool
│   │   ├── CardLister.ts     # List cards tool
│   │   ├── BoardLister.ts    # List boards tool (read-only)
│   │   ├── CardLinker.ts     # Link cards tool
│   │   ├── CardUnlinker.ts   # Unlink cards tool
│   │   ├── RepositoryAdder.ts # Add repository tool
│   │   ├── RepositoryLister.ts # List repositories tool
│   │   ├── RepositoryUpdater.ts # Update repository tool
│   │   ├── RepositoryRemover.ts # Remove repository tool
│   │   ├── FindProjectByRepository.ts # Find project by repository tool
│   │   ├── ProjectCreator.ts # Create project tool
│   │   ├── ProjectLister.ts  # List projects tool
│   │   ├── CommentAdder.ts   # Add comment tool
│   │   └── index.ts          # Tool registry
│   ├── db/
│   │   ├── config.ts         # Knex configuration
│   │   ├── client.ts         # Knex singleton instance
│   │   ├── index.ts          # Database exports
│   │   ├── migrations/       # Database migrations
│   │   │   ├── 20261024000001_create_projects.ts
│   │   │   ├── 20261024000002_create_cards.ts
│   │   │   ├── 20261024000003_create_comments.ts
│   │   │   ├── 20261210000004_add_creating_status_to_cards.ts
│   │   │   ├── 20261225000001_create_card_links.ts
│   │   │   ├── 20261227000001_create_repositories.ts
│   │   │   └── 20261228000001_create_boards.ts
│   │   └── models/
│   │       ├── project.ts    # Project CRUD operations
│   │       ├── card.ts       # Card CRUD operations
│   │       ├── cardLink.ts   # Card link CRUD operations
│   │       ├── board.ts      # Board/statuses/transitions/associations CRUD operations
│   │       ├── repository.ts # Repository CRUD operations
│   │       └── comment.ts    # Comment CRUD operations
│   ├── shared/
│   │   └── types.ts          # Shared TypeScript types
│   └── __tests__/            # Test utilities and setup
│       ├── test-utils.ts     # Test environment setup
│       └── test-db.ts        # Test database helpers
├── client/                   # Vue 3 + Vite frontend
│   ├── src/
│   │   ├── main.ts           # App entry
│   │   ├── App.vue           # Root component (Projects / Boards navigation)
│   │   ├── router.ts         # Vue Router
│   │   ├── api/client.ts     # Axios API client
│   │   ├── stores/           # Pinia stores (projects, cards, boards, repositories, UI)
│   │   ├── views/            # Page components (shared types come from @shared)
│   │   │   ├── ProjectDetail.vue # Project page (cards grouped by board)
│   │   │   └── BoardList.vue     # Boards management page
│   │   └── components/       # Reusable components
│   │       ├── BoardForm.vue     # Board editor (statuses + transitions matrix)
│   │       ├── ProjectBoards.vue # Board association section of a project
│   │       ├── CardLinks.vue     # Card relationships section
│   │       ├── RepositoryList.vue # Project repositories section
│   │       ├── MarkdownRenderer/  # Advanced markdown (Shiki, Mermaid, tasks)
│   │       └── ...
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── dist/                     # Compiled output (gitignored)
│   ├── index.js              # Server bundle
│   └── client/               # Vue build output
├── knexfile.ts              # Knex CLI configuration
├── package.json
├── tsconfig.json
├── jest.config.mjs          # Jest configuration
├── .gitignore
└── README.md
```

## Testing

The project includes comprehensive automated tests using **Jest** with **ts-jest**:

- **501 unit/integration tests** covering all models, tools, services and HTTP routes (including the board definition rules, the migration seed and the status transition validation)
- **36 E2E tests** (Playwright) covering critical user flows:
  - Create project → associate board → create card → add comment
  - Boards: create with custom statuses/transitions, associate to project, cards grouped by board, status select limited by transitions, edit board, delete/dissociation rules (blocked while cards exist)
  - Comment Markdown rendering (bold, inline code)
  - Markdown rendering: code blocks with syntax highlighting
  - Markdown rendering: code blocks with horizontal scrolling for long lines
  - Markdown rendering: Vue and unknown code languages
  - Markdown rendering: Mermaid diagrams
  - Markdown rendering: task lists (checked/unchecked)
  - Card status updates (todo → in_progress → done)
  - Card relationships (create, navigate, remove; hierarchy, blocking, cycle rejection)
  - Repositories (associate multiple repositories, list, remove, find project by remote url)
  - Attachment upload/download/delete (text and images)
  - Delete comment
  - Delete card
  - Delete project
  - Image asset serving
  - Navigation (back to projects list)
  - Project card counts update
- **86%+ code coverage** (statements, branches, functions, lines; the services and tools layers are at 96%+)
- **In-memory SQLite** for fast, isolated test execution
- Run `npm test` to execute all tests
- Run `npm run test:coverage` for detailed coverage report

## Data Directory

The MCP operates on `~/issue-tracker/` which contains:
- `projects/` - Project directories with cards
- `cards/` - Individual issue cards as markdown files
- `.data/` - SQLite database (`database.sqlite`)

### Comments File Structure

Comments are stored as markdown files in:
```
projects/{project-slug}/cards/{card-slug}/comments/{comment-id}.md
```

### Attachments

Attachments are stored as files in the card's directory (same folder as the `.md` file):
```
projects/{project-slug}/cards/{card-slug}/{filename}
```

Attachment metadata is stored in the `attachments` database table:

| Column | Type | Constraints |
|--------|------|-------------|
| `id` | INTEGER | PRIMARY KEY, AUTOINCREMENT |
| `card_id` | INTEGER | NOT NULL, FK REFERENCES cards(id) ON DELETE CASCADE |
| `filename` | TEXT | NOT NULL (nome armazenado no filesystem) |
| `original_filename` | TEXT | NOT NULL (nome original do upload) |
| `mime_type` | TEXT | NOT NULL |
| `size` | INTEGER | NOT NULL (bytes) |
| `created_at` | DATETIME | NOT NULL, DEFAULT CURRENT_TIMESTAMP |

Allowed MIME types: images (`image/*`), video (`video/mp4`, `video/webm`, `video/ogg`), text/office (`text/plain`, `text/markdown`, `text/csv`, `text/html`, `text/xml`, `application/pdf`, `application/json`, `application/javascript`, `application/xml`, `application/msword`, `application/vnd.openxmlformats-officedocument.*`, `application/vnd.ms-excel`, `application/vnd.ms-powerpoint`).

## License

ISC