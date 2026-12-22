export const LOOPBACK_ADDRESS = "127.0.0.1";
export const MAX_PORT = 65_535;
export const NONCE_LENGTH_BYTES = 16;

export const STATE_DIRECTORY_NAME = ".team-grab";
export const PROJECT_HASH_LENGTH_CHARS = 12;
export const COMMENT_LOG_FILE_NAME = "comments.jsonl";
export const PREVIEW_RECORD_FILE_NAME = "preview.json";
export const PROJECT_FILE_NAME = "team-grab.json";
export const KEY_VARIABLE = "TEAM_GRAB_KEY";
export const KEYS_DIRECTORY_NAME = "keys";
export const PACKAGE_NAME = "team-grab";
export const COMMON_PRODUCTION_BRANCHES: readonly string[] = ["main", "master"];
export const PREVIEWS_PATH = "previews";
export const PRIVATE_DIRECTORY_MODE = 0o700;
export const PRIVATE_FILE_MODE = 0o600;

// Anyone with the link can write, so every size below is a hard cap.
export const MAX_REQUEST_BODY_BYTES = 32 * 1024;
export const MAX_COMMENT_LOG_BYTES = 5 * 1024 * 1024;
export const MAX_PROJECT_BYTES = 500 * 1024 * 1024;
export const MAX_PREVIEW_NAME_LENGTH_CHARS = 255;
export const MAX_LISTED_PREVIEWS = 50;
export const MAX_PAGE_LENGTH_CHARS = 500;
export const MAX_ELEMENTS_PER_COMMENT = 10;
export const MAX_ELEMENT_CONTEXT_LENGTH_CHARS = 2_000;
export const MAX_ELEMENT_TEXT_LENGTH_CHARS = 300;
export const MAX_SELECTOR_LENGTH_CHARS = 1_000;
export const MAX_VIEWPORT_DIMENSION_PX = 20_000;
export const MAX_WRITES_PER_WINDOW = 30;
export const WRITE_WINDOW_MS = 60_000;

export const VISITOR_ID_LENGTH_CHARS = 16;
export const OVERLAY_HASH_LENGTH_CHARS = 12;
export const HEAD_SEARCH_LIMIT_BYTES = 64 * 1024;

export const TUNNEL_START_TIMEOUT_MS = 45_000;
export const TUNNEL_LOG_TAIL_LINES = 6;
export const DNS_QUERY_TIMEOUT_MS = 1_000;
export const DNS_CHECK_INTERVAL_MS = 300;
export const DNS_CHECK_TIMEOUT_MS = 15_000;
export const TARGET_PROBE_TIMEOUT_MS = 3_000;
export const PAGE_REQUEST_TIMEOUT_MS = 15_000;
export const MAX_SEARCHED_SCRIPTS = 150;
export const WRANGLER_PACKAGE = "wrangler@4";
export const SERVER_START_CHECK_INTERVAL_MS = 2_000;
export const SERVER_START_TIMEOUT_MS = 60_000;
export const PROJECT_KEY_LENGTH_BYTES = 16;
export const PREVIEW_KEY_LENGTH_CHARS = 22;
export const SERVER_SUFFIX_LENGTH_BYTES = 2;
export const MAX_SERVER_APP_NAME_LENGTH_CHARS = 40;
export const LOCAL_WAIT_INTERVAL_MS = 1_000;
export const REMOTE_WAIT_INTERVAL_MS = 5_000;

// Dev-server endpoints that act on the machine running the preview: they open an
// editor, restart the server, attach a debugger or drive the agent bridge. Fine
// on localhost, but the tunnel would hand them to everyone with the link.
export const BLOCKED_DEV_SERVER_PATHS: readonly string[] = [
  "/__open-in-editor",
  "/__nextjs_launch-editor",
  "/__nextjs_restart_dev",
  "/__nextjs_attach-nodejs-inspector",
  "/__nextjs_devtools_config",
  "/__tsd/open-source",
  "/_next/mcp",
];
