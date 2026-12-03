# Free public deployment

CollabAI can run as two Render Free Web Services with the existing Neon database. Use the root [`render.yaml`](../render.yaml) Blueprint; do not choose Render Static Site because Next.js renders authenticated pages on a server. The free services have stable `onrender.com` addresses but can sleep after inactivity. Render's free disks are ephemeral, so the API uses `STORAGE_PROVIDER=postgres` to keep uploads in Neon.

## Before creating the services

1. Push this repository to GitHub, excluding `.env` files. Keep `WhizBoard_IMPLEMENTATION_PLAN.md` and `references/` unchanged.
2. In Neon, run `npm run db:migrate -w @collabai/backend` from the repository root with `backend/.env` configured. This creates `stored_blobs`.
3. If local boards have uploaded files, run `npm run storage:migrate-local -w @collabai/backend` once before switching the hosted API to Postgres storage. The command copies local files and verifies their checksums; it does not delete them.
4. Rotate any Clerk or Gemini secret previously shared in chat or screenshots. Never commit secrets or paste them into a public issue.

## Create the Blueprint

1. In Render, choose **New → Blueprint**, connect the GitHub CollabAI repository, and select `render.yaml`. Choose the **Free** plan for both Web Services.
2. Render will request the variables marked `sync: false`. Enter them privately in Render's environment form:

   | Service | Variable | Value |
   | --- | --- | --- |
   | API | `DATABASE_URL` | Neon pooled PostgreSQL URL |
   | API | `CLERK_SECRET_KEY` | Clerk secret key |
   | API | `GEMINI_API_KEY` | Gemini key |
   | API | `GEMINI_MODEL` | Enabled Gemini generation model ID |
   | API | `GEMINI_EMBEDDING_MODEL` | Enabled embedding model ID |
   | API | `FRONTEND_ORIGIN` | Exact HTTPS origin of the web service, without a trailing slash |
   | Web | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
   | Web | `CLERK_SECRET_KEY` | Same Clerk secret key, entered privately |
   | Web | `API_ORIGIN` | Exact HTTPS origin of the API service, without a trailing slash |

   The Blueprint names are `collabai-api-kunal7300` and `collabai-web-kunal7300`. If Render assigns a suffix to either address, use the actual address shown in its dashboard and redeploy the affected service. `NEXT_PUBLIC_API_URL` is `/api`; browser requests stay on the web origin and Next.js proxies them to the API.

3. Open the API URL ending in `/api/health`, then open the web URL. Sign in, create a board, refresh, and verify that it persists. Upload an image, refresh, and verify that it still loads.

## Limits

Render Free Web Services spin down after 15 minutes without traffic and can take about a minute to wake. Render says free services are for testing and hobby projects. Neon Free currently includes 1 GB storage per project; storing images and documents there uses that allowance. Monitor storage before adding many large files. Clerk's production instance requires a domain you own, so an `onrender.com` deployment with development keys is a public test deployment, not a production Clerk setup.

The dependency audit currently reports 9 high, 1 moderate, and 2 low findings, mostly in drawing editor dependencies. Review them before treating the public test as a production launch.
