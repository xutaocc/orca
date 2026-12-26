# 定制开发规范与上游兼容性约束（AI Agent 必读）

本分支（`myxt-main-261224` / `mac-pure-orca`）基于上游官方 `origin/main` 维护。后续所有新增功能与原有功能改造，都必须以**“长期低冲突同步上游 `main`”**为第一工程约束。

## 1. 架构隔离与命名空间原则

- **新功能必须落在独立目录**：
  - 渲染进程功能模块：`src/renderer/src/features/xt-<模块>/`
  - 主进程 / `orcad` 服务端模块：`src/main/xt-<模块>/`
  - 共享类型与协议：`src/shared/xt-<模块>/`、`src/shared/rpc-contract/xt-<模块>-params.ts`
  - 侧边栏/设置页/Web 运行时新增辅助逻辑：单独新建 `*-xt-*.ts` 或独立小文件（如 `sidebar-web-primary-host.ts`、`web-remote-environment-pool.ts`、`use-reissue-runtime-grant.ts`），不要把大段逻辑直接塞进上游原有文件。
- **独立接口命名空间**：新增 Runtime RPC、IPC 通道、localStorage 键、CSS 类名前缀统一使用 `xt` 前缀（如 `xtSessionTools.*`、`xtWebAdmin.*`、`xt-*`），避免与上游未来新增功能发生命名冲突。
- **不改写上游既有语义**：尽量通过新增方法或包装层扩展能力，不要破坏上游原有函数签名、默认行为或桌面端默认发布配置（例如 `ORCA_CUSTOM_APP_NAME` / `ORCA_CUSTOM_APP_ID` 仅在显式配置时生效）。

## 2. 上游已有文件的最小侵入边界

- **薄接入层原则**：上游已有文件原则上只允许“胶水挂载”（建议控制在 1~15 行以内，如 import、Tab/路由/RPC/IPC 注册、单点守卫或 1 行辅助函数调用），业务逻辑全部抽离到独立文件中。
- **禁止顺手改动无关代码**：严禁顺手重构、重排或全文件格式化未修改的上游代码，避免制造无意义的 diff 放大合并冲突。
- **遵守单文件行数与构建契约**：
  - 仓库 `oxlint` 强制 `max-lines <= 300`，触碰接近 300 行的上游文件（如 `core.ts`、`web-runtime-session.ts`）时，优先将新代码抽到独立文件再引入，不要把原文件撑爆。
  - 会被打入 `orcad` 服务端的源码不得在正则字面量等位置写入未转义的非 ASCII 字符（请使用 `\uXXXX` 转义），确保 `pnpm run build:orcad` 的 ASCII 校验通过。
  - 凡新增或修改 RPC 参数 Schema，必须运行 `pnpm run generate:rpc-params-catalog` 同步更新 `src/shared/rpc-contract/rpc-params-catalog.generated.ts`，并用 `pnpm run verify:rpc-params-catalog` 校验。
- **文档冲突边界**：`AGENTS.md` 保持精炼入口，详细构建经验、定制日志与流程约束统一写入本文件，减少同步上游 `AGENTS.md` 时的冲突面。

## 3. 多平台兼容约束（macOS / Windows / Linux）

- **默认按三端兼容方式设计**（详细底线见 [`cross-platform-support.md`](./cross-platform-support.md)）：
  - **路径与换行**：严禁硬编码 `/` 拼接系统路径或假设大小写敏感；处理文件路径优先使用 `node:path` 与仓库已有跨平台路径工具，文本分割统一兼容 `\r?\n`。
  - **进程与 Shell**：优先复用仓库进程包装器（如 `@orca/process-host`），不要假设默认 Shell 是 `zsh`/`bash` 或存在 POSIX 专属命令（如 `lsof`、`pkill`、`chmod`、`launchctl`）；若必须按平台调用系统工具，需在运行时通过 `process.platform` 做好分支保护。
  - **快捷键与 UI 行为**：快捷键、菜单、剪贴板、窗口焦点、系统托盘/菜单栏、文件系统权限等行为必须具备平台感知能力；同时兼顾远程主机跨平台组合（例如 macOS 客户端连 Linux/Windows 远程主机）。
  - **构建与打包脚本**：新增配置或打包参数时不得破坏其他平台构建链路（macOS ARM64、Windows x64、Linux）。
- **绕不开的兼容问题必须明确提醒（强制）**：
  1. **向用户显式提醒**：只要某项功能或实现方式在 macOS / Windows / Linux 任一平台存在无法绕开的差异、功能受限、需要额外系统权限或依赖特定运行方式（例如 `launchd` vs `systemd` vs Windows 服务、macOS TCC 权限、Windows 文件锁等），**必须在方案沟通或交付回复中单独醒目提醒用户**，写明：受影响平台、原因、实际表现以及推荐替代/规避方式，严禁静默降级或默认忽略。
  2. **运行时/UI 明确反馈**：在受限平台上不得静默失败或直接抛未捕获异常，应做安全降级并给出清晰的中文提示。
  3. **文档留痕**：在下方「当前定制改动日志」的 `平台兼容说明` 中同步记录该限制，确保后续在其他平台构建或维护时一目了然。

## 4. 每次开发的标准流程约束

1. **开发前评估**：先列出本次将新建的独立文件与必须触碰的上游文件清单；同步评估 macOS / Windows / Linux 三端兼容性，若存在绕不开的平台限制，开发前即向用户说明。若某个上游文件预计改动超过 20 行，先思考能否进一步抽离为独立模块。
2. **开发中验证**：
   - 仅运行改动范围内的 `oxfmt`、`oxlint`、`vitest` 与类型检查（注意 Bun 缺失时用 `--compiler=native`）；
   - 涉及 Web 端或 `orcad` 服务端改动时，运行 `pnpm run build:web` / `pnpm run build:orcad` 实测；
   - 涉及双端（桌面端 + Web 端）功能时，同步检查 Preload IPC 与 Web Preload API 两套桥接是否一致。
