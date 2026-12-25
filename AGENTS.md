# 禁止抢占焦点

- 运行测试及由智能体启动的应用时，必须设置 `ORCA_BACKGROUND_LAUNCH=1`。禁止在用户桌面上显示、聚焦或激活窗口；请使用隐藏渲染器的 CDP 截图进行验证。

# 检查规范

每次推送都会由 CI 运行全量检查，且当前机器与其他智能体共享。本地检查仅用于拦截推送前明显不应该出现的问题。

- 仅在推送前运行一次 `pnpm check:changed`。严禁使用 `--no-verify`。
- 迭代开发期间，只运行你修改到的范围：`pnpm test <file> --maxWorkers=2`、`pnpm tc:node|tc:web|tc:cli`，以及针对改动文件的 `oxlint`/`oxfmt`。不要运行全量测试或未改动代码的测试，那是 CI 的职责（[详情](.github/CONTRIBUTING.md#targeting-local-tests)）。
- 如果某项检查失败，先修复根因再重新运行；若连续失败两次，停止并汇报。
- **严禁直接运行原生 `tsc`**（`tsc`、`npx tsc`、`node_modules/.bin/tsc`、`pnpm exec tsc`）。请使用 `pnpm tc:node|tc:web|tc:cli`（或在不经过 `pnpm` 时使用 `node config/scripts/typecheck/project-execution/run-typecheck-projects-in-parallel.mjs --project=...`），其内部会运行增量 `bun check`。

# 仓库规则

- **测试为例外而非默认要求。** 优先通过实际运行来证明改动有效（通过 CDP 截图验证应用、运行 CLI 或脚本），而不是为了证明而提交测试。仅在静默回归代价极高的核心逻辑上提交测试：解析器/编解码器/往返一致性、安全边界（转义、路径穿越、鉴权、加密）、持久化/迁移/防数据丢失、并发或状态机不变量、跨平台路径。测试必须调用真实代码并尽量少用 mock、硬编码预期结果，且在回滚修复时必须失败；优先验证单一不变量而非堆砌大量示例。严禁测试 UI 行为（“点击按钮做了 X”）、胶水代码/IPC 绑定、mock 调用次数、文案、常量或时序。关键用户主流程应放入黄金 E2E 旅程（`tests/e2e/golden-journeys`），而非单元测试。触及低价值测试时应直接删除而不是继续维护。性能契约仅允许写在 `*.performance.test.*`（[规则](./docs/agents-md-refs/test-antipatterns.md#perf-contracts)）；更多见[测试反模式](./docs/agents-md-refs/test-antipatterns.md)。

# 渲染进程 Store

响应式读取请使用 `@/store/use-app-store-keys` 中的 `useAppStoreKey`、`useAppStoreEntry` 或 `useAppStoreFields`，执行写操作请使用 `appStoreActions`。修改任何 Store 的读写逻辑（包括组件内）时，请先阅读 [Store 指南](src/renderer/src/store/AGENTS.md)。

# 设计系统

所有 UI 开发（布局、色彩、字体排版、间距、组件选型、交互体验）必须遵循 [`docs/STYLEGUIDE.md`](./docs/STYLEGUIDE.md)。优先使用定义在 `src/renderer/src/assets/main.css`（规范单一事实源）中的设计 Token 以及 `src/renderer/src/components/ui/` 下的 shadcn 基础组件。当已有规范 Token 覆盖对应语义时，不要自行发明新的颜色值、字号或阴影层级。

# Electron UI 验证

- 始终在后台运行测试与智能体启动的应用，并设置 `ORCA_BACKGROUND_LAUNCH=1`。
- 禁止抢占屏幕焦点或弹出测试窗口：不要调用 `show()`、`showInactive()`、`bringToFront()`、`app.focus()` 或系统级激活。使用隐藏渲染器的 CDP 截图。
- 涉及原生焦点与可见窗口的测试在用户桌面上应保持暂停，改在隔离显示器或 CI 中运行。
- 修改启动策略代码后，运行应用前必须先重新构建（过期的构建包装器不安全）。
- 使用 `$electron` 技能与 Playwright CDP 检查渲染后的 Orca UI，不要使用 computer-use 验证 Orca UI。
- 渲染 UI 的 E2E 检查必须指定明确、可复现的视口与状态。
- 无需启动 Electron 即可对展示型组件截图：`pnpm fixtures:shot <id>`（[fixtures 文档](docs/agents-md-refs/component-fixtures.md)）。
- 截图/GIF 仅可使用带种子数据的开发构建、fixtures 或模拟数据，严禁包含真实用户数据。

# 代码风格

## 避免多余注释

- 仅在代码本身不足以表达意图时添加注释。
- 保持精炼，尽量控制在 1 行以内（解释“为什么”而非“怎么做”）。

# 一等公民（必须兼顾的维度）

每项改动都必须考虑以下领域：

1. 跨平台支持（macOS / Linux / Windows）
   - 在运行时做好平台分支保护；使用具备平台感知的快捷键、路径及现有进程包装器。修改平台相关代码、进程、Shell、快捷键、路径或原生模块前，请先阅读 [`docs/agents-md-refs/cross-platform-support.md`](./docs/agents-md-refs/cross-platform-support.md)。
2. 远程主机（Remote hosts）
   - 功能应同时在本地与远程主机上正常工作。
3. 移动端（Mobile）
4. 文件夹工作区（Folder Workspaces）
   - 不要假设每个工作区都是 Git worktree。

# 避坑指南

## Git / GitHub

修改涉及 `git`、`gh`、源码管理或代码评审相关逻辑时，请先阅读 [`docs/agents-md-refs/git-workflow.md`](./docs/agents-md-refs/git-workflow.md)。

# 定制开发约束、桌面端构建与上游同步

本定制分支（`myxt-main-261224` / `mac-pure-orca`）基于上游 `origin/main` 长期演进，所有定制开发规范、上游兼容性要求、桌面端构建流程、改动日志与上游同步流程均维护在 [`docs/agents-md-refs/myorca-builds-and-custom-changes.md`](./docs/agents-md-refs/myorca-builds-and-custom-changes.md)。

**AI Agent 硬性约束（每次定制开发必须遵守）：**

1. **开发前必读**：进行任何新功能开发、原有功能改造、构建打包或上游同步前，必须先阅读 [`docs/agents-md-refs/myorca-builds-and-custom-changes.md`](./docs/agents-md-refs/myorca-builds-and-custom-changes.md)。
2. **上游兼容优先**：新功能必须独立目录隔离（`xt-*` 命名空间），对上游已有文件仅做最小化增量挂载，严禁大面积重写或顺手格式化未改动的上游代码。
3. **多平台兼容与显式提醒**：所有功能开发与改造必须兼顾 macOS、Windows、Linux 多平台兼容（路径、Shell、进程、快捷键、权限、打包等，同步参考 [`docs/agents-md-refs/cross-platform-support.md`](./docs/agents-md-refs/cross-platform-support.md)）；若遇到确实绕不开的平台差异或兼容限制，**必须在回复、UI/运行时提示及改动日志中向用户明确提醒**（写明受影响平台、原因与规避方式），严禁静默忽略。
4. **Web 端默认 6768 端口 & 桌面端数据目录复用与互斥运行（防数据目录冲突）**：启动正式 Web 服务（`orcad`）时**默认必须使用 `6768` 端口**（`--port 6768`），以保持与手机 App 已有配对的无缝联通，并默认复用本机桌面端数据目录以保持工作区、会话与配对一致——**macOS 必须显式设置 `ORCA_USER_DATA="$HOME/Library/Application Support/orca"`（本机为 `/Users/xutao/Library/Application Support/orca`，常驻服务已固化在 `/Users/xutao/Library/LaunchAgents/com.tangsen.myorca.web.plist`；未设置时 `orcad` 会回退到 `~/.orca` 导致工作区与配对不一致）**；**Windows 必须显式设置 `ORCA_USER_DATA` 为 `%APPDATA%\orca`（PowerShell：`$env:ORCA_USER_DATA = "$env:APPDATA\orca"`，如 `C:\Users\Administrator\AppData\Roaming\orca`；未设置时 `orcad` 会回退到 `%USERPROFILE%\.orca` 导致工作区不一致）**。同一数据目录与 `6768` 端口同一时间**只能启动桌面端（`myOrca.app` / `Orca.exe`）或 Web 端（`orcad`）中的一个**，严禁同时启动。启动任一端前必须先检查并停止另一端（macOS `launchd` 常驻 Web 服务须使用 `/Users/xutao/.myorca_web/myorca-web.sh stop`，不可直接 `kill`；Windows 启动前需确认无 `Orca.exe` 或占用 `6768` 端口的 `orcad` 进程）；若确需临时并行调试，必须通过 `ORCA_USER_DATA` 指定独立临时目录并换用其他端口。
5. **HTTP-Web 快速编译与按需重启（避免误中断本地会话）**：日常迭代**默认仅编译并启动 HTTP Web 端**（桌面端仅在用户明确要求时编译）；重启 `6768` 会中断本地正在执行的原生 Chat 轮次（终端与远程主机不受影响），必须严格按改动范围决定是否重启（详见 [`docs/agents-md-refs/myorca-builds-and-custom-changes.md`](./docs/agents-md-refs/myorca-builds-and-custom-changes.md)）：
   - **macOS**：优先使用 `/Users/xutao/.myorca_web/myorca-web.sh` 封装命令——仅改前端（`src/renderer/`）→ `myorca-web.sh build-web`（约 8s，**严禁重启 `6768`**，刷新浏览器即生效；改动 `packages/` 时加 `--with-packages`）；仅改后端/RPC → `myorca-web.sh build-orcad --restart`（约 11s，或先不带 `--restart` 编译）；前后端同改 → `myorca-web.sh build-all --restart`（约 12s 并行构建）；高频调 UI → `myorca-web.sh dev-web`（Vite HMR <1s，不重启 `6768`）。
   - **Windows / 跨平台**：优先使用仓库独立脚本 `.\config\scripts\xt-web\xt-web.ps1`（跨平台入口 `node config/scripts/xt-web/xt-web-build-and-serve.mjs`）——仅改前端 → `-Mode web`（默认 ~15.5s，加 `-Fast` ~11.2s，**不重启 `6768`**）；仅改服务端 JS → `-Mode server`（纯增量 JS ~5.5s + 重启）；前后端同改 → 默认并发或 `-Fast`（纯编译 ~14.8–17.8s，传 `-NoRestart` 可先只编译不重启）；首次/原生变动/发版前 → `-Full`。
6. **编译依赖路径复用与跨平台环境沉淀（强制）**：
   - **当前 Windows 编译工具链根目录**：`C:\orca-build-seanettle`（拉取代码后可直接 `. .\config\scripts\xt-web\xt-win-build-env.ps1` 一键加载），包含：Node `v24.24.0`（`C:\orca-build-seanettle\node-v24.24.0-win-x64\node.exe`，用于覆盖系统默认 Node 22）、`pnpm 12.18.0`（`C:\orca-build-seanettle\pnpm.cmd`，共享 `store`/`cache`）、VS 2022 Build Tools / MSBuild（`C:\orca-build-seanettle\VS\MSBuild\Current\Bin\MSBuild.exe`，C/C++ N-API 原生模块编译）、Rust/Cargo `1.100.1`（`C:\orca-build-seanettle\cargo\bin` + `rustup`，编译 `orca-terminal-host` / `orca-sidecar` 等 4 个 Rust 二进制）、Python `3.13.17`（`C:\ServBay\packages\python\current\python.exe`，`node-gyp` 依赖）、Bun `1.4.5`（`C:\ServBay\bin\bun.cmd`）、Electron/Builder 缓存（`C:\orca-build-seanettle\electron` & `builder`）以及 Git SSH 代理辅助 `C:\Program Files\Git\ucrt64\bin\connect.exe`（配合本地 Clash Verge `127.0.0.1:7897`）。完整路径对照表见 [`docs/agents-md-refs/myorca-builds-and-custom-changes.md`](./docs/agents-md-refs/myorca-builds-and-custom-changes.md)。
   - **跨平台缺失自愈与主动回写**：在 macOS / Windows / Linux 任一平台编译时，若未找到上述或文档中登记的编译依赖路径，AI Agent 必须主动探测本机实际路径、补充额外环境路径或在可复用持久化目录中安装/配置缺失工具链（避免依赖无法复用的一次性临时目录）；**凡在任何平台新发现、新安装或新增了编译环境与工具链路径，必须主动将其路径、环境变量与备注追加写入 `AGENTS.md` 与 [`docs/agents-md-refs/myorca-builds-and-custom-changes.md`](./docs/agents-md-refs/myorca-builds-and-custom-changes.md) 中**，方便下次拉取代码直接复用编译、节省时间。
7. **Git 单分支精准拉取（避免拉取上千无关分支）**：本仓库远程包含上千个上游历史开发分支，严禁无故执行 `git fetch --all` 或对 `origin` 配置通配 `*` 拉取全部分支。日常更新请指定目标分支增量拉取（如 `git fetch origin mac-pure-orca` / `git fetch origin main`，并将 `remote.origin.fetch` 收窄为仅追踪所需分支）；新机器首次克隆推荐使用无 Blob 部分克隆加单分支（`git clone --filter=blob:none --single-branch -b mac-pure-orca <url>`），既能快速拉取又保留完整提交图，不破坏 `merge-base` 与上游合并（不建议对开发库使用 `--depth=1` 浅克隆）。
8. **自动追加日志（强制）**：每次完成定制功能开发、改造或修复后，**在提交前必须自动**按统一模板将本次改动追加到 [`docs/agents-md-refs/myorca-builds-and-custom-changes.md`](./docs/agents-md-refs/myorca-builds-and-custom-changes.md) 的「当前定制改动日志」末尾，无需等待用户额外提醒。
