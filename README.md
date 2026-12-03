# CollabAI
An editable AI whiteboard and document workspace. See [progress](PROGRESS.md) for implemented features and verified gates.
## Run locally
Use Node.js 24 LTS and npm. From the repository root:
```powershell
npm ci
if (!(Test-Path frontend/.env.local)) { Copy-Item frontend/.env.example frontend/.env.local }
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
npm run dev
```
Open http://localhost:3000. The Express API listens on http://localhost:5000 and exposes GET /api/health. The public landing page and liveness check work with the example configuration. Browser API requests use the same-origin /api proxy.
## Verification
Run `npm run check` for lint, strict type checking, unit/integration tests, and the production build. See [architecture](docs/development.md) and [operations](docs/operations.md). Keep secret values in ignored environment files.

## Local database and sign-in
For a single-user development installation, set DATABASE_URL to postgres://postgres@127.0.0.1:55433/postgres and DATABASE_POOL_SIZE to 1 in backend/.env. Run `npm run dev:local` to start an embedded PostgreSQL database with pgvector, apply migrations, and run both servers. Data persists under .local/postgres. For Neon or a separate PostgreSQL server, run the documented migration and use `npm run dev`.

On Windows, run `.\infrastructure\scripts\configure-local.ps1` from PowerShell to enter your Clerk and Gemini configuration. Secret entry is masked and written to the Git-ignored environment files. See [provider setup](docs/authentication.md).

For a free public test deployment using Render and Neon, see [deployment setup](docs/free-deployment.md).
