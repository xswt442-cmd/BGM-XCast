<p align="center"><img src="logo/bgm-xcast-logo-256.png" alt="BGM-XCast" width="72" height="72"></p>

<h1 align="center">BGM-XCast</h1>

<p align="center">
  <a href="https://bgm-xcast.xswt.fyi/"><img src="https://img.shields.io/badge/Cloudflare-%E5%9C%A8%E7%BA%BF-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/xswt442-cmd/BGM-XCast" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/SvelteKit-5-FF3E00?logo=svelte&logoColor=white" alt="SvelteKit 5">
</p>

<p align="center">Bangumi 动漫演职员与制作组覆盖率 / 评分排行工具：离线周更图谱 + 浏览器本地计算，无应用数据库。</p>

<p align="center"><a href="README.en.md">English</a> · <a href="https://bgm-xcast.xswt.fyi/">在线访问</a></p>

## 功能特性

- **三大检索维度** —— 支持 **CV（声优）**、**Staff（制作人员）**、**制作公司** 覆盖率与评分排行。
  - **CV 声优**：综合率（作品率 / 角色率 / 行率 / 主角率均值）、排除「闲角」（分子分母同步排除）、女/男分表或合并查看、主角/非主角打分均值与全站分差。
  - **Staff 制作**：内置核心制作、导演系、构成/脚本、分镜/演出、人设/美术、作画监督、音乐等预设，也支持自由搜索/多选全部 177 项动画职位（跨职位精确去重）。
  - **制作公司**：默认按 `动画制作` 统计，一键切换 `含製作委员会` 或全部职位。
- **灵活筛选与排序** —— 收藏状态多选（默认看过）、最少作品数、开播年份区间、关键词检索、Top N；表格全列支持点击升降序。
- **多种视图与下钻** —— 支持表格视图与卡片视图；点击任意条目打开详情抽屉，查看命中的全部动画、角色/职位及个人/全站评分。
- **实用导出与分享** —— 导出 CSV / JSON / 2× PNG 长图；URL 查询参数保留当前用户、维度、排序和视图。
- **秒出且零后端压力** —— 离线归档图谱按版本号缓存进浏览器 `IndexedDB`，仅直连 `api.bgm.tv` 拉取用户收藏，聚合与排序全部在 Web Worker 本地完成；归档后新上架的动画条目会按需自动补查。
- **隐私友好 & 双语亮暗模式** —— 可选 Bangumi Access Token 仅存 `localStorage` 用于提高限流与读取受限收藏；内置简体中文 / English 与亮色 / 暗色主题。

## 快速开始

**环境要求：** Node.js ≥ 22.19、pnpm、Python ≥ 3.12（仅离线图谱构建或生成测试 fixture 时需要）。

```bash
pnpm install       # 安装依赖
pnpm data:fixture  # 本地生成轻量测试图谱（无需下载 450MB 归档）
pnpm dev           # 启动开发服务器 http://localhost:5173
pnpm format:check  # 检查格式
pnpm lint          # ESLint 检查
pnpm check         # svelte-check 类型检查
pnpm test:unit     # 单元测试
pnpm build:local   # 使用已有 static/data/anime 构建
```

架构设计与模块边界见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)，完整开发与数据更新流程见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。

## 部署

- 日常开发使用 `dev` 分支。推送到 `main` 后，`.github/workflows/deploy.yml` 会先调用 `ci.yml`（含 Python pipeline 单测、静态检查、单测与 E2E），再通过 `CF_DEPLOY_HOOK` 触发 Cloudflare Workers Builds。
- 离线图谱不提交进 Git 仓库：`.github/workflows/data-sync.yml` 每周三自动从 `bangumi/Archive` 构建 `.json.gz` 分片并上传至滚动 Release `data-latest`；构建时由 `scripts/fetch-data.mjs` 下载解压到 `static/data/anime/`。

## 许可证

[MIT](LICENSE)
