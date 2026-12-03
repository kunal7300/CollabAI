# CollabAI implementation progress

## Phase checkpoints

| Phase | Implementation and verification |
|---|---|
| 1. Foundation | npm workspaces, locked dependencies, strict TypeScript, health endpoint and local environment. Lint, type checks, four tests, production build and two-server smoke test passed. |
| 2. Design | Responsive landing page, design system and supplied reference layouts. Two viewport navigation tests passed. |
| 3. Accounts and database | Clerk integration, profile synchronization, PostgreSQL, Drizzle migrations and pgvector. Six tests passed. An interactive Clerk session still requires rotated credentials. |
| 4. Dashboard | Board CRUD, searchable cursor pagination, archive, duplication, quota and scene versions. Eight tests passed. |
| 5. Canvas | Excalidraw, native properties, local fonts, editable notes, emoji and drawing tools. Chrome verified rectangle drawing and undo/redo. |
| 6. Persistence | Serialized autosave, optimistic version checks, IndexedDB drafts, private file registration and board previews. Eleven tests passed. |
| 7. Generation | Server-side Gemini, schema validation and bounded repair, editable layout, insertion and generation history. Fourteen tests passed with a test provider. |
| 8. Credits and distribution | Credit reservations and recovery, expiring revocable share links and four export formats. Fifteen tests passed. Chrome checked the downloaded files. |
| 9. Document editor | Tiptap, JSON persistence, safe links, Markdown and text export, previewed writing assistance and document-to-diagram. |
| 10. Retrieval | PDF and UTF-8 extraction, leased processing jobs, Gemini embeddings and scoped vector search with page references. Integration tests indexed a known source and checked tenant isolation. |
| 11. Agent changes | LangGraph tool selection, scoped context, editable proposals, explicit approval, rollback snapshots and stale-version rejection. Integration tests exercised preview and approval. |
| 12. Image reconstruction | Registered private images are passed to Gemini with the requested diagram type. Fixture-backed integration verified the resulting editable nodes and two-credit charge. |
| 13. Storage | Local content-addressed storage, private S3 upload policies, registration checks, document event handler and private bucket template. Live AWS remains unverified. |
| 14. Reliability | Database-backed rate windows, request IDs, bounded inputs, tenant checks, orphan cleanup command and credit recovery. |
| 15. Evaluation | 30 offline-validated scenarios across flowcharts, architecture, wireframes, retrieval and modifications. Live scoring requires a configured Gemini account. |
| 16. Delivery | Multi-stage images, local Compose stack, CI workflow and deployment instructions. No deployment was requested or performed. |

Phases 9–16 share a combined verification run. Individual historic build results for those phases are unavailable. The latest local unit/integration run passed 22 tests across 11 files. The 30-case evaluation preflight made zero provider calls. Live authentication, real Gemini output quality, hosted CI and AWS deployment require separate verification.

## Additional verification

A separate integration test used PostgreSQL 17 with pgvector and five available database connections. Three concurrent board requests competed for one quota slot and three generation requests competed for one credit. Both checks passed with exactly one success each. Local frontend and API returned HTTP 200. Both container images built and started in network-isolated smoke tests.

The original plan and all six screenshots matched their source SHA-256 hashes. A scan of 159 repository files for common Clerk and Google credential formats found zero matches. Git ignores both local environment files.

Chrome passed ten browser cases across the desktop and mobile projects, including editable diagram insertion, Tiptap persistence, export contents and share revocation. The desktop tool-rail and download tests skip their mobile duplicates. The final full run passed nine cases and skipped the two desktop-only duplicates. One mobile canvas load timed out, then passed in a targeted rerun. Both share cases passed in the full run.

PDF.js was upgraded to 6.2.108. The remaining production dependency audit reported nine high, one moderate and two low findings, including transitive packages of the drawing editor. Review these before a public deployment. The cloud templates and workflow are supplied for review. Hosted CI and cloud operation are unverified.

## Local use

### Predeployment canvas fixes (2026-12-04)

- Reproduced the drawing editor's default menu, excluding only its Excalidraw social links (GitHub, Follow us and Discord). The original export options and labels remain intact.
- The desktop browser test confirms the canvas background control remains available while the three social links are absent.
- AI diagram arrows now start at the laid-out source node and end at the target node. This also positions edge labels with the diagram on initial insertion. The desktop browser test verifies bound arrows and label coordinates before any canvas interaction.
- Canvas image saving now uses a single authenticated upload request instead of registration, transfer and completion requests. The integration test verifies the bytes and owner-only access.
- Lint, type checking, the two image integration tests, the desktop diagram browser test and backend/frontend production builds passed. The restarted local frontend and API returned HTTP 200/healthy, and a read-only Neon query found all 12 expected tables.
- Resolved a later dashboard "Failed to fetch" incident: the API process on port 5000 had stopped. Restarted it and switched the local frontend to same-origin `/api` requests; the frontend build passed and the `/api/health` proxy returned healthy after restart.

### Free deployment preparation (2026-12-04)

- Added a Render Blueprint for two Free Web Services, the Next.js frontend and Express API, with Neon retained as the database. Secret values are entered in Render rather than committed.
- Added PostgreSQL-backed binary storage so uploads persist when the free API instance restarts. The migration created `stored_blobs` in Neon; the image storage integration test passed.
- Prepared a checksum-verifying copy command for existing local uploads. Automatic approval review rejected copying the existing local file to Neon because its content would be sent to an external database without explicit authorization. The local file remains untouched.
- See [free deployment](docs/free-deployment.md) for account setup and limits. The release gate passed: lint, type checks, 24 tests (one skipped), and backend/frontend production builds.

See [setup](README.md) and [operations](docs/operations.md). Database fixtures and provider doubles belong to the test workspace. The app requires an authenticated session for private data and a configured model for AI operations.
