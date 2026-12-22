import fs from "node:fs";
import path from "node:path";
import { PACKAGE_NAME } from "../constants.js";
import { canInjectIntoNext } from "../plugins/can-inject-into-next.js";
import { getCliCommand } from "../utils/get-cli-command.js";
import { addToInstrumentationClient } from "./add-to-instrumentation-client.js";
import { addToNextConfig } from "./add-to-next-config.js";
import { addToViteConfig } from "./add-to-vite-config.js";
import type { App } from "./find-app.js";

interface ConnectResult {
  changedFiles: string[];
  // What is left to do by hand.
  instructions: string | null;
}

const NEW_NEXT_CONFIG = `import { withTeamGrab } from "${PACKAGE_NAME}/next";

export default withTeamGrab({});
`;

const NEXT_INSTRUCTIONS = `One thing left to do by hand. Wrap what your Next.js config exports:

  import { withTeamGrab } from "${PACKAGE_NAME}/next";

  export default withTeamGrab(nextConfig);`;

const VITE_INSTRUCTIONS = `One thing left to do by hand. Add the plugin to your Vite config:

  import { teamGrab } from "${PACKAGE_NAME}/vite";

  export default defineConfig({
    plugins: [teamGrab()],
  });`;

const describeOtherApp = ({ hasPackageJson }: App): string => {
  // Without a package.json nothing else keeps a build on the same version.
  const command = hasPackageJson
    ? PACKAGE_NAME
    : `npx --yes ${PACKAGE_NAME}@${process.env.VERSION}`;
  return `One thing left to do by hand, because this isn’t a Next.js or Vite app.

If its build writes HTML files, add this to the end of ${hasPackageJson ? "the build script in package.json" : "your build command"}, with the folder those files end up in:

  && ${command} inject dist

That puts the button on every page of a preview, and does nothing in production.

If a server makes the pages instead, have it add a script tag to them on previews, <script async src="…"></script>, and nothing in production. Keep the address of the script in a variable that only previews have, because it lets people comment. This prints it:

  ${getCliCommand()} script`;
};

const connectConfig = (
  configPath: string,
  addToConfig: (source: string) => string | null,
  instructions: string,
): ConnectResult => {
  const source = fs.readFileSync(configPath, "utf8");
  if (source.includes(PACKAGE_NAME)) return { changedFiles: [], instructions: null };
  const newSource = addToConfig(source);
  if (newSource === null) return { changedFiles: [], instructions };
  fs.writeFileSync(configPath, newSource);
  return { changedFiles: [configPath], instructions: null };
};

const connectNext = ({ configPath }: App, directory: string): ConnectResult => {
  const newConfigPath = path.join(directory, "next.config.mjs");
  if (!configPath) fs.writeFileSync(newConfigPath, NEW_NEXT_CONFIG);
  const result = configPath
    ? connectConfig(configPath, addToNextConfig, NEXT_INSTRUCTIONS)
    : { changedFiles: [newConfigPath], instructions: null };
  if (canInjectIntoNext(directory)) return result;

  const { filePath, contents } = addToInstrumentationClient(directory);
  if (fs.existsSync(filePath) && fs.readFileSync(filePath, "utf8") === contents) return result;
  fs.writeFileSync(filePath, contents);
  return { ...result, changedFiles: [...result.changedFiles, filePath] };
};

// Edits the app's config, or explains the edit when it can't be made safely.
export const connectApp = (app: App, directory: string): ConnectResult => {
  switch (app.framework) {
    case "next":
      return connectNext(app, directory);
    case "vite":
      return app.configPath
        ? connectConfig(app.configPath, addToViteConfig, VITE_INSTRUCTIONS)
        : { changedFiles: [], instructions: VITE_INSTRUCTIONS };
    default:
      return {
        changedFiles: [],
        instructions: app.hasInjectStep ? null : describeOtherApp(app),
      };
  }
};
