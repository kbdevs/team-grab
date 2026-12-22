import { resolveElementReferenceContext } from "../../core/context.js";
import { getInlineHTMLPreview } from "../../core/html-preview.js";
import { createElementSelector } from "../../utils/create-element-selector.js";
import { isGeneratedBundleSourcePath } from "../../utils/is-generated-bundle-source-path.js";
import type { TeamGrabElement } from "../protocol.js";
import { getSourceText } from "./get-source-text.js";

// Most shared previews are production builds, where React Grab can only name
// bundles and minified components. That would send an agent looking for files
// that don't exist, so those keep just the markup.
const getContext = async (element: Element): Promise<string> => {
  try {
    const { source, stack, referenceContext } = await resolveElementReferenceContext(element);
    const hasSourceFile = source?.origin === "app" && !isGeneratedBundleSourcePath(source.filePath);
    const isBundled = stack.some((frame) => isGeneratedBundleSourcePath(frame.fileName));
    if (hasSourceFile || !isBundled) return referenceContext;
  } catch {
    // Source lookup is best effort; the comment matters more.
  }
  return getInlineHTMLPreview(element);
};

export const describeElement = async (element: Element): Promise<TeamGrabElement> => {
  // Read before the source lookup, which takes long enough for the page to change.
  const selector = createElementSelector(element);
  const text = getSourceText(element);
  return { context: await getContext(element), text, selector };
};
