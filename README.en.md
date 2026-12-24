<p align="center"><img src="logo/bgm-xcast-logo-256.png" alt="BGM-XCast" width="72" height="72"></p>

<h1 align="center">BGM-XCast</h1>

<p align="center">
  <a href="https://bgm-xcast.xswt.fyi/"><img src="https://img.shields.io/badge/Cloudflare-Live-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/xswt442-cmd/BGM-XCast" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/SvelteKit-5-FF3E00?logo=svelte&logoColor=white" alt="SvelteKit 5">
</p>

<p align="center">Bangumi anime voice cast, staff, and studio coverage &amp; rating rankings — weekly offline graph + browser-local compute.</p>

<p align="center"><a href="README.md">简体中文</a> · <a href="https://bgm-xcast.xswt.fyi/">Live Site</a></p>

## Features

- **Three Ranking Dimensions** — Explore **Voice Cast (CV)**, **Staff**, and **Studios**.
  - **CV**: Composite coverage rate (average of work, character, credit row, and lead rates), synchronized exclusion of minor roles, split female/male or combined view, lead vs non-lead average scores, and site score diff.
  - **Staff**: Core presets (Directors, Script/Composition, Storyboard, Design/Art, Animation Director, Music) plus searchable multi-select across all 177 anime positions with exact cross-position work deduplication.
  - **Studios**: Defaults to `Animation Work` with one-click switching to production committees or all positions.
- **Flexible Filtering & Sorting** — Multi-select collection statuses (default: Watched), min works threshold, air-year range, keyword filter, Top N, and click-to-sort on every column.
- **Multiple Views & Drilldown** — Switch between sortable table and card grid; click any row/card to open a slide-over drawer listing all matched anime, characters/positions, and user vs site scores.
- **Export & Share** — Download CSV, JSON, or 2× PNG cards. URL query parameters preserve user, tab, sort, and view.
- **Fast & Zero-Database** — Pre-aggregated `bangumi/Archive` graph shards are cached in browser `IndexedDB` by snapshot version; only user collections are fetched directly from `api.bgm.tv`. All ranking and drilldown logic runs in a Web Worker, with on-demand patching for newly aired anime missing from the weekly snapshot.
- **Privacy-Friendly & Bilingual** — Optional Bangumi Access Token stays in `localStorage` for higher rate limits and restricted collections. Supports Chinese/English and light/dark themes.

## Quick Start

**Requirements:** Node.js ≥ 22.19, pnpm, Python ≥ 3.12 (for building the offline graph or generating CI fixtures).

```bash
pnpm install       # Install dependencies
pnpm data:fixture  # Build a small deterministic fixture graph locally
pnpm dev           # Start dev server at http://localhost:5173
pnpm format:check  # Check formatting
pnpm lint          # ESLint
pnpm check         # svelte-check
pnpm test:unit     # Vitest unit tests
pnpm build:local   # Build with existing static/data/anime
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for system design and [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for pipeline and deployment workflows.

## Deployment

- Develop on `dev`. Pushing to `main` runs `.github/workflows/deploy.yml`, which gates on `ci.yml` before triggering Cloudflare Workers Builds via `CF_DEPLOY_HOOK`.
- Offline graph shards are not tracked in Git. `.github/workflows/data-sync.yml` builds compressed `.json.gz` shards weekly from `bangumi/Archive` and uploads them to the rolling GitHub Release `data-latest`. `scripts/fetch-data.mjs` downloads and extracts them during `pnpm build`.

## License

[MIT](LICENSE)
