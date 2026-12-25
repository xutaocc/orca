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

# macOS ARM64 桌面端构建

以下记录来自本机 Apple Silicon macOS 上已验证通过的桌面端构建流程。

- 桌面端构建请使用 Node 24。仓库当前声明依赖 Node 24，而系统环境中可能同时安装了 Node 22。
- 需要下载依赖时保持 Clash 可用，本机使用的本地 HTTP/HTTPS 代理为 `http://127.0.0.1:7897`。
- `pnpm install` 后默认的 Bun 可选包可能缺失或损坏。遇到该情况时，请改用原生编译器直接运行类型检查脚本，而不要直接运行原生 `tsc`：
  `node config/scripts/workspace-package-build/build-workspace-packages.mjs && node config/scripts/typecheck/project-execution/run-typecheck-projects-in-parallel.mjs --compiler=native`
- 本机的 macOS 27 SDK 会导致 Rust 与原生 Node 插件链接失败（`libSystem.B.tbd: unknown architecture`）。构建时需将 `SDKROOT` 设置为已安装的兼容 SDK，例如 `/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk`。
- Rust 与 Swift 原生辅助程序依赖本机的临时工具链缓存。执行 `build:native` 时，需在 `PATH` 中保留 `CARGO_HOME`、`RUSTUP_HOME` 和 Rust 的 `bin` 目录。SwiftPM 可能出现 `BuildServerProtocol` 符号不匹配错误，构建时应复用已知兼容的 Swift 包装器/工具链，而不要修改仓库中的 Swift 源码。
- 打包前先移除或移走仓库 `dist/` 下旧的失败构建目录。否则 Electron Builder 可能会递归把先前的 `dist/*/Orca.app` 再次打入，导致生成数 GB 的 `app.asar` 并最终触发 4.2 GB ASAR 体积上限失败。
- 排查打包问题时，优先将输出目录指向仓库外部（例如 `-c.directories.output=/tmp/orca-final-output`）；若产物需保留在仓库内，`dist/` 下也只应保留当前这一次的输出。
- 已验证可复用的缓存版 ARM64 构建顺序：`build:desktop`（配合上述 native 类型检查方案）→ `build:native` → `ensure:electron-runtime` → `node config/scripts/desktop-distribution/macos/build-mac-local.mjs dmg zip --arm64`。
- 本地构建没有 Apple Developer 证书身份，Electron Builder 可能会跳过外层应用签名。本地自用产物需手动执行 ad-hoc 签名：`codesign --force --deep --sign - path/to/Orca.app`，并使用 `codesign --verify --deep --strict` 校验（注意：这并非 Apple 公证）。
- 交付前必须验证最终产物：用 `file` 检查主二进制架构，对 DMG 执行 `hdiutil verify`，对 ZIP 执行 `unzip -tq`，并确认打包后的 Rust 终端宿主冒烟校验通过。若 `verify-packaged-rust-terminal-host` 失败，切勿分发该应用。

# Windows x64 桌面端构建

以下记录来自已验证通过的 Windows 11 x64 桌面端构建与 NSIS 安装包打包流程。

- 在 PowerShell 中执行构建命令前，先 dot-source 复用 `C:\orca-build-seanettle` 中的隔离构建工具链与缓存：
  `$b = 'C:\orca-build-seanettle'; . "$b\env.ps1"`
- 该环境已内置 Node 24（`node-v24.24.0-win-x64`）、带共享 store/cache 的 `pnpm`（`PNPM_CONFIG_STORE_DIR`、`PNPM_CONFIG_CACHE_DIR`）、Rust（`CARGO_HOME`、`RUSTUP_HOME`、`CARGO_BUILD_JOBS=4`）、VS Build Tools（`VS`）、Python（`npm_config_python`）、`ORCA_BACKGROUND_LAUNCH=1`，以及本地 Electron / `electron-builder` 缓存（`ELECTRON_CACHE`、`ELECTRON_BUILDER_CACHE`）。
- 打包前先关闭任何从 `dist\win-unpacked\` 启动的 `Orca.exe`（`Get-Process -Name Orca -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*\dist\*' }`），避免 Windows 文件锁导致 `electron-builder` 无法覆写 `dist\win-unpacked`。
- 已验证的构建与打包顺序：
  1. 构建桌面端资源（含类型检查）：`pnpm run build:desktop`（若针对性检查已通过，增量重建 JS/renderer/main 可用 `pnpm run build:desktop:assets`，约 2 分钟）。
  2. 确保 Electron 原生运行时就绪：`pnpm run ensure:electron-runtime`。
  3. 使用本地 Electron 分发缓存打包免安装目录与 NSIS 安装程序：
     `pnpm exec electron-builder --config config/electron-builder.config.cjs --win "-c.electronDist=$b"`
