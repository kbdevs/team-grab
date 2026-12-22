import type { TeamGrabPreview } from "../../../react-grab/src/team-grab/protocol.js";
import { KEY_VARIABLE, PACKAGE_NAME, PROJECT_FILE_NAME } from "../constants.js";
import { getPreviewLink } from "../project/get-preview-link.js";
import { parseServerAddress } from "../project/parse-server-address.js";
import { readProjectSettings, type ProjectSettings } from "../project/project-settings.js";
import { readProjectKey } from "../project/read-project-key.js";
import { getGitBranch } from "../utils/get-git-branch.js";
import { detectPreviewBuild } from "./detect-preview-build.js";

export interface TeamGrabOptions {
  /** The address of the project's comment server. Read from team-grab.json by default. */
  server?: string;
  /**
   * A branch that is live, next to main and master. Only matters on Cloudflare, which doesn't tell
   * a build whether it's for production. Read from team-grab.json by default.
   */
  productionBranch?: string;
  /**
   * The branch this build is a preview of, from a variable that only your preview builds have. For
   * hosts Team Grab doesn't know.
   */
  previewBranch?: string;
}

interface PreviewResult {
  // Null when this build isn't a preview, or when it can't get comments.
  preview: TeamGrabPreview | null;
  // For the build's log. Empty when there's nothing to say.
  message: string;
}

const ANNOUNCED_VARIABLE = "TEAM_GRAB_ANNOUNCED";

// Frameworks load their config several times per build, in processes that
// inherit this one's variables.
const announce = (message: string): void => {
  if (process.env[ANNOUNCED_VARIABLE]) return;
  process.env[ANNOUNCED_VARIABLE] = "true";
  console.log(message);
};

const readSettings = (options: TeamGrabOptions, directory: string): Partial<ProjectSettings> => {
  const settings = readProjectSettings(directory);
  return {
    server: options.server ? parseServerAddress(options.server) : settings?.server,
    productionBranch: options.productionBranch ?? settings?.productionBranch,
  };
};

// Never throws: a review tool shouldn't be what breaks a deployment.
export const readPreview = (options: TeamGrabOptions, directory: string): PreviewResult => {
  try {
    const { server, productionBranch } = readSettings(options, directory);
    const build = detectPreviewBuild({
      environment: process.env,
      productionBranch,
      previewBranch: options.previewBranch,
      readGitBranch: () => getGitBranch(directory),
    });
    if (!build) return { preview: null, message: "" };
    if (!server) {
      return {
        preview: null,
        message: `Team Grab is off: there is no ${PROJECT_FILE_NAME} to say where comments go. Run npx ${PACKAGE_NAME} init to add one.`,
      };
    }
    const projectKey = readProjectKey(server);
    if (!projectKey) {
      return {
        preview: null,
        message: `Team Grab is off: this build doesn’t have the key to your comments. Add it to your host’s settings for previews as ${KEY_VARIABLE}. On the computer that set this up, npx ${PACKAGE_NAME} key prints it.`,
      };
    }
    return {
      preview: {
        link: getPreviewLink({ server, projectKey }, build.branch),
        hosts: build.hosts,
      },
      message: `Team Grab: comments are on for this preview${build.branch && ` of ${build.branch}`}.`,
    };
  } catch (error) {
    return {
      preview: null,
      message: `Team Grab is off: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

export const resolvePreview = (
  options: TeamGrabOptions,
  directory: string,
): TeamGrabPreview | null => {
  const { preview, message } = readPreview(options, directory);
  if (message) announce(message);
  return preview;
};
