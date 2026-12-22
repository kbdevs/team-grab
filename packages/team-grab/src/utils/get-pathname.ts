// `new URL()` throws on request targets like "//", which any visitor can send.
export const getPathname = (requestUrl: string | undefined): string =>
  (requestUrl ?? "/").split(/[?#]/, 1)[0] || "/";