3. **Web 端默认 6768 端口、桌面端数据目录复用与运行互斥（手机 App 联通 & 防数据目录冲突）**：
   - 启动正式 Web 服务（`orcad`）时**默认必须绑定 `6768` 端口**（`--port 6768`，与桌面端保持一致），确保手机 App 能够直接复用既有配对无缝联通，无需反复重新扫码。
   - **默认复用桌面端用户数据目录（保持工作区、会话与配对一致）**：
     - **macOS**：桌面端（`myOrca.app` / `Orca.app`）默认使用 `~/Library/Application Support/orca`（本机即 `/Users/xutao/Library/Application Support/orca`），而 `orcad` 在未设置 `ORCA_USER_DATA` 时会回退到 `~/.orca`（或 `$XDG_DATA_HOME/Orca`）。因此在 macOS 每次启动/重启正式 Web 服务时，**必须显式设置 `ORCA_USER_DATA="$HOME/Library/Application Support/orca"`**（常驻 `launchd` 服务已固化在 `/Users/xutao/Library/LaunchAgents/com.tangsen.myorca.web.plist` 中，日常优先使用 `/Users/xutao/.myorca_web/myorca-web.sh` 启停），确保重启后继续复用之前的工作区、会话与手机配对数据。
     - **Windows**：桌面端（`Orca.exe`）默认使用 `%APPDATA%\orca`（如 `C:\Users\Administrator\AppData\Roaming\orca`），而 `orcad` 在未设置 `ORCA_USER_DATA` 时会回退到 `%USERPROFILE%\.orca`。因此在 Windows 每次启动/重启正式 Web 服务时，**必须显式设置 `$env:ORCA_USER_DATA = "$env:APPDATA\orca"`**，确保工作区与桌面端完全一致。
   - 同一用户数据目录（包含 `orcad.lock`、SQLite 会话库、PTY daemon 与配对表）与 `6768` 端口同一时间**只能由桌面端或 Web 端（`orcad`）其中一个进程持有**，严禁同时启动。
   - 切回桌面端前，先停止 Web 端（macOS `launchd` 常驻服务须执行 `/Users/xutao/.myorca_web/myorca-web.sh stop`，避免 `KeepAlive` 自动拉起；Windows 先停止监听 `6768` 端口的 `orcad` 进程）；切回 Web 端前，先完全退出桌面端再启动。
   - 若确需临时并行调试，必须为调试实例显式指定独立的 `ORCA_USER_DATA` 目录与非 `6768` 端口，严禁共用正式数据目录。
4. **提交前强制动作（自动追加文档）**：在 `git commit` 之前（或同一次提交内），AI Agent **必须自动**按下方模板把本次改动追加到本文件「当前定制改动日志」末尾。

## 5. AI Agent 自动追加改动日志规则（强制）

- **触发时机**：每次完成新功能开发、原有功能定制改造、重要 Bug 修复或构建/同步流程更新，均须**自动执行追加**，不得等待用户提醒，也不得删除或覆盖历史条目。
- **追加位置**：本文件 `## 当前定制改动日志` 列表的最末尾。
- **统一记录模板**（提交前若尚无 commit 哈希，可先写日期与主题，或提交后补齐哈希；同一提交内可直接写日期 + 功能标识）：
  ```markdown
  - `<YYYY-MM-DD>`（`<commit哈希或模块标识>`）`<一句话概括本次改动>`：
    - **新增独立文件**：`<路径列表，若无则写“无”>`
    - **触碰的上游文件**：`<路径列表及改动性质，若无则写“无”>`
    - **行为说明**：`<核心功能、配置项或修复点>`
    - **平台兼容说明**：`<macOS / Windows / Linux 均兼容；若存在绕不开的平台差异/限制，必须写明受影响平台、原因与规避方式>`
    - **上游冲突边界**：`<同步上游时的保留/重放策略>`
  ```

---

# HTTP-Web 快速编译与按需重启

本机 macOS 常驻 HTTP-Web 服务（`6768` 端口）通过 `/Users/xutao/.myorca_web/myorca-web.sh` 统一封装了极速增量构建与 `launchd` 服务管理（脚本内部已自动配置 Node 24 `PATH`、`ORCA_BACKGROUND_LAUNCH=1` 与兼容 `SDKROOT`，`launchd` plist 已固化 `ORCA_USER_DATA=/Users/xutao/Library/Application Support/orca`）。

## 命令速查与适用场景

| 命令                                       | 典型耗时 | 是否重启 `6768`    | 用途与适用场景                                                                                                                                |
| ------------------------------------------ | -------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `myorca-web.sh build-web`                  | ~8s      | **否（绝不重启）** | **仅改 Web 前端**（`src/renderer/`）。跳过 `build:packages` 直接构建 `out/web` 并校验；完成后刷新浏览器即生效，完全不中断正在执行的本地会话。 |
| `myorca-web.sh build-web --with-packages`  | ~9s      | **否（绝不重启）** | 改了 `packages/` 且只更新 Web 前端时使用。                                                                                                    |
| `myorca-web.sh build-orcad`                | ~11s     | **否**             | **仅改后端/RPC**（`src/main/`、`src/shared/`），先编译 `out/orcad` 验证通过但不立刻打断当前正在跑的本地会话。                                 |
| `myorca-web.sh build-orcad --restart`      | ~12s     | **是**             | 仅改后端/RPC，且确认可以立即生效时，编译成功后自动重启 `6768`。                                                                               |
| `myorca-web.sh build-all`                  | ~12s     | **否**             | **前后端同时改动**。`build:packages` 只跑一次，随后 `out/web` 与 `out/orcad` 并行构建；默认不重启。                                           |
| `myorca-web.sh build-all --restart`        | ~13s     | **是**             | 前后端同时改动，且确认两者构建成功后立即重启 `6768`。若任一侧构建失败，不会触发重启。                                                         |
| `myorca-web.sh dev-web`                    | <1s HMR  | **否**             | **高频 UI 样式/交互调试**。启动 Vite 开发服务器（`127.0.0.1:5173`）并自动拼出带当前 `#pairing=` 的访问链接，直连运行中的 `6768` 后端。        |
| `myorca-web.sh start` / `stop` / `restart` | ~2s      | 按命令             | 启停/重启 macOS `launchd` 常驻 Web 服务（`com.tangsen.myorca.web`）。停止服务**必须**用 `stop`，不可直接 `kill`。                             |
| `myorca-web.sh status` / `url` / `logs`    | <1s      | 否                 | 查看进程与 `6768` 监听状态、获取当前 Web 配对 URL、查看最近 30 行标准输出/错误日志。                                                          |

## AI Agent 按需重启决策规则

