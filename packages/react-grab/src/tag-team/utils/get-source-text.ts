import { PREVIEW_SKIPPED_TEXT_TAGS } from "../../constants.js";
import { truncateString } from "../../utils/truncate-string.js";
import { ELEMENT_TEXT_MAX_LENGTH_CHARS } from "../constants.js";

// The words as they are in the source, before CSS uppercases them, so an agent
// can search for them. innerText would return what is painted instead, and
// textContent glues neighbouring blocks together.
export const getSourceText = (element: Element): string => {
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let text = "";
  while (text.length <= ELEMENT_TEXT_MAX_LENGTH_CHARS && walker.nextNode()) {
    const { nodeValue, parentElement } = walker.currentNode;
    if (parentElement && PREVIEW_SKIPPED_TEXT_TAGS.has(parentElement.tagName.toLowerCase())) {
      continue;
    }
    const words = (nodeValue ?? "").replace(/\s+/g, " ").trim();
    if (words) text = text ? `${text} ${words}` : words;
  }
  return truncateString(text, ELEMENT_TEXT_MAX_LENGTH_CHARS);
};
