import * as path from 'path';
import * as vscode from 'vscode';
import {
    LanguageClient,
    LanguageClientOptions,
    ServerOptions,
    State,
    TransportKind
} from 'vscode-languageclient/node';
import { resolveXrayPath } from './xrayPath';
import { highlightXray } from './markdownHighlighter';
import { chosenServerSettings, SERVER_SECTIONS } from './serverSettings';

// ---------------------------------------------------------------------------
// Shell quoting
// ---------------------------------------------------------------------------

/**
 * Quote a file path for safe use in a terminal command string.
 *
 * - Windows (CMD / PowerShell): wrap in double quotes, escape inner `"`.
 * - POSIX: wrap in single quotes, escape inner `'` with `'\''`.
 */
function shellQuote(p: string): string {
    if (process.platform === 'win32') {
        return `"${p.replace(/"/g, '\\"')}"`;
    }
    return `'${p.replace(/'/g, "'\\''")}'`;
}

// ---------------------------------------------------------------------------
// Module-level state
// ---------------------------------------------------------------------------

let client: LanguageClient | undefined;
let outputChannel: vscode.OutputChannel | undefined;
let traceChannel: vscode.OutputChannel | undefined;
let statusItem: vscode.LanguageStatusItem | undefined;
let extensionContext: vscode.ExtensionContext | undefined;
let runTerminal: vscode.Terminal | undefined;
/** How often a server that exits is started again within three minutes. */
const RESTARTS = 4;
/** Settings that only a new server process can take over. */
const RESTART_KEYS = ['xray.lsp.path', 'xray.lsp.env', 'xray.lsp.autoRestart'];

// ---------------------------------------------------------------------------
// Activation
//
// CRITICAL: activate() MUST resolve quickly.
//
// VS Code (and forks like Windsurf) does NOT route command invocations,
// menu clicks, keybindings, or any UI events to this extension until the
// Promise returned by activate() resolves. If activate() is still pending,
// every Run File click, every "Xray: ..." command in the palette, and every
// keybinding silently does nothing — the user sees no error, just a dead
// button. The extension appears installed and active in the UI, registered
// commands show up in vscode.commands.getCommands(), but their handlers
// never fire.
//
// Therefore:
//   - Do NOT `await` long-running or potentially blocking operations here.
//   - Anything that may hang (LSP startup, network, child processes, etc.)
//     must be fired off with `void ...catch(handle)` and run in the
//     background.
//   - Synchronous setup (command and menu registration) must come first and
//     never throw uncaught.
//
// This rule was learned the hard way: in xray-vscode 1.0.x prior to 1.0.3,
// activate() awaited LSP startup. On hosts where the language server bound
// slowly or hung, activate() never resolved, so the editor-title Run button
// and every Xray command silently no-op'd — even though every diagnostic we
// could run from inside activate confirmed the commands had been registered
// correctly. The fix is to detach LSP startup with `void startLsp().catch(...)`.
// ---------------------------------------------------------------------------

export async function activate(context: vscode.ExtensionContext) {
    extensionContext = context;

    outputChannel = vscode.window.createOutputChannel('Xray Language Server');
    traceChannel = vscode.window.createOutputChannel('Xray LSP Trace');
    context.subscriptions.push(outputChannel, traceChannel);

    createStatusItem(context);
    registerCommands(context);

    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration(async (e) => {
            if (RESTART_KEYS.some((k) => e.affectsConfiguration(k))) {
                await restartLsp();
            } else if (SERVER_SECTIONS.some((section) => e.affectsConfiguration(section))) {
                sendSettings();
            }
            if (e.affectsConfiguration('xray.server.showStatusBar')) {
                toggleStatusItem();
            }
        })
    );

    context.subscriptions.push(
        vscode.window.onDidCloseTerminal((t) => {
            if (t === runTerminal) {
                runTerminal = undefined;
            }
        })
    );

    // Start the LSP asynchronously so that activate() returns promptly even
    // if the language server hangs or takes a long time to spin up. VS Code
    // does not route command invocations to this extension until activate()
    // resolves, so any blocking work here makes Run File and other commands
    // appear unresponsive.
    void startLsp().catch((err) => {
        handleStartupFailure(err);
    });

    // Markdown code-block highlighter (for hover / Markdown preview of .md docs).
    return {
        extendMarkdownIt(md: any) {
            const origHighlight = md.options.highlight;
            md.options.highlight = (code: string, lang: string, attrs: string) => {
                if (lang === 'xray' || lang === 'xr') {
                    return highlightXray(code);
                }
                return origHighlight ? origHighlight(code, lang, attrs) : '';
            };
            return md;
        }
    };
}