1. **绝不无故重启 `6768`**：重启 `orcad` 会中断本机 `6768` 上**正在执行的原生 Chat 对话轮次**（需用户或 Agent 事后补发提示词继续）；不过 PTY daemon 里的终端进程与远程主机上的会话不会中断。
2. **仅前端改动禁止重启**：只修改了 `src/renderer/` 时，只需执行 `/Users/xutao/.myorca_web/myorca-web.sh build-web`，然后提示用户刷新浏览器即可。
3. **后端改动按需重启**：修改了 `src/main/`、`src/shared/` 或 RPC 契约时，才需要构建 `orcad` 并重启 `6768`；若用户当前可能有正在执行的本地任务或未要求立即重启，优先先跑不带 `--restart` 的 `build-orcad` / `build-all` 验证构建，再按需执行 `restart`（或在明确交付生效时使用 `--restart`）。
4. **跨平台说明**：`/Users/xutao/.myorca_web/myorca-web.sh` 与 `launchd` 仅适用于本机 macOS；在 Windows / Linux 上请使用仓库自带跨平台构建脚本（`pnpm run build:web`、`pnpm run build:orcad`、`pnpm run dev:web`）并配合对应平台的进程/服务管理器按相同原则决定是否重启。

---

# macOS ARM64 桌面端构建

以下记录来自本机 Apple Silicon macOS 上已验证通过的桌面端构建流程。

- 桌面端构建请使用 Node 24。仓库当前声明依赖 Node 24，而系统环境中可能同时安装了 Node 22。
- 需要下载依赖时保持 Clash 可用，本机使用的本地 HTTP/HTTPS 代理为 `http://127.0.0.1:7897`。
- `pnpm install` 后默认的 Bun 可选包可能缺失或损坏。遇到该情况时，请改用原生编译器直接运行类型检查脚本，而不要直接运行原生 `tsc`：
  `node config/scripts/workspace-package-build/build-workspace-packages.mjs && node config/scripts/typecheck/project-execution/run-typecheck-projects-in-parallel.mjs --compiler=native`
- 本机的 macOS 27 SDK 会导致 Rust 与原生 Node 插件链接失败（`libSystem.B.tbd: unknown architecture`）。构建时需将 `SDKROOT` 设置为已安装的兼容 SDK，例如 `/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk`。
- Rust 与 Swift 原生辅助程序依赖本机的临时工具链缓存。执行 `build:native` 时，需在 `PATH` 中保留 `CARGO_HOME`、`RUSTUP_HOME` 和 Rust 的 `bin` 目录。SwiftPM 可能出现 `BuildServerProtocol` 符号不匹配错误，构建时应复用已知兼容的 Swift 包装器/工具链，而不要修改仓库中的 Swift 源码。
- **定制身份隔离（强制，兼容上游与本机共存）**：
  - 本机定制打包必须显式设置 `ORCA_CUSTOM_APP_NAME=myOrca`、`ORCA_CUSTOM_APP_ID=com.tangsen.myorca`（以及本地无 Apple 证书时 `CSC_IDENTITY_AUTO_DISCOVERY=false`），与上游官方 `Orca`（`com.stablyai.orca`）严格区分，避免 macOS TCC 权限（辅助功能/自动化）、Launch Services 注册与单实例锁冲突。
  - 源码中 `config/electron-builder.config.cjs` 保持未设环境变量时回退为 `Orca` / `com.stablyai.orca`，不得写死定制名称，确保与上游发布配置兼容。
- 打包前先移除或移走仓库 `dist/` 下旧的构建目录（例如移至 `/tmp/orca-old-dist-<日期>`）。否则 Electron Builder 可能会递归把先前的 `dist/*/myOrca.app`（或 `Orca.app`）再次打入，导致生成数 GB 的 `app.asar` 并最终触发 4.2 GB ASAR 体积上限失败。
- 排查打包问题时，优先将输出目录指向仓库外部（例如 `-c.directories.output=/tmp/orca-final-output`）；若产物需保留在仓库内，`dist/` 下也只应保留当前这一次的输出（如 `-c.directories.output=dist/myorca-<时间戳>`）。
- 已验证可复用的 ARM64 定制构建顺序：
  1. 完整构建：`build:desktop`（配合上述 native 类型检查方案）→ `build:native` → `ensure:electron-runtime`（若未改动 Rust/Swift 原生代码且 `out/native/` 已有缓存，可直接 `pnpm run build:desktop:assets && pnpm run ensure:electron-runtime` 增量构建）。
  2. 打包 `myOrca` DMG 与 ZIP：
     ```bash
     ORCA_BACKGROUND_LAUNCH=1 \
     SDKROOT=/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk \
     ORCA_CUSTOM_APP_NAME=myOrca \
     ORCA_CUSTOM_APP_ID=com.tangsen.myorca \
     CSC_IDENTITY_AUTO_DISCOVERY=false \
     node config/scripts/desktop-distribution/macos/build-mac-local.mjs dmg zip --arm64 -c.directories.output=dist/myorca-<时间戳>
     ```
- **ad-hoc 签名与权限隔离（强制）**：本地构建没有 Apple Developer 证书身份，Electron Builder 会跳过外层应用签名。本地自用产物必须手动执行带定制 identifier 的 ad-hoc 签名并校验（注意：这并非 Apple 公证）：
  ```bash
  codesign --force --deep --sign - --identifier com.tangsen.myorca path/to/myOrca.app
  codesign --verify --deep --strict path/to/myOrca.app
  codesign -dv path/to/myOrca.app 2>&1 | grep -E 'Identifier=|Signature='
  ```
  确认输出 `Identifier=com.tangsen.myorca` 与 `Signature=adhoc`；生成的 `myOrca.app` 需在 macOS「系统设置 → 隐私与安全性」中与上游 `Orca.app` 分别授予辅助功能（Accessibility）和自动化（Automation）权限。
- 交付前必须验证最终产物：用 `file path/to/myOrca.app/Contents/MacOS/myOrca` 检查主二进制架构（`arm64`），对 DMG 执行 `hdiutil verify`，对 ZIP 执行 `unzip -tq`，并确认打包日志中 `verify-packaged-daemon-entry`、`macos-terminal-host`、`verify-packaged-rust-terminal-host`、`generate-node-compile-cache` 均输出 `OK`。若 `verify-packaged-rust-terminal-host` 失败，切勿分发该应用。
- 启动新打包的 `myOrca.app` 前，若 `6768` 的常驻 Web 服务正在运行，须先执行 `/Users/xutao/.myorca_web/myorca-web.sh stop` 释放默认数据目录锁。
- **macOS HTTP Web 服务（`orcad` + `out/web`）默认启动与桌面端数据目录复用**：
  - 优先使用已配置好的 `launchd` 常驻服务（`/Users/xutao/Library/LaunchAgents/com.tangsen.myorca.web.plist`，已固化 `ORCA_USER_DATA=/Users/xutao/Library/Application Support/orca` 与 `--port 6768`）配合 `/Users/xutao/.myorca_web/myorca-web.sh start|stop|restart`。
  - 若需在终端手工直启 `orcad`，必须先完全退出 `myOrca.app` / `Orca.app` 并执行 `myorca-web.sh stop`，再显式指定 `ORCA_USER_DATA` 指向桌面端默认数据目录 `~/Library/Application Support/orca`（否则 `orcad` 会回退到 `~/.orca` 导致工作区与既有配对不一致）：
    ```bash
    ORCA_BACKGROUND_LAUNCH=1 \
    ORCA_USER_DATA="$HOME/Library/Application Support/orca" \
    node out/orcad/orcad-server.js --bind 0.0.0.0 --port 6768 --allow-public --web-client-root out/web
    ```

