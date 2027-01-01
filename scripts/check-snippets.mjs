// Fills in the placeholders of every snippet and runs `xray check` on the result.
//
// Usage: node scripts/check-snippets.mjs [path of the xray executable]
// Without an argument the executable is $XRAY_BIN, or build/xray of $XRAY_ROOT
// (the compiler repository, next to this one by default).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const extensionRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const xrayRoot = process.env.XRAY_ROOT ?? path.join(extensionRoot, "..", "xray");
const xray = path.resolve(
  process.argv[2] ?? process.env.XRAY_BIN ?? path.join(xrayRoot, "build", "xray"),
);

const TASK = "fn load() -> i64 { return 1 }\nvar task = go load()\n";
const CHANNEL = "const (tx, rx) = Channel<i64>(1)\n";
const FAILING = "enum Failure { Bad }\nfn work() throws(Failure) { throw Failure.Bad }\n";
const SERVER = "import http\nconst server = http.Server()\n";

// What a snippet needs around it, and the text for the placeholders whose
// default text is a description instead of code. Snippets that are programs as
// they stand have no entry.
const CASES = {
  "Anonymous Function": { before: "const f = ", fill: { 1: "a: i64" } },
  "Named Function": { fill: { 2: "a: i64" } },
  "Arrow Function": { before: "const f: fn(i64) -> i64 = ", fill: { 1: "a", 0: "a + 1" } },
  "Arrow Function Block": { before: "const f: fn(i64) = ", fill: { 1: "a", 0: "print(a)" } },
  "Export Function": { fill: { 2: "a: i64" } },
  "HTTP Route": { before: SERVER },
  "Channel Send/Recv": { before: CHANNEL, fill: { 2: "1" } },
  "Atomic CAS": { before: "const counter = Atomic(0)\n", fill: { 4: "0", 5: "1" } },
  Select: { before: CHANNEL, fill: { 0: "print(msg)" } },
  "For Loop": { before: "const items = [1, 2]\n", fill: { 0: "print(item)" } },
  "For C-style": { before: "const n = 3\n", fill: { 0: "print(i)" } },
  "While Loop": { before: "var i = 0\n", fill: { 1: "i < 3", 0: "i++" } },
  "If Statement": { fill: { 1: "1 < 2" } },
  "If-Else Statement": { fill: { 1: "1 < 2" } },
  "Match Expression": {
    before: "const value = 1\nconst name = ",
    fill: { 2: "1", 3: '"one"', 0: '"many"' },
  },
  "Match Tuple Pattern": {
    before: "const tuple = (1, 2)\nconst name = ",
    fill: { 4: '"zero"', 7: '"equal"', 0: '"other"' },
  },
  "Null Check": {
    before: "fn show(value: i64?) {\n",
    fill: { 2: "print(value + 1)", 0: 'print("none")' },
    after: "\n}",
  },
  "Tuple Destructure": { fill: { 0: "(1, 2)" } },
  "Tuple Multi-Return": { fill: { 2: "a: i64" } },
  "Try-Catch": { before: FAILING, fill: { 0: "work()" } },
  "Class": { fill: { 3: "string", 0: "print(this.field)" } },
  "Class Extends": {
    before: "class Base {\n\tid: i64\n\tinit(id: i64) { this.id = id }\n}\n",
    fill: { 3: "id: i64", 4: "id" },
  },
  "Open Class": { fill: { 2: "id: i64" } },
  "Interface Implementation": {
    before: "interface Interface { method(a: i64) }\n",
    fill: { 4: "a: i64", 0: "print(a)" },
  },
  "Interface": { fill: { 3: "a: i64", 0: "i64" } },
  "Comparison Operator": { before: "struct Name {\n\tid: i64\n", after: "\n}" },
  "Struct": { fill: { 3: "i64" } },
  "Function with ref param": {
    before: "struct StructType { x: i64 }\n",
    fill: { 0: "v.x = 1" },
  },
  "Generic Function with Constraint": { fill: { 0: "if (a < b) { return b }\nreturn a" } },
  "Import": { fill: { 1: "time" } },
  "Import From": { fill: { 1: "sqrt", 0: "math" } },
  "Export Const": { fill: { 0: "1" } },
  "Var Variable": { fill: { 0: "1" } },
  "Const Variable": { fill: { 0: "1" } },
  "Array": { fill: { 0: "1, 2" } },
  "Map": { fill: { 0: "1" } },
  "Json Object": { fill: { 0: "1" } },
  "Print": { fill: { 0: "1, 2" } },
  "Assert": { fill: { 0: "1 < 2" } },
  "Expect Equal": { fill: { 1: "1 + 1", 0: "2" } },
  "Defer": { before: "fn cleanup() { }\nfn main() {\n", after: "\n}" },
  "Time Sleep": { before: "import time\n" },
  "JSON Parse": {
    before: 'struct Point { x: i64 }\nconst text = "{}"\n',
    fill: { 2: "Point" },
  },
  "JSON Stringify": { before: "const value = [1, 2]\nconst text = " },
  "Await All": { before: `${TASK}const tasks = [task]\nconst results = ` },
  "Await First": { before: `${TASK}const tasks = [task]\nconst first = ` },
  "Await Timeout": { before: `${TASK}const value = ` },
  "Await Timeout Guarded": { before: TASK, fill: { 0: "print(value)" } },
  "Type Alias": { fill: { 0: "i64 | string" } },
  "Export Type Alias": { fill: { 0: "i64 | string" } },
  "Scope Block": { before: "fn task1() { }\nfn task2() { }\n" },
  "Scope Concurrency": { fill: { 1: "print(1)", 2: "print(2)" } },
  "Go Named Task": { before: "fn process(n: i64) { print(n) }\n", fill: { 4: "1" } },
  "Regex Pattern": { before: 'const text = "a1"\n' },
  "Template String": { before: 'const name = "Ada"\nconst greeting = ' },
  "Format Log": { before: "import log\nconst value = 1\n" },
  "Benchmark": { before: "import time\n" },
  "IO Read Text": { before: "import io\nimport { Path } from path\n" },
  "IO Write Text": {
    before: 'import io\nimport { Path } from path\nconst text = "a"\n',
  },
  "Raw String": { before: "const text = ", fill: { 0: "C:\\temp" } },
};

