// Quick tunnels don't carry server-sent events and cap requests in flight, so
// the overlay polls. An unchanged poll is an empty 204.
export const POLL_INTERVAL_MS = 3_000;
export const IDLE_POLL_INTERVAL_MS = 15_000;
export const IDLE_AFTER_MS = 60_000;
export const PAGE_CHECK_INTERVAL_MS = 500;
export const HOST_CHECK_INTERVAL_MS = 500;
export const RELATIVE_TIME_REFRESH_MS = 30_000;
export const COPIED_FEEDBACK_MS = 1_500;
export const PENDING_THREAD_TIMEOUT_MS = 4_000;

export const NO_CONTENT_STATUS = 204;
export const TOO_MANY_REQUESTS_STATUS = 429;

export const CENTER_RATIO = 0.5;
export const PIN_SIZE_PX = 24;
export const PIN_EDGE_MARGIN_PX = 4;
export const PINNED_ELEMENT_MARGIN_PX = 200;
export const CARD_GAP_PX = 8;
export const CARD_VIEWPORT_MARGIN_PX = 8;
export const MESSAGE_INPUT_MAX_HEIGHT_PX = 160;
export const ELEMENT_TEXT_MAX_LENGTH_CHARS = 200;
export const BOUNDS_COORDINATE_COUNT = 4;

// Under React Grab's own overlay, over everything else on the page.
export const Z_INDEX_TEAM_GRAB = 2147483646;

export const VISITOR_STORAGE_KEY = "team-grab-visitor";
export const AUTHOR_STORAGE_KEY = "team-grab-author";
export const PENDING_THREAD_STORAGE_KEY = "team-grab-thread";
export const DRAFTS_STORAGE_KEY = "team-grab-drafts";

export const SECOND_MS = 1_000;
export const MINUTE_MS = 60 * SECOND_MS;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