# Windows x64 桌面端构建

以下记录来自已验证通过的 Windows 11 x64 桌面端构建与 NSIS 安装包打包流程。

- 在 PowerShell 中执行任何构建命令前，推荐直接 dot-source 仓库内置的 Windows 编译环境加载脚本（会自动复用 `C:\orca-build-seanettle\env.ps1`，并在其他机器路径不同时自动探测本机路径并提示缺项）：
  ```powershell
  . .\config\scripts\xt-web\xt-win-build-env.ps1
  ```
  或直接加载本机缓存根目录脚本：`$b = 'C:\orca-build-seanettle'; . "$b\env.ps1"`。
- **本机 Windows 11 x64 编译依赖路径与环境变量清单**（拉取代码后直接复用，避免重复下载/编译）：
  | 工具 / 依赖             | 本机实际路径                                                                      | 对应环境变量                                                           | 版本 / 用途备注                                                                                                            |
  | ----------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
  | 隔离构建缓存根目录      | `C:\orca-build-seanettle`                                                         | `ORCA_BUILD_CACHE_DIR`                                                 | 内置 `env.ps1` 及全部共享缓存，跨工作区/分支复用                                                                           |
  | Node.js 24              | `C:\orca-build-seanettle\node-v24.24.0-win-x64\node.exe`                          | `PATH`（置于最前）                                                     | `v24.24.0`；覆盖系统默认 Node 22，仓库构建强依赖 Node 24                                                                   |
  | pnpm 与共享存储         | `C:\orca-build-seanettle\pnpm.cmd`、`store`、`cache`、`pnpm-home`                 | `PNPM_HOME`、`PNPM_CONFIG_STORE_DIR`、`PNPM_CONFIG_CACHE_DIR`          | `12.18.0`；复用硬链接 store 与下载缓存                                                                                     |
  | MSVC / VS Build Tools   | `C:\orca-build-seanettle\VS`（`MSBuild\Current\Bin\MSBuild.exe`）                 | 由 `node-gyp` / MSBuild 自动发现                                       | VS2022 `17.14`；编译 `node-pty`、`@parcel/watcher`、`windows-security`、`windows-registry` 等 C/C++ N-API 插件及 Rust 链接 |
  | Rust / Cargo / Rustup   | `C:\orca-build-seanettle\cargo\bin`、`C:\orca-build-seanettle\rustup`             | `CARGO_HOME`、`RUSTUP_HOME`、`CARGO_BUILD_JOBS=4`                      | `rustc 1.100.1` / `cargo 1.100.1`；编译 `orca-terminal-host`、`orca-sidecar`、`windows-cli-launcher`、`windows-agent-hook` |
  | Python（`node-gyp`）    | `C:\ServBay\packages\python\current\python.exe`                                   | `npm_config_python`                                                    | `Python 3.13.17`；`node-gyp` 生成 MSVC 工程文件必需                                                                        |
  | Bun                     | `C:\ServBay\bin\bun.cmd`                                                          | `PATH`                                                                 | `1.4.5`；增量类型检查（`pnpm tc:*`）与脚本校验                                                                             |
  | Electron & Builder 缓存 | `C:\orca-build-seanettle\electron`、`C:\orca-build-seanettle\builder`             | `ELECTRON_CACHE`、`ELECTRON_BUILDER_CACHE`、`ELECTRON_GET_USE_PROXY=1` | 缓存 `electron-v45.6.1-win32-x64.zip` 与 NSIS 打包工具                                                                     |
  | Git 与 SSH 代理辅助     | `C:\Program Files\Git\cmd\git.exe`、`C:\Program Files\Git\ucrt64\bin\connect.exe` | `PATH`、`GIT_SSH_COMMAND`                                              | 配合本地 Clash Verge（`127.0.0.1:7897`）加速 GitHub SSH 拉取/推送                                                          |
  | 桌面端共享数据目录      | `%APPDATA%\orca`（本机 `C:\Users\Administrator\AppData\Roaming\orca`）            | `ORCA_USER_DATA`                                                       | Web 端 `orcad` 默认复用此目录以保持与桌面端工作区/配对一致                                                                 |
- **跨平台编译环境缺失处理与回写规则（强制）**：
  - 在其他机器或平台（macOS / Linux / 新 Windows）上若未找到上述路径，AI Agent 必须主动探测本机已安装工具链路径并补充到环境加载逻辑中；若确实缺失，应安装/下载到可持久复用的固定目录（严禁只装在临时目录导致下次无法复用）。
  - 每次在任一平台新发现、新安装或新增编译环境/路径，**必须同步追加记录到 `AGENTS.md` 与本文件对应平台章节中并提交**。
- 打包前先关闭任何从 `dist\win-unpacked\` 启动的 `Orca.exe`（`Get-Process -Name Orca -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*\dist\*' }`），避免 Windows 文件锁导致 `electron-builder` 无法覆写 `dist\win-unpacked`。
- 已验证的构建与打包顺序：
  1. 构建桌面端资源（含类型检查）：`pnpm run build:desktop`（若针对性检查已通过，增量重建 JS/renderer/main 可用 `pnpm run build:desktop:assets`，约 2 分钟）。
  2. 确保 Electron 原生运行时就绪：`pnpm run ensure:electron-runtime`。
  3. 使用本地 Electron 分发缓存打包免安装目录与 NSIS 安装程序：
     `pnpm exec electron-builder --config config/electron-builder.config.cjs --win "-c.electronDist=$b"`
