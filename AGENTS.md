<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- CloudFam uses one server-only HTTP helper shared by manual and scheduled calls; this prevents divergent authentication and error handling.
- Synchronization checkpoints unfinished pages in the database under an expiring atomic lock; stable provider IDs make replay safe without overwriting edited metadata.
- Imported video statuses stay explicit throughout the store; only the individual admin review action publishes a record.
- Request-scoped background execution uses the hosting context's waitUntil via AsyncLocalStorage, with awaited fallback locally; scheduled import batches stay bounded and durable checkpoints handle termination.
- Provider folders are catalogued without inventing file-folder associations; the documented listing contract does not supply such relationships.
- AI metadata jobs store drafts separately and apply selected fields only through an admin confirmation with optimistic matching; this preserves manual edits and individual approval.
- `cloudfam_sync_state.scheduler_owner` selects exactly one dispatcher for scheduled sync and metadata processing; this prevents duplicate jobs during hosting migrations.
- Private access relies on authenticated database policies and admin server middleware; route gates and noindex directives are only supplemental.
- `has_role` answers only for the caller's own user id or service_role; prevents role enumeration while policies keep using `auth.uid()`.
- Server-side media fetches go through `src/lib/safe-fetch.ts` (CloudFam HTTPS allowlist, no redirects, timeouts, streamed size caps, image type check); prevents SSRF and oversized responses.
- Public and costly actions use `enforceRateLimit` (`rate-limit.server.ts`, DB-backed `consume_rate_limit`, hashed subjects, fails closed); the backend has no other rate-limit primitive.
- All return-to destinations pass through `src/lib/safe-redirect.ts`; one validator blocks external, protocol-relative and backslash redirects.
- Bearer tokens travel only in the Authorization header, never in URLs; keeps tokens out of logs and history.
- Metadata jobs are created by a database trigger on CloudFam imports and require real media or a preview image; filename-only evidence never produces an AI draft, so content is never falsely described.
