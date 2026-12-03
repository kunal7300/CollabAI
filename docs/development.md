# Architecture

The Next.js App Router serves the landing page, dashboard, editor, and read-only shares. The browser sends its Clerk session token to Express. The shared package validates request and response shapes. All private storage and model calls originate from the backend.

## Persistence

PostgreSQL holds users, workspaces, historical scenes and documents, document chunks, indexing jobs, upload registrations, generation history, chat messages, credit reservations, rate windows and hashed share tokens. Drizzle migrations live in backend/src/db/migrations. Run npm run db:migrate -w @collabai/backend before serving a new database. Review generated SQL before applying schema changes to an existing database.

The editor serializes changes with a base version. A successful transaction saves a snapshot and advances the version. A conflicting session retains its IndexedDB draft. Shared links resolve through a hash and expiry check on each fetch. Images are stable registration IDs that resolve to owner-scoped bytes. Duplicated boards receive their own image registrations.

## API

All endpoints begin with /api. GET /health is public. The public sharing/view endpoints accept a share token. Private requests require an Authorization bearer token. JSON responses include a success flag with either data or an error code and message.

- /users/me and /users/sync resolve the verified profile.
- /workspaces supports list, creation, versioned update and archive-first deletion. Its child routes support duplication, archiving, restoration and version history.
- /uploads registers uploads, accepts or verifies image bytes, finalizes registrations and serves private files. /sharing creates or revokes read-only links.
- /ai handles diagram generation, image reconstruction, writing assistance, prompt enhancement, chat, modification proposals and explicit approval. /credits shows balance and ledger.
- /documents accepts PDF, plain text and Markdown uploads and exposes processing status, retry and deletion. /rag supports scoped search, chat and diagram generation.

## AI flows

Diagram generation reserves credits, validates a canonical graph, attempts one repair when needed, and records the outcome. Failure refunds the reservation. The frontend lays out and inserts native editable elements after preview. The agent receives a bounded summary of scene elements, validates its patch, then checks ownership and scene version again on approval.

Document extraction preserves page numbers. LangChain splits text into 1,000-character chunks with 150-character overlap. Gemini embeddings are validated at 768 dimensions. Vector search filters the selected workspace, documents and embedding model, then returns up to five passages. Changing embedding models requires reindexing documents. Text-based PDFs are supported; scanned pages require external OCR.

See [operations](operations.md) for local containers, data handling, verification and cleanup.
