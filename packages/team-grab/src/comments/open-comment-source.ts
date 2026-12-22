import { encodePreviewName } from "../../../react-grab/src/team-grab/encode-preview-name.js";
import {
  TEAM_GRAB_PATH_PREFIX,
  type TeamGrabComment,
  type TeamGrabCommentAction,
  type TeamGrabMessage,
  type TeamGrabPreviewSummary,
} from "../../../react-grab/src/team-grab/protocol.js";
import { LOCAL_WAIT_INTERVAL_MS, PREVIEWS_PATH, REMOTE_WAIT_INTERVAL_MS } from "../constants.js";
import type { CommentProject } from "../project/get-preview-link.js";
import { readProjectSettings } from "../project/project-settings.js";
import { KEY_HINT, readProjectKey } from "../project/read-project-key.js";
import { CliError } from "../utils/cli-error.js";
import { getCliCommand } from "../utils/get-cli-command.js";
import { getGitBranch } from "../utils/get-git-branch.js";
import { isRecord } from "../utils/is-record.js";
import { parseTarget } from "../utils/parse-target.js";
import { toShellArgument } from "../utils/to-shell-argument.js";
import { createSnapshot } from "./create-snapshot.js";
import { findPreviewEndpoint } from "./find-preview-endpoint.js";
import { isPreviewName } from "./is-preview-name.js";
import { openCommentFile } from "./open-comment-file.js";
import { readPreviewRecord } from "./preview-record.js";
import { requestJson } from "./request-json.js";

export interface CommentSource {
  // Left out when a branch can have several addresses.
  previewUrl?: string;
  branch?: string;
  // Added to the commands agents are given, so those reach the same comments.
  commandOptions: string;
  waitIntervalMs: number;
  read: () => Promise<TeamGrabComment[]>;
  applyAction: (
    number: number,
    action: TeamGrabCommentAction,
    message: TeamGrabMessage,
  ) => Promise<void>;
  // The rest of the project, for when this branch has nothing to do.
  listOtherPreviews: () => Promise<TeamGrabPreviewSummary[]>;
}

export interface CommentSourceOptions {
  link: string | undefined;
  branch: string | undefined;
  isLocal: boolean;
}

const openSharedApp = (commandOptions: string): CommentSource => {
  const record = readPreviewRecord();
  if (!record) {
    throw new CliError(
      `Team Grab isn’t set up in this project, and nothing has been shared from it. Add it to your previews with ${getCliCommand()} init, or share the app you’re running with ${getCliCommand()} 3000.`,
    );
  }
  const log = openCommentFile(record.logDirectory);
  return {
    previewUrl: record.previewUrl,
    commandOptions,
    waitIntervalMs: LOCAL_WAIT_INTERVAL_MS,
    read: async () => createSnapshot(log, "").comments,
    applyAction: async (number, action, message) => log.applyAction(number, action, message),
    listOtherPreviews: async () => [],
  };
};

interface RemoteCommentsOptions extends Pick<
  CommentSource,
  "previewUrl" | "branch" | "commandOptions" | "listOtherPreviews"
> {
  endpoint: string;
}

const openRemoteComments = ({ endpoint, ...source }: RemoteCommentsOptions): CommentSource => {
  let revision = 0;
  let comments: TeamGrabComment[] = [];
  return {
    ...source,
    waitIntervalMs: REMOTE_WAIT_INTERVAL_MS,
    read: async () => {
      const snapshot = await requestJson(`${endpoint}/comments?revision=${revision}`);
      if (snapshot === null) return comments;
      if (!isRecord(snapshot) || !Array.isArray(snapshot.comments)) {
        throw new CliError(`${new URL(endpoint).origin} sent comments in an unknown format.`);
      }
      comments = snapshot.comments;
      revision = Number(snapshot.revision);
      return comments;
    },
    applyAction: async (number, action, message) => {
      await requestJson(`${endpoint}/comments/${number}/${action}`, message);
    },
  };
};

