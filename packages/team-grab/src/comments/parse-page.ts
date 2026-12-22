const PREVIEW_ORIGIN = "http://preview.invalid";

// The overlay turns the page into a link everyone sees, so it has to stay on
// this preview. Browsers drop tabs and collapse dot segments when they resolve a
// link, which is how "/.//evil.example" ends up on another site, so check what
// it resolves to and not how it's spelled.
export const parsePage = (value: string): string => {
  if (!URL.canParse(value, PREVIEW_ORIGIN)) return "/";
  const { origin, pathname, search, hash } = new URL(value, PREVIEW_ORIGIN);
  if (origin !== PREVIEW_ORIGIN) return "/";
  return `${pathname.replace(/^\/+/, "/")}${search}${hash}`;
};
