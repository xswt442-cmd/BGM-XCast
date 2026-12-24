# Agent guide

BGM-XCast is a Bangumi anime cast, staff, and studio coverage/rating ranking tool: enter any
Bangumi username or UID to inspect CV, staff, and studio stats computed entirely in the browser
against a pre-aggregated weekly offline graph built from `bangumi/Archive`.

## Workflow

- Develop on `dev`. A push to `main` triggers `.github/workflows/deploy.yml`, which gates on
  `ci.yml` and triggers Cloudflare Workers Builds via `CF_DEPLOY_HOOK`. Do not push `main` or
  run `pnpm run deploy` unless explicitly asked to publish.
- Commit in small, focused steps using English Conventional Commits:
  `type(scope): english summary` (for example, `feat(engine): add studio ranking mode`).
- Commit with `git commit --only <paths>` — never `git add -A`.
- Do not commit, push, or tag unless asked.
- `testplace/` and `static/data/` are gitignored and must never be tracked by Git.

## Architecture

- **No application database or server-side Bangumi scraping.** Static graph assets live as
  `.json.gz` + `manifest.json` in the rolling GitHub Release `data-latest` and are fetched into
  `static/data/anime/` at build time by `scripts/fetch-data.mjs`.
- **Browser-local storage & compute.** The client caches graph shards in IndexedDB (keyed by
  snapshot version), fetches user collections directly from `https://api.bgm.tv/v0/`, patches
  newly released anime missing from the weekly snapshot on demand, and runs all ranking,
  filtering, sorting, and drilldown inside a Web Worker.
- **Pure engine boundary.** `src/lib/engine/` stays 100% pure TypeScript — no Svelte runes,
  no DOM, no `fetch`. It is parameterized by `subjectType` (`anime` enabled first).
- **Optional Bangumi access token** lives only in `localStorage` and is sent directly to
  `api.bgm.tv` from the browser.
- **i18n**: Chinese (`zh`, base locale) and English (`en`) via Paraglide JS. Keep `messages/zh.json`
  and `messages/en.json` keys and placeholders in sync (`tests/unit/messages.test.ts`).
- **Visual design**: Clean, high-readability modern data tool with `#FF2E93` and `#38BDF8`
  accents and self-hosted pixel fonts for headings/badges only. Do not add CRT scanlines,
  neon glow, arcade shake, or heavy black outlines. Light and dark modes and mobile layouts
  are first-class requirements.

## Verify

```sh
python -m unittest discover -s pipeline/tests -v
pnpm format:check
pnpm lint
pnpm check
pnpm test:unit
pnpm build:local
pnpm test:e2e
```

- Run `pnpm data:fixture` before `pnpm build:local` / `pnpm test:e2e` when real release data
  is not present locally.
- State any skipped check explicitly instead of implying it passed.
