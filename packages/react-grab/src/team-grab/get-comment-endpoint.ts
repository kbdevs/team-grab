import { encodePreviewName } from "./encode-preview-name.js";

// Without a branch, the page's address stands in for it.
export const getCommentEndpoint = (previewLink: string, pageHost: string): string => {
  const [, , branch] = new URL(previewLink).pathname.split("/");
  return branch ? previewLink : `${previewLink}/${encodePreviewName(pageHost)}`;
};
