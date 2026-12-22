import type { TagTeamSnapshot } from "../../../react-grab/src/tag-team/protocol.js";
import type { CommentLog } from "./comment-log.js";

export const createSnapshot = (log: CommentLog, visitorId: string): TagTeamSnapshot => {
  const { revision, comments } = log.read();
  return {
    revision,
    comments: comments
      .filter((comment) => !comment.isDeleted)
      .map(({ id: _id, isDeleted: _isDeleted, visitorId: ownerId, ...comment }) => ({
        ...comment,
        canDelete: canDeleteComment({ ownerId, visitorId, messageCount: comment.messages.length }),
      })),
  };
};

interface DeleteRequest {
  ownerId: string;
  visitorId: string;
  messageCount: number;
}

// Once someone has replied the thread is shared, so it can only be resolved.
export const canDeleteComment = ({ ownerId, visitorId, messageCount }: DeleteRequest): boolean =>
  Boolean(visitorId) && ownerId === visitorId && messageCount === 1;
