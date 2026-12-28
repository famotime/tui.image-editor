# 自动化发版与 CHANGELOG 指南

本文档说明 `tui.image-editor` 的日常 CI 门禁、`CHANGELOG.md` 维护规范、本地发版脚本用法及 GitHub Actions 自动化发布流程。

---

## 一、核心设计原则与流程

- **保留 `npm` + `npm workspaces`**：CI 使用 `Node 22` + `npm ci` + `package-lock.json`，避免强行迁移 `pnpm` 引入幽灵依赖风险。
- **以 `CHANGELOG.md` 为版本单一事实来源（SSOT）**：发版脚本自动解析顶部最新版本并同步更新 5 处版本声明与 `package-lock.json`。
- **双层质量门禁**：日常 [ci.yml](../.github/workflows/ci.yml) 与发版 [release.yml](../.github/workflows/release.yml) 均强制执行 `test:scripts` → `lint` → `test:types` → `test` → `build`，并验证构建不修改源码。
- **缺失即阻断（Fail-fast）**：`CHANGELOG.md` 缺失目标版本或正文为空、全仓版本号与 Tag 不一致、工作区存在未提交改动时均直接阻断发布。
- **预发布自动识别**：版本号含 `-alpha`、`-beta`、`-rc` 后缀时自动标记为 GitHub Prerelease。

```mermaid
flowchart TD
    A["1. 完成开发并确保测试通过"] --> B["2. 在 CHANGELOG.md 归档新版本并提交"]
    B --> C["3. 执行 npm run release / release:draft / release:changelog"]
    C --> D["预检：工作区干净 + 版本合法 + 日志非空 + Tag 未重复"]
    D --> E["同步 5 处版本与 package-lock.json 并本地 Commit"]
    E --> F{"发布模式"}
    F -- 正式发布 --> G["打附注 Tag vX.Y.Z 并推送"]
    F -- 草稿发布 --> H["推送分支并触发 workflow_dispatch (draft=true)"]
    G --> I["GitHub Actions: release.yml"]
    H --> I
    I --> J["版本一致性校验 + 全量门禁 + 构建 + 打包校验"]
    J --> K["创建 GitHub Release / Draft / Prerelease 并上传附件"]
```

---

## 二、CHANGELOG.md 维护规范

