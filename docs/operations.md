# Operating CollabAI

Use Node 24 and npm ci. The public site and health endpoint can run without provider credentials. For accounts, set Clerk’s publishable key before building Next and inject its secret at runtime in both services. Configure Gemini generation and embedding model IDs on the API. The local configuration script accepts masked secrets. Select models available in your Google project. The embedding adapter requests 768 dimensions.

## Containers

Create the two environment files from their examples. Set POSTGRES_PASSWORD in your shell to a long random URL-safe password and set NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY in the build environment. Run docker compose up --build. The browser connects to localhost:3000. Nginx routes /api to Express. Postgres data and local blobs use named volumes. The backend runs migrations before serving traffic. Use a single migration job for a multi-replica deployment. Set FRONTEND_ORIGIN to the public HTTPS origin. Use a TLS endpoint ahead of the proxy and restrict incoming traffic to that endpoint. Archive database and blob backups together. Restore into a separate installation and verify a saved board before switching traffic.

## Private data and costs

The API verifies Clerk bearer sessions. Board owners control share expiry and revocation. Share links expose the current canvas, its registered images and document. Share links are bearer credentials. PostgreSQL stores prompts and generation history. Gemini receives the requested prompt, selected document passages, image or bounded board context for the chosen operation. Uploaded text goes to the embedding provider for indexing. Keep log retention short and restrict access to backups. A permanent board deletion cascades through documents, indexed passages, snapshots and shares. Content-addressed files can outlive database records.

The default diagram/edit cost is one application credit. Document-grounded and image generation cost two. Chat, drafting, summarization and prompt enhancement use zero application credits but can consume provider quota. Local operation does not require AWS. The optional CloudFormation storage template creates an encrypted private bucket with staging expiry and restricted CORS. For deployment use an instance role restricted to that bucket and its required prefixes, grant secret access separately, and configure provider billing alerts. To decommission, first back up retained data, remove application access and then review the retained bucket before emptying or deleting it. Budget alerts do not cap charges.

### File cleanup and worker

Run `node --env-file=.env dist/jobs/cleanup.js` from backend after building to count unreferenced blobs older than one day. To remove those files, stop all application writers and workers and repeat with `--apply-offline`. Keep the dry run and removal on the same database and storage configuration. The optional Lambda entry point is `backend/dist/jobs/document-event.handler`; package it with the built shared and ai-engine workspaces and Linux runtime dependencies. Filter incoming S3 ObjectCreated notifications to document-jobs/ and .json. The API worker also drains pending jobs and recovers expired leases.

## Verification

Run npm run check, npm run test:e2e and npm run test:smoke. Use PLAYWRIGHT_CHANNEL=chrome for an installed Chrome or install Chromium with npx playwright install chromium. Run node --import tsx tests/ai-evaluation/run.ts for offline validation of 30 cases. Adding --live and loading backend/.env explicitly enables billable provider calls and writes measurements under .local/ai-evaluation. The grading corpus is isolated from application state.
