import {
  TAG_TEAM_PATH_PREFIX,
  TAG_TEAM_VISITOR_HEADER,
  type TagTeamCommentAction,
  type TagTeamCommentDraft,
  type TagTeamMessageDraft,
  type TagTeamSnapshot,
} from "./protocol.js";
import { NO_CONTENT_STATUS, TOO_MANY_REQUESTS_STATUS } from "./constants.js";
import { getVisitorKey } from "./utils/get-visitor-key.js";

const COMMENTS_URL = `${TAG_TEAM_PATH_PREFIX}/comments`;

// Captured before the app loads, so mocked or instrumented fetches don't see
// comment traffic.
const nativeFetch = window.fetch.bind(window);

const sendRequest = async (url: string, body?: unknown): Promise<TagTeamSnapshot | null> => {
  const response = await nativeFetch(url, {
    method: body ? "POST" : "GET",
    headers: { [TAG_TEAM_VISITOR_HEADER]: getVisitorKey() },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  if (response?.status === NO_CONTENT_STATUS) return null;
  if (response?.ok) return response.json();
  // Shown as is, so these are written for the person who was commenting.
  throw new Error(
    response?.status === TOO_MANY_REQUESTS_STATUS
      ? "That’s a lot of comments at once. Wait a minute and try again."
      : "Couldn’t send that. Check your connection and try again.",
  );
};

export const fetchComments = (revision: number): Promise<TagTeamSnapshot | null> =>
  sendRequest(`${COMMENTS_URL}?revision=${revision}`);

export const postComment = (draft: TagTeamCommentDraft): Promise<TagTeamSnapshot | null> =>
  sendRequest(COMMENTS_URL, draft);

export const postAction = (
  number: number,
  action: TagTeamCommentAction,
  message: TagTeamMessageDraft,
): Promise<TagTeamSnapshot | null> => sendRequest(`${COMMENTS_URL}/${number}/${action}`, message);