项目遵循 [Keep a Changelog 1.1.0](https://keepachangelog.com/zh-CN/1.1.0/) 规范：

1. 日常开发将变更条目持续追加到顶部 `## [Unreleased]` 段落。
2. 准备发版时，将 `[Unreleased]` 下的条目归档为：

   ```markdown
   ## [v3.16.0] - 2026-12-30
   ```

   - 支持带 `v` 或不带 `v` 前缀（推荐统一带 `v`），支持 `-alpha`、`-beta`、`-rc` 预发布后缀。
   - 常用三级分类：`### 新增`、`### 改进`、`### 修复`、`### 优化`、`### 废弃`、`### 移除`、`### 安全`。
3. 本地快速验证提取结果：

   ```sh
   # 提取指定版本并打印到控制台
   npm run changelog:extract -- v3.15.3

   # 输出到文件
   npm run changelog:extract -- v3.15.3 --out RELEASE_NOTES.md

   # 查看当前最新版本号（跳过 [Unreleased]）
   npm run changelog:extract -- --latest
   ```

---

## 三、标准发版流程

### 1. 首次使用前置检查
1. 确认 GitHub 仓库已开启 Actions 写入权限（见下文「五、GitHub 仓库权限配置」）。
2. 确认待发布代码的功能开关（如 `apps/image-editor/src/js/featureFlags/featureFlags.js`）处于预期发布状态，且未混入本地调试改动。

### 2. 归档 `CHANGELOG.md` 并保持工作区干净
在 [CHANGELOG.md](../CHANGELOG.md) 中将 `## [Unreleased]` 下的条目归档为目标版本（上方保留空的 `## [Unreleased]`），先验证提取结果再提交：

```sh
# 1) 验证日志可正确提取
npm run changelog:extract -- v3.16.0

# 2) 提交 CHANGELOG 变更，确保工作区干净（发版脚本会拦截未提交改动）
git add CHANGELOG.md
git commit -m "docs(changelog): 归档 v3.16.0 更新日志"
```

### 3. 运行发版脚本

```sh
# 演练模式（仅打印计划与预检结果，不改文件/提交/推送）
npm run release -- --dry-run

# 交互式发版（推荐）：确认目标版本号、正式/草稿模式、提交与推送
npm run release

# 免交互准备发版（以 CHANGELOG 最新版本为准；仅完成本地提交/Tag 并打印推送命令）
npm run release:changelog

# 草稿发布（不打本地 Tag，推送分支后触发 GitHub Actions 生成 Draft Release）
npm run release:draft

# 指定递增级别（支持追加 -- --draft 或 -- --dry-run）
npm run release:patch
npm run release:minor
npm run release:major
```

常用附加参数：
- `--version <vX.Y.Z>`：显式指定目标版本号。
- `--bump <patch|minor|major>`：按 SemVer 递增当前版本。
- `--draft`：草稿模式（跳过本地打 Tag）。
- `--dry-run`：演练模式（不写文件、不提交、不推送）。
- `--skip-checks`：跳过本地 `test:scripts` / `lint` / `test:types` / `test` 预检（CI 仍会强制执行）。
- `--yes` / `-y`：跳过交互确认；仅完成本地同步/提交（与正式模式的 Tag），并打印手动推送命令。

发版脚本会自动同步以下文件并生成 `chore(release): 升级版本至 vX.Y.Z` 提交：
- `lerna.json`
- `apps/image-editor/package.json`
- `apps/react-image-editor/package.json`（含 `dependencies['tui-image-editor']`）
- `apps/vue-image-editor/package.json`（含 `dependencies['tui-image-editor']`）
- `apps/image-editor/index.d.ts` 顶部版本注释
- `package-lock.json`（通过 `npm install --package-lock-only --ignore-scripts` 同步 workspace 版本）

> **说明**：`release.mjs` 绝不会静默推送到远程；交互模式会在 `git push` 前二次确认，非交互模式（`--yes`）仅输出推送命令供人工复核执行。

### 4. 在 GitHub 查看 / 审核 Release
- **正式发布**：推送 `vX.Y.Z` Tag 后自动触发 [.github/workflows/release.yml](../.github/workflows/release.yml)，完成后在 **Releases** 页面查看附件与日志。
- **草稿发布**：脚本会尝试通过 `gh workflow run release.yml -f version=vX.Y.Z -f draft=true` 触发；若本机未安装或未登录 `gh`，请在 GitHub 仓库手动进入 **Actions → Release → Run workflow**，填入 `version`（如 `v3.16.0`）并勾选 `draft: true`。验收无误后在 **Releases** 页面点击 **Edit → Publish release**（此时 GitHub 才会正式创建 Tag）。

### 5. 备选：纯手动打 Tag 发版
若不使用 `release.mjs`，需手动确保 `lerna.json`、3 个子包 `package.json`（含 wrapper 依赖版本）、`index.d.ts` 顶部注释与 `package-lock.json` 全部对齐目标版本，提交并推送后执行：

```sh
git tag -a v3.16.0 -m "Release v3.16.0"
git push origin master
git push origin v3.16.0
```

---

## 四、Release 产物说明

每次发版流水线会自动生成并上传以下附件：

| 文件 | 用途 |
| :--- | :--- |
| `tui-image-editor-3.16.0.tgz` | 核心包 `npm pack` 产物（可直接本地/离线 `npm install`） |
| `toast-ui-react-image-editor-3.16.0.tgz` | React 包装器 `npm pack` 产物 |
| `toast-ui-vue-image-editor-3.16.0.tgz` | Vue 2 包装器 `npm pack` 产物 |
| `tui-image-editor-dist-v3.16.0.zip` | 核心包独立构建产物（含 `dist/`、`index.d.ts`、`package.json`），适用于浏览器直引用或下游插件集成 |
| `SHA256SUMS.txt` | 所有 `.tgz` 与 `.zip` 产物的 SHA256 校验清单 |

---

## 五、GitHub 仓库权限配置

首次使用前请确认仓库允许 Actions 写入 Release：

1. 打开 GitHub 仓库 → **Settings** → **Actions** → **General**。
2. 在 **Workflow permissions** 中勾选 **Read and write permissions** 并保存。

---

## 六、常见问题排障

### 1. 流水线提示「未在 CHANGELOG.md 中找到版本 [vX.Y.Z]」
检查 `CHANGELOG.md` 中是否存在对应二级标题 `## [vX.Y.Z] - YYYY-MM-DD`，且正文非空。补充后提交推送并重新触发发版。

### 2. 流水线提示「版本号不一致，已阻断发布」
手工打 Tag 之前必须保证 `lerna.json` 与三个子包 `package.json` 的 `version` 与 Tag（去除 `v` 前缀）完全一致。推荐使用 `npm run release` 自动同步。

### 3. 撤回误打的 Tag
```sh
git tag -d v3.16.0
git push origin :refs/tags/v3.16.0
```
随后前往 GitHub **Releases** 页面删除对应记录或草稿。

### 4. 构建后 `index.d.ts` 提示未提交改动
`apps/image-editor/tsBannerGenerator.js` 已优化为仅当版本 Banner 变化时写入。若仍出现差异，说明 `apps/image-editor/package.json` 与 `index.d.ts` 顶部版本不一致，运行一次 `npm run release` 同步或提交更新后的 `index.d.ts` 即可。
