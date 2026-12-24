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

## AI App Builder
- Builder requests are persisted through owner-checked RPCs, plans require explicit approval, and leased jobs run through `jobs.server.ts`; privileged workers verify the stored project owner and active lease before each operation because work must survive browser navigation without bypassing ownership.
- The queue uses managed schedule `builder-queue` (job 1), wakes on enqueue and pauses after drain; each pass is bounded and checkpoints files because permanent idle polling and duplicate AI runs are prohibited.
- Generated web apps run only inside a sandboxed iframe (no allow-same-origin) compiled by `preview-runtime.ts`; never execute user code on the server.
- Android APKs are built by pushing a `build-*` branch to the GitHub repo in `GITHUB_BUILD_REPO` (Actions workflow in `templates.ts`); the UI must not claim an APK exists until the run succeeds.
- Project inspection compares persisted pre-request snapshots with current files and runs only source validation; never label it a production build or executed test suite because those require isolated external execution.
- Ollama jobs run in the browser against loopback and use owner-protected project/research tools; cloud cron claims only cloud jobs because Cloud cannot reach the user's localhost, while local jobs lease, checkpoint and pause on unload.

- Professional build standard lives in `src/lib/builder/pro-capabilities.ts` and is injected into every cloud and Ollama prompt, so quality rules stay in one place.
- Preview commands (`select`, `autotest`) travel by postMessage into the sandboxed iframe; the parent never reaches into its DOM because the iframe has no same-origin access.
- Image-to-app turns an uploaded design into a text spec server-side (`vision.server.ts`, AI Gateway SDK) and appends it to the normal plan request, so approval rules still apply.
