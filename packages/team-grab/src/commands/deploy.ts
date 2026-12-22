import { describeKeySetup } from "../install/describe-key-setup.js";
import { createProjectKey } from "../project/create-project-key.js";
import { deployCommentServer } from "../project/deploy-comment-server.js";
import { requireProjectKey } from "../project/require-project-key.js";
import { requireProjectSettings } from "../project/require-project-settings.js";
import { saveKey } from "../project/saved-keys.js";
import { CliError } from "../utils/cli-error.js";
import { getCliCommand } from "../utils/get-cli-command.js";

interface DeployOptions {
  // The Worker's name, for a server that has its own domain.
  name: string | undefined;
  isKeyReplaced: boolean;
}

const WORKERS_DEV_SUFFIX = ".workers.dev";

// Brings the project's comment server up to this version of Team Grab.
export const deploy = async (options: DeployOptions): Promise<void> => {
  const { server } = requireProjectSettings();
  const { hostname } = new URL(server);
  const isOnWorkersDev = hostname.endsWith(WORKERS_DEV_SUFFIX);
  const name = options.name ?? (isOnWorkersDev ? hostname.split(".")[0] : undefined);
  if (!name) {
    throw new CliError(
      `Add the name ${hostname} has among your Workers, like ${getCliCommand()} deploy --name team-grab-my-app.`,
    );
  }
  const projectKey = options.isKeyReplaced ? createProjectKey() : requireProjectKey(server);
  const address = await deployCommentServer({ name, projectKey });
  if (isOnWorkersDev && address !== server) {
    throw new CliError(
      `Wrangler is signed in to another Cloudflare account. The comment server of this project, ${server}, is as it was, and there is a new one at ${address} that you can delete. Switch to the right account and try again.`,
    );
  }
  if (!options.isKeyReplaced) {
    console.log(`\nUpdated the comment server at ${hostname}. Its comments are still there.`);
    return;
  }
  saveKey(server, projectKey);
  console.log(
    `\n${[
      `The comment server at ${hostname} has a new key. The old one no longer works, and the comments are still there.`,
      describeKeySetup(),
      "Previews that are already up need another build before people can comment on them again.",
    ].join("\n\n")}`,
  );
};