export async function deactivate(): Promise<void> {
    statusItem?.dispose();
    statusItem = undefined;
    if (client) {
        try {
            await client.stop();
        } catch {
            /* ignore */
        }
        client = undefined;
    }
}

// ---------------------------------------------------------------------------
// LSP lifecycle
// ---------------------------------------------------------------------------

async function startLsp(): Promise<void> {
    if (!extensionContext || !outputChannel || !traceChannel) {
        return;
    }
    if (client) {
        if (client.state !== State.Stopped) {
            return;
        }
        // The library gave up on a server that kept exiting.
        client = undefined;
    }

    const cfg = vscode.workspace.getConfiguration('xray');
    const resolved = resolveXrayPath(extensionContext);
    outputChannel.appendLine(
        `[xray-lsp] Using xray binary: ${resolved.path} (source=${resolved.source}, verified=${resolved.verified})`
    );
    if (!resolved.verified && resolved.source !== 'path') {
        vscode.window.showErrorMessage(
            `Xray: resolved binary is not executable: ${resolved.path}. ` +
                `Please set 'xray.lsp.path' or rebuild the extension.`
        );
        setStatus('Error', 'Binary not executable');
        return;
    }

    const extraEnv = cfg.get<Record<string, string>>('lsp.env', {});
    const run = {
        command: resolved.path,
        args: ['lsp'],
        transport: TransportKind.stdio, // Adds --stdio
        options: { env: { ...process.env, ...extraEnv } }
    };
    const serverOptions: ServerOptions = { run, debug: run };

    const clientOptions: LanguageClientOptions = {
        // The server finds a program by its files, so a text without one is not for it.
        documentSelector: [{ scheme: 'file', language: 'xray' }],
        outputChannel,
        traceOutputChannel: traceChannel,
        // The client library starts a server again that exits by itself.
        connectionOptions: { maxRestartCount: cfg.get<boolean>('lsp.autoRestart', true) ? RESTARTS : 0 }
    };

    // The library reads `<id>.trace.server`, so the id is the prefix of our setting.
    client = new LanguageClient('xray.lsp', 'Xray Language Server', serverOptions, clientOptions);

    client.onDidChangeState((e) => {
        switch (e.newState) {
            case State.Starting:
                setStatus('Starting', '');
                break;
            case State.Running:
                setStatus('Running', 'Ready');
                sendSettings();
                break;
            case State.Stopped:
                setStatus('Stopped', '');
                break;
        }
    });

    setStatus('Starting', '');
    try {
        await client.start();
        outputChannel.appendLine('[xray-lsp] started');
    } catch (err) {
        outputChannel.appendLine(`[xray-lsp] start failed: ${stringifyError(err)}`);
        setStatus('Error', stringifyError(err));
        throw err;
    }
}

async function stopLsp(): Promise<void> {
    if (!client) {
        return;
    }
    try {
        await client.stop();
    } catch (err) {
        outputChannel?.appendLine(`[xray-lsp] stop error: ${stringifyError(err)}`);
    }
    client = undefined;
    setStatus('Stopped', '');
}

async function restartLsp(): Promise<void> {
    await stopLsp();
    try {
        await startLsp();
    } catch (err) {
        handleStartupFailure(err);
    }
}

function handleStartupFailure(err: unknown): void {
    const msg = stringifyError(err);
    outputChannel?.appendLine(`[xray-lsp] start failed: ${msg}`);
    setStatus('Error', msg);
    vscode.window
        .showErrorMessage(
            `Failed to start Xray language server: ${msg}`,
            'Show Log',
            'Retry'
        )
        .then((pick) => {
            if (pick === 'Show Log') {
                outputChannel?.show(true);
            } else if (pick === 'Retry') {
                void restartLsp();
            }
        });
}

/** Tell the server what the user chose; for the rest it uses the project's xray.toml. */
function sendSettings(): void {
    if (!client || !extensionContext || client.state !== State.Running) {
        return;
    }
    const cfg = vscode.workspace.getConfiguration();
    const keys = Object.keys(extensionContext.extension.packageJSON.contributes.configuration.properties);
    const settings = chosenServerSettings(keys, (key) => cfg.inspect(key));
    client.sendNotification('workspace/didChangeConfiguration', { settings }).catch((err) => {
        outputChannel?.appendLine(`[xray-lsp] the settings were not sent: ${stringifyError(err)}`);
    });
}

// ---------------------------------------------------------------------------
// Status bar
// ---------------------------------------------------------------------------

function createStatusItem(context: vscode.ExtensionContext): void {
    const show = vscode.workspace.getConfiguration('xray').get<boolean>('server.showStatusBar', true);
    if (!show) {
        return;
    }
    statusItem = vscode.languages.createLanguageStatusItem('xray.lspStatus', {
        language: 'xray'
    });
    statusItem.name = 'Xray LSP';
    statusItem.command = {
        title: 'Restart',
        command: 'xray.restartServer'
    };
    setStatus('Starting', '');
    context.subscriptions.push(statusItem);
}

