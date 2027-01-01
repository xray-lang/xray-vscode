import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { highlightXray } = require('../out/markdownHighlighter.js');

const grammar = JSON.parse(fs.readFileSync(new URL('../syntaxes/xray.tmLanguage.json', import.meta.url)));
const rules = grammar.repository.keywords.patterns.map(({ match, captures }) =>
    ({ pattern: new RegExp(match, 'gd'), group: captures ? 1 : 0 }));

function grammarKeywords(line) {
    const spans = rules.flatMap(({ pattern, group }) =>
        [...line.matchAll(pattern)].map(match => match.indices[group]));
    return spans.sort((a, b) => a[0] - b[0]).map(([start, end]) => line.slice(start, end));
}

function markdownKeywords(line) {
    return [...highlightXray(line).matchAll(/hljs-keyword">([^<]+)</g)].map(match => match[1]);
}

// A line, and the keywords in it. The other words of the line are names.
const cases = [
    ['export open class Shape {', 'export open class'],
    ['io.open(path)', ''],
    ['    override area() {', 'override'],
    ['const override = open', 'const'],
    ['main fn refresh(label: Label) {', 'main fn'],
    ['pinned safe fn clear(mask: Mask)', 'pinned safe fn'],
    ['fn run(body: escaping suspend sendable fn()) {', 'fn escaping suspend sendable fn'],
    ['fn main() {', 'fn'],
    ['unsafe extern "C" {', 'unsafe extern'],
    ['struct Vector align(16) {', 'struct align'],
    ['var align = align(16)', 'var'],
    ['    init(x, y) { // takes (x, y)', 'init'],
    ['    init(', 'init'],
    ['    init(path)', ''],
    ['var init = init(path)', 'var'],
    ['fn load(path: Path) throws(IoError) {', 'fn throws'],
    ['const throws = 1', 'const'],
    ['fn swap(a: ref Row, b: move Row) { }', 'fn ref move'],
    ['const view = copy rows[1:3]', 'const copy'],
    ['mem.copy(target, source)', ''],
    ['for (ref row in rows) {', 'for ref in'],
    ['for (ref in rows) {', 'for in'],
    ['move struct File {', 'move struct'],
    ['import { sqrt } from math', 'import from'],
    ['export * from "./shapes"', 'export from'],
    ['    value from input.rx => { }', 'from'],
    ['    value to output => { }', 'to'],
    ['    closed output => { }', 'closed'],
    ['    after 1000 => { }', 'after'],
    ['const range = from + to + after + closed', 'const'],
    ['go(name: "x", background) load()', 'go background'],
    ['await go(main) refresh(label)', 'await go main'],
    ['scope(isolated) {', 'scope isolated'],
    ['@entry(main)', 'main'],
    ['@strict(suspend)', 'suspend'],
    ['start(main, isolated, background)', ''],
    ['provide (trace: id) {', 'provide'],
    ['provide(id)', ''],
    ['class Box<T> where T: Copyable {', 'class where'],
];
for (const [line, keywords] of cases) {
    assert.equal(grammarKeywords(line).join(' '), keywords, `grammar: ${line}`);
    assert.equal(markdownKeywords(line).join(' '), keywords, `Markdown: ${line}`);
}

// Built-in names are members after a dot, and functions only where they are called.
const builtins = line => [...highlightXray(line).matchAll(/hljs-built_in">([^<]+)</g)].map(match => match[1]);
assert.deepEqual(builtins('JSON.Value, JSON.merge(a), Recv.Timeout, Timeout'), ['JSON', 'Value', 'JSON', 'Recv', 'Timeout']);
assert.deepEqual(builtins('len(merge) + merge(len)'), ['len', 'merge']);

console.log('contextual keywords are highlighted only in their positions');
