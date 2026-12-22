import { encodePreviewName } from "../../../react-grab/src/team-grab/encode-preview-name.js";
import { ANY_PREVIEW, getPreviewKey } from "./get-preview-key.js";

export interface CommentProject {
  // The address of its comment server.
  server: string;
  // Opens all of it, so it never goes into a page.
  projectKey: string;
}

// The part of a project that a page may see. Without a name it fits any page of
// the project that knows its own address.
export const getPreviewLink = (
  { server, projectKey }: CommentProject,
  previewName: string,
): string => {
  const link = `${server}/${getPreviewKey(projectKey, previewName || ANY_PREVIEW)}`;
  return previewName ? `${link}/${encodePreviewName(previewName)}` : link;
};