- 传入 `-c.electronDist=$b` 可避免重复下载 Electron 二进制压缩包。缓存重建时，`electron-builder` 的 `beforeBuild` 钩子会复用已编译的 Rust 辅助程序（`orca-sidecar.exe`、`orca-terminal-host.exe`、`orca.exe`、`orca-administrator-restart.exe`、`orca-agent-hook.exe`）与共享的 `node-pty` / `@vscode/windows-process-tree` N-API 构建产物（总耗时约 2.2 分钟）。
- 确认打包日志中以下校验均输出 `OK`：`verify-packaged-main-chunks`、`verify-packaged-node-pty`（ConPTY 进程树归属）、`verify-packaged-daemon-entry`、`verify-packaged-rust-terminal-host`、`generate-node-compile-cache` 与 `verify-windows-installer-archive`。
- 输出产物位于 `dist\win-unpacked\Orca.exe`（免安装便携版）与 `dist\orca-windows-setup.exe`（NSIS 安装包）。

# 定制改动与上游同步

本定制分支为基于 `origin/main` 维护的 `myxt-main-261224` / `mac-pure-orca`。每当定制分支有新改动时，都必须及时更新本节。每条记录需写明提交哈希、涉及文件、行为说明以及与上游的冲突边界。

## 当前定制改动日志

