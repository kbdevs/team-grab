export const LOOPBACK_ADDRESS = "127.0.0.1";
export const MAX_PORT = 65_535;
export const NONCE_LENGTH_BYTES = 16;

export const STATE_DIRECTORY_NAME = ".tag-team";
export const PROJECT_HASH_LENGTH_CHARS = 12;
export const COMMENT_LOG_FILE_NAME = "comments.jsonl";
export const PREVIEW_RECORD_FILE_NAME = "preview.json";
export const PRIVATE_DIRECTORY_MODE = 0o700;
export const PRIVATE_FILE_MODE = 0o600;

// Anyone with the link can write, so every size below is a hard cap.
export const MAX_REQUEST_BODY_BYTES = 32 * 1024;
export const MAX_COMMENT_LOG_BYTES = 5 * 1024 * 1024;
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
export const DNS_HEAD_START_MS = 2_000;
export const DNS_CHECK_INTERVAL_MS = 500;
export const DNS_CHECK_TIMEOUT_MS = 5_000;
export const TARGET_PROBE_TIMEOUT_MS = 3_000;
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
