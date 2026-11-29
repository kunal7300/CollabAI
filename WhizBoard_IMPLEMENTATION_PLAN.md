# WhizBoard implementation plan

## Product goal

Let a team create a board, capture ideas visually, invite collaborators, and convert an AI prompt into editable canvas elements. Start with a reliable editor and saved boards, then add AI and real-time editing.

## Screenshot references

The supplied screenshots guide feature discovery and navigation. Develop an original visual identity for CollabAI. Keep all six source images and use the following placement when the originals are available.

| Target path | Source screenshot |
| --- | --- |
| `references/landing-page.png` | Landing hero with navigation, primary actions, and an illustrated board preview |
| `references/dashboard.png` | Board dashboard with creation actions, active and archived navigation, and board cards |
| `references/whiteboard.png` | Blank editor with drawing tools, Whiteboard and Doc tabs, save, share, and export |
| `references/other-reference-images.png` | Populated editor with the AI Helper open |
| `references/landing-workflow.png` | Landing workflow section with the three steps |
| `references/landing-capabilities.png` | Landing capabilities cards |

## Milestones

### 1. Landing and board management

- Build a responsive landing page with a board preview, workflow explanation, and entry points to sign in or open the dashboard.
- Require sign-in for private boards and return users to the requested board after authentication.
- Support board creation, renaming, recent activity, thumbnails, archive, and restore. Include loading, empty, and failure states.
- **Acceptance:** A signed-in user can create a board, reopen it after reload, and restore it after archiving. Other users can access it only after receiving permission.

### 2. Whiteboard editor and persistence

- Add selection, pan and zoom, shapes, arrows, freehand drawing, text, sticky notes, emoji, and image uploads. Support undo and redo and keyboard shortcuts.
- Persist versioned board snapshots and show saving, saved, and retry states. Preserve unsaved edits locally during a temporary disconnect.
- Add a companion Doc tab for notes and a PNG export. Keep whiteboard and document access scoped to the same board.
- **Acceptance:** A user can draw, undo, export, and reopen the board with the same content. Reloading during a temporary save failure preserves the recoverable draft.

### 3. AI Helper

- Start with diagrams and flowcharts. Add architecture diagrams and web or mobile wireframes once the generation format is stable.
- Send a prompt and any explicitly selected board context to a server-side endpoint. Validate the response against a bounded schema for nodes, connectors, and labels.
- Render a preview with an explicit insert action. Insert the result as one undoable operation containing editable elements. Keep the prompt available after a failed request.
- **Acceptance:** A valid prompt produces a preview that can be inserted, edited, and undone. A timeout or malformed response leaves the board intact.

### 4. Sharing and collaboration

- Introduce owner, editor, and viewer roles, with invitations and revocation. Enforce permissions on board reads, writes, asset access, and live session connections.
- Add live edits and presence. Test simultaneous changes, reconnection, and undo behavior with two browser sessions.
- **Acceptance:** Two editors can make changes that converge after reconnecting. Viewers can open the board while edit requests are rejected server-side.

## Proposed architecture

- **Web application** — TypeScript and React with Next.js for routes and server endpoints. Evaluate an existing canvas SDK against editing, export, accessibility, and licensing requirements.
- **Persistence** — PostgreSQL for users, board metadata, memberships, document content, and versioned board snapshots. Store image uploads in object storage and authorize reads through board access.
- **Canvas model** — Use stable element IDs and a schema version. Keep transient selection and presence outside persisted board content. Use optimistic revision checks for snapshot saves and a CRDT-backed provider when enabling live editing.
- **AI endpoint** — Authorize each request, enforce per-user limits and timeouts, validate structured output, and keep provider credentials on the server.

## Release checks

- Exercise sign-in, board creation, editing, save recovery, archive and restore, sharing, PNG export, and AI insertion in end-to-end tests.
- Test keyboard navigation and visible focus, narrow viewports, permission enforcement, and storage failures.
- Verify image upload limits, schema migration on older boards, and recovery from a failed autosave or interrupted collaboration session.
