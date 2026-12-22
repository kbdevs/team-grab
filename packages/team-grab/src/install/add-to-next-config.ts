import { PACKAGE_NAME } from "../constants.js";
import { addImport } from "./add-import.js";
import { maskLiterals } from "./mask-literals.js";

const EXPORT_PATTERN = /^(?:export\s+default|module\.exports\s*=)\s*/gm;
const DECLARATION_PATTERN = /^(?:async\s+)?(?:function|class)\b/;
const CONTINUATION_PATTERN = /^\s*(?:[.?:|&([{,]|satisfies\b|as\b)/;

const findExpressionEnd = (code: string, startIndex: number): number => {
  let depth = 0;
  for (let index = startIndex; index < code.length; index += 1) {
    const character = code[index];
    if ("([{".includes(character)) depth += 1;
    else if (")]}".includes(character)) depth -= 1;
    if (depth > 0) continue;
    if (character === ";") return index;
    if (character === "\n" && !CONTINUATION_PATTERN.test(code.slice(index))) return index;
  }
  return code.length;
};

// Null when the config is written in a way this can't change with confidence.
export const addToNextConfig = (source: string): string | null => {
  const code = maskLiterals(source);
  const configExports = [...code.matchAll(EXPORT_PATTERN)];
  if (configExports.length !== 1) return null;

  const [configExport] = configExports;
  const startIndex = configExport.index + configExport[0].length;
  const endIndex = findExpressionEnd(code, startIndex);
  const expression = source.slice(startIndex, endIndex);
  if (!expression.trim() || DECLARATION_PATTERN.test(expression)) return null;
  return addImport({
    source: `${source.slice(0, startIndex)}withTeamGrab(${expression})${source.slice(endIndex)}`,
    name: "withTeamGrab",
    moduleName: `${PACKAGE_NAME}/next`,
    isCommonJs: configExport[0].startsWith("module"),
  });
};
