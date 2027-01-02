# Changelog

All notable changes to the Xray VS Code extension are documented in this file.

## 1.6.0 – 2027-01-02

Bundled Xray: **0.10.0**

### Changed
- The language server is the compiler itself: it answers in programs with
  mistakes, finds references and renames in the whole workspace, and completes
  unfinished statements.
- Quick fixes for mistakes with one certain remedy, such as `open` for a class
  that another file extends, `var` for a constant that changes, a missing
  `export` or the import of a library.
- `xray.inlayHints.typeAnnotations` is now `xray.inlayHints.types`, and
  `xray.inlayHints.parameterNames` is now `xray.inlayHints.parameters`. A hint
  says only what the text does not.
- The server learns only the settings that you chose. The defaults of the editor
  no longer replace the `[lsp]` table of a project's `xray.toml`.
- `xray.format.alignMatchArms` is now `xray.format.alignBranchArrows`. Under its
  former name the setting never reached the formatter.
- The indentation of Xray files is the editor's: `editor.tabSize` and
  `editor.insertSpaces`.
- The extension starts when an Xray file is opened, not with every window.

### Fixed
- `xray.lsp.trace.server` had no effect.
- A server that stopped by itself was started twice.

### Removed
- Debugging: the compiler has no debug adapter at present.
- The settings `xray.lsp.transport`, `xray.lsp.tcp.port` and `xray.lsp.args`.
  The server talks over its standard streams only and takes no arguments.
- The settings `xray.completion.*` and `xray.analysis.*`, which the server does
  not have.

## 1.4.0 – 2026-07-19

Bundled Xray runtime: **0.9.1**

### Changed
- Bundle the Xray 0.9.1 runtime in all five platform-specific packages.
- Recognize `..`, `..=`, and `...` as complete range operators in the TextMate grammar.
- Highlight the current standard-library module set, including `simd`.

## 1.3.1 – 2026-07-18

Bundled Xray runtime: **0.9.0**

### Fixed
- Recognize current `var` / `const` / `shared` / `owned` declarations and
  C-style or for-in loop variables in debugger inline-value discovery.
- Highlight the `owned` declaration modifier and the `out` parameter mode.
- Align fallback keyword, builtin-function, and builtin-type suggestions with
  the current language surface, including `len`, branch hints, weak
  collections, `Coro`, and `CoroPool`.

## 1.0.4 – 2026-05

### Fixed
- Detach LSP startup from `activate()`. Awaiting `startLsp()` could
  block `activate()` from resolving on hosts where the language
  server bound slowly, which in turn caused VS Code / Windsurf to
  silently drop every Run File click, command palette invocation,
  and keybinding for this extension. The Run button now works even
  when the language server is unavailable or slow to start.

### Added
- `docs/troubleshooting.md` documenting the `activate()`-must-resolve-fast
  contract, the symptom signature, and a notification-based debugging
  recipe for diagnosing future "the button does nothing" reports.

## 1.0.3 – 2026-05

### Fixed
- Run File button on the editor title bar now appears as a play icon
  (▶) and is wired through `editor/title` so it works on Windsurf macOS,
  which renders `editor/title/run` items as text.
- Dispose the previous "Xray Run" terminal before creating a new one
  so each run does not leave a dead terminal tab behind.
- Drop `when` filters from the command palette entries so `Xray: Run File`
  always appears, regardless of whether the host editor recognizes
  `.xr` as the `xray` language id.

### Changed
- Publishing pipeline now produces a `universal` vsix alongside the five
  platform-specific packages, providing a stable fallback for editors
  whose marketplace clients prefer universal packages.

## 1.0.2 – 2026-05

### Fixed
- Use eager activation (`*`) to guarantee the extension works in
  Windsurf and other VS Code forks that do not honor `onCommand`
  activation events.
- Reuse a single terminal for "Run Current File" instead of creating a
  new terminal tab on every invocation.
