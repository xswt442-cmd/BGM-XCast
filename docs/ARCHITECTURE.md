# Architecture

BGM-XCast splits public catalog data from personal user collections so rankings compute in
milliseconds in the browser without any application database or server-side Bangumi scraping.

## Data Flow

```text
bangumi/Archive (weekly zip)
  └─ pipeline/build_graph.py (--subject-type anime)
       ├─ manifest.json
       ├─ anime-core.json.gz   (~2.5 MB gz: subjects, persons, cvDen, cvEdges)
       ├─ anime-staff.json.gz  (~3.4 MB gz: staffEdges)
       └─ anime-chars.json.gz  (~0.9 MB gz: character id -> name)
            └─ GitHub Release: data-latest
                 └─ Build time: scripts/fetch-data.mjs -> static/data/anime/*.json
                      └─ Browser: IndexedDB cache (keyed by manifest.version)
                           └─ Web Worker (src/lib/engine/ranker.ts)
                                ◄── Direct API: api.bgm.tv/v0/users/{id}/collections
                                ◄── On-demand patch for subjects missing from snapshot
```

## Module Boundaries

| Path                         | Responsibility                                                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `pipeline/`                  | Python offline cleaner/aggregator for `bangumi/Archive` dumps plus unit tests                                                               |
| `scripts/fetch-data.mjs`     | Build-time downloader (or `--fixture` builder) populating gitignored `static/data/anime/`                                                   |
| `src/lib/engine/`            | 100% pure TypeScript ranking engine (no runes, no DOM, no `fetch`), parameterized by `subjectType`                                          |
| `src/lib/data/graphStore.ts` | Configurable `PUBLIC_DATA_BASE_URL` loader + IndexedDB shard & patch cache                                                                  |
| `src/lib/api/bgmClient.ts`   | Direct `api.bgm.tv/v0` client with optional local Bearer token, bounded concurrency, and patch fetcher                                      |
| `src/lib/workers/`           | Dedicated Web Worker offloading graph hydration, aggregation, sorting, and drilldown                                                        |
| `src/lib/states/`            | Svelte 5 runes state (`theme`, `locale`, `token`, `history`, `app`) with URL query synchronization                                          |
| `src/lib/utils/export.ts`    | Pure CSV (UTF-8 BOM), JSON, and URL state serializers                                                                                       |
| `src/lib/components/`        | Presentational UI components (`Header`, `SearchBar`, `FilterPanel`, `SummaryBar`, `RankTable`, `CardGrid`, `DetailDrawer`, `SettingsModal`) |

## Lazy Shards & Extensibility

- **Initial query** loads only `anime-core.json` (CV rankings work immediately).
- **Staff / Studio tabs** lazy-load `anime-staff.json` and compute exact deduplicated work denominators for any selected position combination inside the Web Worker.
- **Detail drawer** lazy-loads `anime-chars.json` on first CV drilldown.
- **Data source portability**: Set `PUBLIC_DATA_BASE_URL` to switch from Workers Static Assets (`/data`) to Cloudflare R2 or another CDN without changing client code.
- **Future subject types**: The pipeline (`--subject-type`), manifest schema, IndexedDB keyspace (`${subjectType}:${part}`), and ranking engine are parameterized to support additional categories (`game`, `book`, `music`) in separate shard sets.