- 传入 `-c.electronDist=$b` 可避免重复下载 Electron 二进制压缩包。缓存重建时，`electron-builder` 的 `beforeBuild` 钩子会复用已编译的 Rust 辅助程序（`orca-sidecar.exe`、`orca-terminal-host.exe`、`orca.exe`、`orca-administrator-restart.exe`、`orca-agent-hook.exe`）与共享的 `node-pty` / `@vscode/windows-process-tree` N-API 构建产物（总耗时约 2.2 分钟）。
- 确认打包日志中以下校验均输出 `OK`：`verify-packaged-main-chunks`、`verify-packaged-node-pty`（ConPTY 进程树归属）、`verify-packaged-daemon-entry`、`verify-packaged-rust-terminal-host`、`generate-node-compile-cache` 与 `verify-windows-installer-archive`。
- 输出产物位于 `dist\win-unpacked\Orca.exe`（免安装便携版）与 `dist\orca-windows-setup.exe`（NSIS 安装包）。
- **Windows HTTP Web 服务（`orcad` + `out\web`）默认启动与快速并发重编**：
  - 日常开发默认**仅编译 HTTP Web 端**（不编译桌面端；桌面端按需构建），直接使用独立快捷脚本 `config\scripts\xt-web\xt-web.ps1`（自动加载 `C:\orca-build-seanettle\env.ps1` Node 24、注入 `ORCA_USER_DATA="$env:APPDATA\orca"`、检测桌面端互斥、并发编译 Web 前端与 `orcad` 增量 JS 并热重启 6768 服务）：
    ```powershell
    # 1. 默认双端并发重编 + 重启 6768（Web 完整构建 + orcad JS 增量更新）
    .\config\scripts\xt-web\xt-web.ps1

    # 2. 快速调试模式（关闭 React Compiler + 并发重编 + 重启 6768）
    .\config\scripts\xt-web\xt-web.ps1 -Fast

    # 3. 只改前端 UI（仅编译 out\web，不重启 6768 服务）
    .\config\scripts\xt-web\xt-web.ps1 -Mode web

    # 4. 只改服务端 JS（原地增量更新 orcad JS + 重启 6768）
    .\config\scripts\xt-web\xt-web.ps1 -Mode server

    # 5. 全量重编（首次构建、改动原生依赖或发版前全量冒烟验证）
    .\config\scripts\xt-web\xt-web.ps1 -Full
    ```
  - 如需手动启动（不经快捷脚本），启动前先确认无 `Orca.exe` 运行且 `6768` 端口未被占用，并显式指定 `ORCA_USER_DATA`：
    ```powershell
    $env:ORCA_BACKGROUND_LAUNCH = '1'
    $env:ORCA_USER_DATA = "$env:APPDATA\orca"
    node out\orcad\orcad.js --bind 0.0.0.0 --port 6768 --web-client-root out\web
    ```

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
- `2026-12-25`（`docs/agents-md-refs` 规范化）：
  - **新增独立文件**：`docs/agents-md-refs/myorca-builds-and-custom-changes.md`（从 `AGENTS.md` 拆分并补充定制开发规范）
  - **触碰的上游文件**：`AGENTS.md`（全文汉化并在末尾以精炼路径引用与 4 条 AI Agent 硬性约束替代长篇定制说明）
  - **行为说明**：明确 `xt-*` 独立目录隔离原则、上游文件薄接入层边界、macOS / Windows / Linux 多平台兼容要求及绕不开问题时的显式提醒机制、单文件 `max-lines <= 300` / `orcad` ASCII / RPC 目录同步约束、优先 `git merge` 的上游同步流程，以及要求后续 AI Agent 每次定制开发后自动按统一模板追加改动日志。
  - **平台兼容说明**：纯文档规范，macOS / Windows / Linux 均适用。
  - **上游冲突边界**：`AGENTS.md` 冲突时保留上游规则正文，仅在末尾保留「定制开发约束、桌面端构建与上游同步」引用段；`docs/agents-md-refs/myorca-builds-and-custom-changes.md` 为独立文件，零冲突。
- `2026-12-25`（`xt-session-tools` 本地/远程前缀统一）：
  - **新增独立文件**：无
  - **触碰的上游文件**：无（全部改动隔离在 `src/renderer/src/features/xt-session-tools/`：`model/xt-session-ranking.ts`、`model/xt-session-aggregator.test.ts`、`XtSessionToolsPanel.tsx`、`components/XtActiveHeader.tsx`、`components/XtSessionRow.tsx`）
  - **行为说明**：新增统一格式化函数 `formatXtWorkspaceScopeLabel`，在分组标题（最近完成/操作/访问）、顶部当前会话卡片及置顶「待处理 / 执行中」行中，对本地工作区与本地 Bots 统一显示 `本地 · <名称>`，对远程主机显示 `远程 · <主机名> · <名称>`（无主机名时兜底 `远程 · <名称>`），避免本地与远程同名工作区混淆。
  - **平台兼容说明**：纯渲染层字符串展示，macOS / Windows / Linux 及桌面端 / Web 端均完全兼容。
  - **上游冲突边界**：全部位于独立目录 `src/renderer/src/features/xt-session-tools/`，零上游冲突。
- `2026-12-25`（`docs/agents` Windows Web/桌面端共享数据目录默认规范）：
  - **新增独立文件**：无
  - **触碰的上游文件**：`AGENTS.md`（仅更新末尾定制约束第 4 条）与 `docs/agents-md-refs/myorca-builds-and-custom-changes.md`（独立文档）
  - **行为说明**：明确规定 Windows 平台启动/重启正式 Web 服务（`orcad`）时默认必须显式设置 `ORCA_USER_DATA="$env:APPDATA\orca"`（如 `C:\Users\Administrator\AppData\Roaming\orca`），以复用桌面端 `Orca.exe` 的工作区、会话与既有配对数据，避免回退到 `%USERPROFILE%\.orca`；同时明确桌面端与 Web 端在共用数据目录和 `6768` 端口时的互斥检查要求。
  - **平台兼容说明**：Windows 存在桌面端默认 `%APPDATA%\orca` 与 `orcad` 默认 `%USERPROFILE%\.orca` 路径不一致的平台差异，通过显式规范 `ORCA_USER_DATA` 解决；macOS / Linux 约束保持不变。
  - **上游冲突边界**：`AGENTS.md` 仅触碰末尾定制段，同步上游时保留上游正文并重放定制约束段即可；`docs/agents-md-refs/myorca-builds-and-custom-changes.md` 为独立文件，零冲突。
