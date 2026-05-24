# TaskFlow

A full-stack Kanban productivity app — boards, columns, tasks, subtasks, tags, drag-and-drop, import/export, and a command palette.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)
- Frontend: React 19, Vite, TailwindCSS, shadcn/ui, Framer Motion, @hello-pangea/dnd

## Where things live

- DB schema: `lib/db/src/schema/` (boards, categories, tasks, subtasks, tags, task-tags)
- OpenAPI spec: `lib/api-spec/openapi.yaml`
- API routes: `artifacts/api-server/src/routes/` (boards, categories, tasks, subtasks, tags, stats)
- Frontend pages: `artifacts/taskflow/src/pages/`
- Frontend components: `artifacts/taskflow/src/components/`

## Architecture decisions

- Contract-first API: OpenAPI spec → Orval codegen → React Query hooks + Zod validators
- Boards have default 4 columns (Ideas/Todo/In Progress/Done) on creation
- Tasks carry both `categoryId` and `boardId` for efficient cross-board queries
- `task_tags` is a join table for many-to-many task-tag relationship
- All drag-and-drop uses `@hello-pangea/dnd` on the frontend; position integers track order on the server

## Product

- Dashboard with live stats (boards, tasks, completion rate, overdue, priority breakdown)
- Kanban board view with drag-and-drop between columns
- Rich task detail sheet (status, priority, description, markdown notes, subtasks, tags, due date)
- Import boards from JSON (paste or drag-drop file) with preview + merge/replace modes
- Export any board as JSON
- All-tasks view with search, filter by priority/board/tag/archived
- Tag management with color picker
- Command palette (Cmd+K) for quick navigation
- Dark/light mode toggle

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Always run codegen after changing `lib/api-spec/openapi.yaml`
- `@hello-pangea/dnd` has peer dep warnings for React 19 but works correctly
- Board creation automatically creates 4 default columns
- Tasks use position integers — reorder calls update all positions in a category

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
