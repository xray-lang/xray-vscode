// Installs a packaged extension in a new, empty VS Code and runs test/vscode in it.
//
// Usage: node scripts/test-vsix.mjs <file.vsix>
//
// The package must contain the xray executable (scripts/package.sh). $VSCODE names
// the executable of VS Code itself, not the `code` command; without it the usual
// place of the system is used. Linux without a display needs xvfb-run in front.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const vsix = process.argv[2] && path.resolve(process.argv[2]);
if (!vsix || !fs.existsSync(vsix)) {
  console.error("usage: node scripts/test-vsix.mjs <file.vsix>");
  process.exit(2);
}
const USUAL = {
  darwin: "/Applications/Visual Studio Code.app/Contents/MacOS/Code",
  linux: "/usr/share/code/code",
  win32: path.join(process.env.LOCALAPPDATA ?? "", "Programs", "Microsoft VS Code", "Code.exe"),
};
const code = process.env.VSCODE ?? USUAL[process.platform];
const resources = path.join(path.dirname(code), process.platform === "darwin" ? "../Resources" : "resources");

// The sockets of VS Code need a short path.
const work = fs.mkdtempSync(path.join(process.platform === "win32" ? os.tmpdir() : "/tmp", "xrv-"));
// /tmp is a link on macOS, and the server names files by their real place.
const project = path.join(fs.realpathSync(work), "project");
const PROJECT = {
  "xray.toml": "[project]\nname = \"shapes\"\nversion = \"0.1.0\"\n\n[lsp]\nformat_align_struct_fields = true\n",
  "shapes.xr":
    "export struct Box {\n    width: i64\n    height: i64\n}\n\n" +
    "export fn area(box: Box) -> i64 { return box.width * box.height }\n",
  "main.xr":
    'import "./shapes" as shapes\n\nconst box = shapes.Box{width: 2, height: 3}\nprint(shapes.area(box))\n',
  "wrong.xr": 'const right = 1\nconst wrong: i64 = "one"\n',
  "layout.xr": "struct Box {\nwidth: i64\n  height: i64\n}\n",
  "plants.xr": "export class Plant {\n    height: i64 = 0\n}\n",
  "garden.xr": 'import "./plants" as plants\n\nclass Rose extends plants.Plant {}\nprint(Rose().height)\n',
  "hints.xr": "fn sum(first: i64, second: i64) -> i64 { return first + second }\nconst total = sum(1, 2)\nprint(total)\n",
};
fs.mkdirSync(project);
PROJECT[".vscode/settings.json"] = JSON.stringify({ "xray.lsp.env": { XRAY_LSP_LOG: path.join(work, "server.log") } });
fs.mkdirSync(path.join(project, ".vscode"));
for (const [name, text] of Object.entries(PROJECT)) fs.writeFileSync(path.join(project, name), text);

const places = [`--user-data-dir=${path.join(work, "user")}`, `--extensions-dir=${path.join(work, "extensions")}`];
const result = path.join(work, "result");
const LIMIT = 300_000;

/* The exit code of VS Code. Once the tests have written their result it has ten
 * seconds to leave: on macOS it sometimes never does. */
function run(args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(code, args, {
      stdio: "inherit",
      // An installed xray must not hide that the package lacks something.
      env: { ...process.env, PATH: process.platform === "win32" ? process.env.PATH : "/usr/bin:/bin",
             XRAY_TEST_RESULT: result, ...env },
    });
    const end = Date.now() + LIMIT;
    let finished = 0;
    const watch = setInterval(() => {
      if (!finished && fs.existsSync(result)) finished = Date.now();
      if (Date.now() > end || (finished && Date.now() > finished + 10_000)) child.kill("SIGKILL");
    }, 250);
    child.on("error", reject);
    child.on("close", (status) => {
      clearInterval(watch);
      resolve(status ?? 1);
    });
  });
}
let status = 1;
try {
  status = await run([path.join(resources, "app", "out", "cli.js"), ...places, "--install-extension", vsix],
    { ELECTRON_RUN_AS_NODE: "1" });
  if (status === 0) {
    await run([
      ...places, "--disable-workspace-trust", "--skip-welcome", "--skip-release-notes",
      "--disable-updates", "--disable-telemetry",
      `--extensionDevelopmentPath=${path.join(root, "test", "vscode")}`,
      `--extensionTestsPath=${path.join(root, "test", "vscode", "run.js")}`,
      project,
    ]);
    status = fs.existsSync(result) && fs.readFileSync(result, "utf8") === "passed" ? 0 : 1;
  }
} finally {
  const log = path.join(work, "server.log");
  if (status !== 0 && fs.existsSync(log)) console.error(fs.readFileSync(log, "utf8"));
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(status);
