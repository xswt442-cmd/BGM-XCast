# Contributing

- Develop on `dev`. `main` is the release branch; pushing to `main` triggers production deployment after CI passes.
- Read `AGENTS.md` and `docs/ARCHITECTURE.md` before changing code.
- Keep dependencies, build outputs, generated files, offline graph data, and scratch data out of Git (`node_modules/`, `.svelte-kit/`, `src/lib/paraglide/`, `static/data/`, `testplace/`).
- Use small commits with English Conventional Commits (`type(scope): english summary`) and `git commit --only <paths>`.
- Run `python -m unittest discover -s pipeline/tests -v`, `pnpm format:check`, `pnpm lint`, `pnpm check`, and `pnpm test:unit` before submitting changes.
- Run `pnpm build:local` and `pnpm test:e2e` when changing UI, caching, worker logic, exports, or core flows.
- Report security issues privately as described in [SECURITY.md](SECURITY.md).

## 简体中文

- 日常开发使用 `dev` 分支。`main` 为发布分支，推送至 `main` 会在 CI 通过后触发生产部署。
- 修改代码前阅读 `AGENTS.md` 和 `docs/ARCHITECTURE.md`。
- 不要提交依赖、构建产物、生成文件、离线图谱数据或临时文件（`node_modules/`、`.svelte-kit/`、`src/lib/paraglide/`、`static/data/`、`testplace/`）。
- 使用小步提交，遵循英文 Conventional Commits（`type(scope): english summary`），使用 `git commit --only <paths>` 提交。
- 提交前运行 `python -m unittest discover -s pipeline/tests -v`、`pnpm format:check`、`pnpm lint`、`pnpm check` 和 `pnpm test:unit`。
- 改动界面、缓存、Worker 逻辑、导出或核心流程时，同时运行 `pnpm build:local` 和 `pnpm test:e2e`。
- 安全问题请按 [SECURITY.md](SECURITY.md) 私密上报。
