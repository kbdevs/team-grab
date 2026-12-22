import fs from "node:fs";
import path from "node:path";
import { TAG_TEAM_SCRIPT_NAME } from "../../../react-grab/src/tag-team/protocol.js";
import { PACKAGE_NAME } from "../constants.js";
import { canInjectIntoNext } from "../plugins/can-inject-into-next.js";
import { getPreviewLink } from "../project/get-preview-link.js";
import { addToInstrumentationClient } from "./add-to-instrumentation-client.js";
import { addToNextConfig } from "./add-to-next-config.js";
import { addToViteConfig } from "./add-to-vite-config.js";
import type { App } from "./find-app.js";

interface ConnectResult {
  changedFiles: string[];
  // What is left to do by hand.
  instructions: string | null;
}

const NEW_NEXT_CONFIG = `import { withTagTeam } from "${PACKAGE_NAME}/next";

export default withTagTeam({});
`;

const NEXT_INSTRUCTIONS = `One thing left to do by hand. Wrap what your Next.js config exports:

  import { withTagTeam } from "${PACKAGE_NAME}/next";

  export default withTagTeam(nextConfig);`;

const VITE_INSTRUCTIONS = `One thing left to do by hand. Add the plugin to your Vite config:

  import { tagTeam } from "${PACKAGE_NAME}/vite";

  export default defineConfig({
    plugins: [tagTeam()],
  });`;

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
export const connectApp = (app: App, directory: string, projectLink: string): ConnectResult => {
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
        instructions: `This isn’t a Next.js or Vite app, so add this to the pages of your previews and leave it out of production:

  <script async src="${getPreviewLink(projectLink, "")}/${TAG_TEAM_SCRIPT_NAME}"></script>`,
      };
  }
};
