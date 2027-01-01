import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const extensionRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const xrayRoot = path.resolve(
  process.argv[2] ?? process.env.XRAY_ROOT ?? path.join(extensionRoot, "..", "xray"),
);
const registryPath = path.join(xrayRoot, "src", "shared", "xr_exact_scalar_registry.def");
const languagePath = path.join(extensionRoot, "src", "xrayLanguage.ts");
const grammarPath = path.join(extensionRoot, "syntaxes", "xray.tmLanguage.json");

const registry = fs.readFileSync(registryPath, "utf8");
const sourceTypes = [...registry.matchAll(/^XR_EXACT_SCALAR\(\w+,\s*\d+,\s*"([^"]+)"/gm)].map(
  (match) => match[1],
);
if (sourceTypes.length === 0) {
  throw new Error("no scalar spellings found in " + registryPath);
}

const language = fs.readFileSync(languagePath, "utf8");
const primitiveBlock = language.match(
  /export const PRIMITIVE_TYPES = new Set\(\[([\s\S]*?)\]\);/,
)?.[1];
if (!primitiveBlock) {
  throw new Error("cannot find PRIMITIVE_TYPES in " + languagePath);
}
const primitiveTypes = [...primitiveBlock.matchAll(/'([^']+)'/g)].map((match) => match[1]);

const missing = sourceTypes.filter((type) => !primitiveTypes.includes(type));
const extra = primitiveTypes.filter(
  (type) => !sourceTypes.includes(type) && !["string", "bool", "rune"].includes(type),
);
if (missing.length || extra.length) {
  throw new Error(
    "scalar registry drift: missing=[" + missing.join(", ") + "] extra=[" + extra.join(", ") + "]",
  );
}

const grammar = fs.readFileSync(grammarPath, "utf8");
const inGrammar = (type) => new RegExp("[(|]" + type + "[|)]").test(grammar);
const grammarMissing = sourceTypes.filter((type) => !inGrammar(type));
const retired = [
  "int", "float", "byte",
  "int8", "int16", "int32", "int64",
  "uint8", "uint16", "uint32", "uint64",
  "float32", "float64", "intsize", "uintsize",
];
const retiredResidue = retired.filter(
  (type) => new RegExp("\\b" + type + "\\b").test(language) || inGrammar(type),
);
if (grammarMissing.length || retiredResidue.length) {
  throw new Error(
    "TextMate scalar drift: missing=[" + grammarMissing.join(", ")
      + "] retired=[" + retiredResidue.join(", ") + "]",
  );
}

console.log("scalar registry sync: " + sourceTypes.length + " compiler spellings");