- Add play icon to the Run File command for a cleaner editor title bar.
- Improve guard messages when running non-.xr files.

## 1.0.0 – 2026-05

Starting with this release the extension uses its own independent version
number, decoupled from the Xray language version. Compatibility with a
specific Xray runtime is noted in each release entry.

Bundled Xray runtime: **0.7.0**

### Fixed
- Add explicit `activationEvents` so the extension activates reliably in
  Windsurf and other VS Code forks when opening single `.xr` files outside
  a workspace. Previously the run/debug commands were never registered in
  this scenario, causing the editor title button and command palette
  entries to silently no-op.
- Relax the `commandPalette` `when` filter to also accept files matched
  by extension, so the commands remain reachable when the host editor
  assigns a non-`xray` `languageId` to `.xr` files.
- Auto-save the file before running, so unsaved changes are always
  included in the execution.

## 0.7.0 – 2026-05

### Changed
- Bundled Xray runtime updated to 0.7.0 for supported platform-specific
  Marketplace builds.
- Marketplace publish workflow now consumes the current Xray release asset
  names for macOS, Linux, and Windows packages.

### Added
- Windows x64 platform-specific package with bundled `xray.exe`.

## 0.5.2 – 2026-04

> The extension version is now kept in lock-step with the `xray` core
> (`CMakeLists.txt` `project(Xray VERSION …)`), so a given `.vsix` always
> matches the bundled binary.


### Added
- **LSP status bar** showing server state (`Starting`, `Running`, `Stopped`,
  `Error`) with click-to-restart.
- **`xray.startServer`, `xray.stopServer`, `xray.showServerLog`,
  `xray.showDebugLog`, `xray.collectDiagnostics`** commands.
- Debugger: honour **`cwd`**, **`env`** and **`console`** from
  `launch.json` (integrated/external terminal, or internal debug console).
- Debugger: optional **per-session `trace`** flag propagated to `xray dap --trace`.
- Settings: `xray.diagnostics.*`, `xray.completion.*`, `xray.analysis.*`,
  `xray.format.*`, `xray.lsp.args/env/autoRestart/transport/tcp.port`,
  `xray.server.showStatusBar`.
- Keybindings: `Cmd/Ctrl+F5` to debug the current file,
  `Cmd/Ctrl+Shift+Alt+R` to restart the language server.
- Editor title "Run" button for `.xr` files.
- Production bundle via **esbuild** – extension activation is dramatically
  faster and the packaged `.vsix` is much smaller.

### Changed
- Minimum VS Code version bumped to **1.92** (`@types/vscode ^1.92`).
- Dependencies refreshed: `typescript ^5.6`, `@types/node ^20.14`,
  `@vscode/vsce ^3.2`.
- Bundled-binary detection now:
  - uses `xray.exe` on Windows,
  - verifies the binary exists and is executable before spawning,
  - logs (not `console.log`) the resolved path through the output channel.
- Completion / formatting middleware no longer spams `console.log`; all
  diagnostic information flows to the "Xray Language Server" output channel.
- `InlineValuesProvider` now covers `let/const`, function parameters,
  `for (let x of …)` loop variables and assignment targets.
- `language` icon no longer references non-existent `xray-light.png` /
  `xray-dark.png`.

### Fixed
- Extension no longer leaves the LSP child process orphaned after
  `deactivate()` is interrupted.
- Debug adapter factory now disposes its output channel.
- `xray.restartServer` handles the case when the client has never been
  started (the older 0.6.x vsix threw an error here).

### Removed
- Legacy `activationEvents` (`onLanguage`, `onDebugResolve`, …) – modern
  VS Code derives these from contributions automatically.

## Earlier 0.6.0 VSIX

- Initial public release with full LSP + DAP integration and bundled
  `xray` binary. (Starting from 0.5.2 the extension version follows the
  core version, so the standalone 0.6.x series has been retired.)
