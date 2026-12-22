import fs from "node:fs";
import path from "node:path";

const HTML_FILE_PATTERN = /\.html?$/i;
const IGNORED_DIRECTORIES = [".git", "node_modules"];

export const findHtmlFiles = (directory: string): string[] => {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return IGNORED_DIRECTORIES.includes(entry.name) ? [] : findHtmlFiles(entryPath);
    }
    return entry.isFile() && HTML_FILE_PATTERN.test(entry.name) ? [entryPath] : [];
  });
};
