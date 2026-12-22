import type { TagTeamPreview } from "../../../react-grab/src/tag-team/protocol.js";
import { PACKAGE_NAME, PROJECT_FILE_NAME } from "../constants.js";
import { getPreviewLink } from "../project/get-preview-link.js";
import { parseServerLink } from "../project/parse-server-link.js";
import { readProjectSettings, type ProjectSettings } from "../project/project-settings.js";
import { getGitBranch } from "../utils/get-git-branch.js";
import { detectPreviewBuild } from "./detect-preview-build.js";

export interface TagTeamOptions {
  /** The project's link on its comment server. Read from tag-team.json by default. */
  server?: string;
  /**
   * A branch that is live, next to main and master. Only matters on Cloudflare, which doesn't tell
   * a build whether it's for production. Read from tag-team.json by default.
   */
  productionBranch?: string;
}

const ANNOUNCED_VARIABLE = "TAG_TEAM_ANNOUNCED";

// Frameworks load their config several times per build, in processes that
// inherit this one's variables.
const announce = (message: string): void => {
  if (process.env[ANNOUNCED_VARIABLE]) return;
  process.env[ANNOUNCED_VARIABLE] = "true";
  console.log(message);
};

const readSettings = (options: TagTeamOptions, directory: string): Partial<ProjectSettings> => {
  const settings = readProjectSettings(directory);
  return {
    server: options.server ? parseServerLink(options.server) : settings?.server,
    productionBranch: options.productionBranch ?? settings?.productionBranch,
  };
};

// Null when this build isn't a preview. Never throws: a review tool shouldn't be
// what breaks a deployment.
export const resolvePreview = (
  options: TagTeamOptions,
  directory: string,
): TagTeamPreview | null => {
  try {
    const { server, productionBranch } = readSettings(options, directory);
    const build = detectPreviewBuild({
      environment: process.env,
      productionBranch,
      readGitBranch: () => getGitBranch(directory),
    });
    if (!build) return null;
    if (!server) {
      announce(
        `Tag Team is off: there is no ${PROJECT_FILE_NAME} to say where comments go. Run npx ${PACKAGE_NAME} init to add one.`,
      );
      return null;
    }
    announce(`Tag Team: comments are on for this preview${build.branch && ` of ${build.branch}`}.`);
    return {
      server: getPreviewLink(server, build.branch),
      name: build.branch,
      hosts: build.hosts,
    };
  } catch (error) {
    announce(`Tag Team is off: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
};
