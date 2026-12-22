import {
  TEAM_GRAB_VISITOR_HEADER,
  type TeamGrabCommentAction,
  type TeamGrabCommentDraft,
  type TeamGrabMessageDraft,
  type TeamGrabSnapshot,
} from "./protocol.js";
import { NO_CONTENT_STATUS, TOO_MANY_REQUESTS_STATUS } from "./constants.js";
import { getVisitorKey } from "./utils/get-visitor-key.js";

export interface CommentClient {
  // Null when nothing has changed since that revision.
  fetchComments: (revision: number) => Promise<TeamGrabSnapshot | null>;
  postComment: (draft: TeamGrabCommentDraft) => Promise<TeamGrabSnapshot | null>;
  postAction: (
    number: number,
    action: TeamGrabCommentAction,
    message: TeamGrabMessageDraft,
  ) => Promise<TeamGrabSnapshot | null>;
}

// Captured before the app loads, so mocked or instrumented fetches don't see
// comment traffic.
const nativeFetch = window.fetch.bind(window);

export const createCommentClient = (endpoint: string): CommentClient => {
  const commentsUrl = new URL(`${endpoint}/comments`, window.location.href);
  let isBlockedByPolicy = false;
  document.addEventListener("securitypolicyviolation", (event) => {
    if (event.blockedURI.startsWith(commentsUrl.origin)) isBlockedByPolicy = true;
  });

  // Shown as is, so these are written for the person who was commenting.
  const getFailureMessage = (response: Response | null): string => {
    if (response?.status === TOO_MANY_REQUESTS_STATUS) {
      return "That’s a lot of comments at once. Wait a minute and try again.";
    }
    if (!response && isBlockedByPolicy) {
      return `This site’s security policy blocks comments. Add ${commentsUrl.origin} to its connect-src.`;
    }
    return "Couldn’t send that. Check your connection and try again.";
  };

  const sendRequest = async (url: string, body?: unknown): Promise<TeamGrabSnapshot | null> => {
    const response = await nativeFetch(url, {
      method: body ? "POST" : "GET",
      headers: { [TEAM_GRAB_VISITOR_HEADER]: getVisitorKey() },
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => null);
    if (response?.status === NO_CONTENT_STATUS) return null;
    if (response?.ok) return response.json();
    throw new Error(getFailureMessage(response));
  };

  return {
    fetchComments: (revision) => sendRequest(`${commentsUrl}?revision=${revision}`),
    postComment: (draft) => sendRequest(commentsUrl.href, draft),
    postAction: (number, action, message) =>
      sendRequest(`${commentsUrl}/${number}/${action}`, message),
  };
};