const listPreviews = async (project: CommentProject): Promise<TeamGrabPreviewSummary[]> => {
  const previews = await requestJson(`${project.server}/${project.projectKey}/${PREVIEWS_PATH}`);
  // Names end up in what agents read, so they get the same check here.
  return Array.isArray(previews) ? previews.filter((preview) => isPreviewName(preview?.name)) : [];
};

const openBranch = (project: CommentProject, branch: string): CommentSource =>
  openRemoteComments({
    endpoint: `${project.server}/${project.projectKey}/${encodePreviewName(branch)}`,
    branch,
    commandOptions:
      branch === getGitBranch(process.cwd()) ? "" : ` --branch ${toShellArgument(branch)}`,
    listOtherPreviews: async () =>
      (await listPreviews(project)).filter(
        ({ name, openCount }) => name !== branch && openCount > 0,
      ),
  });

// The page of a preview has the key to its own comments. The project's key is for
// when that page is gone, or only lets people in who sign in.
const openDeployedPreview = async (page: URL, server: string): Promise<CommentSource> => {
  const endpoint = await findPreviewEndpoint(page.href, server);
  if (endpoint) {
    return openRemoteComments({
      endpoint,
      branch: decodeURIComponent(endpoint.slice(endpoint.lastIndexOf("/") + 1)),
      commandOptions: ` --url ${toShellArgument(page.href)}`,
      listOtherPreviews: async () => [],
    });
  }

  const projectKey = readProjectKey(server);
  if (!projectKey) {
    throw new CliError(
      `There is no Comment button on ${page.href}, or the page asks people to sign in. For a page like that this needs the key to your comments. ${KEY_HINT}`,
    );
  }
  const project = { server, projectKey };
  const previews = await listPreviews(project);
  const preview = previews.find(
    ({ name, origins }) => origins.includes(page.origin) || name === page.host,
  );
  if (preview) return openBranch(project, preview.name);
  const otherBranches = previews.map(
    ({ name }) => `\n  ${getCliCommand()} comments --branch ${toShellArgument(name)}`,
  );
  throw new CliError(
    `Nobody has commented on ${page.origin} yet.${otherBranches.length > 0 ? ` There are comments here:${otherBranches.join("")}` : ""}`,
  );
};

const openLink = async (link: string): Promise<CommentSource> => {
  const page = parseTarget(link);
  const { origin } = page;
  const endpoint = `${origin}${TEAM_GRAB_PATH_PREFIX}`;
  try {
    await requestJson(`${endpoint}/comments`);
  } catch (error) {
    // Not an app someone is sharing. A deployed preview answers with a page of its
    // own, and its comments are on the project's server.
    const project = readProjectSettings(process.cwd());
    if (!project) throw error;
    return openDeployedPreview(page, project.server);
  }
  return openRemoteComments({
    endpoint,
    previewUrl: origin,
    commandOptions: ` --url ${toShellArgument(origin)}`,
    listOtherPreviews: async () => [],
  });
};

export const openCommentSource = async (options: CommentSourceOptions): Promise<CommentSource> => {
  if (options.link) return openLink(options.link);
  if (options.isLocal) return openSharedApp(" --local");
  const project = readProjectSettings(process.cwd());
  if (!project) {
    if (options.branch) {
      throw new CliError(
        `Team Grab isn’t set up for previews in this project. Run ${getCliCommand()} init first.`,
      );
    }
    return openSharedApp("");
  }
  const branch = options.branch ?? getGitBranch(process.cwd());
  if (!branch) throw new CliError("No branch is checked out here. Add one with --branch.");
  const projectKey = readProjectKey(project.server);
  if (!projectKey) {
    throw new CliError(
      `This computer doesn’t have the key to your comments. Add --url with the link of a preview to work on that one, or give it the key. ${KEY_HINT}`,
    );
  }
  return openBranch({ server: project.server, projectKey }, branch);
};
