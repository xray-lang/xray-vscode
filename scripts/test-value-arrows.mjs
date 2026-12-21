import assert from 'node:assert/strict';
import fs from 'node:fs';

const grammar = JSON.parse(fs.readFileSync(new URL('../syntaxes/xray.tmLanguage.json', import.meta.url)));
const rules = grammar.repository.operators.patterns;
for (const spelling of ['=>', '->']) {
    const first = rules.map(rule => ({ rule, match: new RegExp(rule.match).exec(spelling) }))
        .find(item => item.match?.index === 0);
    assert.equal(first?.rule.name, 'keyword.operator.arrow.xray', spelling);
    assert.equal(first.match[0], spelling);
}
for (const spelling of ['>=', '==']) {
    const first = rules.map(rule => ({ rule, match: new RegExp(rule.match).exec(spelling) }))
        .find(item => item.match?.index === 0);
    assert.equal(first?.rule.name, 'keyword.operator.comparison.xray', spelling);
    assert.equal(first.match[0], spelling);
}
const snippets = JSON.parse(fs.readFileSync(new URL('../snippets/xray.json', import.meta.url)));
assert.deepEqual(snippets['Arrow Function'].prefix, ['arrow', '=>']);
assert.equal(snippets['Arrow Function'].body[0], '(${1:params}) => ${0:expr}');
assert.match(snippets['Arrow Function Block'].body[0], /=>/);
assert.match(snippets['Named Function'].body[0], /^fn /);
assert.ok(Object.values(snippets).some(snippet => snippet.body?.some(line => /^fn .+ -> /.test(line))));
console.log('value and type arrows retain longest-match highlighting and distinct snippets');
