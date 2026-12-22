import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  TagTeamComment,
  TagTeamCommentAction,
  TagTeamCommentDraft,
  TagTeamMessage,
} from "../../../react-grab/src/tag-team/protocol.js";
import {
  COMMENT_LOG_FILE_NAME,
  MAX_COMMENT_LOG_BYTES,
  PRIVATE_DIRECTORY_MODE,
  PRIVATE_FILE_MODE,
} from "../constants.js";
import { HttpError } from "../utils/http-error.js";

interface CommentEvent extends TagTeamCommentDraft {
  type: "comment";
  id: string;
  visitorId: string;
  createdAt: number;
}

interface ActionEvent extends TagTeamMessage {
  type: TagTeamCommentAction;
  number: number;
}

type CommentLogEvent = CommentEvent | ActionEvent;

export interface StoredComment extends Omit<TagTeamComment, "canDelete"> {
  id: string;
  visitorId: string;
  isDeleted: boolean;
}

interface CommentLogState {
  revision: number;
  comments: StoredComment[];
}

export interface CommentLog {
  read: () => CommentLogState;
  addComment: (draft: TagTeamCommentDraft, visitorId: string) => StoredComment;
  applyAction: (number: number, action: TagTeamCommentAction, message: TagTeamMessage) => void;
}

const createStoredComment = (event: CommentEvent, number: number): StoredComment => ({
  id: event.id,
  number,
  visitorId: event.visitorId,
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

const applyActionEvent = (comment: StoredComment, event: ActionEvent): void => {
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

const parseEvents = (contents: string): CommentLogEvent[] => {
  const events: CommentLogEvent[] = [];
  for (const line of contents.split("\n")) {
    if (!line) continue;
    try {
      events.push(JSON.parse(line));
    } catch {
      // A line cut short by a crash; every complete line is still good.
    }
  }
  return events;
};

const foldEvents = (events: CommentLogEvent[]): StoredComment[] => {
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

// An append-only file is the whole database. The preview server and the CLI
// both write to it, so an agent can resolve comments whether or not the preview
// is still running, and deleting a comment only hides it.
export const createCommentLog = (directory: string): CommentLog => {
  const logPath = path.join(directory, COMMENT_LOG_FILE_NAME);
  let state: CommentLogState = { revision: 0, comments: [] };

  const read = (): CommentLogState => {
    // Lines are only ever added, so the size says whether anything changed.
    const revision = fs.statSync(logPath, { throwIfNoEntry: false })?.size ?? 0;
    if (revision !== state.revision) {
      const contents = revision > 0 ? fs.readFileSync(logPath, "utf8") : "";
      state = { revision, comments: foldEvents(parseEvents(contents)) };
    }
    return state;
  };

  const append = (event: CommentLogEvent): void => {
    if (read().revision > MAX_COMMENT_LOG_BYTES) {
      throw new HttpError(507, "This preview has no room for more comments.");
    }
    fs.mkdirSync(directory, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
    // The newline in front keeps an earlier half-written line from swallowing
    // this one.
    fs.appendFileSync(logPath, `\n${JSON.stringify(event)}\n`, { mode: PRIVATE_FILE_MODE });
  };

  return {
    read,
    addComment: (draft, visitorId) => {
      const id = randomUUID();
      append({ type: "comment", id, visitorId, createdAt: Date.now(), ...draft });
      const addedComment = read().comments.find((comment) => comment.id === id);
      if (!addedComment) throw new HttpError(500, "The comment could not be saved.");
      return addedComment;
    },
    applyAction: (number, action, message) => {
      const comment = read().comments[number - 1];
      if (!comment || comment.isDeleted) throw new HttpError(404, `There is no comment ${number}.`);
      append({ type: action, number, ...message });
    },
  };
};
