import {
  TAG_TEAM_PATH_PREFIX,
  type TagTeamComment,
  type TagTeamCommentAction,
  type TagTeamMessage,
} from "../../../react-grab/src/tag-team/protocol.js";
import { LOCAL_WAIT_INTERVAL_MS, REMOTE_WAIT_INTERVAL_MS } from "../constants.js";
import { CliError } from "../utils/cli-error.js";
import { isRecord } from "../utils/is-record.js";
import { parseTarget } from "../utils/parse-target.js";
import { createCommentLog } from "./comment-log.js";
import { createSnapshot } from "./create-snapshot.js";
import { readPreviewRecord } from "./preview-record.js";

export interface CommentSource {
  previewUrl: string;
  waitIntervalMs: number;
  read: () => Promise<TagTeamComment[]>;
  applyAction: (
    number: number,
    action: TagTeamCommentAction,
    message: TagTeamMessage,
  ) => Promise<void>;
}

const openLocalSource = (): CommentSource => {
  const record = readPreviewRecord();
  if (!record) {
    throw new CliError(
      "Nothing has been shared from this folder. Go to the project you shared, or pass the preview link: tag-team comments --url https://example.trycloudflare.com",
    );
  }
  const log = createCommentLog(record.logDirectory);
  return {
    previewUrl: record.previewUrl,
    waitIntervalMs: LOCAL_WAIT_INTERVAL_MS,
    read: async () => createSnapshot(log, "").comments,
    applyAction: async (number, action, message) => log.applyAction(number, action, message),
  };
};

const requestPreview = async (url: string, body?: unknown): Promise<unknown> => {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw new CliError(`Couldn’t reach ${new URL(url).origin}. Is the preview still running?`);
  });
  const isJson = response.headers.get("content-type")?.includes("application/json");
  if (!isJson) {
    throw new CliError(
      `${new URL(url).origin} isn’t a Tag Team preview, or it asks people to sign in. Run this on the machine that is sharing it.`,
    );
  }
  const result: unknown = await response.json();
  if (!response.ok) {
    const reason = isRecord(result) && typeof result.error === "string" ? result.error : "";
    throw new CliError(reason || `The preview answered with status ${response.status}.`);
  }
  return result;
};

const openRemoteSource = (previewLink: string): CommentSource => {
  const { origin } = parseTarget(previewLink);
  const commentsUrl = `${origin}${TAG_TEAM_PATH_PREFIX}/comments`;
  return {
    previewUrl: origin,
    waitIntervalMs: REMOTE_WAIT_INTERVAL_MS,
    read: async () => {
      const snapshot = await requestPreview(commentsUrl);
      const comments = isRecord(snapshot) ? snapshot.comments : null;
      if (!Array.isArray(comments)) throw new CliError(`${origin} sent comments in an old format.`);
      return comments;
    },
    applyAction: async (number, action, message) => {
      await requestPreview(`${commentsUrl}/${number}/${action}`, message);
    },
  };
};

export const openCommentSource = (previewLink: string | undefined): CommentSource =>
  previewLink ? openRemoteSource(previewLink) : openLocalSource();
