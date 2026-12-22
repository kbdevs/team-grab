import { isShadowRoot } from "../../utils/is-shadow-root.js";

const SHADOW_BOUNDARY = " >>> ";
const FRAME_BOUNDARY = " >>iframe>> ";
const BOUNDARY_PATTERN = new RegExp(`(${SHADOW_BOUNDARY}|${FRAME_BOUNDARY})`);

const enterBoundary = (element: Element, boundary: string): ParentNode | null => {
  if (boundary === SHADOW_BOUNDARY) {
    return element.shadowRoot && isShadowRoot(element.shadowRoot) ? element.shadowRoot : null;
  }
  return element instanceof HTMLIFrameElement ? element.contentDocument : null;
};

// Reads back the selectors React Grab writes, including the markers it uses for
// crossing into shadow roots and same-origin frames.
export const findElementBySelector = (selector: string): Element | null => {
  const segments = selector.split(BOUNDARY_PATTERN);
  let root: ParentNode | null = document;
  let element: Element | null = null;
  try {
    for (let index = 0; index < segments.length; index += 2) {
      element = root?.querySelector(segments[index]) ?? null;
      const boundary = segments[index + 1];
      if (!element || boundary === undefined) return element;
      root = enterBoundary(element, boundary);
    }
  } catch {
    // The comment came from another browser, so its selector may not parse here.
  }
  return null;
};
