import type {
  TeamGrabComment,
  TeamGrabCommentAction,
  TeamGrabCommentDraft,
  TeamGrabMessage,
} from "../../../react-grab/src/team-grab/protocol.js";

export interface CommentAddedEvent extends TeamGrabCommentDraft {
  type: "comment";
  id: string;
  visitorId: string;
  createdAt: number;
  origin?: string;
}

export interface CommentActionEvent extends TeamGrabMessage {
  type: TeamGrabCommentAction;
  number: number;
}

export type CommentEvent = CommentAddedEvent | CommentActionEvent;

export interface StoredComment extends Omit<TeamGrabComment, "canDelete"> {
  id: string;
  visitorId: string;
  isDeleted: boolean;
}

const createStoredComment = (event: CommentAddedEvent, number: number): StoredComment => ({
  id: event.id,
  number,
  visitorId: event.visitorId,
  origin: event.origin ?? "",
  page: event.page,
  elements: event.elements,
  anchor: event.anchor,
  viewport: event.viewport,
  messages: [
    { author: event.author, text: event.text, createdAt: event.createdAt, isAgent: false },
  ],
  isResolved: false,
  isDeleted: false,
});

const applyActionEvent = (comment: StoredComment, event: CommentActionEvent): void => {
  if (event.text) {
    comment.messages.push({
      author: event.author,
      text: event.text,
      createdAt: event.createdAt,
      isAgent: event.isAgent,
    });
  }
  if (event.type === "resolve") comment.isResolved = true;
  if (event.type === "delete") comment.isDeleted = true;
  // A reviewer replying to a finished comment is saying it isn't finished.
  if (event.type === "reopen" || (event.type === "reply" && !event.isAgent)) {
    comment.isResolved = false;
  }
};

export const foldEvents = (events: CommentEvent[]): StoredComment[] => {
  const comments: StoredComment[] = [];
  for (const event of events) {
    if (event.type === "comment") {
      comments.push(createStoredComment(event, comments.length + 1));
      continue;
    }
    const comment = comments[event.number - 1];
    if (comment) applyActionEvent(comment, event);
  }
  return comments;
};