function toggleStatusItem(): void {
    const show = vscode.workspace.getConfiguration('xray').get<boolean>('server.showStatusBar', true);
    if (show && !statusItem && extensionContext) {
        createStatusItem(extensionContext);
    } else if (!show && statusItem) {
        statusItem.dispose();
        statusItem = undefined;
    }
}

function setStatus(state: 'Starting' | 'Running' | 'Stopped' | 'Error', detail: string): void {
    if (!statusItem) {
        return;
    }
    statusItem.text = `$(symbol-interface) Xray: ${state}`;
    statusItem.detail = detail;
    switch (state) {
        case 'Running':
            statusItem.severity = vscode.LanguageStatusSeverity.Information;
            break;
        case 'Starting':
        case 'Stopped':
            statusItem.severity = vscode.LanguageStatusSeverity.Warning;
            break;
        case 'Error':
            statusItem.severity = vscode.LanguageStatusSeverity.Error;
            break;
    }
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

function registerCommands(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
        vscode.commands.registerCommand('xray.startServer', async () => {
            await startLsp();
        }),
        vscode.commands.registerCommand('xray.stopServer', async () => {
            await stopLsp();
        }),
        vscode.commands.registerCommand('xray.restartServer', async () => {
            await restartLsp();
            vscode.window.showInformationMessage('Xray Language Server restarted.');
        }),
        vscode.commands.registerCommand('xray.showServerLog', () => {
            outputChannel?.show(true);
        }),
        vscode.commands.registerCommand('xray.runFile', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showWarningMessage('No active editor — open a .xr file first.');
                return;
            }
            if (editor.document.languageId !== 'xray' && !editor.document.fileName.endsWith('.xr')) {
                vscode.window.showWarningMessage(`Not a .xr file (languageId=${editor.document.languageId}, file=${editor.document.fileName})`);
                return;
            }
            if (editor.document.isDirty) {
                await editor.document.save();
            }
            const filePath = editor.document.uri.fsPath;
            const cwd = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? path.dirname(filePath);
            const resolved = resolveXrayPath(extensionContext!);
            if (runTerminal && runTerminal.exitStatus !== undefined) {
                runTerminal.dispose();
                runTerminal = undefined;
            }
            if (!runTerminal) {
                runTerminal = vscode.window.createTerminal({ name: 'Xray Run', cwd });
            }
            runTerminal.show();
            const prefix = process.platform === 'win32' ? '& ' : '';
            runTerminal.sendText(`${prefix}${shellQuote(resolved.path)} run ${shellQuote(filePath)}`);
        }),
        vscode.commands.registerCommand('xray.collectDiagnostics', async () => {
            const doc = await buildDiagnosticDocument();
            const textDoc = await vscode.workspace.openTextDocument({
                language: 'markdown',
                content: doc
            });
            vscode.window.showTextDocument(textDoc, { preview: false });
        })
    );
}

async function buildDiagnosticDocument(): Promise<string> {
    const ctx = extensionContext;
    if (!ctx) {
        return '# Xray diagnostics\n\nExtension not activated.';
    }
    const lsp = resolveXrayPath(ctx);
    const vsc = vscode.version;
    const extVersion = vscode.extensions.getExtension('xray-lang.xray-lang')?.packageJSON.version;
    const folders = vscode.workspace.workspaceFolders?.map((f) => f.uri.fsPath) ?? [];
    const all = vscode.workspace.getConfiguration();
    const keys = Object.keys(ctx.extension.packageJSON.contributes.configuration.properties).filter(
        (key) => key !== 'xray.lsp.env' // May hold what nobody wants in a bug report
    );
    const serialized = JSON.stringify(Object.fromEntries(keys.map((key) => [key, all.get(key)])), null, 2);
    return [
        '# Xray Diagnostic Info',
        '',
        `- VS Code: ${vsc}`,
        `- Extension: ${extVersion ?? 'unknown'}`,
        `- Platform: ${process.platform} (${process.arch})`,
        `- Node: ${process.version}`,
        '',
        '## Resolved binaries',
        '```json',
        JSON.stringify({ lsp }, null, 2),
        '```',
        '',
        '## Workspace folders',
        folders.length > 0 ? folders.map((f) => `- ${f}`).join('\n') : '_(none)_',
        '',
        '## Settings',
        '```json',
        serialized,
        '```',
        '',
        'Please paste this document into bug reports along with the relevant',
        '`Xray Language Server` output log.',
        ''
    ].join('\n');
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function stringifyError(err: unknown): string {
    if (err instanceof Error) {
        return err.message;
    }
    return String(err);
}