- `2026-12-25`（`docs/agents` macOS 共享数据目录默认规范 + HTTP-Web 极速构建与按需重启约束）：
  - **新增独立文件**：无（仓库外 macOS 本机运维脚本 `/Users/xutao/.myorca_web/myorca-web.sh` 扩展子命令）
  - **触碰的上游文件**：`AGENTS.md`（更新末尾定制约束第 4 条并新增第 5 条 HTTP-Web 快速编译与按需重启规则）
  - **行为说明**：明确规定 macOS 平台启动/重启正式 Web 服务（`orcad`）时必须显式设置 `ORCA_USER_DATA="$HOME/Library/Application Support/orca"`（本机为 `/Users/xutao/Library/Application Support/orca`，常驻服务已固化在 `/Users/xutao/Library/LaunchAgents/com.tangsen.myorca.web.plist`），以复用桌面端（`myOrca.app` / `Orca.app`）的工作区、会话与既有配对数据，避免回退到 `~/.orca`；同时封装 `myorca-web.sh` 的 `build-web` / `build-orcad` / `build-all` / `dev-web` 极速构建命令并在文档中明确 AI Agent 按需重启决策规则。
  - **平台兼容说明**：macOS 与 Windows 均存在桌面端默认数据目录（`~/Library/Application Support/orca` / `%APPDATA%\orca`）与 `orcad` 默认 `~/.orca` 不一致的平台差异，通过显式规范 `ORCA_USER_DATA` 解决；`/Users/xutao/.myorca_web/myorca-web.sh` 与 `launchd` 仅适用于 macOS，Windows / Linux 请使用仓库内置跨平台命令（`pnpm run build:web`、`pnpm run build:orcad`、`pnpm run dev:web`）并配合系统进程管理器遵循相同的按需重启原则。
  - **上游冲突边界**：`AGENTS.md` 同步上游时仅需保留末尾「定制开发约束、桌面端构建与上游同步」段落；`docs/agents-md-refs/myorca-builds-and-custom-changes.md` 为独立文件，零上游冲突。
- `2026-12-25`（`xt-web` 跨平台 HTTP Web 快速并发编译与 6768 重启脚本）：
  - **新增独立文件**：`config/scripts/xt-web/xt-web-build-and-serve.mjs`、`config/scripts/xt-web/xt-web-process.mjs`、`config/scripts/xt-web/xt-web.ps1`
  - **触碰的上游文件**：`AGENTS.md`（仅在末尾定制约束第 5 条补充 Windows / 跨平台快捷脚本入口与默认仅编译 HTTP Web 端约定）
  - **行为说明**：新增独立隔离的 HTTP Web 快速并发编译与服务管理脚本，支持 `all` / `web` / `server` / `restart` / `stop` / `status` 模式与 `--fast`（关闭 React Compiler 加速前端编译）/ `--full`（全量原生与冒烟构建）。`all` 模式下并发执行 `build:web` 与 `buildOrcadNodeJavaScript`（增量输出到临时目录并自动刷新 `out/orcad/.version` 哈希以通过 preflight 校验），完成后自动检测桌面端互斥、停旧 6768 监听进程、复用桌面端 `ORCA_USER_DATA` 后台拉起 `orcad` 并验证 `http://127.0.0.1:6768/` 返回 `200 OK`。
  - **平台兼容说明**：核心脚本为跨平台 Node.js（`win32` / `darwin` / `linux` 均做进程查询、停止与默认 `ORCA_USER_DATA` 路径分支）；`xt-web.ps1` 为 Windows 快捷封装（自动加载 `C:\orca-build-seanettle\env.ps1`）。macOS 若使用 `launchd` 常驻服务管理 6768 端口，仍建议配合 `/Users/xutao/.myorca_web/myorca-web.sh` 启停。
  - **上游冲突边界**：全部脚本独立位于 `config/scripts/xt-web/`，零上游冲突；`AGENTS.md` 仅触碰末尾定制段。
- `2026-12-25`（`docs/agents` + `xt-win-build-env` Windows 编译依赖路径固化与跨平台环境回写规则）：
  - **新增独立文件**：`config/scripts/xt-web/xt-win-build-env.ps1`
  - **触碰的上游文件**：`AGENTS.md`（在末尾定制约束新增第 6 条「编译依赖路径复用与跨平台环境沉淀」）
  - **行为说明**：在 `AGENTS.md` 与 `docs/agents-md-refs/myorca-builds-and-custom-changes.md` 中完整记录当前 Windows 编译工具链与依赖路径清单（`C:\orca-build-seanettle` 下的 Node 24、pnpm/store/cache、VS 2022 Build Tools/MSBuild、Rust/Cargo/Rustup、Electron/Builder 缓存，以及 ServBay Python/Bun、Git `connect.exe` 代理与 `%APPDATA%\orca` 数据目录），新增可复用的 `xt-win-build-env.ps1` 供拉取代码后直接加载并在其他机器缺项时自动探测回退；同时规定任意平台新发现或新增编译环境时必须主动回写至 `AGENTS.md` 与构建文档；顺便在 `xt-web-process.mjs` 中排除 `orcad` 拉起的 `browser-sidecar-profile` `Orca.exe` 子进程，避免桌面端互斥检测误报。
  - **平台兼容说明**：`xt-win-build-env.ps1` 面向 Windows PowerShell 环境加载与路径探测；macOS / Linux 遵循相同「缺失自愈 + 持久化回写 `AGENTS.md`」约束。
  - **上游冲突边界**：新增脚本位于独立目录 `config/scripts/xt-web/`，零上游冲突；`AGENTS.md` 仅触碰末尾定制段。
- `2026-12-25`（`docs/agents` Git 单分支精准拉取规范）：
  - **新增独立文件**：无
  - **触碰的上游文件**：`AGENTS.md`（在末尾定制约束新增第 7 条「Git 单分支精准拉取」）
  - **行为说明**：明确规定日常更新仅按目标分支精准拉取（`git fetch origin mac-pure-orca` / `main`），避免 `git fetch --all` 或通配 refspec 拉取远程上千个无关分支；新机器首次克隆推荐 `git clone --filter=blob:none --single-branch -b mac-pure-orca <url>`（保留完整提交图且不破坏 `merge-base`，不建议使用 `--depth=1` 浅克隆）。
  - **平台兼容说明**：纯 Git 操作规范，macOS / Windows / Linux 均适用。
  - **上游冲突边界**：`AGENTS.md` 仅触碰末尾定制段，同步上游时保留末尾定制约束段即可；`docs/agents-md-refs/myorca-builds-and-custom-changes.md` 为独立文件，零冲突。
