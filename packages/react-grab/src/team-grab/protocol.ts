// Shared by the browser overlay (this package), the preview server and the
// comment server (packages/team-grab), so keep it free of DOM, Node and Workers
// imports.

export const TEAM_GRAB_PATH_PREFIX = "/__team-grab";
export const TEAM_GRAB_SCRIPT_NAME = "team-grab.js";
export const TEAM_GRAB_VISITOR_HEADER = "x-team-grab-visitor";
export const TEAM_GRAB_AGENT_NAME = "Agent";
export const TEAM_GRAB_GUEST_NAME = "Guest";
export const TEAM_GRAB_MESSAGE_MAX_LENGTH_CHARS = 4_000;
export const TEAM_GRAB_AUTHOR_MAX_LENGTH_CHARS = 60;

export interface TeamGrabElement {
  // React Grab's one-line reference: markup plus component and source file when
  // the build exposes them.
  context: string;
  text: string;
  selector: string;
}

export interface TeamGrabAnchor {
  // Position inside the first element, as a 0-1 ratio of its width and height.
  x: number;
  y: number;
}

export interface TeamGrabViewport {
  width: number;
  height: number;
  isTouch: boolean;
}

export interface TeamGrabMessage {
  author: string;
  text: string;
  createdAt: number;
  isAgent: boolean;
}

export interface TeamGrabCommentDraft {
  author: string;
  text: string;
  page: string;
  elements: TeamGrabElement[];
  anchor: TeamGrabAnchor;
  viewport: TeamGrabViewport;
}

export interface TeamGrabMessageDraft {
  author: string;
  text: string;
  isAgent?: boolean;
}

export type TeamGrabCommentAction = "reply" | "resolve" | "reopen" | "delete";

export interface TeamGrabComment {
  number: number;
  page: string;
  // The address it was left on, because a branch can have several deployments.
  // Empty when it wasn't sent by a browser.
  origin: string;
  elements: TeamGrabElement[];
  anchor: TeamGrabAnchor;
  viewport: TeamGrabViewport;
  // The first message is the comment itself; the rest are replies.
  messages: TeamGrabMessage[];
  isResolved: boolean;
  canDelete: boolean;
}

export interface TeamGrabSnapshot {
  // Only ever grows, so the higher of two snapshots is the newer one.
  revision: number;
  comments: TeamGrabComment[];
}

// What an installed app knows about the preview it was built for.
export interface TeamGrabPreview {
  // The comment server, with a key that only opens this preview.
  server: string;
  // The branch, so comments stay when it is deployed again. Empty when the
  // build can't tell; the page's address stands in for it.
  name: string;
  // The only hostnames where the button may appear. One that starts with a dot
  // stands for everything below it. Left out, any address will do.
  hosts?: string[];
}

// One line in the comment server's list of previews.
export interface TeamGrabPreviewSummary {
  name: string;
  // Comments an agent still has to act on.
  openCount: number;
  // Where the comments were left, newest first.
  origins: string[];
}
