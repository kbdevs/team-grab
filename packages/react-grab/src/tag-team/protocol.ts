// Shared by the browser overlay (this package) and the preview server
// (packages/tag-team), so keep it free of DOM and Node imports.

export const TAG_TEAM_PATH_PREFIX = "/__tag-team";
export const TAG_TEAM_VISITOR_HEADER = "x-tag-team-visitor";
export const TAG_TEAM_AGENT_NAME = "Agent";
export const TAG_TEAM_GUEST_NAME = "Guest";
export const TAG_TEAM_MESSAGE_MAX_LENGTH_CHARS = 4_000;
export const TAG_TEAM_AUTHOR_MAX_LENGTH_CHARS = 60;

export interface TagTeamElement {
  // React Grab's one-line reference: markup plus component and source file when
  // the build exposes them.
  context: string;
  text: string;
  selector: string;
}

export interface TagTeamAnchor {
  // Position inside the first element, as a 0-1 ratio of its width and height.
  x: number;
  y: number;
}

export interface TagTeamViewport {
  width: number;
  height: number;
  isTouch: boolean;
}

export interface TagTeamMessage {
  author: string;
  text: string;
  createdAt: number;
  isAgent: boolean;
}

export interface TagTeamCommentDraft {
  author: string;
  text: string;
  page: string;
  elements: TagTeamElement[];
  anchor: TagTeamAnchor;
  viewport: TagTeamViewport;
}

export interface TagTeamMessageDraft {
  author: string;
  text: string;
  isAgent?: boolean;
}

export type TagTeamCommentAction = "reply" | "resolve" | "reopen" | "delete";

export interface TagTeamComment {
  number: number;
  page: string;
  elements: TagTeamElement[];
  anchor: TagTeamAnchor;
  viewport: TagTeamViewport;
  // The first message is the comment itself; the rest are replies.
  messages: TagTeamMessage[];
  isResolved: boolean;
  canDelete: boolean;
}

export interface TagTeamSnapshot {
  // Only ever grows, so the higher of two snapshots is the newer one.
  revision: number;
  comments: TagTeamComment[];
}
