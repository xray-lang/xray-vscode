import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { highlightXray } = require('../out/markdownHighlighter.js');
const readJson = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url)));

const grammar = readJson('../syntaxes/xray.tmLanguage.json');
const scopeOf = (group, source) => grammar.repository[group].patterns
    .filter(rule => rule.match)
    .find(rule => new RegExp(rule.match).exec(source)?.index === 0)?.name;

// Classes are closed by default: `open` replaces `final` and is a modifier
// only in front of `class`.
assert.equal(scopeOf('keywords', 'open class Shape {'), 'storage.modifier.xray');
for (const source of ['open(path)', 'open = 1', 'final class Shape {', 'final = 1']) {
    assert.equal(scopeOf('keywords', source), undefined, source);
}
assert.match(highlightXray('export open class Shape {}'), /hljs-keyword">open</);
assert.doesNotMatch(highlightXray('io.open(path)'), /hljs-keyword">open</);
assert.doesNotMatch(highlightXray('final class Shape {}'), /hljs-keyword">final</);

const snippets = readJson('../snippets/xray.json');
assert.equal(snippets['Open Class'].body[0], 'export open class ${1:Name} {');
for (const [name, snippet] of Object.entries(snippets)) {
    assert.doesNotMatch([snippet.body].flat().join('\n'), /\bfinal\b|\bBigInt\b|\b\d+n\b/, name);
}

// BigInt is an ordinary name and integers have no `n` suffix.
assert.equal(scopeOf('numbers', '12n'), undefined);
assert.equal(scopeOf('numbers', '12'), 'constant.numeric.integer.xray');
assert.equal(scopeOf('types', 'BigInt'), undefined);
assert.doesNotMatch(highlightXray('BigInt'), /hljs-built_in/);
assert.match(highlightXray('12n'), /hljs-number">12<\/span>n/);

// Words of former declarations, modes, literals and built-ins are ordinary names.
for (const word of ['shared', 'owned', 'linked', 'supervisor', 'cancelled', 'out', 'default',
                    'constructor', 'panic', 'int', 'float', 'byte', 'dump', 'assert_eq',
                    'Json', 'StringBuilder', 'Result', 'Coro', 'NetConn']) {
    for (const group of ['keywords', 'types', 'functions']) {
        const scope = scopeOf(group, `${word}(value)`);
        assert.ok(scope === undefined || scope === 'entity.name.function.xray', `${word} ${scope}`);
    }
    assert.doesNotMatch(highlightXray(`${word}(value)`), /hljs-/, word);
}
assert.equal(scopeOf('strings', ' /a/'), undefined);

console.log('removed forms are ordinary names in highlighting');
