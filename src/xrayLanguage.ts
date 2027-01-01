/**
 * Single source of truth for Xray language keywords, built-in functions, types,
 * and literals.  Imported by the Markdown highlighter, inline-values provider,
 * and any other component that needs to classify identifiers.
 *
 * Keep in sync with core lexer keywords, contextual parser words, and
 * analyzer-registered built-in symbols in the xray core repo.
 */

// ---------------------------------------------------------------------------
// Keywords — reserved words, which cannot be names.
// ---------------------------------------------------------------------------

export const KEYWORDS = new Set([
    // Declarations
    'var', 'const', 'fn', 'class', 'struct', 'packed', 'union', 'interface', 'enum', 'type',
    'comptime',
    // Scalar types
    'i8', 'i16', 'i32', 'i64', 'u8', 'u16', 'u32', 'u64', 'f32', 'f64', 'isize', 'usize',
    'string', 'bool', 'rune',
    // Control flow
    'if', 'else', 'while', 'for', 'in', 'is', 'break', 'continue',
    'return', 'yield', 'match',
    // Class / OOP
    'extends', 'implements', 'this', 'super', 'new', 'static', 'private', 'protected',
    'operator', 'where',
    // Error handling
    'try', 'catch', 'throw', 'defer',
    // Module system
    'import', 'export', 'as',
    // Concurrency
    'go', 'await', 'select', 'scope', 'unsafe',
    // Literals that look like keywords
    'true', 'false', 'null',
]);

// ---------------------------------------------------------------------------
// Contextual keywords — ordinary names except in the position that the pattern
// describes. Each pattern starts at the word. The TextMate grammar has the same
// positions.
// ---------------------------------------------------------------------------

const CONTEXTUAL_KEYWORDS = [
    // Modifiers of declarations and function types
    /open(?=\s+class\b)/y,
    /override(?=\s+[A-Za-z_])/y,
    /(?:escaping|suspend|sendable|main|pinned|safe)(?=(?:\s+(?:suspend|sendable|main|pinned|safe))*\s+fn\b)/y,
    /extern(?=\s+")/y,
    /align(?=\s*\(\s*\d+\s*\)\s*(?:implements\b|\{))/y,
    /(?<=^[ \t]*)init(?=\s*\((?![^{\n]*\)\s*$))/my,
    /(?<=\)\s)throws\b/y,
    // Parameter modes and ownership
    /(?<!\.)(?:ref|move|copy)(?=\s+(?!(?:in|is|as)\b)[A-Za-z_(\[])/y,
    // Modules and select arms
    /(?<!\.)from(?=\s+(?!(?:in|is|as)\b)["A-Za-z_])/y,
    /(?:to|closed)(?=\s+[A-Za-z_][\w.]*\s*=>)/y,
    /after(?=\s+[\w(].*=>)/y,
    // Options of go, scope, @entry and @strict
    /(?:main|pinned|background)(?=\s*(?:,[^()]*)?\)\s*[A-Za-z_])/y,
    /(?<=\bscope\()isolated(?=\))/y,
    /(?<=@entry\()main(?=\))/y,
    /(?<=@strict\()suspend(?=\))/y,
    // Task context
    /(?<=^[ \t]*)provide(?=\s*\(.*\)\s*\{)/my,
];

/** Whether the word at `start` of `source` is a contextual keyword there. */
export function isContextualKeyword(source: string, start: number): boolean {
    return CONTEXTUAL_KEYWORDS.some((pattern) => {
        pattern.lastIndex = start;
        return pattern.test(source);
    });
}

// ---------------------------------------------------------------------------
// Built-in global functions (callable without import).
// ---------------------------------------------------------------------------

export const BUILTIN_FUNCTIONS = new Set([
    'print', 'len', 'typeName', 'exchange',
    'assert', 'expect', 'expectEqual', 'expectThrows',
    'produce', 'merge',
    'string', 'rune',
]);

// ---------------------------------------------------------------------------
// Literal constants (subset of keywords used for literal-specific colouring).
// ---------------------------------------------------------------------------

export const LITERALS = new Set(['true', 'false', 'null']);

// ---------------------------------------------------------------------------
// Built-in type names (usable without import).
// ---------------------------------------------------------------------------

export const BUILTIN_TYPES = new Set([
    // Containers, text and views
    'Array', 'Map', 'Set', 'Slice', 'MutSlice', 'Range', 'Iterator', 'Path', 'Regex', 'JSON',
    // Concurrency
    'Task', 'Channel', 'Sender', 'Receiver', 'Atomic', 'Thread', 'Context', 'ContextKey',
    'CoroLocal', 'OsBarrier', 'OsCondvar', 'OsMutex', 'OsOnce', 'OsRwLock',
    // C interoperation
    'Ptr', 'MutPtr', 'CFn',
    // Enum reflection
    'EnumVariants', 'EnumVariant', 'EnumPayloads', 'EnumPayloadField',
    // Enums
    'Ordering', 'Recv', 'SendResult', 'TrySendResult', 'TaskResult', 'Cancelled', 'Timeout',
    'Utf8Error', 'NumberParseError', 'StringSliceError', 'CompressionError', 'CryptoError',
    'RegexError', 'TaskFailures', 'TaskFailure', 'TestFailure', 'Never',
    // Constraints
    'Callable', 'Closeable', 'Comparable', 'Equal', 'AtomicValue', 'AtomicNumber',
    'AtomicBoolean', 'Copyable', 'Integer', 'Error', 'Hashable', 'Indexable', 'Iterable',
    'Lengthable', 'Stringable', 'Sendable',
]);

/** Types of the `JSON` namespace, written `JSON.Value`. */
export const JSON_TYPES = new Set([
    'Value', 'Object', 'Path', 'UnknownFields', 'ParseError', 'EncodeError', 'PathError',
    'Encodable', 'Decodable', 'WithRest',
]);

// ---------------------------------------------------------------------------
// Primitive type names.
// ---------------------------------------------------------------------------

export const PRIMITIVE_TYPES = new Set([
    'i8', 'i16', 'i32', 'i64', 'u8', 'u16', 'u32', 'u64', 'f32', 'f64', 'isize', 'usize',
    'string', 'bool', 'rune',
]);
