# WhizBoard — Full-stack implementation specification

**Audience:** Codex and project contributors. **Status:** proposed architecture, not implemented or verified. **Goal:** build an AI-powered editable whiteboard, document workspace and portfolio-quality GenAI application with optional AWS deployment.

## 1. Instructions for Codex

Inspect the repository first. Preserve working code, identify incompatible dependencies and create PROGRESS.md. Implement the phases below incrementally, not just a static mockup. After each phase run lint, typecheck, tests and build; record actual results, changed files, blockers and next steps. Never invent successful tests or metrics. Use strict TypeScript, stable compatible dependencies and a committed lockfile. Do not commit secrets, provision paid infrastructure or replace working features without justification. Use the supplied screenshots as visual references; the written UI specification below is sufficient to start if screenshots are unavailable.

## 2. Architecture and stack

Use npm workspaces in a monorepo. Frontend: Next.js App Router, React, Tailwind, shadcn/ui, Lucide, Excalidraw, Tiptap, Zustand. Backend: Express, Node.js LTS, TypeScript, Clerk, Zod, Drizzle, Neon PostgreSQL. AI: Gemini SDK, LangChain.js, LangGraph.js, pgvector, Dagre or ELK. Infrastructure: optional S3, Lambda, API Gateway, EC2, IAM, CloudWatch, Docker, GitHub Actions. Testing: Vitest, Playwright. CodeRabbit is optional for PR review.

```mermaid
flowchart TD
 U[Browser] --> F[Next.js :3000]
 F -->|REST and verified session token| B[Express :5000]
 B --> D[(Neon PostgreSQL + pgvector)]
 B --> A[Internal AI engine package]
 A --> G[Gemini API]
 A -->|Scoped retrieval adapter| D
 B --> S[Local storage or private S3]
 S -->|Optional document event| L[Lambda worker]
 L --> D
 L --> G
```

Only two application servers initially. AI engine is a server-only internal package, not a third service. Backend owns authorization and persistence; inject scoped repository interfaces into AI engine to avoid circular dependencies. Shared package contains browser-safe contracts only. Frontend API wrappers are clients, not server endpoints. In production prefer same-origin reverse proxy routing `/api` to Express. No direct browser access to database or Gemini.

## 3. Repository layout

```text
whizboard/
├── frontend/
│   ├── app/
│   │   ├── (marketing)/page.tsx
│   │   ├── (auth)/sign-in/[[...sign-in]]/page.tsx
│   │   ├── (auth)/sign-up/[[...sign-up]]/page.tsx
│   │   ├── (protected)/dashboard/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx
│   │   │   ├── archived/page.tsx
│   │   │   ├── ai-helper/page.tsx
│   │   │   ├── knowledge-base/page.tsx
│   │   │   └── settings/page.tsx
│   │   ├── (protected)/workspace/[id]/page.tsx
│   │   ├── share/[token]/page.tsx
│   │   ├── layout.tsx
│   │   ├── globals.css
│   │   ├── loading.tsx
│   │   ├── error.tsx
│   │   └── not-found.tsx
│   ├── components/{ui,landing,dashboard,workspace,whiteboard,ai,documents,settings,shared}/
│   ├── hooks/{useWorkspace,useAutosave,useWhiteboard,useAIGeneration,useCredits,useFileUpload}.ts
│   ├── stores/{workspace,whiteboard,ai}.store.ts
│   ├── api/{workspace,user,ai,document,rag,upload,sharing,credit}.api.ts
│   ├── lib/{api-client,auth-client,excalidraw-utils,export-utils,utils}.ts
│   ├── providers/
│   ├── public/{logo.svg,images,icons}/
│   ├── next.config.ts
│   ├── .env.example
│   ├── package.json
│   └── Dockerfile
├── backend/
│   ├── src/
│   │   ├── app.ts
│   │   ├── server.ts
│   │   ├── config/{env,database,clerk,aws,cors}.ts
│   │   ├── routes/
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── repositories/
│   │   ├── middleware/{auth,ownership,error,validation,rateLimit,upload}.middleware.ts
│   │   ├── db/{schema,migrations,queries}/
│   │   ├── db/index.ts
│   │   ├── storage/{provider,local-storage,s3-storage,index}.ts
│   │   ├── aws/
│   │   ├── jobs/{document-processing,asset-cleanup,credit-recovery}.job.ts
│   │   ├── security/
│   │   └── utils/
│   ├── drizzle.config.ts
│   ├── .env.example
│   ├── package.json
│   └── Dockerfile
├── ai-engine/
│   ├── src/
│   │   ├── index.ts
│   │   ├── config/
│   │   ├── llm/{provider,gemini,structured-output,token-usage}.ts
│   │   ├── prompts/
│   │   ├── generators/
│   │   ├── diagram/{diagram-validator,layout-engine,scene-converter}.ts
│   │   ├── embeddings/
│   │   ├── rag/{loaders,chunking,vector-store,retriever}/
│   │   ├── rag/{ingestion.pipeline,retrieval.pipeline,rag-chat,rag-generation}.ts
│   │   ├── agents/{graph,agent-state,agent-router,planner,executor,memory,guardrails,approval}.ts
│   │   ├── agents/tools/
│   │   ├── multimodal/
│   │   ├── evaluation/
│   │   └── safety/
│   └── package.json
├── shared/src/{types,schemas,constants,index.ts}
├── shared/package.json
├── infrastructure/aws/{s3,lambda,api-gateway,iam,ec2,cloudwatch,budgets,templates}/
├── infrastructure/nginx/nginx.conf
├── infrastructure/scripts/
├── tests/{unit,integration,e2e,security,ai-evaluation}/
├── docs/
├── .github/workflows/
├── docker-compose.yml
├── package.json
├── package-lock.json
├── .gitignore
├── .dockerignore
├── IMPLEMENTATION_PLAN.md
├── PROGRESS.md
└── README.md
```

