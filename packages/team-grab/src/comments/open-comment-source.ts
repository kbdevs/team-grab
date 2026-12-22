import { encodePreviewName } from "../../../react-grab/src/team-grab/encode-preview-name.js";
import {
  TEAM_GRAB_PATH_PREFIX,
  type TeamGrabComment,
  type TeamGrabCommentAction,
  type TeamGrabMessage,
  type TeamGrabPreviewSummary,
} from "../../../react-grab/src/team-grab/protocol.js";
import { LOCAL_WAIT_INTERVAL_MS, PREVIEWS_PATH, REMOTE_WAIT_INTERVAL_MS } from "../constants.js";
import { readProjectSettings, type ProjectSettings } from "../project/project-settings.js";
import { CliError } from "../utils/cli-error.js";
import { getCliCommand } from "../utils/get-cli-command.js";
import { getGitBranch } from "../utils/get-git-branch.js";
import { isRecord } from "../utils/is-record.js";
import { parseTarget } from "../utils/parse-target.js";
import { toShellArgument } from "../utils/to-shell-argument.js";
import { createSnapshot } from "./create-snapshot.js";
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

const listPreviews = async ({ server }: ProjectSettings): Promise<TeamGrabPreviewSummary[]> => {
  const previews = await requestJson(`${server}/${PREVIEWS_PATH}`);
  // Names end up in what agents read, so they get the same check here.
  return Array.isArray(previews) ? previews.filter((preview) => isPreviewName(preview?.name)) : [];
};

const openBranch = (project: ProjectSettings, branch: string): CommentSource =>
  openRemoteComments({
    endpoint: `${project.server}/${encodePreviewName(branch)}`,
    branch,
    commandOptions:
      branch === getGitBranch(process.cwd()) ? "" : ` --branch ${toShellArgument(branch)}`,
    listOtherPreviews: async () =>
      (await listPreviews(project)).filter(
        ({ name, openCount }) => name !== branch && openCount > 0,
      ),
  });

const openLink = async (link: string): Promise<CommentSource> => {
  const { host, origin } = parseTarget(link);
  const endpoint = `${origin}${TEAM_GRAB_PATH_PREFIX}`;
  try {
    await requestJson(`${endpoint}/comments`);
  } catch (error) {
    // A deployed preview answers with a page of its own, or is already gone. Its
    // comments are on the project's server, under the branch it was built from.
    const project = readProjectSettings(process.cwd());
    if (!project) throw error;
    const previews = await listPreviews(project);
    const preview = previews.find(({ name, origins }) => origins.includes(origin) || name === host);
    if (preview) return openBranch(project, preview.name);
    const otherBranches = previews.map(
      ({ name }) => `\n  ${getCliCommand()} comments --branch ${toShellArgument(name)}`,
    );
    throw new CliError(
      `Nobody has commented on ${origin} yet.${otherBranches.length > 0 ? ` There are comments here:${otherBranches.join("")}` : ""}`,
    );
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
  return openBranch(project, branch);
};
