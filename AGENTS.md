# Never steal focus

- Run tests and agent-launched apps with `ORCA_BACKGROUND_LAUNCH=1`. Never show, focus or activate windows on the user's desktop; use CDP screenshots of hidden renderers.

# Checks

CI runs everything on every push, and this machine is shared with other agents. Local checks only catch what you'd be embarrassed to push.

- Run `pnpm check:changed` once, right before pushing. Never `--no-verify`.
- While iterating, run only what you touched: `pnpm test <file> --maxWorkers=2`, `pnpm tc:node|tc:web|tc:cli`, `oxlint`/`oxfmt` on your files. Never run the full suite or tests for code you didn't change. That's CI's job ([details](.github/CONTRIBUTING.md#targeting-local-tests)).
- If a check fails, fix the cause before re-running. If it fails twice, stop and report.
- **Never run raw `tsc`** (`tsc`, `npx tsc`, `node_modules/.bin/tsc`, `pnpm exec tsc`). Use `pnpm tc:node|tc:web|tc:cli` (or `node config/scripts/typecheck/project-execution/run-typecheck-projects-in-parallel.mjs --project=...` when avoiding `pnpm`), which runs incremental `bun check`.

# Repo Rules

- **Tests are the exception.** Prove a change by running it (app via CDP screenshot, CLI, script), not by committing a test. Commit one only for logic where a silent regression is costly: parsers/codecs/round-trips, security boundaries (escaping, path traversal, auth, crypto), persistence/migrations/data loss, concurrency or state-machine invariants, cross-platform paths. It must call real code with minimal mocks, hardcode its expectations, and fail if the fix is reverted; prefer one invariant over many examples. Never test UI behavior ("button does X"), wiring/IPC glue, mock calls, copy, constants, or timing. Critical user flows belong in the golden E2E journeys (`tests/e2e/golden-journeys`), not unit tests. Delete low-value tests you touch instead of updating them. Perf contracts: `*.performance.test.*` only ([rules](./docs/agents-md-refs/test-antipatterns.md#perf-contracts)); more in [anti-patterns](./docs/agents-md-refs/test-antipatterns.md).

# Renderer store

Use `useAppStoreKey`, `useAppStoreEntry` or `useAppStoreFields` from `@/store/use-app-store-keys` for reactive reads and `appStoreActions` for commands. See [store guidance](src/renderer/src/store/AGENTS.md) when editing a store reader or writer, including in components.

# Design System

All UI work — layout, color, typography, spacing, component selection, UX behavior — must follow [`docs/STYLEGUIDE.md`](./docs/STYLEGUIDE.md). Use the tokens defined in `src/renderer/src/assets/main.css` (the canonical source) and the shadcn primitives in `src/renderer/src/components/ui/`. Don't invent new color values, font sizes, or shadow tiers when a documented one already covers the role.

# Electron UI Validation

- Always run tests and agent-launched apps in the background with `ORCA_BACKGROUND_LAUNCH=1`.
- Never steal monitor focus or reveal test windows: no `show()`, `showInactive()`, `bringToFront()`, `app.focus()`, or OS activation. Use CDP screenshots of hidden renderers.
- Keep native-focus and visible-window tests paused on the user's desktop; run them on an isolated display or CI.
- Rebuild modified launch-policy code before running an app (stale build wrappers are not safe).
- Use the `$electron` skill and Playwright CDP for rendered Orca UI checks. Do not use computer-use for Orca UI validation.
- Rendered UI E2E checks need an explicit, reproducible viewport and state.
- Screenshot presentational components without Electron: `pnpm fixtures:shot <id>` ([fixtures](docs/agents-md-refs/component-fixtures.md)).
- Screenshots/GIFs: dev build with seeded data, fixtures or mockups only; never real data.

# Code Style

## Avoid Comments

- Only use when code does not describe
- BE CONCISE. 1 LINE if possible (why not how)

# First Class Citizens

Every change must consider these areas:

1. Cross-Platform Support (mac/linux/windows)
   - Guard platform-specific behavior at runtime; use platform-aware shortcuts, paths, and existing process wrappers. Before changing platform-specific code, processes, shells, shortcuts, paths, or native modules, read [`docs/agents-md-refs/cross-platform-support.md`](./docs/agents-md-refs/cross-platform-support.md).
2. Remote hosts
   - Features should work locally and on remote hosts
3. Mobile
4. Folder Workspaces
   - Don't assume every workspace is a git worktree.

# Footguns

## Git / GitHub

If changing code around `git`, `gh`, source-control, or review behavior read [`docs/agents-md-refs/git-workflow.md`](./docs/agents-md-refs/git-workflow.md).

# macOS ARM64 Desktop Builds

The following notes come from a verified Apple Silicon build on macOS.

- Use Node 24 for the desktop build. The repository currently declares Node 24, while the system may also have Node 22 installed.
- Keep Clash available for downloads when needed. The local HTTP and HTTPS proxy used on this machine is `http://127.0.0.1:7897`.
- The default Bun optional package can be missing or corrupted after `pnpm install`. When that happens, run the typecheck script directly with the native compiler instead of rerunning raw `tsc`:
  `node config/scripts/workspace-package-build/build-workspace-packages.mjs && node config/scripts/typecheck/project-execution/run-typecheck-projects-in-parallel.mjs --compiler=native`
- The macOS 27 SDK on this machine has caused Rust and native Node addon linker failures (`libSystem.B.tbd: unknown architecture`). Set `SDKROOT` to an installed compatible SDK such as `/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk` for the build process.
- Rust and Swift native helpers need the temporary toolchain cache used by the machine. Keep `CARGO_HOME`, `RUSTUP_HOME`, and the Rust `bin` directory in `PATH` for `build:native`. SwiftPM may fail with a `BuildServerProtocol` symbol mismatch. Reuse the known compatible Swift wrapper/toolchain for the build process rather than changing the repository's Swift sources.
- Remove or move old failed build directories out of the repository's `dist/` before packaging. Electron Builder can include a previous `dist/*/Orca.app` recursively, producing a multi-gigabyte `app.asar` and eventually failing the 4.2 GB ASAR limit.
- Prefer an output directory outside the repository while diagnosing packaging, for example `-c.directories.output=/tmp/orca-final-output`. If artifacts must live in the repository, keep only the current output under `dist/`.
- A successful cached ARM64 build sequence is `build:desktop` with the native typecheck workaround, `build:native`, `ensure:electron-runtime`, then `node config/scripts/desktop-distribution/macos/build-mac-local.mjs dmg zip --arm64`.
- Local builds have no Apple Developer identity. Electron Builder may skip outer application signing. For a local-only artifact, ad-hoc sign the final app with `codesign --force --deep --sign - path/to/Orca.app`, then verify it with `codesign --verify --deep --strict`. This is not Apple notarization.
- Verify the final artifact before handing it off. Check the main binary with `file`, run `hdiutil verify` on the DMG, run `unzip -tq` on the ZIP, and confirm the packaged Rust terminal host smoke check passed. Do not distribute an app after a failed `verify-packaged-rust-terminal-host` check.

# Windows x64 Desktop Builds

The following notes come from verified Windows 11 x64 desktop builds and NSIS packaging.

- Reuse the isolated build toolchain and caches in `C:\orca-build-seanettle` by dot-sourcing its environment script in PowerShell before running build commands:
  `$b = 'C:\orca-build-seanettle'; . "$b\env.ps1"`
- That environment provides Node 24 (`node-v24.24.0-win-x64`), `pnpm` with shared store/cache (`PNPM_CONFIG_STORE_DIR`, `PNPM_CONFIG_CACHE_DIR`), Rust (`CARGO_HOME`, `RUSTUP_HOME`, `CARGO_BUILD_JOBS=4`), VS Build Tools (`VS`), Python (`npm_config_python`), `ORCA_BACKGROUND_LAUNCH=1`, and local Electron / `electron-builder` caches (`ELECTRON_CACHE`, `ELECTRON_BUILDER_CACHE`).
- Close any running `Orca.exe` launched from `dist\win-unpacked\` before packaging (`Get-Process -Name Orca -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*\dist\*' }`). Windows file locks prevent `electron-builder` from overwriting `dist\win-unpacked`.
- Verified build and packaging sequence:
  1. Build desktop assets (and typecheck): `pnpm run build:desktop` (or `pnpm run build:desktop:assets` for incremental JS/renderer/main rebuilds after targeted checks pass; ~2 min).
  2. Ensure Electron native runtime: `pnpm run ensure:electron-runtime`.
  3. Package unpacked app and NSIS installer using the local Electron distribution cache:
     `pnpm exec electron-builder --config config/electron-builder.config.cjs --win "-c.electronDist=$b"`
- Passing `-c.electronDist=$b` avoids re-downloading the Electron binary zip. On cached rebuilds, `electron-builder`'s `beforeBuild` hook reuses compiled Rust helpers (`orca-sidecar.exe`, `orca-terminal-host.exe`, `orca.exe`, `orca-administrator-restart.exe`, `orca-agent-hook.exe`) and shared `node-pty` / `@vscode/windows-process-tree` N-API builds (~2.2 min total).
- Verify the packaging log reports `OK` for `verify-packaged-main-chunks`, `verify-packaged-node-pty` (ConPTY process-tree ownership), `verify-packaged-daemon-entry`, `verify-packaged-rust-terminal-host`, `generate-node-compile-cache`, and `verify-windows-installer-archive`.
- Output artifacts are written to `dist\win-unpacked\Orca.exe` (portable) and `dist\orca-windows-setup.exe` (NSIS installer).

# Custom Changes and Upstream Sync

This branch is `myxt-main-261224`, based on `origin/main`. Keep this section current whenever the custom Orca branch changes. Each entry must name the commit, files, behavior, and upstream conflict boundary.

## Current custom change log

- `dea7602a5ef` adds the structured plugin Host API `agent-session.open` in `src/shared/plugins/workers/plugin-host-api-workspace-methods.ts` and binds it in `src/main/plugins/workers/host-api/plugin-host-workspace-method-bindings.ts`. It activates a session through `session.tabs.activate` using a workspace and immutable session id. Resolve conflicts by preserving upstream Host API registration and adding this method as an additive entry.
- `9709579ddd4` marks structured session activation as caller navigation with user intent in `src/main/plugins/workers/host-api/plugin-host-workspace-method-bindings.ts`. Preserve upstream activation semantics and reapply only the `navigation: 'caller'` and `intent: 'user'` fields if the binding changes upstream.
- `c2db04bdd80` adds the read-only `重制版` label to `src/renderer/src/components/sidebar/chrome/HelpMenuItems.tsx`. It uses the `Tag` icon and i18n fallbacks. Preserve upstream menu actions and reapply this as a final menu item if the component is reorganized.
- `ed2ff298d11` documents the verified macOS ARM64 build procedure in `AGENTS.md`. Keep this section when rebasing and append later build discoveries instead of replacing it.
- `6cf8371d83f` makes custom macOS builds configurable through `ORCA_CUSTOM_APP_NAME` and `ORCA_CUSTOM_APP_ID` in `config/electron-builder.config.cjs`. The current custom build uses `myOrca` and `com.tangsen.myorca`, which must remain distinct from the upstream `Orca` identity to avoid macOS TCC and single-instance collisions. The ad-hoc signature must also use `com.tangsen.myorca` as its identifier, and the resulting `myOrca.app` must be granted Accessibility and Automation permissions separately from the upstream app.
- `97a3585dd02`..`9f603e94198` adds the isolated native XT Session Tools feature under `src/renderer/src/features/xt-session-tools/` with cross-workspace, Bot, and remote-host native navigation, full session aggregation (pinned waiting/working, recent done/operation/visit modes, reactive visit tracking), inline session renaming, and prompt tools. Upstream entry-point touches are limited to right-sidebar tab registration and lazy loading in `src/shared/ui-chrome/ui-chrome-types.ts`, `src/renderer/src/store/slices/right-sidebar/right-sidebar-route.ts`, `src/renderer/src/components/right-sidebar/activity-bar/right-sidebar-default-activity-items.ts`, `src/renderer/src/components/right-sidebar/right-sidebar-panel-loaders.ts`, `src/renderer/src/components/right-sidebar/RightSidebarPanelLoadingState.tsx`, and `src/renderer/src/components/right-sidebar/right-sidebar-panel-content.tsx`. When rebasing upstream, preserve upstream right-sidebar entries and reapply `'xt-session-tools'` additively.
- `27446fe2907` adds active chat-ui model invocation for XT prompt polish, next-step suggestion, and AI session rename in `src/shared/xt-session-tools/xt-prompt-generation-types.ts`, `src/main/xt-session-tools/xt-prompt-generation-ipc.ts`, `src/preload/api/xt-session-tools-bridge.ts`, and `src/renderer/src/features/xt-session-tools/actions/xt-active-model-resolver.ts`. Upstream entry-point touches are limited to 1-line additive registration in `src/main/ipc/native-app-handlers.ts`, `src/preload/index.ts`, and `src/preload/api-types.ts`. When rebasing upstream, keep those additive bridge registrations intact.
- `ec5e5a30752` adds configurable multi-turn conversation context (`off` / `recent_1` / `recent_3` / `recent_5`) for XT prompt polish, next-step suggestion, and AI rename via `agentSession.history` with `nativeChat.readSession` fallback in `src/renderer/src/features/xt-session-tools/actions/xt-session-context-reader.ts`, `src/shared/xt-session-tools/xt-prompt-generation-types.ts`, and `src/main/xt-session-tools/xt-prompt-generation-ipc.ts`. Zero additional upstream entry-point files are touched.
- `xt-session-tools` UI & Bot-jump polish aligns ranking/order and colored proportion bars with legacy `orca-plus` in `src/renderer/src/features/xt-session-tools/model/xt-session-ranking.ts`, collapses Bots to one Bot-named primary entry, reveals/focuses the Bot chat on jump, and keeps `xt-session-tools` visible and pinned on Bot pages via additive guards in `src/renderer/src/components/right-sidebar/activity-bar/right-sidebar-default-activity-items.ts`, `src/renderer/src/components/right-sidebar/activity-bar/right-sidebar-activity-visibility.ts`, and `src/renderer/src/components/right-sidebar/activity-bar/right-sidebar-effective-tab.ts`.
- `xt-session-tools` 1-click lowest-effort actions & Runtime RPC (`xtSessionTools.generatePrompt`) adds direct no-confirmation invocation for prompt polish, next-step suggestion, and AI rename with undo/retry and session-lock protection in `src/main/xt-session-tools/xt-prompt-generation-core.ts`, `src/main/xt-session-tools/xt-prompt-generation-rpc.ts`, `src/shared/rpc-contract/xt-session-tools-params.ts`, `src/renderer/src/web/preload-api/agents/web-xt-session-tools-api.ts`, and `src/renderer/src/features/xt-session-tools/hooks/use-xt-quick-actions.ts`. Upstream entry-point touches are limited to additive registration in `src/main/runtime/rpc/methods/lazy-integration-rpc-method-groups.ts`, `src/main/runtime/rpc/methods/rpc-method-registry.ts`, `src/renderer/src/web/web-preload-api.ts`, and regenerated `src/shared/rpc-contract/rpc-params-catalog.generated.ts`.
- `e31258e`..`4c349d3` refines `xt-session-tools` in `src/renderer/src/features/xt-session-tools/`: resolves remote/native chat titles via `useStructuredChatTabNames()` and maps remote `runtime:<uuid>` host IDs via `runtimeEnvironments`, moves the active/waiting section below mode/limit controls, removes the header `XT原生` label, displays prompt polish and next-step suggestion results in an in-panel non-blocking editable popover (`XtResultPopover.tsx`) with close / copy-and-close actions, and reads/writes composer drafts via `structuredAgentSessionDraftScopeKey(session.id)`. Zero upstream entry-point files are touched.
- `xt-session-tools` running-state & `orcad` ASCII polish in `src/renderer/src/features/xt-session-tools/` (`model/xt-session-status.ts`, `model/xt-session-target.ts`, `model/xt-session-aggregator.ts`, `model/xt-session-ranking.ts`, `components/XtSessionRow.tsx`, `components/XtActiveHeader.tsx`) and `src/main/xt-session-tools/xt-prompt-generation-core.ts`: excludes monitoring-only background tasks (`workingMode === 'monitoring'`) from pinned running sessions and classifies them as `done` with a muted `后台` badge, stabilizes pinned running session order using sidebar order (`categoryRank` → `sortOrder` → `id`) instead of volatile `updatedAt`, and escapes non-ASCII regex characters in `xt-prompt-generation-core.ts` so `pnpm run build:orcad` ASCII verification passes. Zero upstream entry-point files are touched.
- `xt-web-admin` multi-host web parity, mobile settings, and share-link reissue in `src/shared/xt-web-admin/xt-web-admin-types.ts`, `src/shared/rpc-contract/xt-web-admin-params.ts`, `src/main/xt-web-admin/` (`xt-web-admin-rpc.ts`, `xt-web-admin-sharing.ts`), `src/renderer/src/web/` (`pairing/web-remote-environment-codec.ts`, `runtime/client/web-remote-environment-pool.ts`, `runtime/client/web-runtime-session.ts`, `preload-api/runtime/web-pairing-verify.ts`, `preload-api/runtime/web-runtime-environments-api.ts`, `preload-api/host-capabilities/web-mobile-api.ts`), `src/renderer/src/components/sidebar/worktree-list/controls/` (`sidebar-web-primary-host.ts`, `sidebar-host-options.ts`), and `src/renderer/src/components/settings/` (`runtime-environments/pairing/use-reissue-runtime-grant.ts`, `RuntimeAccessGrantList.tsx`, `RuntimePairingUrlGenerator.tsx`, `use-runtime-environment-catalog.ts`, `settings-remote-security-section-renderers.tsx`, `settings-setup-workflow-section-renderers.tsx`, `settings-navigation-capability-sections.ts`): syncs and directly connects multiple remote servers from the primary host's `orca-environments.json` in web mode, hides the placeholder local host and displays the primary host's real machine name, enables Remote Servers sharing & Mobile settings in web mode, and adds expiry/permanent display plus safe link reissue (`复制链接` / `复制 Web`) for both desktop and web. Upstream entry-point touches are limited to additive `webAdminSharing` context wiring in `src/main/runtime/rpc/` (`core.ts`, `dispatch/dispatcher-stream-options.ts`, `server/runtime-rpc-device-dispatch.ts`, `server/runtime-rpc.ts`, `methods/lazy-integration-rpc-method-groups.ts`, `methods/rpc-method-registry.ts`), `mobile:reissueRuntimeAccessLink` in `src/main/ipc/mobile.ts`, `src/main/ipc/register-lazy-mobile-handlers.ts`, `src/preload/api/mobile/` (`mobile-api.ts`, `mobile-bridge.ts`), `src/shared/remote-runtime/host-catalog/runtime-access-grants.ts`, and regenerated `src/shared/rpc-contract/rpc-params-catalog.generated.ts`.

## Upstream synchronization

- Before syncing, fetch `origin/main`, inspect every commit in `origin/main..myxt-main-261224`, and keep each custom commit separate.
- Rebase or merge upstream first, then reapply custom commits in the order listed above. Do not copy generated `dist/` artifacts into source history.
- The highest-conflict files are the plugin Host API tables, plugin Host API bindings, `HelpMenuItems.tsx`, `electron-builder.config.cjs`, and this file. Resolve these manually and rerun the focused checks for each touched area.
- Keep the custom app identity behind `ORCA_CUSTOM_APP_NAME` and `ORCA_CUSTOM_APP_ID`; upstream release builds must continue using the default `Orca` identity and `com.stablyai.orca`.
- After syncing, verify `git diff origin/main...HEAD`, run the targeted checks, then run `pnpm check:changed` once immediately before pushing. Record any new custom commit here before the push.
