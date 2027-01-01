// Runs inside VS Code, where scripts/test-vsix.mjs has installed the packaged
// extension, and asks for what an editor asks for.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');

const folder = () => vscode.workspace.workspaceFolders[0].uri;
const file = (name) => vscode.Uri.joinPath(folder(), name);

/** Ask until the answer is good; the server works while the editor goes on. */
async function until(what, ask) {
    const end = Date.now() + 30_000;
    let last;
    while (Date.now() < end) {
        last = await ask();
        if (last) {
            return last;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`waited in vain for ${what}`);
}
async function open(name) {
    const document = await vscode.workspace.openTextDocument(file(name));
    await vscode.window.showTextDocument(document);
    return document;
}
function after(document, text) {
    const at = document.getText().indexOf(text);
    assert.ok(at >= 0, text);
    return document.positionAt(at + text.length);
}
/** The text as the formatter of the extension would leave it. */
async function formatted(document) {
    const edits = await vscode.commands.executeCommand('vscode.executeFormatDocumentProvider',
        document.uri, { tabSize: 4, insertSpaces: true });
    let text = document.getText();
    for (const edit of [...(edits ?? [])].sort((a, b) => b.range.start.compareTo(a.range.start))) {
        text = text.slice(0, document.offsetAt(edit.range.start)) + edit.newText +
            text.slice(document.offsetAt(edit.range.end));
    }
    return text;
}
/** The language servers that this extension host has started and that still run. */
function servers() {
    const rows = execFileSync('ps', ['-wwAo', 'pid=,ppid=,stat=,args='], { encoding: 'utf8' }).split('\n');
    return rows.map((row) => row.trim().split(/\s+/))
        .filter(([, parent, state, ...args]) => Number(parent) === process.pid && !state.startsWith('Z') &&
            args.join(' ').includes(' lsp --stdio'))
        .map(([pid]) => Number(pid));
}

const tests = {
    async 'a file activates the extension'() {
        await open('main.xr');
        const extension = vscode.extensions.getExtension('xray-lang.xray-lang');
        assert.ok(extension, 'the extension is installed');
        await until('the activation', () => extension.isActive);
    },
    async 'a mistake is shown where the compiler finds it'() {
        const document = await open('wrong.xr');
        const [found] = await until('a diagnostic', () => {
            const all = vscode.languages.getDiagnostics(document.uri);
            return all.length > 0 && all;
        });
        assert.equal(found.range.start.line, 1, found.message);
        assert.equal(found.severity, vscode.DiagnosticSeverity.Error);
    },
    async 'a name leads to its definition in another file'() {
        const document = await open('main.xr');
        const places = await until('a definition', async () => {
            const all = await vscode.commands.executeCommand('vscode.executeDefinitionProvider',
                document.uri, after(document, 'shapes.ar'));
            return all?.length && all;
        });
        assert.equal(path.basename((places[0].uri ?? places[0].targetUri).fsPath), 'shapes.xr');
    },
    async 'the members of a value are offered'() {
        const document = await open('main.xr');
        const edit = new vscode.WorkspaceEdit();
        edit.insert(document.uri, document.lineAt(document.lineCount - 1).range.end, 'box.');
        await vscode.workspace.applyEdit(edit);
        const list = await until('completion', async () => {
            const all = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider',
                document.uri, after(document, '\nbox.'), '.');
            return all?.items.some((item) => item.kind !== vscode.CompletionItemKind.Text) && all;
        });
        // The editor adds the words of the text as plain text.
        const names = list.items.filter((item) => item.kind === vscode.CompletionItemKind.Field)
            .map((item) => item.label.label ?? item.label);
        assert.ok(names.includes('width') && names.includes('height'), names.join(' '));
        await vscode.commands.executeCommand('workbench.action.files.revert');
    },
    async 'formatting follows the project until the user chooses'() {
        const document = await open('layout.xr');
        const plain = 'struct Box {\n    width: i64\n    height: i64\n}\n';
        const aligned = 'struct Box {\n    width : i64\n    height: i64\n}\n';
        assert.equal(await until('a formatted text', async () => {
            const text = await formatted(document);
            return text !== document.getText() && text;
        }), aligned, 'xray.toml asks for aligned fields');
        const settings = vscode.workspace.getConfiguration('xray');
        await settings.update('format.alignStructFields', false, vscode.ConfigurationTarget.Workspace);
        await until('the choice of the user', async () => (await formatted(document)) === plain);
        await settings.update('format.alignStructFields', undefined, vscode.ConfigurationTarget.Workspace);
        await until('the choice of the project', async () => (await formatted(document)) === aligned);
    },
    async 'types and parameters are shown until the user turns them off'() {
        const document = await open('hints.xr');
        const whole = new vscode.Range(0, 0, document.lineCount, 0);
        const shown = async () => {
            const hints = await vscode.commands.executeCommand('vscode.executeInlayHintProvider', document.uri, whole);
            return (hints ?? []).map((hint) => `${document.offsetAt(hint.position)}${hint.label}`).join(' ');
        };
        const at = (text) => document.offsetAt(after(document, text));
        const type = `${at('const total')}: i64`;
        const parameters = `${at('= sum(')}first: ${at('= sum(1, ')}second:`;
        await until('the hints', async () => (await shown()) === `${type} ${parameters}`);
        const settings = vscode.workspace.getConfiguration('xray');
        await settings.update('inlayHints.parameters', false, vscode.ConfigurationTarget.Workspace);
        await until('the types alone', async () => (await shown()) === type);
        await settings.update('inlayHints.parameters', undefined, vscode.ConfigurationTarget.Workspace);
        await until('all hints again', async () => (await shown()) === `${type} ${parameters}`);
    },
    async 'a mistake is put right in the file of its cause'() {
        const document = await open('garden.xr');
        const [mistake] = await until('the mistake', () => {
            const all = vscode.languages.getDiagnostics(document.uri);
            return all.length > 0 && all;
        });
        const [fix] = await until('a fix', async () => {
            const all = await vscode.commands.executeCommand('vscode.executeCodeActionProvider',
                document.uri, new vscode.Range(mistake.range.start, mistake.range.start), vscode.CodeActionKind.QuickFix.value);
            return all?.length && all;
        });
        assert.equal(fix.title, 'Add `open` to class `Plant`');
        assert.ok(await vscode.workspace.applyEdit(fix.edit));
        const plants = await vscode.workspace.openTextDocument(file('plants.xr'));
        assert.equal(plants.lineAt(0).text, 'export open class Plant {');
        await until('the end of the mistake', () => vscode.languages.getDiagnostics(document.uri).length === 0);
        await plants.save();
    },
    async 'one server takes the place of one that died'() {
        if (process.platform === 'win32') {
            return;
        }
        const [first, ...others] = servers();
        assert.ok(first && others.length === 0, `one server runs: ${[first, ...others]}`);
        process.kill(first, 'SIGKILL');
        const [second] = await until('a new server', () => {
            const now = servers();
            return now.length > 0 && now[0] !== first && now;
        });
        // A second one would follow after a second.
        await new Promise((resolve) => setTimeout(resolve, 3000));
        assert.deepEqual(servers(), [second]);
        const document = await open('layout.xr');
        await until('an answer of the new server', async () => (await formatted(document)) !== document.getText());
    },
    async 'the commands stop and start the server'() {
        await vscode.commands.executeCommand('xray.stopServer');
        if (process.platform !== 'win32') {
            await until('the end of the server', () => servers().length === 0);
        }
        await vscode.commands.executeCommand('xray.startServer');
        const document = await open('layout.xr');
        await until('an answer', async () => (await formatted(document)) !== document.getText());
    }
};

exports.run = async function () {
    let failed = 0;
    for (const [name, test] of Object.entries(tests)) {
        const start = Date.now();
        try {
            await test();
            console.log(`ok      ${name} (${Date.now() - start} ms)`);
        } catch (error) {
            failed++;
            console.error(`FAILED  ${name}: ${error.stack ?? error}`);
        }
    }
    fs.writeFileSync(process.env.XRAY_TEST_RESULT, failed ? 'failed' : 'passed');
    if (failed) {
        throw new Error(`${failed} of ${Object.keys(tests).length} tests failed`);
    }
};
