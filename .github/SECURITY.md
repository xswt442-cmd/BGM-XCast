# Security policy

## Supported versions

Security fixes ship on the current `main` branch. Older commits receive no backports.

## Reporting

Use the **Report a vulnerability** form under the repository's **Security** tab. If private reporting is unavailable, open an issue that only asks for a preferred security contact.

Do not include exploit details, reproduction steps for an unfixed weakness, Bangumi access tokens, credentials, or private host details in a public issue.

## Scope

- Browser-local data handling (`IndexedDB` / `localStorage`) and optional Bangumi access token sent directly from the client to `https://api.bgm.tv`.
- Offline data pipeline (`pipeline/`) parsing public `bangumi/Archive` releases and build-time download script (`scripts/fetch-data.mjs`).
- CSV / JSON / PNG export sanitization.

There is no application backend or database. Weaknesses in upstream Bangumi services belong to their own reporting channels.

## 简体中文

### 受支持版本

安全修复仅发布到当前 `main` 分支，旧提交不单独回移。

### 报告方式

请优先通过仓库 **Security** 标签页的 **Report a vulnerability** 表单私密上报。若私密报告不可用，可先开一个不包含技术细节的 Issue，仅询问首选安全联系方式。

不要在公开 Issue 中附带漏洞利用细节、未修复问题的复现步骤、Bangumi access token、凭据或私人主机信息。

### 受理范围

- 浏览器本地数据处理（`IndexedDB` / `localStorage`）以及由浏览器直连 `https://api.bgm.tv` 的可选 Bangumi access token。
- 解析公开 `bangumi/Archive` 归档的离线数据管道（`pipeline/`）及构建期下载脚本（`scripts/fetch-data.mjs`）。
- CSV / JSON / PNG 导出内容转义与安全性。

本项目没有应用后端或数据库；上游 Bangumi 服务本身的问题请提交至其对应渠道。
