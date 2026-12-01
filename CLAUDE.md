# goh-parts

Small, self-contained web components shared across sites. Each part is one custom HTML tag.

| Path | What it is |
|---|---|
| `parts/` | One folder per part |
| `scripts/` | Build, sync into a site, demo site, browser tests |
| `site/` | Sources of parts.gohs.cc; `site/dist` is built |
| `memory-bank/` | Project memory: read `projectBrief.md` and `currentWork.md` first, update before ending a session |

## Rules

- **Built as though public.** No private paths, machine names, people, client names or content, addresses, or secrets,
  in files or commit messages. Examples and test images are synthetic.
- Parts carry no site's data or branding. A site owns its own integration, saving and styling.
- Commit locally, Conventional Commits. Never push or publish unless the owner asks.

## Validators

Run `npm test` before every commit (the owner's local hook runs it too) and `npm run check` before a release, a deploy or ending a session
that changed a part or the site. Fix what they find. A new test must be seen failing first.

## Deploy

Prototype: deploys to parts.gohs.cc without asking when work is ready (live, no staging, no data), but not before the
favicon and share image are in. Check first, build with `npm run site`, deploy with wrangler using `.env`, note the live
version first for rollback, then test the live site. Pushing to GitHub is separate and always asks.