/**
 * Expands a snippet body the way the editor does: `$1`, `${1}`, `${1:text}` and
 * `\` escapes. A later `$1` repeats the text of the first. `fill` replaces the
 * default text of a tab stop.
 */
function expand(body, fill) {
  const texts = new Map();
  const used = new Set();
  let at = 0;

  function sequence(closing) {
    let text = "";
    while (at < body.length && !(closing && body[at] === "}")) {
      if (body[at] === "\\" && /[\\$}]/.test(body[at + 1] ?? "")) {
        text += body[at + 1];
        at += 2;
        continue;
      }
      const stop = /^\$(?:(\d+)|\{(\d+)(:)?)/.exec(body.slice(at));
      if (!stop) {
        text += body[at++];
        continue;
      }
      at += stop[0].length;
      let own = "";
      if (stop[2] !== undefined) {
        if (stop[3]) own = sequence(true);
        if (body[at++] !== "}") throw new Error(`unsupported placeholder ${stop[0]}`);
      }
      const number = stop[1] ?? stop[2];
      used.add(number);
      if (!texts.has(number) || stop[3]) texts.set(number, fill[number] ?? own);
      text += texts.get(number);
    }
    return text;
  }

  const text = sequence(false);
  const unused = Object.keys(fill).filter((number) => !used.has(number));
  if (unused.length) throw new Error(`no tab stop ${unused.join(", ")}`);
  return text;
}

const version = spawnSync(xray, ["--version", "--json"], { encoding: "utf8" });
if (version.error || version.status !== 0) {
  console.error(`cannot run ${xray}; pass the path of an xray executable or set XRAY_BIN`);
  process.exit(2);
}

const snippets = JSON.parse(
  fs.readFileSync(path.join(extensionRoot, "snippets", "xray.json"), "utf8"),
);
const failures = Object.keys(CASES)
  .filter((name) => !(name in snippets))
  .map((name) => `${name}: this script has an entry for it, but there is no such snippet`);

const directory = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "xray-snippets-")));
try {
  const file = path.join(directory, "snippet.xr");
  for (const [name, snippet] of Object.entries(snippets)) {
    const { before = "", fill = {}, after = "" } = CASES[name] ?? {};
    let program;
    try {
      program = before + expand([snippet.body].flat().join("\n"), fill) + after + "\n";
    } catch (error) {
      failures.push(`${name}: ${error.message}`);
      continue;
    }
    fs.writeFileSync(file, program);
    const check = spawnSync(xray, ["check", "--quiet", file], { encoding: "utf8" });
    if (check.status !== 0) {
      const output = (check.stdout + check.stderr).replaceAll(file, "snippet.xr").trim();
      const listing = program.trimEnd().replace(/^/gm, "    ");
      failures.push(`${name}: refused\n${output}\n${listing}`);
    }
  }
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}

if (failures.length) {
  console.error(failures.join("\n\n"));
  console.error(`\n${failures.length} problems in ${Object.keys(snippets).length} snippets`);
  process.exit(1);
}
const { commit } = JSON.parse(version.stdout);
console.log(`${Object.keys(snippets).length} snippets pass the compiler of commit ${commit.slice(0, 10)}`);
