# Development Guide

## Local Setup

Requirements: Node.js ≥ 22.19, pnpm, and Python ≥ 3.12 (for pipeline tests and fixture builds).

```bash
pnpm install
pnpm data:fixture
pnpm dev
```

To test against a real local `bangumi/Archive` zip without hitting GitHub Releases:

```bash
python pipeline/build_graph.py --subject-type anime --archive <path-to-dump.zip> --out static/data/anime
```

## Verification

```bash
python -m unittest discover -s pipeline/tests -v
pnpm format:check
pnpm lint
pnpm check
pnpm test:unit
pnpm build:local
pnpm test:e2e
```

Playwright tests run against the production preview (`vite build && vite preview`) with API routes
intercepted so tests remain deterministic offline.

## Weekly Data Sync & Deployment

- `.github/workflows/data-sync.yml` runs every Wednesday at 06:30 GMT+8 (and supports manual
  `workflow_dispatch`). It checks `bangumi/Archive`'s `aux/latest.json`, rebuilds compressed
  `.json.gz` shards only when a new dump is available, uploads them to the rolling `data-latest`
  release, and triggers `CF_DEPLOY_HOOK` if configured.
- `.github/workflows/deploy.yml` runs on push to `main`, executes `ci.yml`, and triggers
  Cloudflare Workers Builds via the repository secret `CF_DEPLOY_HOOK`.
