# CollabAI
An editable AI whiteboard and document workspace. See [progress](PROGRESS.md) for implemented features and verified gates.
## Run locally
Use Node.js 24 LTS and npm. From the repository root:
```powershell
npm ci
Copy-Item frontend/.env.example frontend/.env.local
Copy-Item backend/.env.example backend/.env
npm run dev
```
Open http://localhost:3000. The Express API listens on http://localhost:5000/api and exposes GET /health. The public landing page and liveness check work with the example configuration. Development uses a single allowed browser origin. For production set NEXT_PUBLIC_API_URL=/api before building and route /api through the reverse proxy.
## Verification
Run `npm run check` for lint, strict type checking, unit/integration tests, and the production build. See [architecture](docs/development.md). Keep secret values in ignored environment files.
