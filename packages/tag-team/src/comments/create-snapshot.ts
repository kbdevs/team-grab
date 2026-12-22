import type { TagTeamSnapshot } from "../../../react-grab/src/tag-team/protocol.js";
import type { CommentLog } from "./create-comment-log.js";

interface DeleteRequest {
  ownerId: string;
  visitorId: string;
  messageCount: number;
}

// Once someone has replied the thread is shared, so it can only be resolved.
export const canDeleteComment = ({ ownerId, visitorId, messageCount }: DeleteRequest): boolean =>
  Boolean(visitorId) && ownerId === visitorId && messageCount === 1;

export const createSnapshot = (log: CommentLog, visitorId: string): TagTeamSnapshot => ({
  revision: log.getRevision(),
  comments: log
    .read()
    .filter((comment) => !comment.isDeleted)
    .map((comment) => ({
      number: comment.number,
      page: comment.page,
      origin: comment.origin,
      elements: comment.elements,
      anchor: comment.anchor,
      viewport: comment.viewport,
      messages: comment.messages,
      isResolved: comment.isResolved,
      canDelete: canDeleteComment({
        ownerId: comment.visitorId,
        visitorId,
        messageCount: comment.messages.length,
      }),
    })),
});