- `2026-12-25`（`xt-web` 跨平台快速获取 Web 配对链接脚本）：
  - **新增独立文件**：`config/scripts/xt-web/xt-web-pairing-url.mjs`、`config/scripts/xt-web/orca重新获取链接.txt`
  - **触碰的上游文件**：无
  - **行为说明**：新增零外部依赖的跨平台 Node.js 脚本，自动定位当前平台桌面端 `ORCA_USER_DATA` 目录下的 `orca-runtime.json`，通过本机命名管道（Windows）或 Unix Socket（macOS/Linux）直接调用运行中 `orcad` 的 `pairing.createOffer` RPC 实时签发最新 `Web Client URL` 与 `Pairing URL`（自动复制到剪贴板，支持 `--open`、`--lan`、`--host`、`--rotate`、`--url-only`、`--json`）；当 IPC 不可用时自动回退读取 `out/xt-web-server.log` 或 `~/.myorca_web/autostart.log` 中的配对链接；同步附带使用说明 `orca重新获取链接.txt`。
  - **平台兼容说明**：纯 Node.js 标准库实现，Windows（`named-pipe` + `clip` + `cmd start`）、macOS（`unix` + `pbcopy` + `open`）、Linux（`unix` + `wl-copy`/`xclip`/`xsel` + `xdg-open`）均兼容。
  - **上游冲突边界**：全部位于独立目录 `config/scripts/xt-web/`，零上游冲突。
- `2026-12-26`（`xt-session-tools` 侧边栏单次点击激活并居中优化）：
  - **新增独立文件**：`src/renderer/src/features/xt-session-tools/navigation/xt-sidebar-center-scroll.ts`
  - **触碰的上游文件**：无（仅更新独立目录内的 `src/renderer/src/features/xt-session-tools/navigation/xt-session-navigation.ts`）
  - **行为说明**：修复点击右侧 XT 会话工具切换工作区时经常需要点击两次才能激活并居中左侧会话行的问题：切工作区时将 `revealInSidebar` 设为 `false`，避免上游 `revealWorktreeInSidebar` 下一帧把侧边栏拉回工作区卡片顶部并覆盖 XT 的居中滚动；新增 `scheduleSidebarSessionCenterReveal`，按目标工作区与主机作用域精准定位已渲染的激活行，滚动前调用 `supersedeVirtualizedScrollAnchorRestore` 抑制虚拟列表锚点回弹，并在目标行未挂载时按需触发一次工作区 reveal 后轮询等待挂载，居中后在 `180ms` / `420ms` 做稳定校验并记录最终锚点。
  - **平台兼容说明**：纯渲染进程 DOM 滚动与虚拟列表锚点协调，macOS / Windows / Linux 及桌面端 / Web 端均完全兼容。
  - **上游冲突边界**：全部位于独立目录 `src/renderer/src/features/xt-session-tools/`，零上游冲突。
- `2026-12-26`（`xt-file-actions` 文件右键「用浏览器新标签页打开」与双端本地下载支持）：
  - **新增独立文件**：`src/renderer/src/web/preload-api/filesystem/xt-web-file-download.ts`、`src/renderer/src/features/xt-file-actions/`（`xt-file-mime.ts`、`xt-open-file-in-browser.ts`、`xt-download-file.ts`、`xt-file-link-menu-actions.ts`）、`src/main/xt-file-actions/xt-open-in-browser-ipc.ts`、`src/preload/api/xt-file-actions-bridge.ts`
  - **触碰的上游文件**：`src/renderer/src/web/preload-api/filesystem/web-filesystem-api.ts`（用 `createXtWebFileDownloadMethods()` 替换 6 个占位抛错桩）、`src/renderer/src/runtime/files/reads/runtime-file-default-app-open.ts`（Web 端下载完成后直接提示并返回 `true`）、`src/renderer/src/lib/files/download/downloaded-file-toast.ts`（Web 端省略无效的 `Open` 按钮）、`src/renderer/src/components/terminal-pane/links/files/terminal-file-link-actions.ts`（增量挂载 `buildXtFileLinkExtraActions`）、`src/main/ipc/native-app-handlers.ts` / `src/preload/index.ts` / `src/preload/api-types.ts`（各 1~2 行 `xtFileActions` 桥接注册）
  - **行为说明**：为配对 HTTP Web 客户端补齐浏览器侧文件下载能力（分块流式拉取 + `Blob` / `<a download>` 下载，解决 `Remote file download is unavailable in paired web clients.` 报错）；在聊天与终端文件链接右键菜单新增「用浏览器新标签页打开」与「下载到本地」——HTTP Web 端在当前浏览器新标签页通过 Blob URL 打开并在浏览器直接下载；桌面端通过仅绑定 `127.0.0.1` 的随机令牌本地临时预览服务调用 `shell.openExternal` 在系统默认浏览器新标签页打开（本地与远程文件均支持），下载时弹出原生保存对话框。
  - **平台兼容说明**：macOS / Windows / Linux 的桌面端与 HTTP Web 端均兼容；浏览器内存下载上限为 512 MB、新标签页预览上限为 100 MB（超出时提示改用桌面端或直接下载）；桌面端「用浏览器新标签页打开」新增了主进程/Preload IPC，需重新构建桌面端后生效（未重编前仅本地 `.html` 会回退 `openFilePath`）。
  - **上游冲突边界**：核心逻辑隔离在 `xt-file-actions` 与 `xt-web-file-download.ts`，上游文件仅做最小化增量挂载，同步上游时保留这些挂载点即可。
- `2026-12-26`（`xt-session-tools` 分支会话徽章与左右侧边栏稳定序号对齐）：
  - **新增独立文件**：`src/renderer/src/features/xt-session-tools/model/xt-session-fork-labels.ts`、`src/renderer/src/features/xt-session-tools/hooks/use-xt-sidebar-fork-index.ts`
  - **触碰的上游文件**：`src/renderer/src/components/native-chat/fork/fork-marked-name-text.ts`、`src/renderer/src/components/native-chat/fork/ForkMarkedName.tsx`（新增可选 `forkIndex` 参数，仅在存在多个同名分支时将 `分支 ·` 渲染为 `分支1 ·` / `分支2 ·`）、`src/renderer/src/components/sidebar/workspace-card/activity/worktree-card-compact-agent-row.tsx`（仅 3 行增量调用 `useXtSidebarForkIndex` 并透传 `forkIndex`）
  - **行为说明**：从各主机命名快照中读取未手动重命名分支会话的 `forkedFrom` 来源标记，在右侧 XT 会话工具的列表行、置顶区与顶部当前会话卡片中渲染紫色「分支」徽章；当同一工作区下存在多个同名分支会话时，按创建时间升序稳定编号为「分支1」「分支2」…，并同步在左侧边栏 `ForkMarkedName` 中渲染为 `分支1 ·` / `分支2 ·`（单一分支保持 `分支 ·`），实现左右侧序号严格一致且不改动持久化标题。
  - **平台兼容说明**：纯渲染进程展示逻辑，macOS / Windows / Linux 及桌面端 / Web 端均完全兼容。
  - **上游冲突边界**：核心逻辑位于独立目录 `src/renderer/src/features/xt-session-tools/`，上游 3 个文件仅做极小增量透传，同步上游时保留透传即可。
