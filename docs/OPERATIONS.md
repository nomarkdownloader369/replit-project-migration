# PureXDark operations and portability

## 1. Architecture
TanStack Start 1.168 / Router 1.170, React 19, Vite 8, Tailwind 4, Nitro Cloudflare target, Supabase JS 2.119, Google GenAI 3.6, Zod 4. Browser code uses the publishable Supabase key and Row Level Security. Server functions/routes own CloudFam, Gemini, scheduling and privileged writes. `src/server.ts` wraps SSR, adds privacy headers, and exports `fetch` plus Cloudflare `scheduled`.

## 2. Commands
`bun install`, `bun run dev`, `bun run build`, `bun run test`. `bun run build` proves bundling only; it does not prove a Cloudflare deployment works.

## 3. Database
Apply `drizzle/migrations` in journal order (`drizzle/migrations/meta/_journal.json`). Required extensions: `pgcrypto`/`gen_random_uuid`, `pg_cron` and `pg_net` only for the Lovable-managed scheduler. Main data: videos, user_roles, assistant tables, video_reports, contact tables, CloudFam sync tables, metadata jobs/state. Anonymous video reads are revoked; signed-in members see published records; administrators see moderation records.

## 4. Authentication
Supabase Auth email/password and Google OAuth. Configure site URL, redirect URLs (`https://your-domain/`), and Google provider in the target auth project. The administrator email is assigned by the `handle_new_user_role` trigger after confirmation. Roles live only in `user_roles`.

## 5. Secrets and variables
See `.env.example` for names. Never place CLOUDFAM_API_KEY, GEMINI_API_KEY or SUPABASE_SERVICE_ROLE_KEY in browser variables, source, logs or database records. On Cloudflare use `wrangler secret put NAME`; on Replit use Replit Secrets.

## 6. CloudFam
`cloudfam-api.server.ts` uses only `https://cloudfam.io/api/v3/*` with `X-API-Key`, manual redirects, timeouts, 429 cooldowns and JSON validation. Synchronization is read-only, checkpointed, locked, deduplicated by `cf-{file_code}`, and creates Pending records.

## 7. Gemini metadata
Workflow: import → Pending → Generate All Metadata → stored draft job → administrator selects fields → optimistic update → individual approval. Drafts are kept in `video_metadata_jobs.result`; applied records get `metadata_origin=gemini-draft`. Complete media up to 12 MB is sent inline with `analysisMethod=video`; otherwise a provider thumbnail or filename is used and labelled honestly. Duration/resolution come from MP4 metadata only. Unknown values stay null. Tags are off by default. Safety refusals block application and pause the queue.

## 8. AI tools and permissions
All AI actions require `has_role(admin)`. Chat receives a bounded, timestamped read-only catalog snapshot and cannot mutate data. Mutations are separate audited controls; publication remains the individual review action.

## 9. Background recovery
Metadata processing holds a 30-minute database lock, processes at most three jobs per run, and stops on rate limits, denials, unknown outcomes or safety refusals. Interrupted in-flight AI requests become `unknown`; they are never automatically resent because billing may have occurred.

## 10. Scheduler — only one may be active
Current: Lovable-managed hourly HTTP job `purexdark-cloudfam-sync` calls `/api/public/jobs/cloudfam-sync`; `cloudfam_sync_state.scheduler_owner='lovable'`. Sync remains due every `interval_hours` (6). Cloudflare cutover: deploy with the hourly cron trigger, set `scheduler_owner='cloudflare'`, verify one scheduled run, then delete the Lovable job. Rollback: set owner back to `lovable` before restoring the Lovable job. The non-owner returns `inactive_scheduler` without calling providers.

## 11. Cloudflare
Worker runtime with `nodejs_compat`; no native packages, child processes or filesystem dependencies are used. Bindings: static assets (`ASSETS`) and secrets listed above. Database is external Supabase over HTTPS. Custom domain requires a Cloudflare zone, Worker route/custom domain, HTTPS, and adding the domain to Supabase Auth redirect URLs and Google OAuth. Deploy: build, copy `wrangler.example.jsonc` to `wrangler.jsonc`, adjust output paths, set secrets, `wrangler deploy`. Rollback: `wrangler rollback`, then confirm scheduler ownership.

## 12. Privacy
Root meta robots, `X-Robots-Tag` on server responses, `robots.txt` Disallow, no sitemap, sign-in gate, revoked anonymous catalog SQL access, admin-only server functions, and an authenticated CloudFam-only image relay. CloudFam embed/media URLs are provider-hosted; PureXDark cannot make provider links private unless CloudFam provides signed or private playback.

## 13. What moves with GitHub
GitHub contains source, migrations and docs only. It does not contain database rows, auth users/password hashes, provider files, storage objects, credentials, scheduler rows, Cloudflare configuration, DNS or OAuth settings.

## 14. Backup, restore, rollback
Before migration, export database data and auth users from the database host, keep CloudFam and Gemini credentials in the new secret manager, and record scheduler state. Restore schema in migration order, then data, then auth/OAuth configuration. Never run two schedulers. Revert source with Git and Workers with `wrangler rollback`; database migrations are additive and need a separate reviewed rollback.
