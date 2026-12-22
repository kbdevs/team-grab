import { ANY_PREVIEW, getPreviewKey } from "./get-preview-key.js";

// The part of a project's comment server that a page may see. Without a name it
// fits any page of the project that knows its own address.
export const getPreviewLink = (projectLink: string, previewName: string): string => {
  const { origin, pathname } = new URL(projectLink);
  return `${origin}/${getPreviewKey(pathname.slice(1), previewName || ANY_PREVIEW)}`;
};