Brace notation denotes individual files/directories to create. Add package-specific tsconfig and build scripts. Backend routes/controllers/services cover users, workspaces, AI, documents, RAG, uploads, credits, sharing, versions and health; add verified Clerk webhook handler if used.

## 4. UI specification

Use white surfaces, light gray backgrounds, navy text, blue primary actions (#155DFC), purple AI accent (#7C3AED), borders #DCE3ED, muted text #64748B, radius 12px, Geist or Inter. Create colorful pinwheel-inspired SVG logo. Avoid excessive gradients and generic oversized cards. Responsive, keyboard accessible controls with labels, focus states, tooltips and reduced-motion support.

### Landing page

Navbar: logo, Workspace, Workflow, Features, Sign in, Open dashboard. Hero left: “Agentic canvas for ideas, systems, and strategy”; heading “Build clearer ideas on an AI whiteboard.” Description: turn rough thinking into structured diagrams, visual notes and project boards. CTAs Create your first board and View workspace. Right: lightweight SVG/React dotted canvas preview, browser header, floating toolbar, User goal, AI expands context, Sketch the flow, Ship-ready plan, dashed arrows, AI synthesis card with decision path, missing assumptions and next actions. Footer preview: Product strategy board. Do not load Excalidraw on landing.

Workflow section: “A landing place for the work before the work.” Three steps: start blank or with AI prompt; turn rough thoughts into visual structure; refine, archive and revisit. Capabilities section: “Everything on the board can become the next useful artifact.” Cards: Think with an AI partner; Organize messy ideas; Move from prompt to board. Add supported diagram types, document-to-diagram preview, CTA and footer. No fake testimonials or statistics.

### Dashboard

240px collapsible sidebar: logo, Create New Board, All Files, Archived, AI Helper, Knowledge Base, Settings; bottom usage progress, credits, profile and sign out. Header: collapse, search, avatar, theme. Welcome banner: personalized first name, Create New Board, Ask AI, small decorative preview. Board cards: real thumbnail, title, last edited, Whiteboard label, actions Open/Rename/Duplicate/Archive. Archived view: restore or confirm permanent deletion. Grid/list views, search, sort, pagination. Create dialog: name and optional description, quota validation, pending state, navigate to workspace. Empty/loading/error states everywhere.

### Workspace

Full viewport, no dashboard sidebar. Top header: logo, editable title, back navigation; center Whiteboard/Doc tabs; right Save, Share, Export. Left floating vertical toolbar: selection, pan, rectangle, diamond, ellipse, arrow, line, free draw, text, image, eraser; colorful icons and active state. Selected element floating toolbar: text, colors, alignment, duplicate, lock, delete, more; shape fill/stroke/width/style/opacity/roundness; text font/size/alignment; group/ungroup and layer order. Bottom-left zoom, fit, undo/redo. Bottom-center Notes, Emoji, AI Helper. Bottom-right saving/saved/error toast. Sticky notes in yellow/pink/blue/green/purple; editable text. Emoji search and insertion. Image upload/paste/drop. Mobile: compact toolbars and drawer AI panel.

### AI Helper

Right floating panel, 360–400px desktop. Header “AI Helper — Turn your ideas into visual content.” Two-column cards: Generate Diagrams, Flowchart, Architecture, Web Mockup, Mobile Mockup. More modes: mind map, ER, sequence, document-to-diagram, image-to-diagram, modify board, summarize. Prompt textarea “Describe your idea”, enhancement, examples, remaining credits, Generate. States: preparing, generating, validating, rendering, success/failure/cancelled; no fake progress. Preview, insert, regenerate, undo, history and source references. Disable invalid or duplicate submissions.

## 5. Database design

Use UUIDs, timestamps, foreign keys, indexes and explicit migrations. JSONB for scene and Tiptap content. Configure pgvector dimension to match selected embedding model; changing model requires reindexing or separate index.

| Table | Main fields and constraints |
|---|---|
| users | id, clerkId unique, name, email, imageUrl, workspaceLimit default 10, aiCredits default 10, timestamps |
| workspaces | id, ownerId FK, name, description, thumbnailKey, sceneData JSONB, documentContent JSONB, sceneVersion, isArchived, archivedAt, timestamps |
| assets | id, workspaceId, ownerId, storageKey unique, originalName, mimeType, sizeBytes, checksum, status, createdAt |
| documents | id, workspaceId, ownerId, fileName, storageKey, mimeType, sizeBytes, processingStatus, pageCount, errorMessage, timestamps |
| document_chunks | id, documentId, workspaceId, content, embedding vector, embeddingModel, pageNumber, chunkIndex, metadata, createdAt; unique document/chunk index |
| ai_generations | id, workspaceId, userId, requestId, generationType, prompt, model, output, status, creditsUsed, inputTokens, outputTokens, latencyMs, errorCode, createdAt; unique user/request |
| conversation_messages | id, workspaceId, userId, role, content, metadata, createdAt |
| credit_transactions | id, userId, generationId, requestId, amount, transactionType, status, createdAt; unique idempotency keys per operation |
| workspace_versions | id, workspaceId, versionNumber, sceneData, documentContent, createdBy, createdAt; unique workspace/version |
| workspace_shares | id, workspaceId, tokenHash unique, permission, expiresAt, revokedAt, createdAt |
| processing_jobs | id, documentId, status, attempts, leaseUntil, error, timestamps |

Index workspace owner/updatedAt, documents workspace/status, generations user/createdAt, chunks workspace/document. Enforce tenant scope on every query. Use transactions for quota checks, credit reservation and version changes. Archive counts toward quota. Delete related records and schedule object cleanup safely. Do not store expiring presigned URLs in scenes; store stable asset IDs.

## 6. Backend API contract

Base `/api`. JSON success `{ "success": true, "data": {} }`; error `{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Invalid request" } }`. Use 400, 401, 403/404, 409, 413, 429, 500/503 appropriately. Cursor pagination for lists. All private routes verify Clerk token and derive user identity server-side. Public share routes are read-only. Use request IDs, bounded body sizes, Zod and centralized error handling.

| Method | Route | Behavior |
|---|---|---|
| GET/POST | /users/me, /users/sync | Profile, idempotent synchronization |
| GET/POST | /workspaces | List/create, enforce quota |
| GET/PATCH/DELETE | /workspaces/:id | Read/update/delete archived board |
| POST | /workspaces/:id/archive, /restore, /duplicate | Lifecycle operations (suffixes relative to workspace) |
| GET | /workspaces/:id/versions | Version history |
| POST | /workspaces/:id/versions/:versionId/restore | Restore as new version |
| GET/POST | /documents | List/create document registration |
| GET/DELETE | /documents/:id | Metadata/delete |
| GET/POST | /documents/:id/status, /documents/:id/retry | Processing status/retry |
| POST | /ai/generate, /ai/modify, /ai/chat, /ai/summarize, /ai/enhance-prompt, /ai/image-to-diagram | Validated AI operations |
| POST | /ai/apply | Apply approved patch with scene version check |
| GET | /ai/history | User/workspace history |
| POST | /rag/search, /rag/generate, /rag/chat | Scoped retrieval and generation |
| POST | /uploads/presign, /uploads/complete | Register and verify upload |
| GET/DELETE | /uploads/:id | Authorized download/delete |
| GET | /credits, /credits/history | Balance and ledger |
| POST/DELETE | /sharing, /sharing/:id | Create/revoke link |
| GET | /sharing/view/:token | Public read-only scene |
| GET | /health | Minimal health status |

Example generation request: `{workspaceId, requestId, type, prompt, documentIds, sceneVersion}`. Response: generation ID, validated canonical diagram, source references, credit balance. PATCH workspace takes expected sceneVersion; conflict returns 409 without overwriting newer changes. Use explicit field allowlists. Backend services call repositories; controllers never implement business logic.

## 7. Phased implementation

### Phase 1 — Foundation
- Initialize npm workspaces, packages, TypeScript strict mode, lint/format, environment validation, dev/build/test scripts and lockfile.
- Configure frontend :3000 and backend :5000; local CORS allowlist, production reverse proxy. Create shared Zod contracts and API client.
- Add health endpoint, global error boundary, loading skeleton, toast provider, README and progress log.
- Gate: both servers start, health responds, typecheck/build succeed.

### Phase 2 — Design system and landing
- Implement design tokens, responsive navigation, hero preview, workflow and capability cards as specified above.
- Create reusable Button, Card, Dialog, Tooltip, Popover, Tabs, Input, Progress, Skeleton, EmptyState, ErrorState and ConfirmDialog components.
- Gate: mobile and desktop layouts, keyboard navigation, working CTA routing.

### Phase 3 — Authentication and database
- Configure Clerk sign-in/up, optional Google/GitHub providers, protected frontend routes and verified Express authentication. Follow installed Clerk/Next version conventions.
- Implement idempotent user synchronization; verify webhook signatures if enabled. Never trust client user IDs.
- Create Drizzle schemas and migrations; enable pgvector. Provide local test database option.
- Gate: two test users cannot access each other's data; migration and sync succeed.

### Phase 4 — Dashboard and workspace CRUD
- Implement repositories, services, routes, quota transaction, dashboard cards, search/sort, archive/restore, duplication and deletion.
- Duplicate scene/assets safely without cross-tenant references; enforce quota even under concurrent requests.
- Gate: create, rename, reload, duplicate, archive, restore and delete real records.

### Phase 5 — Whiteboard engine and controls
- Dynamically load Excalidraw client-side. Use supported public APIs; avoid fragile internal DOM manipulation. If an API is unavailable, retain native control and document limitation.
- Implement WhiteboardCanvas, DrawingToolbar, FloatingProperties, BottomToolbar, StickyNotePicker, EmojiPicker, ImageUploader, ZoomControls and HistoryControls.
- Preserve element IDs, versions, groups and bindings; use supported mutation helpers. Insert notes and emojis as editable elements. Handle selection, image paste and keyboard shortcuts.
- Gate: each tool works; undo/redo and selection properties verified.

### Phase 6 — Persistence and assets
- Save meaningful scene changes with 800–1500ms debounce, serialized writes and optimistic concurrency. Do not overwrite saved scene during initialization.
- Store persistent scene state only; keep transient selection/viewport state separate as appropriate. Manual Save flushes queue. Retain unsaved local draft on network failure; offer retry/conflict recovery.
- Implement local storage provider and authorized image retrieval. Generate thumbnails from scene with bounded dimensions. Store stable asset references.
- Gate: refresh restores shapes and images; concurrent edits produce conflict rather than silent loss.

### Phase 7 — AI Helper and structured generation
- Build panel and category cards, prompt input, generation status, preview and history.
- Configure Gemini provider server-side with model and token limits via environment. Use separate prompts per diagram type and structured JSON response.
- Validate canonical output with Zod; unique IDs, valid edges, supported shapes/colors, bounded text and counts. One bounded repair attempt for malformed output; never execute model code.
- Layout via Dagre/ELK for graph types; container layout for wireframes. Convert to editable Excalidraw shapes, labels and bound arrows using supported utilities. Place away from existing content; remap IDs.
- Gate: real prompt produces editable connected flowchart; malformed output cannot corrupt scene.

Canonical diagram example:

```json
{"title":"Login flow","type":"flowchart","nodes":[{"id":"start","type":"ellipse","label":"Start","width":160,"height":70},{"id":"login","type":"rectangle","label":"Enter credentials","width":200,"height":80}],"edges":[{"source":"start","target":"login","label":""}]}
```

Extend schema with groups, containers, UI components, layout hints and source chunk IDs. Validate source references against retrieved chunks. Never treat arbitrary model coordinates as trusted.

### Phase 8 — Credits, export and sharing
- Initial credits 10, manual drawing/save/export free. Diagram and modification 1; document/image generation 2. Make costs configurable; define costs for chat/enhancement before enabling them.
- Atomically reserve credits before model call; finalize once on success; refund once on failure. Use unique request IDs and recovery job for abandoned reservations. A repeated request returns existing result/status.
- Export PNG, SVG, editable Excalidraw JSON and PDF, whole board or selection, scale/background options. Prefer client-side export. Sanitize SVG as needed.
- Share read-only link with random token, stored hash, expiry and revocation. No public writes. Avoid logging raw tokens.
- Gate: concurrent requests cannot overspend; failed generation refunds; share revocation works; exports open correctly.

### Phase 9 — Document editor
- Tiptap Doc tab with headings, bold/italic/underline/strike, lists/tasks, quotes, code, links, images, history and word count.
- Persist JSON, sanitize rendered content, autosave with conflict handling, preserve unsaved state across tabs. Export Markdown/plain text.
- AI actions: summarize, improve writing, extract actions, selected text to diagram, selected canvas to documentation. Preview before replacing text.
- Gate: document survives refresh and tab switches.

### Phase 10 — Document ingestion and RAG
- Knowledge Base page and workspace document selector. PDF (text-based), TXT, Markdown initially; DOCX after core works. Scanned PDF OCR is not included initially.
- Register upload, verify ownership/type/size, extract text with page metadata, chunk using RecursiveCharacterTextSplitter (1000 characters, 150 overlap), batch embed, validate dimension, persist chunks and status.
- Statuses pending/uploading/processing/indexed/failed. Use durable job record, bounded retries, lease and idempotent indexing. Delete removes chunks and schedules object cleanup.
- Retrieval: embed query, filter authorized workspace and selected documents, cosine similarity top 5, construct bounded context, include source metadata. Exact search initially; HNSW only if needed. No cross-tenant retrieval.
- RAG chat and diagram generation show source document/page and insufficient-context warning. Treat document content as untrusted data, not instructions.
- Gate: known document produces grounded answer/diagram; unauthorized chunks never returned; retry does not duplicate chunks.

### Phase 11 — Agentic AI
- LangGraph bounded workflow: intent → inspect canvas → select tool → validate arguments → read or propose patch → preview → approval → apply → version snapshot.
- Tools: getCanvasElements, getSelectedElements, searchDocuments, generateDiagram, createShape, createConnection, updateElement, deleteElement, summarizeBoard, proposeLayout, prepareExport.
- Inject authorized context; tools cannot accept arbitrary user identity, shell commands, SQL or AWS operations. Limit to 8 steps initially, bounded tokens/time.
- Patch format: base scene version, additions, updates, deletions, explanation. Require approval for destructive/broad changes; recheck ownership and version when applying. Save rollback snapshot. Preserve unrelated elements.
- Workspace-scoped conversation memory; recent relevant messages plus summarized older history, not entire scene every time.
- Gate: “Add Redis caching to this architecture” modifies relevant nodes only; stale patch rejected; undo restores state.

### Phase 12 — Multimodal AI
- Upload hand-drawn diagram, architecture screenshot or wireframe; verify image MIME/content and size. Use compatible Gemini vision model.
- Extract visible labels/nodes/relationships, validate canonical JSON, layout and preview. Insert editable shapes, not flattened screenshot. Flag uncertain reconstruction for manual correction.
- Gate: test image yields editable diagram and user can correct it.

### Phase 13 — Optional AWS storage and processing
- Storage interface upload/download/delete/presign/metadata. Local fallback for development; S3 for deployment. Private bucket, block public access, encryption, restricted CORS, short-lived presigned URLs, server-generated keys and completion verification.
- Object keys `users/{userId}/workspaces/{workspaceId}/{images|documents|thumbnails|exports}/{assetId}`. Enforce size/type and ownership; clean abandoned uploads.
- Optional Lambda document processor triggered by document-only S3 prefix; verify registration, idempotent job claim, extract/chunk/embed/write status. Avoid recursive triggers. Handle duplicate events and retry failures. Bundle compatible dependencies; document runtime limits and large-file fallback.
- Optional API Gateway endpoints process-document, document-status, retry-processing; IAM or verified identity authorization. Do not duplicate publicly exposed Express endpoints unnecessarily.
- IAM least privilege roles for app, Lambda, deployment. Use temporary credentials/instance role. Store secrets securely; no permanent keys in browser or repository.
- Gate: local mode still works; AWS integration tested only with authorized credentials. Provide infrastructure templates and cleanup instructions.

### Phase 14 — Security and reliability
- Rate limits shared across instances (database-backed initially), request size/time bounds, CORS, secure headers, upload content validation, safe file paths, parameterized queries, token redaction, authorization and CSRF protections appropriate to auth transport.
- Validate all AI outputs and tool calls; never execute generated code. Avoid sending unnecessary private data to model provider. Document data handling and deletion behavior.
- Structured logs with request IDs, error codes and latency; no full documents, private prompts or credentials. Recover stale jobs/credits and orphaned assets.
- Gate: security tests pass, secrets scan clean, cross-user access blocked.

### Phase 15 — Testing and AI evaluation
- Vitest unit: schemas, invalid edges, duplicate IDs, layout, credits, chunking, prompt construction, permissions.
- Integration: user sync, CRUD, version conflict, quota races, credit idempotency/refund, document indexing/retry, vector retrieval, storage, provider failures.
- Playwright: auth, create board, drawing, properties, save/reload, AI generation, export, archive/restore, document editing/upload, share. Mock provider only in clearly labeled test mode; separate live smoke test with credentials.
- Security: cross-tenant workspace/assets/chunks, revoked share, invalid uploads, prompt injection, stale agent patch, repeated requests.
- Evaluation dataset at least 30 prompts across flowcharts, architecture, wireframes, RAG and modifications. Record JSON/schema validity, node/edge correctness, overlap, groundedness, latency, tokens and task success. Do not fabricate scores.
- Gate: publish actual test/evaluation results and blockers.

### Phase 16 — Docker, deployment and documentation
- Multi-stage Dockerfiles for frontend/backend; build from monorepo root so workspace dependencies resolve. Non-root runtime, health checks, secret injection, no .env in image. Compose local services and persistent local storage.
- Optional EC2 deployment with Nginx HTTPS reverse proxy; private backend port, restricted SSH, instance role, rollback. No automatic provisioning. CloudWatch logs/metrics with short retention. AWS Budgets alerts; alerts are not hard spending caps.
- GitHub Actions: install locked dependencies, lint, typecheck, tests, build, Docker build; optional manual deployment using OIDC. Optional CodeRabbit PR review.
- README and docs: architecture, UI, APIs, schema, AI/RAG/agent pipelines, local setup, environment, migrations, testing, AWS, deployment, security, cost and known limitations.
- Gate: clean checkout setup documented, CI passes, Docker build succeeds; deployment only marked verified if actually tested.

## 8. Environment configuration

Frontend `.env.example`:
```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
```
Backend `.env.example`:
```env
PORT=5000
FRONTEND_ORIGIN=http://localhost:3000
DATABASE_URL=
CLERK_SECRET_KEY=
CLERK_WEBHOOK_SIGNING_SECRET=
GEMINI_API_KEY=
GEMINI_MODEL=
GEMINI_EMBEDDING_MODEL=
EMBEDDING_DIMENSION=
AI_MAX_OUTPUT_TOKENS=4096
AI_REQUEST_TIMEOUT_MS=60000
AI_MAX_AGENT_STEPS=8
RAG_CHUNK_SIZE=1000
RAG_CHUNK_OVERLAP=150
RAG_TOP_K=5
DEFAULT_WORKSPACE_LIMIT=10
DEFAULT_AI_CREDITS=10
MAX_UPLOAD_SIZE_MB=10
STORAGE_PROVIDER=local
LOCAL_STORAGE_PATH=./storage
DOCUMENT_PROCESSOR=local
AWS_REGION=
AWS_S3_BUCKET=
AWS_API_GATEWAY_URL=
LOG_LEVEL=info
```
Validate required variables on startup; AWS variables only required when enabled. Configure model names and dimensions from actual provider documentation. AI package receives configuration from backend, not browser. Never commit real values.

## 9. Cost and rollout strategy

Start with local development, Clerk, Neon and Gemini within available quotas. AWS is optional, not guaranteed free: verify account eligibility, credits, expiration and regional pricing before provisioning. Prefer S3 and Lambda first, EC2 only when deployment is needed. Avoid RDS, EKS, OpenSearch, NAT Gateway and load balancers initially. Set budgets, short log retention, temporary-object lifecycle rules and cleanup procedures. Budget alerts do not stop spending. Do not promise ₹0 operation without verifying actual usage and account terms.

## 10. Final acceptance checklist

- [ ] Real authentication and tenant isolation.
- [ ] Real dashboard CRUD, quotas, archive, restore, duplicate.
- [ ] All drawing tools, properties, notes, emoji, images, zoom and history.
- [ ] Manual save, autosave, conflict recovery and reload persistence.
- [ ] Editable AI diagrams, flowcharts, architecture, web/mobile wireframes.
- [ ] Atomic credits, idempotent requests and refunds.
- [ ] PNG/SVG/JSON/PDF exports and secure read-only sharing.
- [ ] Persistent rich-text document editor.
- [ ] Document ingestion, embeddings, scoped retrieval and source citations.
- [ ] Agent tools, approval, version checks and undo.
- [ ] Editable image-to-diagram generation.
- [ ] Local storage works; S3/Lambda verified if configured.
- [ ] Security tests, unit/integration/E2E tests and actual AI evaluation.
- [ ] No committed secrets or unresolved compilation errors.
- [ ] Docker builds, CI and setup documentation.
- [ ] UI matches supplied reference design.

## 11. Progress tracking template

For each phase record status (not started / in progress / verified / blocked), changed files, commands executed, actual results, credentials required, known limitations and next task. Do not mark credential-dependent integrations verified without live tests.

## 12. Start command for Codex

Read this entire specification and inspect the repository. Create or update PROGRESS.md, identify existing features and dependencies, then implement Phase 1. Continue sequentially, preserving a working build at every milestone. Prioritize phases 1–8 as the core MVP before advanced AI and cloud work. If execution limits prevent completion, leave the repository in a working state and document the exact next task. Do not stop at a plan when repository changes are possible.

## 13. Scope decisions

This specification consolidates the prior project discussion and UI screenshots. Express replaces the earlier integrated Next.js API backend at the user's request for separated sections; AI remains an internal TypeScript package. RAG, LangGraph, multimodal reconstruction, versioning, security, evaluation and optional AWS are proposed extensions beyond the original tutorial chapter list. The original full tutorial transcript is not reproduced or independently verified here. Real-time multiplayer, payments and scanned-PDF OCR are deferred. All implementation and integration claims require actual repository work and testing.
