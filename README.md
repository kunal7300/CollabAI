## CollabAI

CollabAI is an AI-assisted whiteboard and document workspace. Create editable boards, turn prompts into diagrams, organize notes and documents, and ask questions about uploaded material. The public landing page is available without an account; boards and AI features require sign-in and configured services.

## Features

- **Whiteboards:** Excalidraw canvas with shapes, text, images, notes, emoji, autosave, version history, duplication, archiving, sharing, and exports.
- **AI assistance:** Gemini-powered editable diagrams, prompt improvement, writing help, image-to-diagram reconstruction, and suggested board changes that require approval before application.
- **Documents and search:** Rich-text editing, PDF/text/Markdown uploads, Gemini embeddings, and workspace-scoped retrieval with source references. Text-based PDFs are supported; scanned PDFs need OCR before indexing.
- **Accounts and credits:** Clerk authentication, private workspaces, credit reservations and ledger, and server-side authorization.

## Project structure

| Directory | Purpose |
| --- | --- |
| `frontend/` | Next.js, React, TypeScript, Tailwind CSS, and the canvas UI |
| `backend/` | Express API, PostgreSQL, Drizzle migrations, auth, and storage |
| `ai-engine/` | Gemini, LangChain, LangGraph, diagram generation, and retrieval |
| `shared/` | Types and validation schemas used by both services |
| `infrastructure/` | Local database, Docker, AWS templates, and setup scripts |
| `tests/` | Automated integration, browser, and evaluation checks |
| `docs/` | Setup, architecture, operations, and deployment guides |

The original [implementation plan](WhizBoard_IMPLEMENTATION_PLAN.md) and [UI references](references/) are retained as project inputs. [PROGRESS.md](PROGRESS.md) records implementation and verification history.

## Run locally

Use Node.js 24 LTS and npm from the repository root:

```powershell
npm ci
if (!(Test-Path frontend/.env.local)) { Copy-Item frontend/.env.example frontend/.env.local }
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Configure Clerk, Gemini, and PostgreSQL in the ignored environment files. On Windows, `.\infrastructure\scripts\configure-local.ps1` prompts for Clerk and Gemini values with masked secret entry; see [provider setup](docs/authentication.md). Keep secret keys out of `NEXT_PUBLIC_*` variables, commits, and screenshots.

For the bundled local PostgreSQL development database, set `DATABASE_URL=postgres://postgres@127.0.0.1:55433/postgres` and `DATABASE_POOL_SIZE=1` in `backend/.env`, then run:

```powershell
npm run dev:local
```

The local database includes pgvector, applies migrations, and persists under `.local/postgres`. To use Neon or another PostgreSQL server instead, set `DATABASE_URL`, apply migrations, and start the app:

```powershell
npm run db:migrate -w @collabai/backend
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The Express API listens on [http://localhost:5000/api/health](http://localhost:5000/api/health). Browser API requests use the frontend's same-origin `/api` proxy. The example configuration lets the public page and health endpoint run, but private boards need Clerk and PostgreSQL, and AI requests need Gemini.

## Verify

```powershell
npm run check       # lint, type checks, unit/integration tests, production builds
npm run test:e2e    # Playwright browser tests; requires browser dependencies
npm run test:smoke  # running-service smoke test
```

See [architecture](docs/development.md) and [operations](docs/operations.md) for the API, persistence, background jobs, and troubleshooting.

## Deployment

The included [Render Blueprint](render.yaml) deploys the Next.js web service and Express API on Render Free while keeping PostgreSQL in Neon. Follow the [free deployment guide](docs/free-deployment.md) for migrations, environment variables, service URLs, and verification. Render Free services can sleep when idle; uploads are stored in PostgreSQL because Render Free disks are ephemeral. AWS templates are provided for a separate setup and are not required for the Render deployment.

This free setup is suitable for testing and hobby use. Review the limits and security notes in the deployment guide before inviting users.
