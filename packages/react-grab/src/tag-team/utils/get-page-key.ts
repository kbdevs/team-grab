// Identifies a screen of the app. Query strings and in-page anchors don't count,
// but a hash that holds a route does.
export const getPageKey = (page: string): string => {
  const { pathname, hash } = new URL(page, window.location.origin);
  const route = pathname.replace(/\/+$/, "") || "/";
  return hash.startsWith("#/") ? `${route}${hash}` : route;
};
