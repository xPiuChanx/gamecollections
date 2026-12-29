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
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Game data is read and written from the browser Supabase client under RLS (`src/lib/games-queries.ts`); no server functions for it. Why: every row is owner-scoped and the session lives in the browser.
- Game rules (filtering, the "service only for digital" rule, tag parsing) live in `src/lib/games.ts` as pure functions with tests in `src/test/games.test.ts`. Why: keeps rules testable without a backend.
- Collection filters live in the URL search of `/sammlung` (including `view` for tiles/list), not component state. Why: filters survive reload and can be bookmarked.
- Signed-in pages go under `src/routes/_authenticated/`; sign-in is `/auth` with email/password (Supabase Auth, reset at public `/reset-password`) plus Google and Lovable via `lovable.auth.signInWithOAuth`. Why: one client-side gate for the whole private area.
- Game covers are searched on Wikipedia, then Steam, then the PlayStation Store for PlayStation platforms (`src/lib/game-covers.ts`). Store searches run on the server. Only the chosen image URL is stored.
- Book and film covers prefer Wikipedia, then Open Library or Wikidata respectively (`src/lib/collection-covers.ts`).
- `games.genre` is deprecated and unused; do not read or write it. Why: the user removed genre from the app.
- UI copy is German; the theme is dark-only, set on `:root` in `src/styles.css`.
- Spreadsheet import parses the file in the browser (`read-excel-file/browser`, loaded on demand in `src/components/import-dialog.tsx`); column mapping and the duplicate-count rule are pure functions in `src/lib/game-import.ts`, tested in `src/test/game-import.test.ts`. Why: no upload or server step, and the matching rule stays testable.

- Collection lists use window-scroll virtualization in `src/components/virtual-collection-list.tsx` with measured row heights. Why: large collections must not mount thousands of covers and action buttons at once.
- Public collection sharing reads only through the token-validated, read-only `read_shared_collection` database function; sharing settings remain owner-scoped and private collection queries stay unchanged. Why: visitors must never enumerate owners, discover links, or gain write access.
