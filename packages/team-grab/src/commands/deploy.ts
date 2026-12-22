import { deployCommentServer } from "../project/deploy-comment-server.js";
import { readProjectSettings } from "../project/project-settings.js";
import { CliError } from "../utils/cli-error.js";
import { getCliCommand } from "../utils/get-cli-command.js";

const WORKERS_DEV_SUFFIX = ".workers.dev";

// Brings the project's comment server up to this version of Team Grab.
export const deploy = async (serverName: string | undefined): Promise<void> => {
  const settings = readProjectSettings(process.cwd());
  if (!settings) {
    throw new CliError(`This project has no comment server yet. Run ${getCliCommand()} init.`);
  }
  const { hostname, pathname } = new URL(settings.server);
  const name =
    serverName ?? (hostname.endsWith(WORKERS_DEV_SUFFIX) ? hostname.split(".")[0] : undefined);
  if (!name) {
    throw new CliError(
      `Add the name ${hostname} has among your Workers, like ${getCliCommand()} deploy --name team-grab-my-app.`,
    );
  }
  await deployCommentServer({ name, projectKey: pathname.slice(1) });
  console.log(`\nUpdated the comment server at ${hostname}. Its comments are still there.`);
};
