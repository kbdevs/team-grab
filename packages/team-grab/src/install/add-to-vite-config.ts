import { PACKAGE_NAME } from "../constants.js";
import { addImport } from "./add-import.js";
import { maskLiterals } from "./mask-literals.js";

const PLUGIN_LIST_PATTERN = /\bplugins\s*:\s*\[/g;

const getOpenBrackets = (code: string, endIndex: number): number[] => {
  const openBrackets: number[] = [];
  for (let index = 0; index < endIndex; index += 1) {
    if ("([{".includes(code[index])) openBrackets.push(index);
    if (")]}".includes(code[index])) openBrackets.pop();
  }
  return openBrackets;
};

// Where Vite's own plugin list starts. Bundler options and some plugins take a
// `plugins` list too. The first kind is a value inside another object, and the
// second is deeper in the file.
const findPluginList = (code: string): number | null => {
  const pluginLists = [...code.matchAll(PLUGIN_LIST_PATTERN)]
    .map((match) => {
      const openBrackets = getOpenBrackets(code, match.index);
      return {
        startIndex: match.index + match[0].length,
        depth: openBrackets.length,
        codeBefore: code.slice(0, openBrackets.at(-1)).trimEnd(),
      };
    })
    .filter(({ depth, codeBefore }) => depth > 0 && !/[:,[]$/.test(codeBefore));
  const lowestDepth = Math.min(...pluginLists.map(({ depth }) => depth));
  const candidates = pluginLists.filter(({ depth }) => depth === lowestDepth);
  return candidates.length === 1 ? candidates[0].startIndex : null;
};

// Null when the config is written in a way this can't change with confidence.
export const addToViteConfig = (source: string): string | null => {
  const code = maskLiterals(source);
  const index = findPluginList(code);
  if (index === null) return null;

  const [space] = /^\s*/.exec(source.slice(index)) ?? [""];
  const isEmpty = code.slice(index).trimStart().startsWith("]");
  const isOnePerLine = space.includes("\n") && !isEmpty;
  const entry = isEmpty ? "teamGrab()" : isOnePerLine ? `${space}teamGrab(),` : "teamGrab(), ";
  return addImport({
    source: `${source.slice(0, index)}${entry}${source.slice(index)}`,
    name: "teamGrab",
    moduleName: `${PACKAGE_NAME}/vite`,
  });
};
