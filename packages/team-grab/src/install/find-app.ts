import fs from "node:fs";
import path from "node:path";
import { PACKAGE_NAME } from "../constants.js";
import { CliError } from "../utils/cli-error.js";
import { isRecord } from "../utils/is-record.js";

export interface App {
  name: string;
  framework: "next" | "vite" | "other";
  // Null when the framework runs without one, or keeps it somewhere unusual.
  configPath: string | null;
  // False for a site that isn't made with JavaScript tools, like Hugo.
  hasPackageJson: boolean;
  isPackageInstalled: boolean;
  // Whether one of its scripts already adds the button to built pages.
  hasInjectStep: boolean;
}

const CONFIG_EXTENSIONS = ["ts", "mts", "cts", "js", "mjs", "cjs"];

const findConfig = (directory: string, name: string): string | null =>
  CONFIG_EXTENSIONS.map((extension) => path.join(directory, `${name}.config.${extension}`)).find(
    (filePath) => fs.existsSync(filePath),
  ) ?? null;

const isInRepository = (directory: string): boolean => {
  if (fs.existsSync(path.join(directory, ".git"))) return true;
  const parentDirectory = path.dirname(directory);
  return parentDirectory !== directory && isInRepository(parentDirectory);
};

export const findApp = (directory: string): App => {
  const packagePath = path.join(directory, "package.json");
  if (!fs.existsSync(packagePath)) {
    if (!isInRepository(directory)) {
      throw new CliError("There’s no app here. Run this in the folder of the app.");
    }
    return {
      name: path.basename(directory),
      framework: "other",
      configPath: null,
      hasPackageJson: false,
      isPackageInstalled: false,
      hasInjectStep: false,
    };
  }
  const packageJson: unknown = JSON.parse(fs.readFileSync(packagePath, "utf8"));
  const fields = isRecord(packageJson) ? packageJson : {};
  const dependencies = Object.assign({}, fields.dependencies, fields.devDependencies);

  const nextConfigPath = findConfig(directory, "next");
  const viteConfigPath = findConfig(directory, "vite");
  const isNext = "next" in dependencies || nextConfigPath !== null;
  const isVite = "vite" in dependencies || viteConfigPath !== null;
  return {
    name: typeof fields.name === "string" ? fields.name : path.basename(directory),
    framework: isNext ? "next" : isVite ? "vite" : "other",
    configPath: isNext ? nextConfigPath : viteConfigPath,
    hasPackageJson: true,
    isPackageInstalled: PACKAGE_NAME in dependencies,
    hasInjectStep: JSON.stringify(fields.scripts ?? {}).includes(`${PACKAGE_NAME} inject`),
  };
};
