/** What VS Code knows about one setting; the default is left out on purpose. */
export interface SettingChoices {
    globalValue?: unknown;
    workspaceValue?: unknown;
    workspaceFolderValue?: unknown;
}

/** The sections of our settings that the language server reads. */
export const SERVER_SECTIONS = ['xray.diagnostics', 'xray.format', 'xray.inlayHints'];

/**
 * The server settings that the user chose, nested as the server expects them:
 * `{ xray: { format: { wrapLongLines: true } } }`.
 *
 * Defaults are not among them. A project can configure the server in the [lsp]
 * table of its xray.toml, and a default of the editor must not replace that.
 */
export function chosenServerSettings(
    keys: readonly string[],
    inspect: (key: string) => SettingChoices | undefined
): { xray: Record<string, Record<string, unknown>> } {
    const xray: Record<string, Record<string, unknown>> = {};
    for (const key of keys) {
        if (!SERVER_SECTIONS.some((section) => key.startsWith(`${section}.`))) {
            continue;
        }
        const choices = inspect(key);
        const value = choices?.workspaceFolderValue ?? choices?.workspaceValue ?? choices?.globalValue;
        if (value === undefined) {
            continue;
        }
        const [, section, name] = key.split('.');
        (xray[section] ??= {})[name] = value;
    }
    return { xray };
}