- `2026-12-26`（`xt-session-tools` 改名后的分支会话始终保留分支标识与编号）：
  - **新增独立文件**：无
  - **触碰的上游文件**：无（仅更新独立目录内的 `src/renderer/src/features/xt-session-tools/model/xt-session-fork-labels.ts` 与 `src/renderer/src/features/xt-session-tools/hooks/use-xt-sidebar-fork-index.ts`）
  - **行为说明**：移除对手动改名（`customLabel` / `conversationNameSource === 'user'`）分支会话的跳过逻辑，统一以 `forkedFrom` 血缘为准——凡分支会话在左右两侧均始终保留「分支」标识（改名唯一时显示 `分支`，同名多分支时稳定参与 `分支1` / `分支2` …编号），消除左右侧展示不一致。
  - **平台兼容说明**：纯渲染进程展示逻辑，macOS / Windows / Linux 及桌面端 / Web 端均完全兼容。
  - **上游冲突边界**：全部位于独立目录 `src/renderer/src/features/xt-session-tools/`，零上游冲突。
- `2026-12-26`（`xt-sidebar-bulk-close` 左侧边栏会话多选关闭功能）：
  - **新增独立文件**：`src/renderer/src/features/xt-sidebar-bulk-close/`（`xt-sidebar-bulk-close-store.ts`、`XtSidebarBulkCloseToolbar.tsx`、`XtBulkCloseCheckbox.tsx`）
  - **触碰的上游文件**：`src/renderer/src/components/sidebar/worktree-list/rows/RepoHeaderProjectActionsMenuContent.tsx`（项目 `...` 菜单新增「多选关闭会话」）、`src/renderer/src/components/sidebar/workspace-actions/context-menu/AgentRowMenuItems.tsx`（会话行右键菜单新增「多选关闭」）、`src/renderer/src/components/sidebar/workspace-card/activity/WorktreeCardAgents.tsx`（挂载多选工具条）、`src/renderer/src/components/sidebar/workspace-card/activity/worktree-card-compact-agent-row.tsx`（多选模式下展示勾选框并拦截点击为勾选切换）
  - **行为说明**：为左侧边栏新增会话「多选关闭」能力，复用 Orca 原生 `closeUnifiedTabs`（与点击顶部标签页 `×` 一致，关闭标签页并保留 AI Vault 历史记录）。支持从项目 `...` 菜单或单行右键菜单进入当前项目/工作区的多选模式，顶部展开紧凑操作栏（`全选` / `反选` / `关闭已选 (N)` / `取消`），支持 `Shift + 点击` 连续区间勾选与 `Esc` 退出；「全选」默认跳过正在执行中（`working`）的会话，若手动勾选了运行中会话则在关闭前弹出二次确认框。
  - **平台兼容说明**：纯渲染进程交互逻辑，macOS / Windows / Linux 及桌面端 / Web 端（含本地与远程主机）均完全兼容。
  - **上游冲突边界**：核心状态与 UI 隔离在 `src/renderer/src/features/xt-sidebar-bulk-close/`，上游 4 个文件仅做 2~14 行最小增量挂载，同步上游时保留挂载点即可。

## 上游同步流程

- **单分支精准拉取**：仅按需拉取目标分支（`git fetch origin main`、`git fetch origin mac-pure-orca`），并将 `remote.origin.fetch` 限制为所需分支，避免拉取远程上千个无关开发分支。新机器首次克隆优先使用 `git clone --filter=blob:none --single-branch -b mac-pure-orca <url>`。
- **同步前盘点**：先执行 `git fetch origin main`（或官方 `upstream/main`），用 `git diff --name-status origin/main...HEAD` 核对当前触碰的上游文件，确认高风险冲突点。
- **优先使用 `git merge`**：由于本分支积累了较多定制提交，同步上游时**优先使用 `git merge`**（一次性解决最终态冲突），避免对几十个历史提交逐条 `rebase` 反复解同一处冲突。严禁将生成的 `dist/` 产物提交进源码历史。
- **当前高冲突风险文件清单**（同步时重点人工复核）：
  - Web 多主机与管理桥接：`src/renderer/src/web/preload-api/runtime/web-runtime-environments-api.ts`、`src/renderer/src/web/runtime/client/web-runtime-session.ts`、`src/renderer/src/web/preload-api/host-capabilities/web-mobile-api.ts`
  - 界面与入口挂载：`src/renderer/src/components/settings/runtime-environments/pairing/RuntimeAccessGrantList.tsx`、`src/renderer/src/components/sidebar/worktree-list/controls/sidebar-host-options.ts`、`src/renderer/src/components/sidebar/chrome/HelpMenuItems.tsx`、`config/electron-builder.config.cjs`、`AGENTS.md`
  - 插件 Host API 表与绑定：`src/shared/plugins/workers/plugin-host-api-workspace-methods.ts`、`src/main/plugins/workers/host-api/plugin-host-workspace-method-bindings.ts`
- **自动生成文件处理**：`src/shared/rpc-contract/rpc-params-catalog.generated.ts` 若冲突，直接采用上游版本后重新运行 `pnpm run generate:rpc-params-catalog` 生成，切勿手工拼接。
- **定制身份隔离**：始终通过 `ORCA_CUSTOM_APP_NAME` 和 `ORCA_CUSTOM_APP_ID` 控制定制应用身份；上游发布构建必须继续默认使用 `Orca` 名称与 `com.stablyai.orca`。
- **同步后验证与记录**：同步完成后检查 `git diff origin/main...HEAD`，运行针对性 lint/typecheck/测试，推送前按需运行 `pnpm check:changed`，并将本次上游同步基线及解决的关键冲突追加记录到本文件「当前定制改动日志」中。
