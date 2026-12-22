import { maskLiterals } from "./mask-literals.js";

interface AddImportOptions {
  source: string;
  // Left out for a module that only has to run.
  name?: string;
  moduleName: string;
  isCommonJs?: boolean;
}

const LEADING_LINES_PATTERN = /^(?:(?:#!|\/\/).*\n|[ \t]*\n)*/;
const IMPORT_STYLE_PATTERN = /(["']).*?\1(;?)/;

// Goes before the first import, or below the comments that have to stay on top
// of a file, and copies the quotes and semicolons already in use.
export const addImport = ({ source, name, moduleName, isCommonJs }: AddImportOptions): string => {
  const existingImport = /^(?:import\b|(?:const|let|var)\b.*\brequire\b)/m.exec(
    maskLiterals(source),
  );
  const index = existingImport?.index ?? LEADING_LINES_PATTERN.exec(source)?.[0].length ?? 0;
  const style = existingImport ? IMPORT_STYLE_PATTERN.exec(source.slice(index)) : null;
  const quote = style?.[1] ?? '"';
  const semicolon = style?.[2] ?? ";";
  const specifier = `${quote}${moduleName}${quote}`;
  const line = isCommonJs
    ? `const { ${name} } = require(${specifier})${semicolon}`
    : `import ${name ? `{ ${name} } from ` : ""}${specifier}${semicolon}`;
  const gap = existingImport ? "\n" : "\n\n";
  return `${source.slice(0, index)}${line}${gap}${source.slice(index)}`;
};
