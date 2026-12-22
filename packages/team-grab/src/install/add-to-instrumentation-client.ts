import fs from "node:fs";
import path from "node:path";
import { PACKAGE_NAME } from "../constants.js";
import { addImport } from "./add-import.js";

const CLIENT_MODULE = `${PACKAGE_NAME}/next-client`;
const EXTENSIONS = ["ts", "js", "tsx", "jsx", "mjs"];

interface FileContents {
  filePath: string;
  contents: string;
}

// Before 16.3, Next.js only loads extra browser code from this file.
export const addToInstrumentationClient = (directory: string): FileContents => {
  const usesSourceFolder = ["app", "pages"].some((name) =>
    fs.existsSync(path.join(directory, "src", name)),
  );
  const folder = usesSourceFolder ? path.join(directory, "src") : directory;
  const existingPath = EXTENSIONS.map((extension) =>
    path.join(folder, `instrumentation-client.${extension}`),
  ).find((filePath) => fs.existsSync(filePath));
  if (existingPath) {
    const source = fs.readFileSync(existingPath, "utf8");
    if (source.includes(CLIENT_MODULE)) return { filePath: existingPath, contents: source };
    return {
      filePath: existingPath,
      contents: addImport({ source, moduleName: CLIENT_MODULE }),
    };
  }
  const extension = fs.existsSync(path.join(directory, "tsconfig.json")) ? "ts" : "js";
  return {
    filePath: path.join(folder, `instrumentation-client.${extension}`),
    contents: `import "${CLIENT_MODULE}";\n`,
  };
};
