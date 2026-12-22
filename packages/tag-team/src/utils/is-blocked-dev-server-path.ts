import { BLOCKED_DEV_SERVER_PATHS } from "../constants.js";

const decodePath = (pathname: string): string => {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
};

// Dev servers match these routes case-insensitively and behind a base path.
export const isBlockedDevServerPath = (pathname: string): boolean => {
  const normalizedPathname = decodePath(pathname).toLowerCase();
  return BLOCKED_DEV_SERVER_PATHS.some((blockedPath) => normalizedPathname.includes(blockedPath));
};
