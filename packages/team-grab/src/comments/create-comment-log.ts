import type {
  TeamGrabCommentAction,
  TeamGrabCommentDraft,
  TeamGrabMessage,
} from "../../../react-grab/src/team-grab/protocol.js";
import { MAX_COMMENT_LOG_BYTES } from "../constants.js";
import { HttpError } from "../utils/http-error.js";
import { foldEvents, type CommentEvent, type StoredComment } from "./comment-events.js";

// Events are only ever added. Comment numbers come from their order, and
// deleting a comment only hides it.
export interface CommentStorage {
  // Goes up with every event.
  getRevision: () => number;
  getSizeBytes: () => number;
  readEvents: () => CommentEvent[];
  append: (event: CommentEvent) => void;
}

interface NewComment {
  draft: TeamGrabCommentDraft;
  visitorId: string;
  origin?: string;
}

export interface CommentLog {
  getRevision: () => number;
  read: () => StoredComment[];
  addComment: (comment: NewComment) => StoredComment;
  applyAction: (number: number, action: TeamGrabCommentAction, message: TeamGrabMessage) => void;
}

export const createCommentLog = (storage: CommentStorage): CommentLog => {
  let comments: StoredComment[] = [];
  let commentsRevision = 0;

  const read = (): StoredComment[] => {
    const revision = storage.getRevision();
    if (revision !== commentsRevision) {
      comments = foldEvents(storage.readEvents());
      commentsRevision = revision;
    }
    return comments;
  };

  const append = (event: CommentEvent): void => {
    if (storage.getSizeBytes() > MAX_COMMENT_LOG_BYTES) {
      throw new HttpError(507, "This preview has no room for more comments.");
    }
    storage.append(event);
  };

  return {
    getRevision: storage.getRevision,
    read,
    addComment: ({ draft, visitorId, origin }) => {
      const id = crypto.randomUUID();
      append({ type: "comment", id, visitorId, origin, createdAt: Date.now(), ...draft });
      const addedComment = read().find((comment) => comment.id === id);
      if (!addedComment) throw new HttpError(500, "The comment could not be saved.");
      return addedComment;
    },
    applyAction: (number, action, message) => {
      const comment = read()[number - 1];
      if (!comment || comment.isDeleted) throw new HttpError(404, `There is no comment ${number}.`);
      append({ type: action, number, ...message });
    },
  };
};
