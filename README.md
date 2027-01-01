# Xray Language Extension for VS Code

Full-featured VS Code support for the [Xray programming language](https://www.xray-lang.org) — a lightweight typed scripting language with native concurrency.

This extension ships with the `xray` executable. Its language server uses the same compiler as `xray check` and `xray fmt`, so the editor and the command line always agree.

## Features

### Editor

- **Syntax highlighting** — keywords, types, strings, comments, decorators, coroutine syntax, and Markdown fenced code blocks (` ```xray `)
- **Diagnostics** — the errors of the compiler, updated while you type, also in the files that import the one you edit
- **Code completion** — members of a value, names in scope, exports of a module and the keywords that fit, also in an unfinished statement
- **Hover and signature help** — types, signatures and the parameter that an argument fills
- **Inlay hints** — the types that a declaration leaves out, and the parameters in front of literals
- **Quick fixes** — for errors with one certain remedy, also when it belongs in another file: `open`, `export`, `var`, `ref`, a missing import
- **Go to Definition, Find References, Rename** — across all files of the workspace
- **Call and type hierarchy, reference counts**
- **Outline, folding, workspace symbols, semantic highlighting**
- **Formatting** — the whole file, and the indentation of a line while you type
- **Snippets** — ready-to-use templates for common patterns

## Installation

### From the Marketplace (recommended)

Search **"Xray Language"** in the Extensions panel, or:

```
ext install xray-lang.xray-lang
```

The marketplace serves a **platform-specific build** for your OS / arch
that already bundles the `xray` binary, so no further configuration is
required.

### From a local VSIX

1. Open the Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`)
2. Run **Extensions: Install from VSIX...**
3. Select the `xray-lang-<target>-x.x.x.vsix` file matching your platform

### Build from source

The extension supports **platform-specific packaging** via
`scripts/package.sh`. Place a prebuilt `xray` binary into `bin/` (or pass
its path as the second argument), then:

```bash
npm install
npm run check-types

# Package for the host platform (auto-detected):
./scripts/package.sh

# Or for a specific target (vsce platform identifier):
./scripts/package.sh darwin-arm64
./scripts/package.sh darwin-x64
./scripts/package.sh linux-x64
./scripts/package.sh win32-x64

# Package + stage a custom binary in one step:
./scripts/package.sh linux-x64 /path/to/xray
```

This produces `xray-lang-<target>-x.x.x.vsix` in the project root.

### Development mode

```bash
npm install
npm run bundle-watch   # incremental bundle on every save
```

Then press **F5** in VS Code to launch the Extension Development Host.
Use `Cmd/Ctrl+Shift+Alt+R` inside the dev host to restart the language
server after rebuilding the native `xray` binary.

`node scripts/test-vsix.mjs <file.vsix>` installs a package in a new, empty
VS Code and uses it on a small project: diagnostics, definitions, completion,
formatting, settings and the restart of the server.

`npm run test:snippets` checks every snippet with a compiler. It runs the
executable in `XRAY_BIN`, or `build/xray` of the compiler repository in
`XRAY_ROOT` (`../xray` by default).

## Configuration

All settings live under the `xray.*` namespace.

### Server / binary

| Setting | Description | Default |
|---------|-------------|---------|
| `xray.lsp.path` | Override path to the `xray` executable used for the language server. | `""` (bundled) |
| `xray.lsp.env` | Extra environment variables for the server. `XRAY_LSP_LOG` names a file for its log. | `{}` |
| `xray.lsp.autoRestart` | Auto-restart the server on unexpected exit. | `true` |
| `xray.lsp.trace.server` | LSP communication trace (`off` / `messages` / `verbose`). | `off` |
| `xray.server.showStatusBar` | Show "Xray LSP" status item in the status bar. | `true` |

### Language behaviour

| Setting | Description | Default |
|---------|-------------|---------|
| `xray.diagnostics.enabled` | Show the errors of the compiler while editing. | `true` |
| `xray.diagnostics.debounceMs` | Pause in milliseconds between the last edit and the next check. | `300` |
| `xray.inlayHints.types` | Show the types that declarations leave out. | `true` |
| `xray.inlayHints.parameters` | Show the names of parameters in front of literals. | `true` |
| `xray.format.alignBranchArrows` | Align the `->` of consecutive `match` and `select` branches. | `true` |
| `xray.format.alignEnumValues` | Align the `=` of enum members. | `false` |
| `xray.format.alignStructFields` | Align the `:` of fields. | `false` |
| `xray.format.alignTrailingComments` | Align comments at the end of consecutive lines. | `false` |
| `xray.format.maxLineLength` | Length from which `wrapLongLines` wraps. | `100` |
| `xray.format.wrapLongLines` | Wrap a literal or call that is too long. | `false` |
| `xray.format.multilineTrailingComma` | End a wrapped literal with a comma. | `true` |

The indentation is that of the editor (`editor.tabSize`, `editor.insertSpaces`);
for Xray files it is four spaces unless you choose another.

A project can set the same things for everybody in its `xray.toml`. A value that
you choose in VS Code goes before the one of the project:

```toml
[lsp]
format_align_struct_fields = true
diagnostic_debounce_ms = 500
ignore = ["generated"]
```

## Commands

| Command | Default keybinding | Description |
|---------|---------------------|-------------|
| `Xray: Run Current File` | `Cmd/Ctrl+F5` | Run the active `.xr` file in an integrated terminal |
| `Xray: Restart Language Server` | `Cmd/Ctrl+Shift+Alt+R` | Restart the LSP server |
| `Xray: Start Language Server` | — | Start a stopped server |
| `Xray: Stop Language Server` | — | Stop the running server |
| `Xray: Show Language Server Output` | — | Focus the server log channel |
| `Xray: Collect Diagnostic Info` | — | Assemble versions, paths and settings for a bug report |

## Snippets

| Prefix | Description |
|--------|-------------|
| `fn` | Anonymous function |
| `fnn` | Named function |
| `class` | Class definition |
| `classex` | Class with inheritance |
| `for` | For-in loop |
| `forrange` | Loop over a range |
| `forc` | C-style for loop |
| `if` / `ife` | If / if-else statement |
| `match` | Match expression |
| `try` | Try-catch block |
| `go` / `gon` | Coroutine / coroutine with variable |
| `chan` | Create the two ends of a channel |
| `select` | Select statement |
| `defer` | Defer statement |
| `test` | Test function |
| `import` | Import statement |
| `httpserver` | HTTP server template |
| `main` | Main function template |

## Requirements

The marketplace publishes **platform-specific builds** that bundle a
prebuilt `xray` binary at `<extension>/bin/xray` (or `xray.exe` on
Windows), which the extension runs as `xray lsp --stdio` and `xray run`.

### Supported platforms

| Marketplace target | Binary |
|--------------------|--------|
| macOS arm64 (Apple Silicon) | `bin/xray` |
| macOS x64 (Intel) | `bin/xray` |
| Linux x64 | `bin/xray` |
| Linux arm64 | `bin/xray` |
| Windows x64 | `bin/xray.exe` |

A "universal" build without a bundled binary is also available; in that
case set `xray.lsp.path` in VS Code settings, or
ensure `xray` is available on your `PATH`.

### Building xray from source

```bash
cd /path/to/xray
cmake -B build-release -DCMAKE_BUILD_TYPE=Release
cmake --build build-release -j8
```

Then point the extension at the freshly built binary, either by setting
`xray.lsp.path` or by copying it into `bin/xray` before running
`scripts/package.sh`.

## Troubleshooting

If the Run File button does nothing, commands appear in the palette but
selecting them is a no-op, or features stop working after a host upgrade,
see `docs/troubleshooting.md` for diagnosed failure modes and the rules
maintainers must keep `activate()` aligned with.

## License

MIT License