- `dea7602a5ef`：在 `src/shared/plugins/workers/plugin-host-api-workspace-methods.ts` 新增结构化插件 Host API `agent-session.open`，并在 `src/main/plugins/workers/host-api/plugin-host-workspace-method-bindings.ts` 完成绑定。它通过 `session.tabs.activate` 根据工作区和不可变会话 ID 激活会话。冲突解决方式：保留上游 Host API 注册表，将该方法作为增量条目追加。
- `9709579ddd4`：在 `src/main/plugins/workers/host-api/plugin-host-workspace-method-bindings.ts` 中将结构化会话激活标记为带用户意图的调用方导航。若上游调整该绑定，保留上游激活语义并仅重新应用 `navigation: 'caller'` 与 `intent: 'user'` 字段。
- `c2db04bdd80`：在 `src/renderer/src/components/sidebar/chrome/HelpMenuItems.tsx` 中添加只读的 `重制版` 标签，使用 `Tag` 图标与 i18n 回退文案。若组件被重构，保留上游菜单操作并将其作为最后一个菜单项重新加入。
- `ed2ff298d11`：在 `AGENTS.md` 中记录已验证的 macOS ARM64 构建流程。Rebase 时保留本节，并在末尾追加新的构建发现而非覆盖。
- `6cf8371d83f`：在 `config/electron-builder.config.cjs` 中支持通过 `ORCA_CUSTOM_APP_NAME` 与 `ORCA_CUSTOM_APP_ID` 配置自定义 macOS 构建。当前定制构建使用 `myOrca` 与 `com.tangsen.myorca`，必须与上游 `Orca` 标识保持区分，以避免 macOS TCC 权限和单实例锁冲突。ad-hoc 签名也必须使用 `com.tangsen.myorca` 作为 identifier，生成的 `myOrca.app` 需与上游应用分别授予辅助功能（Accessibility）和自动化（Automation）权限。
- `97a3585dd02`..`9f603e94198`：在 `src/renderer/src/features/xt-session-tools/` 下新增独立隔离的原生 XT 会话工具箱功能，支持跨工作区、Bot 及远程主机原生跳转、完整会话聚合（置顶待处理/执行中、最近完成/操作/访问模式、响应式访问追踪）、内联会话重命名和提示词工具。对上游入口文件的触碰仅限于右侧边栏标签页注册与懒加载：`src/shared/ui-chrome/ui-chrome-types.ts`、`src/renderer/src/store/slices/right-sidebar/right-sidebar-route.ts`、`src/renderer/src/components/right-sidebar/activity-bar/right-sidebar-default-activity-items.ts`、`src/renderer/src/components/right-sidebar/right-sidebar-panel-loaders.ts`、`src/renderer/src/components/right-sidebar/RightSidebarPanelLoadingState.tsx` 与 `src/renderer/src/components/right-sidebar/right-sidebar-panel-content.tsx`。同步上游时保留上游右侧边栏条目并增量重放 `'xt-session-tools'`。
- `27446fe2907`：新增基于当前聊天界面激活模型的 XT 提示词优化、下一步建议和 AI 会话重命名能力，位于 `src/shared/xt-session-tools/xt-prompt-generation-types.ts`、`src/main/xt-session-tools/xt-prompt-generation-ipc.ts`、`src/preload/api/xt-session-tools-bridge.ts` 及 `src/renderer/src/features/xt-session-tools/actions/xt-active-model-resolver.ts`。对上游入口的触碰仅限 `src/main/ipc/native-app-handlers.ts`、`src/preload/index.ts` 与 `src/preload/api-types.ts` 中的 1 行增量注册；同步上游时保留这些增量桥接注册即可。
- `ec5e5a30752`：在 `src/renderer/src/features/xt-session-tools/actions/xt-session-context-reader.ts`、`src/shared/xt-session-tools/xt-prompt-generation-types.ts` 和 `src/main/xt-session-tools/xt-prompt-generation-ipc.ts` 中为 XT 提示词优化、下一步建议与 AI 重命名增加可配置多轮对话上下文（`off` / `recent_1` / `recent_3` / `recent_5`），通过 `agentSession.history` 读取并以 `nativeChat.readSession` 兜底。未额外触碰任何上游入口文件。
- `xt-session-tools` UI 与 Bot 跳转打磨：在 `src/renderer/src/features/xt-session-tools/model/xt-session-ranking.ts` 中对齐原 `orca-plus` 的排序与彩色占比进度条，将 Bot 折叠为以 Bot 命名的单一主入口，跳转时展开并聚焦 Bot 聊天，并通过 `src/renderer/src/components/right-sidebar/activity-bar/right-sidebar-default-activity-items.ts`、`src/renderer/src/components/right-sidebar/activity-bar/right-sidebar-activity-visibility.ts` 与 `src/renderer/src/components/right-sidebar/activity-bar/right-sidebar-effective-tab.ts` 中的增量守卫让 `xt-session-tools` 在 Bot 页面也保持可见和固定。
- `xt-session-tools` 一键最低思考档位动作与 Runtime RPC（`xtSessionTools.generatePrompt`）：在 `src/main/xt-session-tools/xt-prompt-generation-core.ts`、`src/main/xt-session-tools/xt-prompt-generation-rpc.ts`、`src/shared/rpc-contract/xt-session-tools-params.ts`、`src/renderer/src/web/preload-api/agents/web-xt-session-tools-api.ts` 与 `src/renderer/src/features/xt-session-tools/hooks/use-xt-quick-actions.ts` 中新增免确认直出提示词优化、下一步建议和 AI 重命名（含撤销/重试与会话锁保护）。对上游入口的触碰仅限于 `src/main/runtime/rpc/methods/lazy-integration-rpc-method-groups.ts`、`src/main/runtime/rpc/methods/rpc-method-registry.ts`、`src/renderer/src/web/web-preload-api.ts` 的增量注册及重新生成的 `src/shared/rpc-contract/rpc-params-catalog.generated.ts`。
- `e31258e`..`4c349d3`：在 `src/renderer/src/features/xt-session-tools/` 中优化 `xt-session-tools`：通过 `useStructuredChatTabNames()` 解析远程/原生会话标题并通过 `runtimeEnvironments` 映射远程 `runtime:<uuid>` 主机名，将置顶待处理/执行中区块移至模式/条数控制下方，移除顶部 `XT原生` 标签，在面板内非阻塞可编辑浮窗（`XtResultPopover.tsx`）中展示提示词优化与下一步建议结果（支持关闭与复制并关闭），并通过 `structuredAgentSessionDraftScopeKey(session.id)` 读写聊天草稿。未触碰任何上游入口文件。
- `32c9e85d0a8`：`xt-session-tools` 运行状态与 `orcad` ASCII 校验修复，涉及 `src/renderer/src/features/xt-session-tools/`（`model/xt-session-status.ts`、`model/xt-session-target.ts`、`model/xt-session-aggregator.ts`、`model/xt-session-ranking.ts`、`components/XtSessionRow.tsx`、`components/XtActiveHeader.tsx`）与 `src/main/xt-session-tools/xt-prompt-generation-core.ts`：将仅剩后台监控任务的会话（`workingMode === 'monitoring'`）排除出置顶运行区并归类为 `done`（附带低调灰色 `后台` 标签）；置顶运行会话改用侧边栏稳定顺序（`categoryRank` → `sortOrder` → `id`）替代易抖动的 `updatedAt`；将 `xt-prompt-generation-core.ts` 正则中的非 ASCII 字符改为 `\uXXXX` 转义以通过 `pnpm run build:orcad` 的 ASCII 校验。未触碰任何上游入口文件。
- `50303245155`：`xt-web-admin` Web 端多主机对齐、移动端设置与分享链接二次复制，涉及 `src/shared/xt-web-admin/xt-web-admin-types.ts`、`src/shared/rpc-contract/xt-web-admin-params.ts`、`src/main/xt-web-admin/`（`xt-web-admin-rpc.ts`、`xt-web-admin-sharing.ts`）、`src/renderer/src/web/`（`pairing/web-remote-environment-codec.ts`、`runtime/client/web-remote-environment-pool.ts`、`runtime/client/web-runtime-session.ts`、`preload-api/runtime/web-pairing-verify.ts`、`preload-api/runtime/web-runtime-environments-api.ts`、`preload-api/host-capabilities/web-mobile-api.ts`）、`src/renderer/src/components/sidebar/worktree-list/controls/`（`sidebar-web-primary-host.ts`、`sidebar-host-options.ts`）以及 `src/renderer/src/components/settings/`（`runtime-environments/pairing/use-reissue-runtime-grant.ts`、`RuntimeAccessGrantList.tsx`、`RuntimePairingUrlGenerator.tsx`、`use-runtime-environment-catalog.ts`、`settings-remote-security-section-renderers.tsx`、`settings-setup-workflow-section-renderers.tsx`、`settings-navigation-capability-sections.ts`）：Web 端从主服务器 `orca-environments.json` 自动同步并直连多台远程服务器，隐藏占位本地主机并显示主服务器真实机器名，在 Web 端开放「远程服务器」分享管理与「移动端」设置面板，并为桌面端与 Web 端统一增加有效链接过期时间/`永久` 显示及安全无感二次复制（`复制链接` / `复制 Web`）。对上游入口文件的触碰仅限于 `src/main/runtime/rpc/`（`core.ts`、`dispatch/dispatcher-stream-options.ts`、`server/runtime-rpc-device-dispatch.ts`、`server/runtime-rpc.ts`、`methods/lazy-integration-rpc-method-groups.ts`、`methods/rpc-method-registry.ts`）中的增量 `webAdminSharing` 上下文挂载、`src/main/ipc/mobile.ts` 与 `src/main/ipc/register-lazy-mobile-handlers.ts` 中的 `mobile:reissueRuntimeAccessLink`、`src/preload/api/mobile/`（`mobile-api.ts`、`mobile-bridge.ts`）、`src/shared/remote-runtime/host-catalog/runtime-access-grants.ts` 以及重新生成的 `src/shared/rpc-contract/rpc-params-catalog.generated.ts`。

## 上游同步流程

- 同步前先执行 `git fetch origin main`，逐条检查 `origin/main..myxt-main-261224` 中的提交，并保持每个定制提交独立。
- 先基于上游完成 rebase 或 merge，再按上述顺序重新应用各定制提交。严禁将生成的 `dist/` 产物提交进源码历史。
- 最高冲突风险文件包括：插件 Host API 表、插件 Host API 绑定、`HelpMenuItems.tsx`、`electron-builder.config.cjs` 以及本文件。请手动解决冲突并针对每个改动区域重跑对应检查。
- 始终通过 `ORCA_CUSTOM_APP_NAME` 和 `ORCA_CUSTOM_APP_ID` 控制定制应用身份；上游发布构建必须继续默认使用 `Orca` 名称与 `com.stablyai.orca`。
- 同步完成后检查 `git diff origin/main...HEAD`，运行针对性检查，并在推送前立即运行一次 `pnpm check:changed`。推送前务必将新的定制提交记录到本文件中。
